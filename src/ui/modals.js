/**
 * 羊皮紙風格遊戲彈窗元件：劇本事件、城池內政、武將爵位/轉職、酒館、存檔與戰後俘虜處置
 */

import { renderPortraitSVG } from '../art/portraits.js';
import { FORMATIONS, RANKS, SKILLS, TROOP_TYPES } from '../data/ranksAndTroops.js';
import { FACTIONS } from '../data/worldData.js';
import { getNextRank, getUnlockedTroops, xpToNextLevel } from '../engine/progression.js';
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

  return `
    <div class="modal-backdrop" id="city-modal">
      <div class="modal-box parchment-panel">
        <div class="modal-header">
          <h3>🏰 ${city.name} ${city.isCapital ? '（王都）' : ''} — ${fac.name}</h3>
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
              <h4>內政建設指令（每次消耗 100 金幣）</h4>
              <div class="control-btn-row" style="margin-top:4px;">
                <button class="btn btn-gold" data-city-action="develop" data-city-id="${city.id}">📈 開發商業 (+8 經濟)</button>
                <button class="btn btn-primary" data-city-action="fortify" data-city-id="${city.id}">🧱 修築城防 (+8 城防)</button>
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
              ${defenders.length ? defenders.map((d) => {
                const tDef = TROOP_TYPES[d.troopType] || TROOP_TYPES.militia;
                return `<p>⚔ <strong>${d.name}</strong>（Lv.${d.level} ${d.title}）— 率領 <strong>${d.troops} 名 ${tDef.name}</strong></p>`;
              }).join('') : `<p>城內無名將駐守，僅餘城防校尉與約 ${Math.max(16, Math.floor(city.manpower * 0.22))} 名守軍，是絕佳的攻城良機！</p>`}
            </div>
          `}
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
          </div>

          ${activeTab === 'roster' ? `
            <p style="font-size:12px;color:var(--ink-secondary);">
              每支主力軍團最多可編制 <strong>3 名武將</strong>共同出戰（目前：${activeIds.length}/3）。升級與晉升中世紀爵位將大幅提高帶兵上限（5 → 200 兵）並解鎖高階兵種與武將技！
            </p>
            <div style="display:flex;flex-direction:column;gap:12px;">
              ${playerGens.map((g) => {
                const rank = RANKS[g.rankIndex || 0];
                const nextInfo = getNextRank(g, state.renown);
                const unlockedTroops = getUnlockedTroops(g.rankIndex || 0);
                const tDef = TROOP_TYPES[g.troopType] || TROOP_TYPES.militia;
                const inArmy = activeIds.includes(g.id);
                const xpNeed = xpToNextLevel(g.level);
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
