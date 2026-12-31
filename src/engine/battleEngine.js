/**
 * 2D 橫向即時軍團戰場引擎（仿《三國群英傳》千人戰核心模擬 + HTML5 Canvas 渲染）
 * 支援半即時指令（全軍突擊/堅守/包抄/武將出擊/撤退）、4 種陣型、兵種相剋、弓箭彈道與華麗武將技粒子特效
 */

import { FORMATIONS, getCounterMultiplier, SKILLS, TROOP_TYPES } from '../data/ranksAndTroops.js';

export const BATTLE_WIDTH = 1200;
export const BATTLE_HEIGHT = 480;
const GROUND_TOP = 155;
const GROUND_BOTTOM = 445;

const BIOME_PALETTES = {
  plains:   { sky1: '#597899', sky2: '#d9c59a', hill: '#5c6b42', ground1: '#7c874e', ground2: '#5d6639' },
  snow:     { sky1: '#49637d', sky2: '#c5d6e6', hill: '#7d8fa1', ground1: '#d2dce6', ground2: '#aebdcc' },
  desert:   { sky1: '#8c6642', sky2: '#ebd09b', hill: '#b88c4f', ground1: '#d9b26f', ground2: '#bd924d' },
  forest:   { sky1: '#3d5e52', sky2: '#a8bfa8', hill: '#2f4f38', ground1: '#4c6e46', ground2: '#375232' },
  mountain: { sky1: '#4e5563', sky2: '#b3b8c2', hill: '#5e626b', ground1: '#787368', ground2: '#5c574e' },
};

export const WEATHER_INFO = {
  clear: {
    id: 'clear',
    name: '晴朗',
    icon: '☀️',
    desc: '天高氣爽，各兵種發揮常態戰力',
    rangedMult: 1.0,
    cavSpeedMult: 1.0,
  },
  rain: {
    id: 'rain',
    name: '豪雨',
    icon: '🌧️',
    desc: '弓弦受潮，遠程傷害 -20%',
    rangedMult: 0.80,
    cavSpeedMult: 1.0,
  },
  fog: {
    id: 'fog',
    name: '濃霧',
    icon: '🌫️',
    desc: '能見度低，騎兵衝鋒移速 -12%',
    rangedMult: 1.0,
    cavSpeedMult: 0.88,
  },
  wind: {
    id: 'wind',
    name: '疾風',
    icon: '💨',
    desc: '強風助勢，遠程傷害 +15%',
    rangedMult: 1.15,
    cavSpeedMult: 1.0,
  },
};

function pickRandomWeather() {
  const r = Math.random();
  if (r < 0.50) return 'clear';
  if (r < 0.70) return 'rain';
  if (r < 0.85) return 'fog';
  return 'wind';
}

export class BattleEngine {
  constructor({
    playerGenerals,
    enemyGenerals,
    biome = 'plains',
    initialFormation = 'square',
    isSiege = false,
    weather = null,
    bondBonuses = null,
    onSkillCast = null,
    onSfx = null,
  }) {
    this.biome = biome;
    this.isSiege = Boolean(isSiege);
    this.weather = weather && WEATHER_INFO[weather] ? weather : pickRandomWeather();
    this.weatherInfo = WEATHER_INFO[this.weather];
    this.bondBonuses = {
      atkMult: Number.isFinite(bondBonuses?.atkMult) ? bondBonuses.atkMult : 1.0,
      hpMult: Number.isFinite(bondBonuses?.hpMult) ? bondBonuses.hpMult : 1.0,
      rangedMult: Number.isFinite(bondBonuses?.rangedMult) ? bondBonuses.rangedMult : 1.0,
      cavSpeedMult: Number.isFinite(bondBonuses?.cavSpeedMult) ? bondBonuses.cavSpeedMult : 1.0,
      startMpBonus: Number.isFinite(bondBonuses?.startMpBonus) ? bondBonuses.startMpBonus : 0,
    };
    this.onSkillCast = onSkillCast;
    this.onSfx = onSfx;

    this.timeRemaining = 99;
    this.elapsed = 0;
    this.paused = false;
    this.speed = 1;
    this.finished = false;
    this.winner = null; // 'player' | 'enemy' | 'retreat'

    this.playerOrder = 'charge'; // 'charge' | 'hold' | 'flank' | 'snipe_general' | 'retreat'
    this.playerGeneralOrder = 'attack'; // 'attack' | 'hold'
    this.playerFormation = initialFormation;
    this.enemyFormation = 'square';

    this.playerMorale = 75;
    this.enemyMorale = 75;

    this.trebuchet = this.isSiege
      ? { x: 58, y: 215, cooldown: 6.5, interval: 6.5, armAnim: 0 }
      : null;

    this.watchtower = this.isSiege
      ? { x: 1125, y: 260, hp: 320, maxHp: 320, alive: true, cooldown: 2.2, interval: 2.4 }
      : null;
    this._watchtowerHitFlash = 0;

    this._weatherSeeds = Array.from({ length: 90 }, (_, i) => ({
      x: ((i * 0.61803398875) % 1) * BATTLE_WIDTH,
      y: ((i * 0.38196601125 + (i % 7) * 0.13) % 1) * BATTLE_HEIGHT,
      len: 11 + (i % 5) * 3,
      speed: 0.85 + (i % 4) * 0.14,
    }));

    this.projectiles = [];
    this.particles = [];
    this.floatingTexts = [];
    this.activeCutIn = null; // { name, skillName, side, timer }
    this.screenShake = 0;
    this.duelUsed = false;
    this.comboUsed = false;
    this.autoSkill = false;

    this.playerSoldiersKilled = 0;
    this.enemySoldiersKilled = 0;

    this.units = [];
    this.generals = {
      player: [],
      enemy: [],
    };

    this._spawnSide('player', playerGenerals);
    this._spawnSide('enemy', enemyGenerals);
  }

  _spawnSide(side, genList) {
    const isLeft = side === 'player';
    const baseGenX = isLeft ? 130 : BATTLE_WIDTH - 130;
    const baseTroopX = isLeft ? 235 : BATTLE_WIDTH - 235;
    const countGens = genList.length;
    const bond = isLeft ? this.bondBonuses : null;
    const hpMult = bond ? bond.hpMult : 1.0;
    const atkMult = bond ? bond.atkMult : 1.0;
    const rangedMult = bond ? bond.rangedMult : 1.0;
    const cavSpeedMult = bond ? bond.cavSpeedMult : 1.0;
    const startMpBonus = bond ? bond.startMpBonus : 0;

    genList.forEach((g, idx) => {
      const yOffset = countGens === 1 ? 0 : (idx - (countGens - 1) / 2) * 85;
      const gy = 300 + yOffset;
      const troopDef = TROOP_TYPES[g.troopType] || TROOP_TYPES.militia;
      const scaledMaxHp = Math.round(g.maxHp * hpMult);
      const scaledHp = Math.min(scaledMaxHp, Math.round((g.hp || g.maxHp) * hpMult));
      const baseStartMp = Math.max(20, g.mp || 25);

      const genUnit = {
        id: `${side}_gen_${g.id}`,
        sourceId: g.id,
        name: g.name,
        portrait: g.portrait,
        side,
        isGeneral: true,
        level: g.level,
        might: g.might,
        intellect: g.intellect,
        leadership: g.leadership,
        skills: g.skills && g.skills.length ? [...g.skills] : ['power_strike'],
        cooldowns: {},
        x: baseGenX,
        y: gy,
        hp: scaledHp,
        maxHp: scaledMaxHp,
        mp: Math.min(g.maxMp, baseStartMp + startMpBonus),
        maxMp: g.maxMp,
        atk: (18 + g.might * 0.45 + g.level * 1.4) * atkMult,
        def: 8 + g.might * 0.18 + g.level * 0.6,
        speed: 78,
        range: 42,
        atkCooldown: 0,
        atkInterval: 0.72,
        troopType: troopDef.id,
        category: 'general',
        color: isLeft ? '#c93838' : '#356799',
        alive: true,
        hitFlash: 0,
        swingAnim: 0,
        buffTimer: 0,
        initialTroops: g.troops,
        kills: 0,
        damageDealt: 0,
        skillsCast: 0,
      };
      this.generals[side].push(genUnit);
      this.units.push(genUnit);

      // Spawn soldiers (max 42 visual sprites per general for silky 60fps even with 200 troops)
      const totalTroops = Math.max(0, Math.floor(g.troops || 0));
      const spriteCount = Math.min(42, totalTroops);
      if (spriteCount > 0) {
        const soldiersPerSprite = totalTroops / spriteCount;
        const rows = Math.max(3, Math.ceil(Math.sqrt(spriteCount * 1.4)));
        const soldierAtkMult = atkMult * (troopDef.category === 'ranged' ? rangedMult : 1.0);
        const soldierSpeedMult = troopDef.category === 'cavalry' ? cavSpeedMult : 1.0;
        for (let i = 0; i < spriteCount; i++) {
          const col = Math.floor(i / rows);
          const row = i % rows;
          const sx = baseTroopX + (isLeft ? col * 18 : -col * 18) + (Math.random() - 0.5) * 8;
          const sy = GROUND_TOP + 22 + ((row + 0.5) / rows) * (GROUND_BOTTOM - GROUND_TOP - 44) + (Math.random() - 0.5) * 14;
          const soldierMaxHp = troopDef.hp * soldiersPerSprite * hpMult;
          this.units.push({
            id: `${side}_s_${g.id}_${i}`,
            ownerGenId: g.id,
            side,
            isGeneral: false,
            troopType: troopDef.id,
            category: troopDef.category,
            weapon: troopDef.weapon,
            color: troopDef.color,
            soldiersPerSprite,
            hp: soldierMaxHp,
            maxHp: soldierMaxHp,
            atk: troopDef.atk * Math.pow(soldiersPerSprite, 0.75) * soldierAtkMult,
            def: troopDef.def,
            speed: troopDef.speed * soldierSpeedMult,
            range: troopDef.range,
            atkCooldown: Math.random() * 0.6,
            atkInterval: troopDef.category === 'ranged' ? 1.45 : 0.95,
            x: sx,
            y: Math.max(GROUND_TOP, Math.min(GROUND_BOTTOM, sy)),
            alive: true,
            hitFlash: 0,
            swingAnim: 0,
            flankDir: i % 2 === 0 ? -1 : 1,
          });
        }
      }
    });
  }

