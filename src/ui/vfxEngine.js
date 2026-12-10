/**
 * 大地圖像素戰鬥特效引擎（src/ui/vfxEngine.js）
 *
 * 設計原則：
 * 1. 所有特效皆為「觸發即播放（Fire-and-forget）」，絕不阻塞 endTurn()、玩家輸入或敵軍 AI 回合。
 * 2. 獨立掛載於 `#battle-board-stage` 的 `pointer-events: none` 高幀率 Canvas 覆蓋層與跳字層，
 *    不受 `renderBoard()` DOM 重建影響，也不會干擾格子點擊或觸發視窗捲動。
 * 3. 每段演出控制在 350ms ~ 680ms 內，俐落爽快；無特效時自動停用 RAF 迴圈，零閒置耗電。
 */

const STORAGE_KEY = 'sdt_vfx_enabled';

let vfxEnabled = (() => {
  try {
    const saved = window.localStorage?.getItem(STORAGE_KEY);
    return saved === null ? true : saved === '1';
  } catch {
    return true;
  }
})();

/** 元素／傷害屬性像素粒子色盤 */
const ELEMENT_PALETTES = {
  fire: {
    core: '#fff7ed',
    bright: '#facc15',
    mid: '#fb923c',
    dark: '#ef4444',
    deep: '#991b1b',
    ring: '#fdba74'
  },
  cold: {
    core: '#ffffff',
    bright: '#e0f2fe',
    mid: '#7dd3fc',
    dark: '#38bdf8',
    deep: '#0369a1',
    ring: '#bae6fd'
  },
  lightning: {
    core: '#ffffff',
    bright: '#fef08a',
    mid: '#67e8f9',
    dark: '#22d3ee',
    deep: '#ca8a04',
    ring: '#fde047'
  },
  acid: {
    core: '#f7fee7',
    bright: '#bef264',
    mid: '#84cc16',
    dark: '#22c55e',
    deep: '#3f6212',
    ring: '#a3e635'
  },
  poison: {
    core: '#f0fdf4',
    bright: '#86efac',
    mid: '#4ade80',
    dark: '#a855f7',
    deep: '#166534',
    ring: '#4ade80'
  },
  thunder: {
    core: '#ffffff',
    bright: '#cffafe',
    mid: '#67e8f9',
    dark: '#38bdf8',
    deep: '#475569',
    ring: '#a5f3fc'
  },
  necrotic: {
    core: '#f5d0fe',
    bright: '#c084fc',
    mid: '#9333ea',
    dark: '#581c87',
    deep: '#1e1b4b',
    ring: '#d8b4fe'
  },
  radiant: {
    core: '#ffffff',
    bright: '#fef9c3',
    mid: '#fde047',
    dark: '#f59e0b',
    deep: '#b45309',
    ring: '#fde68a'
  },
  psychic: {
    core: '#fdf2f8',
    bright: '#f9a8d4',
    mid: '#ec4899',
    dark: '#c026d3',
    deep: '#701a75',
    ring: '#f472b6'
  },
  force: {
    core: '#ffffff',
    bright: '#e9d5ff',
    mid: '#c084fc',
    dark: '#818cf8',
    deep: '#312e81',
    ring: '#a5b4fc'
  },
  physical: {
    core: '#ffffff',
    bright: '#f8fafc',
    mid: '#cbd5e1',
    dark: '#94a3b8',
    deep: '#475569',
    ring: '#e2e8f0'
  }
};

export function resolveElementKey(dmgType = '', skillName = '') {
  const s = `${dmgType || ''} ${skillName || ''}`;
  if (/火|焰|炎|熔|燃|fire|flame|scorch|burn/i.test(s)) return 'fire';
  if (/冷|冰|寒|霜|凍|cold|frost|ice/i.test(s)) return 'cold';
  if (/閃電|電|lightning|shock|witch_bolt/i.test(s)) return 'lightning';
  if (/雷鳴|音波|粉碎|雷|thunder|shatter/i.test(s)) return 'thunder';
  if (/強酸|酸蝕|酸|acid/i.test(s)) return 'acid';
  if (/毒|poison|venom/i.test(s)) return 'poison';
  if (/暗蝕|死靈|暗影|腐|necrotic|chill_touch|hex|bane/i.test(s)) return 'necrotic';
  if (/光耀|聖|神聖|月華|太陽|radiant|smite|sacred|guiding|moonbeam/i.test(s)) return 'radiant';
  if (/心靈|精神|惡言|催眠|psychic|mockery|whisper/i.test(s)) return 'psychic';
  if (/力場|飛彈|魔能|force|missile|eldritch/i.test(s)) return 'force';
  return 'physical';
}

function getPalette(dmgType = '', skillName = '') {
  return ELEMENT_PALETTES[resolveElementKey(dmgType, skillName)] || ELEMENT_PALETTES.physical;
}

/* =====================================================================
   二、覆蓋層 DOM 管理與座標換算
   ===================================================================== */
let canvasEl = null;
let ctx = null;
let rafId = null;
let resizeObserver = null;
let activeEffects = [];
let shakeTimer = null;
const recentFloatMap = new Map(); // tileKey -> { count, lastTs }

function getStageElement() {
  if (typeof document === 'undefined') return null;
  return document.getElementById('battle-board-stage') || document.getElementById('battle-board');
}

function getBoardElement() {
  if (typeof document === 'undefined') return null;
  return document.getElementById('battle-board');
}

export function ensureVfxOverlay() {
  if (typeof document === 'undefined') return null;
  const stage = getStageElement();
  const board = getBoardElement();
  if (!stage || !board) return null;

  let canvas = document.getElementById('battle-vfx-canvas');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'battle-vfx-canvas';
    canvas.className = 'battle-vfx-canvas';
    stage.appendChild(canvas);
  }
  if (!document.getElementById('battle-vfx-text-layer')) {
    const textLayer = document.createElement('div');
    textLayer.id = 'battle-vfx-text-layer';
    textLayer.className = 'battle-vfx-text-layer';
    stage.appendChild(textLayer);
  }

  canvasEl = canvas;
  ctx = canvas.getContext('2d');
  syncCanvasSize();

  if (!resizeObserver && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => syncCanvasSize());
    resizeObserver.observe(board);
  }
  return canvas;
}

