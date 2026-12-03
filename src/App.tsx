import { useState } from 'react';
import {
  Bot,
  Building2,
  ClipboardCheck,
  FileCheck2,
  Home,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Shield,
  TrendingUp,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OverviewView } from './components/OverviewView';
import { ResidentPortalView } from './components/ResidentPortalView';
import { VerificationView } from './components/VerificationView';
import { OwnerPortalView } from './components/OwnerPortalView';
import { DocumentVaultView } from './components/DocumentVaultView';
import { AiSupervisorView } from './components/AiSupervisorView';
import { GovernanceAuditView } from './components/GovernanceAuditView';
import { useAuthAndTenant } from './hooks/useAuthAndTenant';
import {
  canAccessSection,
  ROLE_DEFINITIONS,
  type NavSection,
  type RoleType,
} from './types/governance';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Portfolio Overview', icon: LayoutDashboard },
  { id: 'resident_portal', label: 'Resident Portal', icon: Home },
  { id: 'verifications_120day', label: '120-Day Verification', icon: ClipboardCheck },
  { id: 'owner_portal', label: 'Owner & Investor KPIs', icon: TrendingUp },
  { id: 'document_vault', label: 'Document Vault', icon: FileCheck2 },
  { id: 'ai_supervisor', label: 'Davi AI Supervisor', icon: Bot },
  { id: 'governance_audit', label: 'RBAC & Audit Trail', icon: Shield },
];

