/**
 * 《鐵血無名錄：中世紀群英傳》主應用程式介面控制器
 * 管理：標題創角 / 可暫停即時大地圖 / 2D 橫向即時戰場 / 稱帝結局
 */

import { renderPortraitSVG, renderTitleBackdropSVG } from '../art/portraits.js';
import { hitTestOverworld, MAP_H, MAP_W, renderOverworldMap } from '../art/overworldMapRenderer.js';
import { ACHIEVEMENTS, checkAndUnlockAchievements } from '../data/achievements.js';
import { calcBondBonuses } from '../data/bonds.js';
import { FORMATIONS, ORIGINS, RANKS, SKILLS, TROOP_TYPES } from '../data/ranksAndTroops.js';
import { EQUIPMENT_ITEMS } from '../data/equipment.js';
import { SCENARIOS } from '../data/scenarios.js';
import { CAMPAIGN_STAGES } from '../data/storyEvents.js';
import { FACTIONS } from '../data/worldData.js';
import { audioEngine } from '../engine/audioEngine.js';
import { BATTLE_HEIGHT, BATTLE_WIDTH, BattleEngine } from '../engine/battleEngine.js';
import {
  addLog,
  assignGovernor,
  buyEquipment,
  buyTradeGood,
  checkStoryEvents,
  checkVictory,
  createNewGameState,
  declareWar,
  developCity,
  fortifyCity,
  getPlayerArmyGenerals,
  hireCompanion,
  orderMarch,
  promotePlayerGeneral,
  proposeTruce,
  recruitForGeneral,
  searchCity,
  sellTradeGood,
  sendDiplomaticGift,
  setTaxRate,
  switchGeneralTroopType,
  tickOverworldDay,
  unassignGovernor,
  upgradeCityTier,
} from '../engine/overworldEngine.js';
import {
  applyXpAndLevelUp,
  calcBattleXp,
  calcCaptureChance,
  calcPersuadeChance,
  equipItem,
  getNextRank,
  rollLootDrop,
  xpToNextLevel,
} from '../engine/progression.js';
import { listSaveSlots, loadGame, saveGame } from '../engine/saveSystem.js';
import {
  renderChronicleModal,
  renderCityModal,
  renderDiplomacyModal,
  renderGeneralsModal,
  renderPostBattleModal,
  renderSaveModal,
  renderStoryEventModal,
} from './modals.js';

export class MedievalHeroesApp {
  constructor(rootEl) {
    this.root = rootEl;
    this.screen = 'title'; // 'title' | 'overworld' | 'battle' | 'victory'
    this.state = null;

    // Title creation draft
    this.draftName = '艾登';
    this.draftOrigin = 'serf';
    this.draftDifficulty = 'normal';
    this.draftScenario = 'valoria_1184';

    // Overworld modal & interaction state
    this.activeModal = null; // { type: 'city'|'generals'|'save'|'diplomacy', cityId?, tab? }
    this.hoveredTarget = null;
    this.toastMsg = null;
    this.toastTimer = 0;

    // Battle runtime state
    this.battleEngine = null;
    this.battleContext = null;
    this.postBattleReport = null;

    // Animation loop handles
    this._rafId = null;
    this._lastFrame = 0;
    this._dayAccum = 0;
    this._timeSec = 0;
    this._hudSyncAccum = 0;

    this._bindGlobalEvents();
    this.render();
    this._startLoop();
  }

  _showToast(msg) {
    this.toastMsg = msg;
    this.toastTimer = 3.2;
    const bar = this.root.querySelector('#status-toast');
    if (bar) bar.textContent = msg;
  }

  _checkAchievements() {
    if (!this.state) return [];
    const unlocked = checkAndUnlockAchievements(this.state);
    for (const a of unlocked) {
      addLog(this.state, `【成就解鎖】${a.icon} ${a.name}（+${a.rewardGold}金 / +${a.rewardRenown}名望）`, true);
      this._showToast(`🏆 成就解鎖：${a.name} (+${a.rewardGold}金/+${a.rewardRenown}名望)`);
    }
    if (unlocked.length > 0) {
      audioEngine.playLevelUp();
    }
    return unlocked;
  }

  _startLoop() {
    const loop = (ts) => {
      const dt = this._lastFrame ? Math.min(0.05, (ts - this._lastFrame) / 1000) : 0.016;
      this._lastFrame = ts;
      this._timeSec += dt;

      if (this.toastTimer > 0) {
        this.toastTimer = Math.max(0, this.toastTimer - dt);
      }

      if (this.screen === 'overworld' && this.state) {
        this._tickOverworldLoop(dt);
      } else if (this.screen === 'battle' && this.battleEngine) {
        this._tickBattleLoop(dt);
      }

      this._rafId = requestAnimationFrame(loop);
    };
    this._rafId = requestAnimationFrame(loop);
  }

  _tickOverworldLoop(dt) {
    // Draw overworld canvas
    const canvas = this.root.querySelector('#overworld-canvas');
    if (canvas) {
      const ctx = canvas.getContext('2d');
      renderOverworldMap(ctx, this.state, this.hoveredTarget, this._timeSec);
    }

    // Advance overworld time if running and no modal/event blocking
    const isBlocked = !!this.activeModal || !!this.state.pendingEvent || !!this.state.pendingBattle;
    if (!isBlocked && this.state.speed > 0) {
      this._dayAccum += dt * this.state.speed;
      const dayInterval = 0.72;
      if (this._dayAccum >= dayInterval) {
        this._dayAccum -= dayInterval;
        const prevMonth = this.state.month;
        const prevLogCount = this.state.logs.length;
        const res = tickOverworldDay(this.state);

        if (this.state.victory) {
          this._checkAchievements();
          audioEngine.stopBgm();
          audioEngine.playVictory();
          this.screen = 'victory';
          this.render();
          return;
        }
        if (res.triggerBattle) {
          this._enterBattle(res.triggerBattle);
          return;
        }
        if (this.state.pendingEvent) {
          audioEngine.playHorn();
          this.render();
          return;
        }
        if (res.arrivedCityId) {
          this.activeModal = { type: 'city', cityId: res.arrivedCityId };
          this.render();
          return;
        }
        if (this.state.month !== prevMonth) {
          this._checkAchievements();
          saveGame('autosave', this.state);
        }
        // Lightweight HUD update without destroying canvas
        if (this.state.month !== prevMonth || this.state.logs.length !== prevLogCount) {
          this._updateOverworldHudOnly();
        } else {
          const dateEl = this.root.querySelector('#hud-date');
          if (dateEl) dateEl.textContent = `${this.state.year}年${this.state.month}月${this.state.day}日`;
        }
      }
    }
  }

  _updateOverworldHudOnly() {
    if (!this.state) return;
    const dateEl = this.root.querySelector('#hud-date');
    if (dateEl) dateEl.textContent = `${this.state.year}年${this.state.month}月${this.state.day}日`;
    const goldEl = this.root.querySelector('#hud-gold');
    if (goldEl) goldEl.textContent = `${this.state.gold}`;
    const renownEl = this.root.querySelector('#hud-renown');
    if (renownEl) renownEl.textContent = `${this.state.renown}`;
    const citiesEl = this.root.querySelector('#hud-cities');
    if (citiesEl) {
      const owned = this.state.cities.filter((c) => c.factionId === 'player').length;
      citiesEl.textContent = `${owned} / ${this.state.cities.length}`;
    }
    const logFeed = this.root.querySelector('#log-feed');
    if (logFeed) {
      logFeed.innerHTML = this.state.logs.slice(0, 14).map((l) => `
        <div class="log-entry ${l.important ? 'important' : ''}">
          <span style="color:var(--gold-bright);font-size:11px;">[${l.date}]</span> ${l.text}
        </div>
      `).join('');
    }
  }

