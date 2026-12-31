/**
 * 可暫停即時大地圖引擎：時間流逝、行軍遭遇、每月內政結算、AI 王國動態與劇本觸發
 */

import { ORIGINS, RANKS, TROOP_TYPES } from '../data/ranksAndTroops.js';
import { FACTIONS, INITIAL_CITIES, INITIAL_GENERALS, TAVERN_COMPANIONS } from '../data/worldData.js';
import { RANDOM_EVENTS, STORY_EVENTS } from '../data/storyEvents.js';
import { EQUIPMENT_ITEMS } from '../data/equipment.js';
import { SCENARIOS } from '../data/scenarios.js';
import { TRADE_GOODS, getCityGoodPrice } from '../data/tradeGoods.js';
import { applyXpAndLevelUp, calcMaxTroops, hydrateGeneral, promoteGeneral } from './progression.js';

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function createBanditEncounter(id, name, x, y, level, troops, troopType = 'militia') {
  return {
    id,
    name,
    x,
    y,
    rewardGold: 95 + level * 40 + troops * 4,
    rewardRenown: 14 + level * 5,
    general: hydrateGeneral({
      id: `gen_${id}`,
      name,
      title: '盜匪頭目',
      portrait: 'bandit',
      factionId: 'bandit',
      level,
      rankIndex: Math.min(3, Math.floor(level / 4)),
      might: 44 + level * 4,
      intellect: 36 + level * 2,
      leadership: 42 + level * 3,
      troopType,
      troops,
      loyalty: 40,
    }),
  };
}

const AI_KINGDOM_IDS = ['iron_lion', 'frostwolf', 'sunspire', 'emerald_vale', 'silver_eagle'];

function createInitialDiplomacy() {
  const diplomacy = {};
  for (const id of AI_KINGDOM_IDS) {
    diplomacy[id] = { relation: 0, status: 'neutral', truceMonths: 0 };
  }
  return diplomacy;
}

export function createNewGameState({
  heroName = '艾登',
  originId = 'serf',
  difficulty = 'normal',
  scenarioId = 'valoria_1184',
} = {}) {
  const origin = ORIGINS.find((o) => o.id === originId) || ORIGINS[0];
  const scenario = SCENARIOS.find((s) => s.id === scenarioId) || SCENARIOS[0];
  const resolvedScenarioId = scenario.id;
  const validDifficulty = ['easy', 'normal', 'hard'].includes(difficulty) ? difficulty : 'normal';
  const startingGoldDelta = validDifficulty === 'easy' ? 150 : validDifficulty === 'hard' ? -40 : 0;

  const cities = deepClone(INITIAL_CITIES).map((city) => ({
    ...city,
    tier: city.isCapital ? 2 : 1,
  }));

  const startingCities = Array.isArray(scenario.startingCities) ? scenario.startingCities : [];
  for (const cid of startingCities) {
    const target = cities.find((c) => c.id === cid);
    if (target) {
      target.factionId = 'player';
    }
  }

  const enemyLevelBonus = scenario.enemyLevelBonus || 0;
  const enemyTroopBonus = scenario.enemyTroopBonus || 0;

  const generals = INITIAL_GENERALS.map((raw) => {
    const g = deepClone(raw);
    if (g.cityId && startingCities.includes(g.cityId)) {
      const fallbackCity =
        cities.find((c) => c.factionId === g.factionId && c.isCapital) ||
        cities.find((c) => c.factionId === g.factionId);
      g.cityId = fallbackCity ? fallbackCity.id : null;
    }
    if (enemyLevelBonus > 0 || enemyTroopBonus > 0) {
      g.level = (g.level || 1) + enemyLevelBonus;
      g.might = (g.might || 50) + enemyLevelBonus * 2;
      g.intellect = (g.intellect || 50) + enemyLevelBonus;
      g.leadership = (g.leadership || 50) + enemyLevelBonus * 2;
      g.troops = (g.troops || 0) + enemyTroopBonus;
    }
    return hydrateGeneral(g);
  });

  const heroLevel = scenario.heroLevel || 1;
  const heroRankIndex = scenario.heroRankIndex || 0;
  const heroRank = RANKS[Math.min(heroRankIndex, RANKS.length - 1)] || RANKS[0];
  const levelDelta = Math.max(0, heroLevel - 1);

  const protagonist = hydrateGeneral({
    id: 'player_hero',
    name: heroName.trim() || '艾登',
    title: scenario.heroTitle || heroRank.name || '無名小卒',
    portrait: 'protagonist',
    factionId: 'player',
    cityId: null,
    level: heroLevel,
    rankIndex: heroRankIndex,
    might: origin.stats.might + levelDelta * 2 + (heroRank.mightBonus || 0),
    intellect: origin.stats.intellect + levelDelta + (heroRank.intellectBonus || 0),
    leadership: origin.stats.leadership + levelDelta * 2 + (heroRank.leadershipBonus || 0),
    troopType: scenario.heroTroopType || 'militia',
    troops: scenario.heroTroops ?? 5,
    isProtagonist: true,
    loyalty: 100,
  });
  generals.unshift(protagonist);

  const tavernPool = deepClone(TAVERN_COMPANIONS);
  const armyGeneralIds = ['player_hero'];
  let recruitedCount = 0;

  const startingCompanions = Array.isArray(scenario.startingCompanions) ? scenario.startingCompanions : [];
  for (const compId of startingCompanions) {
    const idx = tavernPool.findIndex((c) => c.id === compId);
    if (idx !== -1) {
      const comp = tavernPool.splice(idx, 1)[0];
      const hired = hydrateGeneral({
        ...comp,
        factionId: 'player',
        cityId: null,
        loyalty: 100,
      });
      generals.push(hired);
      if (armyGeneralIds.length < 3) {
        armyGeneralIds.push(hired.id);
      }
      recruitedCount += 1;
    }
  }

  // Starting position: first owned city if scenario starts with cities, otherwise Redcliff frontier
  const homeCity = startingCities.length > 0 ? cities.find((c) => c.id === startingCities[0]) : null;
  const startX = homeCity ? homeCity.x : (scenario.startPos?.x ?? 535);
  const startY = homeCity ? homeCity.y : (scenario.startPos?.y ?? 398);
  const year = scenario.year || 1184;
  const month = scenario.month || 3;
  const day = scenario.day || 1;
  const dateStr = `${year}年${month}月${day}日`;

  const introLogText =
    resolvedScenarioId === 'valoria_1184'
      ? `無名小卒「${protagonist.name}」僅帶著 5 名民兵踏上瓦羅利亞大陸，傳奇由此開始！`
      : `【${scenario.name}】「${protagonist.name}」統率精銳起兵於瓦羅利亞大陸，誓要終結亂世、一統天下！`;

  return {
    scenarioId: resolvedScenarioId,
    year,
    month,
    day,
    speed: 1, // 0 = paused, 1 = normal, 3 = fast
    difficulty: validDifficulty,
    taxRate: 'normal',
    gold: Math.max(0, origin.stats.gold + startingGoldDelta + (scenario.bonusGold || 0)),
    renown: origin.stats.renown + (scenario.bonusRenown || 0),
    stage: scenario.stage || 1,
    alliedFactionId: null,
    inventory: [],
    cargo: {},
    diplomacy: createInitialDiplomacy(),
    victory: false,
    battlesWon: 0,
    battlesLost: 0,
    generalsCaptured: 0,
    generalsRecruited: recruitedCount,
    cities,
    generals,
    tavernPool,
    playerArmy: {
      x: startX,
      y: startY,
      targetX: startX,
      targetY: startY,
      targetType: null, // 'city' | 'bandit' | 'refugee' | 'point'
      targetId: null,
      generalIds: armyGeneralIds,
      formation: 'square',
      stationedCityId: homeCity ? homeCity.id : null,
    },
    bandits: [
      createBanditEncounter('bandit_1', '紅巾斥候隊', 595, 415, 1, 6, 'militia'),
      createBanditEncounter('bandit_2', '荒原劫匪團', 478, 392, 2, 10, 'militia'),
      createBanditEncounter('bandit_3', '黑狼山賊營', 330, 412, 4, 18, 'spearman'),
    ],
    refugees: [
      { id: 'ref_1', name: '邊境流民隊', x: 510, y: 345, troops: 5, gold: 35 },
    ],
    flags: {},
    logs: [
      { date: dateStr, text: introLogText, important: true },
    ],
    pendingEvent: null,
    pendingBattle: null,
    pendingDefense: null,
  };
}

