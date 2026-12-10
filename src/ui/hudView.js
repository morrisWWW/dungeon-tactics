/** 先攻條、骰盅、檢視器、行動面板與戰鬥日誌。 */
import {
  canUseCampaignConsumable,
  canUseSkill,
  cancelCurrentConcentration,
  cancelPendingMultiSelect,
  confirmAcidSplashSingle,
  getActiveMagicItemActions,
  getAdjacentSleepyAllies,
  getEffectiveAC,
  getHeroAttacksRemaining,
  getSustainableSpellActions,
  hasGreatWeaponMasterFeat,
  hasSharpshooterFeat,
  hasUndoableAction,
  isQuickenedSpellCast,
  requestEndCurrentUnitTurn,
  selectActionMode,
  skipExtraAttack,
  toggleGreatWeaponMasterMode,
  toggleSharpshooterMode,
  toggleSorcererMetamagic,
  undoPlayerMove,
  useCampaignConsumable
} from '../core/combat.js';
import { campaignState } from '../core/campaignState.js';
import { getEffectiveMaxHp, getEffectiveSpeed, getUnitConditions, hasCondition, isIncapacitated, isMovementDisabled } from '../core/conditions.js';
import { evaluateLineAndCoverBetweenUnits, formatMove, getAffectedTilesForAoe, getAoeRotationLabel, getAoeShapeLabel, getPathOpportunityEvents, getUnitDistance, isRotatableAoeShape } from '../core/geometry.js';
import { battleState, getCurrentUnit, getOccupyingUnitAt, getPillarAt, getUnitAt } from '../core/state.js';
import { CONSUMABLES } from '../data/items.js';
import { SORCERER_METAMAGICS, sortSkillsBySpellLevel } from '../data/classRules.js';
import { cancelLockedAoePreview, cancelLockedMovePreview, confirmLockedAoeCast, confirmLockedMove, getSelectedAoeSkill, isDirectionalSelfAoeShape, renderBoard, rotateAoeDirection } from './boardView.js';
import { bindLongPress, closeSkillDetailModal, openSkillDetailModal, toggleRulesModal } from './modals.js';
import { toggleClassCompendiumModal } from './classCompendiumModal.js';
import { isPauseMenuOpen, togglePauseMenu, toggleSystemSettingsModal } from './desktopMenu.js';
import { buildPixelSpriteImgHtml, resolveUnitSpriteId } from './pixelSprites.js';
import { buildLayeredPortraitImgHtml } from './pixelPortraits.js';
import {
  closePrepDifficultyVaultModal,
  closePrepSpellPickerModal,
  renderDifficultyButtons,
  renderPrepCards,
  stepPrepSlot
} from './prepView.js';
import { closePreBattlePrepModal } from './preBattlePrepModal.js';
import { spawnPixelFloatingText } from './vfxEngine.js';

const HOTBAR_TAB_ORDER = ['basic', 'class', 'spells', 'items'];
let activeHotbarTab = 'basic';
let lastHotbarUnitUid = null;
let combatLogExpanded = false;
let idleD20HideTimer = null;
let lastRenderedD20SummaryRef = null;
let idleD20DismissedRef = null;

export function selectHotbarTab(tabKey) {
  if (!HOTBAR_TAB_ORDER.includes(tabKey)) return;
  activeHotbarTab = tabKey;
  hideHotbarTooltip();
  if (battleState.active) {
    renderActiveUnitPanel({ popD20Die: false });
  }
}

export function cycleHotbarTab() {
  const idx = HOTBAR_TAB_ORDER.indexOf(activeHotbarTab);
  activeHotbarTab = HOTBAR_TAB_ORDER[(idx + 1) % HOTBAR_TAB_ORDER.length];
  hideHotbarTooltip();
  if (battleState.active) {
    renderActiveUnitPanel({ popD20Die: false });
  }
}

export function toggleCombatLogExpand(force) {
  combatLogExpanded = typeof force === 'boolean' ? force : !combatLogExpanded;
  const shell = document.getElementById('combat-log-shell');
  const btn = document.getElementById('btn-toggle-log');
  if (shell) {
    shell.classList.toggle('combat-log-expanded', combatLogExpanded);
    shell.classList.toggle('combat-log-collapsed', !combatLogExpanded);
  }
  if (btn) {
    btn.textContent = combatLogExpanded ? '📜 收摺 (L) ▼' : '📜 日誌 (L) ▲';
  }
  const list = document.getElementById('combat-log-list');
  if (list) list.scrollTop = list.scrollHeight;
}

export function dismissIdleD20Banner() {
  clearTimeout(idleD20HideTimer);
  idleD20DismissedRef = battleState.lastD20Summary || true;
  const panel = document.getElementById('d20-resolution-panel');
  if (panel && !battleState.pendingRollResolution && !battleState.lockedAoeTarget && !battleState.lockedMoveTarget) {
    panel.classList.add('hidden');
  }
}

function hideHotbarTooltip() {
  const tip = document.getElementById('hotbar-tooltip');
  if (tip) tip.classList.add('hidden');
}

function showHotbarTooltip(htmlContent) {
  const tip = document.getElementById('hotbar-tooltip');
  if (!tip || !htmlContent) return;
  tip.innerHTML = htmlContent;
  tip.classList.remove('hidden');
}

export function showToast(msg) {
  const box = document.getElementById('toast-box');
  document.getElementById('toast-msg').textContent = msg;
  box.classList.remove('opacity-0');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => box.classList.add('opacity-0'), 2300);
}

export function formatStatusDuration(s) {
  if (!s || typeof s.duration !== 'number') return '';
  if (s.id === 'prone' || s.prone) return '消耗半速起身';
  if (s.duration >= 150) return '持續至整場戰鬥 (延時翻倍)';
  if (s.duration >= 50) return '持續至整場戰鬥';
  return `剩 ${s.duration} 輪`;
}

function formatResponsiveSkillLabel(name = '') {
  const match = String(name).match(/^(.+?)\s*(\([^)]*[A-Za-z][^)]*\))$/);
  if (!match) return name;
  return `${match[1]}<span class="hidden sm:inline"> ${match[2]}</span>`;
}

export function updateD20Display(dieVal, title, formula, outcome, isPositive = false, isNegative = false) {
  battleState.lastD20Summary = {
    dieVal,
    title,
    formula,
    outcome,
    isPositive,
    isNegative
  };
  renderD20ResolutionPanel(true);
}

const INTERVENTION_TONE_CLASSES = {
  amber: 'bg-amber-500/20 hover:bg-amber-500/35 border-amber-400/70 text-amber-100',
  sky: 'bg-sky-500/20 hover:bg-sky-500/35 border-sky-400/70 text-sky-100',
  emerald: 'bg-emerald-500/20 hover:bg-emerald-500/35 border-emerald-400/70 text-emerald-100',
  purple: 'bg-purple-500/20 hover:bg-purple-500/35 border-purple-400/70 text-purple-100',
  rose: 'bg-rose-500/20 hover:bg-rose-500/35 border-rose-400/70 text-rose-100',
  slate: 'bg-slate-800/90 hover:bg-slate-700 border-slate-600 text-slate-200'
};

let lastRenderedPendingRef = null;

