/** 先攻條、骰盅、檢視器、行動面板與戰鬥日誌。 */
import {
  canUseCampaignConsumable,
  canUseSkill,
  cancelCurrentConcentration,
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
  selectActionMode,
  skipExtraAttack,
  toggleGreatWeaponMasterMode,
  toggleSharpshooterMode,
  toggleSorcererMetamagic,
  useCampaignConsumable
} from '../core/combat.js';
import { campaignState } from '../core/campaignState.js';
import { getEffectiveMaxHp, getEffectiveSpeed, getUnitConditions, isIncapacitated, isMovementDisabled } from '../core/conditions.js';
import { evaluateLineAndCoverBetweenUnits, formatMove, getAffectedTilesForAoe, getAoeRotationLabel, getAoeShapeLabel, isRotatableAoeShape } from '../core/geometry.js';
import { battleState, getCurrentUnit, getOccupyingUnitAt, getPillarAt, getUnitAt } from '../core/state.js';
import { CONSUMABLES } from '../data/items.js';
import { SORCERER_METAMAGICS, sortSkillsBySpellLevel } from '../data/classRules.js';
import { cancelLockedAoePreview, confirmLockedAoeCast, getSelectedAoeSkill, isDirectionalSelfAoeShape, renderBoard, rotateAoeDirection } from './boardView.js';
import { bindLongPress, openSkillDetailModal } from './modals.js';
import { renderDifficultyButtons, renderPrepCards } from './prepView.js';

export function showToast(msg) {
  const box = document.getElementById('toast-box');
  document.getElementById('toast-msg').textContent = msg;
  box.classList.remove('opacity-0');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => box.classList.add('opacity-0'), 2300);
}

