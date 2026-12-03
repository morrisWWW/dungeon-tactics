/** 先攻條、骰盅、檢視器、行動面板與戰鬥日誌。 */
import {
  canUseCampaignConsumable,
  canUseSkill,
  cancelCurrentConcentration,
  getEffectiveAC,
  hasUndoableAction,
  selectActionMode,
  skipExtraAttack,
  toggleGreatWeaponMasterMode,
  useCampaignConsumable
} from '../core/combat.js';
import { campaignState } from '../core/campaignState.js';
import { getEffectiveMaxHp, getEffectiveSpeed, getUnitConditions, isMovementDisabled } from '../core/conditions.js';
import { evaluateLineAndCover, formatMove } from '../core/geometry.js';
import { battleState, getCurrentUnit, getPillarAt } from '../core/state.js';
import { CONSUMABLES } from '../data/items.js';
import { sortSkillsBySpellLevel } from '../data/classRules.js';
import { renderBoard } from './boardView.js';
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
  if (s.duration >= 50) return '持續至整場戰鬥';
  return `剩 ${s.duration} 輪`;
}

export function updateD20Display(dieVal, title, formula, outcome, isPositive = false, isNegative = false) {
  const numEl = document.getElementById('d20-number');
  const boxEl = document.getElementById('d20-die-box');
  const titleEl = document.getElementById('d20-title');
  const formEl = document.getElementById('d20-formula');
  const outEl = document.getElementById('d20-outcome');

  numEl.textContent = String(dieVal);
  boxEl.classList.remove('dice-pop');
  void boxEl.offsetWidth;
  boxEl.classList.add('dice-pop');

  titleEl.textContent = title;
  formEl.textContent = formula;
  outEl.textContent = outcome;
  outEl.className = `text-[11px] font-bold mt-1 ${
    isPositive ? 'text-emerald-300' : isNegative ? 'text-rose-400' : 'text-amber-200'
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
  list.prepend(item);
}

export function renderInitiativeBar() {
  const bar = document.getElementById('initiative-bar');
  if (!bar) return;
  const curr = getCurrentUnit();
  bar.innerHTML = '';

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
    pill.innerHTML = `
      <i class="fa-solid ${u.icon} ${u.faction === 'player' ? 'text-sky-300' : 'text-rose-400'}"></i>
      <span>${u.name.split(' · ')[0]}</span>
      <span class="text-[10px] opacity-75">(${u.hp}/${getEffectiveMaxHp(u)})</span>
    `;
    bar.appendChild(pill);
  });
}

export function updateInspector(x, y) {
  const panel = document.getElementById('inspector-panel');
  if (!panel) return;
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
      panel.innerHTML = `
        <div class="flex items-center justify-between">
          <span class="font-bold text-amber-300"><i class="fa-solid fa-monument mr-1.5"></i>戰術石柱 (${x + 1}, ${y + 1})</span>
          <span class="text-[11px] text-slate-400">阻擋視線與移動 · 提供掩體 AC 加成</span>
        </div>
      `;
    }
    return;
  }

  const target = battleState.units.find(u => !u.isDead && u.x === x && u.y === y);
  if (!target) {
    panel.innerHTML = `
      <div class="flex flex-col gap-1">
        <div class="text-slate-400 flex items-center justify-between">
          <span><i class="fa-solid fa-border-none text-slate-500 mr-1.5"></i>地牢石磚 (${x + 1}, ${y + 1})</span>
          <span class="text-[11px]">移至單位或石柱可查看掩體與詳細狀態</span>
        </div>
        ${zoneTag}
      </div>
    `;
    return;
  }

  let coverText = '';
  if (currUnit && currUnit.uid !== target.uid) {
    const cov = evaluateLineAndCover(currUnit.x, currUnit.y, target.x, target.y);
    if (cov.coverBonus > 0) {
      coverText = ` · <span class="text-amber-300 font-bold">${cov.coverName} (+${cov.coverBonus} AC)</span>`;
    }
  }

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
          <i class="fa-solid ${target.icon} mr-1"></i>${target.name}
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

export function renderActiveUnitPanel() {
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
    isPlayer ? (unit.tokenBg || 'from-sky-600 to-blue-900 border-sky-300') : 'from-rose-700 to-red-950 border-rose-300'
  } border flex items-center justify-center text-white font-bold text-lg shadow`;
  badgeEl.innerHTML = `<i class="fa-solid ${unit.icon}"></i>`;

  nameEl.textContent = unit.name;
  statusEl.textContent = isPlayer ? (unit.className || '冒險者') : (unit.role || '地牢敵軍');
  statsEl.textContent = `HP: ${unit.hp}/${getEffectiveMaxHp(unit)} · AC: ${getEffectiveAC(unit)} · 先攻: ${unit.initiative}`;

  document.getElementById('econ-move').textContent = `移動: ${formatMove(unit.remainingMove)}/${formatMove(getEffectiveSpeed(unit))}`;
  document.getElementById('econ-action').textContent = `主要動作: ${unit.hasAction ? '可用' : '已用'}`;
  document.getElementById('econ-action').className = `px-2 py-1 rounded-lg border font-bold ${
    unit.hasAction ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300' : 'bg-slate-900 border-slate-800 text-slate-500'
  }`;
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
  if (unit.tempHp > 0) {
    resChips.push(`<span class="px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-500/40 text-cyan-200 font-bold">暫時 HP: ${unit.tempHp}</span>`);
  }
  if (unit.arcaneWard?.created) {
    resChips.push(`<span class="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-200 font-bold">🛡️奧術守護: ${unit.arcaneWard.current}/${unit.arcaneWard.max}</span>`);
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

  btnGrid.innerHTML = '';
  if (!isPlayer) {
    btnGrid.innerHTML = `<div class="col-span-full py-3 px-3 rounded-xl bg-rose-950/30 border border-rose-500/30 text-rose-300 text-xs text-center font-bold"><i class="fa-solid fa-skull mr-1.5"></i>敵軍回合行動中，請稍候...</div>`;
    undoBtn.disabled = true;
    endBtn.disabled = true;
    endBtn.classList.add('opacity-40', 'cursor-not-allowed');
    endLabel.textContent = '敵軍行動中';
    if (stepStatus) stepStatus.textContent = '';
    return;
  }

  endBtn.disabled = false;
  endBtn.classList.remove('opacity-40', 'cursor-not-allowed');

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
  btnGrid.appendChild(moveBtn);

  if (unit.basicAttack) {
    const basicActive = battleState.selectedActionMode === 'basic';
    const basicBtn = document.createElement('button');
    basicBtn.type = 'button';
    basicBtn.disabled = !unit.hasAction;
    basicBtn.className = `px-2.5 py-2 rounded-xl border text-left text-xs transition flex items-center justify-between gap-1 ${
      !unit.hasAction
        ? 'bg-slate-950/60 border-slate-800 text-slate-600 cursor-not-allowed'
        : basicActive
          ? 'bg-rose-500/25 border-rose-400 text-white font-bold ring-1 ring-rose-400'
          : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-rose-300'
    }`;
    basicBtn.innerHTML = `<span class="truncate"><i class="fa-solid fa-sword mr-1.5"></i>${unit.basicAttack.name}</span><span class="text-[10px] opacity-80 shrink-0">主要</span>`;
    bindLongPress(
      basicBtn,
      () => selectActionMode('basic'),
      () => openSkillDetailModal(unit.name, unit.basicAttack)
    );
    btnGrid.appendChild(basicBtn);
  }

  if (unit.mainHandLightAttackUsedThisTurn && unit.offhandAttackPending && unit.hasBonusAction && unit.offhandAttack) {
    const offhandBtn = document.createElement('button');
    offhandBtn.type = 'button';
    offhandBtn.className = `col-span-full px-2.5 py-2 rounded-xl border text-left text-xs font-bold transition ${
      battleState.selectedActionMode === 'offhand_attack'
        ? 'bg-amber-500/25 border-amber-400 text-white ring-1 ring-amber-400'
        : 'bg-slate-900 hover:bg-slate-800 border-amber-500/40 text-amber-200'
    }`;
    offhandBtn.textContent = `⚔️ 副手攻擊：${unit.offhandAttack.name}（附贈動作）`;
    offhandBtn.addEventListener('click', () => selectActionMode('offhand_attack'));
    btnGrid.appendChild(offhandBtn);
  }

  if (unit.extraAttackPending) {
    const extraAttackBtn = document.createElement('button');
    extraAttackBtn.type = 'button';
    extraAttackBtn.className = `col-span-full px-2.5 py-2 rounded-xl border text-left text-xs font-bold transition ${
      battleState.selectedActionMode === 'extra_attack'
        ? 'bg-amber-500/25 border-amber-400 text-white ring-1 ring-amber-400'
        : 'bg-slate-900 hover:bg-slate-800 border-amber-500/40 text-amber-200'
    }`;
    extraAttackBtn.textContent = `⚔️ 額外攻擊 ×${unit.extraAttackPending}：點擊高亮敵人選擇目標`;
    extraAttackBtn.addEventListener('click', () => selectActionMode('extra_attack'));
    btnGrid.appendChild(extraAttackBtn);

    const skipAttackBtn = document.createElement('button');
    skipAttackBtn.type = 'button';
    skipAttackBtn.className = 'col-span-full px-2.5 py-1.5 rounded-xl border border-slate-700 bg-slate-950 text-left text-[11px] text-slate-300 hover:bg-slate-800';
    skipAttackBtn.textContent = `略過剩餘額外攻擊 ×${unit.extraAttackPending}`;
    skipAttackBtn.addEventListener('click', skipExtraAttack);
    btnGrid.appendChild(skipAttackBtn);
  }

  if (unit.concentratingOn) {
    const cancelConcentrationBtn = document.createElement('button');
    cancelConcentrationBtn.type = 'button';
    cancelConcentrationBtn.className = 'col-span-full px-2.5 py-1.5 rounded-xl border border-cyan-400/40 bg-cyan-950/30 text-left text-[11px] font-bold text-cyan-200 hover:bg-cyan-900/50';
    cancelConcentrationBtn.textContent = `⚡ 結束《${unit.concentratingOn.name}》專注`;
    cancelConcentrationBtn.addEventListener('click', cancelCurrentConcentration);
    btnGrid.appendChild(cancelConcentrationBtn);
  }

  if (unit.greatWeaponMaster && unit.basicAttack?.heavyWeapon && !unit.basicAttack.isRangedWeapon) {
    const powerAttackBtn = document.createElement('button');
    powerAttackBtn.type = 'button';
    powerAttackBtn.disabled = !unit.hasAction;
    powerAttackBtn.className = `px-2.5 py-2 rounded-xl border text-left text-xs transition ${
      unit.greatWeaponMasterMode
        ? 'bg-amber-500/25 border-amber-400 text-white font-bold'
        : 'bg-slate-900 hover:bg-slate-800 border-amber-500/35 text-amber-200'
    }`;
    powerAttackBtn.textContent = unit.greatWeaponMasterMode
      ? '巨武器大師：強力攻擊已開'
      : '巨武器大師：命中 -5 / 傷害 +10';
    powerAttackBtn.addEventListener('click', toggleGreatWeaponMasterMode);
    btnGrid.appendChild(powerAttackBtn);
  }

  sortSkillsBySpellLevel(unit.skills || []).forEach(sk => {
    if (sk.type === 'passive' || sk.isReaction) return;
    const modeKey = `skill:${sk.id}`;
    const isAct = battleState.selectedActionMode === modeKey;
    const usable = canUseSkill(unit, sk);
    const tag = sk.maneuverMovement
      ? '移動中'
      : sk.spellLevel
      ? `${sk.spellLevel}環`
      : sk.requiresActionAndBonusAction
        ? '主要+附贈'
        : sk.isBonusAction
          ? '附贈'
          : sk.isFreeAction
            ? '自由'
            : '主要';

    const skBtn = document.createElement('button');
    skBtn.type = 'button';
    skBtn.className = `px-2.5 py-2 rounded-xl border text-left text-xs transition flex items-center justify-between gap-1 ${
      !usable
        ? 'bg-slate-950/60 border-slate-800 text-slate-600'
        : isAct
          ? 'bg-amber-500/30 border-amber-400 text-white font-bold ring-1 ring-amber-400'
          : 'bg-slate-900 hover:bg-slate-800 border-amber-500/35 text-amber-200'
    }`;
    skBtn.innerHTML = `<span class="truncate"><i class="fa-solid ${sk.icon} mr-1.5 text-amber-400"></i>${sk.name}</span><span class="text-[10px] px-1 rounded bg-slate-950/80 shrink-0">${tag}</span>`;
    bindLongPress(
      skBtn,
      () => selectActionMode(modeKey),
      () => openSkillDetailModal(unit.name, sk)
    );
    btnGrid.appendChild(skBtn);
  });

  const availableConsumables = Object.values(CONSUMABLES)
    .filter(item => (campaignState.consumables[item.id] || 0) > 0);
  if (availableConsumables.length > 0) {
    const consumableHeading = document.createElement('div');
    consumableHeading.className = 'col-span-full pt-2 border-t border-emerald-500/20 text-[10px] font-black uppercase tracking-wide text-emerald-200';
    consumableHeading.textContent = '🎒 戰鬥消耗品（治療藥水在此使用）';
    btnGrid.appendChild(consumableHeading);
  }
  Object.values(CONSUMABLES).forEach(item => {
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
    btnGrid.appendChild(consumableBtn);
  });

  const stdActions = [
    { key: 'std_dodge', name: '閃避 (Dodge)', icon: 'fa-shield', durationText: '持續 1 輪', desc: '【標準主要動作 · 持續 1 輪】直到你下回合開始前，任何敵人對你的攻擊檢定皆承受「劣勢」。' },
    { key: 'std_dash', name: '疾走 (Dash)', icon: 'fa-person-running', durationText: '持續本回合', desc: '【標準主要動作 · 持續本回合】本回合獲得額外移動力（移動力翻倍）。' },
    { key: 'std_disengage', name: '撤離 (Disengage)', icon: 'fa-door-open', durationText: '持續本回合', desc: '【標準主要動作 · 持續本回合】本回合你的移動不會觸發任何敵人的借機攻擊。' }
  ];
  const escapeStatus = unit.statuses.find(status => status.rooted && status.escapeDc);
  if (escapeStatus) {
    stdActions.push({ key: 'std_escape', name: '掙脫束縛', icon: 'fa-link-slash', durationText: '力量檢定', desc: `【主要動作】進行力量檢定（DC ${escapeStatus.escapeDc}）以掙脫束縛。` });
  }
  if (unit.hp > 0 && !isMovementDisabled(unit) && getUnitConditions(unit).some(condition => condition.id === 'prone')) {
    const standCost = Math.ceil(getEffectiveSpeed(unit) / 2);
    stdActions.push({ key: 'std_stand', name: '站起身', icon: 'fa-person-rays', durationText: `消耗 ${standCost} 格移動`, desc: `【移動的一部分】消耗一半速度（${standCost} 格）站起身。` });
  }
  stdActions.forEach(sa => {
    const saBtn = document.createElement('button');
    saBtn.type = 'button';
    const needsAction = sa.key !== 'std_stand';
    saBtn.className = `px-2.5 py-1.5 rounded-xl border text-left text-[11px] transition flex items-center justify-between gap-1 ${
      needsAction && !unit.hasAction
        ? 'bg-slate-950/60 border-slate-800 text-slate-600'
        : 'bg-slate-900/90 hover:bg-slate-800 border-slate-700 text-slate-300'
    }`;
    saBtn.innerHTML = `<span class="truncate"><i class="fa-solid ${sa.icon} mr-1 text-slate-400"></i>${sa.name}</span><span class="text-[9px] text-slate-500 shrink-0">通用</span>`;
    bindLongPress(
      saBtn,
      () => selectActionMode(sa.key),
      () => openSkillDetailModal('D&D 5e 通用規則', { name: sa.name, range: 0, durationText: sa.durationText, desc: sa.desc })
    );
    btnGrid.appendChild(saBtn);
  });

  const canUndo = hasUndoableAction() && !battleState.isAnimating;
  document.getElementById('undo-move-label').textContent = '悔棋（可還原未擲骰行動）';
  undoBtn.disabled = !canUndo;

  const hasAnyBonus = (unit.skills || []).some(sk => sk.isBonusAction && canUseSkill(unit, sk));
  const hasOffhandAttack = unit.mainHandLightAttackUsedThisTurn && unit.offhandAttackPending && unit.hasBonusAction;
  if (!unit.hasAction && !hasAnyBonus && !hasOffhandAttack) {
    endLabel.textContent = '已完成行動 · 下一步';
    endBtn.classList.add('ring-2', 'ring-amber-300');
    if (stepStatus) stepStatus.textContent = '主要與附贈動作已用完';
  } else {
    endLabel.textContent = '結束本回合';
    endBtn.classList.remove('ring-2', 'ring-amber-300');
    if (stepStatus) stepStatus.textContent = '長按技能可查 5e 範圍與輪數';
  }
}

export function renderAllBattleUI() {
  renderInitiativeBar();
  renderBoard();
  if (battleState.hoverTile) {
    updateInspector(battleState.hoverTile.x, battleState.hoverTile.y);
  }
  renderActiveUnitPanel();
}

export function initGameUI() {
  renderDifficultyButtons();
  renderPrepCards();
}
