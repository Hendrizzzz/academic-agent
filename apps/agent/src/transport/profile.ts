import { lstatSync, mkdirSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

// Fixed developer-independent OS helper. Paths enter via stdin, never script text.
const aclScript = `
$ErrorActionPreference = 'Stop'
try {
  $root = [Console]::In.ReadToEnd()
  $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User
  $acl = [IO.Directory]::GetAccessControl($root)
  if ($acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $sid.Value) { throw 'PROFILE_OWNER' }
  $acl.SetAccessRuleProtection($true, $false)
  foreach ($rule in @($acl.Access)) { [void]$acl.RemoveAccessRuleSpecific($rule) }
  $inherit = [Security.AccessControl.InheritanceFlags]'ContainerInherit,ObjectInherit'
  foreach ($allowed in @($sid, [Security.Principal.SecurityIdentifier]::new('S-1-5-18'))) {
    $rule = [Security.AccessControl.FileSystemAccessRule]::new($allowed, 'FullControl', $inherit, 'None', 'Allow')
    [void]$acl.AddAccessRule($rule)
  }
  [IO.Directory]::SetAccessControl($root, $acl)
  $verified = [IO.Directory]::GetAccessControl($root)
  if (-not $verified.AreAccessRulesProtected) { throw 'PROFILE_INHERITANCE' }
  foreach ($rule in $verified.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])) {
    if ($rule.AccessControlType -ne 'Allow' -or $rule.IdentityReference.Value -notin @($sid.Value, 'S-1-5-18')) { throw 'PROFILE_ACL' }
  }
  # Existing children may have protected or explicit ACLs. Refuse those that
  # still permit another principal; changing the root alone is insufficient.
  $pending = [Collections.Generic.Stack[string]]::new()
  $pending.Push($root)
  $count = 0
  while ($pending.Count -gt 0) {
    $path = $pending.Pop()
    $attributes = [IO.File]::GetAttributes($path)
    if (($attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'PROFILE_REPARSE_POINT' }
    if (($attributes -band [IO.FileAttributes]::Directory) -ne 0) {
      $security = [IO.Directory]::GetAccessControl($path)
      foreach ($child in [IO.Directory]::GetFileSystemEntries($path)) { $pending.Push($child) }
    } else { $security = [IO.File]::GetAccessControl($path) }
    if ($security.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $sid.Value) { throw 'PROFILE_OWNER' }
    foreach ($rule in $security.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])) {
      if ($rule.AccessControlType -ne 'Allow' -or $rule.IdentityReference.Value -notin @($sid.Value, 'S-1-5-18')) { throw 'PROFILE_CHILD_ACL' }
    }
    $count++
    if ($count -gt 10000) { throw 'PROFILE_SCAN_LIMIT' }
  }
  [Console]::Out.Write('PRIVATE_PROFILE_VERIFIED')
} catch { [Console]::Error.Write('PROFILE_PRIVACY_UNAVAILABLE'); exit 1 }
`;

export function profileLocation(input: string) {
  if (process.platform !== 'win32') throw new Error('UNSUPPORTED_PLATFORM');
  if (!isAbsolute(input)) throw new Error('PROFILE_ROOT_MUST_BE_ABSOLUTE');
  const root = resolve(input);
  if (root === dirname(root)) throw new Error('PROFILE_ROOT_MUST_BE_DEDICATED');
  // Reject symlinks/junctions in all existing components before creating anything.
  for (let part = root; ; part = dirname(part)) {
    try { if (lstatSync(part).isSymbolicLink()) throw new Error('PROFILE_REPARSE_POINT'); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    if (part === dirname(part)) break;
  }
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const canonical = realpathSync.native(root);
  const profileId = createHash('sha256').update(canonical.toLowerCase()).digest('hex');
  return { root: canonical, profileId, endpoint: '\\\\.\\pipe\\academic-agent-' + profileId };
}
export function secureProfile(root: string) {
  const executable = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const result = spawnSync(executable, ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(aclScript, 'utf16le').toString('base64')], { input: root, encoding: 'utf8', windowsHide: true, timeout: 15000, maxBuffer: 4096 });
  if (result.error || result.status !== 0 || result.stdout !== 'PRIVATE_PROFILE_VERIFIED') throw new Error('PROFILE_PRIVACY_UNAVAILABLE');
}