export function syncCanvasSize() {
  const board = getBoardElement();
  if (!canvasEl || !board) return;
  const w = Math.max(1, Math.round(board.offsetWidth || board.getBoundingClientRect().width));
  const h = Math.max(1, Math.round(board.offsetHeight || board.getBoundingClientRect().height));
  if (canvasEl.width !== w || canvasEl.height !== h) {
    canvasEl.width = w;
    canvasEl.height = h;
  }
}

/** 計算棋盤格 (x, y) 中心在 VFX Canvas 上的像素座標（完整相容 CSS transform: scale 縮放） */
export function getTileCenter(x, y) {
  const board = getBoardElement();
  const tile = typeof document !== 'undefined' ? document.getElementById(`tile-${x}-${y}`) : null;
  if (!board || !tile) return null;
  const bRect = board.getBoundingClientRect();
  const tRect = tile.getBoundingClientRect();
  if (bRect.width <= 0 || tRect.width <= 0) return null;
  const localW = board.offsetWidth || bRect.width;
  const localH = board.offsetHeight || bRect.height;
  const scaleX = bRect.width / localW || 1;
  const scaleY = bRect.height / localH || 1;
  return {
    cx: ((tRect.left - bRect.left) + tRect.width / 2) / scaleX,
    cy: ((tRect.top - bRect.top) + tRect.height / 2) / scaleY,
    size: Math.min(tRect.width / scaleX, tRect.height / scaleY)
  };
}

/* =====================================================================
   三、開關控制（✨ 特效開 / 關）
   ===================================================================== */
export function isVfxEnabled() {
  return vfxEnabled;
}

export function syncVfxToggleButton() {
  if (typeof document === 'undefined') return;
  const btn = document.getElementById('btn-vfx-toggle');
  if (!btn) return;
  const label = btn.querySelector('[data-vfx-label]');
  if (label) {
    label.textContent = vfxEnabled ? '特效開' : '特效關';
  }
  btn.classList.toggle('text-amber-300', vfxEnabled);
  btn.classList.toggle('border-amber-400/50', vfxEnabled);
  btn.classList.toggle('text-slate-400', !vfxEnabled);
  btn.classList.toggle('border-slate-700', !vfxEnabled);
}

export function toggleVfx() {
  vfxEnabled = !vfxEnabled;
  try {
    window.localStorage?.setItem(STORAGE_KEY, vfxEnabled ? '1' : '0');
  } catch {}
  if (!vfxEnabled) {
    clearActiveVfx();
  }
  syncVfxToggleButton();
  return vfxEnabled;
}

export function clearActiveVfx() {
  activeEffects = [];
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  if (ctx && canvasEl) {
    ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
  }
}

/* =====================================================================
   四、棋盤微震（Screen Shake，絕不觸發整個視窗捲動）與單位動畫輔助
   ===================================================================== */
export function triggerBoardShake(intensity = 'light') {
  if (!vfxEnabled || typeof document === 'undefined') return;
  const board = getBoardElement();
  if (!board) return;
  const cls = intensity === 'heavy' ? 'vfx-board-shake-heavy' : 'vfx-board-shake-light';
  board.classList.remove('vfx-board-shake-light', 'vfx-board-shake-heavy');
  void board.offsetWidth;
  board.classList.add(cls);
  clearTimeout(shakeTimer);
  shakeTimer = setTimeout(() => {
    board.classList.remove('vfx-board-shake-light', 'vfx-board-shake-heavy');
  }, intensity === 'heavy' ? 320 : 220);
}

/** 讓攻擊者棋子朝目標方向短暫突刺並回彈（Lunge Animation） */
export function triggerUnitLunge(fromX, fromY, toX, toY) {
  if (!vfxEnabled || typeof document === 'undefined') return;
  const fromTile = document.getElementById(`tile-${fromX}-${fromY}`);
  const fromPt = getTileCenter(fromX, fromY);
  const toPt = getTileCenter(toX, toY);
  if (!fromTile || !fromPt || !toPt) return;
  const token = fromTile.querySelector('.pixel-unit-token');
  if (!token) return;
  const dx = toPt.cx - fromPt.cx;
  const dy = toPt.cy - fromPt.cy;
  const len = Math.hypot(dx, dy) || 1;
  const dist = Math.min(14, Math.max(8, fromPt.size * 0.28));
  token.style.setProperty('--vfx-lunge-x', `${Math.round((dx / len) * dist)}px`);
  token.style.setProperty('--vfx-lunge-y', `${Math.round((dy / len) * dist)}px`);
  token.classList.remove('vfx-unit-lunge');
  void token.offsetWidth;
  token.classList.add('vfx-unit-lunge');
  setTimeout(() => token.classList.remove('vfx-unit-lunge'), 260);
}

/** 目標受擊閃紅（或暴擊閃白）與輕微抖動 */
export function triggerUnitHitFlash(x, y, isCrit = false) {
  if (!vfxEnabled || typeof document === 'undefined') return;
  const tile = document.getElementById(`tile-${x}-${y}`);
  if (!tile) return;
  const token = tile.querySelector('.pixel-unit-token');
  if (!token) return;
  const cls = isCrit ? 'vfx-unit-crit-flash' : 'vfx-unit-hit-flash';
  token.classList.remove('vfx-unit-hit-flash', 'vfx-unit-crit-flash');
  void token.offsetWidth;
  token.classList.add(cls);
  setTimeout(() => token.classList.remove(cls), isCrit ? 340 : 250);
}

/* =====================================================================
   五、主渲染迴圈（Pixel-Snapped High-FPS Canvas）
   ===================================================================== */
function px(v) {
  return Math.round(v / 2) * 2;
}

function drawPixelRect(c, x, y, w, h, color, alpha = 1) {
  c.save();
  c.globalAlpha = Math.max(0, Math.min(1, alpha));
  c.fillStyle = color;
  c.fillRect(px(x - w / 2), px(y - h / 2), Math.max(2, px(w)), Math.max(2, px(h)));
  c.restore();
}

