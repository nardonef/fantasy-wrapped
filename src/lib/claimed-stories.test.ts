import { describe, expect, it } from "vitest";
import { claimStory, isClaimedStory } from "./claimed-stories";

function memoryStore(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => {
      data[k] = v;
    },
    data,
  };
}

describe("claimed stories", () => {
  it("knows a story only after it is claimed", () => {
    const store = memoryStore();
    expect(isClaimedStory("/w/sleeper/1/2025/5", store)).toBe(false);
    claimStory("/w/sleeper/1/2025/5", store);
    expect(isClaimedStory("/w/sleeper/1/2025/5", store)).toBe(true);
    expect(isClaimedStory("/w/sleeper/1/2025/6", store)).toBe(false);
  });

  it("does not duplicate a re-claimed story and stays bounded", () => {
    const store = memoryStore();
    for (let i = 0; i < 60; i++) claimStory(`/w/sleeper/1/2025/${i}`, store);
    claimStory("/w/sleeper/1/2025/59", store);
    const saved = JSON.parse(store.data["fw:claimed-stories"]) as string[];
    expect(saved).toHaveLength(50);
    expect(saved[0]).toBe("/w/sleeper/1/2025/59");
    expect(new Set(saved).size).toBe(50);
  });

  it("treats unreadable storage as nothing claimed", () => {
    const store = memoryStore({ "fw:claimed-stories": "{not json" });
    expect(isClaimedStory("/w/sleeper/1/2025/5", store)).toBe(false);
    claimStory("/w/sleeper/1/2025/5", store);
    expect(isClaimedStory("/w/sleeper/1/2025/5", store)).toBe(true);
  });
});