export function renderD20ResolutionPanel(popDie = false) {
  const panel = document.getElementById('d20-resolution-panel');
  const badgeEl = document.getElementById('d20-status-badge');
  const dieLabelEl = document.getElementById('d20-die-label');
  const numEl = document.getElementById('d20-number');
  const boxEl = document.getElementById('d20-die-box');
  const titleEl = document.getElementById('d20-title');
  const formEl = document.getElementById('d20-formula');
  const outEl = document.getElementById('d20-outcome');
  const actionsWrap = document.getElementById('d20-interventions');
  const confirmRow = document.getElementById('d20-confirm-row');
  const dismissBtn = document.getElementById('btn-d20-dismiss-last');
  if (!panel || !numEl || !boxEl) return;

  const setBannerVisible = (accentClass = 'border-amber-400', showDismiss = false) => {
    panel.className = `hud-float hud-d20-banner retro-box retro-panel-navy px-3.5 py-2.5 ${accentClass}`;
    panel.classList.remove('hidden');
    if (dismissBtn) dismissBtn.classList.toggle('hidden', !showDismiss);
  };

  const pending = battleState.pendingRollResolution;
  if (pending) {
    clearTimeout(idleD20HideTimer);
    if (pending === lastRenderedPendingRef) {
      panel.classList.remove('hidden');
      if (popDie) {
        boxEl.classList.remove('dice-pop');
        void boxEl.offsetWidth;
        boxEl.classList.add('dice-pop');
      }
      return;
    }
    lastRenderedPendingRef = pending;
    setBannerVisible('!border-amber-400 ring-2 ring-amber-400/45', false);
    if (badgeEl) {
      badgeEl.textContent = pending.badgeText || '等待確認結算';
      badgeEl.className = 'text-[10px] font-black px-2 py-0.5 rounded bg-amber-500/25 border border-amber-400 text-amber-200 animate-pulse';
    }
    if (dieLabelEl) dieLabelEl.textContent = pending.dieLabel || '1D20';
    numEl.textContent = String(pending.dieValue ?? '--');
    const dieColor = pending.dieTone === 'crit'
      ? 'text-amber-300'
      : pending.dieTone === 'fumble'
        ? 'text-rose-400'
        : pending.dieTone === 'positive'
          ? 'text-emerald-300'
          : pending.dieTone === 'negative'
            ? 'text-rose-300'
            : 'text-white';
    numEl.className = `font-fantasy text-lg font-black leading-none ${dieColor}`;
    if (popDie) {
      boxEl.classList.remove('dice-pop');
      void boxEl.offsetWidth;
      boxEl.classList.add('dice-pop');
    }
    titleEl.textContent = pending.title || '擲骰待確認';
    if (pending.formulaHtml) {
      formEl.innerHTML = pending.formulaHtml;
    } else {
      formEl.textContent = pending.formula || '';
    }
    outEl.textContent = pending.outcomeText || '';
    outEl.className = `text-[11px] font-black ${
      pending.outcomeTone === 'positive'
        ? 'text-emerald-300'
        : pending.outcomeTone === 'negative'
          ? 'text-rose-400'
          : 'text-amber-200'
    }`;

    const actions = pending.actions || [];
    const actionGroups = Array.isArray(pending.actionGroups) && pending.actionGroups.length > 0
      ? pending.actionGroups
      : (actions.length > 0
        ? [{ heading: pending.actionsHeading || '⚡ 可介入之反應／骰子技能（點擊即時重算預覽）：', actions }]
        : []);
    if (actionsWrap) {
      actionsWrap.innerHTML = '';
      if (actionGroups.length > 0) {
        actionsWrap.classList.remove('hidden');
        actionGroups.forEach(group => {
          if (!group?.actions?.length) return;
          const groupWrap = document.createElement('div');
          groupWrap.className = 'space-y-1.5';
          if (group.heading) {
            const heading = document.createElement('div');
            heading.className = 'text-[10px] font-bold text-amber-300/90';
            heading.textContent = group.heading;
            groupWrap.appendChild(heading);
          }
          const list = document.createElement('div');
          list.className = 'flex flex-wrap gap-1.5';
          group.actions.forEach(action => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.disabled = Boolean(action.disabled);
            const toneCls = INTERVENTION_TONE_CLASSES[action.tone] || INTERVENTION_TONE_CLASSES.amber;
            const activeRing = action.active === true ? ' ring-2 ring-amber-300 font-black shadow-md' : '';
            const disabledCls = action.disabled ? ' opacity-40 cursor-not-allowed' : '';
            btn.className = `px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition active:scale-95 ${toneCls}${activeRing}${disabledCls}`;
            btn.textContent = action.label;
            btn.addEventListener('click', () => {
              if (!action.disabled && typeof action.onClick === 'function') action.onClick();
            });
            list.appendChild(btn);
          });
          groupWrap.appendChild(list);
          actionsWrap.appendChild(groupWrap);
        });
      } else {
        actionsWrap.classList.add('hidden');
      }
    }

    if (confirmRow) {
      confirmRow.innerHTML = '';
      const buttons = pending.confirmButtons || [];
      if (buttons.length > 0) {
        confirmRow.classList.remove('hidden');
        buttons.forEach(btnSpec => {
          const btn = document.createElement('button');
          btn.type = 'button';
          const style = btnSpec.tone === 'cancel'
            ? 'px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold text-xs transition'
            : btnSpec.tone === 'sky'
              ? 'px-4 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs shadow transition active:scale-95'
              : btnSpec.tone === 'amber'
                ? 'px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow transition active:scale-95'
                : 'px-4 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-xs sm:text-sm shadow-lg shadow-emerald-500/20 transition active:scale-95';
          btn.className = style;
          btn.textContent = btnSpec.label;
          btn.addEventListener('click', () => {
            if (typeof btnSpec.onClick === 'function') btnSpec.onClick();
          });
          confirmRow.appendChild(btn);
        });
      } else {
        confirmRow.classList.add('hidden');
      }
    }
    return;
  }

  lastRenderedPendingRef = null;
  const currUnit = getCurrentUnit();
  const lockedAoe = battleState.active &&
    currUnit?.faction === 'player' &&
    battleState.lockedAoeTarget &&
    battleState.lockedAoeTarget.mode === battleState.selectedActionMode
    ? battleState.lockedAoeTarget
    : null;
  const lockedAoeSkill = lockedAoe ? getSelectedAoeSkill(currUnit) : null;
  if (lockedAoe && lockedAoeSkill) {
    const aoeTiles = getAffectedTilesForAoe(currUnit, lockedAoeSkill, lockedAoe.x, lockedAoe.y);
    const isHealAoe = lockedAoeSkill.type === 'aoe_buff';
    const seenUids = new Set();
    const enemiesHit = [];
    const alliesHit = [];
    aoeTiles.forEach(pt => {
      const occ = getUnitAt(pt.x, pt.y);
      if (!occ || occ.isDead || occ.hp <= 0 || seenUids.has(occ.uid)) return;
      seenUids.add(occ.uid);
      if (occ.faction === currUnit.faction) {
        if (isHealAoe || occ.uid !== currUnit.uid) alliesHit.push(occ);
      } else {
        enemiesHit.push(occ);
      }
    });

    const skName = lockedAoeSkill.name || '範圍法術';
    const isCubeRot = isRotatableAoeShape(lockedAoeSkill.aoeShape);
    const isDirRot = isDirectionalSelfAoeShape(lockedAoeSkill.aoeShape);
    const canRotate = isCubeRot || isDirRot;

    clearTimeout(idleD20HideTimer);
    setBannerVisible('!border-amber-400 ring-2 ring-amber-400/45', false);
    if (badgeEl) {
      badgeEl.textContent = '🎯 範圍預覽鎖定';
      badgeEl.className = 'text-[10px] font-black px-2 py-0.5 rounded bg-amber-500/25 border border-amber-400 text-amber-200 animate-pulse';
    }
    if (dieLabelEl) dieLabelEl.textContent = 'AOE';
    numEl.textContent = `${aoeTiles.length}格`;
    numEl.className = 'font-fantasy text-base font-black leading-none text-amber-300';
    titleEl.textContent = `${currUnit.name} · 《${skName}》（${getAoeShapeLabel(lockedAoeSkill.aoeShape)}）`;

    const summaryParts = [`目標格 <b>(${lockedAoe.x + 1}, ${lockedAoe.y + 1})</b> · 涵蓋 <b>${aoeTiles.length}</b> 格`];
    if (isHealAoe) {
      const names = alliesHit.map(u => u.name.split(' · ')[0]).join('、');
      summaryParts.push(alliesHit.length
        ? `<span class="text-emerald-300 font-bold">💚 預計加持友軍 (${alliesHit.length})：${names}</span>`
        : '<span class="text-slate-400">範圍內目前無友軍</span>');
    } else {
      const eNames = enemiesHit.map(u => u.name.split(' · ')[0]).join('、');
      summaryParts.push(enemiesHit.length
        ? `<span class="text-rose-300 font-bold">🎯 預計命中敵軍 (${enemiesHit.length})：${eNames}</span>`
        : '<span class="text-slate-400">範圍內目前無敵軍</span>');
      if (!lockedAoeSkill.ignoreAllies && alliesHit.length > 0) {
        const aNames = alliesHit.map(u => u.name.split(' · ')[0]).join('、');
        summaryParts.push(`<span class="text-amber-300 font-black">⚠️ 波及友軍 (${alliesHit.length})：${aNames}</span>`);
      }
    }
    formEl.innerHTML = summaryParts.join(' · ');
    outEl.textContent = `點擊棋盤其他高亮格可微調落點${canRotate ? '，可按 R 或點按鈕旋轉範圍方向' : ''}；按下「✅ 確認施放」才消耗資源並結算。`;
    outEl.className = 'text-[11px] font-bold text-amber-200';

    if (actionsWrap) {
      actionsWrap.innerHTML = '';
      if (canRotate) {
        actionsWrap.classList.remove('hidden');
        const list = document.createElement('div');
        list.className = 'flex flex-wrap gap-1.5';
        const rotBtn = document.createElement('button');
        rotBtn.type = 'button';
        rotBtn.className = 'px-3 py-1.5 rounded-lg border text-[11px] font-black transition active:scale-95 bg-amber-500/20 hover:bg-amber-500/35 border-amber-400/70 text-amber-100';
        rotBtn.textContent = isCubeRot
          ? `🔄 旋轉範圍方向 ${getAoeRotationLabel()} (R)`
          : '🔄 旋轉範圍方向 (順時針 60° · R)';
        rotBtn.addEventListener('click', () => rotateAoeDirection());
        list.appendChild(rotBtn);
        actionsWrap.appendChild(list);
      } else {
        actionsWrap.classList.add('hidden');
      }
    }

    if (confirmRow) {
      confirmRow.innerHTML = '';
      confirmRow.classList.remove('hidden');
      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.className = 'px-4 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-xs sm:text-sm shadow-lg shadow-emerald-500/20 transition active:scale-95';
      confirmBtn.textContent = `✅ 確認施放《${skName}》`;
      confirmBtn.addEventListener('click', () => confirmLockedAoeCast());
      confirmRow.appendChild(confirmBtn);

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold text-xs transition active:scale-95';
      cancelBtn.textContent = '↩️ 取消／重選';
      cancelBtn.addEventListener('click', () => cancelLockedAoePreview());
      confirmRow.appendChild(cancelBtn);
    }
    return;
  }

  const lockedMove = battleState.active &&
    currUnit?.faction === 'player' &&
    battleState.lockedMoveTarget &&
    battleState.lockedMoveTarget.mode === battleState.selectedActionMode
    ? battleState.lockedMoveTarget
    : null;
  if (lockedMove) {
    const moveOption = battleState.reachableTiles.find(t => t.x === lockedMove.x && t.y === lockedMove.y);
    if (moveOption) {
      const isManeuverAllyMove = battleState.selectedActionMode === 'maneuver_ally_move';
      const movingUnit = isManeuverAllyMove
        ? battleState.units.find(u => u.uid === battleState.multiSelectState?.allyUid)
        : currUnit;
      const ignoreAttackerUid = isManeuverAllyMove ? battleState.multiSelectState?.targetUid : null;
      const { attackers } = movingUnit
        ? getPathOpportunityEvents(movingUnit, moveOption.path || [], { ignoreAttackerUid })
        : { attackers: [] };
      const hasOa = attackers.length > 0;
      clearTimeout(idleD20HideTimer);
      setBannerVisible(hasOa ? '!border-rose-400 ring-2 ring-rose-400/45' : '!border-sky-400 ring-2 ring-sky-400/40', false);
      if (badgeEl) {
        badgeEl.textContent = hasOa ? '⚠️ 路徑含借機警告' : '🚶 移動路徑鎖定';
        badgeEl.className = hasOa
          ? 'text-[10px] font-black px-2 py-0.5 rounded bg-rose-500/25 border border-rose-400 text-rose-200 animate-pulse'
          : 'text-[10px] font-black px-2 py-0.5 rounded bg-sky-500/25 border border-sky-400 text-sky-200';
      }
      if (dieLabelEl) dieLabelEl.textContent = 'MOVE';
      numEl.textContent = `${formatMove(moveOption.dist)}格`;
      numEl.className = `font-fantasy text-base font-black leading-none ${hasOa ? 'text-rose-300' : 'text-sky-300'}`;
      titleEl.textContent = `${(movingUnit || currUnit).name} · 移動至 (${lockedMove.x + 1}, ${lockedMove.y + 1})`;
      formEl.innerHTML = hasOa
        ? `消耗 <b>${formatMove(moveOption.dist)}</b> 格 · <span class="text-rose-300 font-black">⚠️ 將觸發 ${attackers.map(a => `【${a.name.split(' · ')[0]}】`).join('、')} 借機攻擊！</span>`
        : `消耗 <b>${formatMove(moveOption.dist)}</b> 格 · <span class="text-emerald-300 font-bold">安全路徑（無借機攻擊）</span>`;
      outEl.textContent = '再點一次黃色目標格，或按下「✅ 確認移動」執行；點其他藍格可改選路徑。';
      outEl.className = `text-[11px] font-bold ${hasOa ? 'text-rose-200' : 'text-sky-200'}`;

      if (actionsWrap) {
        actionsWrap.classList.add('hidden');
        actionsWrap.innerHTML = '';
      }
      if (confirmRow) {
        confirmRow.innerHTML = '';
        confirmRow.classList.remove('hidden');
        const confirmBtn = document.createElement('button');
        confirmBtn.type = 'button';
        confirmBtn.className = hasOa
          ? 'px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm shadow transition active:scale-95'
          : 'px-4 py-1.5 rounded-xl bg-gradient-to-r from-sky-400 to-cyan-400 hover:from-sky-300 hover:to-cyan-300 text-slate-950 font-black text-xs sm:text-sm shadow-lg transition active:scale-95';
        confirmBtn.textContent = hasOa ? '⚠️ 仍要確認移動' : '✅ 確認移動';
        confirmBtn.addEventListener('click', () => confirmLockedMove());
        confirmRow.appendChild(confirmBtn);

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold text-xs transition active:scale-95';
        cancelBtn.textContent = '↩️ 取消';
        cancelBtn.addEventListener('click', () => cancelLockedMovePreview());
        confirmRow.appendChild(cancelBtn);
      }
      return;
    }
  }

  /* 術士《孿生法術》等待選擇第 2 目標：於 B-02 明顯標示尚未選擇第二個目標 */
  const pendingTwin = battleState.active && currUnit?.faction === 'player' && battleState.multiSelectState?.isTwinnedSecondTarget
    ? battleState.multiSelectState
    : null;
  if (pendingTwin) {
    const skName = pendingTwin.skillName || '孿生法術';
    const firstTargetShort = (pendingTwin.firstTargetName || '第 1 目標').split(' · ')[0];
    const targetKindLabel = (pendingTwin.isTwinnedBuff || pendingTwin.isTwinnedHeal) ? '另一名友軍' : '另一名敵軍';
    clearTimeout(idleD20HideTimer);
    setBannerVisible('!border-fuchsia-400 ring-2 ring-fuchsia-400/50', false);
    if (badgeEl) {
      badgeEl.textContent = '✨ 孿生法術 · 尚未選擇第 2 目標 (1/2)';
      badgeEl.className = 'text-[10px] font-black px-2 py-0.5 rounded bg-fuchsia-500/25 border border-fuchsia-300 text-fuchsia-100 animate-pulse';
    }
    if (dieLabelEl) dieLabelEl.textContent = 'TWIN';
    numEl.textContent = '1/2';
    numEl.className = 'font-fantasy text-base font-black leading-none text-fuchsia-300';
    titleEl.textContent = `《${skName}》已作用於【${firstTargetShort}】— 尚未選擇第 2 個目標！`;
    formEl.innerHTML = `<span class="text-fuchsia-200 font-bold">請點選棋盤上標示「🎯選第2」的${targetKindLabel}以完成孿生施法</span>（不可重複選取同一目標）`;
    outEl.textContent = '若想跳過第 2 目標，可點擊下方「放棄第 2 目標」。';
    outEl.className = 'text-[11px] font-bold text-amber-200';
    if (actionsWrap) {
      actionsWrap.classList.add('hidden');
      actionsWrap.innerHTML = '';
    }
    if (confirmRow) {
      confirmRow.innerHTML = '';
      confirmRow.classList.remove('hidden');
      const skipBtn = document.createElement('button');
      skipBtn.type = 'button';
      skipBtn.className = 'px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-fuchsia-400/50 text-fuchsia-200 font-bold text-xs transition active:scale-95';
      skipBtn.textContent = '↩️ 放棄第 2 目標';
      skipBtn.addEventListener('click', () => cancelPendingMultiSelect());
      confirmRow.appendChild(skipBtn);
    }
    return;
  }

  /* 武僧《疾風連擊》第 2 拳尚未施放：於 B-02 明顯提示剩餘第 2 拳 */
  const pendingFlurry = battleState.active && currUnit?.faction === 'player' &&
    (battleState.multiSelectState?.mode === 'monk_flurry_second' || (currUnit.flurryAttacksPending || 0) > 0);
  if (pendingFlurry) {
    const inFlurrySelect = battleState.selectedActionMode === 'skill:mk_flurry' && battleState.validTargetTiles.length > 0;
    clearTimeout(idleD20HideTimer);
    setBannerVisible('!border-orange-400 ring-2 ring-orange-400/50', false);
    if (badgeEl) {
      badgeEl.textContent = '👊 疾風連擊 · 尚餘第 2 拳 (1/2)';
      badgeEl.className = 'text-[10px] font-black px-2 py-0.5 rounded bg-orange-500/25 border border-orange-300 text-orange-100 animate-pulse';
    }
    if (dieLabelEl) dieLabelEl.textContent = 'FLURRY';
    numEl.textContent = '2/2';
    numEl.className = 'font-fantasy text-base font-black leading-none text-orange-300';
    titleEl.textContent = `${currUnit.name} · 《疾風連擊》第 2 拳待出招！`;
    formEl.innerHTML = inFlurrySelect
      ? '<span class="text-orange-200 font-bold">請直接點選棋盤上標示「👊第2拳」的相鄰敵軍揮出第 2 拳</span>（或先切換移動再出拳）'
      : '<span class="text-orange-200 font-bold">可先移動靠近敵軍，再點擊技能欄的「👊 疾風連擊（第 2 拳免費）」揮出第 2 拳！</span>';
    outEl.textContent = '第 2 拳無須再次消耗真氣或附贈動作。';
    outEl.className = 'text-[11px] font-bold text-amber-200';
    if (actionsWrap) {
      actionsWrap.classList.add('hidden');
      actionsWrap.innerHTML = '';
    }
    if (confirmRow) {
      confirmRow.innerHTML = '';
      confirmRow.classList.remove('hidden');
      if (!inFlurrySelect) {
        const useFlurryBtn = document.createElement('button');
        useFlurryBtn.type = 'button';
        useFlurryBtn.className = 'px-4 py-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-slate-950 font-black text-xs shadow transition active:scale-95';
        useFlurryBtn.textContent = '👊 瞄準疾風連擊第 2 拳';
        useFlurryBtn.addEventListener('click', () => selectActionMode('skill:mk_flurry'));
        confirmRow.appendChild(useFlurryBtn);
      }
      const skipBtn = document.createElement('button');
      skipBtn.type = 'button';
      skipBtn.className = 'px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-orange-400/50 text-orange-200 font-bold text-xs transition active:scale-95';
      skipBtn.textContent = '↩️ 略過第 2 拳';
      skipBtn.addEventListener('click', () => cancelPendingMultiSelect());
      confirmRow.appendChild(skipBtn);
    }
    return;
  }

  if (actionsWrap) {
    actionsWrap.classList.add('hidden');
    actionsWrap.innerHTML = '';
  }
  if (confirmRow) {
    confirmRow.classList.add('hidden');
    confirmRow.innerHTML = '';
  }
  if (dieLabelEl) dieLabelEl.textContent = '1D20';
  numEl.className = 'font-pixel text-base font-black leading-none text-white mt-0.5';

  const last = battleState.lastD20Summary;
  if (!last || idleD20DismissedRef === last) {
    panel.classList.add('hidden');
    return;
  }

  setBannerVisible('border-amber-400/60', true);
  if (badgeEl) {
    badgeEl.textContent = '已結算';
    badgeEl.className = 'text-[10px] font-bold px-1.5 py-0.5 bg-slate-800 text-slate-300';
  }
  numEl.textContent = String(last.dieVal);
  if (popDie) {
    boxEl.classList.remove('dice-pop');
    void boxEl.offsetWidth;
    boxEl.classList.add('dice-pop');
  }
  titleEl.textContent = last.title;
  formEl.textContent = last.formula;
  outEl.textContent = last.outcome;
  outEl.className = `text-[11px] font-bold ${
    last.isPositive ? 'text-emerald-300' : last.isNegative ? 'text-rose-400' : 'text-amber-200'
  }`;

  if (last !== lastRenderedD20SummaryRef) {
    lastRenderedD20SummaryRef = last;
    clearTimeout(idleD20HideTimer);
    idleD20HideTimer = setTimeout(() => {
      if (!battleState.pendingRollResolution && !battleState.lockedAoeTarget && !battleState.lockedMoveTarget && battleState.lastD20Summary === last) {
        idleD20DismissedRef = last;
        panel.classList.add('hidden');
      }
    }, 2600);
  }
}

