import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

// Fixed, developer-independent scripts. Only base64 payload bytes enter stdin.
// No argument, environment variable or script interpolation contains a secret.
const protectScript = `
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
if ($ExecutionContext.SessionState.LanguageMode -ne 'FullLanguage') { exit 1 }
try {
  Add-Type -AssemblyName System.Security
  $payload = [Convert]::FromBase64String([Console]::In.ReadToEnd())
  try {
    $result = [Security.Cryptography.ProtectedData]::Protect($payload, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)
    [Console]::Out.Write([Convert]::ToBase64String($result))
  } finally { [Array]::Clear($payload, 0, $payload.Length) }
} catch { exit 1 }
`;

const unprotectScript = `
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
if ($ExecutionContext.SessionState.LanguageMode -ne 'FullLanguage') { exit 1 }
try {
  Add-Type -AssemblyName System.Security
  $payload = [Convert]::FromBase64String([Console]::In.ReadToEnd())
  try {
    $result = [Security.Cryptography.ProtectedData]::Unprotect($payload, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)
    try { [Console]::Out.Write([Convert]::ToBase64String($result)) }
    finally { [Array]::Clear($result, 0, $result.Length) }
  } finally { [Array]::Clear($payload, 0, $payload.Length) }
} catch { exit 1 }
`;

function transformSecret(bytes: Uint8Array, script: string): Buffer {
  if (process.platform !== 'win32' || bytes.byteLength === 0 || bytes.byteLength > 1024 * 1024) {
    throw new Error('SECRET_STORE_UNAVAILABLE');
  }
  const environment: NodeJS.ProcessEnv = {};
  for (const key of [
    'SystemRoot',
    'WINDIR',
    'SystemDrive',
    'USERPROFILE',
    'APPDATA',
    'LOCALAPPDATA',
    'TEMP',
    'TMP',
  ]) {
    if (process.env[key] !== undefined) environment[key] = process.env[key];
  }
  const payload = Buffer.from(bytes);
  try {
    const executable = join(
      process.env.SystemRoot ?? 'C:\\Windows',
      'System32',
      'WindowsPowerShell',
      'v1.0',
      'powershell.exe',
    );
    const result = spawnSync(
      executable,
      [
        '-NoLogo',
        '-NoProfile',
        '-NonInteractive',
        '-EncodedCommand',
        Buffer.from(script, 'utf16le').toString('base64'),
      ],
      {
        input: payload.toString('base64'),
        encoding: 'utf8',
        env: environment,
        windowsHide: true,
        timeout: 30000,
        maxBuffer: 2 * 1024 * 1024,
      },
    );
    if (result.error || result.status !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(result.stdout)) {
      throw new Error('SECRET_STORE_UNAVAILABLE');
    }
    const decoded = Buffer.from(result.stdout, 'base64');
    if (decoded.toString('base64') !== result.stdout) {
      decoded.fill(0);
      throw new Error('SECRET_STORE_UNAVAILABLE');
    }
    return decoded;
  } catch {
    // Never expose OS exception text, helper output, payloads or private paths.
    throw new Error('SECRET_STORE_UNAVAILABLE');
  } finally {
    payload.fill(0);
  }
}

export function protectSecret(plaintext: Uint8Array): Buffer {
  return transformSecret(plaintext, protectScript);
}

export function unprotectSecret(protectedBlob: Uint8Array): Buffer {
  return transformSecret(protectedBlob, unprotectScript);
}
