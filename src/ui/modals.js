/**
 * 羊皮紙風格遊戲彈窗元件：劇本事件、城池內政、武將爵位/轉職、酒館、存檔與戰後俘虜處置
 */

import { renderPortraitSVG } from '../art/portraits.js';
import { ACHIEVEMENTS } from '../data/achievements.js';
import { BONDS, getActiveBonds } from '../data/bonds.js';
import { HERO_LORE, getHeroLore } from '../data/codex.js';
import { EQUIPMENT_ITEMS } from '../data/equipment.js';
import { FORMATIONS, RANKS, SKILLS, TROOP_TYPES } from '../data/ranksAndTroops.js';
import { FACTIONS, INITIAL_GENERALS, TAVERN_COMPANIONS } from '../data/worldData.js';
import {
  estimateBattleOdds,
  getCargoCount,
  getCityGoodsPrices,
  getFactionDiplomacy,
  getKingdomRankings,
  getMaxCargo,
  getPlayerArmyGenerals,
} from '../engine/overworldEngine.js';
import { getEquipmentBonuses, getNextRank, getUnlockedTroops, xpToNextLevel } from '../engine/progression.js';
import { listSaveSlots } from '../engine/saveSystem.js';

export function renderStoryEventModal(evt) {
  return `
    <div class="modal-backdrop" id="event-modal">
      <div class="modal-box parchment-panel">
        <div class="modal-header">
          <h3>📜 ${evt.title}</h3>
          <span class="tag tag-crimson">${evt.isRandom ? '大陸奇遇' : '主線史詩劇本'}</span>
        </div>
        <div class="modal-body">
          <div class="event-layout">
            <div class="portrait-frame">
              ${renderPortraitSVG(evt.portrait || 'companion', 2)}
            </div>
            <div>
              <div class="event-text">${evt.text}</div>
              <div class="choice-list">
                ${evt.choices.map((c, idx) => `
                  <button class="choice-btn" data-event-choice="${idx}">
                    <strong>▶ ${c.label}</strong>
                    <span>${c.hint}</span>
                  </button>
                `).join('')}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

export function renderCityModal(state, cityId) {
  const city = state.cities.find((c) => c.id === cityId);
  if (!city) return '';
  const fac = FACTIONS[city.factionId] || FACTIONS.bandit;
  const isOwned = city.factionId === 'player';
  const defenders = state.generals.filter((g) => g.cityId === city.id && g.factionId === city.factionId);
  const playerGens = state.generals.filter((g) => g.factionId === 'player');
  const currentGov = isOwned ? playerGens.find((g) => g.cityId === city.id) : null;
  const availableGovCandidates = isOwned ? playerGens.filter((g) => !g.isProtagonist) : [];
  const currentTaxRate = state.taxRate || 'normal';
  const cityTier = city.tier || (city.isCapital ? 2 : 1);
  const tierLabel = cityTier >= 3 ? 'Lv.3 皇家都城' : cityTier === 2 ? 'Lv.2 要塞堡' : 'Lv.1 邊境鎮';
  const odds = !isOwned ? estimateBattleOdds(getPlayerArmyGenerals(state), defenders) : null;
  const oddsStyle = odds
    ? odds.ratio >= 1.05
      ? 'border:1px solid var(--emerald);background:rgba(46,125,79,0.12);color:var(--emerald);'
      : odds.ratio >= 0.8
        ? 'border:1px solid var(--gold-dark);background:rgba(184,137,51,0.14);color:var(--gold-dark);'
        : 'border:1px solid var(--crimson);background:rgba(143,36,36,0.1);color:var(--crimson);'
    : '';

  const canTrade = isOwned || getFactionDiplomacy(state, city.factionId).status !== 'war';
  const cargoCount = getCargoCount(state);
  const maxCargo = getMaxCargo(state);
  const marketGoods = canTrade ? getCityGoodsPrices(city) : [];

  return `
    <div class="modal-backdrop" id="city-modal">
      <div class="modal-box parchment-panel">
        <div class="modal-header">
          <h3>🏰 ${city.name} ${city.isCapital ? '（王都）' : ''} <span class="tag">${tierLabel}</span> — ${fac.name}</h3>
          <button class="btn btn-sm" data-close-modal="1">關閉</button>
        </div>
        <div class="modal-body">
          <p style="font-size:13px;color:var(--ink-secondary);">${city.desc}</p>
          <div class="grid-3">
            <div class="parchment-card">
              <h4>商業經濟</h4>
              <strong style="font-size:20px;color:var(--gold-dark);">${city.economy} / 100</strong>
              <p>每月提供約 ${Math.floor(city.economy * 2.6 + city.population * 0.008)} 金幣稅收</p>
            </div>
            <div class="parchment-card">
              <h4>城防堅固</h4>
              <strong style="font-size:20px;color:var(--crimson);">${city.defense} / 100</strong>
              <p>影響守軍回血與防禦強度</p>
            </div>
            <div class="parchment-card">
              <h4>人口與預備兵</h4>
              <strong style="font-size:20px;color:var(--emerald);">${city.manpower} 名</strong>
              <p>城鎮人口：${city.population.toLocaleString()}</p>
            </div>
          </div>

          ${isOwned ? `
            <div class="parchment-card">
              <h4>內政建設指令（開發/修築 100 金幣｜搜索 40 金幣｜升階 ${cityTier === 1 ? '300' : '600'} 金幣）</h4>
              <div class="control-btn-row" style="margin-top:4px;">
                <button class="btn btn-gold" data-city-action="develop" data-city-id="${city.id}">📈 開發商業 (+8 經濟)</button>
                <button class="btn btn-primary" data-city-action="fortify" data-city-id="${city.id}">🧱 修築城防 (+8 城防)</button>
                <button class="btn btn-emerald" ${city.lastSearchKey === `${state.year}-${state.month}` ? 'disabled' : ''} data-city-action="search" data-city-id="${city.id}">🔍 搜索寶物/人才 (40金)</button>
                <button class="btn btn-gold" ${cityTier >= 3 ? 'disabled' : ''} data-city-action="upgrade" data-city-id="${city.id}">🏰 城池升階 (${cityTier >= 3 ? '已滿級' : cityTier === 1 ? '300金' : '600金'})</button>
              </div>
            </div>
            <div class="parchment-card">
              <h4>🏛️ 城池總督駐守（提升每月稅收與預備兵，並率部協防城池）</h4>
              ${currentGov ? `
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-top:4px;padding:6px 8px;background:rgba(184,137,51,0.14);border-radius:4px;">
                  <div>
                    <strong>${currentGov.name}</strong>
                    <span class="tag tag-emerald">駐守總督</span>
                    <span style="font-size:12px;margin-left:6px;color:var(--ink-secondary);">
                      智 ${currentGov.intellect}（月稅 +${Math.floor(currentGov.intellect * 0.6)}金）｜統 ${currentGov.leadership}（預備兵 +${Math.floor(currentGov.leadership * 0.25)}/月）
                    </span>
                  </div>
                  <button class="btn btn-sm btn-primary" data-unassign-gov="${currentGov.id}">解除總督</button>
                </div>
              ` : availableGovCandidates.length > 0 ? `
                <div style="display:flex;flex-direction:column;gap:6px;margin-top:4px;">
                  ${availableGovCandidates.map((g) => {
                    const otherCity = g.cityId ? state.cities.find((c) => c.id === g.cityId) : null;
                    return `
                      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding:5px 8px;background:rgba(255,255,255,0.45);border-radius:4px;">
                        <div style="font-size:12px;">
                          <strong>${g.name}</strong> (Lv.${g.level})
                          ${otherCity ? `<span class="tag">現任 ${otherCity.name} 總督</span>` : ''}
                          <span style="margin-left:6px;color:var(--ink-secondary);">
                            月稅 +${Math.floor(g.intellect * 0.6)}金 · 預備兵 +${Math.floor(g.leadership * 0.25)}
                          </span>
                        </div>
                        <button class="btn btn-sm btn-gold" data-assign-gov="${g.id}:${city.id}">指派為總督</button>
                      </div>
                    `;
                  }).join('')}
                </div>
              ` : `
                <p style="font-size:12px;color:var(--ink-secondary);margin-top:4px;">尚無可指派的副將（主角無法出任總督，請先至酒館招賢或勸降敵將）。</p>
              `}
            </div>
            <div class="parchment-card">
              <h4>⚖️ 王國稅率政策（全領地通用）</h4>
              <div class="control-btn-row" style="margin-top:4px;">
                <button class="btn btn-sm ${currentTaxRate === 'low' ? 'btn-active' : ''}" data-tax-rate="low">🌾 輕稅 (75%稅 · 人口+30% · 名望+3/月)</button>
                <button class="btn btn-sm ${currentTaxRate === 'normal' ? 'btn-active' : ''}" data-tax-rate="normal">⚖ 標準 (100%稅 · 均衡發展)</button>
                <button class="btn btn-sm ${currentTaxRate === 'heavy' ? 'btn-active' : ''}" data-tax-rate="heavy">💰 重稅 (135%稅 · 名望-4/月)</button>
              </div>
            </div>
            <div class="parchment-card">
              <h4>軍營徵兵（使用城池預備兵與金幣補充我方武將兵力）</h4>
              <div style="display:flex;flex-direction:column;gap:8px;margin-top:4px;">
                ${playerGens.map((g) => {
                  const tDef = TROOP_TYPES[g.troopType] || TROOP_TYPES.militia;
                  const unitCost = Math.max(5, Math.floor(tDef.cost * 0.45));
                  const full = g.troops >= g.maxTroops;
                  return `
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 8px;background:rgba(255,255,255,0.45);border-radius:4px;">
                      <div>
                        <strong>${g.name}</strong> <span class="tag">${tDef.name}</span>
                        <span style="font-size:12px;margin-left:6px;">兵力：${g.troops} / ${g.maxTroops}（${unitCost}金/人）</span>
                      </div>
                      <div style="display:flex;gap:6px;">
                        <button class="btn btn-sm btn-emerald" ${full ? 'disabled' : ''} data-recruit-gen="${g.id}" data-recruit-amt="10" data-city-id="${city.id}">募 10 兵</button>
                        <button class="btn btn-sm btn-gold" ${full ? 'disabled' : ''} data-recruit-gen="${g.id}" data-recruit-amt="999" data-city-id="${city.id}">補滿編制</button>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          ` : `
            <div class="parchment-card">
              <h4>敵軍守城情報</h4>
              ${odds ? `
                <div style="padding:7px 10px;border-radius:4px;margin-bottom:8px;font-size:13px;font-weight:700;${oddsStyle}">
                  ⚖ 戰前勝算預估：${odds.label}（我軍戰力 ${odds.playerPower} vs 守軍 ${odds.enemyPower}）
                </div>
              ` : ''}
              ${defenders.length ? defenders.map((d) => {
                const tDef = TROOP_TYPES[d.troopType] || TROOP_TYPES.militia;
                return `<p>⚔ <strong>${d.name}</strong>（Lv.${d.level} ${d.title}）— 率領 <strong>${d.troops} 名 ${tDef.name}</strong></p>`;
              }).join('') : `<p>城內無名將駐守，僅餘城防校尉與約 ${Math.max(16, Math.floor(city.manpower * 0.22))} 名守軍，是絕佳的攻城良機！</p>`}
            </div>
          `}

          ${canTrade ? `
            <div class="parchment-card">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px;">
                <h4 style="margin:0;">⚖ 商會特產行市 (Trade Market)</h4>
                <span style="font-size:12px;color:var(--ink-secondary);">
                  貨艙容量：<strong>${cargoCount} / ${maxCargo}</strong> ｜ 金幣：<strong style="color:var(--gold-dark);">${state.gold}</strong>
                </span>
              </div>
              <div style="display:flex;flex-direction:column;gap:6px;">
                ${marketGoods.map((g) => {
                  const ownedQty = state.cargo?.[g.id] || 0;
                  const tagCls = g.tag === '特產低價'
                    ? 'tag tag-emerald'
                    : g.tag === '稀缺高價'
                      ? 'tag tag-crimson'
                      : 'tag';
                  return `
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding:6px 8px;background:rgba(255,255,255,0.45);border-radius:4px;">
                      <div style="display:flex;align-items:center;flex-wrap:wrap;gap:6px;font-size:12px;">
                        <strong style="font-size:13px;">${g.icon} ${g.name}</strong>
                        <span class="${tagCls}">${g.tag}</span>
                        <span>單價：<strong style="color:var(--gold-dark);">${g.price} 金</strong></span>
                        <span style="color:var(--ink-secondary);">持有：<strong>${ownedQty}</strong></span>
                      </div>
                      <div style="display:flex;gap:4px;">
                        <button class="btn btn-sm btn-emerald" ${state.gold < g.price || cargoCount >= maxCargo ? 'disabled' : ''} data-trade-buy="${city.id}:${g.id}:1">買1</button>
                        <button class="btn btn-sm btn-emerald" ${state.gold < g.price * 5 || cargoCount + 5 > maxCargo ? 'disabled' : ''} data-trade-buy="${city.id}:${g.id}:5">買5</button>
                        <button class="btn btn-sm btn-gold" ${ownedQty < 1 ? 'disabled' : ''} data-trade-sell="${city.id}:${g.id}:1">賣1</button>
                        <button class="btn btn-sm btn-gold" ${ownedQty < 1 ? 'disabled' : ''} data-trade-sell="${city.id}:${g.id}:999">全賣</button>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}
        </div>
        <div class="modal-footer">
          ${!isOwned ? `<button class="btn btn-primary" data-march-city="${city.id}">⚔ 率軍出征攻打 ${city.name}</button>` : `<button class="btn btn-emerald" data-march-city="${city.id}">🚩 移防進駐 ${city.name}</button>`}
          <button class="btn" data-close-modal="1">返回大地圖</button>
        </div>
      </div>
    </div>
  `;
}

export function renderGeneralsModal(state, activeTab = 'roster') {
  const playerGens = state.generals.filter((g) => g.factionId === 'player');
  const activeIds = state.playerArmy.generalIds;
  const activeArmyGens = activeIds
    .map((id) => playerGens.find((g) => g.id === id))
    .filter(Boolean);
  const activeBonds = getActiveBonds(activeArmyGens);
  const activeBondIds = new Set(activeBonds.map((b) => b.id));
  const hero = playerGens.find((g) => g.isProtagonist) || playerGens[0];
  const heroRankIdx = hero ? (hero.rankIndex || 0) : 0;

  return `
    <div class="modal-backdrop" id="generals-modal">
      <div class="modal-box parchment-panel" style="max-width:860px;">
        <div class="modal-header">
          <h3>⚔ 軍團名冊・爵位封賞・兵種轉職</h3>
          <button class="btn btn-sm" data-close-modal="1">關閉</button>
        </div>
        <div class="modal-body">
          <div class="tabs-row">
            <button class="btn btn-sm ${activeTab === 'roster' ? 'btn-active' : ''}" data-gen-tab="roster">我方武將 (${playerGens.length})</button>
            <button class="btn btn-sm ${activeTab === 'tavern' ? 'btn-active' : ''}" data-gen-tab="tavern">酒館招賢 (${state.tavernPool.length})</button>
            <button class="btn btn-sm ${activeTab === 'formation' ? 'btn-active' : ''}" data-gen-tab="formation">預設戰場陣型・爵位圖鑑</button>
            <button class="btn btn-sm ${activeTab === 'equipment' ? 'btn-active' : ''}" data-gen-tab="equipment">🛡 神兵裝備庫 (${(state.inventory || []).length})</button>
          </div>

          ${activeTab === 'roster' ? `
            <p style="font-size:12px;color:var(--ink-secondary);">
              每支主力軍團最多可編制 <strong>3 名武將</strong>共同出戰（目前：${activeIds.length}/3）。升級與晉升中世紀爵位將大幅提高帶兵上限（5 → 200 兵）並解鎖高階兵種與武將技！
            </p>
            <div class="parchment-card" style="margin-bottom:4px;">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px;">
                <h4 style="margin:0;">🔗 武將羈絆（目前出征軍團已觸發 ${activeBonds.length} / ${BONDS.length}）</h4>
                <span style="font-size:11px;color:var(--ink-secondary);">出征陣容同時滿足條件時於戰場自動生效</span>
              </div>
              <div class="grid-2" style="gap:6px;">
                ${BONDS.map((b) => {
                  const isActive = activeBondIds.has(b.id);
                  const style = isActive
                    ? 'padding:6px 8px;border-radius:4px;border:1px solid var(--gold-dark);background:rgba(214,165,64,0.16);'
                    : 'padding:6px 8px;border-radius:4px;background:rgba(255,255,255,0.4);opacity:0.82;';
                  return `
                    <div style="${style}">
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
                        <strong style="font-size:12px;">${b.icon} ${b.name}</strong>
                        <span class="tag ${isActive ? 'tag-emerald' : ''}">${isActive ? '✓ 已觸發' : '未觸發'}</span>
                      </div>
                      <div style="font-size:11px;font-weight:700;color:var(--crimson);margin-top:2px;">${b.bonusText}</div>
                      <div style="font-size:11px;color:var(--ink-secondary);margin-top:2px;">${b.desc}</div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
            <div style="display:flex;flex-direction:column;gap:12px;">
              ${playerGens.map((g) => {
                const rank = RANKS[g.rankIndex || 0];
                const nextInfo = getNextRank(g, state.renown);
                const unlockedTroops = getUnlockedTroops(g.rankIndex || 0);
                const tDef = TROOP_TYPES[g.troopType] || TROOP_TYPES.militia;
                const inArmy = activeIds.includes(g.id);
                const xpNeed = xpToNextLevel(g.level);
                const eq = g.equipment || {};
                const eqBonus = getEquipmentBonuses(g);
                const eqWeapon = eq.weapon ? EQUIPMENT_ITEMS[eq.weapon]?.name || eq.weapon : '無';
                const eqArmor = eq.armor ? EQUIPMENT_ITEMS[eq.armor]?.name || eq.armor : '無';
                const eqMount = eq.mount ? EQUIPMENT_ITEMS[eq.mount]?.name || eq.mount : '無';
                const bonusParts = [];
                if (eqBonus.might) bonusParts.push(`武+${eqBonus.might}`);
                if (eqBonus.intellect) bonusParts.push(`智+${eqBonus.intellect}`);
                if (eqBonus.leadership) bonusParts.push(`統+${eqBonus.leadership}`);
                if (eqBonus.hpBonus) bonusParts.push(`體+${eqBonus.hpBonus}`);
                if (eqBonus.troopBonus) bonusParts.push(`兵+${eqBonus.troopBonus}`);
                return `
                  <div class="parchment-card">
                    <div style="display:grid;grid-template-columns:86px 1fr;gap:14px;align-items:start;">
                      <div class="portrait-frame" style="padding:4px;">
                        ${renderPortraitSVG(g.portrait, g.rankIndex || 0)}
                      </div>
                      <div style="display:flex;flex-direction:column;gap:6px;">
                        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
                          <div>
                            <strong style="font-size:16px;">${g.name}</strong>
                            <span class="tag tag-crimson">${rank.name}</span>
                            <span class="tag">Lv.${g.level}</span>
                            ${g.isProtagonist ? '<span class="tag tag-emerald">主帥</span>' : ''}
                          </div>
                          <div style="display:flex;gap:6px;">
                            ${!g.isProtagonist ? `
                              <button class="btn btn-sm ${inArmy ? 'btn-active' : ''}" data-toggle-army="${g.id}">
                                ${inArmy ? '✓ 已編入出征軍團' : '+ 編入出征軍團'}
                              </button>
                            ` : ''}
                            <button class="btn btn-sm btn-emerald" ${g.troops >= g.maxTroops ? 'disabled' : ''} data-recruit-gen="${g.id}" data-recruit-amt="999">
                              募兵補滿 (${g.troops}/${g.maxTroops})
                            </button>
                          </div>
                        </div>

                        <div style="display:flex;flex-wrap:wrap;gap:12px;font-size:12px;color:var(--ink-secondary);">
                          <span>武力 <strong>${g.might}</strong></span>
                          <span>智力 <strong>${g.intellect}</strong></span>
                          <span>統御 <strong>${g.leadership}</strong></span>
                          <span>體力 <strong>${g.hp}/${g.maxHp}</strong></span>
                          <span>經驗 <strong>${g.xp}/${xpNeed}</strong></span>
                          <span>已學武將技：<strong>${(g.skills || []).map((s) => SKILLS[s]?.name).join('、')}</strong></span>
                        </div>

                        <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:5px 8px;background:rgba(184,137,51,0.1);border-radius:4px;font-size:12px;color:var(--ink-primary);">
                          <span>⚔ 武器：<strong>${eqWeapon}</strong></span>
                          <span>🛡 防具：<strong>${eqArmor}</strong></span>
                          <span>🐴 戰馬：<strong>${eqMount}</strong></span>
                          ${bonusParts.length ? `<span class="tag tag-emerald">${bonusParts.join(' · ')}</span>` : ''}
                        </div>

                        ${nextInfo ? `
                          <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 9px;background:rgba(184,137,51,0.14);border-radius:4px;font-size:12px;">
                            <span>下階爵位：<strong>${nextInfo.nextRank.name}</strong>（需求 Lv.${nextInfo.nextRank.minLevel}${g.isProtagonist ? ` & 名望 ${nextInfo.nextRank.minRenown}` : ''} → 基礎帶兵 ${nextInfo.nextRank.baseTroops}）</span>
                            <button class="btn btn-sm btn-gold" ${nextInfo.canPromote ? '' : 'disabled'} data-promote-gen="${g.id}">👑 立即晉升爵位</button>
                          </div>
                        ` : `<div style="font-size:12px;color:var(--crimson);font-weight:700;">👑 已達最高爵位「大陸皇帝」！</div>`}

                        <div style="display:flex;align-items:center;flex-wrap:wrap;gap:6px;font-size:12px;">
                          <span>目前兵種（<strong>${tDef.name}</strong>）切換：</span>
                          ${unlockedTroops.map((tid) => {
                            const td = TROOP_TYPES[tid];
                            const isCur = tid === g.troopType;
                            return `
                              <button class="btn btn-sm ${isCur ? 'btn-active' : ''}" ${isCur ? 'disabled' : ''} data-switch-troop="${g.id}:${tid}" title="${td.desc}">
                                ${td.name}${isCur ? '' : ` (${td.cost * 2}金)`}
                              </button>
                            `;
                          }).join('')}
                        </div>
                      </div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          ` : ''}

          ${activeTab === 'tavern' ? `
            <p style="font-size:12px;color:var(--ink-secondary);">在酒館招募懷才不遇的草根豪傑與流亡軍師，擴張你的軍團戰力（目前金幣：<strong>${state.gold}</strong>）。</p>
            ${state.tavernPool.length === 0 ? '<p>酒館裡已無在野豪傑，去戰場上俘虜並勸降敵國名將吧！</p>' : `
              <div class="grid-2">
                ${state.tavernPool.map((c) => {
                  const td = TROOP_TYPES[c.troopType] || TROOP_TYPES.militia;
                  return `
                    <div class="parchment-card">
                      <div style="display:grid;grid-template-columns:68px 1fr;gap:10px;">
                        <div class="portrait-frame" style="padding:3px;">${renderPortraitSVG(c.portrait, c.rankIndex)}</div>
                        <div>
                          <h4>${c.name} <span class="tag">${c.title}</span></h4>
                          <p>${c.desc}</p>
                          <p style="margin-top:4px;font-weight:700;color:var(--ink-primary);">
                            Lv.${c.level} ｜ 武${c.might} 智${c.intellect} 統${c.leadership} ｜ 自帶 ${c.troops} 名${td.name}
                          </p>
                          <button class="btn btn-sm btn-gold" style="margin-top:6px;" ${state.gold < c.hireCost ? 'disabled' : ''} data-hire-comp="${c.id}">
                            💰 招募入夥（${c.hireCost} 金幣）
                          </button>
                        </div>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            `}
          ` : ''}

          ${activeTab === 'formation' ? `
            <p style="font-size:12px;color:var(--ink-secondary);">選擇軍團進場時的預設陣型（戰鬥中亦可隨時切換）：</p>
            <div class="grid-2">
              ${Object.values(FORMATIONS).map((f) => `
                <div class="parchment-card" style="${state.playerArmy.formation === f.id ? 'border:2px solid var(--crimson);' : ''}">
                  <h4>${f.name} ${state.playerArmy.formation === f.id ? '<span class="tag tag-crimson">使用中</span>' : ''}</h4>
                  <p>${f.desc}</p>
                  <button class="btn btn-sm ${state.playerArmy.formation === f.id ? 'btn-active' : ''}" data-set-default-form="${f.id}">設為預設陣型</button>
                </div>
              `).join('')}
            </div>

            <div class="guide-section">
              <div class="guide-section-header">
                <span class="wax-seal" aria-hidden="true">徽</span>
                <div>
                  <h4>📜 爵位與兵種圖鑑</h4>
                  <p>善用兵種相剋與爵位晉升，以少勝多，從無名小卒一路封侯稱帝。</p>
                </div>
              </div>

              <div class="counter-rules-grid">
                <div class="counter-rule-card counter-spear">
                  <span class="counter-badge">+40%</span>
                  <strong>長槍克騎兵</strong>
                  <span>長槍兵、重裝長槍、皇家戟兵對騎兵造成 140% 傷害</span>
                </div>
                <div class="counter-rule-card counter-cavalry">
                  <span class="counter-badge">+40%</span>
                  <strong>騎兵克弓弩</strong>
                  <span>輕騎兵、聖殿騎士、帝國重甲騎兵對弓弩造成 140% 傷害</span>
                </div>
                <div class="counter-rule-card counter-ranged">
                  <span class="counter-badge">+35%</span>
                  <strong>弓弩克長槍</strong>
                  <span>弓箭手、帝國弩手、精銳長弓、鋼鐵連弩對長槍造成 135% 傷害</span>
                </div>
                <div class="counter-rule-card counter-shield">
                  <span class="counter-badge counter-badge-def">-35%</span>
                  <strong>重盾減箭傷</strong>
                  <span>盾牌步兵、重甲劍士等步兵承受遠程箭矢傷害減少 35%</span>
                </div>
              </div>

              <div class="rank-table-wrap">
                <table class="medieval-table">
                  <thead>
                    <tr>
                      <th>階級爵位</th>
                      <th>基礎帶兵</th>
                      <th>晉升需求</th>
                      <th>解鎖兵種</th>
                      <th>解鎖武將技</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${RANKS.map((r, idx) => {
                      const isCurrent = idx === heroRankIdx;
                      const troopsLabel = (r.unlockTroops || [])
                        .map((tid) => TROOP_TYPES[tid]?.name || tid)
                        .join('、');
                      const skillLabel = SKILLS[r.unlockSkill]?.name || r.unlockSkill;
                      const troopsCountText = idx === RANKS.length - 1 ? `${r.baseTroops}+ 兵` : `${r.baseTroops} 兵`;
                      return `
                        <tr class="${isCurrent ? 'rank-row-current' : ''}">
                          <td class="rank-name-cell">
                            <span class="rank-seal-num">${idx + 1}</span>
                            <strong>${r.name}</strong>
                            ${isCurrent ? '<span class="wax-seal-pill">目前</span>' : ''}
                          </td>
                          <td class="rank-troops-cell">${troopsCountText}</td>
                          <td>Lv.${r.minLevel} ／ 名望 ${r.minRenown}</td>
                          <td>${troopsLabel}</td>
                          <td><span class="tag tag-crimson">${skillLabel}</span></td>
                        </tr>
                      `;
                    }).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          ` : ''}

          ${activeTab === 'equipment' ? (() => {
            const inventory = state.inventory || [];
            const slotLabels = { weapon: '武器', armor: '防具', mount: '戰馬' };
            const rarityMeta = {
              common: { label: '普通', tagClass: 'tag' },
              rare: { label: '精良', tagClass: 'tag tag-emerald' },
              legendary: { label: '傳說', tagClass: 'tag tag-crimson' },
            };
            const formatBonuses = (item) => {
              const parts = [];
              if (item.might) parts.push(`武力 +${item.might}`);
              if (item.intellect) parts.push(`智力 +${item.intellect}`);
              if (item.leadership) parts.push(`統御 +${item.leadership}`);
              if (item.hpBonus) parts.push(`體力 +${item.hpBonus}`);
              if (item.troopBonus) parts.push(`帶兵 +${item.troopBonus}`);
              return parts.join(' ｜ ');
            };
            return `
              <p style="font-size:12px;color:var(--ink-secondary);">
                在戰場擊破盜匪與敵國名將所繳獲的神兵利器（目前行囊：<strong>${inventory.length}</strong> 件）。為武將裝備後立即生效，舊裝備將自動退回裝備庫。
              </p>
              ${inventory.length === 0 ? '<div class="parchment-card"><p>目前神兵裝備庫尚無閒置裝備，快率軍剿匪、攻城或至下方軍械商鋪採購吧！</p></div>' : `
                <div class="grid-2">
                  ${inventory.map((itemId) => {
                    const item = EQUIPMENT_ITEMS[itemId];
                    if (!item) return '';
                    const rInfo = rarityMeta[item.rarity] || rarityMeta.common;
                    const borderStyle = item.rarity === 'legendary'
                      ? 'border:2px solid var(--gold-dark);background:rgba(214,165,64,0.12);'
                      : '';
                    return `
                      <div class="parchment-card" style="${borderStyle}">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                          <h4 style="margin:0;">${item.name}</h4>
                          <div style="display:flex;gap:4px;">
                            <span class="tag">${slotLabels[item.slot] || item.slot}</span>
                            <span class="${rInfo.tagClass}">${rInfo.label}</span>
                          </div>
                        </div>
                        <p style="font-size:12px;color:var(--ink-secondary);margin-top:4px;">${item.desc}</p>
                        <p style="font-size:12px;font-weight:700;color:var(--crimson);margin-top:4px;">${formatBonuses(item)}</p>
                        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">
                          ${playerGens.map((g) => `
                            <button class="btn btn-sm btn-gold" data-equip-item="${g.id}:${item.id}">
                              裝備給 ${g.name}
                            </button>
                          `).join('')}
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              `}

              <div style="margin-top:16px;padding-top:12px;border-top:1px solid rgba(90,65,40,0.28);">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                  <h4 style="margin:0;">🏪 軍械商鋪 (City Armory)</h4>
                  <span style="font-size:12px;color:var(--ink-secondary);">目前金幣：<strong style="color:var(--gold-dark);">${state.gold}</strong> 金</span>
                </div>
                <div class="grid-2">
                  ${Object.values(EQUIPMENT_ITEMS)
                    .filter((item) => item.rarity === 'common' || item.rarity === 'rare')
                    .map((item) => {
                      const rInfo = rarityMeta[item.rarity] || rarityMeta.common;
                      return `
                        <div class="parchment-card">
                          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                            <h4 style="margin:0;">${item.name}</h4>
                            <div style="display:flex;gap:4px;">
                              <span class="tag">${slotLabels[item.slot] || item.slot}</span>
                              <span class="${rInfo.tagClass}">${rInfo.label}</span>
                            </div>
                          </div>
                          <p style="font-size:12px;color:var(--ink-secondary);margin-top:4px;">${item.desc}</p>
                          <p style="font-size:12px;font-weight:700;color:var(--crimson);margin-top:4px;">${formatBonuses(item)}</p>
                          <div style="margin-top:8px;">
                            <button class="btn btn-sm btn-gold" ${state.gold < item.cost ? 'disabled' : ''} data-buy-item="${item.id}">
                              💰 購買 (${item.cost}金)
                            </button>
                          </div>
                        </div>
                      `;
                    }).join('')}
                </div>
              </div>
            `;
          })() : ''}
        </div>
      </div>
    </div>
  `;
}

export function renderDiplomacyModal(state) {
  const kingdomIds = ['iron_lion', 'frostwolf', 'sunspire', 'emerald_vale', 'silver_eagle'];
  const statusDisplay = (dip) => {
    if (dip.status === 'ally') return { text: '同盟', cls: 'tag tag-emerald' };
    if (dip.status === 'truce') {
      const m = dip.truceMonths || 0;
      return { text: m > 0 ? `停戰（剩餘 ${m} 月）` : '停戰', cls: 'tag' };
    }
    if (dip.status === 'war') return { text: '交戰', cls: 'tag tag-crimson' };
    return { text: '中立', cls: 'tag' };
  };

  return `
    <div class="modal-backdrop" id="diplomacy-modal">
      <div class="modal-box parchment-panel" style="max-width:780px;">
        <div class="modal-header">
          <h3>🤝 五大王國外交廳</h3>
          <button class="btn btn-sm" data-close-modal="1">關閉</button>
        </div>
        <div class="modal-body">
          <p style="font-size:12px;color:var(--ink-secondary);">
            縱橫捭闔、遠交近攻。透過贈禮提升關係（達 +50 自動締結同盟）、簽署 6 個月停戰協議以穩固後方，或正式宣戰奪取天下（目前金幣：<strong>${state.gold}</strong>）。
          </p>
          <div style="display:flex;flex-direction:column;gap:10px;">
            ${kingdomIds.map((fid) => {
              const fac = FACTIONS[fid];
              if (!fac) return '';
              const dip = getFactionDiplomacy(state, fid);
              const st = statusDisplay(dip);
              const cityCount = state.cities.filter((c) => c.factionId === fid).length;
              const relColor = dip.relation >= 30 ? 'var(--emerald)' : dip.relation <= -30 ? 'var(--crimson)' : 'var(--ink-primary)';
              return `
                <div class="parchment-card">
                  <div style="display:grid;grid-template-columns:72px 1fr;gap:12px;align-items:center;">
                    <div class="portrait-frame" style="padding:3px;">
                      ${renderPortraitSVG(fac.portrait, 4)}
                    </div>
                    <div style="display:flex;flex-direction:column;gap:6px;">
                      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
                        <div>
                          <strong style="font-size:15px;">${fac.bannerSymbol || ''} ${fac.name}</strong>
                          <span class="${st.cls}">${st.text}</span>
                          <span class="tag">領地 ${cityCount} 城</span>
                        </div>
                        <span style="font-size:13px;font-weight:700;color:${relColor};">
                          外交關係：${dip.relation > 0 ? `+${dip.relation}` : dip.relation} / 100
                        </span>
                      </div>
                      <p style="font-size:12px;color:var(--ink-secondary);margin:0;">${fac.desc}</p>
                      <div class="control-btn-row" style="margin-top:4px;">
                        <button class="btn btn-sm btn-gold" ${state.gold < 150 ? 'disabled' : ''} data-diplo-gift="${fid}">
                          🎁 贈送厚禮 (+25關係 · 150金)
                        </button>
                        <button class="btn btn-sm btn-emerald" ${state.gold < 220 ? 'disabled' : ''} data-diplo-truce="${fid}">
                          🕊 簽署停戰 (6個月 · 220金)
                        </button>
                        <button class="btn btn-sm btn-primary" ${dip.status === 'war' ? 'disabled' : ''} data-diplo-war="${fid}">
                          ⚔ 正式宣戰
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn" data-close-modal="1">返回大地圖</button>
        </div>
      </div>
    </div>
  `;
}

export function renderSaveModal() {
  const slots = listSaveSlots();
  const labels = { autosave: '自動存檔', slot_1: '存檔槽 1', slot_2: '存檔槽 2', slot_3: '存檔槽 3' };
  return `
    <div class="modal-backdrop" id="save-modal">
      <div class="modal-box parchment-panel" style="max-width:560px;">
        <div class="modal-header">
          <h3>💾 存檔與讀取進度</h3>
          <button class="btn btn-sm" data-close-modal="1">關閉</button>
        </div>
        <div class="modal-body">
          ${slots.map((s) => `
            <div class="parchment-card" style="flex-direction:row;justify-content:space-between;align-items:center;">
              <div>
                <h4>${labels[s.id] || s.id}</h4>
                ${s.meta
                  ? `<p>${s.meta.heroName}（Lv.${s.meta.level} ${RANKS[s.meta.rankIndex || 0]?.name}）｜ 佔領 ${s.meta.ownedCities}/15 城 ｜ ${s.meta.year}年${s.meta.month}月${s.meta.day}日</p>`
                  : `<p>（空白存檔槽）</p>`}
              </div>
              <div style="display:flex;gap:6px;">
                ${s.id !== 'autosave' ? `<button class="btn btn-sm btn-gold" data-save-slot="${s.id}">存檔</button>` : ''}
                <button class="btn btn-sm btn-emerald" ${s.meta ? '' : 'disabled'} data-load-slot="${s.id}">讀取</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;
}

export function renderPostBattleModal(report) {
  const lootBonuses = [];
  if (report.lootItem) {
    if (report.lootItem.might) lootBonuses.push(`武力 +${report.lootItem.might}`);
    if (report.lootItem.intellect) lootBonuses.push(`智力 +${report.lootItem.intellect}`);
    if (report.lootItem.leadership) lootBonuses.push(`統御 +${report.lootItem.leadership}`);
    if (report.lootItem.hpBonus) lootBonuses.push(`體力 +${report.lootItem.hpBonus}`);
    if (report.lootItem.troopBonus) lootBonuses.push(`帶兵 +${report.lootItem.troopBonus}`);
  }
  return `
    <div class="modal-backdrop" id="post-battle-modal">
      <div class="modal-box parchment-panel" style="max-width:660px;">
        <div class="modal-header">
          <h3>${report.winner === 'player' ? '🏆 戰役大捷！' : report.winner === 'retreat' ? '🏳 全軍撤退' : '💀 戰役失利'}</h3>
        </div>
        <div class="modal-body">
          <p style="font-family:var(--font-serif);font-size:15px;">${report.headline}</p>
          <div class="grid-3">
            <div class="parchment-card">
              <h4>殲滅敵兵</h4>
              <strong style="font-size:18px;color:var(--crimson);">${report.enemySoldiersKilled} 名</strong>
            </div>
            <div class="parchment-card">
              <h4>戰利品金幣</h4>
              <strong style="font-size:18px;color:var(--gold-dark);">+${report.goldGained} 金</strong>
            </div>
            <div class="parchment-card">
              <h4>獲得名望</h4>
              <strong style="font-size:18px;color:var(--emerald);">+${report.renownGained}</strong>
            </div>
          </div>

          ${report.mvp ? `
            <div class="parchment-card" style="border:2px solid var(--gold-dark);background:linear-gradient(135deg,rgba(214,165,64,0.22),rgba(184,137,51,0.1));">
              <h4 style="color:var(--gold-dark);margin-bottom:4px;">🏅 本場戰役 MVP</h4>
              <p style="font-size:13px;color:var(--ink-primary);font-weight:700;margin:0;">
                <strong>${report.mvp.name}</strong> — 擊殺 <strong>${report.mvp.kills}</strong>、輸出 <strong>${report.mvp.damageDealt}</strong>、武將技 <strong>${report.mvp.skillsCast}</strong> 次
              </p>
            </div>
          ` : ''}

          ${report.lootItem ? `
            <div class="parchment-card" style="border:2px solid var(--gold-dark);background:rgba(214,165,64,0.18);">
              <h4 style="color:var(--gold-dark);">🎁 戰利品掉落：${report.lootItem.name}</h4>
              <p style="font-size:12px;color:var(--ink-primary);font-weight:700;">${lootBonuses.join(' ｜ ')}</p>
              <p style="font-size:12px;color:var(--ink-secondary);">${report.lootItem.desc}（已自動收入「軍團名冊 → 神兵裝備庫」）</p>
            </div>
          ` : ''}

          <div class="parchment-card">
            <h4>武將經驗與升級增兵</h4>
            ${report.xpLogs.map((l) => `<p>✦ ${l}</p>`).join('')}
          </div>

          ${report.capturedGeneral && !report.captureResolved ? `
            <div class="parchment-card" style="border:2px solid var(--crimson);background:rgba(143,36,36,0.08);">
              <h4>⛓ 俘虜敵將：${report.capturedGeneral.name}（Lv.${report.capturedGeneral.level} ${report.capturedGeneral.title}）</h4>
              <div style="display:grid;grid-template-columns:76px 1fr;gap:12px;align-items:center;">
                <div class="portrait-frame" style="padding:3px;">${renderPortraitSVG(report.capturedGeneral.portrait, report.capturedGeneral.rankIndex || 0)}</div>
                <div>
                  <p>武力 ${report.capturedGeneral.might} ｜ 智力 ${report.capturedGeneral.intellect} ｜ 統御 ${report.capturedGeneral.leadership} ｜ 忠誠 ${report.capturedGeneral.loyalty}</p>
                  <p style="margin-top:4px;font-weight:700;color:var(--crimson);">預估勸降成功率：${Math.round(report.persuadeChance * 100)}%</p>
                  <div class="control-btn-row" style="margin-top:8px;">
                    <button class="btn btn-sm btn-emerald" data-capture-action="persuade">🤝 誠意勸降入夥</button>
                    <button class="btn btn-sm btn-gold" data-capture-action="release">🕊 釋放換取贖金 (+160金 / +20名望)</button>
                    <button class="btn btn-sm btn-primary" data-capture-action="execute">⚔ 軍法處決 (+240戰利金)</button>
                  </div>
                </div>
              </div>
            </div>
          ` : report.captureResultMsg ? `
            <div class="parchment-card">
              <h4>俘虜處置結果</h4>
              <p><strong>${report.captureResultMsg}</strong></p>
            </div>
          ` : ''}
        </div>
        <div class="modal-footer">
          <button class="btn btn-gold" ${report.capturedGeneral && !report.captureResolved ? 'disabled' : ''} data-finish-battle="1">
            返回瓦羅利亞大地圖
          </button>
        </div>
      </div>
    </div>
  `;
}

export function renderChronicleModal(state) {
  const rankings = getKingdomRankings(state);
  const unlockedSet = new Set(Array.isArray(state?.unlockedAchievements) ? state.unlockedAchievements : []);
  const unlockedCount = ACHIEVEMENTS.filter((a) => unlockedSet.has(a.id)).length;
  const heroMetaById = new Map();
  for (const g of INITIAL_GENERALS) {
    heroMetaById.set(g.id, {
      name: g.name,
      title: g.title,
      portrait: g.portrait,
      rankIndex: g.rankIndex || 0,
      originLabel: FACTIONS[g.factionId]?.name || '諸國名將',
    });
  }
  for (const c of TAVERN_COMPANIONS) {
    heroMetaById.set(c.id, {
      name: c.name,
      title: c.title,
      portrait: c.portrait,
      rankIndex: c.rankIndex || 0,
      originLabel: '酒館豪傑',
    });
  }
  const codexIds = Object.keys(HERO_LORE);

  return `
    <div class="modal-backdrop" id="chronicle-modal">
      <div class="modal-box parchment-panel" style="max-width:860px;">
        <div class="modal-header">
          <h3>🏆 瓦羅利亞霸業編年史</h3>
          <button class="btn btn-sm" data-close-modal="1">關閉</button>
        </div>
        <div class="modal-body">
          <div class="parchment-card">
            <h4 style="margin-bottom:8px;">👑 瓦羅利亞天下大勢排行榜</h4>
            <div class="rank-table-wrap">
              <table class="medieval-table">
                <thead>
                  <tr>
                    <th>排名</th>
                    <th>勢力</th>
                    <th>城池</th>
                    <th>武將</th>
                    <th>總兵力</th>
                    <th>國力總評</th>
                  </tr>
                </thead>
                <tbody>
                  ${rankings.map((r, idx) => `
                    <tr class="${r.factionId === 'player' ? 'rank-row-current' : ''}">
                      <td><strong>#${idx + 1}</strong></td>
                      <td>
                        <span class="legend-dot" style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${r.color};margin-right:6px;vertical-align:middle;"></span>
                        <strong>${r.name}</strong>
                        ${r.factionId === 'player' ? '<span class="wax-seal-pill">我方</span>' : ''}
                      </td>
                      <td>${r.cities} 城</td>
                      <td>${r.generals} 將</td>
                      <td>${r.troops} 兵</td>
                      <td><strong style="color:var(--crimson);">${r.power}</strong></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <div style="margin-top:14px;">
            <h4 style="margin-bottom:8px;">🏅 中世紀霸業成就 (${unlockedCount}/${ACHIEVEMENTS.length})</h4>
            <div class="grid-2">
              ${ACHIEVEMENTS.map((a) => {
                const isUnlocked = unlockedSet.has(a.id);
                const cardStyle = isUnlocked
                  ? 'border:2px solid var(--gold-dark);background:rgba(214,165,64,0.14);'
                  : 'opacity:0.82;';
                return `
                  <div class="parchment-card" style="${cardStyle}">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                      <h4 style="margin:0;">${a.icon} ${a.name}</h4>
                      <span class="tag ${isUnlocked ? 'tag-emerald' : ''}">${isUnlocked ? '✓ 已達成' : '未解鎖'}</span>
                    </div>
                    <p style="font-size:12px;color:var(--ink-secondary);margin-top:4px;">${a.desc}</p>
                    <p style="font-size:12px;font-weight:700;color:var(--gold-dark);margin-top:4px;">
                      獎勵：+${a.rewardGold}金 / +${a.rewardRenown}名望
                    </p>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <div style="margin-top:16px;padding-top:12px;border-top:1px solid rgba(90,65,40,0.28);">
            <h4 style="margin-bottom:8px;">📜 瓦羅利亞名將列傳 (Hero Codex · ${codexIds.length} 名)</h4>
            <div class="grid-2">
              ${codexIds.map((id) => {
                const lore = getHeroLore(id);
                const meta = heroMetaById.get(id) || {
                  name: id,
                  title: '無名猛將',
                  portrait: 'companion',
                  rankIndex: 1,
                  originLabel: '瓦羅利亞',
                };
                return `
                  <div class="parchment-card">
                    <div style="display:grid;grid-template-columns:56px 1fr;gap:10px;align-items:start;">
                      <div class="portrait-frame" style="padding:3px;">
                        ${renderPortraitSVG(meta.portrait, meta.rankIndex)}
                      </div>
                      <div style="display:flex;flex-direction:column;gap:4px;">
                        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:4px;">
                          <strong style="font-size:14px;">${meta.name}</strong>
                          <div style="display:flex;gap:4px;flex-wrap:wrap;">
                            <span class="tag tag-crimson">${meta.title}</span>
                            <span class="tag">${meta.originLabel}</span>
                          </div>
                        </div>
                        <p style="font-size:12px;font-style:italic;color:var(--gold-dark);margin:0;">${lore.motto}</p>
                        <p style="font-size:12px;color:var(--ink-secondary);margin:0;">${lore.bio}</p>
                        <p style="font-size:11px;color:var(--ink-primary);margin:2px 0 0;padding:4px 6px;background:rgba(184,137,51,0.12);border-radius:4px;">
                          <strong>⚔ 戰術指南：</strong>${lore.tacticTip}
                        </p>
                      </div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn" data-close-modal="1">返回大地圖</button>
        </div>
      </div>
    </div>
  `;
}

