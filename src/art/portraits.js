/**
 * Bespoke multi-layered illustrated medieval portraits & heraldry (SVG)
 * Zero external image dependencies — crisp at any resolution.
 */

const PORTRAIT_THEMES = {
  protagonist: { bg1: '#4d321c', bg2: '#1b120b', cloak: '#6e2822', armor: '#6d737a', accent: '#d9a84e', skin: '#e2b892', hair: '#3b281c', style: 'mercenary' },
  lion:        { bg1: '#6e241b', bg2: '#230d0a', cloak: '#9c2020', armor: '#b9bec4', accent: '#f0c451', skin: '#e4bc96', hair: '#593b22', style: 'king_crown' },
  wolf:        { bg1: '#23425c', bg2: '#0f1c29', cloak: '#355c7d', armor: '#798591', accent: '#c9d7e3', skin: '#e6c1a2', hair: '#b8864b', style: 'viking' },
  sultan:      { bg1: '#7d541d', bg2: '#291a08', cloak: '#b57b24', armor: '#d4af5e', accent: '#2c8a72', skin: '#c99366', hair: '#1f1612', style: 'sultan' },
  ranger:      { bg1: '#1e4a32', bg2: '#0d2115', cloak: '#23613e', armor: '#4c6352', accent: '#d9c27a', skin: '#e8c5a5', hair: '#5a3420', style: 'hooded' },
  eagle:       { bg1: '#3a4252', bg2: '#14171f', cloak: '#434d63', armor: '#c8cfd9', accent: '#e5c158', skin: '#dfc0a4', hair: '#cfd4dc', style: 'imperial' },
  companion:   { bg1: '#4c3b24', bg2: '#1c150c', cloak: '#524334', armor: '#7e838a', accent: '#c79a4b', skin: '#dba980', hair: '#4a3525', style: 'kettle_helm' },
  bandit:      { bg1: '#4a1d1d', bg2: '#170a0a', cloak: '#4a2121', armor: '#575350', accent: '#b83232', skin: '#d1a079', hair: '#211915', style: 'bandit' },
};

