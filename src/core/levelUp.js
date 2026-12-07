/** 三幕戰役的 Lv.3 ➔ Lv.4 與 Lv.4 ➔ Lv.5 角色成長引擎（支援 ASI / 專長 / 法術 / 戰技 / 魔能祈喚）。 */
import {
  ARCANE_TRICKSTER_SCHOOLS,
  getCantripSelectionLimit,
  getClassSkillOptions,
  getSpellSelectionLimit,
  getSpellcastingAbility,
  getSubclassSpellSlots,
  getWizardThirdLevelSpellChoices,
  isCantripSkill,
  isSpellSkill
} from '../data/classRules.js';
import { CLASS_SKILL_POOLS, getSkillById } from '../data/skillsAndSpells.js';
import {
  FEATS,
  STARTING_ARMORS,
  calcAbilityMod,
  calculateArmorClass,
  getArmorsForClass,
  getShieldsForClass
} from '../data/characterOptions.js';

export const HIT_DIE_AVERAGES = Object.freeze({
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
});

export const FULL_CASTER_IDS = new Set(['wizard', 'cleric', 'bard', 'druid', 'sorcerer']);
export const HALF_CASTER_IDS = new Set(['paladin', 'ranger']);
export const EXTRA_ATTACK_IDS = new Set(['fighter', 'barbarian', 'paladin', 'ranger', 'monk']);

function getClassId(member) {
  return member.classId || member.id;
}

export function getMemberAbilityScores(member) {
  if (member?.abilityScores) return { ...member.abilityScores };
  const stats = member?.stats || {};
  return {
    str: 10 + (stats.str ?? 0) * 2,
    dex: 10 + (stats.dex ?? 0) * 2,
    con: 10 + (stats.con ?? 0) * 2,
    int: 10 + (stats.int ?? 0) * 2,
    wis: 10 + (stats.wis ?? 0) * 2,
    cha: 10 + (stats.cha ?? 0) * 2
  };
}

export function abilityScoresToModifiers(scores) {
  return {
    str: calcAbilityMod(scores.str),
    dex: calcAbilityMod(scores.dex),
    con: calcAbilityMod(scores.con),
    int: calcAbilityMod(scores.int),
    wis: calcAbilityMod(scores.wis),
    cha: calcAbilityMod(scores.cha)
  };
}

export function getLevelUpSkills(heroId) {
  const classId = typeof heroId === 'object' ? getClassId(heroId) : heroId;
  const ids = CLASS_SKILL_POOLS[classId]?.levelUpIds || [];
  return ids.map(id => getSkillById(id));
}

export function getLevelCombatBonuses(_heroId, level) {
  const proficiencyBonus = level >= 5 ? 3 : 2;
  const proficiencyIncrease = proficiencyBonus - 2;
  return {
    proficiencyBonus,
    weaponAttackBonus: proficiencyIncrease,
    spellAttackBonus: proficiencyIncrease,
    spellSaveDcBonus: proficiencyIncrease
  };
}

export function getSpellSlotsForLevel(member, level) {
  const classId = getClassId(member);
  const subclassSlots = getSubclassSpellSlots(classId, member.subclassId, level);
  if (subclassSlots) return subclassSlots;
  if (classId === 'warlock') {
    return level >= 5 ? { 1: 0, 2: 0, 3: 2 } : { 1: 0, 2: 2 };
  }
  if (HALF_CASTER_IDS.has(classId)) {
    return level >= 5 ? { 1: 4, 2: 2 } : { 1: 3, 2: 0 };
  }
  if (FULL_CASTER_IDS.has(classId)) {
    return level >= 5 ? { 1: 4, 2: 3, 3: 2 } : { 1: 4, 2: 3 };
  }
  return member.maxSpellSlots ? { ...member.maxSpellSlots } : null;
}

export function getCantripLimitForLevel(classId, subclassId, level) {
  const base = getCantripSelectionLimit(classId, subclassId);
  if (base === null) return null;
  if (level >= 4 && ['wizard', 'cleric', 'druid', 'bard', 'sorcerer', 'warlock'].includes(classId)) {
    return base + 1;
  }
  return base;
}

