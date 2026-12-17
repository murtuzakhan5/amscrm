import { Project, PROJECT_STATUSES } from '../models/Project.js';
import { ProjectMilestone } from '../models/ProjectMilestone.js';
import { Deal } from '../models/Deal.js';
import { Task } from '../models/Task.js';
import { sendSuccess, sendError } from '../utils/responseHandler.js';
import { logAudit } from '../services/auditService.js';

export const getProjects = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, search = '', status = '', clientId = '', sortBy = 'createdAt', sortOrder = 'desc' } = req.query;

    const filter = {};
    if (status) filter.status = status;
    if (clientId) filter.client = clientId;
    if (search) {
      filter.$or = [
        { projectName: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    if (req.user.role === 'employee') {
      const myId = req.user.employee?._id || req.user.employee;
      filter.$or = [{ assignedTeam: myId }, { projectManager: myId }];
    }

    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);
    const skip = (pageNum - 1) * limitNum;
    const sort = { [sortBy]: sortOrder === 'asc' ? 1 : -1 };

    const [projects, total, allMatching] = await Promise.all([
      Project.find(filter)
        .populate('client', 'name companyName email phoneNumber')
        .populate('projectManager', 'fullName email')
        .populate('salesAgent', 'fullName email designation')
        .populate('assignedTeam', 'fullName email designation')
        .sort(sort)
        .skip(skip)
        .limit(limitNum),
      Project.countDocuments(filter),
      Project.find(filter).select('budget initialAmountReceived completionPaymentReceived status'),
    ]);

    const summary = allMatching.reduce(
      (acc, p) => {
        const b = p.budget || 0;
        const init = p.initialAmountReceived || 0;
        const comp = p.completionPaymentReceived || 0;
        const rec = init + comp;
        acc.totalBudget += b;
        acc.totalInitialReceived += init;
        acc.totalCompletionReceived += comp;
        acc.totalReceived += rec;
        acc.totalRemaining += Math.max(0, b - rec);
        if (p.status === 'in_progress' || p.status === 'planning') acc.activeProjects += 1;
        if (p.status === 'completed') acc.completedProjects += 1;
        return acc;
      },
      {
        activeProjects: 0,
        completedProjects: 0,
        totalBudget: 0,
        totalInitialReceived: 0,
        totalCompletionReceived: 0,
        totalReceived: 0,
        totalRemaining: 0,
      }
    );

    return sendSuccess(res, {
      data: projects,
      meta: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
        summary,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getProjectById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const project = await Project.findById(id)
      .populate('client', 'name companyName email phoneNumber address')
      .populate('projectManager', 'fullName email employeeId phoneNumber')
      .populate('assignedTeam', 'fullName email employeeId designation department');

    if (!project) {
      return sendError(res, { statusCode: 404, message: 'Project not found.' });
    }

    const [milestones, tasks] = await Promise.all([
      ProjectMilestone.find({ project: project._id }).sort({ dueDate: 1 }),
      Task.find({ relatedProject: project._id }).populate('assignedTo', 'fullName email'),
    ]);

    return sendSuccess(res, {
      data: { project, milestones, tasks },
    });
  } catch (error) {
    next(error);
  }
};

export const createProject = async (req, res, next) => {
  try {
    const {
      projectName,
      client,
      description = '',
      assignedTeam = [],
      projectManager,
      salesAgent = null,
      startDate = new Date(),
      deadline,
      budget = 0,
      initialAmountReceived = 0,
      completionPaymentReceived = 0,
      currency = 'PKR',
      status = 'in_progress',
      deliverables = [],
      notes = '',
    } = req.body;

    if (!projectName || !client || !projectManager || !deadline) {
      return sendError(res, {
        statusCode: 400,
        message: 'Project name, client, project manager, and deadline are required.',
      });
    }

    const initRec = Number(initialAmountReceived) || 0;
    const compRec = Number(completionPaymentReceived) || 0;
    const paymentHistory = [];
    if (initRec > 0) {
      paymentHistory.push({
        amount: initRec,
        type: 'initial',
        notes: 'Initial advance payment received',
        recordedBy: req.user._id,
      });
    }
    if (compRec > 0) {
      paymentHistory.push({
        amount: compRec,
        type: 'completion',
        notes: 'Completion payment received',
        recordedBy: req.user._id,
      });
    }

    const project = await Project.create({
      projectName,
      client,
      description,
      assignedTeam,
      projectManager,
      salesAgent: salesAgent || projectManager,
      startDate,
      deadline: new Date(deadline),
      budget: Number(budget) || 0,
      initialAmountReceived: initRec,
      completionPaymentReceived: compRec,
      currency,
      status: PROJECT_STATUSES.includes(status) ? status : 'in_progress',
      deliverables,
      notes,
      paymentHistory,
      createdBy: req.user._id,
    });

    await logAudit({
      action: 'PROJECT_CREATED',
      entityType: 'Project',
      entityId: project._id,
      performedBy: req.user._id,
      details: { projectName, client, budget, initialAmountReceived: initRec },
      req,
    });

    const populated = await Project.findById(project._id)
      .populate('client', 'name companyName')
      .populate('projectManager', 'fullName')
      .populate('salesAgent', 'fullName');

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Project created successfully.',
      data: { project: populated },
    });
  } catch (error) {
    next(error);
  }
};