  _enterBattle(battleCtx) {
    const isSiege = battleCtx.kind === 'siege';
    if (isSiege) {
      audioEngine.playWarDrum();
    } else {
      audioEngine.playHorn();
    }
    this.battleContext = battleCtx;
    this.postBattleReport = null;
    const playerGens = getPlayerArmyGenerals(this.state);
    const bondBonuses = calcBondBonuses(playerGens);
    this.battleEngine = new BattleEngine({
      playerGenerals: playerGens,
      enemyGenerals: battleCtx.enemyGenerals,
      biome: battleCtx.biome || 'plains',
      initialFormation: this.state.playerArmy.formation || 'square',
      isSiege,
      bondBonuses,
      onSfx: (type) => {
        if (type === 'sword') audioEngine.playSword();
        else if (type === 'arrow') audioEngine.playArrow();
        else if (type === 'skill') audioEngine.playSkill();
      },
    });
    this.screen = 'battle';
    audioEngine.startBgm('battle');
    this.render();
  }

  _tickBattleLoop(dt) {
    if (!this.battleEngine) return;
    if (!this.battleEngine.finished) {
      this.battleEngine.step(dt);
    }

    const canvas = this.root.querySelector('#battle-canvas');
    if (canvas) {
      const ctx = canvas.getContext('2d');
      this.battleEngine.render(ctx);
    }

    this._hudSyncAccum += dt;
    if (this._hudSyncAccum >= 0.12) {
      this._hudSyncAccum = 0;
      this._syncBattleHud();
    }

    if (this.battleEngine.finished && !this.postBattleReport) {
      this._resolveBattleEnd();
    }
  }

  _syncBattleHud() {
    const eng = this.battleEngine;
    if (!eng) return;
    const pLead = eng.getLeadGeneral('player');
    const eLead = eng.getLeadGeneral('enemy');
    const pCounts = eng.getSideCounts('player');
    const eCounts = eng.getSideCounts('enemy');

    const timerEl = this.root.querySelector('#battle-timer');
    if (timerEl) timerEl.textContent = `${Math.ceil(eng.timeRemaining)}s`;

    const pTroopsEl = this.root.querySelector('#hud-p-troops');
    if (pTroopsEl) pTroopsEl.textContent = `${pCounts.troops} 兵`;
    const eTroopsEl = this.root.querySelector('#hud-e-troops');
    if (eTroopsEl) eTroopsEl.textContent = `${eCounts.troops} 兵`;

    if (pLead) {
      const hpBar = this.root.querySelector('#hud-p-hp');
      const mpBar = this.root.querySelector('#hud-p-mp');
      if (hpBar) hpBar.style.width = `${Math.max(0, (pLead.hp / pLead.maxHp) * 100)}%`;
      if (mpBar) mpBar.style.width = `${Math.max(0, (pLead.mp / pLead.maxMp) * 100)}%`;
      const mpTxt = this.root.querySelector('#hud-p-mp-txt');
      if (mpTxt) mpTxt.textContent = `技力 ${Math.floor(pLead.mp)}/${pLead.maxMp}`;

      // Update skill buttons enabled state
      this.root.querySelectorAll('[data-cast-skill]').forEach((btn) => {
        const skId = btn.getAttribute('data-cast-skill');
        const sk = SKILLS[skId];
        const cd = pLead.cooldowns[skId] || 0;
        const ready = pLead.alive && pLead.mp >= sk.mpCost && cd <= 0;
        btn.disabled = !ready;
        const cdLabel = cd > 0 ? ` (${Math.ceil(cd)}s)` : ` (${sk.mpCost}MP)`;
        btn.textContent = `⚡ ${sk.name}${cdLabel}`;
      });
    }

    const duelBtn = this.root.querySelector('#btn-battle-duel');
    if (duelBtn) duelBtn.disabled = !eng.canTriggerDuel();
    const comboBtn = this.root.querySelector('#btn-battle-combo');
    if (comboBtn) comboBtn.disabled = !eng.canCastComboSkill();

    if (eLead) {
      const ehpBar = this.root.querySelector('#hud-e-hp');
      if (ehpBar) ehpBar.style.width = `${Math.max(0, (eLead.hp / eLead.maxHp) * 100)}%`;
    }

    // Cut-in banner
    const cutinWrap = this.root.querySelector('#skill-cutin-wrap');
    if (cutinWrap) {
      if (eng.activeCutIn) {
        cutinWrap.innerHTML = `
          <div class="skill-cutin">
            <h2>⚡ ${eng.activeCutIn.skillName} ⚡</h2>
            <p>${eng.activeCutIn.side === 'player' ? '我軍主將' : '敵軍主將'} 【${eng.activeCutIn.name}】 施放武將必殺技！</p>
          </div>
        `;
      } else if (cutinWrap.innerHTML !== '') {
        cutinWrap.innerHTML = '';
      }
    }
  }

