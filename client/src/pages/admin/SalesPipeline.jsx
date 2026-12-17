import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import {
  TrendingUp,
  Plus,
  DollarSign,
  Calendar,
  CheckCircle,
  LayoutGrid,
  ListChecks,
  Briefcase,
} from 'lucide-react';
import api from '../../services/api';
import { PageHeader } from '../../components/layout/PageHeader';
import { StatCard } from '../../components/common/StatCard';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { formatPKR, formatPKRCompact } from '../../utils/currency';

const STAGES = [
  { key: 'qualification', title: 'Qualification', color: 'border-t-blue-500' },
  { key: 'proposal_sent', title: 'Proposal Sent', color: 'border-t-purple-500' },
  { key: 'negotiation', title: 'Negotiation', color: 'border-t-amber-500' },
  { key: 'won', title: 'Closed Won', color: 'border-t-emerald-500' },
  { key: 'lost', title: 'Closed Lost', color: 'border-t-rose-500' },
];

export const SalesPipeline = () => {
  const [deals, setDeals] = useState([]);
  const [meta, setMeta] = useState({});
  const [employees, setEmployees] = useState([]);
  const [clients, setClients] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [viewMode, setViewMode] = useState('closed'); // 'closed' | 'board'
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isClosedModalOpen, setIsClosedModalOpen] = useState(false);

  // Pipeline Deal Form State
  const [title, setTitle] = useState('');
  const [client, setClient] = useState('');
  const [value, setValue] = useState(50000);
  const [stage, setStage] = useState('qualification');
  const [probability, setProbability] = useState(50);
  const [expectedCloseDate, setExpectedCloseDate] = useState('');
  const [owner, setOwner] = useState('');
  const [closedBy, setClosedBy] = useState('');
  const [filterAgent, setFilterAgent] = useState('all');

  // Closed Client Form State
  const [closedClientId, setClosedClientId] = useState('');
  const [newClientName, setNewClientName] = useState('');
  const [newClientCompany, setNewClientCompany] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [projectName, setProjectName] = useState('');
  const [totalAmount, setTotalAmount] = useState(100000);
  const [initialReceived, setInitialReceived] = useState(50000);
  const [projectStartDate, setProjectStartDate] = useState(
    new Date().toISOString().split('T')[0]
  );
  const [projectEndDate, setProjectEndDate] = useState('');
  const [closedAgentId, setClosedAgentId] = useState('');
  const [createProject, setCreateProject] = useState(true);
  const [closedNotes, setClosedNotes] = useState('');

  const fetchDeals = async () => {
    try {
      setIsLoading(true);
      const params = {};
      if (filterAgent !== 'all') params.owner = filterAgent;
      const res = await api.get('/deals', { params });
      setDeals(res.data.data || []);
      setMeta(res.data.meta || {});
    } catch (err) {
      toast.error('Failed to load deals');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchHelpers = async () => {
    try {
      const [eRes, cRes] = await Promise.all([
        api.get('/employees?limit=100'),
        api.get('/clients?limit=100'),
      ]);
      setEmployees(eRes.data.data || []);
      setClients(cRes.data.data || []);
    } catch (err) {}
  };

  useEffect(() => {
    fetchDeals();
  }, [filterAgent]);

  useEffect(() => {
    fetchHelpers();
  }, []);

  const handleCreateDeal = async (e) => {
    e.preventDefault();
    try {
      await api.post('/deals', {
        title,
        client: client || null,
        value: Number(value),
        currency: 'PKR',
        stage,
        probability: Number(probability),
        expectedCloseDate,
        owner,
        closedBy: stage === 'won' ? closedBy || owner : null,
      });
      toast.success('Deal created in pipeline');
      setIsModalOpen(false);
      setTitle('');
      setClient('');
      setValue(50000);
      setClosedBy('');
      fetchDeals();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create deal');
    }
  };

  const handleCreateClosedClient = async (e) => {
    e.preventDefault();
    if (!closedClientId && !newClientName.trim()) {
      toast.error('Please select a client or enter a new client name');
      return;
    }
    if (!projectName.trim() || !projectEndDate) {
      toast.error('Project name and end date are required');
      return;
    }
    try {
      await api.post('/deals', {
        title: projectName.trim(),
        projectName: projectName.trim(),
        client: closedClientId || null,
        clientName: newClientName.trim(),
        clientCompany: newClientCompany.trim(),
        clientPhone: newClientPhone.trim(),
        value: Number(totalAmount),
        actualRevenueReceived: Number(initialReceived),
        currency: 'PKR',
        stage: 'won',
        isDirectClosed: true,
        probability: 100,
        projectStartDate,
        projectEndDate,
        expectedCloseDate: projectEndDate,
        owner: closedAgentId || undefined,
        closedBy: closedAgentId || undefined,
        createProject,
        notes: closedNotes,
      });
      toast.success('Closed client & project recorded in Total Sales!');
      setIsClosedModalOpen(false);
      setClosedClientId('');
      setNewClientName('');
      setNewClientCompany('');
      setNewClientPhone('');
      setProjectName('');
      setTotalAmount(100000);
      setInitialReceived(50000);
      setProjectEndDate('');
      setClosedNotes('');
      fetchDeals();
      fetchHelpers();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save closed client');
    }
  };

  const handleUpdateStage = async (dealId, nextStage) => {
    try {
      await api.patch(`/deals/${dealId}`, { stage: nextStage });
      toast.success(`Deal moved to ${nextStage.replace('_', ' ')}`);
      fetchDeals();
    } catch (err) {
      toast.error('Failed to update deal stage');
    }
  };

  const closedDeals = deals.filter((d) => d.stage === 'won' || d.status === 'won');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Pipeline & Closed Clients"
        subtitle="Manage closed clients, project timelines, contract amounts (PKR), and Total Sales"
        actions={
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <select
              value={filterAgent}
              onChange={(e) => setFilterAgent(e.target.value)}
              className="px-3 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-slate-700 dark:text-slate-200"
            >
              <option value="all">All Sales Agents / Owners</option>
              {employees.map((emp) => (
                <option key={emp._id} value={emp._id}>
                  {emp.fullName} ({emp.designation || emp.department})
                </option>
              ))}
            </select>

            <Button
              variant="outline"
              size="sm"
              icon={Plus}
              onClick={() => setIsModalOpen(true)}
            >
              Pipeline Deal
            </Button>

            <Button
              variant="primary"
              size="sm"
              icon={CheckCircle}
              onClick={() => setIsClosedModalOpen(true)}
            >
              Add Closed Client
            </Button>
          </div>
        }
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Pipeline Value"
          value={formatPKRCompact(meta.totalDealValue || 0)}
          icon={TrendingUp}
          color="blue"
          subtitle={`${meta.totalDeals || 0} active & closed deals`}
        />
        <StatCard
          title="Closed Contracts Value"
          value={formatPKRCompact(meta.wonDealValue || 0)}
          icon={CheckCircle}
          color="green"
          subtitle={`${closedDeals.length} closed won clients`}
        />
        <StatCard
          title="Total Sales Received"
          value={formatPKRCompact(meta.totalActualRevenue || 0)}
          icon={DollarSign}
          color="navy"
          subtitle="All received payments (PKR)"
        />
        <StatCard
          title="Deals Count"
          value={deals.length}
          icon={TrendingUp}
          color="purple"
          subtitle="Opportunities in CRM"
        />
      </div>

      {/* View Switcher */}
      <div className="flex items-center gap-2 bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-200/80 dark:border-slate-800 w-fit">
        <button
          onClick={() => setViewMode('closed')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition ${
            viewMode === 'closed'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <ListChecks size={14} />
          Closed Clients ({closedDeals.length})
        </button>
        <button
          onClick={() => setViewMode('board')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition ${
            viewMode === 'board'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <LayoutGrid size={14} />
          Pipeline Board
        </button>
      </div>

      {viewMode === 'closed' ? (
        /* Closed Clients Table */
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
          {isLoading ? (
            <div className="py-12 text-center text-xs text-slate-400">Loading closed clients...</div>
          ) : closedDeals.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-500">No closed clients recorded yet.</p>
              <Button variant="primary" size="sm" icon={Plus} onClick={() => setIsClosedModalOpen(true)}>
                Add First Closed Client
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3.5 px-4">Client</th>
                    <th className="py-3.5 px-4">Project Name</th>
                    <th className="py-3.5 px-4">Project Timeline</th>
                    <th className="py-3.5 px-4">Total Amount</th>
                    <th className="py-3.5 px-4">Received</th>
                    <th className="py-3.5 px-4">Remaining</th>
                    <th className="py-3.5 px-4">Closed By</th>
                    <th className="py-3.5 px-4">Payment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {closedDeals.map((deal) => {
                    const agent = deal.closedBy || deal.owner;
                    const start = deal.projectStartDate || deal.linkedProject?.startDate || deal.closedAt || deal.createdAt;
                    const end = deal.projectEndDate || deal.linkedProject?.deadline || deal.expectedCloseDate;
                    const received = deal.actualRevenueReceived || 0;
                    const remaining = Math.max(0, (deal.value || 0) - received);

                    return (
                      <tr key={deal._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {deal.client?.name || deal.lead?.clientName || 'Client'}
                          </div>
                          {deal.client?.companyName && (
                            <div className="text-[11px] text-slate-500">{deal.client.companyName}</div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                            <Briefcase size={13} className="text-blue-600 shrink-0" />
                            <span>{deal.projectName || deal.title}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                            <Calendar size={12} className="text-slate-400" />
                            <span>
                              {start ? new Date(start).toLocaleDateString() : '—'} →{' '}
                              {end ? new Date(end).toLocaleDateString() : '—'}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-extrabold text-slate-900 dark:text-white">
                          {formatPKR(deal.value)}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-emerald-600 dark:text-emerald-400">
                          {formatPKR(received)}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-amber-600 dark:text-amber-400">
                          {formatPKR(remaining)}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {agent?.fullName || 'Agent'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <Badge status={deal.paymentStatus || 'unpaid'} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* Pipeline Board */
        <div className="flex gap-4 overflow-x-auto pb-6 select-none min-h-[550px]">
          {STAGES.map(({ key, title: stageTitle, color }) => {
            const stageDeals = deals.filter((d) => d.stage === key);
            const stageValue = stageDeals.reduce((sum, d) => sum + (d.value || 0), 0);

            return (
              <div
                key={key}
                className={`w-72 shrink-0 bg-slate-100/70 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-800 border-t-4 ${color} flex flex-col max-h-[75vh]`}
              >
                <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 bg-white/40 dark:bg-slate-800/40 rounded-t-xl flex items-center justify-between">
                  <div>
                    <span className="font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-200 block">
                      {stageTitle}
                    </span>
                    <span className="text-[11px] font-extrabold text-blue-600 dark:text-blue-400">
                      {formatPKRCompact(stageValue)}
                    </span>
                  </div>
                  <span className="w-5 h-5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-bold flex items-center justify-center">
                    {stageDeals.length}
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
                  {stageDeals.length === 0 ? (
                    <p className="text-xs text-slate-400 py-8 text-center">No deals in stage</p>
                  ) : (
                    stageDeals.map((deal) => {
                      const agent = deal.closedBy || deal.owner;
                      return (
                        <div
                          key={deal._id}
                          className="p-3.5 bg-white dark:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700 shadow-sm hover:shadow-md transition"
                        >
                          <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate mb-1">
                            {deal.projectName || deal.title}
                          </h4>
                          {deal.client && (
                            <p className="text-[11px] text-slate-500 truncate mb-2">
                              {deal.client.companyName || deal.client.name}
                            </p>
                          )}

                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                              {formatPKR(deal.value)}
                            </span>
                            <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 px-2 py-0.5 rounded-full">
                              {deal.probability}% Prob
                            </span>
                          </div>

                          <div className="pt-2 border-t border-slate-100 dark:border-slate-700 flex flex-col gap-0.5 text-[10px] text-slate-500">
                            <div className="flex items-center justify-between">
                              <span>Due: {new Date(deal.expectedCloseDate).toLocaleDateString()}</span>
                              <span className="font-semibold text-slate-700 dark:text-slate-300">
                                {agent?.fullName?.split(' ')[0] || 'User'}
                              </span>
                            </div>
                          </div>

                          <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-700/60 flex items-center gap-1">
                            <select
                              value={deal.stage}
                              onChange={(e) => handleUpdateStage(deal._id, e.target.value)}
                              className="w-full text-[10px] px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300"
                            >
                              <option value="qualification">Qualification</option>
                              <option value="proposal_sent">Proposal Sent</option>
                              <option value="negotiation">Negotiation</option>
                              <option value="won">Closed Won</option>
                              <option value="lost">Closed Lost</option>
                            </select>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Closed Client Modal */}
      <Modal
        isOpen={isClosedModalOpen}
        onClose={() => setIsClosedModalOpen(false)}
        title="Add Closed Client & Project"
        subtitle="Record closed deal, project dates, total amount (PKR), and initial received payment"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreateClosedClient} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Existing Client (Optional)
              </label>
              <select
                value={closedClientId}
                onChange={(e) => setClosedClientId(e.target.value)}
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              >
                <option value="">-- Or Enter New Client Below --</option>
                {clients.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} {c.companyName ? `(${c.companyName})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Closed By (Sales Agent)
              </label>
              <select
                value={closedAgentId}
                onChange={(e) => setClosedAgentId(e.target.value)}
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              >
                <option value="">Current User / Default</option>
                {employees.map((emp) => (
                  <option key={emp._id} value={emp._id}>
                    {emp.fullName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!closedClientId && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Client Name *
                </label>
                <input
                  type="text"
                  required={!closedClientId}
                  value={newClientName}
                  onChange={(e) => setNewClientName(e.target.value)}
                  placeholder="Client Name"
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Business Name
                </label>
                <input
                  type="text"
                  value={newClientCompany}
                  onChange={(e) => setNewClientCompany(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Phone Number
                </label>
                <input
                  type="text"
                  value={newClientPhone}
                  onChange={(e) => setNewClientPhone(e.target.value)}
                  placeholder="+92 300..."
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg dark:text-white"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Project Name *
            </label>
            <input
              type="text"
              required
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="e.g. E-Commerce Website & Mobile App"
              className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Total Amount (PKR) *
              </label>
              <input
                type="number"
                required
                min="0"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Initial Received (PKR)
              </label>
              <input
                type="number"
                min="0"
                value={initialReceived}
                onChange={(e) => setInitialReceived(e.target.value)}
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Remaining (PKR)
              </label>
              <div className="w-full px-3 py-2 text-xs md:text-sm bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-amber-600">
                {formatPKR(Math.max(0, Number(totalAmount || 0) - Number(initialReceived || 0)))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Project Start Date *
              </label>
              <input
                type="date"
                required
                value={projectStartDate}
                onChange={(e) => setProjectStartDate(e.target.value)}
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Project End Date *
              </label>
              <input
                type="date"
                required
                value={projectEndDate}
                onChange={(e) => setProjectEndDate(e.target.value)}
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={createProject}
              onChange={(e) => setCreateProject(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            Also add this to active Projects tracker (with initial & remaining payment tracking)
          </label>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="outline" size="sm" onClick={() => setIsClosedModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Save Closed Client
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create Pipeline Deal Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Create Pipeline Deal"
        subtitle="Forecast sales revenue opportunity in PKR"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateDeal} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Deal Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Custom CRM System"
              className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Value (PKR) *
              </label>
              <input
                type="number"
                required
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Probability (%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                value={probability}
                onChange={(e) => setProbability(e.target.value)}
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Linked Client
              </label>
              <select
                value={client}
                onChange={(e) => setClient(e.target.value)}
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              >
                <option value="">No Client (Prospect)</option>
                {clients.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.companyName || c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Deal Owner *
              </label>
              <select
                required
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              >
                <option value="">Select Employee</option>
                {employees.map((emp) => (
                  <option key={emp._id} value={emp._id}>
                    {emp.fullName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Stage
              </label>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value)}
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              >
                <option value="qualification">Qualification</option>
                <option value="proposal_sent">Proposal Sent</option>
                <option value="negotiation">Negotiation</option>
                <option value="won">Closed Won</option>
                <option value="lost">Closed Lost</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Expected Close Date *
              </label>
              <input
                type="date"
                required
                value={expectedCloseDate}
                onChange={(e) => setExpectedCloseDate(e.target.value)}
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="outline" size="sm" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Add Deal
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
