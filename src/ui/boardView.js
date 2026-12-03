/** 16×16 棋盤渲染、範圍預覽與格子點擊。 */
import { beginActionUndoCapture, checkBattleOutcome, endCurrentUnitTurn, executePlayerAbilityOnTile, finishActionUndoCapture, finishPlayerStep, resolveSingleAttack, selectActionMode, triggerZoneEffectsOnUnit } from '../core/combat.js';
import { sleep } from '../core/dice.js';
import { getEffectiveMaxHp, getUnitConditions } from '../core/conditions.js';
import { canMakeFiveFootMeleeAttack, chebyshevDist, getAffectedTilesForAoe, getPathOpportunityAttackers, hasLineOfSight } from '../core/geometry.js';
import { battleState, getCurrentUnit, getPillarAt, getUnitAt, isPillar } from '../core/state.js';
import { BOARD_SIZE } from '../data/constants.js';
import { CONSUMABLES } from '../data/items.js';
import { playSfx } from './audio.js';
import { addCombatLog, renderAllBattleUI, showToast, updateInspector } from './hudView.js';

const ATTACK_SKILL_TYPES = new Set([
  'attack', 'auto_hit', 'save_dmg', 'save_status', 'aoe_save', 'aoe_attack',
  'multi_attack', 'sneak_attack', 'reckless_attack', 'frenzy_attack',
  'spiritual_weapon', 'wolf_bite', 'monk_flurry', 'twinned_attack',
  'divine_smite', 'shadow_strike', 'hex_curse'
]);
const ZONE_VISUALS = {
  moonbeam: ['zone-moonbeam', 'fa-moon', 'text-sky-200'],
  entangle: ['zone-entangle', 'fa-seedling', 'text-emerald-300'],
  darkness: ['zone-darkness', 'fa-moon', 'text-violet-200'],
  fog_cloud: ['zone-fog-cloud', 'fa-cloud', 'text-slate-200'],
  cloud_daggers: ['zone-cloud-daggers', 'fa-dagger', 'text-rose-200'],
  flaming_sphere: ['zone-flaming-sphere', 'fa-fire', 'text-orange-200']
};

function getSelectedAoeSkill(unit) {
  if (!unit) return null;
  const mode = battleState.selectedActionMode;
  if (mode?.startsWith('skill:')) {
    const sk = unit.skills.find(skill => `skill:${skill.id}` === mode);
    if (sk && (sk.aoeShape || ['aoe_save', 'aoe_buff', 'aoe_attack'].includes(sk.type))) {
      return sk;
    }
    return null;
  }
  if (mode === 'consumable:scroll_fireball') {
    return CONSUMABLES.scroll_fireball;
  }
  return null;
}

function getAttackRangeTiles(unit) {
  const mode = battleState.selectedActionMode;
  let attack;
  if (mode === 'basic' || mode === 'extra_attack' || mode === 'offhand_attack') {
    attack = mode === 'offhand_attack' ? unit.offhandAttack : unit.basicAttack;
  } else if (mode?.startsWith('skill:')) {
    attack = unit.skills.find(skill => `skill:${skill.id}` === mode);
    if (!attack || !ATTACK_SKILL_TYPES.has(attack.type)) return new Set();
  } else if (mode === 'consumable:scroll_fireball') {
    attack = CONSUMABLES.scroll_fireball;
  } else {
    return new Set();
  }
  if (!attack || attack.aoeShape ||
    ['aoe_save', 'aoe_buff', 'aoe_attack'].includes(attack.type)) return new Set();

  const range = attack.range ?? 1;
  const ignoresLineOfSight = range <= 1 || attack.ignoreCover ||
    attack.type === 'aoe_attack' ||
    ['cone15', 'cone30', 'cube15_self', 'line30', 'line60', 'line100'].includes(attack.aoeShape);
  const tiles = new Set();
  for (let x = 0; x < BOARD_SIZE; x++) {
    for (let y = 0; y < BOARD_SIZE; y++) {
      if (x === unit.x && y === unit.y) continue;
      if (chebyshevDist(unit.x, unit.y, x, y) > range) continue;
      const target = getUnitAt(x, y);
      if (target && !canMakeFiveFootMeleeAttack(unit, target, attack)) continue;
      if (!target && !canMakeFiveFootMeleeAttack(unit, null, attack)) continue;
      if (!ignoresLineOfSight && !hasLineOfSight(unit.x, unit.y, x, y)) continue;
      tiles.add(`${x},${y}`);
    }
  }
  return tiles;
}

