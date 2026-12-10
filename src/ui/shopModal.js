/** 三幕黑市商人介面（固定 5 件魔法裝備 ＋ 3 款藥水或法術捲軸）。 */
import { addItemToBag, campaignState } from '../core/campaignState.js';
import {
  createMagicItemInstance,
  formatMagicItemBonuses,
  getRarityBadgeClass,
  getRarityLabel,
  rollShopInventory
} from '../data/magicItems.js';
import { playSfx } from './audio.js';
import { showToast } from './hudView.js';
import { closeCampaignShopModal, openCampaignShopModal } from './modals.js';

const ACT_SHOP_DESCRIPTIONS = {
  1: '第 1 幕黑市：主打普通與非普通魔法裝備（45G–120G）、治療藥水與 1 環法術捲軸。',
  2: '第 2 幕黑市：提高非普通與稀有裝備比例（95G–180G），新增守護戒指、屬性強化奇物、抗性藥水與 2 環捲軸。',
  3: '第 3 幕黑市：高機率進貨稀有與極稀有神裝（165G–280G），並供應超強治療／英雄氣概／加速藥水與 3 環捲軸！'
};

const shopInventoryByNode = new Map();
let activeShopNodeId = null;
let activeShopOffers = null;
let onShopUpdatedCallback = null;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
}

function getSlotTypeLabel(item) {
  if (item.slotType === 'offHand' || item.subType === 'shield' || item.type === 'shield') return '副手／盾牌欄';
  if (item.type === 'weapon') return '主手武器欄';
  if (item.type === 'armor') return '護甲欄';
  if (item.subType === 'ring') return '飾品 1/2（戒指）';
  if (item.subType === 'wand') return '飾品 1/2（魔杖）';
  return '飾品 1/2（奇物）';
}

export function openShopForNode(nodeId, act, onUpdated) {
  onShopUpdatedCallback = typeof onUpdated === 'function' ? onUpdated : null;
  activeShopNodeId = nodeId;
  if (!shopInventoryByNode.has(nodeId)) {
    shopInventoryByNode.set(nodeId, rollShopInventory(act));
  }
  activeShopOffers = shopInventoryByNode.get(nodeId);
  renderShopModalContent();
  openCampaignShopModal();
}

export function resetShopState() {
  shopInventoryByNode.clear();
  activeShopNodeId = null;
  activeShopOffers = null;
}

export function closeShopAndReset() {
  closeCampaignShopModal();
  activeShopNodeId = null;
  activeShopOffers = null;
}

