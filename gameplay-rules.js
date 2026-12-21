export function nextJumpCount(jumpsUsed, grounded, coyoteTime, hasDoubleJump) {
  if (grounded || coyoteTime > 0) return 1;
  if (hasDoubleJump && jumpsUsed < 2) return 2;
  return null;
}

export function advanceReviveProgress(progress, canContinue, delta) {
  return canContinue ? Math.min(3, progress + delta) : 0;
}

export function hasSimultaneousSwitchPress(players, switches, range = 42) {
  if (switches.length < 2) return false;
  const first = switches[0];
  const second = switches[1];
  const firstPlayer = players.find((player) => player.alive && player.interacting
    && Math.abs(player.x - first.x) <= range && Math.abs(player.y - first.y) <= range);
  if (!firstPlayer) return false;
  return players.some((player) => player.id !== firstPlayer.id && player.alive && player.interacting
    && Math.abs(player.x - second.x) <= range && Math.abs(player.y - second.y) <= range);
}

export function isCoopPuzzleLevel(levelIndex, playerCount, mode) {
  return playerCount > 1 && (mode === "story" ? [1, 11, 17].includes(levelIndex) : levelIndex % 5 === 4);
}

export function isCheckpointLevel(levelIndex, mode) {
  if (!Number.isInteger(levelIndex) || levelIndex < 0) return false;
  if (mode === "story") return levelIndex > 0 && levelIndex % 2 === 1;
  return mode === "endless" && levelIndex >= 8 && (levelIndex - 8) % 10 === 0;
}

export function storyBossPattern(levelIndex) {
  const patterns = ["charge", "roots", "ember-volley"];
  if (!Number.isInteger(levelIndex) || levelIndex < 0) return null;
  return patterns[levelIndex % patterns.length];
}

export function blocksFrontalAttack(enemy, playerFacing) {
  return enemy.type === "shielded" && enemy.direction === -playerFacing;
}

export function lootRarity(stage, index = 0) {
  const roll = (stage * 7 + index * 11) % 12;
  if (roll === 0) return "epic";
  if (roll < 4) return "rare";
  return "common";
}

export function overlapsHazard(player, hazard) {
  return player.x + 28 > hazard.x
    && player.x < hazard.x + hazard.width
    && player.y + 36 > hazard.y
    && player.y < hazard.y + hazard.height;
}
