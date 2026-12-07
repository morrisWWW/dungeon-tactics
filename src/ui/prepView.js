/** 戰前組隊與難度選擇畫面。 */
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
  isCantripSkill,
  getSpellSelectionLimit,
  getSubclass,
  getSubclassOptions,
  getSubclassSpellValidation,
  isSpellSkill,
  sortSkillsBySpellLevel
} from '../data/classRules.js';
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
  prepState.selectedSubclasses = {};
  prepState.equipmentChoices = {};
  prepState.heroSlots.forEach(id => {
    const hero = getHeroTemplate(id);
    prepState.selectedSkills[id] = [...hero.defaultSkills];
    prepState.selectedSubclasses[id] = hero.subclassId || getDefaultSubclassId(hero.classId || hero.id);
  });
  renderPrepCards();
  showToast(`已套用${prepState.partySize} 人推薦陣容！`);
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

  /* 2. 子職業單選組（圖騰、獵物、野獸夥伴、大地地形、龍族先祖、魔契恩賜等） */
  const choiceGroups = new Map();
  baseOptions.forEach(s => {
    if (!s.choiceGroup) return;
    if (!choiceGroups.has(s.choiceGroup)) choiceGroups.set(s.choiceGroup, []);
    choiceGroups.get(s.choiceGroup).push(s);
  });
  choiceGroups.forEach(group => {
    picked.push(shuffleArray(group)[0].id);
  });

  /* 3. 重新取得（含所選單選組解鎖的項目，例如刃契／大地結社等） */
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

  /* 6. 環階法術（依 07_roster_decisions.md 規則與學派限制，且確保至少 1 個攻擊或控場法術） */
  const spellLimit = getSpellSelectionLimit(classId, tpl.stats || {}, 3, subclassId);
  const spellPool = options.filter(s => isSpellSkill(s) && !picked.includes(s.id));
  if (spellLimit > 0 && spellPool.length > 0) {
    const chosenSpells = [];
    if (classId === 'fighter' && subclassId === 'eldritch_knight') {
      /* 奧法騎士：至少 2 個防護／塑能法術 */
      const ekPrimary = shuffleArray(spellPool.filter(s => ['abjuration', 'evocation'].includes(s.school)));
      const ekOff = ekPrimary.find(isOffensiveOrControlSpell);
      if (ekOff) chosenSpells.push(ekOff);
      for (const s of ekPrimary) {
        if (chosenSpells.length >= Math.min(2, spellLimit)) break;
        if (!chosenSpells.some(c => c.id === s.id)) chosenSpells.push(s);
      }
    } else if (classId === 'rogue' && subclassId === 'arcane_trickster') {
      /* 詭術師：嚴格限惑控與幻術學派 */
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
    const chosenSub = subclasses.length > 0
      ? shuffleArray(subclasses)[0]
      : null;
    const subclassId = chosenSub?.id || getDefaultSubclassId(classId);
    prepState.selectedSubclasses[slotId] = subclassId;
    const randomSkills = buildRandomSkillsForHero(tpl, classId, subclassId);
    prepState.selectedSkills[slotId] = randomSkills;
    const defaultLoadout = getDefaultWeaponLoadout(classId);
    const defaultArmorId = getDefaultArmorId(classId, subclassId);
    prepState.equipmentChoices[slotId] = {
      mainHand: defaultLoadout.mainHand,
      offHand: defaultLoadout.offHand,
      armorId: defaultArmorId
    };
    summaryNames.push(`${tpl.name.split(' · ')[0]}(${chosenSub?.name?.split(' ')[0] || classId})`);
  });

  renderPartySizeButtons();
  renderPrepCards();
  showToast(`🎲 已隨機生成 ${targetSize} 人陣容：${summaryNames.join('、')}！`);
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
  const openIndex = prepState.heroSlots.findIndex(id => !id);
  const slotIndex = openIndex >= 0 ? openIndex : prepState.partySize - 1;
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
}