function drawPixelRing(c, cx, cy, radius, color, thickness = 3, alpha = 1) {
  c.save();
  c.globalAlpha = Math.max(0, Math.min(1, alpha));
  c.fillStyle = color;
  const steps = Math.max(12, Math.round(radius * 1.4));
  const blk = Math.max(2, Math.round(thickness));
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const rx = px(cx + Math.cos(a) * radius);
    const ry = px(cy + Math.sin(a) * radius);
    c.fillRect(rx - Math.floor(blk / 2), ry - Math.floor(blk / 2), blk, blk);
  }
  c.restore();
}

function drawPixelPlus(c, x, y, size, color, alpha = 1) {
  c.save();
  c.globalAlpha = Math.max(0, Math.min(1, alpha));
  c.fillStyle = color;
  const s = Math.max(2, px(size));
  const arm = Math.max(2, Math.round(s / 3));
  const cx = px(x);
  const cy = px(y);
  c.fillRect(cx - Math.floor(arm / 2), cy - Math.floor(s / 2), arm, s);
  c.fillRect(cx - Math.floor(s / 2), cy - Math.floor(arm / 2), s, arm);
  c.restore();
}

function enqueueEffect(effect) {
  if (!vfxEnabled) return;
  if (!ensureVfxOverlay() || !ctx) return;
  syncCanvasSize();
  const now = performance.now();
  activeEffects.push({
    startTime: now + (effect.delay || 0),
    duration: Math.min(700, Math.max(200, effect.duration || 460)),
    ...effect
  });
  // 安全上限：避免極端連擊累積過多特效
  if (activeEffects.length > 60) {
    activeEffects = activeEffects.slice(-60);
  }
  if (rafId === null) {
    rafId = requestAnimationFrame(renderVfxFrame);
  }
}

function renderVfxFrame(now) {
  if (!ctx || !canvasEl || !vfxEnabled) {
    clearActiveVfx();
    return;
  }
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);

  const nextActive = [];
  for (const eff of activeEffects) {
    const elapsed = now - eff.startTime;
    if (elapsed < 0) {
      nextActive.push(eff);
      continue;
    }
    const t = Math.min(1, elapsed / eff.duration);
    if (typeof eff.draw === 'function') {
      try {
        eff.draw(ctx, t, elapsed);
      } catch {
        // 單一特效異常絕不影響主迴圈
      }
    }
    if (t < 1) {
      nextActive.push(eff);
    }
  }
  activeEffects = nextActive;

  if (activeEffects.length > 0) {
    rafId = requestAnimationFrame(renderVfxFrame);
  } else {
    rafId = null;
  }
}

/* =====================================================================
   六、各類型戰鬥像素特效 API（全 Fire-and-forget）
   ===================================================================== */

/** 1. 通用粒子爆炸（供 AoE、命中火花、暴擊共用） */
function spawnPixelBurst(cx, cy, palette, {
  count = 14,
  radius = 24,
  duration = 400,
  delay = 0,
  ring = false,
  pixelSize = 4,
  crosses = false
} = {}) {
  const particles = Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
    const speed = (0.45 + Math.random() * 0.75) * radius;
    const colors = [palette.core, palette.bright, palette.mid, palette.dark];
    return {
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: pixelSize + (i % 2 === 0 ? 2 : 0),
      color: colors[i % colors.length],
      spin: (Math.random() - 0.5) * 6
    };
  });

  enqueueEffect({
    delay,
    duration,
    draw(c, t) {
      const ease = 1 - Math.pow(1 - t, 2.2);
      const fade = t < 0.65 ? 1 : 1 - (t - 0.65) / 0.35;

      // 中心閃光塊
      if (t < 0.4) {
        const flashR = radius * 0.55 * (1 - t / 0.4);
        drawPixelRect(c, cx, cy, flashR * 1.4, flashR * 1.4, palette.core, (1 - t / 0.4) * 0.9);
      }

      // 擴散像素衝擊環
      if (ring) {
        drawPixelRing(c, cx, cy, radius * (0.25 + ease * 0.95), palette.ring, t < 0.5 ? 4 : 2, fade * 0.95);
        if (t < 0.7) {
          drawPixelRing(c, cx, cy, radius * (0.12 + ease * 0.6), palette.core, 2, (1 - t / 0.7) * 0.7);
        }
      }

      for (const p of particles) {
        const x = cx + p.vx * ease;
        const y = cy + p.vy * ease;
        const sz = Math.max(2, p.size * (1 - t * 0.45));
        if (crosses) {
          drawPixelPlus(c, x, y, sz * 1.8, p.color, fade);
        } else {
          drawPixelRect(c, x, y, sz, sz, p.color, fade);
        }
      }
    }
  });
}

