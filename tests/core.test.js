import test from 'node:test';
import assert from 'node:assert/strict';

import { getCounterMultiplier, RANKS } from '../src/data/ranksAndTroops.js';
import { EQUIPMENT_ITEMS, EQUIPMENT_SLOTS } from '../src/data/equipment.js';
import { ACHIEVEMENTS, checkAndUnlockAchievements } from '../src/data/achievements.js';
import {
  applyXpAndLevelUp,
  calcBattleXp,
  calcMaxHp,
  calcMaxMp,
  calcMaxTroops,
  equipItem,
  getEquipmentBonuses,
  hydrateGeneral,
  promoteGeneral,
  rollLootDrop,
} from '../src/engine/progression.js';
import { BattleEngine, WEATHER_INFO } from '../src/engine/battleEngine.js';
import {
  assignGovernor,
  buyEquipment,
  buyTradeGood,
  checkVictory,
  createNewGameState,
  declareWar,
  developCity,
  estimateBattleOdds,
  fortifyCity,
  getCargoCount,
  getCityGoodsPrices,
  getFactionDiplomacy,
  getKingdomRankings,
  getMaxCargo,
  hireCompanion,
  proposeTruce,
  recruitForGeneral,
  runMonthlySettlement,
  searchCity,
  sellTradeGood,
  sendDiplomaticGift,
  setTaxRate,
  unassignGovernor,
  upgradeCityTier,
} from '../src/engine/overworldEngine.js';
import { TRADE_GOODS, getCityGoodPrice } from '../src/data/tradeGoods.js';
import { HERO_LORE, getHeroLore } from '../src/data/codex.js';
import { INITIAL_GENERALS, TAVERN_COMPANIONS } from '../src/data/worldData.js';
import { SCENARIOS, getScenarioById } from '../src/data/scenarios.js';
import { BONDS, calcBondBonuses, getActiveBonds } from '../src/data/bonds.js';
import { listSaveSlots, loadGame, saveGame } from '../src/engine/saveSystem.js';
import { RANDOM_EVENTS } from '../src/data/storyEvents.js';
import { audioEngine } from '../src/engine/audioEngine.js';
import { renderGeneralsModal } from '../src/ui/modals.js';

test('Protagonist starts as Lv1 nameless peasant with exactly 5 militia and scales to 200 at Emperor rank', () => {
  const state = createNewGameState({ heroName: '測試主角', originId: 'serf' });
  const hero = state.generals.find((g) => g.isProtagonist);
  assert.equal(hero.level, 1);
  assert.equal(hero.rankIndex, 0);
  assert.equal(hero.maxTroops, 5);
  assert.equal(hero.troops, 5);

  // Level up to Lv 26 and promote all the way to Emperor
  hero.level = 26;
  hero.leadership = 120;
  for (let i = 0; i < RANKS.length - 1; i++) {
    const res = promoteGeneral(hero, 2000);
    assert.equal(res.ok, true);
  }
  assert.equal(hero.rankIndex, RANKS.length - 1);
  assert.equal(calcMaxTroops(hero), 200);
  assert.ok(hero.skills.includes('sovereign_wrath'));
});

test('Rock-paper-scissors troop counter matrix works accurately', () => {
  assert.equal(getCounterMultiplier('spear', 'cavalry'), 1.4);
  assert.equal(getCounterMultiplier('cavalry', 'ranged'), 1.4);
  assert.equal(getCounterMultiplier('ranged', 'spear'), 1.35);
  assert.equal(getCounterMultiplier('ranged', 'infantry'), 0.65);
  assert.equal(getCounterMultiplier('infantry', 'spear'), 1.0);
});

test('Sango Heroes XP formula and multi-level-up increases stats and troop capacity', () => {
  const gen = hydrateGeneral({
    id: 'test_g', name: '無名', portrait: 'protagonist', factionId: 'player',
    level: 1, rankIndex: 0, might: 60, intellect: 55, leadership: 60, troopType: 'militia', troops: 5,
  });
  const xp = calcBattleXp({ enemyLevel: 4, soldiersKilled: 18, wonDuel: true, capturedEnemy: true, wonCampaign: true });
  assert.ok(xp >= 300);
  const res = applyXpAndLevelUp(gen, xp);
  assert.equal(res.leveledUp, true);
  assert.ok(gen.level >= 2);
  assert.ok(gen.maxTroops > 5);
});

test('2D Horizontal BattleEngine runs a full clash with skill cast to completion', () => {
  const playerGen = hydrateGeneral({
    id: 'p1', name: '主角', portrait: 'protagonist', factionId: 'player',
    level: 5, rankIndex: 2, might: 75, intellect: 70, leadership: 75, troopType: 'spearman', troops: 35,
  });
  const enemyGen = hydrateGeneral({
    id: 'e1', name: '盜匪頭目', portrait: 'bandit', factionId: 'bandit',
    level: 2, rankIndex: 0, might: 50, intellect: 40, leadership: 48, troopType: 'militia', troops: 12,
  });

  const engine = new BattleEngine({
    playerGenerals: [playerGen],
    enemyGenerals: [enemyGen],
    biome: 'plains',
    initialFormation: 'wedge',
  });

  // Cast first skill once MP allows
  let skillCast = false;
  for (let i = 0; i < 2000 && !engine.finished; i++) {
    if (!skillCast && engine.getLeadGeneral('player').mp >= 22) {
      skillCast = engine.castSkill('player', 'power_strike');
    }
    engine.step(0.05);
  }

  assert.equal(skillCast, true);
  assert.equal(engine.finished, true);
  assert.equal(engine.winner, 'player');
  const summary = engine.getResultSummary();
  assert.equal(summary.enemySoldiersKilled, enemyGen.troops);
  assert.equal(summary.wipedOutEnemy, true);
});

test('Overworld economy, city internal affairs, tavern hiring, and 15-city victory check', () => {
  const state = createNewGameState({ heroName: '霸主', originId: 'smith' });
  assert.equal(state.cities.length, 15);
  state.cities[0].factionId = 'player';
  state.gold = 600;

  const devRes = developCity(state, state.cities[0].id);
  assert.equal(devRes.ok, true);
  const fortRes = fortifyCity(state, state.cities[0].id);
  assert.equal(fortRes.ok, true);

  const hireRes = hireCompanion(state, state.tavernPool[0].id);
  assert.equal(hireRes.ok, true);
  assert.equal(state.playerArmy.generalIds.length, 2);

  const hero = state.generals.find((g) => g.isProtagonist);
  hero.level = 5;
  hero.maxTroops = calcMaxTroops(hero);
  const recRes = recruitForGeneral(state, hero.id, 10, state.cities[0].id);
  assert.equal(recRes.ok, true);
  assert.equal(hero.troops, 15);

  runMonthlySettlement(state);
  assert.equal(checkVictory(state), false);

  state.cities.forEach((c) => { c.factionId = 'player'; });
  assert.equal(checkVictory(state), true);
  assert.equal(state.victory, true);
});

test('Save/load system serializes and restores state cleanly', () => {
  const store = new Map();
  const mockStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };

  const state = createNewGameState({ heroName: '存檔勇者', originId: 'deserter' });
  state.gold = 999;
  assert.equal(saveGame('slot_1', state, mockStorage), true);

  const slots = listSaveSlots(mockStorage);
  const s1 = slots.find((s) => s.id === 'slot_1');
  assert.equal(s1.meta.heroName, '存檔勇者');
  assert.equal(s1.meta.gold, 999);

  const restored = loadGame('slot_1', mockStorage);
  assert.equal(restored.gold, 999);
  assert.equal(restored.generals[0].name, '存檔勇者');
});

test('Expanded RANDOM_EVENTS contains at least 10 events with valid schema and executable choices', () => {
  const validPortraits = new Set(['protagonist', 'lion', 'wolf', 'sultan', 'ranger', 'eagle', 'companion', 'bandit']);
  assert.ok(Array.isArray(RANDOM_EVENTS));
  assert.ok(RANDOM_EVENTS.length >= 10, `Expected >= 10 RANDOM_EVENTS, got ${RANDOM_EVENTS.length}`);

  const seenIds = new Set();
  for (const evt of RANDOM_EVENTS) {
    assert.equal(typeof evt.id, 'string');
    assert.ok(evt.id.length > 0);
    assert.ok(!seenIds.has(evt.id), `Duplicate event id: ${evt.id}`);
    seenIds.add(evt.id);

    assert.ok(validPortraits.has(evt.portrait), `Invalid portrait "${evt.portrait}" in ${evt.id}`);
    assert.equal(typeof evt.title, 'string');
    assert.ok(evt.title.trim().length > 0);
    assert.equal(typeof evt.text, 'string');
    assert.ok(evt.text.trim().length > 0);
    assert.ok(Array.isArray(evt.choices) && evt.choices.length >= 1, `Event ${evt.id} must have choices`);

    for (const ch of evt.choices) {
      assert.equal(typeof ch.label, 'string');
      assert.ok(ch.label.trim().length > 0);
      assert.equal(typeof ch.hint, 'string');
      assert.ok(ch.hint.trim().length > 0);
      assert.equal(typeof ch.effect, 'function');

      // Execute choice effect on both a wealthy state and a low-gold state to verify safe bounds
      for (const gold of [500, 0]) {
        const s = createNewGameState({ heroName: '事件測試', originId: 'serf' });
        s.gold = gold;
        s.renown = 50;
        const msg = ch.effect(s);
        assert.equal(typeof msg, 'string');
        assert.ok(msg.trim().length > 0, `Choice "${ch.label}" in ${evt.id} returned empty message`);
        assert.ok(s.gold >= 0, `Negative gold after ${evt.id} choice "${ch.label}"`);
        assert.ok(s.renown >= 0, `Negative renown after ${evt.id} choice "${ch.label}"`);
        const hero = s.generals.find((g) => g.isProtagonist);
        assert.ok(hero.troops >= 1 && hero.troops <= hero.maxTroops, `Out-of-bounds troops after ${evt.id}`);
      }
    }
  }
});

test('AudioEngine exposes playWarDrum and renderGeneralsModal renders Rank & Troop Counter Guide', () => {
  assert.equal(typeof audioEngine.playWarDrum, 'function');

  const state = createNewGameState({ heroName: '圖鑑測試', originId: 'serf' });
  const html = renderGeneralsModal(state, 'formation');
  assert.ok(html.includes('爵位與兵種圖鑑'));
  assert.ok(html.includes('長槍克騎兵'));
  assert.ok(html.includes('騎兵克弓弩'));
  assert.ok(html.includes('弓弩克長槍'));
  assert.ok(html.includes('重盾減箭傷'));
  for (const r of RANKS) {
    assert.ok(html.includes(r.name), `Missing rank ${r.name} in formation guide`);
  }
});

