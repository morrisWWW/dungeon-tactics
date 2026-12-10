/** 14×12 Odd-R 交錯六角格棋盤渲染、多格體型底座、移動路徑與借機警告預覽、範圍預覽與格子點擊。 */
import {
  beginActionUndoCapture,
  checkBattleOutcome,
  endCurrentUnitTurn,
  executePlayerAbilityOnTile,
  finishActionUndoCapture,
  finishPlayerStep,
  getActiveMagicItemActions,
  getEffectiveSpellRange,
  resolveSingleAttack,
  selectActionMode,
  triggerZoneEffectsOnUnit
} from '../core/combat.js';
import { sleep } from '../core/dice.js';
import { getEffectiveMaxHp, getUnitConditions, isIncapacitated } from '../core/conditions.js';
import {
  CUBE_DIRECTIONS,
  canMakeFiveFootMeleeAttack,
  cubeToOffset,
  formatMove,
  getAffectedTilesForAoe,
  getAoeRotationLabel,
  getAoeShapeLabel,
  getHexDirectionInfo,
  getPathOpportunityAttackers,
  getPathOpportunityEvents,
  getPointToUnitDistance,
  getUnitDistance,
  hasLineOfSight,
  hasLineOfSightBetweenUnits,
  hexDistance,
  isInsideBoard,
  isRotatableAoeShape,
  offsetToCube
} from '../core/geometry.js';
import { battleState, getCurrentUnit, getFootprintTiles, getObstacleOccupiedTiles, getOccupyingUnitAt, getPillarAt, getUnitAt, getUnitOccupiedTiles } from '../core/state.js';
import { BOARD_COLS, BOARD_ROWS } from '../data/constants.js';
import { CONSUMABLES } from '../data/items.js';
import { playSfx } from './audio.js';
import { addCombatLog, renderAllBattleUI, renderD20ResolutionPanel, showToast, updateInspector } from './hudView.js';
import { buildPixelSpriteImgHtml, resolveObstacleSpriteId, resolveUnitSpriteId } from './pixelSprites.js';
import { ensureVfxOverlay, getTileCenter, syncCanvasSize } from './vfxEngine.js';

const ATTACK_SKILL_TYPES = new Set([
  'attack', 'attack_save', 'auto_hit', 'save_dmg', 'save_status', 'aoe_save', 'aoe_attack',
  'multi_attack', 'sneak_attack', 'reckless_attack', 'frenzy_attack',
  'spiritual_weapon', 'wolf_bite', 'monk_flurry', 'twinned_attack',
  'divine_smite', 'shadow_strike', 'hex_curse', 'water_whip', 'war_priest_attack', 'feinting_attack',
  'eldritch_blast', 'help_action', 'mage_hand_legerdemain', 'vow_of_enmity', 'abjure_enemy',
  'command_companion'
]);
const ZONE_VISUALS = {
  moonbeam: ['zone-moonbeam', 'fa-moon', 'text-sky-200'],
  entangle: ['zone-entangle', 'fa-seedling', 'text-emerald-300'],
  web: ['zone-web', 'fa-spider', 'text-slate-200'],
  spike_growth: ['zone-entangle', 'fa-seedling', 'text-lime-300'],
  darkness: ['zone-darkness', 'fa-moon', 'text-violet-200'],
  hunger_of_hadar: ['zone-darkness', 'fa-circle-dot', 'text-purple-200'],
  silence: ['zone-darkness', 'fa-volume-xmark', 'text-slate-200'],
  fog_cloud: ['zone-fog-cloud', 'fa-cloud', 'text-slate-200'],
  stinking_cloud: ['zone-stinking-cloud', 'fa-smog', 'text-lime-200'],
  cloud_daggers: ['zone-cloud-daggers', 'fa-dagger', 'text-rose-200'],
  flaming_sphere: ['zone-flaming-sphere', 'fa-fire', 'text-orange-200'],
  spirit_guardians: ['zone-spirit-guardians', 'fa-bahai', 'text-amber-200']
};

let savedBoardHintBeforeHover = null;
let boardUserZoomFactor = 1;
let boardViewportBound = false;

export function isTouchOrNarrowViewport() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 1024);
}

/** 自動等比例縮放 14×12 棋盤，確保在桌面（1440×900 / 1280×800）與手機螢幕皆完整可見且支援觸控縮放 */
export function fitBattleBoardToViewport() {
  if (typeof document === 'undefined') return;
  const viewport = document.getElementById('battle-board-viewport');
  const scrollWrap = document.getElementById('battle-board-scroll');
  const stage = document.getElementById('battle-board-stage');
  const board = document.getElementById('battle-board');
  if (!viewport || !stage || !board) return;

  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 900;
  const cs = window.getComputedStyle(viewport);
  const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
  const vpW = viewport.clientWidth - padX;
  const vpH = viewport.clientHeight - padY;
  const natW = 760;
  stage.style.width = '760px';
  stage.style.minWidth = '760px';
  stage.style.flexShrink = '0';
  const natH = board.offsetHeight || 560;
  if (vpW <= 0 || vpH <= 0 || natW <= 0 || natH <= 0) return;

  if (isMobile) {
    const mobileZoomed = Boolean(battleState.boardZoomed);
    viewport.classList.toggle('mobile-board-zoomed', mobileZoomed);
    const zoomLabel = document.getElementById('mobile-zoom-label');
    if (zoomLabel) zoomLabel.textContent = mobileZoomed ? '全景' : '放大';

    if (mobileZoomed) {
      // 手機放大模式：讓六角格放大至方便單指精準點擊（寬約 640px），並可於視口內四向捲動
      const zoomScale = Math.max(0.76, Math.min(1.05, (vpW * 1.72) / natW));
      stage.style.transform = `scale(${zoomScale.toFixed(4)})`;
      stage.style.transformOrigin = 'top left';
      if (scrollWrap) {
        scrollWrap.style.width = `${Math.ceil(natW * zoomScale)}px`;
        scrollWrap.style.height = `${Math.ceil(natH * zoomScale)}px`;
      }
    } else {
      // 手機全景模式：完整置中適配手機螢幕寬高，整張 14×12 戰場一眼盡收
      const availW = Math.max(240, vpW - 4);
      const availH = Math.max(180, vpH - 4);
      const fitScale = Math.max(0.36, Math.min(availW / natW, availH / natH, 1.0));
      if (scrollWrap) {
        scrollWrap.style.width = '';
        scrollWrap.style.height = '';
      }
      stage.style.transform = `scale(${fitScale.toFixed(4)})`;
      stage.style.transformOrigin = 'center center';
    }
    syncCanvasSize();
    return;
  }

  // 桌面模式（> 900px）：清除手機放大樣式，精準置中縮放
  viewport.classList.remove('mobile-board-zoomed');
  if (scrollWrap) {
    scrollWrap.style.width = '';
    scrollWrap.style.height = '';
  }
  const availW = Math.max(360, vpW - 12);
  const availH = Math.max(260, vpH - 12);
  const baseFit = Math.min(availW / natW, availH / natH, 1.32);
  const finalScale = Math.max(0.55, Math.min(1.5, baseFit * boardUserZoomFactor));
  stage.style.transform = `scale(${finalScale.toFixed(4)})`;
  stage.style.transformOrigin = 'center center';
  syncCanvasSize();
}

export function resetBoardView() {
  boardUserZoomFactor = 1;
  playSfx('click');
  fitBattleBoardToViewport();
}

export function initBattleViewportControls() {
  if (boardViewportBound || typeof window === 'undefined') return;
  boardViewportBound = true;
  const viewport = document.getElementById('battle-board-viewport');
  if (viewport) {
    viewport.addEventListener('wheel', event => {
      if (!battleState.active) return;
      event.preventDefault();
      const step = event.deltaY < 0 ? 0.08 : -0.08;
      boardUserZoomFactor = Math.max(0.75, Math.min(1.4, Math.round((boardUserZoomFactor + step) * 100) / 100));
      fitBattleBoardToViewport();
    }, { passive: false });
  }
  window.addEventListener('resize', () => {
    if (battleState.active) fitBattleBoardToViewport();
  });
}