/** 2. 範圍法術爆炸特效（投射火球 ➔ 全格粒子衝擊波 ＋ 棋盤微震；或錐形／直線波浪） */
export function playAoeSpellVfx({
  casterX,
  casterY,
  targetX,
  targetY,
  affectedTiles = [],
  dmgType = '火焰',
  aoeShape = 'radius3',
  skillName = ''
} = {}) {
  if (!vfxEnabled) return;
  const element = resolveElementKey(dmgType, skillName);
  const palette = ELEMENT_PALETTES[element] || ELEMENT_PALETTES.fire;
  const from = getTileCenter(casterX, casterY);
  const center = getTileCenter(targetX, targetY) || from;
  if (!center) return;

  const isDirectional = ['cone15', 'cone30', 'line30', 'line60', 'line100', 'cube15_self'].includes(aoeShape);
  const isThunder = element === 'thunder';
  const tileCoords = (affectedTiles.length > 0 ? affectedTiles : [{ x: targetX, y: targetY }])
    .map(pt => ({ ...pt, pos: getTileCenter(pt.x, pt.y) }))
    .filter(item => item.pos);

  if (isDirectional && from) {
    // 錐形／直線：依與施法者距離依序向外爆發（0ms ~ 150ms 級聯）
    const maxDist = Math.max(1, ...tileCoords.map(t => Math.hypot(t.pos.cx - from.cx, t.pos.cy - from.cy)));
    const isLine = String(aoeShape).startsWith('line');
    if (isLine && tileCoords.length > 0) {
      const farthest = tileCoords.reduce((a, b) =>
        Math.hypot(b.pos.cx - from.cx, b.pos.cy - from.cy) > Math.hypot(a.pos.cx - from.cx, a.pos.cy - from.cy) ? b : a
      );
      playProjectileVfx({
        fromX: casterX,
        fromY: casterY,
        toX: farthest.x,
        toY: farthest.y,
        dmgType,
        skillName,
        style: element === 'lightning' ? 'lightning' : 'beam'
      });
    }
    tileCoords.forEach((tile, idx) => {
      const distRatio = Math.hypot(tile.pos.cx - from.cx, tile.pos.cy - from.cy) / maxDist;
      const delay = Math.round(distRatio * 140);
      spawnPixelBurst(tile.pos.cx, tile.pos.cy, palette, {
        count: tileCoords.length > 14 ? 6 : 9,
        radius: tile.pos.size * 0.52,
        duration: 360,
        delay,
        ring: isThunder || idx % 3 === 0,
        pixelSize: 4
      });
    });
    triggerBoardShake(tileCoords.length >= 6 ? 'heavy' : 'light');
    return;
  }

  // 投射型 AoE（如火球術、冰風暴、粉碎音波）：先從施法者飛出火球／能量球至中心，再全格引爆
  const distPx = from ? Math.hypot(center.cx - from.cx, center.cy - from.cy) : 0;
  const flightDuration = from && distPx > 24 ? 210 : 0;

  if (flightDuration > 0) {
    enqueueEffect({
      duration: flightDuration,
      draw(c, t) {
        const arcLift = Math.sin(t * Math.PI) * Math.min(34, distPx * 0.14);
        const x = from.cx + (center.cx - from.cx) * t;
        const y = from.cy + (center.cy - from.cy) * t - arcLift;
        // 像素尾焰
        for (let i = 1; i <= 4; i++) {
          const bt = Math.max(0, t - i * 0.065);
          const blift = Math.sin(bt * Math.PI) * Math.min(34, distPx * 0.14);
          const bx = from.cx + (center.cx - from.cx) * bt + (Math.random() - 0.5) * 4;
          const by = from.cy + (center.cy - from.cy) * bt - blift + (Math.random() - 0.5) * 4;
          drawPixelRect(c, bx, by, 10 - i * 1.5, 10 - i * 1.5, i <= 2 ? palette.bright : palette.dark, 0.85 - i * 0.16);
        }
        // 核心火球
        drawPixelRect(c, x, y, 14, 14, palette.dark, 0.95);
        drawPixelRect(c, x, y, 10, 10, palette.mid, 1);
        drawPixelRect(c, x, y, 6, 6, palette.core, 1);
      }
    });
  }

  // 抵達中心後引爆：外圈大型衝擊波 ＋ 每個受影響格內炸開像素粒子
  const detonateDelay = Math.max(0, flightDuration - 20);
  const spreadRadius = Math.min(130, Math.max(center.size * 1.15, Math.sqrt(tileCoords.length) * center.size * 0.55));

  enqueueEffect({
    delay: detonateDelay,
    duration: 430,
    draw(c, t) {
      const ease = 1 - Math.pow(1 - t, 2.3);
      const fade = 1 - t;
      // 中心擴散衝擊波環
      drawPixelRing(c, center.cx, center.cy, spreadRadius * (0.2 + ease * 0.95), palette.bright, isThunder ? 5 : 4, fade);
      if (isThunder || element === 'fire' || element === 'radiant') {
        drawPixelRing(c, center.cx, center.cy, spreadRadius * (0.1 + ease * 0.65), palette.core, 3, fade * 0.85);
      }
      if (t < 0.35) {
        const coreSize = center.size * (1.2 - t * 2);
        drawPixelRect(c, center.cx, center.cy, coreSize, coreSize, palette.core, (1 - t / 0.35) * 0.85);
      }
    }
  });

  // 全受影響格內像素粒子炸開
  const perTileParticles = tileCoords.length > 20 ? 4 : tileCoords.length > 10 ? 6 : 8;
  tileCoords.forEach((tile) => {
    const dFromCenter = Math.hypot(tile.pos.cx - center.cx, tile.pos.cy - center.cy);
    const rippleDelay = detonateDelay + Math.min(110, Math.round(dFromCenter * 0.55));
    spawnPixelBurst(tile.pos.cx, tile.pos.cy, palette, {
      count: perTileParticles,
      radius: tile.pos.size * 0.52,
      duration: 370,
      delay: rippleDelay,
      ring: isThunder && dFromCenter < center.size * 1.4,
      pixelSize: 4
    });
  });

  setTimeout(() => {
    if (vfxEnabled) triggerBoardShake(tileCoords.length >= 7 ? 'heavy' : 'light');
  }, detonateDelay);
}

