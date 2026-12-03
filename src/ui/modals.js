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

  const start = (e) => {
    if (e.type === 'mousedown' && e.button !== 0) return;
    triggeredLong = false;
    timer = setTimeout(() => {
      triggeredLong = true;
      playSfx('click');
      onLongPress();
    }, 460);
  };

  const cancel = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  el.addEventListener('mousedown', start);
  el.addEventListener('touchstart', start, { passive: true });
  el.addEventListener('mouseup', cancel);
  el.addEventListener('mouseleave', cancel);
  el.addEventListener('touchend', cancel);
  el.addEventListener('touchcancel', cancel);
  el.addEventListener('click', (e) => {
    if (triggeredLong) {
      e.preventDefault();
      e.stopPropagation();
      triggeredLong = false;
      return;
    }
    onShortClick(e);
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

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function rarityLabel(rarity) {
  return { common: '普通', rare: '稀有', legendary: '傳說' }[rarity] || rarity;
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

const REACTION_ACCENTS = {
  amber: {
    border: 'border-amber-400/80',
    badge: 'bg-amber-500/20 border-amber-400 text-amber-300',
    btn: 'bg-amber-500 hover:bg-amber-400 text-slate-950'
  },
  sky: {
    border: 'border-sky-400/80',
    badge: 'bg-sky-500/20 border-sky-400 text-sky-300',
    btn: 'bg-sky-400 hover:bg-sky-300 text-slate-950'
  }
};

/** 顯示戰鬥反應確認視窗並回傳玩家選擇。 */
export function promptReactionModal({
  icon = 'fa-bolt',
  accent = 'amber',
  title = '觸發反應動作！',
  bodyHtml = '',
  confirmLabel = '確認發動',
  cancelLabel = '放棄反應'
}) {
  return new Promise(resolve => {
    const old = document.getElementById('dynamic-reaction-overlay');
    if (old) old.remove();

    const style = REACTION_ACCENTS[accent] || REACTION_ACCENTS.amber;
    const overlay = document.createElement('div');
    overlay.id = 'dynamic-reaction-overlay';
    overlay.className = 'fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4';
    overlay.innerHTML = `
      <div class="fantasy-panel max-w-sm w-full rounded-2xl p-5 border-2 ${style.border} text-center">
        <div class="w-12 h-12 mx-auto rounded-xl border ${style.badge} flex items-center justify-center text-xl mb-2.5">
          <i class="fa-solid ${escapeHtml(icon)}"></i>
        </div>
        <h3 class="text-base font-black text-white mb-1">${escapeHtml(title)}</h3>
        <p class="text-xs text-slate-300 leading-relaxed mb-4">${bodyHtml}</p>
        <div class="flex gap-2.5 justify-center">
          <button type="button" id="reaction-btn-yes" class="px-4 py-2 rounded-xl ${style.btn} font-black text-xs transition">
            ${escapeHtml(confirmLabel)}
          </button>
          <button type="button" id="reaction-btn-no" class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-300 font-bold text-xs transition">
            ${escapeHtml(cancelLabel)}
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const cleanup = (ans) => {
      overlay.remove();
      resolve(ans);
    };
    overlay.querySelector('#reaction-btn-yes').onclick = () => cleanup(true);
    overlay.querySelector('#reaction-btn-no').onclick = () => cleanup(false);
  });
}

/** 詢問玩家是否以反應施放《護盾術》偏轉來襲攻擊。 */
export function promptShieldReaction({ target, attacker, spec, totalAtk, effectiveAC, newAC, slotLevel, isCrit }) {
  const outcomeHint = isCrit
    ? '<span class="text-rose-300 font-bold">（注意：對方擲出自然重擊，提升 AC 仍無法避免命中）</span>'
    : totalAtk < newAC
      ? '<span class="text-emerald-300 font-bold">（施放後 AC 達 ' + newAC + '，可立即偏轉本次攻擊！）</span>'
      : '<span class="text-amber-300 font-bold">（對方命中 ' + totalAtk + ' 仍高於新 AC ' + newAC + '）</span>';
  return promptReactionModal({
    icon: 'fa-shield-halved',
    accent: 'sky',
    title: '是否施放《護盾術 (Shield)》？',
    bodyHtml: `<b class="text-rose-300">${escapeHtml(attacker.name)}</b> 的《${escapeHtml(spec.name || '攻擊')}》命中總和為 <b>${totalAtk}</b>（vs <b class="text-sky-300">${escapeHtml(target.name)}</b> 當前 AC <b>${effectiveAC}</b>）。是否消耗「反應」與 <b>${slotLevel} 環法術位</b>，令 AC +5 至下回合開始？<br>${outcomeHint}`,
    confirmLabel: `施放護盾術 (消耗 ${slotLevel} 環)`,
    cancelLabel: '保留反應'
  });
}

/** 詢問戰鬥大師是否消耗 1 顆優勢骰發動《精準攻擊》。 */
export function promptPrecisionAttackReaction({ attacker, target, spec, totalAtk, effectiveAC, missGap, diceRemaining, dieSides }) {
  return promptReactionModal({
    icon: 'fa-crosshairs',
    accent: 'amber',
    title: '是否發動《精準攻擊 (Precision Attack)》？',
    bodyHtml: `<b class="text-sky-300">${escapeHtml(attacker.name)}</b> 的《${escapeHtml(spec.name || '攻擊')}》擲出 <b>${totalAtk}</b>（vs <b class="text-rose-300">${escapeHtml(target.name)}</b> AC <b>${effectiveAC}</b>），僅差 <b>${missGap}</b> 點未命中！<br>是否消耗 1 顆戰術優勢骰（剩餘 ${diceRemaining} 顆）擲 <b>1d${dieSides}</b> 加值命中總和？`,
    confirmLabel: `消耗優勢骰 (+1d${dieSides})`,
    cancelLabel: '維持未命中'
  });
}
