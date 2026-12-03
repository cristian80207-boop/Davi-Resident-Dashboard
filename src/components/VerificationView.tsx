import { useState } from 'react';
import { CheckCircle2, FileSignature, Lock, Send, ShieldAlert } from 'lucide-react';
import { doc, serverTimestamp, writeBatch, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { sha256Hex } from '../lib/crypto';
import type {
  AuditLog,
  RoleType,
  TenantWorkspace,
  UserProfile,
  VerificationCycle,
  VerificationRelease,
} from '../types/governance';

interface VerificationViewProps {
  userProfile: UserProfile;
  tenantWorkspace: TenantWorkspace;
  activeRole: RoleType;
  verifications: VerificationCycle[];
  releases: VerificationRelease[];
  appendAuditLog: (params: {
    actionType: AuditLog['actionType'];
    resourceAffected: string;
    payloadData: string;
    providerTarget?: string;
    consentValidUntil?: string;
  }) => Promise<void>;
}

const PROVIDER_OPTIONS = [
  'Plaid Asset Verification',
  'Argyle Direct Payroll',
  'Equifax Work Number',
  'Employer HR (Encrypted Fax)',
  'Financial Institution (Secure SMTP)',
];

export function VerificationView({
  userProfile,
  tenantWorkspace,
  activeRole,
  verifications,
  releases,
  appendAuditLog,
}: VerificationViewProps) {
  const [selectedCycleId, setSelectedCycleId] = useState<string | null>(null);
  const [signerName, setSignerName] = useState(userProfile.displayName || '');
  const [selectedProviders, setSelectedProviders] = useState<string[]>([
    'Plaid Asset Verification',
    'Argyle Direct Payroll',
    'Equifax Work Number',
  ]);
  const [submittingSign, setSubmittingSign] = useState(false);
  const [dispatchNotice, setDispatchNotice] = useState<string | null>(null);

  if (activeRole === 'PROPERTY_OWNER_INVESTOR') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto mt-8">
        <div className="w-10 h-10 rounded-lg bg-red-50 text-red-700 flex items-center justify-center mx-auto mb-4">
          <Lock className="w-5 h-5" />
        </div>
        <h2 className="text-lg font-semibold text-slate-900">
          HTTP 403 Forbidden — Income Verification Isolated
        </h2>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          Per Governance Framework Section 5, <span className="font-mono">PROPERTY_OWNER_INVESTOR</span> roles have
          zero access to raw income verification workflows, payroll connections, or signed resident consent releases.
        </p>
      </div>
    );
  }

  const canSignConsent =
    activeRole === 'RESIDENT' || activeRole === 'TENANT_ADMIN' || activeRole === 'SUPER_ADMIN';
  const canDispatchOutreach =
    activeRole === 'EXPERIENCE_MANAGER' || activeRole === 'TENANT_ADMIN' || activeRole === 'SUPER_ADMIN';

  const activeCycle = verifications.find((v) => v.verificationId === selectedCycleId) || verifications[0];

  const toggleProvider = (provider: string) => {
    setSelectedProviders((prev) =>
      prev.includes(provider) ? prev.filter((p) => p !== provider) : [...prev, provider],
    );
  };

  const handleSignRelease = async (cycle: VerificationCycle) => {
    if (!canSignConsent || submittingSign || selectedProviders.length === 0 || signerName.trim().length < 2) return;
    setSubmittingSign(true);
    setDispatchNotice(null);

    const tid = userProfile.tenantId;
    const releaseId = `rel_${cycle.unitId}_${Date.now()}`;
    const signedAtUtc = new Date().toISOString();
    const expiresAtUtc = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
    const signatureDigestSha256 = await sha256Hex(
      JSON.stringify({
        tenantId: tid,
        verificationId: cycle.verificationId,
        signerFullName: signerName.trim(),
        authorizedProviders: selectedProviders,
        signedAtUtc,
      }),
    );

    const batch = writeBatch(db);
    batch.set(doc(db, 'tenants', tid, 'verification_vault_releases', releaseId), {
      releaseId,
      tenantId: tid,
      tenantOwnerUid: tenantWorkspace.ownerUid,
      verificationId: cycle.verificationId,
      residentUid: cycle.residentUid,
      unitId: cycle.unitId,
      signerFullName: signerName.trim(),
      authorizedProviders: selectedProviders,
      signatureDigestSha256,
      signedAtUtc,
      expiresAtUtc,
      revoked: false,
      createdAt: serverTimestamp(),
    });

    batch.update(doc(db, 'tenants', tid, 'verifications_120day', cycle.verificationId), {
      status: 'CONSENT_SIGNED',
      consentReleaseId: releaseId,
      consentExpiresAt: expiresAtUtc,
      plaidStatus: 'READY',
      argyleStatus: 'READY',
      workNumberStatus: 'READY',
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      await appendAuditLog({
        actionType: 'VERIFICATION_RELEASE_SIGNED',
        resourceAffected: `/tenants/${tid}/verifications_120day/${cycle.verificationId}`,
        payloadData: signatureDigestSha256,
        providerTarget: selectedProviders.join(', '),
        consentValidUntil: expiresAtUtc,
      });
      setDispatchNotice(`Electronic Release signed (${releaseId}). 90-day consent window active.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `tenants/${tid}/verifications_120day/${cycle.verificationId}`);
    } finally {
      setSubmittingSign(false);
    }
  };

  const handleDispatchOutreach = async (cycle: VerificationCycle, channel: string) => {
    if (!canDispatchOutreach) return;
    const release = releases.find((r) => r.releaseId === cycle.consentReleaseId);
    if (!release || release.revoked || new Date(release.expiresAtUtc).getTime() <= Date.now()) {
      setDispatchNotice('Zero Unauthorized Outreach Blocked: Active unexpired resident release required.');
      return;
    }

    const tid = userProfile.tenantId;
    try {
      await updateDoc(doc(db, 'tenants', tid, 'verifications_120day', cycle.verificationId), {
        status: 'OUTREACH_DISPATCHED',
        plaidStatus: 'VERIFIED',
        argyleStatus: 'VERIFIED',
        workNumberStatus: 'VERIFIED',
        lastDispatchChannel: channel,
        updatedAt: serverTimestamp(),
      });
      await appendAuditLog({
        actionType: 'THIRD_PARTY_OUTREACH_DISPATCHED',
        resourceAffected: `/tenants/${tid}/verifications_120day/${cycle.verificationId}`,
        payloadData: JSON.stringify({ releaseId: release.releaseId, channel, unitId: cycle.unitId }),
        providerTarget: channel,
        consentValidUntil: release.expiresAtUtc,
      });
      setDispatchNotice(`Verification outreach dispatched via ${channel} under release ${release.releaseId}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tenants/${tid}/verifications_120day/${cycle.verificationId}`);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-medium text-slate-500 mb-1">
          HUD 50059 &amp; LIHTC Compliance · Zero Unauthorized Outreach Enforced
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          120-Day Income &amp; Asset Verification Pipeline
        </h1>
      </div>

      {dispatchNotice && (
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 text-xs font-medium text-slate-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#0F766E] shrink-0" />
          <span>{dispatchNotice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Verification Queue */}
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recertification Cycles</h2>
            <span className="text-xs font-mono text-slate-500">90-day consent expiration rule</span>
          </div>
          <div className="divide-y divide-slate-100">
            {verifications.map((cycle) => {
              const hasConsent = cycle.status !== 'AWAITING_CONSENT' && Boolean(cycle.consentReleaseId);
              return (
                <div
                  key={cycle.verificationId}
                  onClick={() => setSelectedCycleId(cycle.verificationId)}
                  className={`p-6 cursor-pointer transition-colors ${
                    activeCycle?.verificationId === cycle.verificationId ? 'bg-slate-50' : 'hover:bg-slate-50/60'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-900">{cycle.residentName}</h3>
                        <span className="text-xs font-mono text-slate-500">· {cycle.unitId}</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Due {cycle.dueDate} ({cycle.daysRemaining} days remaining) ·{' '}
                        <span className={hasConsent ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                          {cycle.status.replace(/_/g, ' ')}
                        </span>
                      </p>
                    </div>
                    <div className="text-xs font-mono text-slate-600">
                      {cycle.consentReleaseId ? `Release: ${cycle.consentReleaseId}` : 'No Signed Release'}
                    </div>
                  </div>

                  {/* Provider Gate Status */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4 pt-4 border-t border-slate-100 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600">Plaid Assets</span>
                      <span
                        className={`font-mono ${
                          cycle.plaidStatus === 'BLOCKED_NO_CONSENT' ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {cycle.plaidStatus === 'BLOCKED_NO_CONSENT' ? 'BLOCKED' : cycle.plaidStatus}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600">Argyle Payroll</span>
                      <span
                        className={`font-mono ${
                          cycle.argyleStatus === 'BLOCKED_NO_CONSENT' ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {cycle.argyleStatus === 'BLOCKED_NO_CONSENT' ? 'BLOCKED' : cycle.argyleStatus}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600">Work Number</span>
                      <span
                        className={`font-mono ${
                          cycle.workNumberStatus === 'BLOCKED_NO_CONSENT' ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {cycle.workNumberStatus === 'BLOCKED_NO_CONSENT' ? 'BLOCKED' : cycle.workNumberStatus}
                      </span>
                    </div>
                  </div>

                  {/* Dispatch Actions (Only unlocked after consent) */}
                  {canDispatchOutreach && (
                    <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                      {!hasConsent ? (
                        <span className="inline-flex items-center gap-1.5 text-xs text-amber-700">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Outreach disabled until resident executes signed release form.
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDispatchOutreach(cycle, 'Plaid + Argyle + Work Number API');
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F766E] rounded-lg hover:bg-[#0D655E]"
                          >
                            <Send className="w-3 h-3" />
                            Dispatch Primary APIs
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDispatchOutreach(cycle, 'Encrypted Fax + Secure SMTP');
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                          >
                            Encrypted Fax / SMTP
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Electronic Release Sign-Off Panel */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 h-fit">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Electronic Release &amp; Consent
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Target: {activeCycle ? `${activeCycle.residentName} (${activeCycle.unitId})` : 'Select cycle'}
              </p>
            </div>
            <FileSignature className="w-5 h-5 text-slate-400 shrink-0" />
          </div>

          {activeCycle?.status === 'AWAITING_CONSENT' && canSignConsent ? (
            <div className="space-y-4">
              <div>
                <p className="text-xs font-medium text-slate-700 mb-2">
                  Enumerated Third-Party Providers
                </p>
                <div className="space-y-2">
                  {PROVIDER_OPTIONS.map((prov) => (
                    <label key={prov} className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedProviders.includes(prov)}
                        onChange={() => toggleProvider(prov)}
                        className="rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
                      />
                      <span>{prov}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="signer-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Resident Digital Signature (Full Legal Name)
                </label>
                <input
                  id="signer-name"
                  type="text"
                  value={signerName}
                  onChange={(e) => setSignerName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25"
                />
              </div>

              <p className="text-xs text-slate-500 leading-relaxed">
                By signing, a SHA-256 signature digest is permanently logged to the immutable audit trail. Consent
                expires automatically after 90 days or cycle completion.
              </p>

              <button
                type="button"
                disabled={submittingSign || selectedProviders.length === 0}
                onClick={() => handleSignRelease(activeCycle)}
                className="w-full px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors"
              >
                {submittingSign ? 'Hashing & Recording Consent...' : 'Execute Digital Release'}
              </button>
            </div>
          ) : (
            <div className="space-y-3 text-xs text-slate-600">
              <p className="font-medium text-emerald-700">
                Active Consent Vault Record Verified
              </p>
              {releases
                .filter((r) => r.verificationId === activeCycle?.verificationId)
                .map((rel) => (
                  <div key={rel.releaseId} className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5">
                    <p className="font-mono text-slate-900">{rel.releaseId}</p>
                    <p>Signer: {rel.signerFullName}</p>
                    <p className="font-mono text-[11px] break-all text-slate-500">
                      SHA-256: {rel.signatureDigestSha256}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500">
                      Expires: {rel.expiresAtUtc.slice(0, 10)}
                    </p>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
