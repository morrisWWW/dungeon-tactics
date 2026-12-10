import { saveCustomHero } from '../core/customHeroes.js';
import { getLevelUpSkills } from '../core/levelUp.js';
import { HERO_TEMPLATES } from '../data/heroes.js';
import {
  getCantripSelectionLimit,
  getDefaultFightingStyleId,
  getDefaultMultiChoiceIds,
  getDefaultSubclassChoiceIds,
  getDefaultSubclassId,
  getClassSkillOptions,
  getFighterSelectionValidation,
  isCantripSkill,
  getSubclassSpellValidation,
  getSpellcastingAbility,
  getSubclassSpellSlots,
  getSpellSelectionLimit,
  getSubclass,
  getSubclassOptions,
  isSpellSkill,
  sortSkillsBySpellLevel
} from '../data/classRules.js';
import { SKILLS_DB } from '../data/skillsAndSpells.js';
import {
  ABILITIES,
  DRAGONBORN_ANCESTRIES,
  FEATS,
  HIGH_ELF_CANTRIP_IDS,
  POINT_BUY_COSTS,
  RACES,
  STARTING_ARMORS,
  STARTING_WEAPONS,
  buildDragonBreathSkill,
  calculateArmorClass,
  calcAbilityMod,
  getArmorsForClass,
  getDefaultArmorId,
  getDefaultWeaponLoadout,
  getDragonbornAncestry,
  getShieldsForClass,
  getWeaponsForClass
} from '../data/characterOptions.js';
import { playSfx } from './audio.js';
import { showToast } from './hudView.js';
import { bindLongPress, openSkillDetailModal } from './modals.js';
import { addHeroToFirstOpenSlot, renderPrepCards } from './prepView.js';
import {
  ACCENT_SWATCHES,
  FACIAL_DETAILS,
  HAIR_STYLES,
  HAIR_SWATCHES,
  generateRandomPortraitConfig,
  getDefaultPortraitConfig,
  getDefaultSkinColorForRace,
  getSkinSwatchesForRace,
  normalizeRaceFamily,
  renderLayeredPortraitDataUrl
} from './pixelPortraits.js';

const HIT_DICE = {
  fighter: 10, wizard: 6, cleric: 8, rogue: 8,
  barbarian: 12, warlock: 8, bard: 8, ranger: 10,
  druid: 8, monk: 8, paladin: 10, sorcerer: 6
};
const DEFAULT_SCORES = Object.fromEntries(ABILITIES.map(({ key }) => [key, 8]));
const RECOMMENDED_SCORE_ORDER = {
  fighter: ['str', 'con', 'dex', 'wis', 'cha', 'int'],
  wizard: ['int', 'con', 'dex', 'wis', 'cha', 'str'],
  cleric: ['wis', 'con', 'str', 'dex', 'cha', 'int'],
  rogue: ['dex', 'con', 'wis', 'int', 'cha', 'str'],
  barbarian: ['str', 'con', 'dex', 'wis', 'cha', 'int'],
  warlock: ['cha', 'con', 'dex', 'wis', 'int', 'str'],
  bard: ['cha', 'dex', 'con', 'wis', 'int', 'str'],
  ranger: ['dex', 'wis', 'con', 'str', 'cha', 'int'],
  druid: ['wis', 'con', 'dex', 'int', 'cha', 'str'],
  monk: ['dex', 'wis', 'con', 'str', 'cha', 'int'],
  paladin: ['str', 'cha', 'con', 'wis', 'dex', 'int'],
  sorcerer: ['cha', 'con', 'dex', 'wis', 'int', 'str']
};
const SCORES_FOR_RECOMMENDATION = [15, 14, 13, 12, 10, 8];
const AVATARS = [
  { id: 'fa-shield-halved', label: '盾徽（重甲前衛）' },
  { id: 'fa-hat-wizard', label: '法師尖帽（奧術施法）' },
  { id: 'fa-sun', label: '旭日聖徽（神術治癒）' },
  { id: 'fa-mask', label: '暗影面具（潛行遊蕩）' },
  { id: 'fa-fire-flame-curved', label: '烈焰怒火（狂戰猛攻）' },
  { id: 'fa-eye', label: '奧術之眼（魔契秘術）' },
  { id: 'fa-music', label: '吟遊樂符（激勵控場）' },
  { id: 'fa-compass', label: '荒野羅盤（遊俠獵手）' },
  { id: 'fa-leaf', label: '自然之葉（德魯伊變身）' },
  { id: 'fa-yin-yang', label: '太極氣韻（武僧拳宗）' },
  { id: 'fa-cross', label: '聖光十字（聖武士誓言）' },
  { id: 'fa-dragon', label: '龍脈印記（術士血脈）' }
];

let builderScores = { ...DEFAULT_SCORES };
let builderPortraitConfig = getDefaultPortraitConfig({ raceId: 'human_variant', classId: 'fighter' });
let lastClassId = null;
let bound = false;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function getModal() {
  return document.getElementById('character-builder-modal');
}

function getForm() {
  return document.getElementById('character-builder-form');
}

function getSelectedClass() {
  return HERO_TEMPLATES.find(hero => hero.id === getForm()?.elements.classId.value) || HERO_TEMPLATES[0];
}

function getSelectedSubclassId() {
  return getForm()?.elements.subclassId.value || getDefaultSubclassId(getSelectedClass().id);
}

function getSelectedSkills() {
  return [...(getForm()?.querySelectorAll('[name="builder-skill"]:checked') || [])]
    .map(input => input.value);
}

function getRaceBonuses(race) {
  const form = getForm();
  const base = { ...(race.abilityBonuses || {}) };
  if (race.chooseAbilityBonuses) {
    const first = form?.elements.humanBonusOne?.value || 'str';
    const second = form?.elements.humanBonusTwo?.value || 'con';
    const excluded = race.excludeAbilityBonus || null;
    if (first && first !== excluded) base[first] = (base[first] || 0) + 1;
    if (second && second !== first && second !== excluded) base[second] = (base[second] || 0) + 1;
  }
  return base;
}

function getChosenBonusAbilityCount(race) {
  const form = getForm();
  if (!race.chooseAbilityBonuses) return 0;
  const first = form?.elements.humanBonusOne?.value || '';
  const second = form?.elements.humanBonusTwo?.value || '';
  const excluded = race.excludeAbilityBonus || null;
  const valid = new Set([first, second].filter(k => k && k !== excluded));
  return valid.size;
}

function getPointCostTotal(scores = builderScores) {
  return Object.values(scores).reduce((sum, score) => sum + POINT_BUY_COSTS[score], 0);
}

function renderScoreControls() {
  const form = getForm();
  if (!form) return;
  const race = RACES.find(option => option.id === form.elements.raceId.value) || RACES[0];
  const bonuses = getRaceBonuses(race);
  const container = form.querySelector('#builder-ability-controls');
  container.innerHTML = ABILITIES.map(({ key, label }) => {
    const baseScore = builderScores[key];
    const finalScore = baseScore + (bonuses[key] || 0);
    return `
      <div class="grid grid-cols-[1fr_auto_auto_auto] items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-2 py-1.5">
        <div>
          <div class="text-xs font-bold text-white">${label}</div>
          <div class="text-[10px] text-slate-400">購點 ${POINT_BUY_COSTS[baseScore]} · 種族後 ${finalScore}（${calcAbilityMod(finalScore) >= 0 ? '+' : ''}${calcAbilityMod(finalScore)}）</div>
        </div>
        <button type="button" data-score-key="${key}" data-score-delta="-1" aria-label="${label}減少" class="rounded-md bg-slate-800 px-2 py-1 text-slate-200 hover:bg-slate-700">−</button>
        <span class="w-5 text-center text-sm font-black text-amber-200">${baseScore}</span>
        <button type="button" data-score-key="${key}" data-score-delta="1" aria-label="${label}增加" class="rounded-md bg-slate-800 px-2 py-1 text-slate-200 hover:bg-slate-700">+</button>
      </div>
    `;
  }).join('');
  const spent = getPointCostTotal();
  const remaining = 27 - spent;
  form.querySelector('#builder-point-total').textContent = `已用 ${spent} / 27 點 · 剩餘 ${remaining} 點`;
  form.querySelector('#builder-point-total').classList.toggle('text-rose-300', remaining < 0);
  form.querySelector('#builder-point-total').classList.toggle('text-emerald-300', remaining >= 0);
}

