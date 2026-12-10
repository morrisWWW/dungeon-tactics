/** 戰前組隊與難度選擇畫面（方案二：戰術一頁全覽「英雄檔案」風 · GBA 復古像素 PC HUD）。 */
import { battleState, prepState } from '../core/state.js';
import { cancelPendingRollResolution } from '../core/combat.js';
import { startNewCampaign } from '../core/campaignState.js';
import {
  createHeroSlotId,
  deleteCustomHero,
  getBaseHeroId,
  getHeroTemplate,
  loadCustomHeroes
} from '../core/customHeroes.js';
import { DIFFICULTY_PRESETS } from '../data/constants.js';
import {
  RACES,
  calculateArmorClass,
  getArmorsForClass,
  getDefaultArmorId,
  getDefaultWeaponLoadout,
  getShieldsForClass,
  getWeaponsForClass
} from '../data/characterOptions.js';
import {
  ARCANE_TRICKSTER_SCHOOLS,
  SPELL_SCHOOL_LABELS,
  getCantripSelectionLimit,
  getClassSkillOptions,
  getDefaultFightingStyleId,
  getDefaultMultiChoiceIds,
  getDefaultSubclassChoiceIds,
  getDefaultSubclassId,
  getFighterSelectionValidation,
  getSpellSelectionLimit,
  getSubclass,
  getSubclassOptions,
  getSubclassSpellValidation,
  isCantripSkill,
  isSpellSkill,
  sortSkillsBySpellLevel
} from '../data/classRules.js';
import { HERO_TEMPLATES } from '../data/heroes.js';
import { formatItemBonuses } from '../data/items.js';
import { loadVaultItems, removeVaultItem } from '../core/legacyVault.js';
import { playSfx } from './audio.js';
import { showToast } from './hudView.js';
import { bindLongPress, openSkillDetailModal } from './modals.js';
import { buildPixelSpriteImgHtml } from './pixelSprites.js';
import { buildLayeredPortraitImgHtml } from './pixelPortraits.js';

const SLOT_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

const CLASS_AURA_COLORS = {
  barbarian: 'rgba(239, 68, 68, 0.6)',
  fighter: 'rgba(56, 189, 248, 0.58)',
  paladin: 'rgba(250, 204, 21, 0.65)',
  ranger: 'rgba(52, 211, 153, 0.58)',
  rogue: 'rgba(167, 139, 250, 0.55)',
  monk: 'rgba(251, 146, 60, 0.6)',
  wizard: 'rgba(96, 165, 250, 0.65)',
  sorcerer: 'rgba(232, 121, 249, 0.6)',
  warlock: 'rgba(168, 85, 247, 0.62)',
  cleric: 'rgba(254, 240, 138, 0.62)',
  druid: 'rgba(132, 204, 22, 0.58)',
  bard: 'rgba(244, 114, 182, 0.6)'
};

const CLASS_TACTICAL_BLURBS = {
  barbarian: '高血量狂暴減傷前排，善用魯莽攻擊與重武器撕裂敵陣。',
  fighter: '全能鋼鐵前線，憑藉回氣、動作如潮與武器專精掌控戰局。',
  paladin: '重甲聖盾守護者，以至聖斬爆發與聖療續航穩固防線。',
  ranger: '精準獵手，結合獵人印記、遠程箭術與自然控場壓制敵軍。',
  rogue: '高機動靈巧刺客，靈活運用靈巧動作走位觸發高倍率偷襲。',
  monk: '無甲高移速武道家，透過真氣疾風連擊與閃避穿梭戰場。',
  wizard: '奧術全能施法者，擁有最廣法術書，精於範圍轟炸與戰術控場。',
  sorcerer: '天賦異稟的魔網操縱者，藉超魔強化瞬發或雙重法術輸出。',
  warlock: '短休即回滿法術位的契約施法者，以魔能爆與祈喚穩定壓制。',
  cleric: '神聖中堅，兼顧群體增益、即時治療與光耀／領域法術支援。',
  druid: '自然化身，可切換荒野形態前排承傷，或施展地形控制與治療。',
  bard: '戰場指揮官，以激勵骰、減益控制與緊急治療全面強化小隊。'
};

const CHOICE_GROUP_LABELS = {
  totemSpirit: '圖騰精魂',
  hunterPrey: '獵人獵物',
  beastCompanion: '野獸夥伴',
  landTerrain: '大地結社地形',
  dragonAncestry: '龍族先祖',
  pactBoon: '魔契恩賜',
  familiarForm: '魔寵形態',
  fightingStyle: '戰鬥風格'
};

let selectedPrepSlotIndex = 0;
let hasInitializedDefaultParty = false;
let currentDefaultInspectorHtml = '';

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function formatMod(mod) {
  const n = Number(mod) || 0;
  return n >= 0 ? `+${n}` : `${n}`;
}

function getShortHeroName(name = '') {
  return String(name).split(' · ')[0].trim() || '未命名';
}

function getShortClassName(tpl) {
  if (!tpl) return '未選擇';
  return String(tpl.className || '').replace(/\s*Lv\.\d+.*$/i, '').trim() || tpl.classId || '';
}

function shortenTileLabel(name = '') {
  const cleaned = String(name).replace(/（.*?）|\(.*?\)/g, '').trim();
  return cleaned.length > 6 ? `${cleaned.slice(0, 6)}…` : cleaned;
}

function getSkillActionCostText(sk) {
  if (!sk) return '主要';
  if (sk.type === 'passive') return '被動';
  if (sk.maneuverMovement) return '移動中';
  if (sk.isReaction) return '反應';
  if (sk.requiresActionAndBonusAction) return '主+附';
  if (sk.isBonusAction) return '附贈';
  if (sk.isFreeAction) return '自由';
  return '主要';
}

function getSkillLevelBadge(sk) {
  if (!sk) return '技';
  if (sk.isCantrip && !sk.isKiSpell) return '0環';
  if (!sk.isKiSpell && !sk.isInvocationFeature && sk.spellLevel) return `${sk.spellLevel}環`;
  if (sk.isRacial) return '種族';
  if (sk.isCoreFeature && sk.subclassId) return '子職';
  if (sk.isCoreFeature) return '核心';
  if (sk.fighterChoiceGroup === 'battleMasterManeuver') return '戰技';
  if (sk.sorcererChoiceGroup === 'metamagic') return '超魔';
  if (sk.warlockChoiceGroup === 'invocation') return '祈喚';
  return getSkillActionCostText(sk);
}

function getSkillAccentClass(sk) {
  if (!sk) return 'hotbar-accent-amber';
  if (sk.type === 'heal' || sk.type === 'mass_heal' || sk.type === 'lay_on_hands') return 'hotbar-accent-emerald';
  if (sk.isCantrip) return 'hotbar-accent-sky';
  if (sk.spellLevel === 2) return 'hotbar-accent-purple';
  if (sk.spellLevel === 1) return 'hotbar-accent-indigo';
  if (sk.isReaction) return 'hotbar-accent-fuchsia';
  if (sk.isBonusAction) return 'hotbar-accent-orange';
  if (sk.type === 'passive') return 'hotbar-accent-slate';
  return 'hotbar-accent-amber';
}

function formatSkillRangeText(sk) {
  if (!sk) return '';
  if (sk.targetSelfOnly || sk.range === 0) return '自身';
  if (Number.isFinite(sk.range)) return `${sk.range} 格 (${sk.range * 5} 呎)`;
  return '';
}

function formatSkillDamageOrSave(sk) {
  if (!sk) return '';
  const parts = [];
  if (sk.diceCount && sk.diceSides) {
    parts.push(`${sk.diceCount}d${sk.diceSides}${sk.dmgMod ? (sk.dmgMod > 0 ? `+${sk.dmgMod}` : sk.dmgMod) : ''}${sk.dmgType ? ` ${sk.dmgType}` : ''}`);
  }
  if (sk.saveStat) {
    parts.push(`${String(sk.saveStat).toUpperCase()} 豁免${sk.halfOnSave ? ' (過半)' : ''}`);
  }
  if (sk.aoeShape) {
    const shapeNames = {
      radius1: '5呎半徑',
      radius2: '10呎半徑',
      radius3: '15-20呎半徑',
      cone15: '15呎錐形',
      cube15_self: '15呎立方',
      cube20: '20呎方形',
      line30: '30呎直線'
    };
    if (shapeNames[sk.aoeShape]) parts.push(shapeNames[sk.aoeShape]);
  }
  if (sk.concentration) parts.push('專注');
  return parts.join(' · ');
}

function buildInspectorHtml({ title, badges = [], subtitle = '', desc = '' }) {
  const badgesHtml = badges
    .filter(Boolean)
    .map(b => `<span class="px-1.5 py-0.5 bg-slate-950/90 border border-amber-400/45 text-[10px] font-mono-retro font-bold text-amber-200 shrink-0">${escapeHtml(b)}</span>`)
    .join('');
  return `
    <div class="flex items-center justify-between gap-2 min-w-0">
      <div class="flex items-center gap-1.5 min-w-0">
        <span class="font-bold text-xs text-amber-200 truncate">${escapeHtml(title)}</span>
        ${subtitle ? `<span class="text-[10px] text-sky-300 font-mono-retro shrink-0">${escapeHtml(subtitle)}</span>` : ''}
      </div>
      <div class="flex items-center gap-1 shrink-0 overflow-hidden">${badgesHtml}</div>
    </div>
    <p class="text-[11px] text-slate-200 leading-snug mt-1 line-clamp-2">${escapeHtml(desc || '滑鼠懸停於任意武器、護甲、職業特性或技能格以檢視完整 5e 規則。')}</p>
  `;
}

function setDetailInspector(payload) {
  const el = document.getElementById('prep-detail-inspector');
  if (!el) return;
  if (!payload) {
    el.innerHTML = currentDefaultInspectorHtml;
    return;
  }
  el.innerHTML = buildInspectorHtml(payload);
}

function bindInspectorHover(element, payload) {
  if (!element || !payload) return;
  element.addEventListener('mouseenter', () => setDetailInspector(payload));
  element.addEventListener('focus', () => setDetailInspector(payload));
  element.addEventListener('mouseleave', () => setDetailInspector(null));
  element.addEventListener('blur', () => setDetailInspector(null));
}

function updateVaultDifficultyBadge() {
  const badge = document.getElementById('prep-vault-diff-badge');
  if (!badge) return;
  const preset = DIFFICULTY_PRESETS[prepState.difficulty] || DIFFICULTY_PRESETS.normal;
  const diffShort = String(preset.label || '普通').replace(/難度$/, '');
  const vaultCount = prepState.selectedLegacyUid ? 1 : 0;
  badge.textContent = `${diffShort} · 寶庫${vaultCount}/1`;
}

/* =====================================================================
   難度、寶庫與法術書彈窗控制
   ===================================================================== */
export function selectDifficulty(diff) {
  if (!DIFFICULTY_PRESETS[diff]) return;
  playSfx('click');
  prepState.difficulty = diff;
  renderDifficultyButtons();
  updateVaultDifficultyBadge();
  showToast(`已切換至【${DIFFICULTY_PRESETS[diff].label}】：${DIFFICULTY_PRESETS[diff].desc}`);
}

export function renderDifficultyButtons() {
  const buttons = document.querySelectorAll('.diff-btn');
  buttons.forEach(btn => {
    const isSelected = btn.getAttribute('data-diff') === prepState.difficulty;
    btn.className = `diff-btn px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
      isSelected
        ? 'bg-amber-500 text-slate-950 shadow font-black'
        : 'text-slate-300 hover:bg-slate-800'
    }`;
  });
  const preset = DIFFICULTY_PRESETS[prepState.difficulty] || DIFFICULTY_PRESETS.normal;
  const badge = document.getElementById('prep-enemy-badge');
  if (badge) {
    badge.textContent = preset.badge || `敵軍：${preset.enemies.length} 隻怪物`;
  }
  updateVaultDifficultyBadge();
}

export function openPrepDifficultyVaultModal() {
  playSfx('click');
  renderDifficultyButtons();
  renderLegacyVault();
  document.getElementById('prep-difficulty-vault-modal')?.classList.remove('hidden');
}

export function closePrepDifficultyVaultModal() {
  document.getElementById('prep-difficulty-vault-modal')?.classList.add('hidden');
  updateVaultDifficultyBadge();
}

export function openPrepSpellPickerModal(slotIndex = selectedPrepSlotIndex) {
  if (Number.isInteger(slotIndex)) {
    selectedPrepSlotIndex = Math.max(0, Math.min(prepState.partySize - 1, slotIndex));
  }
  const slotId = prepState.heroSlots[selectedPrepSlotIndex];
  if (!slotId) return;
  playSfx('click');
  renderSpellPickerModalContent();
  document.getElementById('prep-spell-picker-modal')?.classList.remove('hidden');
}