export function canMemberTakeFeat(member, feat) {
  if (!feat) return false;
  const existingFeats = member.feats || [];
  if (existingFeats.includes(feat.id)) return false;
  const classId = getClassId(member);
  if (feat.requiresSpellcasting) {
    if (!getSpellcastingAbility(classId, member.subclassId)) return false;
  }
  if (feat.requiresHeavyArmor) {
    const armors = getArmorsForClass(classId, member.subclassId);
    if (!armors.some(a => a.category === 'heavy')) return false;
  }
  return true;
}

export function getEligibleFeatsForMember(member) {
  return FEATS.filter(feat => canMemberTakeFeat(member, feat));
}

export function getMaxHpGainForLevel(member, targetLevel, newConMod, oldConMod, gainedToughFeat = false) {
  const classId = getClassId(member);
  const prevLevel = member.level || (targetLevel - 1);
  const avgDie = HIT_DIE_AVERAGES[classId] || 5;
  const baseGain = Math.max(1, avgDie + newConMod);
  const conRetroactive = Math.max(0, newConMod - oldConMod) * prevLevel;
  const draconicBonus = classId === 'sorcerer' && member.subclassId === 'draconic' ? 1 : 0;
  const dwarvenToughnessBonus = member.dwarvenToughness ? 1 : 0;
  const toughExisting = member.toughFeat ? 2 : 0;
  const toughNew = gainedToughFeat && !member.toughFeat ? targetLevel * 2 : 0;
  return baseGain + conRetroactive + draconicBonus + dwarvenToughnessBonus + toughExisting + toughNew;
}

export function getLv5MilestoneUnlocks(member) {
  const classId = getClassId(member);
  const unlocks = ['熟練加值由 +2 提升至 +3（全武器命中、法術命中、法術豁免 DC 與熟練豁免全面 +1）'];
  if (EXTRA_ATTACK_IDS.has(classId)) {
    unlocks.push('⚔️ 額外攻擊（Extra Attack）：執行攻擊動作時可進行 2 次攻擊！');
  }
  if (classId === 'barbarian') {
    unlocks.push('🏃 快速移動（Fast Movement）：未穿戴重甲時移動速度 +2 格（+10 呎）！');
  }
  if (classId === 'monk') {
    unlocks.push('👊 武術骰升至 1d6，並解鎖《震懾拳（Stunning Strike）》（近戰命中消耗 1 真氣迫使目標過體質豁免，失敗震懾至下回合結束）！');
  }
  if (classId === 'rogue') {
    unlocks.push('🗡️ 偷襲傷害升級為 3d6，並解鎖《直覺閃避（Uncanny Dodge）》（被可見敵人命中時消耗反應使該次傷害減半）！');
  }
  if (classId === 'bard') {
    unlocks.push('🎵 吟遊詩人激勵骰升至 1d8，並解鎖《法術泉源（Font of Inspiration）》（短休亦可恢復全部激勵骰）！');
    unlocks.push('✨ 解鎖 3 環法術位（×2），可學習 3 環強效控場法術！');
  }
  if (classId === 'cleric') {
    unlocks.push('☀️ 解鎖《摧毀不死生物（Destroy Undead）》（驅散失敗之 CR ≤ 1/2 不死生物直接被摧毀）！');
    unlocks.push('✨ 解鎖 3 環法術位（×2）與 3 環領域法術！');
  }
  if (classId === 'druid') {
    unlocks.push('🌿 解鎖 3 環法術位（×2）' + (member.subclassId === 'land' ? '與 Lv.5 大地結社地形法術！' : '！'));
  }
  if (classId === 'sorcerer') {
    unlocks.push('🔥 術法點提升至 5 點，並解鎖 3 環法術位（×2）！');
  }
  if (classId === 'wizard') {
    unlocks.push('🔮 奧術回想上限提升至 3 環階，並解鎖 3 環法術位（×2）！');
  }
  if (classId === 'paladin') {
    unlocks.push('✝️ 聖療池提升至 25 HP，並解鎖 2 環法術位（×2）與 Lv.5 誓言法術！');
  }
  if (classId === 'ranger') {
    unlocks.push('🏹 解鎖 2 環法術位（×2）' + (member.subclassId === 'beast_master' ? '，且野獸夥伴最大 HP 成長至 20！' : '！'));
  }
  if (classId === 'warlock') {
    unlocks.push('👁️ 契約法術位升級為 3 環（×2，短休恢復），並額外習得第 3 項魔能祈喚（解鎖 Lv.5 前置祈喚）！');
  }
  if ((classId === 'fighter' && member.subclassId === 'eldritch_knight') ||
    (classId === 'rogue' && member.subclassId === 'arcane_trickster')) {
    unlocks.push('✨ 1 環法術位提升至 ×3！');
  }
  return unlocks;
}

