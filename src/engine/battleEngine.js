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

export class BattleEngine {
  constructor({ playerGenerals, enemyGenerals, biome = 'plains', initialFormation = 'square', onSkillCast = null, onSfx = null }) {
    this.biome = biome;
    this.onSkillCast = onSkillCast;
    this.onSfx = onSfx;

    this.timeRemaining = 99;
    this.elapsed = 0;
    this.paused = false;
    this.speed = 1;
    this.finished = false;
    this.winner = null; // 'player' | 'enemy' | 'retreat'

    this.playerOrder = 'charge'; // 'charge' | 'hold' | 'flank' | 'retreat'
    this.playerGeneralOrder = 'attack'; // 'attack' | 'hold'
    this.playerFormation = initialFormation;
    this.enemyFormation = 'square';

    this.projectiles = [];
    this.particles = [];
    this.floatingTexts = [];
    this.activeCutIn = null; // { name, skillName, side, timer }
    this.screenShake = 0;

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

    genList.forEach((g, idx) => {
      const yOffset = countGens === 1 ? 0 : (idx - (countGens - 1) / 2) * 85;
      const gy = 300 + yOffset;
      const troopDef = TROOP_TYPES[g.troopType] || TROOP_TYPES.militia;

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
        hp: g.hp || g.maxHp,
        maxHp: g.maxHp,
        mp: Math.min(g.maxMp, Math.max(20, g.mp || 25)),
        maxMp: g.maxMp,
        atk: 18 + g.might * 0.45 + g.level * 1.4,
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
      };
      this.generals[side].push(genUnit);
      this.units.push(genUnit);

      // Spawn soldiers (max 42 visual sprites per general for silky 60fps even with 200 troops)
      const totalTroops = Math.max(0, Math.floor(g.troops || 0));
      const spriteCount = Math.min(42, totalTroops);
      if (spriteCount > 0) {
        const soldiersPerSprite = totalTroops / spriteCount;
        const rows = Math.max(3, Math.ceil(Math.sqrt(spriteCount * 1.4)));
        for (let i = 0; i < spriteCount; i++) {
          const col = Math.floor(i / rows);
          const row = i % rows;
          const sx = baseTroopX + (isLeft ? col * 18 : -col * 18) + (Math.random() - 0.5) * 8;
          const sy = GROUND_TOP + 22 + ((row + 0.5) / rows) * (GROUND_BOTTOM - GROUND_TOP - 44) + (Math.random() - 0.5) * 14;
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
            hp: troopDef.hp * soldiersPerSprite,
            maxHp: troopDef.hp * soldiersPerSprite,
            atk: troopDef.atk * Math.pow(soldiersPerSprite, 0.75),
            def: troopDef.def,
            speed: troopDef.speed,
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
    this.playerOrder = order;
    if (order === 'retreat') {
      this.playerGeneralOrder = 'hold';
    }
  }

  setGeneralOrder(order) {
    this.playerGeneralOrder = order;
  }

  setFormation(formationId) {
    if (FORMATIONS[formationId]) {
      this.playerFormation = formationId;
    }
  }

  castSkill(side, skillId) {
    const caster = this.getLeadGeneral(side);
    const skill = SKILLS[skillId];
    if (!caster || !caster.alive || !skill) return false;
    if (caster.mp < skill.mpCost || (caster.cooldowns[skillId] || 0) > 0) return false;

    caster.mp -= skill.mpCost;
    caster.cooldowns[skillId] = skill.cooldown;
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
    }

    return true;
  }

  _applyDamage(attacker, target, rawDmg, isSkill = false) {
    if (!target.alive) return;
    target.hp -= rawDmg;
    target.hitFlash = 0.16;

    if (isSkill || target.isGeneral || Math.random() < 0.12) {
      this._spawnFloatingText(target.x, target.y - 24, `-${Math.round(rawDmg)}`, isSkill ? '#ffe07d' : '#ff7b6b');
    }

    if (target.hp <= 0) {
      target.hp = 0;
      target.alive = false;
      if (!target.isGeneral) {
        if (target.side === 'enemy') this.enemySoldiersKilled += target.soldiersPerSprite;
        else this.playerSoldiersKilled += target.soldiersPerSprite;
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

      // Find nearest enemy
      let nearest = null;
      let bestDist = Infinity;
      for (const e of enemies) {
        const d = Math.hypot(e.x - u.x, (e.y - u.y) * 1.25);
        if (d < bestDist) {
          bestDist = d;
          nearest = e;
        }
      }
      if (!nearest) continue;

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
          const counter = getCounterMultiplier(u.category, nearest.category);
          const defForm = FORMATIONS[nearest.side === 'player' ? this.playerFormation : this.enemyFormation];
          const atkMult = u.category === 'ranged' ? form.rangeMult : form.atkMult;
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
        const dirX = (nearest.x - u.x) / bestDist;
        let dirY = (nearest.y - u.y) / bestDist;
        if (u.side === 'player' && order === 'flank' && !u.isGeneral && Math.abs(nearest.x - u.x) > 110) {
          dirY += u.flankDir * 0.55;
        }
        const spd = u.speed * form.speedMult;
        u.x = Math.max(25, Math.min(BATTLE_WIDTH - 25, u.x + dirX * spd * dt));
        u.y = Math.max(GROUND_TOP, Math.min(GROUND_BOTTOM, u.y + dirY * spd * 0.72 * dt));
      }
    }

    // Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.t += dt / p.duration;
      if (p.t >= 1) {
        if (p.target && p.target.alive) {
          this._applyDamage(p.attacker, p.target, p.dmg, false);
        }
        this.projectiles.splice(i, 1);
      } else {
        const arc = Math.sin(p.t * Math.PI) * 52;
        p.x = p.sx + (p.tx - p.sx) * p.t;
        p.y = p.sy + (p.ty - p.sy) * p.t - arc;
      }
    }

    // Update particles & floating texts
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 210 * dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y -= 32 * dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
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

    const eCounts = this.getSideCounts('enemy');
    return {
      winner: this.winner,
      wipedOutEnemy: eCounts.aliveGenerals === 0 && eCounts.troops <= 0,
      enemySoldiersKilled: Math.round(this.enemySoldiersKilled),
      playerSoldiersKilled: Math.round(this.playerSoldiersKilled),
      remainingByGen,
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

    // Distant hills & castle silhouette
    ctx.fillStyle = pal.hill;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_TOP);
    ctx.quadraticCurveTo(220, 75, 480, GROUND_TOP);
    ctx.quadraticCurveTo(780, 62, 1080, GROUND_TOP);
    ctx.lineTo(BATTLE_WIDTH, GROUND_TOP);
    ctx.closePath();
    ctx.fill();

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

    // Sort units by Y for pseudo-3D depth
    const sorted = this.units.filter((u) => u.alive).sort((a, b) => a.y - b.y);
    for (const u of sorted) {
      this._drawUnit(ctx, u);
    }

    // Projectiles (arrows/bolts)
    for (const p of this.projectiles) {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      const angle = Math.atan2(p.ty - p.sy, p.tx - p.sx);
      ctx.moveTo(p.x - Math.cos(angle) * 9, p.y - Math.sin(angle) * 9);
      ctx.lineTo(p.x + Math.cos(angle) * 9, p.y + Math.sin(angle) * 9);
      ctx.stroke();
    }

    // Particles
    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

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
      // Soldier sprite (cavalry / spear / ranged / infantry)
      if (u.category === 'cavalry') {
        ctx.fillStyle = '#6b4a2e';
        ctx.fillRect(u.x - 9, u.y - 11, 18, 8);
      }
      ctx.fillStyle = bodyColor;
      ctx.fillRect(u.x - 4, u.y - (u.category === 'cavalry' ? 21 : 16), 8, 12);
      ctx.fillStyle = '#e3c3a0';
      ctx.beginPath();
      ctx.arc(u.x, u.y - (u.category === 'cavalry' ? 24 : 19), 3.6, 0, Math.PI * 2);
      ctx.fill();

      // Side faction badge dot on shoulder/shield
      ctx.fillStyle = u.side === 'player' ? '#e04848' : '#4a8cd4';
      ctx.fillRect(u.x + dir * 2, u.y - 14, 4, 6);

      // Weapon line
      ctx.strokeStyle = '#d9dfe6';
      ctx.lineWidth = u.category === 'spear' ? 2 : 1.5;
      ctx.beginPath();
      const reach = u.category === 'spear' ? 18 : u.category === 'cavalry' ? 17 : 10;
      ctx.moveTo(u.x + dir * 2, u.y - 12);
      ctx.lineTo(u.x + dir * (reach + (u.swingAnim > 0 ? 5 : 0)), u.y - 14 + (u.swingAnim > 0 ? 6 : 0));
      ctx.stroke();
    }
  }
}
