import { startBattle } from '../core/combat.js';
import { advancePartyLevel, getLevelUpSummary } from '../core/levelUp.js';
import { getEffectiveMaxHp, getEffectiveSpeed, getUnitConditions } from '../core/conditions.js';
import { getWizardThirdLevelSpellChoices } from '../data/classRules.js';
import {
  addItemToBag,
  beginNextAct,
  campaignState,
  equipCampaignItem,
  executeShortRest,
  syncPartyFromBattle
} from '../core/campaignState.js';
import { battleState, prepState } from '../core/state.js';
import { rollDiceSet } from '../core/dice.js';
import {
  CONSUMABLES,
  createItemInstance,
  formatItemBonuses,
  getEquipmentBonuses,
  rollLootPool
} from '../data/items.js';
import { loadVaultItems, saveItemsToVault } from '../core/legacyVault.js';
import {
  closeCampaignInventoryModal,
  closeCampaignShopModal,
  openCampaignInventoryModal,
  openCampaignShopModal,
  renderFinalVaultChoices,
  renderLootChoices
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
let activeShopNodeId = null;
let activeShopOffers = null;

const EQUIPMENT_SLOTS = [
  { key: 'weapon', label: '武器', icon: 'fa-sword' },
  { key: 'armor', label: '護甲', icon: 'fa-shield-halved' },
  { key: 'relic', label: '奇物飾品', icon: 'fa-gem' }
];

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function rarityLabel(rarity) {
  return { common: '普通', rare: '稀有', legendary: '傳說' }[rarity] || rarity;
}

function pickRandomItems(items, count) {
  const pool = [...items];
  const selected = [];
  while (selected.length < count && pool.length) {
    selected.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  }
  return selected;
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
    const equipment = Object.values(member.equipment || {}).filter(Boolean);
    const equipmentNames = equipment.map(item => escapeHtml(item.name)).join(' · ');
    const equipmentBonuses = getEquipmentBonuses(member.equipment);
    const conditions = getUnitConditions(member);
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
          <span class="text-[11px] font-bold text-slate-200">${member.hp}/${effectiveMaxHp}</span>
        </div>
        <div class="h-1.5 rounded-full bg-slate-800 overflow-hidden mt-2">
          <div class="${hpColor} h-full transition-all" style="width:${hpPercent}%"></div>
        </div>
        <div class="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-[10px] text-slate-400">
          ${slots ? `<span><i class="fa-solid fa-wand-sparkles text-indigo-300 mr-1"></i>${slots}</span>` : ''}
          ${resource ? `<span><i class="fa-solid fa-gem text-amber-300 mr-1"></i>${resource}</span>` : ''}
          ${conditions.map(condition => `<span class="${condition.color}"><i class="fa-solid ${condition.icon} mr-1"></i>${condition.name}${condition.level ? ` ${condition.level} 級` : ''}</span>`).join('')}
          ${equipment.length ? `<span class="w-full text-amber-200">${equipmentNames}</span>` : ''}
          ${equipment.length ? `<span>AC ${member.ac + equipmentBonuses.acBonus} · 移動 ${getEffectiveSpeed({ ...member, move: member.move + equipmentBonuses.moveBonus })}</span>` : ''}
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
    `隊伍 Lv.${campaignState.level} · ${campaignState.partySize} 人編制；資源跨場保留，全程共 3 次短休（幕間長休不補回）。`;
  document.getElementById('campaign-gold').textContent = campaignState.gold;
  document.getElementById('campaign-short-rests').textContent = campaignState.shortRests;
  document.getElementById('campaign-short-rest-cap').textContent = campaignState.maxShortRests;
  document.getElementById('btn-campaign-short-rest').disabled = campaignState.shortRests <= 0;
  document.getElementById('btn-campaign-short-rest').classList.toggle('opacity-50', campaignState.shortRests <= 0);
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
    if (activeShopNodeId !== node.id) {
      activeShopNodeId = node.id;
      activeShopOffers = {
        equipment: rollLootPool(campaignState.act, 'rare', 3),
        consumables: pickRandomItems(Object.values(CONSUMABLES), 2),
        sold: new Set()
      };
    }
    renderShopContent();
    openCampaignShopModal();
  }
}

