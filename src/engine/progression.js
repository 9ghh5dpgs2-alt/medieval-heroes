/**
 * 仿《三國群英傳》升級經驗、帶兵上限（5→200）、爵位晉升與俘虜勸降系統
 */

import { RANKS, SKILLS, TROOP_TYPES } from '../data/ranksAndTroops.js';
import { EQUIPMENT_ITEMS, EQUIPMENT_SLOTS } from '../data/equipment.js';

export function xpToNextLevel(level) {
  return 100 + (level - 1) * 75;
}

export function getEquipmentBonuses(general) {
  const totals = { might: 0, intellect: 0, leadership: 0, hpBonus: 0, troopBonus: 0 };
  const eq = general?.equipment;
  if (!eq || typeof eq !== 'object') return totals;
  for (const slot of EQUIPMENT_SLOTS) {
    const itemId = eq[slot];
    const item = itemId ? EQUIPMENT_ITEMS[itemId] : null;
    if (!item) continue;
    totals.might += item.might || 0;
    totals.intellect += item.intellect || 0;
    totals.leadership += item.leadership || 0;
    totals.hpBonus += item.hpBonus || 0;
    totals.troopBonus += item.troopBonus || 0;
  }
  return totals;
}

export function calcMaxHp(general) {
  const bonus = getEquipmentBonuses(general);
  const might = (general.might || 0) + bonus.might;
  return Math.floor(140 + might * 2.2 + ((general.level || 1) - 1) * (6 + might * 0.18)) + bonus.hpBonus;
}

export function calcMaxMp(general) {
  const bonus = getEquipmentBonuses(general);
  const intellect = (general.intellect || 0) + bonus.intellect;
  return Math.floor(55 + intellect * 1.1 + ((general.level || 1) - 1) * (3 + intellect * 0.12));
}

/**
 * 帶兵上限公式：
 * - Lv 1 無名小卒固定 5 名民兵起家（裝備加乘另計）
 * - 隨等級、爵位與統御成長，最高可達 200 名精銳大軍
 */
export function calcMaxTroops(general) {
  const bonus = getEquipmentBonuses(general);
  const rank = RANKS[Math.min(general.rankIndex || 0, RANKS.length - 1)];
  if ((general.rankIndex || 0) === 0 && (general.level || 1) === 1) {
    return Math.min(200, 5 + bonus.troopBonus);
  }
  const levelBonus = ((general.level || 1) - 1) * 4;
  const leadershipBonus = Math.floor(Math.max(0, (general.leadership || 50) + bonus.leadership - 50) * 0.35);
  return Math.min(200, Math.max(5, rank.baseTroops + levelBonus + leadershipBonus + bonus.troopBonus));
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
  g.equipment = {
    weapon: null,
    armor: null,
    mount: null,
    ...(g.equipment || {}),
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

/**
 * 為武將裝備指定道具並重算生命、魔力與帶兵上限。
 * 若該槽位原本已有裝備，回傳被替換的舊裝備 itemId，否則回傳 null。
 */
export function equipItem(general, itemId) {
  if (!general || !itemId) return null;
  const item = EQUIPMENT_ITEMS[itemId];
  if (!item) return null;

  if (!general.equipment || typeof general.equipment !== 'object') {
    general.equipment = { weapon: null, armor: null, mount: null };
  }

  const prevItemId = general.equipment[item.slot] || null;
  const prevMaxHp = general.maxHp ?? calcMaxHp(general);

  general.equipment[item.slot] = item.id;

  general.maxHp = calcMaxHp(general);
  if (general.hp != null) {
    const hpGain = Math.max(0, general.maxHp - prevMaxHp);
    general.hp = Math.min(general.maxHp, Math.max(1, general.hp + hpGain));
  }
  general.maxMp = calcMaxMp(general);
  if (general.mp != null) {
    general.mp = Math.min(general.maxMp, general.mp);
  }
  general.maxTroops = calcMaxTroops(general);
  if (general.troops != null) {
    general.troops = Math.min(general.maxTroops, general.troops);
  }

  return prevItemId;
}

/**
 * 依敵將等級與是否為國王／霸主決定戰利品掉落。
 * 回傳 EQUIPMENT_ITEMS 中的裝備物件，或未掉落時回傳 null。
 */
export function rollLootDrop(enemyLevel = 1, isMonarch = false) {
  const level = Math.max(1, Number(enemyLevel) || 1);
  const allItems = Object.values(EQUIPMENT_ITEMS);
  if (allItems.length === 0) return null;

  if (!isMonarch) {
    const dropChance = Math.min(0.75, 0.35 + level * 0.025);
    if (Math.random() > dropChance) return null;
  }

  const roll = Math.random();
  let rarity = 'common';
  if (isMonarch) {
    const legendaryChance = level >= 12 ? 0.65 : 0.35;
    rarity = roll < legendaryChance ? 'legendary' : 'rare';
  } else if (level >= 14) {
    rarity = roll < 0.35 ? 'legendary' : roll < 0.9 ? 'rare' : 'common';
  } else if (level >= 6) {
    rarity = roll < 0.1 ? 'legendary' : roll < 0.7 ? 'rare' : 'common';
  } else {
    rarity = roll < 0.25 ? 'rare' : 'common';
  }

  const pool = allItems.filter((item) => item.rarity === rarity);
  const candidates = pool.length > 0 ? pool : allItems;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