export function addLog(state, text, important = false) {
  const date = `${state.year}年${state.month}月${state.day}日`;
  state.logs.unshift({ date, text, important });
  if (state.logs.length > 60) state.logs.length = 60;
}

export function getPlayerArmyGenerals(state) {
  return state.playerArmy.generalIds
    .map((id) => state.generals.find((g) => g.id === id && g.factionId === 'player'))
    .filter(Boolean);
}

export function orderMarch(state, targetType, targetId, x, y) {
  state.playerArmy.targetType = targetType;
  state.playerArmy.targetId = targetId;
  state.playerArmy.targetX = x;
  state.playerArmy.targetY = y;
  state.playerArmy.stationedCityId = null;
}

export function spawnWorldEncounters(state) {
  const hero = state.generals.find((g) => g.isProtagonist);
  const heroLv = hero ? hero.level : 1;

  if (state.bandits.length < 3) {
    const spots = [
      { x: 590, y: 420 }, { x: 425, y: 345 }, { x: 640, y: 315 },
      { x: 325, y: 270 }, { x: 535, y: 175 }, { x: 700, y: 435 },
    ];
    const spot = spots[Math.floor(Math.random() * spots.length)];
    const lv = Math.max(1, Math.min(16, heroLv + Math.floor(Math.random() * 3) - 1));
    const troopCount = Math.min(90, 5 + lv * 5 + Math.floor(Math.random() * 6));
    const pool = lv >= 6 ? ['spearman', 'light_cavalry', 'archer'] : lv >= 3 ? ['shield_infantry', 'spearman'] : ['militia'];
    const tType = pool[Math.floor(Math.random() * pool.length)];
    const names = ['紅巾盜匪', '鐵爪山賊', '黑脊劫掠者', '荒野逃兵團', '血斧流寇'];
    const bName = names[Math.floor(Math.random() * names.length)];
    state.bandits.push(createBanditEncounter(`bandit_${Date.now()}_${Math.floor(Math.random() * 999)}`, bName, spot.x, spot.y, lv, troopCount, tType));
  }

  if (state.refugees.length < 2 && Math.random() < 0.65) {
    const rx = 250 + Math.floor(Math.random() * 520);
    const ry = 160 + Math.floor(Math.random() * 310);
    state.refugees.push({
      id: `ref_${Date.now()}`,
      name: '流亡農民隊',
      x: rx,
      y: ry,
      troops: 4 + Math.min(16, heroLv * 2),
      gold: 30 + heroLv * 12,
    });
  }
}