function renderShopContent() {
  document.getElementById('shop-gold').textContent = campaignState.gold;
  const content = document.getElementById('campaign-shop-content');
  if (!activeShopOffers) return;
  const equipmentHtml = activeShopOffers.equipment.map(item => {
    const sold = activeShopOffers.sold.has(item.id);
    return `
      <article class="rounded-xl border border-amber-400/30 bg-slate-950/80 p-3">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="text-sm font-bold text-white"><i class="fa-solid ${escapeHtml(item.icon)} text-amber-300 mr-1"></i>${escapeHtml(item.name)}</div>
            <p class="text-[10px] text-slate-400 mt-1">${escapeHtml(item.description)}</p>
            <p class="text-[10px] text-indigo-200 mt-1">${escapeHtml(formatItemBonuses(item))}</p>
            <span class="text-[9px] text-amber-200">${rarityLabel(item.rarity)} · ${item.type === 'weapon' ? '武器' : item.type === 'armor' ? '護甲' : '奇物飾品'}</span>
          </div>
          <button type="button" data-buy-equipment="${escapeHtml(item.id)}" class="shrink-0 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 px-3 py-2 text-xs font-black text-slate-950" ${sold || campaignState.gold < item.price ? 'disabled' : ''}>${sold ? '已售出' : `${item.price} G`}</button>
        </div>
      </article>
    `;
  }).join('');
  const consumablesHtml = activeShopOffers.consumables.map(item => {
    const sold = activeShopOffers.sold.has(`consumable:${item.id}`);
    return `
      <article class="rounded-xl border border-emerald-400/30 bg-slate-950/80 p-3 flex items-start justify-between gap-2">
        <div class="min-w-0">
          <div class="text-sm font-bold text-white"><i class="fa-solid ${escapeHtml(item.icon)} text-emerald-300 mr-1"></i>${escapeHtml(item.name)}</div>
          <p class="text-[10px] text-slate-400 mt-1">${escapeHtml(item.description)}</p>
          <span class="text-[10px] text-emerald-200">消耗品</span>
        </div>
        <button type="button" data-buy-consumable="${escapeHtml(item.id)}" class="shrink-0 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 px-3 py-2 text-xs font-black text-white" ${sold || campaignState.gold < item.price ? 'disabled' : ''}>${sold ? '已售出' : `${item.price} G`}</button>
      </article>
    `;
  }).join('');
  content.innerHTML = `
    <p class="text-[11px] text-slate-400">本次黑市提供 3 件裝備及 2 種消耗品；每件商品限購 1 次。</p>
    <h3 class="text-xs font-black text-amber-200 pt-1">魔法裝備</h3>
    ${equipmentHtml}
    <h3 class="text-xs font-black text-emerald-200 pt-1">戰鬥消耗品</h3>
    ${consumablesHtml}
  `;
  content.querySelectorAll('[data-buy-equipment]').forEach(button => {
    button.addEventListener('click', () => purchaseShopEquipment(button.dataset.buyEquipment));
  });
  content.querySelectorAll('[data-buy-consumable]').forEach(button => {
    button.addEventListener('click', () => purchaseShopConsumable(button.dataset.buyConsumable));
  });
}

function purchaseShopEquipment(itemId) {
  const item = activeShopOffers?.equipment.find(candidate => candidate.id === itemId);
  if (!item || activeShopOffers.sold.has(itemId)) return;
  if (campaignState.gold < item.price) return showToast('金幣不足，無法購買此裝備。');
  campaignState.gold -= item.price;
  addItemToBag(createItemInstance(item, 'shop'));
  activeShopOffers.sold.add(itemId);
  playSfx('heal');
  showToast(`已購買《${item.name}》，裝備已存入背包。`);
  renderCampaignMap();
  renderShopContent();
}

