import { storage } from "#imports";
import { prKey } from "./pr";
import type { ApiError, Config, Handled, PrRef } from "./types";

export const DEFAULT_CONFIG: Config = {
  enabled: true,
  action: "collapse",
  patterns: ["**/__integration__/**"],
};

/** Past this, a PR's memory is dropped. */
const KEEP_DAYS = 60;
const DAY_MS = 86_400_000;

const configItem = storage.defineItem<Partial<Config>>("local:config", { defaultValue: {} });
// local, never sync: the token must not leave this machine.
const tokenItem = storage.defineItem<string>("local:token", { defaultValue: "" });
// v2: 0.1.0 recorded a path when it clicked, not when the click took. Those entries lie.
const handledItem = storage.defineItem<Handled>("local:handled-v2", { defaultValue: {} });
const apiErrorItem = storage.defineItem<ApiError | null>("local:apiError", { defaultValue: null });

/** Storage may come from an older version: fill in the gaps instead of breaking. */
export async function getConfig(): Promise<Config> {
  return { ...DEFAULT_CONFIG, ...(await configItem.getValue()) };
}

export async function setConfig(config: Config): Promise<void> {
  await configItem.setValue(config);
}

export const getToken = () => tokenItem.getValue();
export const setToken = (token: string) => tokenItem.setValue(token.trim());

export async function getHandled(pr: PrRef): Promise<Set<string>> {
  const all = await handledItem.getValue();
  return new Set(all[prKey(pr)]?.paths ?? []);
}

export async function setHandled(pr: PrRef, paths: Iterable<string>, now = Date.now()): Promise<void> {
  const all = await handledItem.getValue();
  const floor = now - KEEP_DAYS * DAY_MS;
  const kept: Handled = {};
  for (const [key, entry] of Object.entries(all)) if (entry.t > floor) kept[key] = entry;
  kept[prKey(pr)] = { t: now, paths: [...paths] };
  await handledItem.setValue(kept);
}

export const getApiError = () => apiErrorItem.getValue();
export const setApiError = (message: string | null) =>
  apiErrorItem.setValue(message ? { t: Date.now(), message } : null);
