import { cancelPendingRollResolution, startBattle } from '../core/combat.js';
import { getEffectiveMaxHp, getEffectiveSpeed, getUnitConditions } from '../core/conditions.js';
import {
  STARTING_EXPEDITION_GOLD,
  addItemToBag,
  beginNextAct,
  campaignState,
  createInitialConsumables,
  ensureMemberHitDice,
  equipCampaignItem,
  syncPartyFromBattle
} from '../core/campaignState.js';
import { openCampShortRestModal } from './campModal.js';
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

const NODE_PRESENTATION = {
  combat: { label: '普通戰鬥', icon: 'fa-skull', color: 'border-rose-400/60 text-rose-200' },
  elite: { label: '精英戰', icon: 'fa-crown', color: 'border-fuchsia-400/60 text-fuchsia-200' },
  shop: { label: '黑市商人', icon: 'fa-store', color: 'border-emerald-400/60 text-emerald-200' },
  boss: { label: '幕末首領', icon: 'fa-dragon', color: 'border-red-400/70 text-red-200' }
};

const ACT_TITLES = {
  1: '暗影地牢外圍',
  2: '腐化地穴',
  3: '龍炎祭壇'
};

const LAYER_X = [100, 360, 620, 880];
const MAP_WIDTH = 980;
const MAP_HEIGHT = 420;

const EQUIPMENT_SLOTS = [
  { key: 'mainHand', label: '主手武器', icon: 'fa-sword' },
  { key: 'offHand', label: '副手／盾牌', icon: 'fa-shield' },
  { key: 'armor', label: '護甲', icon: 'fa-shield-halved' },
  { key: 'accessory1', label: '飾品 1', icon: 'fa-ring' },
  { key: 'accessory2', label: '飾品 2', icon: 'fa-gem' }
];

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function rarityLabel(rarity) {
  return getRarityLabel(rarity);
}

function findNode(nodeId) {
  return campaignState.mapLayers.flat().find(node => node.id === nodeId) || null;
}

function getAvailableNodeIds() {
  if (!campaignState.currentNodeId) {
    return campaignState.mapLayers[0]?.map(node => node.id) || [];
  }
  if (!campaignState.completedNodeIds.includes(campaignState.currentNodeId)) {
    return [campaignState.currentNodeId];
  }
  return findNode(campaignState.currentNodeId)?.nextNodeIds || [];
}

function getNodeY(index, count) {
  if (count === 1) return MAP_HEIGHT / 2;
  const top = count === 2 ? 145 : 95;
  const gap = count === 2 ? 130 : 115;
  return top + index * gap;
}

function getNodePosition(node) {
  const layer = campaignState.mapLayers[node.layer];
  return { x: LAYER_X[node.layer], y: getNodeY(layer.indexOf(node), layer.length) };
}

function renderPartyCards() {
  const container = document.getElementById('campaign-party');
  container.className = `grid grid-cols-1 sm:grid-cols-2 ${campaignState.partySize === 6 ? 'xl:grid-cols-3' : 'xl:grid-cols-4'} gap-3`;
  container.innerHTML = campaignState.party.map(member => {
    const effectiveMaxHp = getEffectiveMaxHp(member);
    const hpPercent = Math.max(0, Math.min(100, Math.round(member.hp / effectiveMaxHp * 100)));
    const hpColor = hpPercent <= 25 ? 'bg-rose-400' : hpPercent <= 55 ? 'bg-amber-400' : 'bg-emerald-400';
    const slots = member.spellSlots
      ? Object.entries(member.spellSlots)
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
      member.campFamiliarId ? `<span class="text-purple-300">🦉魔寵待命</span>` : ''
    ].filter(Boolean).join(' ');
    return `
      <article class="rounded-xl border border-slate-700 bg-slate-950/80 p-3">
        <div class="flex items-center gap-2">
          <div class="w-9 h-9 rounded-lg bg-gradient-to-br ${member.tokenBg} border flex items-center justify-center text-white">
            <i class="fa-solid ${member.icon}"></i>
          </div>
          <div class="min-w-0 flex-1">
            <div class="truncate text-xs font-bold text-white">${member.name}</div>
            <div class="truncate text-[10px] text-slate-400">${member.className}</div>
          </div>
          <span class="text-[11px] font-bold text-slate-200">${member.hp}/${effectiveMaxHp}${member.tempHp ? `<span class="text-cyan-300">(+${member.tempHp})</span>` : ''}</span>
        </div>
        <div class="h-1.5 rounded-full bg-slate-800 overflow-hidden mt-2">
          <div class="${hpColor} h-full transition-all" style="width:${hpPercent}%"></div>
        </div>
        <div class="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-[10px] text-slate-400">
          <span class="text-orange-300 font-bold"><i class="fa-solid fa-dice-d20 mr-1"></i>生命骰 ${hitDice.current}/${hitDice.max} (d${hitDice.sides})</span>
          ${slots ? `<span><i class="fa-solid fa-wand-sparkles text-indigo-300 mr-1"></i>${slots}</span>` : ''}
          ${resource ? `<span><i class="fa-solid fa-gem text-amber-300 mr-1"></i>${resource}</span>` : ''}
          ${campBadges}
          ${conditions.map(condition => `<span class="${condition.color}"><i class="fa-solid ${condition.icon} mr-1"></i>${condition.name}${condition.level ? ` ${condition.level} 級` : ''}</span>`).join('')}
          ${equippedList.length ? `<span class="w-full text-amber-200">${equipmentNames}</span>` : ''}
          ${equippedList.length ? `<span>AC ${member.ac + equipmentBonuses.acBonus} · 移動 ${getEffectiveSpeed({ ...member, move: member.move + equipmentBonuses.moveBonus })}</span>` : ''}
        </div>
      </article>
    `;
  }).join('');
}

