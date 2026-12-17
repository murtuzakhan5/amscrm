import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  PhoneCall,
  Plus,
  Search,
  Calendar,
  Building2,
  Mail,
  MessageSquare,
  Edit3,
  CheckCircle2,
  Clock,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import api from '../../services/api';
import { PageHeader } from '../../components/layout/PageHeader';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { StatCard } from '../../components/common/StatCard';

const STATUS_OPTIONS = [
  { value: 'follow_up_required', label: 'Follow-up Required' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'meeting_scheduled', label: 'Meeting Scheduled' },
  { value: 'proposal_sent', label: 'Proposal Sent' },
  { value: 'negotiation', label: 'Negotiation' },
  { value: 'in_future_interested', label: 'Future Interested' },
  { value: 'won', label: 'Closed Won' },
  { value: 'lost', label: 'Closed Lost' },
];

export const FollowUpClients = () => {
  const navigate = useNavigate();
  const [leads, setLeads] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('all'); // 'all' | 'due' | 'upcoming' | 'closed'

  // Add / Edit Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  // Form Fields
  const [clientName, setClientName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('follow_up_required');
  const [nextFollowUpDate, setNextFollowUpDate] = useState('');
  const [notes, setNotes] = useState('');

  // Quick Note / Reschedule Modal
  const [noteModalLead, setNoteModalLead] = useState(null);
  const [newNoteText, setNewNoteText] = useState('');
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [newStatus, setNewStatus] = useState('');

  const fetchFollowUps = async () => {
    try {
      setIsLoading(true);
      const res = await api.get('/leads?limit=200&sortBy=nextFollowUpDate&sortOrder=asc');
      setLeads(res.data.data || []);
    } catch (err) {
      toast.error('Failed to load follow-up clients');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchFollowUps();
  }, []);

  const resetForm = () => {
    setEditingLead(null);
    setClientName('');
    setPhoneNumber('');
    setCompanyName('');
    setEmail('');
    setStatus('follow_up_required');
    setNextFollowUpDate('');
    setNotes('');
  };

  const openAddModal = () => {
    resetForm();
    setIsModalOpen(true);
  };

  const openEditModal = (lead) => {
    setEditingLead(lead);
    setClientName(lead.clientName || '');
    setPhoneNumber(lead.phoneNumber || '');
    setCompanyName(lead.companyName || '');
    setEmail(lead.email || '');
    setStatus(lead.status || 'follow_up_required');
    setNextFollowUpDate(
      lead.nextFollowUpDate ? new Date(lead.nextFollowUpDate).toISOString().split('T')[0] : ''
    );
    setNotes('');
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!clientName.trim() || !phoneNumber.trim()) {
      toast.error('Name and Phone Number are required');
      return;
    }

    try {
      setIsSaving(true);
      if (editingLead) {
        await api.patch(`/leads/${editingLead._id}`, {
          clientName: clientName.trim(),
          phoneNumber: phoneNumber.trim(),
          companyName: companyName.trim(),
          email: email.trim(),
          status,
          nextFollowUpDate: nextFollowUpDate || null,
        });
        if (notes.trim()) {
          await api.post(`/leads/${editingLead._id}/notes`, { text: notes.trim() });
        }
        toast.success('Follow-up client updated!');
      } else {
        await api.post('/leads', {
          clientName: clientName.trim(),
          phoneNumber: phoneNumber.trim(),
          companyName: companyName.trim(),
          email: email.trim(),
          status,
          nextFollowUpDate: nextFollowUpDate || null,
          notes: notes.trim(),
          leadSource: 'Inbound Call',
          interestedService: 'Custom Software Development',
        });
        toast.success('Follow-up client added!');
      }
      setIsModalOpen(false);
      resetForm();
      fetchFollowUps();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save follow-up client');
    } finally {
      setIsSaving(false);
    }
  };

  const openQuickUpdate = (lead) => {
    setNoteModalLead(lead);
    setNewNoteText('');
    setRescheduleDate(
      lead.nextFollowUpDate ? new Date(lead.nextFollowUpDate).toISOString().split('T')[0] : ''
    );
    setNewStatus(lead.status || 'follow_up_required');
  };

  const handleQuickUpdate = async (e) => {
    e.preventDefault();
    if (!noteModalLead) return;
    try {
      setIsSaving(true);
      await api.patch(`/leads/${noteModalLead._id}`, {
        status: newStatus,
        nextFollowUpDate: rescheduleDate || null,
      });
      if (newNoteText.trim()) {
        await api.post(`/leads/${noteModalLead._id}/notes`, { text: newNoteText.trim() });
      }
      toast.success('Follow-up notes & date updated!');
      setNoteModalLead(null);
      fetchFollowUps();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update');
    } finally {
      setIsSaving(false);
    }
  };

  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const isDueOrOverdue = (lead) => {
    if (!lead.nextFollowUpDate) return false;
    if (lead.status === 'won' || lead.status === 'lost') return false;
    return new Date(lead.nextFollowUpDate) <= todayEnd;
  };

  const isOverdue = (lead) => {
    if (!lead.nextFollowUpDate) return false;
    if (lead.status === 'won' || lead.status === 'lost') return false;
    return new Date(lead.nextFollowUpDate) < todayStart;
  };

  const dueCount = leads.filter(isDueOrOverdue).length;
  const upcomingCount = leads.filter(
    (l) => l.nextFollowUpDate && new Date(l.nextFollowUpDate) > todayEnd && l.status !== 'won' && l.status !== 'lost'
  ).length;
  const wonCount = leads.filter((l) => l.status === 'won').length;

  const filteredLeads = leads.filter((lead) => {
    const matchesSearch =
      !search.trim() ||
      lead.clientName?.toLowerCase().includes(search.toLowerCase()) ||
      lead.phoneNumber?.toLowerCase().includes(search.toLowerCase()) ||
      lead.companyName?.toLowerCase().includes(search.toLowerCase()) ||
      lead.email?.toLowerCase().includes(search.toLowerCase());

    if (!matchesSearch) return false;
    if (tab === 'due') return isDueOrOverdue(lead);
    if (tab === 'upcoming') {
      return (
        lead.nextFollowUpDate &&
        new Date(lead.nextFollowUpDate) > todayEnd &&
        lead.status !== 'won' &&
        lead.status !== 'lost'
      );
    }
    if (tab === 'closed') return lead.status === 'won' || lead.status === 'lost';
    return true;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Follow-Up Clients"
        subtitle="Manage your client calls, discussion notes, statuses, and next follow-up dates"
        actions={
          <Button variant="primary" size="sm" icon={Plus} onClick={openAddModal}>
            Add Follow-Up Client
          </Button>
        }
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Clients"
          value={leads.length}
          icon={PhoneCall}
          color="blue"
          subtitle="In your follow-up list"
        />
        <StatCard
          title="Pending Follow-Ups"
          value={dueCount}
          icon={AlertCircle}
          color="red"
          subtitle="Due today or overdue"
        />
        <StatCard
          title="Upcoming Follow-Ups"
          value={upcomingCount}
          icon={Calendar}
          color="amber"
          subtitle="Scheduled ahead"
        />
        <StatCard
          title="Closed Won"
          value={wonCount}
          icon={CheckCircle2}
          color="green"
          subtitle="Converted deals"
        />
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: 'all', label: `All (${leads.length})` },
            { key: 'due', label: `Pending / Due (${dueCount})` },
            { key: 'upcoming', label: `Upcoming (${upcomingCount})` },
            { key: 'closed', label: 'Won / Lost' },
          ].map((item) => (
            <button
              key={item.key}
              onClick={() => setTab(item.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                tab === item.key
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, business..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
          />
        </div>
      </div>

      {/* Follow-Up Clients List */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="py-12 text-center text-xs text-slate-400">Loading follow-up clients...</div>
        ) : filteredLeads.length === 0 ? (
          <div className="py-12 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-500">No follow-up clients found.</p>
            <Button variant="primary" size="sm" icon={Plus} onClick={openAddModal}>
              Add Your First Follow-Up Client
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-4">Client & Business</th>
                  <th className="py-3.5 px-4">Phone & Email</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Last Conversation / Notes</th>
                  <th className="py-3.5 px-4">Next Follow-Up</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {filteredLeads.map((lead) => {
                  const latestNote =
                    lead.notes && lead.notes.length > 0
                      ? lead.notes[lead.notes.length - 1]?.text
                      : '';
                  const due = isDueOrOverdue(lead);
                  const overdue = isOverdue(lead);

                  return (
                    <tr
                      key={lead._id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition"
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900 dark:text-white text-xs md:text-sm">
                          {lead.clientName}
                        </div>
                        {lead.companyName && (
                          <div className="flex items-center gap-1 text-[11px] text-slate-500 mt-0.5">
                            <Building2 size={12} />
                            <span>{lead.companyName}</span>
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          <PhoneCall size={12} className="text-blue-600" />
                          <span>{lead.phoneNumber || '—'}</span>
                        </div>
                        {lead.email && (
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
                            <Mail size={11} />
                            <span>{lead.email}</span>
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <Badge status={lead.status} />
                      </td>

                      <td className="py-3.5 px-4 max-w-xs">
                        {latestNote ? (
                          <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2">
                            {latestNote}
                          </p>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">No notes added yet</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        {lead.nextFollowUpDate ? (
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                              overdue
                                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400'
                                : due
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            <Clock size={11} />
                            {new Date(lead.nextFollowUpDate).toLocaleDateString()}
                            {overdue ? ' (Overdue)' : due ? ' (Today)' : ''}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">Not set</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => openQuickUpdate(lead)}
                            className="px-2.5 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 font-bold text-[11px] hover:bg-blue-100 dark:hover:bg-blue-900/50 transition inline-flex items-center gap-1"
                            title="Add Note & Next Follow-Up Date"
                          >
                            <MessageSquare size={12} />
                            Log Note
                          </button>
                          <button
                            onClick={() => openEditModal(lead)}
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                            title="Edit Client"
                          >
                            <Edit3 size={13} />
                          </button>
                          <button
                            onClick={() => navigate(`/leads/${lead._id}`)}
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                            title="Full Lead Detail"
                          >
                            <ExternalLink size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Follow-Up Client Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingLead ? 'Edit Follow-Up Client' : 'Add Follow-Up Client'}
        subtitle="Record client phone number, name, optional business/email, conversation notes & next follow-up date"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Client Name *
              </label>
              <input
                type="text"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="e.g. Bilal Ahmed"
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Phone Number *
              </label>
              <input
                type="text"
                required
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="e.g. +92 300 1234567"
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Business Name (Optional)
              </label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Al-Noor Traders"
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Email (Optional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="client@example.com"
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Next Follow-Up Date
              </label>
              <input
                type="date"
                value={nextFollowUpDate}
                onChange={(e) => setNextFollowUpDate(e.target.value)}
                className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Notes (Kya baat hui hai?)
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Client se kya baat hui, kya requirement hai, kab dubara call karni hai..."
              className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="outline" size="sm" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={isSaving}>
              {editingLead ? 'Save Changes' : 'Add Client'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Quick Log Note & Reschedule Modal */}
      <Modal
        isOpen={Boolean(noteModalLead)}
        onClose={() => setNoteModalLead(null)}
        title={`Update Follow-Up: ${noteModalLead?.clientName || ''}`}
        subtitle="Add call discussion note, update status & set next follow-up date"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleQuickUpdate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Status
            </label>
            <select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value)}
              className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Next Follow-Up Date
            </label>
            <input
              type="date"
              value={rescheduleDate}
              onChange={(e) => setRescheduleDate(e.target.value)}
              className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              New Note (Aaj kya baat hui?)
            </label>
            <textarea
              rows={3}
              value={newNoteText}
              onChange={(e) => setNewNoteText(e.target.value)}
              placeholder="Write what was discussed with the client..."
              className="w-full px-3 py-2 text-xs md:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="outline" size="sm" onClick={() => setNoteModalLead(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={isSaving}>
              Save Update
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