export function renderPortraitSVG(portraitKey = 'protagonist', rankIndex = 0) {
  const t = PORTRAIT_THEMES[portraitKey] || PORTRAIT_THEMES.protagonist;
  const uid = `p_${portraitKey}_${rankIndex}_${Math.floor(Math.random() * 10000)}`;
  const isProtagCrowned = portraitKey === 'protagonist' && rankIndex >= 6;
  const isProtagKnight = portraitKey === 'protagonist' && rankIndex >= 3 && rankIndex < 6;

  let headgear = '';
  if (t.style === 'king_crown' || isProtagCrowned) {
    headgear = `
      <path d="M58 58 L64 36 L80 48 L96 32 L112 48 L128 36 L134 58 Z" fill="url(#${uid}_gold)" stroke="#5c3f0e" stroke-width="2"/>
      <circle cx="96" cy="48" r="4" fill="#b82828"/>
      <circle cx="72" cy="52" r="3" fill="#2c6b45"/>
      <circle cx="120" cy="52" r="3" fill="#2c6b45"/>
    `;
  } else if (t.style === 'viking') {
    headgear = `
      <path d="M56 70 C58 38, 134 38, 136 70 L132 76 L60 76 Z" fill="url(#${uid}_steel)" stroke="#2e353d" stroke-width="2"/>
      <path d="M58 60 Q36 46 42 26 Q48 44 64 52 Z" fill="#e6dec8" stroke="#6b5e4a" stroke-width="1.5"/>
      <path d="M134 60 Q156 46 150 26 Q144 44 128 52 Z" fill="#e6dec8" stroke="#6b5e4a" stroke-width="1.5"/>
      <rect x="92" y="42" width="8" height="36" rx="2" fill="#46505c"/>
    `;
  } else if (t.style === 'sultan') {
    headgear = `
      <path d="M54 68 C50 34, 142 34, 138 68 C132 58, 60 58, 54 68 Z" fill="#efe4c6" stroke="#9e824c" stroke-width="2"/>
      <path d="M64 46 Q96 34 128 46" fill="none" stroke="${t.accent}" stroke-width="4"/>
      <polygon points="96,34 102,46 96,54 90,46" fill="${t.accent}" stroke="#f0c451" stroke-width="1.5"/>
    `;
  } else if (t.style === 'hooded') {
    headgear = `
      <path d="M44 122 C42 40, 70 26, 96 26 C122 26, 150 40, 148 122 C138 82, 134 54, 96 50 C58 54, 54 82, 44 122 Z" fill="${t.cloak}" stroke="#123822" stroke-width="2"/>
      <path d="M96 26 L96 50" stroke="#123822" stroke-width="1.5" opacity="0.45"/>
    `;
  } else if (t.style === 'imperial') {
    headgear = `
      <path d="M60 62 C64 42, 128 42, 132 62" fill="none" stroke="url(#${uid}_gold)" stroke-width="5"/>
      <path d="M88 45 L96 32 L104 45 Z" fill="url(#${uid}_gold)"/>
    `;
  } else if (t.style === 'kettle_helm' || isProtagKnight) {
    headgear = `
      <path d="M56 68 C60 36, 132 36, 136 68 Z" fill="url(#${uid}_steel)" stroke="#2c3138" stroke-width="2"/>
      <path d="M44 68 Q96 80 148 68 Q96 60 44 68 Z" fill="url(#${uid}_steel)" stroke="#2c3138" stroke-width="2"/>
    `;
  } else if (t.style === 'bandit') {
    headgear = `
      <path d="M58 68 C60 46, 132 46, 134 68 L130 74 Q96 66 62 74 Z" fill="#9c2222" stroke="#4f1010" stroke-width="2"/>
      <path d="M128 66 L146 78 L136 84 L124 72 Z" fill="#7a1919"/>
    `;
  } else {
    // Nameless mercenary hair + worn iron browband
    headgear = `
      <path d="M60 72 C58 44, 134 44, 132 72 C122 58, 70 58, 60 72 Z" fill="${t.hair}"/>
      <rect x="61" y="61" width="70" height="7" rx="2" fill="#5e5144" stroke="#2e241b" stroke-width="1"/>
    `;
  }

  let facialHair = '';
  if (t.style === 'king_crown' || t.style === 'viking' || t.style === 'sultan') {
    facialHair = `
      <path d="M68 100 Q96 138 124 100 Q116 116 96 118 Q76 116 68 100 Z" fill="${t.hair}"/>
      <path d="M80 104 Q96 100 112 104 Q96 110 80 104 Z" fill="${t.hair}"/>
    `;
  } else if (t.style === 'companion' || t.style === 'imperial') {
    facialHair = `
      <path d="M78 105 Q96 98 114 105 Q104 111 96 108 Q88 111 78 105 Z" fill="${t.hair}"/>
    `;
  }

  const scar = (portraitKey === 'protagonist' || portraitKey === 'bandit')
    ? `<path d="M108 78 L118 96" stroke="#8f362c" stroke-width="2.2" stroke-linecap="round" opacity="0.8"/>`
    : '';

  return `
  <svg viewBox="0 0 192 192" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${portraitKey}">
    <defs>
      <radialGradient id="${uid}_bg" cx="50%" cy="35%" r="70%">
        <stop offset="0%" stop-color="${t.bg1}"/>
        <stop offset="100%" stop-color="${t.bg2}"/>
      </radialGradient>
      <linearGradient id="${uid}_steel" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#dfe5ec"/>
        <stop offset="50%" stop-color="${t.armor}"/>
        <stop offset="100%" stop-color="#2c3138"/>
      </linearGradient>
      <linearGradient id="${uid}_gold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fbe192"/>
        <stop offset="55%" stop-color="${t.accent}"/>
        <stop offset="100%" stop-color="#704d13"/>
      </linearGradient>
    </defs>
    <!-- Canvas Background -->
    <rect width="192" height="192" fill="url(#${uid}_bg)"/>
    <circle cx="96" cy="76" r="68" fill="${t.accent}" opacity="0.09"/>
    <!-- Cloak & Shoulders -->
    <path d="M20 192 C24 142, 54 128, 96 128 C138 128, 168 142, 172 192 Z" fill="${t.cloak}"/>
    <!-- Armor Torso -->
    <path d="M46 192 C48 148, 68 134, 96 134 C124 134, 144 148, 146 192 Z" fill="url(#${uid}_steel)" stroke="#1e1b18" stroke-width="2"/>
    <!-- Pauldrons -->
    <ellipse cx="52" cy="154" rx="24" ry="18" fill="url(#${uid}_steel)" stroke="#24201c" stroke-width="2"/>
    <ellipse cx="140" cy="154" rx="24" ry="18" fill="url(#${uid}_steel)" stroke="#24201c" stroke-width="2"/>
    <!-- Crest Emblem -->
    <polygon points="96,148 106,162 96,178 86,162" fill="url(#${uid}_gold)" stroke="#3d290c" stroke-width="1.5"/>
    <!-- Neck -->
    <rect x="82" y="114" width="28" height="24" rx="6" fill="#c79772"/>
    <!-- Face -->
    <path d="M66 72 C66 52, 126 52, 126 72 L124 102 C122 118, 108 126, 96 126 C84 126, 70 118, 68 102 Z" fill="${t.skin}" stroke="#875d3e" stroke-width="1.5"/>
    <!-- Eyes & Brows -->
    <path d="M74 82 L88 85" stroke="#2e1f14" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M118 82 L104 85" stroke="#2e1f14" stroke-width="2.6" stroke-linecap="round"/>
    <ellipse cx="82" cy="89" rx="3.4" ry="2.6" fill="#211811"/>
    <ellipse cx="110" cy="89" rx="3.4" ry="2.6" fill="#211811"/>
    <circle cx="83" cy="88" r="1" fill="#ffffff"/>
    <circle cx="111" cy="88" r="1" fill="#ffffff"/>
    <!-- Nose & Mouth -->
    <path d="M96 86 L94 99 L99 100" fill="none" stroke="#a67551" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M88 109 Q96 112 104 109" fill="none" stroke="#7a4834" stroke-width="2" stroke-linecap="round"/>
    ${scar}
    ${facialHair}
    ${headgear}
    <!-- Vintage Vignette Frame -->
    <rect x="3" y="3" width="186" height="186" fill="none" stroke="${t.accent}" stroke-width="2" opacity="0.45"/>
  </svg>`;
}