function renderMapNodes() {
  const map = document.getElementById('campaign-map-layers');
  const availableIds = new Set(getAvailableNodeIds());
  const completedIds = new Set(campaignState.completedNodeIds);
  const headings = ['入口', '第一層', '第二層', '首領之門'];
  const headingHtml = headings.map((heading, layer) => `
    <div class="absolute top-3 text-center text-[10px] font-bold uppercase tracking-wider text-slate-500"
      style="left:${LAYER_X[layer] / MAP_WIDTH * 100}%;transform:translateX(-50%)">${heading}</div>
  `).join('');
  const lines = campaignState.mapLayers.flat().flatMap(node => {
    const from = getNodePosition(node);
    return node.nextNodeIds.map(nextId => {
      const nextNode = findNode(nextId);
      if (!nextNode) return '';
      const to = getNodePosition(nextNode);
      const isClearedPath = completedIds.has(node.id);
      return `<line x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}" stroke="${isClearedPath ? '#fbbf24' : '#475569'}" stroke-width="${isClearedPath ? 3 : 2}" stroke-opacity="${isClearedPath ? 0.8 : 0.45}" />`;
    });
  }).join('');
  const nodes = campaignState.mapLayers.flat().map(node => {
    const position = getNodePosition(node);
    const presentation = NODE_PRESENTATION[node.type];
    const completed = completedIds.has(node.id);
    const available = availableIds.has(node.id);
    const locked = !completed && !available;
    const selected = campaignState.currentNodeId === node.id && !completed;
    const classes = [
      'absolute z-10 w-36 -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-slate-900 px-2.5 py-2 text-left shadow-lg transition',
      presentation.color,
      completed ? 'border-emerald-400/70 bg-emerald-950/75 text-emerald-200' : '',
      selected ? 'ring-2 ring-amber-300' : '',
      locked ? 'opacity-50 grayscale cursor-not-allowed' : 'hover:-translate-y-[55%] hover:brightness-125'
    ].filter(Boolean).join(' ');
    return `
      <button type="button" class="${classes}" data-node-id="${node.id}" title="${locked ? '尚未解鎖' : presentation.label}"
        style="left:${position.x / MAP_WIDTH * 100}%;top:${position.y / MAP_HEIGHT * 100}%"
        ${locked || completed ? 'disabled' : ''}>
        <span class="flex items-center gap-2">
          <i class="fa-solid ${completed ? 'fa-check' : presentation.icon} text-sm"></i>
          <span class="min-w-0">
            <span class="block text-[11px] font-black">${presentation.label}</span>
            <span class="block text-[9px] opacity-70">節點 ${node.layer + 1}-${campaignState.mapLayers[node.layer].indexOf(node) + 1}</span>
          </span>
        </span>
      </button>
    `;
  }).join('');

  map.innerHTML = `${headingHtml}<svg class="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 ${MAP_WIDTH} ${MAP_HEIGHT}" preserveAspectRatio="none">${lines}</svg>${nodes}`;
  map.querySelectorAll('[data-node-id]:not(:disabled)').forEach(button => {
    button.addEventListener('click', () => enterNode(button.dataset.nodeId));
  });
}

function renderMapHeader() {
  const title = document.getElementById('campaign-act-title');
  title.textContent = `第 ${campaignState.act} 幕：${ACT_TITLES[campaignState.act] || '暗影地牢'}`;
  document.getElementById('campaign-act-description').textContent =
    `隊伍 Lv.${campaignState.level} · ${campaignState.partySize} 人編制；資源跨場保留，隨時可進入營地消耗生命骰短休與整備施法（幕間長休回滿 HP、法術位並恢復一半生命骰）。`;
  document.getElementById('campaign-gold').textContent = campaignState.gold;
  const campBtn = document.getElementById('btn-campaign-short-rest');
  if (campBtn) {
    campBtn.disabled = false;
    campBtn.classList.remove('opacity-50');
  }
  document.getElementById('btn-campaign-inventory').textContent =
    `🎒 裝備與背包 (${campaignState.bagItems.length})`;

  document.getElementById('campaign-complete-banner').classList.toggle('hidden', !campaignState.isComplete);
}

