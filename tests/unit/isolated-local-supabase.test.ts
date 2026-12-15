import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { assertIsolatedSupabaseApiUrl, resolveIsolatedSupabaseDatabaseContainer } from "../e2e/isolated-local-supabase";

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

async function createSandbox(projectId: string, apiPort = 57201) {
  const root = await mkdtemp(path.join(os.tmpdir(), "nodria-qa-"));
  roots.push(root);
  await mkdir(path.join(root, "supabase"));
  await writeFile(path.join(root, "supabase", "config.toml"), `project_id = "${projectId}"\n\n[api]\nenabled = true\n# Keep a comment ahead of the actual port.\nport = ${apiPort}\n\n[db]\nport = 57235\n`);
  return root;
}

describe("resolveIsolatedSupabaseDatabaseContainer", () => {
  it("derives a database container only from a disposable QA project", async () => {
    const root = await createSandbox("nodria-qa-a1b2c3d4");
    expect(resolveIsolatedSupabaseDatabaseContainer(root)).toBe("supabase_db_nodria-qa-a1b2c3d4");
  });

  it("rejects regular project ids even when the checkout is under TEMP", async () => {
    const root = await createSandbox("nodria-commerce");
    expect(() => resolveIsolatedSupabaseDatabaseContainer(root)).toThrow(/unique nodria-qa/);
  });

  it("rejects the normal checkout before any fixture command can run", () => {
    expect(() => resolveIsolatedSupabaseDatabaseContainer(process.cwd())).toThrow(/outside a disposable project copy/);
  });

  it("only accepts the API URL that matches the isolated project's loopback port", async () => {
    const root = await createSandbox("nodria-qa-a1b2c3d4", 57234);
    expect(() => assertIsolatedSupabaseApiUrl("http://127.0.0.1:57234", root)).not.toThrow();
    expect(() => assertIsolatedSupabaseApiUrl("http://127.0.0.1:56201", root)).toThrow(/matches the isolated project/);
    expect(() => assertIsolatedSupabaseApiUrl("http://example.test:57234", root)).toThrow(/matches the isolated project/);
    expect(() => assertIsolatedSupabaseApiUrl("http://127.0.0.1:57234/other", root)).toThrow(/matches the isolated project/);
  });
});
