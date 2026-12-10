/**
 * 48×64 高精細分層像素立繪引擎（Layered Pixel Portrait Engine）
 * 採紙娃娃分層合成（Paper-Doll Compositing）＋ 2–3 階明暗陰影 ＋ 銳利深色像素外框線。
 * 原生畫布嚴格固定為 48×64 px，支援 3× (144×192) 與 4× (192×256) 整數倍無模糊顯示，
 * 並保留 public/portraits/{id}.png 外部圖片優先覆寫接口。
 */

export const PORTRAIT_WIDTH = 48;
export const PORTRAIT_HEIGHT = 64;

/* =====================================================================
   一、外觀自訂色票與選項表（供自訂角色彈窗與預設英雄共用）
   ===================================================================== */
export const SKIN_SWATCHES = [
  { id: 'fair', label: '白皙', hex: '#f4cba3', races: ['human', 'elf', 'half_elf', 'halfling', 'gnome', 'dwarf'] },
  { id: 'warm', label: '暖麥', hex: '#d89d6a', races: ['human', 'dwarf', 'halfling', 'half_elf', 'gnome'] },
  { id: 'tan', label: '古銅', hex: '#ab7043', races: ['human', 'dwarf', 'elf'] },
  { id: 'deep', label: '深棕', hex: '#6f452a', races: ['human'] },
  { id: 'orc_green', label: '獸人灰綠', hex: '#6e8f60', races: ['half_orc', 'dragonborn'] },
  { id: 'tiefling_red', label: '煉獄深紅', hex: '#b53a42', races: ['tiefling', 'dragonborn'] },
  { id: 'drow_violet', label: '幽暗紫灰', hex: '#715d8f', races: ['tiefling', 'elf', 'dragonborn'] },
  { id: 'dragon_gold', label: '龍鱗燦金', hex: '#d6a037', races: ['dragonborn', 'tiefling'] }
];

export const DRAGON_SKIN_SWATCHES = [
  { id: 'dragon_gold', label: '金龍鱗', hex: '#d9a438', ancestries: ['gold', 'brass'] },
  { id: 'dragon_red', label: '紅龍鱗', hex: '#bd3333', ancestries: ['red'] },
  { id: 'dragon_blue', label: '藍龍鱗', hex: '#2e6eb8', ancestries: ['blue', 'bronze'] },
  { id: 'dragon_white', label: '銀白龍鱗', hex: '#cad6e6', ancestries: ['white', 'silver'] },
  { id: 'dragon_black', label: '黑龍鱗', hex: '#3d4252', ancestries: ['black'] },
  { id: 'dragon_green', label: '綠龍鱗', hex: '#368a52', ancestries: ['green'] },
  { id: 'dragon_bronze', label: '古銅龍鱗', hex: '#a86b3a', ancestries: ['copper', 'bronze'] },
  { id: 'dragon_violet', label: '紫晶龍鱗', hex: '#76489c', ancestries: [] }
];

export const HAIR_STYLES = [
  { id: 'short', label: '俐落短髮', dragonLabel: '雙角短冠' },
  { id: 'long', label: '飄逸長髮', dragonLabel: '霸氣長角' },
  { id: 'ponytail', label: '高馬尾', dragonLabel: '棘刺背冠' },
  { id: 'spiky', label: '刺蝟短髮', dragonLabel: '烈焰尖冠' },
  { id: 'braids', label: '雙辮編髮', dragonLabel: '盤曲雙角' },
  { id: 'bald', label: '光頭', dragonLabel: '平滑鱗首' }
];

export const HAIR_SWATCHES = [
  { id: 'black', label: '漆黑', hex: '#222634' },
  { id: 'brown', label: '栗棕', hex: '#6e4326' },
  { id: 'blonde', label: '金髮', hex: '#e5b94c' },
  { id: 'red', label: '赤紅', hex: '#b83c2b' },
  { id: 'silver', label: '銀白', hex: '#dce5f2' },
  { id: 'navy', label: '深藍', hex: '#2c4f91' },
  { id: 'emerald', label: '翠綠', hex: '#2b8258' },
  { id: 'purple', label: '紫羅蘭', hex: '#7e3ed6' }
];

export const FACIAL_DETAILS = [
  { id: 'none', label: '無' },
  { id: 'stubble', label: '短鬚' },
  { id: 'long_beard', label: '編織長鬍' },
  { id: 'warpaint', label: '戰紋' },
  { id: 'scar', label: '刀疤' }
];

export const ACCENT_SWATCHES = [
  { id: 'red', label: '赤紅', hex: '#c53030' },
  { id: 'blue', label: '深藍', hex: '#2563eb' },
  { id: 'green', label: '翠綠', hex: '#15803d' },
  { id: 'gold', label: '聖金', hex: '#d97706' },
  { id: 'purple', label: '奧紫', hex: '#7e22ce' },
  { id: 'black', label: '暗黑', hex: '#2a3040' },
  { id: 'silver', label: '白銀', hex: '#cbd5e1' },
  { id: 'bronze', label: '暗銅', hex: '#9a5b2c' }
];

const CLASS_DEFAULT_ACCENT = {
  barbarian: '#c53030',
  fighter: '#2563eb',
  paladin: '#d97706',
  ranger: '#15803d',
  rogue: '#2a3040',
  monk: '#d97706',
  wizard: '#2563eb',
  sorcerer: '#c53030',
  warlock: '#7e22ce',
  cleric: '#cbd5e1',
  druid: '#15803d',
  bard: '#c53030'
};

const CLASS_AURA_HEX = {
  barbarian: '#ef4444',
  fighter: '#60a5fa',
  paladin: '#facc15',
  ranger: '#34d399',
  rogue: '#94a3b8',
  monk: '#fb923c',
  wizard: '#38bdf8',
  sorcerer: '#f43f5e',
  warlock: '#a855f7',
  cleric: '#fde047',
  druid: '#4ade80',
  bard: '#f472b6'
};

/* =====================================================================
   二、種族正規化、預設外觀與向下相容補齊
   ===================================================================== */
export function normalizeRaceFamily(raceId = 'human_variant') {
  const id = String(raceId || 'human_variant').toLowerCase();
  if (id.includes('dwarf')) return 'dwarf';
  if (id.includes('half_elf') || id.includes('half-elf')) return 'half_elf';
  if (id.includes('half_orc') || id.includes('half-orc')) return 'half_orc';
  if (id.includes('elf') || id.includes('drow')) return 'elf';
  if (id.includes('halfling')) return 'halfling';
  if (id.includes('dragonborn')) return 'dragonborn';
  if (id.includes('gnome')) return 'gnome';
  if (id.includes('tiefling')) return 'tiefling';
  return 'human';
}

export function getSkinSwatchesForRace(raceId = 'human_variant') {
  const family = normalizeRaceFamily(raceId);
  if (family === 'dragonborn') {
    return DRAGON_SKIN_SWATCHES.map(sw => ({ ...sw, recommended: true }));
  }
  const isDrow = String(raceId || '').toLowerCase().includes('drow');
  return SKIN_SWATCHES.map(sw => ({
    ...sw,
    recommended: isDrow
      ? sw.id === 'drow_violet' || sw.id === 'deep'
      : sw.races.includes(family)
  }));
}

export function getDefaultSkinColorForRace(raceId = 'human_variant', dragonAncestryId = null) {
  const id = String(raceId || '').toLowerCase();
  const family = normalizeRaceFamily(id);
  if (family === 'dragonborn') {
    const anc = String(dragonAncestryId || 'gold').toLowerCase();
    const matched = DRAGON_SKIN_SWATCHES.find(sw => sw.ancestries.includes(anc));
    return matched ? matched.hex : '#d9a438';
  }
  if (id.includes('drow')) return '#715d8f';
  if (family === 'half_orc') return '#6e8f60';
  if (family === 'tiefling') return '#b53a42';
  if (family === 'elf') return '#f4cba3';
  if (family === 'dwarf') return '#d89d6a';
  if (family === 'halfling') return '#e6b488';
  if (family === 'gnome') return '#f4cba3';
  if (family === 'half_elf') return '#f4cba3';
  return '#d89d6a';
}

export function getDefaultPortraitConfig({
  raceId = 'human_variant',
  classId = 'fighter',
  dragonAncestryId = null
} = {}) {
  const family = normalizeRaceFamily(raceId);
  const safeClass = String(classId || 'fighter').toLowerCase().replace(/^custom_/, '');
  const skinColor = getDefaultSkinColorForRace(raceId, dragonAncestryId);

  let hairStyle = 'short';
  let hairColor = '#6e4326';
  let facialDetail = 'none';
  let showHeadgear = ['wizard', 'bard', 'rogue', 'druid', 'cleric', 'monk', 'fighter', 'paladin'].includes(safeClass);

  if (family === 'dwarf') {
    hairStyle = 'braids';
    hairColor = '#b83c2b';
    facialDetail = 'long_beard';
  } else if (family === 'elf') {
    hairStyle = 'long';
    hairColor = String(raceId).includes('drow') ? '#dce5f2' : '#e5b94c';
    if (safeClass === 'ranger') showHeadgear = false;
  } else if (family === 'half_elf') {
    hairStyle = 'ponytail';
    hairColor = '#b83c2b';
  } else if (family === 'halfling') {
    hairStyle = 'short';
    hairColor = '#6e4326';
  } else if (family === 'gnome') {
    hairStyle = 'spiky';
    hairColor = '#dce5f2';
    facialDetail = 'stubble';
  } else if (family === 'half_orc') {
    hairStyle = 'spiky';
    hairColor = '#222634';
    facialDetail = 'warpaint';
    showHeadgear = false;
  } else if (family === 'tiefling') {
    hairStyle = 'long';
    hairColor = '#222634';
    showHeadgear = false;
  } else if (family === 'dragonborn') {
    hairStyle = 'long';
    hairColor = '#d9a438';
    showHeadgear = false;
  }

  return {
    skinColor,
    hairStyle,
    hairColor,
    facialDetail,
    accentColor: CLASS_DEFAULT_ACCENT[safeClass] || '#2563eb',
    showHeadgear
  };
}

