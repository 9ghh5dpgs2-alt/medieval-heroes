/**
 * 瓦羅利亞大陸（Valoria）五大王國、15 座城池拓撲與 22 位名將/草根同伴資料庫
 */

export const FACTIONS = {
  player: {
    id: 'player',
    name: '無名鐵旗軍',
    shortName: '我軍',
    color: '#c93838',
    accent: '#f0c451',
    bannerSymbol: '⚔',
    portrait: 'protagonist',
    desc: '由無名小卒親手拉起的鐵血義軍，目標是終結亂世、統一大陸。',
  },
  iron_lion: {
    id: 'iron_lion',
    name: '鐵獅王國',
    shortName: '鐵獅',
    color: '#b83232',
    accent: '#f3c653',
    bannerSymbol: '🦁',
    portrait: 'lion',
    specialty: '重裝騎士與精銳劍士',
    desc: '盤踞中部沃野的封建騎士強權，國王理查德三世野心勃勃。',
  },
  frostwolf: {
    id: 'frostwolf',
    name: '北境霜狼',
    shortName: '霜狼',
    color: '#346899',
    accent: '#cfe4f7',
    bannerSymbol: '🐺',
    portrait: 'wolf',
    specialty: '維京狂戰士與重斧盾衛',
    desc: '北方峽灣與雪原的剽悍部落聯盟，由霜狼大公拉格納統治。',
  },
  sunspire: {
    id: 'sunspire',
    name: '砂海蘇丹國',
    shortName: '砂海',
    color: '#c48629',
    accent: '#ffe18c',
    bannerSymbol: '☀',
    portrait: 'sultan',
    specialty: '馬穆魯克輕騎與彎刀突騎',
    desc: '南方大漠綠洲的富庶帝國，蘇丹薩拉赫麾下鐵騎疾如烈風。',
  },
  emerald_vale: {
    id: 'emerald_vale',
    name: '翡翠弓林公國',
    shortName: '弓林',
    color: '#2c7548',
    accent: '#b4ebc5',
    bannerSymbol: '🏹',
    portrait: 'ranger',
    specialty: '精銳長弓手與森林長槍兵',
    desc: '東部密林高地的古老公國，女公爵艾蓮娜的長弓營令諸國聞風喪膽。',
  },
  silver_eagle: {
    id: 'silver_eagle',
    name: '銀鷹帝國',
    shortName: '銀鷹',
    color: '#5f6b7d',
    accent: '#e0e6f0',
    bannerSymbol: '🦅',
    portrait: 'eagle',
    specialty: '鋼鐵重盾方陣與帝國連弩',
    desc: '西部山脈的古帝國正統繼承者，老皇奧古斯都誓言重鑄昔日榮光。',
  },
  bandit: {
    id: 'bandit',
    name: '邊境盜匪',
    shortName: '盜匪',
    color: '#5c4033',
    accent: '#d99c79',
    bannerSymbol: '☠',
    portrait: 'bandit',
    specialty: '流寇與逃兵',
    desc: '盤踞荒野與商道的紅巾盜匪，是無名小卒初出茅廬最好的磨刀石。',
  },
};

/**
 * 15 Cities laid out on a 1000 x 600 Valoria parchment continent canvas
 */