export const updateProject = async (req, res, next) => {
  try {
    const { id } = req.params;
    const project = await Project.findById(id);

    if (!project) {
      return sendError(res, { statusCode: 404, message: 'Project not found.' });
    }

    const {
      projectName,
      description,
      assignedTeam,
      projectManager,
      salesAgent,
      startDate,
      deadline,
      budget,
      initialAmountReceived,
      completionPaymentReceived,
      currency,
      status,
      progressPercentage,
      deliverables,
      notes,
    } = req.body;

    if (projectName !== undefined) project.projectName = projectName;
    if (description !== undefined) project.description = description;
    if (assignedTeam !== undefined) project.assignedTeam = assignedTeam;
    if (projectManager !== undefined) project.projectManager = projectManager;
    if (salesAgent !== undefined) project.salesAgent = salesAgent;
    if (startDate !== undefined) project.startDate = new Date(startDate);
    if (deadline !== undefined) project.deadline = new Date(deadline);
    if (budget !== undefined) project.budget = Number(budget);
    if (initialAmountReceived !== undefined) project.initialAmountReceived = Number(initialAmountReceived);
    if (completionPaymentReceived !== undefined) project.completionPaymentReceived = Number(completionPaymentReceived);
    if (currency !== undefined) project.currency = currency;
    if (status !== undefined) project.status = status;
    if (progressPercentage !== undefined) project.progressPercentage = progressPercentage;
    if (deliverables !== undefined) project.deliverables = deliverables;
    if (notes !== undefined) project.notes = notes;

    await project.save();

    if (project.linkedDeal) {
      const totalRec = (project.initialAmountReceived || 0) + (project.completionPaymentReceived || 0);
      const b = project.budget || 0;
      await Deal.findByIdAndUpdate(project.linkedDeal, {
        actualRevenueReceived: totalRec,
        paymentStatus:
          totalRec >= b && b > 0 ? 'fully_paid' : totalRec > 0 ? 'partially_paid' : 'unpaid',
      });
    }

    await logAudit({
      action: 'PROJECT_UPDATED',
      entityType: 'Project',
      entityId: project._id,
      performedBy: req.user._id,
      details: { updatedFields: req.body },
      req,
    });

    const populated = await Project.findById(project._id)
      .populate('client', 'name companyName')
      .populate('projectManager', 'fullName')
      .populate('assignedTeam', 'fullName');

    return sendSuccess(res, {
      message: 'Project updated successfully.',
      data: { project: populated },
    });
  } catch (error) {
    next(error);
  }
};

export const addMilestone = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { title, description = '', dueDate, deliverables = [] } = req.body;

    if (!title || !dueDate) {
      return sendError(res, { statusCode: 400, message: 'Milestone title and due date are required.' });
    }

    const project = await Project.findById(id);
    if (!project) {
      return sendError(res, { statusCode: 404, message: 'Project not found.' });
    }

    const milestone = await ProjectMilestone.create({
      project: project._id,
      title,
      description,
      dueDate: new Date(dueDate),
      deliverables,
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Milestone added successfully.',
      data: { milestone },
    });
  } catch (error) {
    next(error);
  }
};

export const recordProjectPayment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { amount, type = 'completion', notes = '', markCompleted = false } = req.body;

    const paymentAmount = Number(amount);
    if (!paymentAmount || paymentAmount <= 0) {
      return sendError(res, { statusCode: 400, message: 'Valid payment amount greater than 0 is required.' });
    }

    const project = await Project.findById(id);
    if (!project) {
      return sendError(res, { statusCode: 404, message: 'Project not found.' });
    }

    if (type === 'initial') {
      project.initialAmountReceived = (project.initialAmountReceived || 0) + paymentAmount;
    } else {
      project.completionPaymentReceived = (project.completionPaymentReceived || 0) + paymentAmount;
    }

    project.paymentHistory.push({
      amount: paymentAmount,
      type,
      notes,
      recordedBy: req.user._id,
      receivedAt: new Date(),
    });

    if (markCompleted) {
      project.status = 'completed';
      project.progressPercentage = 100;
    }

    await project.save();

    if (project.linkedDeal) {
      const totalRec = (project.initialAmountReceived || 0) + (project.completionPaymentReceived || 0);
      const b = project.budget || 0;
      await Deal.findByIdAndUpdate(project.linkedDeal, {
        actualRevenueReceived: totalRec,
        paymentStatus:
          totalRec >= b && b > 0 ? 'fully_paid' : totalRec > 0 ? 'partially_paid' : 'unpaid',
      });
    }

    await logAudit({
      action: 'PROJECT_PAYMENT_RECORDED',
      entityType: 'Project',
      entityId: project._id,
      performedBy: req.user._id,
      details: { amount: paymentAmount, type, notes },
      req,
    });

    const populated = await Project.findById(project._id)
      .populate('client', 'name companyName')
      .populate('projectManager', 'fullName')
      .populate('salesAgent', 'fullName');

    return sendSuccess(res, {
      message: 'Payment recorded and synced with Total Sales.',
      data: { project: populated },
    });
  } catch (error) {
    next(error);
  }
};
