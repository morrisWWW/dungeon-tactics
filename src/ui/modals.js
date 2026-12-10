/** 規則手冊、技能典籍與長按互動。 */
import { getAoeShapeLabel } from '../core/geometry.js';
import { formatItemBonuses } from '../data/items.js';
import { playSfx } from './audio.js';

export function toggleRulesModal(show) {
  playSfx('click');
  document.getElementById('rules-modal').classList.toggle('hidden', !show);
}

export function bindLongPress(el, onShortClick, onLongPress) {
  let timer = null;
  let triggeredLong = false;
  let startX = 0;
  let startY = 0;

  const start = (e) => {
    if (e.type === 'mousedown' && e.button !== 0) return;
    if (e.touches && e.touches[0]) {
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    } else if (typeof e.clientX === 'number') {
      startX = e.clientX;
      startY = e.clientY;
    }
    triggeredLong = false;
    cancel();
    timer = setTimeout(() => {
      triggeredLong = true;
      timer = null;
      playSfx('click');
      onLongPress();
    }, 420);
  };

  const handleMove = (e) => {
    if (!timer) return;
    const pt = e.touches?.[0] || e;
    if (Math.hypot((pt.clientX || 0) - startX, (pt.clientY || 0) - startY) > 10) {
      cancel();
    }
  };

  const cancel = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  el.addEventListener('mousedown', start);
  el.addEventListener('touchstart', start, { passive: true });
  el.addEventListener('touchmove', handleMove, { passive: true });
  el.addEventListener('mouseup', cancel);
  el.addEventListener('mouseleave', cancel);
  el.addEventListener('touchend', cancel);
  el.addEventListener('touchcancel', cancel);
  el.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    cancel();
    onLongPress();
  });
  el.addEventListener('click', (e) => {
    if (triggeredLong) {
      e.preventDefault();
      e.stopPropagation();
      triggeredLong = false;
      return;
    }
    if (typeof onShortClick === 'function') {
      onShortClick(e);
    }
  });
}

export function openSkillDetailModal(ownerName, ability) {
  playSfx('click');
  document.getElementById('sd-tag').textContent = `${ownerName} · 5e 技能典籍`;
  document.getElementById('sd-name').textContent = ability.name;
  const actionType = ability.requiresActionAndBonusAction
    ? '主要動作＋附贈動作'
    : ability.isReaction || ability.maneuverReaction
      ? ability.isBonusAction ? '附贈動作（預備反應）' : '反應動作'
      : ability.type === 'passive' || ability.isPassive
        ? '被動能力'
        : ability.isFreeAction
          ? '自由動作'
          : ability.isBonusAction
            ? '附贈動作'
            : '主要動作';
  const rangeText = ability.range > 0 ? `${ability.range} 格 (${ability.range * 5} 呎)` : '自身 / 範圍';
  const durationText = ability.durationText || '即時生效';
  const shapeText = ability.aoeShape ? getAoeShapeLabel(ability.aoeShape) : '單體目標';
  document.getElementById('sd-meta').innerHTML = `
    <div class="bg-slate-950/80 p-2 rounded-lg border border-slate-800"><span class="text-slate-400">動作類型：</span><b class="text-amber-300">${actionType}</b></div>
    <div class="bg-slate-950/80 p-2 rounded-lg border border-slate-800"><span class="text-slate-400">持續時間：</span><b class="text-sky-300">${durationText}</b></div>
    <div class="bg-slate-950/80 p-2 rounded-lg border border-slate-800"><span class="text-slate-400">施法距離：</span><b class="text-emerald-300">${rangeText}</b></div>
    <div class="bg-slate-950/80 p-2 rounded-lg border border-slate-800"><span class="text-slate-400">作用範圍：</span><b class="text-purple-300">${shapeText}</b></div>
  `;
  document.getElementById('sd-desc').textContent = ability.desc;
  document.getElementById('skill-detail-modal').classList.remove('hidden');
}

export function closeSkillDetailModal() {
  document.getElementById('skill-detail-modal').classList.add('hidden');
}

export function openCampaignShopModal() {
  playSfx('click');
  document.getElementById('campaign-shop-modal').classList.remove('hidden');
}

export function closeCampaignShopModal() {
  document.getElementById('campaign-shop-modal').classList.add('hidden');
}

export function openCampaignInventoryModal() {
  playSfx('click');
  document.getElementById('campaign-inventory-modal').classList.remove('hidden');
}