  _resolveBattleEnd() {
    const summary = this.battleEngine.getResultSummary();
    const ctx = this.battleContext;
    const state = this.state;
    const playerGens = getPlayerArmyGenerals(state);

    // Apply surviving HP/MP/Troops back to player generals
    for (const g of playerGens) {
      const rem = summary.remainingByGen[g.id];
      if (rem) {
        g.hp = Math.max(Math.ceil(g.maxHp * 0.2), rem.hp);
        g.mp = rem.mp;
        g.troops = Math.max(0, rem.troops);
      }
    }

    const won = summary.winner === 'player';
    const maxEnemyLv = Math.max(...ctx.enemyGenerals.map((e) => e.level || 1));
    let goldGained = 0;
    let renownGained = 0;
    let headline = '';
    let capturedGeneral = null;
    let persuadeChance = 0;
    let lootItem = null;

    if (won) {
      audioEngine.playVictory();
      state.battlesWon += 1;
      goldGained = ctx.rewardGold;
      renownGained = ctx.rewardRenown;
      state.gold += goldGained;
      state.renown += renownGained;

      lootItem = rollLootDrop(maxEnemyLv, !!ctx.enemyGenerals[0]?.isMonarch);
      if (lootItem) {
        if (!Array.isArray(state.inventory)) state.inventory = [];
        state.inventory.push(lootItem.id);
        addLog(state, `【戰利品掉落】繳獲神兵裝備【${lootItem.name}】，已收入神兵裝備庫！`, true);
      }

      if (ctx.kind === 'bandit') {
        state.bandits = state.bandits.filter((b) => b.id !== ctx.banditId);
        headline = `你率軍大破「${ctx.title}」，奪得一批軍資與邊境百姓的讚譽！`;
      } else if (ctx.kind === 'siege') {
        const city = state.cities.find((c) => c.id === ctx.cityId);
        if (city) {
          const oldFacName = FACTIONS[city.factionId]?.name || '';
          city.factionId = 'player';
          city.defense = Math.max(30, city.defense - 15);
          state.playerArmy.stationedCityId = city.id;
          headline = `攻克${oldFacName}重鎮「${city.name}」！無名鐵旗已高高飄揚在城樓之上！`;
          addLog(state, `【攻城大捷】奪下「${city.name}」（目前佔領 ${state.cities.filter((c) => c.factionId === 'player').length}/15 城）！`, true);
        }
        // Check enemy general capture (classic Sango Heroes mechanic)
        const mainEnemy = ctx.enemyGenerals[0];
        if (mainEnemy && mainEnemy.factionId !== 'bandit') {
          const capChance = calcCaptureChance(mainEnemy, summary.wipedOutEnemy);
          if (Math.random() <= capChance) {
            capturedGeneral = mainEnemy;
            state.generalsCaptured += 1;
            const hero = state.generals.find((g) => g.isProtagonist);
            persuadeChance = calcPersuadeChance(mainEnemy, state.renown, hero ? hero.leadership : 60);
          } else {
            // Enemy general escaped to another faction city
            const fallbackCity = state.cities.find((c) => c.factionId === mainEnemy.factionId);
            if (fallbackCity) mainEnemy.cityId = fallbackCity.id;
            else state.generals = state.generals.filter((g) => g.id !== mainEnemy.id);
          }
        }
      }
    } else {
      audioEngine.playDefeat();
      state.battlesLost += 1;
      headline = summary.winner === 'retreat'
        ? '你下令全軍有序撤出戰場，保留了主力有生力量，以圖再戰。'
        : '我軍力戰不敵被迫敗退，殘部在荒野重整旗鼓。';
      // Ensure hero never stuck at 0 troops with 0 gold
      const hero = state.generals.find((g) => g.isProtagonist);
      if (hero && hero.troops < 3) hero.troops = Math.min(hero.maxTroops, 3);
    }

    // Apply Sango Heroes XP & Level-Up to all participating player generals
    const xpLogs = [];
    for (const g of playerGens) {
      const xp = calcBattleXp({
        enemyLevel: maxEnemyLv,
        soldiersKilled: Math.ceil(summary.enemySoldiersKilled / playerGens.length),
        wonDuel: won,
        capturedEnemy: !!capturedGeneral,
        wonCampaign: won,
      });
      const res = applyXpAndLevelUp(g, xp);
      if (res.leveledUp) {
        audioEngine.playLevelUp();
        xpLogs.push(`<strong>${g.name}</strong> 獲得 ${xp} 經驗 → <strong>升級至 Lv.${res.newLevel}！</strong>（帶兵上限 +${res.troopCapDelta}，現為 ${g.maxTroops} 兵）`);
        addLog(state, `【武將升級】${g.name} 升至 Lv.${res.newLevel}，帶兵上限提升至 ${g.maxTroops}！`, true);
      } else {
        xpLogs.push(`${g.name} 獲得 ${xp} 經驗（目前 Lv.${g.level}，${g.xp}/${xpToNextLevel(g.level)}）`);
      }
    }

    state.pendingBattle = null;
    this.postBattleReport = {
      winner: summary.winner,
      headline,
      enemySoldiersKilled: summary.enemySoldiersKilled,
      goldGained,
      renownGained,
      xpLogs,
      lootItem,
      mvp: summary.mvp || null,
      capturedGeneral,
      persuadeChance,
      captureResolved: !capturedGeneral,
      captureResultMsg: '',
    };

    this._checkAchievements();
    saveGame('autosave', state);
    this.render();
  }

