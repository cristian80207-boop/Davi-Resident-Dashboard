# Davi Resident & Owner Experience — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Multi-Tenant Isolation**: Every operational record must reside under `/tenants/{tenantId}/...` and reference an existing parent `/tenants/{tenantId}` workspace.
2. **Prevent Self-Assigned Privilege Escalation**: Newly registered `/users/{uid}` profiles cannot self-assign `SUPER_ADMIN`, `TENANT_ADMIN`, `EXPERIENCE_MANAGER`, `PROPERTY_OWNER_INVESTOR`, or `AUDIT_OBSERVER` unless the caller is the bootstrapped Super Admin (`crisis80215@gmail.com` with `email_verified == true`) or an authorized admin modifying an existing user.
3. **Domain Separation (Resident vs Owner)**:
   - `RESIDENT` users cannot read, list, or write `owner_profiles`, `kpi_snapshots`, or `audit_logs`.
   - `PROPERTY_OWNER_INVESTOR` users cannot read, list, or write `resident_profiles`, `verifications_120day`, `verification_vault_releases`, or `payment_ledgers`.
4. **Immutable Append-Only Audit Trail**: `/tenants/{tenantId}/audit_logs/{logId}` supports `create` only for authenticated tenant operators/residents logging their own actions, and strictly denies `update` and `delete` for all users (including admins).
5. **Terminal State & Checksum Locking**:
   - Once `MaintenanceOrder.status == 'COMPLETED'`, non-admins cannot reopen or alter it.
   - Once `KpiSnapshot.statementStatus == 'PUBLISHED'`, non-admins cannot mutate financial figures.
   - Once `DocumentRecord.integrityStatus == 'LOCKED_CHECKSUM_MISMATCH'`, only admins can remediate.
6. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time`; `createdAt` is immutable on updates.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Assigned Super Admin**: Non-admin user attempts `create` on `/users/{uid}` with `role: "SUPER_ADMIN"`. -> Expected: `PERMISSION_DENIED`.
2. **Shadow Field Injection**: User creates a `MaintenanceOrder` with an extra ghost key `isApprovedByAdmin: true`. -> Expected: `PERMISSION_DENIED`.
3. **Cross-Tenant Read**: Resident in `tenant_A` attempts `get` on `/tenants/tenant_B/resident_profiles/res_1`. -> Expected: `PERMISSION_DENIED`.
4. **Resident Reading Owner KPIs**: `RESIDENT` attempts `get` or `list` on `/tenants/{tenantId}/kpi_snapshots`. -> Expected: `PERMISSION_DENIED`.
5. **Owner Reading Resident PII**: `PROPERTY_OWNER_INVESTOR` attempts `get` or `list` on `/tenants/{tenantId}/resident_profiles`. -> Expected: `PERMISSION_DENIED`.
6. **Owner Reading Resident Income Verification**: `PROPERTY_OWNER_INVESTOR` attempts `get` on `/tenants/{tenantId}/verifications_120day/vrf_1`. -> Expected: `PERMISSION_DENIED`.
7. **Audit Log Tampering**: User (even `TENANT_ADMIN`) attempts `update` or `delete` on `/tenants/{tenantId}/audit_logs/log_1`. -> Expected: `PERMISSION_DENIED`.
8. **ID Poisoning**: Attacker attempts `create` with a 300-character document ID containing invalid characters (`../admin`). -> Expected: `PERMISSION_DENIED`.
9. **Identity Spoofing on Payment**: Resident A attempts `create` on `payment_ledgers` setting `residentUid: "resident_B_uid"`. -> Expected: `PERMISSION_DENIED`.
10. **Forged Timestamp**: Client attempts `create` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`. -> Expected: `PERMISSION_DENIED`.
11. **Terminal State Bypass**: Resident attempts `update` on a `COMPLETED` maintenance order to change `title` or `status`. -> Expected: `PERMISSION_DENIED`.
12. **Unverified Email Bypass**: User with `email_verified: false` attempts to write to any tenant collection. -> Expected: `PERMISSION_DENIED`.
