/** 戰前組隊與難度選擇畫面。 */
import { battleState, prepState } from '../core/state.js';
import { startNewCampaign } from '../core/campaignState.js';
import {
  createHeroSlotId,
  deleteCustomHero,
  getBaseHeroId,
  getHeroTemplate,
  loadCustomHeroes
} from '../core/customHeroes.js';
import { DIFFICULTY_PRESETS } from '../data/constants.js';
import { HERO_TEMPLATES } from '../data/heroes.js';
import { formatItemBonuses } from '../data/items.js';
import { loadVaultItems, removeVaultItem } from '../core/legacyVault.js';
import { playSfx } from './audio.js';
import { showToast } from './hudView.js';
import { bindLongPress, openSkillDetailModal } from './modals.js';

export function selectDifficulty(diff) {
  if (!DIFFICULTY_PRESETS[diff]) return;
  playSfx('click');
  prepState.difficulty = diff;
  renderDifficultyButtons();
  showToast(`已切換至【${DIFFICULTY_PRESETS[diff].label}】：${DIFFICULTY_PRESETS[diff].desc}`);
}

export function renderDifficultyButtons() {
  const buttons = document.querySelectorAll('.diff-btn');
  buttons.forEach(btn => {
    const isSelected = btn.getAttribute('data-diff') === prepState.difficulty;
    btn.className = `diff-btn px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
      isSelected
        ? 'bg-amber-500 text-slate-950 shadow'
        : 'text-slate-300 hover:bg-slate-800'
    }`;
  });
  const preset = DIFFICULTY_PRESETS[prepState.difficulty] || DIFFICULTY_PRESETS.normal;
  const badge = document.getElementById('prep-enemy-badge');
  if (badge) {
    badge.textContent = `敵軍：${preset.enemies.length} 隻怪物`;
  }
}

export function applyRecommendedBuild() {
  playSfx('click');
  const recommendedHeroIds = prepState.partySize === 6
    ? ['fighter', 'wizard', 'cleric', 'rogue', 'bard', 'ranger']
    : ['fighter', 'wizard', 'cleric', 'rogue'];
  prepState.heroSlots = Array.from({ length: prepState.partySize }, (_, index) =>
    createHeroSlotId(recommendedHeroIds[index], index)
  );
  prepState.activeHeroIds = [...prepState.heroSlots];
  prepState.selectedSkills = {};
  prepState.heroSlots.forEach(id => {
    const hero = getHeroTemplate(id);
    prepState.selectedSkills[id] = [...hero.defaultSkills];
  });
  renderPrepCards();
  showToast(`已套用${prepState.partySize} 人推薦陣容！`);
}

export function selectPartySize(size) {
  if (![4, 6].includes(size)) return;
  prepState.partySize = size;
  prepState.heroSlots = Array.from({ length: size }, (_, index) => prepState.heroSlots[index] || '');
  prepState.activeHeroIds = prepState.heroSlots.filter(Boolean);
  renderPartySizeButtons();
  renderPrepCards();
}