export function spawnFloatingText(x, y, text, colorClass = 'text-amber-300', options = {}) {
  const variant = options.variant || (
    /CRIT|暴擊/i.test(text)
      ? 'crit'
      : /抗性/.test(text)
        ? 'resist'
        : /免疫/.test(text)
          ? 'immune'
          : /^\+\d+/.test(text)
            ? 'heal'
            : /^(MISS|未命中|抵抗|豁免成功|護盾偏轉)/.test(text)
              ? 'miss'
              : /^-\d+/.test(text)
                ? 'damage'
                : 'status'
  );
  spawnPixelFloatingText(x, y, text, { variant, colorClass });
}

export function addCombatLog(htmlContent, borderClass = 'border-slate-700 bg-slate-900/70') {
  const list = document.getElementById('combat-log-list');
  if (!list) return;
  const item = document.createElement('div');
  item.className = `px-2.5 py-1.5 rounded-lg border-l-2 ${borderClass} text-slate-200`;
  item.innerHTML = htmlContent;
  list.appendChild(item);
  list.scrollTop = list.scrollHeight;
}

let lastScrolledInitiativeKey = null;

export function renderInitiativeBar() {
  const bar = document.getElementById('initiative-bar');
  if (!bar) return;
  const curr = getCurrentUnit();
  const prevScrollLeft = bar.scrollLeft || 0;
  const fragment = document.createDocumentFragment();
  let activePillEl = null;

  battleState.units.forEach(u => {
    if (u.isDead) return;
    const isCurrent = curr && curr.uid === u.uid;
    const isDowned = u.faction === 'player' && u.hp <= 0;
    const pill = document.createElement('div');
    pill.className = `px-2.5 py-1 rounded-xl border text-xs flex items-center gap-1.5 shrink-0 transition ${
      isCurrent
        ? 'bg-amber-500/25 border-amber-400 text-white font-black ring-2 ring-amber-400/50'
        : u.faction === 'player'
          ? 'bg-slate-900/90 border-sky-500/35 text-slate-200'
          : 'bg-slate-900/90 border-rose-500/35 text-rose-200'
    } ${isDowned ? 'opacity-65' : ''}`;
    const pillSizeBadge = u.size === 'huge'
      ? '<span class="px-1 rounded bg-amber-500/25 border border-amber-400/60 text-[9px] text-amber-200 font-black">巨7</span>'
      : u.size === 'large'
        ? '<span class="px-1 rounded bg-rose-500/25 border border-rose-400/60 text-[9px] text-rose-200 font-black">大3</span>'
        : '';
    const pillSpriteHtml = buildPixelSpriteImgHtml(resolveUnitSpriteId(u), u.name, 'w-4 h-4 shrink-0');
    pill.innerHTML = `
      ${pillSpriteHtml}
      <span>${u.name.split(' · ')[0]}</span>
      ${pillSizeBadge}
      <span class="text-[10px] opacity-75">(${u.hp}/${getEffectiveMaxHp(u)})</span>
    `;
    if (isCurrent) activePillEl = pill;
    fragment.appendChild(pill);
  });
  bar.replaceChildren(fragment);
  bar.scrollLeft = prevScrollLeft;

  const turnKey = curr ? `${battleState.sessionId}:${battleState.round}:${curr.uid}` : null;
  if (activePillEl && turnKey && turnKey !== lastScrolledInitiativeKey) {
    lastScrolledInitiativeKey = turnKey;
    const targetLeft = Math.max(0, activePillEl.offsetLeft - (bar.clientWidth - activePillEl.clientWidth) / 2);
    if (typeof bar.scrollTo === 'function') {
      bar.scrollTo({ left: targetLeft, behavior: 'smooth' });
    } else {
      bar.scrollLeft = targetLeft;
    }
  }
}

function getPreviewSpecForMode(currUnit) {
  if (!currUnit || currUnit.faction !== 'player') return null;
  const mode = battleState.selectedActionMode;
  if (!mode || mode === 'move' || mode === 'maneuver_ally_move') return null;
  if (mode === 'basic' || mode === 'extra_attack' || mode === 'gwm_bonus_attack') return currUnit.basicAttack || null;
  if (mode === 'thrown_attack') return currUnit.thrownAttack || null;
  if (mode === 'monk_unarmed') return currUnit.unarmedAttack || null;
  if (mode === 'offhand_attack') return currUnit.offhandAttack || null;
  if (mode.startsWith('skill:')) {
    const id = mode.slice(6);
    return (currUnit.skills || []).find(sk => sk.id === id) || null;
  }
  return null;
}