test('Equipment catalog, equipItem replacement, stat/troop bonus calculation, and rollLootDrop', () => {
  assert.deepEqual(EQUIPMENT_SLOTS, ['weapon', 'armor', 'mount']);
  const items = Object.values(EQUIPMENT_ITEMS);
  assert.equal(items.length, 12);

  const slotCounts = { weapon: 0, armor: 0, mount: 0 };
  const validRarities = new Set(['common', 'rare', 'legendary']);
  for (const item of items) {
    assert.equal(typeof item.id, 'string');
    assert.equal(typeof item.name, 'string');
    assert.ok(EQUIPMENT_SLOTS.includes(item.slot), `Invalid slot ${item.slot}`);
    assert.ok(validRarities.has(item.rarity), `Invalid rarity ${item.rarity}`);
    assert.ok(item.cost > 0);
    assert.equal(typeof item.might, 'number');
    assert.equal(typeof item.intellect, 'number');
    assert.equal(typeof item.leadership, 'number');
    assert.equal(typeof item.hpBonus, 'number');
    assert.equal(typeof item.troopBonus, 'number');
    assert.equal(typeof item.desc, 'string');
    slotCounts[item.slot] += 1;
  }
  assert.deepEqual(slotCounts, { weapon: 4, armor: 4, mount: 4 });

  // Hydrated Lv1 general starts with empty equipment and 5 maxTroops
  const gen = hydrateGeneral({
    id: 'eq_hero', name: '裝備測試', portrait: 'protagonist', factionId: 'player',
    level: 1, rankIndex: 0, might: 60, intellect: 55, leadership: 60, troopType: 'militia', troops: 5,
  });
  assert.deepEqual(gen.equipment, { weapon: null, armor: null, mount: null });
  assert.equal(gen.maxTroops, 5);
  const baseHp = gen.maxHp;
  const baseMp = gen.maxMp;

  // Equipping invalid item returns null without mutating
  assert.equal(equipItem(gen, 'nonexistent_item'), null);
  assert.deepEqual(gen.equipment, { weapon: null, armor: null, mount: null });

  // Equip weapon, armor, mount and verify bonuses + stat recalculation
  assert.equal(equipItem(gen, 'iron_sword'), null);
  assert.equal(gen.equipment.weapon, 'iron_sword');
  assert.ok(gen.maxHp > baseHp);

  // Replacing weapon returns previous item id
  const replaced = equipItem(gen, 'lionheart_greatsword');
  assert.equal(replaced, 'iron_sword');
  assert.equal(gen.equipment.weapon, 'lionheart_greatsword');

  assert.equal(equipItem(gen, 'silver_eagle_cuirass'), null);
  assert.equal(equipItem(gen, 'imperial_warhorse'), null);

  const bonus = getEquipmentBonuses(gen);
  const expectedMight = EQUIPMENT_ITEMS.lionheart_greatsword.might + EQUIPMENT_ITEMS.silver_eagle_cuirass.might + EQUIPMENT_ITEMS.imperial_warhorse.might;
  const expectedInt = EQUIPMENT_ITEMS.lionheart_greatsword.intellect + EQUIPMENT_ITEMS.silver_eagle_cuirass.intellect + EQUIPMENT_ITEMS.imperial_warhorse.intellect;
  const expectedLead = EQUIPMENT_ITEMS.lionheart_greatsword.leadership + EQUIPMENT_ITEMS.silver_eagle_cuirass.leadership + EQUIPMENT_ITEMS.imperial_warhorse.leadership;
  const expectedHpBonus = EQUIPMENT_ITEMS.lionheart_greatsword.hpBonus + EQUIPMENT_ITEMS.silver_eagle_cuirass.hpBonus + EQUIPMENT_ITEMS.imperial_warhorse.hpBonus;
  const expectedTroopBonus = EQUIPMENT_ITEMS.lionheart_greatsword.troopBonus + EQUIPMENT_ITEMS.silver_eagle_cuirass.troopBonus + EQUIPMENT_ITEMS.imperial_warhorse.troopBonus;
  assert.deepEqual(bonus, {
    might: expectedMight,
    intellect: expectedInt,
    leadership: expectedLead,
    hpBonus: expectedHpBonus,
    troopBonus: expectedTroopBonus,
  });

  assert.equal(gen.maxHp, calcMaxHp(gen));
  assert.equal(gen.maxMp, calcMaxMp(gen));
  assert.ok(gen.maxMp > baseMp);
  assert.equal(gen.maxTroops, 5 + expectedTroopBonus);

  // Emperor rank remains capped at 200 even with legendary gear
  gen.level = 26;
  gen.rankIndex = RANKS.length - 1;
  gen.leadership = 120;
  assert.equal(calcMaxTroops(gen), 200);

  // rollLootDrop: monarch always drops rare/legendary; non-monarch returns null or valid item
  for (let i = 0; i < 30; i++) {
    const monarchDrop = rollLootDrop(12, true);
    assert.ok(monarchDrop && EQUIPMENT_ITEMS[monarchDrop.id], 'Monarch must always drop a valid item');
    assert.ok(monarchDrop.rarity === 'rare' || monarchDrop.rarity === 'legendary');

    const normalDrop = rollLootDrop(5, false);
    if (normalDrop !== null) {
      assert.ok(EQUIPMENT_ITEMS[normalDrop.id], 'Non-monarch drop must be a valid catalog item');
    }
  }
});

test('BattleEngine siege trebuchet (isSiege: true) and morale system (getMorale)', () => {
  const mkPlayer = () => hydrateGeneral({
    id: 'sp1', name: '攻城主角', portrait: 'protagonist', factionId: 'player',
    level: 6, rankIndex: 2, might: 78, intellect: 70, leadership: 75, troopType: 'spearman', troops: 30,
  });
  const mkEnemy = () => hydrateGeneral({
    id: 'se1', name: '守城將領', portrait: 'lion', factionId: 'iron_lion',
    level: 5, rankIndex: 2, might: 65, intellect: 60, leadership: 65, troopType: 'shield_infantry', troops: 30,
  });

  // Non-siege battle has no trebuchet
  const fieldEngine = new BattleEngine({
    playerGenerals: [mkPlayer()],
    enemyGenerals: [mkEnemy()],
    isSiege: false,
  });
  assert.equal(fieldEngine.isSiege, false);
  assert.equal(fieldEngine.trebuchet, null);

  // Siege battle initializes trebuchet and default morale (75/75)
  const siegeEngine = new BattleEngine({
    playerGenerals: [mkPlayer()],
    enemyGenerals: [mkEnemy()],
    biome: 'plains',
    isSiege: true,
  });
  assert.equal(siegeEngine.isSiege, true);
  assert.ok(siegeEngine.trebuchet);
  assert.equal(siegeEngine.trebuchet.interval, 6.5);
  assert.deepEqual(siegeEngine.getMorale(), { player: 75, enemy: 75 });

  // Morale attack multipliers at thresholds
  siegeEngine.playerMorale = 85;
  assert.equal(siegeEngine._getMoraleAttackMult('player'), 1.12);
  siegeEngine.playerMorale = 50;
  assert.equal(siegeEngine._getMoraleAttackMult('player'), 1.0);
  siegeEngine.playerMorale = 25;
  assert.equal(siegeEngine._getMoraleAttackMult('player'), 0.85);
  siegeEngine.playerMorale = 75;

  // Casting a skill boosts caster morale by +10 (clamped 0..100)
  const lead = siegeEngine.getLeadGeneral('player');
  lead.mp = lead.maxMp;
  assert.equal(siegeEngine.castSkill('player', 'power_strike'), true);
  assert.ok(siegeEngine.getMorale().player >= 85);

  // Step past 6.5s so trebuchet launches a flaming boulder and impacts enemies
  siegeEngine.setOrder('hold');
  siegeEngine.setGeneralOrder('hold');
  let sawBoulder = false;
  let sawImpactText = false;
  for (let i = 0; i < 240 && !siegeEngine.finished; i++) {
    siegeEngine.step(0.05);
    if (siegeEngine.projectiles.some((p) => p.isBoulder)) sawBoulder = true;
    if (siegeEngine.floatingTexts.some((ft) => ft.text === '投石轟擊!')) sawImpactText = true;
  }
  assert.equal(sawBoulder, true, 'Trebuchet should launch a flaming boulder after ~6.5s');
  assert.equal(sawImpactText, true, 'Trebuchet boulder should impact and trigger splash text');

  // Morale stays clamped within 0..100 during battle
  const moraleAfter = siegeEngine.getMorale();
  assert.ok(moraleAfter.player >= 0 && moraleAfter.player <= 100);
  assert.ok(moraleAfter.enemy >= 0 && moraleAfter.enemy <= 100);
});

