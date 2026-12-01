import { saveCustomHero } from '../core/customHeroes.js';
import { HERO_TEMPLATES } from '../data/heroes.js';
import {
  ABILITIES,
  BACKGROUNDS,
  FEATS,
  POINT_BUY_COSTS,
  RACES,
  SKILL_PROFICIENCIES,
  STARTING_ARMORS,
  STARTING_WEAPONS,
  calcAbilityMod
} from '../data/characterOptions.js';
import { playSfx } from './audio.js';
import { showToast } from './hudView.js';
import { addHeroToFirstOpenSlot, renderPrepCards } from './prepView.js';

const HIT_DICE = {
  fighter: 10, wizard: 6, cleric: 8, rogue: 8,
  barbarian: 12, warlock: 8, bard: 8, ranger: 10,
  druid: 8, monk: 8, paladin: 10, sorcerer: 6
};
const SPELLCASTING_STATS = {
  wizard: 'int', cleric: 'wis', warlock: 'cha', bard: 'cha',
  ranger: 'wis', druid: 'wis', paladin: 'cha', sorcerer: 'cha'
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
  'fa-user-astronaut', 'fa-shield-halved', 'fa-hat-wizard', 'fa-user-ninja',
  'fa-dragon', 'fa-bow-arrow', 'fa-sun', 'fa-skull'
];

let builderScores = { ...DEFAULT_SCORES };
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

function getSelectedSkills() {
  return [...(getForm()?.querySelectorAll('[name="builder-skill"]:checked') || [])]
    .map(input => input.value);
}

function getHumanBonuses() {
  const first = getForm()?.elements.humanBonusOne.value || 'str';
  const second = getForm()?.elements.humanBonusTwo.value || 'con';
  return first === second ? {} : { [first]: 1, [second]: 1 };
}

function getRaceBonuses(race) {
  return race.id === 'human_variant' ? getHumanBonuses() : race.abilityBonuses;
}

function getPointCostTotal(scores = builderScores) {
  return Object.values(scores).reduce((sum, score) => sum + POINT_BUY_COSTS[score], 0);
}

function getArmorDexBonus(armor, dexterityModifier) {
  if (armor.dexCap === 0) return 0;
  return armor.dexCap === null ? dexterityModifier : Math.min(dexterityModifier, armor.dexCap);
}

function calculateArmorClass(classId, modifiers, armor, shield, selectedSkills) {
  const shieldBonus = shield?.acBonus || 0;
  let ac = armor.armorBase + getArmorDexBonus(armor, modifiers.dex) + shieldBonus;
  if (armor.id === 'robe') {
    if (classId === 'barbarian') ac = 10 + modifiers.dex + modifiers.con + shieldBonus;
    if (classId === 'monk') {
      ac = shield ? 10 + modifiers.dex + shieldBonus : 10 + modifiers.dex + modifiers.wis;
    }
    if (classId === 'sorcerer') ac = 13 + modifiers.dex + shieldBonus;
  }
  if (armor.id !== 'robe' && selectedSkills.includes('f_defense_style')) ac += 1;
  return ac;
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
  const classSkills = (hero.skills || []).filter(skill => !skill.isRacial);
  const selected = reset ? [...hero.defaultSkills] : getSelectedSkills();
  for (const skill of classSkills) {
    if (selected.length >= 3) break;
    if (!selected.includes(skill.id)) selected.push(skill.id);
  }
  form.querySelector('#builder-skill-options').innerHTML = classSkills.map(skill => {
    const checked = selected.includes(skill.id);
    return `
      <label class="flex items-start gap-2 rounded-lg border border-slate-800 bg-slate-950/70 p-2 text-xs">
        <input type="checkbox" name="builder-skill" value="${escapeHtml(skill.id)}" ${checked ? 'checked' : ''} class="mt-0.5 accent-amber-400">
        <span class="min-w-0 flex-1">
          <span class="block font-bold text-white">${escapeHtml(skill.name)}</span>
          <span class="block text-[10px] text-slate-400">${escapeHtml(skill.isBonusAction ? '附贈動作' : skill.spellLevel ? `${skill.spellLevel} 環法術` : '職業能力')}</span>
        </span>
      </label>
    `;
  }).join('');
  lastClassId = hero.id;
  updatePreview();
}