export const INITIAL_CITIES = [
  // 1. 鐵獅王國 (Central Plains)
  {
    id: 'lionheart', name: '獅心城', factionId: 'iron_lion', isCapital: true,
    x: 495, y: 295, biome: 'plains', economy: 85, defense: 80, population: 14000, manpower: 420,
    neighbors: ['goldwheat', 'redcliff', 'oldbridge', 'oakwatch', 'flintpass'],
    desc: '瓦羅利亞大陸中心最繁華的王都，高牆林立，騎士雲集。',
  },
  {
    id: 'goldwheat', name: '金麥堡', factionId: 'iron_lion', isCapital: false,
    x: 445, y: 215, biome: 'plains', economy: 68, defense: 58, population: 9200, manpower: 260,
    neighbors: ['lionheart', 'wolfspine', 'stonegate', 'snowiron'],
    desc: '盛產小麥與戰馬的富庶糧倉，兵家必爭之地。',
  },
  {
    id: 'redcliff', name: '紅崖要塞', factionId: 'iron_lion', isCapital: false,
    x: 565, y: 365, biome: 'plains', economy: 54, defense: 65, population: 7600, manpower: 220,
    neighbors: ['lionheart', 'mistvale', 'goldoasis', 'flintpass'],
    desc: '扼守南北商道的赤岩關隘，邊境盜匪常在周邊出沒。',
  },

  // 2. 北境霜狼 (Northern Frost Fjords)
  {
    id: 'frostfang', name: '霜牙港', factionId: 'frostwolf', isCapital: true,
    x: 465, y: 85, biome: 'snow', economy: 72, defense: 78, population: 11200, manpower: 380,
    neighbors: ['snowiron', 'wolfspine'],
    desc: '北境冰海沿岸的維京大港，戰船與狂戰士的發源地。',
  },
  {
    id: 'snowiron', name: '雪鐵鎮', factionId: 'frostwolf', isCapital: false,
    x: 610, y: 125, biome: 'snow', economy: 62, defense: 60, population: 8400, manpower: 250,
    neighbors: ['frostfang', 'goldwheat', 'emerald_city', 'oakwatch'],
    desc: '盛產寒鐵的礦業重鎮，打造出大陸最鋒利的戰斧。',
  },
  {
    id: 'wolfspine', name: '狼脊堡', factionId: 'frostwolf', isCapital: false,
    x: 335, y: 135, biome: 'snow', economy: 55, defense: 68, population: 7800, manpower: 240,
    neighbors: ['frostfang', 'goldwheat', 'stonegate'],
    desc: '建於雪山脊背上的堅城，長年抵禦銀鷹帝國的北伐。',
  },

  // 3. 砂海蘇丹國 (Southern Desert)
  {
    id: 'sunspire_city', name: '烈日都', factionId: 'sunspire', isCapital: true,
    x: 470, y: 525, biome: 'desert', economy: 88, defense: 75, population: 13800, manpower: 400,
    neighbors: ['goldoasis', 'flintpass'],
    desc: '黃金穹頂閃耀於大漠中央的蘇丹王都，香料與駿馬匯聚之地。',
  },
  {
    id: 'goldoasis', name: '金沙綠洲', factionId: 'sunspire', isCapital: false,
    x: 645, y: 495, biome: 'desert', economy: 70, defense: 55, population: 9500, manpower: 270,
    neighbors: ['sunspire_city', 'redcliff', 'mistvale'],
    desc: '沙漠東緣的生命綠洲，商隊絡繹不絕。',
  },
  {
    id: 'flintpass', name: '火石關', factionId: 'sunspire', isCapital: false,
    x: 365, y: 455, biome: 'desert', economy: 58, defense: 66, population: 7900, manpower: 230,
    neighbors: ['sunspire_city', 'lionheart', 'redcliff', 'oldbridge'],
    desc: '扼守沙漠通往中原的炙熱峽谷，易守難攻。',
  },

  // 4. 翡翠弓林公國 (Eastern Forest)
  {
    id: 'emerald_city', name: '翠葉城', factionId: 'emerald_vale', isCapital: true,
    x: 830, y: 230, biome: 'forest', economy: 76, defense: 76, population: 11500, manpower: 350,
    neighbors: ['snowiron', 'oakwatch', 'mistvale'],
    desc: '構築於千年古樹與白石山崖間的翡翠王城。',
  },
  {
    id: 'oakwatch', name: '橡木哨站', factionId: 'emerald_vale', isCapital: false,
    x: 695, y: 240, biome: 'forest', economy: 58, defense: 62, population: 8100, manpower: 240,
    neighbors: ['emerald_city', 'snowiron', 'lionheart', 'mistvale'],
    desc: '長弓遊俠鎮守的林地前哨，箭樓密布。',
  },
  {
    id: 'mistvale', name: '霧谷堡', factionId: 'emerald_vale', isCapital: false,
    x: 765, y: 380, biome: 'forest', economy: 60, defense: 64, population: 8300, manpower: 230,
    neighbors: ['emerald_city', 'oakwatch', 'redcliff', 'goldoasis'],
    desc: '終年迷霧繚繞的山谷城堡，進可窺視砂海，退可守衛弓林。',
  },

  // 5. 銀鷹帝國 (Western Mountains)
  {
    id: 'eagle_capital', name: '銀鷹皇城', factionId: 'silver_eagle', isCapital: true,
    x: 155, y: 295, biome: 'mountain', economy: 82, defense: 88, population: 13200, manpower: 390,
    neighbors: ['stonegate', 'oldbridge'],
    desc: '昔日統一大陸的古帝國首都，城牆厚重如山。',
  },
  {
    id: 'stonegate', name: '石門要塞', factionId: 'silver_eagle', isCapital: false,
    x: 245, y: 205, biome: 'mountain', economy: 60, defense: 74, population: 8600, manpower: 260,
    neighbors: ['eagle_capital', 'wolfspine', 'goldwheat', 'oldbridge'],
    desc: '橫跨西境山隘的巨型堡壘，帝國連弩手常年駐守。',
  },
  {
    id: 'oldbridge', name: '古橋鎮', factionId: 'silver_eagle', isCapital: false,
    x: 280, y: 365, biome: 'mountain', economy: 64, defense: 58, population: 9000, manpower: 245,
    neighbors: ['eagle_capital', 'stonegate', 'lionheart', 'flintpass'],
    desc: '帝國邊陲的河谷商鎮，因長年戰亂城防略顯殘破，常是起義者的首選目標。',
  },
];