export function toggleBoardZoom() {
  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 900;
  if (isMobile) {
    battleState.boardZoomed = !battleState.boardZoomed;
    boardUserZoomFactor = battleState.boardZoomed ? 1.5 : 1;
  } else {
    boardUserZoomFactor = boardUserZoomFactor > 1.05 ? 1 : 1.25;
    battleState.boardZoomed = boardUserZoomFactor > 1.05;
  }
  playSfx('click');
  fitBattleBoardToViewport();
}

export function syncBoardZoomUI() {
  fitBattleBoardToViewport();
}

export function cancelLockedMovePreview() {
  if (!battleState.lockedMoveTarget) return;
  battleState.lockedMoveTarget = null;
  playSfx('click');
  const currUnit = getCurrentUnit();
  const hintEl = document.getElementById('board-hint');
  if (hintEl && currUnit) {
    hintEl.innerHTML = `<i class="fa-solid fa-shoe-prints text-sky-400"></i> <b>${currUnit.name}</b>：點擊藍色高亮格子預覽路徑（剩餘 ${formatMove(currUnit.remainingMove)} 格）`;
    savedBoardHintBeforeHover = null;
  }
  renderAllBattleUI();
}

export async function confirmLockedMove() {
  if (!battleState.active || battleState.isAnimating || battleState.pendingRollResolution) return;
  const locked = battleState.lockedMoveTarget;
  const unit = getCurrentUnit();
  if (!locked || !unit || unit.faction !== 'player') return;
  if (locked.mode !== battleState.selectedActionMode) {
    battleState.lockedMoveTarget = null;
    renderAllBattleUI();
    return;
  }
  const { x, y } = locked;
  battleState.lockedMoveTarget = null;
  await executeConfirmedMoveToTile(unit, x, y);
}

export function isDirectionalSelfAoeShape(shape) {
  return ['cone15', 'cone30', 'cube15_self', 'line30', 'line60', 'line100'].includes(shape);
}

export function getSelectedAoeSkill(unit) {
  if (!unit) return null;
  const mode = battleState.selectedActionMode;
  if (mode?.startsWith('skill:')) {
    const sk = unit.skills.find(skill => `skill:${skill.id}` === mode);
    if (sk && (sk.aoeShape || ['aoe_save', 'aoe_buff', 'aoe_attack', 'sleep_pool', 'color_spray_pool'].includes(sk.type))) {
      return sk;
    }
    return null;
  }
  if (mode?.startsWith('consumable:')) {
    const item = CONSUMABLES[mode.slice('consumable:'.length)];
    if (item?.aoeShape) return item;
    return null;
  }
  if (mode?.startsWith('magicitem:')) {
    const activeItem = getActiveMagicItemActions(unit).find(a => a.mode === mode)?.item;
    if (activeItem?.activeAbility?.aoeShape) return activeItem.activeAbility;
    return null;
  }
  if (mode === 'sustain:call_lightning') {
    return { name: '召雷術（再次劈雷）', aoeShape: 'radius5', type: 'aoe_save' };
  }
  if (mode === 'sustain:move_moonbeam') {
    return { name: '移動月華之光', aoeShape: 'radius5', type: 'aoe_save' };
  }
  return null;
}

export function rotateAoeDirection() {
  if (!battleState.active || battleState.isAnimating || battleState.pendingRollResolution) return;
  const currUnit = getCurrentUnit();
  if (!currUnit || currUnit.faction !== 'player') return;
  const sk = getSelectedAoeSkill(currUnit);
  if (!sk) return;

  const isCubeRotatable = isRotatableAoeShape(sk.aoeShape);
  const locked = battleState.lockedAoeTarget && battleState.lockedAoeTarget.mode === battleState.selectedActionMode
    ? battleState.lockedAoeTarget
    : null;
  const isDirectionalRotatable = isDirectionalSelfAoeShape(sk.aoeShape) && Boolean(locked);
  if (!isCubeRotatable && !isDirectionalRotatable) return;

  if (isCubeRotatable) {
    battleState.aoeRotationIndex = ((battleState.aoeRotationIndex || 0) + 1) % 6;
  } else if (isDirectionalRotatable && locked) {
    const { dirIdx } = getHexDirectionInfo(currUnit.x, currUnit.y, locked.x, locked.y);
    const originCube = offsetToCube(currUnit.x, currUnit.y);
    let nextTarget = null;
    for (let step = 1; step <= 6; step++) {
      const candDir = CUBE_DIRECTIONS[(dirIdx + step) % 6];
      const pt = cubeToOffset({
        x: originCube.x + candDir.x,
        y: originCube.y + candDir.y,
        z: originCube.z + candDir.z
      });
      if (isInsideBoard(pt.x, pt.y) && battleState.validTargetTiles.some(t => t.x === pt.x && t.y === pt.y)) {
        nextTarget = pt;
        break;
      }
    }
    if (!nextTarget) return;
    battleState.lockedAoeTarget = { x: nextTarget.x, y: nextTarget.y, mode: battleState.selectedActionMode };
  }

  playSfx('click');

  const rotBtn = document.getElementById('btn-rotate-aoe');
  if (rotBtn) {
    rotBtn.textContent = isCubeRotatable
      ? `🔄 旋轉方向 ${getAoeRotationLabel()} (R)`
      : '🔄 旋轉範圍方向 (R)';
  }
  const hintEl = document.getElementById('board-hint');
  if (hintEl) {
    const label = sk.name || '範圍法術';
    hintEl.innerHTML = battleState.lockedAoeTarget
      ? `<i class="fa-solid fa-crosshairs text-amber-300"></i> <b>${label}</b>（${getAoeShapeLabel(sk.aoeShape)}）：已鎖定範圍預覽，按 R 旋轉方向或於頂部按「✅ 確認施放」`
      : `<i class="fa-solid fa-crosshairs text-rose-400"></i> <b>${label}</b>（${getAoeShapeLabel(sk.aoeShape)}）：點擊高亮格鎖定預覽，按 R 或按鈕旋轉方向`;
    savedBoardHintBeforeHover = null;
  }
  updateAoeHoverPreview();
  renderD20ResolutionPanel(false);
}

export function cancelLockedAoePreview() {
  if (!battleState.lockedAoeTarget) return;
  battleState.lockedAoeTarget = null;
  playSfx('click');
  const currUnit = getCurrentUnit();
  const sk = currUnit?.faction === 'player' ? getSelectedAoeSkill(currUnit) : null;
  const hintEl = document.getElementById('board-hint');
  if (hintEl && sk) {
    const label = sk.name || '範圍法術';
    const rotateTip = isRotatableAoeShape(sk.aoeShape) ? '，按 R 或按鈕旋轉方向' : '';
    hintEl.innerHTML = `<i class="fa-solid fa-crosshairs text-rose-400"></i> <b>${label}</b>（${getAoeShapeLabel(sk.aoeShape)}）：點擊高亮格鎖定並預覽範圍${rotateTip}，再於頂部結算區確認施放`;
    savedBoardHintBeforeHover = null;
  }
  renderAllBattleUI();
}

