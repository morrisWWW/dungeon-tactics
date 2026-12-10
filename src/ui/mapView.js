import { cancelPendingRollResolution, startBattle } from '../core/combat.js';
import { getEffectiveMaxHp, getEffectiveSpeed, getUnitConditions } from '../core/conditions.js';
import {
  MAX_ALERTNESS,
  STARTING_EXPEDITION_GOLD,
  addItemToBag,
  adjustAlertness,
  awardPartyXp,
  beginNextAct,
  campaignState,
  clearSavedCampaign,
  createInitialConsumables,
  ensureMemberHitDice,
  equipCampaignItem,
  findDungeonRoom,
  getAlertnessTier,
  getCurrentCampaignRoom,
  getNextUnlockableLevel,
  getXpProgressInfo,
  recordNewRoomExplored,
  saveCampaignToStorage,
  syncPartyFromBattle
} from '../core/campaignState.js';
import { ACT_DUNGEON_THEMES } from '../core/dungeonGenerator.js';
import { openCampShortRestModal } from './campModal.js';
import {
  closeDungeonEventModal,
  openDungeonEventModal,
  openPreCombatModal
} from './eventModal.js';
import { openPreBattlePrepModal } from './preBattlePrepModal.js';
import { openLevelUpModal } from './levelUpModal.js';
import { closeShopAndReset, openShopForNode, resetShopState } from './shopModal.js';
import { battleState, prepState } from '../core/state.js';
import { rollDiceSet } from '../core/dice.js';
import {
  CONSUMABLES,
  canItemFitInSlot,
  countAttunedItems,
  formatItemBonuses,
  getEquipmentBonuses,
  getRarityLabel,
  normalizeEquipmentSlots
} from '../data/items.js';
import { loadVaultItems, saveItemsToVault } from '../core/legacyVault.js';
import {
  closeCampaignInventoryModal,
  openCampaignInventoryModal,
  renderFinalVaultChoices
} from './modals.js';
import { playSfx } from './audio.js';
import { showToast } from './hudView.js';

const MAP_WIDTH = 980;
const MAP_HEIGHT = 440;

const ROOM_PRESENTATION = Object.freeze({
  entrance: {
    emoji: '🚪',
    label: '地城入口',
    icon: 'fa-door-open',
    borderClass: 'border-amber-400/55 bg-stone-900/90 text-amber-100',
    clearedBorderClass: 'border-amber-400/45 bg-stone-900/85 text-amber-100'
  },
  combat: {
    emoji: '⚔️',
    label: '怪物巢穴',
    icon: 'fa-skull',
    borderClass: 'border-rose-400/65 bg-rose-950/60 text-rose-100',
    clearedBorderClass: 'border-emerald-500/50 bg-emerald-950/45 text-emerald-200'
  },
  elite: {
    emoji: '👑',
    label: '菁英巢穴',
    icon: 'fa-crown',
    borderClass: 'border-fuchsia-400/70 bg-fuchsia-950/60 text-fuchsia-100',
    clearedBorderClass: 'border-emerald-500/50 bg-emerald-950/45 text-emerald-200'
  },
  event: {
    emoji: '📜',
    label: '機關事件',
    icon: 'fa-scroll',
    borderClass: 'border-amber-400/70 bg-amber-950/55 text-amber-100',
    clearedBorderClass: 'border-emerald-500/45 bg-emerald-950/40 text-emerald-200'
  },
  safe: {
    emoji: '🏕️',
    label: '安全營地',
    icon: 'fa-campground',
    borderClass: 'border-orange-400/70 bg-orange-950/55 text-orange-100',
    clearedBorderClass: 'border-orange-400/70 bg-orange-950/55 text-orange-100'
  },
  boss: {
    emoji: '💀',
    label: '頭目大廳',
    icon: 'fa-dragon',
    borderClass: 'border-red-500/80 bg-red-950/70 text-red-100',
    clearedBorderClass: 'border-emerald-400/70 bg-emerald-950/60 text-emerald-200'
  }
});

const EQUIPMENT_SLOTS = [
  { key: 'mainHand', label: '主手武器', icon: 'fa-sword' },
  { key: 'offHand', label: '副手／盾牌', icon: 'fa-shield' },
  { key: 'armor', label: '護甲', icon: 'fa-shield-halved' },
  { key: 'accessory1', label: '飾品 1', icon: 'fa-ring' },
  { key: 'accessory2', label: '飾品 2', icon: 'fa-gem' }
];

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function rarityLabel(rarity) {
  return getRarityLabel(rarity);
}

function getAllRooms() {
  return campaignState.dungeonRooms || [];
}

function hasExploredNeighbor(room) {
  if (!room || !Array.isArray(room.neighbors)) return false;
  return room.neighbors.some(nId => findDungeonRoom(nId)?.explored);
}

function getExploredSafeRoom() {
  return getAllRooms().find(r => r.type === 'safe' && r.explored) || null;
}