function getDerivedStats() {
  const form = getForm();
  const classHero = getSelectedClass();
  const race = RACES.find(option => option.id === form.elements.raceId.value) || RACES[0];
  const background = BACKGROUNDS.find(option => option.id === form.elements.backgroundId.value) || BACKGROUNDS[0];
  const feat = race.bonusFeat
    ? FEATS.find(option => option.id === form.elements.featId.value) || FEATS[0]
    : null;
  const bonuses = getRaceBonuses(race);
  const scores = Object.fromEntries(ABILITIES.map(({ key }) => [key, builderScores[key] + (bonuses[key] || 0)]));
  const modifiers = Object.fromEntries(ABILITIES.map(({ key }) => [key, calcAbilityMod(scores[key])]));
  const hitDie = HIT_DICE[classHero.id];
  const maxHp = hitDie + 2 * (Math.floor(hitDie / 2) + 1) + 3 * modifiers.con +
    (background.bonuses.hp || 0) + (feat?.hpPerLevel || 0) * 3;
  const armor = STARTING_ARMORS.find(option => option.id === form.elements.armorId.value) || STARTING_ARMORS[0];
  const shield = STARTING_ARMORS.find(option => option.id === form.elements.shieldId.value);
  const ac = calculateArmorClass(classHero.id, modifiers, armor, shield, getSelectedSkills());

  const weapon = STARTING_WEAPONS.find(option => option.id === form.elements.weaponId.value) || STARTING_WEAPONS[0];
  const attackAbility = weapon.finesse ? Math.max(modifiers.str, modifiers.dex) : modifiers[weapon.ability];
  const weaponDamageBonus = attackAbility + (weapon.ranged && feat?.ignoreCoverFeat ? 2 : 0);
  const spellcastingStat = SPELLCASTING_STATS[classHero.id];
  const spellSaveDc = spellcastingStat
    ? 8 + 2 + modifiers[spellcastingStat] + (background.bonuses.spellDc || 0)
    : null;
  const initiativeBonus = modifiers.dex + (background.bonuses.initiative || 0) + (feat?.initiativeBonus || 0);
  return {
    classHero, race, background, feat, bonuses, scores, modifiers, maxHp, ac, weapon,
    attackAbility, weaponDamageBonus, spellSaveDc, initiativeBonus,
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
  form.querySelector('#builder-preview-attack').textContent =
    `+${2 + derived.attackAbility} 命中 · ${derived.weapon.diceCount}d${derived.weapon.diceSides}${derived.weaponDamageBonus >= 0 ? '+' : ''}${derived.weaponDamageBonus} ${derived.weapon.damageType}${derived.weapon.heavy && derived.feat?.greatWeaponMaster ? ' · 可選命中 -5 / 傷害 +10' : ''}`;
  form.querySelector('#builder-preview-dc').textContent = derived.spellSaveDc ?? '—';
  form.querySelector('#builder-preview-scores').innerHTML = ABILITIES.map(({ key, label }) =>
    `<span>${label} ${derived.scores[key]} (${derived.modifiers[key] >= 0 ? '+' : ''}${derived.modifiers[key]})</span>`
  ).join('');
  form.querySelector('#builder-preview-race').textContent = derived.race.name;
  form.querySelector('#builder-preview-background').textContent = derived.background.name;
  form.querySelector('#builder-preview-class').textContent = derived.classHero.className.split(' Lv.')[0];

  const raceBonusControls = form.querySelector('#builder-human-bonuses');
  raceBonusControls.classList.toggle('hidden', !derived.race.bonusFeat);
  const featControls = form.querySelector('#builder-feat-row');
  featControls.classList.toggle('hidden', !derived.race.bonusFeat);
  form.querySelector('#builder-human-skill-control').classList.toggle('hidden', !derived.race.bonusSkillChoice);
  const name = form.elements.heroName.value.trim();
  const skillCount = getSelectedSkills().length;
  form.querySelector('#builder-validation').textContent =
    derived.remainingPoints < 0 ? '購點總數超出 27 點。' :
      derived.race.bonusFeat && Object.keys(derived.bonuses).length !== 2 ? '變體人類需選擇兩項不同屬性加值。' :
        !name ? '請輸入角色名稱。' :
          skillCount !== 3 ? '請剛好選擇 3 個職業技能／法術。' : '';
  form.querySelector('#builder-create').disabled = Boolean(form.querySelector('#builder-validation').textContent);
}

function renderModalMarkup() {
  const modal = getModal();
  if (!modal) return;
  const classOptions = HERO_TEMPLATES.map(hero =>
    `<option value="${hero.id}">${escapeHtml(hero.className.split(' Lv.')[0])}</option>`
  ).join('');
  const raceOptions = RACES.map(race => `<option value="${race.id}">${race.name}</option>`).join('');
  const backgroundOptions = BACKGROUNDS.map(background => `<option value="${background.id}">${background.name} · ${background.description}</option>`).join('');
  const weaponOptions = STARTING_WEAPONS.map(weapon => `<option value="${weapon.id}">${weapon.name}</option>`).join('');
  const armorOptions = STARTING_ARMORS.filter(armor => armor.slot === 'armor')
    .map(armor => `<option value="${armor.id}">${armor.name}</option>`).join('');
  const shieldOptions = STARTING_ARMORS.filter(armor => armor.slot === 'shield')
    .map(armor => `<option value="${armor.id}">${armor.name}</option>`).join('');
  const featOptions = FEATS.map(feat => `<option value="${feat.id}">${feat.name}</option>`).join('');
  const skillProficiencyOptions = SKILL_PROFICIENCIES.map(skill => `<option value="${skill}">${skill}</option>`).join('');
  const abilityOptions = ABILITIES.map(ability => `<option value="${ability.key}">${ability.label}</option>`).join('');
  const avatarOptions = AVATARS.map(icon => `<option value="${icon}">${icon.replace('fa-', '')}</option>`).join('');

  modal.innerHTML = `
    <div class="fixed inset-0 z-[60] bg-slate-950/85 backdrop-blur-sm p-2 sm:p-5 overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="builder-title">
      <form id="character-builder-form" class="fantasy-panel max-w-6xl mx-auto rounded-2xl border border-amber-400/40 p-4 sm:p-6">
        <div class="flex items-start justify-between gap-3 mb-4">
          <div><h2 id="builder-title" class="text-xl font-black text-amber-200">✨ 創建自訂冒險者</h2><p class="text-xs text-slate-400 mt-1">建立 Lv.3 角色；屬性購點上限 27 點，種族加值在購點後套用。</p></div>
          <button type="button" data-builder-close class="rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-200">關閉</button>
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-[1.4fr_0.8fr] gap-4">
          <div class="space-y-4">
            <section class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label class="text-xs font-bold text-slate-300">角色名稱
                <input name="heroName" maxlength="28" required class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" placeholder="輸入角色名稱">
              </label>
              <label class="text-xs font-bold text-slate-300">頭像
                <select name="avatar" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white">${avatarOptions}</select>
              </label>
              <label class="text-xs font-bold text-slate-300">種族
                <select name="raceId" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white">${raceOptions}</select>
              </label>
              <label class="text-xs font-bold text-slate-300">背景
                <select name="backgroundId" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white">${backgroundOptions}</select>
              </label>
              <label class="text-xs font-bold text-slate-300">職業
                <select name="classId" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white">${classOptions}</select>
              </label>
              <button type="button" id="builder-recommend" class="self-end rounded-lg border border-amber-400/40 bg-amber-950/30 px-3 py-2 text-xs font-bold text-amber-200">✨ 一鍵推薦職業配點</button>
            </section>
            <section id="builder-human-bonuses" class="hidden rounded-xl border border-amber-400/30 bg-amber-950/15 p-3">
              <div class="text-xs font-bold text-amber-200 mb-2">變體人類：任選兩項不同屬性 +1</div>
              <div class="grid grid-cols-2 gap-2">
                <select name="humanBonusOne" class="rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-white">${abilityOptions}</select>
                <select name="humanBonusTwo" class="rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-white">${abilityOptions}</select>
              </div>
              <label id="builder-human-skill-control" class="block mt-2 text-xs font-bold text-amber-100">額外技能熟練
                <select name="humanSkill" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-white">${skillProficiencyOptions}</select>
              </label>
            </section>
            <section class="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
              <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h3 class="text-sm font-black text-white">27 點購點制</h3><span id="builder-point-total" class="text-xs font-bold"></span>
              </div>
              <div id="builder-ability-controls" class="grid grid-cols-1 sm:grid-cols-2 gap-2"></div>
            </section>
            <section class="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label class="text-xs font-bold text-slate-300">主手武器
                <select name="weaponId" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-white">${weaponOptions}</select>
              </label>
              <label class="text-xs font-bold text-slate-300">護甲
                <select name="armorId" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-white">${armorOptions}</select>
              </label>
              <label class="text-xs font-bold text-slate-300">盾牌副手
                <select name="shieldId" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-white"><option value="">不使用盾牌</option>${shieldOptions}</select>
              </label>
            </section>
            <section id="builder-feat-row" class="hidden">
              <label class="text-xs font-bold text-slate-300">變體人類專長
                <select name="featId" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white">${featOptions}</select>
              </label>
            </section>
            <section>
              <div class="flex items-center justify-between gap-2 mb-2"><h3 class="text-sm font-black text-white">職業技能／法術（選 3）</h3><span id="builder-skill-count" class="text-[10px] text-slate-400"></span></div>
              <div id="builder-skill-options" class="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto"></div>
            </section>
          </div>
          <aside class="rounded-xl border border-amber-400/35 bg-slate-950/80 p-4 h-fit lg:sticky lg:top-4">
            <h3 class="text-sm font-black text-amber-200">即時角色屬性預覽</h3>
            <p class="text-xs text-slate-300 mt-1"><span id="builder-preview-race"></span> · <span id="builder-preview-background"></span> · <span id="builder-preview-class"></span> Lv.3</p>
            <div id="builder-preview-scores" class="grid grid-cols-2 gap-1 mt-3 text-[11px] text-slate-300"></div>
            <div class="grid grid-cols-2 gap-2 mt-4 text-xs">
              <div class="rounded-lg bg-slate-900 p-2">最大 HP <b id="builder-preview-hp" class="text-emerald-200"></b></div>
              <div class="rounded-lg bg-slate-900 p-2">AC <b id="builder-preview-ac" class="text-sky-200"></b></div>
              <div class="rounded-lg bg-slate-900 p-2">先攻 <b id="builder-preview-initiative" class="text-amber-200"></b></div>
              <div class="rounded-lg bg-slate-900 p-2">法術 DC <b id="builder-preview-dc" class="text-purple-200"></b></div>
            </div>
            <p class="mt-3 rounded-lg bg-slate-900 p-2 text-[11px] text-slate-200">武器：<b id="builder-preview-attack" class="text-amber-200"></b></p>
            <p id="builder-validation" role="alert" class="min-h-5 mt-3 text-xs text-rose-300"></p>
            <button id="builder-create" type="submit" class="w-full rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 px-4 py-3 text-sm font-black text-slate-950 disabled:opacity-40">完成創建並加入名冊</button>
          </aside>
        </div>
      </form>
    </div>
  `;
}

function buildCustomHero() {
  const form = getForm();
  const derived = getDerivedStats();
  const classHero = derived.classHero;
  const race = derived.race;
  const background = derived.background;
  const feat = derived.feat;
  const scores = derived.scores;
  const modifiers = derived.modifiers;
  const weapon = derived.weapon;
  const selectedSkills = getSelectedSkills();
  const id = `custom_${globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`}`;
  const attackAbility = weapon.finesse ? Math.max(modifiers.str, modifiers.dex) : modifiers[weapon.ability];
  const proficiencyBonus = 2;
  const spellcastingStat = SPELLCASTING_STATS[classHero.id];
  const spellSaveDc = spellcastingStat
    ? 8 + proficiencyBonus + modifiers[spellcastingStat]
    : 13;
  const baseSkills = structuredClone(classHero.skills || []).map(skill => {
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
  if (race.bonusSkill) {
    baseSkills.push({
      ...structuredClone(race.bonusSkill),
      isRacial: true,
      saveDc: 8 + proficiencyBonus + modifiers.con
    });
  }
  const hitDie = HIT_DICE[classHero.id];
  const maxHp = hitDie + 2 * (Math.floor(hitDie / 2) + 1) + 3 * modifiers.con +
    (background.bonuses.hp || 0) + (feat?.hpPerLevel || 0) * 3;
  const armor = STARTING_ARMORS.find(option => option.id === form.elements.armorId.value) || STARTING_ARMORS[0];
  const shield = STARTING_ARMORS.find(option => option.id === form.elements.shieldId.value);
  const ac = calculateArmorClass(classHero.id, modifiers, armor, shield, selectedSkills);
  const baseAc = calculateArmorClass(
    classHero.id,
    modifiers,
    armor,
    shield,
    selectedSkills.filter(skillId => skillId !== 'f_defense_style')
  );

  return {
    ...structuredClone(classHero),
    id,
    isCustom: true,
    classId: classHero.id,
    name: form.elements.heroName.value.trim(),
    className: `${classHero.className.split(' Lv.')[0]} Lv.3（自訂）`,
    roleTag: `${race.name} · ${background.name}`,
    icon: form.elements.avatar.value,
    maxHp,
    ac,
    baseAc,
    move: classHero.move || 6,
    profBonus: proficiencyBonus,
    stats: modifiers,
    abilityScores: scores,
    basicAttack: {
      id: `${id}_weapon`,
      name: `${weapon.name}攻擊`,
      type: 'attack',
      range: weapon.range,
      isRangedWeapon: Boolean(weapon.ranged),
      isWeaponAttack: true,
      heavyWeapon: Boolean(weapon.heavy),
      atkMod: proficiencyBonus + attackAbility,
      diceCount: weapon.diceCount,
      diceSides: weapon.diceSides,
      dmgMod: attackAbility,
      dmgType: weapon.damageType,
      desc: `${weapon.name}：命中 +${proficiencyBonus + attackAbility}，造成 ${weapon.diceCount}d${weapon.diceSides}${attackAbility >= 0 ? '+' : ''}${attackAbility} ${weapon.damageType}傷害。`
    },
    skills: baseSkills,
    defaultSkills: [...selectedSkills],
    selectedSkills: [...selectedSkills],
    spellSlots: classHero.spellSlots ? { ...classHero.spellSlots } : null,
    backgroundId: background.id,
    raceId: race.id,
    raceName: race.name,
    backgroundName: background.name,
    backgroundGoldBonus: background.bonuses.gold || 0,
    initiativeBonus: (background.bonuses.initiative || 0) + (feat?.initiativeBonus || 0),
    spellDcBonus: background.bonuses.spellDc || 0,
    healBonus: background.bonuses.healing || 0,
    halflingLuck: Boolean(race.halflingLuck),
    fireResist: Boolean(race.fireResist),
    ignoreCoverFeat: Boolean(feat?.ignoreCoverFeat),
    greatWeaponMaster: Boolean(feat?.greatWeaponMaster),
    toughFeat: Boolean(feat?.hpPerLevel),
    warCaster: Boolean(feat?.warCaster),
    alertFeat: Boolean(feat?.initiativeBonus),
    featId: feat?.id || null,
    featName: feat?.name || null,
    skillProficiencies: race.bonusSkillChoice ? [form.elements.humanSkill.value] : [],
    spellcastingStat,
    equipmentChoices: { weaponId: weapon.id, armorId: armor.id, shieldId: shield?.id || null },
    classFeatures: [...(classHero.classFeatures || []), ...race.features.map(feature => `${race.name}：${feature}`)]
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
    renderClassSkills(true);
  }
  if (event.target.name === 'humanBonusOne' && event.target.value === form.elements.humanBonusTwo.value) {
    const alternate = ABILITIES.find(ability => ability.key !== event.target.value);
    form.elements.humanBonusTwo.value = alternate.key;
  }
  if (event.target.name === 'humanBonusTwo' && event.target.value === form.elements.humanBonusOne.value) {
    const alternate = ABILITIES.find(ability => ability.key !== event.target.value);
    form.elements.humanBonusOne.value = alternate.key;
  }
  renderScoreControls();
  updatePreview();
  form.querySelector('#builder-skill-count').textContent = `${getSelectedSkills().length} / 3`;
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
  const selected = getSelectedSkills();
  if (selected.length > 3) {
    event.target.checked = false;
    showToast('職業技能／法術最多選擇 3 個。');
  }
  getForm().querySelector('#builder-skill-count').textContent = `${getSelectedSkills().length} / 3`;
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
    if (event.target.closest('[data-builder-close]')) closeCharacterBuilder();
    if (event.target.closest('#builder-recommend')) recommendCharacterScores();
  });
  form.addEventListener('change', handleSkillChange);
  renderClassSkills(true);
  renderScoreControls();
  updatePreview();
}
