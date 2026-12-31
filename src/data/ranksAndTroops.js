/**
 * 《鐵血無名錄：中世紀群英傳》
 * 仿《三國群英傳》8 階中世紀爵位、12 種兵種進階樹、相剋倍率、陣型與 8 大武將技
 */

export const RANKS = [
  {
    id: 'peasant',
    name: '無名小卒',
    minLevel: 1,
    minRenown: 0,
    baseTroops: 5,
    mightBonus: 0,
    intellectBonus: 0,
    leadershipBonus: 0,
    unlockTroops: ['militia'],
    unlockSkill: 'power_strike',
    desc: '身無長物的邊境流民，僅能勉強聚攏五名鄉勇自保。',
  },
  {
    id: 'corporal',
    name: '傭兵什長',
    minLevel: 3,
    minRenown: 30,
    baseTroops: 15,
    mightBonus: 3,
    intellectBonus: 2,
    leadershipBonus: 5,
    unlockTroops: ['shield_infantry', 'spearman', 'archer'],
    unlockSkill: 'iron_wall',
    desc: '在血火中存活下來的基層軍頭，可指揮正規步弓槍兵。',
  },
  {
    id: 'squire',
    name: '見習騎士',
    minLevel: 6,
    minRenown: 90,
    baseTroops: 30,
    mightBonus: 6,
    intellectBonus: 4,
    leadershipBonus: 10,
    unlockTroops: ['light_cavalry', 'crossbowman'],
    unlockSkill: 'arrow_rain',
    desc: '獲得騎乘戰馬的資格，開始在諸王國間建立傭兵聲望。',
  },
  {
    id: 'knight',
    name: '勳爵騎士',
    minLevel: 10,
    minRenown: 180,
    baseTroops: 50,
    mightBonus: 10,
    intellectBonus: 6,
    leadershipBonus: 16,
    unlockTroops: ['heavy_swordsman', 'heavy_pikeman'],
    unlockSkill: 'whirlwind',
    desc: '正式受封騎士徽章，能率領重甲步兵與長槍方陣衝鋒陷陣。',
  },
  {
    id: 'baron',
    name: '邊境男爵',
    minLevel: 14,
    minRenown: 320,
    baseTroops: 75,
    mightBonus: 14,
    intellectBonus: 9,
    leadershipBonus: 22,
    unlockTroops: ['longbowman', 'templar_knight'],
    unlockSkill: 'holy_charge',
    desc: '坐擁領地與城堡的貴族領主，麾下騎士與長弓威震一方。',
  },
  {
    id: 'earl',
    name: '領地伯爵',
    minLevel: 18,
    minRenown: 520,
    baseTroops: 105,
    mightBonus: 18,
    intellectBonus: 12,
    leadershipBonus: 30,
    unlockTroops: ['royal_halberdier', 'viking_berserker'],
    unlockSkill: 'hellfire',
    desc: '手握重兵的一方諸侯，足以左右瓦羅利亞大陸的局勢。',
  },
  {
    id: 'duke',
    name: '王國公爵',
    minLevel: 22,
    minRenown: 800,
    baseTroops: 140,
    mightBonus: 23,
    intellectBonus: 16,
    leadershipBonus: 40,
    unlockTroops: ['imperial_cataphract', 'repeating_crossbow'],
    unlockSkill: 'thunder_judgment',
    desc: '權傾朝野的大公爵，坐擁鋼鐵洪流，距王座僅一步之遙。',
  },
  {
    id: 'emperor',
    name: '大陸皇帝',
    minLevel: 26,
    minRenown: 1200,
    baseTroops: 180,
    mightBonus: 30,
    intellectBonus: 22,
    leadershipBonus: 50,
    unlockTroops: ['royal_guard'],
    unlockSkill: 'sovereign_wrath',
    desc: '君臨瓦羅利亞的無上霸主，號令兩百精銳鐵軍橫掃天下。',
  },
];

/**
 * Troop categories for Rock-Paper-Scissors counter system:
 * - spear > cavalry (+40%)
 * - cavalry > ranged (+40%)
 * - ranged > spear (+35%)
 * - infantry reduces ranged damage by 35%
 */