/** 向下相容：為舊有或缺少欄位的自訂角色／預設角色補齊完整 portraitConfig */
export function resolvePortraitConfig(heroOrOpts = {}) {
  const raceId = heroOrOpts.raceId || 'human_variant';
  const classId = String(heroOrOpts.classId || heroOrOpts.id || 'fighter').replace(/::slot-\d+$/, '');
  const dragonAncestryId = heroOrOpts.dragonAncestryId || null;
  const defaults = getDefaultPortraitConfig({ raceId, classId, dragonAncestryId });
  const raw = heroOrOpts.portraitConfig && typeof heroOrOpts.portraitConfig === 'object'
    ? heroOrOpts.portraitConfig
    : {};
  return {
    skinColor: typeof raw.skinColor === 'string' && /^#[0-9a-f]{6}$/i.test(raw.skinColor) ? raw.skinColor : defaults.skinColor,
    hairStyle: HAIR_STYLES.some(h => h.id === raw.hairStyle) ? raw.hairStyle : defaults.hairStyle,
    hairColor: typeof raw.hairColor === 'string' && /^#[0-9a-f]{6}$/i.test(raw.hairColor) ? raw.hairColor : defaults.hairColor,
    facialDetail: FACIAL_DETAILS.some(f => f.id === raw.facialDetail) ? raw.facialDetail : defaults.facialDetail,
    accentColor: typeof raw.accentColor === 'string' && /^#[0-9a-f]{6}$/i.test(raw.accentColor) ? raw.accentColor : defaults.accentColor,
    showHeadgear: typeof raw.showHeadgear === 'boolean' ? raw.showHeadgear : defaults.showHeadgear
  };
}

export function generateRandomPortraitConfig({ raceId = 'human_variant', classId = 'fighter', dragonAncestryId = null } = {}) {
  const swatches = getSkinSwatchesForRace(raceId);
  const preferredSkins = swatches.filter(s => s.recommended);
  const skinPool = preferredSkins.length ? preferredSkins : swatches;
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const family = normalizeRaceFamily(raceId);
  const facialPool = family === 'dwarf'
    ? ['long_beard', 'long_beard', 'stubble', 'scar']
    : family === 'half_orc'
      ? ['warpaint', 'scar', 'none', 'stubble']
      : family === 'dragonborn'
        ? ['none', 'warpaint', 'scar']
        : FACIAL_DETAILS.map(f => f.id);
  return {
    skinColor: pick(skinPool).hex,
    hairStyle: pick(HAIR_STYLES).id,
    hairColor: pick(HAIR_SWATCHES).hex,
    facialDetail: pick(facialPool),
    accentColor: pick(ACCENT_SWATCHES).hex,
    showHeadgear: Math.random() < (['tiefling', 'dragonborn'].includes(family) ? 0.35 : 0.65)
  };
}

/* =====================================================================
   三、色彩明暗階調工具（2–3 階 Shading）與像素畫布緩衝區
   ===================================================================== */
function parseHex(hex) {
  const clean = String(hex || '#888888').replace('#', '');
  const n = parseInt(clean.length === 3
    ? clean.split('').map(c => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(r, g, b) {
  const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
  return '#' + [clamp(r), clamp(g), clamp(b)].map(v => v.toString(16).padStart(2, '0')).join('');
}

function shadeHex(hex, factor) {
  const [r, g, b] = parseHex(hex);
  if (factor >= 0) {
    return toHex(r + (255 - r) * factor, g + (255 - g) * factor, b + (255 - b) * factor);
  }
  const mul = 1 + factor;
  // 暗部微向冷靛藍偏移，增添復古 GBA 像素質感
  return toHex(r * mul * 0.96, g * mul * 0.97, b * mul * 1.04);
}

function makeRamp(baseHex) {
  return {
    hi: shadeHex(baseHex, 0.32),
    base: baseHex,
    sh: shadeHex(baseHex, -0.28),
    dk: shadeHex(baseHex, -0.52)
  };
}

class PixelSurface {
  constructor(w = PORTRAIT_WIDTH, h = PORTRAIT_HEIGHT) {
    this.w = w;
    this.h = h;
    this.grid = Array.from({ length: h }, () => Array(w).fill(null));
  }

  px(x, y, hex) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.w || iy < 0 || iy >= this.h || !hex) return;
    this.grid[iy][ix] = hex;
  }

  get(x, y) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.w || iy < 0 || iy >= this.h) return null;
    return this.grid[iy][ix];
  }

  rect(x, y, w, h, hex) {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    for (let dy = 0; dy < Math.round(h); dy++) {
      for (let dx = 0; dx < Math.round(w); dx++) {
        this.px(x0 + dx, y0 + dy, hex);
      }
    }
  }

  shadedRect(x, y, w, h, ramp, { topHi = true, rightSh = true, bottomSh = true } = {}) {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const rw = Math.round(w);
    const rh = Math.round(h);
    for (let dy = 0; dy < rh; dy++) {
      for (let dx = 0; dx < rw; dx++) {
        let color = ramp.base;
        if (topHi && dy === 0 && dx < rw - 1) color = ramp.hi;
        if (rightSh && dx >= rw - Math.max(1, Math.floor(rw * 0.25))) color = ramp.sh;
        if (bottomSh && dy === rh - 1) color = ramp.sh;
        if (rightSh && bottomSh && dx === rw - 1 && dy >= rh - 2) color = ramp.dk;
        this.px(x0 + dx, y0 + dy, color);
      }
    }
  }

  ellipse(cx, cy, rx, ry, hex, ramp = null) {
    const xMin = Math.floor(cx - rx);
    const xMax = Math.ceil(cx + rx);
    const yMin = Math.floor(cy - ry);
    const yMax = Math.ceil(cy + ry);
    for (let y = yMin; y <= yMax; y++) {
      for (let x = xMin; x <= xMax; x++) {
        const nx = (x - cx) / (rx || 1);
        const ny = (y - cy) / (ry || 1);
        if (nx * nx + ny * ny <= 1.0) {
          if (ramp) {
            const c = (nx < -0.25 && ny < -0.15) ? ramp.hi
              : (nx > 0.35 || ny > 0.45) ? ramp.sh
                : ramp.base;
            this.px(x, y, c);
          } else {
            this.px(x, y, hex);
          }
        }
      }
    }
  }

  line(x0, y0, x1, y1, hex, thickness = 1) {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx - dy;
    while (true) {
      if (thickness <= 1) {
        this.px(ix0, iy0, hex);
      } else {
        this.rect(ix0, iy0, thickness, thickness, hex);
      }
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; ix0 += sx; }
      if (e2 < dx) { err += dx; iy0 += sy; }
    }
  }

  applyOutline(outlineHex = '#0b0e19') {
    const toOutline = [];
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.grid[y][x]) continue;
        for (const [dx, dy] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < this.w && ny >= 0 && ny < this.h && this.grid[ny][nx]) {
            toOutline.push([x, y]);
            break;
          }
        }
      }
    }
    for (const [x, y] of toOutline) {
      this.grid[y][x] = outlineHex;
    }
  }
}

/* =====================================================================
   四、六層紙娃娃分層繪製引擎（48×64）
   ===================================================================== */
function getRaceMetrics(raceFamily) {
  // 腳底統一貼齊 y = 57，透過 yOff、肩寬與頭身比清晰體現 9 大 PHB 種族體型
  switch (raceFamily) {
    case 'dwarf':
      return {
        headCx: 24, headCy: 21, headRx: 5.5, headRy: 5.2,
        neckY: 26, torsoY: 28, torsoHalfW: 10, torsoH: 15,
        legY: 43, legH: 14, armW: 4, armLen: 13
      };
    case 'halfling':
      return {
        headCx: 24, headCy: 27, headRx: 5.0, headRy: 4.8,
        neckY: 32, torsoY: 33, torsoHalfW: 6, torsoH: 12,
        legY: 45, legH: 12, armW: 3, armLen: 10
      };
    case 'gnome':
      return {
        headCx: 24, headCy: 26, headRx: 5.4, headRy: 5.0,
        neckY: 31, torsoY: 33, torsoHalfW: 6, torsoH: 11,
        legY: 44, legH: 13, armW: 3, armLen: 10
      };
    case 'dragonborn':
      return {
        headCx: 24, headCy: 14, headRx: 5.6, headRy: 5.4,
        neckY: 20, torsoY: 22, torsoHalfW: 10, torsoH: 17,
        legY: 39, legH: 18, armW: 4, armLen: 15
      };
    case 'half_orc':
      return {
        headCx: 24, headCy: 15, headRx: 5.6, headRy: 5.4,
        neckY: 20, torsoY: 22, torsoHalfW: 10, torsoH: 17,
        legY: 39, legH: 18, armW: 4, armLen: 15
      };
    case 'elf':
      return {
        headCx: 24, headCy: 15, headRx: 4.6, headRy: 5.1,
        neckY: 20, torsoY: 22, torsoHalfW: 7, torsoH: 17,
        legY: 39, legH: 18, armW: 3, armLen: 14
      };
    case 'half_elf':
      return {
        headCx: 24, headCy: 16, headRx: 4.8, headRy: 5.0,
        neckY: 21, torsoY: 23, torsoHalfW: 7.5, torsoH: 16,
        legY: 39, legH: 18, armW: 3, armLen: 14
      };
    case 'tiefling':
      return {
        headCx: 24, headCy: 16, headRx: 4.9, headRy: 5.1,
        neckY: 21, torsoY: 23, torsoHalfW: 8, torsoH: 16,
        legY: 39, legH: 18, armW: 3, armLen: 14
      };
    case 'human':
    default:
      return {
        headCx: 24, headCy: 16, headRx: 5.0, headRy: 5.1,
        neckY: 21, torsoY: 23, torsoHalfW: 8, torsoH: 16,
        legY: 39, legH: 18, armW: 3, armLen: 14
      };
  }
}