export function renderTitleBackdropSVG() {
  return `
  <svg viewBox="0 0 1200 675" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%">
    <defs>
      <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#2a1d14"/>
        <stop offset="45%" stop-color="#6e3f21"/>
        <stop offset="78%" stop-color="#b56c35"/>
        <stop offset="100%" stop-color="#1b130d"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="675" fill="url(#skyGrad)"/>
    <circle cx="600" cy="360" r="180" fill="#f7c873" opacity="0.24"/>
    <!-- Distant Fortress Silhouette -->
    <path d="M0 490 L140 430 L260 455 L420 390 L480 390 L480 310 L515 310 L515 340 L545 340 L545 260 L600 230 L655 260 L655 340 L685 340 L685 310 L720 310 L720 390 L820 430 L980 400 L1200 475 L1200 675 L0 675 Z" fill="#18110c" opacity="0.88"/>
    <!-- Marching Spears & Banners -->
    <g stroke="#0e0a07" stroke-width="3" opacity="0.8">
      <line x1="210" y1="560" x2="225" y2="410"/>
      <line x1="245" y1="565" x2="262" y2="420"/>
      <line x1="280" y1="570" x2="295" y2="430"/>
      <line x1="890" y1="570" x2="875" y2="425"/>
      <line x1="930" y1="565" x2="915" y2="415"/>
      <line x1="970" y1="560" x2="955" y2="405"/>
    </g>
    <polygon points="225,412 275,428 228,448" fill="#8f2424" opacity="0.85"/>
    <polygon points="955,407 905,422 952,442" fill="#3b6f9c" opacity="0.85"/>
  </svg>`;
}