  _bindGlobalEvents() {
    this.root.addEventListener('click', (e) => {
      const target = e.target.closest('button, .origin-card, [data-scenario], [data-action]');
      if (!target) return;

      // Origin card selection
      if (target.matches('.origin-card')) {
        audioEngine.playClick();
        this.draftOrigin = target.getAttribute('data-origin');
        const nameInput = this.root.querySelector('#hero-name-input');
        if (nameInput) this.draftName = nameInput.value;
        this.render();
        return;
      }

      // Scenario card selection on Title Screen
      if (target.hasAttribute('data-scenario')) {
        audioEngine.playClick();
        this.draftScenario = target.getAttribute('data-scenario');
        const nameInput = this.root.querySelector('#hero-name-input');
        if (nameInput) this.draftName = nameInput.value;
        this.render();
        return;
      }

      // Difficulty selection on Title Screen
      if (target.hasAttribute('data-difficulty')) {
        audioEngine.playClick();
        this.draftDifficulty = target.getAttribute('data-difficulty');
        const nameInput = this.root.querySelector('#hero-name-input');
        if (nameInput) this.draftName = nameInput.value;
        this.render();
        return;
      }

      // Start new game
      if (target.id === 'btn-start-game') {
        audioEngine.playHorn();
        const nameInput = this.root.querySelector('#hero-name-input');
        this.draftName = nameInput ? nameInput.value.trim() || '艾登' : this.draftName;
        this.state = createNewGameState({
          heroName: this.draftName,
          originId: this.draftOrigin,
          difficulty: this.draftDifficulty,
          scenarioId: this.draftScenario,
        });
        saveGame('autosave', this.state);
        this.screen = 'overworld';
        this.activeModal = null;
        audioEngine.startBgm('overworld');
        this.render();
        return;
      }

      // Load slot from title or modal
      if (target.hasAttribute('data-load-slot')) {
        audioEngine.playClick();
        const slotId = target.getAttribute('data-load-slot');
        const loaded = loadGame(slotId);
        if (loaded) {
          this.state = loaded;
          this.activeModal = null;
          this.screen = loaded.victory ? 'victory' : 'overworld';
          if (loaded.victory) {
            audioEngine.stopBgm();
          } else {
            audioEngine.startBgm('overworld');
          }
          this.render();
          this._showToast('已成功讀取存檔進度！');
        }
        return;
      }

      // Save slot
      if (target.hasAttribute('data-save-slot')) {
        audioEngine.playClick();
        const slotId = target.getAttribute('data-save-slot');
        saveGame(slotId, this.state);
        this.render();
        this._showToast('進度已儲存至本地存檔槽！');
        return;
      }

      // Close modal
      if (target.hasAttribute('data-close-modal')) {
        audioEngine.playClick();
        this.activeModal = null;
        this.render();
        return;
      }

      // Speed controls
      if (target.hasAttribute('data-speed')) {
        audioEngine.playClick();
        this.state.speed = Number(target.getAttribute('data-speed'));
        this.render();
        return;
      }

      // Open modals
      if (target.id === 'btn-open-generals') {
        audioEngine.playClick();
        this.activeModal = { type: 'generals', tab: 'roster' };
        this.render();
        return;
      }
      if (target.id === 'btn-open-tavern') {
        audioEngine.playClick();
        this.activeModal = { type: 'generals', tab: 'tavern' };
        this.render();
        return;
      }
      if (target.id === 'btn-open-diplomacy') {
        audioEngine.playClick();
        this.activeModal = { type: 'diplomacy' };
        this.render();
        return;
      }
      if (target.id === 'btn-open-chronicle') {
        audioEngine.playClick();
        this.activeModal = { type: 'chronicle' };
        this.render();
        return;
      }
      if (target.id === 'btn-open-save') {
        audioEngine.playClick();
        this.activeModal = { type: 'save' };
        this.render();
        return;
      }
      if (target.id === 'btn-toggle-bgm') {
        audioEngine.toggleBgm();
        this.render();
        return;
      }
      if (target.id === 'btn-toggle-mute') {
        audioEngine.toggleMute();
        this.render();
        return;
      }

      // Diplomacy actions
      if (target.hasAttribute('data-diplo-gift')) {
        const fid = target.getAttribute('data-diplo-gift');
        const res = sendDiplomaticGift(this.state, fid);
        this._showToast(res.msg);
        if (res.ok) {
          audioEngine.playLevelUp();
          this._checkAchievements();
          saveGame('autosave', this.state);
        } else {
          audioEngine.playClick();
        }
        this.render();
        return;
      }
      if (target.hasAttribute('data-diplo-truce')) {
        const fid = target.getAttribute('data-diplo-truce');
        const res = proposeTruce(this.state, fid);
        this._showToast(res.msg);
        if (res.ok) {
          audioEngine.playHorn();
          this._checkAchievements();
          saveGame('autosave', this.state);
        } else {
          audioEngine.playClick();
        }
        this.render();
        return;
      }
      if (target.hasAttribute('data-diplo-war')) {
        const fid = target.getAttribute('data-diplo-war');
        const res = declareWar(this.state, fid);
        this._showToast(res.msg);
        if (res.ok) {
          audioEngine.playWarDrum();
          this._checkAchievements();
          saveGame('autosave', this.state);
        } else {
          audioEngine.playClick();
        }
        this.render();
        return;
      }

      // Generals modal tabs
      if (target.hasAttribute('data-gen-tab')) {
        audioEngine.playClick();
        this.activeModal = { type: 'generals', tab: target.getAttribute('data-gen-tab') };
        this.render();
        return;
      }

      // Buy item from City Armory
      if (target.hasAttribute('data-buy-item')) {
        const itemId = target.getAttribute('data-buy-item');
        const res = buyEquipment(this.state, itemId);
        this._showToast(res.msg);
        if (res.ok) {
          audioEngine.playLevelUp();
          this._checkAchievements();
          saveGame('autosave', this.state);
        } else {
          audioEngine.playClick();
        }
        this.render();
        return;
      }

      // Equip item from armory
      if (target.hasAttribute('data-equip-item')) {
        const [gid, itemId] = target.getAttribute('data-equip-item').split(':');
        const gen = this.state.generals.find((g) => g.id === gid && g.factionId === 'player');
        if (!Array.isArray(this.state.inventory)) this.state.inventory = [];
        const invIdx = this.state.inventory.indexOf(itemId);
        if (gen && invIdx !== -1 && EQUIPMENT_ITEMS[itemId]) {
          const prevItemId = equipItem(gen, itemId);
          this.state.inventory.splice(invIdx, 1);
          if (prevItemId) {
            this.state.inventory.push(prevItemId);
          }
          audioEngine.playClick();
          this._showToast(`已為「${gen.name}」裝備【${EQUIPMENT_ITEMS[itemId].name}】！`);
          this._checkAchievements();
          saveGame('autosave', this.state);
          this.render();
        }
        return;
      }

      // Promote general
      if (target.hasAttribute('data-promote-gen')) {
        const gid = target.getAttribute('data-promote-gen');
        const res = promotePlayerGeneral(this.state, gid);
        if (res.ok) {
          audioEngine.playLevelUp();
          this._showToast(`晉升成功！解鎖兵種：${res.unlockedTroops.join('、')}，武將技：${res.unlockedSkill}`);
          this._checkAchievements();
          saveGame('autosave', this.state);
          this.render();
        }
        return;
      }

      // Recruit troops
      if (target.hasAttribute('data-recruit-gen')) {
        audioEngine.playClick();
        const gid = target.getAttribute('data-recruit-gen');
        const amt = Number(target.getAttribute('data-recruit-amt'));
        const cid = target.getAttribute('data-city-id') || null;
        const res = recruitForGeneral(this.state, gid, amt, cid);
        this._showToast(res.msg);
        if (res.ok) this._checkAchievements();
        this.render();
        return;
      }

      // Switch troop type
      if (target.hasAttribute('data-switch-troop')) {
        audioEngine.playClick();
        const [gid, tid] = target.getAttribute('data-switch-troop').split(':');
        const res = switchGeneralTroopType(this.state, gid, tid);
        this._showToast(res.msg);
        this.render();
        return;
      }

      // Toggle general in expedition army (up to 3)
      if (target.hasAttribute('data-toggle-army')) {
        audioEngine.playClick();
        const gid = target.getAttribute('data-toggle-army');
        const ids = this.state.playerArmy.generalIds;
        if (ids.includes(gid)) {
          this.state.playerArmy.generalIds = ids.filter((id) => id !== gid);
        } else if (ids.length < 3) {
          ids.push(gid);
        } else {
          this._showToast('主力軍團最多編制 3 名武將，請先替換其中一位。');
        }
        this.render();
        return;
      }

      // Hire tavern companion
      if (target.hasAttribute('data-hire-comp')) {
        const cid = target.getAttribute('data-hire-comp');
        const res = hireCompanion(this.state, cid);
        this._showToast(res.msg);
        if (res.ok) {
          audioEngine.playLevelUp();
          this._checkAchievements();
        }
        this.render();
        return;
      }

      // Set default formation
      if (target.hasAttribute('data-set-default-form')) {
        audioEngine.playClick();
        this.state.playerArmy.formation = target.getAttribute('data-set-default-form');
        this.render();
        return;
      }

      // City internal affairs
      if (target.hasAttribute('data-city-action')) {
        const act = target.getAttribute('data-city-action');
        const cid = target.getAttribute('data-city-id');
        let res;
        if (act === 'develop') {
          res = developCity(this.state, cid);
        } else if (act === 'fortify') {
          res = fortifyCity(this.state, cid);
        } else if (act === 'search') {
          res = searchCity(this.state, cid);
        } else if (act === 'upgrade') {
          res = upgradeCityTier(this.state, cid);
        } else {
          return;
        }
        if (res.ok && (act === 'upgrade' || (act === 'search' && res.lootItem))) {
          audioEngine.playLevelUp();
        } else {
          audioEngine.playClick();
        }
        this._showToast(res.msg);
        if (res.ok) {
          this._checkAchievements();
          saveGame('autosave', this.state);
        }
        this.render();
        return;
      }

      // Assign city governor
      if (target.hasAttribute('data-assign-gov')) {
        audioEngine.playClick();
        const [gid, cid] = target.getAttribute('data-assign-gov').split(':');
        const res = assignGovernor(this.state, gid, cid);
        this._showToast(res.msg);
        if (res.ok) {
          saveGame('autosave', this.state);
        }
        this.render();
        return;
      }

      // Unassign city governor
      if (target.hasAttribute('data-unassign-gov')) {
        audioEngine.playClick();
        const gid = target.getAttribute('data-unassign-gov');
        const res = unassignGovernor(this.state, gid);
        this._showToast(res.msg);
        if (res.ok) {
          saveGame('autosave', this.state);
        }
        this.render();
        return;
      }

      // Set kingdom tax rate policy
      if (target.hasAttribute('data-tax-rate')) {
        audioEngine.playClick();
        const rate = target.getAttribute('data-tax-rate');
        const res = setTaxRate(this.state, rate);
        this._showToast(res.msg);
        if (res.ok) {
          saveGame('autosave', this.state);
        }
        this.render();
        return;
      }

      // Trade Market buy/sell
      if (target.hasAttribute('data-trade-buy')) {
        const [cid, goodId, qtyStr] = target.getAttribute('data-trade-buy').split(':');
        const qty = Number(qtyStr) || 1;
        const res = buyTradeGood(this.state, cid, goodId, qty);
        this._showToast(res.msg);
        if (res.ok) {
          audioEngine.playClick();
          this._checkAchievements();
          saveGame('autosave', this.state);
        } else {
          audioEngine.playClick();
        }
        this.render();
        return;
      }

      if (target.hasAttribute('data-trade-sell')) {
        const [cid, goodId, qtyStr] = target.getAttribute('data-trade-sell').split(':');
        const rawQty = Number(qtyStr) || 1;
        const owned = Math.max(0, Math.floor(Number(this.state.cargo?.[goodId]) || 0));
        const qty = rawQty >= 999 ? owned : rawQty;
        const res = sellTradeGood(this.state, cid, goodId, qty);
        this._showToast(res.msg);
        if (res.ok) {
          audioEngine.playLevelUp();
          this._checkAchievements();
          saveGame('autosave', this.state);
        } else {
          audioEngine.playClick();
        }
        this.render();
        return;
      }

      // March to city from modal
      if (target.hasAttribute('data-march-city')) {
        audioEngine.playHorn();
        const cid = target.getAttribute('data-march-city');
        const city = this.state.cities.find((c) => c.id === cid);
        if (city) {
          orderMarch(this.state, 'city', city.id, city.x, city.y);
          if (this.state.speed === 0) this.state.speed = 1;
          addLog(this.state, `全軍拔營，向「${city.name}」進發！`);
          this.activeModal = null;
          this.render();
        }
        return;
      }

      // Story Event choice
      if (target.hasAttribute('data-event-choice')) {
        audioEngine.playClick();
        const idx = Number(target.getAttribute('data-event-choice'));
        const evt = this.state.pendingEvent;
        if (evt && evt.choices[idx]) {
          const outcome = evt.choices[idx].effect(this.state);
          addLog(this.state, `【劇本】${evt.title}：${outcome}`, true);
          this.state.pendingEvent = null;
          this._showToast(outcome);
          this._checkAchievements();
          saveGame('autosave', this.state);
          this.render();
        }
        return;
      }

      // Battle tactical orders
      if (target.hasAttribute('data-battle-order') && this.battleEngine) {
        audioEngine.playClick();
        this.battleEngine.setOrder(target.getAttribute('data-battle-order'));
        this.render();
        return;
      }
      if (target.hasAttribute('data-battle-gen-order') && this.battleEngine) {
        audioEngine.playClick();
        this.battleEngine.setGeneralOrder(target.getAttribute('data-battle-gen-order'));
        this.render();
        return;
      }
      if (target.hasAttribute('data-battle-form') && this.battleEngine) {
        audioEngine.playClick();
        this.battleEngine.setFormation(target.getAttribute('data-battle-form'));
        this.render();
        return;
      }
      if (target.hasAttribute('data-battle-speed') && this.battleEngine) {
        audioEngine.playClick();
        const spd = Number(target.getAttribute('data-battle-speed'));
        if (spd === 0) {
          this.battleEngine.paused = true;
        } else {
          this.battleEngine.paused = false;
          this.battleEngine.speed = spd;
        }
        this.render();
        return;
      }
      if (target.hasAttribute('data-cast-skill') && this.battleEngine) {
        const skId = target.getAttribute('data-cast-skill');
        this.battleEngine.castSkill('player', skId);
        return;
      }
      if (target.hasAttribute('data-battle-duel') && this.battleEngine) {
        this.battleEngine.triggerDuel();
        this._syncBattleHud();
        return;
      }
      if (target.hasAttribute('data-battle-combo') && this.battleEngine) {
        this.battleEngine.castComboSkill();
        this._syncBattleHud();
        return;
      }
      if (target.hasAttribute('data-battle-autoskill') && this.battleEngine) {
        audioEngine.playClick();
        this.battleEngine.setAutoSkill(!this.battleEngine.isAutoSkill());
        this.render();
        return;
      }

      // Post-battle capture disposition
      if (target.hasAttribute('data-capture-action') && this.postBattleReport?.capturedGeneral) {
        const act = target.getAttribute('data-capture-action');
        const enemy = this.postBattleReport.capturedGeneral;
        if (act === 'persuade') {
          if (Math.random() <= this.postBattleReport.persuadeChance) {
            audioEngine.playLevelUp();
            enemy.factionId = 'player';
            enemy.cityId = null;
            enemy.loyalty = 90;
            enemy.hp = enemy.maxHp;
            enemy.troops = Math.min(enemy.maxTroops, Math.max(15, Math.floor(enemy.maxTroops * 0.5)));
            if (!this.state.generals.find((g) => g.id === enemy.id)) {
              this.state.generals.push(enemy);
            }
            if (this.state.playerArmy.generalIds.length < 3) {
              this.state.playerArmy.generalIds.push(enemy.id);
            }
            this.state.generalsRecruited += 1;
            this.postBattleReport.captureResultMsg = `🎉 勸降成功！「${enemy.name}」折服於你的威德，正式宣誓效忠並加入我軍名冊！`;
            addLog(this.state, `【名將歸心】俘虜敵將「${enemy.name}」已正式歸順我軍！`, true);
          } else {
            audioEngine.playDefeat();
            this.state.gold += 100;
            this.postBattleReport.captureResultMsg = `「${enemy.name}」寧死不屈拒不歸降，你將其驅逐並沒收 100 金幣裝備。`;
            this.state.generals = this.state.generals.filter((g) => g.id !== enemy.id);
          }
        } else if (act === 'release') {
          audioEngine.playClick();
          this.state.gold += 160;
          this.state.renown += 20;
          this.postBattleReport.captureResultMsg = `你仁義釋放了「${enemy.name}」，收穫 160 金幣贖金與 20 名望！`;
          const fallback = this.state.cities.find((c) => c.factionId === enemy.factionId);
          if (fallback) enemy.cityId = fallback.id;
          else this.state.generals = this.state.generals.filter((g) => g.id !== enemy.id);
        } else if (act === 'execute') {
          audioEngine.playSword();
          this.state.gold += 240;
          this.postBattleReport.captureResultMsg = `軍法處決了「${enemy.name}」，繳獲價值 240 金幣的精良戰甲！`;
          this.state.generals = this.state.generals.filter((g) => g.id !== enemy.id);
        }
        this.postBattleReport.captureResolved = true;
        this._checkAchievements();
        saveGame('autosave', this.state);
        this.render();
        return;
      }

      // Finish battle and return to overworld
      if (target.hasAttribute('data-finish-battle')) {
        audioEngine.playClick();
        this.battleEngine = null;
        this.battleContext = null;
        this.postBattleReport = null;
        checkVictory(this.state);
        this._checkAchievements();
        checkStoryEvents(this.state);
        this.screen = this.state.victory ? 'victory' : 'overworld';
        if (this.state.victory) {
          audioEngine.stopBgm();
        } else {
          audioEngine.startBgm('overworld');
        }
        this.render();
        return;
      }

      // Return to title from victory
      if (target.id === 'btn-return-title') {
        audioEngine.playClick();
        audioEngine.stopBgm();
        this.screen = 'title';
        this.render();
      }
    });

    window.addEventListener('keydown', (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
      if (this.screen !== 'battle' || this.postBattleReport || !this.battleEngine) return;

      const key = e.key;
      if (e.code === 'Space' || key === ' ') {
        e.preventDefault();
        audioEngine.playClick();
        this.battleEngine.paused = !this.battleEngine.paused;
        this.render();
        return;
      }

      const formationKeys = { '1': 'square', '2': 'wedge', '3': 'crane', '4': 'circle' };
      if (formationKeys[key]) {
        audioEngine.playClick();
        this.battleEngine.setFormation(formationKeys[key]);
        this.render();
        return;
      }

      if (key === 'q' || key === 'Q') {
        const pLead = this.battleEngine.getLeadGeneral('player');
        if (pLead && pLead.alive && Array.isArray(pLead.skills)) {
          const readySkillId = pLead.skills.find((skId) => {
            const sk = SKILLS[skId];
            if (!sk) return false;
            const cd = pLead.cooldowns[skId] || 0;
            return pLead.mp >= sk.mpCost && cd <= 0;
          });
          if (readySkillId) {
            this.battleEngine.castSkill('player', readySkillId);
            this._syncBattleHud();
          }
        }
        return;
      }

      if (key === 'd' || key === 'D') {
        if (this.battleEngine.canTriggerDuel()) {
          this.battleEngine.triggerDuel();
          this._syncBattleHud();
        }
      }
    });
  }