export const INITIAL_GENERALS = [
  // Iron Lion
  { id: 'gen_richard', name: '理查德三世', title: '鐵獅國王', portrait: 'lion', factionId: 'iron_lion', cityId: 'lionheart', level: 16, rankIndex: 5, might: 88, intellect: 76, leadership: 90, troopType: 'templar_knight', troops: 95, loyalty: 100, isMonarch: true },
  { id: 'gen_gawain', name: '高文爵士', title: '白銀騎士長', portrait: 'lion', factionId: 'iron_lion', cityId: 'goldwheat', level: 11, rankIndex: 3, might: 82, intellect: 65, leadership: 78, troopType: 'heavy_swordsman', troops: 65, loyalty: 85 },
  { id: 'gen_cedric', name: '塞德里克', title: '紅崖守將', portrait: 'companion', factionId: 'iron_lion', cityId: 'redcliff', level: 7, rankIndex: 2, might: 72, intellect: 60, leadership: 68, troopType: 'spearman', troops: 42, loyalty: 72 },

  // Frostwolf
  { id: 'gen_ragnar', name: '拉格納大公', title: '霜狼之王', portrait: 'wolf', factionId: 'frostwolf', cityId: 'frostfang', level: 16, rankIndex: 5, might: 94, intellect: 66, leadership: 86, troopType: 'viking_berserker', troops: 92, loyalty: 100, isMonarch: true },
  { id: 'gen_bjorn', name: '鐵骨比約恩', title: '狂斧先鋒', portrait: 'wolf', factionId: 'frostwolf', cityId: 'snowiron', level: 10, rankIndex: 3, might: 86, intellect: 54, leadership: 74, troopType: 'heavy_swordsman', troops: 60, loyalty: 82 },
  { id: 'gen_astrid', name: '盾女阿斯特麗德', title: '狼脊女傑', portrait: 'wolf', factionId: 'frostwolf', cityId: 'wolfspine', level: 8, rankIndex: 2, might: 77, intellect: 70, leadership: 76, troopType: 'shield_infantry', troops: 46, loyalty: 78 },

  // Sunspire
  { id: 'gen_salah', name: '薩拉赫蘇丹', title: '烈日君主', portrait: 'sultan', factionId: 'sunspire', cityId: 'sunspire_city', level: 16, rankIndex: 5, might: 84, intellect: 90, leadership: 92, troopType: 'imperial_cataphract', troops: 95, loyalty: 100, isMonarch: true },
  { id: 'gen_tariq', name: '塔里克', title: '彎刀將軍', portrait: 'sultan', factionId: 'sunspire', cityId: 'goldoasis', level: 10, rankIndex: 3, might: 80, intellect: 72, leadership: 76, troopType: 'light_cavalry', troops: 58, loyalty: 80 },
  { id: 'gen_farid', name: '法里德', title: '火石守備官', portrait: 'sultan', factionId: 'sunspire', cityId: 'flintpass', level: 7, rankIndex: 2, might: 71, intellect: 68, leadership: 70, troopType: 'archer', troops: 40, loyalty: 70 },

  // Emerald Vale
  { id: 'gen_elena', name: '艾蓮娜女公爵', title: '翡翠箭后', portrait: 'ranger', factionId: 'emerald_vale', cityId: 'emerald_city', level: 15, rankIndex: 5, might: 80, intellect: 88, leadership: 86, troopType: 'longbowman', troops: 90, loyalty: 100, isMonarch: true },
  { id: 'gen_rowan', name: '羅文遊俠', title: '橡木獵手', portrait: 'ranger', factionId: 'emerald_vale', cityId: 'oakwatch', level: 9, rankIndex: 3, might: 75, intellect: 76, leadership: 72, troopType: 'archer', troops: 54, loyalty: 80 },
  { id: 'gen_sylvan', name: '希爾萬', title: '霧谷槍衛長', portrait: 'ranger', factionId: 'emerald_vale', cityId: 'mistvale', level: 8, rankIndex: 2, might: 74, intellect: 70, leadership: 74, troopType: 'heavy_pikeman', troops: 48, loyalty: 75 },

  // Silver Eagle
  { id: 'gen_augustus', name: '奧古斯都', title: '銀鷹老皇', portrait: 'eagle', factionId: 'silver_eagle', cityId: 'eagle_capital', level: 17, rankIndex: 6, might: 84, intellect: 92, leadership: 94, troopType: 'repeating_crossbow', troops: 102, loyalty: 100, isMonarch: true },
  { id: 'gen_marcus', name: '馬庫斯元帥', title: '石門鐵壁', portrait: 'eagle', factionId: 'silver_eagle', cityId: 'stonegate', level: 11, rankIndex: 3, might: 83, intellect: 78, leadership: 82, troopType: 'crossbowman', troops: 64, loyalty: 86 },
  { id: 'gen_lucius', name: '盧修斯', title: '古橋鎮守將', portrait: 'eagle', factionId: 'silver_eagle', cityId: 'oldbridge', level: 5, rankIndex: 1, might: 66, intellect: 62, leadership: 64, troopType: 'shield_infantry', troops: 28, loyalty: 62 },
];