export async function handleTileClick(x, y) {
  if (!battleState.active || battleState.isAnimating) return;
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
    if (!moveOption) return;

    if (movingUnit.statuses.some(s => s.rooted)) {
      showToast(`${movingUnit.name} 目前被束縛，無法移動！`);
      return;
    }

    const undoDiceCount = beginActionUndoCapture();
    battleState.isAnimating = true;
    try {
      const oaAttackers = getPathOpportunityAttackers(movingUnit, moveOption.path)
        .filter(defender => !isManeuverAllyMove || defender.uid !== maneuverSelection.targetUid);
      movingUnit.x = moveOption.x;
      movingUnit.y = moveOption.y;
      if (!isManeuverAllyMove) {
        movingUnit.remainingMove = Math.max(0, Math.round((movingUnit.remainingMove - moveOption.dist) * 10) / 10);
        battleState.units.forEach(candidate => {
          const gaze = candidate.statuses?.find(status =>
            status.id === 'hypnotic_gaze' && status.sourceUid === movingUnit.uid
          );
          if (gaze && chebyshevDist(movingUnit.x, movingUnit.y, candidate.x, candidate.y) > 1) {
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
        if (!battleState.active || movingUnit.hp <= 0 || movingUnit.isDead) break;
        if (!defender.hasReaction || defender.hp <= 0 || defender.isDead) continue;

        defender.hasReaction = false;
        const oaSpec = defender.attack || defender.basicAttack || {
          name: '近戰借機攻擊', range: 1, atkMod: 4, diceCount: 1, diceSides: 6, dmgMod: 2, dmgType: '揮砍'
        };
        addCombatLog(
          `<span class="text-rose-400 font-bold">⚡ 觸發借機攻擊！</span>【${movingUnit.name}】離開【${defender.name}】的近戰觸及範圍，【${defender.name}】消耗反應揮刀攔截！`,
          'border-rose-500 bg-rose-950/35'
        );
        await resolveSingleAttack(defender, movingUnit, { ...oaSpec, name: `${oaSpec.name} (借機)` }, false, false);
        renderAllBattleUI();
        await sleep(320);
        if (checkBattleOutcome()) return;
        if (movingUnit.hp <= 0 || movingUnit.isDead) {
          setTimeout(() => {
            if (battleState.active && getCurrentUnit()?.uid === unit.uid) endCurrentUnitTurn();
          }, 0);
          return;
        }
      }

      triggerZoneEffectsOnUnit(movingUnit, '移動踏入領域');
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
      battleState.isAnimating = false;
      finishActionUndoCapture(undoDiceCount);
      if (battleState.active) renderAllBattleUI();
    }
    return;
  }

  const isValidTarget = battleState.validTargetTiles.some(t => t.x === x && t.y === y);
  if (!isValidTarget) {
    showToast('目標不在有效射程或視線內！');
    return;
  }

  const skillId = battleState.selectedActionMode?.startsWith('skill:')
    ? battleState.selectedActionMode.slice(6)
    : null;
  const selectedSkill = unit.skills.find(skill => skill.id === skillId);
  const isContinuingMultiBuffSelection = selectedSkill?.type === 'multi_buff' &&
    battleState.multiSelectState?.skillId === selectedSkill.id;
  const undoDiceCount = isContinuingMultiBuffSelection ? null : beginActionUndoCapture();
  battleState.isAnimating = true;
  try {
    await executePlayerAbilityOnTile(unit, x, y);
  } finally {
    battleState.isAnimating = false;
    if (undoDiceCount !== null) finishActionUndoCapture(undoDiceCount);
    if (battleState.active) renderAllBattleUI();
  }
}

/* =====================================================================
   六、棋盤、先攻條與操作面板渲染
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
  if (unit.statuses.some(s => s.id === 'restrained' || s.id === 'wild_wolf' || s.id === 'prone')) {
    return 'ring-2 ring-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]';
  }
  return 'ring-1 ring-sky-300';
}

export function renderBoard() {
  const board = document.getElementById('battle-board');
  if (!board) return;
  board.innerHTML = '';

  const currUnit = getCurrentUnit();
  const selectedAoeSkill = currUnit?.faction === 'player'
    ? getSelectedAoeSkill(currUnit)
    : null;
  const attackRangeTiles = currUnit?.faction === 'player' && !selectedAoeSkill
    ? getAttackRangeTiles(currUnit)
    : new Set();

  for (let y = 0; y < BOARD_SIZE; y++) {
    for (let x = 0; x < BOARD_SIZE; x++) {
      const tile = document.createElement('div');
      tile.id = `tile-${x}-${y}`;
      const isAlt = (x + y) % 2 === 1;
      tile.className = `relative flex items-center justify-center border border-slate-800/40 transition-colors ${
        isAlt ? 'bg-slate-900/80' : 'bg-slate-950/80'
      }`;

      const zonesOnTile = battleState.activeZones.filter(zone =>
        zone.tiles.some(pt => pt.x === x && pt.y === y)
      );
      const zoneOverlayHtml = zonesOnTile.map(zone => {
        const visual = ZONE_VISUALS[zone.type];
        if (!visual) return '';
        tile.classList.add(visual[0]);
        return `<i class="fa-solid ${visual[1]} ${visual[2]} text-[8px] pointer-events-none"></i>`;
      }).join('');
      const zoneIconsHtml = zoneOverlayHtml
        ? `<span class="absolute bottom-0.5 left-0.5 z-20 flex gap-0.5 pointer-events-none">${zoneOverlayHtml}</span>`
        : '';

      if (battleState.reachableTiles.some(t => t.x === x && t.y === y)) {
        tile.classList.add('tile-move');
      }
      if (attackRangeTiles.has(`${x},${y}`)) {
        tile.classList.add('tile-attack-range');
      }
      if (battleState.validTargetTiles.some(t => t.x === x && t.y === y)) {
        if (selectedAoeSkill) {
          tile.classList.add('tile-aoe-aimable');
        } else {
          const occupant = getUnitAt(x, y);
          const isFriendlyPlacement = battleState.selectedActionMode === 'skill:w_minor_conjuration';
          if (isFriendlyPlacement || (occupant && occupant.faction === 'player')) {
            tile.classList.add('tile-heal');
          } else {
            tile.classList.add('tile-attack');
          }
        }
      }

      const pillar = getPillarAt(x, y);
      if (pillar) {
        if (pillar.isConjuredObstacle) {
          tile.innerHTML = `<div class="w-[72%] h-[72%] rounded-md bg-gradient-to-br from-sky-700/90 to-indigo-900/95 border border-sky-300/75 flex items-center justify-center text-sky-200 shadow-[0_0_8px_rgba(56,189,248,0.45)]" title="微型召喚障礙物（${pillar.conjuredByName || '法師'} · 提供半掩體 +2 AC）"><i class="fa-solid fa-cube text-[10px] sm:text-xs"></i></div>`;
        } else {
          tile.innerHTML = `<div class="w-[72%] h-[72%] rounded-md bg-gradient-to-br from-slate-600 to-slate-800 border border-amber-500/35 flex items-center justify-center text-slate-300 shadow-inner" title="戰術石柱（提供掩體）"><i class="fa-solid fa-monument text-[10px] sm:text-xs"></i></div>`;
        }
      } else {
        const unit = battleState.units.find(u => !u.isDead && u.x === x && u.y === y);
        if (unit) {
          const isTurn = currUnit && currUnit.uid === unit.uid;
          const isDowned = unit.faction === 'player' && unit.hp <= 0;
          const conditions = getUnitConditions(unit);
          const hpPct = Math.max(0, Math.min(100, Math.round((unit.hp / getEffectiveMaxHp(unit)) * 100)));
          const tokenBg = unit.faction === 'player'
            ? (unit.tokenBg || 'from-sky-600 to-blue-900 border-sky-300')
            : (unit.isBoss ? 'from-rose-700 to-red-950 border-amber-300' : 'from-rose-600 to-rose-900 border-rose-300');
          const isLevitating = unit.statuses.some(status => status.id === 'levitate');
          const statusAura = isTurn ? 'ring-2 ring-amber-300 scale-105' : isLevitating
            ? 'ring-2 ring-sky-300 shadow-[0_0_10px_rgba(125,211,252,0.8)]'
            : getUnitStatusAuraClass(unit);
          const isInvisible = unit.statuses.some(status => status.id === 'invisibility');
          const statusCount = unit.statuses.length;
          const statusBadgeHtml = statusCount > 0
            ? `<span class="absolute -top-1 -right-1 px-1 rounded-full bg-slate-950 border border-amber-300 text-[8px] font-black text-amber-200 leading-tight">${statusCount}</span>`
            : '';
          const conditionIcons = conditions.slice(0, 3).map(condition =>
            `<span class="w-3 h-3 rounded-full bg-slate-950/95 border ${condition.color} flex items-center justify-center" title="${condition.name}${condition.level ? ` ${condition.level} 級` : ''}"><i class="fa-solid ${condition.icon} text-[6px]"></i></span>`
          ).join('');
          const extraConditions = conditions.length > 3
            ? `<span class="w-3 h-3 rounded-full bg-slate-950 border border-slate-500 text-[6px] text-white flex items-center justify-center">+${conditions.length - 3}</span>`
            : '';
          tile.title = conditions.length
            ? `${unit.name}：${conditions.map(condition => `${condition.name}${condition.level ? ` ${condition.level} 級` : ''}`).join('、')}`
            : unit.name;

          tile.innerHTML = `${zoneIconsHtml}
            <div class="w-[82%] h-[82%] rounded-lg bg-gradient-to-br ${tokenBg} border ${statusAura} ${isDowned ? 'opacity-65 rotate-12' : isInvisible ? 'opacity-35' : ''} ${isLevitating ? '-translate-y-2' : ''} flex flex-col items-center justify-center text-white shadow relative pointer-events-none">
              ${conditions.length ? `<span class="absolute -top-1 -left-1 flex gap-px">${conditionIcons}${extraConditions}</span>` : ''}
              ${statusBadgeHtml}
              ${isLevitating ? '<span class="absolute -top-2 left-1/2 -translate-x-1/2 rounded bg-sky-950 px-1 text-[7px] font-bold text-sky-200">↑10呎</span>' : ''}
              <i class="fa-solid ${unit.icon} text-[11px] sm:text-sm"></i>
              <div class="w-[85%] h-1 bg-black/70 rounded-full overflow-hidden mt-0.5">
                <div class="h-full ${unit.faction === 'player' ? 'bg-emerald-400' : 'bg-rose-400'}" style="width:${hpPct}%"></div>
              </div>
            </div>
          `;
        } else {
          tile.innerHTML = zoneIconsHtml;
        }
      }

      tile.addEventListener('click', () => handleTileClick(x, y));
      tile.addEventListener('mouseenter', () => {
        battleState.hoverTile = { x, y };
        updateInspector(x, y);
        updateAoeHoverPreview();
      });

      board.appendChild(tile);
    }
  }
  updateAoeHoverPreview();
}

export function updateAoeHoverPreview() {
  for (let y = 0; y < BOARD_SIZE; y++) {
    for (let x = 0; x < BOARD_SIZE; x++) {
      const el = document.getElementById(`tile-${x}-${y}`);
      if (el) {
        el.classList.remove('tile-heal-aoe-preview', 'tile-friendly-warn', 'tile-aoe-preview');
      }
    }
  }

  const currUnit = getCurrentUnit();
  if (!battleState.active || !battleState.hoverTile || !currUnit || currUnit.faction !== 'player') return;
  const sk = getSelectedAoeSkill(currUnit);
  if (!sk) return;

  const validHover = battleState.validTargetTiles.some(t => t.x === battleState.hoverTile.x && t.y === battleState.hoverTile.y);
  if (!validHover) return;

  const aoeTiles = getAffectedTilesForAoe(currUnit, sk, battleState.hoverTile.x, battleState.hoverTile.y);
  const isHealAoe = sk.type === 'aoe_buff';

  aoeTiles.forEach(pt => {
    const el = document.getElementById(`tile-${pt.x}-${pt.y}`);
    if (!el) return;
    if (isHealAoe) {
      el.classList.add('tile-heal-aoe-preview');
    } else {
      const occ = getUnitAt(pt.x, pt.y);
      if (occ && occ.faction === 'player' && occ.uid !== currUnit.uid) {
        el.classList.add('tile-friendly-warn');
      } else {
        el.classList.add('tile-aoe-preview');
      }
    }
  });
}