export function formatStatusDuration(s) {
  if (!s || typeof s.duration !== 'number') return '';
  if (s.duration >= 150) return '持續至整場戰鬥 (延時翻倍)';
  if (s.duration >= 50) return '持續至整場戰鬥';
  return `剩 ${s.duration} 輪`;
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
  if (!panel || !numEl || !boxEl) return;

  const pending = battleState.pendingRollResolution;
  if (pending) {
    if (pending === lastRenderedPendingRef) {
      if (popDie) {
        boxEl.classList.remove('dice-pop');
        void boxEl.offsetWidth;
        boxEl.classList.add('dice-pop');
      }
      return;
    }
    lastRenderedPendingRef = pending;
    panel.className = 'fantasy-panel rounded-2xl border-2 border-amber-400 ring-2 ring-amber-400/45 bg-slate-950/95 px-3 py-2.5 shadow-lg shadow-amber-500/15 transition';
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

    panel.className = 'fantasy-panel rounded-2xl border-2 border-amber-400 ring-2 ring-amber-400/45 bg-slate-950/95 px-3 py-2.5 shadow-lg shadow-amber-500/15 transition';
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

  panel.className = 'fantasy-panel rounded-2xl border border-amber-400/35 bg-slate-950/90 px-3 py-2.5 transition';
  if (actionsWrap) {
    actionsWrap.classList.add('hidden');
    actionsWrap.innerHTML = '';
  }
  if (confirmRow) {
    confirmRow.classList.add('hidden');
    confirmRow.innerHTML = '';
  }
  if (dieLabelEl) dieLabelEl.textContent = '1D20';
  numEl.className = 'font-fantasy text-lg font-black leading-none text-white';

  const last = battleState.lastD20Summary;
  if (!last) {
    if (badgeEl) {
      badgeEl.textContent = '待命';
      badgeEl.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-400';
    }
    numEl.textContent = '--';
    titleEl.textContent = 'D20 擲骰與反應結算就緒';
    formEl.textContent = '敵我雙方所有攻擊檢定、豁免檢定與反應介入皆會暫停於此，由您確認後結算。';
    outEl.textContent = '長按任何技能按鈕可查看完整規則與作用幾何';
    outEl.className = 'text-[11px] font-bold text-slate-400';
    return;
  }

  if (badgeEl) {
    badgeEl.textContent = '已結算';
    badgeEl.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-300';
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
}

export function spawnFloatingText(x, y, text, colorClass = 'text-amber-300') {
  const tile = document.getElementById(`tile-${x}-${y}`);
  if (!tile) return;
  const el = document.createElement('div');
  el.className = `floating-combat-text text-[11px] sm:text-xs ${colorClass}`;
  el.textContent = text;
  tile.appendChild(el);
  setTimeout(() => el.remove(), 1180);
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

export function renderInitiativeBar() {
  const bar = document.getElementById('initiative-bar');
  if (!bar) return;
  const curr = getCurrentUnit();
  const prevScrollLeft = bar.scrollLeft || 0;
  const fragment = document.createDocumentFragment();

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
    pill.innerHTML = `
      <i class="fa-solid ${u.icon} ${u.faction === 'player' ? 'text-sky-300' : 'text-rose-400'}"></i>
      <span>${u.name.split(' · ')[0]}</span>
      ${pillSizeBadge}
      <span class="text-[10px] opacity-75">(${u.hp}/${getEffectiveMaxHp(u)})</span>
    `;
    fragment.appendChild(pill);
  });
  bar.replaceChildren(fragment);
  bar.scrollLeft = prevScrollLeft;
}

export function updateInspector(x, y) {
  const panel = document.getElementById('inspector-panel');
  if (!panel) return;
  panel.className = 'fantasy-panel rounded-2xl p-3 text-xs h-24 min-h-[96px] max-h-24 overflow-y-auto shrink-0';
  const tileKey = `${x},${y}`;
  if (panel.dataset.lastTileKey !== tileKey) {
    panel.dataset.lastTileKey = tileKey;
    panel.scrollTop = 0;
  }
  const currUnit = getCurrentUnit();
  const zoneOnTile = battleState.activeZones.find(z => z.tiles.some(pt => pt.x === x && pt.y === y));
  const zoneTag = zoneOnTile
    ? `<div class="text-[11px] text-sky-300 font-bold"><i class="fa-solid fa-sparkles mr-1"></i>持續法術地形：【${zoneOnTile.name}】（施法者：${zoneOnTile.casterName} · 剩 ${zoneOnTile.duration} 輪）</div>`
    : '';

  const pillar = getPillarAt(x, y);
  if (pillar) {
    if (pillar.isConjuredObstacle) {
      panel.innerHTML = `
        <div class="flex items-center justify-between">
          <span class="font-bold text-sky-300"><i class="fa-solid fa-cube mr-1.5"></i>微型召喚障礙物 (${x + 1}, ${y + 1})</span>
          <span class="text-[11px] text-slate-400">阻擋移動 · 提供半掩體 (+2 AC) · 不阻擋視線</span>
        </div>
      `;
    } else {
      const obSize = pillar.size || 'medium';
      const obName = pillar.name || '戰術石柱';
      const obIcon = pillar.icon || 'fa-monument';
      const obSizeBadge = obSize === 'huge'
        ? '<span class="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-[10px] text-amber-200">巨型障礙 · 7 格</span>'
        : obSize === 'large'
          ? '<span class="px-1.5 py-0.5 rounded bg-orange-500/20 border border-orange-400/50 text-[10px] text-orange-200">大型障礙 · 3 格</span>'
          : '<span class="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 text-[10px] text-slate-300">中型障礙 · 1 格</span>';
      panel.innerHTML = `
        <div class="flex flex-col gap-1">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-bold text-amber-300 flex items-center gap-1.5"><i class="fa-solid ${obIcon}"></i>${obName} (${x + 1}, ${y + 1}) ${obSizeBadge}</span>
            <span class="text-[11px] text-slate-300">全佔據格阻擋移動與視線 · 提供全掩體／斜側四分之三掩體 (+5 AC)</span>
          </div>
          ${pillar.desc ? `<div class="text-[11px] text-slate-400">${pillar.desc}</div>` : ''}
        </div>
      `;
    }
    return;
  }

  const target = getOccupyingUnitAt(x, y);
  if (!target) {
    panel.innerHTML = `
      <div class="flex flex-col gap-1">
        <div class="text-slate-400 flex items-center justify-between">
          <span><i class="fa-solid fa-border-none text-slate-500 mr-1.5"></i>地牢石磚 (${x + 1}, ${y + 1})${battleState.terrainName ? ` · ${battleState.terrainName}` : ''}</span>
          <span class="text-[11px]">懸停或點擊單位／障礙物可查看掩體與詳細狀態</span>
        </div>
        ${zoneTag}
      </div>
    `;
    return;
  }

  let coverText = '';
  if (currUnit && currUnit.uid !== target.uid) {
    const cov = evaluateLineAndCoverBetweenUnits(currUnit, target);
    if (cov.coverBonus > 0) {
      coverText = ` · <span class="text-amber-300 font-bold">${cov.coverName} (+${cov.coverBonus} AC)</span>`;
    }
  }

  const sizeLabel = target.size === 'huge'
    ? ' <span class="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-[10px] text-amber-200">巨型 7 格</span>'
    : target.size === 'large'
      ? ' <span class="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-400/50 text-[10px] text-rose-200">大型 3 格</span>'
      : '';

  const statusBadges = target.statuses.length > 0
    ? target.statuses.map(s => {
        const rem = formatStatusDuration(s);
        return `<span class="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] text-amber-200">${s.name}${rem ? ` · ${rem}` : ''}</span>`;
      }).join(' ')
    : '<span class="text-[11px] text-slate-500">無特殊狀態</span>';

  const deathText = (target.faction === 'player' && target.hp <= 0)
    ? ` · <span class="text-rose-400 font-bold">瀕死豁免 成功 ${target.deathSaves.success}/3 · 失敗 ${target.deathSaves.failure}/3</span>`
    : '';

  panel.innerHTML = `
    <div class="flex flex-col gap-1.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="font-bold ${target.faction === 'player' ? 'text-sky-300' : 'text-rose-400'}">
          <i class="fa-solid ${target.icon} mr-1"></i>${target.name}${sizeLabel}
        </span>
        <span class="text-slate-300">
          HP <b>${target.hp}/${getEffectiveMaxHp(target)}</b>${target.tempHp ? ` (+${target.tempHp} 暫時 HP)` : ''} · AC <b>${getEffectiveAC(target)}</b>${coverText}${deathText}
        </span>
      </div>
      <div class="flex flex-wrap items-center gap-1">${statusBadges}</div>
      ${zoneTag}
    </div>
  `;
}

export function renderActiveUnitPanel({ popD20Die = false } = {}) {
  const unit = getCurrentUnit();
  const nameEl = document.getElementById('active-unit-name');
  const statusEl = document.getElementById('active-unit-status');
  const statsEl = document.getElementById('active-unit-stats');
  const badgeEl = document.getElementById('active-unit-badge');
  const resBar = document.getElementById('active-resources-bar');
  const btnGrid = document.getElementById('action-buttons-grid');
  const undoBtn = document.getElementById('btn-undo-move');
  const endBtn = document.getElementById('btn-end-turn');
  const endLabel = document.getElementById('end-turn-label');
  const stepStatus = document.getElementById('turn-step-status');

  if (!unit) return;

  const isPlayer = unit.faction === 'player';

  badgeEl.className = `w-10 h-10 rounded-xl bg-gradient-to-br ${
    isPlayer
      ? `${unit.tokenBg || 'from-sky-600 to-blue-900 border-sky-300'} border-2 border-amber-300/90 ring-2 ring-sky-300/60 shadow-[0_0_10px_rgba(56,189,248,0.45)]`
      : 'from-rose-700 to-red-950 border border-rose-300'
  } flex items-center justify-center text-white font-bold text-lg shadow`;
  badgeEl.innerHTML = `<i class="fa-solid ${unit.icon}"></i>`;

  const activeSizeTag = unit.size === 'huge' ? ' · 巨型 7 格' : unit.size === 'large' ? ' · 大型 3 格' : '';
  nameEl.textContent = unit.name;
  statusEl.textContent = `${isPlayer ? (unit.className || '冒險者') : (unit.role || '地牢敵軍')}${activeSizeTag}`;
  statsEl.textContent = `HP: ${unit.hp}/${getEffectiveMaxHp(unit)} · AC: ${getEffectiveAC(unit)} · 先攻: ${unit.initiative}`;

  const rotateBtn = document.getElementById('btn-rotate-aoe');
  if (rotateBtn) {
    const selectedAoe = isPlayer ? getSelectedAoeSkill(unit) : null;
    const lockedMatch = battleState.lockedAoeTarget && battleState.lockedAoeTarget.mode === battleState.selectedActionMode;
    if (selectedAoe && isRotatableAoeShape(selectedAoe.aoeShape)) {
      rotateBtn.classList.remove('hidden');
      rotateBtn.textContent = `🔄 旋轉方向 ${getAoeRotationLabel()} (R)`;
    } else if (selectedAoe && isDirectionalSelfAoeShape(selectedAoe.aoeShape) && lockedMatch) {
      rotateBtn.classList.remove('hidden');
      rotateBtn.textContent = '🔄 旋轉範圍方向 (R)';
    } else {
      rotateBtn.classList.add('hidden');
    }
  }

  document.getElementById('econ-move').textContent = `移動: ${formatMove(unit.remainingMove)}/${formatMove(getEffectiveSpeed(unit))}`;
  document.getElementById('econ-action').textContent = `主要動作: ${unit.hasAction ? '可用' : '已用'}`;
  document.getElementById('econ-action').className = `px-2 py-1 rounded-lg border font-bold ${
    unit.hasAction ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300' : 'bg-slate-900 border-slate-800 text-slate-500'
  }`;
  const hasteEconEl = document.getElementById('econ-haste-action');
  if (hasteEconEl) {
    const isHasted = unit.hasHasteAction || unit.statuses?.some(s => s.hasteAction || ['haste', 'potion_speed'].includes(s.id));
    if (isHasted) {
      hasteEconEl.classList.remove('hidden');
      hasteEconEl.textContent = `⚡ 加速額外動作: ${unit.hasHasteAction ? '可用' : '已用'}`;
      hasteEconEl.className = `px-2 py-1 rounded-lg border font-black ${
        unit.hasHasteAction
          ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200 ring-1 ring-cyan-400/60'
          : 'bg-slate-900 border-slate-800 text-slate-500'
      }`;
    } else {
      hasteEconEl.classList.add('hidden');
    }
  }
  document.getElementById('econ-bonus').textContent = `附贈動作: ${unit.hasBonusAction ? '可用' : '已用'}`;
  document.getElementById('econ-bonus').className = `px-2 py-1 rounded-lg border font-bold ${
    unit.hasBonusAction ? 'bg-amber-500/20 border-amber-500/40 text-amber-300' : 'bg-slate-900 border-slate-800 text-slate-500'
  }`;
  document.getElementById('econ-reaction').textContent = `反應: ${unit.hasReaction ? '可用' : '已用'}`;
  document.getElementById('econ-reaction').className = `px-2 py-1 rounded-lg border font-bold ${
    unit.hasReaction ? 'bg-purple-500/20 border-purple-500/40 text-purple-300' : 'bg-slate-900 border-slate-800 text-slate-500'
  }`;

  const resChips = [];
  if (unit.spellSlots) {
    if (unit.spellSlots[1] !== undefined && (unit.spellSlots[1] > 0 || unit.id !== 'warlock')) {
      resChips.push(`<span class="px-2 py-0.5 rounded bg-indigo-500/20 border border-indigo-500/40 text-indigo-200 font-bold">1環法術位: ${unit.spellSlots[1]}</span>`);
    }
    if (unit.spellSlots[2] !== undefined && unit.spellSlots[2] > 0) {
      resChips.push(`<span class="px-2 py-0.5 rounded bg-purple-500/20 border border-purple-500/40 text-purple-200 font-bold">2環法術位: ${unit.spellSlots[2]}</span>`);
    }
    if (unit.spellSlots[3] !== undefined && unit.spellSlots[3] > 0) {
      resChips.push(`<span class="px-2 py-0.5 rounded bg-fuchsia-500/20 border border-fuchsia-500/40 text-fuchsia-200 font-bold">3環法術位: ${unit.spellSlots[3]}</span>`);
    }
  }
  if (unit.resourcePool) {
    resChips.push(`<span class="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-200 font-bold">${unit.resourcePool.name}: ${unit.resourcePool.current}/${unit.resourcePool.max}</span>`);
  }
  if (unit.classId === 'paladin' && typeof unit.channelDivinityRemaining === 'number') {
    resChips.push(`<span class="px-2 py-0.5 rounded bg-yellow-500/20 border border-yellow-400/40 text-yellow-200 font-bold">✝️引導神力: ${unit.channelDivinityRemaining}/1</span>`);
  }
  if (unit.classId === 'sorcerer' && unit.subclassId === 'wild_magic') {
    resChips.push(`<span class="px-2 py-0.5 rounded bg-fuchsia-500/20 border border-fuchsia-400/40 text-fuchsia-200 font-bold">🌀混沌之潮: ${unit.tidesOfChaosAvailable ? '就緒' : '待浪湧重置'}</span>`);
  }
  if (unit.infernalLegacy) {
    resChips.push(`<span class="px-2 py-0.5 rounded bg-orange-500/20 border border-orange-400/40 text-orange-200 font-bold">🔥煉獄叱喝: ${unit.infernalRebukeRemaining ?? 0}/1</span>`);
  }
  if (unit.tempHp > 0) {
    resChips.push(`<span class="px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-500/40 text-cyan-200 font-bold">暫時 HP: ${unit.tempHp}</span>`);
  }
  if (unit.arcaneWard?.created) {
    resChips.push(`<span class="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-200 font-bold">🛡️奧術守護: ${unit.arcaneWard.current}/${unit.arcaneWard.max}</span>`);
  }
  if (unit.extraAttack && !unit.wildShapeOriginal) {
    const attacksRem = getHeroAttacksRemaining(unit);
    resChips.push(`<span class="px-2 py-0.5 rounded border font-bold ${
      attacksRem > 0
        ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
        : 'bg-slate-900 border-slate-700 text-slate-400'
    }">⚔️額外攻擊: 剩 ${attacksRem}/2 次</span>`);
  }
  if (hasGreatWeaponMasterFeat(unit) && unit.greatWeaponMasterMode) {
    resChips.push('<span class="px-2 py-0.5 rounded bg-amber-500/25 border border-amber-300 text-amber-100 font-black">⚔️巨武器大師: 已啟用 (-5/+10)</span>');
  }
  if (hasSharpshooterFeat(unit) && unit.sharpshooterMode) {
    resChips.push('<span class="px-2 py-0.5 rounded bg-emerald-500/25 border border-emerald-300 text-emerald-100 font-black">🎯神射手: 已啟用 (-5/+10)</span>');
  }
  if (unit.luckyFeat) {
    resChips.push(`<span class="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-bold">🍀幸運點: ${unit.luckyPoints ?? 0}/3</span>`);
  }
  getUnitConditions(unit).forEach(condition => {
    const level = condition.level ? ` ${condition.level} 級` : '';
    resChips.push(`<span class="px-2 py-0.5 rounded bg-slate-950/80 border ${condition.color} font-bold"><i class="fa-solid ${condition.icon} mr-1"></i>${condition.name}${level}</span>`);
  });
  if (unit.concentratingOn) {
    resChips.push(`<span class="px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 font-bold">⚡專注中：${unit.concentratingOn.name}</span>`);
  }
  unit.statuses.forEach(s => {
    const rem = formatStatusDuration(s);
    resChips.push(`<span class="px-2 py-0.5 rounded bg-slate-800 border border-amber-400/40 text-amber-100">${s.name}${rem ? ` (${rem})` : ''}</span>`);
  });
  resBar.innerHTML = resChips.join('');

  const sameActiveUnit = btnGrid.dataset.activeUnitUid === unit.uid;
  const prevBtnGridScrollTop = sameActiveUnit ? btnGrid.scrollTop : 0;
  btnGrid.dataset.activeUnitUid = unit.uid;

  if (!isPlayer) {
    btnGrid.innerHTML = `<div class="py-2.5 px-3 rounded-xl bg-rose-950/30 border border-rose-500/30 text-rose-300 text-xs text-center font-bold"><i class="fa-solid fa-skull mr-1.5"></i>敵軍回合行動中${battleState.pendingRollResolution ? '（請於上方擲骰結算區確認結算）' : '，請稍候...'}</div>`;
    btnGrid.scrollTop = 0;
    undoBtn.disabled = true;
    endBtn.disabled = true;
    endBtn.classList.add('opacity-40', 'cursor-not-allowed');
    endLabel.textContent = '敵軍行動中';
    if (stepStatus) stepStatus.textContent = '';
    renderD20ResolutionPanel(popD20Die);
    return;
  }

  const awaitingRoll = Boolean(battleState.pendingRollResolution);
  endBtn.disabled = awaitingRoll;
  endBtn.classList.toggle('opacity-40', awaitingRoll);
  endBtn.classList.toggle('cursor-not-allowed', awaitingRoll);

  const btnGridFragment = document.createDocumentFragment();
  const commitBtnGrid = () => {
    btnGrid.replaceChildren(btnGridFragment);
    btnGrid.scrollTop = prevBtnGridScrollTop;
  };

  const appendCategorySection = ({ title, icon, resourceText = '', accentClass = 'text-amber-300', borderClass = 'border-slate-800/90', items = [] }) => {
    if (!items.length) return;
    const section = document.createElement('div');
    section.className = `rounded-xl border ${borderClass} bg-slate-950/55 p-2 space-y-1.5`;
    const header = document.createElement('div');
    header.className = 'flex items-center justify-between gap-2 px-0.5';
    header.innerHTML = `
      <span class="text-[11px] font-black tracking-wide flex items-center gap-1.5 ${accentClass}">
        <i class="fa-solid ${icon}"></i><span>${title}</span>
      </span>
      ${resourceText ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700/80 text-slate-200 shrink-0">${resourceText}</span>` : ''}
    `;
    const grid = document.createElement('div');
    grid.className = 'grid grid-cols-2 gap-1.5';
    items.forEach(el => grid.appendChild(el));
    section.appendChild(header);
    section.appendChild(grid);
    btnGridFragment.appendChild(section);
  };

  /* PHB p.93：遊俠馴獸師野獸夥伴於自己回合僅能執行移動（Move）與閃避（Dodge），不可自行攻擊 */
  const isBeastCompanion = unit.summonType === 'beast_companion';
  if (isBeastCompanion) {
    const infoBanner = document.createElement('div');
    infoBanner.className = 'rounded-xl border border-lime-500/35 bg-lime-950/25 px-2.5 py-2 text-[11px] text-lime-200';
    infoBanner.innerHTML = '🐾 <b>PHB p.93 野獸夥伴規則</b>：夥伴回合僅能移動與閃避，無法自行攻擊；請於遊俠回合發動《命令野獸夥伴攻擊》指揮出擊！';
    btnGridFragment.appendChild(infoBanner);

    const companionItems = [];
    const moveActive = battleState.selectedActionMode === 'move';
    const moveBtn = document.createElement('button');
    moveBtn.type = 'button';
    moveBtn.className = `px-2.5 py-2 rounded-xl border text-left text-xs transition flex items-center justify-between gap-1 ${
      moveActive
        ? 'bg-sky-500/25 border-sky-400 text-white font-bold ring-1 ring-sky-400'
        : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-sky-300'
    }`;
    moveBtn.innerHTML = `<span><i class="fa-solid fa-shoe-prints mr-1.5"></i>移動</span><span class="text-[10px] opacity-80">${formatMove(unit.remainingMove)}格</span>`;
    moveBtn.onclick = () => selectActionMode('move');
    companionItems.push(moveBtn);

    const dodgeBtn = document.createElement('button');
    dodgeBtn.type = 'button';
    dodgeBtn.disabled = !unit.hasAction;
    dodgeBtn.className = `px-2.5 py-2 rounded-xl border text-left text-xs transition flex items-center justify-between gap-1 ${
      !unit.hasAction
        ? 'bg-slate-950/60 border-slate-800 text-slate-600 cursor-not-allowed'
        : 'bg-slate-900 hover:bg-slate-800 border-amber-500/35 text-amber-200'
    }`;
    dodgeBtn.innerHTML = `<span><i class="fa-solid fa-shield mr-1.5"></i>閃避 (Dodge)</span><span class="text-[10px] opacity-80">主要</span>`;
    dodgeBtn.onclick = () => selectActionMode('std_dodge');
    companionItems.push(dodgeBtn);

    const escapeStatus = unit.statuses.find(status => (status.restrained || status.grappled || status.rooted) && status.escapeDc);
    if (escapeStatus) {
      const escBtn = document.createElement('button');
      escBtn.type = 'button';
      escBtn.disabled = !unit.hasAction;
      escBtn.className = 'px-2.5 py-1.5 rounded-xl border border-amber-500/45 bg-amber-950/30 hover:bg-amber-900/40 text-amber-200 text-xs text-left font-bold';
      escBtn.innerHTML = `<i class="fa-solid fa-link-slash mr-1"></i>⛓️ 掙脫束縛／擒抱 (DC ${escapeStatus.escapeDc})`;
      escBtn.onclick = () => selectActionMode('std_escape');
      companionItems.push(escBtn);
    }
    if (unit.hp > 0 && !isIncapacitated(unit) && getUnitConditions(unit).some(condition => condition.id === 'prone')) {
      const maxSpeed = getEffectiveSpeed(unit);
      const standCost = Math.floor(maxSpeed / 2);
      const canStand = !isMovementDisabled(unit) && maxSpeed > 0 && standCost > 0 && unit.remainingMove >= standCost;
      const standBtn = document.createElement('button');
      standBtn.type = 'button';
      standBtn.disabled = !canStand;
      standBtn.className = `px-2.5 py-1.5 rounded-xl border text-xs text-left font-bold ${
        canStand
          ? 'border-sky-400/60 bg-sky-950/40 hover:bg-sky-900/50 text-sky-100'
          : 'border-slate-800 bg-slate-950/60 text-slate-500 cursor-not-allowed'
      }`;
      standBtn.innerHTML = `<i class="fa-solid fa-person-rays mr-1"></i>🧍 站起身（消耗一半速度：${standCost} 格）`;
      standBtn.onclick = () => selectActionMode('std_stand');
      companionItems.push(standBtn);
    }

    appendCategorySection({
      title: '野獸夥伴行動',
      icon: 'fa-paw',
      resourceText: `移動 ${formatMove(unit.remainingMove)}/${formatMove(getEffectiveSpeed(unit))} 格`,
      accentClass: 'text-lime-300',
      borderClass: 'border-lime-500/30',
      items: companionItems
    });

    commitBtnGrid();
    const canUndoCompanion = hasUndoableAction() && !battleState.isAnimating && !awaitingRoll;
    document.getElementById('undo-move-label').textContent = '悔棋（可還原未擲骰行動）';
    undoBtn.disabled = !canUndoCompanion;
    endLabel.textContent = '結束本回合';
    endBtn.classList.remove('ring-2', 'ring-amber-300');
    if (stepStatus) stepStatus.textContent = '野獸夥伴可移動、閃避或手動結束回合';
    renderD20ResolutionPanel(popD20Die);
    return;
  }

  /* 特殊待確認橫幅（酸液飛濺單體確認） */
  if (battleState.multiSelectState?.mode === 'acid_splash') {
    const acidBtn = document.createElement('button');
    acidBtn.type = 'button';
    acidBtn.className = 'w-full px-3 py-2 rounded-xl border border-lime-400 bg-lime-500/20 hover:bg-lime-500/30 text-lime-100 text-xs font-black transition';
    acidBtn.textContent = `🧪 酸液飛濺：直接施放（單體攻擊【${battleState.multiSelectState.firstTargetName}】）`;
    acidBtn.addEventListener('click', () => confirmAcidSplashSingle());
    btnGridFragment.appendChild(acidBtn);
  }

  const usingHasteOnly = !unit.hasAction && Boolean(unit.hasHasteAction);

  /* =====================================================================
     分區 1：移動與基礎攻擊
     ===================================================================== */
  const moveAndAttackItems = [];
  const moveActive = battleState.selectedActionMode === 'move';
  const moveBtn = document.createElement('button');
  moveBtn.type = 'button';
  moveBtn.className = `px-2.5 py-2 rounded-xl border text-left text-xs transition flex items-center justify-between gap-1 ${
    moveActive
      ? 'bg-sky-500/25 border-sky-400 text-white font-bold ring-1 ring-sky-400'
      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-sky-300'
  }`;
  moveBtn.innerHTML = `<span><i class="fa-solid fa-shoe-prints mr-1.5"></i>移動</span><span class="text-[10px] opacity-80">${formatMove(unit.remainingMove)}格</span>`;
  moveBtn.onclick = () => selectActionMode('move');
  moveAndAttackItems.push(moveBtn);

  /* 倒地站起（PHB p.190–191：消耗一半最大速度，於移動與基礎攻擊區醒目顯示） */
  if (unit.hp > 0 && !isIncapacitated(unit) && getUnitConditions(unit).some(condition => condition.id === 'prone')) {
    const maxSpeed = getEffectiveSpeed(unit);
    const standCost = Math.floor(maxSpeed / 2);
    const canStand = !isMovementDisabled(unit) && maxSpeed > 0 && standCost > 0 && unit.remainingMove >= standCost;
    const standBtn = document.createElement('button');
    standBtn.type = 'button';
    standBtn.disabled = !canStand;
    standBtn.title = canStand
      ? `消耗一半最大速度（${standCost} 格）站起身`
      : maxSpeed <= 0 || isMovementDisabled(unit)
        ? '目前速度為 0（或被束縛／擒抱），無法站起身'
        : `剩餘移動力不足（需 ${standCost} 格，目前剩餘 ${formatMove(unit.remainingMove)} 格）`;
    standBtn.className = `col-span-2 px-2.5 py-2 rounded-xl border text-left text-xs font-black transition flex items-center justify-between gap-1 ${
      canStand
        ? 'bg-sky-500/25 hover:bg-sky-500/35 border-sky-400 text-sky-100 ring-1 ring-sky-400/70'
        : 'bg-slate-950/65 border-slate-800 text-slate-500 cursor-not-allowed'
    }`;
    standBtn.innerHTML = `<span>🧍 站起身（消耗一半速度：${standCost} 格）</span><span class="text-[10px] shrink-0">${canStand ? '移動力' : maxSpeed <= 0 ? '速度為 0' : '移動力不足'}</span>`;
    bindLongPress(
      standBtn,
      () => selectActionMode('std_stand'),
      () => openSkillDetailModal('D&D 5e 倒地規則 (PHB p.190–191)', {
        name: '站起身 (Stand Up)',
        range: 0,
        durationText: `消耗一半最大速度（${standCost} 格）`,
        desc: `花費等於最大移動速度一半（${standCost} 格）的移動力即可站起；若剩餘移動力不足或速度為 0，則無法站起。`
      })
    );
    moveAndAttackItems.push(standBtn);
  }

  /* 束縛／擒抱掙脫按鈕 */
  const restrainedOrGrappled = unit.statuses.find(status => (status.restrained || status.grappled || status.rooted) && status.escapeDc);
  if (restrainedOrGrappled && !isIncapacitated(unit)) {
    const canEscape = Boolean(unit.hasAction);
    const escBtn = document.createElement('button');
    escBtn.type = 'button';
    escBtn.disabled = !canEscape;
    escBtn.className = `col-span-2 px-2.5 py-2 rounded-xl border text-left text-xs font-black transition flex items-center justify-between gap-1 ${
      canEscape
        ? 'bg-amber-500/25 hover:bg-amber-500/35 border-amber-400 text-amber-100 ring-1 ring-amber-400/60'
        : 'bg-slate-950/65 border-slate-800 text-slate-500 cursor-not-allowed'
    }`;
    escBtn.innerHTML = `<span>⛓️ 掙脫束縛／擒抱（主要動作 · DC ${restrainedOrGrappled.escapeDc} 力量檢定）</span><span class="text-[10px] shrink-0">主要</span>`;
    bindLongPress(
      escBtn,
      () => selectActionMode('std_escape'),
      () => openSkillDetailModal('D&D 5e 掙脫規則', {
        name: `掙脫《${restrainedOrGrappled.name}》`,
        range: 0,
        durationText: `主要動作 · DC ${restrainedOrGrappled.escapeDc} 力量檢定`,
        desc: `消耗主要動作進行力量檢定（DC ${restrainedOrGrappled.escapeDc}），成功即解除束縛／擒抱狀態。`
      })
    );
    moveAndAttackItems.push(escBtn);
  }

  if (unit.unarmedAttack) {
    const unarmedActive = battleState.selectedActionMode === 'monk_unarmed';
    const usingExtraForUnarmed = !unit.hasAction && (unit.extraAttackPending || 0) > 0;
    const unarmedUsable = Boolean(unit.hasAction || unit.hasHasteAction || (unit.extraAttackPending || 0) > 0);
    const unarmedBtn = document.createElement('button');
    unarmedBtn.type = 'button';
    unarmedBtn.disabled = !unarmedUsable;
    unarmedBtn.className = `px-2.5 py-2 rounded-xl border text-left text-xs transition flex items-center justify-between gap-1 ${
      !unarmedUsable
        ? 'bg-slate-950/60 border-slate-800 text-slate-600 cursor-not-allowed'
        : unarmedActive
          ? 'bg-orange-500/30 border-orange-400 text-white font-bold ring-1 ring-orange-300'
          : usingExtraForUnarmed
            ? 'bg-amber-950/45 hover:bg-amber-900/55 border-amber-400 text-amber-100 font-bold ring-1 ring-amber-400/50'
            : usingHasteOnly
              ? 'bg-cyan-950/45 hover:bg-cyan-900/55 border-cyan-400 text-cyan-100 font-bold ring-1 ring-cyan-400/50'
              : 'bg-slate-900 hover:bg-slate-800 border-orange-500/45 text-orange-200'
    }`;
    const dieText = `1d${unit.unarmedAttack.diceSides || 4}`;
    const tagText = usingExtraForUnarmed
      ? `額外×${unit.extraAttackPending}`
      : usingHasteOnly
        ? '[加速動作]'
        : `主要·${dieText}`;
    unarmedBtn.innerHTML = `<span class="truncate"><i class="fa-solid fa-hand-fist mr-1.5 text-orange-300"></i>武術徒手打擊</span><span class="text-[10px] opacity-90 shrink-0 ${usingExtraForUnarmed ? 'text-amber-300 font-black' : usingHasteOnly ? 'text-cyan-300 font-black' : ''}">${tagText}</span>`;
    bindLongPress(
      unarmedBtn,
      () => selectActionMode('monk_unarmed'),
      () => openSkillDetailModal(unit.name, unit.unarmedAttack)
    );
    moveAndAttackItems.push(unarmedBtn);
  }

  if (unit.basicAttack) {
    const basicActive = battleState.selectedActionMode === 'basic';
    const usingExtraForBasic = !unit.hasAction && (unit.extraAttackPending || 0) > 0;
    const basicUsable = Boolean(unit.hasAction || unit.hasHasteAction || (unit.extraAttackPending || 0) > 0);
    const basicBtn = document.createElement('button');
    basicBtn.type = 'button';
    basicBtn.disabled = !basicUsable;
    basicBtn.className = `px-2.5 py-2 rounded-xl border text-left text-xs transition flex items-center justify-between gap-1 ${
      !basicUsable
        ? 'bg-slate-950/60 border-slate-800 text-slate-600 cursor-not-allowed'
        : basicActive
          ? 'bg-rose-500/25 border-rose-400 text-white font-bold ring-1 ring-rose-400'
          : usingExtraForBasic
            ? 'bg-amber-950/45 hover:bg-amber-900/55 border-amber-400 text-amber-100 font-bold ring-1 ring-amber-400/50'
            : usingHasteOnly
              ? 'bg-cyan-950/45 hover:bg-cyan-900/55 border-cyan-400 text-cyan-100 font-bold ring-1 ring-cyan-400/50'
              : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-rose-300'
    }`;
    const basicIcon = unit.basicAttack.isUnarmedStrike ? 'fa-hand-fist' : 'fa-khanda';
    const basicTag = usingExtraForBasic
      ? `額外×${unit.extraAttackPending}`
      : usingHasteOnly
        ? '[加速額外動作]'
        : (unit.extraAttack && !unit.wildShapeOriginal ? '主要·2擊' : '主要');
    basicBtn.innerHTML = `<span class="truncate"><i class="fa-solid ${basicIcon} mr-1.5"></i>${unit.basicAttack.name}</span><span class="text-[10px] opacity-90 shrink-0 ${usingExtraForBasic ? 'text-amber-300 font-black' : usingHasteOnly ? 'text-cyan-300 font-black' : ''}">${basicTag}</span>`;
    bindLongPress(
      basicBtn,
      () => selectActionMode('basic'),
      () => openSkillDetailModal(unit.name, unit.basicAttack)
    );
    moveAndAttackItems.push(basicBtn);
  }

  if (unit.thrownAttack) {
    const thrownActive = battleState.selectedActionMode === 'thrown_attack';
    const usingExtraForThrown = !unit.hasAction && (unit.extraAttackPending || 0) > 0;
    const thrownUsable = Boolean(unit.hasAction || unit.hasHasteAction || (unit.extraAttackPending || 0) > 0);
    const thrownBtn = document.createElement('button');
    thrownBtn.type = 'button';
    thrownBtn.disabled = !thrownUsable;
    thrownBtn.className = `px-2.5 py-2 rounded-xl border text-left text-xs transition flex items-center justify-between gap-1 ${
      !thrownUsable
        ? 'bg-slate-950/60 border-slate-800 text-slate-600 cursor-not-allowed'
        : thrownActive
          ? 'bg-amber-500/25 border-amber-400 text-white font-bold ring-1 ring-amber-400'
          : usingExtraForThrown
            ? 'bg-amber-950/45 hover:bg-amber-900/55 border-amber-400 text-amber-100 font-bold ring-1 ring-amber-400/50'
            : usingHasteOnly
              ? 'bg-cyan-950/45 hover:bg-cyan-900/55 border-cyan-400 text-cyan-100 font-bold ring-1 ring-cyan-400/50'
              : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-amber-300'
    }`;
    const thrownTag = usingExtraForThrown
      ? `額外×${unit.extraAttackPending}`
      : usingHasteOnly
        ? '[加速額外動作]'
        : '投擲';
    thrownBtn.innerHTML = `<span class="truncate"><i class="fa-solid fa-bullseye mr-1.5"></i>${unit.thrownAttack.name}</span><span class="text-[10px] opacity-90 shrink-0 ${usingExtraForThrown ? 'text-amber-300 font-black' : usingHasteOnly ? 'text-cyan-300 font-black' : ''}">${thrownTag}</span>`;
    bindLongPress(
      thrownBtn,
      () => selectActionMode('thrown_attack'),
      () => openSkillDetailModal(unit.name, unit.thrownAttack)
    );
    moveAndAttackItems.push(thrownBtn);
  }

  if (unit.mainHandLightAttackUsedThisTurn && unit.offhandAttackPending && unit.hasBonusAction && unit.offhandAttack) {
    const offhandBtn = document.createElement('button');
    offhandBtn.type = 'button';
    offhandBtn.className = `col-span-2 px-2.5 py-2 rounded-xl border text-left text-xs font-bold transition ${
      battleState.selectedActionMode === 'offhand_attack'
        ? 'bg-amber-500/25 border-amber-400 text-white ring-1 ring-amber-400'
        : 'bg-slate-900 hover:bg-slate-800 border-amber-500/40 text-amber-200'
    }`;
    offhandBtn.textContent = `⚔️ 副手攻擊：${unit.offhandAttack.name}（附贈動作）`;
    offhandBtn.addEventListener('click', () => selectActionMode('offhand_attack'));
    moveAndAttackItems.push(offhandBtn);
  }

  if (unit.gwmBonusAttackAvailable && unit.hasBonusAction && unit.basicAttack) {
    const gwmBtn = document.createElement('button');
    gwmBtn.type = 'button';
    gwmBtn.className = `col-span-2 px-2.5 py-2 rounded-xl border text-left text-xs font-black transition flex items-center justify-between gap-1 ${
      battleState.selectedActionMode === 'gwm_bonus_attack'
        ? 'bg-amber-500/35 border-amber-300 text-white ring-2 ring-amber-300'
        : 'bg-amber-950/45 hover:bg-amber-900/55 border-amber-400 text-amber-200 ring-1 ring-amber-400/50'
    }`;
    gwmBtn.innerHTML = `<span>⚔️ 巨武器大師追擊：${unit.basicAttack.name}</span><span class="text-[10px] text-amber-300 shrink-0">[附贈攻擊]</span>`;
    gwmBtn.addEventListener('click', () => selectActionMode('gwm_bonus_attack'));
    moveAndAttackItems.push(gwmBtn);
  }

  if (unit.extraAttackPending) {
    const extraAttackBtn = document.createElement('button');
    extraAttackBtn.type = 'button';
    extraAttackBtn.className = `col-span-2 px-2.5 py-2 rounded-xl border text-left text-xs font-bold transition ${
      battleState.selectedActionMode === 'extra_attack'
        ? 'bg-amber-500/25 border-amber-400 text-white ring-1 ring-amber-400'
        : 'bg-slate-900 hover:bg-slate-800 border-amber-500/40 text-amber-200'
    }`;
    extraAttackBtn.textContent = unit.unarmedAttack
      ? `⚔️ 額外攻擊 ×${unit.extraAttackPending}（第 2 次攻擊 · ${unit.basicAttack?.name || '武器'}）— 可先移動或改點徒手打擊`
      : `⚔️ 額外攻擊 ×${unit.extraAttackPending}（第 2 次攻擊）：點擊高亮敵人，或先移動／投擲武器`;
    extraAttackBtn.addEventListener('click', () => selectActionMode('extra_attack'));
    moveAndAttackItems.push(extraAttackBtn);

    if (unit.classId === 'ranger' && unit.subclassId === 'beast_master') {
      const cmdBtn = document.createElement('button');
      cmdBtn.type = 'button';
      cmdBtn.className = `col-span-2 px-2.5 py-2 rounded-xl border text-left text-xs font-bold transition ${
        battleState.selectedActionMode === 'skill:rn_command_companion'
          ? 'bg-lime-500/25 border-lime-400 text-white ring-1 ring-lime-400'
          : 'bg-slate-900 hover:bg-slate-800 border-lime-500/40 text-lime-200'
      }`;
      cmdBtn.textContent = '🐾 改用額外攻擊發動《命令野獸夥伴攻擊》';
      cmdBtn.addEventListener('click', () => selectActionMode('skill:rn_command_companion'));
      moveAndAttackItems.push(cmdBtn);
    }

    const skipAttackBtn = document.createElement('button');
    skipAttackBtn.type = 'button';
    skipAttackBtn.className = 'col-span-2 px-2.5 py-1.5 rounded-xl border border-slate-700 bg-slate-950 text-left text-[11px] text-slate-300 hover:bg-slate-800';
    skipAttackBtn.textContent = `略過剩餘額外攻擊 ×${unit.extraAttackPending}`;
    skipAttackBtn.addEventListener('click', skipExtraAttack);
    moveAndAttackItems.push(skipAttackBtn);
  }

  const moveAttackStatus = unit.extraAttack && !unit.wildShapeOriginal
    ? `攻擊 ${getHeroAttacksRemaining(unit)}/2 次`
    : (unit.hasAction ? '主要可用' : unit.hasHasteAction ? '⚡加速可用' : '主要已用');
  appendCategorySection({
    title: '移動與基礎攻擊',
    icon: 'fa-person-running',
    resourceText: `移動 ${formatMove(unit.remainingMove)}/${formatMove(getEffectiveSpeed(unit))} 格 · ${moveAttackStatus}`,
    accentClass: 'text-sky-300',
    borderClass: 'border-sky-500/25',
    items: moveAndAttackItems
  });

  /* 技能按鈕工廠（統一處理可用狀態、瞬發超魔標記與長按檢視典籍） */
  const createSkillActionButton = (sk, theme = 'amber') => {
    const modeKey = `skill:${sk.id}`;
    const isAct = battleState.selectedActionMode === modeKey;
    const usable = canUseSkill(unit, sk);
    const quickened = isQuickenedSpellCast(unit, sk);
    const tag = sk.maneuverMovement
      ? '移動中'
      : quickened
        ? '瞬發·附贈'
        : sk.requiresActionAndBonusAction
          ? '主要+附贈'
          : sk.isBonusAction
            ? '附贈'
            : sk.isFreeAction
              ? '自由'
              : '主要';
    const themeStyles = {
      amber: {
        active: 'bg-amber-500/30 border-amber-400 text-white font-bold ring-1 ring-amber-400',
        idle: 'bg-slate-900 hover:bg-slate-800 border-amber-500/35 text-amber-200',
        icon: 'text-amber-400'
      },
      sky: {
        active: 'bg-sky-500/30 border-sky-400 text-white font-bold ring-1 ring-sky-400',
        idle: 'bg-slate-900 hover:bg-slate-800 border-sky-500/35 text-sky-200',
        icon: 'text-sky-300'
      },
      indigo: {
        active: 'bg-indigo-500/30 border-indigo-400 text-white font-bold ring-1 ring-indigo-400',
        idle: 'bg-slate-900 hover:bg-slate-800 border-indigo-500/35 text-indigo-200',
        icon: 'text-indigo-300'
      },
      purple: {
        active: 'bg-purple-500/30 border-purple-400 text-white font-bold ring-1 ring-purple-400',
        idle: 'bg-slate-900 hover:bg-slate-800 border-purple-500/35 text-purple-200',
        icon: 'text-purple-300'
      },
      fuchsia: {
        active: 'bg-fuchsia-500/30 border-fuchsia-400 text-white font-bold ring-1 ring-fuchsia-400',
        idle: 'bg-slate-900 hover:bg-slate-800 border-fuchsia-500/35 text-fuchsia-200',
        icon: 'text-fuchsia-300'
      }
    }[theme] || {
      active: 'bg-amber-500/30 border-amber-400 text-white font-bold ring-1 ring-amber-400',
      idle: 'bg-slate-900 hover:bg-slate-800 border-amber-500/35 text-amber-200',
      icon: 'text-amber-400'
    };

    const skBtn = document.createElement('button');
    skBtn.type = 'button';
    skBtn.className = `px-2.5 py-2 rounded-xl border text-left text-xs transition flex items-center justify-between gap-1 ${
      !usable
        ? 'bg-slate-950/60 border-slate-800 text-slate-600'
        : isAct
          ? themeStyles.active
          : themeStyles.idle
    }`;
    skBtn.innerHTML = `<span class="truncate"><i class="fa-solid ${sk.icon} mr-1.5 ${usable ? themeStyles.icon : 'text-slate-600'}"></i>${sk.name}</span><span class="text-[10px] px-1 rounded bg-slate-950/80 shrink-0 ${quickened && usable ? 'text-rose-300 font-black' : ''}">${tag}</span>`;
    bindLongPress(
      skBtn,
      () => selectActionMode(modeKey),
      () => openSkillDetailModal(unit.name, sk)
    );
    return skBtn;
  };

  /* 依類別拆分角色技能列表 */
  const activeSkills = sortSkillsBySpellLevel(unit.skills || []).filter(sk => sk.type !== 'passive' && !sk.isReaction);
  const classFeatureSkills = [];
  const cantripSkills = [];
  const level1Spells = [];
  const level2Spells = [];
  const level3Spells = [];

  activeSkills.forEach(sk => {
    if (sk.isCantrip && !sk.isKiSpell) {
      cantripSkills.push(sk);
    } else if (!sk.isKiSpell && !sk.isInvocationFeature && sk.spellLevel === 1) {
      level1Spells.push(sk);
    } else if (!sk.isKiSpell && !sk.isInvocationFeature && sk.spellLevel === 2) {
      level2Spells.push(sk);
    } else if (!sk.isKiSpell && !sk.isInvocationFeature && sk.spellLevel === 3) {
      level3Spells.push(sk);
    } else {
      classFeatureSkills.push(sk);
    }
  });

  /* =====================================================================
     分區 2：職業能力與戰技 / 攻擊增益（含專長開關、超魔開關、後續回合專注/持續技能、結束專注）
     ===================================================================== */
  const classAbilityItems = [];

  /* 專長攻擊增益切換開關：巨武器大師（重型近戰）與神射手（熟練遠程武器） */
  const canToggleGwm = hasGreatWeaponMasterFeat(unit) &&
    Boolean(unit.basicAttack?.heavyWeapon && !unit.basicAttack.isRangedWeapon);
  if (canToggleGwm) {
    const isOn = Boolean(unit.greatWeaponMasterMode);
    const gwmToggleBtn = document.createElement('button');
    gwmToggleBtn.type = 'button';
    gwmToggleBtn.id = 'btn-toggle-gwm';
    gwmToggleBtn.className = `col-span-2 px-3 py-2 rounded-xl border text-left text-xs transition flex items-center justify-between gap-2 ${
      isOn
        ? 'bg-amber-500/30 border-amber-300 text-white font-black ring-2 ring-amber-400/75 shadow-[0_0_12px_rgba(251,191,36,0.35)]'
        : 'bg-slate-900/95 hover:bg-slate-800 border-amber-500/40 text-amber-200 font-bold'
    }`;
    gwmToggleBtn.innerHTML = `
      <span class="min-w-0">
        <span class="block"><i class="fa-solid fa-hammer mr-1.5 ${isOn ? 'text-amber-300' : 'text-amber-400/80'}"></i>巨武器大師（-5 命中 / +10 傷害）</span>
        <span class="block text-[10px] font-normal ${isOn ? 'text-amber-100' : 'text-slate-400'}">重型近戰武器強力攻擊 · 重擊／擊殺自動解鎖附贈追擊</span>
      </span>
      <span class="px-2 py-0.5 rounded-lg text-[10px] font-black shrink-0 ${
        isOn
          ? 'bg-amber-400 text-slate-950'
          : 'bg-slate-800 border border-slate-600 text-slate-300'
      }">${isOn ? '✅ 已啟用' : '⬜ 未啟用'}</span>
    `;
    bindLongPress(
      gwmToggleBtn,
      () => toggleGreatWeaponMasterMode(),
      () => openSkillDetailModal(unit.name, {
        name: '巨武器大師 (Great Weapon Master)',
        range: 0,
        durationText: '自由切換 · 重型近戰武器',
        desc: '【PHB p.167 專長】1. 使用熟練的重型（Heavy）近戰武器攻擊前，可自願承受攻擊檢定 -5 懲罰，命中時該次傷害 +10。2. 自己回合以近戰武器重擊或將敵人降至 0 HP 時，解鎖 1 次附贈動作近戰攻擊。'
      })
    );
    classAbilityItems.push(gwmToggleBtn);
  }

  const canToggleSharpshooter = hasSharpshooterFeat(unit) &&
    Boolean(unit.basicAttack?.isRangedWeapon || unit.offhandAttack?.isRangedWeapon);
  if (canToggleSharpshooter) {
    const isOn = Boolean(unit.sharpshooterMode);
    const ssToggleBtn = document.createElement('button');
    ssToggleBtn.type = 'button';
    ssToggleBtn.id = 'btn-toggle-sharpshooter';
    ssToggleBtn.className = `col-span-2 px-3 py-2 rounded-xl border text-left text-xs transition flex items-center justify-between gap-2 ${
      isOn
        ? 'bg-emerald-500/30 border-emerald-300 text-white font-black ring-2 ring-emerald-400/75 shadow-[0_0_12px_rgba(52,211,153,0.35)]'
        : 'bg-slate-900/95 hover:bg-slate-800 border-emerald-500/40 text-emerald-200 font-bold'
    }`;
    ssToggleBtn.innerHTML = `
      <span class="min-w-0">
        <span class="block"><i class="fa-solid fa-crosshairs mr-1.5 ${isOn ? 'text-emerald-300' : 'text-emerald-400/80'}"></i>神射手（-5 命中 / +10 傷害）</span>
        <span class="block text-[10px] font-normal ${isOn ? 'text-emerald-100' : 'text-slate-400'}">常駐無視半／3/4 掩體且遠距無劣勢 · 點擊切換 -5/+10</span>
      </span>
      <span class="px-2 py-0.5 rounded-lg text-[10px] font-black shrink-0 ${
        isOn
          ? 'bg-emerald-400 text-slate-950'
          : 'bg-slate-800 border border-slate-600 text-slate-300'
      }">${isOn ? '✅ 已啟用' : '⬜ 未啟用'}</span>
    `;
    bindLongPress(
      ssToggleBtn,
      () => toggleSharpshooterMode(),
      () => openSkillDetailModal(unit.name, {
        name: '神射手 (Sharpshooter)',
        range: 0,
        durationText: '自由切換 · 熟練遠程武器',
        desc: '【PHB p.170 專長】1. 遠程武器超過正常射程不承受劣勢。2. 遠程武器攻擊無視半掩體（+2 AC）與四分之三掩體（+5 AC）。3. 使用熟練遠程武器攻擊前，可切換承受攻擊檢定 -5 懲罰，命中時傷害 +10。'
      })
    );
    classAbilityItems.push(ssToggleBtn);
  }

  if (unit.classId === 'sorcerer' && (unit.metamagicIds || []).length > 0) {
    const metaBar = document.createElement('div');
    metaBar.className = 'col-span-2 flex flex-wrap items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-950/25 p-2';
    const curSp = unit.resourcePool?.current ?? 0;
    const maxSp = unit.resourcePool?.max ?? 0;
    metaBar.innerHTML = `<span class="text-[10px] font-black text-rose-200 mr-1">✨超魔開關 (剩 ${curSp}/${maxSp} SP · 長按看詳情)：</span>`;
    (unit.metamagicIds || []).forEach(metaId => {
      const meta = SORCERER_METAMAGICS.find(m => m.metamagicId === metaId);
      if (!meta) return;
      const isEmpowered = metaId === 'empowered';
      const isActive = !isEmpowered && unit.activeMetamagic === metaId;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `px-2 py-1 rounded-lg border text-[10px] font-bold transition ${
        isEmpowered
          ? 'bg-amber-950/45 text-amber-200 border-amber-400/50 hover:bg-amber-900/50'
          : isActive
            ? 'bg-rose-500 text-white border-rose-200 ring-1 ring-rose-300 shadow'
            : 'bg-slate-900 text-rose-200 border-rose-500/35 hover:bg-rose-900/40'
      }`;
      const shortName = meta.name.replace(/^超魔：/, '');
      btn.textContent = isEmpowered
        ? `✨ ${shortName} (擲傷後觸發·1SP)`
        : `${isActive ? '✅ ' : ''}${shortName}`;
      bindLongPress(
        btn,
        () => toggleSorcererMetamagic(metaId),
        () => openSkillDetailModal(unit.name, {
          ...meta,
          durationText: `消耗 ${meta.spCost || 1} 術法點 (SP)${isEmpowered ? ' · 擲出傷害骰後觸發' : ''}`
        })
      );
      metaBar.appendChild(btn);
    });
    classAbilityItems.push(metaBar);
  }

  const sustainActions = getSustainableSpellActions(unit);
  sustainActions.forEach(act => {
    const isSelected = battleState.selectedActionMode === act.mode;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.disabled = !act.usable;
    btn.className = `col-span-2 px-2.5 py-2 rounded-xl border text-left text-xs font-bold transition flex items-center justify-between gap-1 ${
      !act.usable
        ? 'bg-slate-950/60 border-slate-800 text-slate-600 cursor-not-allowed'
        : isSelected
          ? 'bg-cyan-500/30 border-cyan-300 text-white ring-1 ring-cyan-300'
          : 'bg-cyan-950/35 hover:bg-cyan-900/45 border-cyan-400/60 text-cyan-100'
    }`;
    btn.innerHTML = `<span class="truncate">${act.label}</span><span class="text-[10px] px-1 rounded bg-slate-950/80 shrink-0">${act.actionTag}</span>`;
    btn.addEventListener('click', () => selectActionMode(act.mode));
    classAbilityItems.push(btn);
  });

  classFeatureSkills.forEach(sk => classAbilityItems.push(createSkillActionButton(sk, 'amber')));

  if (unit.concentratingOn) {
    const cancelConcentrationBtn = document.createElement('button');
    cancelConcentrationBtn.type = 'button';
    cancelConcentrationBtn.className = 'col-span-2 px-2.5 py-1.5 rounded-xl border border-cyan-400/40 bg-cyan-950/30 text-left text-[11px] font-bold text-cyan-200 hover:bg-cyan-900/50';
    cancelConcentrationBtn.textContent = `⚡ 結束《${unit.concentratingOn.name}》專注`;
    cancelConcentrationBtn.addEventListener('click', cancelCurrentConcentration);
    classAbilityItems.push(cancelConcentrationBtn);
  }

  const classResourceParts = [];
  if (unit.resourcePool) {
    classResourceParts.push(`${unit.resourcePool.name} ${unit.resourcePool.current}/${unit.resourcePool.max}`);
  }
  if (unit.classId === 'paladin' && typeof unit.channelDivinityRemaining === 'number') {
    classResourceParts.push(`引導神力 ${unit.channelDivinityRemaining}/1`);
  }
  if (unit.classId === 'sorcerer' && unit.subclassId === 'wild_magic') {
    classResourceParts.push(`混沌之潮 ${unit.tidesOfChaosAvailable ? '就緒' : '待重置'}`);
  }

  appendCategorySection({
    title: '職業能力與戰技 / 攻擊增益',
    icon: 'fa-fire-flame-curved',
    resourceText: classResourceParts.join(' · '),
    accentClass: 'text-amber-300',
    borderClass: 'border-amber-500/25',
    items: classAbilityItems
  });

  /* =====================================================================
     分區 3：戲法（Cantrips · 0 環）
     ===================================================================== */
  appendCategorySection({
    title: '戲法（Cantrips · 0 環）',
    icon: 'fa-star',
    resourceText: `無限施放 · ${cantripSkills.length} 項`,
    accentClass: 'text-sky-300',
    borderClass: 'border-sky-500/25',
    items: cantripSkills.map(sk => createSkillActionButton(sk, 'sky'))
  });

  /* 法術環階剩餘資源標籤輔助 */
  const formatSpellTierBadge = (tier) => {
    if (unit.classId === 'warlock') {
      const slotSource = unit.maxSpellSlots || unit.spellSlots || {};
      const pactLvl = [3, 2, 1].find(l => (slotSource[l] || 0) > 0) || tier;
      const cur = unit.spellSlots?.[pactLvl] ?? 0;
      const max = unit.maxSpellSlots?.[pactLvl] ?? Math.max(cur, 2);
      return `契約法術位 剩 ${cur}/${max} (${pactLvl}環)`;
    }
    const cur = unit.spellSlots?.[tier] ?? 0;
    const max = unit.maxSpellSlots?.[tier] ?? cur;
    return `剩 ${cur}/${max}`;
  };

  /* =====================================================================
     分區 4：1 環法術（1st-Level Spells）
     ===================================================================== */
  appendCategorySection({
    title: '1 環法術（1st-Level Spells）',
    icon: 'fa-wand-sparkles',
    resourceText: formatSpellTierBadge(1),
    accentClass: 'text-indigo-300',
    borderClass: 'border-indigo-500/30',
    items: level1Spells.map(sk => createSkillActionButton(sk, 'indigo'))
  });

  /* =====================================================================
     分區 5：2 環法術（2nd-Level Spells）
     ===================================================================== */
  appendCategorySection({
    title: '2 環法術（2nd-Level Spells）',
    icon: 'fa-wand-magic-sparkles',
    resourceText: formatSpellTierBadge(2),
    accentClass: 'text-purple-300',
    borderClass: 'border-purple-500/30',
    items: level2Spells.map(sk => createSkillActionButton(sk, 'purple'))
  });

  /* =====================================================================
     分區 6：3 環法術（3rd-Level Spells）
     ===================================================================== */
  appendCategorySection({
    title: '3 環法術（3rd-Level Spells）',
    icon: 'fa-burst',
    resourceText: formatSpellTierBadge(3),
    accentClass: 'text-fuchsia-300',
    borderClass: 'border-fuchsia-500/30',
    items: level3Spells.map(sk => createSkillActionButton(sk, 'fuchsia'))
  });

  /* =====================================================================
     分區 7：隨身道具與通用動作（魔法裝備主動技、藥水/捲軸、閃避/疾走/撤離）
     ===================================================================== */
  const itemAndStdItems = [];
  const activeMagicItems = getActiveMagicItemActions(unit);
  activeMagicItems.forEach(entry => {
    const isSelected = battleState.selectedActionMode === entry.mode;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.disabled = !entry.usable;
    btn.className = `col-span-2 px-2.5 py-2 rounded-xl border text-left text-xs font-bold transition flex items-center justify-between gap-1 ${
      !entry.usable
        ? 'bg-slate-950/60 border-slate-800 text-slate-600 cursor-not-allowed'
        : isSelected
          ? 'bg-amber-500/30 border-amber-300 text-white ring-1 ring-amber-300'
          : 'bg-amber-950/30 hover:bg-amber-900/45 border-amber-400/55 text-amber-100'
    }`;
    btn.innerHTML = `<span class="truncate"><i class="fa-solid ${entry.icon} mr-1.5 text-amber-300"></i>${entry.label}</span><span class="text-[10px] px-1 rounded bg-slate-950/80 shrink-0">裝備</span>`;
    btn.addEventListener('click', () => selectActionMode(entry.mode));
    itemAndStdItems.push(btn);
  });

  const availableConsumables = Object.values(CONSUMABLES)
    .filter(item => (campaignState.consumables[item.id] || 0) > 0);
  availableConsumables.forEach(item => {
    const stock = campaignState.consumables[item.id] || 0;
    const mode = `consumable:${item.id}`;
    const usable = canUseCampaignConsumable(unit, item.id);
    const isSelected = battleState.selectedActionMode === mode;
    const consumableBtn = document.createElement('button');
    consumableBtn.type = 'button';
    consumableBtn.disabled = !usable;
    consumableBtn.className = `px-2.5 py-2 rounded-xl border text-left text-xs transition flex items-center justify-between gap-1 ${
      !usable
        ? 'bg-slate-950/60 border-slate-800 text-slate-600'
        : isSelected
          ? 'bg-emerald-500/25 border-emerald-400 text-white font-bold ring-1 ring-emerald-400'
          : 'bg-slate-900 hover:bg-slate-800 border-emerald-500/35 text-emerald-200'
    }`;
    const actionLabel = item.action === 'bonus' ? '附贈' : '主要';
    consumableBtn.innerHTML = `
      <span class="truncate"><i class="fa-solid ${item.icon} mr-1.5 text-emerald-300"></i>${item.name} ×${stock}</span>
      <span class="text-[10px] px-1 rounded bg-slate-950/80 shrink-0">${actionLabel}</span>
    `;
    consumableBtn.addEventListener('click', () => useCampaignConsumable(item.id));
    itemAndStdItems.push(consumableBtn);
  });

  const stdActions = [
    { key: 'std_dodge', name: '閃避 (Dodge)', icon: 'fa-shield', durationText: '持續 1 輪', desc: '【標準主要動作 · 持續 1 輪】直到你下回合開始前，任何敵人對你的攻擊檢定皆承受「劣勢」。' },
    { key: 'std_dash', name: '疾走 (Dash)', icon: 'fa-person-running', durationText: '持續本回合', desc: '【標準主要動作 · 持續本回合】本回合獲得額外移動力（移動力翻倍）。' },
    { key: 'std_disengage', name: '撤離 (Disengage)', icon: 'fa-door-open', durationText: '持續本回合', desc: '【標準主要動作 · 持續本回合】本回合你的移動不會觸發任何敵人的借機攻擊。' }
  ];
  const adjacentSleepyAllies = getAdjacentSleepyAllies(unit);
  if (adjacentSleepyAllies.length > 0 && !isIncapacitated(unit)) {
    const names = adjacentSleepyAllies.map(a => a.name.split(' · ')[0]).join('、');
    stdActions.unshift({
      key: 'std_wake_ally',
      name: `👋 搖醒隊友（${names}）`,
      icon: 'fa-hand',
      durationText: '主要動作 · 相鄰 1 格',
      desc: '【PHB 標準動作】消耗主要動作搖醒相鄰 1 格內處於《睡眠術》或《催眠圖紋》狀態的隊友，立即解除其沉睡／催眠狀態。'
    });
  }
  stdActions.forEach(sa => {
    const saBtn = document.createElement('button');
    saBtn.type = 'button';
    const needsAction = sa.key !== 'std_stand';
    const supportsHaste = sa.key === 'std_dash' || sa.key === 'std_disengage';
    const hasteUnlocked = supportsHaste && !unit.hasAction && Boolean(unit.hasHasteAction);
    const disabled = needsAction && !unit.hasAction && !hasteUnlocked;
    saBtn.className = `px-2.5 py-1.5 rounded-xl border text-left text-[11px] transition flex items-center justify-between gap-1 ${
      disabled
        ? 'bg-slate-950/60 border-slate-800 text-slate-600'
        : hasteUnlocked
          ? 'bg-cyan-950/45 hover:bg-cyan-900/55 border-cyan-400 text-cyan-100 font-bold ring-1 ring-cyan-400/50'
          : 'bg-slate-900/90 hover:bg-slate-800 border-slate-700 text-slate-300'
    }`;
    saBtn.innerHTML = `<span class="truncate"><i class="fa-solid ${sa.icon} mr-1 ${hasteUnlocked ? 'text-cyan-300' : 'text-slate-400'}"></i>${sa.name}</span><span class="text-[9px] ${hasteUnlocked ? 'text-cyan-300 font-black' : 'text-slate-500'} shrink-0">${hasteUnlocked ? '[加速額外動作]' : '通用'}</span>`;
    bindLongPress(
      saBtn,
      () => selectActionMode(sa.key),
      () => openSkillDetailModal('D&D 5e 通用規則', { name: sa.name, range: 0, durationText: sa.durationText, desc: sa.desc })
    );
    itemAndStdItems.push(saBtn);
  });

  const totalConsumableQty = availableConsumables.reduce((sum, item) => sum + (campaignState.consumables[item.id] || 0), 0);
  const itemHeaderParts = [];
  if (activeMagicItems.length > 0) itemHeaderParts.push(`魔裝 ${activeMagicItems.length} 項`);
  if (totalConsumableQty > 0) itemHeaderParts.push(`消耗品 ${totalConsumableQty} 件`);
  appendCategorySection({
    title: '隨身道具與通用動作',
    icon: 'fa-bag-shopping',
    resourceText: itemHeaderParts.length ? itemHeaderParts.join(' · ') : '通用戰術',
    accentClass: 'text-emerald-300',
    borderClass: 'border-emerald-500/25',
    items: itemAndStdItems
  });

  commitBtnGrid();
  const canUndo = hasUndoableAction() && !battleState.isAnimating && !awaitingRoll;
  document.getElementById('undo-move-label').textContent = '悔棋（可還原未擲骰行動）';
  undoBtn.disabled = !canUndo;

  const hasAnyBonus = (unit.skills || []).some(sk => sk.isBonusAction && canUseSkill(unit, sk)) ||
    sustainActions.some(a => a.usable) ||
    Boolean(unit.gwmBonusAttackAvailable && unit.hasBonusAction);
  const hasOffhandAttack = unit.mainHandLightAttackUsedThisTurn && unit.offhandAttackPending && unit.hasBonusAction;
  const hasUsableMagicItem = activeMagicItems.some(a => a.usable);
  if (!unit.hasAction && !unit.hasHasteAction && !hasAnyBonus && !hasOffhandAttack && !unit.extraAttackPending && !hasUsableMagicItem) {
    endLabel.textContent = '結束本回合（行動已完成）';
    endBtn.classList.add('ring-2', 'ring-amber-300');
    if (stepStatus) stepStatus.textContent = '主要、加速與附贈動作已用完，請手動結束回合';
  } else {
    endLabel.textContent = '結束本回合';
    endBtn.classList.remove('ring-2', 'ring-amber-300');
    if (stepStatus) stepStatus.textContent = unit.hasHasteAction && !unit.hasAction
      ? '⚡ 尚有 [加速額外動作] 可執行武器攻擊、疾走或撤離'
      : '長按技能可查 5e 範圍與輪數';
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
      if (event.key === 'r' || event.key === 'R') {
        const curr = getCurrentUnit();
        const sk = curr?.faction === 'player' ? getSelectedAoeSkill(curr) : null;
        const canRotate = sk && (
          isRotatableAoeShape(sk.aoeShape) ||
          (isDirectionalSelfAoeShape(sk.aoeShape) && battleState.lockedAoeTarget)
        );
        if (battleState.active && canRotate) {
          event.preventDefault();
          rotateAoeDirection();
        }
      }
    });
  }
}
