import test from "node:test";
import assert from "node:assert/strict";
import {
  advanceReviveProgress,
  blocksFrontalAttack,
  hasSimultaneousSwitchPress,
  isCheckpointLevel,
  isCoopPuzzleLevel,
  lootRarity,
  nextJumpCount,
  overlapsHazard,
  storyBossPattern,
} from "./gameplay-rules.js";

test("double jump allows one extra airborne jump only when upgraded", () => {
  assert.equal(nextJumpCount(0, true, 0, false), 1);
  assert.equal(nextJumpCount(1, false, 0, false), null);
  assert.equal(nextJumpCount(1, false, 0, true), 2);
  assert.equal(nextJumpCount(2, false, 0, true), null);
});

test("revive progress requires a continuous valid three-second hold", () => {
  assert.equal(advanceReviveProgress(2.8, true, 0.3), 3);
  assert.equal(advanceReviveProgress(2.8, false, 0.1), 0);
});

test("co-op switches require two distinct living players holding interact", () => {
  const switches = [{ x: 10, y: 10 }, { x: 100, y: 10 }];
  const player = (id, x) => ({ id, x, y: 10, alive: true, interacting: true });
  assert.equal(hasSimultaneousSwitchPress([player("a", 10), player("b", 100)], switches), true);
  assert.equal(hasSimultaneousSwitchPress([player("a", 10)], switches), false);
  assert.equal(hasSimultaneousSwitchPress([player("a", 10), player("b", 100)], switches.slice(0, 1)), false);
});

test("story campaign adds co-op switch puzzles at designated chapters", () => {
  assert.equal(isCoopPuzzleLevel(1, 2, "story"), true);
  assert.equal(isCoopPuzzleLevel(11, 2, "story"), true);
  assert.equal(isCoopPuzzleLevel(17, 2, "story"), true);
  assert.equal(isCoopPuzzleLevel(1, 1, "story"), false);
  assert.equal(isCoopPuzzleLevel(0, 2, "story"), false);
  assert.equal(isCoopPuzzleLevel(4, 2, "endless"), true);
  assert.equal(isCoopPuzzleLevel(1, 2, "endless"), false);
});

test("story checkpoints occur every two chapters without changing endless checkpoints", () => {
  assert.equal(isCheckpointLevel(0, "story"), false);
  assert.equal(isCheckpointLevel(1, "story"), true);
  assert.equal(isCheckpointLevel(3, "story"), true);
  assert.equal(isCheckpointLevel(5, "story"), true);
  assert.equal(isCheckpointLevel(7, "story"), true);
  assert.equal(isCheckpointLevel(9, "story"), true);
  assert.equal(isCheckpointLevel(8, "story"), false);
  assert.equal(isCheckpointLevel(8, "endless"), true);
  assert.equal(isCheckpointLevel(18, "endless"), true);
  assert.equal(isCheckpointLevel(7, "endless"), false);
});

test("story boss patterns cycle across the expanded campaign", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(storyBossPattern), [
    "charge", "roots", "ember-volley", "charge", "roots", "ember-volley",
  ]);
  assert.equal(storyBossPattern(-1), null);
});

test("front shields block facing attacks but leave the rear exposed", () => {
  const shielded = { type: "shielded", direction: -1 };
  assert.equal(blocksFrontalAttack(shielded, 1), true);
  assert.equal(blocksFrontalAttack(shielded, -1), false);
  assert.equal(blocksFrontalAttack({ type: "ground", direction: -1 }, 1), false);
});

test("loot rarity assigns common, rare, and epic tiers deterministically", () => {
  const rarities = new Set(Array.from({ length: 12 }, (_, stage) => lootRarity(stage)));
  assert.deepEqual(rarities, new Set(["common", "rare", "epic"]));
});

test("hazard collision uses the player's full body bounds", () => {
  const player = { x: 10, y: 20 };
  assert.equal(overlapsHazard(player, { x: 30, y: 40, width: 10, height: 10 }), true);
  assert.equal(overlapsHazard(player, { x: 40, y: 60, width: 10, height: 10 }), false);
});