test('Difficulty modifiers (easy/normal/hard) and 5-kingdom Diplomacy with monthly truce countdown', () => {
  const easyState = createNewGameState({ heroName: '簡單', originId: 'serf', difficulty: 'easy' });
  const normalState = createNewGameState({ heroName: '普通', originId: 'serf', difficulty: 'normal' });
  const hardState = createNewGameState({ heroName: '困難', originId: 'serf', difficulty: 'hard' });
  const fallbackState = createNewGameState({ heroName: '預設', originId: 'serf', difficulty: 'invalid_mode' });

  assert.equal(easyState.difficulty, 'easy');
  assert.equal(normalState.difficulty, 'normal');
  assert.equal(hardState.difficulty, 'hard');
  assert.equal(fallbackState.difficulty, 'normal');
  assert.deepEqual(normalState.inventory, []);

  // Starting gold deltas: easy +150, hard -40 (clamped >= 0)
  assert.equal(easyState.gold, normalState.gold + 150);
  assert.equal(hardState.gold, Math.max(0, normalState.gold - 40));

  // Monthly settlement: easy gives +25% tax income vs normal
  easyState.gold = 100;
  normalState.gold = 100;
  runMonthlySettlement(easyState);
  runMonthlySettlement(normalState);
  // Base tax is 45 (easy: floor(45*1.25)=56), upkeep for 5 troops is floor(5*0.8)=4
  assert.equal(normalState.gold, 100 + (45 - 4));
  assert.equal(easyState.gold, 100 + (56 - 4));

  // Monthly settlement: hard replenishes AI garrisons +50% faster (+12 troops vs +8)
  const normAiGen = normalState.generals.find((g) => g.factionId === 'iron_lion' && g.cityId);
  const hardAiGen = hardState.generals.find((g) => g.id === normAiGen.id);
  const normAiCity = normalState.cities.find((c) => c.id === normAiGen.cityId);
  const hardAiCity = hardState.cities.find((c) => c.id === hardAiGen.cityId);
  normAiGen.troops = Math.max(1, normAiGen.maxTroops - 20);
  hardAiGen.troops = normAiGen.troops;
  normAiCity.manpower = 100;
  hardAiCity.manpower = 100;
  const beforeTroops = normAiGen.troops;
  runMonthlySettlement(normalState);
  runMonthlySettlement(hardState);
  assert.equal(normAiGen.troops - beforeTroops, 8);
  assert.equal(hardAiGen.troops - beforeTroops, 12);

  // 5-kingdom diplomacy initialization & legacy save safety
  const kingdoms = ['iron_lion', 'frostwolf', 'sunspire', 'emerald_vale', 'silver_eagle'];
  for (const k of kingdoms) {
    assert.deepEqual(getFactionDiplomacy(normalState, k), { relation: 0, status: 'neutral', truceMonths: 0 });
  }
  assert.deepEqual(getFactionDiplomacy({}, 'iron_lion'), { relation: 0, status: 'neutral', truceMonths: 0 });

  // sendDiplomaticGift: insufficient gold fails; 2 gifts upgrade neutral -> ally at relation >= 50
  normalState.gold = 100;
  assert.equal(sendDiplomaticGift(normalState, 'iron_lion').ok, false);
  assert.equal(sendDiplomaticGift(normalState, 'invalid_kingdom').ok, false);

  normalState.gold = 600;
  const g1 = sendDiplomaticGift(normalState, 'iron_lion');
  assert.equal(g1.ok, true);
  assert.equal(normalState.gold, 450);
  assert.equal(getFactionDiplomacy(normalState, 'iron_lion').relation, 25);
  assert.equal(getFactionDiplomacy(normalState, 'iron_lion').status, 'neutral');

  const g2 = sendDiplomaticGift(normalState, 'iron_lion');
  assert.equal(g2.ok, true);
  assert.equal(normalState.gold, 300);
  assert.equal(getFactionDiplomacy(normalState, 'iron_lion').relation, 50);
  assert.equal(getFactionDiplomacy(normalState, 'iron_lion').status, 'ally');

  // declareWar: sets status='war', relation -= 45, clears matching alliedFactionId
  normalState.alliedFactionId = 'iron_lion';
  const warRes = declareWar(normalState, 'iron_lion');
  assert.equal(warRes.ok, true);
  assert.equal(normalState.alliedFactionId, null);
  assert.equal(getFactionDiplomacy(normalState, 'iron_lion').status, 'war');
  assert.equal(getFactionDiplomacy(normalState, 'iron_lion').relation, 5);
  assert.equal(getFactionDiplomacy(normalState, 'iron_lion').truceMonths, 0);

  // proposeTruce: costs 220g, sets truce for 6 months and +15 relation
  const truceRes = proposeTruce(normalState, 'iron_lion');
  assert.equal(truceRes.ok, true);
  assert.equal(normalState.gold, 80);
  assert.equal(getFactionDiplomacy(normalState, 'iron_lion').status, 'truce');
  assert.equal(getFactionDiplomacy(normalState, 'iron_lion').truceMonths, 6);
  assert.equal(getFactionDiplomacy(normalState, 'iron_lion').relation, 20);

  // Insufficient gold for another truce
  assert.equal(proposeTruce(normalState, 'frostwolf').ok, false);

  // Monthly truce countdown: 5 months remain truce, 6th month reverts to neutral
  for (let m = 5; m >= 1; m--) {
    runMonthlySettlement(normalState);
    assert.equal(getFactionDiplomacy(normalState, 'iron_lion').truceMonths, m);
    assert.equal(getFactionDiplomacy(normalState, 'iron_lion').status, 'truce');
  }
  runMonthlySettlement(normalState);
  assert.equal(getFactionDiplomacy(normalState, 'iron_lion').truceMonths, 0);
  assert.equal(getFactionDiplomacy(normalState, 'iron_lion').status, 'neutral');
});

test('City search (searchCity), Armory purchase (buyEquipment), and Kingdom Power Rankings (getKingdomRankings)', () => {
  const state = createNewGameState({ heroName: '探寶領主', originId: 'merchant' });
  const enemyCity = state.cities[0];
  assert.notEqual(enemyCity.factionId, 'player');

  // Cannot search enemy city
  assert.equal(searchCity(state, enemyCity.id).ok, false);

  // Claim city for player
  enemyCity.factionId = 'player';
  state.gold = 20;
  assert.equal(searchCity(state, enemyCity.id).ok, false);

  // Successful search sets monthly lock
  state.gold = 200;
  const s1 = searchCity(state, enemyCity.id);
  assert.equal(s1.ok, true);
  assert.equal(typeof s1.msg, 'string');
  assert.equal(enemyCity.lastSearchKey, `${state.year}-${state.month}`);
  if (s1.lootItem) {
    assert.ok(EQUIPMENT_ITEMS[s1.lootItem.id]);
    assert.ok(state.inventory.includes(s1.lootItem.id));
  }

  // Second search in same month is rejected
  const s2 = searchCity(state, enemyCity.id);
  assert.equal(s2.ok, false);

  // Advancing month allows searching again
  state.month += 1;
  state.gold = 200;
  const s3 = searchCity(state, enemyCity.id);
  assert.equal(s3.ok, true);
  assert.equal(enemyCity.lastSearchKey, `${state.year}-${state.month}`);

  // buyEquipment: invalid item & insufficient gold fail
  assert.equal(buyEquipment(state, 'fake_sword').ok, false);
  state.gold = 50;
  assert.equal(buyEquipment(state, 'iron_sword').ok, false);

  // buyEquipment: valid purchase deducts gold and pushes itemId to inventory
  state.gold = 500;
  const invBefore = state.inventory.length;
  const buyRes = buyEquipment(state, 'iron_sword');
  assert.equal(buyRes.ok, true);
  assert.equal(buyRes.item.id, 'iron_sword');
  assert.equal(state.gold, 500 - EQUIPMENT_ITEMS.iron_sword.cost);
  assert.equal(state.inventory.length, invBefore + 1);
  assert.equal(state.inventory[state.inventory.length - 1], 'iron_sword');

  // getKingdomRankings: returns 6 kingdoms sorted descending by exact power formula
  const rankings = getKingdomRankings(state);
  assert.equal(rankings.length, 6);
  const expectedFactions = new Set(['player', 'iron_lion', 'frostwolf', 'sunspire', 'emerald_vale', 'silver_eagle']);
  for (let i = 0; i < rankings.length; i++) {
    const r = rankings[i];
    assert.ok(expectedFactions.has(r.factionId));
    assert.equal(typeof r.name, 'string');
    assert.equal(typeof r.color, 'string');
    assert.equal(r.power, r.cities * 120 + r.troops * 2 + r.economy + r.generals * 45);
    if (i > 0) {
      assert.ok(rankings[i - 1].power >= r.power, 'Rankings must be sorted descending by power');
    }
  }
});

test('BattleEngine Commander Duel (triggerDuel) and Joint Grand Combo Skill (castComboSkill)', () => {
  const mkGen = (id, name, side, might = 85, troops = 25) => hydrateGeneral({
    id, name, portrait: side === 'player' ? 'protagonist' : 'lion', factionId: side,
    level: 8, rankIndex: 3, might, intellect: 75, leadership: 80, troopType: 'spearman', troops,
  });

  // Single player general: duel allowed, combo skill NOT allowed
  const singleEngine = new BattleEngine({
    playerGenerals: [mkGen('p1', '單將主角', 'player', 95, 20)],
    enemyGenerals: [mkGen('e1', '敵方先鋒', 'enemy', 55, 20)],
  });
  assert.equal(singleEngine.canTriggerDuel(), true);
  assert.equal(singleEngine.canCastComboSkill(), false);

  let sfxCalled = false;
  singleEngine.onSfx = (t) => { if (t === 'skill') sfxCalled = true; };
  const duelRes = singleEngine.triggerDuel();
  assert.equal(duelRes.ok, true);
  assert.ok(duelRes.winnerSide === 'player' || duelRes.winnerSide === 'enemy');
  assert.ok(duelRes.dmgDealt > 0);
  assert.equal(singleEngine.duelUsed, true);
  assert.equal(singleEngine.canTriggerDuel(), false);
  assert.equal(singleEngine.triggerDuel().ok, false);
  assert.equal(singleEngine.activeCutIn?.skillName, '武將單挑・一騎討！');
  assert.equal(sfxCalled, true);

  // Two player generals: combo skill requires lead MP >= 60
  const comboEngine = new BattleEngine({
    playerGenerals: [mkGen('cp1', '主角', 'player', 85, 20), mkGen('cp2', '副將', 'player', 80, 20)],
    enemyGenerals: [mkGen('ce1', '敵將', 'enemy', 70, 25)],
  });
  const lead = comboEngine.getLeadGeneral('player');
  lead.mp = 40;
  assert.equal(comboEngine.canCastComboSkill(), false);
  assert.equal(comboEngine.castComboSkill(), false);

  // Wound player lead and grant >= 60 MP to verify heal, AOE damage, morale boost, particles, and cut-in
  lead.mp = 80;
  lead.hp = Math.floor(lead.maxHp * 0.5);
  const hpBefore = lead.hp;
  const moraleBefore = comboEngine.getMorale().player;
  const enemyLead = comboEngine.getLeadGeneral('enemy');
  const enemyHpBefore = enemyLead.hp;

  assert.equal(comboEngine.canCastComboSkill(), true);
  assert.equal(comboEngine.castComboSkill(), true);
  assert.equal(comboEngine.comboUsed, true);
  assert.equal(comboEngine.canCastComboSkill(), false);
  assert.equal(lead.mp, 20);
  assert.ok(lead.hp > hpBefore, 'Combo skill should heal player units');
  assert.ok(enemyLead.hp < enemyHpBefore, 'Combo skill should damage enemies');
  assert.ok(comboEngine.getMorale().player >= Math.min(100, moraleBefore + 15));
  assert.ok(comboEngine.particles.length >= 50);
  assert.equal(comboEngine.activeCutIn?.skillName, '鐵血合擊・破軍天翔');
});

