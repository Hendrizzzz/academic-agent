import { mkdtempSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createCodexStatusReader } from '../../apps/agent/src/workers/subscriptions/codex-status.ts';
import { createCodexSubscriptionProvider } from '../../apps/agent/src/workers/subscriptions/codex-adapter.ts';
import { createCodexExecutor } from '../../apps/agent/src/workers/subscriptions/codex-exec.ts';
import { dispatchWork } from '../../apps/agent/src/workers/shared/dispatch.ts';
import { profileLocation, secureProfile } from '../../apps/agent/src/transport/profile.ts';
import { Store } from '../../apps/agent/src/store/database.ts';
import { manifest } from '../../tests/fixtures/opencode/candidate-packet.ts';
import { frozen } from '../../tests/fixtures/artifacts/verification.ts';
import { bindReport } from './subscription-report.ts';

// No arguments: read-only preflight. Only an explicit, separately authorized
// synthetic test may proceed beyond the read. No account overrides or API keys.
async function main() {
  const args = process.argv.slice(2);
  const live = args.includes('--i-authorize-synthetic-public-run');
  const required = ['--i-authorize-synthetic-public-run', '--personal-use', '--auto-reload-off'];
  if (args.length && (args.length !== required.length || !required.every(arg => args.includes(arg))))
    return { status: 'BLOCKED', reason: 'CONFIRMATIONS_REQUIRED' };
  const executable = join(homedir(), 'AppData/Roaming/npm/node_modules/@openai/codex/node_modules',
    '@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe');
  const readStatus = createCodexStatusReader(executable);
  const first = await readStatus();
  const models = (first.models as { data: { id: string; isDefault: boolean }[] }).data;
  const model = models.find(entry => entry.isDefault)?.id;
  if (!model) return { status: 'BLOCKED', reason: 'NO_DEFAULT_MODEL' };
  const at = new Date().toISOString();
  let initial = true;
  const provider = createCodexSubscriptionProvider({
    model, contextBytes: 100000,
    confirmations: () => live ? { personalUseConfirmedAt: at, autoReloadOffConfirmedAt: at } : {},
    readStatus: async () => {
      if (initial) { initial = false; return first; }
      return readStatus();
    },
    execute: createCodexExecutor({ executable, model }),
  });
  const check = await provider.refresh();
  if (check.status === 'BLOCKED') return { status: check.status, reason: check.reason };
  if (!live) return { status: 'BLOCKED', reason: 'TEST_NOT_AUTHORIZED' };
  const root = mkdtempSync(join(homedir(), 'AppData/Local/AcademicReport-'));
  const location = profileLocation(root);
  secureProfile(location.root);
  const db = new Store(location.root, location.profileId);
  try {
    const revision = 'synthetic-report-v1';
    db.createProject('project');
    db.createRevision('project', revision);
    const work = db.enqueueWork('project', revision);
    const binding = bindReport(location.root, work.id, provider);
    const outline = manifest.expectedSections.map(({ id, title }: { id: string; title: string }) => ({ id, title }));
    const outcome = await dispatchWork({
      store: db, profileRoot: location.root, workId: work.id, packetSource: 'LIVE_METADATA',
      plan: { requirementRevisionId: revision, outline }, title: 'Format comparison', criteria: frozen,
      wordBand: { min: 900, max: 1100 }, requiredTables: [{ sectionId: 'comparison', minBodyRows: 3 }],
      renderDirectory: join(location.root, 'render'), sectionAttempts: 1,
    }, [binding], () => ({ providers: [provider.id], writer: '', reviewer: '' }));
    return outcome.status === 'PUBLISHED'
      ? { status: outcome.status, readiness: outcome.artifact.readiness, path: outcome.artifact.path }
      : { status: outcome.status };
  } finally {
    db.close();
    writeFileSync(join(location.root, 'subscription-audit.json'), JSON.stringify(provider.audit()), { flag: 'wx' });
  }
}

main().then(result => {
  console.log(JSON.stringify(result));
  if (result.status !== 'PUBLISHED' || result.readiness !== 'PREPARED_PRIVATE') process.exitCode = 1;
}).catch(() => {
  console.log(JSON.stringify({ status: 'BLOCKED', reason: 'SUBSCRIPTION_PROOF_UNAVAILABLE' }));
  process.exitCode = 1;
});
