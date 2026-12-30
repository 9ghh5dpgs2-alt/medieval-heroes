import test from 'node:test';
import assert from 'node:assert/strict';

import { getCounterMultiplier, RANKS } from '../src/data/ranksAndTroops.js';
import {
  applyXpAndLevelUp,
  calcBattleXp,
  calcMaxTroops,
  hydrateGeneral,
  promoteGeneral,
} from '../src/engine/progression.js';
import { BattleEngine } from '../src/engine/battleEngine.js';
import {
  checkVictory,
  createNewGameState,
  developCity,
  fortifyCity,
  hireCompanion,
  recruitForGeneral,
  runMonthlySettlement,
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