/** 3. 直線／投射型單體法術（光束、鋸齒閃電、追蹤飛彈、火球箭） */
export function playProjectileVfx({
  fromX,
  fromY,
  toX,
  toY,
  dmgType = '火焰',
  skillName = '',
  style = 'auto',
  volleyCount = 1,
  isCrit = false
} = {}) {
  if (!vfxEnabled) return;
  const from = getTileCenter(fromX, fromY);
  const to = getTileCenter(toX, toY);
  if (!from || !to) return;

  const element = resolveElementKey(dmgType, skillName);
  const palette = ELEMENT_PALETTES[element] || ELEMENT_PALETTES.force;

  let resolvedStyle = style;
  if (resolvedStyle === 'auto') {
    if (element === 'lightning' || /閃電|電擊|lightning|witch_bolt/i.test(skillName)) {
      resolvedStyle = 'lightning';
    } else if (/飛彈|missile/i.test(skillName)) {
      resolvedStyle = 'missile';
    } else if (/射線|光束|魔能爆|ray|beam|eldritch|disintegrate/i.test(skillName)) {
      resolvedStyle = 'beam';
    } else {
      resolvedStyle = 'bolt';
    }
  }

  if (resolvedStyle === 'lightning') {
    // 鋸齒像素閃電
    const segments = 9;
    const offsets = Array.from({ length: segments + 1 }, (_, i) =>
      i === 0 || i === segments ? 0 : (Math.random() - 0.5) * 26
    );
    const dx = to.cx - from.cx;
    const dy = to.cy - from.cy;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    enqueueEffect({
      duration: 380,
      draw(c, t) {
        const fade = t < 0.5 ? 1 : 1 - (t - 0.5) / 0.5;
        const jitter = t < 0.6 ? (Math.sin(t * 48) * 3) : 0;
        const pts = [];
        for (let i = 0; i <= segments; i++) {
          const ratio = i / segments;
          const off = offsets[i] + (i > 0 && i < segments ? jitter * (i % 2 ? 1 : -1) : 0);
          pts.push({
            x: from.cx + dx * ratio + nx * off,
            y: from.cy + dy * ratio + ny * off
          });
        }
        for (let i = 0; i < segments; i++) {
          const p0 = pts[i];
          const p1 = pts[i + 1];
          const steps = Math.max(4, Math.round(Math.hypot(p1.x - p0.x, p1.y - p0.y) / 4));
          for (let s = 0; s <= steps; s++) {
            const sr = s / steps;
            const bx = p0.x + (p1.x - p0.x) * sr;
            const by = p0.y + (p1.y - p0.y) * sr;
            drawPixelRect(c, bx, by, 6, 6, palette.dark, fade * 0.75);
            drawPixelRect(c, bx, by, 4, 4, palette.bright, fade);
            drawPixelRect(c, bx, by, 2, 2, palette.core, fade);
          }
        }
      }
    });
    spawnPixelBurst(to.cx, to.cy, palette, { count: isCrit ? 18 : 12, radius: to.size * 0.65, duration: 380, delay: 70, ring: true });
    if (isCrit) playCritBurstVfx(toX, toY);
    else triggerUnitHitFlash(toX, toY, false);
    return;
  }

  if (resolvedStyle === 'beam') {
    // 像素能量光束
    enqueueEffect({
      duration: 390,
      draw(c, t) {
        const progress = Math.min(1, t / 0.35);
        const fade = t < 0.55 ? 1 : 1 - (t - 0.55) / 0.45;
        const endX = from.cx + (to.cx - from.cx) * progress;
        const endY = from.cy + (to.cy - from.cy) * progress;
        const steps = Math.max(8, Math.round(Math.hypot(endX - from.cx, endY - from.cy) / 5));
        for (let i = 0; i <= steps; i++) {
          const r = i / steps;
          const x = from.cx + (endX - from.cx) * r;
          const y = from.cy + (endY - from.cy) * r;
          const pulse = Math.sin(r * 14 - t * 22) * 2;
          drawPixelRect(c, x, y, 8 + pulse, 8 + pulse, palette.mid, fade * 0.65);
          drawPixelRect(c, x, y, 4, 4, palette.core, fade);
        }
      }
    });
    spawnPixelBurst(to.cx, to.cy, palette, { count: isCrit ? 16 : 10, radius: to.size * 0.58, duration: 360, delay: 110, ring: true });
    if (isCrit) playCritBurstVfx(toX, toY);
    else triggerUnitHitFlash(toX, toY, false);
    return;
  }

  // 追蹤飛彈（支援多枚弧線齊射）或單體能量箭
  const count = resolvedStyle === 'missile' ? Math.max(1, Math.min(5, volleyCount)) : 1;
  const dx = to.cx - from.cx;
  const dy = to.cy - from.cy;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  for (let m = 0; m < count; m++) {
    const curveDir = count === 1 ? 0 : (m % 2 === 0 ? 1 : -1) * (18 + Math.floor(m / 2) * 14);
    const delay = m * 65;
    const flightMs = 240;

    enqueueEffect({
      delay,
      duration: flightMs,
      draw(c, t) {
        const bend = Math.sin(t * Math.PI) * curveDir;
        const x = from.cx + dx * t + nx * bend;
        const y = from.cy + dy * t + ny * bend;
        for (let k = 1; k <= 4; k++) {
          const bt = Math.max(0, t - k * 0.08);
          const bbend = Math.sin(bt * Math.PI) * curveDir;
          const bx = from.cx + dx * bt + nx * bbend;
          const by = from.cy + dy * bt + ny * bbend;
          drawPixelRect(c, bx, by, 8 - k * 1.2, 8 - k * 1.2, k <= 2 ? palette.bright : palette.mid, 0.85 - k * 0.17);
        }
        drawPixelRect(c, x, y, 10, 10, palette.dark, 0.95);
        drawPixelRect(c, x, y, 6, 6, palette.core, 1);
      }
    });

    spawnPixelBurst(to.cx, to.cy, palette, {
      count: resolvedStyle === 'missile' ? 8 : (isCrit ? 16 : 11),
      radius: to.size * (resolvedStyle === 'missile' ? 0.45 : 0.56),
      duration: 330,
      delay: delay + flightMs - 20,
      ring: m === 0 && (isCrit || resolvedStyle !== 'missile')
    });
  }
  setTimeout(() => {
    if (!vfxEnabled) return;
    if (isCrit) playCritBurstVfx(toX, toY);
    else triggerUnitHitFlash(toX, toY, false);
  }, 210);
}