function buildCombatPreviewHtml(currUnit, target, cov) {
  if (!currUnit || !target || currUnit.faction !== 'player' || target.faction === currUnit.faction || target.hp <= 0 || target.isDead) {
    return '';
  }
  const spec = getPreviewSpecForMode(currUnit);
  if (!spec) return '';

  const dist = getUnitDistance(currUnit, target);
  const isRanged = Boolean(spec.isRangedWeapon || spec.isRangedSpell || spec.isThrownAttack || (spec.range || 1) > 2);
  const ignoresCover = Boolean(spec.ignoreCover || (spec.isRangedWeapon && hasSharpshooterFeat(currUnit)));
  const coverBonus = ignoresCover ? 0 : (cov?.coverBonus || 0);

  /* 1. 豁免類法術／能力 */
  if (spec.saveStat && Number.isFinite(spec.saveDc)) {
    const statKey = spec.saveStat;
    const targetMod = (target.stats?.[statKey] || 0) +
      (Array.isArray(target.savingThrows) && target.savingThrows.includes(statKey) ? (target.profBonus || 2) : 0) +
      (statKey === 'dex' ? coverBonus : 0);
    const needRoll = Math.max(1, Math.min(21, spec.saveDc - targetMod));
    const failPct = Math.round(Math.max(0, Math.min(1, (needRoll - 1) / 20)) * 100);
    const count = spec.diceCount || 0;
    const sides = spec.diceSides || 0;
    const mod = spec.dmgMod || 0;
    const dmgText = count > 0 && sides > 0
      ? ` · 傷害 <b>${Math.max(1, count + mod)}–${Math.max(1, count * sides + mod)}</b>${spec.halfOnSave ? ' (過半)' : ''}`
      : '';
    return `<div class="text-[11px] text-amber-200 font-bold"><i class="fa-solid fa-wand-sparkles text-amber-300 mr-1"></i>${statKey.toUpperCase()} 豁免 DC ${spec.saveDc} · 預估命中(未過) <b>${failPct}%</b>${dmgText}</div>`;
  }

  /* 2. 必中（如魔法飛彈） */
  if (spec.type === 'auto_hit') {
    const count = spec.diceCount || 1;
    const sides = spec.diceSides || 4;
    const mod = spec.dmgMod ?? 1;
    const missiles = spec.missiles || 3;
    return `<div class="text-[11px] text-emerald-300 font-bold"><i class="fa-solid fa-bullseye mr-1"></i>必中（100%） · 單彈 ${count + mod}–${count * sides + mod}（${missiles} 彈共 ${missiles * (count + mod)}–${missiles * (count * sides + mod)}）</div>`;
  }

  /* 3. 攻擊檢定（武器／法術攻擊） */
  if (!Number.isFinite(spec.atkMod)) return '';
  const gwmOn = Boolean(currUnit.greatWeaponMasterMode && spec.heavyWeapon && !spec.isRangedWeapon && !spec.isSpell);
  const ssOn = Boolean(currUnit.sharpshooterMode && spec.isRangedWeapon && !spec.isSpell);
  const effAtkMod = spec.atkMod - (gwmOn || ssOn ? 5 : 0);
  const effectiveAC = getEffectiveAC(target) + coverBonus;

  let hasAdv = spec.type === 'reckless_attack' ||
    currUnit.statuses?.some(s => s.hidden || s.invisible || s.nextAttackAdvantage) ||
    target.statuses?.some(s => s.incomingAdvantage || s.paralyzed || s.stunned || s.restrained || s.blinded || s.faerieFire || s.guidingBolt) ||
    (!isRanged && dist <= 1 && hasCondition(target, 'prone'));
  const adjacentThreat = isRanged && battleState.units.some(u =>
    u.faction !== currUnit.faction && !u.isDead && u.hp > 0 && !isIncapacitated(u) && getUnitDistance(currUnit, u) <= 1
  );
  let hasDisadv = currUnit.statuses?.some(s => s.attackDisadvantage || s.nextAttackDisadvantage || s.blinded || s.poisoned || s.prone || s.frightened) ||
    target.statuses?.some(s => s.incomingDisadvantage || s.dodging || s.invisible) ||
    (isRanged && hasCondition(target, 'prone')) ||
    adjacentThreat;

  if (hasAdv && hasDisadv) {
    hasAdv = false;
    hasDisadv = false;
  }

  const critMin = (!spec.isSpell && !spec.isSpellAttack) ? (currUnit.critMin || 20) : 20;
  let needRoll = Math.max(2, Math.min(20, effectiveAC - effAtkMod));
  if (critMin < needRoll) needRoll = critMin;
  const baseP = (21 - needRoll) / 20;
  const hitP = hasAdv ? (1 - Math.pow(1 - baseP, 2)) : hasDisadv ? (baseP * baseP) : baseP;
  const hitPct = Math.round(hitP * 100);

  const count = spec.diceCount || 0;
  const sides = spec.diceSides || 0;
  const rageBonus = (!isRanged && !spec.isSpell && currUnit.statuses?.some(s => s.id === 'raging' || s.raging)) ? 2 : 0;
  const dmgMod = (spec.dmgMod || 0) + rageBonus + (gwmOn || ssOn ? 10 : 0);
  const minDmg = count > 0 ? Math.max(1, count + dmgMod) : 0;
  const maxDmg = count > 0 ? Math.max(1, count * sides + dmgMod) : 0;

  let extraTag = '';
  if (spec.type === 'sneak_attack' && !currUnit.sneakAttackUsedThisTurn && !hasDisadv) {
    const allyAdjacent = battleState.units.some(a =>
      a.faction === currUnit.faction && a.uid !== currUnit.uid && !a.isDead && a.hp > 0 && !isIncapacitated(a) && getUnitDistance(a, target) <= 1
    );
    if (hasAdv || allyAdjacent) {
      const sDice = currUnit.sneakDiceCount || 2;
      extraTag = ` <span class="text-sky-300">(+偷襲 ${sDice}d6)</span>`;
    }
  }
  const advTag = hasAdv ? ' · <span class="text-emerald-300">優勢</span>' : hasDisadv ? ' · <span class="text-rose-300">劣勢</span>' : '';
  const dmgPart = count > 0 ? ` · 預估傷害 <b>${minDmg}–${maxDmg}</b>${extraTag}` : '';
  return `<div class="text-[11px] text-amber-200 font-bold"><i class="fa-solid fa-crosshairs text-rose-300 mr-1"></i>預估命中 <b>${hitPct}%</b>（需擲 ${needRoll}+ vs AC ${effectiveAC}${advTag}）${dmgPart}</div>`;
}

export function updateInspector(x, y) {
  const panel = document.getElementById('inspector-panel');
  if (!panel) return;
  panel.className = 'hud-float hud-top-left retro-box retro-panel-navy p-2.5 text-xs overflow-y-auto';
  const tileKey = `${x},${y}`;
  if (panel.dataset.lastTileKey !== tileKey) {
    panel.dataset.lastTileKey = tileKey;
    panel.scrollTop = 0;
  }
  const currUnit = getCurrentUnit();
  const zoneOnTile = battleState.activeZones.find(z => z.tiles.some(pt => pt.x === x && pt.y === y));
  const zoneTag = zoneOnTile
    ? `<div class="text-[10px] text-sky-300 font-bold truncate"><i class="fa-solid fa-sparkles mr-1"></i>地形：【${zoneOnTile.name}】· 剩 ${zoneOnTile.duration} 輪</div>`
    : '';

  const pillar = getPillarAt(x, y);
  if (pillar) {
    if (pillar.isConjuredObstacle) {
      panel.innerHTML = `
        <div class="flex flex-col gap-1">
          <div class="font-bold text-sky-300 flex items-center justify-between gap-1">
            <span><i class="fa-solid fa-cube mr-1"></i>微型召喚障礙物</span>
            <span class="font-mono-retro text-[10px] text-slate-400">(${x + 1},${y + 1})</span>
          </div>
          <div class="text-[11px] text-slate-300">阻擋移動 · 提供半掩體 (+2 AC) · 不阻擋視線</div>
        </div>
      `;
    } else {
      const obSize = pillar.size || 'medium';
      const obName = pillar.name || '戰術石柱';
      const obIcon = pillar.icon || 'fa-monument';
      const obSizeBadge = obSize === 'huge'
        ? '<span class="px-1 bg-amber-500/20 border border-amber-400/50 text-[9px] text-amber-200">巨型7格</span>'
        : obSize === 'large'
          ? '<span class="px-1 bg-orange-500/20 border border-orange-400/50 text-[9px] text-orange-200">大型3格</span>'
          : '<span class="px-1 bg-slate-800 border border-slate-600 text-[9px] text-slate-300">中型1格</span>';
      panel.innerHTML = `
        <div class="flex flex-col gap-1">
          <div class="flex items-center justify-between gap-1">
            <span class="font-bold text-amber-300 flex items-center gap-1 truncate"><i class="fa-solid ${obIcon}"></i>${obName} ${obSizeBadge}</span>
            <span class="font-mono-retro text-[10px] text-slate-400 shrink-0">(${x + 1},${y + 1})</span>
          </div>
          <div class="text-[10px] text-slate-300">阻擋移動與視線 · 全掩體／斜側 3/4 掩體 (+5 AC)</div>
          ${pillar.desc ? `<div class="text-[10px] text-slate-400 line-clamp-2">${pillar.desc}</div>` : ''}
        </div>
      `;
    }
    return;
  }

  const target = getOccupyingUnitAt(x, y);
  if (!target) {
    panel.innerHTML = `
      <div class="flex flex-col justify-center h-full gap-1">
        <div class="text-slate-300 flex items-center justify-between gap-1">
          <span class="font-bold truncate"><i class="fa-solid fa-border-none text-slate-500 mr-1"></i>地牢石磚${battleState.terrainName ? ` · ${battleState.terrainName}` : ''}</span>
          <span class="font-mono-retro text-[10px] text-slate-400 shrink-0">(${x + 1},${y + 1})</span>
        </div>
        <div class="text-[10px] text-slate-400">懸停單位或石柱檢視 HP、AC、掩體與命中率</div>
        ${zoneTag}
      </div>
    `;
    return;
  }

  let coverText = '';
  let covInfo = null;
  if (currUnit && currUnit.uid !== target.uid) {
    covInfo = evaluateLineAndCoverBetweenUnits(currUnit, target);
    if (covInfo.coverBonus > 0) {
      coverText = ` <span class="px-1 bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[9px] font-bold">${covInfo.coverName} +${covInfo.coverBonus}</span>`;
    }
  }
  const combatPreviewHtml = buildCombatPreviewHtml(currUnit, target, covInfo);

  const maxHp = getEffectiveMaxHp(target);
  const hpPct = Math.max(0, Math.min(100, Math.round((target.hp / maxHp) * 100)));
  const hpColor = hpPct <= 25 ? 'pixel-hp-low' : hpPct <= 55 ? 'pixel-hp-mid' : (target.faction === 'player' ? 'pixel-hp-ally' : 'pixel-hp-enemy');
  const spriteHtml = buildPixelSpriteImgHtml(resolveUnitSpriteId(target), target.name, 'w-6 h-6 shrink-0');

  const sizeLabel = target.size === 'huge'
    ? ' <span class="px-1 bg-amber-500/20 border border-amber-400/50 text-[9px] text-amber-200">巨7</span>'
    : target.size === 'large'
      ? ' <span class="px-1 bg-rose-500/20 border border-rose-400/50 text-[9px] text-rose-200">大3</span>'
      : '';

  const statusBadges = target.statuses.length > 0
    ? target.statuses.slice(0, 4).map(s => {
        const rem = formatStatusDuration(s);
        return `<span class="px-1 py-px bg-slate-950 border border-slate-700 text-[9px] text-amber-200">${s.name}${rem ? `·${rem.replace(/^剩 /, '')}` : ''}</span>`;
      }).join('')
    : '<span class="text-[10px] text-slate-500">無異常狀態</span>';

  const deathText = (target.faction === 'player' && target.hp <= 0)
    ? `<span class="text-[10px] text-rose-400 font-bold">瀕死 ${target.deathSaves.success}成/${target.deathSaves.failure}敗</span>`
    : '';

  const vulnTraits = [...new Set(target.damageVulnerabilities || [])];
  const immTraits = [...new Set([
    ...(target.damageImmunities || []),
    ...(target.fireImmune ? ['火焰'] : []),
    ...(target.poisonImmune ? ['毒素'] : [])
  ])];
  const resTraits = [...new Set([
    ...(target.damageResistances || []),
    ...(target.coldResist ? ['冷凍'] : []),
    ...(target.fireResist ? ['火焰'] : [])
  ])].filter(t => !immTraits.includes(t));
  const traitChips = [
    vulnTraits.length ? `<span class="px-1 py-px bg-rose-950/90 border border-rose-500/60 text-[9px] text-rose-200 font-bold">弱點:${vulnTraits.join('/')}</span>` : '',
    resTraits.length ? `<span class="px-1 py-px bg-sky-950/90 border border-sky-500/50 text-[9px] text-sky-200">抗性:${resTraits.slice(0, 3).join('/')}${resTraits.length > 3 ? '…' : ''}</span>` : '',
    immTraits.length ? `<span class="px-1 py-px bg-cyan-950/90 border border-cyan-500/50 text-[9px] text-cyan-200">免疫:${immTraits.slice(0, 3).join('/')}${immTraits.length > 3 ? '…' : ''}</span>` : ''
  ].filter(Boolean).join('');
  const traitRowHtml = traitChips ? `<div class="flex flex-wrap items-center gap-1">${traitChips}</div>` : '';

  panel.innerHTML = `
    <div class="flex flex-col gap-1">
      <div class="flex items-center justify-between gap-1.5">
        <span class="flex items-center gap-1.5 font-bold truncate ${target.faction === 'player' ? 'text-sky-300' : 'text-rose-300'}">
          ${spriteHtml}
          <span class="truncate">${target.name.split(' · ')[0]}${sizeLabel}</span>
        </span>
        <span class="font-mono-retro text-[10px] text-slate-200 shrink-0">
          AC <b>${getEffectiveAC(target)}</b>${coverText}
        </span>
      </div>
      <div class="flex items-center gap-1.5">
        <div class="retro-hp-bar flex-1 !h-[7px]">
          <div class="retro-hp-fill ${hpColor}" style="width:${hpPct}%"></div>
        </div>
        <span class="font-mono-retro text-[10px] font-bold text-slate-200 shrink-0">${target.hp}/${maxHp}${target.tempHp ? `+${target.tempHp}` : ''}</span>
        ${deathText}
      </div>
      ${traitRowHtml}
      ${combatPreviewHtml || `<div class="flex flex-wrap items-center gap-1">${statusBadges}</div>`}
      ${combatPreviewHtml && target.statuses.length > 0 ? `<div class="flex flex-wrap items-center gap-1">${statusBadges}</div>` : ''}
      ${zoneTag}
    </div>
  `;
}

function shortenHotbarLabel(rawName = '') {
  return String(rawName)
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/^戰技：/, '')
    .replace(/^超魔：/, '')
    .trim();
}