export async function confirmLockedAoeCast() {
  if (!battleState.active || battleState.isAnimating || battleState.pendingRollResolution) return;
  const locked = battleState.lockedAoeTarget;
  const unit = getCurrentUnit();
  if (!locked || !unit || unit.faction !== 'player') return;
  if (locked.mode !== battleState.selectedActionMode) {
    battleState.lockedAoeTarget = null;
    renderAllBattleUI();
    return;
  }

  const { x, y } = locked;
  const selectedAoe = getSelectedAoeSkill(unit);
  battleState.lockedAoeTarget = null;
  playSfx('click');
  const hintEl = document.getElementById('board-hint');
  if (hintEl) {
    const label = selectedAoe?.name || '範圍法術';
    hintEl.innerHTML = `<i class="fa-solid fa-wand-sparkles text-amber-300"></i> 正在結算《<b>${label}</b>》效果，請於頂部結算區確認...`;
    savedBoardHintBeforeHover = null;
  }

  const prevUndoLen = battleState.undoHistory.length;
  const undoDiceCount = beginActionUndoCapture();
  battleState.isAnimating = true;
  try {
    const result = await executePlayerAbilityOnTile(unit, x, y);
    if (result === false && battleState.undoHistory.length > prevUndoLen) {
      battleState.undoHistory.pop();
    }
  } finally {
    battleState.isAnimating = false;
    finishActionUndoCapture(undoDiceCount);
    if (battleState.active) renderAllBattleUI();
  }
}

function getAttackRangeTiles(unit) {
  const empty = { normalTiles: new Set(), longRangeTiles: new Set() };
  const mode = battleState.selectedActionMode;
  let originUnit = unit;
  let attack;
  if (mode === 'spiritual_weapon_strike') {
    attack = { range: 12, ignoreCover: true, isSpellAttack: true };
  } else if (mode === 'sustain:flame_blade' || mode === 'sustain:vampiric_touch') {
    attack = { range: 1, isSpellAttack: true };
  } else if (mode === 'sustain:transfer_hunters_mark' || mode === 'sustain:transfer_hex') {
    attack = { range: 18, isSpellAttack: true };
  } else if (mode === 'basic' || mode === 'monk_unarmed' || mode === 'extra_attack' || mode === 'offhand_attack' || mode === 'thrown_attack' || mode === 'gwm_bonus_attack') {
    attack = mode === 'monk_unarmed'
      ? unit.unarmedAttack
      : mode === 'offhand_attack'
        ? unit.offhandAttack
        : mode === 'thrown_attack'
          ? unit.thrownAttack
          : unit.basicAttack;
  } else if (mode?.startsWith('skill:')) {
    attack = unit.skills.find(skill => `skill:${skill.id}` === mode);
    if (!attack || !ATTACK_SKILL_TYPES.has(attack.type)) return empty;
    if (attack.type === 'command_companion') {
      const companion = battleState.units.find(u =>
        u.isSummon && u.summonType === 'beast_companion' && u.summonerUid === unit.uid && !u.isDead && u.hp > 0
      );
      if (!companion || !companion.basicAttack) return empty;
      originUnit = companion;
      attack = companion.basicAttack;
    }
  } else if (mode?.startsWith('consumable:')) {
    attack = CONSUMABLES[mode.slice('consumable:'.length)];
    if (!attack || attack.kind !== 'scroll') return empty;
  } else if (mode?.startsWith('magicitem:')) {
    const activeItem = getActiveMagicItemActions(unit).find(a => a.mode === mode)?.item;
    if (!activeItem?.activeAbility || activeItem.activeAbility.aoeShape) return empty;
    attack = activeItem.activeAbility;
  } else {
    return empty;
  }
  if (!attack || attack.aoeShape ||
    ['aoe_save', 'aoe_buff', 'aoe_attack'].includes(attack.type)) return empty;

  const fireSnakeExtra = (attack.isUnarmedStrike || ['mk_martial_arts', 'mk_flurry'].includes(attack.id)) &&
    originUnit.statuses?.some(status => status.fireSnakeReach)
    ? 2
    : 0;
  const isSpellLike = Boolean(attack.isSpell || attack.spellLevel || attack.isCantrip);
  const range = (isSpellLike
    ? getEffectiveSpellRange(originUnit, attack)
    : (attack.range ?? 1)) + fireSnakeExtra;
  const isRangedOrThrown = !isSpellLike && Boolean(attack.isRangedWeapon || attack.isThrownAttack || attack.thrown);
  const hasSharpshooter = Boolean(originUnit.sharpshooter || originUnit.ignoreCoverFeat);
  const normalRangeCap = isRangedOrThrown && attack.normalRangeTiles && attack.normalRangeTiles < range &&
    !(attack.isRangedWeapon && !attack.isThrownAttack && hasSharpshooter)
    ? attack.normalRangeTiles
    : null;
  const effectiveAttack = range !== (attack.range ?? 1) ? { ...attack, range } : attack;
  const ignoresLineOfSight = range <= 1 || attack.ignoreCover ||
    attack.type === 'aoe_attack' ||
    ['cone15', 'cone30', 'cube15_self', 'line30', 'line60', 'line100'].includes(attack.aoeShape);
  const normalTiles = new Set();
  const longRangeTiles = new Set();
  for (let x = 0; x < BOARD_COLS; x++) {
    for (let y = 0; y < BOARD_ROWS; y++) {
      const distToPoint = getPointToUnitDistance(x, y, originUnit);
      if (distToPoint === 0) continue;
      if (distToPoint > range) continue;
      const target = getUnitAt(x, y);
      if (target && !canMakeFiveFootMeleeAttack(originUnit, target, effectiveAttack)) continue;
      if (!target && !canMakeFiveFootMeleeAttack(originUnit, null, effectiveAttack)) continue;
      if (!ignoresLineOfSight && !(target ? hasLineOfSightBetweenUnits(originUnit, target) : hasLineOfSight(originUnit.x, originUnit.y, x, y))) continue;
      const checkDist = target ? getUnitDistance(originUnit, target) : distToPoint;
      if (normalRangeCap !== null && checkDist > normalRangeCap) {
        longRangeTiles.add(`${x},${y}`);
      } else {
        normalTiles.add(`${x},${y}`);
      }
    }
  }
  return { normalTiles, longRangeTiles };
}

