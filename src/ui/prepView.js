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
import {
  calculateArmorClass,
  getArmorsForClass,
  getDefaultArmorId,
  getDefaultWeaponLoadout,
  getShieldsForClass,
  getWeaponsForClass
} from '../data/characterOptions.js';
import {
  getClassSkillOptions,
  getDefaultFightingStyleId,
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
    ? getClassSkillOptions(classId, subclassId, hero.skills || [])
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
    if (skill?.fighterChoiceGroup === 'battleMasterManeuver') {
      const maneuverCount = prepState.selectedSkills[heroId].filter(selectedId =>
        skillOptions.some(candidate =>
          candidate.id === selectedId && candidate.fighterChoiceGroup === 'battleMasterManeuver'
        )
      ).length;
      if (maneuverCount >= 3) {
        showToast('戰鬥大師最多選擇三項戰技。');
        return;
      }
    }
    if (skill && isCantripSkill(skill)) {
      const selectedCantripCount = list.filter(selectedId =>
        isCantripSkill(skillOptions.find(candidate => candidate.id === selectedId))
      ).length;
      const cantripLimit = classId === 'wizard' ? 3 :
        classId === 'fighter' && subclassId === 'eldritch_knight' ? 2 : null;
      if (cantripLimit !== null && selectedCantripCount >= cantripLimit) {
        showToast(`${classId === 'wizard' ? '法師最多選擇三個戲法。' : '魔武士最多選擇兩個戲法。'}`);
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
  getPrepEquipmentChoices(heroId, hero, classId, subclassId);
  const validSkillIds = new Set(
    getClassSkillOptions(classId, subclassId, hero.skills || []).map(skill => skill.id)
  );
  prepState.selectedSkills[heroId] = (prepState.selectedSkills[heroId] || [])
    .filter(skillId => validSkillIds.has(skillId));
  renderPrepCards();
}

function getPrepEquipmentChoices(heroId, hero, classId, subclassId) {
  const savedChoice = prepState.equipmentChoices[heroId];
  if (savedChoice) {
    if (!getWeaponsForClass(classId, subclassId)
      .some(weapon => weapon.id === savedChoice.mainHand)) {
      savedChoice.mainHand = getDefaultWeaponLoadout(classId).mainHand;
      savedChoice.offHand = '';
    }
    if (!getArmorsForClass(classId, subclassId)
      .some(armor => armor.id === savedChoice.armorId)) {
      savedChoice.armorId = getDefaultArmorId(classId, subclassId);
    }
    if (!getPrepOffhandOptions(classId, subclassId, savedChoice.mainHand)
      .some(option => option.id === savedChoice.offHand)) {
      savedChoice.offHand = '';
    }
    return savedChoice;
  }

  const customChoice = hero.equipmentChoices || {};
  const defaultWeapons = getDefaultWeaponLoadout(classId);
  const weaponOptions = getWeaponsForClass(classId, subclassId);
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
    offHand: getPrepOffhandOptions(classId, subclassId, mainHand)
      .some(option => option.id === defaultOffhand) ? defaultOffhand : '',
    armorId
  };
  prepState.equipmentChoices[heroId] = choice;
  return choice;
}

function getPrepOffhandOptions(classId, subclassId, mainHand) {
  const mainWeapon = getWeaponsForClass(classId, subclassId).find(weapon => weapon.id === mainHand);
  if (!mainWeapon) return [];
  if (mainWeapon.handedness === 'two') {
    return [{ id: '', name: '雙手武器（無法裝備副手）' }];
  }
  const options = [
    { id: '', name: '空手（雙手持用可變武器）' },
    ...getShieldsForClass(classId, subclassId),
    ...(mainWeapon.light
      ? getWeaponsForClass(classId, subclassId).filter(weapon =>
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
  if (key === 'mainHand' && !getPrepOffhandOptions(classId, subclassId, value)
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
  let customHeroes = [];
  try {
    customHeroes = loadCustomHeroes();
  } catch (error) {
    showToast(`無法載入自訂角色名冊：${error.message}`);
  }
  grid.innerHTML = '';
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
    const allSkillOptions = tpl
      ? getClassSkillOptions(classId, selectedSubclassId, tpl.skills || [])
      : [];
    const selectableSkills = sortSkillsBySpellLevel(
      allSkillOptions.filter(skill => !skill.isRacial && !skill.isCoreFeature)
    );
    const selectableSkillIds = new Set(selectableSkills.map(skill => skill.id));
    const pickedSkills = tpl
      ? (prepState.selectedSkills[slotId] || tpl.defaultSkills)
        .filter(skillId => selectableSkillIds.has(skillId))
      : [];
    if (classId === 'fighter' && !pickedSkills.some(skillId =>
      selectableSkills.some(skill => skill.id === skillId && skill.fighterChoiceGroup === 'fightingStyle')
    )) pickedSkills.push('f_defense_style');
    if (classId === 'ranger' && !pickedSkills.some(skillId =>
      selectableSkills.some(skill => skill.id === skillId && skill.fighterChoiceGroup === 'fightingStyle')
    )) pickedSkills.push(getDefaultFightingStyleId(classId));
    if (tpl) {
      prepState.selectedSkills[slotId] = [...pickedSkills];
    }
    const equipmentChoice = tpl
      ? getPrepEquipmentChoices(slotId, tpl, classId, selectedSubclassId)
      : null;
    const weaponOptions = tpl ? getWeaponsForClass(classId, selectedSubclassId) : [];
    const mainWeapon = weaponOptions.find(weapon => weapon.id === equipmentChoice?.mainHand);
    const offhandOptions = tpl
      ? getPrepOffhandOptions(classId, selectedSubclassId, equipmentChoice.mainHand)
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
    const selectedSpells = tpl
      ? pickedSkills.map(skillId => selectableSkills.find(skill => skill.id === skillId))
        .filter(skill => isSpellSkill(skill) || isCantripSkill(skill))
      : [];
    const selectedSpellCount = selectedSpells.length;
    const selectedCantripCount = selectedSpells.filter(isCantripSkill).length;
    const selectedLeveledSpellCount = selectedSpells.filter(isSpellSkill).length;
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

    const skillsHtml = selectableSkills.map(sk => {
      const on = pickedSkills.includes(sk.id);
      const locked = sk.minLevel > 3;
      const costLabel = sk.isCantrip
        ? '戲法'
        : sk.maneuverMovement
          ? '移動中'
          : sk.spellLevel
          ? `${sk.spellLevel}環`
          : sk.requiresActionAndBonusAction
            ? '主要+附贈'
            : sk.isBonusAction
              ? '附贈'
              : sk.isFreeAction
                ? '自由'
                : '主要';
      return `
        <button type="button" data-skill-btn="${escapeHtml(sk.id)}" ${locked ? `disabled title="Lv.${sk.minLevel} 解鎖"` : ''} class="w-full px-2.5 py-1.5 rounded-xl border text-left text-xs flex items-center justify-between gap-1.5 transition ${
          on ? 'bg-amber-500/20 border-amber-400 text-white font-bold' : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:border-slate-600'
        }">
          <span class="truncate"><i class="fa-solid ${sk.icon} mr-1.5 text-amber-400"></i>${sk.name}</span>
          <span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-950/80 text-amber-300 shrink-0">${locked ? `Lv.${sk.minLevel}` : costLabel}</span>
        </button>
      `;
    }).join('');
    const equipmentHtml = tpl ? `
      <details data-equipment-list class="rounded-xl border border-slate-800 bg-slate-950/40">
        <summary class="cursor-pointer px-2.5 py-2 text-[11px] font-bold text-slate-300">武器與護甲 <span class="text-amber-300">(${mainWeapon?.name || '未設定'} · AC ${displayedAc})</span></summary>
        <div class="grid grid-cols-1 gap-2 px-2 pb-2 sm:grid-cols-2">
          <label class="text-[10px] font-bold text-slate-400">右手武器
            <select data-equipment="mainHand" data-equipment-hero="${escapeHtml(slotId)}" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white">
              ${weaponOptions.map(weapon => `<option value="${escapeHtml(weapon.id)}" ${weapon.id === equipmentChoice.mainHand ? 'selected' : ''}>${escapeHtml(weapon.name)} · ${weapon.diceCount}d${weapon.diceSides} ${weapon.ranged ? '遠程' : weapon.reach ? '觸及' : weapon.handedness === 'two' ? '雙手' : weapon.finesse ? '靈巧' : '單手'}${weapon.light ? ' · 輕型' : ''}${weapon.heavy ? ' · 重型' : ''}</option>`).join('')}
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
          <div class="w-9 h-9 rounded-xl bg-gradient-to-br ${tpl.tokenBg} border flex items-center justify-center text-white shadow">
            <i class="fa-solid ${tpl.icon}"></i>
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5">
              <h3 class="truncate font-bold text-white text-sm">${escapeHtml(tpl.name)}</h3>
              ${isCustom ? '<span class="shrink-0 rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-black text-amber-200">自訂</span>' : ''}
            </div>
            <div class="text-[10px] text-amber-300/90">${escapeHtml(tpl.className)}</div>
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
          <span>HP <b>${tpl.maxHp}</b></span><span>AC <b>${displayedAc}</b></span>
          <span>移動 <b>${tpl.move}格</b></span><span class="text-amber-300">${escapeHtml(tpl.roleTag)}</span>
        </div>
        ${tpl.skills.some(skill => skill.isRacial) ? `<div class="rounded-lg border border-amber-400/25 bg-amber-950/20 px-2 py-1.5 text-[10px] text-amber-200">種族能力：${tpl.skills.filter(skill => skill.isRacial).map(skill => escapeHtml(skill.name)).join('、')}</div>` : ''}
        ${allSkillOptions.some(skill => skill.isCoreFeature && !skill.isRacial && skill.subclassId) ? `<div class="rounded-lg border border-purple-400/25 bg-purple-950/20 px-2 py-1.5 text-[10px] text-purple-200">學派專有技能：${allSkillOptions.filter(skill => skill.isCoreFeature && !skill.isRacial && skill.subclassId).map(skill => escapeHtml(skill.name)).join('、')}</div>` : ''}
        ${equipmentHtml}
        <details data-skill-list class="rounded-xl border border-slate-800 bg-slate-950/40">
          <summary class="cursor-pointer px-2.5 py-2 text-[11px] font-bold text-slate-300">能力／法術配搭 <span class="text-amber-300">(${pickedSkills.length} 項${classId === 'fighter' && selectedSubclassId === 'eldritch_knight' ? ` · 戲法 ${selectedCantripCount}/2 · 法術 ${selectedLeveledSpellCount}/${spellLimit}` : classId === 'wizard' ? ` · 戲法 ${selectedCantripCount}/3 · 法術 ${selectedLeveledSpellCount}/${spellLimit}` : spellLimit ? ` · 法術 ${selectedSpellCount}/${spellLimit}` : ''})</span></summary>
          <div class="space-y-1.5 px-2 pb-2">${skillsHtml}</div>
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
    grid.appendChild(card);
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