function renderPartySizeButtons() {
  document.querySelectorAll('.party-size-btn').forEach(button => {
    const selected = Number(button.dataset.partySize) === prepState.partySize;
    button.className = `party-size-btn px-3 py-1.5 rounded-lg text-xs font-bold transition ${
      selected ? 'bg-amber-500 text-slate-950 shadow' : 'text-slate-300 hover:bg-slate-800'
    }`;
  });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

export function renderLegacyVault() {
  const container = document.getElementById('legacy-vault-content');
  const count = document.getElementById('legacy-vault-count');
  if (!container || !count) return;

  let items;
  try {
    items = loadVaultItems();
  } catch (error) {
    count.textContent = '讀取失敗';
    container.innerHTML = `<p class="text-xs text-rose-300" role="alert">${escapeHtml(error.message)}</p>`;
    return;
  }
  count.textContent = `${items.length} / 12 件`;
  if (prepState.selectedLegacyUid && !items.some(item => item.uid === prepState.selectedLegacyUid)) {
    prepState.selectedLegacyUid = null;
  }
  container.innerHTML = `
    <label class="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950/70 p-3 text-xs text-slate-300 cursor-pointer">
      <input type="radio" name="legacy-selection" value="" ${prepState.selectedLegacyUid ? '' : 'checked'} class="accent-amber-400">
      <span>不攜帶傳承裝備</span>
    </label>
    ${items.map(item => `
      <div class="flex items-start gap-2 rounded-xl border border-amber-400/30 bg-slate-950/70 p-3">
        <input type="radio" name="legacy-selection" value="${escapeHtml(item.uid)}" ${item.uid === prepState.selectedLegacyUid ? 'checked' : ''} class="mt-1 accent-amber-400">
        <span class="min-w-0 flex-1">
          <span class="block text-xs font-bold text-white">${escapeHtml(item.name)}</span>
          <span class="block text-[10px] text-slate-400 mt-1">${escapeHtml(formatItemBonuses(item))}</span>
          <span class="block text-[10px] text-slate-500 mt-1">${escapeHtml(item.description)}</span>
        </span>
        <button type="button" data-remove-vault="${escapeHtml(item.uid)}" class="shrink-0 rounded-lg bg-rose-950/60 px-2 py-1 text-[10px] font-bold text-rose-200 hover:bg-rose-900">移除</button>
      </div>
    `).join('')}
  `;
  container.querySelectorAll('[name="legacy-selection"]').forEach(input => {
    input.addEventListener('change', () => selectLegacyVaultItem(input.value));
  });
  container.querySelectorAll('[data-remove-vault]').forEach(button => {
    button.addEventListener('click', () => deleteLegacyVaultItem(button.dataset.removeVault));
  });
}

export function selectLegacyVaultItem(uid) {
  prepState.selectedLegacyUid = uid || null;
  renderLegacyVault();
}

export function deleteLegacyVaultItem(uid) {
  try {
    removeVaultItem(uid);
    if (prepState.selectedLegacyUid === uid) prepState.selectedLegacyUid = null;
    renderLegacyVault();
    showToast('已從公會傳承寶庫移除裝備。');
  } catch (error) {
    showToast(`無法移除傳承裝備：${error.message}`);
  }
}

export function toggleHeroSelection(heroId) {
  const slotIndex = prepState.heroSlots.findIndex(id => id && getBaseHeroId(id) === heroId);
  if (slotIndex >= 0) selectHeroInSlot(slotIndex, '');
  else addHeroToFirstOpenSlot(heroId);
}

function syncActiveHeroIds() {
  prepState.activeHeroIds = prepState.heroSlots.filter(Boolean);
}

export function selectHeroInSlot(slotIndex, heroId) {
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= prepState.partySize) return;
  if (!heroId) {
    prepState.heroSlots[slotIndex] = '';
    syncActiveHeroIds();
    renderPrepCards();
    return;
  }

  const hero = getHeroTemplate(heroId);
  if (!hero) {
    showToast('找不到所選冒險者，請重新選擇。');
    return;
  }
  const instanceId = createHeroSlotId(getBaseHeroId(hero.id), slotIndex);
  prepState.heroSlots[slotIndex] = instanceId;
  prepState.selectedSkills[instanceId] = [
    ...(prepState.selectedSkills[instanceId] || hero.defaultSkills)
  ];
  syncActiveHeroIds();
  renderPrepCards();
}

export function addHeroToFirstOpenSlot(heroId) {
  const hero = getHeroTemplate(heroId);
  if (!hero) {
    showToast('找不到所選冒險者，無法加入隊伍。');
    return;
  }
  const openIndex = prepState.heroSlots.findIndex(id => !id);
  const slotIndex = openIndex >= 0 ? openIndex : prepState.partySize - 1;
  const instanceId = createHeroSlotId(getBaseHeroId(hero.id), slotIndex);
  prepState.heroSlots[slotIndex] = instanceId;
  prepState.selectedSkills[instanceId] = [...hero.defaultSkills];
  syncActiveHeroIds();
  renderPrepCards();
  showToast(openIndex >= 0
    ? `《${hero.name}》已加入第 ${slotIndex + 1} 個冒險者欄。`
    : `隊伍已滿，已用《${hero.name}》替換最後一個冒險者欄。`);
}

export function toggleSkillSelection(heroId, skillId) {
  playSfx('click');
  if (!prepState.selectedSkills[heroId]) {
    const tpl = getHeroTemplate(heroId);
    prepState.selectedSkills[heroId] = [...(tpl?.defaultSkills || [])];
  }
  const list = prepState.selectedSkills[heroId];
  const idx = list.indexOf(skillId);
  if (idx >= 0) {
    if (list.length <= 1) {
      showToast('每位角色至少需保留 1 個技能！');
      return;
    }
    list.splice(idx, 1);
  } else {
    if (list.length >= 3) {
      showToast('每位角色最多配備 3 個技能／法術！');
      return;
    }
    list.push(skillId);
  }
  renderPrepCards();
}