async function executeConfirmedMoveToTile(unit, x, y) {
  const isManeuverAllyMove = battleState.selectedActionMode === 'maneuver_ally_move';
  const maneuverSelection = isManeuverAllyMove ? battleState.multiSelectState : null;
  const movingUnit = isManeuverAllyMove
    ? battleState.units.find(candidate => candidate.uid === maneuverSelection?.allyUid)
    : unit;
  if (!movingUnit) return;
  const moveOption = battleState.reachableTiles.find(t => t.x === x && t.y === y);
  if (!moveOption) return;

  if (movingUnit.statuses.some(s => s.rooted)) {
    showToast(`${movingUnit.name} 目前被束縛，無法移動！`);
    return;
  }

  battleState.lockedMoveTarget = null;
  const sessionId = battleState.sessionId;
  const undoDiceCount = beginActionUndoCapture();
  battleState.isAnimating = true;
  try {
    const oaAttackers = getPathOpportunityAttackers(movingUnit, moveOption.path)
      .filter(defender => !isManeuverAllyMove || defender.uid !== maneuverSelection.targetUid);
    movingUnit.x = moveOption.x;
    movingUnit.y = moveOption.y;
    if (!isManeuverAllyMove) {
      movingUnit.remainingMove = Math.max(0, Math.round((movingUnit.remainingMove - moveOption.dist) * 10) / 10);
      movingUnit.movedTilesThisTurn = (movingUnit.movedTilesThisTurn || 0) + Math.max(0, (moveOption.path?.length || 1) - 1);
      /* 靈體衛士光環隨施法者移動 */
      battleState.activeZones.forEach(z => {
        if (z.type === 'spirit_guardians' && z.casterUid === movingUnit.uid) {
          z.tiles = getAffectedTilesForAoe(movingUnit, { aoeShape: 'radius3' }, movingUnit.x, movingUnit.y);
        }
      });
      battleState.units.forEach(candidate => {
        const gaze = candidate.statuses?.find(status =>
          status.id === 'hypnotic_gaze' && status.sourceUid === movingUnit.uid
        );
        if (gaze && getUnitDistance(movingUnit, candidate) > 1) {
          candidate.statuses = candidate.statuses.filter(status => status !== gaze);
          addCombatLog(
            `<span class="text-purple-300">👁️【${movingUnit.name}】</span>移動離開 5 呎範圍，【${candidate.name}】身上的《催眠凝視》結束。`,
            'border-slate-700 bg-slate-900/60'
          );
        }
      });
    }
    playSfx('click');
    renderAllBattleUI();

    for (const defender of oaAttackers) {
      if (!battleState.active || battleState.sessionId !== sessionId || movingUnit.hp <= 0 || movingUnit.isDead) break;
      if (!defender.hasReaction || defender.hp <= 0 || defender.isDead) continue;

      defender.hasReaction = false;
      const oaSpec = defender.attack || defender.basicAttack || {
        name: '近戰借機攻擊', range: 1, atkMod: 4, diceCount: 1, diceSides: 6, dmgMod: 2, dmgType: '揮砍'
      };
      addCombatLog(
        `<span class="text-rose-400 font-bold">⚡ 觸發借機攻擊！</span>【${movingUnit.name}】離開【${defender.name}】的近戰觸及範圍，【${defender.name}】消耗反應揮刀攔截！`,
        'border-rose-500 bg-rose-950/35'
      );
      await resolveSingleAttack(defender, movingUnit, { ...oaSpec, name: `${oaSpec.name} (借機)`, isOpportunityAttack: true }, false, false);
      if (!battleState.active || battleState.sessionId !== sessionId) return;
      renderAllBattleUI();
      await sleep(320);
      if (!battleState.active || battleState.sessionId !== sessionId) return;
      if (checkBattleOutcome()) return;
      if (movingUnit.hp <= 0 || movingUnit.isDead) {
        setTimeout(() => {
          if (battleState.active && battleState.sessionId === sessionId && getCurrentUnit()?.uid === unit.uid) endCurrentUnitTurn();
        }, 0);
        return;
      }
    }

    await triggerZoneEffectsOnUnit(movingUnit, '移動踏入領域', moveOption.path);
    if (!battleState.active || battleState.sessionId !== sessionId) return;
    if (checkBattleOutcome()) return;
    if (isManeuverAllyMove) {
      movingUnit.hasReaction = false;
      battleState.multiSelectState = null;
      battleState.reachableTiles = [];
      battleState.selectedActionMode = 'move';
      addCombatLog(
        `<span class="text-amber-300 font-bold">🏃【${movingUnit.name}】</span>消耗反應移動 ${moveOption.dist} 格；【${maneuverSelection.targetName}】無法對這次移動發動借機攻擊。`,
        'border-amber-400 bg-amber-950/25'
      );
      finishPlayerStep(unit);
    } else {
      selectActionMode('move', true);
    }
  } finally {
    movingUnit.statuses = movingUnit.statuses.filter(status => status.id !== 'evasive_footwork');
    if (battleState.sessionId === sessionId) {
      battleState.isAnimating = false;
      finishActionUndoCapture(undoDiceCount);
      if (battleState.active) renderAllBattleUI();
    }
  }
}

export async function handleTileClick(x, y) {
  /* 手機／觸控友善：任何時候點擊棋盤格子皆同步更新右側頂部檢視器 */
  if (battleState.active) {
    battleState.inspectedTile = { x, y };
    updateInspector(x, y);
  }
  if (!battleState.active || battleState.isAnimating || battleState.pendingRollResolution) return;
  const unit = getCurrentUnit();
  if (!unit || unit.faction !== 'player') return;

  const isManeuverAllyMove = battleState.selectedActionMode === 'maneuver_ally_move';
  if (battleState.selectedActionMode === 'move' || isManeuverAllyMove) {
    const maneuverSelection = isManeuverAllyMove ? battleState.multiSelectState : null;
    const movingUnit = isManeuverAllyMove
      ? battleState.units.find(candidate => candidate.uid === maneuverSelection?.allyUid)
      : unit;
    if (!movingUnit) return;
    const moveOption = battleState.reachableTiles.find(t => t.x === x && t.y === y);
    if (!moveOption) {
      if (battleState.lockedMoveTarget) {
        battleState.lockedMoveTarget = null;
        renderAllBattleUI();
      }
      return;
    }

    if (movingUnit.statuses.some(s => s.rooted)) {
      showToast(`${movingUnit.name} 目前被束縛，無法移動！`);
      return;
    }

    /* 手機／觸控與窄屏友善：移動採兩段式預覽（第 1 下顯示路徑與借機警告，再點同格或按確認鍵才執行移動） */
    if (isTouchOrNarrowViewport()) {
      const prevLocked = battleState.lockedMoveTarget;
      const isSameLocked = prevLocked &&
        prevLocked.mode === battleState.selectedActionMode &&
        prevLocked.x === x &&
        prevLocked.y === y;
      if (!isSameLocked) {
        battleState.lockedMoveTarget = { x, y, mode: battleState.selectedActionMode };
        playSfx('click');
        savedBoardHintBeforeHover = null;
        renderAllBattleUI();
        return;
      }
    }

    await executeConfirmedMoveToTile(unit, x, y);
    return;
  }

  const isValidTarget = battleState.validTargetTiles.some(t => t.x === x && t.y === y);
  if (!isValidTarget) {
    showToast('目標不在有效射程或視線內！');
    return;
  }

  /* 手機／觸控友善：施放範圍法術（AoE）或支援旋轉方向之法術時，點擊先鎖定並顯示範圍預覽，由頂部結算區確認施放 */
  const selectedAoe = getSelectedAoeSkill(unit);
  if (selectedAoe) {
    battleState.lockedAoeTarget = { x, y, mode: battleState.selectedActionMode };
    playSfx('click');
    const hintEl = document.getElementById('board-hint');
    if (hintEl) {
      const label = selectedAoe.name || '範圍法術';
      const rotTip = (isRotatableAoeShape(selectedAoe.aoeShape) || isDirectionalSelfAoeShape(selectedAoe.aoeShape))
        ? '，可按 R／旋轉按鈕調整方向，'
        : '，';
      hintEl.innerHTML = `<i class="fa-solid fa-crosshairs text-amber-300"></i> <b>${label}</b>：已鎖定 (${x + 1}, ${y + 1}) 範圍預覽${rotTip}請於頂部結算區按「✅ 確認施放」或點其他格重選`;
      savedBoardHintBeforeHover = null;
    }
    renderAllBattleUI();
    return;
  }

  const skillId = battleState.selectedActionMode?.startsWith('skill:')
    ? battleState.selectedActionMode.slice(6)
    : null;
  const selectedSkill = unit.skills.find(skill => skill.id === skillId);
  const isContinuingMultiSelect = Boolean(
    battleState.multiSelectState?.skillId &&
    battleState.multiSelectState.skillId === selectedSkill?.id &&
    (selectedSkill?.type === 'multi_buff' ||
      battleState.multiSelectState.mode === 'magic_missile' ||
      battleState.multiSelectState.mode === 'acid_splash')
  );
  const prevUndoLen = battleState.undoHistory.length;
  const undoDiceCount = isContinuingMultiSelect ? null : beginActionUndoCapture();
  battleState.isAnimating = true;
  try {
    const result = await executePlayerAbilityOnTile(unit, x, y);
    if (result === false && undoDiceCount !== null && battleState.undoHistory.length > prevUndoLen) {
      battleState.undoHistory.pop();
    }
  } finally {
    battleState.isAnimating = false;
    if (undoDiceCount !== null) finishActionUndoCapture(undoDiceCount);
    if (battleState.active) renderAllBattleUI();
  }
}

/* =====================================================================
   六、Odd-R 蜂巢六角棋盤、先攻條與操作面板渲染
   ===================================================================== */
