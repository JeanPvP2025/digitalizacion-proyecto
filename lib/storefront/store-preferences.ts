"use client";

import { addRecentSearch, parseRecentSearches, RECENT_SEARCHES_STORAGE_KEY } from "@/lib/search";
import {
  MAX_SAVED_PC_BUILDS,
  PC_BUILDER_SAVED_KEY,
  parseSavedPcBuilds,
  prependSavedPcBuild,
  type SavedPcBuild,
} from "@/lib/pc-builder/saved-builds";

export const FAVORITES_KEY = "nodria.favorites.v1";
export const COMPARE_KEY = "nodria.compare.v1";
const OWNER_KEY = "nodria.store-preferences-owner.v1";

export type StorePreferences = {
  favorites: string[];
  compareProductIds: string[];
  recentSearches: string[];
  savedBuilds: SavedPcBuild[];
};

export type StorePreferenceMutation =
  | { operation: "favorite.add" | "favorite.remove"; productId: string }
  | { operation: "compare.add" | "compare.remove"; productId: string }
  | { operation: "compare.clear" | "search.clear" }
  | { operation: "search.add"; term: string }
  | { operation: "build.upsert"; build: SavedPcBuild }
  | { operation: "build.remove"; id: string };

type StoreMode = "unknown" | "browser" | "shared" | "error";
type PreferencesResponse =
  | { mode: "browser" }
  | { mode: "shared"; owner: string; state: StorePreferences };

const EMPTY: StorePreferences = { favorites: [], compareProductIds: [], recentSearches: [], savedBuilds: [] };
let mode: StoreMode = "unknown";
let sharedOwner: string | null = null;
let sharedState = cloneState(EMPTY);
let refreshPromise: Promise<StoreMode> | null = null;

function cloneState(state: StorePreferences): StorePreferences {
  return {
    favorites: [...state.favorites],
    compareProductIds: [...state.compareProductIds],
    recentSearches: [...state.recentSearches],
    savedBuilds: state.savedBuilds.map((build) => ({ ...build, selection: { ...build.selection } })),
  };
}

function parseStringList(key: string, maximum: number): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    const value: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(value)) return [];
    return [...new Set(value.filter((item): item is string => typeof item === "string" && item.length > 0))].slice(0, maximum);
  } catch {
    return [];
  }
}

function readGuestState(): StorePreferences {
  if (typeof window === "undefined") return cloneState(EMPTY);
  try {
    return {
      favorites: parseStringList(FAVORITES_KEY, 500),
      compareProductIds: parseStringList(COMPARE_KEY, 4),
      recentSearches: parseRecentSearches(window.localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY)),
      savedBuilds: parseSavedPcBuilds(window.localStorage.getItem(PC_BUILDER_SAVED_KEY)).builds,
    };
  } catch {
    return cloneState(EMPTY);
  }
}

function hasPreferences(state: StorePreferences) {
  return state.favorites.length > 0 || state.compareProductIds.length > 0
    || state.recentSearches.length > 0 || state.savedBuilds.length > 0;
}

function removeGuestPreferences() {
  if (typeof window === "undefined") return;
  for (const key of [FAVORITES_KEY, COMPARE_KEY, RECENT_SEARCHES_STORAGE_KEY, PC_BUILDER_SAVED_KEY]) {
    try { window.localStorage.removeItem(key); } catch { /* The server copy remains authoritative. */ }
  }
}

function readSharedOwnerMarker() {
  try { return window.localStorage.getItem(OWNER_KEY); } catch { return null; }
}

function saveSharedOwnerMarker(owner: string) {
  try { window.localStorage.setItem(OWNER_KEY, owner); } catch { /* Polling still refreshes the account state. */ }
}

function notifyStateChanged() {
  window.dispatchEvent(new CustomEvent("nodria:favorites"));
  window.dispatchEvent(new CustomEvent("nodria:compare"));
  window.dispatchEvent(new CustomEvent("nodria:searches"));
  window.dispatchEvent(new CustomEvent("nodria:pc-builds"));
}

function stateFromBrowserStorage(): StorePreferences {
  if (typeof window === "undefined") return cloneState(EMPTY);
  if (mode === "shared") return cloneState(sharedState);
  return readGuestState();
}

export function getStorePreferencesMode(): StoreMode {
  return mode;
}

export function readStorePreferences(): StorePreferences {
  return stateFromBrowserStorage();
}

async function postMutation(body: StorePreferenceMutation | { operation: "merge"; state: StorePreferences }) {
  const response = await fetch("/api/storefront/preferences", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });
  const result: unknown = await response.json().catch(() => null);
  if (!response.ok || !isSharedResponse(result)) {
    const message = isRecord(result) && typeof result.error === "string"
      ? result.error
      : "No se pudieron guardar las preferencias de la cuenta.";
    throw new Error(message);
  }
  return result;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSharedResponse(value: unknown): value is Extract<PreferencesResponse, { mode: "shared" }> {
  if (!isRecord(value) || value.mode !== "shared" || typeof value.owner !== "string" || !isRecord(value.state)) return false;
  const state = value.state;
  return Array.isArray(state.favorites) && state.favorites.every((item) => typeof item === "string")
    && Array.isArray(state.compareProductIds) && state.compareProductIds.every((item) => typeof item === "string")
    && Array.isArray(state.recentSearches) && state.recentSearches.every((item) => typeof item === "string")
    && Array.isArray(state.savedBuilds) && state.savedBuilds.length <= MAX_SAVED_PC_BUILDS
    && parseSavedPcBuilds(JSON.stringify(state.savedBuilds)).invalidEntries === 0;
}

