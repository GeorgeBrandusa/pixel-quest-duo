import test from "node:test";
import assert from "node:assert/strict";
import { createDifficulty, DEFAULT_DIFFICULTY } from "./difficulty.js";

test("selected difficulty stays the same as the crew size changes", () => {
  const solo = createDifficulty("HARD", 1);
  const crew = createDifficulty("HARD", 4);

  assert.equal(solo.name, "HARD");
  assert.equal(crew.name, "HARD");
  assert.equal(solo.enemyDamageMultiplier, crew.enemyDamageMultiplier);
  assert.equal(solo.bossHealthMultiplier, crew.bossHealthMultiplier);
  assert.equal(solo.extraMonsters, crew.extraMonsters);
  assert.equal(solo.playerCount, 1);
  assert.equal(crew.playerCount, 4);
  assert.equal(solo.chestCount, 1);
  assert.equal(crew.chestCount, 4);
});

test("difficulty creation rejects unknown tiers and exposes the default", () => {
  assert.equal(createDifficulty("IMPOSSIBLE", 1), null);
  assert.equal(DEFAULT_DIFFICULTY, "NORMAL");
});