function buildHotbarTooltipHtml({ title, subtitle = '', meta = [], desc = '' }) {
  const metaHtml = meta.length
    ? `<div class="flex flex-wrap gap-1.5 my-1">${meta.map(m => `<span class="px-1.5 py-0.5 bg-slate-950/90 border border-amber-500/35 font-mono-retro text-[10px] text-amber-200">${m}</span>`).join('')}</div>`
    : '';
  return `
    <div class="flex items-baseline justify-between gap-2 border-b border-amber-500/30 pb-1">
      <span class="font-black text-amber-200 text-xs">${title}</span>
      ${subtitle ? `<span class="font-mono-retro text-[10px] text-sky-300 shrink-0">${subtitle}</span>` : ''}
    </div>
    ${metaHtml}
    ${desc ? `<p class="text-[11px] text-slate-200 leading-relaxed mt-1">${desc}</p>` : ''}
  `;
}

function formatSkillMetaChips(sk) {
  const chips = [];
  if (sk.range === 0) chips.push('自身');
  else if (sk.range) chips.push(`射程 ${sk.range * 5}呎(${sk.range}格)`);
  if (sk.aoeShape) chips.push(`範圍 ${getAoeShapeLabel(sk.aoeShape)}`);
  if (sk.diceCount && sk.diceSides) {
    const modStr = sk.dmgMod ? (sk.dmgMod > 0 ? `+${sk.dmgMod}` : `${sk.dmgMod}`) : '';
    chips.push(`${sk.diceCount}d${sk.diceSides}${modStr}${sk.dmgType ? ` ${sk.dmgType}` : ''}`);
  }
  if (sk.saveStat) chips.push(`${String(sk.saveStat).toUpperCase()} 豁免 DC ${sk.saveDc || 13}`);
  if (sk.concentration) chips.push('專注');
  return chips;
}

function renderSpellSlotDotsHtml(unit) {
  if (!unit.spellSlots) return [];
  const chips = [];
  [1, 2, 3].forEach(lvl => {
    const cur = unit.spellSlots[lvl];
    const max = unit.maxSpellSlots?.[lvl] ?? cur;
    if (cur === undefined || (max <= 0 && cur <= 0)) return;
    if (unit.classId === 'warlock' && lvl === 1 && max === 0) return;
    const total = Math.max(cur, max || 0);
    const dots = Array.from({ length: Math.min(6, total) }, (_, i) =>
      `<span class="slot-dot ${i < cur ? 'slot-dot-on' : 'slot-dot-off'}"></span>`
    ).join('');
    chips.push(`<span class="px-1.5 py-0.5 bg-indigo-950/80 border border-indigo-400/50 text-indigo-200 font-mono-retro font-bold flex items-center gap-1 shrink-0" title="${lvl} 環法術位：剩餘 ${cur}/${total}">${lvl}環${dots}</span>`);
  });
  return chips;
}