/**
 * Recruitable Tavern Companions (草根英雄與落魄名士)
 */
export const TAVERN_COMPANIONS = [
  { id: 'comp_boris', name: '鐵鎚鮑里斯', title: '老兵什長', portrait: 'companion', level: 2, rankIndex: 1, might: 74, intellect: 52, leadership: 68, troopType: 'shield_infantry', troops: 12, hireCost: 140, desc: '曾在鐵獅王國服役十年的老盾兵，擅長正面硬撼。' },
  { id: 'comp_lyra', name: '神射手萊拉', title: '林地獵女', portrait: 'ranger', level: 3, rankIndex: 1, might: 68, intellect: 72, leadership: 66, troopType: 'archer', troops: 14, hireCost: 180, desc: '被貴族奪去家園的翡翠林地弓手，箭法百步穿楊。' },
  { id: 'comp_khalid', name: '流沙哈立德', title: '沙漠斥候', portrait: 'sultan', level: 4, rankIndex: 2, might: 76, intellect: 68, leadership: 72, troopType: 'light_cavalry', troops: 18, hireCost: 240, desc: '來自砂海的落難騎手，最擅長側翼切斷敵軍弓手。' },
  { id: 'comp_ulfric', name: '斷牙烏弗里克', title: '北境浪人', portrait: 'wolf', level: 5, rankIndex: 2, might: 84, intellect: 50, leadership: 68, troopType: 'spearman', troops: 20, hireCost: 280, desc: '因不滿部落內鬥而南下的北境猛漢，力大無窮。' },
  { id: 'comp_valen', name: '軍師瓦倫', title: '流亡書記官', portrait: 'eagle', level: 4, rankIndex: 2, might: 56, intellect: 88, leadership: 80, troopType: 'crossbowman', troops: 18, hireCost: 260, desc: '銀鷹帝國前宮廷參謀，擅長連弩陣與大範圍軍師技。' },
];
