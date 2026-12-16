import type { Provider } from "@/db/schema";

/** Providers whose leagues can be synced, so their Wrapped and ballot pages exist. */
export function isSyncedProvider(provider: string): provider is Provider {
  return provider === "sleeper" || provider === "yahoo";
}