function renderClassSkills(reset = false) {
  const form = getForm();
  if (!form) return;
  const hero = getSelectedClass();
  const subclassId = getSelectedSubclassId();
  const selected = reset ? [...hero.defaultSkills] : getSelectedSkills();
  const classSkills = getClassSkillOptions(
    hero.id,
    subclassId,
    hero.skills || [],
    getLevelUpSkills(hero.id),
    selected
  )
    .filter(skill => !skill.isRacial && !skill.isCoreFeature);
  const sortedClassSkills = sortSkillsBySpellLevel(classSkills);
  const defaultStyleId = getDefaultFightingStyleId(hero.id);
  if (defaultStyleId && !selected.some(skillId =>
    classSkills.some(skill => skill.id === skillId && skill.fighterChoiceGroup === 'fightingStyle')
  )) selected.push(defaultStyleId);
  getDefaultSubclassChoiceIds(hero.id, subclassId).forEach(defaultChoiceId => {
    const choiceSkill = classSkills.find(skill => skill.id === defaultChoiceId);
    if (choiceSkill?.choiceGroup && !selected.some(skillId =>
      classSkills.some(skill => skill.id === skillId && skill.choiceGroup === choiceSkill.choiceGroup)
    )) {
      selected.push(defaultChoiceId);
    }
  });
  const defaultMultiIds = getDefaultMultiChoiceIds(hero.id, subclassId);
  if (defaultMultiIds.length) {
    const groupKey = hero.id === 'fighter'
      ? 'fighterChoiceGroup'
      : hero.id === 'sorcerer'
        ? 'sorcererChoiceGroup'
        : 'warlockChoiceGroup';
    const groupName = hero.id === 'fighter'
      ? 'battleMasterManeuver'
      : hero.id === 'sorcerer'
        ? 'metamagic'
        : 'invocation';
    if (!selected.some(id => classSkills.some(skill => skill.id === id && skill[groupKey] === groupName))) {
      defaultMultiIds.forEach(choiceId => {
        if (classSkills.some(skill => skill.id === choiceId) && !selected.includes(choiceId)) {
          selected.push(choiceId);
        }
      });
    }
  }
  if (hero.id === 'fighter' && subclassId === 'eldritch_knight' &&
    !selected.some(id => isSpellSkill(classSkills.find(s => s.id === id)))) {
    ['fire_bolt', 'shocking_grasp', 'shield', 'magic_missile', 'burning_hands'].forEach(id => {
      if (classSkills.some(s => s.id === id) && !selected.includes(id)) selected.push(id);
    });
  }
  if (hero.id === 'rogue' && subclassId === 'arcane_trickster' &&
    !selected.some(id => isSpellSkill(classSkills.find(s => s.id === id)))) {
    ['fire_bolt', 'ray_of_frost', 'tashas_laughter', 'sleep', 'color_spray'].forEach(id => {
      if (classSkills.some(s => s.id === id) && !selected.includes(id)) selected.push(id);
    });
  }
  if (reset) {
    const spellLimit = getSpellSelectionLimit(
      hero.id, getDerivedStats().modifiers, 3, getSelectedSubclassId()
    );
    const defaultSpells = selected.filter(skillId =>
      isSpellSkill(classSkills.find(skill => skill.id === skillId))
    );
    defaultSpells.slice(spellLimit).forEach(skillId => {
      selected.splice(selected.indexOf(skillId), 1);
    });
  }
  form.querySelector('#builder-skill-options').innerHTML = sortedClassSkills.map(skill => {
    const checked = selected.includes(skill.id);
    const locked = skill.minLevel > 3;
    const optionType = locked
      ? `Lv.${skill.minLevel} 解鎖`
      : skill.isCantrip
        ? '戲法'
        : skill.requiresActionAndBonusAction
          ? '主要動作＋附贈動作'
          : skill.isReaction && skill.isBonusAction
            ? '反應法術（戰棋中以附贈動作預備）'
            : skill.isReaction || skill.maneuverReaction
              ? '反應動作'
              : skill.type === 'passive' || skill.isPassive
                ? '被動能力'
                : skill.isBonusAction
                  ? '附贈動作'
                  : skill.spellLevel
                    ? `${skill.spellLevel} 環法術`
                    : '職業能力';
    return `
      <label data-builder-skill-card="${escapeHtml(skill.id)}" class="flex items-start gap-2 rounded-lg border border-slate-800 bg-slate-950/70 p-2 text-xs cursor-pointer hover:border-amber-400/50">
        <input type="checkbox" name="builder-skill" value="${escapeHtml(skill.id)}" ${checked ? 'checked' : ''} ${locked ? 'disabled' : ''} class="mt-0.5 accent-amber-400">
        <span class="min-w-0 flex-1">
          <span class="block font-bold text-white">${escapeHtml(skill.name)}</span>
          <span class="block text-[10px] text-slate-400">${escapeHtml(optionType)}</span>
        </span>
      </label>
    `;
  }).join('');
  form.querySelectorAll('[data-builder-skill-card]').forEach(card => {
    const sk = sortedClassSkills.find(s => s.id === card.dataset.builderSkillCard);
    if (!sk) return;
    bindLongPress(card, null, () => openSkillDetailModal(hero.className.split(' Lv.')[0], sk));
  });
  lastClassId = hero.id;
  updatePreview();
}

function renderSubclassOptions(reset = false) {
  const form = getForm();
  if (!form) return;
  const classId = getSelectedClass().id;
  const options = getSubclassOptions(classId);
  const previous = reset ? null : form.elements.subclassId.value;
  const selectedId = options.some(option => option.id === previous)
    ? previous
    : getDefaultSubclassId(classId);
  form.elements.subclassId.innerHTML = options.map(option =>
    `<option value="${escapeHtml(option.id)}">${escapeHtml(option.name)}</option>`
  ).join('');
  form.elements.subclassId.value = selectedId;
  const selected = getSubclass(classId, selectedId);
  form.querySelector('#builder-subclass-feature').textContent = selected?.feature || '';
}

function getDerivedStats() {
  const form = getForm();
  const classHero = getSelectedClass();
  const race = RACES.find(option => option.id === form.elements.raceId.value) || RACES[0];
  const feat = race.bonusFeat
    ? FEATS.find(option => option.id === form.elements.featId.value) || FEATS[0]
    : null;
  const subclassId = getSelectedSubclassId();
  const bonuses = getRaceBonuses(race);
  const featBonuses = feat?.abilityBonus || {};
  const scores = Object.fromEntries(ABILITIES.map(({ key }) => [
    key,
    Math.min(20, builderScores[key] + (bonuses[key] || 0) + (featBonuses[key] || 0))
  ]));
  const modifiers = Object.fromEntries(ABILITIES.map(({ key }) => [key, calcAbilityMod(scores[key])]));
  const hitDie = HIT_DICE[classHero.id];
  const draconicBonus = classHero.id === 'sorcerer' && subclassId === 'draconic' ? 3 : 0;
  const dwarvenToughnessBonus = race.dwarvenToughness ? 3 : 0;
  const maxHp = hitDie + 2 * (Math.floor(hitDie / 2) + 1) + 3 * modifiers.con +
    draconicBonus + dwarvenToughnessBonus + (feat?.hpPerLevel || 0) * 3;
  const armor = STARTING_ARMORS.find(option => option.id === form.elements.armorId.value) || STARTING_ARMORS[0];
  const shield = STARTING_ARMORS.find(option => option.id === form.elements.shieldId.value);
  const raceSpeed = race.speedTiles || 6;
  const moveTiles = classHero.id === 'monk'
    ? (armor.category === 'none' && !shield ? raceSpeed + 2 : raceSpeed)
    : raceSpeed;
  const ac = calculateArmorClass(
    classHero.id,
    modifiers,
    armor.id,
    shield?.id || '',
    subclassId,
    getSelectedSkills().some(skillId => {
      const style = getClassSkillOptions(classHero.id, subclassId, classHero.skills || [])
        .find(skill => skill.id === skillId);
      return style?.fighterStyle === 'defense';
    })
  );

  const weapon = STARTING_WEAPONS.find(option => option.id === form.elements.weaponId.value) || STARTING_WEAPONS[0];
  const isMonkWeapon = classHero.id === 'monk' && !weapon.ranged && !weapon.heavy &&
    (weapon.category === 'simple' || weapon.id === 'shortsword');
  const attackAbility = weapon.ranged
    ? modifiers.dex
    : (weapon.finesse || isMonkWeapon)
      ? Math.max(modifiers.str, modifiers.dex)
      : modifiers.str;
  const versatileTwoHanded = weapon.handedness === 'versatile' && !shield;
  const weaponDiceSides = versatileTwoHanded && weapon.versatileDiceSides
    ? weapon.versatileDiceSides
    : weapon.diceSides;
  const selectedStyle = getSelectedSkills().map(skillId =>
    getClassSkillOptions(classHero.id, subclassId, classHero.skills || [])
      .find(skill => skill.id === skillId)
  ).find(skill => skill?.fighterChoiceGroup === 'fightingStyle')?.fighterStyle;
  const duelingBonus = selectedStyle === 'dueling' &&
    !weapon.ranged && !versatileTwoHanded && weapon.handedness !== 'two'
    ? 2
    : 0;
  const weaponDamageBonus = attackAbility + duelingBonus;
  const spellcastingStat = getSpellcastingAbility(classHero.id, subclassId);
  const spellSaveDc = spellcastingStat
    ? 8 + 2 + modifiers[spellcastingStat]
    : null;
  const joatBonus = classHero.id === 'bard' ? 1 : 0;
  const initiativeBonus = modifiers.dex + joatBonus + (feat?.initiativeBonus || 0);
  return {
    classHero, subclassId, race, feat, bonuses, scores, modifiers, maxHp, ac, moveTiles, weapon,
    attackAbility, weaponDamageBonus, weaponDiceSides, spellSaveDc, initiativeBonus,
    remainingPoints: 27 - getPointCostTotal()
  };
}

