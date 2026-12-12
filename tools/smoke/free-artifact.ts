// Authorized live smoke: one real free-model run on the committed SYNTHETIC public packet, through the same
// route gate, packet broker, section worker, runner, verifier and publisher as the app. It cannot bypass a gate.
//
//   node tools/smoke/free-artifact.ts --profile-root <abs> --opencode-exe <abs opencode.exe> \
//        --i-authorize-synthetic-public-run [--model provider/id] [--dry-gate]
//
// Preconditions (owner steps, done by you): the dedicated NO_CHARGE_CAPABILITY account's key stored with
// tools/runtime/connect-provider.mjs for the SAME --profile-root. Without a stored credential this stops with
// PROVIDER_NOT_CONNECTED and sends nothing. `--dry-gate` runs the gates and packet plumbing only: it ASSUMES a
// connected credential for that check, never starts a prompt, and proves nothing about the account.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Store } from '../../apps/agent/src/store/database.ts';
import { profileLocation, secureProfile } from '../../apps/agent/src/transport/profile.ts';
import { createPrivateRuntime, inspectExecutable, readPrivateMetadata } from '../../apps/agent/src/workers/opencode/private-server.ts';
import { openCodeProvider } from '../../apps/agent/src/workers/opencode/provider.ts';
import { chooseProvider } from '../../apps/agent/src/workers/shared/providers.ts';
import { startPrivateServer, stopPrivateServer } from '../../apps/agent/src/workers/opencode/server.ts';
import { buildConfiguration, writeRuntimeConfiguration } from '../../apps/agent/src/workers/opencode/configuration.ts';
import { classifyCost, modelKey, parseCatalog } from '../../apps/agent/src/workers/opencode/catalog.ts';
import { prepareProviderInjection } from '../../apps/agent/src/workers/opencode/onboarding.ts';
import type { OwnerBillingAttestation } from '../../apps/agent/src/workers/opencode/live-evidence.ts';
import { readLiveEvidence } from '../../apps/agent/src/workers/opencode/live-evidence-reader.ts';
import { assertCurrentRoute } from '../../apps/agent/src/workers/opencode/eligibility.ts';
import type { RouteBlocked } from '../../apps/agent/src/workers/opencode/eligibility.ts';
import { createSectionWorker } from '../../apps/agent/src/workers/shared/section-worker.ts';
import { createModelReviewer } from '../../apps/agent/src/artifacts/model-reviewer.ts';
import { prepareArtifact } from '../../apps/agent/src/artifacts/pipeline.ts';
import type { AuditedMessage } from '../../apps/agent/src/workers/opencode/inference.ts';
import { packetFixture } from '../../tests/fixtures/opencode/candidate-packet.ts';
import { frozen } from '../../tests/fixtures/artifacts/verification.ts';

function argument(name: string): string | undefined {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : undefined;
}
const flag = (name: string) => process.argv.includes(name);
function blocked(reason: string, detail?: unknown): never {
  console.error(JSON.stringify({ status: 'LIVE_BLOCKED', reason, ...(detail ? { detail } : {}), inferenceSent: false }));
  process.exit(1);
}

const profileArgument = argument('--profile-root');
const executablePath = argument('--opencode-exe');
if (!profileArgument || !executablePath) blocked('USAGE_PROFILE_ROOT_AND_OPENCODE_EXE_REQUIRED');
if (!flag('--i-authorize-synthetic-public-run')) blocked('OWNER_AUTHORIZATION_FLAG_REQUIRED');
const dry = flag('--dry-gate');

const location = profileLocation(resolve(profileArgument!));
secureProfile(location.root);
const runtime = createPrivateRuntime(location.root);
const executable = inspectExecutable(resolve(executablePath!), runtime);

// Newest stored OpenCode credential reference (non-secret metadata only).
function storedReference(): { ref: string; attestation: OwnerBillingAttestation } | undefined {
  const directory = join(runtime.profileRoot, 'secrets');
  if (!existsSync(directory)) return undefined;
  const found = readdirSync(directory)
    .filter((name) => /^[a-f0-9-]{36}\.json$/.test(name))
    .map((name) => JSON.parse(readFileSync(join(directory, name), 'utf8')) as Record<string, string>)
    .filter((entry) => entry.providerId === 'opencode')
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
  return found
    ? {
        ref: found.ref,
        attestation: {
          accountLabel: found.accountLabel,
          billingExposure: found.billingExposure as OwnerBillingAttestation['billingExposure'],
          evidenceSource: found.billingEvidenceSource,
          observedAt: found.billingObservedAt,
          termsUrl: found.termsSourceUrl,
        },
      }
    : undefined;
}

const stored = storedReference();
if (!stored && !dry) blocked('PROVIDER_NOT_CONNECTED');
const attestation: OwnerBillingAttestation =
  stored?.attestation ?? {
    accountLabel: 'DRY-GATE-ASSUMED',
    billingExposure: 'NO_CHARGE_CAPABILITY',
    evidenceSource: 'DRY_GATE_ASSUMPTION_NOT_EVIDENCE',
    observedAt: new Date(Date.now() - 1000).toISOString(),
    termsUrl: 'https://opencode.ai/docs/zen/',
  };