function setSharedState(result: Extract<PreferencesResponse, { mode: "shared" }>) {
  mode = "shared";
  sharedOwner = result.owner;
  sharedState = cloneState(result.state);
  removeGuestPreferences();
  saveSharedOwnerMarker(result.owner);
  notifyStateChanged();
}

export async function refreshStorePreferences(): Promise<StoreMode> {
  if (typeof window === "undefined") return "browser";
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const response = await fetch("/api/storefront/preferences", {
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      mode = "error";
      window.dispatchEvent(new CustomEvent("nodria:store-preferences-error", { detail: "No se pudieron sincronizar tus preferencias." }));
      throw new Error("No se pudieron sincronizar tus preferencias.");
    }
    if (isRecord(payload) && payload.mode === "browser") {
      if (sharedOwner || readSharedOwnerMarker()) {
        sharedState = cloneState(EMPTY);
        sharedOwner = null;
        removeGuestPreferences();
        try { window.localStorage.removeItem(OWNER_KEY); } catch { /* Session boundary remains enforced in memory. */ }
      }
      mode = "browser";
      notifyStateChanged();
      return mode;
    }
    if (!isSharedResponse(payload)) {
      mode = "error";
      throw new Error("La respuesta de preferencias no es válida.");
    }

    const previousOwner = readSharedOwnerMarker();
    if (previousOwner !== payload.owner) {
      const guestState = previousOwner ? cloneState(EMPTY) : readGuestState();
      if (hasPreferences(guestState)) {
        const merged = await postMutation({ operation: "merge", state: guestState });
        setSharedState(merged);
        return mode;
      }
    }

    setSharedState(payload);
    return mode;
  })().catch((error: unknown) => {
    mode = "error";
    throw error;
  }).finally(() => { refreshPromise = null; });
  return refreshPromise;
}

function updateLocalState(current: StorePreferences, mutation: StorePreferenceMutation): StorePreferences {
  const next = cloneState(current);
  if (mutation.operation === "favorite.add") {
    if (!next.favorites.includes(mutation.productId) && next.favorites.length < 500) next.favorites.push(mutation.productId);
  } else if (mutation.operation === "favorite.remove") {
    next.favorites = next.favorites.filter((id) => id !== mutation.productId);
  } else if (mutation.operation === "compare.add") {
    if (!next.compareProductIds.includes(mutation.productId) && next.compareProductIds.length < 4) next.compareProductIds.push(mutation.productId);
  } else if (mutation.operation === "compare.remove") {
    next.compareProductIds = next.compareProductIds.filter((id) => id !== mutation.productId);
  } else if (mutation.operation === "compare.clear") {
    next.compareProductIds = [];
  } else if (mutation.operation === "search.add") {
    next.recentSearches = addRecentSearch(mutation.term, next.recentSearches);
  } else if (mutation.operation === "search.clear") {
    next.recentSearches = [];
  } else if (mutation.operation === "build.upsert") {
    next.savedBuilds = prependSavedPcBuild(next.savedBuilds, mutation.build);
  } else if (mutation.operation === "build.remove") {
    next.savedBuilds = next.savedBuilds.filter((build) => build.id !== mutation.id);
  }
  return next;
}

function saveGuestMutation(state: StorePreferences, mutation: StorePreferenceMutation) {
  if (typeof window === "undefined") return;
  const key = mutation.operation.startsWith("favorite.") ? FAVORITES_KEY
    : mutation.operation.startsWith("compare.") ? COMPARE_KEY
      : mutation.operation.startsWith("search.") ? RECENT_SEARCHES_STORAGE_KEY
        : PC_BUILDER_SAVED_KEY;
  const value = mutation.operation.startsWith("favorite.") ? state.favorites
    : mutation.operation.startsWith("compare.") ? state.compareProductIds
      : mutation.operation.startsWith("search.") ? state.recentSearches
        : state.savedBuilds;
  window.localStorage.setItem(key, JSON.stringify(value));
}

export async function mutateStorePreferences(mutation: StorePreferenceMutation): Promise<StorePreferences> {
  if (typeof window === "undefined") return cloneState(EMPTY);
  if (mode === "unknown" || mode === "error") await refreshStorePreferences();
  if (mode === "shared") {
    const result = await postMutation(mutation);
    setSharedState(result);
    return cloneState(result.state);
  }
  const next = updateLocalState(readGuestState(), mutation);
  saveGuestMutation(next, mutation);
  mode = "browser";
  notifyStateChanged();
  return next;
}