  getSideCounts(side) {
    let troops = 0;
    let aliveGenerals = 0;
    for (const u of this.units) {
      if (!u.alive || u.side !== side) continue;
      if (u.isGeneral) aliveGenerals += 1;
      else troops += u.soldiersPerSprite;
    }
    return { troops: Math.round(troops), aliveGenerals };
  }

  getLeadGeneral(side) {
    return this.generals[side].find((g) => g.alive) || this.generals[side][0];
  }

  setOrder(order) {
    if (!['charge', 'hold', 'flank', 'snipe_general', 'retreat'].includes(order)) return;
    this.playerOrder = order;
    if (order === 'retreat') {
      this.playerGeneralOrder = 'hold';
    } else if (order === 'snipe_general') {
      this.playerGeneralOrder = 'attack';
    }
  }

  setAutoSkill(enabled) {
    this.autoSkill = Boolean(enabled);
  }

  isAutoSkill() {
    return this.autoSkill;
  }

  setGeneralOrder(order) {
    this.playerGeneralOrder = order;
  }

  setFormation(formationId) {
    if (FORMATIONS[formationId]) {
      this.playerFormation = formationId;
    }
  }

  getMorale() {
    return {
      player: Math.round(this.playerMorale),
      enemy: Math.round(this.enemyMorale),
    };
  }

  getWeatherInfo() {
    return WEATHER_INFO[this.weather] || WEATHER_INFO.clear;
  }

  _adjustMorale(side, delta) {
    if (side === 'player') {
      this.playerMorale = Math.max(0, Math.min(100, this.playerMorale + delta));
    } else if (side === 'enemy') {
      this.enemyMorale = Math.max(0, Math.min(100, this.enemyMorale + delta));
    }
  }

  _getMoraleAttackMult(side) {
    const morale = side === 'player' ? this.playerMorale : this.enemyMorale;
    if (morale >= 85) return 1.12;
    if (morale <= 25) return 0.85;
    return 1.0;
  }

  castSkill(side, skillId) {
    const caster = this.getLeadGeneral(side);
    const skill = SKILLS[skillId];
    if (!caster || !caster.alive || !skill) return false;
    if (caster.mp < skill.mpCost || (caster.cooldowns[skillId] || 0) > 0) return false;

    caster.mp -= skill.mpCost;
    caster.cooldowns[skillId] = skill.cooldown;
    caster.skillsCast = (caster.skillsCast || 0) + 1;
    this._adjustMorale(side, 10);
    this.activeCutIn = { name: caster.name, skillName: skill.name, side, timer: 1.55 };
    this.screenShake = 0.45;
    if (this.onSkillCast) this.onSkillCast(caster, skill);
    if (this.onSfx) this.onSfx('skill');

    const enemySide = side === 'player' ? 'enemy' : 'player';
    const enemies = this.units.filter((u) => u.alive && u.side === enemySide);
    const allies = this.units.filter((u) => u.alive && u.side === side);
    const enemyForm = FORMATIONS[side === 'player' ? this.enemyFormation : this.playerFormation];
    const skillResist = enemyForm?.skillResist || 1.0;

    if (skill.type === 'buff_heal' || skill.type === 'global_ultimate') {
      for (const a of allies) {
        const heal = Math.floor(a.maxHp * (skill.healPct || 0.2));
        a.hp = Math.min(a.maxHp, a.hp + heal);
        if (a.isGeneral) a.buffTimer = skill.duration || 6;
        this._spawnParticle(a.x, a.y - 12, '#6be696', 4, 0.7);
      }
      this._spawnFloatingText(caster.x, caster.y - 45, `+全軍鼓舞`, '#7ff0a5');
    }

    if (skill.power) {
      const baseDmg = (34 + caster.might * 0.65 + caster.intellect * 0.75 + caster.level * 4) * skill.power * skillResist;
      let centerX = caster.x + (side === 'player' ? 180 : -180);
      let centerY = caster.y;

      if (skill.type === 'aoe_field' || skill.type === 'global_strike' || skill.type === 'global_ultimate') {
        if (enemies.length > 0) {
          centerX = enemies.reduce((s, e) => s + e.x, 0) / enemies.length;
          centerY = enemies.reduce((s, e) => s + e.y, 0) / enemies.length;
        }
      } else if (skill.type === 'around_general') {
        centerX = caster.x;
        centerY = caster.y;
      }

      // Visual bursts
      for (let i = 0; i < 36; i++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = Math.random() * (skill.radius * 0.75);
        this._spawnParticle(centerX + Math.cos(ang) * rad, centerY + Math.sin(ang) * rad * 0.55, skill.color, 5 + Math.random() * 5, 0.85);
      }

      for (const e of enemies) {
        const dist = Math.hypot(e.x - centerX, (e.y - centerY) * 1.4);
        const hit = skill.type === 'line_sweep'
          ? Math.abs(e.y - centerY) < 120
          : dist <= skill.radius;
        if (hit) {
          const dmg = Math.max(12, Math.floor(baseDmg * (e.isGeneral ? 0.85 : 1.35)));
          this._applyDamage(caster, e, dmg, true);
        }
      }

      if (side === 'player' && this.isSiege && this.watchtower && this.watchtower.alive) {
        const wtDist = Math.hypot(this.watchtower.x - centerX, (this.watchtower.y - centerY) * 1.4);
        const wtHit = skill.type === 'line_sweep'
          ? Math.abs(this.watchtower.y - centerY) < 120
          : wtDist <= skill.radius + 45;
        if (wtHit) {
          const wtDmg = Math.max(16, Math.floor(baseDmg * 1.1));
          this._damageWatchtower(wtDmg, caster);
        }
      }
    }

    return true;
  }

  canTriggerDuel() {
    if (this.finished || this.duelUsed) return false;
    const pGen = this.getLeadGeneral('player');
    const eGen = this.getLeadGeneral('enemy');
    return Boolean(pGen && pGen.alive && eGen && eGen.alive);
  }

  triggerDuel() {
    if (!this.canTriggerDuel()) return { ok: false };
    const pGen = this.getLeadGeneral('player');
    const eGen = this.getLeadGeneral('enemy');
    if (!pGen || !eGen || !pGen.alive || !eGen.alive) return { ok: false };

    this.duelUsed = true;

    const moraleBonus = (this.playerMorale - 50) * 0.2;
    const pScore = (pGen.might || 0) + (pGen.level || 1) * 2.5 + moraleBonus + (Math.random() - 0.5) * 10;
    const eScore = (eGen.might || 0) + (eGen.level || 1) * 2.5 + (Math.random() - 0.5) * 10;
    const playerWins = pScore >= eScore;
    const winner = playerWins ? pGen : eGen;
    const loser = playerWins ? eGen : pGen;

    // Both generals lunge toward center and clash with sparks
    const midX = Math.max(120, Math.min(BATTLE_WIDTH - 120, (pGen.x + eGen.x) * 0.5));
    const midY = Math.max(GROUND_TOP + 20, Math.min(GROUND_BOTTOM - 20, (pGen.y + eGen.y) * 0.5));
    pGen.x = Math.max(25, midX - 24);
    pGen.y = midY;
    eGen.x = Math.min(BATTLE_WIDTH - 25, midX + 24);
    eGen.y = midY;
    pGen.swingAnim = 0.45;
    eGen.swingAnim = 0.45;

    const sparkColors = ['#fff2a6', '#ffd24c', '#ff9b30', '#ffffff'];
    for (let i = 0; i < 28; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.random() * 28;
      this._spawnParticle(
        midX + Math.cos(ang) * rad,
        midY - 14 + Math.sin(ang) * rad * 0.6,
        sparkColors[i % sparkColors.length],
        3 + Math.random() * 4,
        0.45 + Math.random() * 0.35
      );
    }

    const dmgDealt = Math.floor(loser.maxHp * 0.38);
    const counterDmg = Math.floor(winner.maxHp * 0.12);
    this._applyDamage(winner, loser, dmgDealt, true);
    this._applyDamage(loser, winner, counterDmg, false);

    this._adjustMorale(winner.side, 18);
    this._adjustMorale(loser.side, -18);

    this.activeCutIn = {
      name: winner.name,
      skillName: '武將單挑・一騎討！',
      side: winner.side,
      timer: 1.8,
    };
    this.screenShake = Math.max(this.screenShake, 0.55);
    this._spawnFloatingText(midX, midY - 42, '一騎討！', '#ffe27a');
    if (this.onSfx) this.onSfx('skill');

    return {
      ok: true,
      winnerSide: winner.side,
      winnerName: winner.name,
      loserName: loser.name,
      dmgDealt,
    };
  }

  canCastComboSkill() {
    if (this.finished || this.comboUsed) return false;
    const alivePlayerGens = this.generals.player.filter((g) => g.alive);
    if (alivePlayerGens.length < 2) return false;
    const lead = this.getLeadGeneral('player');
    return Boolean(lead && lead.alive && lead.mp >= 60);
  }

