import { useState } from 'react';
import { Download, Lock, Search, Shield } from 'lucide-react';
import {
  RBAC_PERMISSION_MATRIX,
  type AuditLog,
  type RoleType,
} from '../types/governance';

interface GovernanceAuditViewProps {
  activeRole: RoleType;
  auditLogs: AuditLog[];
}

const ROLE_COLUMNS: Array<{ key: RoleType; label: string }> = [
  { key: 'SUPER_ADMIN', label: 'Super Admin' },
  { key: 'TENANT_ADMIN', label: 'Tenant Admin' },
  { key: 'EXPERIENCE_MANAGER', label: 'Experience Mgr' },
  { key: 'PROPERTY_OWNER_INVESTOR', label: 'Owner / LP' },
  { key: 'RESIDENT', label: 'Resident' },
  { key: 'AUDIT_OBSERVER', label: 'Audit Observer' },
];

export function GovernanceAuditView({ activeRole, auditLogs }: GovernanceAuditViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [actionFilter, setActionFilter] = useState<string>('ALL');
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);

  const canReadAuditLogs =
    activeRole === 'SUPER_ADMIN' ||
    activeRole === 'TENANT_ADMIN' ||
    activeRole === 'EXPERIENCE_MANAGER' ||
    activeRole === 'AUDIT_OBSERVER';

  const filteredLogs = auditLogs.filter((log) => {
    const matchesAction = actionFilter === 'ALL' || log.actionType === actionFilter;
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      log.logId.toLowerCase().includes(q) ||
      log.resourceAffected.toLowerCase().includes(q) ||
      log.actionType.toLowerCase().includes(q) ||
      (log.providerTarget || '').toLowerCase().includes(q);
    return matchesAction && matchesSearch;
  });

  const handleExportCsv = () => {
    const headers = ['logId', 'timestampUtc', 'tenantId', 'actorUid', 'actorRole', 'actionType', 'resourceAffected', 'payloadSha256'];
    const rows = filteredLogs.map((l) =>
      [l.logId, l.timestampUtc, l.tenantId, l.actorUid, l.actorRole, l.actionType, l.resourceAffected, l.payloadSha256]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(','),
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rollero_audit_logs_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-medium text-slate-500 mb-1">
          Rollero OS Core Architecture &amp; Compliance Standard
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          RBAC Permission Matrix &amp; Immutable Audit Trail
        </h1>
      </div>

      {/* RBAC Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#0F766E]" />
            <h2 className="text-sm font-semibold text-slate-900">Role-Based Access Control Matrix</h2>
          </div>
          <span className="text-xs text-slate-500">Highlighted column: {activeRole}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/60">
                <th className="py-3 px-6">Capability</th>
                {ROLE_COLUMNS.map((col) => (
                  <th
                    key={col.key}
                    className={`py-3 px-4 whitespace-nowrap ${
                      activeRole === col.key ? 'text-[#0F766E] font-semibold bg-[#0F766E]/[0.04]' : ''
                    }`}
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {RBAC_PERMISSION_MATRIX.map((row) => (
                <tr key={row.capability} className="hover:bg-slate-50/60">
                  <td className="py-3 px-6 font-medium text-slate-900">{row.capability}</td>
                  {ROLE_COLUMNS.map((col) => {
                    const val = row[col.key];
                    const isNoAccess = val === 'No Access';
                    return (
                      <td
                        key={col.key}
                        className={`py-3 px-4 whitespace-nowrap ${
                          activeRole === col.key ? 'bg-[#0F766E]/[0.04] font-medium' : ''
                        } ${isNoAccess ? 'text-slate-400' : 'text-slate-700'}`}
                      >
                        {val}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Append-Only Audit Log */}
      {!canReadAuditLogs ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
          <Lock className="w-5 h-5 text-red-700 mx-auto mb-2" />
          <h3 className="text-sm font-semibold text-slate-900">
            Audit Log Read Restricted ({activeRole})
          </h3>
          <p className="text-xs text-slate-600 mt-1">
            Per RBAC Matrix Section 4, Resident and Property Owner roles do not have access to system-wide audit logs.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Append-Only Audit Repository ({filteredLogs.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    placeholder="Filter logs..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25"
                  />
                </div>
                <select
                  aria-label="Filter action type"
                  value={actionFilter}
                  onChange={(e) => setActionFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="ALL">All Events</option>
                  <option value="VERIFICATION_RELEASE_SIGNED">Verification Releases</option>
                  <option value="THIRD_PARTY_OUTREACH_DISPATCHED">Provider Outreach</option>
                  <option value="OWNER_STATEMENT_PUBLISHED">Owner Statements</option>
                  <option value="PAYMENT_SETTLED">Payment Settled</option>
                  <option value="DOCUMENT_CHECKSUM_MISMATCH">Checksum Mismatch</option>
                  <option value="CUSTOM_CLAIM_MODIFIED">Claim / Tier Modified</option>
                </select>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download CSV
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-100 max-h-[440px] overflow-y-auto">
              {filteredLogs.map((log) => (
                <div
                  key={log.logId}
                  onClick={() => setSelectedLog(log)}
                  className={`px-6 py-3.5 cursor-pointer transition-colors ${
                    selectedLog?.logId === log.logId ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-xs font-mono font-semibold text-slate-900">
                      {log.actionType}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      {log.timestampUtc.slice(0, 19).replace('T', ' ')} UTC
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 truncate">
                    {log.actorRole} · {log.resourceAffected}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 h-fit">
            <h3 className="text-sm font-semibold text-slate-900">Mandatory Audit Event Schema</h3>
            <p className="text-xs text-slate-500">
              Updates and deletes are mathematically denied by Firestore security rules.
            </p>
            <pre className="text-[11px] font-mono bg-slate-900 text-slate-100 rounded-lg p-4 overflow-x-auto leading-relaxed">
              {JSON.stringify(
                selectedLog || filteredLogs[0] || { status: 'Select an audit log entry' },
                null,
                2,
              )}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