export function runMonthlySettlement(state) {
  const playerCities = state.cities.filter((c) => c.factionId === 'player');
  const taxRate = ['low', 'normal', 'heavy'].includes(state.taxRate) ? state.taxRate : 'normal';
  const taxMult = taxRate === 'low' ? 0.75 : taxRate === 'heavy' ? 1.35 : 1.0;
  const popMult = taxRate === 'low' ? 1.3 : 1.0;

  let taxIncome = 45; // Base mercenary stipend
  for (const city of playerCities) {
    const governor = state.generals.find((g) => g.factionId === 'player' && g.cityId === city.id);
    const govTaxBonus = governor ? Math.floor(governor.intellect * 0.6) : 0;
    const govManpowerBonus = governor ? Math.floor(governor.leadership * 0.25) : 0;
    const baseCityTax = Math.floor(city.economy * 2.6 + city.population * 0.008);
    taxIncome += Math.floor(baseCityTax * taxMult) + govTaxBonus;
    city.manpower = Math.min(999, city.manpower + Math.floor(city.population * 0.0045) + 18 + govManpowerBonus);
    const basePopGain = Math.floor(city.economy * 2.5);
    city.population = Math.min(30000, city.population + Math.floor(basePopGain * popMult));
  }
  if (state.difficulty === 'easy') {
    taxIncome = Math.floor(taxIncome * 1.25);
  }
  if (taxRate === 'low') {
    state.renown = (state.renown || 0) + 6;
  } else if (taxRate === 'heavy') {
    state.renown = Math.max(0, (state.renown || 0) - 5);
  }

  // Upkeep for player troops
  const playerGenerals = state.generals.filter((g) => g.factionId === 'player');
  const totalTroops = playerGenerals.reduce((acc, g) => acc + g.troops, 0);
  const upkeep = Math.floor(totalTroops * 0.8);
  const net = taxIncome - upkeep;
  state.gold = Math.max(0, state.gold + net);

  // Heal player generals slightly every month
  for (const g of playerGenerals) {
    const healMult = state.playerArmy.stationedCityId || g.cityId ? 0.35 : 0.15;
    g.hp = Math.min(g.maxHp, g.hp + Math.ceil(g.maxHp * healMult));
    g.mp = Math.min(g.maxMp, g.mp + Math.ceil(g.maxMp * 0.35));
  }

  // AI Cities replenish garrisons slowly (+50% faster on hard difficulty)
  const aiManpowerGain = state.difficulty === 'hard' ? 21 : 14;
  const aiTroopGain = state.difficulty === 'hard' ? 12 : 8;
  for (const city of state.cities) {
    if (city.factionId !== 'player') {
      city.manpower = Math.min(600, city.manpower + aiManpowerGain);
      const defenders = state.generals.filter((g) => g.cityId === city.id && g.factionId === city.factionId);
      for (const d of defenders) {
        d.hp = d.maxHp;
        d.mp = d.maxMp;
        if (d.troops < d.maxTroops && city.manpower > 10) {
          const add = Math.min(d.maxTroops - d.troops, aiTroopGain, city.manpower);
          d.troops += add;
          city.manpower -= add;
        }
      }
    }
  }

  // Diplomacy truce countdown
  if (state.diplomacy) {
    for (const [factionId, dip] of Object.entries(state.diplomacy)) {
      if (dip && dip.truceMonths > 0) {
        dip.truceMonths -= 1;
        if (dip.truceMonths === 0 && dip.status === 'truce') {
          dip.status = 'neutral';
          const factionName = FACTIONS[factionId]?.name || factionId;
          addLog(state, `【外交】與${factionName}的停戰協議已到期，雙方關係恢復中立。`, false);
        }
      }
    }
  }

  // Dynamic AI Kingdom skirmish (adds living-world feel!)
  if (Math.random() < 0.35) {
    const aiCities = state.cities.filter((c) => c.factionId !== 'player');
    if (aiCities.length >= 2) {
      const attackerCity = aiCities[Math.floor(Math.random() * aiCities.length)];
      const enemyNeighborIds = attackerCity.neighbors.filter((nid) => {
        const nc = state.cities.find((c) => c.id === nid);
        return nc && nc.factionId !== attackerCity.factionId && nc.factionId !== 'player';
      });
      if (enemyNeighborIds.length > 0) {
        const targetCity = state.cities.find((c) => c.id === enemyNeighborIds[Math.floor(Math.random() * enemyNeighborIds.length)]);
        if (targetCity && !targetCity.isCapital && Math.random() < 0.28) {
          const oldFaction = FACTIONS[targetCity.factionId]?.name || targetCity.factionId;
          const newFaction = FACTIONS[attackerCity.factionId]?.name || attackerCity.factionId;
          targetCity.factionId = attackerCity.factionId;
          addLog(state, `【天下大勢】${newFaction}出兵突襲，從${oldFaction}手中奪取了「${targetCity.name}」！`, false);
        }
      }
    }
  }

  // Dynamic Enemy Border Raid Alert
  if (playerCities.length >= 2 && !state.pendingEvent && !state.pendingBattle) {
    const borderTargets = [];
    for (const pCity of playerCities) {
      const neighbors = Array.isArray(pCity.neighbors) ? pCity.neighbors : [];
      for (const nid of neighbors) {
        const enemyCity = state.cities.find((c) => c.id === nid && c.factionId !== 'player');
        if (!enemyCity) continue;
        const dip = getFactionDiplomacy(state, enemyCity.factionId);
        if (dip.status !== 'ally' && dip.status !== 'truce') {
          borderTargets.push({ playerCity: pCity, enemyCity });
        }
      }
    }
    if (borderTargets.length > 0 && Math.random() < 0.18) {
      const { playerCity, enemyCity } = borderTargets[Math.floor(Math.random() * borderTargets.length)];
      const raiderFactionName = FACTIONS[enemyCity.factionId]?.name || enemyCity.factionId;
      const gov = state.generals.find((g) => g.factionId === 'player' && g.cityId === playerCity.id);
      if (gov) {
        state.renown = (state.renown || 0) + 15;
        const lvRes = applyXpAndLevelUp(gov, 80);
        const lvNote = lvRes?.leveledUp ? `（升級至 Lv.${lvRes.newLevel}！）` : '';
        state.pendingDefense = null;
        addLog(
          state,
          `【邊境捷報】${raiderFactionName}先鋒自「${enemyCity.name}」偷襲我方「${playerCity.name}」，總督「${gov.name}」率守軍成功擊退！聲望 +15，總督獲得 +80 經驗${lvNote}。`,
          true,
        );
      } else {
        playerCity.defense = Math.max(0, (playerCity.defense || 0) - 8);
        playerCity.economy = Math.max(0, (playerCity.economy || 0) - 5);
        state.pendingDefense = {
          cityId: playerCity.id,
          cityName: playerCity.name,
          enemyFactionId: enemyCity.factionId,
          enemyFactionName: raiderFactionName,
          enemyCityId: enemyCity.id,
          enemyCityName: enemyCity.name,
          date: `${state.year}年${state.month}月${state.day}日`,
        };
        addLog(
          state,
          `【邊境急報】${raiderFactionName}先鋒自「${enemyCity.name}」突襲我方「${playerCity.name}」，未派總督駐守，遭敵軍劫掠！（城防 -8、經濟 -5）`,
          true,
        );
      }
    }
  }

  spawnWorldEncounters(state);
  addLog(state, `【月度結算】稅收與軍餉淨額 ${net >= 0 ? '+' : ''}${net} 金幣（目前結餘 ${state.gold} 金幣）。`, false);

  // Trigger periodic random event every 2-3 months
  if (!state.pendingEvent && state.month % 2 === 0 && Math.random() < 0.55) {
    const evt = RANDOM_EVENTS[Math.floor(Math.random() * RANDOM_EVENTS.length)];
    state.pendingEvent = { ...evt, isRandom: true };
  }
}