/** 圖層 1：職業氛圍背景與腳底地牢石板底座（繪於獨立背景層，不套用角色描邊） */
function drawLayer1Background(ctx, classId, accentColor) {
  const auraHex = CLASS_AURA_HEX[classId] || accentColor || '#38bdf8';
  const [ar, ag, ab] = parseHex(auraHex);

  // 柔光像素光暈（同心階梯圓，純像素無模糊）
  const cx = 24;
  const cy = 32;
  for (let y = 0; y < PORTRAIT_HEIGHT; y++) {
    for (let x = 0; x < PORTRAIT_WIDTH; x++) {
      const dx = (x - cx) / 22;
      const dy = (y - cy) / 28;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < 0.95) {
        const step = d < 0.38 ? 0.22 : d < 0.65 ? 0.12 : 0.05;
        ctx.fillStyle = `rgba(${ar},${ag},${ab},${step})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  // 職業氛圍微粒點綴
  const sparkles = [
    [7, 12], [40, 14], [10, 26], [39, 29], [6, 40], [42, 38], [13, 8], [35, 9]
  ];
  sparkles.forEach(([sx, sy], idx) => {
    ctx.fillStyle = idx % 2 === 0 ? `rgba(${ar},${ag},${ab},0.65)` : 'rgba(254,243,199,0.55)';
    ctx.fillRect(sx, sy, 1, 1);
    if (idx % 3 === 0) {
      ctx.fillStyle = `rgba(${ar},${ag},${ab},0.25)`;
      ctx.fillRect(sx - 1, sy, 1, 1);
      ctx.fillRect(sx + 1, sy, 1, 1);
      ctx.fillRect(sx, sy - 1, 1, 1);
      ctx.fillRect(sx, sy + 1, 1, 1);
    }
  });

  // 腳底地牢石磚圓形底座（y = 54..61）
  const stoneSurface = new PixelSurface();
  const stoneRamp = makeRamp('#475569');
  stoneSurface.ellipse(24, 58, 16, 4.2, '#1e293b');
  stoneSurface.ellipse(24, 57, 15, 3.5, null, stoneRamp);
  // 石磚裂縫與高光邊緣
  stoneSurface.line(13, 56, 35, 56, '#94a3b8');
  stoneSurface.px(19, 57, '#1e293b');
  stoneSurface.px(20, 58, '#1e293b');
  stoneSurface.px(29, 57, '#1e293b');
  stoneSurface.px(28, 58, '#1e293b');
  // 底座邊緣職業微光環
  for (let x = 10; x <= 38; x++) {
    const nx = (x - 24) / 15.5;
    const ny = Math.sqrt(Math.max(0, 1 - nx * nx)) * 3.8;
    if (x % 2 === 0) {
      ctx.fillStyle = `rgba(${ar},${ag},${ab},0.45)`;
      ctx.fillRect(x, Math.round(57 + ny), 1, 1);
    }
  }
  blitSurface(ctx, stoneSurface);
}

/** 圖層 2：背部配件（披風、提夫林惡魔尾、龍裔粗壯龍尾、遊俠箭袋） */
function drawLayer2BackAccessories(fg, m, { raceFamily, classId, config, skinRamp, accentRamp }) {
  const cx = m.headCx;
  const shoulderY = m.torsoY;

  // 職業披風／斗篷
  const hasFullCloak = ['ranger', 'warlock', 'wizard', 'paladin', 'rogue', 'fighter', 'barbarian', 'sorcerer'].includes(classId);
  if (hasFullCloak) {
    const cloakRamp = classId === 'rogue' ? makeRamp('#262b38') : accentRamp;
    const cloakW = Math.round(m.torsoHalfW + 4);
    const cloakBottom = Math.min(55, m.legY + m.legH - 2);
    for (let y = shoulderY + 1; y <= cloakBottom; y++) {
      const progress = (y - shoulderY) / Math.max(1, cloakBottom - shoulderY);
      const half = Math.round(cloakW + progress * 2.4);
      for (let x = cx - half; x <= cx + half; x++) {
        const edge = Math.abs(x - cx) >= half - 1;
        fg.px(x, y, edge ? cloakRamp.dk : x < cx ? cloakRamp.sh : cloakRamp.dk);
      }
    }
  } else if (classId === 'bard') {
    // 吟遊詩人斜肩小披風（右側飄逸）
    for (let y = shoulderY; y <= m.legY + 5; y++) {
      const spread = Math.round((y - shoulderY) * 0.35);
      fg.rect(cx + m.torsoHalfW - 2, y, 4 + spread, 1, accentRamp.sh);
      fg.px(cx + m.torsoHalfW + 1 + spread, y, accentRamp.hi);
    }
  }

  // 遊俠背部箭袋＋羽箭
  if (classId === 'ranger') {
    const qx = cx + m.torsoHalfW + 1;
    const qy = shoulderY - 6;
    fg.line(qx, qy, qx - 3, shoulderY + 3, '#6b4226', 2);
    // 3 支白紅箭羽露出肩後
    fg.px(qx + 1, qy - 2, '#f8fafc');
    fg.px(qx + 2, qy - 3, '#ef4444');
    fg.px(qx - 1, qy - 2, '#f8fafc');
    fg.px(qx - 1, qy - 3, '#ef4444');
    fg.px(qx + 3, qy - 1, '#f8fafc');
  }

  // 提夫林：明顯彎曲惡魔尖尾（向左後方優雅揚起）
  if (raceFamily === 'tiefling') {
    const tailBaseX = cx - m.torsoHalfW + 1;
    const tailBaseY = m.legY + 2;
    const pts = [
      [tailBaseX, tailBaseY],
      [tailBaseX - 3, tailBaseY + 2],
      [tailBaseX - 6, tailBaseY + 3],
      [tailBaseX - 9, tailBaseY + 1],
      [tailBaseX - 10, tailBaseY - 2],
      [tailBaseX - 9, tailBaseY - 5],
      [tailBaseX - 11, tailBaseY - 7]
    ];
    for (let i = 0; i < pts.length - 1; i++) {
      fg.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], skinRamp.sh, 2);
      fg.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], skinRamp.base, 1);
    }
    // 尖尾菱形尾刺（Spade tip）
    const tipX = tailBaseX - 12;
    const tipY = tailBaseY - 8;
    fg.rect(tipX, tipY, 3, 3, skinRamp.hi);
    fg.px(tipX - 1, tipY - 1, skinRamp.hi);
    fg.px(tipX + 2, tipY + 2, skinRamp.dk);
  }

  // 龍裔：粗壯有鱗片紋理的龍尾（向左後方甩出）
  if (raceFamily === 'dragonborn') {
    const bx = cx - m.torsoHalfW + 2;
    const by = m.legY + 2;
    const segs = [
      [bx, by, 4],
      [bx - 3, by + 3, 4],
      [bx - 6, by + 5, 3],
      [bx - 9, by + 4, 3],
      [bx - 11, by + 2, 2],
      [bx - 12, by, 2],
      [bx - 13, by - 2, 1]
    ];
    segs.forEach(([sx, sy, sz], idx) => {
      fg.rect(sx, sy, sz, sz, idx % 2 === 0 ? skinRamp.base : skinRamp.sh);
      fg.px(sx, sy, skinRamp.hi);
    });
  }
}

/** 圖層 3：9 大 PHB 種族基礎體型、膚色、耳朵、龍吻、半獸人獠牙、提夫林發光眼 */
function drawLayer3RaceBodyAndHead(fg, m, { raceFamily, config, skinRamp }) {
  const cx = m.headCx;
  const cy = m.headCy;

  // 腿部與雙靴基底
  const legW = Math.max(3, Math.floor(m.torsoHalfW * 0.52));
  const leftLegX = cx - legW - 1;
  const rightLegX = cx + 1;
  const pantsRamp = makeRamp('#2b3347');
  const bootRamp = makeRamp('#4a3222');
  const bootH = Math.max(4, Math.floor(m.legH * 0.36));

  fg.shadedRect(leftLegX, m.legY, legW, m.legH - bootH, pantsRamp);
  fg.shadedRect(rightLegX, m.legY, legW, m.legH - bootH, pantsRamp);
  // 雙靴
  fg.shadedRect(leftLegX - 1, m.legY + m.legH - bootH, legW + 1, bootH, bootRamp);
  fg.shadedRect(rightLegX, m.legY + m.legH - bootH, legW + 1, bootH, bootRamp);

  // 軀幹與雙臂基底
  fg.shadedRect(cx - m.torsoHalfW, m.torsoY, m.torsoHalfW * 2, m.torsoH, skinRamp);
  fg.shadedRect(cx - m.torsoHalfW - m.armW + 1, m.torsoY + 1, m.armW, m.armLen, skinRamp);
  fg.shadedRect(cx + m.torsoHalfW - 1, m.torsoY + 1, m.armW, m.armLen, skinRamp);

  // 頸部
  fg.shadedRect(cx - 2, m.neckY, 4, Math.max(2, m.torsoY - m.neckY + 1), skinRamp, { topHi: false });

  // 耳朵（依種族明確區分！）
  const earY = cy;
  const leftHeadEdge = Math.round(cx - m.headRx);
  const rightHeadEdge = Math.round(cx + m.headRx);
  if (raceFamily === 'elf') {
    // 精靈：明顯向兩側斜上延伸 5px 的尖長精靈耳！
    fg.line(leftHeadEdge, earY + 1, leftHeadEdge - 5, earY - 2, skinRamp.base, 2);
    fg.px(leftHeadEdge - 5, earY - 2, skinRamp.hi);
    fg.line(rightHeadEdge, earY + 1, rightHeadEdge + 5, earY - 2, skinRamp.sh, 2);
    fg.px(rightHeadEdge + 5, earY - 2, skinRamp.base);
  } else if (raceFamily === 'gnome') {
    // 侏儒：醒目突出尖耳（4px）
    fg.line(leftHeadEdge, earY + 1, leftHeadEdge - 4, earY - 1, skinRamp.base, 2);
    fg.px(leftHeadEdge - 4, earY - 1, skinRamp.hi);
    fg.line(rightHeadEdge, earY + 1, rightHeadEdge + 4, earY - 1, skinRamp.sh, 2);
  } else if (raceFamily === 'half_elf') {
    // 半精靈：中等長度微尖耳（3px）
    fg.line(leftHeadEdge, earY + 1, leftHeadEdge - 3, earY - 1, skinRamp.base, 1);
    fg.px(leftHeadEdge - 2, earY + 1, skinRamp.sh);
    fg.line(rightHeadEdge, earY + 1, rightHeadEdge + 3, earY - 1, skinRamp.sh, 1);
    fg.px(rightHeadEdge + 2, earY + 1, skinRamp.dk);
  } else if (raceFamily === 'halfling') {
    // 半身人：靈巧微尖小耳（2px）
    fg.rect(leftHeadEdge - 2, earY, 2, 2, skinRamp.base);
    fg.px(leftHeadEdge - 2, earY - 1, skinRamp.hi);
    fg.rect(rightHeadEdge + 1, earY, 2, 2, skinRamp.sh);
    fg.px(rightHeadEdge + 2, earY - 1, skinRamp.base);
  } else if (raceFamily !== 'dragonborn') {
    // 人類、矮人、半獸人、提夫林標準耳廓
    fg.rect(leftHeadEdge - 1, earY, 2, 3, skinRamp.base);
    fg.rect(rightHeadEdge, earY, 2, 3, skinRamp.sh);
  }

  // 頭部輪廓（龍裔繪製明顯爬蟲類龍吻與鱗片，其餘繪製圓潤立體頭型）
  if (raceFamily === 'dragonborn') {
    // 龍裔頭骨 ＋ 龍吻前突 ＋ 臉頰鱗片紋理
    fg.ellipse(cx, cy, m.headRx, m.headRy, null, skinRamp);
    // 下顎龍吻（立體梯形凸起）
    fg.shadedRect(cx - 4, cy + 1, 8, 5, skinRamp);
    fg.rect(cx - 3, cy + 2, 6, 1, skinRamp.hi); // 鼻樑高光
    // 龍鼻孔
    fg.px(cx - 2, cy + 3, skinRamp.dk);
    fg.px(cx + 1, cy + 3, skinRamp.dk);
    // 顎線與鱗片點綴
    fg.line(cx - 3, cy + 5, cx + 2, cy + 5, skinRamp.dk);
    fg.px(cx - 4, cy - 1, skinRamp.hi);
    fg.px(cx + 3, cy - 1, skinRamp.sh);
    fg.px(cx - 2, cy + 6, skinRamp.hi);
    fg.px(cx + 1, cy + 6, skinRamp.sh);
    // 頸部鱗片
    fg.px(cx - 1, m.neckY + 1, skinRamp.hi);
    fg.px(cx + 1, m.neckY + 2, skinRamp.dk);
    // 熾熱龍眼（豎瞳金紅眼）
    fg.rect(cx - 3, cy - 1, 2, 2, '#fde047');
    fg.px(cx - 2, cy - 1, '#991b1b');
    fg.rect(cx + 1, cy - 1, 2, 2, '#fde047');
    fg.px(cx + 2, cy - 1, '#991b1b');
    // 濃重龍眉骨
    fg.line(cx - 4, cy - 2, cx - 1, cy - 2, skinRamp.dk);
    fg.line(cx + 1, cy - 2, cx + 4, cy - 2, skinRamp.dk);
  } else {
    fg.ellipse(cx, cy, m.headRx, m.headRy, null, skinRamp);
    // 下巴柔化
    fg.rect(cx - 3, cy + Math.round(m.headRy) - 1, 6, 1, skinRamp.sh);

    // 眼睛（提夫林純色發光眼、侏儒/半身人靈動大眼、其餘標準像素眼）
    const eyeY = cy;
    if (raceFamily === 'tiefling') {
      // 提夫林：純色發光眼眸（金白發光）
      fg.rect(cx - 3, eyeY - 1, 2, 2, '#fef08a');
      fg.px(cx - 3, eyeY - 1, '#ffffff');
      fg.rect(cx + 1, eyeY - 1, 2, 2, '#fef08a');
      fg.px(cx + 1, eyeY - 1, '#ffffff');
    } else if (raceFamily === 'gnome' || raceFamily === 'halfling') {
      // 靈動大眼
      fg.rect(cx - 3, eyeY - 1, 2, 2, '#0f172a');
      fg.px(cx - 3, eyeY - 1, '#ffffff');
      fg.rect(cx + 1, eyeY - 1, 2, 2, '#0f172a');
      fg.px(cx + 1, eyeY - 1, '#ffffff');
      // 紅潤臉頰
      fg.px(cx - 4, eyeY + 1, shadeHex(config.skinColor, -0.14));
      fg.px(cx + 3, eyeY + 1, shadeHex(config.skinColor, -0.14));
    } else {
      // 標準清晰雙眼（眼白＋深瞳）
      fg.px(cx - 3, eyeY, '#f8fafc');
      fg.px(cx - 2, eyeY, '#0f172a');
      fg.px(cx + 1, eyeY, '#f8fafc');
      fg.px(cx + 2, eyeY, '#0f172a');
    }

    // 眉毛（矮人／半獸人特別濃密粗獷）
    const browHex = raceFamily === 'half_orc' ? '#14181f' : shadeHex(config.hairColor, -0.2);
    if (raceFamily === 'dwarf' || raceFamily === 'half_orc') {
      fg.rect(cx - 4, eyeY - 2, 3, 1, browHex);
      fg.rect(cx + 1, eyeY - 2, 3, 1, browHex);
      if (raceFamily === 'half_orc') {
        fg.px(cx - 1, eyeY - 1, browHex);
        fg.px(cx, eyeY - 1, browHex);
      }
    } else {
      fg.rect(cx - 3, eyeY - 2, 2, 1, browHex);
      fg.rect(cx + 1, eyeY - 2, 2, 1, browHex);
    }

    // 嘴巴
    fg.line(cx - 1, cy + 3, cx + 1, cy + 3, skinRamp.dk);

    // 半獸人：嘴角明顯向上突出的白色下顎獠牙（2×3px 象牙白）！
    if (raceFamily === 'half_orc') {
      fg.rect(cx - 3, cy + 1, 2, 3, '#f8fafc');
      fg.px(cx - 3, cy + 1, '#ffffff');
      fg.px(cx - 2, cy + 3, '#cbd5e1');
      fg.rect(cx + 2, cy + 1, 2, 3, '#f8fafc');
      fg.px(cx + 3, cy + 1, '#ffffff');
      fg.px(cx + 2, cy + 3, '#cbd5e1');
    }
  }
}

/** 圖層 4：12 大 PHB 職業專屬護甲與服裝輪廓 */
function drawLayer4ClassOutfit(fg, m, { classId, accentRamp, skinRamp }) {
  const cx = m.headCx;
  const ty = m.torsoY;
  const hw = m.torsoHalfW;
  const th = m.torsoH;
  const ly = m.legY;
  const lh = m.legH;
  const steelRamp = makeRamp('#94a3b8');
  const darkMetal = makeRamp('#475569');
  const goldRamp = makeRamp('#eab308');
  const leatherRamp = makeRamp('#7c4a26');
  const darkLeather = makeRamp('#33394a');
  const whiteRamp = makeRamp('#e2e8f0');
  const furRamp = makeRamp('#a88b6c');

  const drawPauldrons = (ramp, size = 4) => {
    fg.shadedRect(cx - hw - 2, ty, size, size, ramp);
    fg.shadedRect(cx + hw - size + 2, ty, size, size, ramp);
  };

  switch (classId) {
    case 'barbarian': {
      // 野蠻人：粗獷胸肌＋斜肩皮帶＋毛皮肩甲＋戰裙
      fg.line(cx - hw + 1, ty, cx + hw - 2, ty + th - 2, leatherRamp.dk, 2);
      fg.line(cx - hw + 2, ty, cx + hw - 1, ty + th - 2, leatherRamp.base, 1);
      // 胸口戰紋
      fg.line(cx + 2, ty + 3, cx + 5, ty + 5, accentRamp.base, 1);
      fg.line(cx + 2, ty + 6, cx + 5, ty + 8, accentRamp.base, 1);
      // 毛皮肩甲
      drawPauldrons(furRamp, 4);
      fg.px(cx - hw - 1, ty + 4, furRamp.hi);
      fg.px(cx + hw + 1, ty + 4, furRamp.sh);
      // 粗獷腰帶與戰裙
      fg.shadedRect(cx - hw, ty + th - 3, hw * 2, 3, leatherRamp);
      fg.rect(cx - 2, ty + th - 3, 4, 3, goldRamp.base);
      fg.shadedRect(cx - hw, ly, hw * 2, Math.min(7, Math.floor(lh * 0.48)), accentRamp);
      fg.rect(cx - hw + 1, ly + 4, hw * 2 - 2, 2, furRamp.sh);
      break;
    }
    case 'fighter': {
      // 戰士：厚重鋼鐵板甲、反光高光、金扣腰帶、鐵護腿
      fg.shadedRect(cx - hw, ty, hw * 2, th, steelRamp);
      // 胸甲對角反光高光
      fg.line(cx - hw + 2, ty + 2, cx - 1, ty + th - 5, '#f1f5f9', 1);
      fg.line(cx - hw + 3, ty + 2, cx, ty + th - 5, steelRamp.hi, 1);
      // 胸口主題色飾帶
      fg.rect(cx - 2, ty + 2, 4, th - 5, accentRamp.base);
      drawPauldrons(steelRamp, 5);
      // 護臂與鐵手套
      fg.shadedRect(cx - hw - m.armW + 1, ty + 4, m.armW, m.armLen - 3, darkMetal);
      fg.shadedRect(cx + hw - 1, ty + 4, m.armW, m.armLen - 3, darkMetal);
      // 腰帶與金扣
      fg.rect(cx - hw, ty + th - 3, hw * 2, 3, leatherRamp.dk);
      fg.rect(cx - 2, ty + th - 3, 4, 3, goldRamp.hi);
      // 戰裙護片與鋼鐵護脛
      fg.shadedRect(cx - hw, ly, hw * 2, 4, accentRamp);
      fg.shadedRect(cx - Math.max(3, Math.floor(hw * 0.52)) - 1, ly + Math.floor(lh * 0.45), Math.max(3, Math.floor(hw * 0.52)), Math.ceil(lh * 0.55), steelRamp);
      fg.shadedRect(cx + 1, ly + Math.floor(lh * 0.45), Math.max(3, Math.floor(hw * 0.52)), Math.ceil(lh * 0.55), steelRamp);
      break;
    }
    case 'paladin': {
      // 聖武士：白金亮銀重甲＋聖徽戰袍（Tabard）＋金色肩甲
      fg.shadedRect(cx - hw, ty, hw * 2, th, whiteRamp);
      // 聖徽戰袍從胸延伸至膝
      const tabW = Math.max(4, Math.floor(hw * 0.65));
      fg.shadedRect(cx - tabW, ty + 1, tabW * 2, th + Math.floor(lh * 0.48), accentRamp);
      // 胸前鮮明聖金十字聖徽！
      fg.rect(cx - 1, ty + 3, 2, 8, goldRamp.hi);
      fg.rect(cx - 3, ty + 5, 6, 2, goldRamp.hi);
      drawPauldrons(goldRamp, 5);
      fg.shadedRect(cx - hw - m.armW + 1, ty + 4, m.armW, m.armLen - 3, whiteRamp);
      fg.shadedRect(cx + hw - 1, ty + 4, m.armW, m.armLen - 3, whiteRamp);
      fg.rect(cx - hw, ty + th - 3, hw * 2, 2, goldRamp.base);
      break;
    }
    case 'ranger': {
      // 遊俠：深綠／棕色皮甲＋斜背皮帶＋斗篷扣
      const rangerRamp = makeRamp('#285e3a');
      fg.shadedRect(cx - hw, ty, hw * 2, th, rangerRamp);
      // 斗篷領圍
      fg.shadedRect(cx - hw - 1, ty, hw * 2 + 2, 4, accentRamp);
      fg.rect(cx - 1, ty + 2, 2, 2, goldRamp.hi); // 斗篷扣
      // 斜背皮帶
      fg.line(cx - hw + 1, ty + 2, cx + hw - 2, ty + th - 2, leatherRamp.base, 2);
      fg.shadedRect(cx - hw - m.armW + 1, ty + 3, m.armW, m.armLen - 4, rangerRamp);
      fg.shadedRect(cx + hw - 1, ty + 3, m.armW, m.armLen - 4, rangerRamp);
      fg.rect(cx - hw, ty + th - 3, hw * 2, 3, leatherRamp.dk);
      fg.shadedRect(cx - hw, ly, hw * 2, 4, rangerRamp);
      break;
    }
    case 'rogue': {
      // 盜賊：修身暗色皮甲＋高領圍巾／面罩感＋飛刀腰帶
      fg.shadedRect(cx - hw, ty, hw * 2, th, darkLeather);
      // 主題色高領圍巾（延伸至下巴）
      fg.shadedRect(cx - Math.min(hw, 6), m.neckY - 1, Math.min(hw, 6) * 2, 5, accentRamp);
      // 交叉胸帶與銀扣
      fg.line(cx - hw + 1, ty + 3, cx + hw - 2, ty + th - 3, '#1e2430', 1);
      fg.line(cx + hw - 2, ty + 3, cx - hw + 1, ty + th - 3, '#1e2430', 1);
      fg.px(cx, ty + 7, '#cbd5e1');
      fg.shadedRect(cx - hw - m.armW + 1, ty + 2, m.armW, m.armLen - 3, darkLeather);
      fg.shadedRect(cx + hw - 1, ty + 2, m.armW, m.armLen - 3, darkLeather);
      // 工具腰帶
      fg.rect(cx - hw, ty + th - 3, hw * 2, 3, leatherRamp.sh);
      fg.px(cx - 3, ty + th - 2, '#cbd5e1');
      fg.px(cx + 2, ty + th - 2, '#cbd5e1');
      break;
    }
    case 'monk': {
      // 武僧：俐落武道服（斜交衣襟）＋飄逸腰帶＋纏手繃帶
      const giRamp = makeRamp('#b45309');
      fg.shadedRect(cx - hw, ty, hw * 2, th, giRamp);
      // V 型斜交衣襟露出內衣／胸膛
      fg.line(cx - 3, ty, cx, ty + 6, '#f8fafc', 1);
      fg.line(cx + 3, ty, cx, ty + 6, '#f8fafc', 1);
      fg.rect(cx - 2, ty, 4, 3, skinRamp.base);
      // 主題色寬腰帶＋垂墜布條
      fg.shadedRect(cx - hw, ty + th - 3, hw * 2, 3, accentRamp);
      fg.rect(cx + 2, ly, 3, Math.min(8, Math.floor(lh * 0.55)), accentRamp.base);
      fg.px(cx + 2, ly + 1, accentRamp.hi);
      // 纏手白色繃帶
      fg.rect(cx - hw - m.armW + 1, ty + m.armLen - 4, m.armW, 4, '#f1f5f9');
      fg.rect(cx + hw - 1, ty + m.armLen - 4, m.armW, 4, '#f1f5f9');
      // 寬鬆武僧褲
      fg.shadedRect(cx - hw, ly, hw * 2, Math.floor(lh * 0.65), makeRamp('#334155'));
      break;
    }
    case 'wizard': {
      // 法師：深藍星紋長袍、金邊領口與腰間法術書
      const robeRamp = accentRamp;
      const robeBottom = m.legY + m.legH - 3;
      fg.shadedRect(cx - hw, ty, hw * 2, robeBottom - ty, robeRamp);
      // 金色領口與中央星紋飾邊
      fg.rect(cx - hw + 1, ty, hw * 2 - 2, 2, goldRamp.hi);
      fg.rect(cx - 1, ty + 2, 2, robeBottom - ty - 3, goldRamp.base);
      fg.rect(cx - hw, robeBottom - 2, hw * 2, 2, goldRamp.hi);
      // 寬大法師袖
      fg.shadedRect(cx - hw - m.armW, ty + 1, m.armW + 1, m.armLen - 2, robeRamp);
      fg.shadedRect(cx + hw - 1, ty + 1, m.armW + 1, m.armLen - 2, robeRamp);
      // 腰間掛著法術書
      fg.rect(cx - hw, ty + th - 3, hw * 2, 2, goldRamp.sh);
      fg.shadedRect(cx + 2, ty + th - 1, 5, 6, makeRamp('#7c2d12'));
      fg.rect(cx + 3, ty + th, 3, 4, '#fef3c7');
      break;
    }
    case 'sorcerer': {
      // 術士：華麗立領長衣＋胸口奧術結晶光點
      const coatRamp = accentRamp;
      const robeBottom = m.legY + m.legH - 4;
      fg.shadedRect(cx - hw, ty, hw * 2, robeBottom - ty, coatRamp);
      // 華麗高立領（雙側豎起）
      fg.rect(cx - 6, m.neckY - 3, 2, 5, goldRamp.hi);
      fg.rect(cx + 4, m.neckY - 3, 2, 5, goldRamp.hi);
      fg.rect(cx - 5, m.neckY - 2, 1, 4, coatRamp.hi);
      fg.rect(cx + 4, m.neckY - 2, 1, 4, coatRamp.sh);
      // 胸口發光奧術結晶
      fg.rect(cx - 2, ty + 4, 4, 4, '#f472b6');
      fg.rect(cx - 1, ty + 5, 2, 2, '#ffffff');
      // 長袖與金飾
      fg.shadedRect(cx - hw - m.armW + 1, ty + 1, m.armW, m.armLen - 2, coatRamp);
      fg.shadedRect(cx + hw - 1, ty + 1, m.armW, m.armLen - 2, coatRamp);
      fg.rect(cx - hw, ty + th - 3, hw * 2, 2, goldRamp.hi);
      break;
    }
    case 'warlock': {
      // 邪術師：暗紫／黑紅神秘長袍＋邪能符文肩飾
      const occultRamp = makeRamp('#2b1d3d');
      const robeBottom = m.legY + m.legH - 3;
      fg.shadedRect(cx - hw, ty, hw * 2, robeBottom - ty, occultRamp);
      drawPauldrons(accentRamp, 5);
      // 肩甲與胸口邪能符文亮點
      fg.px(cx - hw - 1, ty + 2, '#e879f9');
      fg.px(cx + hw + 1, ty + 2, '#e879f9');
      fg.rect(cx - 1, ty + 4, 2, 5, '#c084fc');
      fg.px(cx - 2, ty + 6, '#e879f9');
      fg.px(cx + 1, ty + 6, '#e879f9');
      fg.shadedRect(cx - hw - m.armW + 1, ty + 3, m.armW, m.armLen - 2, occultRamp);
      fg.shadedRect(cx + hw - 1, ty + 3, m.armW, m.armLen - 2, occultRamp);
      fg.rect(cx - hw, ty + th - 3, hw * 2, 2, accentRamp.hi);
      break;
    }
    case 'cleric': {
      // 牧師：金屬胸甲配神聖白金祭袍＋胸前醒目太陽聖徽
      const vestmentBottom = m.legY + m.legH - 4;
      fg.shadedRect(cx - hw, ty, hw * 2, th, steelRamp);
      // 白色祭袍下擺與披肩
      fg.shadedRect(cx - hw, ly - 1, hw * 2, vestmentBottom - ly + 1, whiteRamp);
      fg.rect(cx - 3, ty, 6, vestmentBottom - ty, accentRamp.base);
      // 胸前金陽聖徽
      fg.ellipse(cx, ty + 6, 3, 3, goldRamp.hi);
      fg.rect(cx - 1, ty + 5, 2, 2, '#fffbeb');
      drawPauldrons(whiteRamp, 4);
      fg.shadedRect(cx - hw - m.armW + 1, ty + 3, m.armW, m.armLen - 3, steelRamp);
      fg.shadedRect(cx + hw - 1, ty + 3, m.armW, m.armLen - 3, steelRamp);
      break;
    }
    case 'druid': {
      // 德魯伊：獸皮服＋翠綠樹葉／藤蔓肩飾＋木質圖騰珠
      const leafRamp = makeRamp('#22c55e');
      fg.shadedRect(cx - hw, ty, hw * 2, th + 5, leatherRamp);
      // 翠綠葉片與藤蔓披肩
      fg.shadedRect(cx - hw - 2, ty, hw * 2 + 4, 5, leafRamp);
      fg.px(cx - hw - 1, ty + 5, leafRamp.base);
      fg.px(cx - hw + 2, ty + 5, leafRamp.hi);
      fg.px(cx + hw - 2, ty + 5, leafRamp.base);
      fg.px(cx + hw + 1, ty + 5, leafRamp.sh);
      // 木質項鍊
      fg.px(cx - 2, ty + 5, '#fde047');
      fg.px(cx, ty + 6, '#facc15');
      fg.px(cx + 2, ty + 5, '#fde047');
      fg.shadedRect(cx - hw - m.armW + 1, ty + 4, m.armW, m.armLen - 4, leatherRamp);
      fg.shadedRect(cx + hw - 1, ty + 4, m.armW, m.armLen - 4, leatherRamp);
      fg.rect(cx - hw, ty + th - 3, hw * 2, 2, accentRamp.base);
      break;
    }
    case 'bard': {
      // 吟遊詩人：雙色宮廷短外套、金鈕扣與蕾絲領口
      const altRamp = makeRamp('#1e3a8a');
      fg.shadedRect(cx - hw, ty, hw, th + 2, accentRamp);
      fg.shadedRect(cx, ty, hw, th + 2, altRamp);
      // 白領結與金釦
      fg.rect(cx - 2, ty, 4, 3, '#f8fafc');
      fg.px(cx, ty + 4, goldRamp.hi);
      fg.px(cx, ty + 7, goldRamp.hi);
      fg.px(cx, ty + 10, goldRamp.hi);
      // 蓬袖
      fg.shadedRect(cx - hw - m.armW, ty + 1, m.armW + 1, 5, accentRamp);
      fg.shadedRect(cx - hw - m.armW + 1, ty + 6, m.armW, m.armLen - 7, whiteRamp);
      fg.shadedRect(cx + hw - 1, ty + 1, m.armW + 1, 5, altRamp);
      fg.shadedRect(cx + hw - 1, ty + 6, m.armW, m.armLen - 7, whiteRamp);
      fg.rect(cx - hw, ty + th - 2, hw * 2, 2, goldRamp.base);
      break;
    }
    default: {
      fg.shadedRect(cx - hw, ty, hw * 2, th, accentRamp);
    }
  }
}

/** 提夫林彎曲惡魔雙角（獨立抽離以便在頭飾上方重繪，絕不被帽子遮沒！） */
function drawTieflingHorns(fg, m, skinRamp) {
  const cx = m.headCx;
  const topY = Math.round(m.headCy - m.headRy);
  const hornDark = '#291c2b';
  const hornMid = '#58385c';
  const hornHi = '#9d6fa3';
  // 左角：從額角向外再向上彎曲
  const leftPts = [
    [cx - 3, topY + 1], [cx - 5, topY - 1], [cx - 7, topY - 3],
    [cx - 8, topY - 5], [cx - 6, topY - 7]
  ];
  const rightPts = [
    [cx + 3, topY + 1], [cx + 5, topY - 1], [cx + 7, topY - 3],
    [cx + 8, topY - 5], [cx + 6, topY - 7]
  ];
  [leftPts, rightPts].forEach(pts => {
    for (let i = 0; i < pts.length - 1; i++) {
      fg.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], hornDark, 2);
      fg.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], i < 2 ? hornMid : hornHi, 1);
    }
  });
}

/** 龍裔頭冠／龍角（6 種樣式對應 hairStyle） */
function drawDragonbornCrest(fg, m, hairStyle, hairRamp, skinRamp) {
  const cx = m.headCx;
  const topY = Math.round(m.headCy - m.headRy);
  if (hairStyle === 'bald') {
    // 平滑鱗脊
    fg.rect(cx - 2, topY - 1, 4, 2, skinRamp.hi);
    return;
  }
  if (hairStyle === 'spiky') {
    // 烈焰尖冠
    for (let dx = -4; dx <= 4; dx += 2) {
      fg.line(cx + dx, topY + 1, cx + dx + (dx < 0 ? -1 : dx > 0 ? 1 : 0), topY - 4, hairRamp.base, 1);
      fg.px(cx + dx, topY - 3, hairRamp.hi);
    }
    return;
  }
  if (hairStyle === 'ponytail') {
    // 棘刺背冠
    fg.rect(cx - 1, topY - 3, 2, 4, hairRamp.hi);
    fg.line(cx - 4, topY, cx - 7, topY - 3, hairRamp.base, 2);
    fg.line(cx + 4, topY, cx + 7, topY - 3, hairRamp.sh, 2);
    return;
  }
  if (hairStyle === 'braids') {
    // 盤曲雙角
    fg.line(cx - 3, topY, cx - 7, topY - 2, hairRamp.base, 2);
    fg.line(cx - 7, topY - 2, cx - 8, topY + 2, hairRamp.sh, 2);
    fg.line(cx + 3, topY, cx + 7, topY - 2, hairRamp.base, 2);
    fg.line(cx + 7, topY - 2, cx + 8, topY + 2, hairRamp.dk, 2);
    return;
  }
  // short / long：霸氣向後掃的雙龍角
  const hornLen = hairStyle === 'long' ? 6 : 4;
  fg.line(cx - 3, topY + 1, cx - 3 - hornLen, topY - hornLen + 1, hairRamp.base, 2);
  fg.px(cx - 3 - hornLen, topY - hornLen + 1, hairRamp.hi);
  fg.line(cx + 3, topY + 1, cx + 3 + hornLen, topY - hornLen + 1, hairRamp.sh, 2);
  fg.px(cx + 3 + hornLen, topY - hornLen + 1, hairRamp.base);
  // 兩側龍鰭
  fg.rect(cx - 6, m.headCy - 1, 2, 3, hairRamp.sh);
  fg.rect(cx + 5, m.headCy - 1, 2, 3, hairRamp.dk);
}

/** 圖層 5：髮型、鬍鬚／臉部特徵與職業頭飾 */
function drawLayer5HairBeardHeadgear(fg, m, { raceFamily, classId, config, hairRamp, accentRamp, skinRamp }) {
  const cx = m.headCx;
  const cy = m.headCy;
  const topY = Math.round(cy - m.headRy);
  const hw = Math.round(m.headRx);

  // 1. 臉部特徵與鬍鬚（戰紋、刀疤、短鬚、矮人編織長鬍）
  if (config.facialDetail === 'scar') {
    fg.line(cx + 1, cy - 2, cx + 3, cy + 2, '#9f1239', 1);
    fg.px(cx + 2, cy, '#fda4af');
  } else if (config.facialDetail === 'warpaint') {
    fg.line(cx - 4, cy + 1, cx - 2, cy + 1, accentRamp.hi, 1);
    fg.line(cx + 2, cy + 1, cx + 4, cy + 1, accentRamp.hi, 1);
    fg.px(cx, cy - 3, accentRamp.hi);
  } else if (config.facialDetail === 'stubble' && raceFamily !== 'dragonborn') {
    fg.rect(cx - 3, cy + 3, 6, 2, hairRamp.sh);
    fg.px(cx - 2, cy + 4, hairRamp.dk);
    fg.px(cx + 1, cy + 4, hairRamp.dk);
  } else if (config.facialDetail === 'long_beard' && raceFamily !== 'dragonborn') {
    // 濃密編織長鬍（垂至胸口，帶金環束飾！）
    const beardH = raceFamily === 'dwarf' ? 11 : 9;
    fg.shadedRect(cx - 4, cy + 2, 8, beardH, hairRamp);
    fg.shadedRect(cx - 3, cy + 2 + beardH, 6, 2, hairRamp, { topHi: false });
    // 鬍鬚編織紋與金色束環
    fg.line(cx - 1, cy + 4, cx - 1, cy + beardH + 1, hairRamp.dk, 1);
    fg.line(cx + 1, cy + 4, cx + 1, cy + beardH + 1, hairRamp.hi, 1);
    fg.rect(cx - 3, cy + beardH - 1, 6, 1, '#facc15');
    // 上唇濃密八字鬍
    fg.rect(cx - 4, cy + 2, 8, 2, hairRamp.hi);
  }

  // 2. 髮型（龍裔繪製龍冠／龍角）
  const coveredByFullHelm = config.showHeadgear && ['fighter', 'paladin'].includes(classId) && !['tiefling', 'dragonborn'].includes(raceFamily);
  if (raceFamily === 'dragonborn') {
    drawDragonbornCrest(fg, m, config.hairStyle, hairRamp, skinRamp);
  } else if (!coveredByFullHelm && config.hairStyle !== 'bald') {
    // 頭頂與瀏海基底
    fg.shadedRect(cx - hw, topY - 1, hw * 2 + 1, 4, hairRamp);
    fg.rect(cx - hw - 1, topY + 1, 2, 4, hairRamp.base);
    fg.rect(cx + hw, topY + 1, 2, 4, hairRamp.sh);

    if (config.hairStyle === 'long') {
      // 飄逸長髮垂至肩頭
      fg.shadedRect(cx - hw - 2, topY + 2, 3, 12, hairRamp);
      fg.shadedRect(cx + hw, topY + 2, 3, 12, hairRamp);
    } else if (config.hairStyle === 'ponytail') {
      // 高馬尾從頭頂後方甩出
      fg.shadedRect(cx - 2, topY - 4, 4, 3, hairRamp);
      fg.line(cx + 2, topY - 3, cx + 7, topY + 4, hairRamp.base, 2);
      fg.px(cx + 7, topY + 5, hairRamp.sh);
    } else if (config.hairStyle === 'spiky') {
      // 刺蝟／蓬鬆尖髮
      for (let dx = -hw; dx <= hw; dx += 2) {
        fg.line(cx + dx, topY, cx + dx, topY - 3, dx < 0 ? hairRamp.hi : hairRamp.base, 1);
      }
      fg.px(cx, topY - 4, hairRamp.hi);
    } else if (config.hairStyle === 'braids') {
      // 雙辮編髮垂於胸前兩側
      fg.rect(cx - hw - 1, topY + 3, 2, 11, hairRamp.base);
      fg.px(cx - hw - 1, topY + 6, '#facc15');
      fg.px(cx - hw - 1, topY + 11, '#facc15');
      fg.rect(cx + hw, topY + 3, 2, 11, hairRamp.sh);
      fg.px(cx + hw, topY + 6, '#facc15');
      fg.px(cx + hw, topY + 11, '#facc15');
    } else if (raceFamily === 'gnome' || raceFamily === 'halfling') {
      // 侏儒／半身人短髮增加微捲蓬鬆感
      fg.ellipse(cx, topY, hw + 1, 2.5, null, hairRamp);
    }
  }

  // 3. 職業專屬頭飾（當 showHeadgear === true 時繪製）
  if (config.showHeadgear) {
    const steelRamp = makeRamp('#94a3b8');
    const goldRamp = makeRamp('#facc15');
    const darkHood = makeRamp('#222836');

    if (classId === 'wizard') {
      // 法師經典藍／主題色尖帽＋金環帽帶
      fg.rect(cx - hw - 4, topY, (hw + 4) * 2 + 1, 2, accentRamp.sh);
      fg.rect(cx - hw - 3, topY - 1, (hw + 3) * 2 + 1, 1, accentRamp.hi);
      fg.rect(cx - 5, topY - 3, 10, 2, goldRamp.hi);
      fg.shadedRect(cx - 4, topY - 6, 8, 3, accentRamp);
      fg.shadedRect(cx - 3, topY - 9, 6, 3, accentRamp);
      fg.line(cx, topY - 10, cx + 4, topY - 11, accentRamp.hi, 2);
    } else if (classId === 'bard') {
      // 吟遊詩人羽毛帽
      fg.shadedRect(cx - hw - 2, topY - 2, (hw + 2) * 2 + 1, 3, accentRamp);
      fg.rect(cx - hw, topY - 4, hw * 2, 2, accentRamp.hi);
      // 醒目白色／金色大羽飾
      fg.line(cx + hw - 1, topY - 3, cx + hw + 5, topY - 9, '#fef08a', 2);
      fg.px(cx + hw + 5, topY - 10, '#ffffff');
    } else if (classId === 'rogue' || classId === 'ranger' || classId === 'warlock') {
      // 盜賊／遊俠／邪術師暗影兜帽
      const hoodRamp = classId === 'ranger' ? makeRamp('#285e3a') : classId === 'warlock' ? makeRamp('#3b1f54') : darkHood;
      fg.shadedRect(cx - hw - 2, topY - 3, (hw + 2) * 2 + 1, 5, hoodRamp);
      fg.rect(cx - hw - 2, topY + 2, 2, 7, hoodRamp.sh);
      fg.rect(cx + hw + 1, topY + 2, 2, 7, hoodRamp.dk);
      fg.rect(cx - 2, topY - 4, 4, 2, hoodRamp.hi);
    } else if (classId === 'fighter' || classId === 'paladin') {
      if (['tiefling', 'dragonborn'].includes(raceFamily)) {
        // 兼容雙角的聖金／鋼鐵戰冠頭環
        fg.rect(cx - hw, topY + 1, hw * 2 + 1, 2, classId === 'paladin' ? goldRamp.hi : steelRamp.hi);
        fg.rect(cx - 1, topY - 1, 2, 3, '#fde047');
      } else {
        // 戰士／聖武士鋼盔＋羽飾
        const helmRamp = classId === 'paladin' ? makeRamp('#e2e8f0') : steelRamp;
        fg.shadedRect(cx - hw - 1, topY - 2, (hw + 1) * 2 + 1, 5, helmRamp);
        fg.rect(cx - hw - 1, topY + 2, 2, 6, helmRamp.sh);
        fg.rect(cx + hw, topY + 2, 2, 6, helmRamp.dk);
        // 頭盔羽飾／金冠
        fg.rect(cx - 1, topY - 5, 3, 3, classId === 'paladin' ? goldRamp.hi : accentRamp.hi);
        fg.px(cx, topY - 6, '#ffffff');
      }
    } else if (classId === 'druid') {
      // 德魯伊醒目鹿角冠！
      const antlerHex = '#854d0e';
      const antlerHi = '#ca8a04';
      fg.rect(cx - hw, topY, hw * 2 + 1, 2, '#16a34a');
      // 左鹿角分叉
      fg.line(cx - 3, topY, cx - 7, topY - 6, antlerHex, 2);
      fg.line(cx - 5, topY - 3, cx - 9, topY - 4, antlerHi, 1);
      fg.line(cx - 6, topY - 5, cx - 4, topY - 8, antlerHi, 1);
      // 右鹿角分叉
      fg.line(cx + 3, topY, cx + 7, topY - 6, antlerHex, 2);
      fg.line(cx + 5, topY - 3, cx + 9, topY - 4, antlerHi, 1);
      fg.line(cx + 6, topY - 5, cx + 4, topY - 8, antlerHi, 1);
    } else if (classId === 'monk') {
      // 武僧頭巾＋側面飄帶
      fg.rect(cx - hw - 1, topY + 1, (hw + 1) * 2 + 1, 2, accentRamp.hi);
      fg.line(cx + hw + 1, topY + 2, cx + hw + 5, topY + 5, accentRamp.base, 2);
      fg.line(cx + hw + 1, topY + 3, cx + hw + 4, topY + 8, accentRamp.sh, 1);
    } else if (classId === 'cleric' || classId === 'sorcerer') {
      // 牧師神聖光環頭冠／術士奧術寶石冠
      fg.rect(cx - hw, topY + 1, hw * 2 + 1, 2, goldRamp.hi);
      fg.rect(cx - 1, topY - 1, 2, 3, classId === 'cleric' ? '#fffbeb' : '#f472b6');
      if (classId === 'cleric') {
        fg.px(cx - 4, topY - 2, '#fef08a');
        fg.px(cx, topY - 3, '#ffffff');
        fg.px(cx + 4, topY - 2, '#fef08a');
      }
    } else if (classId === 'barbarian') {
      // 野蠻人鐵釘額帶
      fg.rect(cx - hw - 1, topY + 1, (hw + 1) * 2 + 1, 2, '#64748b');
      fg.px(cx, topY + 1, '#facc15');
    }
  }

  // 4. 提夫林雙角永遠在頭飾前方清楚呈現！
  if (raceFamily === 'tiefling') {
    drawTieflingHorns(fg, m, skinRamp);
  }
}

/** 圖層 6：實時武器與副手裝備（連動角色實際裝備 mainHand / offHand！） */
function drawLayer6Equipment(fg, m, { classId, mainHand = '', offHand = '', accentRamp }) {
  const cx = m.headCx;
  const handY = m.torsoY + m.armLen - 2;
  const rightHandX = cx + m.torsoHalfW + 1;
  const leftHandX = cx - m.torsoHalfW - 1;
  const steel = makeRamp('#cbd5e1');
  const gold = makeRamp('#eab308');
  const wood = makeRamp('#7c4a26');

  const wId = String(mainHand || '').toLowerCase();
  const oId = String(offHand || '').toLowerCase();

  /* --- 1. 主手武器（右側手持） --- */
  if (wId === 'greataxe') {
    // 雙手巨斧：長柄＋巨大雙刃鋼斧頭
    fg.line(rightHandX + 1, handY + 10, rightHandX + 4, Math.max(4, handY - 22), wood.base, 2);
    const axX = rightHandX + 4;
    const axY = Math.max(8, handY - 19);
    fg.shadedRect(axX - 5, axY - 3, 11, 9, steel);
    fg.line(axX - 6, axY - 4, axX - 6, axY + 6, '#ffffff', 1);
    fg.line(axX + 6, axY - 4, axX + 6, axY + 6, steel.hi, 1);
    fg.rect(axX - 1, axY - 1, 3, 5, gold.base);
  } else if (wId === 'greatsword') {
    // 雙手巨劍：修長寬闊巨刃＋金色護手
    fg.line(rightHandX, handY + 5, rightHandX + 2, handY - 2, wood.dk, 2);
    fg.rect(rightHandX - 2, handY - 3, 8, 2, gold.hi);
    fg.shadedRect(rightHandX, Math.max(3, handY - 24), 4, 21, steel);
    fg.line(rightHandX + 1, Math.max(4, handY - 23), rightHandX + 1, handY - 4, '#ffffff', 1);
    fg.px(rightHandX + 1, Math.max(2, handY - 25), '#ffffff');
  } else if (wId === 'maul') {
    // 雙手巨槌
    fg.line(rightHandX + 1, handY + 9, rightHandX + 3, Math.max(6, handY - 19), wood.base, 2);
    fg.shadedRect(rightHandX - 3, Math.max(4, handY - 22), 11, 7, makeRamp('#64748b'));
    fg.rect(rightHandX - 2, Math.max(5, handY - 21), 9, 1, '#e2e8f0');
  } else if (['glaive', 'spear', 'trident', 'javelin'].includes(wId)) {
    // 長柄刀／長矛／三叉戟／標槍
    const topY = Math.max(3, handY - 25);
    fg.line(rightHandX + 2, handY + 12, rightHandX + 2, topY + 6, wood.base, 2);
    if (wId === 'trident') {
      fg.rect(rightHandX - 1, topY + 4, 8, 2, steel.base);
      fg.line(rightHandX - 1, topY, rightHandX - 1, topY + 4, '#ffffff', 1);
      fg.line(rightHandX + 2, topY - 1, rightHandX + 2, topY + 5, '#ffffff', 2);
      fg.line(rightHandX + 6, topY, rightHandX + 6, topY + 4, steel.hi, 1);
    } else if (wId === 'glaive') {
      fg.shadedRect(rightHandX + 1, topY, 4, 10, steel);
      fg.px(rightHandX + 4, topY + 1, '#ffffff');
      fg.rect(rightHandX, topY + 10, 4, 2, accentRamp.hi);
    } else {
      fg.shadedRect(rightHandX + 1, topY, 3, 7, steel);
      fg.px(rightHandX + 2, topY - 1, '#ffffff');
    }
  } else if (['longbow', 'shortbow'].includes(wId)) {
    // 長弓／短弓（立於右手側，拉弦待發）
    const bowH = wId === 'longbow' ? 14 : 10;
    const bx = rightHandX + 3;
    fg.line(bx - 1, handY - bowH, bx + 3, handY - Math.round(bowH * 0.5), wood.base, 2);
    fg.line(bx + 3, handY - Math.round(bowH * 0.5), bx + 3, handY + Math.round(bowH * 0.5), wood.hi, 2);
    fg.line(bx + 3, handY + Math.round(bowH * 0.5), bx - 1, handY + bowH, wood.sh, 2);
    // 弓弦
    fg.line(bx - 1, handY - bowH + 1, bx - 1, handY + bowH - 1, '#e2e8f0', 1);
    // 搭弦羽箭
    fg.line(bx - 3, handY, bx + 6, handY, '#fde047', 1);
    fg.px(bx + 6, handY, '#ffffff');
  } else if (['light_crossbow', 'hand_crossbow'].includes(wId)) {
    // 輕弩／手弩
    fg.shadedRect(rightHandX - 1, handY - 2, 9, 3, wood);
    fg.line(rightHandX + 4, handY - 7, rightHandX + 6, handY + 5, steel.base, 2);
    fg.line(rightHandX + 1, handY - 1, rightHandX + 8, handY - 1, '#ffffff', 1);
  } else if (['arcane_staff', 'quarterstaff'].includes(wId)) {
    // 法杖／木杖（施法職業頂端發光寶石！）
    const topY = Math.max(5, handY - 22);
    fg.line(rightHandX + 2, handY + 11, rightHandX + 2, topY + 4, wood.base, 2);
    fg.px(rightHandX + 2, topY + 5, wood.hi);
    if (wId === 'arcane_staff' || ['wizard', 'sorcerer', 'warlock', 'druid', 'cleric'].includes(classId)) {
      const orbColor = CLASS_AURA_HEX[classId] || '#38bdf8';
      fg.rect(rightHandX, topY + 2, 5, 2, gold.base);
      fg.ellipse(rightHandX + 2, topY, 2.6, 2.6, orbColor);
      fg.px(rightHandX + 1, topY - 1, '#ffffff');
    } else {
      // 武僧純粹包鐵木杖
      fg.rect(rightHandX + 1, topY + 3, 3, 2, steel.hi);
      fg.rect(rightHandX + 1, handY + 10, 3, 2, steel.sh);
    }
  } else if (['battleaxe', 'handaxe'].includes(wId)) {
    // 單手戰斧／手斧
    fg.line(rightHandX + 1, handY + 4, rightHandX + 2, handY - 12, wood.base, 2);
    fg.shadedRect(rightHandX + 2, handY - 13, 6, 7, steel);
    fg.line(rightHandX + 8, handY - 13, rightHandX + 8, handY - 7, '#ffffff', 1);
  } else if (['warhammer', 'mace', 'light_hammer', 'club'].includes(wId)) {
    // 戰錘／硬頭錘／木棒
    fg.line(rightHandX + 1, handY + 4, rightHandX + 2, handY - 11, wood.base, 2);
    if (wId === 'mace') {
      fg.ellipse(rightHandX + 2, handY - 12, 3.2, 3.2, null, wId === 'mace' && classId === 'cleric' ? gold : steel);
      fg.px(rightHandX + 2, handY - 16, '#ffffff');
    } else {
      fg.shadedRect(rightHandX - 1, handY - 14, 7, 5, wId === 'club' ? wood : steel);
    }
  } else if (['dagger', 'sickle', 'dart'].includes(wId)) {
    // 匕首／鐮刀
    fg.rect(rightHandX, handY - 2, 4, 2, gold.base);
    fg.shadedRect(rightHandX + 1, handY - 10, 2, 8, steel);
    fg.px(rightHandX + 1, handY - 11, '#ffffff');
  } else if (['longsword', 'shortsword', 'rapier', 'scimitar'].includes(wId)) {
    // 長劍／短劍／細劍／彎刀
    const bladeLen = wId === 'shortsword' ? 12 : 16;
    fg.rect(rightHandX - 1, handY - 2, 6, 2, gold.hi);
    if (wId === 'rapier') {
      fg.ellipse(rightHandX + 2, handY - 1, 2.2, 2.2, gold.hi);
      fg.line(rightHandX + 2, handY - 3, rightHandX + 3, handY - bladeLen - 2, '#f8fafc', 1);
    } else if (wId === 'scimitar') {
      fg.line(rightHandX + 1, handY - 3, rightHandX + 3, handY - 10, steel.base, 2);
      fg.line(rightHandX + 3, handY - 10, rightHandX + 1, handY - bladeLen, '#ffffff', 2);
    } else {
      fg.shadedRect(rightHandX + 1, handY - bladeLen - 2, 3, bladeLen, steel);
      fg.line(rightHandX + 1, handY - bladeLen - 1, rightHandX + 1, handY - 3, '#ffffff', 1);
    }
  }

  /* --- 2. 副手裝備（盾牌 / 雙持武器 / 魯特琴 / 武僧真氣） --- */
  if (oId === 'steel_shield' || oId === 'wooden_shield') {
    const sx = Math.max(2, leftHandX - 6);
    const sy = handY - 6;
    const shieldRamp = oId === 'wooden_shield' ? wood : (classId === 'paladin' ? makeRamp('#e2e8f0') : steel);
    fg.shadedRect(sx, sy, 9, 12, shieldRamp);
    fg.shadedRect(sx + 1, sy + 12, 7, 2, shieldRamp, { topHi: false });
    fg.rect(sx + 3, sy + 14, 3, 1, shieldRamp.dk);
    // 盾牌徽章
    if (classId === 'paladin' || classId === 'cleric') {
      fg.rect(sx + 4, sy + 2, 1, 8, gold.hi);
      fg.rect(sx + 2, sy + 5, 5, 2, gold.hi);
    } else {
      fg.rect(sx + 2, sy + 3, 5, 5, accentRamp.base);
      fg.px(sx + 4, sy + 5, gold.hi);
    }
  } else if (oId && oId !== '') {
    // 雙持副手輕武器（匕首／短劍／彎刀／手斧）
    const lx = Math.max(3, leftHandX - 3);
    fg.rect(lx - 1, handY - 2, 5, 2, gold.base);
    fg.shadedRect(lx, handY - 11, 2, 9, steel);
    fg.px(lx, handY - 12, '#ffffff');
  } else if (classId === 'bard') {
    // 吟遊詩人空副手自動抱持復古木質魯特琴！
    const lx = Math.max(3, leftHandX - 5);
    const ly = handY - 1;
    fg.ellipse(lx + 2, ly + 2, 4.2, 4.8, null, makeRamp('#b45309'));
    fg.ellipse(lx + 2, ly + 2, 1.4, 1.4, '#29150b');
    fg.line(lx + 2, ly - 3, lx + 5, ly - 10, '#78350f', 2);
    fg.px(lx + 5, ly - 11, '#facc15');
  } else if (classId === 'monk' && !oId) {
    // 武僧拳套真氣發光粒子
    fg.px(leftHandX - 2, handY - 1, '#38bdf8');
    fg.px(leftHandX - 3, handY + 1, '#fef08a');
    fg.px(leftHandX - 1, handY + 2, '#ffffff');
    if (!wId || wId === 'club') {
      fg.px(rightHandX + 3, handY - 1, '#38bdf8');
      fg.px(rightHandX + 4, handY + 1, '#fef08a');
    }
  }
}

function blitSurface(ctx, surface) {
  for (let y = 0; y < surface.h; y++) {
    const row = surface.grid[y];
    for (let x = 0; x < surface.w; x++) {
      const color = row[x];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

/* =====================================================================
   五、快取合成、OffscreenCanvas 輸出與外部 PNG 優先覆寫接口
   ===================================================================== */
const renderedPortraitCache = new Map();
const externalPortraitCache = new Map();
const externalPortraitProbe = new Map();

function getPortraitBaseUrl() {
  const base = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || './';
  const normalized = base.endsWith('/') ? base : `${base}/`;
  return `${normalized}portraits/`;
}

function probeExternalPortraitFile(overrideKey) {
  if (!overrideKey || typeof window === 'undefined' || typeof Image === 'undefined') return;
  if (externalPortraitProbe.has(overrideKey)) return;
  externalPortraitProbe.set(overrideKey, 'pending');
  const url = `${getPortraitBaseUrl()}${encodeURIComponent(overrideKey)}.png`;
  const img = new Image();
  img.onload = () => {
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      externalPortraitProbe.set(overrideKey, 'loaded');
      externalPortraitCache.set(overrideKey, url);
      document.querySelectorAll(`img[data-portrait-override="${overrideKey}"]`).forEach(el => {
        el.src = url;
      });
    } else {
      externalPortraitProbe.set(overrideKey, 'missing');
    }
  };
  img.onerror = () => {
    externalPortraitProbe.set(overrideKey, 'missing');
  };
  img.src = url;
}

function createCanvas48x64() {
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = PORTRAIT_WIDTH;
    canvas.height = PORTRAIT_HEIGHT;
    return canvas;
  }
  return null;
}

/** 產生 48×64 像素立繪 PNG DataURL（內建完整快取） */
export function renderLayeredPortraitDataUrl({
  raceId = 'human_variant',
  classId = 'fighter',
  dragonAncestryId = null,
  portraitConfig = null,
  mainHand = '',
  offHand = '',
  armorId = ''
} = {}) {
  const safeClass = String(classId || 'fighter').toLowerCase().replace(/^custom_/, '');
  const raceFamily = normalizeRaceFamily(raceId);
  const config = resolvePortraitConfig({ raceId, classId: safeClass, dragonAncestryId, portraitConfig });
  const cacheKey = JSON.stringify([
    raceFamily, safeClass,
    config.skinColor, config.hairStyle, config.hairColor,
    config.facialDetail, config.accentColor, config.showHeadgear ? 1 : 0,
    mainHand || '', offHand || '', armorId || ''
  ]);

  if (renderedPortraitCache.has(cacheKey)) {
    return renderedPortraitCache.get(cacheKey);
  }

  const canvas = createCanvas48x64();
  if (!canvas) return '';
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, PORTRAIT_WIDTH, PORTRAIT_HEIGHT);

  const m = getRaceMetrics(raceFamily);
  const skinRamp = makeRamp(config.skinColor);
  const hairRamp = makeRamp(config.hairColor);
  const accentRamp = makeRamp(config.accentColor);

  // 圖層 1：職業氛圍背景與腳底石板底座
  drawLayer1Background(ctx, safeClass, config.accentColor);

  // 前景紙娃娃緩衝區（圖層 2–6 疊加後統一施加 1px 銳利像素外框線）
  const fg = new PixelSurface(PORTRAIT_WIDTH, PORTRAIT_HEIGHT);
  drawLayer2BackAccessories(fg, m, { raceFamily, classId: safeClass, config, skinRamp, accentRamp });
  drawLayer3RaceBodyAndHead(fg, m, { raceFamily, config, skinRamp });
  drawLayer4ClassOutfit(fg, m, { classId: safeClass, accentRamp, skinRamp });
  drawLayer5HairBeardHeadgear(fg, m, { raceFamily, classId: safeClass, config, hairRamp, accentRamp, skinRamp });
  drawLayer6Equipment(fg, m, { classId: safeClass, mainHand, offHand, accentRamp });

  fg.applyOutline('#0b0e19');
  blitSurface(ctx, fg);

  const dataUrl = canvas.toDataURL('image/png');
  // 防止長時間編輯爆記憶體，保留最新 256 張快取
  if (renderedPortraitCache.size > 256) {
    const firstKey = renderedPortraitCache.keys().next().value;
    renderedPortraitCache.delete(firstKey);
  }
  renderedPortraitCache.set(cacheKey, dataUrl);
  return dataUrl;
}

/**
 * 取得角色立繪 URL（優先檢查 public/portraits/{id}.png，否則即時使用 48×64 分層像素立繪引擎）
 */
export function getLayeredPortraitUrl(opts = {}) {
  const overrideKey = String(opts.overrideId || opts.sourceHeroId || opts.classId || 'fighter')
    .replace(/::slot-\d+$/, '');
  if (externalPortraitCache.has(overrideKey)) {
    return externalPortraitCache.get(overrideKey);
  }
  probeExternalPortraitFile(overrideKey);
  return renderLayeredPortraitDataUrl(opts);
}

/** 產出 48×64 像素立繪 <img> HTML（預設帶 image-rendering: pixelated 與外部圖片自動覆寫標記） */
export function buildLayeredPortraitImgHtml(opts = {}, altText = '', extraClass = '') {
  const overrideKey = String(opts.overrideId || opts.sourceHeroId || opts.classId || 'fighter')
    .replace(/::slot-\d+$/, '');
  const url = getLayeredPortraitUrl({ ...opts, overrideId: overrideKey });
  const safeAlt = String(altText || overrideKey).replace(/"/g, '&quot;');
  return `<img src="${url}" data-portrait-override="${overrideKey}" alt="${safeAlt}" draggable="false" class="pixel-portrait-img ${extraClass}" />`;
}