function markNodeComplete(node) {
  campaignState.currentNodeId = node.id;
  if (!campaignState.completedNodeIds.includes(node.id)) {
    campaignState.completedNodeIds.push(node.id);
  }
}

function enterNode(nodeId) {
  const node = findNode(nodeId);
  if (!node || !getAvailableNodeIds().includes(node.id)) return;
  if (campaignState.completedNodeIds.includes(node.id)) return;

  campaignState.currentNodeId = node.id;
  playSfx('click');
  if (node.type === 'combat' || node.type === 'elite' || node.type === 'boss') {
    campaignState.pendingReward = null;
    prepState.difficulty = node.type === 'combat' ? 'normal' : node.type;
    startBattle();
    return;
  }

  if (node.type === 'shop') {
    openShopForNode(node.id, campaignState.act, () => renderCampaignMap());
  }
}

export function renderCampaignMap() {
  renderMapHeader();
  renderPartyCards();
  renderMapNodes();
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
      治療藥水可在戰鬥「隨身道具與通用動作」區以附贈動作飲用；也可在路線圖背包中選擇隊員直接使用。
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

export function useCampaignShortRest() {
  if (battleState.active) {
    showToast('戰鬥中無法進入營地短休！');
    return;
  }
  openCampShortRestModal(() => renderCampaignMap());
}

export function leaveCampaignShop() {
  const node = findNode(campaignState.currentNodeId);
  closeShopAndReset();
  if (node?.type === 'shop') markNodeComplete(node);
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
  const node = findNode(reward.nodeId);
  const isFinalBoss = node?.type === 'boss' && campaignState.act === 3;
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
  const node = findNode(reward.nodeId);
  const completedFinalAct = node?.type === 'boss' && campaignState.act === 3;
  if (reward.lootOptions?.length && !reward.selectedLootUid) {
    showToast('請先從戰利品寶箱選擇 1 件裝備。');
    return;
  }
  if (node?.type === 'boss' && campaignState.act === 3 && !reward.vaultProcessed) {
    showToast('請先確認公會傳承寶庫選擇。');
    return;
  }
  const nextLevel = node?.type === 'boss' && campaignState.act < 3
    ? campaignState.level + 1
    : null;
  syncPartyFromBattle(battleState.units, reward.gold);
  if (node) markNodeComplete(node);
  campaignState.pendingReward = null;

  if (node?.type === 'boss' && campaignState.act < 3 && nextLevel) {
    document.getElementById('result-modal').classList.add('hidden');
    document.getElementById('screen-battle').classList.add('hidden');
    document.getElementById('screen-map').classList.remove('hidden');
    renderCampaignMap();
    openLevelUpModal(nextLevel, levelSummary => {
      campaignState.level = nextLevel;
      beginNextAct();
      renderCampaignMap();
      showToast(`第 ${campaignState.act - 1} 幕通關！全隊升至 Lv.${nextLevel}，完成長休並踏入第 ${campaignState.act} 幕！${levelSummary.join('；')}`);
    });
    return;
  }

  if (node?.type === 'boss') {
    campaignState.isComplete = true;
  }
  if (completedFinalAct) {
    endCampaign('🏆 恭喜完成三幕遠征！已返回首頁，可開始新一輪冒險。');
    return;
  }
  document.getElementById('result-modal').classList.add('hidden');
  document.getElementById('screen-battle').classList.add('hidden');
  document.getElementById('screen-map').classList.remove('hidden');
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }
  renderCampaignMap();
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
  showToast('隊伍狀態已保存；可重新挑戰此節點或前往短休。');
}

function showPreparationScreen() {
  cancelPendingRollResolution(false);
  battleState.sessionId = (battleState.sessionId || 0) + 1;
  battleState.active = false;
  battleState.isAnimating = false;
  battleState.multiSelectState = null;
  document.getElementById('result-modal').classList.add('hidden');
  document.getElementById('screen-battle').classList.add('hidden');
  document.getElementById('screen-map').classList.add('hidden');
  document.getElementById('screen-prep').classList.remove('hidden');
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }
}

export function endCampaign(message = '遠征已結束。') {
  showPreparationScreen();
  campaignState.isCampaignMode = false;
  campaignState.act = 1;
  campaignState.level = 3;
  campaignState.partySize = 4;
  campaignState.gold = STARTING_EXPEDITION_GOLD;
  campaignState.mapLayers = [];
  campaignState.currentNodeId = null;
  campaignState.completedNodeIds = [];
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
  document.getElementById('btn-campaign-short-rest')?.addEventListener('click', useCampaignShortRest);
}