export function checkStoryEvents(state) {
  if (state.pendingEvent) return;
  for (const evt of STORY_EVENTS) {
    if (evt.condition(state)) {
      state.flags[evt.id] = true;
      state.pendingEvent = evt;
      return;
    }
  }
}

export function checkVictory(state) {
  const owned = state.cities.filter((c) => c.factionId === 'player').length;
  if (owned >= state.cities.length && !state.victory) {
    state.victory = true;
    state.speed = 0;
    addLog(state, '【萬世基業】瓦羅利亞大陸全部 15 座城池已盡歸旗下！你正式登基稱帝！', true);
    return true;
  }
  return false;
}

/**
 * Advance overworld by 1 in-game day.
 * Returns { triggerBattle, triggerEvent, arrivedCityId }
 */
export function tickOverworldDay(state) {
  if (state.victory || state.pendingEvent || state.pendingBattle) {
    return {};
  }

  state.day += 1;
  if (state.day > 30) {
    state.day = 1;
    state.month += 1;
    if (state.month > 12) {
      state.month = 1;
      state.year += 1;
    }
    runMonthlySettlement(state);
  }

  // Move player army
  const army = state.playerArmy;
  const dx = army.targetX - army.x;
  const dy = army.targetY - army.y;
  const dist = Math.hypot(dx, dy);
  const moveSpeed = 24;

  if (dist > 4) {
    if (dist <= moveSpeed) {
      army.x = army.targetX;
      army.y = army.targetY;
    } else {
      army.x += (dx / dist) * moveSpeed;
      army.y += (dy / dist) * moveSpeed;
    }
  }

  // Check arrival
  if (army.targetType && Math.hypot(army.targetX - army.x, army.targetY - army.y) <= 8) {
    const tType = army.targetType;
    const tId = army.targetId;
    army.targetType = null;
    army.targetId = null;

    if (tType === 'refugee') {
      const idx = state.refugees.findIndex((r) => r.id === tId);
      if (idx !== -1) {
        const ref = state.refugees.splice(idx, 1)[0];
        const hero = state.generals.find((g) => g.isProtagonist);
        if (hero) {
          const added = Math.min(hero.maxTroops - hero.troops, ref.troops);
          hero.troops += added;
          state.gold += ref.gold;
          state.renown += 8;
          addLog(state, `收編「${ref.name}」：獲得 ${added} 名兵員與 ${ref.gold} 金幣補給！`, true);
        }
      }
    } else if (tType === 'bandit') {
      const bandit = state.bandits.find((b) => b.id === tId);
      if (bandit) {
        state.pendingBattle = {
          kind: 'bandit',
          banditId: bandit.id,
          title: `剿滅 ${bandit.name}`,
          biome: 'plains',
          rewardGold: bandit.rewardGold,
          rewardRenown: bandit.rewardRenown,
          enemyFactionId: 'bandit',
          enemyGenerals: [bandit.general],
        };
        return { triggerBattle: state.pendingBattle };
      }
    } else if (tType === 'city') {
      const city = state.cities.find((c) => c.id === tId);
      if (city) {
        if (city.factionId === 'player') {
          army.stationedCityId = city.id;
          addLog(state, `大軍進駐我方城池「${city.name}」。`);
          return { arrivedCityId: city.id };
        }
        // Enemy city — prepare siege!
        let defenders = state.generals.filter((g) => g.cityId === city.id && g.factionId === city.factionId);
        if (defenders.length === 0) {
          // Spawn a garrison captain
          const cap = hydrateGeneral({
            id: `garrison_${city.id}_${Date.now()}`,
            name: `${city.name}守備官`,
            title: '城防校尉',
            portrait: FACTIONS[city.factionId]?.portrait || 'companion',
            factionId: city.factionId,
            cityId: city.id,
            level: Math.max(3, Math.floor(city.defense / 9)),
            rankIndex: Math.min(3, Math.floor(city.defense / 25)),
            might: 55 + Math.floor(city.defense * 0.25),
            intellect: 52 + Math.floor(city.defense * 0.2),
            leadership: 58 + Math.floor(city.defense * 0.25),
            troopType: city.defense > 70 ? 'heavy_swordsman' : 'shield_infantry',
            troops: Math.min(80, Math.max(16, Math.floor(city.manpower * 0.22))),
            loyalty: 75,
          });
          defenders = [cap];
        }
        state.pendingBattle = {
          kind: 'siege',
          cityId: city.id,
          title: `攻城戰：${city.name}（${FACTIONS[city.factionId]?.name || ''}）`,
          biome: city.biome || 'plains',
          rewardGold: 220 + city.economy * 4,
          rewardRenown: 45 + (city.isCapital ? 60 : 20),
          enemyFactionId: city.factionId,
          enemyGenerals: defenders.slice(0, 3),
        };
        return { triggerBattle: state.pendingBattle };
      }
    }
  }

  checkStoryEvents(state);
  checkVictory(state);
  return { triggerEvent: state.pendingEvent };
}

