import { useState } from 'react';
import { Building2, Check, KeyRound, ShieldCheck } from 'lucide-react';
import { formatCurrencyCents } from '../lib/crypto';
import {
  COMMERCIAL_TIERS,
  PORTFOLIO_PROPERTIES,
  ROLE_DEFINITIONS,
  type CommercialTier,
  type KpiSnapshot,
  type MaintenanceOrder,
  type NavSection,
  type PaymentLedger,
  type ResidentProfile,
  type RoleType,
  type TenantWorkspace,
  type UserProfile,
  type VerificationCycle,
} from '../types/governance';

interface OverviewViewProps {
  userProfile: UserProfile;
  tenantWorkspace: TenantWorkspace;
  activeRole: RoleType;
  residents: ResidentProfile[];
  verifications: VerificationCycle[];
  payments: PaymentLedger[];
  kpiSnapshots: KpiSnapshot[];
  maintenanceOrders: MaintenanceOrder[];
  onNavigate: (section: NavSection) => void;
  onUpdateTier: (tier: CommercialTier, unitCount: number, pupmRateCents: number) => Promise<void>;
}

export function OverviewView({
  userProfile,
  tenantWorkspace,
  activeRole,
  residents,
  verifications,
  payments,
  kpiSnapshots,
  maintenanceOrders,
  onNavigate,
  onUpdateTier,
}: OverviewViewProps) {
  const [savingTier, setSavingTier] = useState(false);
  const [unitDraft, setUnitDraft] = useState(tenantWorkspace.unitCount);
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});

  const isResidentOnly = activeRole === 'RESIDENT';
  const isOwnerOnly = activeRole === 'PROPERTY_OWNER_INVESTOR';
  const canEditTier = activeRole === 'SUPER_ADMIN' || activeRole === 'TENANT_ADMIN';

  const totalNoiCents = kpiSnapshots.reduce((acc, k) => acc + k.noiCents, 0);
  const avgOccupancy =
    kpiSnapshots.length > 0
      ? (kpiSnapshots.reduce((acc, k) => acc + k.occupancyRatePct, 0) / kpiSnapshots.length).toFixed(1)
      : '0.0';
  const totalDistributionsCents = kpiSnapshots.reduce((acc, k) => acc + k.distributionAmountCents, 0);
  const pendingVerifications = verifications.filter((v) => v.status !== 'COMPLETED').length;
  const openMaintenance = maintenanceOrders.filter((m) => m.status !== 'COMPLETED').length;
  const primaryResident = residents[0];

  const volumeDiscountPct = unitDraft >= 2501 ? 25 : unitDraft >= 501 ? 15 : 0;

  const handleSelectTier = async (tier: CommercialTier, pupmCents: number) => {
    if (!canEditTier || savingTier) return;
    setSavingTier(true);
    try {
      await onUpdateTier(tier, unitDraft, pupmCents);
    } finally {
      setSavingTier(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header Summary */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 mb-1">
            ROLLERO Assets LLC · Rollero OS Core · Davidson AI Portfolio Manager
          </p>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-slate-900">
            {tenantWorkspace.name}
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            {ROLE_DEFINITIONS[activeRole].scopeSummary}
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {!isOwnerOnly && (
            <button
              type="button"
              onClick={() => onNavigate('resident_portal')}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              Open Resident Portal
            </button>
          )}
          {!isResidentOnly && (
            <button
              type="button"
              onClick={() => onNavigate('owner_portal')}
              className="px-4 py-2 text-xs font-medium text-white bg-[#0F766E] rounded-lg hover:bg-[#0D655E] transition-colors whitespace-nowrap shrink-0"
            >
              Open Owner Analytics
            </button>
          )}
        </div>
      </div>

      {/* Role-Scoped 4-Column Metric Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {isResidentOnly ? (
          <>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Assigned Unit Lease</p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-2">
                {primaryResident ? primaryResident.unitId : userProfile.unitId || 'unit_402B'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {primaryResident ? `${primaryResident.propertyName} · ${primaryResident.programType}` : 'Active lease'}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Monthly Rent Obligation</p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-2">
                {primaryResident ? formatCurrencyCents(primaryResident.monthlyRentCents) : '$2,450'}
              </p>
              <p className="text-xs text-emerald-700 mt-1">{payments.length} settled ledger entries</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">120-Day Recertification</p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-amber-700 mt-2">
                {verifications[0] ? `${verifications[0].daysRemaining} days` : '118 days'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {verifications[0]?.status.replace(/_/g, ' ') || 'Awaiting consent'}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Open Maintenance Requests</p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-2">
                {openMaintenance}
              </p>
              <p className="text-xs text-slate-500 mt-1">Unit-level service queue</p>
            </div>
          </>
        ) : (
          <>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Aggregated Monthly NOI</p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-2">
                {formatCurrencyCents(totalNoiCents)}
              </p>
              <p className="text-xs text-slate-500 mt-1">Across {kpiSnapshots.length} active properties</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Portfolio Occupancy</p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-emerald-700 mt-2">
                {avgOccupancy}%
              </p>
              <p className="text-xs text-slate-500 mt-1">{tenantWorkspace.unitCount.toLocaleString()} managed units</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Staged &amp; Published Distributions</p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-2">
                {formatCurrencyCents(totalDistributionsCents)}
              </p>
              <p className="text-xs text-slate-500 mt-1">{tenantWorkspace.distributionSlaDays}-day SLA target</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">
                {isOwnerOnly ? 'Accessible Properties' : 'Active 120-Day Cycles'}
              </p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-2">
                {isOwnerOnly ? userProfile.accessibleProperties.length : pendingVerifications}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {isOwnerOnly ? 'Resident PII strictly isolated' : `${openMaintenance} open work orders`}
              </p>
            </div>
          </>
        )}
      </div>

      {/* Claims & Boundary Inspection + Portfolio Properties */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Active Token Claims &amp; Isolation</h2>
            <KeyRound className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            {ROLE_DEFINITIONS[activeRole].accessBoundary}
          </p>
          <pre className="text-xs font-mono bg-slate-900 text-slate-100 rounded-lg p-4 overflow-x-auto leading-relaxed">
            {JSON.stringify(
              {
                uid: userProfile.uid,
                tenant_id: userProfile.tenantId,
                role: activeRole,
                accessible_properties: userProfile.accessibleProperties,
                ...(activeRole === 'RESIDENT' ? { unit_id: userProfile.unitId || 'unit_402B' } : {}),
              },
              null,
              2,
            )}
          </pre>
          <div className="flex items-center gap-2 text-xs text-emerald-700 pt-1">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Multi-tenant Firestore path: /tenants/{userProfile.tenantId}/</span>
          </div>
        </div>

        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">Managed Portfolio Communities</h2>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              3 assets · 620 total units
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {PORTFOLIO_PROPERTIES.map((prop) => {
              const hasAccess =
                activeRole !== 'RESIDENT' || prop.propertyId === 'prop_aspen_ridge';
              return (
                <div
                  key={prop.propertyId}
                  className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50/40 flex flex-col"
                >
                  <div className="aspect-video bg-slate-100 relative overflow-hidden">
                    {!imageErrors[prop.propertyId] ? (
                      <img
                        src={prop.imageUrl}
                        alt={`${prop.name} multifamily community in ${prop.location}`}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setImageErrors((prev) => ({ ...prev, [prop.propertyId]: true }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100 text-slate-400 p-4">
                        <Building2 className="w-6 h-6 mb-1" />
                        <span className="text-xs font-medium text-slate-600">{prop.name}</span>
                      </div>
                    )}
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">{prop.name}</h3>
                      <p className="text-xs text-slate-500 mt-1">
                        {prop.location} · {prop.units} units
                      </p>
                      <p className="text-xs text-slate-600 mt-1">{prop.program}</p>
                    </div>
                    <div className="mt-3 pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
                      <span className="font-mono text-slate-500">{prop.propertyId}</span>
                      <span className={hasAccess ? 'text-emerald-700 font-medium' : 'text-slate-400'}>
                        {hasAccess ? 'In Scope' : 'Restricted'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Commercial Packaging & Tier Configurator */}
      {!isResidentOnly && !isOwnerOnly && (
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Rollero OS Commercial Packaging &amp; Tier Allocation
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Active tier: {tenantWorkspace.tier.replace(/_/g, ' ')} ·{' '}
                {volumeDiscountPct > 0
                  ? `${volumeDiscountPct}% volume discount eligible (${unitDraft} units)`
                  : 'Standard unit tier (<501 units)'}
              </p>
            </div>
            {canEditTier && (
              <div className="flex items-center gap-3">
                <label htmlFor="unit-count-input" className="text-xs font-medium text-slate-600 whitespace-nowrap">
                  Portfolio Units
                </label>
                <input
                  id="unit-count-input"
                  type="number"
                  min={1}
                  max={100000}
                  value={unitDraft}
                  onChange={(e) => setUnitDraft(Math.max(1, Number(e.target.value) || 1))}
                  className="w-24 px-3 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {COMMERCIAL_TIERS.map((tier) => {
              const isSelected = tenantWorkspace.tier === tier.id;
              const effectiveCents =
                tier.id === 'FULL_SUITE_ADDON'
                  ? Math.round(tier.pupmCents * (1 - volumeDiscountPct / 100))
                  : tier.pupmCents;
              const monthlyTotalCents = effectiveCents * unitDraft;

              return (
                <div
                  key={tier.id}
                  className={`border rounded-xl p-5 flex flex-col justify-between transition-colors ${
                    isSelected
                      ? 'border-[#0F766E] bg-[#0F766E]/[0.02]'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs text-slate-500">{tier.targetAudience}</p>
                        <h3 className="text-sm font-semibold text-slate-900 mt-0.5">{tier.name}</h3>
                      </div>
                      <span className="text-sm font-semibold font-mono tabular-nums text-slate-900 shrink-0">
                        {tier.rateLabel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-3 leading-relaxed">{tier.summary}</p>
                    <ul className="mt-4 space-y-1.5 text-xs text-slate-600">
                      {tier.limits.map((limit) => (
                        <li key={limit} className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-[#0F766E] shrink-0 mt-0.5" />
                          <span>{limit}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-200 flex items-center justify-between gap-2">
                    <span className="text-xs font-mono tabular-nums text-slate-600">
                      Est. {formatCurrencyCents(monthlyTotalCents)}/mo
                    </span>
                    {canEditTier ? (
                      <button
                        type="button"
                        disabled={isSelected || savingTier}
                        onClick={() => handleSelectTier(tier.id, effectiveCents)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                          isSelected
                            ? 'bg-slate-100 text-slate-500 cursor-default'
                            : 'bg-slate-900 text-white hover:bg-slate-800'
                        }`}
                      >
                        {isSelected ? 'Active Tier' : 'Activate Tier'}
                      </button>
                    ) : (
                      <span className="text-xs text-slate-500">
                        {isSelected ? 'Active' : 'Available'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
