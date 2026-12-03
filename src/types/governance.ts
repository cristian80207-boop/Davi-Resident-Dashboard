export type RoleType =
  | 'SUPER_ADMIN'
  | 'TENANT_ADMIN'
  | 'EXPERIENCE_MANAGER'
  | 'PROPERTY_OWNER_INVESTOR'
  | 'RESIDENT'
  | 'AUDIT_OBSERVER';

export type CommercialTier = 'CORE_STANDARD' | 'PREMIUM_PAYMENTS' | 'FULL_SUITE_ADDON';

export type NavSection =
  | 'overview'
  | 'resident_portal'
  | 'verifications_120day'
  | 'owner_portal'
  | 'document_vault'
  | 'ai_supervisor'
  | 'governance_audit';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  tenantId: string;
  role: RoleType;
  accessibleProperties: string[];
  unitId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TenantWorkspace {
  tenantId: string;
  name: string;
  ownerUid: string;
  tier: CommercialTier;
  unitCount: number;
  pupmRateCents: number;
  brandingDomain?: string;
  recertificationLeadDays: number;
  distributionSlaDays: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ResidentProfile {
  residentId: string;
  tenantId: string;
  tenantOwnerUid: string;
  residentUid: string;
  managerUid: string;
  propertyId: string;
  propertyName: string;
  unitId: string;
  fullName: string;
  email?: string;
  leaseStart: string;
  leaseEnd: string;
  monthlyRentCents: number;
  leaseStatus: 'ACTIVE' | 'RENEWAL_PENDING' | 'NOTICE_GIVEN';
  programType: 'MARKET_RATE' | 'HUD_50059' | 'LIHTC';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OwnerProfile {
  ownerId: string;
  tenantId: string;
  tenantOwnerUid: string;
  investorUid: string;
  entityName: string;
  ownershipPct: number;
  accessibleProperties: string[];
  preferredDistributionMethod: 'ACH_WIRE' | 'REINVEST';
  ytdDistributionsCents: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VerificationCycle {
  verificationId: string;
  tenantId: string;
  tenantOwnerUid: string;
  residentUid: string;
  managerUid: string;
  propertyId: string;
  unitId: string;
  residentName: string;
  daysRemaining: number;
  dueDate: string;
  status: 'AWAITING_CONSENT' | 'CONSENT_SIGNED' | 'OUTREACH_DISPATCHED' | 'COMPLETED' | 'EXPIRED';
  consentReleaseId?: string;
  consentExpiresAt?: string;
  plaidStatus: 'BLOCKED_NO_CONSENT' | 'READY' | 'VERIFIED';
  argyleStatus: 'BLOCKED_NO_CONSENT' | 'READY' | 'VERIFIED';
  workNumberStatus: 'BLOCKED_NO_CONSENT' | 'READY' | 'VERIFIED';
  lastDispatchChannel?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VerificationRelease {
  releaseId: string;
  tenantId: string;
  tenantOwnerUid: string;
  verificationId: string;
  residentUid: string;
  unitId: string;
  signerFullName: string;
  authorizedProviders: string[];
  signatureDigestSha256: string;
  signedAtUtc: string;
  expiresAtUtc: string;
  revoked: boolean;
  createdAt?: unknown;
}

export interface PaymentLedger {
  paymentId: string;
  tenantId: string;
  tenantOwnerUid: string;
  residentUid: string;
  managerUid: string;
  propertyId: string;
  unitId: string;
  amountCents: number;
  methodType: 'NACHA_ACH' | 'TOKENIZED_CARD';
  tokenizedRef: string;
  nachaValidationStatus: 'PLAID_INSTANT_VERIFIED' | 'MICRO_DEPOSIT_VERIFIED' | 'CARD_TOKENIZED';
  settlementRef: string;
  status: 'SETTLED' | 'PENDING_CLEARING' | 'SCHEDULED';
  billingPeriod: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface KpiSnapshot {
  snapshotId: string;
  tenantId: string;
  tenantOwnerUid: string;
  investorUid: string;
  auditorUid: string;
  propertyId: string;
  propertyName: string;
  periodLabel: string;
  occupancyRatePct: number;
  noiCents: number;
  waltMonths: number;
  grossRentCents: number;
  operatingExpenseCents: number;
  distributionAmountCents: number;
  capitalCallStatus: 'NONE_ACTIVE' | 'FUNDED' | 'CALL_ISSUED';
  statementStatus: 'DRAFT' | 'STAGED_FOR_APPROVAL' | 'PUBLISHED';
  commentarySummary?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MaintenanceOrder {
  orderId: string;
  tenantId: string;
  tenantOwnerUid: string;
  residentUid: string;
  managerUid: string;
  propertyId: string;
  unitId: string;
  title: string;
  category: 'PLUMBING' | 'HVAC' | 'ELECTRICAL' | 'APPLIANCE' | 'AMENITY_BOOKING';
  priority: 'ROUTINE' | 'URGENT' | 'EMERGENCY';
  status: 'OPEN' | 'IN_PROGRESS' | 'COMPLETED';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DocumentRecord {
  documentId: string;
  tenantId: string;
  tenantOwnerUid: string;
  ownerUid: string;
  auditorUid: string;
  propertyId: string;
  unitId?: string;
  category:
    | 'LEASE_CONTRACT'
    | 'HUD_50059'
    | 'PAYMENT_RECEIPT'
    | 'PROPERTY_INSURANCE'
    | 'TAX_DISCLOSURE'
    | 'OWNER_STATEMENT';
  year: number;
  title: string;
  storagePath: string;
  sha256Checksum: string;
  integrityStatus: 'VERIFIED' | 'LOCKED_CHECKSUM_MISMATCH';
  accessScope: 'RESIDENT_PERSONAL' | 'OWNER_SCOPED_VAULT' | 'PORTFOLIO_WIDE';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  logId: string;
  timestampUtc: string;
  tenantId: string;
  tenantOwnerUid: string;
  auditorUid: string;
  managerUid: string;
  actorUid: string;
  actorRole: string;
  actorIp: string;
  actionType:
    | 'VERIFICATION_RELEASE_SIGNED'
    | 'THIRD_PARTY_OUTREACH_DISPATCHED'
    | 'OWNER_STATEMENT_PUBLISHED'
    | 'CUSTOM_CLAIM_MODIFIED'
    | 'DOCUMENT_CHECKSUM_MISMATCH'
    | 'PAYMENT_SETTLED'
    | 'DOCUMENT_REGISTERED';
  resourceAffected: string;
  payloadSha256: string;
  providerTarget?: string;
  consentValidUntil?: string;
  createdAt?: unknown;
}

export interface PropertyCatalogItem {
  propertyId: string;
  name: string;
  location: string;
  units: number;
  program: string;
  imageUrl: string;
}

export const PORTFOLIO_PROPERTIES: PropertyCatalogItem[] = [
  {
    propertyId: 'prop_aspen_ridge',
    name: 'Aspen Ridge Residences',
    location: 'Aspen, CO',
    units: 184,
    program: 'HUD 50059 / Mixed-Income',
    imageUrl: '/src/assets/images/property_aspen_ridge_1796244524442.jpg',
  },
  {
    propertyId: 'prop_oak_ridge_01',
    name: 'Oak Ridge Commons',
    location: 'Denver, CO',
    units: 240,
    program: 'LIHTC Section 42',
    imageUrl: '/src/assets/images/property_oak_ridge_1796244524616.jpg',
  },
  {
    propertyId: 'prop_pine_crest_04',
    name: 'Pine Crest Lofts',
    location: 'Bend, OR',
    units: 196,
    program: 'Market Rate Multifamily',
    imageUrl: '/src/assets/images/property_pine_crest_1796244525572.jpg',
  },
];

export interface RoleDefinition {
  role: RoleType;
  label: string;
  shortLabel: string;
  scopeSummary: string;
  accessBoundary: string;
}

export const ROLE_DEFINITIONS: Record<RoleType, RoleDefinition> = {
  SUPER_ADMIN: {
    role: 'SUPER_ADMIN',
    label: 'Platform Super Admin',
    shortLabel: 'Super Admin',
    scopeSummary: 'Root-level platform governance across Rollero OS multi-tenant instances and verification APIs.',
    accessBoundary: 'Unrestricted global system access across tenants and compliance policies.',
  },
  TENANT_ADMIN: {
    role: 'TENANT_ADMIN',
    label: 'Organization / Portfolio Admin',
    shortLabel: 'Tenant Admin',
    scopeSummary: 'Configures portal branding, payment processing tiers, 120-day timelines, and owner SLAs.',
    accessBoundary: 'Scoped strictly to bound tenant_id workspace.',
  },
  EXPERIENCE_MANAGER: {
    role: 'EXPERIENCE_MANAGER',
    label: 'Experience Manager / Operator',
    shortLabel: 'Experience Mgr',
    scopeSummary: 'Executes daily resident operations, tracks 120-day verifications, and stages owner packages.',
    accessBoundary: 'Scoped to tenant_id and assigned property portfolios.',
  },
  PROPERTY_OWNER_INVESTOR: {
    role: 'PROPERTY_OWNER_INVESTOR',
    label: 'Property Owner / LP Investor',
    shortLabel: 'Owner / LP',
    scopeSummary: 'Reviews aggregated NOI, occupancy, WALT, net distributions, capital calls, and tax/insurance docs.',
    accessBoundary: 'Scoped strictly via accessible_properties. Zero access to resident PII or income docs.',
  },
  RESIDENT: {
    role: 'RESIDENT',
    label: 'Resident (Tenant User)',
    shortLabel: 'Resident',
    scopeSummary: 'Rent payments, maintenance orders, personal vault, and 120-day verification consent sign-off.',
    accessBoundary: 'Scoped strictly to unit_id and personal lease. Zero access to property ledgers or owner KPIs.',
  },
  AUDIT_OBSERVER: {
    role: 'AUDIT_OBSERVER',
    label: 'Audit Observer / Compliance',
    shortLabel: 'Audit Observer',
    scopeSummary: 'Read-only verification of platform operations, signed releases, owner packages, and audit logs.',
    accessBoundary: 'Read-only access scoped by audit assignment parameters.',
  },
};

export interface RbacCapabilityRow {
  capability: string;
  SUPER_ADMIN: string;
  TENANT_ADMIN: string;
  EXPERIENCE_MANAGER: string;
  PROPERTY_OWNER_INVESTOR: string;
  RESIDENT: string;
  AUDIT_OBSERVER: string;
}

export const RBAC_PERMISSION_MATRIX: RbacCapabilityRow[] = [
  {
    capability: 'Portal Branding & Tier Config',
    SUPER_ADMIN: 'Full Access',
    TENANT_ADMIN: 'Full Access',
    EXPERIENCE_MANAGER: 'No Access',
    PROPERTY_OWNER_INVESTOR: 'No Access',
    RESIDENT: 'No Access',
    AUDIT_OBSERVER: 'No Access',
  },
  {
    capability: 'Resident Rent Pay & Maintenance Submit',
    SUPER_ADMIN: 'Full Access',
    TENANT_ADMIN: 'Full Access',
    EXPERIENCE_MANAGER: 'Read / Manage',
    PROPERTY_OWNER_INVESTOR: 'No Access',
    RESIDENT: 'Full Access',
    AUDIT_OBSERVER: 'Read Only',
  },
  {
    capability: '120-Day Verification & Release Sign-Off',
    SUPER_ADMIN: 'Full Access',
    TENANT_ADMIN: 'Full Access',
    EXPERIENCE_MANAGER: 'Read / Process',
    PROPERTY_OWNER_INVESTOR: 'No Access',
    RESIDENT: 'Sign / Submit',
    AUDIT_OBSERVER: 'Read Only',
  },
  {
    capability: 'Third-Party Provider Dispatch (Fax/Email)',
    SUPER_ADMIN: 'Full Access',
    TENANT_ADMIN: 'Execute',
    EXPERIENCE_MANAGER: 'Execute',
    PROPERTY_OWNER_INVESTOR: 'No Access',
    RESIDENT: 'No Access',
    AUDIT_OBSERVER: 'No Access',
  },
  {
    capability: 'Owner Statements & Distribution Tracking',
    SUPER_ADMIN: 'Full Access',
    TENANT_ADMIN: 'Full Access',
    EXPERIENCE_MANAGER: 'Read / Stage',
    PROPERTY_OWNER_INVESTOR: 'Scoped Read',
    RESIDENT: 'No Access',
    AUDIT_OBSERVER: 'Read Only',
  },
  {
    capability: 'Document Repository Access',
    SUPER_ADMIN: 'Full Access',
    TENANT_ADMIN: 'Portfolio Wide',
    EXPERIENCE_MANAGER: 'Portfolio Wide',
    PROPERTY_OWNER_INVESTOR: 'Scoped Vault',
    RESIDENT: 'Personal Vault',
    AUDIT_OBSERVER: 'Read Only',
  },
  {
    capability: 'Audit Log Read',
    SUPER_ADMIN: 'Full Access',
    TENANT_ADMIN: 'Tenant Level',
    EXPERIENCE_MANAGER: 'Property Level',
    PROPERTY_OWNER_INVESTOR: 'No Access',
    RESIDENT: 'No Access',
    AUDIT_OBSERVER: 'Read Only',
  },
];

export const COMMERCIAL_TIERS: Array<{
  id: CommercialTier;
  name: string;
  targetAudience: string;
  rateLabel: string;
  pupmCents: number;
  summary: string;
  limits: string[];
}> = [
  {
    id: 'CORE_STANDARD',
    name: 'Standard Resident & Owner Portal',
    targetAudience: 'Included in Rollero OS Core Tier',
    rateLabel: '$0.00 PUPM',
    pupmCents: 0,
    summary: 'Core unit-level resident communications, maintenance requests, and basic document vault.',
    limits: ['Standard maintenance & document access', 'Manual owner statement uploads', 'Core Tier base included'],
  },
  {
    id: 'PREMIUM_PAYMENTS',
    name: 'Premium Payment Processing Tier',
    targetAudience: 'High-volume rent & ledger automation',
    rateLabel: '$0.25 PUPM',
    pupmCents: 25,
    summary: 'PCI-DSS Level 1 tokenized card processing and NACHA Web Debit Plaid/micro-deposit ACH rails.',
    limits: ['Tokenized Stripe/Pluto Pay rails', 'Plaid instant & micro-deposit NACHA checks', 'Automated ledger settlement refs'],
  },
  {
    id: 'FULL_SUITE_ADDON',
    name: 'Standalone Add-On Experience Tier',
    targetAudience: 'Full AI & 120-day compliance automation',
    rateLabel: '$0.35 PUPM',
    pupmCents: 35,
    summary: 'Full Davi AI Supervisor + Sub-Agents, 120-day verification orchestrator, and live Owner KPI packages.',
    limits: ['15% discount for 501–2,500 units', '25% discount for 2,501–10,000 units', 'Core Engine $1.00–$2.50 PUPM ($250/mo min)'],
  },
];

export function canAccessSection(role: RoleType, section: NavSection): boolean {
  if (section === 'overview') return true;
  if (section === 'ai_supervisor') return true;
  if (section === 'document_vault') return true;

  switch (role) {
    case 'SUPER_ADMIN':
    case 'TENANT_ADMIN':
    case 'EXPERIENCE_MANAGER':
      return true;
    case 'RESIDENT':
      return section === 'resident_portal' || section === 'verifications_120day';
    case 'PROPERTY_OWNER_INVESTOR':
      return section === 'owner_portal';
    case 'AUDIT_OBSERVER':
      return true;
    default:
      return false;
  }
}
