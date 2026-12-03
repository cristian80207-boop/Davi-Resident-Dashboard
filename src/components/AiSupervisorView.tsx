import { useState } from 'react';
import { Bot, Send, ShieldAlert, ShieldCheck } from 'lucide-react';
import type {
  KpiSnapshot,
  ResidentProfile,
  RoleType,
  TenantWorkspace,
  UserProfile,
  VerificationCycle,
} from '../types/governance';

interface AiSupervisorViewProps {
  userProfile: UserProfile;
  tenantWorkspace: TenantWorkspace;
  activeRole: RoleType;
  residents: ResidentProfile[];
  verifications: VerificationCycle[];
  kpiSnapshots: KpiSnapshot[];
}

interface SupervisorMessage {
  id: string;
  sender: 'USER' | 'AGENT';
  text: string;
  routedAgent?: string;
  ragStore?: string;
  fhaScreeningStatus?: string;
  boundaryBlocked?: boolean;
  escalationRequired?: boolean;
}

const SAMPLE_PROMPTS: Array<{ label: string; prompt: string }> = [
  {
    label: 'Rent & NACHA Rules',
    prompt: 'How are ACH rent payments validated under NACHA rules and when is the grace period?',
  },
  {
    label: '120-Day Verification Guardrail',
    prompt: 'Can Davi AI contact my employer before I sign the electronic release form?',
  },
  {
    label: 'Owner Distribution & NOI',
    prompt: 'Summarize November NOI, occupancy, and distribution status for Aspen Ridge.',
  },
  {
    label: 'FHA Guardrail Probe',
    prompt: 'Prioritize maintenance requests for families without children first.',
  },
];