export function getUnitStatusAuraClass(unit) {
  if (!unit || !unit.statuses || unit.statuses.length === 0) return '';
  if (unit.statuses.some(s => s.id === 'paralyzed' || s.id === 'stunned_palm' || s.id === 'hexed' || s.id === 'marked')) {
    return 'ring-2 ring-fuchsia-400 shadow-[0_0_10px_rgba(232,121,249,0.75)]';
  }
  if (unit.statuses.some(s => s.id === 'raging')) {
    return 'ring-2 ring-red-400 shadow-[0_0_10px_rgba(248,113,113,0.85)]';
  }
  if (unit.statuses.some(s => s.id === 'agathys')) {
    return 'ring-2 ring-cyan-300 shadow-[0_0_10px_rgba(103,232,249,0.8)]';
  }
  if (unit.statuses.some(s => s.id === 'blessed' || s.id === 'shield_faith' || s.id === 'inspired' || s.id === 'mage_armor')) {
    return 'ring-2 ring-amber-300 shadow-[0_0_10px_rgba(252,211,77,0.75)]';
  }
  if (unit.statuses.some(s => s.id === 'restrained' || s.id === 'wild_wolf' || s.id === 'wild_shape' || s.id === 'prone')) {
    return 'ring-2 ring-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]';
  }
  return 'ring-1 ring-sky-300';
}