/* ==========================================================================
   City Internal Affairs & Roster Actions
   ========================================================================== */

export function developCity(state, cityId) {
  const city = state.cities.find((c) => c.id === cityId && c.factionId === 'player');
  if (!city) return { ok: false, msg: '僅能開發我方城池。' };
  const cost = 100;
  if (state.gold < cost) return { ok: false, msg: `金幣不足（需要 ${cost} 金幣）。` };
  state.gold -= cost;
  city.economy = Math.min(100, city.economy + 8);
  city.population += 450;
  addLog(state, `【內政】開發「${city.name}」商業，經濟提升至 ${city.economy}。`);
  return { ok: true, msg: `${city.name} 商業繁榮度提升！` };
}

export function fortifyCity(state, cityId) {
  const city = state.cities.find((c) => c.id === cityId && c.factionId === 'player');
  if (!city) return { ok: false, msg: '僅能修築我方城池。' };
  const cost = 100;
  if (state.gold < cost) return { ok: false, msg: `金幣不足（需要 ${cost} 金幣）。` };
  state.gold -= cost;
  city.defense = Math.min(100, city.defense + 8);
  addLog(state, `【內政】加固「${city.name}」城防，城防提升至 ${city.defense}。`);
  return { ok: true, msg: `${city.name} 城防更加堅固！` };
}

export function recruitForGeneral(state, generalId, count, cityId = null) {
  const gen = state.generals.find((g) => g.id === generalId && g.factionId === 'player');
  if (!gen) return { ok: false, msg: '找不到該武將。' };
  gen.maxTroops = calcMaxTroops(gen);
  const need = Math.max(0, gen.maxTroops - gen.troops);
  if (need <= 0) return { ok: false, msg: '該武將已達帶兵上限！請先升級或晉升爵位。' };

  const troopDef = TROOP_TYPES[gen.troopType] || TROOP_TYPES.militia;
  const unitCost = Math.max(5, Math.floor(troopDef.cost * 0.45));
  let actual = Math.min(need, count);

  const city = cityId ? state.cities.find((c) => c.id === cityId && c.factionId === 'player') : null;
  if (city) {
    actual = Math.min(actual, city.manpower);
    if (actual <= 0) return { ok: false, msg: '城池預備兵不足，請等待月度補充。' };
  }

  const maxAffordable = Math.floor(state.gold / unitCost);
  actual = Math.min(actual, maxAffordable);
  if (actual <= 0) return { ok: false, msg: `金幣不足（每名 ${troopDef.name} 需 ${unitCost} 金幣）。` };

  state.gold -= actual * unitCost;
  if (city) city.manpower -= actual;
  gen.troops += actual;
  addLog(state, `【徵兵】為「${gen.name}」補充了 ${actual} 名${troopDef.name}（現有 ${gen.troops}/${gen.maxTroops}）。`);
  return { ok: true, added: actual, msg: `成功招募 ${actual} 名${troopDef.name}！` };
}

export function switchGeneralTroopType(state, generalId, newTroopId) {
  const gen = state.generals.find((g) => g.id === generalId && g.factionId === 'player');
  const tDef = TROOP_TYPES[newTroopId];
  if (!gen || !tDef) return { ok: false, msg: '無效兵種。' };
  const cost = tDef.cost * 2;
  if (state.gold < cost) return { ok: false, msg: `換裝軍費不足（需 ${cost} 金幣）。` };
  state.gold -= cost;
  gen.troopType = newTroopId;
  addLog(state, `【轉職】「${gen.name}」麾下軍隊整編轉職為【${tDef.name}】！`, true);
  return { ok: true, msg: `已轉職為 ${tDef.name}！` };
}

export function hireCompanion(state, companionId) {
  const idx = state.tavernPool.findIndex((c) => c.id === companionId);
  if (idx === -1) return { ok: false, msg: '該酒館同伴已被招募。' };
  const comp = state.tavernPool[idx];
  if (state.gold < comp.hireCost) return { ok: false, msg: `招募金幣不足（需 ${comp.hireCost} 金幣）。` };
  state.gold -= comp.hireCost;
  state.tavernPool.splice(idx, 1);

  const hired = hydrateGeneral({
    ...comp,
    factionId: 'player',
    cityId: null,
    loyalty: 100,
  });
  state.generals.push(hired);
  if (state.playerArmy.generalIds.length < 3) {
    state.playerArmy.generalIds.push(hired.id);
  }
  state.generalsRecruited += 1;
  addLog(state, `【酒館招將】草根豪傑「${hired.name}」率領 ${hired.troops} 名士兵加入你的麾下！`, true);
  return { ok: true, general: hired, msg: `${hired.name} 已加入軍團！` };
}

export function promotePlayerGeneral(state, generalId) {
  const gen = state.generals.find((g) => g.id === generalId && g.factionId === 'player');
  if (!gen) return { ok: false, reason: '找不到武將' };
  const res = promoteGeneral(gen, state.renown);
  if (res.ok) {
    gen.title = res.rank.name;
    addLog(state, `【封爵晉升】「${gen.name}」晉升為【${res.rank.name}】！帶兵上限增至 ${gen.maxTroops}，解鎖武將技【${res.unlockedSkill}】！`, true);
  }
  return res;
}

/* ==========================================================================
   5-Kingdom Diplomacy System
   ========================================================================== */

function ensureFactionDiplomacy(state, factionId) {
  if (!state.diplomacy || typeof state.diplomacy !== 'object') {
    state.diplomacy = createInitialDiplomacy();
  }
  if (!state.diplomacy[factionId]) {
    state.diplomacy[factionId] = { relation: 0, status: 'neutral', truceMonths: 0 };
  }
  return state.diplomacy[factionId];
}