  _bindOverworldCanvasEvents() {
    const canvas = this.root.querySelector('#overworld-canvas');
    if (!canvas) return;

    const toMapCoords = (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * MAP_W;
      const y = ((e.clientY - rect.top) / rect.height) * MAP_H;
      return { x, y };
    };

    canvas.addEventListener('mousemove', (e) => {
      if (!this.state) return;
      const { x, y } = toMapCoords(e);
      this.hoveredTarget = hitTestOverworld(this.state, x, y);
      canvas.style.cursor = this.hoveredTarget ? 'pointer' : 'crosshair';
    });

    canvas.addEventListener('click', (e) => {
      if (!this.state || this.activeModal || this.state.pendingEvent) return;
      const { x, y } = toMapCoords(e);
      const hit = hitTestOverworld(this.state, x, y);
      if (hit) {
        if (hit.type === 'city') {
          audioEngine.playClick();
          this.activeModal = { type: 'city', cityId: hit.id };
          this.render();
        } else if (hit.type === 'bandit') {
          audioEngine.playHorn();
          orderMarch(this.state, 'bandit', hit.id, hit.item.x, hit.item.y);
          if (this.state.speed === 0) this.state.speed = 1;
          this._showToast(`全軍出擊！正前往剿滅「${hit.item.name}」...`);
          this.render();
        } else if (hit.type === 'refugee') {
          audioEngine.playClick();
          orderMarch(this.state, 'refugee', hit.id, hit.item.x, hit.item.y);
          if (this.state.speed === 0) this.state.speed = 1;
          this._showToast(`正前往收編「${hit.item.name}」...`);
          this.render();
        }
      } else {
        orderMarch(this.state, 'point', null, x, y);
        if (this.state.speed === 0) this.state.speed = 1;
      }
    });
  }