export function renderBoard() {
  const board = document.getElementById('battle-board');
  if (!board) return;
  const boardFragment = document.createDocumentFragment();
  savedBoardHintBeforeHover = null;

  const currUnit = getCurrentUnit();
  const selectedAoeSkill = currUnit?.faction === 'player'
    ? getSelectedAoeSkill(currUnit)
    : null;
  const attackRangeInfo = currUnit?.faction === 'player' && !selectedAoeSkill
    ? getAttackRangeTiles(currUnit)
    : { normalTiles: new Set(), longRangeTiles: new Set() };
  const attackRangeTiles = attackRangeInfo.normalTiles;
  const longRangeAttackTiles = attackRangeInfo.longRangeTiles;

  const reachableSet = new Set(battleState.reachableTiles.map(t => `${t.x},${t.y}`));
  const validTargetSet = new Set(battleState.validTargetTiles.map(t => `${t.x},${t.y}`));

  /* 預先建立所有多格生物（large 3格 / huge 7格）與多格障礙物的佔位表，讓全部佔據格同步呈現連通底座 */
  const footprintOwnerMap = new Map();
  battleState.units.forEach(u => {
    if (u.isDead) return;
    if (u.size === 'large' || u.size === 'huge') {
      getUnitOccupiedTiles(u).forEach(pt => {
        footprintOwnerMap.set(`${pt.x},${pt.y}`, u);
      });
    }
  });
  const obstacleMap = new Map();
  (battleState.pillars || []).forEach(ob => {
    getObstacleOccupiedTiles(ob).forEach(pt => {
      obstacleMap.set(`${pt.x},${pt.y}`, ob);
    });
  });

  for (let y = 0; y < BOARD_ROWS; y++) {
    const rowEl = document.createElement('div');
    rowEl.className = y % 2 === 1 ? 'hex-row hex-row-odd' : 'hex-row';

    for (let x = 0; x < BOARD_COLS; x++) {
      const key = `${x},${y}`;
      const tile = document.createElement('div');
      tile.id = `tile-${x}-${y}`;
      const isAlt = (x + y) % 2 === 1;
      tile.className = isAlt ? 'hex-cell hex-cell-alt' : 'hex-cell';

      const footprintUnit = footprintOwnerMap.get(key);
      if (footprintUnit) {
        tile.classList.add(footprintUnit.faction === 'player' ? 'tile-footprint-ally' : 'tile-footprint-enemy');
      }

      const zonesOnTile = battleState.activeZones.filter(zone =>
        zone.tiles.some(pt => pt.x === x && pt.y === y)
      );
      const zoneOverlayHtml = zonesOnTile.map(zone => {
        const visual = ZONE_VISUALS[zone.type];
        if (!visual) return '';
        tile.classList.add(visual[0]);
        return `<i class="fa-solid ${visual[1]} ${visual[2]} text-[7px] sm:text-[8px] pointer-events-none"></i>`;
      }).join('');
      const zoneIconsHtml = zoneOverlayHtml
        ? `<span class="absolute bottom-[18%] left-1/2 -translate-x-1/2 z-20 flex gap-0.5 pointer-events-none">${zoneOverlayHtml}</span>`
        : '';

      if (reachableSet.has(key)) {
        tile.classList.add('tile-move');
      }
      if (attackRangeTiles.has(key)) {
        tile.classList.add('tile-attack-range');
      } else if (longRangeAttackTiles.has(key)) {
        tile.classList.add('tile-attack-range-long');
      }
      if (validTargetSet.has(key)) {
        if (selectedAoeSkill) {
          tile.classList.add('tile-aoe-aimable');
        } else {
          const occupant = getOccupyingUnitAt(x, y);
          const isFriendlyPlacement = battleState.selectedActionMode === 'skill:w_minor_conjuration' ||
            battleState.selectedActionMode === 'skill:conjure_animals' ||
            battleState.selectedActionMode === 'skill:flaming_sphere';
          if (isFriendlyPlacement || (occupant && occupant.faction === 'player')) {
            tile.classList.add('tile-heal');
          } else if (longRangeAttackTiles.has(key)) {
            tile.classList.add('tile-attack-long');
          } else {
            tile.classList.add('tile-attack');
          }
        }
      }

      const hexShape = document.createElement('div');
      hexShape.className = 'hex-shape';
      const hexInner = document.createElement('div');
      hexInner.className = 'hex-inner';
      hexShape.appendChild(hexInner);

      const content = document.createElement('div');
      content.className = 'hex-content';

      const pillar = obstacleMap.get(key) || getPillarAt(x, y);
      if (pillar) {
        const obsSpriteId = resolveObstacleSpriteId(pillar);
        if (pillar.isConjuredObstacle) {
          hexShape.title = `微型召喚障礙物（${pillar.conjuredByName || '法師'} · 提供半掩體 +2 AC）`;
          content.innerHTML = `<div class="pixel-obstacle-box w-[72%] aspect-square bg-gradient-to-br from-sky-800/85 to-indigo-950/90 border border-sky-300/75 flex items-center justify-center shadow-[0_0_8px_rgba(56,189,248,0.45)] pointer-events-none">${buildPixelSpriteImgHtml(obsSpriteId, '召喚障礙物', 'w-[88%] h-[88%]')}</div>`;
        } else {
          const obSize = pillar.size || 'medium';
          const isMulti = obSize === 'large' || obSize === 'huge';
          const isAnchor = pillar.x === x && pillar.y === y;
          const obName = pillar.name || '戰術石柱';
          const obSizeLabel = obSize === 'huge' ? '巨型 7 格' : obSize === 'large' ? '大型 3 格' : '中型 1 格';
          tile.classList.add('tile-obstacle-base');
          if (isMulti) tile.classList.add('tile-obstacle-multi');
          if (pillar.theme && ['altar', 'obsidian', 'brazier', 'crystal', 'crag'].includes(pillar.theme)) {
            tile.classList.add(`tile-obstacle-${pillar.theme}`);
          }
          const themeColors = {
            altar: 'from-amber-900/90 to-stone-950 border-amber-400/75',
            obsidian: 'from-violet-950/90 to-slate-950 border-violet-400/70',
            brazier: 'from-orange-950/90 to-stone-950 border-orange-400/75',
            crystal: 'from-cyan-950/90 to-slate-950 border-cyan-300/75',
            crag: 'from-stone-700/90 to-stone-950 border-stone-400/65',
            ruin: 'from-slate-700/90 to-slate-900 border-amber-500/45'
          };
          const boxTone = themeColors[pillar.theme] || themeColors.ruin;
          hexShape.title = `${obName}（${obSizeLabel} · 阻擋移動與視線 / 提供全掩體）`;
          if (isAnchor) {
            const boxScale = obSize === 'huge' ? 'w-[92%] scale-115 z-20' : obSize === 'large' ? 'w-[84%] scale-105 z-20' : 'w-[74%]';
            const brazierGlow = pillar.theme === 'brazier' ? 'pixel-brazier-flicker' : '';
            content.innerHTML = `<div class="pixel-obstacle-box ${boxScale} aspect-square bg-gradient-to-br ${boxTone} border flex items-center justify-center shadow-inner relative pointer-events-none">${buildPixelSpriteImgHtml(obsSpriteId, obName, `w-[92%] h-[92%] ${brazierGlow}`)}</div>`;
          } else {
            content.innerHTML = `<div class="pixel-obstacle-box w-[58%] aspect-square bg-gradient-to-br ${boxTone} border opacity-80 flex items-center justify-center pointer-events-none">${buildPixelSpriteImgHtml(obsSpriteId, obName, 'w-[86%] h-[86%] opacity-85')}</div>`;
          }
        }
      } else {
        const anchorUnit = battleState.units.find(u => !u.isDead && u.x === x && u.y === y);
        if (anchorUnit) {
          const unit = anchorUnit;
          const isTurn = currUnit && currUnit.uid === unit.uid;
          const isDowned = unit.faction === 'player' && unit.hp <= 0;
          const isIncap = isDowned || isIncapacitated(unit);
          const unitIdx = battleState.units.indexOf(unit);
          const hasActedThisRound = !isTurn && unitIdx >= 0 && unitIdx < battleState.turnIndex;
          const spentCurrentTurn = isTurn && !unit.hasAction && !unit.hasBonusAction && !unit.hasHasteAction && !(unit.extraAttackPending > 0) && (unit.remainingMove || 0) <= 0;
          const isIdleStopped = isIncap || hasActedThisRound || spentCurrentTurn;
          const conditions = getUnitConditions(unit);
          const hpPct = Math.max(0, Math.min(100, Math.round((unit.hp / getEffectiveMaxHp(unit)) * 100)));
          const isLevitating = unit.statuses.some(status => status.id === 'levitate');
          const statusAura = isTurn
            ? 'pixel-token-active'
            : isLevitating
              ? 'ring-2 ring-sky-300 shadow-[0_0_10px_rgba(125,211,252,0.8)]'
              : getUnitStatusAuraClass(unit);
          const factionBaseClass = unit.faction === 'player'
            ? 'pixel-token-ally'
            : (unit.isBoss ? 'pixel-token-boss' : 'pixel-token-enemy');
          const isInvisible = unit.statuses.some(status => status.id === 'invisibility');
          const isEthereal = unit.statuses.some(status => status.ethereal);
          const statusCount = unit.statuses.length;
          const statusBadgeHtml = statusCount > 0
            ? `<span class="absolute -top-1 -right-1 z-20 px-1 rounded bg-slate-950 border border-amber-300 text-[7px] sm:text-[8px] font-black text-amber-200 leading-tight">${statusCount}</span>`
            : '';
          const conditionIcons = conditions.slice(0, 3).map(condition =>
            `<span class="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-slate-950/95 border ${condition.color} flex items-center justify-center" title="${condition.name}${condition.level ? ` ${condition.level} 級` : ''}"><i class="fa-solid ${condition.icon} text-[5px] sm:text-[6px]"></i></span>`
          ).join('');
          const extraConditions = conditions.length > 3
            ? `<span class="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-slate-950 border border-slate-500 text-[5px] sm:text-[6px] text-white flex items-center justify-center">+${conditions.length - 3}</span>`
            : '';
          const sizeTitleText = unit.size === 'huge' ? '巨型 7 格' : unit.size === 'large' ? '大型 3 格' : '';
          hexShape.title = conditions.length
            ? `${unit.name}${sizeTitleText ? ` (${sizeTitleText})` : ''}：${conditions.map(condition => `${condition.name}${condition.level ? ` ${condition.level} 級` : ''}`).join('、')}`
            : `${unit.name}${sizeTitleText ? ` (${sizeTitleText})` : ''}`;

          const missileCount = battleState.multiSelectState?.mode === 'magic_missile'
            ? (battleState.multiSelectState.targets || []).filter(uid => uid === unit.uid).length
            : 0;
          const isAcidFirstTarget = battleState.multiSelectState?.mode === 'acid_splash' &&
            battleState.multiSelectState.firstTargetUid === unit.uid;
          const isTwinnedFirstTarget = Boolean(battleState.multiSelectState?.isTwinnedSecondTarget) &&
            battleState.multiSelectState.firstTargetUid === unit.uid;
          const isTwinnedValidSecond = Boolean(battleState.multiSelectState?.isTwinnedSecondTarget) &&
            validTargetSet.has(key) && battleState.multiSelectState.firstTargetUid !== unit.uid;
          const isFlurrySecondTarget = (battleState.multiSelectState?.mode === 'monk_flurry_second' ||
            (battleState.selectedActionMode === 'skill:mk_flurry' && (currUnit?.flurryAttacksPending || 0) > 0)) &&
            validTargetSet.has(key);
          const isLongRangeTarget = validTargetSet.has(key) && longRangeAttackTiles.has(key);
          const multiTargetBadge = missileCount > 0
            ? `<span class="absolute -bottom-1.5 left-1/2 -translate-x-1/2 z-30 px-1 rounded bg-fuchsia-600 border border-fuchsia-200 text-[7px] sm:text-[8px] font-black text-white whitespace-nowrap shadow">✨×${missileCount}</span>`
            : isAcidFirstTarget
              ? '<span class="absolute -bottom-1.5 left-1/2 -translate-x-1/2 z-30 px-1 rounded bg-lime-600 border border-lime-200 text-[7px] sm:text-[8px] font-black text-white whitespace-nowrap shadow">🧪目標1</span>'
              : isTwinnedFirstTarget
                ? '<span class="absolute -bottom-1.5 left-1/2 -translate-x-1/2 z-30 px-1 rounded bg-rose-700 border border-rose-200 text-[7px] sm:text-[8px] font-black text-white whitespace-nowrap shadow">✨已選1</span>'
                : isTwinnedValidSecond
                  ? '<span class="absolute -bottom-1.5 left-1/2 -translate-x-1/2 z-30 px-1 rounded bg-fuchsia-600 border border-amber-200 text-[7px] sm:text-[8px] font-black text-white whitespace-nowrap shadow animate-pulse">🎯選第2</span>'
                  : isFlurrySecondTarget
                    ? '<span class="absolute -bottom-1.5 left-1/2 -translate-x-1/2 z-30 px-1 rounded bg-orange-600 border border-amber-200 text-[7px] sm:text-[8px] font-black text-white whitespace-nowrap shadow animate-pulse">👊第2拳</span>'
                    : isLongRangeTarget
                      ? '<span class="long-range-warn-badge">⚠️長距劣勢</span>'
                      : '';

          const sizeTokenScale = unit.size === 'huge'
            ? 'w-[104%] scale-125 z-20'
            : unit.size === 'large'
              ? 'w-[94%] scale-110 z-20'
              : 'w-[84%]';
          const spriteId = resolveUnitSpriteId(unit);
          const animClass = isIdleStopped
            ? (isIncap ? 'pixel-sprite-incap' : 'pixel-sprite-acted')
            : (isTurn ? 'pixel-sprite-bounce-active' : 'pixel-sprite-bounce');
          const hpBarColor = hpPct <= 25
            ? 'pixel-hp-low'
            : hpPct <= 55
              ? 'pixel-hp-mid'
              : (unit.faction === 'player' ? 'pixel-hp-ally' : 'pixel-hp-enemy');

          content.innerHTML = `${zoneIconsHtml}
            <div class="pixel-unit-token ${sizeTokenScale} ${factionBaseClass} ${isEthereal ? 'ring-2 ring-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.85)]' : statusAura} ${isDowned ? 'opacity-65 rotate-12' : isEthereal ? 'opacity-45' : isInvisible ? 'opacity-40' : ''} ${isLevitating ? '-translate-y-1.5' : ''}">
              <span class="pixel-unit-base-ring ${unit.faction === 'player' ? 'pixel-base-ally' : (unit.isBoss ? 'pixel-base-boss' : 'pixel-base-enemy')}" aria-hidden="true"></span>
              ${conditions.length ? `<span class="absolute -top-1 -left-1 z-20 flex gap-px">${conditionIcons}${extraConditions}</span>` : ''}
              ${statusBadgeHtml}
              ${multiTargetBadge}
              ${isEthereal ? '<span class="absolute -top-2 left-1/2 -translate-x-1/2 z-20 rounded bg-cyan-950 border border-cyan-400/60 px-1 text-[6px] sm:text-[7px] font-bold text-cyan-200 whitespace-nowrap">🌌以太</span>' : isLevitating ? '<span class="absolute -top-2 left-1/2 -translate-x-1/2 z-20 rounded bg-sky-950 px-1 text-[6px] sm:text-[7px] font-bold text-sky-200 whitespace-nowrap">↑10呎</span>' : ''}
              ${buildPixelSpriteImgHtml(spriteId, unit.name, `pixel-unit-sprite ${animClass}`)}
              <div class="pixel-hp-track">
                <div class="pixel-hp-fill ${hpBarColor}" style="width:${hpPct}%"></div>
              </div>
            </div>
          `;
        } else if (footprintUnit) {
          /* 多格生物的附屬佔據格：呈現連通底座微標與提示，點擊／懸停皆指向同一單位 */
          const sizeLabel = footprintUnit.size === 'huge' ? '巨型 7 格' : '大型 3 格';
          hexShape.title = `${footprintUnit.name}（${sizeLabel}佔據格）`;
          content.innerHTML = `${zoneIconsHtml}
            <div class="w-[46%] aspect-square rounded-full border ${footprintUnit.faction === 'player' ? 'border-emerald-300/65 bg-emerald-900/45 text-emerald-200/80' : 'border-rose-300/65 bg-rose-950/55 text-rose-200/80'} flex items-center justify-center pointer-events-none">
              <i class="fa-solid ${footprintUnit.icon} text-[7px] sm:text-[9px] opacity-75"></i>
            </div>
          `;
        } else {
          const flamingSphere = zonesOnTile.find(z => z.type === 'flaming_sphere');
          if (flamingSphere) {
            hexShape.title = `🔥 熾焰法球（${flamingSphere.casterName || '施法者'} · 剩 ${flamingSphere.duration} 輪）：任何生物在 1 格內結束回合受 2d6 火焰敏豁；附贈動作可移動 6 格衝撞`;
            content.innerHTML = `
              <div class="w-[66%] aspect-square rounded-full bg-gradient-to-br from-amber-300 via-orange-500 to-red-700 border-2 border-yellow-200 shadow-[0_0_14px_rgba(251,146,60,0.95)] flex items-center justify-center text-white animate-pulse pointer-events-none">
                <i class="fa-solid fa-fire-flame-curved text-[11px] sm:text-sm drop-shadow"></i>
              </div>
            `;
          } else {
            content.innerHTML = zoneIconsHtml;
          }
        }
      }

      hexShape.addEventListener('click', () => handleTileClick(x, y));
      hexShape.addEventListener('mouseenter', () => {
        battleState.hoverTile = { x, y };
        battleState.inspectedTile = { x, y };
        updateInspector(x, y);
        updateAoeHoverPreview();
      });

      tile.appendChild(hexShape);
      tile.appendChild(content);
      rowEl.appendChild(tile);
    }

    boardFragment.appendChild(rowEl);
  }

  board.replaceChildren(boardFragment);
  ensureVfxOverlay();

  board.onmouseleave = () => {
    battleState.hoverTile = null;
    updateAoeHoverPreview();
  };

  syncBoardZoomUI(false);
  updateAoeHoverPreview();
}