test('Achievements catalog (ACHIEVEMENTS) and checkAndUnlockAchievements awards and idempotency', () => {
  assert.equal(ACHIEVEMENTS.length, 10);
  const ids = new Set();
  for (const a of ACHIEVEMENTS) {
    assert.equal(typeof a.id, 'string');
    assert.ok(!ids.has(a.id), `Duplicate achievement id ${a.id}`);
    ids.add(a.id);
    assert.equal(typeof a.name, 'string');
    assert.equal(typeof a.icon, 'string');
    assert.equal(typeof a.desc, 'string');
    assert.ok(a.rewardGold > 0);
    assert.ok(a.rewardRenown > 0);
    assert.equal(typeof a.check, 'function');
  }

  // Null/empty state safety
  assert.deepEqual(checkAndUnlockAchievements(null), []);

  // Fresh state unlocks nothing initially
  const state = createNewGameState({ heroName: '成就勇者', originId: 'serf' });
  const initUnlocked = checkAndUnlockAchievements(state);
  assert.deepEqual(initUnlocked, []);
  assert.deepEqual(state.unlockedAchievements, []);

  // Trigger first_blood + armory_collector + diplomat
  state.battlesWon = 1;
  state.inventory.push('iron_sword');
  state.diplomacy.iron_lion.status = 'truce';
  const goldBefore = state.gold;
  const renownBefore = state.renown;

  const unlocked1 = checkAndUnlockAchievements(state);
  const unlocked1Ids = unlocked1.map((a) => a.id).sort();
  assert.deepEqual(unlocked1Ids, ['armory_collector', 'diplomat', 'first_blood']);
  const expectedGold = unlocked1.reduce((s, a) => s + a.rewardGold, 0);
  const expectedRenown = unlocked1.reduce((s, a) => s + a.rewardRenown, 0);
  assert.equal(state.gold, goldBefore + expectedGold);
  assert.equal(state.renown, renownBefore + expectedRenown);

  // Idempotency: re-running does not re-unlock or double-award
  const unlockedAgain = checkAndUnlockAchievements(state);
  assert.deepEqual(unlockedAgain, []);
  assert.equal(state.gold, goldBefore + expectedGold);

  // Trigger all remaining 7 achievements
  state.generalsRecruited = 3;
  const hero = state.generals.find((g) => g.isProtagonist);
  hero.maxTroops = 120;
  hero.rankIndex = 7;
  state.cities.forEach((c) => { c.factionId = 'player'; });
  state.victory = true;

  const unlocked2 = checkAndUnlockAchievements(state);
  assert.equal(unlocked2.length, 7);
  assert.equal(state.unlockedAchievements.length, 10);
  assert.deepEqual(checkAndUnlockAchievements(state), []);
});

test('BattleEngine dynamic weather (WEATHER_INFO, rain/wind/fog effects), bondBonuses, and minimap render smoke check', () => {
  // WEATHER_INFO catalog validation
  const expectedWeathers = ['clear', 'rain', 'fog', 'wind'];
  for (const w of expectedWeathers) {
    const info = WEATHER_INFO[w];
    assert.ok(info, `Missing WEATHER_INFO.${w}`);
    assert.equal(info.id, w);
    assert.equal(typeof info.name, 'string');
    assert.equal(typeof info.icon, 'string');
    assert.equal(typeof info.desc, 'string');
    assert.equal(typeof info.rangedMult, 'number');
    assert.equal(typeof info.cavSpeedMult, 'number');
  }
  assert.equal(WEATHER_INFO.clear.rangedMult, 1.0);
  assert.equal(WEATHER_INFO.clear.cavSpeedMult, 1.0);
  assert.equal(WEATHER_INFO.rain.rangedMult, 0.80);
  assert.equal(WEATHER_INFO.wind.rangedMult, 1.15);
  assert.equal(WEATHER_INFO.fog.cavSpeedMult, 0.88);

  const mkGen = (id, side, troopType, troops = 20) => hydrateGeneral({
    id, name: id, portrait: side === 'player' ? 'protagonist' : 'lion', factionId: side,
    level: 6, rankIndex: 2, might: 75, intellect: 70, leadership: 75, troopType, troops,
  });

  // Omitted weather picks a valid random weather
  const randEngine = new BattleEngine({
    playerGenerals: [mkGen('rp1', 'player', 'spearman', 15)],
    enemyGenerals: [mkGen('re1', 'enemy', 'spearman', 15)],
  });
  assert.ok(expectedWeathers.includes(randEngine.weather));
  assert.equal(randEngine.getWeatherInfo(), WEATHER_INFO[randEngine.weather]);

  // Rain vs Clear vs Wind ranged projectile damage multiplier (deterministic Math.random)
  const origRandom = Math.random;
  try {
    Math.random = () => 0.5;
    const measureRangedDmg = (weather) => {
      const eng = new BattleEngine({
        playerGenerals: [mkGen('ap1', 'player', 'longbowman', 20)],
        enemyGenerals: [mkGen('ae1', 'enemy', 'militia', 20)],
        weather,
        initialFormation: 'square',
      });
      const archer = eng.units.find((u) => u.side === 'player' && !u.isGeneral);
      const target = eng.units.find((u) => u.side === 'enemy' && !u.isGeneral);
      // Position archer within range of enemy target and ready to fire immediately
      archer.x = 400;
      archer.y = 300;
      archer.atkCooldown = 0;
      target.x = 520;
      target.y = 300;
      // Keep other units away from firing first
      for (const u of eng.units) {
        if (u !== archer) u.atkCooldown = 10;
      }
      eng.step(0.05);
      const arrow = eng.projectiles.find((p) => p.attacker?.side === 'player' && !p.isBoulder);
      assert.ok(arrow, `Expected archer to fire projectile in ${weather}`);
      return arrow.dmg;
    };

    const clearDmg = measureRangedDmg('clear');
    const rainDmg = measureRangedDmg('rain');
    const windDmg = measureRangedDmg('wind');
    assert.ok(rainDmg < clearDmg, `Rain ranged dmg (${rainDmg}) should be lower than clear (${clearDmg})`);
    assert.ok(windDmg > clearDmg, `Wind ranged dmg (${windDmg}) should be higher than clear (${clearDmg})`);
    assert.ok(Math.abs(rainDmg / clearDmg - 0.80) < 0.05, `Rain ratio expected ~0.80, got ${rainDmg / clearDmg}`);
    assert.ok(Math.abs(windDmg / clearDmg - 1.15) < 0.05, `Wind ratio expected ~1.15, got ${windDmg / clearDmg}`);

    // Fog reduces cavalry movement speed to 0.88x
    const measureCavMove = (weather) => {
      const eng = new BattleEngine({
        playerGenerals: [mkGen('cp1', 'player', 'light_cavalry', 15)],
        enemyGenerals: [mkGen('ce1', 'enemy', 'militia', 15)],
        weather,
        initialFormation: 'square',
      });
      const cav = eng.units.find((u) => u.side === 'player' && !u.isGeneral);
      const enemy = eng.units.find((u) => u.side === 'enemy' && !u.isGeneral);
      cav.x = 200;
      cav.y = 300;
      enemy.x = 700;
      enemy.y = 300;
      for (const u of eng.units) {
        if (u.side === 'enemy' && u !== enemy) { u.x = 750; u.y = 300; }
      }
      const startX = cav.x;
      eng.step(0.2);
      return cav.x - startX;
    };

    const clearCavDx = measureCavMove('clear');
    const fogCavDx = measureCavMove('fog');
    assert.ok(clearCavDx > 0 && fogCavDx > 0);
    assert.ok(Math.abs(fogCavDx / clearCavDx - 0.88) < 0.02, `Fog cav speed ratio expected 0.88, got ${fogCavDx / clearCavDx}`);
  } finally {
    Math.random = origRandom;
  }

  // bondBonuses applies hpMult, atkMult, rangedMult, cavSpeedMult, startMpBonus ONLY to player side
  const basePlayerGen = mkGen('bp1', 'player', 'longbowman', 20);
  const baseEnemyGen = mkGen('be1', 'enemy', 'longbowman', 20);
  const noBondEngine = new BattleEngine({
    playerGenerals: [{ ...basePlayerGen }],
    enemyGenerals: [{ ...baseEnemyGen }],
    weather: 'clear',
  });
  const withBondEngine = new BattleEngine({
    playerGenerals: [{ ...basePlayerGen }],
    enemyGenerals: [{ ...baseEnemyGen }],
    weather: 'clear',
    bondBonuses: { atkMult: 1.2, hpMult: 1.15, rangedMult: 1.16, cavSpeedMult: 1.15, startMpBonus: 25 },
  });

  const basePGenUnit = noBondEngine.getLeadGeneral('player');
  const bondPGenUnit = withBondEngine.getLeadGeneral('player');
  assert.equal(bondPGenUnit.maxHp, Math.round(basePGenUnit.maxHp * 1.15));
  assert.ok(Math.abs(bondPGenUnit.atk - basePGenUnit.atk * 1.2) < 1e-6);
  assert.equal(bondPGenUnit.mp, Math.min(basePGenUnit.maxMp, basePGenUnit.mp + 25));

  const basePSoldier = noBondEngine.units.find((u) => u.side === 'player' && !u.isGeneral);
  const bondPSoldier = withBondEngine.units.find((u) => u.side === 'player' && !u.isGeneral);
  assert.ok(Math.abs(bondPSoldier.maxHp - basePSoldier.maxHp * 1.15) < 1e-6);
  assert.ok(Math.abs(bondPSoldier.atk - basePSoldier.atk * 1.2 * 1.16) < 1e-6);

  // Enemy general is unaffected by player bondBonuses
  const baseEGenUnit = noBondEngine.getLeadGeneral('enemy');
  const bondEGenUnit = withBondEngine.getLeadGeneral('enemy');
  assert.equal(bondEGenUnit.maxHp, baseEGenUnit.maxHp);
  assert.equal(bondEGenUnit.atk, baseEGenUnit.atk);
  assert.equal(bondEGenUnit.mp, baseEGenUnit.mp);

  // Minimap & weather VFX render smoke check across all 4 weathers
  const createMockCtx = () => {
    const calls = { fillRect: 0, strokeRect: 0, fillText: [], strokeStyles: [], fillStyles: [] };
    const grad = { addColorStop() {} };
    const ctx = {
      _fillStyle: '',
      _strokeStyle: '',
      set fillStyle(v) { this._fillStyle = v; if (typeof v === 'string') calls.fillStyles.push(v); },
      get fillStyle() { return this._fillStyle; },
      set strokeStyle(v) { this._strokeStyle = v; if (typeof v === 'string') calls.strokeStyles.push(v); },
      get strokeStyle() { return this._strokeStyle; },
      lineWidth: 1,
      globalAlpha: 1,
      font: '',
      textAlign: '',
      textBaseline: '',
      save() {},
      restore() {},
      translate() {},
      scale() {},
      rotate() {},
      fillRect() { calls.fillRect += 1; },
      strokeRect() { calls.strokeRect += 1; },
      clearRect() {},
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {},
      quadraticCurveTo() {},
      arc() {},
      ellipse() {},
      fill() {},
      stroke() {},
      setLineDash() {},
      createLinearGradient() { return grad; },
      createRadialGradient() { return grad; },
      fillText(text) { calls.fillText.push(String(text)); },
      strokeText() {},
      _calls: calls,
    };
    return ctx;
  };

  for (const w of expectedWeathers) {
    const eng = new BattleEngine({
      playerGenerals: [mkGen('mp1', 'player', 'spearman', 15)],
      enemyGenerals: [mkGen('me1', 'enemy', 'militia', 15)],
      weather: w,
    });
    eng.step(0.1);
    const ctx = createMockCtx();
    eng.render(ctx);
    assert.ok(ctx._calls.fillRect > 10, `render(${w}) should draw rectangles`);
    assert.ok(ctx._calls.strokeStyles.includes('#c8a45c'), `render(${w}) should draw parchment minimap frame`);
    assert.ok(ctx._calls.fillStyles.includes('#ffd859'), `render(${w}) should draw general gold markers on minimap`);
    assert.ok(
      ctx._calls.fillText.some((t) => t.includes(WEATHER_INFO[w].name)),
      `render(${w}) should draw weather badge with "${WEATHER_INFO[w].name}"`,
    );
  }
});

