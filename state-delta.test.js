import test from "node:test";
import assert from "node:assert/strict";
import { applyStateDelta, createStateDelta } from "./state-delta.js";

test("state deltas patch changed entity fields and remove or add entities", () => {
  const previous = {
    type: "state",
    revision: 3,
    levelIndex: 0,
    lootNotice: null,
    players: [{ id: "p1", name: "Ada", x: 10, inventory: { items: [] } }],
    enemies: [{ id: "e1", x: 40, health: 2 }],
    hearts: [{ id: "h1", x: 20 }],
  };
  const current = {
    ...previous,
    revision: 4,
    lootNotice: "HEART +1 HEALTH",
    players: [{ ...previous.players[0], x: 15 }],
    enemies: [{ id: "e2", x: 60, health: 3 }],
    hearts: [],
  };

  const delta = createStateDelta(previous, current);
  assert.deepEqual(applyStateDelta(previous, delta), current);
  assert.deepEqual(delta.fields, { lootNotice: "HEART +1 HEALTH" });
  assert.deepEqual(delta.entities.players.upserts[0].changes, { x: 15 });
});

test("state deltas reject a stale base revision and omit unchanged state", () => {
  const state = { type: "state", revision: 8, players: [{ id: "p1", x: 1 }] };
  assert.equal(createStateDelta(state, { ...state, revision: 9 }), null);
  assert.equal(applyStateDelta(state, {
    type: "state-delta",
    baseRevision: 7,
    revision: 9,
    fields: {},
    entities: {},
  }), null);
});
