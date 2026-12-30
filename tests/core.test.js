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
import { BattleEngine } from '../src/engine/battleEngine.js';
import {
  buyEquipment,
  checkVictory,
  createNewGameState,
  declareWar,
  developCity,
  fortifyCity,
  getFactionDiplomacy,
  getKingdomRankings,
  hireCompanion,
  proposeTruce,
  recruitForGeneral,
  runMonthlySettlement,
  searchCity,
  sendDiplomaticGift,
} from '../src/engine/overworldEngine.js';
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



