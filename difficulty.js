export const DEFAULT_DIFFICULTY = "NORMAL";

const difficultyTiers = [
  { name: "EASY", extraMonsters: 0, enemyDamageMultiplier: 0.72, bossHealthMultiplier: 0.72 },
  { name: "NORMAL", extraMonsters: 0, enemyDamageMultiplier: 1, bossHealthMultiplier: 1 },
  { name: "HARD", extraMonsters: 1, enemyDamageMultiplier: 1.12, bossHealthMultiplier: 1.2 },
  { name: "EXPERT", extraMonsters: 2, enemyDamageMultiplier: 1.25, bossHealthMultiplier: 1.45 },
];

export function createDifficulty(name, playerCount) {
  const tier = difficultyTiers.find((candidate) => candidate.name === name);
  if (!tier) return null;

  const count = Math.max(1, Math.min(4, playerCount));
  return { ...tier, playerCount: count, chestCount: count };
}
