/**
 * 瓦羅利亞大陸復古羊皮紙彩繪地圖渲染器（HTML5 Canvas, 1000 x 600 邏輯座標）
 */

import { FACTIONS } from '../data/worldData.js';

export const MAP_W = 1000;
export const MAP_H = 600;

// Continent coastline polygon
const CONTINENT_POLY = [
  [115, 220], [160, 145], [275, 110], [375, 58], [485, 42], [615, 68],
  [735, 115], [865, 155], [918, 235], [895, 340], [835, 445], [715, 528],
  [560, 565], [405, 560], [275, 505], [175, 430], [95, 350], [88, 270],
];

export function renderOverworldMap(ctx, state, hovered = null, timeSec = 0) {
  ctx.save();

  // 1. Antique parchment ocean background
  const sea = ctx.createRadialGradient(MAP_W / 2, MAP_H / 2, 120, MAP_W / 2, MAP_H / 2, 620);
  sea.addColorStop(0, '#c8b896');
  sea.addColorStop(1, '#9e8c6b');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, MAP_W, MAP_H);

  // Subtle nautical compass grid lines
  ctx.strokeStyle = 'rgba(72, 54, 32, 0.12)';
  ctx.lineWidth = 1;
  for (let x = 100; x < MAP_W; x += 150) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, MAP_H); ctx.stroke();
  }
  for (let y = 100; y < MAP_H; y += 150) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(MAP_W, y); ctx.stroke();
  }

  // Compass rose (bottom-left)
  _drawCompassRose(ctx, 72, 528, 34);

  // 2. Continent landmass with drop shadow & parchment coastline
  ctx.save();
  ctx.beginPath();
  CONTINENT_POLY.forEach(([px, py], i) => {
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();

  ctx.shadowColor = 'rgba(42, 30, 16, 0.45)';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#dfd0ad';
  ctx.fill();
  ctx.shadowBlur = 0;

  // Clip inside continent to paint the 5 geographical biomes
  ctx.clip();

  // North snow biome
  const north = ctx.createRadialGradient(480, 90, 20, 480, 95, 240);
  north.addColorStop(0, 'rgba(232, 240, 248, 0.92)');
  north.addColorStop(1, 'rgba(232, 240, 248, 0)');
  ctx.fillStyle = north;
  ctx.fillRect(0, 0, MAP_W, 240);

  // South desert biome
  const south = ctx.createRadialGradient(510, 525, 30, 510, 510, 260);
  south.addColorStop(0, 'rgba(219, 178, 102, 0.85)');
  south.addColorStop(1, 'rgba(219, 178, 102, 0)');
  ctx.fillStyle = south;
  ctx.fillRect(200, 340, 620, 260);

  // East emerald forest biome
  const east = ctx.createRadialGradient(800, 290, 25, 780, 290, 210);
  east.addColorStop(0, 'rgba(116, 158, 106, 0.72)');
  east.addColorStop(1, 'rgba(116, 158, 106, 0)');
  ctx.fillStyle = east;
  ctx.fillRect(580, 120, 360, 360);

  // West rocky mountains biome
  const west = ctx.createRadialGradient(185, 295, 20, 195, 295, 190);
  west.addColorStop(0, 'rgba(154, 146, 134, 0.78)');
  west.addColorStop(1, 'rgba(154, 146, 134, 0)');
  ctx.fillStyle = west;
  ctx.fillRect(60, 140, 300, 340);

  // Central green plains
  const center = ctx.createRadialGradient(495, 295, 20, 495, 295, 210);
  center.addColorStop(0, 'rgba(164, 184, 122, 0.55)');
  center.addColorStop(1, 'rgba(164, 184, 122, 0)');
  ctx.fillStyle = center;
  ctx.fillRect(300, 140, 400, 320);

  // Decorative mountain peaks & trees
  _drawDecorations(ctx);
  ctx.restore();

  // Coastline ink border
  ctx.beginPath();
  CONTINENT_POLY.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  ctx.closePath();
  ctx.strokeStyle = '#5c462b';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // 3. Road network between cities
  ctx.save();
  ctx.strokeStyle = 'rgba(92, 68, 42, 0.48)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  const drawnEdges = new Set();
  for (const city of state.cities) {
    for (const nid of city.neighbors) {
      const key = [city.id, nid].sort().join('--');
      if (drawnEdges.has(key)) continue;
      drawnEdges.add(key);
      const nb = state.cities.find((c) => c.id === nid);
      if (!nb) continue;
      ctx.beginPath();
      ctx.moveTo(city.x, city.y);
      ctx.lineTo(nb.x, nb.y);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 4. Player march route line
  const army = state.playerArmy;
  if (Math.hypot(army.targetX - army.x, army.targetY - army.y) > 8) {
    ctx.save();
    ctx.strokeStyle = '#b82828';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(army.x, army.y);
    ctx.lineTo(army.targetX, army.targetY);
    ctx.stroke();
    ctx.restore();
  }

  // 5. Refugee bands
  for (const ref of state.refugees) {
    const isHov = hovered && hovered.type === 'refugee' && hovered.id === ref.id;
    ctx.save();
    ctx.fillStyle = isHov ? '#ffe28a' : '#d4a644';
    ctx.strokeStyle = '#3b2810';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ref.x, ref.y, isHov ? 11 : 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1f150a';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('營', ref.x, ref.y + 4);
    ctx.fillStyle = '#3a2a14';
    ctx.font = 'bold 11px "PingFang TC", sans-serif';
    ctx.fillText(ref.name, ref.x, ref.y + 21);
    ctx.restore();
  }

  // 6. Bandit camps
  for (const b of state.bandits) {
    const isHov = hovered && hovered.type === 'bandit' && hovered.id === b.id;
    ctx.save();
    ctx.fillStyle = isHov ? '#d94848' : '#7a2626';
    ctx.strokeStyle = '#f2d399';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(b.x, b.y, isHov ? 13 : 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff5e0';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('☠', b.x, b.y + 4);
    ctx.fillStyle = '#5c1414';
    ctx.font = 'bold 11px "PingFang TC", sans-serif';
    ctx.fillText(`${b.name} (${b.general.troops}兵)`, b.x, b.y + 23);
    ctx.restore();
  }

  // 7. 15 Cities
  for (const city of state.cities) {
    const fac = FACTIONS[city.factionId] || FACTIONS.bandit;
    const isHov = hovered && hovered.type === 'city' && hovered.id === city.id;
    const r = city.isCapital ? 17 : 13;

    ctx.save();
    if (isHov) {
      ctx.beginPath();
      ctx.arc(city.x, city.y, r + 6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(240, 196, 81, 0.35)';
      ctx.fill();
    }

    // Castle base circle
    ctx.fillStyle = fac.color;
    ctx.strokeStyle = city.factionId === 'player' ? '#ffe07d' : '#261a10';
    ctx.lineWidth = city.factionId === 'player' ? 3 : 2.2;
    ctx.beginPath();
    ctx.arc(city.x, city.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Mini battlement turret icon inside
    ctx.fillStyle = '#fff7e6';
    if (city.isCapital) {
      ctx.fillRect(city.x - 7, city.y - 4, 14, 9);
      ctx.fillRect(city.x - 7, city.y - 8, 4, 4);
      ctx.fillRect(city.x - 2, city.y - 9, 4, 5);
      ctx.fillRect(city.x + 3, city.y - 8, 4, 4);
    } else {
      ctx.fillRect(city.x - 5, city.y - 4, 10, 8);
      ctx.fillRect(city.x - 5, city.y - 7, 3, 3);
      ctx.fillRect(city.x + 2, city.y - 7, 3, 3);
    }

    // City nameplate
    const label = `${city.name}${city.isCapital ? '★' : ''}`;
    ctx.font = city.isCapital ? 'bold 13px "Noto Serif TC", serif' : 'bold 12px "Noto Serif TC", serif';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(26, 19, 12, 0.84)';
    ctx.fillRect(city.x - tw / 2 - 5, city.y + r + 3, tw + 10, 17);
    ctx.fillStyle = city.factionId === 'player' ? '#ffe38c' : '#f5ebd6';
    ctx.textAlign = 'center';
    ctx.fillText(label, city.x, city.y + r + 15);
    ctx.restore();
  }

  // 8. Player Army Token (pulsing crimson & gold standard)
  const pulse = 1 + Math.sin(timeSec * 5) * 0.14;
  ctx.save();
  ctx.beginPath();
  ctx.arc(army.x, army.y, 17 * pulse, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 224, 125, 0.7)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#9e1f1f';
  ctx.strokeStyle = '#ffd966';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(army.x, army.y, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fff5d6';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('⚔', army.x, army.y + 5);

  const hero = state.generals.find((g) => g.isProtagonist);
  const totalTroops = state.playerArmy.generalIds.reduce((sum, id) => {
    const g = state.generals.find((x) => x.id === id);
    return sum + (g ? g.troops : 0);
  }, 0);
  const badge = `${hero ? hero.name : '我軍'} (${totalTroops}兵)`;
  ctx.font = 'bold 11px "PingFang TC", sans-serif';
  const bw = ctx.measureText(badge).width;
  ctx.fillStyle = 'rgba(128, 22, 22, 0.92)';
  ctx.fillRect(army.x - bw / 2 - 5, army.y - 33, bw + 10, 16);
  ctx.fillStyle = '#ffebb0';
  ctx.fillText(badge, army.x, army.y - 21);
  ctx.restore();

  ctx.restore();
}

function _drawCompassRose(ctx, cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(68, 48, 26, 0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = i === 0 ? '#7a2424' : '#4d3922';
    ctx.beginPath();
    ctx.moveTo(0, -r + 3);
    ctx.lineTo(5, 0);
    ctx.lineTo(-5, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#4d3922';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', 0, -r - 4);
  ctx.restore();
}

function _drawDecorations(ctx) {
  // Western mountains
  const peaks = [[175, 235], [205, 255], [140, 355], [220, 330], [310, 175], [400, 105], [540, 95]];
  ctx.fillStyle = 'rgba(92, 78, 62, 0.35)';
  for (const [mx, my] of peaks) {
    ctx.beginPath();
    ctx.moveTo(mx - 16, my + 10);
    ctx.lineTo(mx, my - 12);
    ctx.lineTo(mx + 16, my + 10);
    ctx.closePath();
    ctx.fill();
  }
  // Eastern forest pines
  const trees = [[740, 195], [775, 220], [810, 295], [730, 315], [820, 345], [665, 285]];
  ctx.fillStyle = 'rgba(42, 82, 48, 0.38)';
  for (const [tx, ty] of trees) {
    ctx.beginPath();
    ctx.moveTo(tx - 8, ty + 8);
    ctx.lineTo(tx, ty - 9);
    ctx.lineTo(tx + 8, ty + 8);
    ctx.closePath();
    ctx.fill();
  }
}

export function hitTestOverworld(state, mx, my) {
  for (const city of state.cities) {
    const r = city.isCapital ? 20 : 16;
    if (Math.hypot(mx - city.x, my - city.y) <= r) {
      return { type: 'city', id: city.id, item: city };
    }
  }
  for (const b of state.bandits) {
    if (Math.hypot(mx - b.x, my - b.y) <= 16) {
      return { type: 'bandit', id: b.id, item: b };
    }
  }
  for (const r of state.refugees) {
    if (Math.hypot(mx - r.x, my - r.y) <= 15) {
      return { type: 'refugee', id: r.id, item: r };
    }
  }
  return null;
}