  render() {
    if (this.screen === 'title') {
      this._renderTitle();
    } else if (this.screen === 'overworld') {
      this._renderOverworld();
    } else if (this.screen === 'battle') {
      this._renderBattle();
    } else if (this.screen === 'victory') {
      this._renderVictory();
    }
  }

  _renderTitle() {
    const slots = listSaveSlots().filter((s) => s.meta);
    const activeScenario = SCENARIOS.find((sc) => sc.id === this.draftScenario) || SCENARIOS[0];
    this.root.innerHTML = `
      <div class="title-screen">
        <div class="title-bg-art">${renderTitleBackdropSVG()}</div>
        <div class="title-card parchment-panel">
          <div class="title-header">
            <div class="title-crest">CHRONICLES OF THE NAMELESS · VALORIA ${activeScenario.year}</div>
            <h1>鐵血無名錄：中世紀群英傳</h1>
            <p class="title-subtitle">僅攜五名民兵起家的無名小卒・仿三國群英傳升級增兵與千人戰・統一五大王國登基稱帝</p>
          </div>

          <div class="creation-grid">
            <div class="portrait-frame">
              ${renderPortraitSVG('protagonist', activeScenario.heroRankIndex || 0)}
              <div class="portrait-caption">${activeScenario.heroTitle}・初始兵力 ${activeScenario.heroTroops} 兵</div>
            </div>
            <div>
              <div class="form-group">
                <label for="hero-name-input">主帥姓名（開局自訂）</label>
                <input id="hero-name-input" class="input-parchment" type="text" maxlength="10" value="${this.draftName}" placeholder="請輸入你的名號..." />
              </div>
              <div class="form-group">
                <label>選擇歷史劇本（3 大開局時代）</label>
                <div class="grid-3" style="gap:8px;">
                  ${SCENARIOS.map((sc) => {
                    const isSel = this.draftScenario === sc.id;
                    const cardStyle = isSel
                      ? 'cursor:pointer;padding:8px 10px;border:2px solid var(--crimson);background:rgba(214,165,64,0.2);'
                      : 'cursor:pointer;padding:8px 10px;border:1px solid rgba(90,65,40,0.32);background:rgba(255,250,238,0.65);';
                    return `
                      <div class="parchment-card scenario-card ${isSel ? 'selected' : ''}" data-scenario="${sc.id}" style="${cardStyle}">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
                          <strong style="font-size:13px;color:var(--ink-primary);">${sc.year} ${sc.shortName}</strong>
                          <span class="tag ${isSel ? 'tag-crimson' : ''}" style="font-size:10px;">${sc.difficultyTag}</span>
                        </div>
                        <p style="font-size:11px;color:var(--ink-secondary);margin:4px 0 0;line-height:1.4;">${sc.desc}</p>
                        <div style="font-size:11px;font-weight:700;color:var(--crimson);margin-top:5px;">
                          Lv.${sc.heroLevel} ${sc.heroTitle} · ${sc.heroTroops}兵 · ${sc.startingCities.length}城
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              </div>
              <div class="form-group">
                <label>選擇草根出身背景</label>
                <div class="origin-cards">
                  ${ORIGINS.map((o) => `
                    <div class="origin-card ${this.draftOrigin === o.id ? 'selected' : ''}" data-origin="${o.id}">
                      <h4>${o.name}</h4>
                      <p>${o.desc}</p>
                      <div class="origin-stats">${o.bonusText}</div>
                    </div>
                  `).join('')}
                </div>
              </div>
              <div class="form-group">
                <label>選擇戰役難度</label>
                <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                  <button type="button" class="btn btn-sm ${this.draftDifficulty === 'easy' ? 'btn-active' : ''}" data-difficulty="easy">🛡 簡單</button>
                  <button type="button" class="btn btn-sm ${this.draftDifficulty === 'normal' ? 'btn-active' : ''}" data-difficulty="normal">⚔ 標準</button>
                  <button type="button" class="btn btn-sm ${this.draftDifficulty === 'hard' ? 'btn-active' : ''}" data-difficulty="hard">🔥 硬核</button>
                  <span style="font-size:12px;color:var(--ink-secondary);">
                    ${this.draftDifficulty === 'easy'
                      ? '初始 +150 金幣・每月稅收 +25%'
                      : this.draftDifficulty === 'hard'
                        ? '初始 -40 金幣・敵國城防徵兵速度 +50%'
                        : '經典平衡體驗，適合多數統帥'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div class="title-actions">
            <div class="save-slots-inline">
              ${slots.length ? slots.map((s) => `
                <button class="btn btn-sm btn-emerald" data-load-slot="${s.id}">
                  📂 繼續：${s.meta.heroName} (Lv.${s.meta.level} · ${s.meta.ownedCities}/15城)
                </button>
              `).join('') : '<span style="font-size:12px;color:var(--ink-muted);">尚無本地存檔，立即展開全新傳奇！</span>'}
            </div>
            <button id="btn-start-game" class="btn btn-primary" style="padding:11px 28px;font-size:16px;">
              ⚔ 拔劍啟程・踏入亂世
            </button>
          </div>
        </div>
      </div>
    `;
  }

  _renderOverworld() {
    const s = this.state;
    const hero = s.generals.find((g) => g.isProtagonist);
    const rank = RANKS[hero.rankIndex || 0];
    const nextRank = getNextRank(hero, s.renown);
    const ownedCities = s.cities.filter((c) => c.factionId === 'player').length;
    const stageInfo = CAMPAIGN_STAGES[Math.min(s.stage - 1, CAMPAIGN_STAGES.length - 1)];
    const armyGens = getPlayerArmyGenerals(s);
    const xpNeed = xpToNextLevel(hero.level);

    let modalHtml = '';
    if (s.pendingEvent) {
      modalHtml = renderStoryEventModal(s.pendingEvent);
    } else if (this.activeModal?.type === 'city') {
      modalHtml = renderCityModal(s, this.activeModal.cityId);
    } else if (this.activeModal?.type === 'generals') {
      modalHtml = renderGeneralsModal(s, this.activeModal.tab || 'roster');
    } else if (this.activeModal?.type === 'diplomacy') {
      modalHtml = renderDiplomacyModal(s);
    } else if (this.activeModal?.type === 'chronicle') {
      modalHtml = renderChronicleModal(s);
    } else if (this.activeModal?.type === 'save') {
      modalHtml = renderSaveModal();
    }

    this.root.innerHTML = `
      <div class="overworld-shell">
        <header class="top-bar">
          <div class="top-bar-group">
            <span class="stage-badge">${stageInfo.title}</span>
            <span class="stat-pill">📅 <strong id="hud-date">${s.year}年${s.month}月${s.day}日</strong></span>
            <span class="stat-pill">💰 <strong id="hud-gold">${s.gold}</strong> 金</span>
            <span class="stat-pill">🏆 名望 <strong id="hud-renown">${s.renown}</strong></span>
            <span class="stat-pill">🏰 領地 <strong id="hud-cities">${ownedCities} / ${s.cities.length}</strong></span>
          </div>

          <div class="top-bar-group">
            <div style="display:flex;gap:4px;">
              <button class="btn btn-sm ${s.speed === 0 ? 'btn-active' : ''}" data-speed="0">⏸ 暫停</button>
              <button class="btn btn-sm ${s.speed === 1 ? 'btn-active' : ''}" data-speed="1">▶ 1x</button>
              <button class="btn btn-sm ${s.speed === 3 ? 'btn-active' : ''}" data-speed="3">⏩ 3x</button>
            </div>
            <button id="btn-open-generals" class="btn btn-sm btn-gold">
              ⚔ 軍團與爵位 ${nextRank?.canPromote ? '🔴' : ''}
            </button>
            <button id="btn-open-tavern" class="btn btn-sm">🍺 酒館 (${s.tavernPool.length})</button>
            <button id="btn-open-diplomacy" class="btn btn-sm">🤝 外交</button>
            <button id="btn-open-chronicle" class="btn btn-sm">🏆 霸業</button>
            <button id="btn-open-save" class="btn btn-sm">💾 存檔</button>
            <button id="btn-toggle-bgm" class="btn btn-sm" title="切換背景音樂">${audioEngine.isBgmEnabled() ? '🎵' : '🔕'}</button>
            <button id="btn-toggle-mute" class="btn btn-sm" title="靜音開關">${audioEngine.isMuted() ? '🔇' : '🔊'}</button>
          </div>
        </header>

        <main class="map-viewport">
          <div class="map-canvas-wrap">
            <canvas id="overworld-canvas" width="${MAP_W}" height="${MAP_H}"></canvas>
            <div class="map-legend">
              ${['player', 'iron_lion', 'frostwolf', 'sunspire', 'emerald_vale', 'silver_eagle'].map((fid) => `
                <span class="legend-item">
                  <span class="legend-dot" style="background:${FACTIONS[fid].color}"></span>
                  ${FACTIONS[fid].shortName}
                </span>
              `).join('')}
            </div>
            <div class="map-overlay-hint">
              點擊地圖上的【☠盜匪】剿匪練級、【營流民】收編兵員、或點擊【🏰城池】查看內政與發動攻城！
            </div>
          </div>
        </main>

        <aside class="sidebar">
          <section class="sidebar-section">
            <h3>
              <span>主帥：${hero.name}</span>
              <span style="font-size:12px;color:#fff4d8;">Lv.${hero.level} ${rank.name}</span>
            </h3>
            <div class="hero-summary">
              <div class="hero-avatar-sm">${renderPortraitSVG(hero.portrait, hero.rankIndex || 0)}</div>
              <div style="display:flex;flex-direction:column;gap:5px;">
                <div class="kv-row"><span>體力</span><span>${hero.hp}/${hero.maxHp}</span></div>
                <div class="progress-bar"><div class="progress-fill hp" style="width:${(hero.hp / hero.maxHp) * 100}%"></div></div>
                <div class="kv-row"><span>帶兵 (${TROOP_TYPES[hero.troopType]?.name})</span><span>${hero.troops}/${hero.maxTroops}</span></div>
                <div class="progress-bar"><div class="progress-fill troops" style="width:${(hero.troops / hero.maxTroops) * 100}%"></div></div>
                <div class="kv-row"><span>升級經驗</span><span>${hero.xp}/${xpNeed}</span></div>
                <div class="progress-bar"><div class="progress-fill xp" style="width:${Math.min(100, (hero.xp / xpNeed) * 100)}%"></div></div>
              </div>
            </div>
            ${nextRank?.canPromote ? `
              <button class="btn btn-sm btn-gold" data-promote-gen="${hero.id}" style="width:100%;margin-top:4px;">
                👑 可晉升【${nextRank.nextRank.name}】！立即封爵增兵
              </button>
            ` : ''}
          </section>

          <section class="sidebar-section">
            <h3>當前階段目標</h3>
            <p style="font-size:12px;line-height:1.5;color:var(--parchment-warm);">${stageInfo.goal}</p>
          </section>

          <section class="sidebar-section">
            <h3>主力出征軍團 (${armyGens.length}/3 將)</h3>
            ${armyGens.map((g) => `
              <div class="kv-row">
                <span>${g.name} (Lv.${g.level})</span>
                <span>${TROOP_TYPES[g.troopType]?.name} ${g.troops}/${g.maxTroops}</span>
              </div>
            `).join('')}
          </section>

          <section class="sidebar-section" style="flex:1;">
            <h3>大陸編年史日誌</h3>
            <div class="log-feed" id="log-feed">
              ${s.logs.slice(0, 14).map((l) => `
                <div class="log-entry ${l.important ? 'important' : ''}">
                  <span style="color:var(--gold-bright);font-size:11px;">[${l.date}]</span> ${l.text}
                </div>
              `).join('')}
            </div>
          </section>
        </aside>

        <footer class="bottom-bar">
          <span id="status-toast">${this.toastMsg || '瓦羅利亞大陸群雄割據——先剿滅周邊盜匪練級封爵，再攻城略地稱帝！'}</span>
          <span>兵種相剋：長槍克騎兵(+40%) · 騎兵克弓弩(+40%) · 弓弩克長槍(+35%) · 盾步減箭傷(-35%)</span>
        </footer>
      </div>
      ${modalHtml}
    `;

    this._bindOverworldCanvasEvents();
  }

  _renderBattle() {
    const eng = this.battleEngine;
    const ctx = this.battleContext;
    const pLead = eng.getLeadGeneral('player');
    const eLead = eng.getLeadGeneral('enemy');
    const pCounts = eng.getSideCounts('player');
    const eCounts = eng.getSideCounts('enemy');

    this.root.innerHTML = `
      <div class="battle-screen">
        <header class="battle-hud">
          <div class="battle-side-hud">
            <div class="hero-avatar-sm">${renderPortraitSVG(pLead.portrait, 2)}</div>
            <div style="display:flex;flex-direction:column;gap:4px;">
              <div style="display:flex;justify-content:space-between;align-items:baseline;">
                <strong class="serif" style="color:#ffe28a;">${pLead.name} (Lv.${pLead.level})</strong>
                <span id="hud-p-troops" style="font-size:13px;color:#82e6a4;font-weight:700;">${pCounts.troops} 兵</span>
              </div>
              <div class="progress-bar"><div id="hud-p-hp" class="progress-fill hp" style="width:${(pLead.hp / pLead.maxHp) * 100}%"></div></div>
              <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--parchment-dark);">
                <span id="hud-p-mp-txt">技力 ${Math.floor(pLead.mp)}/${pLead.maxMp}</span>
                <span>陣型：${FORMATIONS[eng.playerFormation].name}</span>
              </div>
              <div class="progress-bar"><div id="hud-p-mp" class="progress-fill mp" style="width:${(pLead.mp / pLead.maxMp) * 100}%"></div></div>
            </div>
          </div>

          <div class="battle-center-hud">
            <div style="font-size:11px;color:var(--parchment-dark);">${ctx.title}</div>
            <div id="battle-timer" class="battle-timer">${Math.ceil(eng.timeRemaining)}s</div>
            <div style="display:flex;gap:4px;">
              <button class="btn btn-sm ${eng.paused ? 'btn-active' : ''}" data-battle-speed="0">⏸</button>
              <button class="btn btn-sm ${!eng.paused && eng.speed === 1 ? 'btn-active' : ''}" data-battle-speed="1">1x</button>
              <button class="btn btn-sm ${!eng.paused && eng.speed === 2 ? 'btn-active' : ''}" data-battle-speed="2">2x</button>
            </div>
          </div>

          <div class="battle-side-hud enemy">
            <div style="display:flex;flex-direction:column;gap:4px;">
              <div style="display:flex;justify-content:space-between;align-items:baseline;">
                <span id="hud-e-troops" style="font-size:13px;color:#ff948a;font-weight:700;">${eCounts.troops} 兵</span>
                <strong class="serif" style="color:#a8d5ff;">${eLead.name} (Lv.${eLead.level})</strong>
              </div>
              <div class="progress-bar"><div id="hud-e-hp" class="progress-fill hp" style="width:${(eLead.hp / eLead.maxHp) * 100}%"></div></div>
              <div style="font-size:11px;color:var(--parchment-dark);">
                敵軍兵種：${TROOP_TYPES[eLead.troopType]?.name || '敵軍'}
              </div>
            </div>
            <div class="hero-avatar-sm">${renderPortraitSVG(eLead.portrait, 3)}</div>
          </div>
        </header>

        <main class="battle-canvas-container">
          <canvas id="battle-canvas" width="${BATTLE_WIDTH}" height="${BATTLE_HEIGHT}"></canvas>
          <div id="skill-cutin-wrap"></div>
        </main>

        <footer class="battle-controls">
          <div class="control-group">
            <span class="control-group-title">全軍與武將指令</span>
            <div class="control-btn-row">
              <button class="btn btn-sm ${eng.playerOrder === 'charge' ? 'btn-active' : ''}" data-battle-order="charge">⚔ 全軍突擊</button>
              <button class="btn btn-sm ${eng.playerOrder === 'hold' ? 'btn-active' : ''}" data-battle-order="hold">🛡 堅守陣線</button>
              <button class="btn btn-sm ${eng.playerOrder === 'flank' ? 'btn-active' : ''}" data-battle-order="flank">🏹 分兵包抄</button>
              <button class="btn btn-sm ${eng.playerOrder === 'snipe_general' ? 'btn-active' : ''}" data-battle-order="snipe_general" title="我方武將與騎兵集中突擊敵軍主帥">🎯 斬首突擊</button>
              <button class="btn btn-sm ${eng.playerGeneralOrder === 'attack' ? 'btn-emerald' : ''}" data-battle-gen-order="${eng.playerGeneralOrder === 'attack' ? 'hold' : 'attack'}">
                ${eng.playerGeneralOrder === 'attack' ? '🐴 武將出擊中' : '🏰 武將退守中'}
              </button>
              <button class="btn btn-sm btn-primary" data-battle-order="retreat">🏳 撤退</button>
            </div>
          </div>

          <div class="control-group">
            <span class="control-group-title">即時陣型切換</span>
            <div class="control-btn-row">
              ${Object.values(FORMATIONS).map((f) => `
                <button class="btn btn-sm ${eng.playerFormation === f.id ? 'btn-active' : ''}" data-battle-form="${f.id}" title="${f.desc}">
                  ${f.name}
                </button>
              `).join('')}
            </div>
          </div>

          <div class="control-group">
            <span class="control-group-title">武將必殺技（消耗技力 MP）</span>
            <div class="control-btn-row">
              ${pLead.skills.map((skId) => {
                const sk = SKILLS[skId];
                if (!sk) return '';
                const cd = pLead.cooldowns[skId] || 0;
                const ready = pLead.alive && pLead.mp >= sk.mpCost && cd <= 0;
                return `
                  <button class="btn btn-sm btn-gold" ${ready ? '' : 'disabled'} data-cast-skill="${skId}" title="${sk.desc}">
                    ⚡ ${sk.name} (${sk.mpCost}MP)
                  </button>
                `;
              }).join('')}
              <button id="btn-battle-duel" class="btn btn-sm btn-primary" ${eng.canTriggerDuel() ? '' : 'disabled'} data-battle-duel="1" title="與敵軍主將進行一騎討單挑（每場限用一次）">
                ⚔ 武將單挑
              </button>
              <button id="btn-battle-combo" class="btn btn-sm btn-emerald" ${eng.canCastComboSkill() ? '' : 'disabled'} data-battle-combo="1" title="需至少 2 名存活我方武將與 60 MP（每場限用一次）">
                🔥 雙將合擊 (60MP)
              </button>
              <button id="btn-battle-autoskill" class="btn btn-sm ${eng.isAutoSkill() ? 'btn-active' : ''}" data-battle-autoskill="1" title="開啟後我方主帥將自動施放武將必殺技">
                🤖 自動放技：${eng.isAutoSkill() ? '開' : '關'}
              </button>
            </div>
          </div>
        </footer>
      </div>
      ${this.postBattleReport ? renderPostBattleModal(this.postBattleReport) : ''}
    `;
  }

  _renderVictory() {
    const s = this.state;
    const hero = s.generals.find((g) => g.isProtagonist);
    this.root.innerHTML = `
      <div class="victory-screen">
        <div class="title-card parchment-panel" style="max-width:740px;text-align:center;">
          <div class="title-crest">VALORIA UNIFIED · IMPERIAL CORONATION</div>
          <h1 style="font-size:36px;color:var(--crimson);">👑 大陸一統・登基稱帝 👑</h1>
          <div style="width:150px;margin:0 auto;" class="portrait-frame">
            ${renderPortraitSVG('protagonist', 7)}
          </div>
          <p class="event-text">
            西元 ${s.year} 年 ${s.month} 月，昔日僅帶著五名邊境民兵的無名小卒「<strong>${hero.name}</strong>」，歷經無數血戰與權謀，終於攻克瓦羅利亞大陸全部 15 座城池，終結五大王國百年紛爭，戴上統一帝國的黃金皇冠！
          </p>
          <div class="grid-3">
            <div class="parchment-card"><h4>最終等級與兵力</h4><strong>Lv.${hero.level} (${hero.maxTroops} 兵上限)</strong></div>
            <div class="parchment-card"><h4>戰績統計</h4><strong>勝 ${s.battlesWon} 場 / 敗 ${s.battlesLost} 場</strong></div>
            <div class="parchment-card"><h4>招賢與俘將</h4><strong>招募 ${s.generalsRecruited} 名武將</strong></div>
          </div>
          <div>
            <button id="btn-return-title" class="btn btn-gold" style="padding:12px 32px;font-size:16px;">返回主選單・再啟新傳奇</button>
          </div>
        </div>
      </div>
    `;
  }
}
