import {
  lstatSync,
  mkdirSync,
  realpathSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  openSync,
  readSync,
  closeSync,
} from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

// Fixed developer-independent OS helper. Paths enter via stdin, never script text.
const aclScript = `
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try {
  $inputData = [Console]::In.ReadToEnd() | ConvertFrom-Json
  $root = $inputData.root
  $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User
  $acl = [IO.Directory]::GetAccessControl($root)
  if ($acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $sid.Value) { throw 'PROFILE_OWNER' }
  if ($inputData.initialize) {
    # Only an empty root may be hardened. Never propagate ACL changes into
    # preexisting data, even when the later privacy scan would refuse it.
    if ([IO.Directory]::EnumerateFileSystemEntries($root).GetEnumerator().MoveNext()) { throw 'PROFILE_NOT_EMPTY' }
    $acl.SetAccessRuleProtection($true, $false)
    foreach ($rule in @($acl.Access)) { [void]$acl.RemoveAccessRuleSpecific($rule) }
    $inherit = [Security.AccessControl.InheritanceFlags]'ContainerInherit,ObjectInherit'
    foreach ($allowed in @($sid, [Security.Principal.SecurityIdentifier]::new('S-1-5-18'))) {
      $rule = [Security.AccessControl.FileSystemAccessRule]::new($allowed, 'FullControl', $inherit, 'None', 'Allow')
      [void]$acl.AddAccessRule($rule)
    }
    [IO.Directory]::SetAccessControl($root, $acl)
  }
  $verified = [IO.Directory]::GetAccessControl($root)
  if (-not $verified.AreAccessRulesProtected) { throw 'PROFILE_INHERITANCE' }
  foreach ($rule in $verified.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])) {
    if ($rule.AccessControlType -ne 'Allow' -or $rule.IdentityReference.Value -notin @($sid.Value, 'S-1-5-18')) { throw 'PROFILE_ACL' }
  }
  # Read-only depth-first enumeration retains one iterator per depth, rather
  # than materializing a large runtime/cache tree or imposing an entry ceiling.
  $pending = [Collections.Generic.Stack[Collections.IEnumerator]]::new()
  $pending.Push([IO.Directory]::EnumerateFileSystemEntries($root).GetEnumerator())
  while ($pending.Count -gt 0) {
    $iterator = $pending.Peek()
    if (-not $iterator.MoveNext()) { $iterator.Dispose(); [void]$pending.Pop(); continue }
    $path = $iterator.Current
    $attributes = [IO.File]::GetAttributes($path)
    if (($attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'PROFILE_REPARSE_POINT' }
    if (($attributes -band [IO.FileAttributes]::Directory) -ne 0) {
      $security = [IO.Directory]::GetAccessControl($path)
      $pending.Push([IO.Directory]::EnumerateFileSystemEntries($path).GetEnumerator())
    } else { $security = [IO.File]::GetAccessControl($path) }
    if ($security.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $sid.Value) { throw 'PROFILE_OWNER' }
    foreach ($rule in $security.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])) {
      if ($rule.AccessControlType -ne 'Allow' -or $rule.IdentityReference.Value -notin @($sid.Value, 'S-1-5-18')) { throw 'PROFILE_CHILD_ACL' }
    }
  }
  [Console]::Out.Write('PRIVATE_PROFILE_VERIFIED')
} catch {
  $reason = $_.Exception.Message
  if ($reason -notin @('PROFILE_OWNER','PROFILE_NOT_EMPTY','PROFILE_INHERITANCE','PROFILE_ACL','PROFILE_CHILD_ACL','PROFILE_REPARSE_POINT')) { $reason = 'PROFILE_CHECK_FAILED' }
  [Console]::Error.Write($reason); exit 1
}
`;

const privacyReasons = [
  'PROFILE_OWNER',
  'PROFILE_NOT_EMPTY',
  'PROFILE_INHERITANCE',
  'PROFILE_ACL',
  'PROFILE_CHILD_ACL',
  'PROFILE_REPARSE_POINT',
  'PROFILE_CHECK_FAILED',
  'PROFILE_HELPER_UNAVAILABLE',
  'PROFILE_CHECK_TIMEOUT',
  'PROFILE_UNRECOGNIZED',
];
function privacyFailure(reason: string) {
  return Object.assign(new Error('PROFILE_PRIVACY_UNAVAILABLE'), { reason });
}
export function privacyFailureReason(error: unknown) {
  const reason = (error as { reason?: unknown } | null)?.reason;
  return typeof reason === 'string' && privacyReasons.includes(reason) ? reason : undefined;
}