export const TROOP_TYPES = {
  militia: {
    id: 'militia', name: '邊境民兵', category: 'militia', tier: 1,
    hp: 36, atk: 7, def: 3, speed: 54, range: 26, cost: 8,
    color: '#9c8a72', weapon: 'club', desc: '手持木叉與短刀的鄉勇，廉價但戰力薄弱。',
  },
  shield_infantry: {
    id: 'shield_infantry', name: '盾牌步兵', category: 'infantry', tier: 2,
    hp: 68, atk: 11, def: 9, speed: 50, range: 26, cost: 16,
    color: '#6e7c8a', weapon: 'sword_shield', desc: '配備圓盾的正規步兵，對弓箭有 35% 減傷。',
  },
  spearman: {
    id: 'spearman', name: '長槍兵', category: 'spear', tier: 2,
    hp: 58, atk: 13, def: 6, speed: 52, range: 36, cost: 16,
    color: '#4e7a5b', weapon: 'spear', desc: '長矛林立，對騎兵造成 140% 克制傷害。',
  },
  archer: {
    id: 'archer', name: '弓箭手', category: 'ranged', tier: 2,
    hp: 42, atk: 13, def: 3, speed: 54, range: 230, cost: 18,
    color: '#3a7a47', weapon: 'bow', desc: '遠程齊射，對長槍兵造成 135% 克制傷害。',
  },
  light_cavalry: {
    id: 'light_cavalry', name: '輕騎兵', category: 'cavalry', tier: 3,
    hp: 76, atk: 17, def: 7, speed: 94, range: 32, cost: 26,
    color: '#c48a35', weapon: 'lance', desc: '高速突襲，對弓弩手造成 140% 克制傷害。',
  },
  crossbowman: {
    id: 'crossbowman', name: '帝國弩手', category: 'ranged', tier: 3,
    hp: 54, atk: 18, def: 6, speed: 46, range: 250, cost: 26,
    color: '#5c697d', weapon: 'crossbow', desc: '破甲重弩，高單發傷害並克制長槍兵。',
  },
  heavy_swordsman: {
    id: 'heavy_swordsman', name: '重甲劍士', category: 'infantry', tier: 4,
    hp: 108, atk: 21, def: 14, speed: 48, range: 28, cost: 34,
    color: '#a83434', weapon: 'sword_shield', desc: '全身板甲的肉盾步兵，極難被箭矢擊穿。',
  },
  heavy_pikeman: {
    id: 'heavy_pikeman', name: '重裝長槍', category: 'spear', tier: 4,
    hp: 94, atk: 22, def: 11, speed: 48, range: 40, cost: 34,
    color: '#356b52', weapon: 'spear', desc: '鋼鐵長戟方陣，騎兵衝鋒的噩夢。',
  },
  longbowman: {
    id: 'longbowman', name: '精銳長弓', category: 'ranged', tier: 4,
    hp: 66, atk: 25, def: 5, speed: 55, range: 310, cost: 38,
    color: '#236e42', weapon: 'bow', desc: '翡翠林國傳承，超遠射程與密集箭雨。',
  },
  templar_knight: {
    id: 'templar_knight', name: '聖殿騎士', category: 'cavalry', tier: 4,
    hp: 122, atk: 27, def: 13, speed: 92, range: 34, cost: 44,
    color: '#c94338', weapon: 'lance', desc: '重甲衝鋒騎兵，能撕裂敵軍遠程與中軍陣線。',
  },
  royal_halberdier: {
    id: 'royal_halberdier', name: '皇家戟兵', category: 'spear', tier: 5,
    hp: 132, atk: 30, def: 16, speed: 50, range: 42, cost: 52,
    color: '#2e5d7d', weapon: 'spear', desc: '王室精銳長戟兵，兼具重甲防禦與反騎威力。',
  },
  viking_berserker: {
    id: 'viking_berserker', name: '維京狂戰士', category: 'infantry', tier: 5,
    hp: 138, atk: 36, def: 10, speed: 68, range: 30, cost: 54,
    color: '#3c6e96', weapon: 'axe', desc: '北境霜狼精銳，狂暴雙斧砍殺力冠絕全大陸。',
  },
  imperial_cataphract: {
    id: 'imperial_cataphract', name: '帝國重甲騎兵', category: 'cavalry', tier: 5,
    hp: 165, atk: 36, def: 18, speed: 88, range: 36, cost: 64,
    color: '#d4a644', weapon: 'lance', desc: '人馬俱甲的鋼鐵洪流，碾壓一切弓弩陣線。',
  },
  repeating_crossbow: {
    id: 'repeating_crossbow', name: '鋼鐵連弩', category: 'ranged', tier: 5,
    hp: 84, atk: 32, def: 10, speed: 48, range: 275, cost: 60,
    color: '#737f91', weapon: 'crossbow', desc: '古帝國秘傳連弩，極高射速傾瀉金屬風暴。',
  },
  royal_guard: {
    id: 'royal_guard', name: '皇家近衛', category: 'elite', tier: 6,
    hp: 195, atk: 42, def: 22, speed: 66, range: 36, cost: 78,
    color: '#e6be5a', weapon: 'sword_shield', desc: '皇帝親衛鐵軍，不被任何兵種克制且全屬性碾壓。',
  },
};

export function getCounterMultiplier(attackerCategory, defenderCategory) {
  if (attackerCategory === 'spear' && defenderCategory === 'cavalry') return 1.4;
  if (attackerCategory === 'cavalry' && defenderCategory === 'ranged') return 1.4;
  if (attackerCategory === 'ranged' && defenderCategory === 'spear') return 1.35;
  if (attackerCategory === 'ranged' && defenderCategory === 'infantry') return 0.65;
  if (attackerCategory === 'elite') return 1.15;
  return 1.0;
}

