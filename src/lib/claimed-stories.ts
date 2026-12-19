/**
 * Which Wrapped stories this device's owner picked as their own. There are no
 * accounts, so "whose story is this?" is answered by the one moment the app
 * knows: someone choosing their team in the connect flow. Anyone else opening
 * the link (the group-chat case) is a visitor.
 */
const KEY = "fw:claimed-stories";
/** Plenty for every league and season one person plays; keeps storage bounded. */
const MAX = 50;

type KeyValueStore = Pick<Storage, "getItem" | "setItem">;

function read(store: KeyValueStore): string[] {
  try {
    const parsed: unknown = JSON.parse(store.getItem(KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((p): p is string => typeof p === "string") : [];
  } catch {
    return [];
  }
}

export function claimStory(path: string, store: KeyValueStore = window.localStorage): void {
  const rest = read(store).filter((p) => p !== path);
  store.setItem(KEY, JSON.stringify([path, ...rest].slice(0, MAX)));
}

export function isClaimedStory(path: string, store: KeyValueStore = window.localStorage): boolean {
  return read(store).includes(path);
}
