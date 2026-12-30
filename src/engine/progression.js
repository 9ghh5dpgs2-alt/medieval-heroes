/**
 * 仿《三國群英傳》升級經驗、帶兵上限（5→200）、爵位晉升與俘虜勸降系統
 */

import { RANKS, SKILLS, TROOP_TYPES } from '../data/ranksAndTroops.js';

export function xpToNextLevel(level) {
  return 100 + (level - 1) * 75;
}

export function calcMaxHp(general) {
  return Math.floor(140 + general.might * 2.2 + (general.level - 1) * (6 + general.might * 0.18));
}

export function calcMaxMp(general) {
  return Math.floor(55 + general.intellect * 1.1 + (general.level - 1) * (3 + general.intellect * 0.12));
}

/**
 * 帶兵上限公式：
 * - Lv 1 無名小卒固定 5 名民兵起家
 * - 隨等級、爵位與統御成長，最高可達 200 名精銳大軍
 */
export function calcMaxTroops(general) {
  const rank = RANKS[Math.min(general.rankIndex || 0, RANKS.length - 1)];
  if ((general.rankIndex || 0) === 0 && (general.level || 1) === 1) {
    return 5;
  }
  const levelBonus = (general.level - 1) * 4;
  const leadershipBonus = Math.floor(Math.max(0, (general.leadership || 50) - 50) * 0.35);
  return Math.min(200, Math.max(5, rank.baseTroops + levelBonus + leadershipBonus));
}

export function getUnlockedTroops(rankIndex = 0) {
  const unlocked = [];
  for (let i = 0; i <= Math.min(rankIndex, RANKS.length - 1); i++) {
    for (const t of RANKS[i].unlockTroops) {
      if (TROOP_TYPES[t] && !unlocked.includes(t)) unlocked.push(t);
    }
  }
  return unlocked;
}

export function getUnlockedSkills(rankIndex = 0) {
  const unlocked = [];
  for (let i = 0; i <= Math.min(rankIndex, RANKS.length - 1); i++) {
    const sk = RANKS[i].unlockSkill;
    if (SKILLS[sk] && !unlocked.includes(sk)) unlocked.push(sk);
  }
  return unlocked;
}

export function hydrateGeneral(raw) {
  const g = {
    xp: 0,
    loyalty: 100,
    isProtagonist: false,
    isMonarch: false,
    cityId: null,
    ...raw,
  };
  g.maxHp = calcMaxHp(g);
  g.hp = g.hp != null ? Math.min(g.hp, g.maxHp) : g.maxHp;
  g.maxMp = calcMaxMp(g);
  g.mp = g.mp != null ? Math.min(g.mp, g.maxMp) : g.maxMp;
  g.maxTroops = calcMaxTroops(g);
  g.troops = g.troops != null ? Math.min(g.troops, g.maxTroops) : g.maxTroops;
  g.skills = getUnlockedSkills(g.rankIndex || 0);
  return g;
}

/**
 * 參考《三國群英傳》經典經驗公式
 */
export function calcBattleXp({ enemyLevel = 1, soldiersKilled = 0, wonDuel = true, capturedEnemy = false, wonCampaign = true }) {
  if (!wonDuel) {
    return Math.max(15, Math.floor((enemyLevel * 12 + soldiersKilled * 3) * 0.35));
  }
  const duelXp = enemyLevel * 34;
  const killXp = soldiersKilled * 6;
  const captureXp = capturedEnemy ? enemyLevel * 17 : 0;
  const campaignXp = wonCampaign ? enemyLevel * 24 : 0;
  return Math.max(40, duelXp + killXp + captureXp + campaignXp);
}

export function applyXpAndLevelUp(general, xpGained) {
  general.xp = (general.xp || 0) + xpGained;
  const startLevel = general.level;
  const maxLevel = 30;

  while (general.level < maxLevel && general.xp >= xpToNextLevel(general.level)) {
    general.xp -= xpToNextLevel(general.level);
    general.level += 1;
    general.might += 2;
    general.intellect += 1 + (general.level % 2);
    general.leadership += 2;
  }

  const prevMaxTroops = general.maxTroops || calcMaxTroops(general);
  general.maxHp = calcMaxHp(general);
  general.maxMp = calcMaxMp(general);
  general.maxTroops = calcMaxTroops(general);
  if (general.level > startLevel) {
    general.hp = general.maxHp;
    general.mp = general.maxMp;
  }

  return {
    leveledUp: general.level > startLevel,
    levelsGained: general.level - startLevel,
    newLevel: general.level,
    troopCapDelta: general.maxTroops - prevMaxTroops,
  };
}

export function getNextRank(general, playerRenown) {
  const nextIdx = (general.rankIndex || 0) + 1;
  if (nextIdx >= RANKS.length) return null;
  const nextRank = RANKS[nextIdx];
  const canPromote = general.level >= nextRank.minLevel && (!general.isProtagonist || playerRenown >= nextRank.minRenown);
  return { nextIdx, nextRank, canPromote };
}

export function promoteGeneral(general, playerRenown = 9999) {
  const check = getNextRank(general, playerRenown);
  if (!check || !check.canPromote) return { ok: false, reason: '未達晉升條件' };

  const { nextIdx, nextRank } = check;
  const prevRank = RANKS[general.rankIndex || 0];
  general.rankIndex = nextIdx;
  general.might += Math.max(1, nextRank.mightBonus - prevRank.mightBonus);
  general.intellect += Math.max(1, nextRank.intellectBonus - prevRank.intellectBonus);
  general.leadership += Math.max(2, nextRank.leadershipBonus - prevRank.leadershipBonus);
  general.maxHp = calcMaxHp(general);
  general.hp = general.maxHp;
  general.maxMp = calcMaxMp(general);
  general.mp = general.maxMp;
  general.maxTroops = calcMaxTroops(general);
  general.skills = getUnlockedSkills(general.rankIndex);

  return {
    ok: true,
    rank: nextRank,
    unlockedTroops: nextRank.unlockTroops.map((id) => TROOP_TYPES[id]?.name || id),
    unlockedSkill: SKILLS[nextRank.unlockSkill]?.name || nextRank.unlockSkill,
  };
}

export function calcCaptureChance(enemyGeneral, wipedOut) {
  if (wipedOut) return 1.0;
  if (enemyGeneral.isMonarch) return 0.55;
  return 0.72;
}

export function calcPersuadeChance(enemyGeneral, playerRenown, protagonistLeadership) {
  if (enemyGeneral.isMonarch) {
    // Monarchs can still be persuaded if player renown is very high
    const base = 0.25 + Math.min(0.45, playerRenown / 1600);
    return Math.min(0.75, Math.max(0.15, base));
  }
  const loyaltyPenalty = (enemyGeneral.loyalty || 70) * 0.0055;
  const renownBonus = Math.min(0.38, playerRenown / 900);
  const leadBonus = Math.min(0.25, (protagonistLeadership - 50) * 0.004);
  return Math.min(0.92, Math.max(0.28, 0.55 - loyaltyPenalty + renownBonus + leadBonus));
}