export function renderActiveUnitPanel({ popD20Die = false } = {}) {
  const unit = getCurrentUnit();
  const nameEl = document.getElementById('active-unit-name');
  const statusEl = document.getElementById('active-unit-status');
  const statsEl = document.getElementById('active-unit-stats');
  const acBadgeEl = document.getElementById('active-unit-ac-badge');
  const hpFillEl = document.getElementById('active-unit-hp-fill');
  const hpTextEl = document.getElementById('active-unit-hp-text');
  const badgeEl = document.getElementById('active-unit-badge');
  const resBar = document.getElementById('active-resources-bar');
  const btnGrid = document.getElementById('action-buttons-grid');
  const contextBar = document.getElementById('hotbar-context-bar');
  const undoBtn = document.getElementById('btn-undo-move');
  const endBtn = document.getElementById('btn-end-turn');
  const endLabel = document.getElementById('end-turn-label');
  const stepStatus = document.getElementById('turn-step-status');

  if (!unit) return;
  hideHotbarTooltip();

  const isPlayer = unit.faction === 'player';
  const maxHp = getEffectiveMaxHp(unit);
  const hpPct = Math.max(0, Math.min(100, Math.round((unit.hp / maxHp) * 100)));

  if (badgeEl) {
    badgeEl.className = `w-11 h-11 shrink-0 bg-gradient-to-br ${
      isPlayer
        ? `${unit.tokenBg || 'from-sky-700 to-slate-950'} border-2 border-amber-300`
        : 'from-rose-800 to-slate-950 border-2 border-rose-400'
    } flex items-center justify-center overflow-hidden shadow-inner`;
    if (isPlayer && !unit.isSummon && !unit.wildShapeBeast) {
      badgeEl.innerHTML = buildLayeredPortraitImgHtml({
        overrideId: unit.sourceHeroId || unit.classId || unit.id,
        raceId: unit.raceId || 'human_variant',
        classId: unit.classId || 'fighter',
        dragonAncestryId: unit.dragonAncestryId || null,
        portraitConfig: unit.portraitConfig || null,
        mainHand: unit.equippedMainHand || '',
        offHand: unit.equippedOffHand || '',
        armorId: unit.equippedArmorId || ''
      }, unit.name, 'hud-portrait-crop');
    } else {
      badgeEl.innerHTML = buildPixelSpriteImgHtml(resolveUnitSpriteId(unit), unit.name, 'w-9 h-9');
    }
  }

  const activeSizeTag = unit.size === 'huge' ? ' · 巨7' : unit.size === 'large' ? ' · 大3' : '';
  if (nameEl) nameEl.textContent = unit.name;
  if (statusEl) statusEl.textContent = `${isPlayer ? (unit.className || '冒險者') : (unit.role || '地牢敵軍')}${activeSizeTag}`;
  if (acBadgeEl) acBadgeEl.textContent = `AC ${getEffectiveAC(unit)}`;
  if (statsEl) statsEl.textContent = `HP: ${unit.hp}/${maxHp} · AC: ${getEffectiveAC(unit)} · 先攻: ${unit.initiative}`;
  if (hpFillEl) {
    const hpColor = hpPct <= 25 ? 'pixel-hp-low' : hpPct <= 55 ? 'pixel-hp-mid' : (isPlayer ? 'pixel-hp-ally' : 'pixel-hp-enemy');
    hpFillEl.className = `retro-hp-fill ${hpColor}`;
    hpFillEl.style.width = `${hpPct}%`;
  }
  if (hpTextEl) {
    hpTextEl.textContent = `${unit.hp}/${maxHp}${unit.tempHp ? `+${unit.tempHp}` : ''}`;
    hpTextEl.className = `font-mono-retro text-[10px] font-extrabold shrink-0 ${
      hpPct <= 25 ? 'text-rose-400' : hpPct <= 55 ? 'text-amber-300' : 'text-emerald-300'
    }`;
  }

  const rotateBtn = document.getElementById('btn-rotate-aoe');
  if (rotateBtn) {
    const selectedAoe = isPlayer ? getSelectedAoeSkill(unit) : null;
    const lockedMatch = battleState.lockedAoeTarget && battleState.lockedAoeTarget.mode === battleState.selectedActionMode;
    if (selectedAoe && (isRotatableAoeShape(selectedAoe.aoeShape) || (isDirectionalSelfAoeShape(selectedAoe.aoeShape) && lockedMatch))) {
      rotateBtn.classList.remove('hidden');
      rotateBtn.textContent = isRotatableAoeShape(selectedAoe.aoeShape) ? `🔄 ${getAoeRotationLabel()}(R)` : '🔄(R)';
    } else {
      rotateBtn.classList.add('hidden');
    }
  }

  /* 動作經濟遊戲光點燈號（🟢主要圓 · 🟠附贈三角 · 🟣反應菱形 · 🔵移動剩餘） */
  const econMove = document.getElementById('econ-move');
  if (econMove) {
    const maxSpd = getEffectiveSpeed(unit);
    const hasMoveLeft = (unit.remainingMove || 0) >= 1 && !isMovementDisabled(unit);
    econMove.title = `剩餘移動力：${formatMove(unit.remainingMove)} / ${formatMove(maxSpd)} 格`;
    econMove.className = `font-mono-retro text-[10px] px-1.5 py-0.5 border font-bold flex items-center gap-1 ${
      hasMoveLeft
        ? 'bg-sky-950/80 border-sky-400/60 text-sky-200'
        : 'bg-slate-950 border-slate-800 text-slate-500'
    }`;
    econMove.innerHTML = `<span class="econ-shape econ-circle ${hasMoveLeft ? 'econ-on-blue' : 'econ-off'} !w-2 !h-2"></span><span>${formatMove(unit.remainingMove)}/${formatMove(maxSpd)}</span>`;
  }
  const econAction = document.getElementById('econ-action');
  if (econAction) {
    econAction.title = `主要動作：${unit.hasAction ? '可用' : '已消耗'}`;
    econAction.className = `econ-pip-wrap ${unit.hasAction ? 'text-emerald-300' : 'text-slate-500'}`;
    econAction.innerHTML = `<span class="econ-shape econ-circle ${unit.hasAction ? 'econ-on-green' : 'econ-off'}"></span><span class="text-[10px] font-bold">主</span>`;
  }
  const econBonus = document.getElementById('econ-bonus');
  if (econBonus) {
    econBonus.title = `附贈動作：${unit.hasBonusAction ? '可用' : '已消耗'}`;
    econBonus.className = `econ-pip-wrap ${unit.hasBonusAction ? 'text-amber-300' : 'text-slate-500'}`;
    econBonus.innerHTML = `<span class="econ-shape econ-triangle ${unit.hasBonusAction ? 'econ-on-orange' : 'econ-off-tri'}"></span><span class="text-[10px] font-bold">附</span>`;
  }
  const econReaction = document.getElementById('econ-reaction');
  if (econReaction) {
    econReaction.title = `反應動作：${unit.hasReaction ? '可用' : '已消耗'}`;
    econReaction.className = `econ-pip-wrap ${unit.hasReaction ? 'text-purple-300' : 'text-slate-500'}`;
    econReaction.innerHTML = `<span class="econ-shape econ-diamond ${unit.hasReaction ? 'econ-on-purple' : 'econ-off'}"></span><span class="text-[10px] font-bold">反</span>`;
  }
  const hasteEconEl = document.getElementById('econ-haste-action');
  if (hasteEconEl) {
    const isHasted = unit.hasHasteAction || unit.statuses?.some(s => s.hasteAction || ['haste', 'potion_speed'].includes(s.id));
    hasteEconEl.classList.toggle('hidden', !isHasted);
    if (isHasted) {
      hasteEconEl.title = `加速額外動作：${unit.hasHasteAction ? '可用' : '已消耗'}`;
      hasteEconEl.className = `econ-pip-wrap text-[10px] font-black ${unit.hasHasteAction ? 'text-cyan-300 animate-pulse' : 'text-slate-500'}`;
      hasteEconEl.innerHTML = `⚡<span>速</span>`;
    }
  }

  /* 職業資源點（法術位點、真氣／戰技骰、專注、專長開關） */
  const resChips = [...renderSpellSlotDotsHtml(unit)];
  if (unit.resourcePool) {
    resChips.push(`<span class="px-1.5 py-0.5 bg-amber-950/75 border border-amber-400/55 text-amber-200 font-mono-retro font-bold shrink-0">${unit.resourcePool.name} ${unit.resourcePool.current}/${unit.resourcePool.max}</span>`);
  }
  if (unit.classId === 'paladin' && typeof unit.channelDivinityRemaining === 'number') {
    resChips.push(`<span class="px-1.5 py-0.5 bg-yellow-950/75 border border-yellow-400/50 text-yellow-200 font-mono-retro font-bold shrink-0">✝️神力 ${unit.channelDivinityRemaining}/1</span>`);
  }
  if (unit.arcaneWard?.created) {
    resChips.push(`<span class="px-1.5 py-0.5 bg-sky-950/75 border border-sky-400/50 text-sky-200 font-mono-retro font-bold shrink-0">🛡️守衛 ${unit.arcaneWard.current}/${unit.arcaneWard.max}</span>`);
  }
  if (unit.concentratingOn) {
    resChips.push(`<span class="px-1.5 py-0.5 bg-cyan-950/80 border border-cyan-400/60 text-cyan-200 font-bold shrink-0">⚡專注:${shortenHotbarLabel(unit.concentratingOn.name)}</span>`);
  }
  if (hasGreatWeaponMasterFeat(unit) && unit.greatWeaponMasterMode) {
    resChips.push('<span class="px-1.5 py-0.5 bg-amber-500/25 border border-amber-300 text-amber-100 font-black shrink-0">⚔️GWM開</span>');
  }
  if (hasSharpshooterFeat(unit) && unit.sharpshooterMode) {
    resChips.push('<span class="px-1.5 py-0.5 bg-emerald-500/25 border border-emerald-300 text-emerald-100 font-black shrink-0">🎯神射開</span>');
  }
  getUnitConditions(unit).slice(0, 2).forEach(condition => {
    resChips.push(`<span class="px-1.5 py-0.5 bg-slate-950 border ${condition.color} font-bold shrink-0">${condition.name}</span>`);
  });
  if (resBar) {
    resBar.innerHTML = resChips.length ? resChips.join('') : '<span class="text-slate-500 text-[10px]">無特殊消耗資源</span>';
  }

  /* 同步右上角自動結算按鈕 */
  const autoBtn = document.getElementById('btn-auto-resolve-toggle');
  if (autoBtn) {
    const autoOn = Boolean(battleState.autoResolveSimpleRolls);
    autoBtn.innerHTML = `<i class="fa-solid fa-bolt ${autoOn ? 'text-amber-300' : ''}"></i><span>自動:${autoOn ? '開' : '關'}</span>`;
    autoBtn.classList.toggle('retro-icon-active', autoOn);
  }

  if (!isPlayer) {
    if (btnGrid) {
      btnGrid.innerHTML = `<div class="w-full h-full flex items-center justify-center px-3 bg-rose-950/35 border border-rose-500/40 text-rose-200 text-xs font-bold"><i class="fa-solid fa-skull mr-2 text-rose-400"></i>敵軍【${unit.name}】行動中${battleState.pendingRollResolution ? '（請於中下方結算橫幅確認）' : '，請稍候...'}</div>`;
    }
    if (contextBar) contextBar.innerHTML = '<span class="font-mono-retro text-[10px] text-rose-300">ENEMY TURN</span>';
    if (undoBtn) undoBtn.disabled = true;
    if (endBtn) {
      endBtn.disabled = true;
      endBtn.classList.add('opacity-40', 'cursor-not-allowed');
    }
    if (endLabel) endLabel.textContent = '敵軍行動中';
    if (stepStatus) stepStatus.textContent = '';
    renderD20ResolutionPanel(popD20Die);
    return;
  }

  /* 新單位回合時重置至「基礎與武器」分頁，同單位維持目前分頁 */
  if (lastHotbarUnitUid !== unit.uid) {
    lastHotbarUnitUid = unit.uid;
    activeHotbarTab = 'basic';
  }

  const awaitingRoll = Boolean(battleState.pendingRollResolution);
  if (endBtn) {
    endBtn.disabled = awaitingRoll;
    endBtn.classList.toggle('opacity-40', awaitingRoll);
    endBtn.classList.toggle('cursor-not-allowed', awaitingRoll);
  }

  const tabsData = {
    basic: [],
    class: [],
    spells: [],
    items: []
  };

  /* 構建方形復古 Hotbar 技能格工廠 */
  const makeSlot = ({
    icon = 'fa-star',
    label = '',
    cost = '',
    active = false,
    disabled = false,
    accent = 'amber',
    pulse = false,
    onClick,
    onDetail,
    tooltipHtml = ''
  }) => ({
    icon, label, cost, active, disabled, accent, pulse, onClick, onDetail, tooltipHtml
  });

  const makeSkillSlot = (sk, accent = 'amber') => {
    const modeKey = `skill:${sk.id}`;
    const isAct = battleState.selectedActionMode === modeKey;
    const usable = canUseSkill(unit, sk);
    const quickened = isQuickenedSpellCast(unit, sk);
    const isPendingFlurrySecond = sk.type === 'monk_flurry' && (unit.flurryAttacksPending || 0) > 0;
    const costBadge = isPendingFlurrySecond
      ? '2拳'
      : sk.isCantrip && !sk.isKiSpell
        ? '0環'
        : !sk.isKiSpell && !sk.isInvocationFeature && sk.spellLevel
          ? `${sk.spellLevel}環`
          : quickened
            ? '瞬附'
            : sk.isBonusAction
              ? '附'
              : sk.isFreeAction
                ? '由'
                : '動';
    const actText = quickened ? '瞬發附贈' : sk.isBonusAction ? '附贈動作' : sk.isFreeAction ? '自由動作' : '主要動作';
    return makeSlot({
      icon: sk.icon || 'fa-wand-sparkles',
      label: shortenHotbarLabel(sk.name),
      cost: costBadge,
      active: isAct,
      disabled: !usable,
      accent: isPendingFlurrySecond ? 'orange' : accent,
      pulse: isPendingFlurrySecond,
      onClick: () => selectActionMode(modeKey),
      onDetail: () => openSkillDetailModal(unit.name, sk),
      tooltipHtml: buildHotbarTooltipHtml({
        title: sk.name,
        subtitle: `${actText}${sk.spellLevel ? ` · ${sk.spellLevel}環` : sk.isCantrip ? ' · 戲法' : ''}`,
        meta: formatSkillMetaChips(sk),
        desc: sk.desc || ''
      })
    });
  };

  const usingHasteOnly = !unit.hasAction && Boolean(unit.hasHasteAction);
  const isBeastCompanion = unit.summonType === 'beast_companion';

  /* --- 分頁 1：基礎與武器 --- */
  tabsData.basic.push(makeSlot({
    icon: 'fa-shoe-prints',
    label: '移動',
    cost: `${formatMove(unit.remainingMove)}格`,
    active: battleState.selectedActionMode === 'move',
    disabled: (unit.remainingMove || 0) < 1 || isMovementDisabled(unit),
    accent: 'sky',
    onClick: () => selectActionMode('move'),
    tooltipHtml: buildHotbarTooltipHtml({
      title: '移動 (Move)',
      subtitle: `剩餘 ${formatMove(unit.remainingMove)} / ${formatMove(getEffectiveSpeed(unit))} 格`,
      meta: ['1 格 = 5 呎', '困難地形 ×2'],
      desc: '於六角格戰場移動；滑鼠懸停可預覽 GBA 路徑箭咀與借機攻擊警告。'
    })
  }));

  if (unit.hp > 0 && !isIncapacitated(unit) && getUnitConditions(unit).some(c => c.id === 'prone')) {
    const maxSpeed = getEffectiveSpeed(unit);
    const standCost = Math.floor(maxSpeed / 2);
    const canStand = !isMovementDisabled(unit) && maxSpeed > 0 && standCost > 0 && unit.remainingMove >= standCost;
    tabsData.basic.push(makeSlot({
      icon: 'fa-person-rays',
      label: '站起身',
      cost: `${standCost}格`,
      disabled: !canStand,
      accent: 'sky',
      pulse: canStand,
      onClick: () => selectActionMode('std_stand'),
      tooltipHtml: buildHotbarTooltipHtml({
        title: '站起身 (Stand Up)',
        subtitle: `消耗 ${standCost} 格移動力`,
        desc: '解除倒地狀態（PHB p.190：消耗一半最大移動速度）。'
      })
    }));
  }

  const restrainedOrGrappled = unit.statuses.find(s => (s.restrained || s.grappled || s.rooted) && s.escapeDc);
  if (restrainedOrGrappled && !isIncapacitated(unit)) {
    tabsData.basic.push(makeSlot({
      icon: 'fa-link-slash',
      label: '掙脫束縛',
      cost: '動',
      disabled: !unit.hasAction,
      accent: 'amber',
      pulse: Boolean(unit.hasAction),
      onClick: () => selectActionMode('std_escape'),
      tooltipHtml: buildHotbarTooltipHtml({
        title: `掙脫《${restrainedOrGrappled.name}》`,
        subtitle: `主要動作 · DC ${restrainedOrGrappled.escapeDc}`,
        desc: `進行力量檢定（DC ${restrainedOrGrappled.escapeDc}）以解除束縛／擒抱狀態。`
      })
    }));
  }

  if (isBeastCompanion) {
    tabsData.basic.push(makeSlot({
      icon: 'fa-shield',
      label: '閃避',
      cost: '動',
      disabled: !unit.hasAction,
      accent: 'amber',
      onClick: () => selectActionMode('std_dodge'),
      tooltipHtml: buildHotbarTooltipHtml({
        title: '閃避 (Dodge)',
        subtitle: '主要動作',
        desc: '野獸夥伴採守勢，敵人對其攻擊檢定承受劣勢。'
      })
    }));
  } else {
    if (unit.basicAttack) {
      const usingExtra = !unit.hasAction && (unit.extraAttackPending || 0) > 0;
      const usable = Boolean(unit.hasAction || unit.hasHasteAction || (unit.extraAttackPending || 0) > 0);
      tabsData.basic.push(makeSlot({
        icon: unit.basicAttack.isUnarmedStrike ? 'fa-hand-fist' : 'fa-khanda',
        label: shortenHotbarLabel(unit.basicAttack.name),
        cost: usingExtra ? `×${unit.extraAttackPending}` : usingHasteOnly ? '速' : '動',
        active: battleState.selectedActionMode === 'basic',
        disabled: !usable,
        accent: 'rose',
        onClick: () => selectActionMode('basic'),
        onDetail: () => openSkillDetailModal(unit.name, unit.basicAttack),
        tooltipHtml: buildHotbarTooltipHtml({
          title: unit.basicAttack.name,
          subtitle: usingExtra ? '額外攻擊' : usingHasteOnly ? '加速動作' : '主要動作',
          meta: formatSkillMetaChips(unit.basicAttack),
          desc: unit.basicAttack.desc || ''
        })
      }));
    }

    if (unit.unarmedAttack) {
      const usingExtra = !unit.hasAction && (unit.extraAttackPending || 0) > 0;
      const usable = Boolean(unit.hasAction || unit.hasHasteAction || (unit.extraAttackPending || 0) > 0);
      tabsData.basic.push(makeSlot({
        icon: 'fa-hand-fist',
        label: '武術徒手',
        cost: usingExtra ? `×${unit.extraAttackPending}` : '動',
        active: battleState.selectedActionMode === 'monk_unarmed',
        disabled: !usable,
        accent: 'orange',
        onClick: () => selectActionMode('monk_unarmed'),
        onDetail: () => openSkillDetailModal(unit.name, unit.unarmedAttack),
        tooltipHtml: buildHotbarTooltipHtml({
          title: unit.unarmedAttack.name || '武術徒手打擊',
          subtitle: '主要動作',
          meta: formatSkillMetaChips(unit.unarmedAttack),
          desc: unit.unarmedAttack.desc || ''
        })
      }));
    }

    if (unit.thrownAttack) {
      const usingExtra = !unit.hasAction && (unit.extraAttackPending || 0) > 0;
      const usable = Boolean(unit.hasAction || unit.hasHasteAction || (unit.extraAttackPending || 0) > 0);
      tabsData.basic.push(makeSlot({
        icon: 'fa-bullseye',
        label: shortenHotbarLabel(unit.thrownAttack.name),
        cost: usingExtra ? `×${unit.extraAttackPending}` : '投',
        active: battleState.selectedActionMode === 'thrown_attack',
        disabled: !usable,
        accent: 'amber',
        onClick: () => selectActionMode('thrown_attack'),
        onDetail: () => openSkillDetailModal(unit.name, unit.thrownAttack),
        tooltipHtml: buildHotbarTooltipHtml({
          title: unit.thrownAttack.name,
          subtitle: '投擲武器攻擊',
          meta: formatSkillMetaChips(unit.thrownAttack),
          desc: unit.thrownAttack.desc || ''
        })
      }));
    }

    if (unit.mainHandLightAttackUsedThisTurn && unit.offhandAttackPending && unit.hasBonusAction && unit.offhandAttack) {
      tabsData.basic.push(makeSlot({
        icon: 'fa-khanda',
        label: `副手:${shortenHotbarLabel(unit.offhandAttack.name)}`,
        cost: '附',
        active: battleState.selectedActionMode === 'offhand_attack',
        accent: 'amber',
        pulse: true,
        onClick: () => selectActionMode('offhand_attack'),
        tooltipHtml: buildHotbarTooltipHtml({
          title: `副手攻擊：${unit.offhandAttack.name}`,
          subtitle: '附贈動作',
          meta: formatSkillMetaChips(unit.offhandAttack),
          desc: '雙持輕型武器後可消耗附贈動作發動副手攻擊。'
        })
      }));
    }

    if (unit.gwmBonusAttackAvailable && unit.hasBonusAction && unit.basicAttack) {
      tabsData.basic.push(makeSlot({
        icon: 'fa-hammer',
        label: '巨武追擊',
        cost: '附',
        active: battleState.selectedActionMode === 'gwm_bonus_attack',
        accent: 'amber',
        pulse: true,
        onClick: () => selectActionMode('gwm_bonus_attack'),
        tooltipHtml: buildHotbarTooltipHtml({
          title: '巨武器大師追擊',
          subtitle: '附贈動作',
          desc: '重擊或擊殺敵人後解鎖的額外附贈近戰攻擊！'
        })
      }));
    }

    if (unit.extraAttackPending) {
      tabsData.basic.push(makeSlot({
        icon: 'fa-swords',
        label: `額外攻擊`,
        cost: `×${unit.extraAttackPending}`,
        active: battleState.selectedActionMode === 'extra_attack',
        accent: 'amber',
        pulse: true,
        onClick: () => selectActionMode('extra_attack'),
        tooltipHtml: buildHotbarTooltipHtml({
          title: `額外攻擊（剩 ${unit.extraAttackPending} 次）`,
          subtitle: '主要動作延伸',
          desc: '點選敵軍執行剩餘攻擊次數，或先移動調整站位。'
        })
      }));
      if (unit.classId === 'ranger' && unit.subclassId === 'beast_master') {
        tabsData.basic.push(makeSlot({
          icon: 'fa-paw',
          label: '命令夥伴',
          cost: '額',
          active: battleState.selectedActionMode === 'skill:rn_command_companion',
          accent: 'emerald',
          onClick: () => selectActionMode('skill:rn_command_companion'),
          tooltipHtml: buildHotbarTooltipHtml({
            title: '命令野獸夥伴攻擊',
            subtitle: '替代額外攻擊',
            desc: '指揮馴獸師野獸夥伴對射程內敵人發動攻擊。'
          })
        }));
      }
    }

    /* 拆分角色技能：職業能力 vs 戲法與法術 */
    const activeSkills = sortSkillsBySpellLevel(unit.skills || []).filter(sk => sk.type !== 'passive' && !sk.isReaction);
    const classFeatureSkills = [];
    const spellSkills = [];

    activeSkills.forEach(sk => {
      if ((sk.isCantrip || sk.spellLevel >= 1) && !sk.isKiSpell && !sk.isInvocationFeature) {
        spellSkills.push(sk);
      } else {
        classFeatureSkills.push(sk);
      }
    });

    /* --- 分頁 2：職業能力 --- */
    const sustainActions = getSustainableSpellActions(unit);
    sustainActions.forEach(act => {
      tabsData.class.push(makeSlot({
        icon: 'fa-bolt',
        label: shortenHotbarLabel(act.label),
        cost: act.actionTag === '附贈' ? '附' : '動',
        active: battleState.selectedActionMode === act.mode,
        disabled: !act.usable,
        accent: 'sky',
        onClick: () => selectActionMode(act.mode),
        tooltipHtml: buildHotbarTooltipHtml({
          title: act.label,
          subtitle: act.actionTag || '持續法術控制',
          desc: '操控目前已啟動的持續／專注法術效果。'
        })
      }));
    });

    classFeatureSkills.forEach(sk => tabsData.class.push(makeSkillSlot(sk, 'amber')));

    if (unit.concentratingOn) {
      tabsData.class.push(makeSlot({
        icon: 'fa-ban',
        label: '結束專注',
        cost: '由',
        accent: 'sky',
        onClick: cancelCurrentConcentration,
        tooltipHtml: buildHotbarTooltipHtml({
          title: `結束《${unit.concentratingOn.name}》專注`,
          subtitle: '自由動作',
          desc: '立即主動中止目前的專注法術與對應地形。'
        })
      }));
    }

    /* --- 分頁 3：戲法與法術 --- */
    spellSkills.forEach(sk => {
      const accent = sk.isCantrip ? 'sky' : sk.spellLevel === 1 ? 'indigo' : sk.spellLevel === 2 ? 'purple' : 'fuchsia';
      tabsData.spells.push(makeSkillSlot(sk, accent));
    });

    /* --- 分頁 4：道具與通用 --- */
    const activeMagicItems = getActiveMagicItemActions(unit);
    activeMagicItems.forEach(entry => {
      tabsData.items.push(makeSlot({
        icon: entry.icon || 'fa-wand-sparkles',
        label: shortenHotbarLabel(entry.label),
        cost: '裝備',
        active: battleState.selectedActionMode === entry.mode,
        disabled: !entry.usable,
        accent: 'amber',
        onClick: () => selectActionMode(entry.mode),
        tooltipHtml: buildHotbarTooltipHtml({
          title: entry.label,
          subtitle: '魔法裝備主動能力',
          desc: entry.item?.description || '啟動已裝備魔法物品的主動效果。'
        })
      }));
    });

    const availableConsumables = unit.isSummon
      ? []
      : Object.values(CONSUMABLES).filter(item => (campaignState.consumables[item.id] || 0) > 0);
    availableConsumables.forEach(item => {
      const stock = campaignState.consumables[item.id] || 0;
      const mode = `consumable:${item.id}`;
      const usable = canUseCampaignConsumable(unit, item.id);
      tabsData.items.push(makeSlot({
        icon: item.icon || 'fa-flask',
        label: shortenHotbarLabel(item.name),
        cost: `×${stock}`,
        active: battleState.selectedActionMode === mode,
        disabled: !usable,
        accent: 'emerald',
        onClick: () => useCampaignConsumable(item.id),
        tooltipHtml: buildHotbarTooltipHtml({
          title: `${item.name}（庫存 ×${stock}）`,
          subtitle: item.action === 'bonus' ? '附贈動作' : '主要動作',
          desc: item.desc || item.description || '消耗品道具／法術捲軸。'
        })
      }));
    });

    const existingSkillTypes = new Set((unit.skills || []).map(sk => sk.type));
    const stdActions = [
      { key: 'std_dodge', skillType: 'dodge', name: '閃避', fullName: '閃避 (Dodge)', icon: 'fa-shield', desc: '直到下回合開始前，任何敵人對你的攻擊檢定承受劣勢。' },
      { key: 'std_dash', skillType: 'dash', name: '疾走', fullName: '疾走 (Dash)', icon: 'fa-person-running', desc: '本回合獲得額外移動力（移動速度翻倍）。' },
      { key: 'std_disengage', skillType: 'disengage', name: '撤離', fullName: '撤離 (Disengage)', icon: 'fa-door-open', desc: '本回合移動不會觸發任何敵人的借機攻擊。' }
    ].filter(sa => !(unit.isSummon && existingSkillTypes.has(sa.skillType)));

    const adjacentSleepyAllies = getAdjacentSleepyAllies(unit);
    if (adjacentSleepyAllies.length > 0 && !isIncapacitated(unit)) {
      const names = adjacentSleepyAllies.map(a => a.name.split(' · ')[0]).join('、');
      stdActions.unshift({
        key: 'std_wake_ally',
        name: '搖醒隊友',
        fullName: `搖醒隊友（${names}）`,
        icon: 'fa-hand',
        desc: '消耗主要動作搖醒相鄰 1 格內沉睡或受催眠的隊友。'
      });
    }

    stdActions.forEach(sa => {
      const supportsHaste = sa.key === 'std_dash' || sa.key === 'std_disengage';
      const hasteUnlocked = supportsHaste && !unit.hasAction && Boolean(unit.hasHasteAction);
      const disabled = !unit.hasAction && !hasteUnlocked;
      tabsData.items.push(makeSlot({
        icon: sa.icon,
        label: sa.name,
        cost: hasteUnlocked ? '速' : '動',
        disabled,
        accent: hasteUnlocked ? 'sky' : 'slate',
        onClick: () => selectActionMode(sa.key),
        onDetail: () => openSkillDetailModal('D&D 5e 通用動作', { name: sa.fullName, range: 0, durationText: '主要動作', desc: sa.desc }),
        tooltipHtml: buildHotbarTooltipHtml({
          title: sa.fullName,
          subtitle: hasteUnlocked ? '加速額外動作' : '通用主要動作',
          desc: sa.desc
        })
      }));
    });
  }

  /* 同步 4 分頁籤文字、數量與高亮 */
  const tabLabels = {
    basic: '基礎與武器',
    class: '職業能力',
    spells: '戲法與法術',
    items: '道具與通用'
  };
  document.querySelectorAll('#hotbar-tabs [data-hotbar-tab]').forEach(tabBtn => {
    const key = tabBtn.dataset.hotbarTab;
    const count = tabsData[key]?.length || 0;
    tabBtn.textContent = count > 0 ? `${tabLabels[key]}(${count})` : tabLabels[key];
    const isSelected = key === activeHotbarTab;
    tabBtn.classList.toggle('hotbar-tab-active', isSelected);
    tabBtn.classList.toggle('opacity-50', count === 0 && !isSelected);
  });

  /* 快捷上下文列（專長切換、術士超魔開關、酸液飛濺確認、略過額外攻擊） */
  if (contextBar) {
    contextBar.innerHTML = '';
    const ctxButtons = [];
    if (battleState.multiSelectState?.mode === 'acid_splash') {
      const acidBtn = document.createElement('button');
      acidBtn.type = 'button';
      acidBtn.className = 'px-2 py-0.5 bg-lime-600/35 hover:bg-lime-500/45 border border-lime-400 text-lime-100 text-[10px] font-black shrink-0';
      acidBtn.textContent = '🧪 酸液直接施放';
      acidBtn.onclick = () => confirmAcidSplashSingle();
      ctxButtons.push(acidBtn);
    }
    if (unit.extraAttackPending) {
      const skipBtn = document.createElement('button');
      skipBtn.type = 'button';
      skipBtn.className = 'px-2 py-0.5 bg-slate-900 hover:bg-slate-800 border border-slate-600 text-slate-300 text-[10px] font-bold shrink-0';
      skipBtn.textContent = `略過額外攻擊×${unit.extraAttackPending}`;
      skipBtn.onclick = skipExtraAttack;
      ctxButtons.push(skipBtn);
    }
    if (hasGreatWeaponMasterFeat(unit) && Boolean(unit.basicAttack?.heavyWeapon && !unit.basicAttack.isRangedWeapon)) {
      const isOn = Boolean(unit.greatWeaponMasterMode);
      const b = document.createElement('button');
      b.type = 'button';
      b.id = 'btn-toggle-gwm';
      b.className = `px-2 py-0.5 border text-[10px] font-black shrink-0 ${isOn ? 'bg-amber-400 text-slate-950 border-amber-200' : 'bg-slate-900 text-amber-200 border-amber-500/50'}`;
      b.textContent = `⚔️巨武 ${isOn ? '開' : '關'}`;
      b.title = '巨武器大師 (-5 命中 / +10 傷害)';
      b.onclick = () => toggleGreatWeaponMasterMode();
      ctxButtons.push(b);
    }
    if (hasSharpshooterFeat(unit) && Boolean(unit.basicAttack?.isRangedWeapon || unit.offhandAttack?.isRangedWeapon)) {
      const isOn = Boolean(unit.sharpshooterMode);
      const b = document.createElement('button');
      b.type = 'button';
      b.id = 'btn-toggle-sharpshooter';
      b.className = `px-2 py-0.5 border text-[10px] font-black shrink-0 ${isOn ? 'bg-emerald-400 text-slate-950 border-emerald-200' : 'bg-slate-900 text-emerald-200 border-emerald-500/50'}`;
      b.textContent = `🎯神射 ${isOn ? '開' : '關'}`;
      b.title = '神射手 (-5 命中 / +10 傷害)';
      b.onclick = () => toggleSharpshooterMode();
      ctxButtons.push(b);
    }
    if (unit.classId === 'sorcerer' && (unit.metamagicIds || []).length > 0) {
      (unit.metamagicIds || []).forEach(metaId => {
        const meta = SORCERER_METAMAGICS.find(m => m.metamagicId === metaId);
        if (!meta) return;
        const isEmp = metaId === 'empowered';
        const isOn = !isEmp && unit.activeMetamagic === metaId;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `px-1.5 py-0.5 border text-[10px] font-bold shrink-0 ${isOn ? 'bg-rose-500 text-white border-rose-200' : 'bg-slate-900 text-rose-200 border-rose-500/45'}`;
        b.textContent = `${isOn ? '✓' : ''}${meta.name.replace(/^超魔：/, '').replace(/\s*\(.*\)/, '')}`;
        b.title = `${meta.name} (${meta.spCost || 1} SP)`;
        b.onclick = () => toggleSorcererMetamagic(metaId);
        ctxButtons.push(b);
      });
    }
    if (ctxButtons.length > 0) {
      ctxButtons.forEach(el => contextBar.appendChild(el));
    } else {
      contextBar.innerHTML = '<span class="font-mono-retro text-[9px] text-slate-400 hidden xl:inline shrink-0">[Tab] 切頁 · [1-9] 施放 · 右鍵詳情</span>';
    }
  }

  /* 渲染目前分頁的復古方形技能格（1–9 熱鍵標記 ＋ 向上浮動 Tooltip） */
  const currentSlots = tabsData[activeHotbarTab] || [];
  if (btnGrid) {
    const frag = document.createDocumentFragment();
    if (currentSlots.length === 0) {
      const emptyEl = document.createElement('div');
      emptyEl.className = 'w-full h-full flex items-center justify-center text-xs text-slate-500 border border-dashed border-slate-700/80 bg-slate-950/40';
      emptyEl.textContent = '此分頁目前無可用技能（按 Tab 切換其他分頁）';
      frag.appendChild(emptyEl);
    } else {
      currentSlots.forEach((slot, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.hotbarIndex = String(idx + 1);
        if (slot.disabled) btn.setAttribute('aria-disabled', 'true');
        const accentCls = `hotbar-accent-${slot.accent || 'amber'}`;
        btn.className = `hotbar-slot ${accentCls} ${slot.active ? 'hotbar-slot-active' : ''} ${slot.disabled ? 'hotbar-slot-disabled' : ''} ${slot.pulse ? 'animate-pulse' : ''}`.trim();
        const hotkeyHtml = idx < 9 ? `<span class="hotbar-key">${idx + 1}</span>` : '';
        const costHtml = slot.cost ? `<span class="hotbar-cost">${slot.cost}</span>` : '';
        btn.innerHTML = `
          ${hotkeyHtml}
          ${costHtml}
          <i class="fa-solid ${slot.icon} hotbar-icon"></i>
          <span class="hotbar-label">${slot.label}</span>
        `;
        if (slot.onDetail) {
          bindLongPress(btn, () => slot.onClick?.(), () => slot.onDetail());
          btn.addEventListener('contextmenu', e => {
            e.preventDefault();
            slot.onDetail();
          });
        } else {
          btn.addEventListener('click', () => slot.onClick?.());
        }
        if (slot.tooltipHtml) {
          btn.addEventListener('mouseenter', () => showHotbarTooltip(slot.tooltipHtml));
          btn.addEventListener('mouseleave', hideHotbarTooltip);
          btn.addEventListener('focus', () => showHotbarTooltip(slot.tooltipHtml));
          btn.addEventListener('blur', hideHotbarTooltip);
        }
        frag.appendChild(btn);
      });
    }
    btnGrid.replaceChildren(frag);
  }

  /* 底部右側：悔棋與結束回合按鈕狀態 */
  const canUndo = hasUndoableAction() && !battleState.isAnimating && !awaitingRoll;
  const undoLabel = document.getElementById('undo-move-label');
  if (undoLabel) undoLabel.textContent = '悔棋(Z)';
  if (undoBtn) undoBtn.disabled = !canUndo;

  const sustainActionsCheck = isBeastCompanion ? [] : getSustainableSpellActions(unit);
  const activeMagicItemsCheck = isBeastCompanion ? [] : getActiveMagicItemActions(unit);
  const hasAnyBonus = !isBeastCompanion && (
    (unit.skills || []).some(sk => sk.isBonusAction && canUseSkill(unit, sk)) ||
    sustainActionsCheck.some(a => a.usable) ||
    Boolean(unit.gwmBonusAttackAvailable && unit.hasBonusAction)
  );
  const hasOffhandAttack = !isBeastCompanion && unit.mainHandLightAttackUsedThisTurn && unit.offhandAttackPending && unit.hasBonusAction;
  const hasUsableMagicItem = activeMagicItemsCheck.some(a => a.usable);
  const hasPendingMultiTarget = Boolean(battleState.multiSelectState?.isTwinnedSecondTarget) || (unit.flurryAttacksPending || 0) > 0;
  const allActionsSpent = !unit.hasAction && !unit.hasHasteAction && !hasAnyBonus && !hasOffhandAttack && !unit.extraAttackPending && !hasUsableMagicItem && !hasPendingMultiTarget;
  const isEndArmed = battleState.endTurnConfirmArmedUid === unit.uid && battleState.endTurnConfirmArmedUntil > Date.now();

  if (endBtn && endLabel) {
    if (isEndArmed) {
      endLabel.textContent = '再按確認結束';
      endBtn.className = 'flex-1 retro-end-turn-btn retro-end-turn-warn px-3 py-2 font-black text-xs xl:text-sm flex items-center justify-center gap-1.5 transition active:scale-95 whitespace-nowrap animate-pulse';
    } else if (allActionsSpent) {
      endLabel.textContent = '結束回合';
      endBtn.className = 'flex-1 retro-end-turn-btn retro-end-turn-ready px-3 py-2 font-black text-xs xl:text-sm flex items-center justify-center gap-1.5 transition active:scale-95 whitespace-nowrap';
    } else {
      endLabel.textContent = '結束回合';
      endBtn.className = 'flex-1 retro-end-turn-btn px-3 py-2 font-black text-xs xl:text-sm flex items-center justify-center gap-1.5 transition active:scale-95 whitespace-nowrap';
    }
    endBtn.classList.toggle('opacity-40', awaitingRoll);
    endBtn.classList.toggle('cursor-not-allowed', awaitingRoll);
  }
  renderD20ResolutionPanel(popD20Die);
}