function updatePreview() {
  const form = getForm();
  if (!form) return;
  const derived = getDerivedStats();
  form.querySelector('#builder-preview-hp').textContent = derived.maxHp;
  form.querySelector('#builder-preview-ac').textContent = derived.ac;
  form.querySelector('#builder-preview-initiative').textContent =
    `${derived.initiativeBonus >= 0 ? '+' : ''}${derived.initiativeBonus}`;
  const powerAttackHint = (derived.weapon.heavy && !derived.weapon.ranged && derived.feat?.greatWeaponMaster) ||
    (derived.weapon.ranged && (derived.feat?.sharpshooter || derived.feat?.ignoreCoverFeat))
    ? ' · 可切換命中 -5 / 傷害 +10'
    : '';
  form.querySelector('#builder-preview-attack').textContent =
    `+${2 + derived.attackAbility} 命中 · ${derived.weapon.diceCount}d${derived.weaponDiceSides}${derived.weaponDamageBonus >= 0 ? '+' : ''}${derived.weaponDamageBonus} ${derived.weapon.damageType}${powerAttackHint}`;
  form.querySelector('#builder-preview-dc').textContent = derived.spellSaveDc ?? '—';
  form.querySelector('#builder-preview-scores').innerHTML = ABILITIES.map(({ key, label }) =>
    `<span>${label} ${derived.scores[key]} (${derived.modifiers[key] >= 0 ? '+' : ''}${derived.modifiers[key]})</span>`
  ).join('');
  form.querySelector('#builder-preview-race').textContent = derived.race.name;
  form.querySelector('#builder-preview-class').textContent = derived.classHero.className.split(' Lv.')[0];
  form.querySelector('#builder-preview-subclass').textContent =
    getSubclass(derived.classHero.id, derived.subclassId)?.name || '';

  const raceBonusControls = form.querySelector('#builder-human-bonuses');
  const needsBonusChoices = Boolean(derived.race.chooseAbilityBonuses);
  raceBonusControls.classList.toggle('hidden', !needsBonusChoices);
  const bonusHeading = form.querySelector('#builder-bonus-heading');
  if (bonusHeading) {
    bonusHeading.textContent = derived.race.id === 'half_elf'
      ? '半精靈：魅力已 +2，請再任選兩項（非魅力）不同屬性各 +1'
      : '變體人類：任選兩項不同屬性各 +1';
  }
  const featControls = form.querySelector('#builder-feat-row');
  featControls.classList.toggle('hidden', !derived.race.bonusFeat);
  const featDescEl = form.querySelector('#builder-feat-desc');
  if (featDescEl && derived.feat) {
    const prereqs = [];
    if (derived.feat.requiresSpellcasting) prereqs.push('前置：具備施法能力');
    if (derived.feat.requiresHeavyArmor) prereqs.push('前置：重甲熟練');
    const prereqHtml = prereqs.length
      ? `<span class="ml-1.5 px-1.5 py-0.5 rounded bg-slate-900/90 border border-amber-400/40 text-[10px] text-amber-300">${escapeHtml(prereqs.join(' · '))}</span>`
      : '';
    featDescEl.innerHTML = `<div class="font-bold text-amber-200 mb-0.5">✨ ${escapeHtml(derived.feat.name)}${prereqHtml}</div><div class="text-slate-200">${escapeHtml(derived.feat.description || '')}</div>`;
  }
  const highElfRow = form.querySelector('#builder-high-elf-cantrip-row');
  if (highElfRow) {
    highElfRow.classList.toggle('hidden', !derived.race.highElfCantrip);
    const heDesc = form.querySelector('#builder-high-elf-cantrip-desc');
    const heCantrip = SKILLS_DB[form.elements.highElfCantripId?.value || 'ray_of_frost'];
    if (heDesc && heCantrip) {
      const intMod = derived.modifiers.int || 0;
      const intDc = 8 + 2 + intMod;
      const intAtk = 2 + intMod;
      heDesc.innerHTML = `<div class="font-bold text-sky-200 mb-0.5">✨ ${escapeHtml(heCantrip.name)}（智力施法 · 命中 ${intAtk >= 0 ? '+' : ''}${intAtk} / DC ${intDc}）</div><div class="text-slate-300">${escapeHtml(heCantrip.desc || '')}</div>`;
    }
  }
  const dragonRow = form.querySelector('#builder-dragon-ancestry-row');
  const selectedAncestry = derived.race.chooseDragonAncestry
    ? getDragonbornAncestry(form.elements.dragonAncestryId?.value || 'gold')
    : null;
  if (dragonRow) {
    dragonRow.classList.toggle('hidden', !derived.race.chooseDragonAncestry);
    const drDesc = form.querySelector('#builder-dragon-ancestry-desc');
    if (drDesc && selectedAncestry) {
      const breathDc = 8 + 2 + (derived.modifiers.con || 0);
      drDesc.innerHTML = `<div class="font-bold text-orange-200 mb-0.5">🐉 ${escapeHtml(selectedAncestry.name)}：<b>${escapeHtml(selectedAncestry.dmgType)}</b>傷害抗性</div><div class="text-slate-300">龍息噴吐：${escapeHtml(selectedAncestry.shapeLabel)} · DC ${breathDc} ${escapeHtml(selectedAncestry.saveLabel)} · 2d6 ${escapeHtml(selectedAncestry.dmgType)}傷害（成功減半，每場／短休 1 次）。</div>`;
    }
  }
  const previewSpeed = form.querySelector('#builder-preview-speed');
  if (previewSpeed) {
    previewSpeed.textContent = `${derived.moveTiles * 5} 呎 (${derived.moveTiles} 格)${derived.race.darkvision ? ` · 黑暗視覺 ${derived.race.darkvision} 呎` : ''}`;
  }
  const previewTraits = form.querySelector('#builder-preview-traits');
  if (previewTraits) {
    const featPreviewHtml = derived.feat
      ? `<div class="mt-2 pt-2 border-t border-slate-800"><div class="text-[10px] text-sky-200 font-bold mb-0.5">變體人類專長：${escapeHtml(derived.feat.name)}</div><div class="text-[10px] text-slate-300 leading-relaxed">${escapeHtml(derived.feat.description || '')}</div></div>`
      : '';
    const heCantripPreview = derived.race.highElfCantrip && SKILLS_DB[form.elements.highElfCantripId?.value || 'ray_of_frost']
      ? `<div class="mt-2 pt-2 border-t border-slate-800"><div class="text-[10px] text-sky-200 font-bold">高等精靈戲法（智力施法）：${escapeHtml(SKILLS_DB[form.elements.highElfCantripId?.value || 'ray_of_frost'].name)}</div></div>`
      : '';
    const dragonPreview = selectedAncestry
      ? `<div class="mt-2 pt-2 border-t border-slate-800"><div class="text-[10px] text-orange-200 font-bold">龍族先祖：${escapeHtml(selectedAncestry.name)}（${escapeHtml(selectedAncestry.dmgType)}抗性 · ${escapeHtml(selectedAncestry.shapeLabel)}龍息）</div></div>`
      : '';
    previewTraits.innerHTML = `
      <div class="text-[10px] text-amber-200 font-bold mb-1">種族特性：</div>
      <div class="text-[10px] text-slate-300 leading-relaxed">${derived.race.features.map(escapeHtml).join('；')}</div>
      ${featPreviewHtml}${heCantripPreview}${dragonPreview}
    `;
  }
  const name = form.elements.heroName.value.trim();
  const spellOptions = getClassSkillOptions(
    derived.classHero.id, derived.subclassId, derived.classHero.skills,
    getLevelUpSkills(derived.classHero.id)
  );
  const selectedSpells = getSelectedSkills().map(skillId =>
    spellOptions.find(skill => skill.id === skillId)
  ).filter(skill => isSpellSkill(skill) || isCantripSkill(skill));
  const selectedCantripCount = selectedSpells.filter(isCantripSkill).length;
  const selectedLeveledSpellCount = selectedSpells.filter(isSpellSkill).length;
  const spellLimit = getSpellSelectionLimit(
    derived.classHero.id, derived.modifiers, 3, derived.subclassId
  );
  const spellError = getSubclassSpellValidation(
    derived.classHero.id, derived.subclassId, selectedSpells, spellLimit
  );
  const fighterError = getFighterSelectionValidation(
    derived.classHero.id, derived.subclassId, getSelectedSkills()
  );
  const chosenBonusCount = getChosenBonusAbilityCount(derived.race);
  form.querySelector('#builder-validation').textContent =
    derived.remainingPoints < 0 ? '購點總數超出 27 點。' :
      needsBonusChoices && chosenBonusCount !== derived.race.chooseAbilityBonuses
        ? `${derived.race.id === 'half_elf' ? '半精靈需選擇兩項非魅力的不同屬性加值' : '變體人類需選擇兩項不同屬性加值'}。` :
        !name ? '請輸入角色名稱。' :
          spellError || fighterError;
  const cantripLimit = getCantripSelectionLimit(derived.classHero.id, derived.subclassId);
  form.querySelector('#builder-skill-count').textContent =
    cantripLimit !== null || spellLimit > 0
      ? `能力 ${getSelectedSkills().length - selectedSpells.length} 項${cantripLimit !== null ? ` · 戲法 ${selectedCantripCount}/${cantripLimit}` : ''}${spellLimit > 0 ? ` · 法術 ${selectedLeveledSpellCount}/${spellLimit}` : ''}`
      : `已選能力／法術 ${getSelectedSkills().length} 項`;
  form.querySelector('#builder-create').disabled = Boolean(form.querySelector('#builder-validation').textContent);
  renderBuilderPortraitPanel(derived);
}

