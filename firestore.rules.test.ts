import { readFileSync } from 'node:fs';

/**
 * Phase 0: Dirty Dozen Security Rules Verification Spec
 * Validates that firestore.rules enforces all 12 adversarial invariants.
 */
const rules = readFileSync('firestore.rules', 'utf8');

const residentSection = rules.split('match /resident_profiles/{residentId}')[1]?.split('match /owner_profiles/{ownerId}')[0] ?? '';
const kpiSection = rules.split('match /kpi_snapshots/{snapshotId}')[1]?.split('match /maintenance_orders/{orderId}')[0] ?? '';
const auditSection = rules.split('match /audit_logs/{logId}')[1] ?? '';

const assertions: Array<{ name: string; check: boolean }> = [
  { name: 'Global default-deny catch-all present', check: rules.includes('allow read, write: if false;') },
  { name: 'Self-assigned role blocked on user creation', check: rules.includes("incoming().role == 'RESIDENT'") },
  { name: 'Bootstrapped admin requires email_verified == true', check: rules.includes('request.auth.token.email_verified == true') },
  { name: 'Audit logs strictly append-only (no update/delete)', check: auditSection.includes('allow update: if false;') && auditSection.includes('allow delete: if false;') },
  { name: 'Owner isolated from resident_profiles', check: residentSection.includes('isResident(tenantId)') && !residentSection.includes('isPropertyOwner') },
  { name: 'Resident isolated from kpi_snapshots', check: kpiSection.includes('isPropertyOwner(tenantId)') && !kpiSection.includes('isResident') },
  { name: 'ID poisoning regex guard present', check: rules.includes("id.matches('^[a-zA-Z0-9_\\\\-]+$')") },
  { name: 'SHA-256 checksum validation guard present', check: rules.includes("hash.matches('^[a-f0-9]{64}$')") },
  { name: 'Zero get()/exists() in allow list rules', check: !/allow list:[^\n]*\b(get|exists)\(/.test(rules) },
  { name: 'Temporal integrity enforced via request.time', check: rules.includes('incoming().createdAt == request.time') && rules.includes('incoming().updatedAt == request.time') },
  { name: '120-day consent release atomicity via existsAfter', check: rules.includes('existsAfter(/databases/$(database)/documents/tenants/$(tenantId)/verification_vault_releases/') },
  { name: 'Terminal status lock on maintenance and KPIs', check: rules.includes("existing().status != 'COMPLETED'") && rules.includes("existing().statementStatus != 'PUBLISHED'") },
];

let failed = 0;
for (const a of assertions) {
  if (!a.check) {
    console.error(`FAIL: ${a.name}`);
    failed++;
  } else {
    console.log(`PASS: ${a.name}`);
  }
}

if (failed > 0) {
  process.exit(1);
}