export function renderAllBattleUI({ popD20Die = false } = {}) {
  renderInitiativeBar();
  renderBoard();
  const inspectPt = battleState.hoverTile || battleState.inspectedTile;
  if (inspectPt) {
    updateInspector(inspectPt.x, inspectPt.y);
  }
  renderActiveUnitPanel({ popD20Die });
}

let aoeHotkeysBound = false;

export function initGameUI() {
  renderDifficultyButtons();
  renderPrepCards();
  if (!aoeHotkeysBound && typeof window !== 'undefined') {
    aoeHotkeysBound = true;
    window.addEventListener('keydown', event => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const tag = event.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || event.target?.isContentEditable) return;

      const key = event.key;

      /* ESC 鍵：全域系統優先序（先關子彈窗 -> 取消技能／預覽 -> 開關 ESC 系統暫停選單） */
      if (key === 'Escape') {
        event.preventDefault();
        const closeableModals = [
          { id: 'skill-detail-modal', close: () => closeSkillDetailModal() },
          { id: 'prep-spell-picker-modal', close: () => closePrepSpellPickerModal() },
          { id: 'prep-difficulty-vault-modal', close: () => closePrepDifficultyVaultModal() },
          { id: 'pre-battle-prep-modal', close: () => closePreBattlePrepModal({ notifyCancel: true }) },
          { id: 'rules-modal', close: () => toggleRulesModal(false) },
          { id: 'class-compendium-modal', close: () => toggleClassCompendiumModal(false) },
          { id: 'system-settings-modal', close: () => toggleSystemSettingsModal(false) }
        ];
        for (const m of closeableModals) {
          const el = document.getElementById(m.id);
          if (el && !el.classList.contains('hidden')) {
            m.close();
            return;
          }
        }
        const cbModal = document.getElementById('character-builder-modal');
        if (cbModal && !cbModal.classList.contains('hidden')) {
          cbModal.classList.add('hidden');
          return;
        }
        if (isPauseMenuOpen()) {
          togglePauseMenu(false);
          return;
        }
        if (battleState.active) {
          if (battleState.lockedAoeTarget) {
            cancelLockedAoePreview();
            return;
          }
          if (battleState.lockedMoveTarget) {
            cancelLockedMovePreview();
            return;
          }
          if (battleState.multiSelectState) {
            cancelPendingMultiSelect();
            return;
          }
          const curr = getCurrentUnit();
          if (curr?.faction === 'player' && !battleState.pendingRollResolution && !battleState.isAnimating &&
            battleState.selectedActionMode && battleState.selectedActionMode !== 'move') {
            selectActionMode('move');
            return;
          }
        }
        const titleEl = document.getElementById('screen-title');
        const onTitle = titleEl && !titleEl.classList.contains('hidden');
        if (!onTitle) {
          togglePauseMenu(true);
        }
        return;
      }

      /* 小隊編組畫面（Hero Dossier）：← / → 快速切換冒險者分頁 */
      const prepEl = document.getElementById('screen-prep');
      if (prepEl && !prepEl.classList.contains('hidden') && !isPauseMenuOpen()) {
        const prepModalOpen = [
          'prep-spell-picker-modal', 'prep-difficulty-vault-modal', 'character-builder-modal',
          'rules-modal', 'skill-detail-modal', 'class-compendium-modal', 'system-settings-modal'
        ].some(id => {
          const el = document.getElementById(id);
          return el && !el.classList.contains('hidden');
        });
        if (!prepModalOpen && (key === 'ArrowLeft' || key === 'ArrowRight')) {
          event.preventDefault();
          stepPrepSlot(key === 'ArrowRight' ? 1 : -1);
          return;
        }
      }

      if (!battleState.active || isPauseMenuOpen()) return;

      const hasOpenModal = [
        'rules-modal', 'skill-detail-modal', 'class-compendium-modal',
        'character-builder-modal', 'campaign-camp-modal', 'campaign-inventory-modal',
        'campaign-shop-modal', 'level-up-modal', 'system-settings-modal', 'result-modal'
      ].some(id => {
        const el = document.getElementById(id);
        return el && !el.classList.contains('hidden');
      });
      if (hasOpenModal) return;

      /* L：展開／收摺戰鬥日誌 */
      if (key === 'l' || key === 'L') {
        event.preventDefault();
        toggleCombatLogExpand();
        return;
      }

      /* Tab：切換 Hotbar 技能分頁 */
      if (key === 'Tab') {
        event.preventDefault();
        cycleHotbarTab();
        return;
      }

      /* R：旋轉範圍法術方向 */
      if (key === 'r' || key === 'R') {
        const curr = getCurrentUnit();
        const sk = curr?.faction === 'player' ? getSelectedAoeSkill(curr) : null;
        const canRotate = sk && (
          isRotatableAoeShape(sk.aoeShape) ||
          (isDirectionalSelfAoeShape(sk.aoeShape) && battleState.lockedAoeTarget)
        );
        if (canRotate) {
          event.preventDefault();
          rotateAoeDirection();
        }
        return;
      }

      /* Enter：確認待處理擲骰或鎖定預覽 */
      if (key === 'Enter') {
        if (battleState.pendingRollResolution) {
          const confirmBtn = document.querySelector('#d20-confirm-row button');
          if (confirmBtn) {
            event.preventDefault();
            confirmBtn.click();
          }
          return;
        }
        if (battleState.lockedAoeTarget) {
          event.preventDefault();
          confirmLockedAoeCast();
          return;
        }
        if (battleState.lockedMoveTarget) {
          event.preventDefault();
          confirmLockedMove();
          return;
        }
        return;
      }

      /* Space：結束當前角色回合（有反應彈窗、敵軍回合、動畫中或鎖定預覽時鎖定防止誤觸） */
      if (key === ' ') {
        event.preventDefault();
        if (battleState.pendingRollResolution || battleState.isAnimating || battleState.lockedAoeTarget || battleState.lockedMoveTarget) {
          return;
        }
        const curr = getCurrentUnit();
        if (curr && curr.faction === 'player') {
          requestEndCurrentUnitTurn();
        }
        return;
      }

      if (battleState.pendingRollResolution || battleState.isAnimating) return;
      const curr = getCurrentUnit();
      if (!curr || curr.faction !== 'player') return;

      /* E：兼容舊結束回合熱鍵 */
      if (key === 'e' || key === 'E') {
        event.preventDefault();
        requestEndCurrentUnitTurn();
        return;
      }
      /* Z：悔棋 */
      if (key === 'z' || key === 'Z') {
        if (hasUndoableAction()) {
          event.preventDefault();
          undoPlayerMove();
        }
        return;
      }
      /* M：快速切回移動 */
      if (key === 'm' || key === 'M') {
        event.preventDefault();
        selectActionMode('move');
        return;
      }
      /* 1–9：快速選取底部 Hotbar 對應位置的技能／攻擊 */
      if (/^[1-9]$/.test(key)) {
        const slotBtn = document.querySelector(`#action-buttons-grid button[data-hotbar-index="${key}"]`);
        if (slotBtn && !slotBtn.disabled && slotBtn.getAttribute('aria-disabled') !== 'true') {
          event.preventDefault();
          slotBtn.click();
        }
      }
    });
  }
}