export function getFactionDiplomacy(state, factionId) {
  if (state?.diplomacy && state.diplomacy[factionId]) {
    return state.diplomacy[factionId];
  }
  return { relation: 0, status: 'neutral', truceMonths: 0 };
}

export function sendDiplomaticGift(state, factionId) {
  if (!AI_KINGDOM_IDS.includes(factionId)) {
    return { ok: false, msg: '無效的王國對象。' };
  }
  const cost = 150;
  if (state.gold < cost) {
    return { ok: false, msg: `金幣不足（贈禮需要 ${cost} 金幣）。` };
  }
  state.gold -= cost;
  const entry = ensureFactionDiplomacy(state, factionId);
  entry.relation = Math.min(100, entry.relation + 25);
  let upgradedToAlly = false;
  if (entry.relation >= 50 && entry.status !== 'ally') {
    entry.status = 'ally';
    entry.truceMonths = 0;
    upgradedToAlly = true;
  }
  const factionName = FACTIONS[factionId]?.name || factionId;
  addLog(
    state,
    `【外交】向${factionName}贈送厚禮（-${cost}金），關係提升至 ${entry.relation}${upgradedToAlly ? '，雙方正式締結同盟！' : '。'}`,
    upgradedToAlly,
  );
  return {
    ok: true,
    diplomacy: entry,
    msg: upgradedToAlly ? `與${factionName}正式締結同盟！` : `${factionName}對我軍好感提升！`,
  };
}

export function proposeTruce(state, factionId) {
  if (!AI_KINGDOM_IDS.includes(factionId)) {
    return { ok: false, msg: '無效的王國對象。' };
  }
  const cost = 220;
  if (state.gold < cost) {
    return { ok: false, msg: `金幣不足（停戰協議需要 ${cost} 金幣）。` };
  }
  state.gold -= cost;
  const entry = ensureFactionDiplomacy(state, factionId);
  entry.status = 'truce';
  entry.truceMonths = 6;
  entry.relation = Math.min(100, entry.relation + 15);
  const factionName = FACTIONS[factionId]?.name || factionId;
  addLog(
    state,
    `【外交】與${factionName}簽署 6 個月停戰協議（-${cost}金），關係提升至 ${entry.relation}。`,
    true,
  );
  return {
    ok: true,
    diplomacy: entry,
    msg: `已與${factionName}簽署 6 個月停戰協議！`,
  };
}

export function declareWar(state, factionId) {
  if (!AI_KINGDOM_IDS.includes(factionId)) {
    return { ok: false, msg: '無效的王國對象。' };
  }
  const entry = ensureFactionDiplomacy(state, factionId);
  entry.status = 'war';
  entry.truceMonths = 0;
  entry.relation = Math.max(-100, entry.relation - 45);
  if (state.alliedFactionId === factionId) {
    state.alliedFactionId = null;
  }
  const factionName = FACTIONS[factionId]?.name || factionId;
  addLog(
    state,
    `【外交】正式向${factionName}宣戰！雙方關係驟降至 ${entry.relation}。`,
    true,
  );
  return {
    ok: true,
    diplomacy: entry,
    msg: `已向${factionName}正式宣戰！`,
  };
}

/* ==========================================================================
   City Search, Armory & Kingdom Power Rankings
   ========================================================================== */

export function searchCity(state, cityId) {
  const city = state.cities.find((c) => c.id === cityId && c.factionId === 'player');
  if (!city) return { ok: false, msg: '僅能於我方城池進行搜索。' };

  const searchKey = `${state.year}-${state.month}`;
  if (city.lastSearchKey === searchKey) {
    return { ok: false, msg: `「${city.name}」本月已搜索完畢，請待下月再探。` };
  }

  const cost = 40;
  if (state.gold < cost) {
    return { ok: false, msg: `金幣不足（搜索需要 ${cost} 金幣）。` };
  }

  state.gold -= cost;
  city.lastSearchKey = searchKey;

  const roll = Math.random();
  if (roll < 0.25) {
    // 25%: Rare/Common equipment added to state.inventory
    const allItems = Object.values(EQUIPMENT_ITEMS);
    const pool = allItems.filter((item) => item.rarity === 'common' || item.rarity === 'rare');
    const candidates = pool.length > 0 ? pool : allItems;
    const lootItem = candidates[Math.floor(Math.random() * candidates.length)];
    if (!Array.isArray(state.inventory)) state.inventory = [];
    state.inventory.push(lootItem.id);
    const msg = `在「${city.name}」古坊尋獲神兵裝備【${lootItem.name}】，已收入行囊！`;
    addLog(state, `【城池搜索】${msg}`, true);
    return { ok: true, msg, lootItem };
  }

  if (roll < 0.55) {
    // 30%: Hidden treasury +130~240 gold
    const foundGold = 130 + Math.floor(Math.random() * 111);
    state.gold += foundGold;
    const msg = `在「${city.name}」密室發現無主密藏，獲得 +${foundGold} 金幣！`;
    addLog(state, `【城池搜索】${msg}`, false);
    return { ok: true, msg };
  }

  if (roll < 0.8) {
    // 25%: Wandering recruits +25 city.manpower & +10 renown
    city.manpower = Math.min(999, (city.manpower || 0) + 25);
    state.renown = (state.renown || 0) + 10;
    const msg = `於「${city.name}」郊野招攬流散壯丁，城池預備兵 +25、聲望 +10！`;
    addLog(state, `【城池搜索】${msg}`, false);
    return { ok: true, msg };
  }

  // 20%: Ancient tactics scroll +90 xp to protagonist & +15 renown
  const hero = state.generals.find((g) => g.isProtagonist);
  let lvRes = null;
  if (hero) {
    lvRes = applyXpAndLevelUp(hero, 90);
  }
  state.renown = (state.renown || 0) + 15;
  const lvNote = lvRes?.leveledUp ? `（升級至 Lv.${lvRes.newLevel}！）` : '';
  const msg = `在「${city.name}」藏書閣發現古兵法殘卷，主角獲得 +90 經驗${lvNote}、聲望 +15！`;
  addLog(state, `【城池搜索】${msg}`, Boolean(lvRes?.leveledUp));
  return { ok: true, msg };
}

