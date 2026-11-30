import { startBattle } from '../core/combat.js';
import { advancePartyLevel, getLevelUpSummary } from '../core/levelUp.js';
import {
  beginNextAct,
  campaignState,
  executeShortRest,
  startNewCampaign,
  syncPartyFromBattle
} from '../core/campaignState.js';
import { battleState, prepState } from '../core/state.js';
import { closeCampaignShopModal, openCampaignShopModal } from './modals.js';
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
let shopSelectedHeroId = null;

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
    const hpPercent = Math.max(0, Math.min(100, Math.round(member.hp / member.maxHp * 100)));
    const hpColor = hpPercent <= 25 ? 'bg-rose-400' : hpPercent <= 55 ? 'bg-amber-400' : 'bg-emerald-400';
    const slots = member.spellSlots
      ? Object.entries(member.spellSlots)
        .map(([level, current]) => `${level}環 ${current}/${member.maxSpellSlots?.[level] ?? current}`)
        .join(' · ')
      : '';
    const resource = member.resourcePool
      ? `${member.resourcePool.name} ${member.resourcePool.current}/${member.maxResourcePool}`
      : '';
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
          <span class="text-[11px] font-bold text-slate-200">${member.hp}/${member.maxHp}</span>
        </div>
        <div class="h-1.5 rounded-full bg-slate-800 overflow-hidden mt-2">
          <div class="${hpColor} h-full transition-all" style="width:${hpPercent}%"></div>
        </div>
        <div class="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-[10px] text-slate-400">
          ${slots ? `<span><i class="fa-solid fa-wand-sparkles text-indigo-300 mr-1"></i>${slots}</span>` : ''}
          ${resource ? `<span><i class="fa-solid fa-gem text-amber-300 mr-1"></i>${resource}</span>` : ''}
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
    `隊伍 Lv.${campaignState.level} · ${campaignState.partySize} 人編制；生命、法術位與職業資源會延續至下一場戰鬥。`;
  document.getElementById('campaign-gold').textContent = campaignState.gold;
  document.getElementById('campaign-short-rests').textContent = campaignState.shortRests;
  document.getElementById('campaign-short-rest-cap').textContent = campaignState.maxShortRests;
  document.getElementById('btn-campaign-short-rest').disabled = campaignState.shortRests <= 0;
  document.getElementById('btn-campaign-short-rest').classList.toggle('opacity-50', campaignState.shortRests <= 0);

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
    shopSelectedHeroId = campaignState.party.find(member =>
      member.spellSlots && (member.spellSlots[1] || 0) < (member.maxSpellSlots?.[1] || 0)
    )?.id || null;
    renderShopContent();
    openCampaignShopModal();
  }
}

function renderShopContent() {
  document.getElementById('shop-gold').textContent = campaignState.gold;
  const targets = campaignState.party.filter(member =>
    member.spellSlots && (member.spellSlots[1] || 0) < (member.maxSpellSlots?.[1] || 0)
  );
  const content = document.getElementById('campaign-shop-content');
  const targetOptions = targets.length
    ? targets.map(member => `<option value="${member.id}" ${member.id === shopSelectedHeroId ? 'selected' : ''}>${member.name}（${member.spellSlots[1] || 0}/${member.maxSpellSlots[1]}）</option>`).join('')
    : '<option value="">全隊一環法術位已滿</option>';

  content.innerHTML = `
    <div class="rounded-xl border border-emerald-500/30 bg-slate-950/70 p-3">
      <div class="flex items-center justify-between gap-2">
        <div>
          <div class="text-sm font-bold text-white">全隊治療藥水</div>
          <p class="text-[11px] text-slate-400 mt-1">全隊每名隊友恢復 12 HP（不超過生命值上限）。</p>
        </div>
        <button type="button" data-buy="healing" class="shrink-0 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 px-3 py-2 text-xs font-black text-white" ${campaignState.gold < 30 ? 'disabled' : ''}>30 G 購買</button>
      </div>
    </div>
    <div class="rounded-xl border border-indigo-500/30 bg-slate-950/70 p-3">
      <div class="text-sm font-bold text-white">奧術恢復藥劑</div>
      <p class="text-[11px] text-slate-400 mt-1">為一名隊友恢復 1 個一環法術位。</p>
      <div class="flex flex-col sm:flex-row gap-2 mt-2">
        <select id="shop-spell-target" class="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 text-xs text-white" ${targets.length ? '' : 'disabled'}>${targetOptions}</select>
        <button type="button" data-buy="arcane" class="rounded-lg bg-indigo-700 hover:bg-indigo-600 disabled:opacity-40 px-3 py-2 text-xs font-black text-white" ${campaignState.gold < 45 || !targets.length ? 'disabled' : ''}>45 G 購買</button>
      </div>
    </div>
  `;
  content.querySelector('#shop-spell-target')?.addEventListener('change', event => {
    shopSelectedHeroId = event.target.value || null;
  });
  content.querySelector('[data-buy="healing"]')?.addEventListener('click', purchasePartyHealing);
  content.querySelector('[data-buy="arcane"]')?.addEventListener('click', purchaseArcanePotion);
}