test('Overworld tax rates (setTaxRate), city governors (assignGovernor/unassignGovernor), monthly bonuses, and border raid alert', () => {
  const mkState = () => {
    const s = createNewGameState({ heroName: '帝國總管', originId: 'merchant' });
    s.cities[0].factionId = 'player';
    s.cities[0].economy = 100;
    s.cities[0].population = 10000;
    s.cities[0].manpower = 100;
    s.cities[0].defense = 60;
    s.gold = 500;
    s.renown = 20;
    return s;
  };

  // Default state & setTaxRate validation
  const sLow = mkState();
  const sNorm = mkState();
  const sHeavy = mkState();
  assert.equal(sNorm.taxRate, 'normal');
  assert.equal(sNorm.pendingDefense, null);
  assert.equal(setTaxRate(sNorm, 'extortion').ok, false);
  assert.equal(sNorm.taxRate, 'normal');

  assert.equal(setTaxRate(sLow, 'low').ok, true);
  assert.equal(sLow.taxRate, 'low');
  assert.equal(setTaxRate(sHeavy, 'heavy').ok, true);
  assert.equal(sHeavy.taxRate, 'heavy');

  // Compare monthly settlement across low / normal / heavy tax rates
  const baseCityTax = Math.floor(100 * 2.6 + 10000 * 0.008); // 340
  const basePopGain = Math.floor(100 * 2.5); // 250
  runMonthlySettlement(sLow);
  runMonthlySettlement(sNorm);
  runMonthlySettlement(sHeavy);

  // Upkeep for 5 hero troops is floor(5 * 0.8) = 4, base stipend = 45
  assert.equal(sNorm.gold, 500 + (45 + baseCityTax - 4));
  assert.equal(sLow.gold, 500 + (45 + Math.floor(baseCityTax * 0.75) - 4));
  assert.equal(sHeavy.gold, 500 + (45 + Math.floor(baseCityTax * 1.35) - 4));

  assert.equal(sLow.renown, 26); // +6
  assert.equal(sNorm.renown, 20);
  assert.equal(sHeavy.renown, 15); // -5

  assert.equal(sNorm.cities[0].population, 10000 + basePopGain);
  assert.equal(sLow.cities[0].population, 10000 + Math.floor(basePopGain * 1.3));

  // Heavy tax clamps renown >= 0
  sHeavy.renown = 2;
  runMonthlySettlement(sHeavy);
  assert.equal(sHeavy.renown, 0);

  // City Governor assignment & unassignment
  const sGov = mkState();
  const sNoGov = mkState();
  const hero = sGov.generals.find((g) => g.isProtagonist);
  const enemyCity = sGov.cities.find((c) => c.factionId !== 'player');
  const playerCity = sGov.cities[0];

  // Hire two companions in sGov
  sGov.gold = 800;
  const h1 = hireCompanion(sGov, sGov.tavernPool[0].id);
  const h2 = hireCompanion(sGov, sGov.tavernPool[0].id);
  assert.equal(h1.ok, true);
  assert.equal(h2.ok, true);
  const comp1 = h1.general;
  const comp2 = h2.general;

  // Protagonist cannot be governor; enemy city cannot receive governor; unknown general fails
  assert.equal(assignGovernor(sGov, hero.id, playerCity.id).ok, false);
  assert.equal(assignGovernor(sGov, comp1.id, enemyCity.id).ok, false);
  assert.equal(assignGovernor(sGov, 'nonexistent_gen', playerCity.id).ok, false);

  // Assign comp1 as governor: sets cityId and removes from playerArmy.generalIds
  assert.ok(sGov.playerArmy.generalIds.includes(comp1.id));
  const assign1 = assignGovernor(sGov, comp1.id, playerCity.id);
  assert.equal(assign1.ok, true);
  assert.equal(comp1.cityId, playerCity.id);
  assert.equal(sGov.playerArmy.generalIds.includes(comp1.id), false);

  // Assigning comp2 to same city relieves comp1
  const assign2 = assignGovernor(sGov, comp2.id, playerCity.id);
  assert.equal(assign2.ok, true);
  assert.equal(comp2.cityId, playerCity.id);
  assert.equal(comp1.cityId, null);

  // Unassign comp2 clears cityId; second unassign fails
  const unassignRes = unassignGovernor(sGov, comp2.id);
  assert.equal(unassignRes.ok, true);
  assert.equal(comp2.cityId, null);
  assert.equal(unassignGovernor(sGov, comp2.id).ok, false);

  // Governor monthly tax & manpower bonus verification
  assert.equal(assignGovernor(sGov, comp1.id, playerCity.id).ok, true);
  sGov.gold = 500;
  sNoGov.gold = 500;
  // Equalize upkeep by setting comp1 & comp2 troops to 0 for exact tax delta comparison
  comp1.troops = 0;
  comp2.troops = 0;
  const expectedTaxBonus = Math.floor(comp1.intellect * 0.6);
  const expectedManpowerBonus = Math.floor(comp1.leadership * 0.25);
  const manpowerBefore = playerCity.manpower;
  const noGovManpowerBefore = sNoGov.cities[0].manpower;

  runMonthlySettlement(sGov);
  runMonthlySettlement(sNoGov);

  assert.equal(sGov.gold - sNoGov.gold, expectedTaxBonus);
  assert.equal(
    (playerCity.manpower - manpowerBefore) - (sNoGov.cities[0].manpower - noGovManpowerBefore),
    expectedManpowerBonus,
  );

  // Dynamic Enemy Border Raid Alert (deterministic Math.random < 0.18)
  const origRandom = Math.random;
  try {
    Math.random = () => 0.05;
    const sRaid = mkState();
    const neighborId = sRaid.cities[0].neighbors[0];
    const secondCity = sRaid.cities.find((c) => c.id === neighborId);
    secondCity.factionId = 'player';
    secondCity.defense = 50;
    secondCity.economy = 60;
    sRaid.pendingEvent = null;
    sRaid.pendingBattle = null;

    // Ungoverned border raid reduces defense by 8, economy by 5, sets pendingDefense and logs 【邊境急報】
    runMonthlySettlement(sRaid);
    assert.ok(sRaid.pendingDefense, 'Expected pendingDefense to be set on ungoverned border raid');
    const raidedCity = sRaid.cities.find((c) => c.id === sRaid.pendingDefense.cityId);
    assert.ok(raidedCity.defense <= 52);
    assert.ok(sRaid.logs.some((l) => l.text.includes('【邊境急報】') && l.text.includes('未派總督駐守，遭敵軍劫掠！')));

    // Governed border raid is repelled: +15 renown, +80 XP to governor, pendingDefense cleared
    sRaid.gold = 500;
    const hGov = hireCompanion(sRaid, sRaid.tavernPool[0].id);
    assert.equal(hGov.ok, true);
    const gov = hGov.general;
    assert.equal(assignGovernor(sRaid, gov.id, raidedCity.id).ok, true);
    const renownBefore = sRaid.renown;
    const xpBefore = gov.xp;
    const levelBefore = gov.level;
    runMonthlySettlement(sRaid);
    assert.equal(sRaid.pendingDefense, null);
    assert.equal(sRaid.renown, renownBefore + 15);
    assert.ok(gov.xp > xpBefore || gov.level > levelBefore, 'Governor should gain +80 XP when repelling raid');
    assert.ok(sRaid.logs.some((l) => l.text.includes('【邊境捷報】')));
  } finally {
    Math.random = origRandom;
  }
});

