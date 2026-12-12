// Start empty so credentials, billing overrides and startup hooks for any
// provider stay out of child processes. Adapters add their own private paths.
export function workerEnvironment(source: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const environment: NodeJS.ProcessEnv = {};
  for (const key of ['SystemRoot', 'WINDIR', 'SystemDrive', 'ProgramData', 'ComSpec']) {
    const value = source[key];
    if (value !== undefined) environment[key] = value;
  }
  return environment;
}
