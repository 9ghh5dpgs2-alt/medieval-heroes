/**
 * 《鐵血無名錄：中世紀群英傳》
 * 戰功成就系統：10 項中世紀征戰里程碑與自動結算獎勵
 */

function countOwnedCities(state) {
  if (!Array.isArray(state?.cities)) return 0;
  return state.cities.filter((c) => c && c.factionId === 'player').length;
}

function getPlayerGenerals(state) {
  if (!Array.isArray(state?.generals)) return [];
  return state.generals.filter((g) => g && g.factionId === 'player');
}

function getProtagonist(state) {
  if (!Array.isArray(state?.generals)) return null;
  return state.generals.find((g) => g && (g.isProtagonist || g.id === 'player_hero')) || null;
}

export const ACHIEVEMENTS = [
  {
    id: 'first_blood',
    name: '首戰告捷',
    icon: '⚔️',
    desc: '於瓦羅利亞戰場贏得首場戰役，打響無名傭兵的第一聲號角。',
    rewardGold: 80,
    rewardRenown: 20,
    check(state) {
      return (state?.battlesWon || 0) >= 1;
    },
  },
  {
    id: 'first_city',
    name: '初為人主',
    icon: '🏰',
    desc: '攻佔第一座屬於自己的城池，在亂世中立下立足之基。',
    rewardGold: 150,
    rewardRenown: 40,
    check(state) {
      return countOwnedCities(state) >= 1;
    },
  },
  {
    id: 'hundred_troops',
    name: '百人統帥',
    icon: '🚩',
    desc: '任一我方武將的帶兵上限達到 100 名以上，號令百戰精兵。',
    rewardGold: 200,
    rewardRenown: 60,
    check(state) {
      return getPlayerGenerals(state).some((g) => (g.maxTroops || 0) >= 100);
    },
  },
  {
    id: 'master_persuader',
    name: '名將歸心',
    icon: '🤝',
    desc: '透過酒館招募或戰場勸降，累計招攬至少 3 位武將投入麾下。',
    rewardGold: 180,
    rewardRenown: 55,
    check(state) {
      return (state?.generalsRecruited || 0) >= 3;
    },
  },
  {
    id: 'armory_collector',
    name: '神兵在手',
    icon: '🗡️',
    desc: '於行囊中擁有或為我方武將穿戴至少 1 件神兵裝備。',
    rewardGold: 120,
    rewardRenown: 30,
    check(state) {
      const hasInInventory = Array.isArray(state?.inventory) && state.inventory.some(Boolean);
      if (hasInInventory) return true;
      return getPlayerGenerals(state).some(
        (g) => g.equipment && typeof g.equipment === 'object' && Object.values(g.equipment).some(Boolean),
      );
    },
  },
  {
    id: 'diplomat',
    name: '縱橫捭闔',
    icon: '📜',
    desc: '以外交手腕與任一王國締結同盟或簽署停戰協議。',
    rewardGold: 160,
    rewardRenown: 45,
    check(state) {
      if (state?.alliedFactionId) return true;
      if (!state?.diplomacy || typeof state.diplomacy !== 'object') return false;
      return Object.values(state.diplomacy).some(
        (entry) => entry && (entry.status === 'ally' || entry.status === 'truce'),
      );
    },
  },
  {
    id: 'five_cities',
    name: '一方諸侯',
    icon: '🛡️',
    desc: '佔領至少 5 座城池，成為令五大王國側目的割據諸侯。',
    rewardGold: 350,
    rewardRenown: 100,
    check(state) {
      return countOwnedCities(state) >= 5;
    },
  },
  {
    id: 'ten_cities',
    name: '半壁江山',
    icon: '👑',
    desc: '佔領至少 10 座城池，席捲瓦羅利亞大陸半壁江山。',
    rewardGold: 600,
    rewardRenown: 180,
    check(state) {
      return countOwnedCities(state) >= 10;
    },
  },
  {
    id: 'emperor_rank',
    name: '九五之尊',
    icon: '🐉',
    desc: '主角晉升至最高爵位「大陸皇帝」，威儀震懾天下群雄。',
    rewardGold: 800,
    rewardRenown: 250,
    check(state) {
      const hero = getProtagonist(state);
      return (hero?.rankIndex || 0) >= 7;
    },
  },
  {
    id: 'valoria_unified',
    name: '一統瓦羅利亞',
    icon: '🏆',
    desc: '攻佔全部 15 座城池並達成最終勝利，開創萬世不朽之帝業。',
    rewardGold: 1500,
    rewardRenown: 500,
    check(state) {
      return Boolean(state?.victory) && countOwnedCities(state) >= 15;
    },
  },
];

/**
 * 檢查並解鎖尚未達成的成就：
 * - 自動初始化 state.unlockedAchievements
 * - 安全評估所有未解鎖成就的 check(state)
 * - 寫入新解鎖 ID 並發放 rewardGold 與 rewardRenown
 * - 回傳本次新解鎖的成就物件陣列
 */
export function checkAndUnlockAchievements(state) {
  if (!state || typeof state !== 'object') return [];

  if (!Array.isArray(state.unlockedAchievements)) {
    state.unlockedAchievements = [];
  }

  const unlockedSet = new Set(state.unlockedAchievements);
  const newlyUnlocked = [];

  for (const achievement of ACHIEVEMENTS) {
    if (unlockedSet.has(achievement.id)) continue;

    let passed = false;
    try {
      passed = Boolean(achievement.check(state));
    } catch {
      passed = false;
    }

    if (passed) {
      unlockedSet.add(achievement.id);
      state.unlockedAchievements.push(achievement.id);
      state.gold = (Number(state.gold) || 0) + (achievement.rewardGold || 0);
      state.renown = (Number(state.renown) || 0) + (achievement.rewardRenown || 0);
      newlyUnlocked.push(achievement);
    }
  }

  return newlyUnlocked;
}