function renderBuilderPortraitPanel(derived = null) {
  const form = getForm();
  if (!form) return;
  const raceId = form.elements.raceId?.value || 'human_variant';
  const classId = form.elements.classId?.value || 'fighter';
  const dragonAncestryId = raceId === 'dragonborn' ? (form.elements.dragonAncestryId?.value || 'gold') : null;
  const mainHand = form.elements.weaponId?.value || '';
  const offHand = form.elements.shieldId?.value || '';
  const armorId = form.elements.armorId?.value || '';
  const race = derived?.race || RACES.find(r => r.id === raceId) || RACES[0];
  const classHero = derived?.classHero || HERO_TEMPLATES.find(h => h.id === classId) || HERO_TEMPLATES[0];
  const family = normalizeRaceFamily(raceId);
  const isDragonborn = family === 'dragonborn';

  const portraitImg = form.querySelector('#builder-portrait-img');
  if (portraitImg) {
    portraitImg.src = renderLayeredPortraitDataUrl({
      raceId,
      classId,
      dragonAncestryId,
      portraitConfig: builderPortraitConfig,
      mainHand,
      offHand,
      armorId
    });
  }
  const labelEl = form.querySelector('#builder-portrait-label');
  if (labelEl) {
    const raceShort = race.name.split(' (')[0];
    const classShort = classHero.className.split(' Lv.')[0];
    labelEl.textContent = `${raceShort} · ${classShort}`;
  }

  const controlsBox = form.querySelector('#builder-portrait-controls');
  if (!controlsBox) return;

  const skinSwatches = getSkinSwatchesForRace(raceId);
  const renderSwatches = (field, swatches, selectedHex) => swatches.map(sw => {
    const active = String(selectedHex || '').toLowerCase() === sw.hex.toLowerCase();
    return `<button type="button" data-portrait-set="${field}" data-portrait-val="${sw.hex}" title="${escapeHtml(sw.label)}${sw.recommended ? '（種族推薦）' : ''}" class="portrait-swatch ${active ? 'portrait-swatch-active' : ''} ${sw.recommended ? 'portrait-swatch-rec' : ''}" style="background:${sw.hex};"></button>`;
  }).join('');

  controlsBox.innerHTML = `
    <div class="space-y-2">
      <div>
        <div class="flex items-center justify-between text-[10px] font-bold text-amber-200/90 mb-1">
          <span>${isDragonborn ? '龍鱗色 (Dragon Scales)' : '膚色 (Skin · ★推薦)'}</span>
          <span class="text-slate-400 font-mono-retro">${escapeHtml(skinSwatches.find(s => s.hex.toLowerCase() === builderPortraitConfig.skinColor.toLowerCase())?.label || '自訂')}</span>
        </div>
        <div class="grid grid-cols-8 gap-1">${renderSwatches('skinColor', skinSwatches, builderPortraitConfig.skinColor)}</div>
      </div>

      <div>
        <div class="text-[10px] font-bold text-amber-200/90 mb-1">${isDragonborn ? '龍角／頭冠樣式' : '髮型樣式'}</div>
        <div class="grid grid-cols-3 gap-1">
          ${HAIR_STYLES.map(st => {
            const on = builderPortraitConfig.hairStyle === st.id;
            return `<button type="button" data-portrait-set="hairStyle" data-portrait-val="${st.id}" class="px-1.5 py-1 text-[10px] font-bold border transition truncate ${
              on ? 'bg-amber-500/25 border-amber-300 text-amber-100' : 'bg-slate-950/90 border-slate-700 text-slate-300 hover:border-amber-400/60'
            }">${escapeHtml(isDragonborn ? st.dragonLabel : st.label)}</button>`;
          }).join('')}
        </div>
      </div>

      <div>
        <div class="flex items-center justify-between text-[10px] font-bold text-amber-200/90 mb-1">
          <span>${isDragonborn ? '龍角／飾脊色' : '髮色'}</span>
          <span class="text-slate-400 font-mono-retro">${escapeHtml(HAIR_SWATCHES.find(s => s.hex.toLowerCase() === builderPortraitConfig.hairColor.toLowerCase())?.label || '')}</span>
        </div>
        <div class="grid grid-cols-8 gap-1">${renderSwatches('hairColor', HAIR_SWATCHES, builderPortraitConfig.hairColor)}</div>
      </div>

      <div>
        <div class="text-[10px] font-bold text-amber-200/90 mb-1">鬍鬚／臉部特徵</div>
        <div class="grid grid-cols-5 gap-1">
          ${FACIAL_DETAILS.map(fd => {
            const on = builderPortraitConfig.facialDetail === fd.id;
            return `<button type="button" data-portrait-set="facialDetail" data-portrait-val="${fd.id}" class="px-1 py-1 text-[10px] font-bold border transition truncate ${
              on ? 'bg-amber-500/25 border-amber-300 text-amber-100' : 'bg-slate-950/90 border-slate-700 text-slate-300 hover:border-amber-400/60'
            }">${escapeHtml(fd.label)}</button>`;
          }).join('')}
        </div>
      </div>

      <div>
        <div class="flex items-center justify-between text-[10px] font-bold text-amber-200/90 mb-1">
          <span>服裝與披風主色</span>
          <span class="text-slate-400 font-mono-retro">${escapeHtml(ACCENT_SWATCHES.find(s => s.hex.toLowerCase() === builderPortraitConfig.accentColor.toLowerCase())?.label || '')}</span>
        </div>
        <div class="grid grid-cols-8 gap-1">${renderSwatches('accentColor', ACCENT_SWATCHES, builderPortraitConfig.accentColor)}</div>
      </div>

      <div class="grid grid-cols-2 gap-1.5 pt-0.5">
        <button type="button" id="builder-toggle-headgear" class="retro-btn-sm !py-1.5 text-[10.5px] font-black flex items-center justify-center gap-1 ${
          builderPortraitConfig.showHeadgear ? 'border-amber-400 text-amber-200' : 'border-slate-600 text-slate-400'
        }">
          <span>🎩 職業頭飾：${builderPortraitConfig.showHeadgear ? '開' : '關'}</span>
        </button>
        <button type="button" id="builder-random-portrait" class="retro-btn-sm !py-1.5 text-[10.5px] font-black text-sky-200 border-sky-400/60">
          🎲 隨機外觀
        </button>
      </div>
    </div>
  `;
}

function renderModalMarkup() {
  const modal = getModal();
  if (!modal) return;
  const classOptions = HERO_TEMPLATES.map(hero =>
    `<option value="${hero.id}">${escapeHtml(hero.className.split(' Lv.')[0])}</option>`
  ).join('');
  const raceOptions = RACES.map(race => `<option value="${race.id}">${race.name}</option>`).join('');
  const weaponOptions = STARTING_WEAPONS.map(weapon => `<option value="${weapon.id}">${weapon.name}</option>`).join('');
  const armorOptions = STARTING_ARMORS.filter(armor => armor.slot === 'armor')
    .map(armor => `<option value="${armor.id}">${armor.name}</option>`).join('');
  const shieldOptions = STARTING_ARMORS.filter(armor => armor.slot === 'shield')
    .map(armor => `<option value="${armor.id}">${armor.name}</option>`).join('');
  const featOptions = FEATS.map(feat => `<option value="${feat.id}">${feat.name}</option>`).join('');
  const highElfCantripOptions = HIGH_ELF_CANTRIP_IDS
    .map(id => SKILLS_DB[id])
    .filter(Boolean)
    .map(sk => `<option value="${sk.id}">${escapeHtml(sk.name)}</option>`)
    .join('');
  const dragonAncestryOptions = DRAGONBORN_ANCESTRIES
    .map(anc => `<option value="${anc.id}">${escapeHtml(anc.name)} · ${escapeHtml(anc.dmgType)} · ${escapeHtml(anc.shapeLabel)} (${escapeHtml(anc.saveLabel)})</option>`)
    .join('');
  const abilityOptions = ABILITIES.map(ability => `<option value="${ability.key}">${ability.label}</option>`).join('');
  const avatarOptions = AVATARS.map(av => `<option value="${av.id}">${av.label}</option>`).join('');

  modal.innerHTML = `
    <div class="fixed inset-0 z-[60] retro-modal-backdrop p-2 sm:p-4 flex items-center justify-center overflow-hidden" role="dialog" aria-modal="true" aria-labelledby="builder-title">
      <form id="character-builder-form" class="retro-box retro-modal-card max-w-[1220px] w-full max-h-[94dvh] flex flex-col overflow-hidden">
        <div class="flex items-center justify-between gap-3 px-3 sm:px-4 py-2.5 border-b border-amber-500/40 shrink-0 bg-[#0b1326]">
          <div class="flex items-center gap-3 min-w-0">
            <h2 id="builder-title" class="font-fantasy text-base sm:text-lg font-black text-amber-200 truncate">✨ 創建自訂冒險者 · 48×64 像素畫像工坊</h2>
            <span class="hidden md:inline text-[11px] text-slate-400">Lv.3 建角 · 27 點購點制 · 實時紙娃娃立繪</span>
          </div>
          <button type="button" data-builder-close class="retro-icon-btn" title="關閉 (ESC)">✕</button>
        </div>

        <div class="builder-modal-body flex-1 min-h-0 overflow-y-auto lg:overflow-hidden grid grid-cols-1 lg:grid-cols-[316px_minmax(0,1fr)] gap-3 p-3">
          <!-- 左側：48×64 像素立繪大預覽 ＋ 外觀自訂器 ＋ 戰力摘要 -->
          <aside class="flex flex-col gap-2 lg:min-h-0 lg:overflow-y-auto pr-0 lg:pr-1">
            <div class="prep-hero-stage !flex-none py-2 px-2 flex flex-col items-center justify-center relative">
              <div class="prep-stage-torch" style="left:12%;"></div>
              <div class="prep-stage-torch" style="right:12%;animation-delay:0.25s;"></div>
              <img id="builder-portrait-img" alt="自訂角色像素立繪" draggable="false" class="pixel-portrait-img builder-portrait-preview gba-unit-bob" />
              <div id="builder-portrait-label" class="mt-1 px-2.5 py-0.5 bg-slate-950/90 border border-amber-400/60 text-[11px] font-black text-amber-200">變體人類 · 戰士</div>
            </div>

            <div id="builder-portrait-controls" class="p-2.5 bg-slate-950/75 border border-amber-400/35"></div>

            <div class="p-2.5 bg-slate-950/80 border border-slate-700/80 space-y-1.5">
              <div class="text-[10.5px] font-black text-amber-200 flex items-center justify-between">
                <span>即時戰鬥數值</span>
                <span class="text-slate-300 font-normal"><span id="builder-preview-race"></span> · <span id="builder-preview-class"></span>（<span id="builder-preview-subclass"></span>）</span>
              </div>
              <div id="builder-preview-scores" class="grid grid-cols-3 gap-1 text-[10px] text-slate-300"></div>
              <div class="grid grid-cols-4 gap-1 text-[10.5px] font-mono-retro">
                <div class="bg-slate-900 border border-slate-800 px-1.5 py-1 text-center">HP <b id="builder-preview-hp" class="text-emerald-300"></b></div>
                <div class="bg-slate-900 border border-slate-800 px-1.5 py-1 text-center">AC <b id="builder-preview-ac" class="text-sky-300"></b></div>
                <div class="bg-slate-900 border border-slate-800 px-1.5 py-1 text-center">先攻 <b id="builder-preview-initiative" class="text-amber-300"></b></div>
                <div class="bg-slate-900 border border-slate-800 px-1.5 py-1 text-center">DC <b id="builder-preview-dc" class="text-purple-300"></b></div>
              </div>
              <div class="text-[10px] text-slate-300 bg-slate-900/90 px-2 py-1 border border-slate-800 truncate">速度：<b id="builder-preview-speed" class="text-emerald-200"></b></div>
              <div class="text-[10px] text-slate-300 bg-slate-900/90 px-2 py-1 border border-slate-800 truncate">武器：<b id="builder-preview-attack" class="text-amber-200"></b></div>
              <div id="builder-preview-traits" class="bg-slate-900/85 border border-slate-800 p-2"></div>
            </div>
          </aside>

          <!-- 右側：建角表單（內部捲動，絕不撐出外層視窗捲軸） -->
          <div class="lg:min-h-0 lg:overflow-y-auto pr-0 lg:pr-1 space-y-3">
            <section class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label class="text-[11px] font-bold text-slate-300">角色名稱
                <input name="heroName" maxlength="28" required class="mt-1 prep-retro-select !py-1.5" placeholder="輸入角色名稱">
              </label>
              <label class="text-[11px] font-bold text-slate-300">種族（9 大 PHB 種族）
                <select name="raceId" class="mt-1 prep-retro-select !py-1.5">${raceOptions}</select>
              </label>
              <label class="text-[11px] font-bold text-slate-300">職業（12 大職業）
                <select name="classId" class="mt-1 prep-retro-select !py-1.5">${classOptions}</select>
              </label>
              <label class="text-[11px] font-bold text-slate-300 sm:col-span-2">子職業（2014 PHB）
                <select name="subclassId" class="mt-1 prep-retro-select !py-1.5"></select>
                <span id="builder-subclass-feature" class="mt-1 block text-[10px] leading-relaxed text-slate-400"></span>
              </label>
              <label class="hidden"><select name="avatar">${avatarOptions}</select></label>
              <div class="flex items-end">
                <button type="button" id="builder-recommend" class="w-full retro-btn-sm !py-2 text-xs font-black text-amber-200 border-amber-400/60">✨ 一鍵推薦配點</button>
              </div>
            </section>
            <section id="builder-human-bonuses" class="hidden border border-amber-400/35 bg-amber-950/20 p-2.5">
              <div id="builder-bonus-heading" class="text-xs font-bold text-amber-200 mb-1.5">變體人類：任選兩項不同屬性 +1</div>
              <div class="grid grid-cols-2 gap-2">
                <select name="humanBonusOne" class="prep-retro-select">${abilityOptions}</select>
                <select name="humanBonusTwo" class="prep-retro-select">${abilityOptions}</select>
              </div>
            </section>
            <section id="builder-high-elf-cantrip-row" class="hidden border border-sky-400/35 bg-sky-950/20 p-2.5">
              <label class="text-xs font-bold text-sky-200">高等精靈戲法（從保留法師戲法池自選 1 個，智力施法）
                <select name="highElfCantripId" class="mt-1 prep-retro-select">${highElfCantripOptions}</select>
              </label>
              <div id="builder-high-elf-cantrip-desc" class="mt-1.5 border border-slate-800 bg-slate-950/80 px-2.5 py-1.5 text-[11px] leading-relaxed"></div>
            </section>
            <section id="builder-dragon-ancestry-row" class="hidden border border-orange-400/35 bg-orange-950/20 p-2.5">
              <label class="text-xs font-bold text-orange-200">龍族先祖（決定元素抗性、龍息形狀與預設龍鱗色）
                <select name="dragonAncestryId" class="mt-1 prep-retro-select">${dragonAncestryOptions}</select>
              </label>
              <div id="builder-dragon-ancestry-desc" class="mt-1.5 border border-slate-800 bg-slate-950/80 px-2.5 py-1.5 text-[11px] leading-relaxed"></div>
            </section>
            <section class="border border-slate-700/80 bg-slate-950/55 p-2.5">
              <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h3 class="text-xs font-black text-amber-200">27 點購點制</h3><span id="builder-point-total" class="text-xs font-bold font-mono-retro"></span>
              </div>
              <div id="builder-ability-controls" class="grid grid-cols-2 sm:grid-cols-3 gap-1.5"></div>
            </section>
            <section class="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label class="text-[11px] font-bold text-slate-300">主手武器（即時反映於立繪）
                <select name="weaponId" class="mt-1 prep-retro-select">${weaponOptions}</select>
              </label>
              <label class="text-[11px] font-bold text-slate-300">護甲
                <select name="armorId" class="mt-1 prep-retro-select">${armorOptions}</select>
              </label>
              <label class="text-[11px] font-bold text-slate-300">盾牌副手（即時反映於立繪）
                <select name="shieldId" class="mt-1 prep-retro-select"><option value="">不使用盾牌</option>${shieldOptions}</select>
              </label>
            </section>
            <section id="builder-feat-row" class="hidden border border-amber-400/35 bg-amber-950/20 p-2.5">
              <label class="text-xs font-bold text-amber-200">變體人類額外專長
                <select name="featId" class="mt-1 prep-retro-select">${featOptions}</select>
              </label>
              <div id="builder-feat-desc" class="mt-1.5 border border-slate-800 bg-slate-950/80 px-2.5 py-1.5 text-[11px] leading-relaxed"></div>
            </section>
            <section class="border border-slate-700/80 bg-slate-950/55 p-2.5">
              <div class="flex items-center justify-between gap-2 mb-2"><h3 class="text-xs font-black text-amber-200">職業能力與可用法術</h3><span id="builder-skill-count" class="text-[10.5px] font-mono-retro text-amber-300"></span></div>
              <div id="builder-skill-options" class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-52 overflow-y-auto pr-1"></div>
              <p class="mt-1 text-[10px] text-slate-500">短按勾選；長按（或右鍵）可開啟完整 5e 技能／法術規則典籍。Lv.5 法術會在升級時解鎖。</p>
            </section>
          </div>
        </div>

        <div class="px-4 py-2.5 border-t border-amber-500/40 bg-slate-950/85 shrink-0 flex items-center justify-between gap-3">
          <p id="builder-validation" role="alert" class="text-xs font-bold text-rose-300 truncate"></p>
          <div class="flex items-center gap-2 shrink-0">
            <button type="button" data-builder-close class="retro-btn-sm !py-2 !px-4 text-xs">取消</button>
            <button id="builder-create" type="submit" class="retro-menu-btn-primary px-5 py-2 text-xs sm:text-sm font-black disabled:opacity-40">✔ 完成創建並加入小隊</button>
          </div>
        </div>
      </form>
    </div>
  `;
}

function renderEquipmentOptions() {
  const form = getForm();
  if (!form) return;
  const classId = getSelectedClass().id;
  const subclassId = getSelectedSubclassId();
  const mainHandSelect = form.elements.weaponId;
  const armorSelect = form.elements.armorId;
  const shieldSelect = form.elements.shieldId;
  const currentWeapon = mainHandSelect.value;
  const currentArmor = armorSelect.value;
  const currentShield = shieldSelect.value;
  const weapons = getWeaponsForClass(classId, subclassId, getSelectedSkills());
  const armors = getArmorsForClass(classId, subclassId);
  const shields = getShieldsForClass(classId, subclassId);
  const defaultLoadout = getDefaultWeaponLoadout(classId);
  const defaultArmor = getDefaultArmorId(classId, subclassId);

  mainHandSelect.innerHTML = weapons.map(weapon =>
    `<option value="${escapeHtml(weapon.id)}">${escapeHtml(weapon.name)} · ${weapon.diceCount}d${weapon.diceSides}</option>`
  ).join('');
  armorSelect.innerHTML = armors.map(armor =>
    `<option value="${escapeHtml(armor.id)}">${escapeHtml(armor.name)}</option>`
  ).join('');
  shieldSelect.innerHTML = `<option value="">不使用盾牌</option>${shields.map(shield =>
    `<option value="${escapeHtml(shield.id)}">${escapeHtml(shield.name)}</option>`
  ).join('')}`;
  mainHandSelect.value = weapons.some(weapon => weapon.id === currentWeapon)
    ? currentWeapon
    : defaultLoadout.mainHand;
  armorSelect.value = armors.some(armor => armor.id === currentArmor)
    ? currentArmor
    : defaultArmor;
  shieldSelect.value = shields.some(shield => shield.id === currentShield)
    ? currentShield
    : defaultLoadout.offHand;
}

function buildCustomHero() {
  const form = getForm();
  const derived = getDerivedStats();
  const classHero = derived.classHero;
  const race = derived.race;
  const feat = derived.feat;
  const scores = derived.scores;
  const modifiers = derived.modifiers;
  const weapon = derived.weapon;
  const selectedSkills = getSelectedSkills();
  const selectedSubclass = getSubclass(classHero.id, derived.subclassId);
  const classSkillOptions = getClassSkillOptions(
    classHero.id, derived.subclassId, classHero.skills || [], getLevelUpSkills(classHero.id)
  );
  const id = `custom_${globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`}`;
  const attackAbility = weapon.ranged
    ? modifiers.dex
    : weapon.finesse
      ? Math.max(modifiers.str, modifiers.dex)
      : modifiers.str;
  const proficiencyBonus = 2;
  const spellcastingStat = getSpellcastingAbility(classHero.id, derived.subclassId);
  const spellSaveDc = spellcastingStat
    ? 8 + proficiencyBonus + modifiers[spellcastingStat]
    : 13;
  const baseSkills = structuredClone(classSkillOptions).map(skill => {
    const isSpell = Boolean(
      skill.isSpell || skill.spellLevel || skill.isRangedSpell ||
      (spellcastingStat && Number.isFinite(skill.saveDc))
    );
    const skillWithWeapon = {
      ...skill,
      isSpell: isSpell || skill.isSpell,
      heavyWeapon: Boolean(weapon.heavy)
    };
    if (!isSpell || !Number.isFinite(skill.saveDc)) return skillWithWeapon;
    return {
      ...skillWithWeapon,
      saveDc: spellSaveDc,
      applyStatus: skill.applyStatus ? { ...skill.applyStatus, saveDc: spellSaveDc } : skill.applyStatus,
      applyStatusOnHit: skill.applyStatusOnHit ? { ...skill.applyStatusOnHit, saveDc: spellSaveDc } : skill.applyStatusOnHit,
      applyStatusOnFail: skill.applyStatusOnFail ? { ...skill.applyStatusOnFail, saveDc: spellSaveDc } : skill.applyStatusOnFail
    };
  });
  const dragonAncestryId = race.chooseDragonAncestry
    ? (form.elements.dragonAncestryId?.value || 'gold')
    : null;
  const dragonAncestry = dragonAncestryId ? getDragonbornAncestry(dragonAncestryId) : null;
  if (dragonAncestry) {
    baseSkills.push(buildDragonBreathSkill(dragonAncestry.id, proficiencyBonus, modifiers.con));
  }
  const highElfCantripId = race.highElfCantrip
    ? (form.elements.highElfCantripId?.value || 'ray_of_frost')
    : null;
  const highElfCantrip = highElfCantripId ? SKILLS_DB[highElfCantripId] : null;
  const hitDie = HIT_DICE[classHero.id];
  const draconicBonus = classHero.id === 'sorcerer' && derived.subclassId === 'draconic' ? 3 : 0;
  const dwarvenToughnessBonus = race.dwarvenToughness ? 3 : 0;
  const maxHp = hitDie + 2 * (Math.floor(hitDie / 2) + 1) + 3 * modifiers.con +
    draconicBonus + dwarvenToughnessBonus + (feat?.hpPerLevel || 0) * 3;
  const armor = STARTING_ARMORS.find(option => option.id === form.elements.armorId.value) || STARTING_ARMORS[0];
  const shield = STARTING_ARMORS.find(option => option.id === form.elements.shieldId.value);
  const ac = calculateArmorClass(
    classHero.id, modifiers, armor.id, shield?.id || '', derived.subclassId,
    selectedSkills.some(skillId => {
      const style = classSkillOptions.find(skill => skill.id === skillId);
      return style?.fighterStyle === 'defense';
    })
  );
  const baseAc = calculateArmorClass(
    classHero.id, modifiers, armor.id, shield?.id || '', derived.subclassId, false
  );
  const versatileTwoHanded = weapon.handedness === 'versatile' && !shield;
  const weaponDiceSides = versatileTwoHanded && weapon.versatileDiceSides
    ? weapon.versatileDiceSides
    : weapon.diceSides;
  const sneakEligible = classHero.id === 'rogue' && (weapon.finesse || weapon.ranged);
  const selectedStyle = classSkillOptions.find(skill =>
    selectedSkills.includes(skill.id) && skill.fighterChoiceGroup === 'fightingStyle'
  )?.fighterStyle;
  const duelingBonus = selectedStyle === 'dueling' &&
    !weapon.ranged && !versatileTwoHanded && weapon.handedness !== 'two'
    ? 2
    : 0;

  const combinedProficiencies = [...new Set([...(race.skillProficiencies || [])])];
  const racialDamageResistances = [...new Set([
    ...(race.fireResist ? ['火焰'] : []),
    ...(race.poisonResist ? ['毒素'] : []),
    ...(dragonAncestry ? [dragonAncestry.dmgType] : [])
  ])];

  return {
    ...structuredClone(classHero),
    id,
    isCustom: true,
    classId: classHero.id,
    subclassId: derived.subclassId,
    subclassName: selectedSubclass?.name || '',
    name: form.elements.heroName.value.trim(),
    className: `${classHero.className.split(' Lv.')[0]} Lv.3（自訂）`,
    roleTag: dragonAncestry
      ? `${race.name.split(' (')[0]}（${dragonAncestry.name.split(' (')[0]}）`
      : `${race.name.split(' (')[0]}`,
    icon: form.elements.avatar.value || classHero.icon,
    portraitConfig: { ...builderPortraitConfig },
    maxHp,
    ac,
    baseAc,
    hasShield: Boolean(shield),
    move: derived.moveTiles,
    darkvision: race.darkvision || 0,
    profBonus: proficiencyBonus,
    stats: modifiers,
    abilityScores: scores,
    basicAttack: {
      id: `${id}_weapon`,
      name: `${weapon.name}攻擊`,
      type: sneakEligible ? 'sneak_attack' : 'attack',
      range: weapon.range,
      isRangedWeapon: Boolean(weapon.ranged),
      reachWeapon: Boolean(weapon.reach),
      isWeaponAttack: true,
      heavyWeapon: Boolean(weapon.heavy),
      twoHanded: Boolean(weapon.handedness === 'two' || versatileTwoHanded),
      atkMod: proficiencyBonus + derived.attackAbility,
      diceCount: weapon.diceCount,
      diceSides: weaponDiceSides,
      dmgMod: derived.attackAbility + duelingBonus,
      dmgType: weapon.damageType,
      desc: `${weapon.name}：命中 +${proficiencyBonus + derived.attackAbility}，造成 ${weapon.diceCount}d${weaponDiceSides}${derived.attackAbility + duelingBonus >= 0 ? '+' : ''}${derived.attackAbility + duelingBonus} ${weapon.damageType}傷害。`
    },
    skills: baseSkills,
    defaultSkills: [...selectedSkills],
    selectedSkills: [...selectedSkills],
    spellSlots: getSubclassSpellSlots(classHero.id, derived.subclassId, 3) ||
      (classHero.spellSlots ? { ...classHero.spellSlots } : null),
    backgroundId: null,
    raceId: race.id,
    raceName: race.name,
    backgroundName: '',
    backgroundGoldBonus: 0,
    initiativeBonus: feat?.initiativeBonus || 0,
    spellDcBonus: 0,
    healBonus: 0,
    halflingLuck: Boolean(race.halflingLuck),
    brave: Boolean(race.brave),
    feyAncestry: Boolean(race.feyAncestry),
    poisonResist: Boolean(race.poisonResist || dragonAncestry?.dmgType === '毒素'),
    coldResist: Boolean(dragonAncestry?.dmgType === '冷凍'),
    lightningResist: Boolean(dragonAncestry?.dmgType === '閃電'),
    acidResist: Boolean(dragonAncestry?.dmgType === '強酸'),
    gnomeCunning: Boolean(race.gnomeCunning),
    relentlessEndurance: Boolean(race.relentlessEndurance),
    savageAttacks: Boolean(race.savageAttacks),
    dwarvenToughness: Boolean(race.dwarvenToughness),
    fireResist: Boolean(race.fireResist || dragonAncestry?.dmgType === '火焰'),
    infernalLegacy: Boolean(race.infernalLegacy),
    dragonAncestryId,
    highElfCantripId,
    damageResistances: racialDamageResistances,
    raceFeatures: [
      ...race.features,
      ...(dragonAncestry ? [`龍族先祖：${dragonAncestry.name}（${dragonAncestry.dmgType}抗性 · ${dragonAncestry.shapeLabel} 2d6 龍息）`] : []),
      ...(highElfCantrip ? [`高等精靈戲法（智力施法）：${highElfCantrip.name}`] : [])
    ],
    ignoreCoverFeat: Boolean(feat?.ignoreCoverFeat || feat?.sharpshooter),
    sharpshooter: Boolean(feat?.sharpshooter || feat?.ignoreCoverFeat),
    greatWeaponMaster: Boolean(feat?.greatWeaponMaster),
    toughFeat: Boolean(feat?.hpPerLevel),
    heavyArmorMaster: Boolean(feat?.heavyArmorMaster),
    dualWielder: Boolean(feat?.dualWielder),
    luckyFeat: Boolean(feat?.luckyFeat),
    mageSlayer: Boolean(feat?.mageSlayer),
    sentinel: Boolean(feat?.sentinel),
    warCaster: Boolean(feat?.warCaster),
    alertFeat: Boolean(feat?.initiativeBonus),
    featId: feat?.id || null,
    featName: feat?.name || null,
    skillProficiencies: combinedProficiencies,
    spellcastingStat,
    equipmentChoices: { weaponId: weapon.id, armorId: armor.id, shieldId: shield?.id || null },
    classFeatures: [
      ...(classHero.classFeatures || []),
      ...(selectedSubclass ? [`${selectedSubclass.name}：${selectedSubclass.feature}`] : []),
      ...race.features.map(feature => `${race.name.split(' (')[0]}：${feature}`),
      ...(dragonAncestry ? [`龍族先祖：${dragonAncestry.name}（${dragonAncestry.dmgType}抗性 · ${dragonAncestry.shapeLabel}龍息）`] : []),
      ...(highElfCantrip ? [`高等精靈戲法（智力施法）：${highElfCantrip.name}`] : []),
      ...(feat ? [`專長《${feat.name}》：${feat.description}`] : [])
    ]
  };
}

