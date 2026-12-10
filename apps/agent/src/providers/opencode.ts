import { existsSync, readFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { PacketBroker, issueDocumentGrant, scopeForGrant } from '../documents/broker.ts';
import type { DocumentAuthorization } from '../documents/packet.ts';
import { createPrivateRuntime, inspectExecutable, readPrivateMetadata } from '../workers/opencode/private-server.ts';
import { promptOnRoute, startPrivateServer, stopPrivateServer } from '../workers/opencode/server.ts';
import { buildConfiguration, writeRuntimeConfiguration } from '../workers/opencode/configuration.ts';
import { classifyCost, modelKey, parseCatalog } from '../workers/opencode/catalog.ts';
import { prepareProviderInjection } from '../workers/opencode/onboarding.ts';
import type { OwnerBillingAttestation } from '../workers/opencode/live-evidence.ts';
import { readLiveEvidence } from '../workers/opencode/live-evidence-reader.ts';
import { approvedRuntime } from '../workers/opencode/identity.ts';
import { assertCurrentRoute, checkRoute } from '../workers/opencode/eligibility.ts';
import type { RouteBlocked, RouteRequest } from '../workers/opencode/eligibility.ts';
import type { ProviderAdapter, LastCheck } from './adapters.ts';
import type { ProviderSession } from './session.ts';
import type { ProviderStatus } from './types.ts';

// OpenCode behind the common provider interface, with every existing OpenCode safety check intact:
// the app's own private OpenCode 2.1.4 runtime, the student's key sealed with DPAPI, live route
// evidence, the full free-only call-graph gate, and promptOnRoute as the only way to send a prompt.
// A route lives under a minute by design, so each session is short and the job runner re-opens it.

export const OPENCODE_ID = 'opencode';

interface StoredReference {
  ref: string;
  attestation: OwnerBillingAttestation;
}

// Newest stored OpenCode credential reference: non-secret metadata only.
export function storedOpenCodeReference(profileRoot: string): StoredReference | undefined {
  const directory = join(profileRoot, 'secrets');
  if (!existsSync(directory)) return undefined;
  const found = readdirSync(directory)
    .filter((name) => /^[a-f0-9-]{36}\.json$/.test(name))
    .map((name) => {
      try {
        return JSON.parse(readFileSync(join(directory, name), 'utf8')) as Record<string, string>;
      } catch {
        return undefined;
      }
    })
    .filter((entry): entry is Record<string, string> => entry?.providerId === OPENCODE_ID)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
  if (!found) return undefined;
  return {
    ref: found.ref,
    attestation: {
      accountLabel: found.accountLabel,
      billingExposure: found.billingExposure as OwnerBillingAttestation['billingExposure'],
      evidenceSource: found.billingEvidenceSource,
      observedAt: found.billingObservedAt,
      termsUrl: found.termsSourceUrl,
    },
  };
}

export interface OpenCodeAdapter extends ProviderAdapter {
  credentialStored(): boolean;
  open(input: {
    profileId: string;
    workId: string;
    authorization: Omit<DocumentAuthorization, 'providerId' | 'accountId'>;
    requiredContext: number;
  }): Promise<ProviderSession | RouteBlocked>;
}

export function openCodeAdapter(context: { profileRoot: string; lastCheck: (id: string) => LastCheck | undefined; environment?: NodeJS.ProcessEnv }): OpenCodeAdapter {
  const environment = context.environment ?? process.env;
  // The pinned runtime is installed with the app (M4 packaging); until then a developer points to it.
  const executablePath = () => environment.ACADEMIC_AGENT_OPENCODE_EXE;
  const compose = (): ProviderStatus => {
    const path = executablePath();
    const stored = Boolean(storedOpenCodeReference(context.profileRoot));
    const installed = Boolean(path && existsSync(path));
    const check = context.lastCheck(OPENCODE_ID);
    const connection = !installed ? 'UNAVAILABLE' : !stored ? 'NOT_SIGNED_IN' : check?.result === 'CONNECTED' ? 'CONNECTED' : 'NOT_TESTED';
    return {
      providerId: OPENCODE_ID,
      label: 'OpenCode',
      kind: 'opencode',
      available: installed,
      connection,
      version: installed ? approvedRuntime.version : null,
      cost: 'FREE',
      // Checked live, per account, before every use; unknown terms block real coursework there.
      dataTerms: null,
      contextTokens: null,
      reason: !installed
        ? `OpenCode needs the app's private OpenCode ${approvedRuntime.version} runtime, which is not installed yet.`
        : !stored
          ? 'Add your OpenCode key with the connect step in the live run guide.'
          : connection === 'NOT_TESTED'
            ? 'Key stored. Test the connection: only free models are ever used, and that is checked before every request.'
            : null,
    };
  };
  let status = compose();
  return {
    id: OPENCODE_ID,
    label: 'OpenCode',
    kind: 'opencode',
    credentialStored: () => Boolean(storedOpenCodeReference(context.profileRoot)),
    async refresh() {
      return (status = compose());
    },
    current: () => status,
    async send() {
      // OpenCode prompts only through promptOnRoute inside an open session.
      throw new Error('PROVIDER_UNAVAILABLE');
    },
    async open(input) {
      const path = executablePath();
      const stored = storedOpenCodeReference(context.profileRoot);
      if (!path || !existsSync(path)) return { status: 'WAITING_MODEL', reason: 'PROVIDER_UNAVAILABLE' };
      if (!stored) return { status: 'WAITING_MODEL', reason: 'PROVIDER_NOT_SIGNED_IN' };
      const runtime = createPrivateRuntime(context.profileRoot);
      let executable: ReturnType<typeof inspectExecutable>;
      try {
        executable = inspectExecutable(path, runtime);
      } catch {
        return { status: 'BLOCKED', reason: 'UNVERIFIED_EXECUTABLE' };
      }
      const catalog = parseCatalog(readPrivateMetadata(runtime, executable, '/api/model'));
      const selected = catalog.find((model) => model.enabled && classifyCost(model.cost) === 'FREE');
      if (!selected) return { status: 'WAITING_MODEL', reason: 'NO_FREE_MODEL' };
      const model = modelKey(selected);
      const workspace = join(runtime.profileRoot, 'workspaces', input.workId, 'opencode');
      mkdirSync(workspace, { recursive: true });
      const configuration = buildConfiguration({ model, catalog, workspace, runtimeRoot: runtime.root });
      writeRuntimeConfiguration(runtime, configuration);
      const server = await startPrivateServer(runtime, executable, prepareProviderInjection(runtime, stored.ref));
      try {
        const evidence = await readLiveEvidence({ server, runtime, executable, configuration, credentialConnected: true, attestation: stored.attestation });
        const grant = issueDocumentGrant({ ...input.authorization, providerId: selected.providerID, accountId: evidence.account.accountId });
        const request: RouteRequest = {
          providerId: selected.providerID,
          modelId: selected.id,
          material: input.authorization.material,
          documentScope: { ...scopeForGrant(grant) },
          requiredInput: ['text'],
          requiredContext: input.requiredContext,
          evidence,
        };
        const route = checkRoute(request);
        if (route.status !== 'ELIGIBLE') {
          await stopPrivateServer(server).catch(() => undefined);
          return route;
        }
        const broker = new PacketBroker({
          profileRoot: context.profileRoot,
          profileId: input.profileId,
          source: 'LIVE_METADATA',
          workOrder: (id) => (id === input.workId ? grant : undefined),
          route: (id) => (id === route.id ? { route, evidence, request } : undefined),
        });
        const packet = broker.buildPacket(input.workId, route.id);
        return {
          providerId: OPENCODE_ID,
          route,
          packet,
          source: 'LIVE_METADATA',
          recheckRoute() {
            try {
              return assertCurrentRoute(route, evidence, request, 'LIVE_METADATA');
            } catch (error) {
              return { status: 'WAITING_MODEL', reason: (error as Error).message };
            }
          },
          async prompt(text, signal) {
            return (await promptOnRoute(server, { route, current: () => evidence, dispatchRequest: request, text, signal })).text;
          },
          close: () => stopPrivateServer(server),
        };
      } catch (error) {
        await stopPrivateServer(server).catch(() => undefined);
        const code = (error as Error).message;
        return { status: 'BLOCKED', reason: /^[A-Z_]{3,64}$/.test(code) ? code : 'OPENCODE_START_FAILED' };
      }
    },
  };
}