function DashboardShell() {
  const {
    firebaseUser,
    authReady,
    authError,
    isProvisioning,
    userProfile,
    tenantWorkspace,
    activeRolePerspective,
    setActiveRolePerspective,
    residents,
    owners,
    verifications,
    releases,
    payments,
    kpiSnapshots,
    maintenanceOrders,
    documents,
    auditLogs,
    loginWithGoogle,
    logout,
    appendAuditLog,
    updateTenantTier,
  } = useAuthAndTenant();

  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  if (!authReady || isProvisioning) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl px-8 py-6 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-900">
            {isProvisioning ? 'Initializing Multi-Tenant Rollero OS Workspace...' : 'Connecting to Firebase...'}
          </p>
          <p className="text-xs text-slate-500">
            Verifying tenant boundary isolation and RBAC claims
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !userProfile || !tenantWorkspace) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between">
        <header className="h-16 px-8 border-b border-slate-200 bg-white flex items-center justify-between gap-8">
          <span className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0">
            Davi Experience
          </span>
          <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">
            Davidson AI · ROLLERO Assets LLC
          </span>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-8 lg:p-10 flex flex-col justify-between space-y-6">
              <div>
                <p className="text-xs font-medium text-[#0F766E] mb-2">
                  Rollero OS Portfolio Manager Ecosystem
                </p>
                <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-slate-900">
                  Davi Resident &amp; Owner Experience
                </h1>
                <p className="text-sm text-slate-600 mt-3 leading-relaxed">
                  Multi-tenant resident services, 120-day HUD/LIHTC income verification orchestration, PCI-DSS / NACHA
                  payment rails, and isolated investor KPI reporting.
                </p>
              </div>

              <div className="space-y-3 pt-2">
                {authError && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {authError}
                  </p>
                )}
                <button
                  type="button"
                  onClick={loginWithGoogle}
                  className="w-full px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
                >
                  Sign In with Google
                </button>
                <p className="text-xs text-slate-500">
                  Protected by Firebase Authentication and tenant-partitioned Firestore security rules.
                </p>
              </div>
            </div>

            <div className="relative min-h-[260px] bg-slate-100">
              <img
                src="/src/assets/images/property_aspen_ridge_1796244524442.jpg"
                alt="Aspen Ridge Residences multifamily community"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent flex items-end p-6">
                <div className="text-white">
                  <p className="text-xs font-mono opacity-80">tnt_roaring_fork_cap</p>
                  <p className="text-sm font-semibold mt-0.5">Aspen Ridge · Oak Ridge · Pine Crest</p>
                </div>
              </div>
            </div>
          </div>
        </main>

        <footer className="px-8 py-4 border-t border-slate-200 bg-white text-xs text-slate-500 flex items-center justify-between">
          <span>ROLLERO Assets LLC · Davidson AI</span>
          <span>Zero-Trust Multi-Tenant Architecture</span>
        </footer>
      </div>
    );
  }

  const canSwitchPerspective =
    userProfile.role === 'SUPER_ADMIN' ||
    userProfile.role === 'TENANT_ADMIN' ||
    tenantWorkspace.ownerUid === firebaseUser.uid;

  const currentSectionTitle =
    NAV_ITEMS.find((n) => n.id === activeSection)?.label || 'Portfolio Overview';

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-white border-r border-slate-200 flex-col justify-between">
        <div>
          <div className="h-16 px-6 border-b border-slate-200 flex items-center gap-2.5">
            <Building2 className="w-5 h-5 text-[#0F766E] shrink-0" />
            <span className="text-base font-bold tracking-tight text-slate-900 font-display whitespace-nowrap">
              Davi Experience
            </span>
          </div>

          <nav className="p-4 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const allowed = canAccessSection(activeRolePerspective, item.id);
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#0F766E] text-white'
                      : allowed
                        ? 'text-slate-700 hover:bg-slate-100'
                        : 'text-slate-400 hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {!allowed && <Lock className="w-3.5 h-3.5 shrink-0 opacity-70" />}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200 space-y-2">
          <div className="text-xs">
            <p className="font-semibold text-slate-900 truncate">{userProfile.displayName}</p>
            <p className="text-slate-500 truncate">{userProfile.email}</p>
            <p className="font-mono text-[11px] text-[#0F766E] mt-1 truncate">
              {ROLE_DEFINITIONS[activeRolePerspective].shortLabel}
            </p>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setMobileNavOpen(false)} />
          <div className="relative w-64 bg-white h-full border-r border-slate-200 p-4 flex flex-col justify-between z-10">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-200">
                <span className="text-base font-bold text-slate-900 font-display">Davi Experience</span>
                <button
                  type="button"
                  aria-label="Close navigation"
                  onClick={() => setMobileNavOpen(false)}
                  className="p-1.5 text-slate-500 hover:text-slate-900"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="mt-4 space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const allowed = canAccessSection(activeRolePerspective, item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveSection(item.id);
                        setMobileNavOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-xs font-medium rounded-lg ${
                        activeSection === item.id
                          ? 'bg-[#0F766E] text-white'
                          : allowed
                            ? 'text-slate-700 hover:bg-slate-100'
                            : 'text-slate-400'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </span>
                      {!allowed && <Lock className="w-3.5 h-3.5" />}
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-slate-500 truncate">
              <span>Rollero OS</span>
              <span className="mx-1.5">/</span>
              <span className="font-mono">{userProfile.tenantId}</span>
              <span className="mx-1.5">/</span>
              <span className="font-medium text-slate-900">{currentSectionTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {canSwitchPerspective && (
              <select
                aria-label="Role Perspective"
                value={activeRolePerspective}
                onChange={(e) => setActiveRolePerspective(e.target.value as RoleType)}
                className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25"
              >
                {Object.values(ROLE_DEFINITIONS).map((r) => (
                  <option key={r.role} value={r.role}>
                    Role: {r.shortLabel}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeSection === 'overview' && (
            <OverviewView
              userProfile={userProfile}
              tenantWorkspace={tenantWorkspace}
              activeRole={activeRolePerspective}
              residents={residents}
              verifications={verifications}
              payments={payments}
              kpiSnapshots={kpiSnapshots}
              maintenanceOrders={maintenanceOrders}
              onNavigate={setActiveSection}
              onUpdateTier={updateTenantTier}
            />
          )}
          {activeSection === 'resident_portal' && (
            <ResidentPortalView
              userProfile={userProfile}
              tenantWorkspace={tenantWorkspace}
              activeRole={activeRolePerspective}
              residents={residents}
              payments={payments}
              maintenanceOrders={maintenanceOrders}
              appendAuditLog={appendAuditLog}
            />
          )}
          {activeSection === 'verifications_120day' && (
            <VerificationView
              userProfile={userProfile}
              tenantWorkspace={tenantWorkspace}
              activeRole={activeRolePerspective}
              verifications={verifications}
              releases={releases}
              appendAuditLog={appendAuditLog}
            />
          )}
          {activeSection === 'owner_portal' && (
            <OwnerPortalView
              userProfile={userProfile}
              activeRole={activeRolePerspective}
              owners={owners}
              kpiSnapshots={kpiSnapshots}
              appendAuditLog={appendAuditLog}
            />
          )}
          {activeSection === 'document_vault' && (
            <DocumentVaultView
              userProfile={userProfile}
              tenantWorkspace={tenantWorkspace}
              activeRole={activeRolePerspective}
              documents={documents}
              appendAuditLog={appendAuditLog}
            />
          )}
          {activeSection === 'ai_supervisor' && (
            <AiSupervisorView
              userProfile={userProfile}
              tenantWorkspace={tenantWorkspace}
              activeRole={activeRolePerspective}
              residents={residents}
              verifications={verifications}
              kpiSnapshots={kpiSnapshots}
            />
          )}
          {activeSection === 'governance_audit' && (
            <GovernanceAuditView
              activeRole={activeRolePerspective}
              auditLogs={auditLogs}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DashboardShell />
    </ErrorBoundary>
  );
}