function purchaseShopConsumable(itemId) {
  const item = activeShopOffers?.consumables.find(candidate => candidate.id === itemId);
  const offerId = `consumable:${itemId}`;
  if (!item || activeShopOffers.sold.has(offerId)) return;
  if (campaignState.gold < item.price) return showToast('金幣不足，無法購買此消耗品。');
  campaignState.gold -= item.price;
  campaignState.consumables[itemId] = (campaignState.consumables[itemId] || 0) + 1;
  activeShopOffers.sold.add(offerId);
  playSfx('heal');
  showToast(`已購買《${item.name}》，已存入消耗品背包。`);
  renderCampaignMap();
  renderShopContent();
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
    const equipment = member.equipment || { weapon: null, armor: null, relic: null };
    const bonuses = getEquipmentBonuses(equipment);
    const potionButtons = ['potion_heal', 'potion_greater'].map(itemId => {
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
        .filter(item => item.type === slot.key)
        .map(item => `<option value="${escapeHtml(item.uid)}">${escapeHtml(item.name)} · ${rarityLabel(item.rarity)}</option>`)
        .join('');
      return `
        <label class="block text-[10px] font-bold text-slate-400">
          ${slot.label}
          <select data-equip-hero="${escapeHtml(member.id)}" data-equip-slot="${slot.key}" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 text-xs text-white">
            <option value="">卸下</option>
            ${currentItem ? `<option value="${escapeHtml(currentItem.uid)}" selected>${escapeHtml(currentItem.name)} · 已裝備</option>` : ''}
            ${options}
          </select>
        </label>
      `;
    }).join('');
    return `
      <article class="rounded-xl border border-slate-700 bg-slate-950/70 p-3">
        <div class="flex items-center justify-between gap-2 mb-2">
          <div class="font-bold text-white text-sm">${escapeHtml(member.name)}</div>
          <div class="text-[10px] text-emerald-200">AC ${member.ac + bonuses.acBonus} · 命中 +${bonuses.atkBonus} · 移動 ${member.move + bonuses.moveBonus} · 法術 DC +${bonuses.spellDcBonus}</div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">${itemSlots}</div>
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
  const consumableHtml = Object.values(CONSUMABLES).map(item => `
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
      治療藥水可在戰鬥右側「戰鬥消耗品」區以附贈動作飲用；也可在路線圖背包中選擇隊員直接使用。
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
  if (battleState.active || !member || !item || !['potion_heal', 'potion_greater'].includes(itemId)) {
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
  if (!executeShortRest()) {
    showToast('本次遠征已用完短休次數。');
    return;
  }
  playSfx('heal');
  showToast('短休完成：存活隊友恢復 40% 最大 HP，職業資源已補滿。');
  renderCampaignMap();
}

export function leaveCampaignShop() {
  const node = findNode(campaignState.currentNodeId);
  closeCampaignShopModal();
  if (node?.type === 'shop') markNodeComplete(node);
  activeShopNodeId = null;
  activeShopOffers = null;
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
  const wizardSpellChoices = {};
  if (nextLevel === 5) {
    const spellOptions = getWizardThirdLevelSpellChoices();
    for (const [index, member] of campaignState.party.entries()) {
      if ((member.classId || member.id) !== 'wizard' || (member.level || 3) >= 5) continue;
      const optionText = spellOptions.map((spell, optionIndex) =>
        `${optionIndex + 1}. ${spell.name}`
      ).join('\n');
      while (true) {
        const answer = window.prompt(
          `法師【${member.name}】升至 Lv.5，請選擇兩個不同的三環法術，輸入編號並以逗號分隔：\n${optionText}`,
          '1, 2'
        );
        if (answer === null) return;
        const selectedIndices = answer.split(/[,\s，、]+/).filter(Boolean).map(Number);
        if (selectedIndices.length === 2 &&
          selectedIndices.every(value => Number.isInteger(value) && value >= 1 && value <= spellOptions.length) &&
          new Set(selectedIndices).size === 2) {
          wizardSpellChoices[index] = selectedIndices.map(value => spellOptions[value - 1].id);
          break;
        }
        showToast('請輸入兩個不同的有效法術編號，例如：1, 2。');
      }
    }
  }
  syncPartyFromBattle(battleState.units, reward.gold);
  if (node) markNodeComplete(node);
  campaignState.pendingReward = null;
  if (node?.type === 'boss') {
    if (campaignState.act < 3) {
      const levelSummary = getLevelUpSummary(campaignState.party, nextLevel, wizardSpellChoices);
      advancePartyLevel(campaignState.party, nextLevel, wizardSpellChoices);
      campaignState.level = nextLevel;
      beginNextAct();
      showToast(`第 ${campaignState.act - 1} 幕完成！全隊升至 Lv.${nextLevel}，完成長休並進入第 ${campaignState.act} 幕。${levelSummary.join('；')}`);
    } else {
      campaignState.isComplete = true;
    }
  }
  if (completedFinalAct) {
    endCampaign('🏆 恭喜完成三幕遠征！已返回首頁，可開始新一輪冒險。');
    return;
  }
  document.getElementById('result-modal').classList.add('hidden');
  document.getElementById('screen-battle').classList.add('hidden');
  document.getElementById('screen-map').classList.remove('hidden');
  renderCampaignMap();
}

export function returnToCampaignMap() {
  if (battleState.units.length) syncPartyFromBattle(battleState.units, 0);
  campaignState.pendingReward = null;
  battleState.active = false;
  battleState.isAnimating = false;
  document.getElementById('result-modal').classList.add('hidden');
  document.getElementById('screen-battle').classList.add('hidden');
  document.getElementById('screen-map').classList.remove('hidden');
  renderCampaignMap();
  showToast('隊伍狀態已保存；可重新挑戰此節點或前往短休。');
}

function showPreparationScreen() {
  battleState.active = false;
  battleState.isAnimating = false;
  battleState.multiSelectState = null;
  document.getElementById('result-modal').classList.add('hidden');
  document.getElementById('screen-battle').classList.add('hidden');
  document.getElementById('screen-map').classList.add('hidden');
  document.getElementById('screen-prep').classList.remove('hidden');
}

export function endCampaign(message = '遠征已結束。') {
  showPreparationScreen();
  campaignState.isCampaignMode = false;
  campaignState.act = 1;
  campaignState.level = 3;
  campaignState.partySize = 4;
  campaignState.gold = 50;
  campaignState.shortRests = campaignState.maxShortRests;
  campaignState.mapLayers = [];
  campaignState.currentNodeId = null;
  campaignState.completedNodeIds = [];
  campaignState.party = [];
  campaignState.bagItems = [];
  campaignState.consumables = { potion_heal: 2, potion_greater: 0, scroll_fireball: 0 };
  campaignState.pendingReward = null;
  campaignState.isComplete = false;
  prepState.partySize = 4;
  prepState.heroSlots = Array(4).fill('');
  prepState.activeHeroIds = [];
  prepState.selectedSkills = {};
  prepState.selectedLegacyUid = null;
  activeShopNodeId = null;
  activeShopOffers = null;
  if (typeof window.renderPrepCards !== 'function') {
    throw new Error('戰前整備畫面尚未初始化。');
  }
  window.renderPrepCards();
  showToast(message);
}

export function initializeCampaignMapUI() {
  document.getElementById('btn-campaign-short-rest')?.addEventListener('click', useCampaignShortRest);
}
