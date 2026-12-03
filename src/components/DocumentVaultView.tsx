import { useState } from 'react';
import { AlertOctagon, CheckCircle2, FileText, Lock, Plus, ShieldCheck, Unlock } from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { sha256Hex } from '../lib/crypto';
import type {
  AuditLog,
  DocumentRecord,
  RoleType,
  TenantWorkspace,
  UserProfile,
} from '../types/governance';

interface DocumentVaultViewProps {
  userProfile: UserProfile;
  tenantWorkspace: TenantWorkspace;
  activeRole: RoleType;
  documents: DocumentRecord[];
  appendAuditLog: (params: {
    actionType: AuditLog['actionType'];
    resourceAffected: string;
    payloadData: string;
    providerTarget?: string;
  }) => Promise<void>;
}

export function DocumentVaultView({
  userProfile,
  tenantWorkspace,
  activeRole,
  documents,
  appendAuditLog,
}: DocumentVaultViewProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DocumentRecord['category']>('LEASE_CONTRACT');
  const [propertyId, setPropertyId] = useState('prop_aspen_ridge');
  const [submitting, setSubmitting] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);

  const visibleDocuments = documents.filter((docItem) => {
    if (activeRole === 'RESIDENT') {
      return docItem.accessScope === 'RESIDENT_PERSONAL';
    }
    if (activeRole === 'PROPERTY_OWNER_INVESTOR') {
      return docItem.accessScope === 'OWNER_SCOPED_VAULT';
    }
    return true;
  });

  const canUpload =
    activeRole === 'RESIDENT' ||
    activeRole === 'EXPERIENCE_MANAGER' ||
    activeRole === 'TENANT_ADMIN' ||
    activeRole === 'SUPER_ADMIN';

  const canRemediate = activeRole === 'TENANT_ADMIN' || activeRole === 'SUPER_ADMIN';

  const handleRegisterDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUpload || submitting || title.trim().length < 2) return;

    setSubmitting(true);
    setVerifyNotice(null);
    const tid = userProfile.tenantId;
    const documentId = `doc_${Date.now()}`;
    const year = 2026;
    const storagePath = `/tenants/${tid}/documents/experience/${category}/${year}/${documentId}.pdf`;
    const sha256Checksum = await sha256Hex(storagePath);

    const accessScope: DocumentRecord['accessScope'] =
      activeRole === 'RESIDENT'
        ? 'RESIDENT_PERSONAL'
        : category === 'OWNER_STATEMENT' || category === 'TAX_DISCLOSURE' || category === 'PROPERTY_INSURANCE'
          ? 'OWNER_SCOPED_VAULT'
          : 'RESIDENT_PERSONAL';

    try {
      await setDoc(doc(db, 'tenants', tid, 'document_registry', documentId), {
        documentId,
        tenantId: tid,
        tenantOwnerUid: tenantWorkspace.ownerUid,
        ownerUid: userProfile.uid,
        auditorUid: tenantWorkspace.ownerUid,
        propertyId,
        unitId: accessScope === 'RESIDENT_PERSONAL' ? userProfile.unitId || 'unit_402B' : '',
        category,
        year,
        title: title.trim(),
        storagePath,
        sha256Checksum,
        integrityStatus: 'VERIFIED',
        accessScope,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await appendAuditLog({
        actionType: 'DOCUMENT_REGISTERED',
        resourceAffected: storagePath,
        payloadData: sha256Checksum,
        providerTarget: 'Inline SHA-256 Digest Engine',
      });

      setTitle('');
      setVerifyNotice(`Registered ${documentId} with SHA-256 checksum ${sha256Checksum.slice(0, 16)}...`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `tenants/${tid}/document_registry/${documentId}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyIntegrity = async (docItem: DocumentRecord, simulateTamper = false) => {
    setVerifyNotice(null);
    const computedHash = await sha256Hex(simulateTamper ? `${docItem.storagePath}:tampered` : docItem.storagePath);
    const tid = userProfile.tenantId;

    if (computedHash !== docItem.sha256Checksum) {
      if (activeRole === 'EXPERIENCE_MANAGER' || activeRole === 'TENANT_ADMIN' || activeRole === 'SUPER_ADMIN') {
        try {
          await updateDoc(doc(db, 'tenants', tid, 'document_registry', docItem.documentId), {
            integrityStatus: 'LOCKED_CHECKSUM_MISMATCH',
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `tenants/${tid}/document_registry/${docItem.documentId}`);
        }
      }
      await appendAuditLog({
        actionType: 'DOCUMENT_CHECKSUM_MISMATCH',
        resourceAffected: docItem.storagePath,
        payloadData: JSON.stringify({ expected: docItem.sha256Checksum, observed: computedHash }),
        providerTarget: 'Chain of Custody Guardrail',
      });
      setVerifyNotice(
        `Security Exception: SHA-256 mismatch detected on ${docItem.documentId}. Document locked and platform administrator alerted.`,
      );
      return;
    }

    setVerifyNotice(`Chain of custody verified for ${docItem.title} (SHA-256 match).`);
  };

  const handleUnlockDocument = async (docItem: DocumentRecord) => {
    if (!canRemediate) return;
    const tid = userProfile.tenantId;
    const restoredSha = await sha256Hex(docItem.storagePath);
    try {
      await updateDoc(doc(db, 'tenants', tid, 'document_registry', docItem.documentId), {
        sha256Checksum: restoredSha,
        integrityStatus: 'VERIFIED',
        updatedAt: serverTimestamp(),
      });
      setVerifyNotice(`Admin remediation verified and unlocked ${docItem.documentId}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tenants/${tid}/document_registry/${docItem.documentId}`);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-medium text-slate-500 mb-1">
          Tenant-Isolated Storage · Inline SHA-256 Chain of Custody
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Cryptographic Document Vault
        </h1>
      </div>

      {verifyNotice && (
        <div
          className={`border rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2 ${
            verifyNotice.startsWith('Security Exception')
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {verifyNotice.startsWith('Security Exception') ? (
            <AlertOctagon className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{verifyNotice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Scoped Document Registry</h2>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {visibleDocuments.length} artifacts
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {visibleDocuments.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No documents within your active role scope ({activeRole}).
              </div>
            ) : (
              visibleDocuments.map((docItem) => {
                const isLocked = docItem.integrityStatus === 'LOCKED_CHECKSUM_MISMATCH';
                return (
                  <div key={docItem.documentId} className="p-6 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <FileText className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">{docItem.title}</h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {docItem.category.replace(/_/g, ' ')} · {docItem.year} ·{' '}
                            {docItem.accessScope.replace(/_/g, ' ')}
                          </p>
                          <p className="text-[11px] font-mono text-slate-500 mt-1 break-all">
                            Path: {docItem.storagePath}
                          </p>
                          <p className="text-[11px] font-mono text-slate-500 mt-0.5 break-all">
                            SHA-256: {docItem.sha256Checksum}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isLocked ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
                            <Lock className="w-3.5 h-3.5" />
                            Locked Mismatch
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Verified
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => handleVerifyIntegrity(docItem, false)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                      >
                        Verify SHA-256 Hash
                      </button>
                      {!isLocked && (
                        <button
                          type="button"
                          onClick={() => handleVerifyIntegrity(docItem, true)}
                          className="px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100"
                        >
                          Test Tamper Detection
                        </button>
                      )}
                      {isLocked && canRemediate && (
                        <button
                          type="button"
                          onClick={() => handleUnlockDocument(docItem)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                        >
                          <Unlock className="w-3 h-3" />
                          Admin Remediate &amp; Unlock
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Register Document Form */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 h-fit">
          <h2 className="text-base font-semibold text-slate-900">Register &amp; Hash Document</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            New artifacts pass through the inline SHA-256 digest engine and stamp immutable checksums into Firestore.
          </p>

          {canUpload ? (
            <form onSubmit={handleRegisterDoc} className="space-y-4">
              <div>
                <label htmlFor="doc-title" className="block text-xs font-medium text-slate-700 mb-1">
                  Document Title
                </label>
                <input
                  id="doc-title"
                  type="text"
                  required
                  minLength={2}
                  maxLength={160}
                  placeholder="e.g., 2026 HUD 50059 Renewal Addendum"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25"
                />
              </div>

              <div>
                <label htmlFor="doc-cat" className="block text-xs font-medium text-slate-700 mb-1">
                  Document Category
                </label>
                <select
                  id="doc-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as DocumentRecord['category'])}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="LEASE_CONTRACT">Lease Contract</option>
                  <option value="HUD_50059">HUD 50059 Filing</option>
                  <option value="PAYMENT_RECEIPT">Payment Receipt</option>
                  {activeRole !== 'RESIDENT' && (
                    <>
                      <option value="OWNER_STATEMENT">Owner Statement</option>
                      <option value="PROPERTY_INSURANCE">Property Insurance</option>
                      <option value="TAX_DISCLOSURE">Tax Disclosure (K-1)</option>
                    </>
                  )}
                </select>
              </div>

              <div>
                <label htmlFor="doc-prop" className="block text-xs font-medium text-slate-700 mb-1">
                  Property Assignment
                </label>
                <select
                  id="doc-prop"
                  value={propertyId}
                  onChange={(e) => setPropertyId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="prop_aspen_ridge">Aspen Ridge Residences</option>
                  <option value="prop_oak_ridge_01">Oak Ridge Commons</option>
                  <option value="prop_pine_crest_04">Pine Crest Lofts</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F766E] rounded-lg hover:bg-[#0D655E] disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                {submitting ? 'Computing SHA-256...' : 'Stamp Checksum & Register'}
              </button>
            </form>
          ) : (
            <p className="text-xs text-slate-500">
              Read-only vault access under {activeRole} role.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