export function renderPrepCards() {
  const grid = document.getElementById('prep-heroes-grid');
  const counter = document.getElementById('prep-roster-counter');
  const startBtn = document.getElementById('btn-start-battle');
  if (!grid) return;

  renderLegacyVault();
  renderPartySizeButtons();
  syncActiveHeroIds();
  const isFull = prepState.activeHeroIds.length === prepState.partySize;
  counter.textContent = `已選冒險者：${prepState.activeHeroIds.length} / ${prepState.partySize}`;
  startBtn.disabled = !isFull;
  startBtn.classList.toggle('opacity-50', !isFull);

  grid.className = `grid grid-cols-1 sm:grid-cols-2 ${prepState.partySize === 6 ? 'xl:grid-cols-3' : 'xl:grid-cols-2'} gap-3`;
  let customHeroes = [];
  try {
    customHeroes = loadCustomHeroes();
  } catch (error) {
    showToast(`無法載入自訂角色名冊：${error.message}`);
  }
  grid.innerHTML = '';
  Array.from({ length: prepState.partySize }, (_, slotIndex) => {
    const slotId = prepState.heroSlots[slotIndex] || '';
    const tpl = slotId ? getHeroTemplate(slotId) : null;
    const sourceHeroId = tpl?.sourceHeroId || tpl?.id || '';
    const isCustom = Boolean(tpl?.isCustom);
    const pickedSkills = tpl
      ? prepState.selectedSkills[slotId] || tpl.defaultSkills
      : [];
    const displayedAc = tpl
      ? Number.isFinite(tpl.baseAc)
        ? tpl.baseAc + (pickedSkills.includes('f_defense_style') ? 1 : 0)
        : tpl.ac
      : null;
    const selectableSkills = tpl?.skills.filter(skill => !skill.isRacial) || [];
    const card = document.createElement('div');
    card.className = `fantasy-panel rounded-2xl p-3.5 sm:p-4 flex flex-col gap-3 min-h-[190px] transition ${
      tpl ? 'border-amber-400/35' : 'border-dashed border-slate-700'
    }`;

    const skillsHtml = selectableSkills.map(sk => {
      const on = pickedSkills.includes(sk.id);
      const costLabel = sk.spellLevel ? `${sk.spellLevel}環` : sk.isBonusAction ? '附贈' : sk.isFreeAction ? '自由' : '主要';
      return `
        <button type="button" data-skill-btn="${escapeHtml(sk.id)}" class="w-full px-2.5 py-1.5 rounded-xl border text-left text-xs flex items-center justify-between gap-1.5 transition ${
          on ? 'bg-amber-500/20 border-amber-400 text-white font-bold' : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:border-slate-600'
        }">
          <span class="truncate"><i class="fa-solid ${sk.icon} mr-1.5 text-amber-400"></i>${sk.name}</span>
          <span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-950/80 text-amber-300 shrink-0">${costLabel}</span>
        </button>
      `;
    }).join('');

    card.innerHTML = `
      <label class="block text-[11px] font-bold text-slate-400">
        冒險者欄 ${slotIndex + 1}
        <select data-hero-slot="${slotIndex}" aria-label="第 ${slotIndex + 1} 個冒險者欄職業或自訂角色"
          class="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none">
          <option value="">選擇職業或自訂角色…</option>
          <optgroup label="十二大職業">
            ${HERO_TEMPLATES.map(hero => `<option value="${escapeHtml(hero.id)}" ${sourceHeroId === hero.id ? 'selected' : ''}>${escapeHtml(hero.className.replace(/ Lv\.\d+.*$/, ''))} · ${escapeHtml(hero.name)}</option>`).join('')}
          </optgroup>
          ${customHeroes.length ? `<optgroup label="自訂角色">${customHeroes.map(hero => `<option value="${escapeHtml(hero.id)}" ${sourceHeroId === hero.id ? 'selected' : ''}>${escapeHtml(hero.name)} · ${escapeHtml(hero.className)}</option>`).join('')}</optgroup>` : ''}
        </select>
      </label>
      ${tpl ? `
        <div class="flex items-center gap-2">
          <div class="w-9 h-9 rounded-xl bg-gradient-to-br ${tpl.tokenBg} border flex items-center justify-center text-white shadow">
            <i class="fa-solid ${tpl.icon}"></i>
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5">
              <h3 class="truncate font-bold text-white text-sm">${escapeHtml(tpl.name)}</h3>
              ${isCustom ? '<span class="shrink-0 rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-black text-amber-200">自訂</span>' : ''}
            </div>
            <div class="text-[10px] text-amber-300/90">${escapeHtml(tpl.className)}</div>
          </div>
          ${isCustom ? `<button type="button" data-delete-custom="${escapeHtml(sourceHeroId)}" aria-label="刪除自訂角色 ${escapeHtml(tpl.name)}" class="rounded-lg px-2 py-1 text-[10px] font-bold text-rose-200 bg-rose-950/60 hover:bg-rose-900">刪除</button>` : ''}
        </div>
        <div class="flex flex-wrap gap-1.5 text-[10px] text-slate-300 bg-slate-950/70 p-2 rounded-xl border border-slate-800/80">
          <span>HP <b>${tpl.maxHp}</b></span><span>AC <b>${displayedAc}</b></span>
          <span>移動 <b>${tpl.move}格</b></span><span class="text-amber-300">${escapeHtml(tpl.roleTag)}</span>
        </div>
        ${tpl.skills.some(skill => skill.isRacial) ? `<div class="rounded-lg border border-amber-400/25 bg-amber-950/20 px-2 py-1.5 text-[10px] text-amber-200">種族能力：${tpl.skills.filter(skill => skill.isRacial).map(skill => escapeHtml(skill.name)).join('、')}</div>` : ''}
        <details class="rounded-xl border border-slate-800 bg-slate-950/40">
          <summary class="cursor-pointer px-2.5 py-2 text-[11px] font-bold text-slate-300">能力／法術配搭 <span class="text-amber-300">(${pickedSkills.length}/3)</span></summary>
          <div class="space-y-1.5 px-2 pb-2">${skillsHtml}</div>
          <p class="px-2 pb-2 text-[10px] text-slate-500">點擊切換；長按查看規則說明。</p>
        </details>
      ` : '<p class="text-xs text-slate-500">從上方選擇一個職業，或選擇已創建的自訂角色。</p>'}
    `;

    card.querySelector('[data-hero-slot]')?.addEventListener('change', event => {
      selectHeroInSlot(slotIndex, event.currentTarget.value);
    });
    card.querySelector('[data-delete-custom]')?.addEventListener('click', event => {
      deleteCustomHeroFromRoster(event.currentTarget.dataset.deleteCustom);
    });
    card.querySelectorAll('[data-skill-btn]').forEach(btn => {
      const sk = selectableSkills.find(skill => skill.id === btn.dataset.skillBtn);
      bindLongPress(
        btn,
        () => toggleSkillSelection(slotId, sk.id),
        () => openSkillDetailModal(tpl.name, sk)
      );
    });
    grid.appendChild(card);
  });
}