/** 4. 近戰武器攻擊（突刺回彈 ＋ 白銀像素斬擊刀光／鈍擊震波 ＋ 自然 20 暴擊爆發） */
export function playMeleeAttackVfx({
  attackerX,
  attackerY,
  targetX,
  targetY,
  dmgType = '揮砍',
  isCrit = false,
  isHit = true
} = {}) {
  if (!vfxEnabled) return;
  const from = getTileCenter(attackerX, attackerY);
  const to = getTileCenter(targetX, targetY);
  if (!to) return;

  if (from) {
    triggerUnitLunge(attackerX, attackerY, targetX, targetY);
  }

  const isBlunt = /鈍擊|重錘|拳|猛擊|衝撞/i.test(dmgType || '');
  const isElem = resolveElementKey(dmgType) !== 'physical';
  const palette = isElem ? getPalette(dmgType) : ELEMENT_PALETTES.physical;
  const angle = from ? Math.atan2(to.cy - from.cy, to.cx - from.cx) : 0;

  if (isBlunt) {
    // 鈍擊像素震波
    enqueueEffect({
      delay: 75,
      duration: 350,
      draw(c, t) {
        const ease = 1 - Math.pow(1 - t, 2.2);
        const fade = 1 - t;
        const maxR = to.size * (isCrit ? 0.82 : 0.62);
        drawPixelRing(c, to.cx, to.cy, maxR * (0.2 + ease * 0.85), isCrit ? '#facc15' : palette.core, isCrit ? 4 : 3, fade);
        drawPixelRing(c, to.cx, to.cy, maxR * (0.1 + ease * 0.55), palette.mid, 2, fade * 0.85);
      }
    });
  } else {
    // 白色／銀色像素斬擊刀光弧線
    enqueueEffect({
      delay: 65,
      duration: 340,
      draw(c, t) {
        const sweep = Math.min(1, t / 0.55);
        const fade = t < 0.45 ? 1 : 1 - (t - 0.45) / 0.55;
        const r = to.size * (isCrit ? 0.56 : 0.44);
        const startA = angle - 1.35;
        const endA = startA + 2.7 * sweep;
        const steps = 16;
        for (let i = 0; i <= steps; i++) {
          const ratio = i / steps;
          const a = startA + (endA - startA) * ratio;
          const sx = to.cx + Math.cos(a) * r;
          const sy = to.cy + Math.sin(a) * r;
          const thickness = (1 - Math.abs(ratio - 0.72)) * (isCrit ? 8 : 6);
          drawPixelRect(c, sx, sy, thickness + 2, thickness + 2, isCrit ? '#facc15' : palette.dark, fade * 0.7);
          drawPixelRect(c, sx, sy, thickness, thickness, isCrit ? '#fef9c3' : '#ffffff', fade);
        }
        // 斜向交叉一閃
        if (isCrit && t > 0.15) {
          const sx1 = to.cx - r * 0.7;
          const sy1 = to.cy - r * 0.7;
          const sx2 = to.cx + r * 0.7;
          const sy2 = to.cy + r * 0.7;
          for (let i = 0; i <= 10; i++) {
            const p = i / 10;
            drawPixelRect(c, sx1 + (sx2 - sx1) * p, sy1 + (sy2 - sy1) * p, 4, 4, '#ffffff', fade);
          }
        }
      }
    });
  }

  if (isHit) {
    spawnPixelBurst(to.cx, to.cy, isCrit ? ELEMENT_PALETTES.radiant : palette, {
      count: isCrit ? 16 : 8,
      radius: to.size * (isCrit ? 0.72 : 0.46),
      duration: 350,
      delay: 85,
      pixelSize: 4,
      crosses: isCrit
    });
    setTimeout(() => {
      if (!vfxEnabled) return;
      if (isCrit) {
        playCritBurstVfx(targetX, targetY);
      } else {
        triggerUnitHitFlash(targetX, targetY, false);
        triggerBoardShake('light');
      }
    }, 85);
  }
}

/** 5. 遠程弓箭與投擲武器（像素箭矢或旋轉投擲武器軌跡 ＋ 受擊閃紅抖動） */
export function playRangedWeaponVfx({
  attackerX,
  attackerY,
  targetX,
  targetY,
  isThrown = false,
  weaponName = '',
  isCrit = false,
  isHit = true
} = {}) {
  if (!vfxEnabled) return;
  const from = getTileCenter(attackerX, attackerY);
  const to = getTileCenter(targetX, targetY);
  if (!from || !to) return;

  const dx = to.cx - from.cx;
  const dy = to.cy - from.cy;
  const dist = Math.hypot(dx, dy) || 1;
  const angle = Math.atan2(dy, dx);
  const flightMs = Math.min(280, Math.max(170, Math.round(dist * 0.75)));
  const isSpinWeapon = isThrown || /匕首|手斧|投擲|短矛|標槍|輕錘|dagger|handaxe|javelin|spear|thrown/i.test(weaponName);

  enqueueEffect({
    duration: flightMs,
    draw(c, t) {
      const arc = Math.sin(t * Math.PI) * Math.min(24, dist * (isSpinWeapon ? 0.14 : 0.06));
      const x = from.cx + dx * t;
      const y = from.cy + dy * t - arc;

      // 輕微飛行殘影
      for (let i = 1; i <= 3; i++) {
        const bt = Math.max(0, t - i * 0.08);
        const barc = Math.sin(bt * Math.PI) * Math.min(24, dist * (isSpinWeapon ? 0.14 : 0.06));
        drawPixelRect(c, from.cx + dx * bt, from.cy + dy * bt - barc, 4, 4, '#e2e8f0', 0.55 - i * 0.15);
      }

      c.save();
      c.translate(px(x), px(y));
      if (isSpinWeapon) {
        // 旋轉投擲武器（匕首／手斧／標槍像素剪影）
        c.rotate(angle + t * Math.PI * 5.5);
        c.fillStyle = '#92400e';
        c.fillRect(-6, -2, 8, 4);
        c.fillStyle = '#e2e8f0';
        c.fillRect(0, -4, 6, 8);
        c.fillStyle = '#ffffff';
        c.fillRect(2, -4, 4, 4);
      } else {
        // 像素箭矢（羽尾、木桿、銀箭頭）
        c.rotate(angle);
        c.fillStyle = '#f8fafc';
        c.fillRect(-10, -4, 4, 2);
        c.fillRect(-10, 2, 4, 2);
        c.fillStyle = '#b45309';
        c.fillRect(-8, -1, 14, 2);
        c.fillStyle = '#ffffff';
        c.fillRect(6, -3, 4, 6);
        c.fillRect(10, -1, 2, 2);
      }
      c.restore();
    }
  });

  if (isHit) {
    spawnPixelBurst(to.cx, to.cy, isCrit ? ELEMENT_PALETTES.radiant : ELEMENT_PALETTES.physical, {
      count: isCrit ? 14 : 7,
      radius: to.size * (isCrit ? 0.65 : 0.42),
      duration: 300,
      delay: flightMs - 15,
      pixelSize: 4,
      crosses: isCrit
    });
    setTimeout(() => {
      if (!vfxEnabled) return;
      if (isCrit) {
        playCritBurstVfx(targetX, targetY);
      } else {
        triggerUnitHitFlash(targetX, targetY, false);
      }
    }, flightMs - 15);
  }
}