test('General bonds catalog (BONDS), getActiveBonds, and calcBondBonuses stacking', () => {
  assert.equal(BONDS.length, 6);
  const expectedIds = [
    'grassroots_brothers',
    'twin_champions',
    'iron_cavalry',
    'emerald_volley',
    'captured_legends',
    'imperial_council',
  ];
  assert.deepEqual(BONDS.map((b) => b.id), expectedIds);
  for (const b of BONDS) {
    assert.equal(typeof b.name, 'string');
    assert.equal(typeof b.icon, 'string');
    assert.equal(typeof b.desc, 'string');
    assert.equal(typeof b.bonusText, 'string');
    assert.equal(typeof b.check, 'function');
    assert.equal(typeof b.bonus, 'object');
  }

  // Null / empty safety
  assert.deepEqual(getActiveBonds(null), []);
  assert.deepEqual(getActiveBonds([]), []);
  assert.deepEqual(calcBondBonuses(null), {
    atkMult: 1.0,
    hpMult: 1.0,
    rangedMult: 1.0,
    cavSpeedMult: 1.0,
    startMpBonus: 0,
  });

  // 1. grassroots_brothers: player_hero + comp_boris
  const g1 = [
    { id: 'player_hero', isProtagonist: true, level: 2, rankIndex: 0, troopType: 'militia' },
    { id: 'comp_boris', level: 2, rankIndex: 0, troopType: 'spearman' },
  ];
  assert.deepEqual(getActiveBonds(g1).map((b) => b.id), ['grassroots_brothers']);
  assert.deepEqual(calcBondBonuses(g1), {
    atkMult: 1.0, hpMult: 1.15, rangedMult: 1.0, cavSpeedMult: 1.0, startMpBonus: 0,
  });

  // 2. twin_champions: >= 2 generals with level >= 8
  const g2 = [
    { id: 'player_hero', level: 8, rankIndex: 2, troopType: 'spearman' },
    { id: 'comp_elena', level: 9, rankIndex: 2, troopType: 'shield_infantry' },
  ];
  assert.deepEqual(getActiveBonds(g2).map((b) => b.id), ['twin_champions']);
  assert.equal(calcBondBonuses(g2).atkMult, 1.10);

  // 3. iron_cavalry: >= 2 cavalry generals
  const g3 = [
    { id: 'player_hero', level: 4, rankIndex: 1, troopType: 'light_cavalry' },
    { id: 'comp_roland', level: 4, rankIndex: 1, troopType: 'templar_knight' },
  ];
  assert.deepEqual(getActiveBonds(g3).map((b) => b.id), ['iron_cavalry']);
  assert.equal(calcBondBonuses(g3).cavSpeedMult, 1.15);
  assert.equal(calcBondBonuses(g3).atkMult, 1.08);

  // 4. emerald_volley: >= 2 ranged generals
  const g4 = [
    { id: 'player_hero', level: 4, rankIndex: 1, troopType: 'longbowman' },
    { id: 'comp_lyra', level: 4, rankIndex: 1, troopType: 'crossbowman' },
  ];
  assert.deepEqual(getActiveBonds(g4).map((b) => b.id), ['emerald_volley']);
  assert.equal(calcBondBonuses(g4).rangedMult, 1.16);

  // 5. captured_legends: >= 2 non-protagonist generals with id starting with 'gen_'
  const g5 = [
    { id: 'gen_lion_king', level: 5, rankIndex: 3, troopType: 'spearman' },
    { id: 'gen_wolf_jarl', level: 5, rankIndex: 3, troopType: 'shield_infantry' },
  ];
  assert.deepEqual(getActiveBonds(g5).map((b) => b.id), ['captured_legends']);
  assert.equal(calcBondBonuses(g5).atkMult, 1.12);
  assert.equal(calcBondBonuses(g5).startMpBonus, 15);

  // 6. imperial_council + multi-bond stacking (twin_champions + captured_legends + imperial_council)
  const gStack = [
    { id: 'player_hero', isProtagonist: true, level: 12, rankIndex: 5, troopType: 'spearman' },
    { id: 'gen_lion_king', level: 10, rankIndex: 4, troopType: 'templar_knight' },
    { id: 'gen_wolf_jarl', level: 9, rankIndex: 4, troopType: 'light_cavalry' },
  ];
  const stackedIds = getActiveBonds(gStack).map((b) => b.id);
  assert.deepEqual(stackedIds, ['twin_champions', 'iron_cavalry', 'captured_legends', 'imperial_council']);
  const stacked = calcBondBonuses(gStack);
  assert.ok(Math.abs(stacked.atkMult - (1.10 * 1.08 * 1.12 * 1.12)) < 1e-9);
  assert.ok(Math.abs(stacked.hpMult - 1.10) < 1e-9);
  assert.ok(Math.abs(stacked.cavSpeedMult - 1.15) < 1e-9);
  assert.equal(stacked.rangedMult, 1.0);
  assert.equal(stacked.startMpBonus, 40); // 15 + 25
});

test('audioEngine procedural BGM API (startBgm, stopBgm, toggleBgm, isBgmEnabled) is safe in headless Node', () => {
  assert.equal(typeof audioEngine.startBgm, 'function');
  assert.equal(typeof audioEngine.stopBgm, 'function');
  assert.equal(typeof audioEngine.toggleBgm, 'function');
  assert.equal(typeof audioEngine.isBgmEnabled, 'function');

  const origEnabled = audioEngine.isBgmEnabled();
  const origMuted = audioEngine.isMuted();
  try {
    assert.equal(audioEngine.isBgmEnabled(), true);

    // Headless startBgm should not throw or leave an active interval timer
    assert.doesNotThrow(() => audioEngine.startBgm('overworld'));
    assert.equal(audioEngine.bgmMode, 'overworld');
    assert.equal(audioEngine._bgmTimer, null);

    assert.doesNotThrow(() => audioEngine.startBgm('battle'));
    assert.equal(audioEngine.bgmMode, 'battle');
    assert.equal(audioEngine._bgmTimer, null);

    // toggleBgm flips enabled state cleanly
    assert.equal(audioEngine.toggleBgm(), false);
    assert.equal(audioEngine.isBgmEnabled(), false);
    assert.equal(audioEngine.toggleBgm(), true);
    assert.equal(audioEngine.isBgmEnabled(), true);

    // setMuted / toggleMute remain safe while bgmMode is active
    assert.doesNotThrow(() => audioEngine.setMuted(true));
    assert.equal(audioEngine.isMuted(), true);
    assert.doesNotThrow(() => audioEngine.toggleMute());
    assert.equal(audioEngine.isMuted(), false);

    // stopBgm resets bgmMode and leaves no timer
    assert.doesNotThrow(() => audioEngine.stopBgm());
    assert.equal(audioEngine.bgmMode, null);
    assert.equal(audioEngine._bgmTimer, null);
  } finally {
    audioEngine.stopBgm();
    if (audioEngine.isBgmEnabled() !== origEnabled) audioEngine.toggleBgm();
    audioEngine.setMuted(origMuted);
  }
});

test('v1.5 SCENARIOS (valoria_1184, rebel_spark, iron_crusade), upgradeCityTier (1->2->3 cap), and estimateBattleOdds', () => {
  // 1. Scenarios catalog & lookup
  assert.equal(SCENARIOS.length, 3);
  assert.deepEqual(SCENARIOS.map((s) => s.id), ['valoria_1184', 'rebel_spark', 'iron_crusade']);
  assert.equal(getScenarioById('rebel_spark').year, 1186);
  assert.equal(getScenarioById('iron_crusade').year, 1190);
  assert.equal(getScenarioById('unknown_scenario').id, 'valoria_1184');

  // valoria_1184: classic peasant start + city.tier initialization
  const s1184 = createNewGameState({ heroName: '小卒', originId: 'serf', scenarioId: 'valoria_1184' });
  assert.equal(s1184.scenarioId, 'valoria_1184');
  assert.equal(s1184.year, 1184);
  assert.equal(s1184.cities.filter((c) => c.factionId === 'player').length, 0);
  const hero1184 = s1184.generals.find((g) => g.isProtagonist);
  assert.equal(hero1184.level, 1);
  assert.equal(hero1184.troops, 5);
  for (const c of s1184.cities) {
    assert.equal(c.tier, c.isCapital ? 2 : 1);
  }

  // rebel_spark: 1186 lord start with oldbridge, Lv5 rank 2 hero, comp_boris recruited
  const sRebel = createNewGameState({ heroName: '義軍領主', originId: 'serf', scenarioId: 'rebel_spark' });
  assert.equal(sRebel.scenarioId, 'rebel_spark');
  assert.equal(sRebel.year, 1186);
  assert.equal(sRebel.stage, 3);
  const rebelCities = sRebel.cities.filter((c) => c.factionId === 'player').map((c) => c.id);
  assert.deepEqual(rebelCities, ['oldbridge']);
  const heroRebel = sRebel.generals.find((g) => g.isProtagonist);
  assert.equal(heroRebel.level, 5);
  assert.equal(heroRebel.rankIndex, 2);
  assert.equal(heroRebel.troopType, 'spearman');
  assert.equal(heroRebel.troops, 30);
  assert.ok(sRebel.playerArmy.generalIds.includes('comp_boris'));
  assert.equal(sRebel.tavernPool.some((c) => c.id === 'comp_boris'), false);
  assert.equal(sRebel.gold, s1184.gold + 350);
  assert.equal(sRebel.renown, s1184.renown + 120);
  assert.equal(sRebel.generals.some((g) => g.factionId !== 'player' && g.cityId === 'oldbridge'), false);

  // iron_crusade: 1190 endgame with oldbridge + redcliff, Lv10 hero, 2 companions, and AI +2 level / +15 troops
  const sCrusade = createNewGameState({ heroName: '鐵血霸主', originId: 'serf', scenarioId: 'iron_crusade' });
  assert.equal(sCrusade.scenarioId, 'iron_crusade');
  assert.equal(sCrusade.year, 1190);
  const crusadeCities = sCrusade.cities.filter((c) => c.factionId === 'player').map((c) => c.id).sort();
  assert.deepEqual(crusadeCities, ['oldbridge', 'redcliff']);
  const heroCrusade = sCrusade.generals.find((g) => g.isProtagonist);
  assert.equal(heroCrusade.level, 10);
  assert.equal(heroCrusade.rankIndex, 3);
  assert.equal(heroCrusade.troopType, 'heavy_swordsman');
  assert.equal(heroCrusade.troops, 55);
  assert.ok(sCrusade.playerArmy.generalIds.includes('comp_boris'));
  assert.ok(sCrusade.playerArmy.generalIds.includes('comp_lyra'));
  const baseEnemy = s1184.generals.find((g) => g.factionId === 'iron_lion');
  const buffedEnemy = sCrusade.generals.find((g) => g.id === baseEnemy.id);
  assert.equal(buffedEnemy.level, baseEnemy.level + 2);
  assert.ok(buffedEnemy.troops >= baseEnemy.troops + 15 || buffedEnemy.troops === buffedEnemy.maxTroops);

  // 2. upgradeCityTier: tier 1 -> 2 -> 3 and max cap
  const targetCity = sRebel.cities.find((c) => c.id === 'oldbridge');
  const enemyCity = sRebel.cities.find((c) => c.factionId !== 'player');
  assert.equal(targetCity.tier, 1);

  // Reject enemy city and insufficient gold
  assert.equal(upgradeCityTier(sRebel, enemyCity.id).ok, false);
  sRebel.gold = 200;
  assert.equal(upgradeCityTier(sRebel, targetCity.id).ok, false);
  assert.equal(targetCity.tier, 1);

  // Tier 1 -> 2 (300g, +12 econ, +12 def, +80 mp)
  sRebel.gold = 1000;
  targetCity.economy = 50;
  targetCity.defense = 40;
  targetCity.manpower = 100;
  const up2 = upgradeCityTier(sRebel, targetCity.id);
  assert.equal(up2.ok, true);
  assert.equal(up2.tier, 2);
  assert.equal(targetCity.tier, 2);
  assert.equal(sRebel.gold, 700);
  assert.equal(targetCity.economy, 62);
  assert.equal(targetCity.defense, 52);
  assert.equal(targetCity.manpower, 180);

  // Tier 2 -> 3 (600g, +18 econ, +15 def, +140 mp)
  const up3 = upgradeCityTier(sRebel, targetCity.id);
  assert.equal(up3.ok, true);
  assert.equal(up3.tier, 3);
  assert.equal(targetCity.tier, 3);
  assert.equal(sRebel.gold, 100);
  assert.equal(targetCity.economy, 80);
  assert.equal(targetCity.defense, 67);
  assert.equal(targetCity.manpower, 320);

  // Tier 3 max cap rejected even with ample gold
  sRebel.gold = 5000;
  const upMax = upgradeCityTier(sRebel, targetCity.id);
  assert.equal(upMax.ok, false);
  assert.equal(upMax.tier, 3);
  assert.equal(sRebel.gold, 5000);

  // 3. estimateBattleOdds across all 4 labels + zero-enemy edge case
  const strong = [{ level: 10, might: 90, troops: 80 }]; // 120 + 54 + 360 = 534
  const medium = [{ level: 8, might: 80, troops: 50 }];  // 96 + 48 + 225 = 369
  const slightlyWeaker = [{ level: 8, might: 70, troops: 42 }]; // 96 + 42 + 189 = 327
  const weak = [{ level: 2, might: 50, troops: 15 }];    // 24 + 30 + 67.5 = 121.5

  const highOdds = estimateBattleOdds(strong, weak);
  assert.equal(highOdds.playerPower, 534);
  assert.equal(highOdds.enemyPower, 122);
  assert.ok(highOdds.ratio >= 1.35);
  assert.equal(highOdds.label, '勝算極高');

  const slightOdds = estimateBattleOdds(medium, slightlyWeaker);
  assert.ok(slightOdds.ratio >= 1.05 && slightOdds.ratio < 1.35);
  assert.equal(slightOdds.label, '略有優勢');

  const evenOdds = estimateBattleOdds(medium, medium);
  assert.equal(evenOdds.ratio, 1);
  assert.equal(evenOdds.label, '勢均力敵');

  const lowOdds = estimateBattleOdds(weak, strong);
  assert.ok(lowOdds.ratio < 0.8);
  assert.equal(lowOdds.label, '敵強我弱');

  const noEnemyOdds = estimateBattleOdds(strong, []);
  assert.equal(noEnemyOdds.enemyPower, 0);
  assert.equal(noEnemyOdds.ratio, 99);
  assert.equal(noEnemyOdds.label, '勝算極高');
});