function renderXpProgressBar() {
  const container = document.getElementById('campaign-xp-bar');
  if (!container) return;
  const xpInfo = getXpProgressInfo();

  if (xpInfo.isMax) {
    container.innerHTML = `
      <div class="flex items-center justify-between gap-2 text-xs">
        <span class="font-black text-amber-300"><i class="fa-solid fa-star mr-1.5"></i>小隊等級 Lv.5（已達最高等級 MAX）</span>
        <span class="text-[11px] font-bold text-indigo-200">累計 ${xpInfo.xp} XP · 熟練加值 +3</span>
      </div>
      <div class="h-2 rounded-full bg-slate-800 overflow-hidden">
        <div class="h-full bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 transition-all" style="width:100%"></div>
      </div>
      <div class="text-[10px] text-slate-400">全職業 3 環法術／額外攻擊已全面解鎖，迎戰最終試煉！</div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="flex items-center justify-between gap-2 text-xs">
      <span class="font-black text-indigo-200">
        <i class="fa-solid fa-angles-up mr-1.5 text-amber-300"></i>小隊等級 Lv.${xpInfo.level}
        <span class="text-slate-400 font-medium">➔ Lv.${xpInfo.nextTargetLevel}</span>
      </span>
      <span class="text-[11px] font-black ${xpInfo.canLevelUp ? 'text-amber-300' : 'text-indigo-200'}">
        ${xpInfo.xp} / ${xpInfo.nextThreshold} XP${xpInfo.canLevelUp ? '（已達標！）' : `（還差 ${xpInfo.remaining} XP）`}
      </span>
    </div>
    <div class="h-2 rounded-full bg-slate-800 overflow-hidden">
      <div class="h-full ${xpInfo.canLevelUp ? 'bg-gradient-to-r from-amber-400 to-yellow-300' : 'bg-gradient-to-r from-indigo-500 via-sky-400 to-indigo-400'} transition-all duration-300" style="width:${xpInfo.percent}%"></div>
    </div>
    <div class="text-[10px] text-slate-400">
      戰鬥勝利 +80~100 XP · 首領 +150~180 XP · 事件與戰前檢定成功 +30~40 XP
    </div>
  `;
}

let alertnessTooltipPinned = false;

function renderAlertnessBar() {
  const container = document.getElementById('campaign-alertness-bar');
  if (!container) return;
  const tier = getAlertnessTier();
  const stepsLeft = Math.max(1, 2 - (campaignState.exploreAlertCounter || 0));

  const pipsHtml = Array.from({ length: MAX_ALERTNESS }, (_, idx) => {
    const filled = idx < tier.value;
    let color = 'bg-slate-800 border-slate-700';
    if (filled) {
      color = idx >= 4
        ? 'bg-rose-500 border-rose-300 shadow-[0_0_8px_rgba(244,63,94,0.65)]'
        : idx >= 2
          ? 'bg-amber-400 border-amber-200 shadow-[0_0_6px_rgba(251,191,36,0.55)]'
          : 'bg-emerald-400 border-emerald-200';
    }
    return `<span class="flex-1 h-2 rounded-sm border ${color} transition-all"></span>`;
  }).join('');

  container.innerHTML = `
    <div class="flex items-center justify-between gap-2 text-xs cursor-pointer select-none" data-alertness-toggle>
      <span class="font-black text-amber-200 flex items-center gap-1.5">
        <i class="fa-solid ${tier.tier === 'high' ? 'fa-eye text-rose-400 animate-pulse' : tier.tier === 'suspicious' ? 'fa-eye text-amber-300' : 'fa-fire-flame-curved text-emerald-300'}"></i>
        地城警戒度
        <span class="text-[10px] text-slate-400 font-normal">(懸停／點擊看規則 · 再探 ${stepsLeft} 室 +1)</span>
      </span>
      <span class="px-2 py-0.5 rounded-md border text-[10px] font-black ${tier.colorClass}">
        ${tier.value} / ${MAX_ALERTNESS} · ${tier.label}
      </span>
    </div>
    <div class="flex items-center gap-1">${pipsHtml}</div>
    <div class="text-[10px] text-slate-300 truncate">${escapeHtml(tier.summary)}</div>

    <!-- 不透明高對比懸停／點擊詳情規則浮窗 -->
    <div class="${alertnessTooltipPinned ? 'block' : 'hidden group-hover:block'} absolute right-0 top-full mt-2 z-50 w-80 sm:w-96 rounded-xl border-2 border-amber-400/80 bg-slate-950 p-3.5 text-[11px] text-slate-100 shadow-2xl space-y-2" style="background-color:#0b101b;">
      <div class="flex items-center justify-between border-b border-slate-700 pb-1.5">
        <span class="font-black text-amber-300">👁️ 地城警戒度（0～6）效果與升降規則</span>
        ${alertnessTooltipPinned ? '<button type="button" data-alertness-close class="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">關閉</button>' : ''}
      </div>
      <div class="space-y-1 text-[11px] text-slate-200">
        <div><b class="text-emerald-300">Lv. 0～2（平靜）</b>：無懲罰，敵軍毫無防備。</div>
        <div><b class="text-amber-300">Lv. 3～4（起疑）</b>：敵軍提高警覺，接下來戰鬥中敵軍 <b>先攻檢定 +2</b>。</div>
        <div><b class="text-rose-300">Lv. 5～6（高度戒備）</b>：敵軍察覺入侵者，戰鬥中敵軍 <b>先攻 +3</b>、全體獲得 <b>+5 暫時 HP</b>，且一般戰鬥可能額外增援 1 名輕裝斥候！</div>
      </div>
      <div class="border-t border-slate-700 pt-1.5 text-[10px] text-slate-300 space-y-1">
        <div>• <b class="text-amber-200">上升</b>：每累積推開 <b>2 間</b>全新非安全房間 <b>+1</b>；安全室短休 <b>+1</b>；暴力破門／警報失敗 <b>+1</b>。</div>
        <div>• <b class="text-emerald-300">降低</b>：安全室「清除蹤跡（每室 1 次）」<b>-1</b>；戰前潛行／破解結界／打斷儀式成功 <b>-1</b>；拆警鐘／偽造密令等事件 <b>-1～-2</b>。</div>
        <div>• 已探索房間自由往返與進入安全室皆<b>不增加</b>警戒；進入下一幕重置為 <b>0</b>。</div>
      </div>
    </div>
  `;

  container.querySelector('[data-alertness-toggle]')?.addEventListener('click', () => {
    alertnessTooltipPinned = !alertnessTooltipPinned;
    renderAlertnessBar();
  });
  container.querySelector('[data-alertness-close]')?.addEventListener('click', e => {
    e.stopPropagation();
    alertnessTooltipPinned = false;
    renderAlertnessBar();
  });
}

function renderPartyCards() {
  const container = document.getElementById('campaign-party');
  if (!container) return;
  container.className = `grid grid-cols-1 sm:grid-cols-2 ${campaignState.partySize === 6 ? 'xl:grid-cols-3' : 'xl:grid-cols-4'} gap-3`;
  container.innerHTML = campaignState.party.map(member => {
    const effectiveMaxHp = getEffectiveMaxHp(member);
    const hpPercent = Math.max(0, Math.min(100, Math.round(member.hp / effectiveMaxHp * 100)));
    const hpColor = hpPercent <= 25 ? 'bg-rose-400' : hpPercent <= 55 ? 'bg-amber-400' : 'bg-emerald-400';
    const slots = member.spellSlots
      ? Object.entries(member.spellSlots)
        .filter(([level, current]) => (member.maxSpellSlots?.[level] || current) > 0)
        .map(([level, current]) => `${level}環 ${current}/${member.maxSpellSlots?.[level] ?? current}`)
        .join(' · ')
      : '';
    const resource = member.resourcePool
      ? `${member.resourcePool.name} ${member.resourcePool.current}/${member.maxResourcePool}`
      : '';
    const equipment = normalizeEquipmentSlots(member.equipment);
    const equippedList = Object.values(equipment).filter(Boolean);
    const equipmentNames = equippedList.map(item => escapeHtml(item.name)).join(' · ');
    const wearsBaseArmor = Boolean(member.armorId && member.armorId !== 'none');
    const equipmentBonuses = getEquipmentBonuses(equipment, { wearsArmor: wearsBaseArmor, hasShield: Boolean(member.hasShield) });
    const conditions = getUnitConditions(member);
    const hitDice = ensureMemberHitDice(member);
    const campBadges = [
      member.campBuffs?.mageArmor ? '<span class="text-sky-300">🛡️法師護甲</span>' : '',
      member.campBuffs?.armorOfAgathys ? `<span class="text-cyan-300">❄️艾嘉西斯(${member.campBuffs.armorOfAgathys.amount})</span>` : '',
      member.campBuffs?.longstrider ? '<span class="text-emerald-300">💨大步奔行</span>' : '',
      member.campBuffs?.aid > 0 ? `<span class="text-rose-300">❤️援助(+${member.campBuffs.aid})</span>` : '',
      member.campBuffs?.protectionFromPoison ? '<span class="text-lime-300">🧪防護毒素</span>' : '',
      member.campFamiliarId ? '<span class="text-purple-300">🦉魔寵待命</span>' : ''
    ].filter(Boolean).join(' ');
    return `
      <article class="rounded-xl border border-slate-700 bg-slate-950/80 p-3">
        <div class="flex items-center gap-2">
          <div class="w-9 h-9 rounded-lg bg-gradient-to-br ${member.tokenBg} border flex items-center justify-center text-white shrink-0">
            <i class="fa-solid ${member.icon}"></i>
          </div>
          <div class="min-w-0 flex-1">
            <div class="truncate text-xs font-bold text-white">${escapeHtml(member.name)}</div>
            <div class="truncate text-[10px] text-slate-400">${escapeHtml(member.className)}</div>
          </div>
          <span class="text-[11px] font-bold text-slate-200">${member.hp}/${effectiveMaxHp}${member.tempHp ? `<span class="text-cyan-300">(+${member.tempHp})</span>` : ''}</span>
        </div>
        <div class="h-1.5 rounded-full bg-slate-800 overflow-hidden mt-2">
          <div class="${hpColor} h-full transition-all" style="width:${hpPercent}%"></div>
        </div>
        <div class="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-[10px] text-slate-400">
          <span class="text-orange-300 font-bold"><i class="fa-solid fa-dice-d20 mr-1"></i>生命骰 ${hitDice.current}/${hitDice.max} (d${hitDice.sides})</span>
          ${slots ? `<span><i class="fa-solid fa-wand-sparkles text-indigo-300 mr-1"></i>${slots}</span>` : ''}
          ${resource ? `<span><i class="fa-solid fa-gem text-amber-300 mr-1"></i>${escapeHtml(resource)}</span>` : ''}
          ${campBadges}
          ${conditions.map(condition => `<span class="${condition.color}"><i class="fa-solid ${condition.icon} mr-1"></i>${condition.name}${condition.level ? ` ${condition.level} 級` : ''}</span>`).join('')}
          ${equippedList.length ? `<span class="w-full text-amber-200">${equipmentNames}</span>` : ''}
          ${equippedList.length ? `<span>AC ${member.ac + equipmentBonuses.acBonus} · 移動 ${getEffectiveSpeed({ ...member, move: member.move + equipmentBonuses.moveBonus })}</span>` : ''}
        </div>
      </article>
    `;
  }).join('');
}

function renderDungeonMap() {
  const map = document.getElementById('campaign-map-layers');
  if (!map) return;
  const rooms = getAllRooms();
  const currentRoom = getCurrentCampaignRoom();
  const currentId = currentRoom?.id || null;
  const currentNeighbors = new Set(currentRoom?.neighbors || []);

  const exploredCount = rooms.filter(r => r.explored).length;
  const counterEl = document.getElementById('dungeon-explored-counter');
  if (counterEl) {
    counterEl.textContent = `已探索 ${exploredCount} / ${rooms.length} 室`;
  }

  // 繪製石廊連線（不重複繪製無向邊）
  const drawnEdges = new Set();
  const corridorSvg = [];
  rooms.forEach(roomA => {
    (roomA.neighbors || []).forEach(bId => {
      const pairKey = roomA.id < bId ? `${roomA.id}|${bId}` : `${bId}|${roomA.id}`;
      if (drawnEdges.has(pairKey)) return;
      drawnEdges.add(pairKey);
      const roomB = findDungeonRoom(bId);
      if (!roomB) return;
      if (!roomA.explored && !roomB.explored) return; // 深層戰爭迷霧中不顯示走廊

      const bothExplored = roomA.explored && roomB.explored;
      const touchesCurrentFog =
        (roomA.id === currentId && !roomB.explored) ||
        (roomB.id === currentId && !roomA.explored);

      if (bothExplored) {
        corridorSvg.push(
          `<line x1="${roomA.x}" y1="${roomA.y}" x2="${roomB.x}" y2="${roomB.y}" stroke="#292117" stroke-width="11" stroke-linecap="round" />`,
          `<line x1="${roomA.x}" y1="${roomA.y}" x2="${roomB.x}" y2="${roomB.y}" stroke="#d4af37" stroke-width="3" stroke-opacity="0.78" stroke-linecap="round" />`
        );
      } else if (touchesCurrentFog) {
        corridorSvg.push(
          `<line x1="${roomA.x}" y1="${roomA.y}" x2="${roomB.x}" y2="${roomB.y}" stroke="#fbbf24" stroke-width="3" stroke-dasharray="7 5" stroke-opacity="0.88" stroke-linecap="round" />`
        );
      } else {
        corridorSvg.push(
          `<line x1="${roomA.x}" y1="${roomA.y}" x2="${roomB.x}" y2="${roomB.y}" stroke="#78716c" stroke-width="2.5" stroke-dasharray="5 5" stroke-opacity="0.52" stroke-linecap="round" />`
        );
      }
    });
  });

  // 羊皮紙八方位羅盤玫瑰（輔助對照各房間的 Boss 方位線索）
  const compassHtml = `
    <div class="pointer-events-none absolute right-3 bottom-2.5 flex items-center gap-2.5 select-none">
      <div class="relative w-12 h-12 rounded-full border border-amber-400/45 bg-stone-950/70 flex items-center justify-center text-[9px] font-black text-amber-200/85 shadow-inner">
        <span class="absolute top-0.5 left-1/2 -translate-x-1/2 text-amber-300">北</span>
        <span class="absolute bottom-0.5 left-1/2 -translate-x-1/2 opacity-75">南</span>
        <span class="absolute left-1 top-1/2 -translate-y-1/2 opacity-75">西</span>
        <span class="absolute right-1 top-1/2 -translate-y-1/2 opacity-75">東</span>
        <i class="fa-regular fa-compass text-sm text-amber-300/70"></i>
      </div>
      <div class="text-right font-fantasy tracking-widest text-[10px] text-amber-300/45 leading-tight">
        <div>ACT ${campaignState.act}</div>
        <div>DUNGEON PLAN</div>
      </div>
    </div>
  `;

  // 繪製房間節點
  const roomsHtml = rooms.map(room => {
    const visible = room.explored || hasExploredNeighbor(room);
    if (!visible) return '';

    const isCurrent = room.id === currentId;
    const isAdjacentToCurrent = currentNeighbors.has(room.id);
    const leftPct = (room.x / MAP_WIDTH) * 100;
    const topPct = (room.y / MAP_HEIGHT) * 100;

    if (!room.explored) {
      // 迷霧狀態房間（? + 微弱門扉提示）
      const nextTicksAlert = (campaignState.exploreAlertCounter || 0) >= 1;
      const fogClasses = isAdjacentToCurrent
        ? 'border-amber-400/75 border-dashed bg-stone-950/90 text-amber-100 hover:bg-amber-950/55 hover:border-amber-300 shadow-lg shadow-amber-500/15'
        : 'border-stone-600/65 border-dashed bg-stone-950/75 text-stone-300 hover:border-amber-400/60 hover:text-amber-100 opacity-85';
      const fogSub = isAdjacentToCurrent
        ? (nextTicksAlert ? '🚪 推門 (警戒+1)' : '🚪 推門探索')
        : (nextTicksAlert ? '迷霧未知 (警戒+1)' : '迷霧未知');
      return `
        <button type="button" data-room-id="${escapeHtml(room.id)}"
          title="推開通往未知房間的石門（每探索 2 間非安全房間才增加 1 點警戒度）"
          class="absolute z-10 w-40 -translate-x-1/2 -translate-y-1/2 rounded-xl border-2 px-2.5 py-2 text-left transition hover:scale-105 ${fogClasses}"
          style="left:${leftPct}%;top:${topPct}%">
          <div class="flex items-center gap-2">
            <span class="w-8 h-8 rounded-lg bg-stone-900 border border-amber-500/30 flex items-center justify-center text-base font-black text-amber-300 shrink-0">?</span>
            <span class="min-w-0">
              <span class="block text-[11px] font-black truncate">迷霧房間</span>
              <span class="block text-[9px] ${isAdjacentToCurrent ? 'text-amber-300 font-bold' : 'text-stone-400'} truncate">${fogSub}</span>
            </span>
          </div>
        </button>
      `;
    }

    const pres = ROOM_PRESENTATION[room.type] || ROOM_PRESENTATION.event;
    const isCleared = Boolean(room.cleared);
    const baseBorder = isCleared ? pres.clearedBorderClass : pres.borderClass;
    let statusTag = '';
    if (room.type === 'entrance') {
      statusTag = '起點入口';
    } else if (room.type === 'safe') {
      statusTag = '短休 · 補給商店';
    } else if (room.type === 'boss') {
      statusTag = isCleared ? '✓ 已征服' : '💀 可自由挑戰';
    } else if (room.type === 'event') {
      statusTag = isCleared ? '✓ 事件完成' : '📜 待檢定處理';
    } else {
      statusTag = isCleared ? '✓ 已清空' : (room.type === 'elite' ? '👑 精銳待戰' : '⚔️ 敵軍佔據');
    }

    const partyMarker = isCurrent
      ? `<span class="absolute -top-3 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black whitespace-nowrap shadow-md border border-yellow-200 flex items-center gap-1">
           <i class="fa-solid fa-chess-knight"></i>小隊在此
         </span>`
      : '';

    const currentRing = isCurrent
      ? 'dungeon-room-current ring-2 ring-amber-300 border-amber-300 z-20 scale-[1.03]'
      : 'z-10 hover:scale-105 hover:brightness-115';

    const clueBadgeHtml = room.type !== 'boss' && room.bossClue
      ? (() => {
          const tier = room.bossClue.distanceTier;
          const badgeTone = tier === 'near'
            ? 'bg-rose-950/95 border-rose-400/80 text-rose-200'
            : tier === 'mid'
              ? 'bg-amber-950/95 border-amber-400/70 text-amber-200'
              : 'bg-stone-900/95 border-stone-500/70 text-stone-300';
          const badgeIcon = tier === 'near' ? '🔥' : '🧭';
          return `<span class="absolute -bottom-2.5 right-2 px-1.5 py-px rounded border text-[8.5px] font-black whitespace-nowrap shadow ${badgeTone}" title="${escapeHtml(room.bossClue.text)}">${badgeIcon} ${escapeHtml(room.bossClue.direction)}</span>`;
        })()
      : '';

    return `
      <button type="button" data-room-id="${escapeHtml(room.id)}"
        title="${escapeHtml(room.name)}（${escapeHtml(statusTag)}）${room.bossClue ? ` · 線索：${escapeHtml(room.bossClue.text)}` : ''}"
        class="absolute w-40 -translate-x-1/2 -translate-y-1/2 rounded-xl border-2 px-2.5 py-2 text-left shadow-lg transition ${baseBorder} ${currentRing}"
        style="left:${leftPct}%;top:${topPct}%">
        ${partyMarker}
        ${clueBadgeHtml}
        <div class="flex items-center gap-2">
          <span class="w-8 h-8 rounded-lg bg-slate-950/75 border border-white/15 flex items-center justify-center text-base shrink-0">
            ${isCleared && ['combat', 'elite', 'event'].includes(room.type) ? '✅' : pres.emoji}
          </span>
          <span class="min-w-0 flex-1">
            <span class="block text-[11px] font-black truncate text-white">${escapeHtml(room.name)}</span>
            <span class="block text-[9px] opacity-85 truncate">${escapeHtml(statusTag)}</span>
          </span>
        </div>
      </button>
    `;
  }).join('');

  map.innerHTML = `
    <svg class="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 ${MAP_WIDTH} ${MAP_HEIGHT}" preserveAspectRatio="none">
      ${corridorSvg.join('')}
    </svg>
    ${roomsHtml}
    ${compassHtml}
  `;

  map.querySelectorAll('[data-room-id]').forEach(button => {
    button.addEventListener('click', () => enterDungeonRoom(button.dataset.roomId));
  });
}

function renderCurrentRoomPanel() {
  const panel = document.getElementById('dungeon-current-room-panel');
  if (!panel) return;
  const room = getCurrentCampaignRoom();
  if (!room) {
    panel.innerHTML = '<div class="text-xs text-slate-400">準備探索地城...</div>';
    return;
  }

  const pres = ROOM_PRESENTATION[room.type] || ROOM_PRESENTATION.entrance;
  const pendingBuffLabels = campaignState.pendingBattleModifiers?.labels || [];
  const buffNotice = pendingBuffLabels.length
    ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-950/70 border border-sky-400/45 text-sky-200 text-[10px] font-bold">⚡ 下場戰鬥增益：${escapeHtml(pendingBuffLabels.join('、'))}</span>`
    : '';

  const actions = [];
  if (room.type === 'safe') {
    const canEraseTracks = !room.tracksErased && (campaignState.alertness || 0) > 0;
    actions.push(`
      <button type="button" id="btn-room-safe-rest" class="px-3.5 py-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white text-xs font-black shadow transition">
        ⛺ 鎖門營地短休（警戒 +1）
      </button>
      <button type="button" id="btn-room-safe-hide" ${canEraseTracks ? '' : 'disabled'} title="每間安全室限用 1 次：免費消除行蹤、降低地城警戒度 -1" class="px-3 py-2 rounded-xl bg-teal-800 hover:bg-teal-700 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed border border-teal-400/50 text-teal-100 text-xs font-black shadow transition">
        🕵️ ${room.tracksErased ? '已消除蹤跡' : '隱匿消跡（警戒 -1）'}
      </button>
      <button type="button" id="btn-room-safe-shop" class="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-black shadow transition">
        🏪 安全室補給站
      </button>
      <button type="button" id="btn-room-safe-bag" class="px-3 py-2 rounded-xl bg-indigo-900/80 hover:bg-indigo-800 border border-indigo-400/40 text-indigo-100 text-xs font-bold transition">
        🎒 整理裝備
      </button>
    `);
  } else if (room.type === 'boss' && !room.cleared) {
    actions.push(`
      <button type="button" id="btn-room-boss-enter" class="px-4 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 text-white text-xs font-black shadow transition">
        💀 挑戰區域頭目
      </button>
    `);
  } else if (room.type === 'event' && !room.cleared) {
    actions.push(`
      <button type="button" id="btn-room-event-open" class="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black shadow transition">
        📜 查探機關／事件
      </button>
    `);
  } else if ((room.type === 'combat' || room.type === 'elite') && !room.cleared) {
    actions.push(`
      <button type="button" id="btn-room-combat-enter" class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black shadow transition">
        ⚔️ ${room.preCombatResolved ? '進入 14×12 戰鬥' : '戰前偵察並開戰'}
      </button>
    `);
  } else {
    const safeRoom = getExploredSafeRoom();
    if (safeRoom && safeRoom.id !== room.id) {
      actions.push(`
        <button type="button" id="btn-room-quick-safe" class="px-3.5 py-2 rounded-xl bg-orange-950/70 hover:bg-orange-900/80 border border-orange-400/45 text-orange-200 text-xs font-bold transition">
          🏕️ 回安全室【${escapeHtml(safeRoom.name)}】（不增警戒）
        </button>
      `);
    }
  }

  const clueCalloutHtml = room.type !== 'boss' && room.bossClue
    ? (() => {
        const tier = room.bossClue.distanceTier;
        const boxTone = tier === 'near'
          ? 'border-rose-400/65 bg-rose-950/45 text-rose-100'
          : tier === 'mid'
            ? 'border-amber-400/55 bg-amber-950/35 text-amber-100'
            : 'border-stone-500/50 bg-stone-900/75 text-stone-200';
        const tagText = tier === 'near'
          ? `🔥 強烈異動 · ${room.bossClue.direction}`
          : tier === 'mid'
            ? `🧭 追蹤線索 · ${room.bossClue.direction}`
            : `🧭 遠方異響 · ${room.bossClue.direction}`;
        return `
          <div class="mt-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug flex flex-wrap items-center gap-1.5 ${boxTone}">
            <span class="px-1.5 py-0.5 rounded bg-black/40 font-black text-[10px] shrink-0">${escapeHtml(tagText)}</span>
            <span>${escapeHtml(room.bossClue.text)}</span>
          </div>
        `;
      })()
    : '';

  panel.innerHTML = `
    <div class="flex items-start gap-3 min-w-0 flex-1">
      <div class="w-10 h-10 rounded-xl bg-stone-900 border border-amber-400/45 flex items-center justify-center text-lg shrink-0">
        ${pres.emoji}
      </div>
      <div class="min-w-0 space-y-0.5 flex-1">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-xs sm:text-sm font-black text-amber-100">當前位置：${escapeHtml(room.name)}</span>
          <span class="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] text-slate-300">${pres.label}</span>
          ${buffNotice}
        </div>
        <p class="text-[11px] text-slate-400 leading-relaxed">${escapeHtml(room.desc)}</p>
        ${clueCalloutHtml}
      </div>
    </div>
    <div class="flex flex-wrap items-center gap-2 shrink-0">
      ${actions.join('') || '<span class="text-[11px] text-amber-300/80">循著方位線索點擊相鄰 ❓ 迷霧房間推門探索</span>'}
    </div>
  `;

  panel.querySelector('#btn-room-safe-rest')?.addEventListener('click', () => {
    openCampShortRestModal(() => renderCampaignMap());
  });
  panel.querySelector('#btn-room-safe-hide')?.addEventListener('click', () => {
    if (room.tracksErased || (campaignState.alertness || 0) <= 0) return;
    room.tracksErased = true;
    const res = adjustAlertness(-1);
    playSfx('heal');
    renderCampaignMap();
    showToast(`🕵️ 小隊在安全室消除腳印並屏息避風頭，地城警戒度降至 ${res.after}/6（${res.tier.label}）！`);
  });
  panel.querySelector('#btn-room-safe-shop')?.addEventListener('click', () => {
    openShopForNode(room.shopNodeId || room.id, campaignState.act, () => renderCampaignMap());
  });
  panel.querySelector('#btn-room-safe-bag')?.addEventListener('click', () => openCampaignInventory());
  panel.querySelector('#btn-room-boss-enter')?.addEventListener('click', () => triggerRoomInteraction(room));
  panel.querySelector('#btn-room-event-open')?.addEventListener('click', () => triggerRoomInteraction(room));
  panel.querySelector('#btn-room-combat-enter')?.addEventListener('click', () => triggerRoomInteraction(room));
  panel.querySelector('#btn-room-quick-safe')?.addEventListener('click', () => {
    const safeRoom = getExploredSafeRoom();
    if (safeRoom) enterDungeonRoom(safeRoom.id);
  });
}

function renderMapHeader() {
  const theme = ACT_DUNGEON_THEMES[campaignState.act] || ACT_DUNGEON_THEMES[1];
  const actBoss = campaignState.actBoss;
  const actTitle = actBoss?.actTitle || theme.title;
  const actSubtitle = actBoss?.actSubtitle || theme.subtitle;
  const title = document.getElementById('campaign-act-title');
  if (title) title.textContent = `第 ${campaignState.act} 幕：${actTitle}`;
  const desc = document.getElementById('campaign-act-description');
  if (desc) {
    const diffName = { easy: '簡單', normal: '普通', hard: '困難' }[campaignState.difficulty || 'normal'] || '普通';
    desc.textContent = `隊伍 Lv.${campaignState.level} · ${campaignState.partySize} 人編制 · ${diffName}難度｜${actSubtitle}；循各房間的方位線索找出盤踞於地城某處的頭目。`;
  }
  const goldEl = document.getElementById('campaign-gold');
  if (goldEl) goldEl.textContent = String(campaignState.gold);

  const lvlBtn = document.getElementById('btn-campaign-level-up');
  const unlockableLevel = getNextUnlockableLevel();
  if (lvlBtn) {
    if (unlockableLevel) {
      lvlBtn.classList.remove('hidden');
      lvlBtn.textContent = `⬆️ 小隊已可升級（Lv.${unlockableLevel}）`;
    } else {
      lvlBtn.classList.add('hidden');
    }
  }

  const invBtn = document.getElementById('btn-campaign-inventory');
  if (invBtn) {
    invBtn.textContent = `🎒 裝備與背包 (${campaignState.bagItems.length})`;
  }

  document.getElementById('campaign-complete-banner')?.classList.toggle('hidden', !campaignState.isComplete);
  renderXpProgressBar();
  renderAlertnessBar();
}

function startBattleImmediatelyForRoom(room) {
  if (!room) return;
  campaignState.currentRoomId = room.id;
  campaignState.currentNodeId = room.id;
  campaignState.pendingReward = null;
  startBattle();
}

function launchBattleForRoom(room) {
  if (!room) return;
  openPreBattlePrepModal(
    room,
    () => startBattleImmediatelyForRoom(room),
    () => renderCampaignMap()
  );
}

function triggerRoomInteraction(room) {
  if (!room) return;
  if (room.type === 'boss' && !room.cleared) {
    const bossLabel = campaignState.actBoss?.bossLabel || room.name;
    showToast(`⚔️ 推開石門，迎面遭遇本幕頭目【${bossLabel}】！`);
    launchBattleForRoom(room);
    return;
  }

  if (room.type === 'event' && !room.cleared) {
    openDungeonEventModal(room, () => renderCampaignMap());
    return;
  }

  if ((room.type === 'combat' || room.type === 'elite') && !room.cleared) {
    if (!room.preCombatResolved) {
      openPreCombatModal(
        room,
        () => launchBattleForRoom(room),
        () => renderCampaignMap()
      );
    } else {
      launchBattleForRoom(room);
    }
  }
}

function enterDungeonRoom(roomId) {
  const room = findDungeonRoom(roomId);
  if (!room) return;

  if (!room.explored) {
    if (!hasExploredNeighbor(room)) {
      showToast('請先沿走廊探索相鄰房間再前進！');
      return;
    }
    room.explored = true;
    campaignState.currentRoomId = room.id;
    campaignState.currentNodeId = room.id;
    const prevTier = getAlertnessTier().tier;
    const exploreRes = recordNewRoomExplored(room.type);
    const alertRes = exploreRes.alertRes;
    playSfx('click');
    renderCampaignMap();

    if (exploreRes.increased && alertRes.tier.tier !== prevTier) {
      showToast(`👁️ 地城警戒度升至 ${alertRes.after}/6（${alertRes.tier.label}）！${alertRes.tier.summary}`);
    } else if (room.type === 'safe') {
      playSfx('heal');
      showToast(`🏕️ 發現安全室【${room.name}】（不增加警戒度）！可鎖門短休、消除蹤跡（警戒 -1）或開啟補給商店。`);
    }

    triggerRoomInteraction(room);
    return;
  }

  // 已探索房間：自由往返，不增加警戒度
  const moved = campaignState.currentRoomId !== room.id;
  campaignState.currentRoomId = room.id;
  campaignState.currentNodeId = room.id;
  playSfx('click');
  renderCampaignMap();

  if (room.type === 'safe' && moved) {
    showToast(`🏕️ 已返回安全室【${room.name}】（不增加警戒度），可進行短休或開啟補給商店。`);
    return;
  }

  if (!room.cleared && ['combat', 'elite', 'event', 'boss'].includes(room.type)) {
    triggerRoomInteraction(room);
  }
}

export function openPartyLevelUpFromMap() {
  if (battleState.active) return;
  const nextLevel = getNextUnlockableLevel();
  if (!nextLevel) {
    showToast('目前經驗值尚未達到升級門檻。');
    return;
  }
  openLevelUpModal(
    nextLevel,
    levelSummary => {
      campaignState.level = nextLevel;
      renderCampaignMap();
      showToast(`🌟 全隊升至 Lv.${nextLevel}！${levelSummary.join('；')}`);
    },
    { isActTransition: false }
  );
}

export function renderCampaignMap() {
  renderMapHeader();
  renderDungeonMap();
  renderCurrentRoomPanel();
  renderPartyCards();
  saveCampaignToStorage();
}

function renderCampaignInventory() {
  const content = document.getElementById('campaign-inventory-content');
  if (!content) return;
  const consumableCount = Object.values(campaignState.consumables).reduce((sum, count) => sum + count, 0);
  const partyHtml = campaignState.party.map(member => {
    const equipment = normalizeEquipmentSlots(member.equipment);
    const wearsBaseArmor = Boolean(member.armorId && member.armorId !== 'none');
    const bonuses = getEquipmentBonuses(equipment, { wearsArmor: wearsBaseArmor, hasShield: Boolean(member.hasShield) });
    const attunedCount = countAttunedItems(equipment);
    const potionButtons = ['potion_heal', 'potion_greater', 'potion_superior']
      .filter(itemId => CONSUMABLES[itemId] && (itemId !== 'potion_superior' || (campaignState.consumables[itemId] || 0) > 0))
      .map(itemId => {
        const item = CONSUMABLES[itemId];
        const stock = campaignState.consumables[itemId] || 0;
        return `
          <button type="button" data-use-potion="${itemId}" data-use-potion-hero="${escapeHtml(member.id)}"
            class="rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-2 py-1.5 text-[10px] font-bold text-emerald-200 hover:bg-emerald-900/50 disabled:opacity-40"
            ${stock <= 0 || member.hp >= getEffectiveMaxHp(member) ? 'disabled' : ''}>
            使用${escapeHtml(item.name)} ×${stock}
          </button>
        `;
      }).join('');
    const itemSlots = EQUIPMENT_SLOTS.map(slot => {
      const currentItem = equipment[slot.key];
      const options = campaignState.bagItems
        .filter(item => canItemFitInSlot(item, slot.key))
        .map(item => {
          const chargeStr = typeof item.maxCharges === 'number' ? ` [${item.charges ?? item.maxCharges}/${item.maxCharges}]` : '';
          const attuneStr = item.attunement ? ' · 同調' : '';
          return `<option value="${escapeHtml(item.uid)}">${escapeHtml(item.name)}${chargeStr}${attuneStr} · ${rarityLabel(item.rarity)}</option>`;
        })
        .join('');
      const currentChargeStr = currentItem && typeof currentItem.maxCharges === 'number'
        ? ` [${currentItem.charges ?? currentItem.maxCharges}/${currentItem.maxCharges}]`
        : '';
      return `
        <label class="block text-[10px] font-bold text-slate-400">
          <i class="fa-solid ${slot.icon} text-amber-300/80 mr-1"></i>${slot.label}
          <select data-equip-hero="${escapeHtml(member.id)}" data-equip-slot="${slot.key}" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 text-xs text-white">
            <option value="">卸下</option>
            ${currentItem ? `<option value="${escapeHtml(currentItem.uid)}" selected>${escapeHtml(currentItem.name)}${currentChargeStr} · 已裝備</option>` : ''}
            ${options}
          </select>
        </label>
      `;
    }).join('');
    const previewAc = bonuses.elvenChain
      ? Math.max(member.ac, 14 + Math.min(2, member.stats?.dex || 0)) + bonuses.acBonus
      : member.ac + bonuses.acBonus;
    const previewMove = Math.max(member.move, bonuses.minMoveSpeed || 0) + bonuses.moveBonus;
    return `
      <article class="rounded-xl border border-slate-700 bg-slate-950/70 p-3">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div class="flex items-center gap-2">
            <span class="font-bold text-white text-sm">${escapeHtml(member.name)}</span>
            <span class="px-1.5 py-0.5 rounded border text-[10px] font-bold ${attunedCount >= 3 ? 'border-amber-400 bg-amber-950/50 text-amber-200' : 'border-indigo-400/40 bg-indigo-950/40 text-indigo-200'}">同調 ${attunedCount}/3</span>
          </div>
          <div class="text-[10px] text-emerald-200">AC ${previewAc} · 命中 +${bonuses.atkBonus} · 豁免 +${bonuses.saveBonus} · 移動 ${previewMove} · 法術攻/DC +${bonuses.spellAtkBonus}/+${bonuses.spellDcBonus}</div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">${itemSlots}</div>
        <div class="mt-2 flex flex-wrap gap-2" aria-label="${escapeHtml(member.name)}治療藥水">${potionButtons}</div>
      </article>
    `;
  }).join('');
  const bagHtml = campaignState.bagItems.length
    ? campaignState.bagItems.map(item => `
      <div class="rounded-lg border border-indigo-400/25 bg-slate-950/70 p-2">
        <div class="text-xs font-bold text-white">${escapeHtml(item.name)} <span class="text-[10px] text-amber-200">${rarityLabel(item.rarity)}</span></div>
        <div class="text-[10px] text-indigo-200 mt-1">${escapeHtml(formatItemBonuses(item))}</div>
        <div class="text-[10px] text-slate-500 mt-1">${escapeHtml(item.description)}</div>
      </div>
    `).join('')
    : '<p class="text-xs text-slate-500">背包目前沒有未裝備的魔法物品。</p>';
  const consumableHtml = Object.values(CONSUMABLES)
    .filter(item => (campaignState.consumables[item.id] || 0) > 0 || item.id === 'potion_heal')
    .map(item => `
    <span class="rounded-lg border border-emerald-400/25 bg-slate-950/70 px-2 py-1 text-[10px] text-emerald-100">
      ${escapeHtml(item.name)} × ${campaignState.consumables[item.id] || 0}
    </span>
  `).join('');
  content.innerHTML = `
    <div class="flex flex-wrap gap-2 text-[10px] text-slate-300">
      <span class="rounded-lg bg-slate-900 px-2 py-1">裝備 ${campaignState.bagItems.length} 件</span>
      <span class="rounded-lg bg-slate-900 px-2 py-1">消耗品 ${consumableCount} 個</span>
      ${consumableHtml}
    </div>
    <p class="rounded-lg border border-emerald-500/20 bg-emerald-950/20 px-3 py-2 text-[10px] text-emerald-100">
      治療藥水可在戰鬥「隨身道具與通用動作」區以附贈動作飲用；也可在地城背包中選擇隊員直接使用。
    </p>
    <section class="space-y-2"><h3 class="text-xs font-black text-indigo-200">隊員裝備與即時屬性預覽</h3>${partyHtml}</section>
    <section class="space-y-2"><h3 class="text-xs font-black text-amber-200">未裝備背包物品</h3><div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${bagHtml}</div></section>
  `;
  content.querySelectorAll('[data-equip-hero]').forEach(select => {
    select.addEventListener('change', () => {
      try {
        equipCampaignItem(select.dataset.equipHero, select.dataset.equipSlot, select.value);
        playSfx('click');
        renderCampaignMap();
        renderCampaignInventory();
      } catch (error) {
        showToast(`無法更換裝備：${error.message}`);
      }
    });
  });
  content.querySelectorAll('[data-use-potion]').forEach(button => {
    button.addEventListener('click', () => useCampaignPotionOnMap(
      button.dataset.usePotionHero,
      button.dataset.usePotion
    ));
  });
}

function useCampaignPotionOnMap(heroId, itemId) {
  const member = campaignState.party.find(candidate => candidate.id === heroId);
  const item = CONSUMABLES[itemId];
  if (battleState.active || !member || !item || item.effectType !== 'heal') {
    showToast('目前無法使用這瓶治療藥水。');
    return;
  }
  if ((campaignState.consumables[itemId] || 0) <= 0) {
    showToast('背包中沒有這種治療藥水。');
    return;
  }
  const effectiveMaxHp = getEffectiveMaxHp(member);
  if (member.hp >= effectiveMaxHp) {
    showToast(`${member.name} 的生命值已全滿。`);
    return;
  }
  const restored = rollDiceSet(item.diceCount, item.diceSides).total + item.healBonus;
  const actualRestored = Math.min(restored, effectiveMaxHp - member.hp);
  member.hp += actualRestored;
  campaignState.consumables[itemId] -= 1;
  playSfx('heal');
  renderCampaignMap();
  renderCampaignInventory();
  showToast(`${member.name} 使用《${item.name}》，恢復 ${actualRestored} HP。`);
}

export function openCampaignInventory() {
  renderCampaignInventory();
  openCampaignInventoryModal();
}

export function closeCampaignInventory() {
  closeCampaignInventoryModal();
}

export function openCampaignBlackMarket() {
  if (battleState.active) {
    showToast('戰鬥中無法開啟黑市商人！');
    return;
  }
  openShopForNode(`act-black-market-${campaignState.act}`, campaignState.act, () => renderCampaignMap());
}

export function useCampaignShortRest() {
  if (battleState.active) {
    showToast('戰鬥中無法進入安全室短休！');
    return;
  }
  const current = getCurrentCampaignRoom();
  if (current?.type === 'safe') {
    openCampShortRestModal(() => renderCampaignMap());
    return;
  }
  const safeRoom = getExploredSafeRoom();
  if (!safeRoom) {
    showToast('🏕️ 尚未發現「安全室／營地」！請先探索地城找到安全室後即可隨時回頭短休。');
    return;
  }
  // 自由回頭至已探索的安全室（不增警戒），並直接開啟短休整備彈窗
  campaignState.currentRoomId = safeRoom.id;
  campaignState.currentNodeId = safeRoom.id;
  renderCampaignMap();
  openCampShortRestModal(() => renderCampaignMap());
}

export function leaveCampaignShop() {
  closeShopAndReset();
  renderCampaignMap();
}

function getRunEquipment() {
  const equipped = campaignState.party.flatMap(member =>
    Object.values(member.equipment || {}).filter(Boolean)
  );
  const seen = new Set();
  return [...campaignState.bagItems, ...equipped].filter(item => {
    if (seen.has(item.uid)) return false;
    seen.add(item.uid);
    return true;
  });
}

function showFinalVaultSelection() {
  const allItems = getRunEquipment();
  let availableSlots = 0;
  try {
    availableSlots = Math.max(0, 12 - loadVaultItems().length);
  } catch (error) {
    showToast(`無法讀取傳承寶庫：${error.message}`);
  }
  renderFinalVaultChoices(allItems, Math.min(2, availableSlots), selectedUids => {
    const selectedItems = allItems.filter(item => selectedUids.includes(item.uid));
    try {
      if (selectedItems.length) saveItemsToVault(selectedItems);
    } catch (error) {
      showToast(`無法保存傳承裝備：${error.message}`);
      return;
    }
    if (campaignState.pendingReward) campaignState.pendingReward.vaultProcessed = true;
    claimCampaignReward();
  });
}

export function claimCampaignLoot(uid) {
  const reward = campaignState.pendingReward;
  const item = reward?.lootOptions?.find(candidate => candidate.uid === uid);
  if (!reward || !item || reward.selectedLootUid) {
    showToast('這件戰利品無法領取，請重新選擇。');
    return;
  }
  addItemToBag(item);
  reward.selectedLootUid = item.uid;
  const room = findDungeonRoom(reward.nodeId);
  const isFinalBoss = room?.type === 'boss' && campaignState.act === 3;
  if (isFinalBoss) {
    document.getElementById('result-title').textContent = '榮耀大通關！';
    document.getElementById('result-desc').textContent =
      `已將《${item.name}》收入背包。從本局所有裝備中選擇最多 2 件存入公會傳承寶庫。`;
    document.getElementById('result-primary-button').classList.add('hidden');
    document.getElementById('result-secondary-button').classList.add('hidden');
    showFinalVaultSelection();
    return;
  }
  claimCampaignReward();
}

export function claimCampaignReward() {
  const reward = campaignState.pendingReward;
  if (!reward) {
    showToast('目前沒有待領取的戰鬥獎勵。');
    return;
  }
  const room = findDungeonRoom(reward.nodeId) || getCurrentCampaignRoom();
  const completedFinalAct = room?.type === 'boss' && campaignState.act === 3;
  if (reward.lootOptions?.length && !reward.selectedLootUid) {
    showToast('請先從戰利品寶箱選擇 1 件裝備。');
    return;
  }
  if (room?.type === 'boss' && campaignState.act === 3 && !reward.vaultProcessed) {
    showToast('請先確認公會傳承寶庫選擇。');
    return;
  }

  syncPartyFromBattle(battleState.units, reward.gold);
  const xpResult = awardPartyXp(reward.xp || 0);

  if (room) {
    room.cleared = true;
    room.explored = true;
    if (!campaignState.completedNodeIds.includes(room.id)) {
      campaignState.completedNodeIds.push(room.id);
    }
  }
  campaignState.pendingReward = null;

  if (room?.type === 'boss' && campaignState.act < 3) {
    const prevAct = campaignState.act;
    const unlockable = getNextUnlockableLevel();
    document.getElementById('result-modal').classList.add('hidden');
    document.getElementById('screen-battle').classList.add('hidden');
    document.getElementById('screen-map').classList.remove('hidden');
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }

    if (unlockable) {
      renderCampaignMap();
      openLevelUpModal(
        unlockable,
        levelSummary => {
          campaignState.level = unlockable;
          resetShopState();
          beginNextAct();
          renderCampaignMap();
          showToast(`🏆 第 ${prevAct} 幕通關！全隊升至 Lv.${unlockable}，完成幕間長休（警戒度歸零）並踏入第 ${campaignState.act} 幕！${levelSummary.join('；')}`);
        },
        { isActTransition: true, nextActNumber: prevAct + 1 }
      );
      return;
    }

    resetShopState();
    beginNextAct();
    renderCampaignMap();
    showToast(`🏆 第 ${prevAct} 幕通關（+${xpResult.gained} XP）！全隊完成幕間長休（HP 與法術位全滿、警戒度歸零），踏入第 ${campaignState.act} 幕！`);
    return;
  }

  if (room?.type === 'boss') {
    campaignState.isComplete = true;
  }
  if (completedFinalAct) {
    endCampaign('🏆 恭喜完成三幕暗影地牢遠征！已返回首頁，可開始新一輪冒險。');
    return;
  }

  document.getElementById('result-modal').classList.add('hidden');
  document.getElementById('screen-battle').classList.add('hidden');
  document.getElementById('screen-map').classList.remove('hidden');
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }
  renderCampaignMap();

  if (xpResult.justUnlockedLevel) {
    showToast(`⬆️ 戰鬥勝利（+${reward.gold} G、+${xpResult.gained} XP）！小隊經驗已達標，可點擊頂部按鈕升級至 Lv.${xpResult.justUnlockedLevel}！`);
  } else {
    showToast(`⚔️ 房間已清空！獲得 ${reward.gold} G 與 +${xpResult.gained} XP。`);
  }
}