/** 6. 自然 20 暴擊專屬特效（打擊感閃白、金色十字爆裂粒子、強震動與金色 CRIT! 標誌） */
export function playCritBurstVfx(x, y) {
  if (!vfxEnabled) return;
  const pt = getTileCenter(x, y);
  if (!pt) return;

  triggerUnitHitFlash(x, y, true);
  triggerBoardShake('heavy');

  // 金色十字爆裂與閃白
  enqueueEffect({
    duration: 460,
    draw(c, t) {
      const fade = 1 - t;
      const ease = 1 - Math.pow(1 - t, 2.4);
      if (t < 0.25) {
        const s = pt.size * (1.25 - t * 2);
        drawPixelRect(c, pt.cx, pt.cy, s, s, '#ffffff', (1 - t / 0.25) * 0.85);
      }
      // 十字星芒
      const arm = pt.size * (0.45 + ease * 0.9);
      drawPixelRect(c, pt.cx, pt.cy, arm * 2, 4, '#facc15', fade);
      drawPixelRect(c, pt.cx, pt.cy, 4, arm * 2, '#facc15', fade);
      drawPixelRect(c, pt.cx, pt.cy, arm * 1.4, 2, '#ffffff', fade);
      drawPixelRect(c, pt.cx, pt.cy, 2, arm * 1.4, '#ffffff', fade);
      drawPixelRing(c, pt.cx, pt.cy, pt.size * (0.3 + ease * 0.78), '#fde047', 4, fade * 0.9);
    }
  });
  spawnPixelBurst(pt.cx, pt.cy, ELEMENT_PALETTES.radiant, {
    count: 14,
    radius: pt.size * 0.82,
    duration: 460,
    pixelSize: 4,
    crosses: true
  });
}

/** 7. 治療特效（綠色像素十字與暖光粒子向上飄升） */
export function playHealVfx(x, y) {
  if (!vfxEnabled) return;
  const pt = getTileCenter(x, y);
  if (!pt) return;

  const particles = Array.from({ length: 10 }, (_, i) => ({
    ox: (Math.random() - 0.5) * pt.size * 0.85,
    oy: (Math.random() - 0.3) * pt.size * 0.4,
    rise: pt.size * (0.65 + Math.random() * 0.55),
    isCross: i % 2 === 0,
    color: i % 3 === 0 ? '#fef08a' : i % 2 === 0 ? '#4ade80' : '#86efac',
    size: i % 2 === 0 ? 8 : 4,
    phase: i * 0.04
  }));

  enqueueEffect({
    duration: 540,
    draw(c, t) {
      const ringFade = t < 0.6 ? 1 - t / 0.6 : 0;
      if (ringFade > 0) {
        drawPixelRing(c, pt.cx, pt.cy + pt.size * 0.12, pt.size * (0.28 + t * 0.45), '#4ade80', 3, ringFade * 0.85);
      }
      for (const p of particles) {
        const lt = Math.max(0, Math.min(1, (t - p.phase) / (1 - p.phase)));
        if (lt <= 0) continue;
        const alpha = lt < 0.2 ? lt / 0.2 : lt > 0.7 ? (1 - lt) / 0.3 : 1;
        const yPos = pt.cy + p.oy - p.rise * lt;
        const xPos = pt.cx + p.ox;
        if (p.isCross) {
          drawPixelPlus(c, xPos, yPos, p.size, p.color, alpha);
        } else {
          drawPixelRect(c, xPos, yPos, p.size, p.size, p.color, alpha);
        }
      }
    }
  });
}

/** 8. 增益 Buff 特效（金色或赤紅上升像素光點與光環） */
export function playBuffVfx(x, y, tone = 'gold') {
  if (!vfxEnabled) return;
  const pt = getTileCenter(x, y);
  if (!pt) return;

  const isCrimson = tone === 'crimson' || /狂暴|rage|frenzy/i.test(String(tone));
  const colors = isCrimson
    ? ['#ffffff', '#fca5a5', '#ef4444', '#f97316']
    : ['#ffffff', '#fef08a', '#facc15', '#f59e0b'];

  const motes = Array.from({ length: 12 }, (_, i) => ({
    ox: (Math.random() - 0.5) * pt.size * 0.82,
    oy: pt.size * (0.28 - Math.random() * 0.35),
    rise: pt.size * (0.75 + Math.random() * 0.5),
    size: i % 3 === 0 ? 6 : 4,
    color: colors[i % colors.length],
    delay: (i % 4) * 0.06
  }));

  enqueueEffect({
    duration: 520,
    draw(c, t) {
      const ringAlpha = t < 0.7 ? (1 - t / 0.7) : 0;
      if (ringAlpha > 0) {
        const yOff = pt.size * (0.28 - t * 0.55);
        drawPixelRing(c, pt.cx, pt.cy + yOff, pt.size * 0.42, colors[2], 3, ringAlpha * 0.9);
      }
      for (const m of motes) {
        const lt = Math.max(0, Math.min(1, (t - m.delay) / (1 - m.delay)));
        if (lt <= 0) continue;
        const alpha = lt > 0.65 ? (1 - lt) / 0.35 : 1;
        drawPixelRect(c, pt.cx + m.ox, pt.cy + m.oy - m.rise * lt, m.size, m.size, m.color, alpha);
      }
    }
  });
}