export function previewMemberLevelUp(member, targetLevel, decision = {}) {
  const classId = getClassId(member);
  const baseScores = getMemberAbilityScores(member);
  const nextScores = { ...baseScores };
  let gainedFeat = null;

  if (targetLevel === 4) {
    const mode = decision.asiMode || 'asi_plus2';
    if (mode === 'asi_plus2' && decision.asiStat1 && nextScores[decision.asiStat1] !== undefined) {
      nextScores[decision.asiStat1] = Math.min(20, nextScores[decision.asiStat1] + 2);
    } else if (mode === 'asi_plus1_1') {
      if (decision.asiStat1 && nextScores[decision.asiStat1] !== undefined) {
        nextScores[decision.asiStat1] = Math.min(20, nextScores[decision.asiStat1] + 1);
      }
      if (decision.asiStat2 && decision.asiStat2 !== decision.asiStat1 && nextScores[decision.asiStat2] !== undefined) {
        nextScores[decision.asiStat2] = Math.min(20, nextScores[decision.asiStat2] + 1);
      }
    } else if (mode === 'feat' && decision.featId) {
      gainedFeat = FEATS.find(f => f.id === decision.featId) || null;
      if (gainedFeat?.abilityBonus) {
        Object.entries(gainedFeat.abilityBonus).forEach(([stat, delta]) => {
          if (nextScores[stat] !== undefined) {
            nextScores[stat] = Math.min(20, nextScores[stat] + delta);
          }
        });
      }
    }
  }

  const oldMods = member.stats || abilityScoresToModifiers(baseScores);
  const nextMods = abilityScoresToModifiers(nextScores);
  const hpGain = getMaxHpGainForLevel(
    member,
    targetLevel,
    nextMods.con,
    oldMods.con,
    Boolean(gainedFeat?.hpPerLevel)
  );
  const nextMaxHp = (member.maxHp || 20) + hpGain;
  const nextProf = targetLevel >= 5 ? 3 : 2;

  const selectedSkills = decision.selectedSkills || member.selectedSkills || [];
  const defenseStyle = selectedSkills.includes('style_defense');
  const shield = getShieldsForClass(classId, member.subclassId)
    .find(s => s.id === member.weaponLoadout?.offHand);
  let nextAc = calculateArmorClass(
    classId,
    nextMods,
    member.armorId,
    shield?.id || '',
    member.subclassId,
    defenseStyle
  );
  const hasDualWielder = Boolean(member.dualWielder || gainedFeat?.dualWielder);
  if (hasDualWielder && member.weaponLoadout?.offHand && !shield) {
    nextAc += 1;
  }

  let nextMove = member.move || 6;
  if (gainedFeat?.moveBonus) nextMove += gainedFeat.moveBonus;
  if (targetLevel === 5 && classId === 'barbarian' && !member.fastMovementApplied) {
    const armor = STARTING_ARMORS.find(a => a.id === member.armorId);
    if (!armor || armor.category !== 'heavy') nextMove += 2;
  }

  const spellStat = getSpellcastingAbility(classId, member.subclassId);
  const nextSpellDc = spellStat ? 8 + nextProf + (nextMods[spellStat] || 0) + (member.spellDcBonus || 0) : null;
  const nextSpellAtk = spellStat ? nextProf + (nextMods[spellStat] || 0) : null;

  return {
    baseScores,
    nextScores,
    oldMods,
    nextMods,
    hpGain,
    nextMaxHp,
    nextProf,
    nextAc,
    nextMove,
    nextSpellDc,
    nextSpellAtk,
    gainedFeat,
    spellSlots: getSpellSlotsForLevel(member, targetLevel),
    spellLimit: getSpellSelectionLimit(classId, nextMods, targetLevel, member.subclassId),
    cantripLimit: getCantripLimitForLevel(classId, member.subclassId, targetLevel)
  };
}

