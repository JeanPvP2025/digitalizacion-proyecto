import { describe, expect, it } from "vitest";
import { resolveRuntimeMode, shouldUseSecureCookies } from "@/lib/runtime/mode";

describe("runtime mode selection", () => {
  it("defaults to the connected online mode outside the portable runtime", () => {
    expect(resolveRuntimeMode({})).toBe("online");
  });

  it("distinguishes a central LAN server from a single-computer installation", () => {
    expect(resolveRuntimeMode({ portableRuntime: "true", networkMode: "lan" })).toBe("lan");
    expect(resolveRuntimeMode({ portableRuntime: "true", networkMode: "local" })).toBe("local");
  });

  it("fails closed for a portable runtime with a missing or unknown mode", () => {
    expect(resolveRuntimeMode({ portableRuntime: "true" })).toBe("misconfigured");
    expect(resolveRuntimeMode({ portableRuntime: "true", networkMode: "demo" })).toBe("misconfigured");
  });

  it("uses secure cookies for online production and TLS-backed LAN while preserving loopback HTTP", () => {
    expect(shouldUseSecureCookies({ nodeEnvironment: "production" })).toBe(true);
    expect(shouldUseSecureCookies({ portableRuntime: "true", networkMode: "lan", nodeEnvironment: "production" })).toBe(true);
    expect(shouldUseSecureCookies({ portableRuntime: "true", networkMode: "local", nodeEnvironment: "production" })).toBe(false);
    expect(shouldUseSecureCookies({ portableRuntime: "true", networkMode: "lan", secureCookies: "true" })).toBe(true);
    expect(shouldUseSecureCookies({ portableRuntime: "true", networkMode: "lan", secureCookies: "false" })).toBe(false);
    expect(shouldUseSecureCookies({ portableRuntime: "true", networkMode: "invalid" })).toBe(true);
  });
});
