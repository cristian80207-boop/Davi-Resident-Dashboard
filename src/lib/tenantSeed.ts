import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { sha256Hex } from './crypto';
import { db, handleFirestoreError, OperationType } from './firebase';

export async function seedTenantWorkspace(params: {
  tenantId: string;
  tenantName: string;
  ownerUid: string;
  ownerEmail: string;
  ownerName: string;
}): Promise<void> {
  const { tenantId, tenantName, ownerUid, ownerEmail, ownerName } = params;
  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);

  // 1. Tenant Root Workspace
  batch.set(doc(db, 'tenants', tenantId), {
    tenantId,
    name: tenantName,
    ownerUid,
    tier: 'FULL_SUITE_ADDON',
    unitCount: 620,
    pupmRateCents: 35,
    brandingDomain: 'experience.rollero.os',
    recertificationLeadDays: 120,
    distributionSlaDays: 8,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 2. Resident Profiles (Unit 402B & Unit 214A)
  batch.set(doc(db, 'tenants', tenantId, 'resident_profiles', 'res_unit_402B'), {
    residentId: 'res_unit_402B',
    tenantId,
    tenantOwnerUid: ownerUid,
    residentUid: ownerUid,
    managerUid: ownerUid,
    propertyId: 'prop_aspen_ridge',
    propertyName: 'Aspen Ridge Residences',
    unitId: 'unit_402B',
    fullName: ownerName || 'Elena Vasquez',
    email: ownerEmail,
    leaseStart: '2026-04-01',
    leaseEnd: '2027-03-31',
    monthlyRentCents: 245000,
    leaseStatus: 'RENEWAL_PENDING',
    programType: 'HUD_50059',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'tenants', tenantId, 'resident_profiles', 'res_unit_214A'), {
    residentId: 'res_unit_214A',
    tenantId,
    tenantOwnerUid: ownerUid,
    residentUid: 'usr_demo_res_214a',
    managerUid: ownerUid,
    propertyId: 'prop_oak_ridge_01',
    propertyName: 'Oak Ridge Commons',
    unitId: 'unit_214A',
    fullName: 'Marcus Chen',
    email: 'm.chen@example.com',
    leaseStart: '2026-06-01',
    leaseEnd: '2027-05-31',
    monthlyRentCents: 189000,
    leaseStatus: 'ACTIVE',
    programType: 'LIHTC',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 3. Owner / LP Profiles
  batch.set(doc(db, 'tenants', tenantId, 'owner_profiles', 'own_roaring_fork_lp'), {
    ownerId: 'own_roaring_fork_lp',
    tenantId,
    tenantOwnerUid: ownerUid,
    investorUid: ownerUid,
    entityName: 'Roaring Fork Capital Partners LP',
    ownershipPct: 68.5,
    accessibleProperties: ['prop_aspen_ridge', 'prop_oak_ridge_01', 'prop_pine_crest_04'],
    preferredDistributionMethod: 'ACH_WIRE',
    ytdDistributionsCents: 148200000,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 4. 120-Day Income & Asset Verification Cycles
  const releaseSha = await sha256Hex(`release:${tenantId}:vrf_2026_unit214A:${nowIso}`);
  const expires90 = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();

  batch.set(doc(db, 'tenants', tenantId, 'verifications_120day', 'vrf_2026_unit402B'), {
    verificationId: 'vrf_2026_unit402B',
    tenantId,
    tenantOwnerUid: ownerUid,
    residentUid: ownerUid,
    managerUid: ownerUid,
    propertyId: 'prop_aspen_ridge',
    unitId: 'unit_402B',
    residentName: ownerName || 'Elena Vasquez',
    daysRemaining: 118,
    dueDate: '2027-03-31',
    status: 'AWAITING_CONSENT',
    plaidStatus: 'BLOCKED_NO_CONSENT',
    argyleStatus: 'BLOCKED_NO_CONSENT',
    workNumberStatus: 'BLOCKED_NO_CONSENT',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'tenants', tenantId, 'verifications_120day', 'vrf_2026_unit214A'), {
    verificationId: 'vrf_2026_unit214A',
    tenantId,
    tenantOwnerUid: ownerUid,
    residentUid: 'usr_demo_res_214a',
    managerUid: ownerUid,
    propertyId: 'prop_oak_ridge_01',
    unitId: 'unit_214A',
    residentName: 'Marcus Chen',
    daysRemaining: 86,
    dueDate: '2027-02-28',
    status: 'CONSENT_SIGNED',
    consentReleaseId: 'rel_2026_unit214A',
    consentExpiresAt: expires90,
    plaidStatus: 'VERIFIED',
    argyleStatus: 'READY',
    workNumberStatus: 'READY',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'tenants', tenantId, 'verification_vault_releases', 'rel_2026_unit214A'), {
    releaseId: 'rel_2026_unit214A',
    tenantId,
    tenantOwnerUid: ownerUid,
    verificationId: 'vrf_2026_unit214A',
    residentUid: 'usr_demo_res_214a',
    unitId: 'unit_214A',
    signerFullName: 'Marcus Chen',
    authorizedProviders: ['Plaid Asset Verification', 'Argyle Direct Payroll', 'Equifax Work Number'],
    signatureDigestSha256: releaseSha,
    signedAtUtc: nowIso,
    expiresAtUtc: expires90,
    revoked: false,
    createdAt: serverTimestamp(),
  });

  // 5. Payment Ledgers (Tokenized & NACHA Validated)
  batch.set(doc(db, 'tenants', tenantId, 'payment_ledgers', 'pay_2026_12_402B'), {
    paymentId: 'pay_2026_12_402B',
    tenantId,
    tenantOwnerUid: ownerUid,
    residentUid: ownerUid,
    managerUid: ownerUid,
    propertyId: 'prop_aspen_ridge',
    unitId: 'unit_402B',
    amountCents: 245000,
    methodType: 'NACHA_ACH',
    tokenizedRef: 'plaid_tok_8841_chase',
    nachaValidationStatus: 'PLAID_INSTANT_VERIFIED',
    settlementRef: 'NACHA-20261201-9941',
    status: 'SETTLED',
    billingPeriod: '2026-12',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'tenants', tenantId, 'payment_ledgers', 'pay_2026_11_402B'), {
    paymentId: 'pay_2026_11_402B',
    tenantId,
    tenantOwnerUid: ownerUid,
    residentUid: ownerUid,
    managerUid: ownerUid,
    propertyId: 'prop_aspen_ridge',
    unitId: 'unit_402B',
    amountCents: 245000,
    methodType: 'TOKENIZED_CARD',
    tokenizedRef: 'stripe_pm_4242_tok',
    nachaValidationStatus: 'CARD_TOKENIZED',
    settlementRef: 'STRP-20261101-7102',
    status: 'SETTLED',
    billingPeriod: '2026-11',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 6. Owner KPI Snapshots & Statements
  batch.set(doc(db, 'tenants', tenantId, 'kpi_snapshots', 'kpi_aspen_2026_11'), {
    snapshotId: 'kpi_aspen_2026_11',
    tenantId,
    tenantOwnerUid: ownerUid,
    investorUid: ownerUid,
    auditorUid: ownerUid,
    propertyId: 'prop_aspen_ridge',
    propertyName: 'Aspen Ridge Residences',
    periodLabel: '2026-11',
    occupancyRatePct: 96.7,
    noiCents: 31450000,
    waltMonths: 10.4,
    grossRentCents: 46820000,
    operatingExpenseCents: 15370000,
    distributionAmountCents: 21800000,
    capitalCallStatus: 'NONE_ACTIVE',
    statementStatus: 'PUBLISHED',
    commentarySummary:
      'Aspen Ridge achieved 96.7% physical occupancy in November with steady winter leasing velocity and $314,500 in Net Operating Income. Distribution wire of $218,000 cleared within the 8-day SLA.',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'tenants', tenantId, 'kpi_snapshots', 'kpi_oak_2026_11'), {
    snapshotId: 'kpi_oak_2026_11',
    tenantId,
    tenantOwnerUid: ownerUid,
    investorUid: ownerUid,
    auditorUid: ownerUid,
    propertyId: 'prop_oak_ridge_01',
    propertyName: 'Oak Ridge Commons',
    periodLabel: '2026-11',
    occupancyRatePct: 94.2,
    noiCents: 28940000,
    waltMonths: 9.8,
    grossRentCents: 43900000,
    operatingExpenseCents: 14960000,
    distributionAmountCents: 19400000,
    capitalCallStatus: 'FUNDED',
    statementStatus: 'STAGED_FOR_APPROVAL',
    commentarySummary:
      'Oak Ridge Commons maintained 94.2% occupancy across LIHTC units while completing HVAC reserve upgrades. Package staged for Experience Manager sign-off.',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'tenants', tenantId, 'kpi_snapshots', 'kpi_pine_2026_11'), {
    snapshotId: 'kpi_pine_2026_11',
    tenantId,
    tenantOwnerUid: ownerUid,
    investorUid: ownerUid,
    auditorUid: ownerUid,
    propertyId: 'prop_pine_crest_04',
    propertyName: 'Pine Crest Lofts',
    periodLabel: '2026-11',
    occupancyRatePct: 97.4,
    noiCents: 35680000,
    waltMonths: 11.6,
    grossRentCents: 51200000,
    operatingExpenseCents: 15520000,
    distributionAmountCents: 24900000,
    capitalCallStatus: 'NONE_ACTIVE',
    statementStatus: 'PUBLISHED',
    commentarySummary:
      'Pine Crest Lofts led portfolio performance at 97.4% occupancy and 11.6-month WALT with zero open capital calls.',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 7. Maintenance Orders
  batch.set(doc(db, 'tenants', tenantId, 'maintenance_orders', 'ord_402B_hvac'), {
    orderId: 'ord_402B_hvac',
    tenantId,
    tenantOwnerUid: ownerUid,
    residentUid: ownerUid,
    managerUid: ownerUid,
    propertyId: 'prop_aspen_ridge',
    unitId: 'unit_402B',
    title: 'Smart thermostat calibration & filter replacement',
    category: 'HVAC',
    priority: 'ROUTINE',
    status: 'IN_PROGRESS',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 8. SHA-256 Document Registry
  const doc1Sha = await sha256Hex(`/tenants/${tenantId}/documents/experience/LEASE_CONTRACT/2026/doc_lease_402B.pdf`);
  const doc2Sha = await sha256Hex(`/tenants/${tenantId}/documents/experience/OWNER_STATEMENT/2026/doc_stmt_aspen_nov26.pdf`);
  const doc3Sha = await sha256Hex(`/tenants/${tenantId}/documents/experience/TAX_DISCLOSURE/2026/doc_k1_rollero_2026.pdf`);

  batch.set(doc(db, 'tenants', tenantId, 'document_registry', 'doc_lease_402B'), {
    documentId: 'doc_lease_402B',
    tenantId,
    tenantOwnerUid: ownerUid,
    ownerUid,
    auditorUid: ownerUid,
    propertyId: 'prop_aspen_ridge',
    unitId: 'unit_402B',
    category: 'LEASE_CONTRACT',
    year: 2026,
    title: 'Executed Residential Lease — Unit 402B',
    storagePath: `/tenants/${tenantId}/documents/experience/LEASE_CONTRACT/2026/doc_lease_402B.pdf`,
    sha256Checksum: doc1Sha,
    integrityStatus: 'VERIFIED',
    accessScope: 'RESIDENT_PERSONAL',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'tenants', tenantId, 'document_registry', 'doc_stmt_aspen_nov26'), {
    documentId: 'doc_stmt_aspen_nov26',
    tenantId,
    tenantOwnerUid: ownerUid,
    ownerUid,
    auditorUid: ownerUid,
    propertyId: 'prop_aspen_ridge',
    unitId: '',
    category: 'OWNER_STATEMENT',
    year: 2026,
    title: 'Aspen Ridge Monthly Distribution Statement (Nov 2026)',
    storagePath: `/tenants/${tenantId}/documents/experience/OWNER_STATEMENT/2026/doc_stmt_aspen_nov26.pdf`,
    sha256Checksum: doc2Sha,
    integrityStatus: 'VERIFIED',
    accessScope: 'OWNER_SCOPED_VAULT',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'tenants', tenantId, 'document_registry', 'doc_k1_rollero_2026'), {
    documentId: 'doc_k1_rollero_2026',
    tenantId,
    tenantOwnerUid: ownerUid,
    ownerUid,
    auditorUid: ownerUid,
    propertyId: 'prop_oak_ridge_01',
    unitId: '',
    category: 'TAX_DISCLOSURE',
    year: 2026,
    title: 'Schedule K-1 & Property Insurance Certificate (2026)',
    storagePath: `/tenants/${tenantId}/documents/experience/TAX_DISCLOSURE/2026/doc_k1_rollero_2026.pdf`,
    sha256Checksum: doc3Sha,
    integrityStatus: 'VERIFIED',
    accessScope: 'OWNER_SCOPED_VAULT',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 9. Immutable Append-Only Audit Logs
  const auditSha = await sha256Hex(`OWNER_STATEMENT_PUBLISHED:${tenantId}:kpi_aspen_2026_11:${nowIso}`);
  batch.set(doc(db, 'tenants', tenantId, 'audit_logs', 'log_init_statement_pub'), {
    logId: 'log_init_statement_pub',
    timestampUtc: nowIso,
    tenantId,
    tenantOwnerUid: ownerUid,
    auditorUid: ownerUid,
    managerUid: ownerUid,
    actorUid: ownerUid,
    actorRole: 'TENANT_ADMIN',
    actorIp: '192.0.2.10',
    actionType: 'OWNER_STATEMENT_PUBLISHED',
    resourceAffected: `/tenants/${tenantId}/kpi_snapshots/kpi_aspen_2026_11`,
    payloadSha256: auditSha,
    providerTarget: 'Roaring Fork Capital Partners LP',
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'tenants', tenantId, 'audit_logs', 'log_init_release_signed'), {
    logId: 'log_init_release_signed',
    timestampUtc: nowIso,
    tenantId,
    tenantOwnerUid: ownerUid,
    auditorUid: ownerUid,
    managerUid: ownerUid,
    actorUid: ownerUid,
    actorRole: 'RESIDENT',
    actorIp: '192.0.2.45',
    actionType: 'VERIFICATION_RELEASE_SIGNED',
    resourceAffected: `/tenants/${tenantId}/verifications_120day/vrf_2026_unit214A`,
    payloadSha256: releaseSha,
    providerTarget: 'Plaid / Argyle / Equifax Work Number',
    consentValidUntil: expires90,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `/tenants/${tenantId}`);
  }
}
