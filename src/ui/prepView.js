/** 戰前組隊與難度選擇畫面。 */
import { battleState, prepState } from '../core/state.js';
import { startNewCampaign } from '../core/campaignState.js';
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
  prepState.activeHeroIds = prepState.partySize === 6
    ? ['fighter', 'wizard', 'cleric', 'rogue', 'bard', 'ranger']
    : ['fighter', 'wizard', 'cleric', 'rogue'];
  prepState.selectedSkills = {};
  HERO_TEMPLATES.forEach(h => {
    prepState.selectedSkills[h.id] = [...h.defaultSkills];
  });
  renderPrepCards();
  showToast(prepState.partySize === 6
    ? '已套用六人推薦陣容！'
    : '已套用預設經典四人陣容（戰士、法師、牧師、盜賊）！');
}

export function selectPartySize(size) {
  if (![4, 6].includes(size)) return;
  prepState.partySize = size;
  if (prepState.activeHeroIds.length > size) {
    prepState.activeHeroIds = prepState.activeHeroIds.slice(0, size);
  }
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
  playSfx('click');
  const idx = prepState.activeHeroIds.indexOf(heroId);
  if (idx >= 0) {
    if (prepState.activeHeroIds.length <= 1) {
      showToast('至少需要保留 1 名冒險者出戰！');
      return;
    }
    prepState.activeHeroIds.splice(idx, 1);
  } else {
    if (prepState.activeHeroIds.length >= prepState.partySize) {
      showToast(`目前編制最多 ${prepState.partySize} 人，請先調整小隊規模或取消一位！`);
      return;
    }
    prepState.activeHeroIds.push(heroId);
  }
  renderPrepCards();
}

export function toggleSkillSelection(heroId, skillId) {
  playSfx('click');
  if (!prepState.selectedSkills[heroId]) {
    const tpl = HERO_TEMPLATES.find(h => h.id === heroId);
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
  const isFull = prepState.activeHeroIds.length === prepState.partySize;
  counter.textContent = `出戰小隊：${prepState.activeHeroIds.length} / ${prepState.partySize} 人`;
  startBtn.disabled = !isFull;
  startBtn.classList.toggle('opacity-50', !isFull);

  grid.innerHTML = '';
  HERO_TEMPLATES.forEach(tpl => {
    const isSelected = prepState.activeHeroIds.includes(tpl.id);
    const pickedSkills = prepState.selectedSkills[tpl.id] || tpl.defaultSkills;

    const card = document.createElement('div');
    card.className = `fantasy-panel rounded-2xl p-4 flex flex-col justify-between transition ${
      isSelected ? 'ring-2 ring-amber-400/80 border-amber-400' : 'opacity-80 hover:opacity-100'
    }`;

    const skillsHtml = tpl.skills.map(sk => {
      const on = pickedSkills.includes(sk.id);
      const costLabel = sk.spellLevel ? `${sk.spellLevel}環` : sk.isBonusAction ? '附贈' : sk.isFreeAction ? '自由' : '主要';
      return `
        <button type="button" data-skill-btn="1" class="w-full px-2.5 py-1.5 rounded-xl border text-left text-xs flex items-center justify-between gap-1.5 transition ${
          on ? 'bg-amber-500/20 border-amber-400 text-white font-bold' : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:border-slate-600'
        }">
          <span class="truncate"><i class="fa-solid ${sk.icon} mr-1.5 text-amber-400"></i>${sk.name}</span>
          <span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-950/80 text-amber-300 shrink-0">${costLabel}</span>
        </button>
      `;
    }).join('');

    card.innerHTML = `
      <div>
        <div class="flex items-start justify-between gap-2 mb-3">
          <div class="flex items-center gap-2.5">
            <div class="w-10 h-10 rounded-xl bg-gradient-to-br ${tpl.tokenBg} border flex items-center justify-center text-white text-base shadow">
              <i class="fa-solid ${tpl.icon}"></i>
            </div>
            <div>
              <h3 class="font-bold text-white text-sm">${tpl.name}</h3>
              <div class="text-[11px] text-amber-300/90">${tpl.className}</div>
            </div>
          </div>
          <button type="button" onclick="toggleHeroSelection('${tpl.id}')" class="px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
            isSelected ? 'bg-amber-500 text-slate-950 border-amber-300' : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-amber-400'
          }">
            ${isSelected ? '✓ 已入隊' : '+ 加入隊伍'}
          </button>
        </div>
        <div class="flex flex-wrap gap-1.5 text-[11px] text-slate-300 mb-3 bg-slate-950/70 p-2 rounded-xl border border-slate-800/80">
          <span>HP <b>${tpl.maxHp}</b></span>
          <span>·</span>
          <span>AC <b>${tpl.ac}</b></span>
          <span>·</span>
          <span>移動 <b>${tpl.move}格</b></span>
          <span>·</span>
          <span class="text-amber-300">${tpl.roleTag}</span>
        </div>
        <div class="text-[11px] text-slate-400 mb-1.5 flex items-center justify-between">
          <span>選擇能力／法術 (${pickedSkills.length}/3)</span>
          <span>長按查看規則資料</span>
        </div>
        <div class="space-y-1.5">${skillsHtml}</div>
        ${(tpl.classFeatures || []).length ? `<div class="mt-3 pt-2 border-t border-slate-800 text-[11px] text-slate-300"><div class="font-bold text-amber-300 mb-1">職業／子職業特性</div>${tpl.classFeatures.map(feature => `<p class="mb-1">${feature}</p>`).join('')}</div>` : ''}
      </div>
    `;

    const skillBtns = card.querySelectorAll('[data-skill-btn="1"]');
    skillBtns.forEach((btn, idx) => {
      const sk = tpl.skills[idx];
      bindLongPress(
        btn,
        () => toggleSkillSelection(tpl.id, sk.id),
        () => openSkillDetailModal(tpl.name, sk)
      );
    });

    grid.appendChild(card);
  });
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
  startNewCampaign(prepState.activeHeroIds, prepState.selectedSkills, selectedLegacyItem);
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
