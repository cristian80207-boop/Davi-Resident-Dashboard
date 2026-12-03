import { useState } from 'react';
import { CheckCircle2, Lock, Sparkles, TrendingUp } from 'lucide-react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatCurrencyCents } from '../lib/crypto';
import type {
  AuditLog,
  KpiSnapshot,
  OwnerProfile,
  RoleType,
  UserProfile,
} from '../types/governance';

interface OwnerPortalViewProps {
  userProfile: UserProfile;
  activeRole: RoleType;
  owners: OwnerProfile[];
  kpiSnapshots: KpiSnapshot[];
  appendAuditLog: (params: {
    actionType: AuditLog['actionType'];
    resourceAffected: string;
    payloadData: string;
    providerTarget?: string;
  }) => Promise<void>;
}

export function OwnerPortalView({
  userProfile,
  activeRole,
  owners,
  kpiSnapshots,
  appendAuditLog,
}: OwnerPortalViewProps) {
  const [draftingId, setDraftingId] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  if (activeRole === 'RESIDENT') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto mt-8">
        <div className="w-10 h-10 rounded-lg bg-red-50 text-red-700 flex items-center justify-center mx-auto mb-4">
          <Lock className="w-5 h-5" />
        </div>
        <h2 className="text-lg font-semibold text-slate-900">
          HTTP 403 Forbidden — Owner Analytics Isolated
        </h2>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          Per Governance Framework Section 2.2 and Section 5, <span className="font-mono">RESIDENT</span> roles are
          strictly barred from property-level financial ledgers, Net Operating Income (NOI), debt service metrics, and
          owner distribution schedules.
        </p>
      </div>
    );
  }

  const canStageOrPublish =
    activeRole === 'EXPERIENCE_MANAGER' || activeRole === 'TENANT_ADMIN' || activeRole === 'SUPER_ADMIN';
  const canUpdateDistributionPref =
    activeRole === 'PROPERTY_OWNER_INVESTOR' || activeRole === 'TENANT_ADMIN' || activeRole === 'SUPER_ADMIN';

  const ownerEntity = owners[0];

  const handleDraftAiCommentary = async (snap: KpiSnapshot) => {
    if (!canStageOrPublish || draftingId) return;
    setDraftingId(snap.snapshotId);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/owner-commentary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(snap),
      });
      const data = (await res.json()) as { commentary?: string; error?: string };
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Failed to draft owner commentary.');
      }

      const tid = userProfile.tenantId;
      await updateDoc(doc(db, 'tenants', tid, 'kpi_snapshots', snap.snapshotId), {
        commentarySummary: data.commentary,
        statementStatus: snap.statementStatus === 'DRAFT' ? 'STAGED_FOR_APPROVAL' : snap.statementStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to reach Owner Reporting Agent.');
    } finally {
      setDraftingId(null);
    }
  };

  const handlePublishStatement = async (snap: KpiSnapshot) => {
    if (!canStageOrPublish || publishingId || snap.statementStatus === 'PUBLISHED') return;
    setPublishingId(snap.snapshotId);
    const tid = userProfile.tenantId;
    try {
      await updateDoc(doc(db, 'tenants', tid, 'kpi_snapshots', snap.snapshotId), {
        statementStatus: 'PUBLISHED',
        updatedAt: serverTimestamp(),
      });
      await appendAuditLog({
        actionType: 'OWNER_STATEMENT_PUBLISHED',
        resourceAffected: `/tenants/${tid}/kpi_snapshots/${snap.snapshotId}`,
        payloadData: JSON.stringify({
          propertyId: snap.propertyId,
          periodLabel: snap.periodLabel,
          noiCents: snap.noiCents,
          distributionAmountCents: snap.distributionAmountCents,
        }),
        providerTarget: ownerEntity?.entityName || 'LP Investor Portal',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tenants/${tid}/kpi_snapshots/${snap.snapshotId}`);
    } finally {
      setPublishingId(null);
    }
  };

  const handleToggleDistributionMethod = async () => {
    if (!ownerEntity || !canUpdateDistributionPref) return;
    const tid = userProfile.tenantId;
    const nextMethod = ownerEntity.preferredDistributionMethod === 'ACH_WIRE' ? 'REINVEST' : 'ACH_WIRE';
    try {
      await updateDoc(doc(db, 'tenants', tid, 'owner_profiles', ownerEntity.ownerId), {
        preferredDistributionMethod: nextMethod,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tenants/${tid}/owner_profiles/${ownerEntity.ownerId}`);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 mb-1">
            Aggregated Entity Rollups · Zero Resident PII Exposure
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Owner &amp; Investor Performance Portal
          </h1>
        </div>
        {ownerEntity && (
          <div className="bg-white border border-slate-200 rounded-xl px-5 py-3 flex items-center gap-6">
            <div>
              <p className="text-xs text-slate-500">{ownerEntity.entityName}</p>
              <p className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                {ownerEntity.ownershipPct}% Equity · YTD {formatCurrencyCents(ownerEntity.ytdDistributionsCents)}
              </p>
            </div>
            {canUpdateDistributionPref && (
              <button
                type="button"
                onClick={handleToggleDistributionMethod}
                className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-700 whitespace-nowrap"
              >
                Payout: {ownerEntity.preferredDistributionMethod.replace(/_/g, ' ')}
              </button>
            )}
          </div>
        )}
      </div>

      {aiError && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-xs text-red-700">
          {aiError}
        </div>
      )}

      {/* Property Performance Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#0F766E]" />
            <h2 className="text-sm font-semibold text-slate-900">Property KPI &amp; Distribution Packages</h2>
          </div>
          <span className="text-xs font-mono text-slate-500">Period: 2026-11</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/60">
                <th className="py-3 px-6">Property</th>
                <th className="py-3 px-4 text-right">Occupancy</th>
                <th className="py-3 px-4 text-right">WALT</th>
                <th className="py-3 px-4 text-right">Gross Rent</th>
                <th className="py-3 px-4 text-right">NOI</th>
                <th className="py-3 px-4 text-right">Net Distribution</th>
                <th className="py-3 px-4">Capital Call</th>
                <th className="py-3 px-6">Statement Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {kpiSnapshots.map((snap) => (
                <tr key={snap.snapshotId} className="hover:bg-slate-50/70">
                  <td className="py-3 px-6 font-medium text-slate-900">{snap.propertyName}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">
                    {snap.occupancyRatePct.toFixed(1)}%
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {snap.waltMonths.toFixed(1)} mo
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {formatCurrencyCents(snap.grossRentCents)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatCurrencyCents(snap.noiCents)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                    {formatCurrencyCents(snap.distributionAmountCents)}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    {snap.capitalCallStatus.replace(/_/g, ' ')}
                  </td>
                  <td className="py-3 px-6 text-xs font-medium">
                    <span
                      className={
                        snap.statementStatus === 'PUBLISHED' ? 'text-emerald-700' : 'text-amber-700'
                      }
                    >
                      {snap.statementStatus.replace(/_/g, ' ')}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Monthly Statement Commentary & Staging Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {kpiSnapshots.map((snap) => (
          <div
            key={snap.snapshotId}
            className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-4"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">{snap.propertyName}</h3>
                <span className="text-xs font-mono text-slate-500">{snap.periodLabel}</span>
              </div>
              <p className="text-xs text-slate-600 mt-3 leading-relaxed">
                {snap.commentarySummary || 'No commentary drafted yet.'}
              </p>
            </div>

            {canStageOrPublish && (
              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2">
                {snap.statementStatus !== 'PUBLISHED' ? (
                  <>
                    <button
                      type="button"
                      disabled={draftingId === snap.snapshotId}
                      onClick={() => handleDraftAiCommentary(snap)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#0F766E]" />
                      {draftingId === snap.snapshotId ? 'Drafting...' : 'Draft AI Commentary'}
                    </button>
                    <button
                      type="button"
                      disabled={publishingId === snap.snapshotId}
                      onClick={() => handlePublishStatement(snap)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F766E] rounded-lg hover:bg-[#0D655E] disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {publishingId === snap.snapshotId ? 'Publishing...' : 'Publish Statement'}
                    </button>
                  </>
                ) : (
                  <span className="text-xs text-emerald-700 font-medium">
                    Published &amp; Locked in Audit Log
                  </span>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
