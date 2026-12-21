const entityCollections = new Set([
  "players",
  "enemies",
  "platforms",
  "projectiles",
  "bossAttacks",
  "keys",
  "switches",
  "chests",
  "hearts",
]);

function sameValue(first, second) {
  return JSON.stringify(first) === JSON.stringify(second);
}

function entityKey(entity, index) {
  return entity.id ?? `index:${index}`;
}

function findEntityIndex(entities, key) {
  if (typeof key === "string" && key.startsWith("index:")) {
    const index = Number(key.slice(6));
    return Number.isInteger(index) && index >= 0 && index < entities.length ? index : -1;
  }
  return entities.findIndex((entity) => entity.id === key);
}

function diffEntities(previous, current) {
  const previousByKey = new Map(previous.map((entity, index) => [entityKey(entity, index), entity]));
  const currentKeys = new Set();
  const upserts = [];

  current.forEach((entity, index) => {
    const key = entityKey(entity, index);
    currentKeys.add(key);
    const previousEntity = previousByKey.get(key);
    if (!previousEntity) {
      upserts.push({ key, index, insert: true, value: entity });
      return;
    }

    const changes = {};
    for (const property of new Set([...Object.keys(previousEntity), ...Object.keys(entity)])) {
      const hadProperty = Object.prototype.hasOwnProperty.call(previousEntity, property);
      const hasProperty = Object.prototype.hasOwnProperty.call(entity, property);
      if (hadProperty === hasProperty && sameValue(previousEntity[property], entity[property])) continue;
      changes[property] = hasProperty && entity[property] !== undefined ? entity[property] : null;
    }
    if (Object.keys(changes).length) upserts.push({ key, index, changes });
  });

  const removed = [];
  previous.forEach((entity, index) => {
    const key = entityKey(entity, index);
    if (!currentKeys.has(key)) removed.push(key);
  });
  removed.sort((first, second) => {
    if (typeof first !== "string" || typeof second !== "string"
      || !first.startsWith("index:") || !second.startsWith("index:")) return 0;
    return Number(second.slice(6)) - Number(first.slice(6));
  });

  return upserts.length || removed.length ? { upserts, removed } : null;
}

export function createStateDelta(previous, current) {
  const fields = {};
  const entities = {};
  const properties = new Set([...Object.keys(previous), ...Object.keys(current)]);

  for (const property of properties) {
    if (property === "type" || property === "revision") continue;
    if (entityCollections.has(property)) {
      const changes = diffEntities(previous[property] ?? [], current[property] ?? []);
      if (changes) entities[property] = changes;
      continue;
    }

    const hadProperty = Object.prototype.hasOwnProperty.call(previous, property);
    const hasProperty = Object.prototype.hasOwnProperty.call(current, property);
    if (hadProperty === hasProperty && sameValue(previous[property], current[property])) continue;
    fields[property] = hasProperty && current[property] !== undefined ? current[property] : null;
  }

  if (!Object.keys(fields).length && !Object.keys(entities).length) return null;
  return {
    type: "state-delta",
    baseRevision: previous.revision,
    revision: current.revision,
    fields,
    entities,
  };
}

export function applyStateDelta(current, delta) {
  if (!current || delta?.type !== "state-delta" || current.revision !== delta.baseRevision) return null;

  const next = { ...current, ...delta.fields, revision: delta.revision };
  for (const [collection, patch] of Object.entries(delta.entities)) {
    const entities = current[collection];
    if (!Array.isArray(entities)) return null;
    const updated = entities.slice();

    for (const key of patch.removed) {
      const index = findEntityIndex(updated, key);
      if (index < 0) return null;
      updated.splice(index, 1);
    }

    for (const upsert of patch.upserts) {
      const index = findEntityIndex(updated, upsert.key);
      if (upsert.insert) {
        if (index >= 0) return null;
        updated.splice(Math.min(upsert.index, updated.length), 0, upsert.value);
      } else {
        if (index < 0) return null;
        updated[index] = { ...updated[index], ...upsert.changes };
      }
    }
    next[collection] = updated;
  }
  return next;
}
