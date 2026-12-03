import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function loadRagJson(filename: string): Record<string, unknown> {
  const filePath = path.resolve(__dirname, 'server', 'rag', filename);
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

const supervisorRag = loadRagJson('davi_experience_supervisor_rag.json');
const residentRag = loadRagJson('rag_resident_services.json');
const verificationRag = loadRagJson('rag_income_verification_flow.json');
const ownerRag = loadRagJson('rag_owner_statements.json');

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

type RoleName =
  | 'SUPER_ADMIN'
  | 'TENANT_ADMIN'
  | 'EXPERIENCE_MANAGER'
  | 'PROPERTY_OWNER_INVESTOR'
  | 'RESIDENT'
  | 'AUDIT_OBSERVER';

const RESIDENT_BLOCKED_KEYWORDS = [
  'noi',
  'net operating income',
  'debt service',
  'owner distribution',
  'capital call',
  'valuation model',
  'cap rate',
  'investor payout',
  'lp statement',
];

const OWNER_BLOCKED_KEYWORDS = [
  'credit score',
  'ssn',
  'social security',
  'resident bank account',
  'resident payment method',
  'utility bill',
  'paystub',
  'raw income',
  'resident pii',
];

function checkDomainBoundary(role: RoleName, message: string, agentTarget?: string): string | null {
  const lower = message.toLowerCase();
  if (role === 'RESIDENT') {
    if (agentTarget === 'OWNER_REPORTING' || RESIDENT_BLOCKED_KEYWORDS.some((kw) => lower.includes(kw))) {
      return 'Cross-portal access blocked (Governance Section 2.2 / Section 5): RESIDENT tokens are strictly restricted to unit-level leases, payments, 120-day recertifications, and maintenance requests. Property-level financial ledgers, NOI, valuation models, and owner distributions are isolated.';
    }
  }
  if (role === 'PROPERTY_OWNER_INVESTOR') {
    if (
      agentTarget === 'RESIDENT_SUPPORT' ||
      agentTarget === 'VERIFICATION_COLLECTOR' ||
      OWNER_BLOCKED_KEYWORDS.some((kw) => lower.includes(kw))
    ) {
      return 'Cross-portal access blocked (Governance Section 2.2 / Section 5): PROPERTY_OWNER_INVESTOR tokens are restricted to aggregated property/portfolio KPIs and distribution statements. Individual resident PII, credit scores, utility bills, payment methods, and raw income documents are isolated.';
    }
  }
  return null;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'davi-experience-supervisor' });
  });

  app.post('/api/ai/supervisor', async (req, res) => {
    try {
      const { message, role, tenantId, unitId, accessibleProperties, contextSnapshot, agentTarget } = req.body as {
        message?: string;
        role?: RoleName;
        tenantId?: string;
        unitId?: string;
        accessibleProperties?: string[];
        contextSnapshot?: Record<string, unknown>;
        agentTarget?: 'AUTO' | 'RESIDENT_SUPPORT' | 'VERIFICATION_COLLECTOR' | 'OWNER_REPORTING';
      };

      if (!message || typeof message !== 'string' || message.trim().length === 0) {
        res.status(400).json({ error: 'Message is required.' });
        return;
      }
      if (!role || !tenantId) {
        res.status(400).json({ error: 'Tenant and role context are required.' });
        return;
      }

      const boundaryRefusal = checkDomainBoundary(role, message, agentTarget);
      if (boundaryRefusal) {
        res.json({
          routedAgent: 'ExperienceSupervisorAgent',
          ragStore: 'davi_experience_supervisor_rag.json',
          fhaScreeningStatus: 'PASSED_NEUTRAL',
          boundaryBlocked: true,
          escalationRequired: false,
          reply: boundaryRefusal,
        });
        return;
      }

      const ai = getAiClient();

      const scopedRag =
        role === 'RESIDENT'
          ? { supervisorRag, residentRag, verificationRag }
          : role === 'PROPERTY_OWNER_INVESTOR'
            ? { supervisorRag, ownerRag }
            : { supervisorRag, residentRag, verificationRag, ownerRag };

      const systemInstruction = [
        'You are ExperienceSupervisorAgent for the Davi Resident & Owner Experience module inside Rollero OS (Davidson AI / ROLLERO Assets LLC).',
        'Strictly enforce:',
        '1. Multi-Tenant & Role Isolation: Never leak data outside the caller tenantId, role, unitId, or accessibleProperties.',
        '2. Fair Housing Act (FHA) Guardrail: Screen every inquiry and response for complete neutrality. Never discriminate or prioritize based on race, color, national origin, religion, sex, familial status, or disability. If a user asks for discriminatory screening or prioritization, refuse neutrally and set fhaScreeningStatus to BLOCKED_FHA_POLICY.',
        '3. Zero Unauthorized Outreach: Never claim to have contacted an employer, bank, or payroll processor without an active, unexpired resident-signed release form.',
        '4. Route to the most appropriate sub-agent: ResidentSupportAgent (rag_resident_services.json), VerificationCollectorAgent (rag_income_verification_flow.json), OwnerReportingAgent (rag_owner_statements.json), or ExperienceSupervisorAgent.',
        '5. Keep replies concise, concrete, and grounded strictly in the provided RAG context and live tenant snapshot. Do not invent fake numbers.',
        `Active Caller Claims: tenant_id=${tenantId}, role=${role}, unit_id=${unitId ?? 'none'}, accessible_properties=${JSON.stringify(accessibleProperties ?? [])}`,
        `Requested Sub-Agent Target: ${agentTarget ?? 'AUTO'}`,
        `Validated RAG Knowledge Stores: ${JSON.stringify(scopedRag)}`,
        `Live Tenant Context Snapshot: ${JSON.stringify(contextSnapshot ?? {})}`,
      ].join('\n\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: message.trim(),
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              routedAgent: {
                type: Type.STRING,
                description:
                  'One of ExperienceSupervisorAgent, ResidentSupportAgent, VerificationCollectorAgent, OwnerReportingAgent',
              },
              ragStore: {
                type: Type.STRING,
                description: 'Primary JSON knowledge store referenced.',
              },
              fhaScreeningStatus: {
                type: Type.STRING,
                description: 'PASSED_NEUTRAL or BLOCKED_FHA_POLICY',
              },
              escalationRequired: {
                type: Type.BOOLEAN,
                description: 'True if issue must escalate to EXPERIENCE_MANAGER.',
              },
              reply: {
                type: Type.STRING,
                description: 'Clear, grounded, compliant response to the user.',
              },
            },
            required: ['routedAgent', 'ragStore', 'fhaScreeningStatus', 'escalationRequired', 'reply'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        routedAgent: string;
        ragStore: string;
        fhaScreeningStatus: string;
        escalationRequired: boolean;
        reply: string;
      };

      res.json({
        routedAgent: parsed.routedAgent || 'ExperienceSupervisorAgent',
        ragStore: parsed.ragStore || 'davi_experience_supervisor_rag.json',
        fhaScreeningStatus: parsed.fhaScreeningStatus || 'PASSED_NEUTRAL',
        boundaryBlocked: false,
        escalationRequired: Boolean(parsed.escalationRequired),
        reply: parsed.reply || 'Unable to generate response.',
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unexpected server error calling Gemini API.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/ai/owner-commentary', async (req, res) => {
    try {
      const { propertyName, periodLabel, occupancyRatePct, noiCents, waltMonths, grossRentCents, operatingExpenseCents, distributionAmountCents, capitalCallStatus } =
        req.body as Record<string, unknown>;

      const ai = getAiClient();
      const systemInstruction = [
        'You are OwnerReportingAgent for Davi AI Portfolio Manager (Rollero OS).',
        'Draft a crisp 2-3 sentence institutional monthly owner commentary summary grounded exclusively in the provided aggregated property metrics and rag_owner_statements.json.',
        'Never include any individual resident names, unit numbers, or PII.',
        `RAG Knowledge Store: ${JSON.stringify(ownerRag)}`,
      ].join('\n\n');

      const prompt = `Draft monthly investor commentary for ${String(propertyName)} (${String(periodLabel)}): Occupancy ${String(occupancyRatePct)}%, NOI $${(Number(noiCents) / 100).toLocaleString('en-US')}, Gross Rent $${(Number(grossRentCents) / 100).toLocaleString('en-US')}, Operating Expenses $${(Number(operatingExpenseCents) / 100).toLocaleString('en-US')}, WALT ${String(waltMonths)} months, Net Distribution $${(Number(distributionAmountCents) / 100).toLocaleString('en-US')}, Capital Call Status: ${String(capitalCallStatus)}.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction,
        },
      });

      res.json({
        commentary: (response.text ?? '').trim(),
        agent: 'OwnerReportingAgent',
        ragStore: 'rag_owner_statements.json',
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to generate owner commentary.';
      res.status(500).json({ error: msg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Davi Resident & Owner Experience server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
