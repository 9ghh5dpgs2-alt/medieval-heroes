/**
 * 《鐵血無名錄：中世紀群英傳》
 * 武將羈絆系統：6 組經典中世紀名將聯動效果與出征加成結算
 */

import { TROOP_TYPES } from './ranksAndTroops.js';

function normalizeGenerals(generals) {
  if (!Array.isArray(generals)) return [];
  return generals.filter((g) => g && typeof g === 'object');
}

function isProtagonist(general) {
  return Boolean(general.isProtagonist || general.id === 'player_hero');
}

function getTroopCategory(general) {
  return TROOP_TYPES[general.troopType]?.category || null;
}

export const BONDS = [
  {
    id: 'grassroots_brothers',
    name: '草根生死交',
    icon: '🤝',
    desc: '無名主角與老兵鐵鎚鮑里斯並肩出征，患難情誼激勵全軍死戰不退。',
    bonusText: '全軍體力 +15%',
    check(generals) {
      const list = normalizeGenerals(generals);
      const hasHero = list.some((g) => isProtagonist(g));
      const hasBoris = list.some((g) => g.id === 'comp_boris');
      return hasHero && hasBoris;
    },
    bonus: { hpMult: 1.15 },
  },
  {
    id: 'twin_champions',
    name: '雙雄並立',
    icon: '⚔️',
    desc: '陣中至少有兩位 8 級以上的百戰名將同場督戰，全軍士氣大振。',
    bonusText: '全軍攻擊 +10%',
    check(generals) {
      const list = normalizeGenerals(generals);
      return list.filter((g) => (g.level || 0) >= 8).length >= 2;
    },
    bonus: { atkMult: 1.10 },
  },
  {
    id: 'iron_cavalry',
    name: '鐵騎奔雷陣',
    icon: '🐎',
    desc: '兩支以上騎兵軍團聯袂出擊，鐵蹄如雷撕裂敵軍陣線。',
    bonusText: '騎兵移速 +15%｜全軍攻擊 +8%',
    check(generals) {
      const list = normalizeGenerals(generals);
      return list.filter((g) => getTroopCategory(g) === 'cavalry').length >= 2;
    },
    bonus: { cavSpeedMult: 1.15, atkMult: 1.08 },
  },
  {
    id: 'emerald_volley',
    name: '百步穿楊營',
    icon: '🏹',
    desc: '兩支以上弓弩遠程軍團協同齊射，漫天箭雨封鎖戰場。',
    bonusText: '遠程傷害 +16%',
    check(generals) {
      const list = normalizeGenerals(generals);
      return list.filter((g) => getTroopCategory(g) === 'ranged').length >= 2;
    },
    bonus: { rangedMult: 1.16 },
  },
  {
    id: 'captured_legends',
    name: '降將歸心',
    icon: '👑',
    desc: '兩位以上昔日諸國名將歸附同陣效力，威懾四方並提振開戰氣勢。',
    bonusText: '全軍攻擊 +12%｜開戰 MP +15',
    check(generals) {
      const list = normalizeGenerals(generals);
      return (
        list.filter(
          (g) => !isProtagonist(g) && typeof g.id === 'string' && g.id.startsWith('gen_'),
        ).length >= 2
      );
    },
    bonus: { atkMult: 1.12, startMpBonus: 15 },
  },
  {
    id: 'imperial_council',
    name: '帝國三巨頭',
    icon: '🏛️',
    desc: '三位邊境男爵以上高階領主同陣統軍，號令如山，帝王氣象盡顯。',
    bonusText: '全軍攻擊 +12%｜體力 +10%｜開戰 MP +25',
    check(generals) {
      const list = normalizeGenerals(generals);
      return list.filter((g) => (g.rankIndex ?? 0) >= 4).length >= 3;
    },
    bonus: { atkMult: 1.12, hpMult: 1.10, startMpBonus: 25 },
  },
];

/**
 * 取得出征軍團目前已觸發的所有武將羈絆
 * @param {Array<Object>} generals
 * @returns {Array<Object>}
 */
export function getActiveBonds(generals) {
  const list = normalizeGenerals(generals);
  if (list.length === 0) return [];
  return BONDS.filter((bond) => {
    try {
      return Boolean(bond.check(list));
    } catch {
      return false;
    }
  });
}

/**
 * 合併所有觸發羈絆的戰鬥倍率與開戰 MP 加成
 * @param {Array<Object>} generals
 * @returns {{ atkMult: number, hpMult: number, rangedMult: number, cavSpeedMult: number, startMpBonus: number }}
 */
export function calcBondBonuses(generals) {
  const result = {
    atkMult: 1.0,
    hpMult: 1.0,
    rangedMult: 1.0,
    cavSpeedMult: 1.0,
    startMpBonus: 0,
  };
  const active = getActiveBonds(generals);
  for (const bond of active) {
    const b = bond.bonus || {};
    if (typeof b.atkMult === 'number') result.atkMult *= b.atkMult;
    if (typeof b.hpMult === 'number') result.hpMult *= b.hpMult;
    if (typeof b.rangedMult === 'number') result.rangedMult *= b.rangedMult;
    if (typeof b.cavSpeedMult === 'number') result.cavSpeedMult *= b.cavSpeedMult;
    if (typeof b.startMpBonus === 'number') result.startMpBonus += b.startMpBonus;
  }
  return result;
}