function addToActiveParty(hero) {
  addHeroToFirstOpenSlot(hero.id);
}

function handleCreate(event) {
  event.preventDefault();
  const form = getForm();
  updatePreview();
  if (form.querySelector('#builder-create').disabled) return;
  try {
    const hero = buildCustomHero();
    saveCustomHero(hero);
    addToActiveParty(hero);
    playSfx('heal');
    closeCharacterBuilder();
    renderPrepCards();
  } catch (error) {
    showToast(`無法建立自訂冒險者：${error.message}`);
  }
}

function handleFormChange(event) {
  const form = getForm();
  if (event.target.name === 'classId' && event.target.value !== lastClassId) {
    renderSubclassOptions(true);
    renderEquipmentOptions();
    renderClassSkills(true);
    const raceId = form.elements.raceId?.value || 'human_variant';
    const dragonAncestryId = raceId === 'dragonborn' ? (form.elements.dragonAncestryId?.value || 'gold') : null;
    const classDefaults = getDefaultPortraitConfig({ raceId, classId: event.target.value, dragonAncestryId });
    builderPortraitConfig = {
      ...builderPortraitConfig,
      accentColor: classDefaults.accentColor,
      showHeadgear: classDefaults.showHeadgear
    };
  }
  if (event.target.name === 'subclassId') {
    renderSubclassOptions();
    renderEquipmentOptions();
    renderClassSkills();
  }
  if (event.target.name === 'raceId') {
    const race = RACES.find(r => r.id === event.target.value);
    const dragonAncestryId = event.target.value === 'dragonborn' ? (form.elements.dragonAncestryId?.value || 'gold') : null;
    const raceDefaults = getDefaultPortraitConfig({
      raceId: event.target.value,
      classId: form.elements.classId?.value || 'fighter',
      dragonAncestryId
    });
    builderPortraitConfig = {
      ...builderPortraitConfig,
      skinColor: raceDefaults.skinColor,
      facialDetail: raceDefaults.facialDetail,
      showHeadgear: raceDefaults.showHeadgear
    };
    if (race?.excludeAbilityBonus) {
      if (form.elements.humanBonusOne.value === race.excludeAbilityBonus) {
        form.elements.humanBonusOne.value = 'dex';
      }
      if (form.elements.humanBonusTwo.value === race.excludeAbilityBonus ||
        form.elements.humanBonusTwo.value === form.elements.humanBonusOne.value) {
        const alt = ABILITIES.find(a => a.key !== race.excludeAbilityBonus && a.key !== form.elements.humanBonusOne.value);
        if (alt) form.elements.humanBonusTwo.value = alt.key;
      }
    }
  }
  if (event.target.name === 'dragonAncestryId') {
    builderPortraitConfig = {
      ...builderPortraitConfig,
      skinColor: getDefaultSkinColorForRace('dragonborn', event.target.value)
    };
  }
  if (event.target.name === 'humanBonusOne' && event.target.value === form.elements.humanBonusTwo.value) {
    const race = RACES.find(r => r.id === form.elements.raceId.value);
    const alternate = ABILITIES.find(ability => ability.key !== event.target.value && ability.key !== race?.excludeAbilityBonus);
    if (alternate) form.elements.humanBonusTwo.value = alternate.key;
  }
  if (event.target.name === 'humanBonusTwo' && event.target.value === form.elements.humanBonusOne.value) {
    const race = RACES.find(r => r.id === form.elements.raceId.value);
    const alternate = ABILITIES.find(ability => ability.key !== event.target.value && ability.key !== race?.excludeAbilityBonus);
    if (alternate) form.elements.humanBonusOne.value = alternate.key;
  }
  renderScoreControls();
  updatePreview();
}