export function buyEquipment(state, itemId) {
  const item = EQUIPMENT_ITEMS[itemId];
  if (!item) {
    return { ok: false, msg: '找不到該項裝備。' };
  }
  if (state.gold < item.cost) {
    return { ok: false, msg: `金幣不足（購買「${item.name}」需要 ${item.cost} 金幣）。` };
  }
  state.gold -= item.cost;
  if (!Array.isArray(state.inventory)) {
    state.inventory = [];
  }
  state.inventory.push(itemId);
  addLog(state, `【軍械庫】花費 ${item.cost} 金幣購入裝備【${item.name}】，已收入行囊。`, item.rarity === 'legendary');
  return { ok: true, item, msg: `已購入【${item.name}】並收入行囊！` };
}

export function getKingdomRankings(state) {
  const factionIds = ['player', ...AI_KINGDOM_IDS];
  const allCities = state?.cities || [];
  const allGenerals = state?.generals || [];

  return factionIds
    .map((factionId) => {
      const faction = FACTIONS[factionId] || {};
      const factionCities = allCities.filter((c) => c.factionId === factionId);
      const factionGenerals = allGenerals.filter((g) => g.factionId === factionId);
      const cities = factionCities.length;
      const generals = factionGenerals.length;
      const troops = factionGenerals.reduce((sum, g) => sum + (g.troops || 0), 0);
      const economy = factionCities.reduce((sum, c) => sum + (c.economy || 0), 0);
      const power = cities * 120 + troops * 2 + economy + generals * 45;

      return {
        factionId,
        name: faction.name || factionId,
        color: faction.color || '#888888',
        cities,
        generals,
        troops,
        economy,
        power,
      };
    })
    .sort((a, b) => b.power - a.power);
}

/* ==========================================================================
   Kingdom Tax Rate Policy & City Governors
   ========================================================================== */

const TAX_RATE_LABELS = {
  low: '輕徭薄賦',
  normal: '常規稅制',
  heavy: '重稅徵斂',
};

export function setTaxRate(state, rate) {
  if (!['low', 'normal', 'heavy'].includes(rate)) {
    return { ok: false, msg: '無效的稅率政策（僅支援 low、normal、heavy）。' };
  }
  state.taxRate = rate;
  const label = TAX_RATE_LABELS[rate];
  addLog(state, `【國策稅率】王國稅率調整為【${label}】。`, false);
  return { ok: true, taxRate: rate, msg: `王國稅率已調整為【${label}】！` };
}

export function assignGovernor(state, generalId, cityId) {
  const general = state.generals.find((g) => g.id === generalId && g.factionId === 'player');
  if (!general) {
    return { ok: false, msg: '找不到我方武將。' };
  }
  if (general.isProtagonist) {
    return { ok: false, msg: '主角身為全軍統帥，無法出任城池總督。' };
  }
  const city = state.cities.find((c) => c.id === cityId && c.factionId === 'player');
  if (!city) {
    return { ok: false, msg: '僅能指派總督駐守我方城池。' };
  }

  // Relieve any existing governor stationed at the target city
  for (const existing of state.generals) {
    if (existing.factionId === 'player' && existing.cityId === city.id && existing.id !== general.id) {
      existing.cityId = null;
    }
  }

  if (Array.isArray(state.playerArmy?.generalIds)) {
    state.playerArmy.generalIds = state.playerArmy.generalIds.filter((id) => id !== general.id);
  }
  general.cityId = city.id;

  const taxBonus = Math.floor(general.intellect * 0.6);
  const manpowerBonus = Math.floor(general.leadership * 0.25);
  addLog(
    state,
    `【任免總督】任命「${general.name}」出任「${city.name}」總督（月稅 +${taxBonus}、預備兵 +${manpowerBonus}）。`,
    true,
  );
  return { ok: true, general, city, msg: `已任命「${general.name}」為「${city.name}」總督！` };
}

export function unassignGovernor(state, generalId) {
  const general = state.generals.find((g) => g.id === generalId && g.factionId === 'player');
  if (!general) {
    return { ok: false, msg: '找不到我方武將。' };
  }
  if (!general.cityId) {
    return { ok: false, msg: `「${general.name}」目前未擔任城池總督。` };
  }
  const prevCity = state.cities.find((c) => c.id === general.cityId);
  general.cityId = null;
  addLog(
    state,
    `【任免總督】解除「${general.name}」於「${prevCity?.name || '城池'}」的總督職務，已可重新編入野戰軍團。`,
    false,
  );
  return { ok: true, general, msg: `已解除「${general.name}」的總督職務！` };
}

/* ==========================================================================
   City Tier Upgrades & Pre-Battle Odds Estimator
   ========================================================================== */

const CITY_TIER_CONFIG = {
  1: { nextTier: 2, cost: 300, economy: 12, defense: 12, manpower: 80, label: '要塞城市' },
  2: { nextTier: 3, cost: 600, economy: 18, defense: 15, manpower: 140, label: '帝國巨城' },
};

export function upgradeCityTier(state, cityId) {
  const city = state.cities.find((c) => c.id === cityId && c.factionId === 'player');
  if (!city) {
    return { ok: false, tier: 0, msg: '僅能擴建我方城池。' };
  }

  const currentTier = city.tier ?? (city.isCapital ? 2 : 1);
  if (currentTier >= 3) {
    city.tier = 3;
    return { ok: false, tier: 3, msg: `「${city.name}」已達最高城池規模（Lv.3 帝國巨城）。` };
  }

  const cfg = CITY_TIER_CONFIG[currentTier];
  if (!cfg) {
    return { ok: false, tier: currentTier, msg: '無法擴建該城池。' };
  }

  if (state.gold < cfg.cost) {
    return {
      ok: false,
      tier: currentTier,
      msg: `金幣不足（擴建至 Lv.${cfg.nextTier} 需要 ${cfg.cost} 金幣）。`,
    };
  }

  state.gold -= cfg.cost;
  city.tier = cfg.nextTier;
  city.economy = Math.min(100, (city.economy || 0) + cfg.economy);
  city.defense = Math.min(100, (city.defense || 0) + cfg.defense);
  city.manpower = Math.min(999, (city.manpower || 0) + cfg.manpower);

  const msg = `「${city.name}」成功擴建為 Lv.${city.tier} ${cfg.label}（經濟 +${cfg.economy}、城防 +${cfg.defense}、預備兵 +${cfg.manpower}）！`;
  addLog(state, `【城池擴建】${msg}`, true);
  return { ok: true, tier: city.tier, msg };
}

