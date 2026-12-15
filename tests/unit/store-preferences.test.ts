import { beforeEach, describe, expect, it, vi } from "vitest";
import { PC_BUILDER_SAVED_KEY } from "@/lib/pc-builder/saved-builds";
import { RECENT_SEARCHES_STORAGE_KEY } from "@/lib/search";

const FAVORITES_KEY = "nodria.favorites.v1";
const COMPARE_KEY = "nodria.compare.v1";
const OWNER_KEY = "nodria.store-preferences-owner.v1";

function makeStorage(seed: Record<string, string> = {}) {
  const entries = new Map(Object.entries(seed));
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value); },
    removeItem: (key: string) => { entries.delete(key); },
  };
}

function savedBuild(id: string) {
  return {
    id,
    name: "Equipo oficina",
    savedAt: "2026-12-02T10:00:00.000Z",
    selection: {
      cpu: null, motherboard: null, memory: null, case: null,
      gpu: null, psu: null, storage: null, cooler: null,
    },
  };
}

function response(payload: unknown) {
  return new Response(JSON.stringify(payload), { status: 200, headers: { "Content-Type": "application/json" } });
}

describe("account preference migration and session isolation", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("merges guest state once, keeps account data server-side, and clears it on account changes/logout", async () => {
    const guest = {
      favorites: ["product-1"],
      compareProductIds: ["product-1"],
      recentSearches: ["switch poe"],
      savedBuilds: [savedBuild("guest-build")],
    };
    const storage = makeStorage({
      [FAVORITES_KEY]: JSON.stringify(guest.favorites),
      [COMPARE_KEY]: JSON.stringify(guest.compareProductIds),
      [RECENT_SEARCHES_STORAGE_KEY]: JSON.stringify(guest.recentSearches),
      [PC_BUILDER_SAVED_KEY]: JSON.stringify(guest.savedBuilds),
    });
    vi.stubGlobal("window", { localStorage: storage, dispatchEvent: vi.fn() });

    const mergedState = { ...guest };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ mode: "shared", owner: "account-a", state: { favorites: [], compareProductIds: [], recentSearches: [], savedBuilds: [] } }))
      .mockResolvedValueOnce(response({ mode: "shared", owner: "account-a", state: mergedState }));
    vi.stubGlobal("fetch", fetchMock);

    const preferences = await import("@/lib/storefront/store-preferences");
    await expect(preferences.refreshStorePreferences()).resolves.toBe("shared");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ operation: "merge", state: guest });
    expect(preferences.readStorePreferences()).toEqual(mergedState);
    expect(storage.getItem(FAVORITES_KEY)).toBeNull();
    expect(storage.getItem(PC_BUILDER_SAVED_KEY)).toBeNull();
    expect(storage.getItem(OWNER_KEY)).toBe("account-a");

    const accountBState = { favorites: ["product-b"], compareProductIds: [], recentSearches: [], savedBuilds: [] };
    fetchMock.mockResolvedValueOnce(response({ mode: "shared", owner: "account-b", state: accountBState }));
    await expect(preferences.refreshStorePreferences()).resolves.toBe("shared");
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(preferences.readStorePreferences()).toEqual(accountBState);
    expect(storage.getItem(OWNER_KEY)).toBe("account-b");

    fetchMock.mockResolvedValueOnce(response({ mode: "browser" }));
    await expect(preferences.refreshStorePreferences()).resolves.toBe("browser");
    expect(preferences.readStorePreferences()).toEqual({ favorites: [], compareProductIds: [], recentSearches: [], savedBuilds: [] });
    expect(storage.getItem(OWNER_KEY)).toBeNull();
  });

  it("does not migrate stale local data from a previous account into a different account", async () => {
    const storage = makeStorage({
      [FAVORITES_KEY]: JSON.stringify(["old-account-product"]),
      [OWNER_KEY]: "account-a",
    });
    vi.stubGlobal("window", { localStorage: storage, dispatchEvent: vi.fn() });
    const fetchMock = vi.fn().mockResolvedValue(response({
      mode: "shared", owner: "account-b", state: { favorites: [], compareProductIds: [], recentSearches: [], savedBuilds: [] },
    }));
    vi.stubGlobal("fetch", fetchMock);

    const preferences = await import("@/lib/storefront/store-preferences");
    await preferences.refreshStorePreferences();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(preferences.readStorePreferences().favorites).toEqual([]);
    expect(storage.getItem(FAVORITES_KEY)).toBeNull();
  });
});