export function renderShopModalContent() {
  const goldEl = document.getElementById('shop-gold');
  const badgeEl = document.getElementById('shop-act-badge');
  const content = document.getElementById('campaign-shop-content');
  if (!content || !activeShopOffers) return;

  if (goldEl) goldEl.textContent = String(campaignState.gold);
  if (badgeEl) badgeEl.textContent = `BLACK MARKET · ACT ${activeShopOffers.act}（5 件魔法裝備 ＋ 3 款藥水／捲軸）`;

  const equipmentHtml = activeShopOffers.equipment.map(item => {
    const sold = activeShopOffers.sold.has(item.id);
    const canAfford = campaignState.gold >= item.price;
    const rarityBadge = getRarityBadgeClass(item.rarity);
    return `
      <article class="rounded-xl border ${sold ? 'border-slate-800 bg-slate-950/40 opacity-55' : 'border-amber-400/35 bg-slate-950/85'} p-3 flex flex-col justify-between gap-2.5 transition">
        <div>
          <div class="flex items-start justify-between gap-2">
            <div class="text-xs sm:text-sm font-black text-white leading-snug">
              <i class="fa-solid ${escapeHtml(item.icon)} text-amber-300 mr-1.5"></i>${escapeHtml(item.name)}
            </div>
            <span class="shrink-0 px-1.5 py-0.5 rounded border text-[9px] font-bold ${rarityBadge}">${escapeHtml(getRarityLabel(item.rarity))}</span>
          </div>
          <p class="text-[11px] text-slate-400 mt-1.5 leading-relaxed">${escapeHtml(item.description)}</p>
          <p class="text-[10px] font-bold text-indigo-200 mt-1.5">${escapeHtml(formatMagicItemBonuses(item))}</p>
        </div>
        <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
          <span class="text-[10px] text-amber-200/80">${escapeHtml(getSlotTypeLabel(item))}</span>
          <button type="button" data-buy-equipment="${escapeHtml(item.id)}"
            class="shrink-0 rounded-lg bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed px-3 py-1.5 text-xs font-black text-slate-950 transition shadow"
            ${sold || !canAfford ? 'disabled' : ''}>
            ${sold ? '已售出' : `${item.price} G`}
          </button>
        </div>
      </article>
    `;
  }).join('');

  const consumablesHtml = activeShopOffers.consumables.map(item => {
    const offerKey = `consumable:${item.id}`;
    const sold = activeShopOffers.sold.has(offerKey);
    const canAfford = campaignState.gold >= item.price;
    const stock = campaignState.consumables[item.id] || 0;
    const rarityBadge = getRarityBadgeClass(item.rarity);
    return `
      <article class="rounded-xl border ${sold ? 'border-slate-800 bg-slate-950/40 opacity-55' : 'border-emerald-400/35 bg-slate-950/85'} p-3 flex flex-col justify-between gap-2.5 transition">
        <div>
          <div class="flex items-start justify-between gap-2">
            <div class="text-xs sm:text-sm font-black text-white leading-snug">
              <i class="fa-solid ${escapeHtml(item.icon)} text-emerald-300 mr-1.5"></i>${escapeHtml(item.name)}
            </div>
            <span class="shrink-0 px-1.5 py-0.5 rounded border text-[9px] font-bold ${rarityBadge}">${escapeHtml(getRarityLabel(item.rarity))}</span>
          </div>
          <p class="text-[11px] text-slate-400 mt-1.5 leading-relaxed">${escapeHtml(item.description)}</p>
        </div>
        <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
          <span class="text-[10px] text-emerald-200/85">${item.kind === 'scroll' ? `${item.spellLevel} 環法術捲軸` : '魔法藥水'} · 持有 ×${stock}</span>
          <button type="button" data-buy-consumable="${escapeHtml(item.id)}"
            class="shrink-0 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed px-3 py-1.5 text-xs font-black text-white transition shadow"
            ${sold || !canAfford ? 'disabled' : ''}>
            ${sold ? '已售出' : `${item.price} G`}
          </button>
        </div>
      </article>
    `;
  }).join('');

  content.innerHTML = `
    <div class="rounded-xl border border-emerald-500/30 bg-emerald-950/20 px-3 py-2 text-[11px] text-emerald-200">
      <i class="fa-solid fa-store mr-1.5"></i>${escapeHtml(ACT_SHOP_DESCRIPTIONS[activeShopOffers.act] || ACT_SHOP_DESCRIPTIONS[1])}
    </div>

    <section class="space-y-2">
      <div class="flex items-center justify-between">
        <h3 class="text-xs font-black text-amber-200"><i class="fa-solid fa-gem mr-1.5"></i>魔法裝備貨架（固定 5 件）</h3>
        <span class="text-[10px] text-slate-400">購得後存入背包，可在「裝備與背包」為英雄佩帶</span>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        ${equipmentHtml}
      </div>
    </section>

    <section class="space-y-2">
      <div class="flex items-center justify-between">
        <h3 class="text-xs font-black text-emerald-200"><i class="fa-solid fa-flask mr-1.5"></i>魔法藥水與法術捲軸（固定 3 款）</h3>
        <span class="text-[10px] text-slate-400">可於戰鬥「隨身道具與通用動作」區或營地使用</span>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        ${consumablesHtml}
      </div>
    </section>
  `;

  content.querySelectorAll('[data-buy-equipment]').forEach(btn => {
    btn.addEventListener('click', () => purchaseEquipment(btn.dataset.buyEquipment));
  });
  content.querySelectorAll('[data-buy-consumable]').forEach(btn => {
    btn.addEventListener('click', () => purchaseConsumable(btn.dataset.buyConsumable));
  });
}

function purchaseEquipment(itemId) {
  const item = activeShopOffers?.equipment.find(candidate => candidate.id === itemId);
  if (!item || activeShopOffers.sold.has(itemId)) return;
  if (campaignState.gold < item.price) {
    showToast('金幣不足，無法購買此魔法裝備。');
    return;
  }
  campaignState.gold -= item.price;
  addItemToBag(createMagicItemInstance(item, 'shop'));
  activeShopOffers.sold.add(itemId);
  playSfx('heal');
  showToast(`已購買《${item.name}》，已存入遠征背包！`);
  if (onShopUpdatedCallback) onShopUpdatedCallback();
  renderShopModalContent();
}

function purchaseConsumable(itemId) {
  const item = activeShopOffers?.consumables.find(candidate => candidate.id === itemId);
  const offerKey = `consumable:${itemId}`;
  if (!item || activeShopOffers.sold.has(offerKey)) return;
  if (campaignState.gold < item.price) {
    showToast('金幣不足，無法購買此消耗品。');
    return;
  }
  campaignState.gold -= item.price;
  campaignState.consumables[itemId] = (campaignState.consumables[itemId] || 0) + 1;
  activeShopOffers.sold.add(offerKey);
  playSfx('heal');
  showToast(`已購買《${item.name}》，已存入消耗品背包！`);
  if (onShopUpdatedCallback) onShopUpdatedCallback();
  renderShopModalContent();
}