test('BattleEngine setAutoSkill(true) auto-casts ready/combo skills and snipe_general targets enemy commander with +10% speed', () => {
  const mkGen = (id, name, side, troopType, level = 8, troops = 20) => hydrateGeneral({
    id, name, portrait: side === 'player' ? 'protagonist' : 'lion', factionId: side,
    level, rankIndex: 3, might: 82, intellect: 75, leadership: 80, troopType, troops,
  });

  // 1. Auto-Skill AI: casts highest-cost ready skill for single general
  const singleEngine = new BattleEngine({
    playerGenerals: [mkGen('as_p1', '自動施法主角', 'player', 'spearman', 12, 20)],
    enemyGenerals: [mkGen('as_e1', '敵將', 'enemy', 'militia', 6, 20)],
    weather: 'clear',
  });
  assert.equal(singleEngine.isAutoSkill(), false);
  singleEngine.setAutoSkill(true);
  assert.equal(singleEngine.isAutoSkill(), true);

  const lead = singleEngine.getLeadGeneral('player');
  lead.mp = lead.maxMp;
  const mpBefore = lead.mp;
  singleEngine.step(0.05);
  assert.ok(lead.mp < mpBefore, 'Auto-skill should spend MP to cast a ready skill');
  assert.ok(singleEngine.activeCutIn, 'Auto-skill cast should trigger skill cut-in');

  // Turning off auto-skill stops automatic casting
  singleEngine.setAutoSkill(false);
  assert.equal(singleEngine.isAutoSkill(), false);

  // 2. Auto-Skill AI: prioritizes combo skill when canCastComboSkill() is true
  const comboEngine = new BattleEngine({
    playerGenerals: [
      mkGen('ac_p1', '合擊主將', 'player', 'spearman', 8, 20),
      mkGen('ac_p2', '合擊副將', 'player', 'shield_infantry', 8, 20),
    ],
    enemyGenerals: [mkGen('ac_e1', '敵方統帥', 'enemy', 'militia', 8, 25)],
    weather: 'clear',
  });
  comboEngine.getLeadGeneral('player').mp = 80;
  comboEngine.setAutoSkill(true);
  assert.equal(comboEngine.canCastComboSkill(), true);
  comboEngine.step(0.05);
  assert.equal(comboEngine.comboUsed, true);
  assert.equal(comboEngine.activeCutIn?.skillName, '鐵血合擊・破軍天翔');

  // 3. snipe_general order: prioritizes enemy lead general over closer soldiers & applies +10% speed burst
  const setupSnipeScenario = (order) => {
    const eng = new BattleEngine({
      playerGenerals: [mkGen('sn_p1', '斬首主將', 'player', 'light_cavalry', 8, 10)],
      enemyGenerals: [mkGen('sn_e1', '敵軍主帥', 'enemy', 'militia', 8, 10)],
      weather: 'clear',
      initialFormation: 'square',
    });
    eng.setOrder(order);
    const pGen = eng.getLeadGeneral('player');
    const pCav = eng.units.find((u) => u.side === 'player' && !u.isGeneral && u.category === 'cavalry');
    const eLead = eng.getLeadGeneral('enemy');
    assert.ok(pGen && pCav && eLead);

    // Put player general & cavalry at left-center; put enemy soldiers ABOVE (y=260, closer)
    // and enemy lead general BELOW-RIGHT (y=460, farther) to verify target prioritization
    pGen.x = 260;
    pGen.y = 350;
    pCav.x = 260;
    pCav.y = 360;
    eLead.x = 680;
    eLead.y = 460;
    for (const u of eng.units) {
      if (u.side === 'enemy' && u !== eLead) {
        u.x = 340;
        u.y = 260;
      }
    }
    return { eng, pGen, pCav, eLead };
  };

  // Validate setOrder accepts snipe_general and ignores invalid orders
  const snipeRun = setupSnipeScenario('snipe_general');
  assert.equal(snipeRun.eng.playerOrder, 'snipe_general');
  assert.equal(snipeRun.eng.playerGeneralOrder, 'attack');
  snipeRun.eng.setOrder('invalid_order');
  assert.equal(snipeRun.eng.playerOrder, 'snipe_general');

  const pGenStartY = snipeRun.pGen.y;
  const pCavStartY = snipeRun.pCav.y;
  snipeRun.eng.step(0.2);
  // Both player general and cavalry should move DOWN (increasing y) toward enemy lead at y=460
  // instead of UP toward the closer enemy soldiers at y=260
  assert.ok(snipeRun.pGen.y > pGenStartY, 'Player general under snipe_general should move toward enemy commander');
  assert.ok(snipeRun.pCav.y > pCavStartY, 'Player cavalry under snipe_general should move toward enemy commander');

  // Compare straight-line movement speed under snipe_general vs charge (+10% speed burst)
  const measureStraightMove = (order) => {
    const eng = new BattleEngine({
      playerGenerals: [mkGen('sp_p1', '衝鋒主將', 'player', 'light_cavalry', 8, 10)],
      enemyGenerals: [mkGen('sp_e1', '敵帥', 'enemy', 'militia', 8, 10)],
      weather: 'clear',
      initialFormation: 'square',
    });
    eng.setOrder(order);
    const pCav = eng.units.find((u) => u.side === 'player' && !u.isGeneral && u.category === 'cavalry');
    const eLead = eng.getLeadGeneral('enemy');
    pCav.x = 200;
    pCav.y = 350;
    eLead.x = 750;
    eLead.y = 350;
    for (const u of eng.units) {
      if (u.side === 'enemy' && u !== eLead) {
        u.x = 750;
        u.y = 350;
      }
    }
    const startX = pCav.x;
    eng.step(0.2);
    return pCav.x - startX;
  };

  const chargeDx = measureStraightMove('charge');
  const snipeDx = measureStraightMove('snipe_general');
  assert.ok(chargeDx > 0 && snipeDx > chargeDx);
  assert.ok(Math.abs(snipeDx / chargeDx - 1.1) < 0.02, `Expected ~1.10x snipe speed ratio, got ${snipeDx / chargeDx}`);
});