function handleScoreAdjust(event) {
  const button = event.target.closest('[data-score-key]');
  if (!button) return;
  const key = button.dataset.scoreKey;
  const delta = Number(button.dataset.scoreDelta);
  const next = builderScores[key] + delta;
  if (next < 8 || next > 15) return;
  const candidate = { ...builderScores, [key]: next };
  if (getPointCostTotal(candidate) > 27) {
    showToast('購點總數不可超過 27 點。');
    return;
  }
  builderScores = candidate;
  renderScoreControls();
  updatePreview();
}

function handleSkillChange(event) {
  if (event.target.name !== 'builder-skill') return;
  const classId = getSelectedClass().id;
  const subclassId = getSelectedSubclassId();
  const skillOptions = getClassSkillOptions(
    classId, subclassId, getSelectedClass().skills, getLevelUpSkills(classId)
  );
  const selectedSkill = skillOptions.find(skill => skill.id === event.target.value);
  if (event.target.checked && selectedSkill?.minLevel > 3) {
    event.target.checked = false;
    showToast(`《${selectedSkill.name}》須達 Lv.${selectedSkill.minLevel} 才能選擇。`);
    updatePreview();
    return;
  }
  if (event.target.checked && isCantripSkill(selectedSkill)) {
    const cantripLimit = getCantripSelectionLimit(classId, subclassId);
    if (cantripLimit !== null) {
      const selectedCantrips = getSelectedSkills().filter(skillId =>
        isCantripSkill(skillOptions.find(skill => skill.id === skillId))
      );
      if (selectedCantrips.length > cantripLimit) {
        event.target.checked = false;
        const label = classId === 'fighter' && subclassId === 'eldritch_knight'
          ? '奧法騎士'
          : classId === 'rogue' && subclassId === 'arcane_trickster'
            ? '詭術師'
            : classId === 'druid' && subclassId === 'land'
              ? '大地結社德魯伊'
              : { wizard: '法師', sorcerer: '術士', warlock: '邪術師', bard: '吟遊詩人', cleric: '牧師', druid: '德魯伊' }[classId] || '此職業';
        showToast(`${label}最多選擇 ${cantripLimit} 個戲法。`);
        updatePreview();
        return;
      }
    }
  }
  if (event.target.checked && selectedSkill?.choiceGroup) {
    const groupIds = new Set(skillOptions
      .filter(skill => skill.choiceGroup === selectedSkill.choiceGroup)
      .map(skill => skill.id));
    getForm().querySelectorAll('[name="builder-skill"]').forEach(input => {
      if (input !== event.target && groupIds.has(input.value)) input.checked = false;
    });
    if (selectedSkill.choiceGroup === 'warlockPactBoon') {
      renderEquipmentOptions();
    }
  }
  if (event.target.checked && selectedSkill?.fighterChoiceGroup === 'fightingStyle') {
    const styleIds = new Set(skillOptions
      .filter(skill => skill.fighterChoiceGroup === 'fightingStyle')
      .map(skill => skill.id));
    getForm().querySelectorAll('[name="builder-skill"]').forEach(input => {
      if (input !== event.target && styleIds.has(input.value)) input.checked = false;
    });
  }
  if (event.target.checked && selectedSkill?.fighterChoiceGroup === 'battleMasterManeuver') {
    const maneuverIds = new Set(skillOptions
      .filter(skill => skill.fighterChoiceGroup === 'battleMasterManeuver')
      .map(skill => skill.id));
    const selectedManeuvers = getSelectedSkills().filter(skillId => maneuverIds.has(skillId));
    if (selectedManeuvers.length > 3) {
      event.target.checked = false;
      showToast('戰鬥大師最多選擇三項戰技。');
      updatePreview();
      return;
    }
  }
  if (event.target.checked && selectedSkill?.sorcererChoiceGroup === 'metamagic') {
    const metaIds = new Set(skillOptions
      .filter(skill => skill.sorcererChoiceGroup === 'metamagic')
      .map(skill => skill.id));
    const selectedMetas = getSelectedSkills().filter(skillId => metaIds.has(skillId));
    if (selectedMetas.length > 2) {
      event.target.checked = false;
      showToast('術士 Lv.3 最多選擇兩項超魔。');
      updatePreview();
      return;
    }
  }
  if (event.target.checked && selectedSkill?.warlockChoiceGroup === 'invocation') {
    const invIds = new Set(skillOptions
      .filter(skill => skill.warlockChoiceGroup === 'invocation')
      .map(skill => skill.id));
    const selectedInvs = getSelectedSkills().filter(skillId => invIds.has(skillId));
    if (selectedInvs.length > 2) {
      event.target.checked = false;
      showToast('邪術師 Lv.3 最多選擇兩項魔能祈喚。');
      updatePreview();
      return;
    }
  }
  const selectedSpellCount = getSelectedSkills().filter(skillId =>
    isSpellSkill(getClassSkillOptions(
      classId,
      subclassId,
      getSelectedClass().skills,
      getLevelUpSkills(classId)
    )
      .find(skill => skill.id === skillId))
  ).length;
  const spellLimit = getSpellSelectionLimit(
    classId, getDerivedStats().modifiers, 3, subclassId
  );
  if (spellLimit > 0 && selectedSpellCount > spellLimit) {
    event.target.checked = false;
    showToast(`此職業 Lv.3 最多選擇 ${spellLimit} 個已知／準備法術。`);
  }
  updatePreview();
}