export function profileLocation(input: string) {
  if (process.platform !== 'win32') throw new Error('UNSUPPORTED_PLATFORM');
  if (!isAbsolute(input)) throw new Error('PROFILE_ROOT_MUST_BE_ABSOLUTE');
  const root = resolve(input);
  if (root === dirname(root)) throw new Error('PROFILE_ROOT_MUST_BE_DEDICATED');
  // Reject symlinks/junctions in all existing components before creating anything.
  for (let part = root; ; part = dirname(part)) {
    try {
      if (lstatSync(part).isSymbolicLink()) throw new Error('PROFILE_REPARSE_POINT');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    if (part === dirname(part)) break;
  }
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const canonical = realpathSync.native(root);
  const profileId = createHash('sha256').update(canonical.toLowerCase()).digest('hex');
  return { root: canonical, profileId, endpoint: '\\\\.\\pipe\\academic-agent-' + profileId };
}
export function secureProfile(root: string) {
  if (lstatSync(root).isSymbolicLink()) throw privacyFailure('PROFILE_REPARSE_POINT');
  const marker = join(root, '.academic-agent-profile'),
    markerValue = 'AcademicAgent profile v1\n';
  const entries = readdirSync(root),
    initialize = entries.length === 0;
  let recognized = false;
  try {
    const stat = lstatSync(marker);
    recognized =
      stat.isFile() &&
      !stat.isSymbolicLink() &&
      stat.size === Buffer.byteLength(markerValue) &&
      readFileSync(marker, 'utf8') === markerValue;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const hasVerifiedMarker = recognized;
  // Compatibility with the already-private M1 checkpoint before markers existed.
  // Recognition never authorizes ACL mutation: existing roots are read-only checked.
  if (
    !initialize &&
    !recognized &&
    entries.every(
      (name) =>
        [
          'engine.sqlite',
          'engine.sqlite-wal',
          'engine.sqlite-shm',
          'endpoint.json',
          'candidates',
          'artifacts',
          'quarantine',
        ].includes(name) || /^endpoint-[a-f0-9-]{36}\.tmp$/.test(name),
    )
  ) {
    try {
      const file = join(root, 'engine.sqlite'),
        stat = lstatSync(file);
      if (stat.isFile() && !stat.isSymbolicLink()) {
        const fd = openSync(file, 'r'),
          header = Buffer.alloc(16);
        try {
          recognized =
            readSync(fd, header, 0, 16, 0) === 16 && header.toString() === 'SQLite format 3\0';
        } finally {
          closeSync(fd);
        }
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
  if (!initialize && !recognized) throw privacyFailure('PROFILE_UNRECOGNIZED');
  const executable = join(
    process.env.SystemRoot ?? 'C:\\Windows',
    'System32',
    'WindowsPowerShell',
    'v1.0',
    'powershell.exe',
  );
  // PowerShell 5.1 redirected stdin may use an OEM code page. ASCII JSON escapes
  // preserve all UTF-16 code units, including surrogate pairs, under any code page.
  const input = JSON.stringify({ root, initialize }).replace(
    /[\u007f-\uffff]/g,
    (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'),
  );
  const result = spawnSync(
    executable,
    [
      '-NoLogo',
      '-NoProfile',
      '-NonInteractive',
      '-EncodedCommand',
      Buffer.from(aclScript, 'utf16le').toString('base64'),
    ],
    { input, encoding: 'utf8', windowsHide: true, timeout: 60000, maxBuffer: 4096 },
  );
  if (result.error)
    throw privacyFailure(
      (result.error as NodeJS.ErrnoException).code === 'ETIMEDOUT'
        ? 'PROFILE_CHECK_TIMEOUT'
        : 'PROFILE_HELPER_UNAVAILABLE',
    );
  if (result.status !== 0 || result.stdout !== 'PRIVATE_PROFILE_VERIFIED')
    throw privacyFailure(
      privacyReasons.includes(result.stderr) ? result.stderr : 'PROFILE_CHECK_FAILED',
    );
  if (!hasVerifiedMarker) writeFileSync(marker, markerValue, { flag: 'wx', mode: 0o600 });
}