export function closeCampaignInventoryModal() {
  document.getElementById('campaign-inventory-modal').classList.add('hidden');
}

export function openCampaignCampModal() {
  playSfx('click');
  document.getElementById('campaign-camp-modal').classList.remove('hidden');
}

export function closeCampaignCampModal() {
  document.getElementById('campaign-camp-modal').classList.add('hidden');
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function rarityLabel(rarity) {
  return {
    common: '普通',
    uncommon: '非普通',
    rare: '稀有',
    very_rare: '極稀有',
    legendary: '傳說'
  }[rarity] || rarity;
}

export function renderLootChoices(items, onChoose) {
  const panel = document.getElementById('result-loot-choices');
  const legacyPanel = document.getElementById('result-legacy-choices');
  panel.classList.remove('hidden');
  panel.innerHTML = `
    <h3 class="font-bold text-amber-200 mb-2">📦 戰利品寶箱：選擇 1 件</h3>
    <div class="grid gap-2">
      ${items.map(item => `
        <button type="button" data-loot-uid="${escapeHtml(item.uid)}" class="rounded-xl border border-amber-400/40 bg-slate-950/80 p-3 text-left hover:bg-amber-950/50">
          <span class="flex items-center justify-between gap-2 text-sm font-bold text-white"><span><i class="fa-solid ${escapeHtml(item.icon)} mr-1.5 text-amber-300"></i>${escapeHtml(item.name)}</span><span class="text-[10px] text-amber-200">${rarityLabel(item.rarity)}</span></span>
          <span class="block text-[10px] text-indigo-200 mt-1">${escapeHtml(formatItemBonuses(item))}</span>
          <span class="block text-[10px] text-slate-400 mt-1">${escapeHtml(item.description)}</span>
        </button>
      `).join('')}
    </div>
  `;
  panel.querySelectorAll('[data-loot-uid]').forEach(button => {
    button.addEventListener('click', () => onChoose(button.dataset.lootUid));
  });
  legacyPanel.classList.add('hidden');
  legacyPanel.innerHTML = '';
}

export function renderFinalVaultChoices(items, maxItems, onSubmit) {
  const lootPanel = document.getElementById('result-loot-choices');
  const panel = document.getElementById('result-legacy-choices');
  lootPanel.classList.add('hidden');
  panel.classList.remove('hidden');
  const limit = Math.max(0, Math.min(2, maxItems));
  panel.innerHTML = `
    <h3 class="font-bold text-amber-200 mb-1">🏛️ 公會傳承寶庫</h3>
    <p class="text-[11px] text-slate-400 mb-2">勾選最多 ${limit} 件裝備永久保存（寶庫上限 12 件）。</p>
    ${items.length ? `
      <div class="max-h-52 overflow-y-auto space-y-1.5 mb-3">
        ${items.map(item => `
          <label class="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-950/80 p-2 text-left cursor-pointer">
            <input type="checkbox" data-vault-uid="${escapeHtml(item.uid)}" class="accent-amber-400" ${limit === 0 ? 'disabled' : ''}>
            <span class="min-w-0 flex-1">
              <span class="block text-xs font-bold text-white">${escapeHtml(item.name)} <span class="text-[10px] text-amber-200">${rarityLabel(item.rarity)}</span></span>
              <span class="block text-[10px] text-slate-400">${escapeHtml(item.description)}</span>
            </span>
          </label>
        `).join('')}
      </div>
    ` : '<p class="text-xs text-slate-400 mb-3">本局沒有可保存的魔法裝備。</p>'}
    <button type="button" data-vault-submit class="w-full rounded-xl bg-amber-500 hover:bg-amber-400 px-3 py-2 text-xs font-black text-slate-950">保存傳承並完成戰役</button>
  `;
  const checkboxes = [...panel.querySelectorAll('[data-vault-uid]')];
  checkboxes.forEach(checkbox => checkbox.addEventListener('change', () => {
    const selectedCount = checkboxes.filter(input => input.checked).length;
    checkboxes.forEach(input => {
      input.disabled = limit === 0 || (!input.checked && selectedCount >= limit);
    });
  }));
  panel.querySelector('[data-vault-submit]')?.addEventListener('click', () => {
    onSubmit(checkboxes.filter(input => input.checked).map(input => input.dataset.vaultUid));
  });
}