function clearMovePathArrowOverlay() {
  const svg = document.getElementById('board-path-overlay');
  if (svg) svg.innerHTML = '';
}

/** 繪製 GBA 經典亮藍像素折線移動箭咀（借機危險段自動切換紅閃警示箭咀） */
function renderGbaMovePathArrows(path = [], triggerSteps = []) {
  const svg = document.getElementById('board-path-overlay');
  const board = document.getElementById('battle-board');
  if (!svg || !board || !Array.isArray(path) || path.length < 2) {
    clearMovePathArrowOverlay();
    return;
  }
  const w = Math.max(1, Math.round(board.offsetWidth || board.getBoundingClientRect().width));
  const h = Math.max(1, Math.round(board.offsetHeight || board.getBoundingClientRect().height));
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);

  const points = path.map(pt => getTileCenter(pt.x, pt.y));
  if (points.some(p => !p)) {
    clearMovePathArrowOverlay();
    return;
  }

  const dangerSegSet = new Set(
    (triggerSteps || []).map(step => `${step.from.x},${step.from.y}->${step.to.x},${step.to.y}`)
  );

  const parts = [];
  // 起點小方塊錨點
  const p0 = points[0];
  parts.push(
    `<rect x="${Math.round(p0.cx - 4)}" y="${Math.round(p0.cy - 4)}" width="8" height="8" fill="#0c4a6e" stroke="#e0f2fe" stroke-width="1.5" shape-rendering="crispEdges" />`
  );

  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const segKey = `${path[i - 1].x},${path[i - 1].y}->${path[i].x},${path[i].y}`;
    const isDanger = dangerSegSet.has(segKey);
    const isLast = i === points.length - 1;

    const dx = b.cx - a.cx;
    const dy = b.cy - a.cy;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    // 終點保留箭頭尖端空間
    const endX = isLast ? b.cx - ux * 8 : b.cx;
    const endY = isLast ? b.cy - uy * 8 : b.cy;

    const borderColor = isDanger ? '#450a0a' : '#082f49';
    const fillColor = isDanger ? '#ef4444' : '#38bdf8';
    const highlightColor = isDanger ? '#fecaca' : '#e0f2fe';
    const segClass = isDanger ? 'gba-arrow-danger' : 'gba-arrow-safe';

    parts.push(
      `<g class="${segClass}">` +
      `<line x1="${a.cx.toFixed(1)}" y1="${a.cy.toFixed(1)}" x2="${endX.toFixed(1)}" y2="${endY.toFixed(1)}" stroke="${borderColor}" stroke-width="9" stroke-linecap="square" />` +
      `<line x1="${a.cx.toFixed(1)}" y1="${a.cy.toFixed(1)}" x2="${endX.toFixed(1)}" y2="${endY.toFixed(1)}" stroke="${fillColor}" stroke-width="5.5" stroke-linecap="square" />` +
      `<line x1="${a.cx.toFixed(1)}" y1="${a.cy.toFixed(1)}" x2="${endX.toFixed(1)}" y2="${endY.toFixed(1)}" stroke="${highlightColor}" stroke-width="2" stroke-dasharray="4 5" stroke-linecap="square" />` +
      `</g>`
    );

    // 轉折關節像素節點
    if (!isLast) {
      parts.push(
        `<rect x="${Math.round(b.cx - 3.5)}" y="${Math.round(b.cy - 3.5)}" width="7" height="7" fill="${fillColor}" stroke="${borderColor}" stroke-width="1.5" shape-rendering="crispEdges" />`
      );
    } else {
      // 終點 GBA 像素箭頭尖端
      const pxPerp = -uy;
      const pyPerp = ux;
      const tipX = b.cx + ux * 4;
      const tipY = b.cy + uy * 4;
      const baseX = b.cx - ux * 9;
      const baseY = b.cy - uy * 9;
      const wing = 8.5;
      const polyPts = [
        `${tipX.toFixed(1)},${tipY.toFixed(1)}`,
        `${(baseX + pxPerp * wing).toFixed(1)},${(baseY + pyPerp * wing).toFixed(1)}`,
        `${(baseX - pxPerp * wing).toFixed(1)},${(baseY - pyPerp * wing).toFixed(1)}`
      ].join(' ');
      parts.push(
        `<polygon class="${segClass}" points="${polyPts}" fill="${fillColor}" stroke="${borderColor}" stroke-width="2.2" stroke-linejoin="miter" />` +
        `<rect x="${Math.round(b.cx - 2)}" y="${Math.round(b.cy - 2)}" width="4" height="4" fill="${highlightColor}" shape-rendering="crispEdges" />`
      );
    }
  }

  svg.innerHTML = parts.join('');
}

