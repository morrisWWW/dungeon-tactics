/** 規則手冊、技能典籍與長按互動。 */
import { getAoeShapeLabel } from '../core/geometry.js';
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
  const actionType = ability.isFreeAction ? '自由動作' : ability.isBonusAction ? '附贈動作' : '主要動作';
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
