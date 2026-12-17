import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { Percent, Users, DollarSign, CheckCircle2, RefreshCw } from 'lucide-react';
import api from '../../services/api';
import { PageHeader } from '../../components/layout/PageHeader';
import { StatCard } from '../../components/common/StatCard';
import { Button } from '../../components/common/Button';
import { formatPKR, formatPKRCompact } from '../../utils/currency';

export const Commissions = () => {
  const [agents, setAgents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [defaultRate, setDefaultRate] = useState(5);
  const [ratesByUser, setRatesByUser] = useState({});
  const [baseMode, setBaseMode] = useState('received'); // 'received' | 'contract'

  const fetchCommissions = async () => {
    try {
      setIsLoading(true);
      const res = await api.get('/reports/commissions');
      const data = res.data.data || [];
      setAgents(data);
      setRatesByUser((prev) => {
        const next = { ...prev };
        data.forEach((a) => {
          if (next[a._id] === undefined) next[a._id] = defaultRate;
        });
        return next;
      });
    } catch (err) {
      toast.error('Failed to load sales & commissions data');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCommissions();
  }, []);

  const applyRateToAll = () => {
    const rate = Number(defaultRate) || 0;
    const next = {};
    agents.forEach((a) => {
      next[a._id] = rate;
    });
    setRatesByUser(next);
    toast.success(`Applied ${rate}% commission rate to all users`);
  };

  const getRate = (id) => {
    const val = ratesByUser[id];
    return val !== undefined ? Number(val) || 0 : Number(defaultRate) || 0;
  };

  const getBaseAmount = (agent) =>
    baseMode === 'contract' ? agent.totalContractValue || 0 : agent.totalReceivedSales || 0;

  const totalClosedLeads = agents.reduce((s, a) => s + (a.closedLeadsCount || 0), 0);
  const totalSales = agents.reduce((s, a) => s + getBaseAmount(a), 0);
  const totalCommissionPayable = agents.reduce(
    (s, a) => s + (getBaseAmount(a) * getRate(a._id)) / 100,
    0
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales & Commission Calculator"
        subtitle="View closed leads & total sales per user, set commission % (e.g. 5%), and calculate payable amount in PKR"
        actions={
          <Button
            variant="outline"
            size="sm"
            icon={RefreshCw}
            onClick={fetchCommissions}
            isLoading={isLoading}
          >
            Refresh
          </Button>
        }
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          title="Total Closed Leads"
          value={totalClosedLeads}
          icon={CheckCircle2}
          color="green"
          subtitle="Across all sales users"
        />
        <StatCard
          title={baseMode === 'contract' ? 'Total Contract Sales' : 'Total Received Sales'}
          value={formatPKRCompact(totalSales)}
          icon={DollarSign}
          color="blue"
          subtitle="Commission calculation base"
        />
        <StatCard
          title="Total Commission Payable"
          value={formatPKR(Math.round(totalCommissionPayable))}
          icon={Percent}
          color="navy"
          subtitle="Total payout to team"
        />
      </div>

      {/* Controls Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
            Default Commission %:
          </label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min="0"
              max="100"
              step="0.5"
              value={defaultRate}
              onChange={(e) => setDefaultRate(e.target.value)}
              className="w-20 px-3 py-1.5 text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
            />
            <Button variant="primary" size="sm" onClick={applyRateToAll}>
              Apply {defaultRate || 0}% to All
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">Calculate on:</span>
          <button
            onClick={() => setBaseMode('received')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
              baseMode === 'received'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            Received Payments
          </button>
          <button
            onClick={() => setBaseMode('contract')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
              baseMode === 'contract'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            Total Contract Value
          </button>
        </div>
      </div>

      {/* Per-User Commission Table */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="py-12 text-center text-xs text-slate-400">Loading user sales...</div>
        ) : agents.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">No employees found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-4">User / Sales Agent</th>
                  <th className="py-3.5 px-4">Closed Leads</th>
                  <th className="py-3.5 px-4">Closed Deals</th>
                  <th className="py-3.5 px-4">Contract Value (PKR)</th>
                  <th className="py-3.5 px-4">Received Sales (PKR)</th>
                  <th className="py-3.5 px-4">Commission %</th>
                  <th className="py-3.5 px-4 text-right">Payable Amount (PKR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {agents.map((agent) => {
                  const rate = getRate(agent._id);
                  const base = getBaseAmount(agent);
                  const payable = Math.round((base * rate) / 100);

                  return (
                    <tr
                      key={agent._id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-blue-600/15 text-blue-600 flex items-center justify-center font-bold text-xs shrink-0">
                            {agent.fullName?.[0] || 'U'}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 dark:text-white">
                              {agent.fullName}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {agent.designation || agent.department} • {agent.employeeId}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-bold text-slate-800 dark:text-slate-200">
                        {agent.closedLeadsCount}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-slate-800 dark:text-slate-200">
                        {agent.closedDealsCount}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-700 dark:text-slate-300">
                        {formatPKR(agent.totalContractValue)}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-emerald-600 dark:text-emerald-400">
                        {formatPKR(agent.totalReceivedSales)}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.5"
                            value={rate}
                            onChange={(e) =>
                              setRatesByUser((prev) => ({
                                ...prev,
                                [agent._id]: e.target.value,
                              }))
                            }
                            className="w-16 px-2 py-1 text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg dark:text-white"
                          />
                          <span className="text-slate-400 font-bold">%</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <span className="inline-block px-3 py-1 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 font-extrabold text-xs md:text-sm">
                          {formatPKR(payable)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
