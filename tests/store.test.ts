import { beforeEach, describe, expect, it } from "vitest";
import { createSeedState, mutateState, readState, resetMemoryStore } from "../src/lib/store";

describe("shared JSON store", () => {
  beforeEach(() => {
    process.env.OFF_THE_MAP_STORE = "memory";
    resetMemoryStore();
  });

  it("seeds the sample game when the store is empty", async () => {
    const state = await readState();
    expect(state.games[0]?.id).toBe("game_seed_asi");
    expect(state.predictions.filter((item) => item.questionId === "q_seed_root")).toHaveLength(10);
  });

  it("persists a mutation in the local fallback store", async () => {
    await mutateState((state) => {
      state.players.push({
        id: "p1",
        name: "בודק",
        color: "#fff",
        tokenHash: "x",
        createdAt: new Date().toISOString(),
      });
    });
    const state = await readState();
    expect(state.players.some((player) => player.id === "p1")).toBe(true);
  });

  it("builds a seed with five visible and five hidden predictions", () => {
    const seed = createSeedState();
    const root = seed.predictions.filter((item) => item.questionId === "q_seed_root");
    expect(root.filter((item) => !item.hidden)).toHaveLength(5);
    expect(root.filter((item) => item.hidden)).toHaveLength(5);
  });
});
