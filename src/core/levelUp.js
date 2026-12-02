/** 三幕戰役的 Lv.3 至 Lv.5 角色成長。 */
import {
  getSubclassSpellSlots,
  getWizardThirdLevelSpellChoices
} from '../data/classRules.js';

const PRIMARY_STATS = {
  fighter: 'str',
  wizard: 'int',
  cleric: 'wis',
  rogue: 'dex',
  barbarian: 'str',
  warlock: 'cha',
  bard: 'cha',
  ranger: 'dex',
  druid: 'wis',
  monk: 'dex',
  paladin: 'str',
  sorcerer: 'cha'
};

const SPELLCASTING_STATS = {
  wizard: 'int',
  cleric: 'wis',
  warlock: 'cha',
  bard: 'cha',
  ranger: 'wis',
  druid: 'wis',
  paladin: 'cha',
  sorcerer: 'cha'
};

const HIT_DIE_AVERAGES = {
  fighter: 6,
  wizard: 4,
  cleric: 5,
  rogue: 5,
  barbarian: 7,
  warlock: 5,
  bard: 5,
  ranger: 6,
  druid: 5,
  monk: 5,
  paladin: 6,
  sorcerer: 4
};

const FULL_CASTER_IDS = new Set(['wizard', 'cleric', 'bard', 'druid', 'sorcerer']);
const EXTRA_ATTACK_IDS = new Set(['fighter', 'barbarian', 'paladin', 'ranger', 'monk']);

function getClassId(member) {
  return member.classId || member.id;
}

const LEVEL_UP_SKILLS = {
  sorcerer: [
    {
      id: 'sr_fireball', name: '火球術 (Fireball)', icon: 'fa-fire', minLevel: 5,
      spellLevel: 3, isSpell: true, type: 'aoe_save', range: 24, aoeShape: 'radius20',
      saveStat: 'dex', saveDc: 13, halfOnSave: true, diceCount: 8, diceSides: 6, dmgType: '火焰',
      durationText: '即時 · 20 呎半徑',
      desc: '【3 環塑能 · 射程 120 呎 · 20 呎半徑】目標區域爆發火焰，範圍內生物進行敏捷豁免（DC 依魅力與熟練加值計算），失敗受 8d6 火焰傷害，成功減半。'
    }
  ],
  cleric: [
    {
      id: 'c_mass_healing_word', name: '群體治癒真言 (Mass Healing Word)', icon: 'fa-heart-circle-plus',
      minLevel: 5, spellLevel: 3, isSpell: true, isBonusAction: true, targetSelfOnly: true,
      type: 'mass_heal', range: 12, diceCount: 1, diceSides: 4, healMod: 4,
      durationText: '即時 · 射程 60 呎',
      desc: '【3 環塑能 · 附贈動作 · 射程 60 呎】射程內所有友軍各恢復 1d4+4 HP。'
    }
  ],
  druid: [
    {
      id: 'dr_mass_healing_word', name: '群體治癒真言 (Mass Healing Word)', icon: 'fa-heart-circle-plus',
      minLevel: 5, spellLevel: 3, isSpell: true, isBonusAction: true, targetSelfOnly: true,
      type: 'mass_heal', range: 12, diceCount: 1, diceSides: 4, healMod: 4,
      durationText: '即時 · 射程 60 呎',
      desc: '【3 環塑能 · 附贈動作 · 射程 60 呎】射程內所有友軍各恢復 1d4+4 HP。'
    }
  ],
  bard: [
    {
      id: 'bd_hypnotic_pattern', name: '催眠圖紋 (Hypnotic Pattern)', icon: 'fa-eye',
      minLevel: 5, spellLevel: 3, isSpell: true, concentration: true,
      type: 'aoe_save', range: 24, aoeShape: 'cube20', saveStat: 'wis', saveDc: 13,
      diceCount: 0, diceSides: 0, dmgType: '心靈',
      applyStatus: { id: 'hypnotic_pattern', name: '催眠圖紋：魅惑失能', duration: 2, incapacitated: true, charmed: true, rooted: true, endsOnDamage: true },
      durationText: '專注，最長 1 分鐘 · 20 呎立方',
      desc: '【3 環幻術 · 射程 120 呎 · 20 呎立方 · 專注】範圍內生物進行感知豁免（DC 依魅力與熟練加值計算），失敗者受魅惑並失能 2 輪。'
    }
  ]
};

export function getLevelUpSkills(heroId) {
  return LEVEL_UP_SKILLS[typeof heroId === 'object' ? getClassId(heroId) : heroId] || [];
}

export function getLevelCombatBonuses(heroId, level) {
  if (typeof heroId === 'object') heroId = getClassId(heroId);
  const proficiencyBonus = level >= 5 ? 3 : 2;
  const proficiencyIncrease = proficiencyBonus - 2;
  const primaryStatIncrease = level >= 4 ? 1 : 0;
  const primaryStat = PRIMARY_STATS[heroId];
  const spellcastingStat = SPELLCASTING_STATS[heroId];
  const spellcastingStatIncrease = primaryStat && primaryStat === spellcastingStat
    ? primaryStatIncrease
    : 0;
  return {
    proficiencyBonus,
    weaponAttackBonus: primaryStatIncrease + proficiencyIncrease,
    spellAttackBonus: spellcastingStatIncrease + proficiencyIncrease,
    spellSaveDcBonus: spellcastingStatIncrease + proficiencyIncrease
  };
}

