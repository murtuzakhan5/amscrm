import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import {
  Briefcase,
  Plus,
  Calendar,
  DollarSign,
  CheckCircle2,
  Clock,
  Wallet,
} from 'lucide-react';
import api from '../../services/api';
import { PageHeader } from '../../components/layout/PageHeader';
import { DataTable } from '../../components/tables/DataTable';
import { StatCard } from '../../components/common/StatCard';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { formatPKR, formatPKRCompact } from '../../utils/currency';

export const Projects = () => {
  const [projects, setProjects] = useState([]);
  const [summary, setSummary] = useState({});
  const [clients, setClients] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Create Project Form state
  const [projectName, setProjectName] = useState('');
  const [clientId, setClientId] = useState('');
  const [projectManagerId, setProjectManagerId] = useState('');
  const [salesAgentId, setSalesAgentId] = useState('');
  const [budget, setBudget] = useState(100000);
  const [initialAmountReceived, setInitialAmountReceived] = useState(50000);
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [deadline, setDeadline] = useState('');
  const [description, setDescription] = useState('');

  // Record Payment Modal state
  const [paymentProject, setPaymentProject] = useState(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentType, setPaymentType] = useState('completion');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [markCompleted, setMarkCompleted] = useState(true);
  const [isSavingPayment, setIsSavingPayment] = useState(false);

  const fetchProjects = async () => {
    try {
      setIsLoading(true);
      const res = await api.get('/projects?limit=100');
      setProjects(res.data.data || []);
      setSummary(res.data.meta?.summary || {});
    } catch (err) {
      toast.error('Failed to load projects');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchHelpers = async () => {
    try {
      const [cRes, eRes] = await Promise.all([
        api.get('/clients?limit=100'),
        api.get('/employees?limit=100'),
      ]);
      setClients(cRes.data.data || []);
      setEmployees(eRes.data.data || []);
    } catch (err) {}
  };

  useEffect(() => {
    fetchProjects();
    fetchHelpers();
  }, []);

  const handleCreateProject = async (e) => {
    e.preventDefault();
    try {
      await api.post('/projects', {
        projectName,
        client: clientId,
        projectManager: projectManagerId,
        salesAgent: salesAgentId || projectManagerId,
        budget: Number(budget),
        initialAmountReceived: Number(initialAmountReceived),
        currency: 'PKR',
        startDate,
        deadline,
        status: 'in_progress',
        description,
      });
      toast.success('Project created & initial payment synced to Total Sales!');
      setIsModalOpen(false);
      setProjectName('');
      setClientId('');
      setProjectManagerId('');
      setSalesAgentId('');
      setBudget(100000);
      setInitialAmountReceived(50000);
      setDeadline('');
      setDescription('');
      fetchProjects();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create project');
    }
  };

  const openPaymentModal = (project) => {
    const totalRec =
      (project.initialAmountReceived || 0) + (project.completionPaymentReceived || 0);
    const remaining = Math.max(0, (project.budget || 0) - totalRec);
    setPaymentProject(project);
    setPaymentAmount(remaining > 0 ? String(remaining) : '');
    setPaymentType('completion');
    setPaymentNotes('');
    setMarkCompleted(true);
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!paymentProject) return;
    try {
      setIsSavingPayment(true);
      await api.post(`/projects/${paymentProject._id}/payments`, {
        amount: Number(paymentAmount),
        type: paymentType,
        notes: paymentNotes,
        markCompleted,
      });
      toast.success('Payment recorded and added to Total Sales!');
      setPaymentProject(null);
      fetchProjects();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to record payment');
    } finally {
      setIsSavingPayment(false);
    }
  };

  const columns = [
    {
      header: 'Project & Client',
      accessorKey: 'projectName',
      cell: ({ row }) => (
        <div className="min-w-0">
          <span className="font-bold text-slate-800 dark:text-white block truncate text-xs md:text-sm">
            {row.original.projectName}
          </span>
          {row.original.client && (
            <span className="text-xs text-slate-500 truncate block">
              {row.original.client?.companyName || row.original.client?.name}
            </span>
          )}
        </div>
      ),
    },
    {
      header: 'Timeline (Start → End)',
      accessorKey: 'deadline',
      cell: ({ row }) => (
        <div className="text-xs text-slate-600 dark:text-slate-300 space-y-0.5">
          <div>
            Start:{' '}
            <span className="font-semibold">
              {row.original.startDate
                ? new Date(row.original.startDate).toLocaleDateString()
                : '—'}
            </span>
          </div>
          <div>
            End:{' '}
            <span className="font-bold text-slate-800 dark:text-white">
              {new Date(row.original.deadline).toLocaleDateString()}
            </span>
          </div>
        </div>
      ),
    },
    {
      header: 'Total Amount',
      accessorKey: 'budget',
      cell: ({ row }) => (
        <span className="text-xs font-extrabold text-slate-900 dark:text-white">
          {formatPKR(row.original.budget || 0)}
        </span>
      ),
    },
    {
      header: 'Initial Received',
      accessorKey: 'initialAmountReceived',
      cell: ({ row }) => (
        <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
          {formatPKR(row.original.initialAmountReceived || 0)}
        </span>
      ),
    },
    {
      header: 'Completion / Remaining',
      id: 'remainingPayment',
      cell: ({ row }) => {
        const budgetVal = row.original.budget || 0;
        const initRec = row.original.initialAmountReceived || 0;
        const compRec = row.original.completionPaymentReceived || 0;
        const remaining = Math.max(0, budgetVal - initRec - compRec);
        return (
          <div className="text-xs">
            <div className="font-bold text-amber-600 dark:text-amber-400">
              Due: {formatPKR(remaining)}
            </div>
            {compRec > 0 && (
              <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                After-comp paid: {formatPKR(compRec)}
              </div>
            )}
          </div>
        );
      },
    },
    {
      header: 'Status',
      accessorKey: 'status',
      cell: ({ row }) => <Badge status={row.original.status} />,
    },
    {
      header: 'Payments',
      id: 'actions',
      cell: ({ row }) => (
        <button
          onClick={() => openPaymentModal(row.original)}
          className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 font-bold text-[11px] hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition inline-flex items-center gap-1"
        >
          <Wallet size={12} />
          Receive Payment
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Projects & Payment Tracker"
        subtitle="Track running projects, end dates, initial received amounts, and post-completion payments (PKR)"
        actions={
          <Button
            variant="primary"
            size="sm"
            icon={Plus}
            onClick={() => setIsModalOpen(true)}
          >
            New Project
          </Button>
        }
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Running Projects"
          value={summary.activeProjects || 0}
          icon={Clock}
          color="blue"
          subtitle={`${summary.completedProjects || 0} completed`}
        />
        <StatCard
          title="Total Projects Value"
          value={formatPKRCompact(summary.totalBudget || 0)}
          icon={Briefcase}
          color="navy"
          subtitle="Combined contract value"
        />
        <StatCard
          title="Total Received (In Sales)"
          value={formatPKRCompact(summary.totalReceived || 0)}
          icon={CheckCircle2}
          color="green"
          subtitle={`Initial: ${formatPKRCompact(summary.totalInitialReceived || 0)}`}
        />
        <StatCard
          title="Pending (Post-Completion)"
          value={formatPKRCompact(summary.totalRemaining || 0)}
          icon={DollarSign}
          color="amber"
          subtitle="To be collected"
        />
      </div>

      <DataTable
        columns={columns}
        data={projects}
        isLoading={isLoading}
        searchPlaceholder="Search projects by name, client..."
      />

      {/* Create Project Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Create New Project"
        subtitle="Configure project dates, total PKR amount, and initial advance received"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreateProject} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Project Name *
            </label>
            <input
              type="text"
              required
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="e.g. E-Commerce Store & Admin Panel"
              className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Client Account *
              </label>
              <select
                required
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              >
                <option value="">Select Client</option>
                {clients.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.companyName ? `${c.companyName} (${c.name})` : c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Project Manager *
              </label>
              <select
                required
                value={projectManagerId}
                onChange={(e) => setProjectManagerId(e.target.value)}
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              >
                <option value="">Select Manager</option>
                {employees.map((emp) => (
                  <option key={emp._id} value={emp._id}>
                    {emp.fullName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Sales Agent
              </label>
              <select
                value={salesAgentId}
                onChange={(e) => setSalesAgentId(e.target.value)}
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              >
                <option value="">Same as Manager</option>
                {employees.map((emp) => (
                  <option key={emp._id} value={emp._id}>
                    {emp.fullName}
                  </option>
                ))}
              </select>
            </div>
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
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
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
                value={initialAmountReceived}
                onChange={(e) => setInitialAmountReceived(e.target.value)}
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                After Completion (PKR)
              </label>
              <div className="w-full px-3 py-2 text-xs md:text-sm bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-amber-600">
                {formatPKR(Math.max(0, Number(budget || 0) - Number(initialAmountReceived || 0)))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Start Date *
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                End Date / Deadline *
              </label>
              <input
                type="date"
                required
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Project Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Scope, deliverables..."
              className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="outline" size="sm" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Create Project
            </Button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        isOpen={Boolean(paymentProject)}
        onClose={() => setPaymentProject(null)}
        title={`Record Payment: ${paymentProject?.projectName || ''}`}
        subtitle="Received payments automatically sync to Total Sales"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-500">Total Project Amount:</span>
              <span className="font-bold text-slate-900 dark:text-white">
                {formatPKR(paymentProject?.budget || 0)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Already Received:</span>
              <span className="font-bold text-emerald-600">
                {formatPKR(
                  (paymentProject?.initialAmountReceived || 0) +
                    (paymentProject?.completionPaymentReceived || 0)
                )}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Payment Type
              </label>
              <select
                value={paymentType}
                onChange={(e) => setPaymentType(e.target.value)}
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              >
                <option value="completion">Completion / Final Payment</option>
                <option value="milestone">Milestone Payment</option>
                <option value="initial">Initial Advance</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Amount (PKR) *
              </label>
              <input
                type="number"
                required
                min="1"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={markCompleted}
              onChange={(e) => setMarkCompleted(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            Mark project as Completed (100%)
          </label>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Payment Notes
            </label>
            <input
              type="text"
              value={paymentNotes}
              onChange={(e) => setPaymentNotes(e.target.value)}
              placeholder="e.g. Bank transfer / Meezan Bank"
              className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="outline" size="sm" onClick={() => setPaymentProject(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={isSavingPayment}>
              Save & Sync to Sales
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
