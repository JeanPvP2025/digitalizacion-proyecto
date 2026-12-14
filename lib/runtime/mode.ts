export type RuntimeMode = "online" | "lan" | "local" | "misconfigured";

export type RuntimeModeEnvironment = {
  portableRuntime?: string;
  networkMode?: string;
  nodeEnvironment?: string;
  secureCookies?: string;
};

export function resolveRuntimeMode(environment: RuntimeModeEnvironment): RuntimeMode {
  if (environment.portableRuntime !== "true") return "online";
  if (environment.networkMode === "lan" || environment.networkMode === "local") return environment.networkMode;
  return "misconfigured";
}

export function shouldUseSecureCookies(environment: RuntimeModeEnvironment): boolean {
  const mode = resolveRuntimeMode(environment);
  if (mode === "online") return environment.nodeEnvironment === "production";
  if (mode === "misconfigured") return true;
  if (mode === "lan") return environment.secureCookies !== "false";
  return environment.secureCookies === "true";
}

export function getRuntimeMode(): RuntimeMode {
  return resolveRuntimeMode({
    portableRuntime: process.env.NODRIA_PORTABLE_RUNTIME,
    networkMode: process.env.NODRIA_NETWORK_MODE,
  });
}
