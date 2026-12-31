/**
 * 瓦羅利亞大陸（Valoria）中世紀商會大宗商品資料庫與跨城地貌價格計算
 */

export const TRADE_GOODS = {
  grain: {
    id: 'grain',
    name: '黃金小麥',
    icon: '🌾',
    basePrice: 32,
    cheapBiome: 'plains',
    expensiveBiome: 'snow',
    desc: '中部沃野盛產的飽滿麥穀，北境冰原常年求之若渴。',
  },
  iron: {
    id: 'iron',
    name: '寒鐵礦錠',
    icon: '⛏️',
    basePrice: 58,
    cheapBiome: 'snow',
    expensiveBiome: 'desert',
    desc: '北境凍土深處開採的精純寒鐵，運往砂海鍛坊價值倍增。',
  },
  spices: {
    id: 'spices',
    name: '砂海香料',
    icon: '🌶️',
    basePrice: 85,
    cheapBiome: 'desert',
    expensiveBiome: 'forest',
    desc: '砂海綠洲商隊匯聚的珍稀香料，深受東境林地貴族追捧。',
  },
  timber: {
    id: 'timber',
    name: '翡翠古木',
    icon: '🪵',
    basePrice: 46,
    cheapBiome: 'forest',
    expensiveBiome: 'desert',
    desc: '翡翠密林採伐的千年良木，在大漠城邦一木難求。',
  },
  wool: {
    id: 'wool',
    name: '皇室毛呢',
    icon: '🧶',
    basePrice: 64,
    cheapBiome: 'mountain',
    expensiveBiome: 'plains',
    desc: '西境山脈牧場織就的細密毛呢，華貴禦寒，在王都頗受青睞。',
  },
  wine: {
    id: 'wine',
    name: '紅崖佳釀',
    icon: '🍷',
    basePrice: 72,
    cheapBiome: 'plains',
    expensiveBiome: 'mountain',
    desc: '中原陽光莊園釀造的醇厚紅酒，西境山城貴族宴席必備。',
  },
};

/**
 * 依據城池地貌與經濟繁榮度計算單一商品的決定性整數市價
 * - cheapBiome: ~0.68x
 * - expensiveBiome: ~1.45x
 * - 其他地貌: ~1.0x
 */
export function getCityGoodPrice(goodId, city) {
  const good = TRADE_GOODS[goodId];
  if (!good) return 0;

  let biomeMult = 1.0;
  if (city?.biome === good.cheapBiome) {
    biomeMult = 0.68;
  } else if (city?.biome === good.expensiveBiome) {
    biomeMult = 1.45;
  }

  const economy = Number.isFinite(Number(city?.economy)) ? Number(city.economy) : 70;
  const economyFactor = 1 + ((economy - 70) / 70) * 0.08;

  return Math.max(1, Math.round(good.basePrice * biomeMult * economyFactor));
}