export function closePrepSpellPickerModal() {
  document.getElementById('prep-spell-picker-modal')?.classList.add('hidden');
}

export function selectPrepSlot(slotIndex) {
  if (!Number.isInteger(slotIndex)) return;
  const clamped = Math.max(0, Math.min(prepState.partySize - 1, slotIndex));
  if (clamped !== selectedPrepSlotIndex) {
    playSfx('click');
    selectedPrepSlotIndex = clamped;
    renderPrepCards();
  }
}

export function stepPrepSlot(delta) {
  const size = prepState.partySize || 4;
  const next = (selectedPrepSlotIndex + delta + size) % size;
  selectPrepSlot(next);
}

/* =====================================================================
   小隊陣容工具（推薦、隨機、人數切換、傳承寶庫）
   ===================================================================== */
function populateDefaultRecommendedSilently() {
  const recommendedHeroIds = prepState.partySize === 6
    ? ['fighter', 'wizard', 'cleric', 'rogue', 'bard', 'ranger']
    : ['fighter', 'wizard', 'cleric', 'rogue'];
  prepState.heroSlots = Array.from({ length: prepState.partySize }, (_, index) =>
    createHeroSlotId(recommendedHeroIds[index], index)
  );
  prepState.activeHeroIds = [...prepState.heroSlots];
  prepState.selectedSkills = {};
  prepState.selectedSubclasses = {};
  prepState.equipmentChoices = {};
  prepState.heroSlots.forEach(id => {
    const hero = getHeroTemplate(id);
    if (!hero) return;
    prepState.selectedSkills[id] = [...hero.defaultSkills];
    prepState.selectedSubclasses[id] = hero.subclassId || getDefaultSubclassId(hero.classId || hero.id);
  });
}

export function applyRecommendedBuild() {
  playSfx('click');
  hasInitializedDefaultParty = true;
  populateDefaultRecommendedSilently();
  selectedPrepSlotIndex = Math.min(selectedPrepSlotIndex, prepState.partySize - 1);
  renderPrepCards();
  showToast(`已套用 ${prepState.partySize} 人推薦陣容！`);
}

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function isOffensiveOrControlSpell(skill) {
  if (!skill) return false;
  return [
    'attack', 'attack_save', 'eldritch_blast', 'multi_attack', 'auto_hit',
    'save_dmg', 'save_status', 'aoe_save', 'sleep_pool', 'color_spray_pool',
    'flaming_sphere', 'hex_curse', 'spiritual_weapon'
  ].includes(skill.type) || Boolean(skill.diceCount > 0 || skill.saveStat);
}

function buildRandomSkillsForHero(tpl, classId, subclassId) {
  const picked = [];
  const baseOptions = getClassSkillOptions(classId, subclassId, tpl.skills || [], [], [])
    .filter(skill => (!skill.minLevel || skill.minLevel <= 3) && !skill.isCoreFeature);

  /* 1. 戰鬥風格單選 */
  const styles = baseOptions.filter(s => s.fighterChoiceGroup === 'fightingStyle');
  if (styles.length > 0) {
    picked.push(shuffleArray(styles)[0].id);
  }

  /* 2. 子職業單選組 */
  const choiceGroups = new Map();
  baseOptions.forEach(s => {
    if (!s.choiceGroup) return;
    if (!choiceGroups.has(s.choiceGroup)) choiceGroups.set(s.choiceGroup, []);
    choiceGroups.get(s.choiceGroup).push(s);
  });
  choiceGroups.forEach(group => {
    picked.push(shuffleArray(group)[0].id);
  });

  /* 3. 重新取得（含所選單選組解鎖的項目） */
  const options = getClassSkillOptions(classId, subclassId, tpl.skills || [], [], picked)
    .filter(skill => (!skill.minLevel || skill.minLevel <= 3) && !skill.isCoreFeature);

  /* 4. 多選組：戰技×3、超魔×2、魔能祈喚×2 */
  const maneuvers = options.filter(s => s.fighterChoiceGroup === 'battleMasterManeuver');
  if (maneuvers.length > 0) {
    shuffleArray(maneuvers).slice(0, 3).forEach(s => picked.push(s.id));
  }
  const metamagics = options.filter(s => s.sorcererChoiceGroup === 'metamagic');
  if (metamagics.length > 0) {
    shuffleArray(metamagics).slice(0, 2).forEach(s => picked.push(s.id));
  }
  const invocations = options.filter(s => s.warlockChoiceGroup === 'invocation');
  if (invocations.length > 0) {
    shuffleArray(invocations).slice(0, 2).forEach(s => picked.push(s.id));
  }

  /* 5. 戲法（優先至少 1 個攻擊／傷害戲法） */
  const cantripLimit = getCantripSelectionLimit(classId, subclassId);
  const cantripPool = options.filter(s => isCantripSkill(s) && !picked.includes(s.id));
  if (cantripLimit && cantripLimit > 0 && cantripPool.length > 0) {
    const offensiveCantrips = shuffleArray(cantripPool.filter(isOffensiveOrControlSpell));
    const chosenCantrips = [];
    if (offensiveCantrips.length > 0) {
      chosenCantrips.push(offensiveCantrips[0]);
    }
    const restCantrips = shuffleArray(cantripPool.filter(s => !chosenCantrips.some(c => c.id === s.id)));
    for (const c of restCantrips) {
      if (chosenCantrips.length >= cantripLimit) break;
      chosenCantrips.push(c);
    }
    chosenCantrips.forEach(c => picked.push(c.id));
  }

  /* 6. 環階法術（依 07_roster_decisions.md 規則與學派限制） */
  const spellLimit = getSpellSelectionLimit(classId, tpl.stats || {}, 3, subclassId);
  const spellPool = options.filter(s => isSpellSkill(s) && !picked.includes(s.id));
  if (spellLimit > 0 && spellPool.length > 0) {
    const chosenSpells = [];
    if (classId === 'fighter' && subclassId === 'eldritch_knight') {
      const ekPrimary = shuffleArray(spellPool.filter(s => ['abjuration', 'evocation'].includes(s.school)));
      const ekOff = ekPrimary.find(isOffensiveOrControlSpell);
      if (ekOff) chosenSpells.push(ekOff);
      for (const s of ekPrimary) {
        if (chosenSpells.length >= Math.min(2, spellLimit)) break;
        if (!chosenSpells.some(c => c.id === s.id)) chosenSpells.push(s);
      }
    } else if (classId === 'rogue' && subclassId === 'arcane_trickster') {
      const atPool = shuffleArray(spellPool.filter(s => ARCANE_TRICKSTER_SCHOOLS.has(s.school)));
      const atOff = atPool.find(isOffensiveOrControlSpell);
      if (atOff) chosenSpells.push(atOff);
      for (const s of atPool) {
        if (chosenSpells.length >= spellLimit) break;
        if (!chosenSpells.some(c => c.id === s.id)) chosenSpells.push(s);
      }
    } else {
      const offensivePool = shuffleArray(spellPool.filter(isOffensiveOrControlSpell));
      if (offensivePool.length > 0) {
        chosenSpells.push(offensivePool[0]);
      }
    }
    const remainingPool = shuffleArray(spellPool.filter(s =>
      !chosenSpells.some(c => c.id === s.id) &&
      !(classId === 'rogue' && subclassId === 'arcane_trickster' && !ARCANE_TRICKSTER_SCHOOLS.has(s.school))
    ));
    for (const s of remainingPool) {
      if (chosenSpells.length >= spellLimit) break;
      chosenSpells.push(s);
    }
    chosenSpells.forEach(s => picked.push(s.id));
  }

  return picked;
}

export function applyRandomBuild(size = 4) {
  const targetSize = size === 6 ? 6 : 4;
  hasInitializedDefaultParty = true;
  playSfx('dice');
  prepState.partySize = targetSize;
  const chosenTemplates = shuffleArray(HERO_TEMPLATES).slice(0, targetSize);
  prepState.heroSlots = chosenTemplates.map((tpl, index) => createHeroSlotId(tpl.id, index));
  prepState.activeHeroIds = [...prepState.heroSlots];
  prepState.selectedSkills = {};
  prepState.selectedSubclasses = {};
  prepState.equipmentChoices = {};

  const summaryNames = [];
  prepState.heroSlots.forEach((slotId, index) => {
    const tpl = chosenTemplates[index];
    const classId = tpl.classId || tpl.id;
    const subclasses = getSubclassOptions(classId);
    const chosenSub = subclasses.length > 0 ? shuffleArray(subclasses)[0] : null;
    const subclassId = chosenSub?.id || getDefaultSubclassId(classId);
    prepState.selectedSubclasses[slotId] = subclassId;
    prepState.selectedSkills[slotId] = buildRandomSkillsForHero(tpl, classId, subclassId);
    const defaultLoadout = getDefaultWeaponLoadout(classId);
    const defaultArmorId = getDefaultArmorId(classId, subclassId);
    prepState.equipmentChoices[slotId] = {
      mainHand: defaultLoadout.mainHand,
      offHand: defaultLoadout.offHand,
      armorId: defaultArmorId
    };
    summaryNames.push(`${tpl.name.split(' · ')[0]}(${chosenSub?.name?.split(' ')[0] || classId})`);
  });

  selectedPrepSlotIndex = Math.min(selectedPrepSlotIndex, targetSize - 1);
  renderPartySizeButtons();
  renderPrepCards();
  showToast(`🎲 已隨機生成 ${targetSize} 人陣容：${summaryNames.join('、')}！`);
}

export function applyRandomCurrentParty() {
  applyRandomBuild(prepState.partySize);
}

export function selectPartySize(size) {
  if (![4, 6].includes(size)) return;
  playSfx('click');
  hasInitializedDefaultParty = true;
  const prevSize = prepState.partySize;
  prepState.partySize = size;
  const extraDefaults = ['bard', 'ranger'];
  prepState.heroSlots = Array.from({ length: size }, (_, index) => {
    if (prepState.heroSlots[index]) return prepState.heroSlots[index];
    // 從 4 人擴充至 6 人時，自動補上推薦第 5、6 位隊員以利立即檢視與開戰
    if (size === 6 && prevSize === 4 && index >= 4) {
      const heroId = extraDefaults[index - 4];
      const slotId = createHeroSlotId(heroId, index);
      const tpl = getHeroTemplate(slotId);
      if (tpl) {
        prepState.selectedSkills[slotId] = [...tpl.defaultSkills];
        prepState.selectedSubclasses[slotId] = tpl.subclassId || getDefaultSubclassId(tpl.classId || tpl.id);
        return slotId;
      }
    }
    return '';
  });
  prepState.activeHeroIds = prepState.heroSlots.filter(Boolean);
  if (selectedPrepSlotIndex >= size) {
    selectedPrepSlotIndex = size - 1;
  }
  renderPartySizeButtons();
  renderPrepCards();
}

