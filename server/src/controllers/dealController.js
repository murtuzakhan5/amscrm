import { Deal, DEAL_STAGES } from '../models/Deal.js';
import { Employee } from '../models/Employee.js';
import { Client } from '../models/Client.js';
import { Project } from '../models/Project.js';
import { sendSuccess, sendError } from '../utils/responseHandler.js';
import { logAudit } from '../services/auditService.js';
import { getRecordFilter } from '../middleware/recordAuth.js';

export const getDeals = async (req, res, next) => {
  try {
    const { stage = '', status = '', owner = '', sortBy = 'createdAt', sortOrder = 'desc' } = req.query;

    const baseFilter = await getRecordFilter(req.user, 'owner');
    const filter = { ...baseFilter };

    if (stage) filter.stage = stage;
    if (status) filter.status = status;
    if (owner && (req.user.role === 'admin' || req.user.role === 'manager')) {
      filter.owner = owner;
    }

    const deals = await Deal.find(filter)
      .populate('owner', 'fullName email designation department')
      .populate('closedBy', 'fullName email designation department')
      .populate('lead', 'clientName companyName leadId')
      .populate('client', 'name companyName phoneNumber email')
      .populate('linkedProject', 'projectName status startDate deadline budget initialAmountReceived completionPaymentReceived')
      .sort({ [sortBy]: sortOrder === 'asc' ? 1 : -1 });

    // Also include standalone projects (without linkedDeal) so all received payments reflect in Total Sales
    const standaloneProjects = await Project.find({ linkedDeal: null }).select(
      'initialAmountReceived completionPaymentReceived budget'
    );
    const standaloneProjectRevenue = standaloneProjects.reduce(
      (sum, p) => sum + (p.initialAmountReceived || 0) + (p.completionPaymentReceived || 0),
      0
    );

    // Aggregate summary metrics
    let totalDealValue = 0;
    let totalActualRevenue = standaloneProjectRevenue;
    let wonDealValue = 0;

    deals.forEach((deal) => {
      totalDealValue += deal.value || 0;
      totalActualRevenue += deal.actualRevenueReceived || 0;
      if (deal.status === 'won') wonDealValue += deal.value || 0;
    });

    return sendSuccess(res, {
      data: deals,
      meta: {
        totalDeals: deals.length,
        totalDealValue,
        totalActualRevenue,
        wonDealValue,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getPipelineStages = async (req, res, next) => {
  try {
    const baseFilter = await getRecordFilter(req.user, 'owner');
    const filter = { ...baseFilter };

    const deals = await Deal.find(filter)
      .populate('owner', 'fullName email')
      .populate('client', 'name companyName');

    const stages = {};
    DEAL_STAGES.forEach((st) => {
      stages[st] = {
        stage: st,
        count: 0,
        totalValue: 0,
        deals: [],
      };
    });

    deals.forEach((deal) => {
      if (stages[deal.stage]) {
        stages[deal.stage].count += 1;
        stages[deal.stage].totalValue += deal.value || 0;
        stages[deal.stage].deals.push(deal);
      }
    });

    return sendSuccess(res, {
      data: Object.values(stages),
    });
  } catch (error) {
    next(error);
  }
};

export const createDeal = async (req, res, next) => {
  try {
    const {
      title,
      lead = null,
      client = null,
      clientName = '',
      clientCompany = '',
      clientPhone = '',
      clientEmail = '',
      value,
      currency = 'PKR',
      owner,
      closedBy,
      isDirectClosed = false,
      stage = 'qualification',
      expectedCloseDate,
      probability = 50,
      actualRevenueReceived = 0,
      projectName = '',
      projectStartDate = null,
      projectEndDate = null,
      createProject = false,
      notes = '',
    } = req.body;

    if (!title || value === undefined || (!expectedCloseDate && !projectEndDate)) {
      return sendError(res, { statusCode: 400, message: 'Deal title, value, and close/end date are required.' });
    }

    const dealOwner = owner || req.user.employee?._id || req.user.employee;
    if (!dealOwner) {
      return sendError(res, { statusCode: 400, message: 'Deal owner is required.' });
    }

    const isWon = stage === 'won' || Boolean(isDirectClosed);
    const resolvedClosedBy = closedBy || (isWon ? dealOwner : null);
    const totalVal = Number(value) || 0;
    const receivedVal = Number(actualRevenueReceived) || 0;

    let resolvedClientId = client || null;
    if (!resolvedClientId && clientName) {
      const createdClient = await Client.create({
        name: clientName,
        companyName: clientCompany,
        email: clientEmail || `${clientName.toLowerCase().replace(/[^a-z0-9]/g, '')}@client.local`,
        phoneNumber: clientPhone,
        accountManager: dealOwner,
        closedBy: resolvedClosedBy,
        dealValue: totalVal,
        actualRevenue: receivedVal,
        paymentStatus:
          receivedVal >= totalVal && totalVal > 0
            ? 'fully_paid'
            : receivedVal > 0
              ? 'partially_paid'
              : 'unpaid',
        isDirectClosed: Boolean(isWon),
        closedAt: isWon ? new Date() : null,
      });
      resolvedClientId = createdClient._id;
    }

    const resolvedCloseDate = expectedCloseDate || projectEndDate || new Date();

    const deal = await Deal.create({
      title,
      lead,
      client: resolvedClientId,
      value: totalVal,
      currency,
      owner: dealOwner,
      closedBy: resolvedClosedBy,
      isDirectClosed: Boolean(isDirectClosed || isWon),
      closedAt: isWon ? new Date() : null,
      stage: isWon ? 'won' : stage,
      expectedCloseDate: new Date(resolvedCloseDate),
      probability: isWon ? 100 : Number(probability),
      status: isWon ? 'won' : stage === 'lost' ? 'lost' : 'open',
      actualRevenueReceived: receivedVal,
      paymentStatus:
        receivedVal >= totalVal && totalVal > 0
          ? 'fully_paid'
          : receivedVal > 0
            ? 'partially_paid'
            : 'unpaid',
      projectName: projectName || title,
      projectStartDate: projectStartDate ? new Date(projectStartDate) : isWon ? new Date() : null,
      projectEndDate: projectEndDate ? new Date(projectEndDate) : null,
      notes,
      createdBy: req.user._id,
    });

    if (isWon && createProject && resolvedClientId) {
      const proj = await Project.create({
        projectName: projectName || title,
        client: resolvedClientId,
        projectManager: dealOwner,
        salesAgent: resolvedClosedBy || dealOwner,
        linkedDeal: deal._id,
        startDate: projectStartDate ? new Date(projectStartDate) : new Date(),
        deadline: new Date(projectEndDate || resolvedCloseDate),
        budget: totalVal,
        initialAmountReceived: receivedVal,
        completionPaymentReceived: 0,
        currency,
        status: 'in_progress',
        notes,
        paymentHistory:
          receivedVal > 0
            ? [
                {
                  amount: receivedVal,
                  type: 'initial',
                  notes: 'Initial payment received at deal closing',
                  recordedBy: req.user._id,
                },
              ]
            : [],
        createdBy: req.user._id,
      });
      deal.linkedProject = proj._id;
      await deal.save();
    }

    await logAudit({
      action: 'DEAL_CREATED',
      entityType: 'Deal',
      entityId: deal._id,
      performedBy: req.user._id,
      details: { title, value: totalVal, owner: dealOwner, closedBy: resolvedClosedBy },
      req,
    });

    const populated = await Deal.findById(deal._id)
      .populate('owner', 'fullName email designation department')
      .populate('closedBy', 'fullName email designation department')
      .populate('client', 'name companyName phoneNumber email')
      .populate('linkedProject', 'projectName status startDate deadline budget initialAmountReceived completionPaymentReceived');

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Deal created successfully.',
      data: { deal: populated },
    });
  } catch (error) {
    next(error);
  }
};

export const updateDeal = async (req, res, next) => {
  try {
    const { id } = req.params;
    const deal = await Deal.findById(id);

    if (!deal) {
      return sendError(res, { statusCode: 404, message: 'Deal not found.' });
    }

    const {
      title,
      value,
      currency,
      owner,
      closedBy,
      isDirectClosed,
      stage,
      expectedCloseDate,
      probability,
      status,
      paymentStatus,
      actualRevenueReceived,
      lostReason,
      notes,
    } = req.body;

    if (title !== undefined) deal.title = title;
    if (value !== undefined) deal.value = Number(value);
    if (currency !== undefined) deal.currency = currency;
    if (owner !== undefined) deal.owner = owner;
    if (closedBy !== undefined) deal.closedBy = closedBy || null;
    if (isDirectClosed !== undefined) deal.isDirectClosed = Boolean(isDirectClosed);
    if (expectedCloseDate !== undefined) deal.expectedCloseDate = new Date(expectedCloseDate);
    if (probability !== undefined) deal.probability = Number(probability);
    if (paymentStatus !== undefined) deal.paymentStatus = paymentStatus;
    if (actualRevenueReceived !== undefined) deal.actualRevenueReceived = Number(actualRevenueReceived);
    if (lostReason !== undefined) deal.lostReason = lostReason;
    if (notes !== undefined) deal.notes = notes;

    if (stage !== undefined) {
      deal.stage = stage;
      if (stage === 'won') {
        deal.status = 'won';
        if (!deal.closedBy) deal.closedBy = closedBy || deal.owner;
        if (!deal.closedAt) deal.closedAt = new Date();
      } else if (stage === 'lost') {
        deal.status = 'lost';
      } else {
        deal.status = 'open';
      }
    }

    if (status !== undefined) deal.status = status;

    await deal.save();

    await logAudit({
      action: 'DEAL_UPDATED',
      entityType: 'Deal',
      entityId: deal._id,
      performedBy: req.user._id,
      details: { updatedFields: req.body },
      req,
    });

    const populated = await Deal.findById(deal._id)
      .populate('owner', 'fullName email designation department')
      .populate('closedBy', 'fullName email designation department');

    return sendSuccess(res, {
      message: 'Deal updated successfully.',
      data: { deal: populated },
    });
  } catch (error) {
    next(error);
  }
};