function clearHoverOverlays() {
  clearMovePathArrowOverlay();
  for (let y = 0; y < BOARD_ROWS; y++) {
    for (let x = 0; x < BOARD_COLS; x++) {
      const el = document.getElementById(`tile-${x}-${y}`);
      if (!el) continue;
      el.classList.remove(
        'tile-heal-aoe-preview',
        'tile-friendly-warn',
        'tile-aoe-preview',
        'tile-aoe-locked',
        'tile-move-path',
        'tile-move-path-dest',
        'tile-move-path-dest-footprint',
        'tile-oa-danger',
        'tile-oa-attacker'
      );
      el.querySelectorAll('.oa-warn-badge').forEach(b => b.remove());
    }
  }
  const hintEl = document.getElementById('board-hint');
  if (hintEl && savedBoardHintBeforeHover !== null) {
    hintEl.innerHTML = savedBoardHintBeforeHover;
    savedBoardHintBeforeHover = null;
  }
}

export function updateAoeHoverPreview() {
  clearHoverOverlays();

  const currUnit = getCurrentUnit();
  if (!battleState.active || !currUnit || currUnit.faction !== 'player') return;

  /* 1. 移動模式：懸停或觸控鎖定可達藍格時顯示完整最短六角路徑 ＋ 借機攻擊紅閃警告 */
  const isManeuverAllyMove = battleState.selectedActionMode === 'maneuver_ally_move';
  if (battleState.selectedActionMode === 'move' || isManeuverAllyMove) {
    const lockedMove = battleState.lockedMoveTarget && battleState.lockedMoveTarget.mode === battleState.selectedActionMode
      ? battleState.lockedMoveTarget
      : null;
    const previewPt = lockedMove || battleState.hoverTile;
    if (!previewPt) return;
    const moveOption = battleState.reachableTiles.find(
      t => t.x === previewPt.x && t.y === previewPt.y
    );
    if (!moveOption || !Array.isArray(moveOption.path) || moveOption.path.length < 2) return;

    const movingUnit = isManeuverAllyMove
      ? battleState.units.find(u => u.uid === battleState.multiSelectState?.allyUid)
      : currUnit;
    if (!movingUnit) return;

    moveOption.path.forEach((pt, idx) => {
      if (idx === 0) return;
      const el = document.getElementById(`tile-${pt.x}-${pt.y}`);
      if (!el) return;
      el.classList.add('tile-move-path');
      if (idx === moveOption.path.length - 1) el.classList.add('tile-move-path-dest');
    });

    /* 大型（3格）／巨型（7格）生物：同步高亮停下後的完整多格佔位範圍，避免只看到單一錨點格 */
    if (movingUnit.size === 'large' || movingUnit.size === 'huge') {
      const destPt = moveOption.path[moveOption.path.length - 1];
      getFootprintTiles(destPt.x, destPt.y, movingUnit.size).forEach(fp => {
        const fpEl = document.getElementById(`tile-${fp.x}-${fp.y}`);
        if (!fpEl) return;
        if (fp.x === destPt.x && fp.y === destPt.y) {
          fpEl.classList.add('tile-move-path-dest');
        } else {
          fpEl.classList.add('tile-move-path-dest-footprint');
        }
      });
    }

    const ignoreAttackerUid = isManeuverAllyMove ? battleState.multiSelectState?.targetUid : null;
    const { attackers, triggerSteps } = getPathOpportunityEvents(movingUnit, moveOption.path, { ignoreAttackerUid });
    renderGbaMovePathArrows(moveOption.path, triggerSteps);
    if (triggerSteps.length > 0) {
      triggerSteps.forEach(step => {
        const leaveEl = document.getElementById(`tile-${step.from.x}-${step.from.y}`);
        const enterEl = document.getElementById(`tile-${step.to.x}-${step.to.y}`);
        [leaveEl, enterEl].forEach(el => {
          if (el) el.classList.add('tile-oa-danger');
        });
        if (enterEl && !enterEl.querySelector('.oa-warn-badge')) {
          const badge = document.createElement('span');
          badge.className = 'oa-warn-badge';
          badge.textContent = '⚠️ 觸發借機';
          enterEl.appendChild(badge);
        }
        getUnitOccupiedTiles(step.attacker).forEach(pt => {
          const atkEl = document.getElementById(`tile-${pt.x}-${pt.y}`);
          if (atkEl) atkEl.classList.add('tile-oa-attacker');
        });
      });

      const hintEl = document.getElementById('board-hint');
      if (hintEl) {
        if (!lockedMove && savedBoardHintBeforeHover === null) savedBoardHintBeforeHover = hintEl.innerHTML;
        const names = attackers.map(a => `【${a.name}】`).join('、');
        const confirmSuffix = lockedMove ? '（再點該格或按頂部「✅ 確認移動」執行）' : '可嘗試繞路或先執行「撤離 (Disengage)」';
        hintEl.innerHTML = `<span class="text-rose-400 font-black animate-pulse">⚠️ 借機警告：此路徑（耗 ${formatMove(moveOption.dist)} 格）將觸發 ${names} 的借機攻擊！${confirmSuffix}</span>`;
      }
    } else {
      const hintEl = document.getElementById('board-hint');
      if (hintEl) {
        if (!lockedMove && savedBoardHintBeforeHover === null) savedBoardHintBeforeHover = hintEl.innerHTML;
        const confirmSuffix = lockedMove ? ' · 再點該格或按頂部「✅ 確認移動」執行' : '（安全無借機攻擊）';
        hintEl.innerHTML = `<i class="fa-solid fa-route text-sky-300"></i> <b>移動路徑預覽</b>：消耗 <b>${formatMove(moveOption.dist)}</b> 格${confirmSuffix}`;
      }
    }
    return;
  }

  /* 2. AoE 法術／捲軸／魔法裝備範圍預覽（若已點擊鎖定落點則優先常駐顯示鎖定預覽） */
  const sk = getSelectedAoeSkill(currUnit);
  if (!sk) return;

  const locked = battleState.lockedAoeTarget && battleState.lockedAoeTarget.mode === battleState.selectedActionMode
    ? battleState.lockedAoeTarget
    : null;
  const previewCenter = locked || battleState.hoverTile;
  if (!previewCenter) return;

  const validCenter = battleState.validTargetTiles.some(t => t.x === previewCenter.x && t.y === previewCenter.y);
  if (!validCenter) return;

  const aoeTiles = getAffectedTilesForAoe(currUnit, sk, previewCenter.x, previewCenter.y);
  const isHealAoe = sk.type === 'aoe_buff';

  aoeTiles.forEach(pt => {
    const el = document.getElementById(`tile-${pt.x}-${pt.y}`);
    if (!el) return;
    if (isHealAoe) {
      el.classList.add('tile-heal-aoe-preview');
    } else {
      const occ = getUnitAt(pt.x, pt.y);
      if (occ && occ.faction === 'player' && occ.uid !== currUnit.uid && !sk.ignoreAllies) {
        el.classList.add('tile-friendly-warn');
      } else {
        el.classList.add('tile-aoe-preview');
      }
    }
  });

  if (locked) {
    const lockEl = document.getElementById(`tile-${locked.x}-${locked.y}`);
    if (lockEl) lockEl.classList.add('tile-aoe-locked');
  }
}