export function estimateBattleOdds(playerGenerals = [], enemyGenerals = []) {
  const calcSidePower = (list) => {
    if (!Array.isArray(list)) return 0;
    return list.reduce((sum, g) => {
      if (!g) return sum;
      const level = Number(g.level) || 1;
      const might = Number(g.might) || 0;
      const troops = Number(g.troops) || 0;
      return sum + (level * 12 + might * 0.6 + troops * 4.5);
    }, 0);
  };

  const rawPlayer = calcSidePower(playerGenerals);
  const rawEnemy = calcSidePower(enemyGenerals);
  const playerPower = Math.round(rawPlayer);
  const enemyPower = Math.round(rawEnemy);
  const ratio = rawEnemy > 0 ? Number((rawPlayer / rawEnemy).toFixed(2)) : (rawPlayer > 0 ? 99 : 1);

  let label = '敵強我弱';
  if (ratio >= 1.35) {
    label = '勝算極高';
  } else if (ratio >= 1.05) {
    label = '略有優勢';
  } else if (ratio >= 0.8) {
    label = '勢均力敵';
  }

  return { playerPower, enemyPower, ratio, label };
}

/* ==========================================================================
   Trade Guild & Caravan Commerce System
   ========================================================================== */

export function getCargoCount(state) {
  const cargo = state?.cargo || {};
  return Object.values(cargo).reduce((sum, qty) => {
    const n = Number(qty);
    return sum + (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
  }, 0);
}

export function getMaxCargo(state) {
  const playerOwnedCities = Array.isArray(state?.cities)
    ? state.cities.filter((c) => c.factionId === 'player').length
    : 0;
  return 20 + playerOwnedCities * 5;
}

export function getCityGoodsPrices(city) {
  return Object.values(TRADE_GOODS).map((good) => {
    const price = getCityGoodPrice(good.id, city);
    let tag = '平價';
    if (city?.biome === good.cheapBiome) {
      tag = '特產低價';
    } else if (city?.biome === good.expensiveBiome) {
      tag = '稀缺高價';
    }
    return {
      id: good.id,
      name: good.name,
      icon: good.icon,
      price,
      tag,
    };
  });
}

export function buyTradeGood(state, cityId, goodId, qty = 1) {
  const amount = Math.floor(Number(qty));
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, price: 0, msg: '購買數量必須大於 0。' };
  }

  const city = state?.cities?.find((c) => c.id === cityId);
  if (!city) {
    return { ok: false, price: 0, msg: '找不到指定的貿易城池。' };
  }

  const good = TRADE_GOODS[goodId];
  if (!good) {
    return { ok: false, price: 0, msg: '無效的貿易商品。' };
  }

  const price = getCityGoodPrice(goodId, city);
  const currentCargo = getCargoCount(state);
  const maxCargo = getMaxCargo(state);
  if (currentCargo + amount > maxCargo) {
    return {
      ok: false,
      price,
      msg: `商隊貨艙空間不足（目前 ${currentCargo}/${maxCargo}，無法裝載 ${amount} 單位）。`,
    };
  }

  const totalCost = price * amount;
  if ((state.gold || 0) < totalCost) {
    return {
      ok: false,
      price,
      msg: `金幣不足（購入 ${amount} 單位「${good.name}」需要 ${totalCost} 金幣）。`,
    };
  }

  state.gold -= totalCost;
  if (!state.cargo || typeof state.cargo !== 'object') {
    state.cargo = {};
  }
  state.cargo[goodId] = (state.cargo[goodId] || 0) + amount;

  const msg = `在「${city.name}」以 ${price} 金/單位購入 ${amount} 單位【${good.name}】（共花費 ${totalCost} 金幣）。`;
  addLog(state, `【商會貿易】${msg}`, false);
  return { ok: true, price, msg };
}

export function sellTradeGood(state, cityId, goodId, qty = 1) {
  const amount = Math.floor(Number(qty));
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, revenue: 0, msg: '出售數量必須大於 0。' };
  }

  const city = state?.cities?.find((c) => c.id === cityId);
  if (!city) {
    return { ok: false, revenue: 0, msg: '找不到指定的貿易城池。' };
  }

  const good = TRADE_GOODS[goodId];
  if (!good) {
    return { ok: false, revenue: 0, msg: '無效的貿易商品。' };
  }

  const owned = Math.max(0, Math.floor(Number(state?.cargo?.[goodId]) || 0));
  if (owned < amount) {
    return {
      ok: false,
      revenue: 0,
      msg: `貨艙內【${good.name}】數量不足（現有 ${owned} 單位，欲售 ${amount} 單位）。`,
    };
  }

  const price = getCityGoodPrice(goodId, city);
  const revenue = price * amount;
  state.gold = (state.gold || 0) + revenue;

  const remaining = owned - amount;
  if (remaining <= 0) {
    delete state.cargo[goodId];
  } else {
    state.cargo[goodId] = remaining;
  }

  const msg = `在「${city.name}」以 ${price} 金/單位售出 ${amount} 單位【${good.name}】（獲得 +${revenue} 金幣）。`;
  addLog(state, `【商會貿易】${msg}`, false);
  return { ok: true, revenue, msg };
}