function applyResourceProgression(member, level) {
  if (!member.resourcePool) return;
  const classId = getClassId(member);
  let maximum = member.maxResourcePool ?? member.resourcePool.max;
  if (classId === 'paladin') maximum = level * 5;
  if (classId === 'monk' || classId === 'sorcerer') maximum = level;
  if (classId === 'bard') {
    maximum = Math.max(1, member.stats?.cha ?? (level >= 4 ? 4 : 3));
    member.resourcePool.name = `詩人激勵骰 (d${level >= 5 ? 8 : 6})`;
    member.resourcePool.diceSides = level >= 5 ? 8 : 6;
    if (level >= 5) member.resourcePool.shortRest = true;
  }

  member.maxResourcePool = maximum;
  member.resourcePool = {
    ...member.resourcePool,
    current: maximum,
    max: maximum
  };
}

export function applyMemberLevelUpDecision(member, targetLevel, decision = {}) {
  const classId = getClassId(member);
  const preview = previewMemberLevelUp(member, targetLevel, decision);

  member.abilityScores = { ...preview.nextScores };
  member.stats = { ...preview.nextMods };
  member.maxHp = preview.nextMaxHp;
  member.hp = Math.min(member.maxHp, (member.hp || 1) + preview.hpGain);
  member.level = targetLevel;
  member.profBonus = preview.nextProf;
  member.ac = preview.nextAc;
  member.move = preview.nextMove;
  member.className = member.className.replace(/Lv\.\d+/, `Lv.${targetLevel}`);

  if (member.hitDice) {
    member.hitDice.max = targetLevel;
    member.hitDice.current = Math.min(targetLevel, (member.hitDice.current ?? (targetLevel - 1)) + 1);
  }

  if (preview.gainedFeat) {
    const feat = preview.gainedFeat;
    member.feats ||= [];
    if (!member.feats.includes(feat.id)) member.feats.push(feat.id);
    if (feat.initiativeBonus) {
      member.initiativeBonus = (member.initiativeBonus || 0) + feat.initiativeBonus;
      member.alertFeat = true;
    }
    if (feat.greatWeaponMaster) member.greatWeaponMaster = true;
    if (feat.ignoreCoverFeat || feat.sharpshooter) {
      member.ignoreCoverFeat = true;
      member.sharpshooter = true;
    }
    if (feat.warCaster) member.warCaster = true;
    if (feat.hpPerLevel) member.toughFeat = true;
    if (feat.heavyArmorMaster) member.heavyArmorMaster = true;
    if (feat.dualWielder) member.dualWielder = true;
    if (feat.luckyFeat) {
      member.luckyFeat = true;
      member.luckyPoints = 3;
    }
    if (feat.mageSlayer) member.mageSlayer = true;
    if (feat.sentinel) member.sentinel = true;
    if (feat.mobileFeat) member.mobileFeat = true;
  }

  if (Array.isArray(decision.selectedSkills)) {
    member.selectedSkills = [...new Set(decision.selectedSkills)];
  }

  if (preview.spellSlots) {
    member.maxSpellSlots = { ...preview.spellSlots };
    member.spellSlots = { ...preview.spellSlots };
  }

  applyResourceProgression(member, targetLevel);

  if (targetLevel === 5) {
    if (EXTRA_ATTACK_IDS.has(classId)) member.extraAttack = true;
    if (classId === 'barbarian') {
      const armor = STARTING_ARMORS.find(a => a.id === member.armorId);
      if (!armor || armor.category !== 'heavy') {
        member.fastMovementApplied = true;
      }
    }
    if (classId === 'cleric') member.destroyUndeadCr = 0.5;
    if (classId === 'monk') {
      member.martialArtsDie = 6;
      member.hasStunningStrike = true;
    }
    if (classId === 'rogue') {
      member.sneakDiceCount = 3;
      member.hasUncannyDodge = true;
    }
    member.selectedSkills ||= [];
    getLevelUpSkills(classId).forEach(skill => {
      if (!member.selectedSkills.includes(skill.id)) member.selectedSkills.push(skill.id);
    });
  }

  return preview;
}