test('v1.6 Trade Guild system (TRADE_GOODS, getCityGoodsPrices arbitrage, buy/sell, cargo capacity)', () => {
  const goods = Object.values(TRADE_GOODS);
  assert.equal(goods.length, 6);
  const expectedIds = ['grain', 'iron', 'spices', 'timber', 'wool', 'wine'];
  for (const id of expectedIds) {
    const g = TRADE_GOODS[id];
    assert.ok(g, `Missing trade good ${id}`);
    assert.equal(g.id, id);
    assert.equal(typeof g.name, 'string');
    assert.ok(g.name.length > 0);
    assert.equal(typeof g.icon, 'string');
    assert.ok(g.basePrice > 0);
    assert.equal(typeof g.cheapBiome, 'string');
    assert.equal(typeof g.expensiveBiome, 'string');
    assert.notEqual(g.cheapBiome, g.expensiveBiome);
    assert.equal(typeof g.desc, 'string');
  }

  // Invalid good id returns 0
  assert.equal(getCityGoodPrice('nonexistent_good', { biome: 'plains', economy: 70 }), 0);

  const state = createNewGameState({ heroName: '商會領主', originId: 'merchant' });
  assert.deepEqual(state.cargo, {});
  assert.equal(getCargoCount(state), 0);
  const initialOwned = state.cities.filter((c) => c.factionId === 'player').length;
  assert.equal(getMaxCargo(state), 20 + initialOwned * 5);

  // Capturing cities increases max cargo by +5 per city
  state.cities[0].factionId = 'player';
  state.cities[1].factionId = 'player';
  const ownedAfter = state.cities.filter((c) => c.factionId === 'player').length;
  assert.equal(getMaxCargo(state), 20 + ownedAfter * 5);

  // Regional arbitrage check for every commodity across matching biome cities
  for (const g of goods) {
    const cheapCity = state.cities.find((c) => c.biome === g.cheapBiome);
    const expensiveCity = state.cities.find((c) => c.biome === g.expensiveBiome);
    const neutralCity = state.cities.find((c) => c.biome !== g.cheapBiome && c.biome !== g.expensiveBiome);
    assert.ok(cheapCity && expensiveCity && neutralCity);

    const cheapList = getCityGoodsPrices(cheapCity);
    const expList = getCityGoodsPrices(expensiveCity);
    const neutList = getCityGoodsPrices(neutralCity);
    assert.equal(cheapList.length, 6);

    const cheapEntry = cheapList.find((x) => x.id === g.id);
    const expEntry = expList.find((x) => x.id === g.id);
    const neutEntry = neutList.find((x) => x.id === g.id);

    assert.equal(cheapEntry.tag, '特產低價');
    assert.equal(expEntry.tag, '稀缺高價');
    assert.equal(neutEntry.tag, '平價');
    assert.ok(
      expEntry.price > neutEntry.price && neutEntry.price > cheapEntry.price,
      `Expected arbitrage ordering for ${g.id}: cheap=${cheapEntry.price} < neutral=${neutEntry.price} < exp=${expEntry.price}`
    );
  }

  // Buy low in plains (grain cheapBiome) and sell high in snow (grain expensiveBiome)
  const plainsCity = state.cities.find((c) => c.biome === 'plains');
  const snowCity = state.cities.find((c) => c.biome === 'snow');
  state.gold = 1000;

  // Invalid inputs fail cleanly
  assert.equal(buyTradeGood(state, 'bad_city', 'grain', 1).ok, false);
  assert.equal(buyTradeGood(state, plainsCity.id, 'bad_good', 1).ok, false);
  assert.equal(buyTradeGood(state, plainsCity.id, 'grain', 0).ok, false);
  assert.equal(sellTradeGood(state, snowCity.id, 'grain', 1).ok, false);

  // Exceeding cargo capacity fails cleanly
  const maxCap = getMaxCargo(state);
  assert.equal(buyTradeGood(state, plainsCity.id, 'grain', maxCap + 1).ok, false);

  // Insufficient gold fails cleanly
  state.gold = 5;
  assert.equal(buyTradeGood(state, plainsCity.id, 'grain', 2).ok, false);

  // Valid purchase and profitable cross-biome sale
  state.gold = 1000;
  const buyRes = buyTradeGood(state, plainsCity.id, 'grain', 5);
  assert.equal(buyRes.ok, true);
  assert.equal(buyRes.price, getCityGoodPrice('grain', plainsCity));
  assert.equal(state.gold, 1000 - buyRes.price * 5);
  assert.equal(state.cargo.grain, 5);
  assert.equal(getCargoCount(state), 5);

  // Selling more than owned fails
  assert.equal(sellTradeGood(state, snowCity.id, 'grain', 6).ok, false);

  // Partial sell then full sell cleans up cargo key and nets arbitrage profit
  const sell1 = sellTradeGood(state, snowCity.id, 'grain', 2);
  assert.equal(sell1.ok, true);
  assert.equal(sell1.revenue, getCityGoodPrice('grain', snowCity) * 2);
  assert.equal(state.cargo.grain, 3);
  assert.equal(getCargoCount(state), 3);

  const sell2 = sellTradeGood(state, snowCity.id, 'grain', 3);
  assert.equal(sell2.ok, true);
  assert.equal(getCargoCount(state), 0);
  assert.equal(state.cargo.grain, undefined);
  assert.ok(state.gold > 1000, `Expected net arbitrage profit, final gold=${state.gold}`);
});

test('v1.6 Siege watchtower (spawn, fire, destruction, render) and BattleEngine MVP summary', () => {
  const mkGen = (id, name, side, troopType = 'spearman', troops = 25) => hydrateGeneral({
    id, name, portrait: side === 'player' ? 'protagonist' : 'lion', factionId: side,
    level: 7, rankIndex: 3, might: 82, intellect: 75, leadership: 80, troopType, troops,
  });

  // Non-siege battle does not spawn watchtower
  const fieldEng = new BattleEngine({
    playerGenerals: [mkGen('fp1', '野戰將', 'player')],
    enemyGenerals: [mkGen('fe1', '敵將', 'enemy')],
    isSiege: false,
  });
  assert.equal(fieldEng.watchtower, null);

  // Siege battle spawns watchtower with expected stats
  const siegeEng = new BattleEngine({
    playerGenerals: [mkGen('sp1', '主將亞瑟', 'player', 'spearman', 25), mkGen('sp2', '副將蘭斯', 'player', 'longbowman', 20)],
    enemyGenerals: [mkGen('se1', '守城將', 'enemy', 'shield_infantry', 25)],
    biome: 'plains',
    weather: 'clear',
    isSiege: true,
  });
  assert.ok(siegeEng.watchtower);
  assert.equal(siegeEng.watchtower.x, 1125);
  assert.equal(siegeEng.watchtower.y, 260);
  assert.equal(siegeEng.watchtower.hp, 320);
  assert.equal(siegeEng.watchtower.maxHp, 320);
  assert.equal(siegeEng.watchtower.alive, true);
  assert.equal(siegeEng.watchtower.interval, 2.4);

  // Move a player unit within range 520 of watchtower and step past cooldown to confirm defensive arrow fires
  siegeEng.setOrder('charge');
  siegeEng.setGeneralOrder('attack');
  const pLead = siegeEng.getLeadGeneral('player');
  pLead.x = 850;
  pLead.y = 260;
  let sawWatchtowerArrow = false;
  for (let i = 0; i < 60 && !siegeEng.finished; i++) {
    siegeEng.step(0.05);
    if (siegeEng.projectiles.some((p) => p.isWatchtowerArrow)) {
      sawWatchtowerArrow = true;
      break;
    }
  }
  assert.equal(sawWatchtowerArrow, true, 'Watchtower should fire a defensive arrow when player unit is within range 520');

  // Render smoke check while watchtower is alive
  const createMockCtx = () => {
    const grad = { addColorStop() {} };
    return {
      fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', globalAlpha: 1,
      save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, setLineDash() {},
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, arc() {}, ellipse() {},
      fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, fillText() {}, strokeText() {},
      createLinearGradient() { return grad; },
      createRadialGradient() { return grad; },
    };
  };
  siegeEng.render(createMockCtx());

  // Damage & destroy watchtower: check alive=false, morale +8, collapse particles, and floating text
  siegeEng.playerMorale = 70;
  const particlesBefore = siegeEng.particles.length;
  const pSub = siegeEng.generals.player[1];
  siegeEng._damageWatchtower(500, pSub);
  assert.equal(siegeEng.watchtower.alive, false);
  assert.equal(siegeEng.watchtower.hp, 0);
  assert.equal(siegeEng.getMorale().player, 78);
  assert.ok(siegeEng.particles.length >= particlesBefore + 20, 'Watchtower destruction should spawn collapse particles');
  assert.ok(
    siegeEng.floatingTexts.some((ft) => ft.text === '箭塔摧毀！'),
    'Watchtower destruction should show 箭塔摧毀！ floating text'
  );
  assert.ok(pSub.damageDealt >= 500, 'Watchtower damage should attribute to attacker general');

  // Render smoke check for destroyed watchtower rubble
  siegeEng.render(createMockCtx());

  // Per-general battle stats & MVP selection
  pLead.mp = pLead.maxMp;
  assert.equal(siegeEng.castSkill('player', 'power_strike'), true);
  assert.equal(pLead.skillsCast, 1);

  // Give pLead higher kills so pLead beats pSub in MVP formula (kills*15 + damageDealt*0.25 + skillsCast*40)
  pLead.kills = 12;
  pLead.damageDealt = 400;
  pSub.kills = 2;
  pSub.damageDealt = 500;
  pSub.skillsCast = 0;

  const summary = siegeEng.getResultSummary();
  assert.ok(summary.mvp, 'getResultSummary() must include mvp');
  assert.equal(summary.mvp.id, 'sp1');
  assert.equal(summary.mvp.name, '主將亞瑟');
  assert.equal(summary.mvp.kills, 12);
  assert.equal(summary.mvp.damageDealt, 400);
  assert.equal(summary.mvp.skillsCast, 1);

  // If pSub scores higher, MVP switches to pSub
  pSub.kills = 20;
  const summary2 = siegeEng.getResultSummary();
  assert.equal(summary2.mvp.id, 'sp2');
  assert.equal(summary2.mvp.name, '副將蘭斯');

  // Empty player generals returns mvp: null
  siegeEng.generals.player = [];
  assert.equal(siegeEng.getResultSummary().mvp, null);
});

test('v1.6 Hero Codex (HERO_LORE covers all 15 INITIAL_GENERALS + 5 TAVERN_COMPANIONS and getHeroLore fallback)', () => {
  const allNamedIds = [
    ...INITIAL_GENERALS.map((g) => g.id),
    ...TAVERN_COMPANIONS.map((c) => c.id),
  ];
  assert.equal(INITIAL_GENERALS.length, 15);
  assert.equal(TAVERN_COMPANIONS.length, 5);
  assert.equal(allNamedIds.length, 20);
  assert.equal(Object.keys(HERO_LORE).length, 20);

  for (const id of allNamedIds) {
    const entry = HERO_LORE[id];
    assert.ok(entry, `Missing HERO_LORE entry for ${id}`);
    assert.equal(entry.id, id);
    assert.equal(typeof entry.motto, 'string');
    assert.ok(entry.motto.trim().length > 0, `Empty motto for ${id}`);
    assert.equal(typeof entry.bio, 'string');
    assert.ok(entry.bio.trim().length > 0, `Empty bio for ${id}`);
    assert.equal(typeof entry.tacticTip, 'string');
    assert.ok(entry.tacticTip.trim().length > 0, `Empty tacticTip for ${id}`);
    assert.strictEqual(getHeroLore(id), entry);
  }

  // Fallback behavior for unknown / null / undefined IDs
  const fallback = getHeroLore('custom_protagonist_99');
  assert.equal(fallback.id, 'custom_protagonist_99');
  assert.equal(fallback.motto, '「亂世之中，唯鐵與血最為誠實。」');
  assert.equal(fallback.bio, '在瓦羅利亞戰火中嶄露頭角的無名悍將。');
  assert.equal(fallback.tacticTip, '善用兵種相剋與陣型切換即可克敵制勝。');

  const nullFallback = getHeroLore(null);
  assert.equal(nullFallback.id, null);
  assert.ok(nullFallback.motto.length > 0);
});





