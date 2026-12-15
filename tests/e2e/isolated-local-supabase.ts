import { readFileSync, realpathSync } from "node:fs";
import os from "node:os";
import path from "node:path";

type IsolatedSupabaseProject = { root: string; projectId: string; apiPort: number };

function readIsolatedSupabaseProject(projectRoot?: string): IsolatedSupabaseProject {
  const requestedRoot = projectRoot ?? process.env.NODRIA_TEST_SUPABASE_WORKDIR ?? process.cwd();
  const resolvedRoot = realpathSync(requestedRoot);
  const resolvedTemp = realpathSync(os.tmpdir());
  const relativeRoot = path.relative(resolvedTemp, resolvedRoot);

  if (!relativeRoot || relativeRoot === ".." || relativeRoot.startsWith(".." + path.sep) || path.isAbsolute(relativeRoot)) {
    throw new Error("Refusing fixture mutations outside a disposable project copy under the system temp directory.");
  }

  const configPath = path.join(resolvedRoot, "supabase", "config.toml");
  const config = readFileSync(configPath, "utf8");
  const match = config.match(/^\s*project_id\s*=\s*"([a-z0-9-]+)"\s*(?:#.*)?$/m);
  const projectId = match?.[1];

  if (!projectId || !/^nodria-qa-[0-9a-f]{8}$/.test(projectId)) {
    throw new Error("Refusing fixture mutations unless supabase/config.toml uses a unique nodria-qa-<8-hex-id> project id.");
  }

  let inApiSection = false;
  let configuredApiPort: number | undefined;
  for (const line of config.split(/\r?\n/)) {
    const section = line.match(/^\s*\[([^\]]+)\]\s*$/)?.[1];
    if (section) {
      inApiSection = section === "api";
      continue;
    }
    if (!inApiSection) continue;
    const port = line.match(/^\s*port\s*=\s*(\d+)\s*(?:#.*)?$/)?.[1];
    if (port) {
      configuredApiPort = Number(port);
      break;
    }
  }
  const apiPort = configuredApiPort;
  if (typeof apiPort !== "number" || !Number.isInteger(apiPort) || apiPort < 1024 || apiPort > 65535) {
    throw new Error("Refusing fixture mutations because the isolated Supabase API port is missing or invalid.");
  }

  return { root: resolvedRoot, projectId, apiPort };
}

export function resolveIsolatedSupabaseDatabaseContainer(projectRoot?: string): string {
  const project = readIsolatedSupabaseProject(projectRoot);
  return "supabase_db_" + project.projectId;
}

export function assertIsolatedSupabaseApiUrl(value: string | undefined, projectRoot?: string): void {
  const project = readIsolatedSupabaseProject(projectRoot);
  let url: URL;
  try {
    if (!value) throw new Error("empty URL");
    url = new URL(value);
  } catch {
    throw new Error("Refusing connected fixtures without a valid local Supabase API URL.");
  }

  if (
    url.protocol !== "http:" ||
    url.hostname !== "127.0.0.1" ||
    url.port !== String(project.apiPort) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error("Refusing connected fixtures unless the API URL matches the isolated project's loopback API port.");
  }
}