export function returnToCampaignMap() {
  cancelPendingRollResolution(false);
  battleState.sessionId = (battleState.sessionId || 0) + 1;
  if (battleState.units.length) syncPartyFromBattle(battleState.units, 0);
  campaignState.pendingReward = null;
  battleState.active = false;
  battleState.isAnimating = false;
  document.getElementById('result-modal').classList.add('hidden');
  document.getElementById('screen-battle').classList.add('hidden');
  document.getElementById('screen-map').classList.remove('hidden');
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }
  renderCampaignMap();
  showToast('隊伍狀態已保存；可自由回頭前往安全室短休，或重新挑戰此房間。');
}

function showPreparationScreen() {
  cancelPendingRollResolution(false);
  closeDungeonEventModal();
  battleState.sessionId = (battleState.sessionId || 0) + 1;
  battleState.active = false;
  battleState.isAnimating = false;
  battleState.multiSelectState = null;
  document.getElementById('result-modal').classList.add('hidden');
  document.getElementById('screen-title')?.classList.add('hidden');
  document.getElementById('screen-battle').classList.add('hidden');
  document.getElementById('screen-map').classList.add('hidden');
  document.getElementById('screen-prep').classList.remove('hidden');
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }
}

export function endCampaign(message = '遠征已結束。') {
  clearSavedCampaign();
  showPreparationScreen();
  campaignState.isCampaignMode = false;
  campaignState.act = 1;
  campaignState.level = 3;
  campaignState.xp = 0;
  campaignState.alertness = 0;
  campaignState.exploreAlertCounter = 0;
  campaignState.partySize = 4;
  campaignState.gold = STARTING_EXPEDITION_GOLD;
  campaignState.dungeonRooms = [];
  campaignState.currentRoomId = null;
  campaignState.bossRoomId = null;
  campaignState.actBoss = null;
  campaignState.mapLayers = [];
  campaignState.currentNodeId = null;
  campaignState.completedNodeIds = [];
  campaignState.usedEventIds = [];
  campaignState.usedPreCombatIds = [];
  campaignState.pendingBattleModifiers = null;
  campaignState.party = [];
  campaignState.bagItems = [];
  campaignState.consumables = createInitialConsumables();
  campaignState.pendingReward = null;
  campaignState.isComplete = false;
  prepState.partySize = 4;
  prepState.heroSlots = Array(4).fill('');
  prepState.activeHeroIds = [];
  prepState.selectedSkills = {};
  prepState.selectedLegacyUid = null;
  resetShopState();
  if (typeof window.renderPrepCards !== 'function') {
    throw new Error('戰前整備畫面尚未初始化。');
  }
  window.renderPrepCards();
  showToast(message);
}

export function initializeCampaignMapUI() {
  document.getElementById('btn-campaign-shop')?.addEventListener('click', openCampaignBlackMarket);
  document.getElementById('btn-campaign-short-rest')?.addEventListener('click', useCampaignShortRest);
  document.getElementById('btn-campaign-level-up')?.addEventListener('click', openPartyLevelUpFromMap);
}
