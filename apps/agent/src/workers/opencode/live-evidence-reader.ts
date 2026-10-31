import { parseCatalog, unwrap } from './catalog.ts';
import { inspectCapabilities } from './capabilities.ts';
import { verifyConfigurationSources } from './configuration.ts';
import type { buildConfiguration } from './configuration.ts';
import { auditSchemaFrom, buildLiveEvidence } from './live-evidence.ts';
import type { OwnerBillingAttestation } from './live-evidence.ts';
import type { ExecutableIdentity, PrivateRuntime } from './private-server.ts';
import { readServerMetadata } from './server.ts';
import type { PrivateServer } from './server.ts';
import type { RouteEvidence } from './eligibility.ts';

// Metadata-only reads (config read-back, catalog, providers, OpenAPI) from the engine-owned
// private server, then the pure evidence builder. No prompt, session or credential is touched.
// A failed read yields evidence with that fact unproven rather than an exception that could be
// mistaken for success elsewhere; a dead server still throws PRIVATE_METADATA_UNAVAILABLE.
export async function readLiveEvidence(input: {
  server: PrivateServer;
  runtime: PrivateRuntime;
  executable: ExecutableIdentity;
  configuration: ReturnType<typeof buildConfiguration>;
  credentialConnected: boolean;
  attestation: OwnerBillingAttestation;
}): Promise<RouteEvidence> {
  const configResponse = await readServerMetadata(input.server, '/api/config');
  const catalog = parseCatalog(await readServerMetadata(input.server, '/api/model'));
  const providers = unwrap(await readServerMetadata(input.server, '/api/provider'));
  const openapi = await readServerMetadata(input.server, '/openapi.json');
  let sources: { verified: boolean; configurationDigest: string } | undefined;
  try {
    const checked = verifyConfigurationSources(input.runtime, configResponse, input.configuration);
    sources = { verified: checked.verified, configurationDigest: checked.configurationDigest };
  } catch {
    sources = undefined;
  }
  let capabilities: ReturnType<typeof inspectCapabilities>;
  try {
    capabilities = inspectCapabilities(openapi);
  } catch {
    throw new Error('UNVERIFIED_CAPABILITIES');
  }
  return buildLiveEvidence({
    now: Date.now(),
    executable: input.executable,
    capabilities,
    auditSchema: auditSchemaFrom(openapi),
    sources,
    configuration: input.configuration,
    catalog,
    providers,
    healthy: true,
    credentialConnected: input.credentialConnected,
    attestation: input.attestation,
  });
}