export function openCharacterBuilder() {
  const modal = getModal();
  if (!modal) return;
  if (!getForm()) renderModalMarkup();
  builderScores = { ...DEFAULT_SCORES };
  lastClassId = null;
  const form = getForm();
  form.reset();
  form.elements.classId.value = 'fighter';
  builderPortraitConfig = getDefaultPortraitConfig({
    raceId: form.elements.raceId?.value || 'human_variant',
    classId: 'fighter'
  });
  renderSubclassOptions(true);
  renderEquipmentOptions();
  form.elements.humanBonusOne.value = 'str';
  form.elements.humanBonusTwo.value = 'con';
  renderClassSkills(true);
  renderScoreControls();
  updatePreview();
  modal.classList.remove('hidden');
}

export function closeCharacterBuilder() {
  getModal()?.classList.add('hidden');
}

export function recommendCharacterScores() {
  const classId = getSelectedClass().id;
  const order = RECOMMENDED_SCORE_ORDER[classId];
  builderScores = { ...DEFAULT_SCORES };
  order.forEach((ability, index) => {
    builderScores[ability] = SCORES_FOR_RECOMMENDATION[index];
  });
  renderScoreControls();
  updatePreview();
}

export function initializeCharacterBuilder() {
  const modal = getModal();
  if (!modal || bound) return;
  bound = true;
  renderModalMarkup();
  const form = getForm();
  form.addEventListener('submit', handleCreate);
  form.addEventListener('change', handleFormChange);
  form.addEventListener('input', updatePreview);
  form.addEventListener('click', event => {
    handleScoreAdjust(event);
    const portraitBtn = event.target.closest('[data-portrait-set]');
    if (portraitBtn) {
      playSfx('click');
      const field = portraitBtn.dataset.portraitSet;
      const val = portraitBtn.dataset.portraitVal;
      builderPortraitConfig = { ...builderPortraitConfig, [field]: val };
      renderBuilderPortraitPanel();
      return;
    }
    if (event.target.closest('#builder-toggle-headgear')) {
      playSfx('click');
      builderPortraitConfig = {
        ...builderPortraitConfig,
        showHeadgear: !builderPortraitConfig.showHeadgear
      };
      renderBuilderPortraitPanel();
      return;
    }
    if (event.target.closest('#builder-random-portrait')) {
      playSfx('dice');
      const raceId = form.elements.raceId?.value || 'human_variant';
      const classId = form.elements.classId?.value || 'fighter';
      const dragonAncestryId = raceId === 'dragonborn' ? (form.elements.dragonAncestryId?.value || 'gold') : null;
      builderPortraitConfig = generateRandomPortraitConfig({ raceId, classId, dragonAncestryId });
      renderBuilderPortraitPanel();
      return;
    }
    if (event.target.closest('[data-builder-close]')) closeCharacterBuilder();
    if (event.target.closest('#builder-recommend')) recommendCharacterScores();
  });
  form.addEventListener('change', handleSkillChange);
  renderSubclassOptions(true);
  renderEquipmentOptions();
  renderClassSkills(true);
  renderScoreControls();
  updatePreview();
}