  castComboSkill() {
    if (!this.canCastComboSkill()) return false;
    const alivePlayerGens = this.generals.player.filter((g) => g.alive);
    const lead = this.getLeadGeneral('player');
    const partner = alivePlayerGens.find((g) => g !== lead) || alivePlayerGens[1];
    if (!lead || !lead.alive || lead.mp < 60) return false;

    lead.mp -= 60;
    this.comboUsed = true;
    lead.skillsCast = (lead.skillsCast || 0) + 1;

    const enemies = this.units.filter((u) => u.alive && u.side === 'enemy');
    const allies = this.units.filter((u) => u.alive && u.side === 'player');
    const enemyForm = FORMATIONS[this.enemyFormation];
    const skillResist = enemyForm?.skillResist || 1.0;

    // Battlefield-wide heavy AOE damage to all alive enemies
    const combinedStat =
      (lead.might || 0) +
      (lead.intellect || 0) +
      (partner ? (partner.might || 0) + (partner.intellect || 0) : 0);
    const combinedLevel = (lead.level || 1) + (partner ? (partner.level || 1) : 0);
    const baseDmg = (70 + combinedStat * 0.55 + combinedLevel * 3.5) * skillResist;
    for (const e of enemies) {
      const dmg = Math.max(30, Math.floor(baseDmg * (e.isGeneral ? 0.95 : 1.5)));
      this._applyDamage(lead, e, dmg, true);
    }
    if (this.isSiege && this.watchtower && this.watchtower.alive) {
      const wtDmg = Math.max(40, Math.floor(baseDmg * 1.25));
      this._damageWatchtower(wtDmg, lead);
    }

    // Heal all alive player units by 15% maxHp
    for (const a of allies) {
      const heal = Math.floor(a.maxHp * 0.15);
      a.hp = Math.min(a.maxHp, a.hp + heal);
      if (a.isGeneral) a.buffTimer = Math.max(a.buffTimer, 6);
    }

    this._adjustMorale('player', 15);

    // Spawn 50 golden shockwave particles across the battlefield
    const goldColors = ['#fff4b8', '#ffd94a', '#ffb703', '#ffe57f', '#f59e0b'];
    const centerX = enemies.length > 0
      ? enemies.reduce((s, e) => s + e.x, 0) / enemies.length
      : BATTLE_WIDTH * 0.55;
    const centerY = enemies.length > 0
      ? enemies.reduce((s, e) => s + e.y, 0) / enemies.length
      : (GROUND_TOP + GROUND_BOTTOM) * 0.5;
    for (let i = 0; i < 50; i++) {
      const ang = (i / 50) * Math.PI * 2 + Math.random() * 0.15;
      const rad = 25 + Math.random() * 240;
      this._spawnParticle(
        Math.max(20, Math.min(BATTLE_WIDTH - 20, centerX + Math.cos(ang) * rad)),
        Math.max(GROUND_TOP, Math.min(GROUND_BOTTOM, centerY + Math.sin(ang) * rad * 0.45)),
        goldColors[i % goldColors.length],
        5 + Math.random() * 5,
        0.9 + Math.random() * 0.35
      );
    }

    this.activeCutIn = {
      name: '雙將合擊',
      skillName: '鐵血合擊・破軍天翔',
      side: 'player',
      timer: 2.0,
    };
    this.screenShake = Math.max(this.screenShake, 0.7);
    this._spawnFloatingText(lead.x, lead.y - 45, '鐵血合擊！', '#ffd94a');
    if (this.onSfx) this.onSfx('skill');

    return true;
  }

  _resolveGeneralForUnit(unit) {
    if (!unit || !unit.side) return null;
    if (unit.isGeneral) return unit;
    if (unit.ownerGenId && this.generals[unit.side]) {
      return this.generals[unit.side].find((g) => g.sourceId === unit.ownerGenId) || null;
    }
    return null;
  }

  _damageWatchtower(rawDmg, attacker = null) {
    if (!this.isSiege || !this.watchtower || !this.watchtower.alive) return;
    const dmg = Math.max(1, Math.round(rawDmg));
    this.watchtower.hp = Math.max(0, this.watchtower.hp - dmg);
    this._watchtowerHitFlash = 0.18;
    this._spawnFloatingText(this.watchtower.x, this.watchtower.y - 68, `-${dmg}`, '#ffb86c');

    const attackerGen = this._resolveGeneralForUnit(attacker);
    if (attackerGen) {
      attackerGen.damageDealt = (attackerGen.damageDealt || 0) + dmg;
    }

    if (this.watchtower.hp <= 0) {
      this.watchtower.hp = 0;
      this.watchtower.alive = false;
      this._adjustMorale('player', 8);
      this.screenShake = Math.max(this.screenShake, 0.45);
      const collapseColors = ['#7a5c3c', '#5e452b', '#8d867e', '#635d57', '#ff9642'];
      for (let i = 0; i < 30; i++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = Math.random() * 28;
        this._spawnParticle(
          this.watchtower.x + Math.cos(ang) * rad,
          this.watchtower.y - 24 + Math.sin(ang) * rad * 0.7,
          collapseColors[i % collapseColors.length],
          3.5 + Math.random() * 4.5,
          0.65 + Math.random() * 0.45
        );
      }
      this._spawnFloatingText(this.watchtower.x, this.watchtower.y - 76, '箭塔摧毀！', '#ffe27a');
    }
  }

  _applyDamage(attacker, target, rawDmg, isSkill = false) {
    if (!target.alive) return;
    target.hp -= rawDmg;
    target.hitFlash = 0.16;

    const attackerGen = this._resolveGeneralForUnit(attacker);
    if (attackerGen && rawDmg > 0) {
      attackerGen.damageDealt = (attackerGen.damageDealt || 0) + rawDmg;
    }

    if (isSkill || target.isGeneral || Math.random() < 0.12) {
      this._spawnFloatingText(target.x, target.y - 24, `-${Math.round(rawDmg)}`, isSkill ? '#ffe07d' : '#ff7b6b');
    }

    if (target.hp <= 0) {
      target.hp = 0;
      target.alive = false;
      const killerSide = target.side === 'player' ? 'enemy' : 'player';
      if (attackerGen && attackerGen.side !== target.side) {
        attackerGen.kills = (attackerGen.kills || 0) + (target.isGeneral ? 1 : (target.soldiersPerSprite || 1));
      }
      if (target.isGeneral) {
        this._adjustMorale(killerSide, 15);
        this._adjustMorale(target.side, -15);
      } else {
        if (target.side === 'enemy') this.enemySoldiersKilled += target.soldiersPerSprite;
        else this.playerSoldiersKilled += target.soldiersPerSprite;
        this._adjustMorale(killerSide, 1.5);
        this._adjustMorale(target.side, -1.5);
      }
      for (let i = 0; i < (target.isGeneral ? 20 : 6); i++) {
        this._spawnParticle(target.x, target.y, target.side === 'player' ? '#d9534f' : '#5bc0de', 3 + Math.random() * 3, 0.55);
      }
    }
  }

  _spawnParticle(x, y, color, size, life) {
    this.particles.push({
      x, y, color, size, life, maxLife: life,
      vx: (Math.random() - 0.5) * 110,
      vy: -30 - Math.random() * 90,
    });
  }

  _spawnDustParticle(x, y, dirX = 1) {
    if (this.particles.length >= 240) return;
    const dustColor = this.biome === 'snow'
      ? '#dce7f2'
      : this.biome === 'desert'
        ? '#e0c28b'
        : this.biome === 'forest'
          ? '#a8ad95'
          : '#c9bba0';
    this.particles.push({
      x: x + (Math.random() - 0.5) * 6,
      y: y + (Math.random() - 0.5) * 3,
      color: dustColor,
      size: 2.8 + Math.random() * 2.6,
      life: 0.42 + Math.random() * 0.2,
      maxLife: 0.62,
      vx: -dirX * (18 + Math.random() * 22) + (Math.random() - 0.5) * 10,
      vy: -10 - Math.random() * 14,
      isDust: true,
    });
  }

  _spawnFloatingText(x, y, text, color) {
    if (this.floatingTexts.length > 32) this.floatingTexts.shift();
    this.floatingTexts.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
  }

