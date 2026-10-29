// Reviewed installed-version identities. Different builds remain blocked until
// executable/schema and enforcement boundaries have been revalidated.
export const approvedRuntime = Object.freeze({
  version: '2.1.4' as const,
  executableSha256: 'b12b0613e9b4a491e5b12d90a5e9bbae6d261fe9688c82bf73125a036963d399',
  schemaDigest: 'aa3cb47ef02efff3ef2ef6b1452ad63823a715eb4912ac46987254564b4c4219',
});

export const classifiedConfigKeys = Object.freeze([
  '$schema',
  'shell',
  'model',
  'default_agent',
  'update',
  'share',
  'enterprise',
  'username',
  'permissions',
  'policies',
  'agents',
  'snapshots',
  'watcher',
  'formatter',
  'lsp',
  'media',
  'tool_output',
  'mcp',
  'compaction',
  'skills',
  'commands',
  'instructions',
  'references',
  'websearch',
  'plugins',
  'worktree',
  'warming',
  'providers',
  'experimental',
]);