const catalog = parseCatalog(readPrivateMetadata(runtime, executable, '/api/model'));
const requestedModel = argument('--model');
const selected = catalog.find((model) => model.enabled && classifyCost(model.cost) === 'FREE' && (!requestedModel || modelKey(model) === requestedModel));
if (!selected) blocked('WAITING_MODEL', { requestedModel: requestedModel ?? null });
const model = modelKey(selected!);
const workspace = join(runtime.profileRoot, 'workspaces', 'live-smoke');
mkdirSync(workspace, { recursive: true });
const configuration = buildConfiguration({ model, catalog, workspace, runtimeRoot: runtime.root });
writeRuntimeConfiguration(runtime, configuration);

const store = new Store(location.root, location.profileId);
let server: Awaited<ReturnType<typeof startPrivateServer>> | undefined;
const audit: { sessionId: string; messages: readonly AuditedMessage[] }[] = [];
try {
  server = await startPrivateServer(runtime, executable, stored ? prepareProviderInjection(runtime, stored.ref) : undefined);
  if (store.todayRows().every((row) => row.project_id !== 'project')) {
    store.createProject('project');
    store.createRevision('project', 'synthetic-report-v1');
  }
  const work = store.enqueueWork('project', 'synthetic-report-v1', `live-${Date.now()}`);
  const started = Date.now();
  let last: unknown;
  let dryDone = false;
  for (let iteration = 1; iteration <= 12 && Date.now() - started < 45 * 60 * 1000; iteration++) {
    // Evidence, route and packet are re-issued each lap: a route is valid for under a minute by design.
    const evidence = await readLiveEvidence({ server, runtime, executable, configuration, credentialConnected: Boolean(stored) || dry, attestation });
    let f: ReturnType<typeof packetFixture>;
    try {
      f = packetFixture(work.id, { root: location.root, evidence, providerId: selected!.providerID, modelId: selected!.id });
    } catch (error) {
      blocked('ROUTE_NOT_ELIGIBLE', (error as Error).message);
    }
    if (dry) {
      console.log(JSON.stringify({ status: 'DRY_GATE_ONLY', note: 'Credential and billing were ASSUMED for this plumbing check; no prompt was sent and nothing about the account is proven.', route: { id: f.route.id, model, expiresAt: f.route.expiresAt }, packet: { documents: f.packet.documents.length, source: f.packet.source }, profileScopeMatches: true }, null, 1));
      f.dispose();
      process.exitCode = 0;
      dryDone = true;
      break;
    }
    const route = f.route;
    const adapter = openCodeProvider({
      server, route, current: () => evidence, dispatchRequest: f.request, audit: entry => audit.push(entry),
    });
    const promptFor = (role: 'write' | 'check') => (text: string, signal: AbortSignal) => {
      const selected = chooseProvider([adapter], [adapter.id], {
        role, context: route.requiredContext, material: route.material,
      });
      if (!selected.provider) throw new Error(selected.blocked[0]?.reason ?? 'WAITING_MODEL');
      return selected.provider.prompt(text, signal);
    };
    const outcome = await prepareArtifact({
      store,
      profileRoot: location.root,
      workId: work.id,
      route,
      recheckRoute: () => {
        try {
          assertCurrentRoute(route, evidence, f.request, 'LIVE_METADATA');
          return route;
        } catch (error) {
          return { status: 'WAITING_MODEL', reason: (error as Error).message } satisfies RouteBlocked;
        }
      },
      packet: f.packet,
      packetSource: 'LIVE_METADATA',
      plan: { requirementRevisionId: 'synthetic-report-v1', outline: f.outline },
      worker: createSectionWorker({ packet: f.packet, prompt: promptFor('write') }),
      title: 'Format comparison',
      criteria: frozen,
      wordBand: { min: 900, max: 1100 },
      requiredTables: [{ sectionId: 'comparison', minBodyRows: 3 }],
      reviewer: createModelReviewer({ identity: model, prompt: promptFor('check') }),
      renderDirectory: join(location.root, 'render-scratch'),
      sectionAttempts: 3,
    });
    last = outcome;
    console.error(JSON.stringify({ lap: iteration, status: (outcome as { status: string }).status }));
    f.dispose();
    if ((outcome as { status: string }).status === 'WAITING_MODEL') continue;
    break;
  }
  if (dryDone) throw new Error('DRY_GATE_COMPLETE');
  const outcome = last as { status: string; artifact?: { artifactId: string; sha256: string; readiness: string }; report?: unknown } | undefined;
  const summary = {
    status: outcome?.status ?? 'NO_OUTCOME',
    model,
    live: true,
    mockWorker: false,
    artifact: outcome?.artifact ?? null,
    messagesAudited: audit.reduce((count, entry) => count + entry.messages.length, 0),
    paidCostObserved: audit.some((entry) => entry.messages.some((message) => (message.cost ?? 0) > 0)),
    sessions: audit,
  };
  const evidenceDirectory = join(location.root, 'evidence');
  mkdirSync(evidenceDirectory, { recursive: true });
  const evidencePath = join(evidenceDirectory, `free-artifact-${Date.now()}.json`);
  writeFileSync(evidencePath, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ ...summary, sessions: undefined, evidencePath }, null, 1));
  process.exitCode = outcome?.status === 'PUBLISHED' ? 0 : 1;
} catch (error) {
  if ((error as Error).message !== 'DRY_GATE_COMPLETE') throw error;
} finally {
  if (server) await stopPrivateServer(server).catch(() => undefined);
  store.close();
}