export const FORMATIONS = {
  square: { id: 'square', name: '方陣', atkMult: 1.0, defMult: 1.25, rangeMult: 1.0, speedMult: 0.92, desc: '全軍防禦 +25%，穩如泰山。' },
  wedge:  { id: 'wedge',  name: '鋒矢陣', atkMult: 1.25, defMult: 0.92, rangeMult: 1.0, speedMult: 1.12, desc: '近戰衝鋒傷害 +25%，移速加快。' },
  crane:  { id: 'crane',  name: '鶴翼陣', atkMult: 1.05, defMult: 0.95, rangeMult: 1.22, speedMult: 1.0, desc: '遠程射擊威力 +22%，拉開火力網。' },
  circle: { id: 'circle', name: '圓陣', atkMult: 0.95, defMult: 1.18, rangeMult: 1.0, speedMult: 0.88, skillResist: 0.8, desc: '抵抗包抄，承受武將技傷害 -20%。' },
};

export const SKILLS = {
  power_strike: {
    id: 'power_strike', name: '奮力一擊', mpCost: 22, cooldown: 5,
    type: 'single_burst', power: 1.8, radius: 95, color: '#f5b841',
    desc: '武將蓄力重劈，對前方敵軍與敵將造成重創。',
  },
  iron_wall: {
    id: 'iron_wall', name: '鐵壁號令', mpCost: 28, cooldown: 9,
    type: 'buff_heal', healPct: 0.18, duration: 7, color: '#58b87c',
    desc: '鼓舞全軍恢復 18% 體力並短暫提升防禦。',
  },
  arrow_rain: {
    id: 'arrow_rain', name: '箭雨齊發', mpCost: 34, cooldown: 8,
    type: 'aoe_field', power: 1.45, radius: 220, color: '#e6c873',
    desc: '號令漫天箭矢覆蓋敵陣，對大量敵兵造成穿刺傷害。',
  },
  whirlwind: {
    id: 'whirlwind', name: '旋風斬', mpCost: 36, cooldown: 8,
    type: 'around_general', power: 2.1, radius: 145, color: '#7cc4fa',
    desc: '武將揮舞狂風劍氣，橫掃周圍所有敵軍並擊退。',
  },
  holy_charge: {
    id: 'holy_charge', name: '聖騎衝鋒', mpCost: 44, cooldown: 10,
    type: 'line_sweep', power: 2.3, radius: 260, color: '#f26a4b',
    desc: '召喚黃金騎魂橫貫戰場，衝垮敵軍陣線。',
  },
  hellfire: {
    id: 'hellfire', name: '烈焰火海', mpCost: 50, cooldown: 11,
    type: 'aoe_field', power: 2.6, radius: 260, color: '#ff5126',
    desc: '在敵陣中央引燃焦土火海，焚燒成片敵兵與武將。',
  },
  thunder_judgment: {
    id: 'thunder_judgment', name: '天雷審判', mpCost: 58, cooldown: 12,
    type: 'global_strike', power: 2.95, radius: 420, color: '#b8e0ff',
    desc: '九天落雷轟擊敵軍主力，對敵將與精銳造成毀滅打擊。',
  },
  sovereign_wrath: {
    id: 'sovereign_wrath', name: '王者降臨', mpCost: 68, cooldown: 14,
    type: 'global_ultimate', power: 3.4, healPct: 0.25, radius: 520, color: '#ffd966',
    desc: '帝王天威震懾全場：恢復我軍 25% 體力並對全體敵軍降下天罰！',
  },
};

export const ORIGINS = [
  {
    id: 'serf',
    name: '逃亡農奴',
    desc: '飽經飢荒與壓迫，深諳底層人心與號召之力，流民更願追隨於你。',
    bonusText: '統御 +10 ｜ 起始金幣 220 ｜ 起始名望 15',
    stats: { might: 56, intellect: 52, leadership: 68, gold: 220, renown: 15 },
  },
  {
    id: 'deserter',
    name: '戰場逃兵',
    desc: '曾在邊境屍山血海中爬出，刀法狠辣，單挑與衝鋒更具威脅。',
    bonusText: '武力 +12 ｜ 起始金幣 180 ｜ 起始名望 10',
    stats: { might: 70, intellect: 48, leadership: 58, gold: 180, renown: 10 },
  },
  {
    id: 'smith',
    name: '落魄鐵匠之子',
    desc: '通曉軍械鍛造與戰略計謀，蓄氣施放武將技更快，並帶有家傳積蓄。',
    bonusText: '智力 +12 ｜ 起始金幣 320 ｜ 起始名望 12',
    stats: { might: 58, intellect: 68, leadership: 58, gold: 320, renown: 12 },
  },
];