export function getLevelUpSummary(party, newLevel) {
  if (![4, 5].includes(newLevel)) throw new RangeError('只支援升至 Lv.4 或 Lv.5。');
  const summaries = new Set();
  if (newLevel === 4) {
    summaries.add('自選屬性值提升（+2 / +1+1）或核心專長、最大 HP 成長、法術池與法術位擴充');
    party.forEach(member => {
      if (getClassId(member) === 'druid') {
        summaries.add('德魯伊荒野形態解鎖 CR 1/2 野獸');
      }
    });
  } else {
    summaries.add('熟練加值 +3、最大 HP 成長');
    party.forEach(member => {
      const classId = getClassId(member);
      if (EXTRA_ATTACK_IDS.has(classId)) summaries.add('近戰／武鬥職業解鎖《額外攻擊》');
      if (classId === 'barbarian') summaries.add('野蠻人解鎖《快速移動》(+2 格)');
      if (classId === 'bard') summaries.add('吟遊詩人激勵 1d8 與《法術泉源》');
      if (classId === 'cleric') summaries.add('牧師解鎖《摧毀不死生物》與 3 環法術');
      if (classId === 'monk') summaries.add('武僧武術骰 1d6 與《震懾拳》');
      if (classId === 'rogue') summaries.add('盜賊偷襲 3d6 與《直覺閃避》');
      if (classId === 'paladin' || classId === 'ranger') summaries.add('半施法者解鎖 2 環法術位');
      if (FULL_CASTER_IDS.has(classId)) summaries.add('全施法者解鎖 3 環法術位 (×2)');
      if (classId === 'warlock') summaries.add('邪術師 3 環契約法術位與第 3 項魔能祈喚');
    });
  }
  return [...summaries];
}

export function advancePartyLevelWithDecisions(party, newLevel, decisionsByHeroId = {}) {
  if (!Array.isArray(party) || !party.length) throw new TypeError('升級隊伍必須是非空陣列。');
  if (![4, 5].includes(newLevel)) throw new RangeError('只支援升至 Lv.4 或 Lv.5。');
  party.forEach(member => {
    if ((member.level || 3) >= newLevel) return;
    applyMemberLevelUpDecision(member, newLevel, decisionsByHeroId[member.id] || {});
  });
  return getLevelUpSummary(party, newLevel);
}

/* 相容舊介面呼叫（若有任何外部測試直接呼叫 advancePartyLevel） */
export function advancePartyLevel(party, newLevel, wizardSpellChoices = {}) {
  const decisions = {};
  party.forEach((member, idx) => {
    const classId = getClassId(member);
    const baseSkills = [...(member.selectedSkills || [])];
    if (newLevel === 5 && classId === 'wizard' && Array.isArray(wizardSpellChoices[idx])) {
      wizardSpellChoices[idx].forEach(id => {
        if (!baseSkills.includes(id)) baseSkills.push(id);
      });
    }
    decisions[member.id] = {
      asiMode: 'asi_plus2',
      asiStat1: { fighter: 'str', wizard: 'int', cleric: 'wis', rogue: 'dex', barbarian: 'str', warlock: 'cha', bard: 'cha', ranger: 'dex', druid: 'wis', monk: 'dex', paladin: 'str', sorcerer: 'cha' }[classId] || 'con',
      selectedSkills: baseSkills
    };
  });
  return advancePartyLevelWithDecisions(party, newLevel, decisions);
}

export function getHeroSelectableSpellsAtLevel(member, targetLevel) {
  const classId = getClassId(member);
  const options = getClassSkillOptions(classId, member.subclassId, [], [], member.selectedSkills || []);
  const maxSpellLevel = (() => {
    const slots = getSpellSlotsForLevel(member, targetLevel);
    if (!slots) return 0;
    return Math.max(0, ...Object.entries(slots).filter(([, c]) => c > 0).map(([l]) => Number(l)));
  })();

  const isArcaneTrickster = classId === 'rogue' && member.subclassId === 'arcane_trickster';
  const cantrips = options.filter(sk => isCantripSkill(sk) && !sk.isCoreFeature);
  const spells = options.filter(sk =>
    isSpellSkill(sk) &&
    !sk.isCoreFeature &&
    (sk.minLevel || 1) <= targetLevel &&
    (sk.spellLevel || 1) <= maxSpellLevel &&
    (!isArcaneTrickster || ARCANE_TRICKSTER_SCHOOLS.has(sk.school || sk.spellSchool))
  );
  const maneuvers = classId === 'fighter' && member.subclassId === 'battle_master'
    ? options.filter(sk => sk.fighterChoiceGroup === 'battleMasterManeuver')
    : [];
  const invocations = classId === 'warlock'
    ? options.filter(sk => sk.warlockChoiceGroup === 'invocation' && (sk.minLevel || 1) <= targetLevel)
    : [];

  return { maxSpellLevel, cantrips, spells, maneuvers, invocations };
}

export { getWizardThirdLevelSpellChoices };