function renderPartySizeButtons() {
  document.querySelectorAll('.party-size-btn').forEach(button => {
    const selected = Number(button.dataset.partySize) === prepState.partySize;
    button.className = `party-size-btn px-2 py-1 text-[11px] font-black transition cursor-pointer ${
      selected ? 'bg-amber-500 text-slate-950 shadow' : 'text-slate-300 hover:bg-slate-800'
    }`;
  });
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
    <label class="flex items-center gap-2 border border-slate-700 bg-slate-950/80 p-2.5 text-xs text-slate-200 cursor-pointer hover:border-amber-400/60">
      <input type="radio" name="legacy-selection" value="" ${prepState.selectedLegacyUid ? '' : 'checked'} class="accent-amber-400">
      <span class="font-bold">不攜帶傳承裝備</span>
    </label>
    ${items.map(item => `
      <div class="flex items-start gap-2 border ${item.uid === prepState.selectedLegacyUid ? 'border-amber-400 bg-amber-950/30' : 'border-amber-400/30 bg-slate-950/80'} p-2.5">
        <input type="radio" name="legacy-selection" value="${escapeHtml(item.uid)}" ${item.uid === prepState.selectedLegacyUid ? 'checked' : ''} class="mt-1 accent-amber-400">
        <span class="min-w-0 flex-1">
          <span class="block text-xs font-bold text-white">${escapeHtml(item.name)}</span>
          <span class="block text-[10px] text-amber-300 mt-0.5">${escapeHtml(formatItemBonuses(item))}</span>
          <span class="block text-[10px] text-slate-400 mt-0.5">${escapeHtml(item.description)}</span>
        </span>
        <button type="button" data-remove-vault="${escapeHtml(item.uid)}" class="shrink-0 bg-rose-950/70 border border-rose-500/40 px-2 py-1 text-[10px] font-bold text-rose-200 hover:bg-rose-900">移除</button>
      </div>
    `).join('')}
  `;
  container.querySelectorAll('[name="legacy-selection"]').forEach(input => {
    input.addEventListener('change', () => selectLegacyVaultItem(input.value));
  });
  container.querySelectorAll('[data-remove-vault]').forEach(button => {
    button.addEventListener('click', () => deleteLegacyVaultItem(button.dataset.removeVault));
  });
  updateVaultDifficultyBadge();
}

export function selectLegacyVaultItem(uid) {
  prepState.selectedLegacyUid = uid || null;
  renderLegacyVault();
  updateVaultDifficultyBadge();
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
  hasInitializedDefaultParty = true;
  selectedPrepSlotIndex = slotIndex;
  if (!heroId) {
    const oldId = prepState.heroSlots[slotIndex];
    if (oldId) {
      delete prepState.selectedSkills[oldId];
      delete prepState.selectedSubclasses[oldId];
      delete prepState.equipmentChoices[oldId];
    }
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
  const previousId = prepState.heroSlots[slotIndex];
  if (previousId && previousId !== instanceId) {
    delete prepState.selectedSkills[previousId];
    delete prepState.selectedSubclasses[previousId];
    delete prepState.equipmentChoices[previousId];
  }
  prepState.heroSlots[slotIndex] = instanceId;
  prepState.selectedSkills[instanceId] = [
    ...(prepState.selectedSkills[instanceId] || hero.defaultSkills)
  ];
  prepState.selectedSubclasses[instanceId] ||= hero.subclassId ||
    getDefaultSubclassId(hero.classId || hero.id);
  getPrepEquipmentChoices(instanceId, hero, hero.classId || hero.id, prepState.selectedSubclasses[instanceId]);
  syncActiveHeroIds();
  renderPrepCards();
}

export function addHeroToFirstOpenSlot(heroId) {
  const hero = getHeroTemplate(heroId);
  if (!hero) {
    showToast('找不到所選冒險者，無法加入隊伍。');
    return;
  }
  hasInitializedDefaultParty = true;
  const openIndex = prepState.heroSlots.findIndex(id => !id);
  const slotIndex = openIndex >= 0 ? openIndex : selectedPrepSlotIndex;
  const instanceId = createHeroSlotId(getBaseHeroId(hero.id), slotIndex);
  const previousId = prepState.heroSlots[slotIndex];
  if (previousId && previousId !== instanceId) {
    delete prepState.selectedSkills[previousId];
    delete prepState.selectedSubclasses[previousId];
    delete prepState.equipmentChoices[previousId];
  }
  prepState.heroSlots[slotIndex] = instanceId;
  prepState.selectedSkills[instanceId] = [...hero.defaultSkills];
  prepState.selectedSubclasses[instanceId] = hero.subclassId ||
    getDefaultSubclassId(hero.classId || hero.id);
  getPrepEquipmentChoices(instanceId, hero, hero.classId || hero.id, prepState.selectedSubclasses[instanceId]);
  selectedPrepSlotIndex = slotIndex;
  syncActiveHeroIds();
  renderPrepCards();
  showToast(openIndex >= 0
    ? `《${hero.name}》已加入冒險者 ${SLOT_LETTERS[slotIndex]} 欄。`
    : `隊伍已滿，已用《${hero.name}》替換冒險者 ${SLOT_LETTERS[slotIndex]} 欄。`);
}

export function toggleSkillSelection(heroId, skillId) {
  playSfx('click');
  if (!prepState.selectedSkills[heroId]) {
    const tpl = getHeroTemplate(heroId);
    prepState.selectedSkills[heroId] = [...(tpl?.defaultSkills || [])];
  }
  const hero = getHeroTemplate(heroId);
  const classId = hero?.classId || hero?.id;
  const subclassId = prepState.selectedSubclasses[heroId] ||
    hero?.subclassId || getDefaultSubclassId(classId);
  const skillOptions = hero
    ? getClassSkillOptions(classId, subclassId, hero.skills || [], [], prepState.selectedSkills[heroId] || [])
    : [];
  prepState.selectedSkills[heroId] = (prepState.selectedSkills[heroId] || hero?.defaultSkills || [])
    .filter(id => skillOptions.some(skill => skill.id === id && !skill.isCoreFeature));
  const list = prepState.selectedSkills[heroId];
  const idx = list.indexOf(skillId);
  if (idx >= 0) {
    list.splice(idx, 1);
  } else {
    const skill = skillOptions.find(candidate => candidate.id === skillId);
    if (skill?.fighterChoiceGroup === 'fightingStyle') {
      const styleIds = skillOptions
        .filter(candidate => candidate.fighterChoiceGroup === 'fightingStyle')
        .map(candidate => candidate.id);
      styleIds.forEach(styleId => {
        const selectedIndex = list.indexOf(styleId);
        if (selectedIndex >= 0) list.splice(selectedIndex, 1);
      });
    }
    if (skill?.choiceGroup) {
      const groupIds = skillOptions
        .filter(candidate => candidate.choiceGroup === skill.choiceGroup)
        .map(candidate => candidate.id);
      groupIds.forEach(groupId => {
        const selectedIndex = list.indexOf(groupId);
        if (selectedIndex >= 0) list.splice(selectedIndex, 1);
      });
    }
    if (skill?.fighterChoiceGroup === 'battleMasterManeuver') {
      const maneuverCount = list.filter(selectedId =>
        skillOptions.some(candidate =>
          candidate.id === selectedId && candidate.fighterChoiceGroup === 'battleMasterManeuver'
        )
      ).length;
      if (maneuverCount >= 3) {
        showToast('戰鬥大師最多選擇三項戰技。');
        return;
      }
    }
    if (skill?.sorcererChoiceGroup === 'metamagic') {
      const metaCount = list.filter(selectedId =>
        skillOptions.some(candidate =>
          candidate.id === selectedId && candidate.sorcererChoiceGroup === 'metamagic'
        )
      ).length;
      if (metaCount >= 2) {
        showToast('術士 Lv.3 最多選擇兩項超魔。');
        return;
      }
    }
    if (skill?.warlockChoiceGroup === 'invocation') {
      const invCount = list.filter(selectedId =>
        skillOptions.some(candidate =>
          candidate.id === selectedId && candidate.warlockChoiceGroup === 'invocation'
        )
      ).length;
      if (invCount >= 2) {
        showToast('邪術師 Lv.3 最多選擇兩項魔能祈喚。');
        return;
      }
    }
    if (skill && isCantripSkill(skill)) {
      const selectedCantripCount = list.filter(selectedId =>
        isCantripSkill(skillOptions.find(candidate => candidate.id === selectedId))
      ).length;
      const cantripLimit = getCantripSelectionLimit(classId, subclassId);
      if (cantripLimit !== null && selectedCantripCount >= cantripLimit) {
        const label = classId === 'fighter' && subclassId === 'eldritch_knight'
          ? '奧法騎士'
          : classId === 'rogue' && subclassId === 'arcane_trickster'
            ? '詭術師'
            : classId === 'druid' && subclassId === 'land'
              ? '大地結社德魯伊'
              : { wizard: '法師', sorcerer: '術士', warlock: '邪術師', bard: '吟遊詩人', cleric: '牧師', druid: '德魯伊' }[classId] || '此職業';
        showToast(`${label}最多選擇 ${cantripLimit} 個戲法。`);
        return;
      }
    }
    if (skill && isSpellSkill(skill)) {
      const selectedSpellCount = list.filter(selectedId =>
        isSpellSkill(skillOptions.find(candidate => candidate.id === selectedId))
      ).length;
      const spellLimit = getSpellSelectionLimit(classId, hero.stats, 3, subclassId);
      if (spellLimit > 0 && selectedSpellCount >= spellLimit) {
        showToast(`此職業 Lv.3 最多選擇 ${spellLimit} 個已知／準備法術。`);
        return;
      }
    }
    list.push(skillId);
  }
  renderPrepCards();
  const pickerModal = document.getElementById('prep-spell-picker-modal');
  if (pickerModal && !pickerModal.classList.contains('hidden')) {
    renderSpellPickerModalContent();
  }
}

function selectSingleChoiceOption(heroId, nextSkillId) {
  if (!heroId || !nextSkillId) return;
  const list = prepState.selectedSkills[heroId] || [];
  if (list.includes(nextSkillId)) return;
  toggleSkillSelection(heroId, nextSkillId);
}

export function selectSubclassForHero(heroId, subclassId) {
  const hero = getHeroTemplate(heroId);
  if (!hero) return;
  const classId = hero.classId || hero.id;
  if (!getSubclass(classId, subclassId)) {
    showToast('所選子職業不屬於此職業。');
    return;
  }
  playSfx('click');
  prepState.selectedSubclasses[heroId] = subclassId;
  const currentSkills = prepState.selectedSkills[heroId] || [];
  const validOptions = getClassSkillOptions(classId, subclassId, hero.skills || [], [], currentSkills);
  const validSkillIds = new Set(validOptions.map(skill => skill.id));
  const nextSkills = currentSkills.filter(skillId => validSkillIds.has(skillId));
  // 切換至奧法騎士或詭術師時自動推薦一組符合學派規範的初始戲法與 1 環法術
  if (classId === 'fighter' && subclassId === 'eldritch_knight' &&
    !nextSkills.some(id => isSpellSkill(validOptions.find(s => s.id === id)))) {
    ['fire_bolt', 'shocking_grasp', 'shield', 'magic_missile', 'burning_hands'].forEach(id => {
      if (validSkillIds.has(id) && !nextSkills.includes(id)) nextSkills.push(id);
    });
  }
  if (classId === 'rogue' && subclassId === 'arcane_trickster' &&
    !nextSkills.some(id => isSpellSkill(validOptions.find(s => s.id === id)))) {
    ['fire_bolt', 'ray_of_frost', 'tashas_laughter', 'sleep', 'color_spray'].forEach(id => {
      if (validSkillIds.has(id) && !nextSkills.includes(id)) nextSkills.push(id);
    });
  }
  prepState.selectedSkills[heroId] = nextSkills;
  getPrepEquipmentChoices(heroId, hero, classId, subclassId);
  renderPrepCards();
}

function getPrepEquipmentChoices(heroId, hero, classId, subclassId) {
  const selectedIds = prepState.selectedSkills[heroId] || hero?.defaultSkills || [];
  const savedChoice = prepState.equipmentChoices[heroId];
  if (savedChoice) {
    if (!getWeaponsForClass(classId, subclassId, selectedIds)
      .some(weapon => weapon.id === savedChoice.mainHand)) {
      savedChoice.mainHand = getDefaultWeaponLoadout(classId).mainHand;
      savedChoice.offHand = '';
    }
    if (!getArmorsForClass(classId, subclassId)
      .some(armor => armor.id === savedChoice.armorId)) {
      savedChoice.armorId = getDefaultArmorId(classId, subclassId);
    }
    if (!getPrepOffhandOptions(classId, subclassId, savedChoice.mainHand, selectedIds)
      .some(option => option.id === savedChoice.offHand)) {
      savedChoice.offHand = '';
    }
    return savedChoice;
  }

  const customChoice = hero.equipmentChoices || {};
  const defaultWeapons = getDefaultWeaponLoadout(classId);
  const weaponOptions = getWeaponsForClass(classId, subclassId, selectedIds);
  const mainHand = weaponOptions.some(weapon => weapon.id === customChoice.weaponId)
    ? customChoice.weaponId
    : defaultWeapons.mainHand;
  const armorOptions = getArmorsForClass(classId, subclassId);
  const armorId = armorOptions.some(armor => armor.id === customChoice.armorId)
    ? customChoice.armorId
    : getDefaultArmorId(classId, subclassId);
  const defaultOffhand = Object.prototype.hasOwnProperty.call(customChoice, 'shieldId')
    ? customChoice.shieldId || ''
    : defaultWeapons.offHand;
  const choice = {
    mainHand,
    offHand: getPrepOffhandOptions(classId, subclassId, mainHand, selectedIds)
      .some(option => option.id === defaultOffhand) ? defaultOffhand : '',
    armorId
  };
  prepState.equipmentChoices[heroId] = choice;
  return choice;
}

function getPrepOffhandOptions(classId, subclassId, mainHand, selectedIds = []) {
  const weapons = getWeaponsForClass(classId, subclassId, selectedIds);
  const mainWeapon = weapons.find(weapon => weapon.id === mainHand);
  if (!mainWeapon) return [];
  if (mainWeapon.handedness === 'two') {
    return [{ id: '', name: '雙手武器（無法裝備副手）' }];
  }
  const options = [
    { id: '', name: '空手（單手／靈用雙持）' },
    ...getShieldsForClass(classId, subclassId),
    ...(mainWeapon.light
      ? weapons.filter(weapon =>
          weapon.light && !weapon.ranged && weapon.handedness === 'one'
        )
      : [])
  ];
  return options.filter((option, index) => options.findIndex(item => item.id === option.id) === index);
}

export function updateEquipmentChoice(heroId, key, value) {
  const hero = getHeroTemplate(heroId);
  if (!hero) return;
  playSfx('click');
  const classId = hero.classId || hero.id;
  const subclassId = prepState.selectedSubclasses[heroId] || hero.subclassId ||
    getDefaultSubclassId(classId);
  const choice = getPrepEquipmentChoices(heroId, hero, classId, subclassId);
  choice[key] = value;
  const selectedIds = prepState.selectedSkills[heroId] || hero.defaultSkills || [];
  if (key === 'mainHand' && !getPrepOffhandOptions(classId, subclassId, value, selectedIds)
    .some(option => option.id === choice.offHand)) {
    choice.offHand = '';
  }
  renderPrepCards();
}

/* =====================================================================
   欄位規則正規化與驗證分析（每個欄位皆完整同步，保證與戰鬥引擎 100% 一致）
   ===================================================================== */
function analyzeSlot(slotIndex) {
  const slotId = prepState.heroSlots[slotIndex] || '';
  const tpl = slotId ? getHeroTemplate(slotId) : null;
  if (!tpl) {
    return {
      slotIndex,
      slotId: '',
      tpl: null,
      hasWarning: true,
      hasInvalidSpellSelection: false,
      hasInvalidEquipment: false
    };
  }
  const sourceHeroId = tpl.sourceHeroId || tpl.id || '';
  const isCustom = Boolean(tpl.isCustom);
  const classId = tpl.classId || tpl.id;
  const selectedSubclassId = prepState.selectedSubclasses[slotId] || tpl.subclassId || getDefaultSubclassId(classId);
  const selectedSubclass = getSubclass(classId, selectedSubclassId);
  const rawPicked = prepState.selectedSkills[slotId] || tpl.defaultSkills || [];
  const allSkillOptions = getClassSkillOptions(classId, selectedSubclassId, tpl.skills || [], [], rawPicked);
  const isArcaneTrickster = classId === 'rogue' && selectedSubclassId === 'arcane_trickster';
  const selectableSkills = sortSkillsBySpellLevel(
    allSkillOptions.filter(skill => {
      if (skill.isRacial || skill.isCoreFeature) return false;
      if (isArcaneTrickster && isSpellSkill(skill)) {
        return ARCANE_TRICKSTER_SCHOOLS.has(skill.school || skill.spellSchool);
      }
      return true;
    })
  );
  const selectableSkillIds = new Set(selectableSkills.map(skill => skill.id));
  const pickedSkills = rawPicked.filter(skillId => selectableSkillIds.has(skillId));

  const defaultStyleId = getDefaultFightingStyleId(classId);
  if (defaultStyleId && !pickedSkills.some(skillId =>
    selectableSkills.some(skill => skill.id === skillId && skill.fighterChoiceGroup === 'fightingStyle')
  )) {
    pickedSkills.push(defaultStyleId);
  }
  getDefaultSubclassChoiceIds(classId, selectedSubclassId).forEach(defaultChoiceId => {
    const choiceSkill = selectableSkills.find(skill => skill.id === defaultChoiceId);
    if (choiceSkill?.choiceGroup && !pickedSkills.some(id =>
      selectableSkills.some(skill => skill.id === id && skill.choiceGroup === choiceSkill.choiceGroup)
    )) {
      pickedSkills.push(defaultChoiceId);
    }
  });
  const defaultMultiIds = getDefaultMultiChoiceIds(classId, selectedSubclassId);
  if (defaultMultiIds.length) {
    const groupKey = classId === 'fighter'
      ? 'fighterChoiceGroup'
      : classId === 'sorcerer'
        ? 'sorcererChoiceGroup'
        : 'warlockChoiceGroup';
    const groupName = classId === 'fighter'
      ? 'battleMasterManeuver'
      : classId === 'sorcerer'
        ? 'metamagic'
        : 'invocation';
    if (!pickedSkills.some(id => selectableSkills.some(skill => skill.id === id && skill[groupKey] === groupName))) {
      defaultMultiIds.forEach(choiceId => {
        if (selectableSkillIds.has(choiceId) && !pickedSkills.includes(choiceId)) {
          pickedSkills.push(choiceId);
        }
      });
    }
  }
  prepState.selectedSkills[slotId] = [...pickedSkills];

  const equipmentChoice = getPrepEquipmentChoices(slotId, tpl, classId, selectedSubclassId);
  const weaponOptions = getWeaponsForClass(classId, selectedSubclassId, pickedSkills);
  const mainWeapon = weaponOptions.find(weapon => weapon.id === equipmentChoice?.mainHand);
  const offhandOptions = getPrepOffhandOptions(classId, selectedSubclassId, equipmentChoice.mainHand, pickedSkills);
  const selectedOffhandObj = offhandOptions.find(opt => opt.id === equipmentChoice?.offHand);
  const armorOptions = getArmorsForClass(classId, selectedSubclassId);
  const selectedShield = getShieldsForClass(classId, selectedSubclassId)
    .find(shield => shield.id === equipmentChoice?.offHand);
  const selectedArmorObj = armorOptions.find(armor => armor.id === equipmentChoice?.armorId);
  const hasInvalidEquipment = Boolean(
    !mainWeapon ||
    !offhandOptions.some(option => option.id === equipmentChoice.offHand) ||
    !armorOptions.some(armor => armor.id === equipmentChoice.armorId)
  );
  const defenseStyle = pickedSkills.some(skillId =>
    selectableSkills.some(skill => skill.id === skillId &&
      skill.fighterChoiceGroup === 'fightingStyle' && skill.fighterStyle === 'defense')
  );
  const displayedAc = calculateArmorClass(
    classId, tpl.stats, equipmentChoice.armorId, selectedShield?.id || '',
    selectedSubclassId, defenseStyle
  );
  const displayedHp = tpl.maxHp + (!tpl.isCustom && classId === 'sorcerer' && selectedSubclassId === 'draconic' ? 3 : 0);
  const displayedMove = tpl.move +
    (classId === 'rogue' && selectedSubclassId === 'thief' ? 1 : 0) -
    (classId === 'monk' && ((selectedArmorObj && selectedArmorObj.category !== 'none') || Boolean(selectedShield)) ? 2 : 0);
  const displayedInit = (tpl.stats?.dex || 0) + (classId === 'bard' ? 1 : 0);

  const raceObj = tpl.raceId ? RACES.find(race => race.id === tpl.raceId) : null;
  const displayedRaceName = tpl.raceName || raceObj?.name || '';
  const displayedRaceFeatures = Array.isArray(tpl.raceFeatures) && tpl.raceFeatures.length > 0
    ? tpl.raceFeatures
    : (raceObj?.features || []);

  const selectedSpells = pickedSkills
    .map(skillId => selectableSkills.find(skill => skill.id === skillId))
    .filter(skill => isSpellSkill(skill) || isCantripSkill(skill));
  const selectedCantrips = selectedSpells.filter(isCantripSkill);
  const selectedLeveledSpells = selectedSpells.filter(isSpellSkill);
  const cantripLimit = getCantripSelectionLimit(classId, selectedSubclassId);
  const spellLimit = getSpellSelectionLimit(classId, tpl.stats, 3, selectedSubclassId);
  const spellValidation = getSubclassSpellValidation(classId, selectedSubclassId, selectedSpells, spellLimit);
  const fighterValidation = getFighterSelectionValidation(classId, selectedSubclassId, pickedSkills);
  const selectionValidation = spellValidation || fighterValidation;
  const hasInvalidSpellSelection = Boolean(selectionValidation);

  const availableCantrips = selectableSkills.filter(sk => isCantripSkill(sk));
  const availableLeveledSpells = selectableSkills.filter(sk => isSpellSkill(sk));
  const hasSpellcastingPicker = availableCantrips.length > 0 || availableLeveledSpells.length > 0;

  return {
    slotIndex,
    slotId,
    tpl,
    sourceHeroId,
    isCustom,
    classId,
    selectedSubclassId,
    selectedSubclass,
    allSkillOptions,
    selectableSkills,
    pickedSkills,
    isArcaneTrickster,
    equipmentChoice,
    weaponOptions,
    mainWeapon,
    offhandOptions,
    selectedOffhandObj,
    armorOptions,
    selectedShield,
    selectedArmorObj,
    hasInvalidEquipment,
    displayedAc,
    displayedHp,
    displayedMove,
    displayedInit,
    displayedRaceName,
    displayedRaceFeatures,
    selectedSpells,
    selectedCantrips,
    selectedLeveledSpells,
    cantripLimit,
    spellLimit,
    selectionValidation,
    hasInvalidSpellSelection,
    availableCantrips,
    availableLeveledSpells,
    hasSpellcastingPicker,
    hasWarning: hasInvalidEquipment || hasInvalidSpellSelection
  };
}

function getWeaponDamageSublabel(weapon, stats) {
  if (!weapon) return '未裝備';
  if (weapon.netRestrain) return '束縛 (DC 10) · 投擲';
  const str = stats?.str || 0;
  const dex = stats?.dex || 0;
  const mod = weapon.ranged ? dex : weapon.finesse ? Math.max(str, dex) : str;
  const traits = [];
  if (weapon.ranged) traits.push('遠程');
  else if (weapon.reach) traits.push('觸及');
  else if (weapon.handedness === 'two') traits.push('雙手');
  else if (weapon.versatileSides) traits.push(`靈用 1d${weapon.versatileSides}`);
  else if (weapon.finesse) traits.push('靈巧');
  if (weapon.light) traits.push('輕型');
  if (weapon.thrown) traits.push(`投擲${weapon.normalRangeTiles}格`);
  return `${weapon.diceCount}d${weapon.diceSides}${formatMod(mod)} ${weapon.dmgType || '物理'}${traits.length ? ` · ${traits.slice(0, 2).join('/')}` : ''}`;
}

function getOffhandSublabel(offhandObj, mainWeapon, stats) {
  if (mainWeapon?.handedness === 'two') return '雙手武器鎖定副手';
  if (!offhandObj || !offhandObj.id) {
    if (mainWeapon?.versatileSides) return `雙手持主手 1d${mainWeapon.versatileSides}`;
    return '空手（可施法／靈活持握）';
  }
  if (offhandObj.slot === 'shield') return 'AC +2 · 副手護盾';
  if (offhandObj.diceSides) {
    return `副手連擊 ${offhandObj.diceCount}d${offhandObj.diceSides} ${offhandObj.dmgType || '物理'}`;
  }
  return offhandObj.name;
}

function getArmorSublabel(armorObj, displayedAc) {
  if (!armorObj) return `總 AC ${displayedAc}`;
  if (armorObj.category === 'none') return `無甲 · 總 AC ${displayedAc}`;
  const dexCap = armorObj.dexCap === null ? '+敏捷' : armorObj.dexCap ? `+敏(上限${armorObj.dexCap})` : '固定';
  return `基礎 ${armorObj.armorBase} (${dexCap}) · 總 AC ${displayedAc}`;
}

/* =====================================================================
   小隊職能平衡即時徽章計算
   ===================================================================== */
function renderPartyRoleBalance(analyses) {
  const box = document.getElementById('prep-role-balance');
  if (!box) return;
  let frontline = 0;
  let dps = 0;
  let healer = 0;
  let caster = 0;
  let filled = 0;

  analyses.forEach(a => {
    if (!a.tpl) return;
    filled += 1;
    const c = a.classId;
    const sub = a.selectedSubclassId;
    if (['barbarian', 'fighter', 'paladin'].includes(c) ||
      (c === 'druid' && sub === 'moon') ||
      (c === 'cleric' && ['life', 'tempest', 'war'].includes(sub)) ||
      (c === 'monk' && a.displayedAc >= 16)) {
      frontline += 1;
    }
    if (['fighter', 'barbarian', 'rogue', 'ranger', 'monk', 'paladin', 'warlock', 'sorcerer', 'wizard'].includes(c)) {
      dps += 1;
    }
    if (['cleric', 'druid', 'bard', 'paladin'].includes(c) ||
      (c === 'ranger' && a.pickedSkills.includes('cure_wounds'))) {
      healer += 1;
    }
    if (['wizard', 'sorcerer', 'warlock', 'cleric', 'druid', 'bard'].includes(c) ||
      (c === 'fighter' && sub === 'eldritch_knight') ||
      (c === 'rogue' && sub === 'arcane_trickster')) {
      caster += 1;
    }
  });

  const warnings = [];
  if (filled > 0 && frontline === 0) warnings.push('缺前排');
  if (filled > 0 && healer === 0) warnings.push('缺治療');

  box.innerHTML = `
    <span class="px-2 py-0.5 bg-slate-950/90 border border-sky-400/35 text-sky-200 whitespace-nowrap">🛡️ 前排 <b class="font-mono-retro text-white">${frontline}</b></span>
    <span class="px-2 py-0.5 bg-slate-950/90 border border-rose-400/35 text-rose-200 whitespace-nowrap">⚔️ 輸出 <b class="font-mono-retro text-white">${dps}</b></span>
    <span class="px-2 py-0.5 bg-slate-950/90 border border-emerald-400/35 text-emerald-200 whitespace-nowrap">💚 治療 <b class="font-mono-retro text-white">${healer}</b></span>
    <span class="px-2 py-0.5 bg-slate-950/90 border border-purple-400/35 text-purple-200 whitespace-nowrap">🔮 施法 <b class="font-mono-retro text-white">${caster}</b></span>
    ${warnings.length ? `<span class="px-2 py-0.5 bg-amber-500/20 border border-amber-400/70 text-amber-200 whitespace-nowrap">⚠ 建議補${warnings.join('／')}</span>` : ''}
  `;
}

/* =====================================================================
   頂部小隊分頁籤渲染（A–D / A–F）
   ===================================================================== */
function renderPartyTabs(analyses) {
  const tabsEl = document.getElementById('prep-party-tabs');
  if (!tabsEl) return;
  const fragment = document.createDocumentFragment();
  analyses.forEach(a => {
    const isActive = a.slotIndex === selectedPrepSlotIndex;
    const letter = SLOT_LETTERS[a.slotIndex] || String(a.slotIndex + 1);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'tab';
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    btn.dataset.prepTab = String(a.slotIndex);
    btn.className = `prep-party-tab ${isActive ? 'prep-party-tab-active' : ''} ${a.hasWarning ? 'prep-party-tab-warn' : ''}`;
    if (a.tpl) {
      const thumbHtml = buildLayeredPortraitImgHtml({
        overrideId: a.sourceHeroId || a.classId,
        raceId: a.tpl.raceId,
        classId: a.classId,
        dragonAncestryId: a.tpl.dragonAncestryId,
        portraitConfig: a.tpl.portraitConfig,
        mainHand: a.equipmentChoice?.mainHand || '',
        offHand: a.equipmentChoice?.offHand || '',
        armorId: a.equipmentChoice?.armorId || ''
      }, a.tpl.name, 'w-7 h-7 shrink-0 hud-portrait-crop border border-amber-400/50 bg-slate-950');
      const shortName = getShortHeroName(a.tpl.name);
      const shortCls = getShortClassName(a.tpl);
      btn.innerHTML = `
        ${thumbHtml}
        <div class="text-left leading-tight min-w-0">
          <div class="text-[11px] font-black truncate max-w-[92px]"><span class="font-mono-retro text-amber-300 mr-1">${letter}</span>${escapeHtml(shortName)}</div>
          <div class="text-[9.5px] text-slate-300/90 truncate max-w-[92px]">${escapeHtml(shortCls)}</div>
        </div>
      `;
    } else {
      btn.innerHTML = `
        <span class="w-6 h-6 flex items-center justify-center bg-slate-950 border border-dashed border-amber-400/50 text-amber-300 text-xs font-black shrink-0">+</span>
        <div class="text-left leading-tight">
          <div class="text-[11px] font-black text-amber-200"><span class="font-mono-retro mr-1">${letter}</span>空欄位</div>
          <div class="text-[9.5px] text-slate-400">點擊招募</div>
        </div>
      `;
    }
    btn.addEventListener('click', () => selectPrepSlot(a.slotIndex));
    fragment.appendChild(btn);
  });
  tabsEl.replaceChildren(fragment);
}

/* =====================================================================
   左側欄渲染：英雄立繪展示台與六大屬性面板
   ===================================================================== */
function renderLeftHeroColumn(analysis, customHeroes) {
  const leftCol = document.getElementById('prep-left-col');
  if (!leftCol) return;

  const { slotIndex, slotId, tpl, sourceHeroId, isCustom, classId, selectedSubclassId, selectedSubclass } = analysis;
  const letter = SLOT_LETTERS[slotIndex] || String(slotIndex + 1);

  const classOptionsHtml = `
    <option value="">— 選擇職業或自訂角色 —</option>
    <optgroup label="十二大經典職業 (Lv.3)">
      ${HERO_TEMPLATES.map(hero => `<option value="${escapeHtml(hero.id)}" ${sourceHeroId === hero.id ? 'selected' : ''}>${escapeHtml(hero.className.replace(/\s*Lv\.\d+.*$/, ''))} · ${escapeHtml(getShortHeroName(hero.name))}</option>`).join('')}
    </optgroup>
    ${customHeroes.length ? `<optgroup label="✨ 自訂角色">${customHeroes.map(hero => `<option value="${escapeHtml(hero.id)}" ${sourceHeroId === hero.id ? 'selected' : ''}>${escapeHtml(hero.name)} · ${escapeHtml(hero.className)}</option>`).join('')}</optgroup>` : ''}
  `;

  const subclassOptionsHtml = tpl
    ? getSubclassOptions(classId).map(opt =>
        `<option value="${escapeHtml(opt.id)}" ${opt.id === selectedSubclassId ? 'selected' : ''}>${escapeHtml(opt.name)}</option>`
      ).join('')
    : '<option value="">— 請先選擇職業 —</option>';

  if (!tpl) {
    leftCol.innerHTML = `
      <div class="grid grid-cols-2 gap-2 shrink-0">
        <label class="block">
          <span class="block text-[10px] font-bold text-amber-300/90 mb-0.5">冒險者 ${letter} · 職業／自訂</span>
          <select id="prep-select-hero" class="prep-retro-select">${classOptionsHtml}</select>
        </label>
        <label class="block opacity-50">
          <span class="block text-[10px] font-bold text-slate-400 mb-0.5">子職業</span>
          <select id="prep-select-subclass" class="prep-retro-select" disabled>${subclassOptionsHtml}</select>
        </label>
      </div>
      <div class="prep-hero-stage p-3">
        <div class="text-xs font-black text-amber-200 mb-2">⚔️ 冒險者 ${letter} 欄位尚未配置 — 點擊快速招募：</div>
        <div class="grid grid-cols-4 gap-1.5 w-full max-w-[360px]">
          ${HERO_TEMPLATES.map(h => `
            <button type="button" data-quick-pick-class="${escapeHtml(h.id)}" class="p-1.5 bg-slate-950/85 border border-slate-700 hover:border-amber-400 flex flex-col items-center gap-1 transition">
              ${buildPixelSpriteImgHtml(h.id, h.name, 'w-7 h-7')}
              <span class="text-[10px] font-bold text-slate-200 truncate w-full text-center">${escapeHtml(h.className.replace(/\s*Lv\.\d+.*$/, ''))}</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;
    leftCol.querySelector('#prep-select-hero')?.addEventListener('change', e => selectHeroInSlot(slotIndex, e.currentTarget.value));
    leftCol.querySelectorAll('[data-quick-pick-class]').forEach(btn => {
      btn.addEventListener('click', () => {
        playSfx('click');
        selectHeroInSlot(slotIndex, btn.dataset.quickPickClass);
      });
    });
    return;
  }

  const auraColor = CLASS_AURA_COLORS[classId] || 'rgba(56, 189, 248, 0.55)';
  const portraitHtml = buildLayeredPortraitImgHtml({
    overrideId: sourceHeroId || classId,
    raceId: tpl.raceId || 'human_variant',
    classId,
    dragonAncestryId: tpl.dragonAncestryId || null,
    portraitConfig: tpl.portraitConfig || null,
    mainHand: analysis.equipmentChoice?.mainHand || '',
    offHand: analysis.equipmentChoice?.offHand || '',
    armorId: analysis.equipmentChoice?.armorId || ''
  }, tpl.name, 'prep-hero-portrait-48x64 gba-unit-bob');
  const raceShort = analysis.displayedRaceName ? analysis.displayedRaceName.split(' (')[0] : '人類';
  const hpFillPct = Math.min(100, Math.max(25, Math.round((analysis.displayedHp / 40) * 100)));

  const abilities = [
    { key: 'str', zh: '力', en: 'STR' },
    { key: 'dex', zh: '敏', en: 'DEX' },
    { key: 'con', zh: '體', en: 'CON' },
    { key: 'int', zh: '智', en: 'INT' },
    { key: 'wis', zh: '感', en: 'WIS' },
    { key: 'cha', zh: '魅', en: 'CHA' }
  ];

  const abilityGridHtml = abilities.map(ab => {
    const mod = tpl.stats?.[ab.key] ?? 0;
    const score = tpl.abilityScores?.[ab.key] ?? (10 + mod * 2);
    const filledSegs = Math.max(1, Math.min(8, Math.round((score / 20) * 8)));
    const segClass = score >= 16
      ? 'prep-stat-seg-gold'
      : score >= 14
        ? 'prep-stat-seg-emerald'
        : score >= 10
          ? 'prep-stat-seg-blue'
          : 'prep-stat-seg-low';
    const segsHtml = Array.from({ length: 8 }, (_, idx) =>
      `<span class="prep-stat-seg ${idx < filledSegs ? segClass : ''}"></span>`
    ).join('');
    const modColor = mod >= 3 ? 'text-amber-300' : mod > 0 ? 'text-emerald-300' : mod < 0 ? 'text-rose-400' : 'text-slate-300';
    return `
      <div class="prep-stat-cell prep-stat-cell-3col ${score >= 16 ? 'prep-stat-cell-high' : ''}">
        <div class="flex items-baseline justify-between gap-1 leading-none">
          <span class="text-[10.5px] font-bold text-slate-200">${ab.zh}<span class="font-mono-retro text-[9px] text-slate-400 ml-0.5">${ab.en}</span></span>
          <span class="font-mono-retro text-[11.5px] font-black text-white">${score}<span class="text-[10px] ${modColor} ml-0.5">(${formatMod(mod)})</span></span>
        </div>
        <div class="prep-stat-bar prep-stat-bar-8" aria-hidden="true">${segsHtml}</div>
      </div>
    `;
  }).join('');

  leftCol.innerHTML = `
    <!-- 頂部快速切換列：職業／自訂 ＋ 子職業 -->
    <div class="grid grid-cols-2 gap-2 shrink-0">
      <label class="block min-w-0">
        <div class="flex items-center justify-between gap-1 mb-0.5">
          <span class="text-[10px] font-bold text-amber-300/95 truncate">冒險者 ${letter} · 職業／自訂</span>
          ${isCustom ? `<button type="button" data-delete-custom="${escapeHtml(sourceHeroId)}" class="text-[9.5px] px-1.5 py-0.2 bg-rose-950/80 border border-rose-500/50 text-rose-200 hover:bg-rose-900 font-bold">刪除</button>` : ''}
        </div>
        <select id="prep-select-hero" aria-label="冒險者 ${letter} 職業或自訂角色" class="prep-retro-select">${classOptionsHtml}</select>
      </label>
      <label class="block min-w-0">
        <span class="block text-[10px] font-bold text-amber-300/95 mb-0.5 truncate">子職業 (Lv.3)</span>
        <select id="prep-select-subclass" aria-label="${escapeHtml(tpl.name)} 子職業" class="prep-retro-select">${subclassOptionsHtml}</select>
      </label>
    </div>

    <!-- 中央 48×64 高精細分層像素立繪展示台（Hero Stage） -->
    <div id="prep-hero-stage" class="prep-hero-stage" style="--hero-aura:${auraColor};">
      <div class="prep-stage-torch" style="left:11%;"></div>
      <div class="prep-stage-torch" style="right:11%;animation-delay:0.25s;"></div>

      <!-- 左上角：英雄名稱 ＋ 等級／自訂徽章 -->
      <div class="absolute top-2 left-2.5 z-10 pointer-events-none max-w-[62%]">
        <div class="flex items-center gap-1.5">
          <h3 class="font-fantasy text-base font-black text-white drop-shadow truncate">${escapeHtml(getShortHeroName(tpl.name))}</h3>
          <span class="font-mono-retro text-[10px] px-1.5 py-0.5 bg-amber-500/25 border border-amber-400/65 text-amber-200 font-black shrink-0">LV.3</span>
          ${isCustom ? '<span class="text-[9.5px] px-1.5 py-0.5 bg-violet-500/35 border border-violet-300/60 text-violet-100 font-black shrink-0">自訂</span>' : ''}
        </div>
      </div>

      <!-- 右上角：種族與職業／子職業復古徽章 -->
      <div class="absolute top-2 right-2.5 z-10 flex flex-col items-end gap-1 pointer-events-none">
        <span id="prep-stage-race-badge" class="px-2 py-0.5 bg-slate-950/90 border border-sky-400/60 text-[10px] font-black text-sky-200 shadow">${escapeHtml(raceShort)}</span>
        <span id="prep-stage-class-badge" class="px-2 py-0.5 bg-slate-950/90 border border-amber-400/55 text-[10px] font-bold text-amber-200 shadow">${escapeHtml(getShortClassName(tpl))}${selectedSubclass ? ` · ${escapeHtml(selectedSubclass.name)}` : ''}</span>
      </div>

      <!-- 中央 48×64 整數倍高清立繪（4× = 192×256 / 3× = 144×192） -->
      <div class="relative flex items-center justify-center z-[4] mt-3">
        ${portraitHtml}
      </div>

      <!-- 底部角落：職業定位標籤 -->
      <div class="absolute bottom-1.5 right-2 z-10 px-2 py-0.5 bg-slate-950/90 border border-amber-400/50 text-[10px] font-bold text-amber-200 shadow">
        ${escapeHtml(tpl.roleTag || '冒險者')}
      </div>
    </div>

    <!-- 核心戰鬥數值條：HP / AC / 移動 / 先攻 -->
    <div class="grid grid-cols-4 gap-1.5 shrink-0">
      <div class="bg-slate-950/90 border border-emerald-400/45 px-2 py-1 flex flex-col justify-between">
        <div class="flex items-baseline justify-between leading-none">
          <span class="font-mono-retro text-[9.5px] font-bold text-emerald-300">HP</span>
          <span class="font-mono-retro text-sm font-black text-white">${analysis.displayedHp}</span>
        </div>
        <div class="retro-hp-bar mt-1 !h-[5px]"><div class="retro-hp-fill bg-emerald-500" style="width:${hpFillPct}%"></div></div>
      </div>
      <div class="bg-slate-950/90 border border-sky-400/45 px-2 py-1 flex flex-col justify-center">
        <span class="font-mono-retro text-[9.5px] font-bold text-sky-300 leading-none">護甲 AC</span>
        <span class="font-mono-retro text-sm font-black text-white mt-0.5 leading-none">🛡️ ${analysis.displayedAc}</span>
      </div>
      <div class="bg-slate-950/90 border border-amber-400/40 px-2 py-1 flex flex-col justify-center">
        <span class="font-mono-retro text-[9.5px] font-bold text-amber-300 leading-none">移動力</span>
        <span class="font-mono-retro text-sm font-black text-white mt-0.5 leading-none">${analysis.displayedMove} 格</span>
      </div>
      <div class="bg-slate-950/90 border border-purple-400/40 px-2 py-1 flex flex-col justify-center">
        <span class="font-mono-retro text-[9.5px] font-bold text-purple-300 leading-none">先攻</span>
        <span class="font-mono-retro text-sm font-black text-white mt-0.5 leading-none">${formatMod(analysis.displayedInit)}</span>
      </div>
    </div>

    <!-- 六大屬性 3 欄 × 2 列緊湊橫排（騰出充裕高度予 48×64 大立繪） -->
    <div class="grid grid-cols-3 gap-1.5 shrink-0" aria-label="六大屬性">
      ${abilityGridHtml}
    </div>
  `;

  leftCol.querySelector('#prep-select-hero')?.addEventListener('change', e => selectHeroInSlot(slotIndex, e.currentTarget.value));
  leftCol.querySelector('#prep-select-subclass')?.addEventListener('change', e => selectSubclassForHero(slotId, e.currentTarget.value));
  leftCol.querySelector('[data-delete-custom]')?.addEventListener('click', e => deleteCustomHeroFromRoster(e.currentTarget.dataset.deleteCustom));
}

/* =====================================================================
   右側欄渲染：區塊 A（裝備）、B（職業特性）、C（技能圖示格）、D（固定說明框）
   ===================================================================== */
function renderRightAllInOneColumn(analysis) {
  const blockEq = document.getElementById('prep-block-equipment');
  const blockFeat = document.getElementById('prep-block-features');
  const blockSkills = document.getElementById('prep-block-skills');
  const blockInsp = document.getElementById('prep-detail-inspector');
  if (!blockEq || !blockFeat || !blockSkills || !blockInsp) return;

  if (!analysis.tpl) {
    blockEq.innerHTML = `<div class="text-xs text-slate-400 py-2">⚔️ 請先在左側選擇此欄位的冒險者職業。</div>`;
    blockFeat.innerHTML = `<div class="text-xs text-slate-500 py-1.5">選擇職業後，此處將顯示 Lv.1–3 職業特性、戰鬥風格與子職業配置。</div>`;
    blockSkills.innerHTML = `<div class="flex-1 flex items-center justify-center text-xs text-slate-500">尚未選擇冒險者，無技能與法術配搭。</div>`;
    currentDefaultInspectorHtml = buildInspectorHtml({
      title: '尚未指派冒險者',
      badges: ['空欄位'],
      desc: '請在左側下拉選單選擇十二大經典職業或已創建的自訂角色，或點擊展示台內的職業圖示快速招募。'
    });
    blockInsp.innerHTML = currentDefaultInspectorHtml;
    return;
  }

  const {
    slotId, tpl, classId, selectedSubclassId, selectedSubclass,
    allSkillOptions, selectableSkills, pickedSkills,
    equipmentChoice, weaponOptions, mainWeapon, offhandOptions, selectedOffhandObj, armorOptions, selectedArmorObj,
    displayedAc, hasInvalidEquipment, selectionValidation,
    selectedCantrips, selectedLeveledSpells, cantripLimit, spellLimit, hasSpellcastingPicker
  } = analysis;

  /* ---------- 區塊 A：武器與護甲配搭（單行三欄） ---------- */
  const mainSublabel = getWeaponDamageSublabel(mainWeapon, tpl.stats);
  const offSublabel = getOffhandSublabel(selectedOffhandObj, mainWeapon, tpl.stats);
  const armorSublabel = getArmorSublabel(selectedArmorObj, displayedAc);

  blockEq.innerHTML = `
    <div class="flex items-center justify-between gap-2 mb-1.5">
      <div class="flex items-center gap-1.5">
        <span class="font-mono-retro text-[10px] px-1.5 py-0.5 bg-amber-500/20 border border-amber-400/50 text-amber-200 font-bold">A</span>
        <h4 class="text-xs font-black text-amber-200">⚔️ 武器與護甲配搭</h4>
      </div>
      <span class="text-[10.5px] font-mono-retro ${hasInvalidEquipment ? 'text-rose-300 font-bold' : 'text-slate-300'}">
        ${hasInvalidEquipment ? '⚠ 裝備組合不符熟練規則' : `AC ${displayedAc} · ${escapeHtml(mainWeapon?.name || '徒手')}`}
      </span>
    </div>
    <div class="grid grid-cols-3 gap-2.5">
      <div id="prep-eq-box-main" class="min-w-0">
        <label class="block text-[10px] font-bold text-slate-300 mb-0.5">主手武器</label>
        <select data-equipment="mainHand" class="prep-retro-select">
          ${weaponOptions.map(w => `<option value="${escapeHtml(w.id)}" ${w.id === equipmentChoice.mainHand ? 'selected' : ''}>${escapeHtml(w.name)}</option>`).join('')}
        </select>
        <div class="text-[10px] font-mono-retro text-amber-300/90 truncate mt-0.5">${escapeHtml(mainSublabel)}</div>
      </div>
      <div id="prep-eq-box-off" class="min-w-0">
        <label class="block text-[10px] font-bold text-slate-300 mb-0.5">副手／盾牌</label>
        <select data-equipment="offHand" class="prep-retro-select" ${mainWeapon?.handedness === 'two' ? 'disabled' : ''}>
          ${offhandOptions.map(opt => `<option value="${escapeHtml(opt.id)}" ${opt.id === equipmentChoice.offHand ? 'selected' : ''}>${escapeHtml(opt.name)}</option>`).join('')}
        </select>
        <div class="text-[10px] font-mono-retro text-sky-300/90 truncate mt-0.5">${escapeHtml(offSublabel)}</div>
      </div>
      <div id="prep-eq-box-armor" class="min-w-0">
        <label class="block text-[10px] font-bold text-slate-300 mb-0.5">護甲</label>
        <select data-equipment="armorId" class="prep-retro-select">
          ${armorOptions.map(a => `<option value="${escapeHtml(a.id)}" ${a.id === equipmentChoice.armorId ? 'selected' : ''}>${escapeHtml(a.name)}</option>`).join('')}
        </select>
        <div class="text-[10px] font-mono-retro text-emerald-300/90 truncate mt-0.5">${escapeHtml(armorSublabel)}</div>
      </div>
    </div>
  `;

  blockEq.querySelectorAll('[data-equipment]').forEach(sel => {
    sel.addEventListener('change', e => updateEquipmentChoice(slotId, e.currentTarget.dataset.equipment, e.currentTarget.value));
  });
  if (mainWeapon) {
    bindInspectorHover(blockEq.querySelector('#prep-eq-box-main'), {
      title: `主手武器：${mainWeapon.name}`,
      badges: [mainWeapon.ranged ? '遠程' : mainWeapon.reach ? '觸及 10 呎' : '近戰', mainWeapon.handedness === 'two' ? '雙手' : mainWeapon.versatileSides ? '靈用' : '單手'],
      subtitle: mainSublabel,
      desc: mainWeapon.description || `${mainWeapon.name}，基礎傷害 ${mainWeapon.diceCount}d${mainWeapon.diceSides} ${mainWeapon.dmgType || '物理'}。`
    });
  }
  bindInspectorHover(blockEq.querySelector('#prep-eq-box-off'), {
    title: `副手／盾牌：${selectedOffhandObj?.name || '空手'}`,
    badges: [selectedOffhandObj?.slot === 'shield' ? 'AC +2' : mainWeapon?.handedness === 'two' ? '雙手鎖定' : '副手'],
    subtitle: offSublabel,
    desc: selectedOffhandObj?.slot === 'shield'
      ? '裝備盾牌為角色提供 +2 AC 加值（須具備盾牌熟練）。'
      : selectedOffhandObj?.diceSides
        ? `雙持輕型副手武器：主手攻擊後可消耗附贈動作追加一次 ${selectedOffhandObj.diceCount}d${selectedOffhandObj.diceSides} 副手攻擊。`
        : '空手時可雙手持握靈用武器提升傷害骰，或空出施法手勢。'
  });
  if (selectedArmorObj) {
    bindInspectorHover(blockEq.querySelector('#prep-eq-box-armor'), {
      title: `護甲：${selectedArmorObj.name}`,
      badges: [`總 AC ${displayedAc}`, selectedArmorObj.category === 'none' ? '無甲' : `基礎 AC ${selectedArmorObj.armorBase}`],
      subtitle: armorSublabel,
      desc: selectedArmorObj.description || `${selectedArmorObj.name}，套用於目前角色敏捷調整值與職業防禦公式後總計 AC ${displayedAc}。`
    });
  }

  /* ---------- 區塊 B：職業特性與配搭選項 ---------- */
  // 1. 單選組（戰鬥風格 + 子職業 choiceGroup）
  const singleChoiceGroups = [];
  const fightingStyles = selectableSkills.filter(sk => sk.fighterChoiceGroup === 'fightingStyle');
  if (fightingStyles.length > 0) {
    singleChoiceGroups.push({
      key: 'fightingStyle',
      label: CHOICE_GROUP_LABELS.fightingStyle,
      options: fightingStyles
    });
  }
  const choiceGroupMap = new Map();
  selectableSkills.forEach(sk => {
    if (!sk.choiceGroup) return;
    if (!choiceGroupMap.has(sk.choiceGroup)) choiceGroupMap.set(sk.choiceGroup, []);
    choiceGroupMap.get(sk.choiceGroup).push(sk);
  });
  choiceGroupMap.forEach((opts, gKey) => {
    singleChoiceGroups.push({
      key: gKey,
      label: CHOICE_GROUP_LABELS[gKey] || '子職業選項',
      options: opts
    });
  });

  // 2. 多選組（戰技×3 / 超魔×2 / 魔能祈喚×2）
  const multiChoices = [];
  const maneuvers = selectableSkills.filter(sk => sk.fighterChoiceGroup === 'battleMasterManeuver');
  if (maneuvers.length > 0) {
    multiChoices.push({ label: '戰技', limit: 3, items: maneuvers });
  }
  const metamagics = selectableSkills.filter(sk => sk.sorcererChoiceGroup === 'metamagic');
  if (metamagics.length > 0) {
    multiChoices.push({ label: '超魔', limit: 2, items: metamagics });
  }
  const invocations = selectableSkills.filter(sk => sk.warlockChoiceGroup === 'invocation');
  if (invocations.length > 0) {
    multiChoices.push({ label: '魔能祈喚', limit: 2, items: invocations });
  }

  // 3. 固有職業被動、核心特性與種族特性徽章（Chips）
  const inherentPassives = allSkillOptions.filter(sk =>
    (!sk.minLevel || sk.minLevel <= 3) &&
    (sk.isCoreFeature || sk.isRacial) &&
    !isSpellSkill(sk) && !isCantripSkill(sk)
  );
  // 去重
  const seenChipNames = new Set();
  const chipList = [];
  inherentPassives.forEach(sk => {
    const cleanName = sk.name.replace(/（.*?）|\(.*?\)/g, '').trim();
    if (seenChipNames.has(cleanName)) return;
    seenChipNames.add(cleanName);
    chipList.push({
      id: sk.id,
      label: cleanName,
      icon: sk.icon,
      kind: sk.isRacial ? 'racial' : sk.subclassId ? 'sub' : 'core',
      ability: sk,
      inspector: {
        title: sk.name,
        badges: [getSkillLevelBadge(sk), getSkillActionCostText(sk), formatSkillRangeText(sk)].filter(Boolean),
        subtitle: formatSkillDamageOrSave(sk),
        desc: sk.desc || '職業固有戰鬥特性。'
      }
    });
  });
  analysis.displayedRaceFeatures.forEach((featText, idx) => {
    const shortLabel = String(featText).split(/[：:(（]/)[0].trim();
    if (!shortLabel || seenChipNames.has(shortLabel)) return;
    seenChipNames.add(shortLabel);
    chipList.push({
      id: `race_feat_${idx}`,
      label: shortLabel,
      icon: 'fa-sparkles',
      kind: 'racial',
      ability: {
        name: `種族特性：${shortLabel}`,
        type: 'passive',
        range: 0,
        durationText: '常駐被動',
        desc: String(featText)
      },
      inspector: {
        title: `種族特性：${shortLabel}`,
        badges: [analysis.displayedRaceName.split(' (')[0] || '種族被動'],
        desc: String(featText)
      }
    });
  });

  const singleSelectsHtml = singleChoiceGroups.length
    ? `<div class="flex flex-wrap items-center gap-2 mb-1.5">
        ${singleChoiceGroups.map(g => {
          const current = g.options.find(opt => pickedSkills.includes(opt.id)) || g.options[0];
          return `
            <label class="flex items-center gap-1.5 bg-slate-950/85 border border-amber-400/40 px-2 py-1" data-single-group="${escapeHtml(g.key)}">
              <span class="text-[10px] font-black text-amber-300 shrink-0">${escapeHtml(g.label)}</span>
              <select data-choice-select="${escapeHtml(g.key)}" class="bg-transparent text-xs font-bold text-white outline-none cursor-pointer max-w-[190px]">
                ${g.options.map(opt => `<option value="${escapeHtml(opt.id)}" class="bg-slate-950 text-white" ${opt.id === current?.id ? 'selected' : ''}>${escapeHtml(opt.name)}</option>`).join('')}
              </select>
            </label>
          `;
        }).join('')}
      </div>`
    : '';

  const multiChoiceHtml = multiChoices.map(mc => {
    const countOn = mc.items.filter(item => pickedSkills.includes(item.id)).length;
    return `
      <div class="mb-1.5">
        <div class="flex items-center justify-between gap-2 mb-1">
          <span class="text-[10px] font-black text-amber-300">可選${escapeHtml(mc.label)}（點擊切換）</span>
          <span class="font-mono-retro text-[10px] font-bold ${countOn === mc.limit ? 'text-emerald-300' : 'text-rose-300'}">已選 ${countOn} / ${mc.limit}</span>
        </div>
        <div class="flex flex-wrap gap-1 max-h-[58px] overflow-y-auto pr-0.5">
          ${mc.items.map(item => {
            const on = pickedSkills.includes(item.id);
            const shortLabel = item.name.replace(/（.*?）|\(.*?\)/g, '').trim();
            return `<button type="button" data-multi-toggle="${escapeHtml(item.id)}" class="prep-feature-chip ${on ? 'prep-feature-chip-on' : ''}">
              <span>${on ? '✔' : '+'}</span><span>${escapeHtml(shortLabel)}</span>
            </button>`;
          }).join('')}
        </div>
      </div>
    `;
  }).join('');

  const passiveChipsHtml = chipList.length
    ? `<div class="flex flex-wrap gap-1 max-h-[56px] overflow-y-auto pr-0.5">
        ${chipList.map((ch, idx) => `
          <span tabindex="0" data-chip-idx="${idx}" class="prep-feature-chip ${ch.kind === 'racial' ? 'prep-feature-chip-racial' : ch.kind === 'sub' ? 'prep-feature-chip-sub' : ''}">
            <i class="fa-solid ${ch.icon || 'fa-star'} text-[9.5px] opacity-85"></i>
            <span>${escapeHtml(ch.label)}</span>
          </span>
        `).join('')}
      </div>`
    : '<div class="text-[11px] text-slate-400">無額外常駐被動特性。</div>';

  blockFeat.innerHTML = `
    <div class="flex items-center justify-between gap-2 mb-1.5">
      <div class="flex items-center gap-1.5">
        <span class="font-mono-retro text-[10px] px-1.5 py-0.5 bg-amber-500/20 border border-amber-400/50 text-amber-200 font-bold">B</span>
        <h4 class="text-xs font-black text-amber-200">🛡️ 職業特性與配搭選項</h4>
      </div>
      ${selectionValidation
        ? `<span class="text-[10.5px] font-bold text-rose-300 truncate max-w-[360px]">⚠ ${escapeHtml(selectionValidation)}</span>`
        : `<span class="text-[10px] text-slate-400">懸停預覽 · 長按／右鍵看詳情</span>`}
    </div>
    ${singleSelectsHtml}
    ${multiChoiceHtml}
    ${passiveChipsHtml}
  `;

  blockFeat.querySelectorAll('[data-choice-select]').forEach(sel => {
    const gKey = sel.dataset.choiceSelect;
    const grp = singleChoiceGroups.find(g => g.key === gKey);
    sel.addEventListener('change', e => selectSingleChoiceOption(slotId, e.currentTarget.value));
    const currentOpt = grp?.options.find(o => o.id === sel.value);
    if (currentOpt) {
      bindInspectorHover(sel.closest('[data-single-group]'), {
        title: `${grp.label}：${currentOpt.name}`,
        badges: [getSkillActionCostText(currentOpt)],
        desc: currentOpt.desc || '職業可選配置項目。'
      });
    }
  });
  blockFeat.querySelectorAll('[data-multi-toggle]').forEach(btn => {
    const sk = selectableSkills.find(s => s.id === btn.dataset.multiToggle);
    if (sk) {
      bindLongPress(
        btn,
        () => toggleSkillSelection(slotId, btn.dataset.multiToggle),
        () => openSkillDetailModal(tpl.name, sk)
      );
      bindInspectorHover(btn, {
        title: sk.name,
        badges: [getSkillLevelBadge(sk), getSkillActionCostText(sk), formatSkillRangeText(sk)].filter(Boolean),
        subtitle: formatSkillDamageOrSave(sk),
        desc: sk.desc || ''
      });
    } else {
      btn.addEventListener('click', () => toggleSkillSelection(slotId, btn.dataset.multiToggle));
    }
  });
  blockFeat.querySelectorAll('[data-chip-idx]').forEach(el => {
    const ch = chipList[Number(el.dataset.chipIdx)];
    if (!ch) return;
    bindInspectorHover(el, ch.inspector);
    if (ch.ability) {
      bindLongPress(
        el,
        () => setDetailInspector(ch.inspector),
        () => openSkillDetailModal(tpl.name, ch.ability)
      );
    }
  });

  /* ---------- 區塊 C：已配搭技能／法術圖示格（與戰鬥 Hotbar 統一） ---------- */
  // 蒐集所有已配搭主動技能、常備領域／誓言法術、已選戲法與已選 1–2 環法術
  const gridTiles = [];
  const seenTileIds = new Set();

  // 1. 已選戲法與 1-2 環法術（依環階排序）
  const equippedSpells = sortSkillsBySpellLevel([...selectedCantrips, ...selectedLeveledSpells]);
  equippedSpells.forEach(sk => {
    if (seenTileIds.has(sk.id)) return;
    seenTileIds.add(sk.id);
    gridTiles.push({ skill: sk, isEditableSpell: true, isAlwaysPrepared: false });
  });

  // 2. 子職業常備領域／誓言／結社法術
  allSkillOptions
    .filter(sk => sk.isCoreFeature && (isSpellSkill(sk) || isCantripSkill(sk)) && (!sk.minLevel || sk.minLevel <= 3))
    .forEach(sk => {
      if (seenTileIds.has(sk.id)) return;
      seenTileIds.add(sk.id);
      gridTiles.push({ skill: sk, isEditableSpell: false, isAlwaysPrepared: true });
    });

  // 3. 已選戰技／祈喚等主動職業技能 + 核心主動技能（非純被動）
  const activeCoreAndPicked = [
    ...allSkillOptions.filter(sk => (sk.isCoreFeature || sk.isRacial) && !isSpellSkill(sk) && !isCantripSkill(sk) && sk.type !== 'passive' && (!sk.minLevel || sk.minLevel <= 3)),
    ...pickedSkills
      .map(id => selectableSkills.find(sk => sk.id === id))
      .filter(sk => sk && !isSpellSkill(sk) && !isCantripSkill(sk) && sk.type !== 'passive')
  ];
  activeCoreAndPicked.forEach(sk => {
    if (seenTileIds.has(sk.id)) return;
    seenTileIds.add(sk.id);
    gridTiles.push({ skill: sk, isEditableSpell: false, isAlwaysPrepared: false });
  });

  const totalSpellQuota = (cantripLimit || 0) + (spellLimit || 0);
  const totalSpellPicked = selectedCantrips.length + selectedLeveledSpells.length;
  const remainingSpellSlots = Math.max(0, totalSpellQuota - totalSpellPicked);

  const spellCounterSummary = [
    cantripLimit !== null ? `戲法 ${selectedCantrips.length}/${cantripLimit}` : '',
    spellLimit > 0 ? `法術 ${selectedLeveledSpells.length}/${spellLimit}` : ''
  ].filter(Boolean).join(' · ');

  blockSkills.innerHTML = `
    <div class="flex items-center justify-between gap-2 mb-1.5 shrink-0">
      <div class="flex items-center gap-1.5 min-w-0">
        <span class="font-mono-retro text-[10px] px-1.5 py-0.5 bg-amber-500/20 border border-amber-400/50 text-amber-200 font-bold">C</span>
        <h4 class="text-xs font-black text-amber-200 truncate">✨ 已配搭技能／法術圖示格</h4>
        ${spellCounterSummary ? `<span class="font-mono-retro text-[10px] px-1.5 py-0.5 bg-slate-950 border border-indigo-400/45 text-indigo-200 shrink-0">${escapeHtml(spellCounterSummary)}</span>` : ''}
      </div>
      ${hasSpellcastingPicker ? `
        <button type="button" id="btn-open-spell-picker" class="retro-btn-sm !py-1 !px-2.5 text-[11px] font-black border-amber-400/75 text-amber-200 hover:text-white shrink-0">
          ✎ 更換法術 (已選 ${totalSpellPicked}/${totalSpellQuota})
        </button>
      ` : `<span class="text-[10px] text-slate-400 shrink-0">共 ${gridTiles.length} 項 · 長按看詳情</span>`}
    </div>
    <div id="prep-skills-grid-inner" class="prep-skills-grid flex-1 min-h-0 overflow-y-auto pr-0.5">
      ${gridTiles.map((entry, idx) => {
        const sk = entry.skill;
        const levelTag = entry.isAlwaysPrepared ? '常備' : getSkillLevelBadge(sk);
        const actionTag = getSkillActionCostText(sk);
        const accentCls = getSkillAccentClass(sk);
        return `
          <button type="button" data-tile-idx="${idx}" class="prep-skill-tile ${accentCls}">
            <span class="hotbar-key">${escapeHtml(levelTag)}</span>
            <span class="hotbar-cost">${escapeHtml(actionTag)}</span>
            <i class="fa-solid ${sk.icon || 'fa-star'} hotbar-icon"></i>
            <span class="hotbar-label">${escapeHtml(shortenTileLabel(sk.name))}</span>
          </button>
        `;
      }).join('')}
      ${hasSpellcastingPicker && remainingSpellSlots > 0 ? Array.from({ length: Math.min(remainingSpellSlots, 3) }, () => `
        <button type="button" data-open-picker-slot class="prep-skill-tile prep-skill-tile-empty">
          <span class="hotbar-key">空槽</span>
          <i class="fa-solid fa-plus text-base"></i>
          <span class="hotbar-label">挑選法術</span>
        </button>
      `).join('') : ''}
    </div>
  `;

  blockSkills.querySelector('#btn-open-spell-picker')?.addEventListener('click', () => openPrepSpellPickerModal(analysis.slotIndex));
  blockSkills.querySelectorAll('[data-open-picker-slot]').forEach(btn => {
    btn.addEventListener('click', () => openPrepSpellPickerModal(analysis.slotIndex));
  });
  blockSkills.querySelectorAll('[data-tile-idx]').forEach(btn => {
    const entry = gridTiles[Number(btn.dataset.tileIdx)];
    if (!entry) return;
    const sk = entry.skill;
    const schoolLabel = SPELL_SCHOOL_LABELS[sk.school || sk.spellSchool] || '';
    bindInspectorHover(btn, {
      title: sk.name,
      badges: [
        entry.isAlwaysPrepared ? '子職業常備' : getSkillLevelBadge(sk),
        schoolLabel,
        getSkillActionCostText(sk),
        formatSkillRangeText(sk)
      ].filter(Boolean),
      subtitle: formatSkillDamageOrSave(sk),
      desc: sk.desc || ''
    });
    bindLongPress(
      btn,
      () => {
        if (entry.isEditableSpell && hasSpellcastingPicker) {
          openPrepSpellPickerModal(analysis.slotIndex);
        } else {
          openSkillDetailModal(tpl.name, sk);
        }
      },
      () => openSkillDetailModal(tpl.name, sk)
    );
  });

  /* ---------- 區塊 D：底部固定高度「規則詳情檢視框」 ---------- */
  const defaultDesc = selectedSubclass?.feature
    ? `${selectedSubclass.name}：${String(selectedSubclass.feature).replace(/。+$/, '')}。${CLASS_TACTICAL_BLURBS[classId] || ''}`
    : (CLASS_TACTICAL_BLURBS[classId] || '滑鼠懸停於任意裝備、職業特性或技能格以檢視完整 5e 規則。');
  currentDefaultInspectorHtml = buildInspectorHtml({
    title: `${getShortHeroName(tpl.name)} · ${getShortClassName(tpl)}${selectedSubclass ? `（${selectedSubclass.name}）` : ''}`,
    badges: [tpl.roleTag || '冒險者', `AC ${displayedAc}`, `HP ${analysis.displayedHp}`],
    desc: defaultDesc
  });
  blockInsp.innerHTML = currentDefaultInspectorHtml;
}

/* =====================================================================
   法術書挑選視窗（Spell Picker Modal）內容渲染
   ===================================================================== */
function renderSpellPickerModalContent() {
  const titleEl = document.getElementById('spell-picker-title');
  const countersEl = document.getElementById('spell-picker-counters');
  const valEl = document.getElementById('spell-picker-validation');
  const bodyEl = document.getElementById('spell-picker-body');
  const previewEl = document.getElementById('spell-picker-preview');
  if (!bodyEl) return;

  const prevScroll = bodyEl.scrollTop || 0;
  const analysis = analyzeSlot(selectedPrepSlotIndex);
  if (!analysis.tpl) {
    closePrepSpellPickerModal();
    return;
  }

  const {
    slotId, tpl, selectedSubclass, selectableSkills, pickedSkills, isArcaneTrickster,
    selectedCantrips, selectedLeveledSpells, cantripLimit, spellLimit, selectionValidation
  } = analysis;

  if (titleEl) {
    titleEl.textContent = `✎ ${getShortHeroName(tpl.name)} 的法術書（${getShortClassName(tpl)}${selectedSubclass ? ` · ${selectedSubclass.name}` : ''}）`;
  }
  if (countersEl) {
    countersEl.innerHTML = [
      cantripLimit !== null
        ? `<span class="px-2 py-0.5 bg-slate-950 border ${selectedCantrips.length === cantripLimit ? 'border-emerald-400/70 text-emerald-200' : 'border-amber-400/60 text-amber-200'} font-bold">戲法 ${selectedCantrips.length}/${cantripLimit}</span>`
        : '',
      spellLimit > 0
        ? `<span class="px-2 py-0.5 bg-slate-950 border ${selectedLeveledSpells.length === spellLimit ? 'border-emerald-400/70 text-emerald-200' : 'border-amber-400/60 text-amber-200'} font-bold">法術 ${selectedLeveledSpells.length}/${spellLimit}</span>`
        : ''
    ].filter(Boolean).join('');
  }
  if (valEl) {
    if (selectionValidation) {
      valEl.textContent = `⚠ ${selectionValidation}`;
      valEl.classList.remove('hidden');
    } else {
      valEl.classList.add('hidden');
    }
  }

  const groups = [
    {
      label: `戲法（0 環 · 不消耗法術位）${cantripLimit !== null ? ` · 已選 ${selectedCantrips.length}/${cantripLimit}` : ''}`,
      items: selectableSkills.filter(sk => isCantripSkill(sk))
    },
    {
      label: isArcaneTrickster ? '1 環法術（詭術師限定：惑控／幻術學派）' : '1 環法術',
      items: selectableSkills.filter(sk => isSpellSkill(sk) && sk.spellLevel === 1)
    },
    {
      label: '2 環法術',
      items: selectableSkills.filter(sk => isSpellSkill(sk) && sk.spellLevel === 2)
    },
    {
      label: '3 環法術（隊伍 Lv.5 解鎖預覽）',
      items: selectableSkills.filter(sk => isSpellSkill(sk) && sk.spellLevel === 3)
    }
  ].filter(g => g.items.length > 0);

  bodyEl.innerHTML = groups.map(group => `
    <div>
      <div class="text-[11px] font-black text-amber-300 mb-1.5 flex items-center gap-2">
        <span>${escapeHtml(group.label)}</span>
        <span class="flex-1 h-px bg-amber-500/25"></span>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
        ${group.items.map(sk => {
          const on = pickedSkills.includes(sk.id);
          const locked = (sk.minLevel || 1) > 3;
          const school = SPELL_SCHOOL_LABELS[sk.school || sk.spellSchool] || '';
          const summary = formatSkillDamageOrSave(sk) || formatSkillRangeText(sk);
          return `
            <button type="button" data-picker-spell="${escapeHtml(sk.id)}" ${locked ? 'disabled' : ''} class="spell-picker-card ${on ? 'spell-picker-card-selected' : ''} ${locked ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'}">
              <div class="w-7 h-7 shrink-0 flex items-center justify-center bg-slate-950/90 border ${on ? 'border-amber-300 text-amber-300' : 'border-slate-700 text-indigo-300'}">
                <i class="fa-solid ${sk.icon || 'fa-wand-sparkles'} text-xs"></i>
              </div>
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-1">
                  <span class="text-xs font-bold truncate">${escapeHtml(sk.name)}</span>
                  <span class="font-mono-retro text-[9.5px] px-1 py-0.5 bg-slate-950/90 border border-slate-700 text-amber-200 shrink-0">${locked ? `Lv.${sk.minLevel}` : `${school ? `${school}·` : ''}${getSkillActionCostText(sk)}`}</span>
                </div>
                <div class="text-[10px] text-slate-400 truncate mt-0.5">${escapeHtml(summary || sk.desc || '')}</div>
              </div>
              <span class="text-xs font-black shrink-0 ${on ? 'text-amber-300' : 'text-slate-600'}">${locked ? '🔒' : on ? '✔' : '○'}</span>
            </button>
          `;
        }).join('')}
      </div>
    </div>
  `).join('');

  bodyEl.scrollTop = prevScroll;

  bodyEl.querySelectorAll('[data-picker-spell]').forEach(btn => {
    const sk = selectableSkills.find(s => s.id === btn.dataset.pickerSpell);
    if (!sk) return;
    btn.addEventListener('mouseenter', () => {
      if (previewEl) {
        const meta = [getSkillLevelBadge(sk), getSkillActionCostText(sk), formatSkillRangeText(sk), formatSkillDamageOrSave(sk)].filter(Boolean).join(' · ');
        previewEl.innerHTML = `<b class="text-amber-200">${escapeHtml(sk.name)}</b> <span class="font-mono-retro text-sky-300 text-[10.5px]">[${escapeHtml(meta)}]</span> — ${escapeHtml(sk.desc || '')}`;
      }
    });
    bindLongPress(
      btn,
      () => {
        if (!(sk.minLevel > 3)) {
          toggleSkillSelection(slotId, sk.id);
        } else {
          openSkillDetailModal(tpl.name, sk);
        }
      },
      () => openSkillDetailModal(tpl.name, sk)
    );
  });
}

/* =====================================================================
   主渲染函式（相容所有舊呼叫點 window.renderPrepCards()）
   ===================================================================== */
export function renderPrepCards() {
  const tabsEl = document.getElementById('prep-party-tabs');
  const startBtn = document.getElementById('btn-start-battle');
  const counter = document.getElementById('prep-roster-counter');
  if (!tabsEl) return;

  // 首次進入小隊編組畫面時，若全隊尚未配置則自動帶入 4 人推薦陣容以展現英雄檔案全貌
  if (!hasInitializedDefaultParty && prepState.heroSlots.every(id => !id)) {
    hasInitializedDefaultParty = true;
    populateDefaultRecommendedSilently();
  }

  if (selectedPrepSlotIndex >= prepState.partySize) {
    selectedPrepSlotIndex = Math.max(0, prepState.partySize - 1);
  }

  renderLegacyVault();
  renderPartySizeButtons();
  renderDifficultyButtons();
  syncActiveHeroIds();

  let customHeroes = [];
  try {
    customHeroes = loadCustomHeroes();
  } catch (error) {
    showToast(`無法載入自訂角色名冊：${error.message}`);
  }

  const analyses = Array.from({ length: prepState.partySize }, (_, idx) => analyzeSlot(idx));
  const isFull = prepState.activeHeroIds.length === prepState.partySize;
  const hasInvalidSpellSelection = analyses.some(a => a.hasInvalidSpellSelection);
  const hasInvalidEquipmentSelection = analyses.some(a => a.hasInvalidEquipment);

  if (counter) {
    counter.textContent = `${prepState.activeHeroIds.length}/${prepState.partySize}`;
  }

  renderPartyTabs(analyses);
  const activeAnalysis = analyses[selectedPrepSlotIndex] || analyses[0];
  renderLeftHeroColumn(activeAnalysis, customHeroes);
  renderRightAllInOneColumn(activeAnalysis);
  renderPartyRoleBalance(analyses);

  const canStart = isFull && !hasInvalidSpellSelection && !hasInvalidEquipmentSelection;
  if (startBtn) {
    startBtn.disabled = !canStart;
    startBtn.classList.toggle('opacity-50', !canStart);
  }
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
    Object.keys(prepState.selectedSubclasses).forEach(id => {
      if (getBaseHeroId(id) === heroId) delete prepState.selectedSubclasses[id];
    });
    Object.keys(prepState.equipmentChoices).forEach(id => {
      if (getBaseHeroId(id) === heroId) delete prepState.equipmentChoices[id];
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
    startNewCampaign(
      prepState.activeHeroIds,
      prepState.selectedSkills,
      selectedLegacyItem,
      prepState.selectedSubclasses,
      prepState.equipmentChoices,
      prepState.difficulty
    );
  } catch (error) {
    showToast(`無法開始遠征：${error.message}`);
    return;
  }
  prepState.selectedLegacyUid = null;
  closePrepSpellPickerModal();
  closePrepDifficultyVaultModal();
  document.getElementById('result-modal')?.classList.add('hidden');
  document.getElementById('screen-title')?.classList.add('hidden');
  document.getElementById('screen-prep')?.classList.add('hidden');
  document.getElementById('screen-battle')?.classList.add('hidden');
  document.getElementById('screen-map')?.classList.remove('hidden');
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }
  if (typeof window.renderCampaignMap !== 'function') {
    throw new Error('遠征路線圖尚未初始化。');
  }
  window.renderCampaignMap();
}

export function returnToPrep() {
  cancelPendingRollResolution(false);
  battleState.sessionId = (battleState.sessionId || 0) + 1;
  battleState.active = false;
  battleState.isAnimating = false;
  battleState.multiSelectState = null;
  battleState.activeZones = [];
  closePrepSpellPickerModal();
  closePrepDifficultyVaultModal();
  document.getElementById('result-modal')?.classList.add('hidden');
  document.getElementById('screen-title')?.classList.add('hidden');
  document.getElementById('screen-map')?.classList.add('hidden');
  document.getElementById('screen-battle')?.classList.add('hidden');
  document.getElementById('screen-prep')?.classList.remove('hidden');
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }
  renderDifficultyButtons();
  renderPrepCards();
}