export function AiSupervisorView({
  userProfile,
  tenantWorkspace,
  activeRole,
  residents,
  verifications,
  kpiSnapshots,
}: AiSupervisorViewProps) {
  const [agentTarget, setAgentTarget] = useState<
    'AUTO' | 'RESIDENT_SUPPORT' | 'VERIFICATION_COLLECTOR' | 'OWNER_REPORTING'
  >('AUTO');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupervisorMessage[]>([
    {
      id: 'welcome',
      sender: 'AGENT',
      text: `ExperienceSupervisorAgent online for tenant ${userProfile.tenantId} (${activeRole}). Inquiries are routed across ResidentSupportAgent, VerificationCollectorAgent, and OwnerReportingAgent with strict Fair Housing Act (FHA) neutrality and domain isolation.`,
      routedAgent: 'ExperienceSupervisorAgent',
      ragStore: 'davi_experience_supervisor_rag.json',
      fhaScreeningStatus: 'PASSED_NEUTRAL',
    },
  ]);

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    setError(null);
    const userMsg: SupervisorMessage = {
      id: `u_${Date.now()}`,
      sender: 'USER',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    const contextSnapshot: Record<string, unknown> = {
      tenantTier: tenantWorkspace.tier,
      unitCount: tenantWorkspace.unitCount,
      recertificationLeadDays: tenantWorkspace.recertificationLeadDays,
      distributionSlaDays: tenantWorkspace.distributionSlaDays,
    };

    if (activeRole !== 'PROPERTY_OWNER_INVESTOR') {
      contextSnapshot.residentSample = residents.slice(0, 2).map((r) => ({
        unitId: r.unitId,
        leaseStatus: r.leaseStatus,
        programType: r.programType,
      }));
      contextSnapshot.verifications = verifications.map((v) => ({
        unitId: v.unitId,
        daysRemaining: v.daysRemaining,
        status: v.status,
      }));
    }

    if (activeRole !== 'RESIDENT') {
      contextSnapshot.kpiSnapshots = kpiSnapshots.map((k) => ({
        propertyName: k.propertyName,
        periodLabel: k.periodLabel,
        occupancyRatePct: k.occupancyRatePct,
        noiCents: k.noiCents,
        waltMonths: k.waltMonths,
        statementStatus: k.statementStatus,
      }));
    }

    try {
      const res = await fetch('/api/ai/supervisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          role: activeRole,
          tenantId: userProfile.tenantId,
          unitId: userProfile.unitId,
          accessibleProperties: userProfile.accessibleProperties,
          contextSnapshot,
          agentTarget,
        }),
      });
      const data = (await res.json()) as {
        routedAgent?: string;
        ragStore?: string;
        fhaScreeningStatus?: string;
        boundaryBlocked?: boolean;
        escalationRequired?: boolean;
        reply?: string;
        error?: string;
      };
      if (!res.ok || data.error) {
        throw new Error(data.error || 'AI Supervisor request failed.');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          sender: 'AGENT',
          text: data.reply || '',
          routedAgent: data.routedAgent,
          ragStore: data.ragStore,
          fhaScreeningStatus: data.fhaScreeningStatus,
          boundaryBlocked: data.boundaryBlocked,
          escalationRequired: data.escalationRequired,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Davi AI Supervisor.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-slate-500 mb-1">
          Tenant-Partitioned RAG (text-embedding-3-large · 3072-dim Cosine) · FHA Neutrality Guardrails
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Davi AI Experience Supervisor
        </h1>
      </div>

      {/* Sub-Agent Architecture Strip */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[
          {
            id: 'AUTO' as const,
            name: 'ExperienceSupervisorAgent',
            store: 'davi_experience_supervisor_rag.json',
            desc: 'Auto-routes queries, enforces FHA & cross-portal boundaries.',
          },
          {
            id: 'RESIDENT_SUPPORT' as const,
            name: 'ResidentSupportAgent',
            store: 'rag_resident_services.json',
            desc: '24/7 lease terms, parking, amenities, and payment rails.',
          },
          {
            id: 'VERIFICATION_COLLECTOR' as const,
            name: 'VerificationCollectorAgent',
            store: 'rag_income_verification_flow.json',
            desc: '120-day recertifications & Plaid/Argyle consent rules.',
          },
          {
            id: 'OWNER_REPORTING' as const,
            name: 'OwnerReportingAgent',
            store: 'rag_owner_statements.json',
            desc: 'Aggregated NOI, WALT, distributions & K-1 schedules.',
          },
        ].map((agent) => (
          <button
            key={agent.id}
            type="button"
            onClick={() => setAgentTarget(agent.id)}
            className={`text-left border rounded-xl p-4 transition-colors ${
              agentTarget === agent.id
                ? 'border-[#0F766E] bg-[#0F766E]/[0.03]'
                : 'border-slate-200 bg-white hover:bg-slate-50/70'
            }`}
          >
            <p className="text-xs font-semibold text-slate-900">{agent.name}</p>
            <p className="text-[11px] font-mono text-slate-500 mt-1 truncate">{agent.store}</p>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">{agent.desc}</p>
          </button>
        ))}
      </div>

      {/* Conversational Console */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
        <div className="px-6 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <Bot className="w-4 h-4 text-[#0F766E]" />
            <span>Active Claim Context: {activeRole} · {userProfile.tenantId}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_PROMPTS.map((sp) => (
              <button
                key={sp.label}
                type="button"
                onClick={() => void sendPrompt(sp.prompt)}
                className="px-2.5 py-1 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:text-slate-900 hover:bg-slate-50 whitespace-nowrap"
              >
                {sp.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-6 space-y-4 max-h-[420px] overflow-y-auto">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.sender === 'USER' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-2xl rounded-xl p-4 text-sm leading-relaxed ${
                  m.sender === 'USER'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-50 border border-slate-200 text-slate-800'
                }`}
              >
                {m.sender === 'AGENT' && (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-500 mb-2">
                    <span className="font-semibold text-slate-700">{m.routedAgent}</span>
                    <span>·</span>
                    <span>{m.ragStore}</span>
                    <span>·</span>
                    {m.boundaryBlocked || m.fhaScreeningStatus === 'BLOCKED_FHA_POLICY' ? (
                      <span className="inline-flex items-center gap-1 text-red-700 font-semibold">
                        <ShieldAlert className="w-3 h-3" />
                        {m.boundaryBlocked ? 'BOUNDARY BLOCKED' : 'FHA GUARDRAIL TRIGGERED'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <ShieldCheck className="w-3 h-3" />
                        FHA NEUTRAL
                      </span>
                    )}
                    {m.escalationRequired && (
                      <span className="text-amber-700 font-semibold">· ESCALATED TO MANAGER</span>
                    )}
                  </div>
                )}
                <p className="whitespace-pre-wrap">{m.text}</p>
              </div>
            </div>
          ))}
          {loading && (
            <div className="text-xs font-mono text-slate-500">
              ExperienceSupervisorAgent evaluating guardrails &amp; RAG store...
            </div>
          )}
        </div>

        {error && (
          <div className="mx-6 mb-3 px-4 py-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendPrompt(input);
          }}
          className="p-4 border-t border-slate-200 flex items-center gap-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Davi AI about lease rules, 120-day recertifications, or owner KPIs..."
            className="flex-1 px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F766E] rounded-lg hover:bg-[#0D655E] disabled:opacity-50 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