  step(rawDt) {
    if (this.paused || this.finished) return;
    const dt = Math.min(0.05, rawDt) * this.speed;
    this.elapsed += dt;
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);

    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt);
    if (this.activeCutIn) {
      this.activeCutIn.timer -= dt;
      if (this.activeCutIn.timer <= 0) this.activeCutIn = null;
    }

    // Regenerate MP & tick skill cooldowns + AI enemy skill casting
    for (const side of ['player', 'enemy']) {
      for (const g of this.generals[side]) {
        if (!g.alive) continue;
        g.mp = Math.min(g.maxMp, g.mp + (3.2 + g.intellect * 0.045) * dt);
        if (g.buffTimer > 0) g.buffTimer = Math.max(0, g.buffTimer - dt);
        for (const k of Object.keys(g.cooldowns)) {
          g.cooldowns[k] = Math.max(0, g.cooldowns[k] - dt);
        }
        // Enemy AI auto-casts skills
        if (side === 'enemy' && Math.random() < dt * 0.45) {
          const ready = g.skills.filter((sk) => SKILLS[sk] && g.mp >= SKILLS[sk].mpCost && !(g.cooldowns[sk] > 0));
          if (ready.length > 0) {
            this.castSkill('enemy', ready[ready.length - 1]);
          }
        }
      }
    }

    // Player Auto-Skill AI: prioritize combo skill, otherwise highest-cost ready skill
    if (this.autoSkill && this.units.some((u) => u.alive && u.side === 'enemy')) {
      if (this.canCastComboSkill()) {
        this.castComboSkill();
      } else {
        const lead = this.getLeadGeneral('player');
        if (lead && lead.alive) {
          const ready = lead.skills
            .filter((sk) => SKILLS[sk] && lead.mp >= SKILLS[sk].mpCost && !(lead.cooldowns[sk] > 0))
            .sort((a, b) => SKILLS[b].mpCost - SKILLS[a].mpCost);
          if (ready.length > 0) {
            this.castSkill('player', ready[0]);
          }
        }
      }
    }

    const playerAlive = this.units.filter((u) => u.alive && u.side === 'player');
    const enemyAlive = this.units.filter((u) => u.alive && u.side === 'enemy');

    // Check victory / defeat / retreat
    const pCounts = this.getSideCounts('player');
    const eCounts = this.getSideCounts('enemy');
    if (eCounts.aliveGenerals === 0 && eCounts.troops <= 0) {
      this.finished = true;
      this.winner = 'player';
      return;
    }
    if (pCounts.aliveGenerals === 0 && pCounts.troops <= 0) {
      this.finished = true;
      this.winner = 'enemy';
      return;
    }
    if (this.playerOrder === 'retreat') {
      const lead = this.getLeadGeneral('player');
      if (!lead || lead.x <= 42) {
        this.finished = true;
        this.winner = 'retreat';
        return;
      }
    }
    if (this.timeRemaining <= 0) {
      this.finished = true;
      this.winner = pCounts.troops + pCounts.aliveGenerals * 25 >= eCounts.troops + eCounts.aliveGenerals * 25 ? 'player' : 'enemy';
      return;
    }

    // Siege trebuchet auto-fire (~every 6.5s while player has alive units and enemies remain)
    if (this.isSiege && this.trebuchet) {
      if (this.trebuchet.armAnim > 0) {
        this.trebuchet.armAnim = Math.max(0, this.trebuchet.armAnim - dt);
      }
      if (playerAlive.length > 0 && enemyAlive.length > 0) {
        this.trebuchet.cooldown -= dt;
        if (this.trebuchet.cooldown <= 0) {
          this.trebuchet.cooldown = this.trebuchet.interval;
          this._fireTrebuchet(playerAlive, enemyAlive);
        }
      }
    }

    // Siege defense watchtower auto-fire (every 2.4s at nearest player unit within range 520)
    if (this.isSiege && this.watchtower && this.watchtower.alive) {
      if (this._watchtowerHitFlash > 0) {
        this._watchtowerHitFlash = Math.max(0, this._watchtowerHitFlash - dt);
      }
      let nearestPlayer = null;
      let bestWtDist = Infinity;
      for (const pu of playerAlive) {
        const d = Math.hypot(pu.x - this.watchtower.x, pu.y - this.watchtower.y);
        if (d <= 520 && d < bestWtDist) {
          bestWtDist = d;
          nearestPlayer = pu;
        }
      }
      if (nearestPlayer) {
        this.watchtower.cooldown -= dt;
        if (this.watchtower.cooldown <= 0) {
          this.watchtower.cooldown = this.watchtower.interval;
          this._fireWatchtowerArrow(nearestPlayer, bestWtDist);
        }
      }
    }

    // Update all units
    for (const u of this.units) {
      if (!u.alive) continue;
      if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt);
      if (u.swingAnim > 0) u.swingAnim = Math.max(0, u.swingAnim - dt);
      if (u.atkCooldown > 0) u.atkCooldown = Math.max(0, u.atkCooldown - dt);

      const enemies = u.side === 'player' ? enemyAlive : playerAlive;
      if (enemies.length === 0) continue;

      const form = FORMATIONS[u.side === 'player' ? this.playerFormation : this.enemyFormation];
      const order = u.side === 'player' ? this.playerOrder : 'charge';

      // Retreat movement for player
      if (u.side === 'player' && order === 'retreat') {
        u.x = Math.max(25, u.x - u.speed * 1.35 * dt);
        continue;
      }

      // General hold order
      if (u.side === 'player' && u.isGeneral && this.playerGeneralOrder === 'hold') {
        if (u.x > 135) u.x -= u.speed * dt;
        continue;
      }

      // Find target enemy (snipe_general prioritizes alive enemy lead general for player generals & cavalry)
      let nearest = null;
      let bestDist = Infinity;
      let snipingEnemyLead = false;
      if (u.side === 'player' && order === 'snipe_general' && (u.isGeneral || u.category === 'cavalry')) {
        const enemyLead = this.getLeadGeneral('enemy');
        if (enemyLead && enemyLead.alive) {
          nearest = enemyLead;
          bestDist = Math.hypot(enemyLead.x - u.x, (enemyLead.y - u.y) * 1.25);
          snipingEnemyLead = true;
        }
      }
      if (!nearest) {
        for (const e of enemies) {
          const d = Math.hypot(e.x - u.x, (e.y - u.y) * 1.25);
          if (d < bestDist) {
            bestDist = d;
            nearest = e;
          }
        }
      }
      if (!nearest) continue;

      // Player units near the siege watchtower can attack it if it is in range and closer than nearest enemy
      if (u.side === 'player' && this.isSiege && this.watchtower && this.watchtower.alive) {
        const wtDist = Math.hypot(this.watchtower.x - u.x, (this.watchtower.y - u.y) * 1.25);
        if (wtDist <= Math.max(u.range, 58) && wtDist <= bestDist) {
          if (u.atkCooldown <= 0) {
            u.atkCooldown = u.atkInterval;
            u.swingAnim = 0.22;
            const weatherInfo = this.getWeatherInfo();
            const moraleMult = this._getMoraleAttackMult(u.side);
            const weatherRangedMult = u.category === 'ranged' ? weatherInfo.rangedMult : 1.0;
            const atkMult = (u.category === 'ranged' ? form.rangeMult : form.atkMult) * moraleMult * weatherRangedMult;
            const raw = Math.max(6, u.atk * atkMult * 0.9);
            const dmg = raw * (0.9 + Math.random() * 0.2);

            if (u.category === 'ranged') {
              this.projectiles.push({
                x: u.x,
                y: u.y - 12,
                tx: this.watchtower.x,
                ty: this.watchtower.y - 36,
                sx: u.x,
                sy: u.y - 12,
                t: 0,
                duration: Math.max(0.22, wtDist / 460),
                attacker: u,
                target: null,
                targetWatchtower: true,
                dmg,
                color: u.weapon === 'crossbow' ? '#d9e4f2' : '#f2d99b',
              });
              if (this.onSfx && Math.random() < 0.16) this.onSfx('arrow');
            } else {
              this._damageWatchtower(dmg, u);
              if (this.onSfx && Math.random() < 0.12) this.onSfx('sword');
            }
          }
          continue;
        }
      }

      // Hold line behavior: only engage enemies within 230px (or ranged range)
      const effectiveRange = u.range;
      if (u.side === 'player' && !u.isGeneral && order === 'hold' && bestDist > Math.max(effectiveRange, 160)) {
        const holdX = u.category === 'ranged' ? 210 : 340;
        if (Math.abs(u.x - holdX) > 12) {
          u.x += Math.sign(holdX - u.x) * u.speed * 0.7 * dt;
        }
        continue;
      }

      if (bestDist <= effectiveRange) {
        // Attack!
        if (u.atkCooldown <= 0) {
          u.atkCooldown = u.atkInterval;
          u.swingAnim = 0.22;
          const weatherInfo = this.getWeatherInfo();
          const counter = getCounterMultiplier(u.category, nearest.category);
          const defForm = FORMATIONS[nearest.side === 'player' ? this.playerFormation : this.enemyFormation];
          const moraleMult = this._getMoraleAttackMult(u.side);
          const weatherRangedMult = u.category === 'ranged' ? weatherInfo.rangedMult : 1.0;
          const atkMult = (u.category === 'ranged' ? form.rangeMult : form.atkMult) * moraleMult * weatherRangedMult;
          const defBonus = (nearest.buffTimer > 0 ? 1.3 : 1.0) * defForm.defMult;
          const raw = Math.max(4, (u.atk * atkMult * counter) - nearest.def * 0.35 * defBonus);
          const dmg = raw * (0.9 + Math.random() * 0.2);

          if (u.category === 'ranged') {
            this.projectiles.push({
              x: u.x,
              y: u.y - 12,
              tx: nearest.x,
              ty: nearest.y - 10,
              sx: u.x,
              sy: u.y - 12,
              t: 0,
              duration: Math.max(0.22, bestDist / 460),
              attacker: u,
              target: nearest,
              dmg,
              color: u.weapon === 'crossbow' ? '#d9e4f2' : '#f2d99b',
            });
            if (this.onSfx && Math.random() < 0.16) this.onSfx('arrow');
          } else {
            this._applyDamage(u, nearest, dmg, false);
            if (this.onSfx && Math.random() < 0.12) this.onSfx('sword');
          }
        }
      } else {
        // Move toward target (with flank vertical bias if flanking)
        const weatherInfo = this.getWeatherInfo();
        const dirX = (nearest.x - u.x) / bestDist;
        let dirY = (nearest.y - u.y) / bestDist;
        if (u.side === 'player' && order === 'flank' && !u.isGeneral && Math.abs(nearest.x - u.x) > 110) {
          dirY += u.flankDir * 0.55;
        }
        const weatherCavMult = u.category === 'cavalry' ? weatherInfo.cavSpeedMult : 1.0;
        const snipeSpeedMult = snipingEnemyLead ? 1.1 : 1.0;
        const spd = u.speed * form.speedMult * weatherCavMult * snipeSpeedMult;
        u.x = Math.max(25, Math.min(BATTLE_WIDTH - 25, u.x + dirX * spd * dt));
        u.y = Math.max(GROUND_TOP, Math.min(GROUND_BOTTOM, u.y + dirY * spd * 0.72 * dt));

        // Subtle ground dust puffs behind fast-moving cavalry & mounted generals
        if ((u.category === 'cavalry' || u.isGeneral) && spd >= 70 && Math.random() < dt * 7.5) {
          this._spawnDustParticle(u.x - Math.sign(dirX || 1) * (u.isGeneral ? 12 : 8), u.y + 3, Math.sign(dirX || 1));
        }
      }
    }

    // Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.t += dt / p.duration;
      if (p.t >= 1) {
        if (p.isBoulder) {
          const radius = p.splashRadius || 85;
          for (const e of this.units) {
            if (!e.alive || e.side !== 'enemy') continue;
            const d = Math.hypot(e.x - p.tx, (e.y - p.ty) * 1.25);
            if (d <= radius) {
              const falloff = Math.max(0.55, 1 - d / (radius * 1.45));
              const splashDmg = Math.max(12, Math.round(p.dmg * falloff * (e.isGeneral ? 0.75 : 1.15)));
              this._applyDamage(p.attacker, e, splashDmg, true);
            }
          }
          if (this.watchtower && this.watchtower.alive) {
            const wtDist = Math.hypot(this.watchtower.x - p.tx, this.watchtower.y - p.ty);
            if (wtDist <= radius + 45) {
              const wtDmg = Math.max(45, Math.round(p.dmg * 1.45));
              this._damageWatchtower(wtDmg, p.attacker);
            }
          }
          const flameColors = ['#ff3b00', '#ff6a1a', '#ff9d2e', '#ffd44d', '#4a3d36'];
          for (let k = 0; k < 28; k++) {
            const ang = Math.random() * Math.PI * 2;
            const rad = Math.random() * (radius * 0.65);
            this._spawnParticle(
              p.tx + Math.cos(ang) * rad,
              p.ty + Math.sin(ang) * rad * 0.55,
              flameColors[k % flameColors.length],
              3.5 + Math.random() * 5.5,
              0.55 + Math.random() * 0.45
            );
          }
          this.screenShake = Math.max(this.screenShake, 0.3);
          this._spawnFloatingText(p.tx, p.ty - 26, '投石轟擊!', '#ff9642');
        } else if (p.targetWatchtower) {
          this._damageWatchtower(p.dmg, p.attacker);
        } else if (p.target && p.target.alive) {
          this._applyDamage(p.attacker, p.target, p.dmg, false);
        }
        this.projectiles.splice(i, 1);
      } else {
        const arc = Math.sin(p.t * Math.PI) * (p.isBoulder ? (p.arcHeight || 168) : 52);
        p.x = p.sx + (p.tx - p.sx) * p.t;
        p.y = p.sy + (p.ty - p.sy) * p.t - arc;
        if (p.isBoulder && Math.random() < dt * 32) {
          this._spawnParticle(
            p.x + (Math.random() - 0.5) * 6,
            p.y + (Math.random() - 0.5) * 6,
            Math.random() < 0.5 ? '#ff6a1a' : '#ffd147',
            2.5 + Math.random() * 2.8,
            0.32 + Math.random() * 0.16
          );
        }
      }
    }

    // Update particles & floating texts
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.isDust) {
        pt.vx *= Math.max(0, 1 - dt * 2.2);
        pt.vy *= Math.max(0, 1 - dt * 1.8);
        pt.size += dt * 4.5;
      } else {
        pt.vy += 210 * dt;
      }
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y -= 32 * dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  _fireWatchtowerArrow(target, dist) {
    if (!this.watchtower || !this.watchtower.alive || !target || !target.alive) return;
    const sx = this.watchtower.x - 10;
    const sy = this.watchtower.y - 54;
    const weatherInfo = this.getWeatherInfo();
    const baseDmg = 24 * weatherInfo.rangedMult;
    const dmg = Math.max(8, baseDmg * (0.9 + Math.random() * 0.2));

    this.projectiles.push({
      x: sx,
      y: sy,
      sx,
      sy,
      tx: target.x,
      ty: target.y - 10,
      t: 0,
      duration: Math.max(0.24, dist / 500),
      attacker: null,
      target,
      dmg,
      color: '#f5b870',
      isWatchtowerArrow: true,
    });
    if (this.onSfx && Math.random() < 0.35) this.onSfx('arrow');
  }

  _fireTrebuchet(playerAlive, enemyAlive) {
    if (!this.trebuchet || enemyAlive.length === 0) return;
    let tx;
    let ty;
    if (this.watchtower && this.watchtower.alive && Math.random() < 0.35) {
      tx = this.watchtower.x + (Math.random() - 0.5) * 18;
      ty = this.watchtower.y + (Math.random() - 0.5) * 14;
    } else {
      const avgX = enemyAlive.reduce((sum, e) => sum + e.x, 0) / enemyAlive.length;
      const avgY = enemyAlive.reduce((sum, e) => sum + e.y, 0) / enemyAlive.length;
      tx = Math.max(80, Math.min(BATTLE_WIDTH - 40, avgX + (Math.random() - 0.5) * 32));
      ty = Math.max(GROUND_TOP + 10, Math.min(GROUND_BOTTOM - 10, avgY + (Math.random() - 0.5) * 20));
    }
    const sx = this.trebuchet.x + 8;
    const sy = this.trebuchet.y - 36;
    const dist = Math.hypot(tx - sx, ty - sy);

    this.trebuchet.armAnim = 0.65;
    this.projectiles.push({
      x: sx,
      y: sy,
      sx,
      sy,
      tx,
      ty,
      t: 0,
      duration: Math.max(0.95, dist / 500),
      isBoulder: true,
      arcHeight: 168,
      splashRadius: 85,
      dmg: 58,
      attacker: this.getLeadGeneral('player') || playerAlive[0] || null,
      target: null,
      color: '#ff6e1a',
    });

    for (let i = 0; i < 6; i++) {
      this._spawnParticle(sx, sy, i % 2 === 0 ? '#ff9632' : '#d4c3a3', 3 + Math.random() * 2.5, 0.45);
    }
  }

  getResultSummary() {
    const remainingByGen = {};
    for (const side of ['player', 'enemy']) {
      for (const g of this.generals[side]) {
        remainingByGen[g.sourceId] = {
          hp: Math.max(1, Math.round(g.hp)),
          mp: Math.round(g.mp),
          alive: g.alive,
          troops: 0,
        };
      }
    }
    for (const u of this.units) {
      if (!u.isGeneral && u.alive && remainingByGen[u.ownerGenId]) {
        remainingByGen[u.ownerGenId].troops += u.soldiersPerSprite;
      }
    }
    for (const id of Object.keys(remainingByGen)) {
      remainingByGen[id].troops = Math.round(remainingByGen[id].troops);
    }

    let mvp = null;
    if (this.generals.player.length > 0) {
      let bestGen = this.generals.player[0];
      let bestScore = -Infinity;
      for (const g of this.generals.player) {
        const score = (g.kills || 0) * 15 + (g.damageDealt || 0) * 0.25 + (g.skillsCast || 0) * 40;
        if (score > bestScore) {
          bestScore = score;
          bestGen = g;
        }
      }
      mvp = {
        id: bestGen.sourceId,
        name: bestGen.name,
        kills: Math.round(bestGen.kills || 0),
        damageDealt: Math.round(bestGen.damageDealt || 0),
        skillsCast: bestGen.skillsCast || 0,
      };
    }

    const eCounts = this.getSideCounts('enemy');
    return {
      winner: this.winner,
      wipedOutEnemy: eCounts.aliveGenerals === 0 && eCounts.troops <= 0,
      enemySoldiersKilled: Math.round(this.enemySoldiersKilled),
      playerSoldiersKilled: Math.round(this.playerSoldiersKilled),
      remainingByGen,
      mvp,
    };
  }

  render(ctx) {
    const pal = BIOME_PALETTES[this.biome] || BIOME_PALETTES.plains;
    ctx.save();

    if (this.screenShake > 0) {
      const mag = this.screenShake * 10;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    // Sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_TOP);
    sky.addColorStop(0, pal.sky1);
    sky.addColorStop(1, pal.sky2);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, BATTLE_WIDTH, GROUND_TOP);

    // Distant hills
    ctx.fillStyle = pal.hill;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_TOP);
    ctx.quadraticCurveTo(220, 75, 480, GROUND_TOP);
    ctx.quadraticCurveTo(780, 62, 1080, GROUND_TOP);
    ctx.lineTo(BATTLE_WIDTH, GROUND_TOP);
    ctx.closePath();
    ctx.fill();

    // Medieval stone fortress & battlement silhouette on the right horizon
    this._drawFortressHorizon(ctx);

    // Ground gradient
    const grd = ctx.createLinearGradient(0, GROUND_TOP, 0, BATTLE_HEIGHT);
    grd.addColorStop(0, pal.ground1);
    grd.addColorStop(1, pal.ground2);
    ctx.fillStyle = grd;
    ctx.fillRect(0, GROUND_TOP, BATTLE_WIDTH, BATTLE_HEIGHT - GROUND_TOP);

    // Subtle battlefield horizon line & lane dust
    ctx.strokeStyle = 'rgba(30, 22, 14, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_TOP);
    ctx.lineTo(BATTLE_WIDTH, GROUND_TOP);
    ctx.stroke();

    // Medieval siege trebuchet behind the attacking player army
    if (this.isSiege && this.trebuchet) {
      this._drawTrebuchet(ctx);
    }

    // Medieval siege defense watchtower on the defender flank
    if (this.isSiege && this.watchtower) {
      this._drawWatchtower(ctx);
    }

    // Sort units by Y for pseudo-3D depth
    const sorted = this.units.filter((u) => u.alive).sort((a, b) => a.y - b.y);
    for (const u of sorted) {
      this._drawUnit(ctx, u);
    }

    // Projectiles (flaming boulders & arrows/bolts)
    for (const p of this.projectiles) {
      if (p.isBoulder) {
        // Outer fiery glow
        ctx.fillStyle = 'rgba(255, 110, 26, 0.42)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
        ctx.fill();
        // Bright inner flame halo
        ctx.fillStyle = 'rgba(255, 206, 74, 0.72)';
        ctx.beginPath();
        ctx.arc(p.x - 2, p.y - 1, 9, 0, Math.PI * 2);
        ctx.fill();
        // Charred stone boulder core
        ctx.fillStyle = '#3b332e';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6.2, 0, Math.PI * 2);
        ctx.fill();
        // Glowing ember highlight
        ctx.fillStyle = '#ff8c2b';
        ctx.beginPath();
        ctx.arc(p.x + 1.5, p.y - 1.5, 2.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        const angle = Math.atan2(p.ty - p.sy, p.tx - p.sx);
        ctx.moveTo(p.x - Math.cos(angle) * 9, p.y - Math.sin(angle) * 9);
        ctx.lineTo(p.x + Math.cos(angle) * 9, p.y + Math.sin(angle) * 9);
        ctx.stroke();
      }
    }

    // Particles (including soft cavalry dust puffs)
    for (const pt of this.particles) {
      const ratio = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = pt.isDust ? ratio * 0.45 : ratio;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Dynamic battlefield weather VFX (rain / fog / wind)
    this._drawWeatherVfx(ctx);

    // Floating damage numbers
    ctx.font = 'bold 14px Georgia, serif';
    ctx.textAlign = 'center';
    for (const ft of this.floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = '#000';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // Unshaken HUD overlays: top-left weather badge, top-center morale bar, bottom-right minimap
    this._drawWeatherBadge(ctx);
    this._drawMoraleBar(ctx);
    this._drawMinimap(ctx);
  }

  _drawWeatherVfx(ctx) {
    const weather = this.weather;
    if (!weather || weather === 'clear') return;

    const t = this.elapsed;
    ctx.save();

    if (weather === 'rain') {
      // Cool storm overcast tint
      ctx.fillStyle = 'rgba(18, 30, 48, 0.14)';
      ctx.fillRect(0, 0, BATTLE_WIDTH, BATTLE_HEIGHT);

      // Slanted falling raindrops
      ctx.strokeStyle = 'rgba(186, 218, 245, 0.44)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (let i = 0; i < this._weatherSeeds.length; i++) {
        const s = this._weatherSeeds[i];
        const rx = ((s.x - t * 185 * s.speed) % BATTLE_WIDTH + BATTLE_WIDTH) % BATTLE_WIDTH;
        const ry = (s.y + t * 540 * s.speed) % BATTLE_HEIGHT;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 5.5, ry + s.len);
      }
      ctx.stroke();

      // Subtle raindrop ground splashes
      ctx.strokeStyle = 'rgba(205, 228, 248, 0.28)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 18; i++) {
        const s = this._weatherSeeds[i * 5];
        const phase = (t * 2.8 + i * 0.37) % 1;
        const sx = ((s.x + i * 53) % (BATTLE_WIDTH - 40)) + 20;
        const sy = GROUND_TOP + 12 + ((s.y + i * 31) % (GROUND_BOTTOM - GROUND_TOP - 20));
        ctx.beginPath();
        ctx.ellipse(sx, sy, 2 + phase * 5, 1 + phase * 1.8, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (weather === 'fog') {
      // Soft atmospheric mist veil
      ctx.fillStyle = 'rgba(212, 222, 228, 0.15)';
      ctx.fillRect(0, 0, BATTLE_WIDTH, BATTLE_HEIGHT);

      // Drifting horizontal mist bands across horizon and battlefield
      for (let i = 0; i < 7; i++) {
        const bandY = 105 + i * 54 + Math.sin(t * 0.55 + i * 1.3) * 8;
        const span = BATTLE_WIDTH + 520;
        const cx = ((i * 230 + t * (16 + (i % 3) * 7)) % span) - 260;
        const rx = 220 + (i % 3) * 75;
        const ry = 26 + (i % 2) * 12;
        const grad = ctx.createLinearGradient(cx - rx, bandY, cx + rx, bandY);
        grad.addColorStop(0, 'rgba(226, 234, 238, 0)');
        grad.addColorStop(0.5, 'rgba(226, 234, 238, 0.22)');
        grad.addColorStop(1, 'rgba(226, 234, 238, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(cx, bandY, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (weather === 'wind') {
      // Fast horizontal wind streaks sweeping across the battlefield
      ctx.strokeStyle = 'rgba(242, 246, 236, 0.32)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 28; i++) {
        const s = this._weatherSeeds[i * 3];
        const wx = ((s.x + t * (390 + (i % 4) * 55)) % (BATTLE_WIDTH + 140)) - 120;
        const wy = 40 + ((s.y + i * 29) % (BATTLE_HEIGHT - 70)) + Math.sin(t * 3.5 + i) * 5;
        const len = 42 + (i % 5) * 14;
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx + len, wy - 2.5 + Math.sin(t * 4 + i) * 2);
        ctx.stroke();
      }

      // Drifting windblown dust motes
      ctx.fillStyle = 'rgba(232, 224, 200, 0.35)';
      for (let i = 0; i < 16; i++) {
        const s = this._weatherSeeds[i * 4 + 1];
        const mx = ((s.x + t * (280 + (i % 3) * 45)) % BATTLE_WIDTH + BATTLE_WIDTH) % BATTLE_WIDTH;
        const my = GROUND_TOP - 20 + ((s.y + Math.sin(t * 4.5 + i) * 18) % (GROUND_BOTTOM - GROUND_TOP + 20));
        ctx.beginPath();
        ctx.arc(mx, my, 1.5 + (i % 2) * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  _drawWeatherBadge(ctx) {
    const info = this.getWeatherInfo();
    const effectTag = info.id === 'rain'
      ? '遠程-20%'
      : info.id === 'wind'
        ? '遠程+15%'
        : info.id === 'fog'
          ? '騎速-12%'
          : '常態';

    const badgeX = 12;
    const badgeY = 10;
    const badgeW = 152;
    const badgeH = 28;

    ctx.save();
    ctx.fillStyle = 'rgba(18, 13, 10, 0.78)';
    ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
    ctx.strokeStyle = 'rgba(204, 166, 94, 0.75)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(badgeX, badgeY, badgeW, badgeH);

    ctx.font = 'bold 11px "PingFang TC", Georgia, serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f3d99d';
    ctx.fillText(`${info.icon} ${info.name}`, badgeX + 8, badgeY + badgeH / 2);

    ctx.font = '10px "PingFang TC", Georgia, serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = info.id === 'wind'
      ? '#9ce8a8'
      : info.id === 'rain' || info.id === 'fog'
        ? '#f2a88d'
        : '#c9b38c';
    ctx.fillText(effectTag, badgeX + badgeW - 8, badgeY + badgeH / 2);
    ctx.restore();
  }

  _drawMinimap(ctx) {
    const mapW = 168;
    const mapH = 54;
    const mapX = BATTLE_WIDTH - mapW - 12;
    const mapY = BATTLE_HEIGHT - mapH - 10;
    const padX = 6;
    const padY = 6;
    const innerW = mapW - padX * 2;
    const innerH = mapH - padY * 2;

    ctx.save();

    // Subtle drop shadow behind minimap
    ctx.fillStyle = 'rgba(10, 7, 4, 0.55)';
    ctx.fillRect(mapX + 2, mapY + 2, mapW, mapH);

    // Medieval aged-parchment tactical backing
    const bgGrad = ctx.createLinearGradient(mapX, mapY, mapX, mapY + mapH);
    bgGrad.addColorStop(0, 'rgba(54, 43, 29, 0.88)');
    bgGrad.addColorStop(1, 'rgba(34, 26, 17, 0.92)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(mapX, mapY, mapW, mapH);

    // Outer parchment-gold frame & delicate inner hairline
    ctx.strokeStyle = '#c8a45c';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(mapX, mapY, mapW, mapH);
    ctx.strokeStyle = 'rgba(235, 212, 162, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(mapX + 2.5, mapY + 2.5, mapW - 5, mapH - 5);

    // Faint tactical center line & depth guide
    ctx.strokeStyle = 'rgba(218, 192, 138, 0.22)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(mapX + mapW / 2, mapY + 4);
    ctx.lineTo(mapX + mapW / 2, mapY + mapH - 4);
    ctx.moveTo(mapX + 5, mapY + mapH / 2);
    ctx.lineTo(mapX + mapW - 5, mapY + mapH / 2);
    ctx.stroke();

    const groundSpan = Math.max(1, GROUND_BOTTOM - GROUND_TOP);

    // Pass 1: soldier unit dots (red = player, blue = enemy)
    for (const u of this.units) {
      if (!u.alive || u.isGeneral) continue;
      const nx = Math.max(0, Math.min(1, u.x / BATTLE_WIDTH));
      const ny = Math.max(0, Math.min(1, (u.y - GROUND_TOP) / groundSpan));
      const mx = mapX + padX + nx * innerW;
      const my = mapY + padY + ny * innerH;
      ctx.fillStyle = u.side === 'player' ? '#e84848' : '#4a9cf0';
      ctx.fillRect(mx - 1.2, my - 1.2, 2.4, 2.4);
    }

    // Pass 2: general gold star/diamond markers on top
    for (const u of this.units) {
      if (!u.alive || !u.isGeneral) continue;
      const nx = Math.max(0, Math.min(1, u.x / BATTLE_WIDTH));
      const ny = Math.max(0, Math.min(1, (u.y - GROUND_TOP) / groundSpan));
      const mx = mapX + padX + nx * innerW;
      const my = mapY + padY + ny * innerH;

      // Gold diamond star with side-colored outline
      ctx.fillStyle = '#ffd859';
      ctx.strokeStyle = u.side === 'player' ? '#b82828' : '#255a96';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(mx, my - 4.2);
      ctx.lineTo(mx + 4.2, my);
      ctx.lineTo(mx, my + 4.2);
      ctx.lineTo(mx - 4.2, my);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawTrebuchet(ctx) {
    const { x, y, armAnim, cooldown } = this.trebuchet;

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    ctx.ellipse(x, y + 6, 30, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Heavy wooden base sled/frame
    ctx.fillStyle = '#5a3a1e';
    ctx.fillRect(x - 26, y - 3, 52, 7);
    ctx.strokeStyle = '#36210f';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x - 26, y - 3, 52, 7);

    // Wooden wheels
    for (const wx of [x - 18, x + 18]) {
      ctx.fillStyle = '#4a2e16';
      ctx.beginPath();
      ctx.arc(wx, y + 3, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8b939c';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // A-frame wooden trestle & diagonal support struts
    ctx.strokeStyle = '#6d4726';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(x - 18, y - 2);
    ctx.lineTo(x, y - 34);
    ctx.lineTo(x + 18, y - 2);
    ctx.stroke();

    ctx.strokeStyle = '#4d3119';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x - 12, y - 14);
    ctx.lineTo(x + 12, y - 14);
    ctx.stroke();

    // Throwing arm pivot at (x, y - 32)
    const pivotX = x;
    const pivotY = y - 32;
    // Animate arm whipping forward when firing, otherwise cocked back
    const fireProgress = armAnim > 0 ? Math.sin((armAnim / 0.65) * Math.PI) : 0;
    const armAngle = -0.58 + fireProgress * 1.45;
    const shortEndX = pivotX + Math.cos(armAngle) * 14;
    const shortEndY = pivotY + Math.sin(armAngle) * 14;
    const longEndX = pivotX - Math.cos(armAngle) * 32;
    const longEndY = pivotY - Math.sin(armAngle) * 32;

    // Long timber throwing beam
    ctx.strokeStyle = '#84572f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(longEndX, longEndY);
    ctx.lineTo(shortEndX, shortEndY);
    ctx.stroke();

    // Iron pivot axle
    ctx.fillStyle = '#aeb6bf';
    ctx.beginPath();
    ctx.arc(pivotX, pivotY, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Hanging counterweight box at short end
    ctx.strokeStyle = '#3d2817';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(shortEndX, shortEndY);
    ctx.lineTo(shortEndX, shortEndY + 8);
    ctx.stroke();
    ctx.fillStyle = '#4e331c';
    ctx.fillRect(shortEndX - 6, shortEndY + 8, 12, 11);
    ctx.strokeStyle = '#8a94a0';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(shortEndX - 6, shortEndY + 8, 12, 11);

    // Rope sling & glowing loaded boulder when nearing launch
    ctx.strokeStyle = '#c8b898';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(longEndX, longEndY);
    ctx.lineTo(longEndX - 5, longEndY + 9);
    ctx.stroke();

    if (armAnim <= 0 && cooldown < 2.0) {
      ctx.fillStyle = 'rgba(255, 110, 26, 0.55)';
      ctx.beginPath();
      ctx.arc(longEndX - 5, longEndY + 10, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3d332d';
      ctx.beginPath();
      ctx.arc(longEndX - 5, longEndY + 10, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawWatchtower(ctx) {
    const wt = this.watchtower;
    if (!wt) return;
    const { x, y, hp, maxHp, alive } = wt;

    ctx.save();

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(x, y + 6, alive ? 24 : 26, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    if (!alive) {
      // Collapsed wooden/stone rubble pile
      ctx.fillStyle = '#5b554e';
      ctx.fillRect(x - 20, y - 6, 40, 9);
      ctx.fillStyle = '#736c63';
      ctx.fillRect(x - 14, y - 11, 24, 6);
      ctx.strokeStyle = '#5e3c1f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - 18, y - 3);
      ctx.lineTo(x + 6, y - 13);
      ctx.moveTo(x + 17, y - 2);
      ctx.lineTo(x - 4, y - 11);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const flash = this._watchtowerHitFlash > 0;

    // Stone masonry base
    ctx.fillStyle = flash ? '#f5efe6' : '#6b655e';
    ctx.fillRect(x - 18, y - 16, 36, 18);
    ctx.strokeStyle = '#3c3834';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x - 18, y - 16, 36, 18);

    // Subtle stone block seams
    ctx.strokeStyle = 'rgba(30, 26, 22, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - 18, y - 7);
    ctx.lineTo(x + 18, y - 7);
    ctx.moveTo(x - 6, y - 16);
    ctx.lineTo(x - 6, y - 7);
    ctx.moveTo(x + 6, y - 7);
    ctx.lineTo(x + 6, y + 2);
    ctx.stroke();

    // Timber & stone tower shaft
    ctx.fillStyle = flash ? '#ffffff' : '#7b5533';
    ctx.fillRect(x - 14, y - 54, 28, 38);
    ctx.strokeStyle = '#3e2612';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x - 14, y - 54, 28, 38);

    // Wooden cross-bracing beams
    ctx.strokeStyle = '#4e3118';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 13, y - 52);
    ctx.lineTo(x + 13, y - 18);
    ctx.moveTo(x + 13, y - 52);
    ctx.lineTo(x - 13, y - 18);
    ctx.stroke();

    // Dark arrow embrasure slit
    ctx.fillStyle = '#1b1510';
    ctx.fillRect(x - 2.5, y - 42, 5, 13);

    // Overhanging wooden/stone battlement parapet
    ctx.fillStyle = flash ? '#f5efe6' : '#5e5852';
    ctx.fillRect(x - 21, y - 64, 42, 12);
    ctx.strokeStyle = '#2f2b27';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x - 21, y - 64, 42, 12);

    // Crenellations (merlons)
    ctx.fillStyle = flash ? '#ffffff' : '#736c64';
    for (let mx = x - 21; mx <= x + 15; mx += 11) {
      ctx.fillRect(mx, y - 70, 7, 6);
    }

    // Defender pennant fluttering atop the watchtower
    const wave = Math.sin(this.elapsed * 5.2) * 2.2;
    ctx.strokeStyle = '#d4cdc2';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + 12, y - 70);
    ctx.lineTo(x + 12, y - 84);
    ctx.stroke();
    ctx.fillStyle = '#2f6bb0';
    ctx.beginPath();
    ctx.moveTo(x + 12, y - 84);
    ctx.lineTo(x - 3, y - 80 + wave);
    ctx.lineTo(x + 12, y - 76);
    ctx.closePath();
    ctx.fill();

    // Watchtower nameplate & HP bar
    const hpRatio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    const barW = 48;
    const barX = x - barW / 2;
    const barY = y - 92;

    ctx.fillStyle = 'rgba(15, 11, 8, 0.8)';
    ctx.fillRect(barX - 2, barY - 12, barW + 4, 19);
    ctx.fillStyle = '#f3d49b';
    ctx.font = 'bold 10px "PingFang TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('箭塔', x, barY - 2);

    ctx.fillStyle = '#1a120c';
    ctx.fillRect(barX, barY + 1, barW, 4);
    ctx.fillStyle = hpRatio > 0.45 ? '#e05353' : '#ff9642';
    ctx.fillRect(barX, barY + 1, barW * hpRatio, 4);

    ctx.restore();
  }

  _drawMoraleBar(ctx) {
    const pMorale = Math.round(this.playerMorale);
    const eMorale = Math.round(this.enemyMorale);
    const total = Math.max(1, pMorale + eMorale);
    const playerRatio = pMorale + eMorale === 0 ? 0.5 : pMorale / total;

    const panelW = 304;
    const panelH = 34;
    const panelX = (BATTLE_WIDTH - panelW) / 2;
    const panelY = 10;

    ctx.save();

    // Compact dark medieval banner backing
    ctx.fillStyle = 'rgba(18, 13, 10, 0.78)';
    ctx.fillRect(panelX, panelY, panelW, panelH);
    ctx.strokeStyle = 'rgba(204, 166, 94, 0.75)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(panelX, panelY, panelW, panelH);

    // Labels row
    ctx.font = 'bold 11px "PingFang TC", Georgia, serif';
    ctx.textBaseline = 'middle';

    const pState = pMorale >= 85 ? ' ▲' : pMorale <= 25 ? ' ▼' : '';
    const eState = eMorale >= 85 ? '▲ ' : eMorale <= 25 ? '▼ ' : '';

    ctx.textAlign = 'left';
    ctx.fillStyle = pMorale >= 85 ? '#ffd978' : pMorale <= 25 ? '#c77a7a' : '#f2c9a0';
    ctx.fillText(`我軍士氣 ${pMorale}${pState}`, panelX + 10, panelY + 11);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#c9b38c';
    ctx.font = 'bold 10px "PingFang TC", Georgia, serif';
    ctx.fillText('士氣', BATTLE_WIDTH / 2, panelY + 11);

    ctx.font = 'bold 11px "PingFang TC", Georgia, serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = eMorale >= 85 ? '#9ce0ff' : eMorale <= 25 ? '#8899ad' : '#b2d4f5';
    ctx.fillText(`${eState}${eMorale} 敵軍士氣`, panelX + panelW - 10, panelY + 11);

    // Tug-of-war bar
    const barX = panelX + 10;
    const barY = panelY + 21;
    const barW = panelW - 20;
    const barH = 7;
    const splitX = barX + barW * playerRatio;

    ctx.fillStyle = '#120e0b';
    ctx.fillRect(barX, barY, barW, barH);

    const pGrad = ctx.createLinearGradient(barX, barY, splitX, barY);
    pGrad.addColorStop(0, '#8c1d1d');
    pGrad.addColorStop(1, pMorale >= 85 ? '#f59f3d' : '#de4848');
    ctx.fillStyle = pGrad;
    ctx.fillRect(barX, barY, Math.max(0, splitX - barX), barH);

    const eGrad = ctx.createLinearGradient(splitX, barY, barX + barW, barY);
    eGrad.addColorStop(0, eMorale >= 85 ? '#5cb8ff' : '#3a7fd5');
    eGrad.addColorStop(1, '#1d4378');
    ctx.fillStyle = eGrad;
    ctx.fillRect(splitX, barY, Math.max(0, barX + barW - splitX), barH);

    // Gold tug-of-war diamond marker at the split point
    ctx.fillStyle = '#f5d27a';
    ctx.beginPath();
    ctx.moveTo(splitX, barY - 2);
    ctx.lineTo(splitX + 3.5, barY + barH / 2);
    ctx.lineTo(splitX, barY + barH + 2);
    ctx.lineTo(splitX - 3.5, barY + barH / 2);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  _drawFortressHorizon(ctx) {
    const base = GROUND_TOP;
    const stoneDark = this.biome === 'snow' ? '#4a5566' : this.biome === 'desert' ? '#6e5840' : '#3a3735';
    const stoneMid = this.biome === 'snow' ? '#5e6b7d' : this.biome === 'desert' ? '#856b4d' : '#4d4843';

    // Outer curtain wall along right horizon
    ctx.fillStyle = stoneMid;
    ctx.fillRect(955, base - 42, 235, 42);

    // Curtain wall crenellations (merlons)
    for (let x = 955; x < 1188; x += 14) {
      ctx.fillRect(x, base - 49, 8, 7);
    }

    // Left flanking bastion tower
    ctx.fillStyle = stoneDark;
    ctx.fillRect(932, base - 68, 34, 68);
    for (let x = 930; x <= 960; x += 10) {
      ctx.fillRect(x, base - 75, 6, 7);
    }

    // Central grand keep & tall watchtower
    ctx.fillStyle = stoneDark;
    ctx.fillRect(1024, base - 82, 58, 82);
    for (let x = 1022; x <= 1076; x += 11) {
      ctx.fillRect(x, base - 90, 7, 8);
    }
    // High citadel spire on keep
    ctx.fillStyle = stoneMid;
    ctx.fillRect(1042, base - 108, 22, 26);
    ctx.beginPath();
    ctx.moveTo(1038, base - 108);
    ctx.lineTo(1053, base - 126);
    ctx.lineTo(1068, base - 108);
    ctx.closePath();
    ctx.fill();

    // Right corner watchtower
    ctx.fillStyle = stoneDark;
    ctx.fillRect(1148, base - 74, 38, 74);
    for (let x = 1146; x <= 1180; x += 11) {
      ctx.fillRect(x, base - 81, 7, 7);
    }

    // Arched fortress gatehouse & subtle warm arrow slits
    ctx.fillStyle = '#1f1b18';
    ctx.beginPath();
    ctx.arc(1002, base - 12, 10, Math.PI, 0);
    ctx.lineTo(1012, base);
    ctx.lineTo(992, base);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(245, 198, 110, 0.38)';
    ctx.fillRect(947, base - 56, 3, 9);
    ctx.fillRect(1040, base - 64, 3, 10);
    ctx.fillRect(1062, base - 64, 3, 10);
    ctx.fillRect(1165, base - 58, 3, 10);

    // Subtle fluttering fortress banner atop the keep spire
    const wave = Math.sin(this.elapsed * 4.5) * 2.5;
    ctx.strokeStyle = '#c8c0b4';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(1053, base - 126);
    ctx.lineTo(1053, base - 140);
    ctx.stroke();
    ctx.fillStyle = '#7c2b2b';
    ctx.beginPath();
    ctx.moveTo(1053, base - 140);
    ctx.lineTo(1069, base - 137 + wave);
    ctx.lineTo(1053, base - 132);
    ctx.closePath();
    ctx.fill();
  }

  _drawUnit(ctx, u) {
    const dir = u.side === 'player' ? 1 : -1;
    const isCav = u.category === 'cavalry' || u.isGeneral;

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(u.x, u.y + 4, isCav ? 15 : 8, isCav ? 5 : 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const bodyColor = u.hitFlash > 0 ? '#ffffff' : (u.isGeneral ? (u.side === 'player' ? '#b82828' : '#2a5a8a') : u.color);
    const factionColor = u.side === 'player' ? '#e04848' : '#4a8cd4';

    if (u.isGeneral) {
      // Warhorse silhouette + armored medieval commander + flowing banner
      ctx.fillStyle = u.side === 'player' ? '#5c3c24' : '#3d3a36';
      ctx.fillRect(u.x - 14, u.y - 16, 28, 12);
      ctx.fillRect(u.x + dir * 10, u.y - 24, 7, 11); // horse head
      // Rider torso
      ctx.fillStyle = bodyColor;
      ctx.fillRect(u.x - 7, u.y - 34, 14, 20);
      // Helmet + gold crest
      ctx.fillStyle = '#d4dce6';
      ctx.beginPath();
      ctx.arc(u.x, u.y - 39, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f0c451';
      ctx.fillRect(u.x - 3, u.y - 47, 6, 4);
      // Sword / Lance swing
      const swing = u.swingAnim > 0 ? 0.85 : 0;
      ctx.strokeStyle = '#eef4fa';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(u.x + dir * 5, u.y - 28);
      ctx.lineTo(u.x + dir * (24 + swing * 8), u.y - 34 + swing * 18);
      ctx.stroke();

      // Commander Banner + Nameplate + HP bar
      ctx.fillStyle = 'rgba(15, 11, 8, 0.78)';
      ctx.fillRect(u.x - 28, u.y - 66, 56, 14);
      ctx.fillStyle = u.side === 'player' ? '#ffe28a' : '#a8d5ff';
      ctx.font = 'bold 11px "PingFang TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(u.name.slice(0, 5), u.x, u.y - 55);

      ctx.fillStyle = '#1a120c';
      ctx.fillRect(u.x - 22, u.y - 51, 44, 4);
      ctx.fillStyle = u.side === 'player' ? '#4ec978' : '#e05353';
      ctx.fillRect(u.x - 22, u.y - 51, 44 * Math.max(0, u.hp / u.maxHp), 4);
    } else {
      // Soldier sprite differentiated by weapon & category
      const swing = u.swingAnim > 0 ? 1 : 0;
      const bodyTop = u.category === 'cavalry' ? u.y - 21 : u.y - 16;

      if (u.category === 'cavalry') {
        // Warhorse body + head + tail
        ctx.fillStyle = u.troopType === 'imperial_cataphract' ? '#7a756b' : '#6b4a2e';
        ctx.fillRect(u.x - 10, u.y - 11, 20, 8);
        ctx.fillRect(u.x + dir * 7, u.y - 17, 5, 8); // horse head
        ctx.strokeStyle = '#3d2817';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(u.x - dir * 10, u.y - 9);
        ctx.lineTo(u.x - dir * 14, u.y - 4);
        ctx.stroke();
      }

      // Soldier torso
      ctx.fillStyle = bodyColor;
      ctx.fillRect(u.x - 4, bodyTop, 8, 12);

      // Head / helmet
      ctx.fillStyle = (u.category === 'cavalry' || u.category === 'elite' || u.troopType === 'heavy_swordsman' || u.troopType === 'royal_halberdier')
        ? '#cfd7e0'
        : '#e3c3a0';
      ctx.beginPath();
      ctx.arc(u.x, bodyTop - 3, 3.6, 0, Math.PI * 2);
      ctx.fill();

      // Side faction badge dot on shoulder
      ctx.fillStyle = factionColor;
      ctx.fillRect(u.x - dir * 3, bodyTop + 2, 3, 4);

      // Weapon & equipment visuals by weapon / category
      if (u.category === 'cavalry' || u.weapon === 'lance') {
        // Couched medieval lance + fluttering triangular pennant
        const lanceStartX = u.x - dir * 2;
        const lanceStartY = bodyTop + 5;
        const lanceTipX = u.x + dir * (23 + swing * 5);
        const lanceTipY = bodyTop + 3 + swing * 3;
        ctx.strokeStyle = '#b89460';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(lanceStartX, lanceStartY);
        ctx.lineTo(lanceTipX, lanceTipY);
        ctx.stroke();

        // Steel lance tip
        ctx.strokeStyle = '#eef4fa';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(lanceTipX - dir * 4, lanceTipY);
        ctx.lineTo(lanceTipX + dir * 2, lanceTipY);
        ctx.stroke();

        // Fluttering lance pennant
        const flutter = Math.sin(this.elapsed * 12 + u.x * 0.06) * 2.2;
        const penX = lanceTipX - dir * 5;
        const penY = lanceTipY;
        ctx.fillStyle = u.side === 'player' ? '#e84c3d' : '#3d8be8';
        ctx.beginPath();
        ctx.moveTo(penX, penY);
        ctx.lineTo(penX - dir * 8, penY + 2 + flutter);
        ctx.lineTo(penX - dir * 2, penY + 5);
        ctx.closePath();
        ctx.fill();
      } else if (u.weapon === 'bow') {
        // Curved wooden bow arc + bowstring
        const bowX = u.x + dir * 6;
        const bowY = bodyTop + 5;
        ctx.strokeStyle = '#9e6b3b';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(bowX - dir * 3, bowY, 7.5, dir === 1 ? -1.05 : Math.PI - 1.05, dir === 1 ? 1.05 : Math.PI + 1.05);
        ctx.stroke();
        // Bowstring
        ctx.strokeStyle = '#e6dec8';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(bowX + dir * 0.5, bowY - 6.5);
        ctx.lineTo(bowX - dir * (swing ? 3.5 : 1), bowY);
        ctx.lineTo(bowX + dir * 0.5, bowY + 6.5);
        ctx.stroke();
      } else if (u.weapon === 'crossbow') {
        // Horizontal crossbow stock + steel prod bow arms
        const cbY = bodyTop + 5;
        ctx.strokeStyle = '#6e4a2b';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(u.x + dir * 1, cbY);
        ctx.lineTo(u.x + dir * 12, cbY);
        ctx.stroke();
        // Crossbow prod (bow bar at front)
        ctx.strokeStyle = '#cfd8e3';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(u.x + dir * 10, cbY - 5);
        ctx.lineTo(u.x + dir * 12, cbY);
        ctx.lineTo(u.x + dir * 10, cbY + 5);
        ctx.stroke();
      } else if (u.weapon === 'spear' || u.category === 'spear') {
        // Long spear / halberd shaft + gleaming steel tip
        const tipX = u.x + dir * (22 + swing * 5);
        const tipY = bodyTop + 1 + swing * 4;
        ctx.strokeStyle = '#8c6239';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(u.x - dir * 3, bodyTop + 7);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();
        // Spearhead
        ctx.fillStyle = '#e2e9f0';
        ctx.beginPath();
        ctx.moveTo(tipX + dir * 4, tipY - 0.5);
        ctx.lineTo(tipX - dir * 2, tipY - 2.3);
        ctx.lineTo(tipX - dir * 2, tipY + 2.3);
        ctx.closePath();
        ctx.fill();
        // Halberd axe blade for royal halberdier / heavy pikeman
        if (u.troopType === 'royal_halberdier' || u.troopType === 'heavy_pikeman') {
          ctx.fillStyle = '#cfd8e3';
          ctx.beginPath();
          ctx.moveTo(tipX - dir * 3, tipY);
          ctx.lineTo(tipX - dir * 5, tipY + 4.5);
          ctx.lineTo(tipX - dir * 1, tipY + 3.5);
          ctx.closePath();
          ctx.fill();
        }
      } else if (u.weapon === 'axe') {
        // Dual battle axes for berserkers
        ctx.strokeStyle = '#755032';
        ctx.lineWidth = 1.5;
        // Front axe
        const fx = u.x + dir * (10 + swing * 4);
        const fy = bodyTop + 1 + swing * 6;
        ctx.beginPath();
        ctx.moveTo(u.x + dir * 2, bodyTop + 6);
        ctx.lineTo(fx, fy);
        ctx.stroke();
        ctx.fillStyle = '#dce4ed';
        ctx.beginPath();
        ctx.arc(fx, fy, 3.2, dir === 1 ? -0.8 : Math.PI - 0.8, dir === 1 ? 1.1 : Math.PI + 1.1);
        ctx.fill();
        // Off-hand raised axe
        const bx = u.x - dir * (6 - swing * 3);
        const by = bodyTop - 2 + swing * 5;
        ctx.beginPath();
        ctx.moveTo(u.x - dir * 2, bodyTop + 5);
        ctx.lineTo(bx, by);
        ctx.stroke();
        ctx.fillStyle = '#dce4ed';
        ctx.beginPath();
        ctx.arc(bx, by, 2.8, 0, Math.PI * 1.3);
        ctx.fill();
      } else if (u.weapon === 'sword_shield' || u.category === 'infantry' || u.category === 'elite') {
        // Sword blade
        ctx.strokeStyle = '#e5ecf2';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(u.x + dir * 3, bodyTop + 5);
        ctx.lineTo(u.x + dir * (12 + swing * 4), bodyTop - 1 + swing * 9);
        ctx.stroke();
        // Tower / kite shield on front
        const shX = dir === 1 ? u.x + 2 : u.x - 7;
        ctx.fillStyle = u.category === 'elite' ? '#d4af37' : '#8a95a5';
        ctx.fillRect(shX, bodyTop + 1, 5, 11);
        ctx.fillStyle = factionColor;
        ctx.fillRect(shX + 1, bodyTop + 2.5, 3, 8);
      } else {
        // Militia wooden club / rough polearm
        ctx.strokeStyle = '#8f6b43';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(u.x + dir * 2, bodyTop + 6);
        ctx.lineTo(u.x + dir * (10 + swing * 4), bodyTop + 2 + swing * 6);
        ctx.stroke();
      }
    }
  }
}