export function selectSubclassForHero(heroId, subclassId) {
  const hero = getHeroTemplate(heroId);
  if (!hero) return;
  const classId = hero.classId || hero.id;
  if (!getSubclass(classId, subclassId)) {
    showToast('所選子職業不屬於此職業。');
    return;
  }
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
    { id: '', name: '空手（雙手持用可變武器）' },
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

export function renderPrepCards() {
  const grid = document.getElementById('prep-heroes-grid');
  const counter = document.getElementById('prep-roster-counter');
  const startBtn = document.getElementById('btn-start-battle');
  if (!grid) return;

  const savedScrollX = window.scrollX;
  const savedScrollY = window.scrollY;
  const savedGridMinHeight = grid.offsetHeight;
  const savedSkillScrollTops = new Map();
  Array.from(grid.children).forEach(card => {
    const slotKey = card.dataset.prepSlot;
    const scrollBox = card.querySelector('[data-skill-scroll]');
    if (slotKey !== undefined && scrollBox) {
      savedSkillScrollTops.set(slotKey, scrollBox.scrollTop);
    }
  });

  const openSkillLists = new Set(
    Array.from(grid.children)
      .filter(card => card.querySelector('[data-skill-list]')?.open)
      .map(card => card.dataset.prepSlot)
  );
  const openEquipmentLists = new Set(
    Array.from(grid.children)
      .filter(card => card.querySelector('[data-equipment-list]')?.open)
      .map(card => card.dataset.prepSlot)
  );
  renderLegacyVault();
  renderPartySizeButtons();
  syncActiveHeroIds();
  const isFull = prepState.activeHeroIds.length === prepState.partySize;
  counter.textContent = `已選冒險者：${prepState.activeHeroIds.length} / ${prepState.partySize}`;

  grid.className = `grid grid-cols-1 sm:grid-cols-2 ${prepState.partySize === 6 ? 'xl:grid-cols-3' : 'xl:grid-cols-2'} gap-3`;
  if (savedGridMinHeight > 0) {
    grid.style.minHeight = `${savedGridMinHeight}px`;
  }
  let customHeroes = [];
  try {
    customHeroes = loadCustomHeroes();
  } catch (error) {
    showToast(`無法載入自訂角色名冊：${error.message}`);
  }
  const fragment = document.createDocumentFragment();
  let hasInvalidSpellSelection = false;
  let hasInvalidEquipmentSelection = false;
  Array.from({ length: prepState.partySize }, (_, slotIndex) => {
    const slotId = prepState.heroSlots[slotIndex] || '';
    const tpl = slotId ? getHeroTemplate(slotId) : null;
    const sourceHeroId = tpl?.sourceHeroId || tpl?.id || '';
    const isCustom = Boolean(tpl?.isCustom);
    const classId = tpl?.classId || tpl?.id;
    const selectedSubclassId = tpl
      ? prepState.selectedSubclasses[slotId] || tpl.subclassId || getDefaultSubclassId(classId)
      : null;
    const selectedSubclass = getSubclass(classId, selectedSubclassId);
    const rawPicked = tpl ? (prepState.selectedSkills[slotId] || tpl.defaultSkills) : [];
    const allSkillOptions = tpl
      ? getClassSkillOptions(classId, selectedSubclassId, tpl.skills || [], [], rawPicked)
      : [];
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
    const pickedSkills = tpl
      ? rawPicked.filter(skillId => selectableSkillIds.has(skillId))
      : [];
    const defaultStyleId = tpl ? getDefaultFightingStyleId(classId) : null;
    if (defaultStyleId && !pickedSkills.some(skillId =>
      selectableSkills.some(skill => skill.id === skillId && skill.fighterChoiceGroup === 'fightingStyle')
    )) pickedSkills.push(defaultStyleId);
    if (tpl) {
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
    }
    const equipmentChoice = tpl
      ? getPrepEquipmentChoices(slotId, tpl, classId, selectedSubclassId)
      : null;
    const weaponOptions = tpl ? getWeaponsForClass(classId, selectedSubclassId, pickedSkills) : [];
    const mainWeapon = weaponOptions.find(weapon => weapon.id === equipmentChoice?.mainHand);
    const offhandOptions = tpl
      ? getPrepOffhandOptions(classId, selectedSubclassId, equipmentChoice.mainHand, pickedSkills)
      : [];
    const armorOptions = tpl ? getArmorsForClass(classId, selectedSubclassId) : [];
    const selectedShield = getShieldsForClass(classId, selectedSubclassId)
      .find(shield => shield.id === equipmentChoice?.offHand);
    const hasInvalidEquipment = Boolean(tpl && (
      !mainWeapon ||
      !offhandOptions.some(option => option.id === equipmentChoice.offHand) ||
      !armorOptions.some(armor => armor.id === equipmentChoice.armorId)
    ));
    if (hasInvalidEquipment) hasInvalidEquipmentSelection = true;
    const defenseStyle = pickedSkills.some(skillId =>
      selectableSkills.some(skill => skill.id === skillId &&
        skill.fighterChoiceGroup === 'fightingStyle' && skill.fighterStyle === 'defense')
    );
    const displayedAc = tpl
      ? calculateArmorClass(
          classId, tpl.stats, equipmentChoice.armorId, selectedShield?.id || '',
          selectedSubclassId, defenseStyle
        )
      : null;
    const displayedHp = tpl
      ? tpl.maxHp + (!tpl.isCustom && classId === 'sorcerer' && selectedSubclassId === 'draconic' ? 3 : 0)
      : null;
    const selectedArmorObj = armorOptions.find(armor => armor.id === equipmentChoice?.armorId);
    const displayedMove = tpl
      ? tpl.move +
        (classId === 'rogue' && selectedSubclassId === 'thief' ? 1 : 0) -
        (classId === 'monk' && ((selectedArmorObj && selectedArmorObj.category !== 'none') || Boolean(selectedShield)) ? 2 : 0)
      : null;
    const raceObj = tpl?.raceId ? RACES.find(race => race.id === tpl.raceId) : null;
    const displayedRaceName = tpl?.raceName || raceObj?.name || '';
    const displayedRaceFeatures = tpl
      ? (Array.isArray(tpl.raceFeatures) && tpl.raceFeatures.length > 0
          ? tpl.raceFeatures
          : (raceObj?.features || []))
      : [];
    const displayedClassName = tpl && selectedSubclass
      ? `${tpl.className.split(' Lv.')[0]} Lv.3（${selectedSubclass.name}）`
      : tpl?.className || '';
    const selectedSpells = tpl
      ? pickedSkills.map(skillId => selectableSkills.find(skill => skill.id === skillId))
        .filter(skill => isSpellSkill(skill) || isCantripSkill(skill))
      : [];
    const selectedSpellCount = selectedSpells.length;
    const selectedCantripCount = selectedSpells.filter(isCantripSkill).length;
    const selectedLeveledSpellCount = selectedSpells.filter(isSpellSkill).length;
    const cantripLimit = tpl ? getCantripSelectionLimit(classId, selectedSubclassId) : null;
    const spellLimit = tpl
      ? getSpellSelectionLimit(classId, tpl.stats, 3, selectedSubclassId)
      : 0;
    const spellValidation = tpl
      ? getSubclassSpellValidation(classId, selectedSubclassId, selectedSpells, spellLimit)
      : '';
    const fighterValidation = tpl
      ? getFighterSelectionValidation(classId, selectedSubclassId, pickedSkills)
      : '';
    const selectionValidation = spellValidation || fighterValidation;
    if (selectionValidation) hasInvalidSpellSelection = true;
    const card = document.createElement('div');
    card.dataset.prepSlot = String(slotIndex);
    card.className = `fantasy-panel rounded-2xl p-3.5 sm:p-4 flex flex-col gap-3 min-h-[190px] transition ${
      tpl ? 'border-amber-400/35' : 'border-dashed border-slate-700'
    }`;

    const selectedManeuverCount = pickedSkills.filter(id =>
      selectableSkills.some(s => s.id === id && s.fighterChoiceGroup === 'battleMasterManeuver')
    ).length;
    const selectedMetaCount = pickedSkills.filter(id =>
      selectableSkills.some(s => s.id === id && s.sorcererChoiceGroup === 'metamagic')
    ).length;
    const selectedInvCount = pickedSkills.filter(id =>
      selectableSkills.some(s => s.id === id && s.warlockChoiceGroup === 'invocation')
    ).length;
    const extraCountBadges = [
      classId === 'fighter' && selectedSubclassId === 'battle_master' ? `戰技 ${selectedManeuverCount}/3` : '',
      classId === 'sorcerer' ? `超魔 ${selectedMetaCount}/2` : '',
      classId === 'warlock' ? `祈喚 ${selectedInvCount}/2` : ''
    ].filter(Boolean).join(' · ');

    const skillGroups = [
      { label: '戰鬥風格與子職業配置', items: selectableSkills.filter(sk => sk.fighterChoiceGroup === 'fightingStyle' || Boolean(sk.choiceGroup)) },
      { label: `戰鬥大師戰技 (${selectedManeuverCount}/3)`, items: selectableSkills.filter(sk => sk.fighterChoiceGroup === 'battleMasterManeuver') },
      { label: `術士超魔 (${selectedMetaCount}/2)`, items: selectableSkills.filter(sk => sk.sorcererChoiceGroup === 'metamagic') },
      { label: `邪術師魔能祈喚 (${selectedInvCount}/2)`, items: selectableSkills.filter(sk => sk.warlockChoiceGroup === 'invocation') },
      { label: `保留戲法${cantripLimit !== null ? ` (${selectedCantripCount}/${cantripLimit})` : ''}`, items: selectableSkills.filter(sk => isCantripSkill(sk)) },
      { label: isArcaneTrickster ? '1 環保留法術（僅限惑控／幻術學派）' : '1 環保留法術', items: selectableSkills.filter(sk => isSpellSkill(sk) && sk.spellLevel === 1) },
      { label: '2 環保留法術', items: selectableSkills.filter(sk => isSpellSkill(sk) && sk.spellLevel === 2) },
      { label: '3 環保留法術（Lv.5 解鎖）', items: selectableSkills.filter(sk => isSpellSkill(sk) && sk.spellLevel === 3) }
    ];
    const groupedIds = new Set(skillGroups.flatMap(g => g.items.map(s => s.id)));
    const otherSkills = selectableSkills.filter(sk => !groupedIds.has(sk.id));
    if (otherSkills.length) skillGroups.unshift({ label: '職業技能', items: otherSkills });

    const renderSkillButton = sk => {
      const on = pickedSkills.includes(sk.id);
      const locked = sk.minLevel > 3;
      const costLabel = sk.isCantrip
        ? '戲法'
        : sk.maneuverMovement
          ? '移動中'
          : sk.isReaction
            ? '反應'
            : sk.type === 'passive'
              ? '被動'
              : sk.spellLevel
                ? `${sk.spellLevel}環`
                : sk.requiresActionAndBonusAction
                  ? '主要+附贈'
                  : sk.isBonusAction
                    ? '附贈'
                    : sk.isFreeAction
                      ? '自由'
                      : '主要';
      const schoolTag = isSpellSkill(sk) && SPELL_SCHOOL_LABELS[sk.school || sk.spellSchool]
        ? `${SPELL_SCHOOL_LABELS[sk.school || sk.spellSchool]}·`
        : '';
      return `
        <button type="button" data-skill-btn="${escapeHtml(sk.id)}" ${locked ? `disabled title="Lv.${sk.minLevel} 解鎖"` : ''} class="w-full px-2.5 py-1.5 rounded-xl border text-left text-xs flex items-center justify-between gap-1.5 transition ${
          locked
            ? 'bg-slate-950/50 border-slate-800/60 text-slate-500 cursor-not-allowed opacity-70'
            : on
              ? 'bg-amber-500/20 border-amber-400 text-white font-bold'
              : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:border-slate-600'
        }">
          <span class="truncate"><i class="fa-solid ${sk.icon} mr-1.5 text-amber-400"></i>${sk.name}</span>
          <span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-950/80 text-amber-300 shrink-0">${locked ? `Lv.${sk.minLevel}` : `${schoolTag}${costLabel}`}</span>
        </button>
      `;
    };

    const skillsHtml = skillGroups
      .filter(group => group.items.length > 0)
      .map(group => `
        <div class="pt-1.5 first:pt-0">
          <div class="text-[10px] font-bold text-slate-400 mb-1 px-1">${escapeHtml(group.label)}</div>
          <div class="space-y-1">${group.items.map(renderSkillButton).join('')}</div>
        </div>
      `).join('');
    const equipmentHtml = tpl ? `
      <details data-equipment-list class="rounded-xl border border-slate-800 bg-slate-950/40">
        <summary class="cursor-pointer px-2.5 py-2 text-[11px] font-bold text-slate-300">武器與護甲 <span class="text-amber-300">(${mainWeapon?.name || '未設定'} · AC ${displayedAc})</span></summary>
        <div class="grid grid-cols-1 gap-2 px-2 pb-2 sm:grid-cols-2">
          <label class="text-[10px] font-bold text-slate-400">右手武器
            <select data-equipment="mainHand" data-equipment-hero="${escapeHtml(slotId)}" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white">
              ${weaponOptions.map(weapon => `<option value="${escapeHtml(weapon.id)}" ${weapon.id === equipmentChoice.mainHand ? 'selected' : ''}>${escapeHtml(weapon.name)} · ${weapon.netRestrain ? '束縛(DC10)' : `${weapon.diceCount}d${weapon.diceSides}`} ${weapon.ranged ? '遠程' : weapon.reach ? '觸及' : weapon.handedness === 'two' ? '雙手' : weapon.finesse ? '靈巧' : '單手'}${weapon.thrown ? ` · 投擲${weapon.normalRangeTiles}/${weapon.maxRangeTiles}格` : ''}${weapon.light ? ' · 輕型' : ''}${weapon.heavy ? ' · 重型' : ''}</option>`).join('')}
            </select>
          </label>
          <label class="text-[10px] font-bold text-slate-400">左手／副手
            <select data-equipment="offHand" data-equipment-hero="${escapeHtml(slotId)}" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white">
              ${offhandOptions.map(option => `<option value="${escapeHtml(option.id)}" ${option.id === equipmentChoice.offHand ? 'selected' : ''}>${escapeHtml(option.name)}${option.slot === 'shield' ? ' · AC +2' : option.diceSides ? ` · ${option.diceCount}d${option.diceSides}` : ''}</option>`).join('')}
            </select>
          </label>
          <label class="text-[10px] font-bold text-slate-400 sm:col-span-2">護甲（按職業熟練範圍）
            <select data-equipment="armorId" data-equipment-hero="${escapeHtml(slotId)}" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white">
              ${armorOptions.map(armor => `<option value="${escapeHtml(armor.id)}" ${armor.id === equipmentChoice.armorId ? 'selected' : ''}>${escapeHtml(armor.name)} · AC ${armor.armorBase}${armor.dexCap === null ? ' +敏捷' : armor.dexCap ? ` +敏捷（最多 ${armor.dexCap}）` : ''}</option>`).join('')}
            </select>
          </label>
          <p class="sm:col-span-2 text-[10px] ${hasInvalidEquipment ? 'text-rose-300' : 'text-slate-500'}">${hasInvalidEquipment ? '所選武器或護甲組合不符合熟練或雙手持用規則。' : mainWeapon?.description || ''}</p>
        </div>
      </details>
    ` : '';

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
          <div class="w-9 h-9 rounded-xl bg-gradient-to-br ${tpl.tokenBg} border-2 border-amber-300/90 ring-2 ring-sky-300/60 flex items-center justify-center text-white shadow-[0_0_10px_rgba(56,189,248,0.4)]">
            <i class="fa-solid ${tpl.icon}"></i>
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <h3 class="truncate font-bold text-white text-sm">${escapeHtml(tpl.name)}</h3>
              ${displayedRaceName ? `<span class="shrink-0 rounded-full border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 text-[9px] font-bold text-sky-200">${escapeHtml(displayedRaceName.split(' (')[0])}</span>` : ''}
              ${isCustom ? '<span class="shrink-0 rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-black text-amber-200">自訂</span>' : ''}
            </div>
            <div class="text-[10px] text-amber-300/90">${escapeHtml(displayedClassName)}</div>
            <label class="block text-[10px] font-bold text-slate-400 mt-2">子職業
              <select data-subclass-slot="${escapeHtml(slotId)}" aria-label="${escapeHtml(tpl.name)} 子職業"
                class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white">
                ${getSubclassOptions(classId).map(option => `<option value="${escapeHtml(option.id)}" ${option.id === selectedSubclassId ? 'selected' : ''}>${escapeHtml(option.name)}</option>`).join('')}
              </select>
            </label>
            ${selectedSubclass ? `<p class="text-[10px] text-slate-500">${escapeHtml(selectedSubclass.feature)}</p>` : ''}
          </div>
          ${isCustom ? `<button type="button" data-delete-custom="${escapeHtml(sourceHeroId)}" aria-label="刪除自訂角色 ${escapeHtml(tpl.name)}" class="rounded-lg px-2 py-1 text-[10px] font-bold text-rose-200 bg-rose-950/60 hover:bg-rose-900">刪除</button>` : ''}
        </div>
        <div class="flex flex-wrap gap-1.5 text-[10px] text-slate-300 bg-slate-950/70 p-2 rounded-xl border border-slate-800/80">
          <span>HP <b>${displayedHp}</b></span><span>AC <b>${displayedAc}</b></span>
          <span>移動 <b>${displayedMove}格</b></span><span class="text-amber-300">${escapeHtml(tpl.roleTag)}</span>
        </div>
        <div class="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-center" aria-label="六大屬性">
          ${[
            { key: 'str', zh: '力量', en: 'STR' },
            { key: 'dex', zh: '敏捷', en: 'DEX' },
            { key: 'con', zh: '體質', en: 'CON' },
            { key: 'int', zh: '智力', en: 'INT' },
            { key: 'wis', zh: '感知', en: 'WIS' },
            { key: 'cha', zh: '魅力', en: 'CHA' }
          ].map(ab => {
            const mod = tpl.stats?.[ab.key] ?? 0;
            const score = tpl.abilityScores?.[ab.key] ?? (10 + mod * 2);
            const modStr = mod >= 0 ? `+${mod}` : `${mod}`;
            const tone = mod >= 3 ? 'border-amber-400/45 text-amber-200' : mod > 0 ? 'border-emerald-500/30 text-emerald-200' : mod < 0 ? 'border-rose-500/30 text-rose-300' : 'border-slate-800 text-slate-300';
            return `
              <div class="rounded-lg border ${tone} bg-slate-950/85 px-1.5 py-1">
                <div class="text-[9px] text-slate-400 font-bold leading-tight">${ab.zh} <span class="opacity-75">${ab.en}</span></div>
                <div class="text-xs font-black text-white leading-tight mt-0.5">${score} <span class="text-[10px] font-bold ${mod >= 0 ? 'text-amber-300' : 'text-rose-400'}">(${modStr})</span></div>
              </div>
            `;
          }).join('')}
        </div>
        ${displayedRaceFeatures.length ? `<div class="rounded-lg border border-sky-400/25 bg-sky-950/20 px-2 py-1.5 text-[10px] text-sky-200"><span class="font-bold text-sky-300">種族特性（${escapeHtml(displayedRaceName || '冒險者')}）：</span>${displayedRaceFeatures.map(feature => escapeHtml(feature)).join('；')}</div>` : ''}
        ${tpl.skills.some(skill => skill.isRacial) ? `<div class="rounded-lg border border-amber-400/25 bg-amber-950/20 px-2 py-1.5 text-[10px] text-amber-200">種族主動技能：${tpl.skills.filter(skill => skill.isRacial).map(skill => escapeHtml(skill.name)).join('、')}</div>` : ''}
        ${allSkillOptions.some(skill => skill.isCoreFeature && !skill.isRacial && skill.subclassId && !(skill.minLevel > 3)) ? `<div class="rounded-lg border border-purple-400/25 bg-purple-950/20 px-2 py-1.5 text-[10px] text-purple-200">子職業專有能力／領域法術：${allSkillOptions.filter(skill => skill.isCoreFeature && !skill.isRacial && skill.subclassId && !(skill.minLevel > 3)).map(skill => escapeHtml(skill.name)).join('、')}</div>` : ''}
        ${equipmentHtml}
        <details data-skill-list class="rounded-xl border border-slate-800 bg-slate-950/40">
          <summary class="cursor-pointer px-2.5 py-2 text-[11px] font-bold text-slate-300">能力／法術配搭 <span class="text-amber-300">(${pickedSkills.length} 項${extraCountBadges ? ` · ${extraCountBadges}` : ''}${cantripLimit !== null ? ` · 戲法 ${selectedCantripCount}/${cantripLimit}` : ''}${spellLimit ? ` · 法術 ${selectedLeveledSpellCount}/${spellLimit}` : ''})</span></summary>
          <div data-skill-scroll class="space-y-1.5 px-2 pb-2 max-h-72 overflow-y-auto">${skillsHtml}</div>
          <p class="px-2 pb-2 text-[10px] ${selectionValidation ? 'text-rose-300' : 'text-slate-500'}">${selectionValidation ? escapeHtml(selectionValidation) : '點擊切換；長按查看規則說明。'}</p>
        </details>
      ` : '<p class="text-xs text-slate-500">從上方選擇一個職業，或選擇已創建的自訂角色。</p>'}
    `;

    card.querySelector('[data-hero-slot]')?.addEventListener('change', event => {
      selectHeroInSlot(slotIndex, event.currentTarget.value);
    });
    card.querySelector('[data-subclass-slot]')?.addEventListener('change', event => {
      selectSubclassForHero(slotId, event.currentTarget.value);
    });
    card.querySelectorAll('[data-equipment]').forEach(select => {
      select.addEventListener('change', event => {
        updateEquipmentChoice(
          event.currentTarget.dataset.equipmentHero,
          event.currentTarget.dataset.equipment,
          event.currentTarget.value
        );
      });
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
    const skillList = card.querySelector('[data-skill-list]');
    if (skillList) skillList.open = openSkillLists.has(String(slotIndex));
    const equipmentList = card.querySelector('[data-equipment-list]');
    if (equipmentList) equipmentList.open = openEquipmentLists.has(String(slotIndex));
    fragment.appendChild(card);
  });
  grid.replaceChildren(fragment);

  const restoreScrollPositions = () => {
    Array.from(grid.children).forEach(card => {
      const slotKey = card.dataset.prepSlot;
      const scrollBox = card.querySelector('[data-skill-scroll]');
      if (scrollBox && savedSkillScrollTops.has(slotKey)) {
        scrollBox.scrollTop = savedSkillScrollTops.get(slotKey);
      }
    });
    window.scrollTo({ left: savedScrollX, top: savedScrollY, behavior: 'instant' });
  };
  restoreScrollPositions();
  requestAnimationFrame(() => {
    grid.style.minHeight = '';
    restoreScrollPositions();
  });

  const canStart = isFull && !hasInvalidSpellSelection && !hasInvalidEquipmentSelection;
  startBtn.disabled = !canStart;
  startBtn.classList.toggle('opacity-50', !canStart);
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
      prepState.equipmentChoices
    );
  } catch (error) {
    showToast(`無法開始遠征：${error.message}`);
    return;
  }
  prepState.selectedLegacyUid = null;
  document.getElementById('result-modal').classList.add('hidden');
  document.getElementById('screen-prep').classList.add('hidden');
  document.getElementById('screen-battle').classList.add('hidden');
  document.getElementById('screen-map').classList.remove('hidden');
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
  document.getElementById('result-modal').classList.add('hidden');
  document.getElementById('screen-map').classList.add('hidden');
  document.getElementById('screen-battle').classList.add('hidden');
  document.getElementById('screen-prep').classList.remove('hidden');
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }
  renderDifficultyButtons();
  renderPrepCards();
}
