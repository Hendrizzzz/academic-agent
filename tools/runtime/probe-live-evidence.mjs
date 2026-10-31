// No-inference observation of the live evidence builder against the real pinned OpenCode v2.1.4:
// starts the engine-owned private server WITHOUT any credential, reads metadata only and prints which
// evidence facts are observed true/false. It never prompts, signs in, pays or touches a school.
import { mkdtempSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPrivateRuntime, inspectExecutable, readPrivateMetadata } from '../../apps/agent/src/workers/opencode/private-server.ts';
import { startPrivateServer, stopPrivateServer } from '../../apps/agent/src/workers/opencode/server.ts';
import { buildConfiguration, writeRuntimeConfiguration } from '../../apps/agent/src/workers/opencode/configuration.ts';
import { classifyCost, modelKey, parseCatalog } from '../../apps/agent/src/workers/opencode/catalog.ts';
import { readLiveEvidence } from '../../apps/agent/src/workers/opencode/live-evidence-reader.ts';

if (process.argv.length !== 3) throw new Error('USAGE_ABSOLUTE_OPENCODE_EXECUTABLE_REQUIRED');
const root = mkdtempSync(join(tmpdir(), 'academic-live-evidence-'));
let server;
try {
  const runtime = createPrivateRuntime(root);
  const executable = inspectExecutable(process.argv[2], runtime);
  const catalog = parseCatalog(readPrivateMetadata(runtime, executable, '/api/model'));
  const selected = catalog.find((model) => model.enabled && classifyCost(model.cost) === 'FREE');
  if (!selected) throw new Error('WAITING_MODEL');
  const workspace = join(runtime.profileRoot, 'workspaces', 'live-evidence-probe');
  mkdirSync(workspace, { recursive: true });
  const configuration = buildConfiguration({ model: modelKey(selected), catalog, workspace, runtimeRoot: runtime.root });
  writeRuntimeConfiguration(runtime, configuration);
  server = await startPrivateServer(runtime, executable);
  const evidence = await readLiveEvidence({
    server,
    runtime,
    executable,
    configuration,
    credentialConnected: false,
    attestation: {
      accountLabel: 'no-account-probe',
      billingExposure: 'UNKNOWN',
      evidenceSource: 'NONE',
      observedAt: new Date().toISOString(),
      termsUrl: 'https://opencode.ai/docs/zen/',
    },
  });
  console.log(JSON.stringify({
    status: 'LIVE_EVIDENCE_OBSERVATION_NO_INFERENCE',
    source: evidence.source,
    config: { sourcesVerified: evidence.config.sourcesVerified, effectivePoliciesVerified: evidence.config.effectivePoliciesVerified, integrationsDisabled: evidence.config.integrationsDisabled, unpinnedDelegationDenied: evidence.config.unpinnedDelegationDenied, schemaKeys: evidence.config.schemaKeys.length },
    catalogModels: evidence.catalog.length,
    catalogPriceSourceVerified: evidence.catalogPriceSourceVerified,
    callGraphComplete: evidence.callGraphComplete,
    audit: evidence.audit,
    capabilities: evidence.capabilities,
    account: { connected: evidence.account.connected, billingExposure: evidence.account.billingExposure },
    closureVerified: evidence.closure.verified,
    note: 'No credential connected, so the account is unconnected and no route can be eligible. No prompt was sent.',
  }, null, 1));
} finally {
  if (server) await stopPrivateServer(server).catch(() => undefined);
}