function spellSlotsFor(member, level) {
  const classId = getClassId(member);
  const subclassSlots = getSubclassSpellSlots(classId, member.subclassId, level);
  if (subclassSlots) return subclassSlots;
  if (classId === 'warlock') {
    return level >= 5 ? { 1: 0, 2: 0, 3: 2 } : { 1: 0, 2: 2 };
  }
  if (['paladin', 'ranger'].includes(classId)) {
    return level >= 5 ? { 1: 4, 2: 2 } : { 1: 3, 2: 2 };
  }
  if (FULL_CASTER_IDS.has(classId)) {
    return level >= 5 ? { 1: 4, 2: 3, 3: 2 } : { 1: 4, 2: 3 };
  }
  return member.maxSpellSlots ? { ...member.maxSpellSlots } : null;
}

function applyResourceProgression(member, level) {
  if (!member.resourcePool) return;

  const classId = getClassId(member);
  let maximum = member.maxResourcePool ?? member.resourcePool.max;
  if (classId === 'paladin') maximum = level * 5;
  if (classId === 'monk' || classId === 'sorcerer') maximum = level;
  if (classId === 'bard') {
    maximum = level >= 5 ? 4 : 3;
    member.resourcePool.name = `詩人激勵骰 (d${level >= 5 ? 8 : 6})`;
  }

  member.maxResourcePool = maximum;
  member.resourcePool = {
    ...member.resourcePool,
    current: maximum,
    max: maximum
  };
}

function advanceMember(member, level, wizardSpellChoices = []) {
  const classId = getClassId(member);
  const primaryStat = PRIMARY_STATS[classId];
  if (level === 4 && primaryStat && typeof member.stats?.[primaryStat] === 'number') {
    member.stats[primaryStat] += 1;
  }

  const conModifier = member.stats?.con || 0;
  const hpGain = Math.max(7, Math.min(10, HIT_DIE_AVERAGES[classId] + conModifier)) +
    (member.toughFeat ? 2 : 0);
  member.maxHp += hpGain;
  member.level = level;
  member.profBonus = level >= 5 ? 3 : 2;
  member.className = member.className.replace(/Lv\.\d+/, `Lv.${level}`);

  const spellSlots = spellSlotsFor(member, level);
  if (spellSlots) {
    member.maxSpellSlots = spellSlots;
    member.spellSlots = { ...spellSlots };
  }

  applyResourceProgression(member, level);

  if (level === 5 && EXTRA_ATTACK_IDS.has(classId)) member.extraAttack = true;
  if (level === 5 && classId === 'rogue') member.sneakDiceCount = 3;
  if (level === 5) {
    member.selectedSkills ||= [];
    getLevelUpSkills(classId).forEach(skill => {
      if (!member.selectedSkills.includes(skill.id)) member.selectedSkills.push(skill.id);
    });
    wizardSpellChoices.forEach(spellId => {
      if (!member.selectedSkills.includes(spellId)) member.selectedSkills.push(spellId);
    });
  }
  member.hp = member.maxHp;
}

export function getLevelUpSummary(party, newLevel, wizardSpellChoices = {}) {
  if (![4, 5].includes(newLevel)) throw new RangeError('只支援升至 Lv.4 或 Lv.5。');
  const summaries = new Set();
  if (newLevel === 4) {
    summaries.add('主屬性 +1、生命值提升、法術位成長');
  } else {
    summaries.add('熟練加值提升至 +3、生命值提升');
    party.forEach((member, index) => {
      const classId = getClassId(member);
      if (EXTRA_ATTACK_IDS.has(classId)) summaries.add('戰士、野蠻人、聖武士、遊俠與武僧獲得額外攻擊');
      if (classId === 'rogue') summaries.add('盜賊偷襲提升至 3d6');
      if (classId === 'wizard') summaries.add('法師從三環法術中選擇兩項');
      getLevelUpSkills(classId).forEach(skill => summaries.add(`解鎖《${skill.name}》`));
      (wizardSpellChoices[index] || []).forEach(spellId => {
        const spell = getWizardThirdLevelSpellChoices().find(skill => skill.id === spellId);
        if (spell) summaries.add(`法師習得《${spell.name}》`);
      });
      if (classId === 'warlock') summaries.add('邪術師契約法術位提升至 3 環');
    });
  }
  return [...summaries];
}

export function advancePartyLevel(party, newLevel, wizardSpellChoices = {}) {
  if (!Array.isArray(party) || !party.length) throw new TypeError('升級隊伍必須是非空陣列。');
  if (![4, 5].includes(newLevel)) throw new RangeError('只支援升至 Lv.4 或 Lv.5。');
  const wizardSpellOptions = new Set(getWizardThirdLevelSpellChoices().map(skill => skill.id));
  party.forEach((member, index) => {
    const currentLevel = member.level || 3;
    if (getClassId(member) === 'wizard' && currentLevel < 5 && newLevel >= 5) {
      const choices = wizardSpellChoices[index];
      if (!Array.isArray(choices) || choices.length !== 2 ||
        new Set(choices).size !== 2 || choices.some(spellId => !wizardSpellOptions.has(spellId))) {
        throw new RangeError(`法師【${member.name}】升至 Lv.5 必須選擇兩個不同的三環法術。`);
      }
    }
  });
  party.forEach((member, index) => {
    const currentLevel = member.level || 3;
    if (newLevel <= currentLevel) return;
    for (let level = currentLevel + 1; level <= newLevel; level++) {
      advanceMember(member, level, level === 5 ? wizardSpellChoices[index] || [] : []);
    }
  });
  return getLevelUpSummary(party, newLevel, wizardSpellChoices);
}
