import { useState } from 'react';
import type { AuditLogItem } from '../fixtures';

interface AuditLogViewProps {
  logs: AuditLogItem[];
}

export function AuditLogView({ logs: _logs }: AuditLogViewProps) {
  const [adminFilter, setAdminFilter] = useState('all');
  const [actionFilter, setActionFilter] = useState('all');

  return (
    <div className="space-y-6" data-testid="audit-log-view">
      {/* Title & Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
            Audit Logs
          </h2>
          <p className="text-xs text-slate-500 font-medium mt-1">
            Permanent, read-only record of administrative actions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <div className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-700 shadow-2xs">
            <span>📅</span>
            <span>Last 7 Days</span>
          </div>

          <button
            type="button"
            className="px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <span>🎛️</span>
            <span>More Filters</span>
          </button>

          <button
            type="button"
            className="px-4 py-2 bg-[#053A35] hover:bg-[#032924] text-white font-extrabold text-xs rounded-xl transition-colors shadow-xs cursor-pointer border-none flex items-center gap-1.5"
          >
            <span>📥</span>
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 3 Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              TOTAL ACTIONS (7D)
            </span>
            <p className="font-heading font-black text-3xl text-slate-900">1,248</p>
            <p className="text-xs font-bold text-emerald-700 flex items-center gap-1">
              <span>↗</span>
              <span>+12% vs last week</span>
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center text-lg">
            📊
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              HIGH RISK ACTIONS
            </span>
            <p className="font-heading font-black text-3xl text-red-600">23</p>
            <p className="text-xs font-bold text-red-700 flex items-center gap-1">
              <span>⚠️</span>
              <span>Requires secondary review</span>
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-red-100 text-red-700 flex items-center justify-center text-lg">
            🚨
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              ACTIVE ADMINS
            </span>
            <p className="font-heading font-black text-3xl text-slate-900">14</p>
            <p className="text-xs font-bold text-slate-500">Across 3 regions</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center text-lg">
            👤
          </div>
        </div>
      </div>

      {/* Advanced Filters Drawer/Box */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm space-y-4">
        <h3 className="font-heading font-extrabold text-sm text-slate-900 flex items-center gap-2">
          <span>🎛️</span>
          <span>Advanced Filters</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs font-semibold text-slate-700">
          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
              Admin User
            </label>
            <select
              value={adminFilter}
              onChange={(e) => setAdminFilter(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
            >
              <option value="all">All Administrators</option>
              <option value="john">john.smith@sys</option>
              <option value="kumar">a.kumar@sys</option>
              <option value="yadav">s.yadav@sys</option>
            </select>
          </div>

          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
              Action Type
            </label>
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
            >
              <option value="all">All Actions</option>
              <option value="approve">Approve</option>
              <option value="update">Update</option>
              <option value="suspend">Suspend</option>
              <option value="batch">Batch</option>
            </select>
          </div>

          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
              Date Range
            </label>
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
              <span>📅</span>
              <span className="text-xs font-bold text-slate-800">Last 7 Days</span>
            </div>
          </div>

          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
              Severity
            </label>
            <div className="flex items-center gap-3 pt-1 text-xs font-bold">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" defaultChecked className="rounded text-[#053A35]" />
                <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded text-[10px]">
                  Info
                </span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" defaultChecked className="rounded text-[#053A35]" />
                <span className="bg-amber-100 text-amber-900 px-2 py-0.5 rounded text-[10px]">
                  Warn
                </span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" defaultChecked className="rounded text-[#053A35]" />
                <span className="bg-red-100 text-red-700 px-2 py-0.5 rounded text-[10px]">
                  Crit
                </span>
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Log Timeline Table (Exact Columns & Data from Screenshot) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="font-heading font-extrabold text-base text-slate-900 flex items-center gap-2">
            <span>📜</span>
            <span>Log Timeline</span>
          </h3>
          <div className="flex items-center gap-3 text-xs text-slate-500 font-semibold">
            <span>Showing 1-15 of 1,248</span>
            <div className="flex gap-1">
              <button type="button" className="px-2 py-0.5 bg-slate-100 rounded text-slate-700">
                &lt;
              </button>
              <button type="button" className="px-2 py-0.5 bg-slate-100 rounded text-slate-700">
                &gt;
              </button>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider">
                <th className="pb-3">Timestamp (UTC)</th>
                <th className="pb-3">Admin User</th>
                <th className="pb-3">Action Type</th>
                <th className="pb-3">Target Entity</th>
                <th className="pb-3">Details</th>
                <th className="pb-3 text-right">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-semibold">
              <tr>
                <td className="py-3.5 font-mono text-slate-500">2023-10-27 14:32:01</td>
                <td className="py-3.5">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-teal-100 text-teal-800 flex items-center justify-center font-bold text-[10px]">
                      JS
                    </div>
                    <span className="font-bold text-slate-900">john.smith@sys</span>
                  </div>
                </td>
                <td className="py-3.5">
                  <span className="bg-emerald-100 text-emerald-800 text-[10px] font-black px-2.5 py-0.5 rounded-full border border-emerald-200">
                    Approve
                  </span>
                </td>
                <td className="py-3.5 font-mono font-bold text-slate-700">SELLER-8921</td>
                <td className="py-3.5 text-slate-800 font-normal">
                  Approved seller KYC documents. Status changed to Active.
                </td>
                <td className="py-3.5 text-right font-mono text-slate-500">192.168.1.45</td>
              </tr>

              <tr>
                <td className="py-3.5 font-mono text-slate-500">2023-10-27 14:15:22</td>
                <td className="py-3.5">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-amber-100 text-amber-900 flex items-center justify-center font-bold text-[10px]">
                      AK
                    </div>
                    <span className="font-bold text-slate-900">a.kumar@sys</span>
                  </div>
                </td>
                <td className="py-3.5">
                  <span className="bg-amber-100 text-amber-900 text-[10px] font-black px-2.5 py-0.5 rounded-full border border-amber-200">
                    Update
                  </span>
                </td>
                <td className="py-3.5 font-mono font-bold text-slate-700">CAT-CEMENT</td>
                <td className="py-3.5 text-slate-800 font-normal">
                  Changed base category fee from 2.5% to 2.8%.
                </td>
                <td className="py-3.5 text-right font-mono text-slate-500">10.0.0.12</td>
              </tr>

              <tr>
                <td className="py-3.5 font-mono text-slate-500">2023-10-27 13:45:09</td>
                <td className="py-3.5">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-red-100 text-red-700 flex items-center justify-center font-bold text-[10px]">
                      SY
                    </div>
                    <span className="font-bold text-slate-900">s.yadav@sys</span>
                  </div>
                </td>
                <td className="py-3.5">
                  <span className="bg-red-100 text-red-700 text-[10px] font-black px-2.5 py-0.5 rounded-full border border-red-200">
                    Suspend
                  </span>
                </td>
                <td className="py-3.5 font-mono font-bold text-slate-700">USER-992A</td>
                <td className="py-3.5 text-slate-800 font-normal">
                  Suspended account due to suspicious bidding activity.
                </td>
                <td className="py-3.5 text-right font-mono text-slate-500">172.16.0.5</td>
              </tr>

              <tr>
                <td className="py-3.5 font-mono text-slate-500">2023-10-27 11:20:00</td>
                <td className="py-3.5">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center text-[10px]">
                      ⚙️
                    </div>
                    <span className="font-bold text-slate-900">SYS system_auto</span>
                  </div>
                </td>
                <td className="py-3.5">
                  <span className="bg-slate-100 text-slate-700 text-[10px] font-black px-2.5 py-0.5 rounded-full border border-slate-200">
                    Batch
                  </span>
                </td>
                <td className="py-3.5 font-mono font-bold text-slate-700">LISTING-ARCHIVE</td>
                <td className="py-3.5 text-slate-800 font-normal">
                  Archived 452 expired listings from past 30 days.
                </td>
                <td className="py-3.5 text-right font-mono text-slate-500">localhost</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