/** 9. 減益／控制 Debuff 特效（紫色氣泡或鎖鏈像素閃光） */
export function playDebuffVfx(x, y, kind = 'control') {
  if (!vfxEnabled) return;
  const pt = getTileCenter(x, y);
  if (!pt) return;

  const isPoison = kind === 'poison' || /毒|酸|poison|acid|stink/i.test(String(kind));
  const colors = isPoison
    ? ['#86efac', '#4ade80', '#a855f7', '#22c55e']
    : ['#f5d0fe', '#c084fc', '#a855f7', '#6b21a8'];

  const nodes = Array.from({ length: 10 }, (_, i) => ({
    angle: (i / 10) * Math.PI * 2,
    ox: (Math.random() - 0.5) * pt.size * 0.75,
    oy: (Math.random() - 0.5) * pt.size * 0.6,
    color: colors[i % colors.length],
    size: 4 + (i % 2) * 2
  }));

  enqueueEffect({
    duration: 500,
    draw(c, t) {
      const fade = t < 0.65 ? 1 : 1 - (t - 0.65) / 0.35;
      if (isPoison) {
        // 上升毒氣泡
        for (const n of nodes) {
          const y = pt.cy + n.oy - t * pt.size * 0.55;
          const x = pt.cx + n.ox + Math.sin(t * 10 + n.angle) * 3;
          drawPixelRing(c, x, y, n.size * 0.75, n.color, 2, fade);
        }
      } else {
        // 收束鎖鏈／咒印像素閃光
        const r = pt.size * (0.62 - Math.min(0.28, t * 0.42));
        drawPixelRing(c, pt.cx, pt.cy, r, colors[1], 3, fade);
        // X 形像素鎖鏈交錯
        const span = pt.size * 0.42 * Math.min(1, t * 2.2);
        for (let i = -3; i <= 3; i++) {
          const off = (i / 3) * span;
          const blink = ((Math.floor(t * 12) + Math.abs(i)) % 2 === 0) ? colors[0] : colors[2];
          drawPixelRect(c, pt.cx + off, pt.cy + off, 4, 4, blink, fade);
          drawPixelRect(c, pt.cx + off, pt.cy - off, 4, 4, blink, fade);
        }
      }
    }
  });
}

/* =====================================================================
   七、浮動像素戰鬥數值（Floating Combat Text，不受 renderBoard 重建影響）
   ===================================================================== */
/**
 * 在目標棋子上方彈出清晰像素戰鬥跳字。
 * variants: 'damage' | 'crit' | 'resist' | 'immune' | 'heal' | 'miss' | 'status'
 */
export function spawnPixelFloatingText(x, y, text, { variant = 'status', colorClass = '' } = {}) {
  if (typeof document === 'undefined') return;
  ensureVfxOverlay();
  const layer = document.getElementById('battle-vfx-text-layer');
  const pt = getTileCenter(x, y);

  // 若尚未取得棋盤座標，退回附加至目標格子
  const fallbackTile = !layer || !pt ? document.getElementById(`tile-${x}-${y}`) : null;
  if (!layer && !fallbackTile) return;

  // 同格連發時自動錯開垂直／水平位移，避免重疊
  const now = Date.now();
  const key = `${x},${y}`;
  const prev = recentFloatMap.get(key);
  let stackIdx = 0;
  if (prev && now - prev.lastTs < 360) {
    stackIdx = (prev.count + 1) % 4;
  }
  recentFloatMap.set(key, { count: stackIdx, lastTs: now });

  const el = document.createElement('div');
  const variantClass = `vfx-float-${variant}`;
  el.className = `vfx-float-text ${variantClass} ${colorClass}`.trim();
  el.textContent = text;

  if (layer && pt) {
    const jitterX = stackIdx === 0 ? 0 : (stackIdx % 2 === 1 ? 10 : -10);
    const offsetY = -pt.size * 0.35 - stackIdx * 14;
    el.style.left = `${Math.round(pt.cx + jitterX)}px`;
    el.style.top = `${Math.round(pt.cy + offsetY)}px`;
    layer.appendChild(el);
  } else if (fallbackTile) {
    el.classList.add('floating-combat-text');
    fallbackTile.appendChild(el);
  }

  const lifetime = variant === 'crit' ? 1280 : 1080;
  setTimeout(() => el.remove(), lifetime);
}

/** 供戰棋單位攻擊結算呼叫的一站式分派器（依 spec 自動挑選近戰／遠程／投擲／法術特效） */
export function playAttackSpecVfx({ attacker, target, spec, isHit = true, isCrit = false }) {
  if (!vfxEnabled || !attacker || !target) return;
  const specObj = spec || {};
  const isSpell = Boolean(
    specObj.isSpell ||
    specObj.isSpellAttack ||
    specObj.isRangedSpell ||
    specObj.spellLevel ||
    specObj.isCantrip ||
    ['eldritch_blast', 'multi_attack', 'twinned_attack', 'auto_hit'].includes(specObj.type)
  );
  const isThrown = Boolean(specObj.isThrownAttack || specObj.thrown);
  const isRangedWeapon = Boolean(specObj.isRangedWeapon || (specObj.range > 2 && !isSpell && !isThrown));

  if (isSpell) {
    playProjectileVfx({
      fromX: attacker.x,
      fromY: attacker.y,
      toX: target.x,
      toY: target.y,
      dmgType: specObj.dmgType || '力場',
      skillName: specObj.name || specObj.id || '',
      isCrit
    });
    return;
  }
  if (isThrown || isRangedWeapon) {
    playRangedWeaponVfx({
      attackerX: attacker.x,
      attackerY: attacker.y,
      targetX: target.x,
      targetY: target.y,
      isThrown,
      weaponName: specObj.name || specObj.id || '',
      isCrit,
      isHit
    });
    return;
  }
  playMeleeAttackVfx({
    attackerX: attacker.x,
    attackerY: attacker.y,
    targetX: target.x,
    targetY: target.y,
    dmgType: specObj.dmgType || '揮砍',
    isCrit,
    isHit
  });
}