function purchasePartyHealing() {
  if (campaignState.gold < 30) return showToast('金幣不足，無法購買治療藥水。');
  campaignState.gold -= 30;
  campaignState.party.forEach(member => {
    member.hp = Math.min(member.maxHp, member.hp + 12);
  });
  playSfx('heal');
  showToast('已購買全隊治療藥水：隊友各恢復 12 HP。');
  renderCampaignMap();
  renderShopContent();
}

function purchaseArcanePotion() {
  const member = campaignState.party.find(candidate => candidate.id === shopSelectedHeroId);
  if (campaignState.gold < 45) return showToast('金幣不足，無法購買奧術恢復藥劑。');
  if (!member?.spellSlots || (member.spellSlots[1] || 0) >= (member.maxSpellSlots?.[1] || 0)) {
    return showToast('請選擇仍有已消耗一環法術位的隊友。');
  }
  campaignState.gold -= 45;
  member.spellSlots[1] += 1;
  playSfx('heal');
  showToast(`已為【${member.name}】恢復 1 個一環法術位。`);
  renderCampaignMap();
  renderShopContent();
}

export function renderCampaignMap() {
  renderMapHeader();
  renderPartyCards();
  renderMapNodes();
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
  renderCampaignMap();
}

export function claimCampaignReward() {
  const reward = campaignState.pendingReward;
  if (!reward) {
    showToast('目前沒有待領取的戰鬥獎勵。');
    return;
  }
  syncPartyFromBattle(battleState.units, reward.gold);
  const node = findNode(reward.nodeId);
  if (node) markNodeComplete(node);
  campaignState.pendingReward = null;
  if (node?.type === 'boss') {
    if (campaignState.act < 3) {
      const nextLevel = campaignState.level + 1;
      const levelSummary = getLevelUpSummary(campaignState.party, nextLevel);
      advancePartyLevel(campaignState.party, nextLevel);
      campaignState.level = nextLevel;
      campaignState.shortRests = Math.min(campaignState.maxShortRests, campaignState.shortRests + 1);
      beginNextAct();
      showToast(`第 ${campaignState.act - 1} 幕完成！全隊升至 Lv.${nextLevel}，完成長休並進入第 ${campaignState.act} 幕。${levelSummary.join('；')}`);
    } else {
      campaignState.isComplete = true;
    }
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

export function startNewExpedition() {
  const heroIds = campaignState.party.map(member => member.id);
  const selectedSkills = Object.fromEntries(campaignState.party.map(member => [member.id, [...member.selectedSkills]]));
  prepState.activeHeroIds = [...heroIds];
  prepState.selectedSkills = selectedSkills;
  startNewCampaign(heroIds, selectedSkills);
  renderCampaignMap();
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

export function endCampaign() {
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
  campaignState.pendingReward = null;
  campaignState.isComplete = false;
  prepState.partySize = 4;
  prepState.activeHeroIds = ['fighter', 'wizard', 'cleric', 'rogue'];
  prepState.selectedSkills = {};
  showToast('遠征已結束。');
}

export function initializeCampaignMapUI() {
  document.getElementById('btn-campaign-short-rest')?.addEventListener('click', useCampaignShortRest);
}