export function deleteCustomHeroFromRoster(heroId) {
  try {
    deleteCustomHero(heroId);
    prepState.heroSlots = prepState.heroSlots.map(id =>
      id && getBaseHeroId(id) === heroId ? '' : id
    );
    Object.keys(prepState.selectedSkills).forEach(id => {
      if (getBaseHeroId(id) === heroId) delete prepState.selectedSkills[id];
    });
    syncActiveHeroIds();
    renderPrepCards();
    showToast('已刪除自訂角色；請補足出戰小隊人數。');
  } catch (error) {
    showToast(`無法刪除自訂角色：${error.message}`);
  }
}

export function startCampaign() {
  if (prepState.activeHeroIds.length !== prepState.partySize) {
    showToast(`請先選擇滿 ${prepState.partySize} 名冒險者再開始遠征！`);
    return;
  }
  let selectedLegacyItem = null;
  try {
    selectedLegacyItem = loadVaultItems().find(item => item.uid === prepState.selectedLegacyUid) || null;
  } catch (error) {
    showToast(`無法讀取傳承寶庫：${error.message}`);
    return;
  }
  try {
    startNewCampaign(prepState.activeHeroIds, prepState.selectedSkills, selectedLegacyItem);
  } catch (error) {
    showToast(`無法開始遠征：${error.message}`);
    return;
  }
  prepState.selectedLegacyUid = null;
  document.getElementById('result-modal').classList.add('hidden');
  document.getElementById('screen-prep').classList.add('hidden');
  document.getElementById('screen-battle').classList.add('hidden');
  document.getElementById('screen-map').classList.remove('hidden');
  if (typeof window.renderCampaignMap !== 'function') {
    throw new Error('遠征路線圖尚未初始化。');
  }
  window.renderCampaignMap();
}

export function returnToPrep() {
  const oldOa = document.getElementById('dynamic-oa-overlay');
  if (oldOa) oldOa.remove();
  battleState.active = false;
  battleState.isAnimating = false;
  battleState.multiSelectState = null;
  battleState.activeZones = [];
  document.getElementById('result-modal').classList.add('hidden');
  document.getElementById('screen-map').classList.add('hidden');
  document.getElementById('screen-battle').classList.add('hidden');
  document.getElementById('screen-prep').classList.remove('hidden');
  renderDifficultyButtons();
  renderPrepCards();
}
