/** 動作經濟、攻擊、豁免、傷害與玩家技能結算。 */
import { runGoblinAI } from './ai.js';
import { campaignState } from './campaignState.js';
import { getEffectiveMaxHp, getEffectiveSpeed, hasCondition, isIncapacitated, isMovementDisabled, isProhibitedHarmfulTarget } from './conditions.js';
import { getDiceRollCount, rollDiceSet, rollDie } from './dice.js';
import { getLevelCombatBonuses, getLevelUpSkills, getLevelUpSummary } from './levelUp.js';
import { canMakeFiveFootMeleeAttack, chebyshevDist, computeReachableTiles, evaluateLineAndCover, formatMove, getAffectedTilesForAoe, getAoeShapeLabel, hasLineOfSight } from './geometry.js';
import { battleState, getCurrentUnit, getOccupyingUnitAt, getUnitAt, isPillar, prepState } from './state.js';
import { BOARD_SIZE, DIFFICULTY_PRESETS, PILLAR_PRESETS } from '../data/constants.js';
import {
  getClassSkillOptions,
  getDefaultSubclassId,
  getSubclassResourcePool,
  getSpellcastingAbility,
  getSubclass,
  getSubclassSpellSlots
} from '../data/classRules.js';
import { generateEncounterForNode } from '../data/enemies.js';
import {
  STARTING_WEAPONS,
  calculateArmorClass,
  getDefaultArmorId,
  getDefaultWeaponLoadout,
  getShieldsForClass
} from '../data/characterOptions.js';
import { CONSUMABLES, createItemInstance, getEquipmentBonuses, rollLootPool } from '../data/items.js';
import { getHeroTemplate } from './customHeroes.js';
import { playSfx } from '../ui/audio.js';
import { addCombatLog, formatStatusDuration, renderAllBattleUI, showToast, spawnFloatingText, updateD20Display } from '../ui/hudView.js';
import { promptPrecisionAttackReaction, promptReactionModal, promptShieldReaction, renderLootChoices } from '../ui/modals.js';

function getClassId(unit) {
  return unit.classId || unit.id;
}

function getExhaustionLevel(unit) {
  return unit?.exhaustion ?? unit?.exhaustionLevel ?? 0;
}

function isLightMeleeWeaponAttack(atk) {
  return Boolean(atk && atk.isWeaponAttack && atk.lightWeapon && !atk.isRangedWeapon && !atk.isRangedSpell);
}

function canUseOffhandAttack(unit) {
  return Boolean(
    unit &&
    unit.mainHandLightAttackUsedThisTurn &&
    unit.offhandAttackPending &&
    unit.hasBonusAction &&
    isLightMeleeWeaponAttack(unit.offhandAttack)
  );
}

function triggerArcaneWardOnCast(caster, spell, castLevel = null) {
  if (!caster || caster.classId !== 'wizard' || caster.subclassId !== 'abjuration') return;
  if (spell?.isCantrip) return;
  const spellLevel = castLevel ?? spell?.slotLevel ?? spell?.spellLevel ?? 0;
  if (spell?.spellSchool !== 'abjuration' || !Number.isInteger(spellLevel) || spellLevel < 1) return;
  const wardMax = Math.max(1, 2 * (caster.level || 3) + (caster.stats?.int || 0));
  if (!caster.arcaneWard?.created) {
    caster.arcaneWard = { current: wardMax, max: wardMax, created: true };
    caster.tempHp = Math.max(caster.tempHp || 0, wardMax);
    spawnFloatingText(caster.x, caster.y, `+${wardMax} 臨時 HP`, 'text-sky-300');
    addCombatLog(
      `<span class="text-sky-300 font-bold">🛡️【${caster.name}】</span>觸發「奧術守護」，獲得 <b>${wardMax}</b> 點臨時生命（2×等級＋智力；持續至長休，每次長休僅可建立一次）。`,
      'border-sky-400 bg-slate-900/75'
    );
  } else {
    caster.arcaneWard.max = wardMax;
    const prevWard = Math.max(0, Math.min(wardMax, caster.arcaneWard.current ?? 0));
    const regain = 2 * spellLevel;
    const nextWard = Math.min(wardMax, prevWard + regain);
    const actualRegain = nextWard - prevWard;
    caster.arcaneWard.current = nextWard;
    caster.tempHp = Math.max(caster.tempHp || 0, nextWard);
    if (actualRegain > 0) {
      spawnFloatingText(caster.x, caster.y, `+${actualRegain} 奧術守護`, 'text-sky-300');
    }
    addCombatLog(
      `<span class="text-sky-300 font-bold">🛡️【${caster.name}】</span>施放 ${spellLevel} 環防護法術，奧術守護恢復 <b>${actualRegain}</b> 點臨時生命（護盾 ${nextWard}/${wardMax}）。`,
      'border-sky-400 bg-slate-900/75'
    );
  }
}

function endRage(unit, reason = '狂暴結束') {
  if (!unit || !unit.statuses?.some(status => status.id === 'raging')) return false;
  unit.statuses = unit.statuses.filter(status => status.id !== 'raging');
  if (unit.frenzyExhaustionPending) {
    unit.frenzyExhaustionPending = false;
    const nextExhaustion = Math.min(6, getExhaustionLevel(unit) + 1);
    unit.exhaustion = nextExhaustion;
    unit.exhaustionLevel = nextExhaustion;
    unit.hp = Math.min(unit.hp, getEffectiveMaxHp(unit));
    addCombatLog(
      `<span class="text-amber-300 font-bold">🔥【${unit.name}】</span>狂暴結束（${reason}），因《狂亂追擊》附加 1 層力竭狀態（目前第 ${nextExhaustion} 級，屬性檢定承受劣勢，直至長休消除）。`,
      'border-amber-500 bg-amber-950/35'
    );
    if (nextExhaustion >= 6) {
      unit.hp = 0;
      unit.isDead = true;
      addCombatLog(`<span class="text-rose-500 font-black">⚰️【${unit.name}】</span>力竭達到第 6 級，死亡！`, 'border-rose-600 bg-rose-950/50');
    }
  } else {
    addCombatLog(
      `<span class="text-amber-300 font-bold">🔥【${unit.name}】</span>狂暴結束（${reason}）。`,
      'border-amber-400 bg-slate-900/75'
    );
  }
  return true;
}

function applyProneCondition(unit) {
  if (!unit || (unit.faction === 'player' && unit.hp <= 0) ||
    (unit.statuses || []).some(status => ['prone', 'grease_prone'].includes(status.id))) return;
  unit.statuses.push({
    id: 'prone',
    name: '倒地',
    duration: 99,
    prone: true,
    attackDisadvantage: true
  });
}

function hasVisibleFrightener(unit) {
  if (!hasCondition(unit, 'frightened')) return false;
  return (unit.statuses || []).some(status => {
    if (!status.frightened && !['frightened', 'fear'].includes(status.id)) return false;
    const source = battleState.units.find(candidate => candidate.uid === status.sourceUid);
    return source && !source.isDead && source.hp > 0 &&
      hasLineOfSight(unit.x, unit.y, source.x, source.y);
  });
}

function rollAbilityCheckD20(unit, label) {
  const first = rollD20ForUnit(unit, label);
  const hasDisadvantage = getExhaustionLevel(unit) >= 1 ||
    hasCondition(unit, 'poisoned') ||
    hasVisibleFrightener(unit) ||
    (unit.statuses || []).some(status => status.abilityCheckDisadvantage);
  return hasDisadvantage ? Math.min(first, rollD20ForUnit(unit, label)) : first;
}

function getAvailableManeuverReaction(unit, skillId) {
  const skill = unit?.skills?.find(candidate => candidate.id === skillId);
  const cost = skill?.diceCost || 1;
  return skill && unit.hasReaction && !isIncapacitated(unit) && unit.resourcePool?.current >= cost ? skill : null;
}

function spendManeuverReaction(unit, skill) {
  unit.hasReaction = false;
  unit.resourcePool.current = Math.max(0, unit.resourcePool.current - (skill.diceCost || 1));
}

function spendManeuverDie(unit, skill) {
  const cost = skill.diceCost || 1;
  if (!unit.resourcePool || unit.resourcePool.current < cost) return false;
  unit.resourcePool.current -= cost;
  return true;
}

function getAvailableShieldSpellSlot(unit, skill) {
  const minLevel = skill.spellLevel || 1;
  const availableLevels = Object.entries(unit?.spellSlots || {})
    .filter(([level, count]) => Number(level) >= minLevel && count > 0)
    .map(([level]) => Number(level));
  if (!availableLevels.length) return null;
  return getClassId(unit) === 'warlock'
    ? Math.max(...availableLevels)
    : Math.min(...availableLevels);
}

function getShieldReactionAvailability(unit) {
  if (!unit || unit.faction !== 'player' || !unit.hasReaction || isIncapacitated(unit)) return null;
  if (unit.statuses?.some(status => status.id === 'shield' || status.id === 'shield_spell')) return null;
  const skill = unit.skills?.find(candidate => candidate.id === 'w_shield');
  if (!skill) return null;
  if (unit.bonusActionSpellCastThisTurn && getCurrentUnit()?.uid === unit.uid) return null;
  const slotLevel = getAvailableShieldSpellSlot(unit, skill);
  if (!slotLevel || !unit.spellSlots || (unit.spellSlots[slotLevel] || 0) <= 0) return null;
  return { skill, slotLevel };
}

function applyShieldReactionCast(unit, skill, slotLevel) {
  unit.hasReaction = false;
  unit.spellSlots[slotLevel] = Math.max(0, (unit.spellSlots[slotLevel] || 0) - 1);
  unit.statuses = unit.statuses.filter(status => status.id !== 'shield' && status.id !== 'shield_spell');
  unit.statuses.push({ id: 'shield', name: '護盾術 (AC+5)', duration: 1, acBonus: 5, sourceUid: unit.uid });
  triggerArcaneWardOnCast(unit, skill, slotLevel);
  addCombatLog(
    `<span class="text-sky-300 font-bold">🛡️【${unit.name}】</span>消耗反應與 ${slotLevel} 環法術位施放《護盾術》，AC +5 至下回合開始。`,
    'border-sky-400 bg-slate-900/75'
  );
}

function triggerShieldReaction(unit, trigger) {
  const avail = getShieldReactionAvailability(unit);
  if (!avail) return false;
  const { skill, slotLevel } = avail;
  if (!window.confirm(`《護盾術》：${trigger}，消耗反應與 ${slotLevel} 環法術位，AC +5 並抵消魔法飛彈？`)) {
    return false;
  }
  applyShieldReactionCast(unit, skill, slotLevel);
  return true;
}

function getManeuveringAllies(unit) {
  return battleState.units.filter(ally =>
    ally.faction === unit.faction && ally.uid !== unit.uid &&
    !ally.isDead && ally.hp > 0 && ally.hasReaction &&
    !isIncapacitated(ally) &&
    computeReachableTiles(ally, Math.floor(ally.move / 2)).length > 0
  );
}

function getSweepingAttackTargets(unit, primaryX, primaryY, reach) {
  return battleState.units
    .filter(target =>
      target.faction !== unit.faction && target.hp > 0 && !target.isDead &&
      !isProhibitedHarmfulTarget(unit, target) &&
      chebyshevDist(primaryX, primaryY, target.x, target.y) <= 1 &&
      chebyshevDist(unit.x, unit.y, target.x, target.y) <= reach
    )
    .map(target => ({ x: target.x, y: target.y }));
}

function rollD20ForUnit(unit, label = '檢定') {
  const result = rollDie(20);
  if (result !== 1 || !unit?.halflingLuck) return result;
  const reroll = rollDie(20);
  addCombatLog(
    `<span class="text-amber-300 font-bold">🍀【${unit.name}】</span>觸發半身人幸運重骰（${label}：自然 1 → ${reroll}）。`,
    'border-amber-400 bg-amber-950/25'
  );
  return reroll;
}

function adjustSavingStatus(status, bonus) {
  if (!status || !bonus || !Number.isFinite(status.saveDc)) return status;
  return { ...status, saveDc: status.saveDc + bonus };
}

function replaceSavingStatusDc(status, saveDc) {
  if (!status || !Number.isFinite(status.saveDc)) return status;
  return { ...status, saveDc };
}

function setSpellSaveDc(skill, saveDc) {
  return {
    ...skill,
    saveDc: Number.isFinite(skill.saveDc) ? saveDc : skill.saveDc,
    applyStatus: replaceSavingStatusDc(skill.applyStatus, saveDc),
    applyStatusOnHit: replaceSavingStatusDc(skill.applyStatusOnHit, saveDc),
    applyStatusOnFail: replaceSavingStatusDc(skill.applyStatusOnFail, saveDc)
  };
}

function scaleSkillForLevel(skill, levelBonuses) {
  const isSpell = Boolean(skill.isSpell || skill.spellLevel || skill.isRangedSpell);
  const dcBonus = skill.usesSpellSaveDc
    ? 0
    : isSpell
      ? levelBonuses.spellSaveDcBonus
      : levelBonuses.proficiencyBonus - 2;
  return {
    ...skill,
    atkMod: Number.isFinite(skill.atkMod)
      ? skill.atkMod + (isSpell ? levelBonuses.spellAttackBonus : levelBonuses.weaponAttackBonus)
      : skill.atkMod,
    saveDc: Number.isFinite(skill.saveDc) ? skill.saveDc + dcBonus : skill.saveDc,
    applyStatus: adjustSavingStatus(skill.applyStatus, dcBonus),
    applyStatusOnHit: adjustSavingStatus(skill.applyStatusOnHit, dcBonus),
    applyStatusOnFail: adjustSavingStatus(skill.applyStatusOnFail, dcBonus)
  };
}

function addEquipmentSpellBonus(skill, bonuses) {
  const isSpell = Boolean(skill.isSpell || skill.spellLevel || skill.isRangedSpell);
  if (!isSpell || !bonuses.spellDcBonus) return skill;
  return {
    ...skill,
    saveDc: Number.isFinite(skill.saveDc) ? skill.saveDc + bonuses.spellDcBonus : skill.saveDc,
    applyStatus: adjustSavingStatus(skill.applyStatus, bonuses.spellDcBonus),
    applyStatusOnHit: adjustSavingStatus(skill.applyStatusOnHit, bonuses.spellDcBonus),
    applyStatusOnFail: adjustSavingStatus(skill.applyStatusOnFail, bonuses.spellDcBonus)
  };
}

function addCharacterSkillBonuses(skill, hero) {
  const isSpell = !skill.isRacial && Boolean(
    skill.isSpell || skill.spellLevel || skill.isRangedSpell ||
    (hero.spellcastingStat && Number.isFinite(skill.saveDc))
  );
  const spellDcBonus = isSpell ? hero.spellDcBonus || 0 : 0;
  const healingBonus = Number.isFinite(skill.healMod) ? hero.healBonus || 0 : 0;
  let healMod = skill.healMod;
  if (hero.classId === 'cleric' && ['heal', 'mass_heal'].includes(skill.type)) {
    const lifeDomainBonus = hero.subclassId === 'life'
      ? 2 + (skill.spellLevel || (skill.type === 'mass_heal' ? 3 : 0))
      : 0;
    healMod = (hero.stats?.wis || 0) + lifeDomainBonus;
  }
  return {
    ...skill,
    saveDc: Number.isFinite(skill.saveDc) ? skill.saveDc + spellDcBonus : skill.saveDc,
    applyStatus: adjustSavingStatus(skill.applyStatus, spellDcBonus),
    applyStatusOnHit: adjustSavingStatus(skill.applyStatusOnHit, spellDcBonus),
    applyStatusOnFail: adjustSavingStatus(skill.applyStatusOnFail, spellDcBonus),
    healMod: Number.isFinite(skill.healMod) ? healMod + healingBonus : skill.healMod
  };
}

function applyFighterStyle(skill, style) {
  if (!style || !skill) return skill;
  const isSpell = Boolean(skill.isSpell || skill.spellLevel || skill.isRangedSpell);
  const isWeaponAttack = Boolean(skill.isWeaponAttack || (!isSpell && skill.type === 'attack'));
  const isRangedWeapon = isWeaponAttack &&
    Boolean(skill.isRangedWeapon || (!skill.reachWeapon && (skill.range || 1) > 1));
  if (style === 'archery' && isRangedWeapon) {
    return { ...skill, atkMod: (skill.atkMod || 0) + 2 };
  }
  if (style === 'dueling' && isWeaponAttack && skill.duelingEligible) {
    return { ...skill, dmgMod: (skill.dmgMod || 0) + 2 };
  }
  if (style === 'great_weapon' && isWeaponAttack && skill.twoHanded && !isRangedWeapon) {
    return { ...skill, greatWeaponFighting: true };
  }
  if (style === 'two_weapon' && skill.weaponHand === 'off' && isWeaponAttack) {
    return { ...skill, dmgMod: skill.abilityModifier || 0 };
  }
  return skill;
}

function createWeaponAttack(
  weapon, classId, stats, proficiencyBonus, hand, offhandWeapon, offhandOccupied, style
) {
  const attackModifier = weapon.ranged
    ? stats.dex || 0
    : weapon.finesse
      ? Math.max(stats.str || 0, stats.dex || 0)
      : stats.str || 0;
  const twoHanded = weapon.handedness === 'two' ||
    (weapon.handedness === 'versatile' && hand === 'main' && !offhandOccupied);
  const diceSides = twoHanded && weapon.versatileDiceSides
    ? weapon.versatileDiceSides
    : weapon.diceSides;
  const sneakEligible = classId === 'rogue' && (weapon.finesse || weapon.ranged);
  const spec = {
    id: `${weapon.id}_${hand}_attack`,
    name: `${weapon.name}攻擊`,
    type: sneakEligible ? 'sneak_attack' : 'attack',
    range: weapon.range || 1,
    atkMod: attackModifier + proficiencyBonus,
    diceCount: weapon.diceCount,
    diceSides,
    dmgMod: hand === 'main' ? attackModifier : Math.min(0, attackModifier),
    abilityModifier: attackModifier,
    dmgType: weapon.damageType,
    isWeaponAttack: true,
    isRangedWeapon: Boolean(weapon.ranged),
    reachWeapon: Boolean(weapon.reach),
    finesse: Boolean(weapon.finesse),
    lightWeapon: Boolean(weapon.light),
    heavyWeapon: Boolean(weapon.heavy),
    twoHanded,
    weaponHand: hand,
    duelingEligible: hand === 'main' && !weapon.ranged && !twoHanded && !offhandWeapon,
    proficiencyBonus,
    strengthModifier: stats.str || 0
  };
  return applyFighterStyle(spec, style);
}

function createManeuverAttack(skill, basicAttack) {
  if (!skill.isBattleMasterManeuver || !['attack', 'attack_save'].includes(skill.type) || !basicAttack) return skill;
  return {
    ...skill,
    atkMod: basicAttack.atkMod,
    diceCount: basicAttack.diceCount,
    diceSides: basicAttack.diceSides,
    dmgMod: basicAttack.dmgMod,
    dmgType: basicAttack.dmgType,
    range: (basicAttack.range || 1) + (skill.maneuverRangeBonus || 0),
    isWeaponAttack: true,
    isRangedWeapon: basicAttack.isRangedWeapon,
    reachWeapon: basicAttack.reachWeapon,
    heavyWeapon: basicAttack.heavyWeapon,
    twoHanded: basicAttack.twoHanded,
    duelingEligible: basicAttack.duelingEligible,
    extraDice: skill.maneuverAttackBonusDie || skill.maneuverSweep
      ? null
      : { count: 1, sides: 8 },
    superiorityDieSides: 8,
    saveDc: skill.saveStat
      ? 8 + (basicAttack.proficiencyBonus || 2) + (basicAttack.strengthModifier || 0)
      : skill.saveDc,
    applyStatus: skill.applyStatus
  };
}

function rollDamageDice(count, sides, rerollLow = false) {
  const rolled = rollDiceSet(count, sides);
  if (!rerollLow || !rolled.rolls.some(value => value <= 2)) return rolled;
  const rolls = rolled.rolls.map(value => value <= 2 ? rollDie(sides) : value);
  return { rolls, total: rolls.reduce((sum, value) => sum + value, 0) };
}

function getEnemySpawnCells() {
  const cells = [];
  for (let x = 10; x < BOARD_SIZE; x++) {
    for (let y = 0; y < BOARD_SIZE; y++) cells.push({ x, y });
  }
  return cells;
}

function placeEnemiesWithoutOverlap(enemies, heroSpawns, pillars) {
  const occupied = new Set(
    [...heroSpawns, ...pillars].map(point => `${point.x},${point.y}`)
  );
  const availableCells = getEnemySpawnCells();
  return enemies.map(enemy => {
    const originalKey = `${enemy.x},${enemy.y}`;
    const spawn = !occupied.has(originalKey)
      ? { x: enemy.x, y: enemy.y }
      : availableCells.find(point => !occupied.has(`${point.x},${point.y}`));
    if (!spawn) throw new Error('棋盤沒有可用的敵軍出生格。');
    occupied.add(`${spawn.x},${spawn.y}`);
    return { ...enemy, ...spawn };
  });
}

function getSpellSlotLevel(unit, skill) {
  const requestedLevel = skill.slotLevel || skill.spellLevel;
  if (!requestedLevel) return null;
  if (getClassId(unit) !== 'warlock') return requestedLevel;
  return Math.max(
    requestedLevel,
    ...Object.entries(unit.spellSlots || {})
      .filter(([, count]) => count > 0)
      .map(([level]) => Number(level))
  );
}

function applyWarlockUpcast(unit, skill) {
  if (getClassId(unit) !== 'warlock' || !skill.spellLevel) return skill;
  const slotLevel = getSpellSlotLevel(unit, skill);
  const upcastLevels = Math.max(0, slotLevel - skill.spellLevel);
  if (upcastLevels === 0) return skill;
  if (skill.id === 'wl_scorching') {
    return { ...skill, rays: (skill.rays || 3) + upcastLevels };
  }
  if (skill.id === 'wl_shatter') {
    return { ...skill, diceCount: skill.diceCount + upcastLevels };
  }
  if (skill.id === 'wl_agathys') {
    return {
      ...skill,
      applyStatus: {
        ...skill.applyStatus,
        tempHp: (skill.applyStatus.tempHp || 0) + upcastLevels * 5,
        thornsDmg: (skill.applyStatus.thornsDmg || 0) + upcastLevels * 5
      }
    };
  }
  return skill;
}

export function beginActionUndoCapture() {
  const diceRollCount = getDiceRollCount();
  if (battleState.lastUndoDiceRollCount !== diceRollCount) {
    battleState.undoHistory = [];
  }
  battleState.lastUndoDiceRollCount = diceRollCount;
  const log = document.getElementById('combat-log-list');
  battleState.undoHistory.push({
    diceRollCount,
    units: structuredClone(battleState.units),
    pillars: structuredClone(battleState.pillars),
    activeZones: structuredClone(battleState.activeZones),
    active: battleState.active,
    round: battleState.round,
    turnIndex: battleState.turnIndex,
    selectedActionMode: battleState.selectedActionMode,
    reachableTiles: structuredClone(battleState.reachableTiles),
    validTargetTiles: structuredClone(battleState.validTargetTiles),
    multiSelectState: structuredClone(battleState.multiSelectState),
    hoverTile: structuredClone(battleState.hoverTile),
    moveAnchorPos: structuredClone(battleState.moveAnchorPos),
    moveAnchorMove: battleState.moveAnchorMove,
    pendingReward: structuredClone(campaignState.pendingReward),
    boardHintHtml: document.getElementById('board-hint')?.innerHTML || '',
    combatLogCount: log?.children.length || 0
  });
  return diceRollCount;
}

export function finishActionUndoCapture(startDiceRollCount) {
  const diceRollCount = getDiceRollCount();
  if (diceRollCount !== startDiceRollCount || !battleState.active) {
    battleState.undoHistory = [];
  }
  battleState.lastUndoDiceRollCount = diceRollCount;
}

export function hasUndoableAction() {
  return battleState.undoHistory.at(-1)?.diceRollCount === getDiceRollCount();
}

export function advanceTurnIndex() {
  battleState.undoHistory = [];
  const endingUnit = getCurrentUnit();
  if (endingUnit) {
    endingUnit.statuses = endingUnit.statuses.filter(status => status.id !== 'evasive_footwork');
  }
  if (endingUnit && endingUnit.hp > 0 && !endingUnit.isDead) resolveRepeatSaves(endingUnit);
  const rageStatus = endingUnit?.statuses.find(status => status.id === 'raging');
  if (rageStatus && !endingUnit.attackedOrDamagedThisTurn) {
    endRage(endingUnit, '本回合既未攻擊敵人也未受傷，提前結束');
  }
  if (endingUnit) {
    endingUnit.attackedOrDamagedThisTurn = false;
  }
  if (checkBattleOutcome()) return;
  battleState.turnIndex++;
  if (battleState.turnIndex >= battleState.units.length) {
    battleState.turnIndex = 0;
    battleState.round++;
    document.getElementById('round-number').textContent = battleState.round;
  }
  startUnitTurn();
}

export function endCurrentUnitTurn() {
  if (!battleState.active || battleState.isAnimating) return;
  const curr = getCurrentUnit();
  if (!curr || curr.faction !== 'player') return;
  curr.extraAttackPending = 0;
  playSfx('click');
  battleState.reachableTiles = [];
  battleState.validTargetTiles = [];
  battleState.multiSelectState = null;
  advanceTurnIndex();
}

export function cancelCurrentConcentration() {
  const unit = getCurrentUnit();
  if (!battleState.active || !unit || unit.faction !== 'player' || !unit.concentratingOn) return false;
  const spellName = unit.concentratingOn.name;
  endConcentration(unit);
  addCombatLog(
    `<span class="text-cyan-300 font-bold">⚡【${unit.name}】</span>主動結束《${spellName}》的專注。`,
    'border-cyan-400 bg-slate-900/75'
  );
  renderAllBattleUI();
  return true;
}

export function skipExtraAttack() {
  const unit = getCurrentUnit();
  if (!battleState.active || !unit || unit.faction !== 'player' || !unit.extraAttackPending) return;
  unit.extraAttackPending = 0;
  battleState.validTargetTiles = [];
  showToast('已略過額外攻擊。');
  if (unit.remainingMove >= 1 && !unit.statuses.some(status => status.rooted)) {
    selectActionMode('move', true);
  } else {
    finishPlayerStep(unit);
  }
}

export function checkBattleOutcome() {
  if (!battleState.active) return false;
  const aliveEnemies = battleState.units.filter(u => u.faction === 'enemy' && u.hp > 0);
  const activeHeroes = battleState.units.filter(u =>
    u.faction === 'player' && !u.isDead && (u.hp > 0 || !u.isStabilized)
  );

  if (aliveEnemies.length === 0) {
    battleState.units.forEach(u => endRage(u, '戰鬥結束'));
    battleState.active = false;
    playSfx('heal');
    document.getElementById('result-icon').innerHTML = '<i class="fa-solid fa-trophy"></i>';
    document.getElementById('result-loot-choices').classList.add('hidden');
    document.getElementById('result-loot-choices').innerHTML = '';
    document.getElementById('result-legacy-choices').classList.add('hidden');
    document.getElementById('result-legacy-choices').innerHTML = '';
    document.getElementById('result-primary-button').classList.remove('hidden');
    document.getElementById('result-secondary-button').classList.remove('hidden');
    const node = campaignState.mapLayers.flat().find(candidate => candidate.id === campaignState.currentNodeId);
    if (campaignState.isCampaignMode && node) {
      const gold = node.type === 'boss' ? 150 : node.type === 'elite' ? 80 : 40;
      const lootOptions = ['elite', 'boss'].includes(node.type)
        ? rollLootPool(campaignState.act, node.type === 'boss' ? 'legendary' : 'rare', 3)
          .map(item => createItemInstance(item, 'chest'))
        : [];
      campaignState.pendingReward = { nodeId: node.id, gold, lootOptions };
      const primary = document.getElementById('result-primary-button');
      if (node.type === 'boss' && campaignState.act < 3) {
        const nextLevel = campaignState.level + 1;
        const abilities = getLevelUpSummary(campaignState.party, nextLevel);
        document.getElementById('result-title').textContent = `第 ${campaignState.act} 幕通關！`;
        document.getElementById('result-desc').textContent =
          `獲得 ${gold} G。領取獎勵後，全隊升至 Lv.${nextLevel} 並完成長休。解鎖能力：${abilities.join('；')}。`;
        primary.textContent = `升級並進入第 ${campaignState.act + 1} 幕`;
      } else if (node.type === 'boss') {
        document.getElementById('result-title').textContent = '榮耀大通關！';
        document.getElementById('result-desc').textContent =
          `征服暗影地牢三幕試煉，獲得 ${gold} G。領取獎勵後完成遠征。`;
        primary.textContent = '領取獎勵並完成戰役';
      } else {
        document.getElementById('result-title').textContent = '戰鬥勝利！';
        document.getElementById('result-desc').textContent = `你的冒險小隊成功擊潰敵軍，獲得 ${gold} G。領取獎勵後可返回路線圖。`;
        primary.textContent = '領取獎勵並返回路線圖';
      }
      primary.setAttribute('onclick', 'claimCampaignReward()');
      document.getElementById('result-secondary-button').classList.add('hidden');
      if (lootOptions.length) {
        primary.classList.add('hidden');
        const finalVaultText = node.type === 'boss' && campaignState.act === 3
          ? ' 選取寶箱物品後，還可從本局所有裝備中保存最多 2 件至公會傳承寶庫。'
          : '';
        document.getElementById('result-desc').textContent +=
          ` 金幣獎勵 ${gold} G；請從三件戰利品中選擇一件。${finalVaultText}`;
        renderLootChoices(lootOptions, uid => {
          if (typeof window.claimCampaignLoot !== 'function') {
            throw new Error('戰利品領取介面尚未初始化。');
          }
          window.claimCampaignLoot(uid);
        });
      }
    } else {
      document.getElementById('result-title').textContent = '試煉勝利！';
      document.getElementById('result-desc').textContent = '你的冒險小隊成功擊潰了地牢中的敵軍，凱旋而歸！';
    }
    document.getElementById('result-modal').classList.remove('hidden');
    return true;
  }

  if (activeHeroes.length === 0) {
    battleState.units.forEach(u => endRage(u, '戰鬥結束'));
    battleState.active = false;
    playSfx('hit');
    document.getElementById('result-icon').innerHTML = '<i class="fa-solid fa-skull-crossbones text-rose-400"></i>';
    document.getElementById('result-title').textContent = '全軍覆沒';
    if (campaignState.isCampaignMode && campaignState.currentNodeId) {
      document.getElementById('result-desc').textContent = '冒險小隊全員倒下；保存目前隊伍狀態後可返回路線圖重新挑戰。';
      const primary = document.getElementById('result-primary-button');
      primary.textContent = '保存隊伍並返回路線圖';
      primary.setAttribute('onclick', 'returnToCampaignMap()');
      document.getElementById('result-secondary-button').classList.remove('hidden');
    } else {
      document.getElementById('result-desc').textContent = '冒險小隊倒在了暗影地牢深處，調整戰術或陣容後再試一次吧！';
    }
    document.getElementById('result-modal').classList.remove('hidden');
    return true;
  }

  return false;
}

function resolveRepeatSaves(unit) {
  if (unit.hp <= 0 || unit.isDead) return;
  unit.statuses.filter(status => status.repeatSave).forEach(status => {
    const firstDie = rollD20ForUnit(unit, '重複豁免');
    const die = (unit.exhaustion || 0) >= 3
      ? Math.min(firstDie, rollD20ForUnit(unit, '重複豁免'))
      : firstDie;
    const statMod = unit.stats?.[status.repeatSave] || 0;
    const blessVal = unit.statuses.some(current => current.blessDice) ? rollDie(4) : 0;
    const total = die + statMod + blessVal;
    if (total >= status.saveDc) {
      unit.statuses = unit.statuses.filter(current => current !== status);
      if (status.prone) applyProneCondition(unit);
      const caster = battleState.units.find(candidate => candidate.uid === status.sourceUid);
      if (caster) endConcentration(caster);
      addCombatLog(
        `<span class="text-emerald-300 font-bold">✨【${unit.name}】</span>回合結束時 ${status.repeatSave.toUpperCase()} 豁免 ${total} 成功，終止《${status.name}》。`,
        'border-emerald-400 bg-slate-900/75'
      );
    } else {
      addCombatLog(
        `<span class="text-purple-300 font-bold">✨【${unit.name}】</span>回合結束時 ${status.repeatSave.toUpperCase()} 豁免 ${total} 失敗，仍受《${status.name}》影響。`,
        'border-purple-400 bg-slate-900/75'
      );
    }
  });
}

/* 持續地形領域觸發判定（單位踏入或於領域內開始回合時） */
export function triggerZoneEffectsOnUnit(unit, triggerLabel = '處於領域中') {
  if (!unit || unit.isDead || unit.hp <= 0 || !battleState.activeZones.length) return;
  const zonesHere = battleState.activeZones.filter(z => z.tiles.some(pt => pt.x === unit.x && pt.y === unit.y));
  for (const z of zonesHere) {
    if (z.type === 'darkness' || z.type === 'fog_cloud') {
      const alreadyBlinded = unit.statuses.some(status =>
        status.id === z.type && status.sourceUid === z.casterUid
      );
      if (!alreadyBlinded) {
        unit.statuses.push({
          id: z.type,
          name: z.name,
          duration: 1,
          blinded: true,
          sourceUid: z.casterUid
        });
      }
      continue;
    }
    if (['cloud_daggers', 'flaming_sphere'].includes(z.type)) {
      if (z.triggeredThisRound?.[unit.uid] === battleState.round) continue;
      z.triggeredThisRound ||= {};
      z.triggeredThisRound[unit.uid] = battleState.round;
      const caster = battleState.units.find(candidate => candidate.uid === z.casterUid) ||
        { uid: z.casterUid, name: z.casterName, faction: unit.faction === 'player' ? 'enemy' : 'player' };
      if (z.type === 'cloud_daggers') {
        const damage = rollDiceSet(z.diceCount || 4, z.diceSides || 4).total;
        applyDamageToUnit(caster, unit, damage, z.dmgType || '揮砍', false, `《${z.name}》`, {
          spellLevel: z.spellLevel || 0,
          spellSchool: z.spellSchool || null
        });
        addCombatLog(
          `<span class="text-purple-300 font-bold">🗡️【${unit.name}】</span>${triggerLabel}受到《${z.name}》造成 ${damage} 點傷害。`,
          'border-purple-400 bg-slate-900/75'
        );
      } else {
        applySavingEffectOnTarget(caster, unit, {
          name: z.name,
          saveStat: z.saveStat || 'dex',
          saveDc: z.saveDc || 13,
          diceCount: z.diceCount || 2,
          diceSides: z.diceSides || 6,
          dmgType: z.dmgType || '火焰',
          halfOnSave: true,
          spellLevel: z.spellLevel || 0,
          spellSchool: z.spellSchool || null
        });
      }
      continue;
    }
    if (z.type === 'moonbeam') {
      if (z.triggeredThisRound?.[unit.uid] === battleState.round) continue;
      z.triggeredThisRound ||= {};
      z.triggeredThisRound[unit.uid] = battleState.round;
      const caster = battleState.units.find(candidate => candidate.uid === z.casterUid) ||
        { uid: z.casterUid, name: z.casterName, faction: unit.faction === 'player' ? 'enemy' : 'player' };
      const die = rollD20ForUnit(unit, '月華之光豁免');
      const conMod = unit.stats?.con || 0;
      const blessVal = unit.statuses.some(status => status.blessDice) ? rollDie(4) : 0;
      const total = die + conMod + blessVal;
      const saved = total >= z.saveDc;
      const dmgRoll = rollDiceSet(2, 10);
      const dmg = saved ? Math.floor(dmgRoll.total / 2) : dmgRoll.total;
      applyDamageToUnit(caster, unit, dmg, '光耀', false, '《月華之光領域》', {
        spellLevel: z.spellLevel || 0,
        spellSchool: z.spellSchool || null
      });
      addCombatLog(
        `<span class="text-sky-200 font-bold">🌙【${unit.name}】</span>${triggerLabel}觸發《月華之光》（剩 ${z.duration} 輪），體質豁免 <b>${total}</b> vs DC ${z.saveDc}（${saved ? '成功減半' : '失敗'}），受到 <b>${dmg}</b> 點光耀傷害！`,
        'border-sky-300 bg-slate-900/80'
      );
    }
  }
}

export function startUnitTurn() {
  if (!battleState.active) return;
  const unit = getCurrentUnit();
  if (!unit) return;

  if (unit.isDead || (unit.faction === 'enemy' && unit.hp <= 0)) {
    advanceTurnIndex();
    return;
  }

  battleState.isAnimating = false;
  unit.remainingMove = unit.move;
  unit.hasAction = true;
  unit.hasBonusAction = true;
  unit.mainHandLightAttackUsedThisTurn = false;
  unit.offhandAttackPending = false;
  unit.hasReaction = true;
  unit.isDisengaged = false;
  unit.leveledSpellCastThisTurn = false;
  unit.bonusActionSpellCastThisTurn = false;
  unit.attackActionUsedThisTurn = false;
  unit.sneakAttackUsedThisTurn = false;
  unit.colossusUsedThisTurn = false;
  unit.grimHarvestUsedThisTurn = false;
  unit.hasTakenTurnThisCombat = true;
  battleState.multiSelectState = null;

  const expiringProne = unit.statuses.some(status =>
    status.prone && !['prone', 'grease_prone'].includes(status.id) &&
    typeof status.duration === 'number' && status.duration <= 1
  );
  const expiringRage = unit.statuses.some(status =>
    status.id === 'raging' && typeof status.duration === 'number' && status.duration <= 1
  );
  unit.statuses.forEach(status => {
    if (typeof status.duration === 'number' && !['prone', 'grease_prone'].includes(status.id)) {
      status.duration -= 1;
    }
  });
  if (expiringRage) endRage(unit, '狂暴持續時間結束');
  unit.statuses = unit.statuses.filter(s => typeof s.duration !== 'number' || s.duration > 0);
  if (expiringProne) applyProneCondition(unit);
  unit.remainingMove = getEffectiveSpeed(unit);
  if (isIncapacitated(unit)) {
    unit.hasAction = false;
    unit.hasBonusAction = false;
  }
  if (isIncapacitated(unit) || unit.statuses.some(status => status.noReactions)) {
    unit.hasReaction = false;
  }

  for (const status of unit.statuses.filter(current => current.periodicDamage)) {
    const source = battleState.units.find(candidate => candidate.uid === status.sourceUid) || { name: status.name };
    const roll = rollDiceSet(status.periodicDamage.count, status.periodicDamage.sides);
    applyDamageToUnit(source, unit, roll.total, status.periodicDamage.type, false, status.name);
    addCombatLog(
      `<span class="text-emerald-300 font-bold">🌿【${unit.name}】</span>因《${status.name}》在回合開始時受到 <b>${roll.total}</b> 點${status.periodicDamage.type}傷害。`,
      'border-emerald-400 bg-slate-900/75'
    );
    if (unit.hp <= 0 || unit.isDead) break;
  }
  if (unit.isDead || (unit.faction === 'enemy' && unit.hp <= 0)) {
    if (checkBattleOutcome()) return;
    advanceTurnIndex();
    return;
  }

  battleState.activeZones.forEach(z => {
    if (z.casterUid === unit.uid) z.duration -= 1;
  });
  const expiredZones = battleState.activeZones.filter(z => z.duration <= 0);
  if (expiredZones.length > 0) {
    expiredZones.forEach(z => {
      addCombatLog(`<span class="text-slate-400">⏳【${z.casterName}】施放的持續領域《${z.name}》持續時間結束已消散。</span>`, 'border-slate-700 bg-slate-900/60');
    });
    battleState.activeZones = battleState.activeZones.filter(z => z.duration > 0);
  }

  if (unit.hp > 0 && !unit.isDead) {
    triggerZoneEffectsOnUnit(unit, '在領域內開始回合');
    if (checkBattleOutcome()) return;
  }

  if (unit.faction === 'player' && unit.hp <= 0) {
    if (unit.isStabilized) {
      addCombatLog(`<span class="text-sky-300 font-bold">🩺【${unit.name}】</span>傷勢穩定，維持昏迷狀態。`, 'border-sky-500/60 bg-slate-900/70');
      if (checkBattleOutcome()) return;
      renderAllBattleUI();
      setTimeout(() => { if (battleState.active && getCurrentUnit()?.uid === unit.uid) advanceTurnIndex(); }, 500);
      return;
    }

    const firstDeathDie = rollD20ForUnit(unit, '死亡豁免');
    const dsDie = (unit.exhaustion || 0) >= 3
      ? Math.min(firstDeathDie, rollD20ForUnit(unit, '死亡豁免'))
      : firstDeathDie;
    const total = dsDie;

    if (dsDie === 20) {
      unit.hp = 1;
      applyProneCondition(unit);
      unit.deathSaves = { success: 0, failure: 0 };
      unit.isStabilized = false;
      playSfx('heal');
      updateD20Display(dsDie, `${unit.name} · 死亡豁免`, `1d20(20) 自然大成功！`, `奇蹟甦醒，恢復 1 HP！`, true, false);
      spawnFloatingText(unit.x, unit.y, '奇蹟甦醒 +1 HP！', 'text-emerald-300');
      addCombatLog(`<span class="text-emerald-300 font-black">🌟 死亡豁免大成功！【${unit.name}】擲出自然 20，奇蹟恢復 1 HP 並可立即行動！</span>`, 'border-emerald-400 bg-emerald-950/30');
      battleState.moveAnchorPos = { x: unit.x, y: unit.y };
      battleState.moveAnchorMove = unit.remainingMove;
      selectActionMode('move');
      return;
    } else if (dsDie === 1) {
      unit.deathSaves.failure += 2;
      playSfx('hit');
      updateD20Display(dsDie, `${unit.name} · 死亡豁免`, `1d20(1) 自然大失敗！`, `累積 2 次死亡豁免失敗 (${unit.deathSaves.failure}/3)`, false, true);
      addCombatLog(`<span class="text-rose-400 font-bold">💀 死亡豁免大失敗！【${unit.name}】擲出 1，累積 2 次失敗（${unit.deathSaves.failure}/3）！</span>`, 'border-rose-500 bg-rose-950/35');
    } else if (total >= 10) {
      unit.deathSaves.success += 1;
      playSfx('click');
      updateD20Display(dsDie, `${unit.name} · 死亡豁免`, `1d20(${dsDie}) = ${total} (≥10)`, `死亡豁免成功 (${unit.deathSaves.success}/3)`, true, false);
      addCombatLog(`<span class="text-sky-300 font-bold">🎲【${unit.name}】死亡豁免成功（${total}），進度：${unit.deathSaves.success}/3 成功。</span>`, 'border-sky-500 bg-slate-900/75');
    } else {
      unit.deathSaves.failure += 1;
      playSfx('hit');
      updateD20Display(dsDie, `${unit.name} · 死亡豁免`, `1d20(${dsDie}) = ${total} (<10)`, `死亡豁免失敗 (${unit.deathSaves.failure}/3)`, false, true);
      addCombatLog(`<span class="text-rose-400 font-bold">🎲【${unit.name}】死亡豁免失敗（${total}），進度：${unit.deathSaves.failure}/3 失敗。</span>`, 'border-rose-500 bg-rose-950/30');
    }

    if (unit.deathSaves.success >= 3) {
      unit.isStabilized = true;
      addCombatLog(`<span class="text-emerald-300 font-bold">🩺【${unit.name}】累積 3 次死亡豁免成功，傷勢已穩定！</span>`, 'border-emerald-500 bg-slate-900/75');
    } else if (unit.deathSaves.failure >= 3) {
      unit.isDead = true;
      addCombatLog(`<span class="text-rose-500 font-black">⚰️【${unit.name}】累積 3 次死亡豁免失敗，正式陣亡！</span>`, 'border-rose-600 bg-rose-950/50');
    }

    renderAllBattleUI();
    if (checkBattleOutcome()) return;
    setTimeout(() => { if (battleState.active && getCurrentUnit()?.uid === unit.uid) advanceTurnIndex(); }, 650);
    return;
  }

  if (hasCondition(unit, 'paralyzed') ||
    hasCondition(unit, 'stunned') ||
    hasCondition(unit, 'petrified') ||
    hasCondition(unit, 'unconscious')) {
    addCombatLog(`<span class="text-purple-300 font-bold">💫【${unit.name}】</span>受控制狀態影響，本回合無法行動。`, 'border-purple-500 bg-slate-900/75');
    renderAllBattleUI();
    setTimeout(() => {
      if (battleState.active && getCurrentUnit()?.uid === unit.uid) {
        advanceTurnIndex();
      }
    }, 550);
    return;
  }

  battleState.moveAnchorPos = { x: unit.x, y: unit.y };
  battleState.moveAnchorMove = unit.remainingMove;

  if (unit.faction === 'player') {
    battleState.selectedActionMode = 'move';
    battleState.reachableTiles = computeReachableTiles(unit, unit.remainingMove);
    battleState.validTargetTiles = [];
    document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-shoe-prints"></i> <b>${unit.name}</b> 的回合：剩餘 <b>${formatMove(unit.remainingMove)}</b> 格可移動，或選擇下方技能／攻擊`;
    renderAllBattleUI();
  } else {
    battleState.selectedActionMode = null;
    battleState.reachableTiles = [];
    battleState.validTargetTiles = [];
    document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-skull text-rose-400"></i> 敵軍 <b>${unit.name}</b> 正在行動中...`;
    renderAllBattleUI();
    runGoblinAI(unit);
  }
}

export function startBattle() {
  const expectedPartySize = campaignState.isCampaignMode && campaignState.party.length
    ? campaignState.partySize
    : prepState.partySize;
  if (prepState.activeHeroIds.length !== expectedPartySize) {
    showToast(`請先選擇滿 ${expectedPartySize} 名冒險者再進入地牢！`);
    return;
  }

  const oldOa = document.getElementById('dynamic-oa-overlay');
  if (oldOa) oldOa.remove();

  playSfx('dice');
  document.getElementById('result-modal').classList.add('hidden');
  document.getElementById('screen-prep').classList.add('hidden');
  document.getElementById('screen-map').classList.add('hidden');
  document.getElementById('screen-battle').classList.remove('hidden');
  document.getElementById('combat-log-list').innerHTML = '';

  const pillarPreset = PILLAR_PRESETS[Math.floor(Math.random() * PILLAR_PRESETS.length)];
  const heroSpawns = [
    { x: 3, y: 7 },
    { x: 1, y: 9 },
    { x: 2, y: 8 },
    { x: 3, y: 10 },
    { x: 1, y: 6 },
    { x: 2, y: 11 }
  ];

  const units = [];
  prepState.activeHeroIds.forEach((heroId, idx) => {
    const tpl = getHeroTemplate(heroId);
    if (!tpl) throw new RangeError(`找不到英雄模板：${heroId}`);
    const campaignMember = campaignState.isCampaignMode
      ? campaignState.party.find(member => member.id === heroId)
      : null;
    const level = campaignMember?.level || 3;
    const classId = tpl.classId || tpl.id;
    const subclassId = campaignMember?.subclassId || prepState.selectedSubclasses[heroId] ||
      tpl.subclassId || getDefaultSubclassId(classId);
    const selectedSubclass = getSubclass(classId, subclassId);
    const levelBonuses = getLevelCombatBonuses(classId, level);
    const subclassSpellSlots = getSubclassSpellSlots(classId, subclassId, level);
    const spellcastingStat = getSpellcastingAbility(classId, subclassId);
    const levelStats = campaignMember?.stats ? { ...campaignMember.stats } : { ...tpl.stats };
    const spellSaveDc = spellcastingStat
      ? 8 + levelBonuses.proficiencyBonus + (levelStats[spellcastingStat] || 0)
      : null;
    const defaultWeaponLoadout = getDefaultWeaponLoadout(classId);
    const weaponLoadout = campaignMember?.weaponLoadout ||
      prepState.equipmentChoices[heroId] || defaultWeaponLoadout;
    const armorId = campaignMember?.armorId || prepState.equipmentChoices[heroId]?.armorId ||
      getDefaultArmorId(classId, subclassId);
    const mainWeapon = STARTING_WEAPONS.find(weapon => weapon.id === weaponLoadout.mainHand);
    const offhandWeapon = STARTING_WEAPONS.find(weapon => weapon.id === weaponLoadout.offHand);
    const shield = getShieldsForClass(classId, subclassId)
      .find(option => option.id === weaponLoadout.offHand);
    const equipment = campaignMember?.equipment || { weapon: null, armor: null, relic: null };
    const equipmentBonuses = getEquipmentBonuses(equipment);
    const pickedIds = campaignMember?.selectedSkills || prepState.selectedSkills[heroId] || tpl.defaultSkills;
    const skillHero = { ...tpl, classId, subclassId, stats: levelStats };
    const classSkillOptions = getClassSkillOptions(
      classId, subclassId, tpl.skills || [], getLevelUpSkills(classId)
    );
    const fighterStyle = ['fighter', 'ranger'].includes(classId)
      ? classSkillOptions.find(skill =>
        pickedIds.includes(skill.id) && skill.fighterChoiceGroup === 'fightingStyle'
      )?.fighterStyle
      : null;
    const basicAttack = mainWeapon
      ? createWeaponAttack(
          mainWeapon, classId, levelStats, levelBonuses.proficiencyBonus,
          'main', offhandWeapon, Boolean(weaponLoadout.offHand), fighterStyle
        )
      : tpl.basicAttack;
    if (basicAttack && mainWeapon) {
      basicAttack.name = `${mainWeapon.name}攻擊`;
    }
    const offhandAttack = offhandWeapon
      ? createWeaponAttack(
          offhandWeapon, classId, levelStats, levelBonuses.proficiencyBonus,
          'off', offhandWeapon, true, fighterStyle
        )
      : null;
    const skills = classSkillOptions
      .filter(skill => (skill.type !== 'passive' || skill.maneuverReaction) &&
        (pickedIds.includes(skill.id) || skill.isRacial || skill.isCoreFeature))
      .map(skill => {
        const maneuverSkill = createManeuverAttack(skill, {
          ...basicAttack,
          proficiencyBonus: levelBonuses.proficiencyBonus,
          strengthModifier: levelStats.str || 0
        });
        const dcAdjustedSkill = spellSaveDc && !skill.isRacial && Number.isFinite(skill.saveDc)
          ? setSpellSaveDc(maneuverSkill, spellSaveDc)
          : maneuverSkill;
        const leveledSkill = skill.subclassSpellAccess && skill.isSpellAttack && spellcastingStat
          ? {
              ...scaleSkillForLevel(dcAdjustedSkill, levelBonuses),
              atkMod: levelBonuses.proficiencyBonus + (levelStats[spellcastingStat] || 0)
            }
          : scaleSkillForLevel(dcAdjustedSkill, levelBonuses);
        const adjustedSkill = addEquipmentSpellBonus(
          addCharacterSkillBonuses(leveledSkill, skillHero),
          equipmentBonuses
        );
        return {
          ...(skill.isBattleMasterManeuver
            ? adjustedSkill
            : applyFighterStyle(adjustedSkill, fighterStyle)),
          usedInEncounter: false
        };
      });
    const spawn = heroSpawns[idx];

    units.push({
      ...tpl,
      uid: `hero_${tpl.id}_${idx}`,
      faction: 'player',
      classId,
      subclassId,
      fighterStyle,
      subclassName: selectedSubclass?.name || '',
      classFeatures: selectedSubclass ? [`${selectedSubclass.name}：${selectedSubclass.feature}`] : [],
      className: campaignMember?.className || tpl.className,
      critMin: subclassId === 'champion' ? 19 : 20,
      assassin: classId === 'rogue' && subclassId === 'assassin',
      colossusSlayer: classId === 'ranger' && subclassId === 'hunter',
      draconicResilience: classId === 'sorcerer' && subclassId === 'draconic',
      level,
      profBonus: levelBonuses.proficiencyBonus,
      stats: levelStats,
      basicAttack,
      extraAttack: Boolean(campaignMember?.extraAttack),
      extraAttackPending: 0,
      offhandAttack,
      mainHandLightAttackUsedThisTurn: false,
      offhandAttackPending: false,
      weaponLoadout: { ...weaponLoadout },
      attackSequence: 0,
      lastAttackSequence: 0,
      lastAttackCanSmite: false,
      divineSmiteUsedAttackSequence: 0,
      greatWeaponMasterMode: false,
      sneakDiceCount: campaignMember?.sneakDiceCount ?? tpl.sneakDiceCount,
      equipment: structuredClone(equipment),
      equipmentBonuses,
      hasShield: Boolean(shield || campaignMember?.hasShield),
      greatWeaponFighting: fighterStyle === 'great_weapon',
      x: spawn.x,
      y: spawn.y,
      hp: campaignMember?.hp ?? tpl.maxHp,
      maxHp: campaignMember?.maxHp ?? tpl.maxHp,
      exhaustion: campaignMember?.exhaustion ?? tpl.exhaustion ?? 0,
      exhaustionLevel: campaignMember?.exhaustion ?? tpl.exhaustion ?? 0,
      ac: campaignMember?.ac ?? calculateArmorClass(
        classId, levelStats, armorId, shield?.id || '', subclassId,
        fighterStyle === 'defense'
      ),
      move: (campaignMember?.move ?? tpl.move) + equipmentBonuses.moveBonus,
      remainingMove: (campaignMember?.move ?? tpl.move) + equipmentBonuses.moveBonus,
      fireResist: Boolean(tpl.fireResist || equipmentBonuses.fireResist),
      hasAction: true,
      hasBonusAction: true,
      hasReaction: true,
      isDisengaged: false,
      leveledSpellCastThisTurn: false,
      colossusUsedThisTurn: false,
      concentratingOn: null,
      statuses: [],
      deathSaves: { success: 0, failure: 0 },
      isStabilized: false,
      isDead: false,
      arcaneWard: campaignMember?.arcaneWard ? { ...campaignMember.arcaneWard } : null,
      tempHp: campaignMember?.arcaneWard?.current || 0,
      hypnoticGazeAttemptedUids: [...(campaignMember?.hypnoticGazeAttemptedUids || [])],
      attackActionUsedThisTurn: false,
      bonusActionSpellCastThisTurn: false,
      hasTakenTurnThisCombat: false,
      attackedOrDamagedThisTurn: false,
      frenzyExhaustionPending: false,
      spellSlots: campaignMember?.spellSlots
        ? { ...campaignMember.spellSlots }
        : subclassSpellSlots || (tpl.spellSlots ? { ...tpl.spellSlots } : null),
      resourcePool: campaignMember?.resourcePool
        ? { ...campaignMember.resourcePool }
        : getSubclassResourcePool(classId, subclassId) ||
          (tpl.resourcePool ? { ...tpl.resourcePool } : null),
      skills,
      initiative: rollAbilityCheckD20({
        ...tpl,
        exhaustion: campaignMember?.exhaustion ?? tpl.exhaustion ?? 0
      }, '先攻') + (levelStats.dex || 0) + (tpl.initiativeBonus || 0)
    });
  });

  const diffMeta = DIFFICULTY_PRESETS[prepState.difficulty] || DIFFICULTY_PRESETS.normal;
  const campaignNode = campaignState.mapLayers.flat().find(node => node.id === campaignState.currentNodeId);
  const isCampaignEncounter = Boolean(campaignState.isCampaignMode && campaignNode);
  const encounterTemplates = isCampaignEncounter
    ? generateEncounterForNode(campaignState.act, campaignNode.type, campaignState.partySize)
    : diffMeta.enemies;
  const enemies = placeEnemiesWithoutOverlap(
    encounterTemplates,
    heroSpawns.slice(0, expectedPartySize),
    pillarPreset
  );
  enemies.forEach((en, idx) => {
    units.push({
      ...en,
      uid: `enemy_${en.templateId}_${idx}`,
      faction: 'enemy',
      hp: en.maxHp,
      remainingMove: en.move,
      hasAction: true,
      hasBonusAction: true,
      hasReaction: true,
      isDisengaged: false,
      concentratingOn: null,
      statuses: [],
      isDead: false,
      tempHp: 0,
      attackedOrDamagedThisTurn: false,
      creatureType: en.creatureType || 'humanoid',
      initiative: rollDie(20) + (en.stats?.dex || 0)
    });
  });

  units.forEach(unit => {
    unit.hp = Math.min(unit.hp, getEffectiveMaxHp(unit));
    if ((unit.exhaustion || 0) >= 6) {
      unit.hp = 0;
      unit.isDead = true;
    }
  });
  units.sort((a, b) => b.initiative - a.initiative);

  battleState.active = true;
  battleState.isAnimating = false;
  battleState.round = 1;
  battleState.turnIndex = 0;
  battleState.units = units;
  battleState.pillars = pillarPreset.map(p => ({ ...p }));
  battleState.activeZones = [];
  battleState.selectedActionMode = 'move';
  battleState.reachableTiles = [];
  battleState.validTargetTiles = [];
  battleState.multiSelectState = null;
  battleState.undoHistory = [];
  battleState.lastUndoDiceRollCount = getDiceRollCount();
  battleState.hoverTile = null;

  document.getElementById('round-number').textContent = '1';
  const encounterLabel = isCampaignEncounter
    ? `${campaignNode.type === 'combat' ? '普通戰鬥' : campaignNode.type === 'elite' ? '精英戰' : '首領戰'} · 第 ${campaignState.act} 幕`
    : diffMeta.label;
  const partyName = `${expectedPartySize} 名冒險者`;
  addCombatLog(
    `<span class="text-amber-300 font-bold">⚔️ 戰鬥開始（${encounterLabel}）！</span>${isCampaignEncounter ? `本場敵軍：${enemies.map(enemy => enemy.name).join('、')}。` : diffMeta.desc}，${partyName}對陣 ${enemies.length} 隻敵軍。`,
    'border-amber-400 bg-amber-950/25'
  );

  if (!checkBattleOutcome()) startUnitTurn();
}

/* =====================================================================
   四、動作模式切換、目標篩選與棋盤互動
   ===================================================================== */
export function canUseSkill(unit, skill) {
  if (!unit || !skill) return false;
  if (skill.type === 'passive') return false;
  if (isIncapacitated(unit)) return false;
  if (skill.isReaction && !unit.hasReaction) return false;
  if (skill.type === 'action_surge' && unit.hasAction) return false;
  if (skill.requiresAttackAction && !unit.attackActionUsedThisTurn) return false;
  if (skill.requiresHit && !unit.lastAttackHitTargetUid) return false;
  if (skill.type === 'divine_smite' &&
    (!unit.lastAttackCanSmite || unit.divineSmiteUsedAttackSequence === unit.lastAttackSequence)) return false;
  if (skill.type === 'wild_shape' && unit.wildShapeOriginal) {
    return !skill.isBonusAction || unit.hasBonusAction;
  }
  if (unit.wildShapeOriginal && !['wild_shape', 'wolf_bite'].includes(skill.type)) return false;
  if (skill.isFreeAction && skill.costType === 'encounter' && skill.usedInEncounter) return false;
  if (!skill.isFreeAction && !skill.isReaction) {
    if (skill.requiresActionAndBonusAction && (!unit.hasAction || !unit.hasBonusAction)) return false;
    if (skill.isBonusAction && !unit.hasBonusAction) return false;
    if (!skill.isBonusAction && !unit.hasAction) return false;
  }

  if (skill.type === 'frenzy_attack' && !unit.statuses.some(s => s.id === 'raging' || s.raging)) return false;
  if (skill.type === 'wolf_bite' && !unit.statuses.some(s => s.id === 'wild_wolf' || s.wolfForm)) return false;

  if (skill.costType === 'encounter' && skill.usedInEncounter) return false;
  if (skill.costType === 'superiority') {
    const cost = skill.diceCost || 1;
    if (!unit.resourcePool || unit.resourcePool.current < cost) return false;
  }
  if (skill.maneuverSweep &&
    (unit.basicAttack?.isRangedWeapon || (unit.basicAttack?.range || 1) > 1)) return false;
  if (skill.costType === 'pool' && (!unit.resourcePool || unit.resourcePool.current <= 0)) return false;
  const spiritualWeaponActive = skill.type === 'spiritual_weapon' &&
    unit.statuses.some(s => s.id === 'spiritual_weapon');
  const canTransferCurse = skill.type === 'hex_curse' &&
    unit.concentratingOn?.name === skill.name &&
    battleState.units.some(target =>
      target.hp <= 0 && target.statuses.some(status => status.hexTarget && status.sourceUid === unit.uid)
    );
  if (skill.spellLevel && !spiritualWeaponActive && !canTransferCurse) {
    const slotLevel = skill.id === 'w_shield'
      ? getAvailableShieldSpellSlot(unit, skill)
      : getSpellSlotLevel(unit, skill);
    if (!unit.spellSlots || (unit.spellSlots[slotLevel] || 0) <= 0) return false;
    if (unit.bonusActionSpellCastThisTurn &&
      !(skill.isReaction && getCurrentUnit()?.uid !== unit.uid)) return false;
    if (skill.isBonusAction && unit.leveledSpellCastThisTurn) return false;
  }
  if (skill.slotLevel && !skill.spellLevel) {
    const slotLevel = getSpellSlotLevel(unit, skill);
    if (!unit.spellSlots || (unit.spellSlots[slotLevel] || 0) <= 0) return false;
  }
  return true;
}

export function canUseCampaignConsumable(unit, itemId) {
  const item = CONSUMABLES[itemId];
  if (!unit || !item || !battleState.active || unit.faction !== 'player') return false;
  if (!campaignState.isCampaignMode || !campaignState.party.length ||
    (campaignState.consumables[itemId] || 0) <= 0) return false;
  if (item.action === 'bonus') return unit.hasBonusAction && unit.hp < getEffectiveMaxHp(unit);
  return unit.hasAction && !unit.bonusActionSpellCastThisTurn && !unit.leveledSpellCastThisTurn;
}

export function toggleGreatWeaponMasterMode() {
  const unit = getCurrentUnit();
  if (!unit || unit.faction !== 'player' || !unit.greatWeaponMaster ||
    !unit.basicAttack?.heavyWeapon || unit.basicAttack.isRangedWeapon || !unit.hasAction) {
    showToast('巨武器大師需要持用重型近戰武器，且主要動作仍可用。');
    return;
  }
  unit.greatWeaponMasterMode = !unit.greatWeaponMasterMode;
  showToast(unit.greatWeaponMasterMode
    ? '巨武器大師：下次重型武器攻擊命中 -5、傷害 +10。'
    : '已關閉巨武器大師的強力攻擊模式。');
  renderAllBattleUI();
}

export function useCampaignConsumable(itemId) {
  const unit = getCurrentUnit();
  const item = CONSUMABLES[itemId];
  if (!canUseCampaignConsumable(unit, itemId)) {
    showToast('目前沒有可用的這種消耗品，或本回合動作已用盡。');
    return;
  }
  if (item.id === 'scroll_fireball') {
    selectActionMode(`consumable:${itemId}`);
    return;
  }

  const undoDiceCount = beginActionUndoCapture();
  campaignState.consumables[itemId] -= 1;
  unit.hasBonusAction = false;
  const healing = rollDiceSet(item.diceCount, item.diceSides).total + item.healBonus;
  applyHealToUnit(unit, unit, healing, item.name);
  finishPlayerStep(unit);
  finishActionUndoCapture(undoDiceCount);
}

export function computeValidTargetTiles(unit, mode) {
  if (!unit) return [];
  const tiles = [];
  const canHarmTarget = target => !isProhibitedHarmfulTarget(unit, target);

  if (mode === 'move') return [];

  if (mode === 'basic' || mode === 'extra_attack' || mode === 'offhand_attack') {
    const atk = mode === 'offhand_attack' ? unit.offhandAttack : unit.basicAttack;
    if (!atk) return [];
    if (mode === 'basic' && !unit.hasAction) return [];
    if (mode === 'offhand_attack' && !canUseOffhandAttack(unit)) return [];
    for (let x = 0; x < BOARD_SIZE; x++) {
      for (let y = 0; y < BOARD_SIZE; y++) {
        const target = getUnitAt(x, y);
        if (!target || target.faction === unit.faction) continue;
        if (!canHarmTarget(target)) continue;
        if (!canMakeFiveFootMeleeAttack(unit, target, atk)) continue;
        if (chebyshevDist(unit.x, unit.y, x, y) <= atk.range) {
          if (atk.range <= 1 || atk.ignoreCover || hasLineOfSight(unit.x, unit.y, x, y)) {
            tiles.push({ x, y });
          }
        }
      }
    }
    return tiles;
  }

  if (mode === 'consumable:scroll_fireball') {
    const item = CONSUMABLES.scroll_fireball;
    if (!canUseCampaignConsumable(unit, item.id)) return [];
    for (let x = 0; x < BOARD_SIZE; x++) {
      for (let y = 0; y < BOARD_SIZE; y++) {
        if (chebyshevDist(unit.x, unit.y, x, y) <= item.range && hasLineOfSight(unit.x, unit.y, x, y)) {
          if (getUnitAt(x, y) && !canHarmTarget(getUnitAt(x, y))) continue;
          tiles.push({ x, y });
        }
      }
    }
    return tiles;
  }

  if (mode && mode.startsWith('skill:')) {
    const skillId = mode.slice(6);
    const skill = unit.skills.find(s => s.id === skillId);
    const continuingMultiSelect = battleState.multiSelectState?.skillId === skillId;
    if (!skill || (!canUseSkill(unit, skill) && !continuingMultiSelect)) return [];

    if (skill.type === 'divine_smite') {
      const target = battleState.units.find(candidate =>
        candidate.uid === unit.lastAttackHitTargetUid && candidate.hp > 0 && !candidate.isDead
      );
      return target && chebyshevDist(unit.x, unit.y, target.x, target.y) <= skill.range
        && canHarmTarget(target)
        ? [{ x: target.x, y: target.y }]
        : [];
    }

    if (skill.type === 'teleport') {
      for (let x = 0; x < BOARD_SIZE; x++) {
        for (let y = 0; y < BOARD_SIZE; y++) {
          if (isPillar(x, y) || getOccupyingUnitAt(x, y)) continue;
          if (chebyshevDist(unit.x, unit.y, x, y) <= skill.range) {
            tiles.push({ x, y });
          }
        }
      }
      return tiles;
    }

    if (skill.type === 'minor_conjuration') {
      for (let x = 0; x < BOARD_SIZE; x++) {
        for (let y = 0; y < BOARD_SIZE; y++) {
          if (isPillar(x, y) || getOccupyingUnitAt(x, y)) continue;
          if (chebyshevDist(unit.x, unit.y, x, y) <= skill.range &&
            hasLineOfSight(unit.x, unit.y, x, y)) {
            tiles.push({ x, y });
          }
        }
      }
      return tiles;
    }

    if (skill.type === 'evasive_footwork') {
      return [{ x: unit.x, y: unit.y }];
    }

    if (skill.type === 'rally') {
      return battleState.units
        .filter(ally =>
          ally.faction === unit.faction && ally.uid !== unit.uid &&
          !ally.isDead && ally.hp > 0 &&
          chebyshevDist(unit.x, unit.y, ally.x, ally.y) <= skill.range &&
          hasLineOfSight(unit.x, unit.y, ally.x, ally.y)
        )
        .map(ally => ({ x: ally.x, y: ally.y }));
    }

    if (skill.type === 'dispel_magic') {
      return battleState.units
        .filter(target => {
          if (target.isDead || target.hp <= 0) return false;
          if (skill.targetEnemy && !canHarmTarget(target)) return false;
          if (skill.targetEnemy && target.faction === unit.faction) return false;
          if (skill.targetSelfOrAlly && target.faction !== unit.faction) return false;
          if (!skill.targetAny && !skill.targetEnemy && !skill.targetSelfOrAlly &&
            target.faction !== unit.faction) return false;
          return chebyshevDist(unit.x, unit.y, target.x, target.y) <= skill.range &&
            (target.uid === unit.uid || hasLineOfSight(unit.x, unit.y, target.x, target.y));
        })
        .map(target => ({ x: target.x, y: target.y }));
    }

    if (skill.maneuverAllyMove && battleState.multiSelectState?.skillId === skillId) {
      if (battleState.multiSelectState.phase === 'ally') {
        return getManeuveringAllies(unit).map(ally => ({ x: ally.x, y: ally.y }));
      }
      if (battleState.multiSelectState.phase === 'move') return [];
    }

    if (skill.maneuverSweep && battleState.multiSelectState?.skillId === skillId &&
      battleState.multiSelectState.phase === 'sweep') {
      return getSweepingAttackTargets(
        unit,
        battleState.multiSelectState.primaryX,
        battleState.multiSelectState.primaryY,
        skill.range || 1
      );
    }

    if (skill.maneuverAllyMove && getManeuveringAllies(unit).length === 0) return [];

    if (skill.type === 'heal' || skill.type === 'flat_heal' || skill.type === 'lay_on_hands') {
      for (let x = 0; x < BOARD_SIZE; x++) {
        for (let y = 0; y < BOARD_SIZE; y++) {
          if (chebyshevDist(unit.x, unit.y, x, y) > skill.range) continue;
          const hero = battleState.units.find(u => u.faction === 'player' && !u.isDead && u.x === x && u.y === y);
          if (hero && hero.hp < getEffectiveMaxHp(hero)) {
            tiles.push({ x, y });
          }
        }
      }
      return tiles;
    }

    if (skill.type === 'multi_buff') {
      const selectedUids = battleState.multiSelectState?.skillId === skillId
        ? battleState.multiSelectState.targetUids
        : [];
      for (let x = 0; x < BOARD_SIZE; x++) {
        for (let y = 0; y < BOARD_SIZE; y++) {
          const ally = getUnitAt(x, y);
          if (!ally || ally.faction !== unit.faction) continue;
          if (selectedUids.includes(ally.uid)) continue;
          if (chebyshevDist(unit.x, unit.y, x, y) <= skill.range && hasLineOfSight(unit.x, unit.y, x, y)) {
            tiles.push({ x, y });
          }
        }
      }
      return tiles;
    }

    if (skill.maneuverAllyAttack) {
      const selectedAllyUid = battleState.multiSelectState?.skillId === skillId
        ? battleState.multiSelectState.allyUid
        : null;
      if (selectedAllyUid) {
        const ally = battleState.units.find(candidate => candidate.uid === selectedAllyUid);
        const allyAttack = ally?.basicAttack;
        if (!ally || ally.faction !== unit.faction || !ally.hasReaction ||
          isIncapacitated(ally) ||
          !allyAttack || allyAttack.type !== 'attack' || allyAttack.isSpell ||
          allyAttack.isRangedSpell || allyAttack.isRangedWeapon || (allyAttack.range || 1) > 1) {
          return [];
        }
        return battleState.units
          .filter(target => target.faction !== unit.faction && !target.isDead && target.hp > 0 && canHarmTarget(target))
          .filter(target => canMakeFiveFootMeleeAttack(ally, target, allyAttack))
          .filter(target => chebyshevDist(ally.x, ally.y, target.x, target.y) <= (allyAttack.range || 1))
          .map(target => ({ x: target.x, y: target.y }));
      }

      return battleState.units
        .filter(ally =>
          ally.faction === unit.faction && ally.uid !== unit.uid &&
          !ally.isDead && ally.hp > 0 && ally.hasReaction &&
          !isIncapacitated(ally) &&
          ally.basicAttack?.type === 'attack' && !ally.basicAttack.isSpell &&
          !ally.basicAttack.isRangedSpell && !ally.basicAttack.isRangedWeapon &&
          (ally.basicAttack.range || 1) <= 1 &&
          battleState.units.some(target =>
            target.faction !== unit.faction && !target.isDead && target.hp > 0 && canHarmTarget(target) &&
            canMakeFiveFootMeleeAttack(ally, target, ally.basicAttack) &&
            chebyshevDist(ally.x, ally.y, target.x, target.y) <= (ally.basicAttack.range || 1)
          ) &&
          chebyshevDist(unit.x, unit.y, ally.x, ally.y) <= skill.range &&
          hasLineOfSight(unit.x, unit.y, ally.x, ally.y)
        )
        .map(ally => ({ x: ally.x, y: ally.y }));
    }

    if (skill.type === 'spiritual_weapon' && unit.statuses.some(s => s.id === 'spiritual_weapon')) {
      for (let x = 0; x < BOARD_SIZE; x++) {
        for (let y = 0; y < BOARD_SIZE; y++) {
          const target = getUnitAt(x, y);
          if (target && target.faction !== unit.faction && canHarmTarget(target) &&
            chebyshevDist(unit.x, unit.y, x, y) <= skill.range) {
            tiles.push({ x, y });
          }
        }
      }
      return tiles;
    }

    if (skill.type === 'buff') {
      for (let x = 0; x < BOARD_SIZE; x++) {
        for (let y = 0; y < BOARD_SIZE; y++) {
          const target = getUnitAt(x, y);
          if (!target) continue;
          if (skill.targetSelfOrEnemy) {
            if (target.uid !== unit.uid && target.faction === unit.faction) continue;
          } else if (target.faction !== unit.faction) continue;
          if (skill.targetOtherOnly && target.uid === unit.uid) continue;
          if (skill.targetSelfOnly && target.uid !== unit.uid) continue;
          if (!skill.targetSelfOnly && target.uid !== unit.uid &&
            chebyshevDist(unit.x, unit.y, x, y) > skill.range) continue;
          if (target.uid !== unit.uid && skill.requiresLineOfSight !== false &&
            !hasLineOfSight(unit.x, unit.y, x, y)) continue;
          tiles.push({ x, y });
        }
      }
      return tiles;
    }

    if (skill.type === 'aoe_save' || skill.type === 'aoe_buff') {
      for (let x = 0; x < BOARD_SIZE; x++) {
        for (let y = 0; y < BOARD_SIZE; y++) {
          if (getUnitAt(x, y) && !canHarmTarget(getUnitAt(x, y))) continue;
          if (x === unit.x && y === unit.y &&
            ['cone15', 'cone30', 'cube15_self', 'line30', 'line60', 'line100'].includes(skill.aoeShape)) continue;
          if (chebyshevDist(unit.x, unit.y, x, y) <= skill.range) {
            if (skill.range <= 1 || skill.ignoreCover ||
              ['cone15', 'cone30', 'cube15_self', 'line30', 'line60', 'line100'].includes(skill.aoeShape) ||
              hasLineOfSight(unit.x, unit.y, x, y)) {
              tiles.push({ x, y });
            }
          }
        }
      }
      return tiles;
    }

    if (skill.type === 'aoe_attack') {
      for (let x = 0; x < BOARD_SIZE; x++) {
        for (let y = 0; y < BOARD_SIZE; y++) {
          if (getUnitAt(x, y) && !canHarmTarget(getUnitAt(x, y))) continue;
          if (chebyshevDist(unit.x, unit.y, x, y) <= (skill.range || 1)) {
            tiles.push({ x, y });
          }
        }
      }
      return tiles;
    }

    for (let x = 0; x < BOARD_SIZE; x++) {
      for (let y = 0; y < BOARD_SIZE; y++) {
        const target = getUnitAt(x, y);
        if (!target || target.faction === unit.faction) continue;
        if (!canHarmTarget(target)) continue;
        if (!canMakeFiveFootMeleeAttack(unit, target, skill)) continue;
        if (skill.targetCreatureType === 'humanoid' &&
          target.faction !== 'player' && target.creatureType !== 'humanoid') continue;
        if (chebyshevDist(unit.x, unit.y, x, y) <= skill.range) {
          if (skill.range <= 1 || skill.ignoreCover || skill.type === 'shadow_strike' || hasLineOfSight(unit.x, unit.y, x, y)) {
            tiles.push({ x, y });
          }
        }
      }
    }
    return tiles;
  }

  return tiles;
}

export function selectActionMode(mode, allowDuringAnimation = false) {
  if (!battleState.active || (battleState.isAnimating && !allowDuringAnimation)) return;
  const unit = getCurrentUnit();
  if (!unit || unit.faction !== 'player') return;
  if (mode === 'extra_attack' && !unit.extraAttackPending) return;
  if (mode === 'offhand_attack' && !canUseOffhandAttack(unit)) return;

  playSfx('click');
  battleState.multiSelectState = null;

  if (mode === 'std_dodge') {
    if (!unit.hasAction) {
      showToast('本回合主要動作已用盡，無法執行標準閃避！');
      return;
    }
    const undoDiceCount = beginActionUndoCapture();
    unit.hasAction = false;
    unit.statuses = unit.statuses.filter(s => s.id !== 'dodging');
    unit.statuses.push({ id: 'dodging', name: '閃避姿態 (受攻劣勢)', duration: 1, incomingDisadvantage: true, dexSaveAdvantage: true });
    playSfx('click');
    spawnFloatingText(unit.x, unit.y, '閃避姿態！', 'text-amber-300');
    addCombatLog(`<span class="text-amber-300 font-bold">🛡️【${unit.name}】</span>消耗主要動作執行<b>閃避 (Dodge)</b>，持續 1 輪敵人攻擊皆承受劣勢。`, 'border-amber-400 bg-slate-900/75');
    finishPlayerStep(unit);
    finishActionUndoCapture(undoDiceCount);
    return;
  }

  if (mode === 'std_dash') {
    if (!unit.hasAction) {
      showToast('本回合主要動作已用盡，無法執行標準疾走！');
      return;
    }
    const undoDiceCount = beginActionUndoCapture();
    unit.hasAction = false;
    const dashBonus = getEffectiveSpeed(unit);
    unit.remainingMove += dashBonus;
    playSfx('click');
    spawnFloatingText(unit.x, unit.y, `疾走 +${dashBonus}格`, 'text-sky-300');
    addCombatLog(`<span class="text-sky-300 font-bold">💨【${unit.name}】</span>消耗主要動作執行<b>疾走 (Dash)</b>，額外獲得 <b>+${dashBonus}</b> 格移動力。`, 'border-sky-400 bg-slate-900/75');
    selectActionMode('move');
    finishActionUndoCapture(undoDiceCount);
    return;
  }

  if (mode === 'std_disengage') {
    if (!unit.hasAction) {
      showToast('本回合主要動作已用盡，無法執行標準撤離！');
      return;
    }
    const undoDiceCount = beginActionUndoCapture();
    unit.hasAction = false;
    unit.isDisengaged = true;
    playSfx('click');
    spawnFloatingText(unit.x, unit.y, '安全撤離', 'text-teal-300');
    addCombatLog(`<span class="text-teal-300 font-bold">🏃【${unit.name}】</span>消耗主要動作執行<b>撤離 (Disengage)</b>，本回合移動不會觸發敵人借機攻擊。`, 'border-teal-400 bg-slate-900/75');
    selectActionMode('move');
    finishActionUndoCapture(undoDiceCount);
    return;
  }

  if (mode === 'std_escape') {
    const restrained = unit.statuses.find(status => status.rooted && status.escapeDc);
    if (!unit.hasAction || isIncapacitated(unit) || !restrained) return;
    const undoDiceCount = beginActionUndoCapture();
    unit.hasAction = false;
    const die = rollAbilityCheckD20(unit, '力量檢定');
    const total = die + (unit.stats?.str || 0);
    if (total >= restrained.escapeDc) {
      unit.statuses = unit.statuses.filter(status => status !== restrained);
      addCombatLog(`<span class="text-emerald-300 font-bold">⛓️【${unit.name}】</span>以力量檢定 ${total} 成功掙脫《${restrained.name}》（DC ${restrained.escapeDc}）。`, 'border-emerald-400 bg-slate-900/75');
    } else {
      addCombatLog(`<span class="text-rose-300 font-bold">⛓️【${unit.name}】</span>力量檢定 ${total} 未能掙脫《${restrained.name}》（DC ${restrained.escapeDc}）。`, 'border-rose-400 bg-slate-900/75');
    }
    finishPlayerStep(unit);
    finishActionUndoCapture(undoDiceCount);
    return;
  }

  if (mode === 'std_stand') {
    const prone = unit.statuses.find(status => status.id === 'prone' || status.prone);
    const movementCost = Math.ceil(unit.remainingMove / 2);
    if (!prone || isMovementDisabled(unit) || movementCost <= 0 || unit.remainingMove < movementCost) return;
    const undoDiceCount = beginActionUndoCapture();
    unit.remainingMove -= movementCost;
    if (['prone', 'grease_prone'].includes(prone.id)) {
      unit.statuses = unit.statuses.filter(status => status !== prone);
    } else {
      prone.prone = false;
      prone.attackDisadvantage = false;
    }
    addCombatLog(`<span class="text-sky-300 font-bold">🧍【${unit.name}】</span>花費 ${movementCost} 格移動力站起身。`, 'border-sky-400 bg-slate-900/75');
    selectActionMode('move');
    finishActionUndoCapture(undoDiceCount);
    return;
  }

  if (mode.startsWith('skill:')) {
    const skillId = mode.slice(6);
    const skill = unit.skills.find(s => s.id === skillId);
    if (!skill) return;
    if (skill.isReaction) {
      showToast(`《${skill.name}》只能在觸發條件發生時使用。`);
      return;
    }

    if (!canUseSkill(unit, skill)) {
      if (skill.type === 'frenzy_attack' && !unit.statuses.some(s => s.id === 'raging' || s.raging)) {
        showToast('需先發動《進入狂暴》，先可使用《狂亂追擊》！');
      } else if (skill.type === 'wolf_bite' && !unit.statuses.some(s => s.id === 'wild_wolf' || s.wolfForm)) {
        showToast('需先發動《荒野形態：恐狼》，先可使用《恐狼撲咬》！');
      } else if (skill.spellLevel && unit.leveledSpellCastThisTurn) {
        showToast('5e 規則：同一回合最多只能施放 1 個環階法術（仍可用戲法或武器攻擊）！');
      } else {
        showToast('目前動作或資源不足，無法使用此技能！');
      }
      return;
    }

    if (skill.type === 'mass_heal') {
      const undoDiceCount = beginActionUndoCapture();
      consumeSkillResources(unit, skill);
      const healing = rollDiceSet(skill.diceCount || 1, skill.diceSides || 4).total + (skill.healMod || 4);
      battleState.units
        .filter(ally =>
          ally.faction === 'player' && !ally.isDead &&
          chebyshevDist(unit.x, unit.y, ally.x, ally.y) <= skill.range
        )
        .forEach(ally => applyHealToUnit(unit, ally, healing, skill.name));
      finishPlayerStep(unit);
      finishActionUndoCapture(undoDiceCount);
      return;
    }

    if (skill.type === 'action_surge') {
      const undoDiceCount = beginActionUndoCapture();
      consumeSkillResources(unit, skill);
      unit.hasAction = true;
      playSfx('heal');
      spawnFloatingText(unit.x, unit.y, '動作如潮！+1 主要動作', 'text-amber-300');
      addCombatLog(`<span class="text-amber-300 font-bold">⚡【${unit.name}】</span>發動《${skill.name}》，立即額外獲得 1 個主要動作！`, 'border-amber-400 bg-amber-950/30');
      finishPlayerStep(unit);
      finishActionUndoCapture(undoDiceCount);
      return;
    }

    if (skill.type === 'self_heal') {
      const undoDiceCount = beginActionUndoCapture();
      consumeSkillResources(unit, skill);
      const rolled = rollDiceSet(skill.diceCount || 1, skill.diceSides || 10);
      applyHealToUnit(unit, unit, rolled.total + (skill.healMod || 3), skill.name);
      finishPlayerStep(unit);
      finishActionUndoCapture(undoDiceCount);
      return;
    }

    if (skill.type === 'disengage') {
      const undoDiceCount = beginActionUndoCapture();
      consumeSkillResources(unit, skill);
      unit.isDisengaged = true;
      playSfx('click');
      spawnFloatingText(unit.x, unit.y, '靈巧撤離', 'text-teal-300');
      addCombatLog(`<span class="text-teal-300 font-bold">🏃【${unit.name}】</span>發動《${skill.name}》，本回合移動不會觸發敵人借機攻擊！`, 'border-teal-400 bg-slate-900/75');
      selectActionMode('move', true);
      finishActionUndoCapture(undoDiceCount);
      return;
    }

    if (skill.type === 'dash') {
      const undoDiceCount = beginActionUndoCapture();
      consumeSkillResources(unit, skill);
      unit.remainingMove += unit.move;
      playSfx('click');
      spawnFloatingText(unit.x, unit.y, `疾走 +${unit.move}格`, 'text-sky-300');
      addCombatLog(`<span class="text-sky-300 font-bold">💨【${unit.name}】</span>發動《${skill.name}》，額外獲得 +${unit.move} 格移動力！`, 'border-sky-400 bg-slate-900/75');
      selectActionMode('move', true);
      finishActionUndoCapture(undoDiceCount);
      return;
    }

    if (skill.type === 'monk_step') {
      const option = window.prompt('踏風步選擇：1 疾走、2 撤離。輸入 1 或 2：', '1');
      if (!['1', '2'].includes(option)) return;
      const undoDiceCount = beginActionUndoCapture();
      consumeSkillResources(unit, skill);
      const stepBonus = getEffectiveSpeed(unit);
      if (option === '1') unit.remainingMove += stepBonus;
      else unit.isDisengaged = true;
      playSfx('click');
      spawnFloatingText(unit.x, unit.y, option === '1' ? `踏風步 +${stepBonus}格` : '踏風步：撤離', 'text-orange-300');
      addCombatLog(`<span class="text-orange-300 font-bold">🌪️【${unit.name}】</span>發動《${skill.name}》，選擇${option === '1' ? '疾走' : '撤離'}。`, 'border-orange-400 bg-slate-900/75');
      selectActionMode('move', true);
      finishActionUndoCapture(undoDiceCount);
      return;
    }

    if (skill.type === 'dodge') {
      const undoDiceCount = beginActionUndoCapture();
      consumeSkillResources(unit, skill);
      unit.statuses = unit.statuses.filter(s => s.id !== 'dodging');
      unit.statuses.push({ id: 'dodging', name: '閃避姿態 (受攻劣勢)', duration: 1, incomingDisadvantage: true, dexSaveAdvantage: true });
      playSfx('click');
      spawnFloatingText(unit.x, unit.y, '戒備閃避！', 'text-amber-300');
      addCombatLog(`<span class="text-amber-300 font-bold">🛡️【${unit.name}】</span>發動《${skill.name}》，持續 1 輪敵人攻擊皆承受劣勢。`, 'border-amber-400 bg-slate-900/75');
      finishPlayerStep(unit);
      finishActionUndoCapture(undoDiceCount);
      return;
    }

    if (skill.type === 'buff' && skill.targetSelfOnly && skill.id === 'dr_wild_shape') {
      const undoDiceCount = beginActionUndoCapture();
      if (unit.wildShapeOriginal) {
        const original = unit.wildShapeOriginal;
        Object.assign(unit, original);
        unit.wildShapeOriginal = null;
        unit.statuses = unit.statuses.filter(status => status.id !== 'wild_wolf');
        unit.hasBonusAction = false;
        addCombatLog(`<span class="text-teal-300 font-bold">🐺【${unit.name}】</span>以附贈動作解除荒野形態，恢復原本形態。`, 'border-teal-400 bg-slate-900/75');
      } else {
        consumeSkillResources(unit, skill);
        unit.wildShapeOriginal = {
          hp: unit.hp,
          maxHp: unit.maxHp,
          ac: unit.ac,
          move: unit.move,
          stats: unit.stats,
          basicAttack: unit.basicAttack,
          creatureType: unit.creatureType
        };
        unit.creatureType = 'beast';
        unit.maxHp = 37;
        unit.hp = Math.min(37, getEffectiveMaxHp(unit));
        unit.ac = 14;
        unit.move = 10;
        unit.stats = { str: 3, dex: 2, con: 2, int: -4, wis: 1, cha: -2 };
        unit.basicAttack = {
          id: 'dire_wolf_bite',
          name: '恐狼撲咬',
          type: 'attack',
          range: 1,
          atkMod: 5,
          diceCount: 2,
          diceSides: 6,
          dmgMod: 3,
          dmgType: '穿刺',
          isWeaponAttack: true,
          isWildWolfBite: true
        };
        unit.statuses.push({ id: 'wild_wolf', name: '🐺恐狼形態', duration: 99, sourceUid: unit.uid });
        addCombatLog(`<span class="text-teal-300 font-bold">🐺【${unit.name}】</span>使用荒野形態變成恐狼（AC 14、HP 37、速度 50 呎）。`, 'border-teal-400 bg-slate-900/75');
      }
      finishPlayerStep(unit);
      finishActionUndoCapture(undoDiceCount);
      return;
    }

    if (skill.type === 'buff' && skill.targetSelfOnly) {
      const undoDiceCount = beginActionUndoCapture();
      consumeSkillResources(unit, skill);
      if (skill.applyStatus) {
        if (skill.applyStatus.id === 'raging' && unit.concentratingOn) {
          const lostSpell = unit.concentratingOn.name;
          endConcentration(unit);
          addCombatLog(
            `<span class="text-amber-400 font-bold">🔥【${unit.name}】</span>進入狂暴，自動中斷《${lostSpell}》的專注！`,
            'border-amber-500 bg-slate-900/75'
          );
        }
        unit.statuses = unit.statuses.filter(s => s.id !== skill.applyStatus.id);
        unit.statuses.push({ ...skill.applyStatus, concentration: Boolean(skill.concentration), sourceUid: unit.uid });
        if (skill.applyStatus.tempHp) {
          unit.tempHp = Math.max(unit.tempHp || 0, skill.applyStatus.tempHp);
        }
        if (skill.applyStatus.moveBonus) {
          unit.remainingMove = Math.min(
            unit.move + skill.applyStatus.moveBonus,
            (unit.remainingMove || 0) + skill.applyStatus.moveBonus
          );
        }
        triggerArcaneWardOnCast(unit, skill);
        playSfx('heal');
        spawnFloatingText(unit.x, unit.y, skill.applyStatus.name, 'text-amber-300');
        const logIcon = skill.applyStatus.id === 'raging' ? '🔥' : '✨';
        addCombatLog(`<span class="text-amber-300 font-bold">${logIcon}【${unit.name}】</span>發動《${skill.name}》（${skill.applyStatus.name}，${formatStatusDuration(skill.applyStatus)}）！`, 'border-amber-400 bg-amber-950/30');
      }
      finishPlayerStep(unit);
      finishActionUndoCapture(undoDiceCount);
      return;
    }

    if (['hail_of_thorns', 'ensnaring_strike', 'thunderous_smite'].includes(skill.type)) {
      const undoDiceCount = beginActionUndoCapture();
      consumeSkillResources(unit, skill);
      const preparedStatus = skill.type === 'thunderous_smite'
        ? skill.applyStatus
        : {
            id: `${skill.type}_ready`,
            name: `${skill.name}（待觸發）`,
            duration: 99,
            preparedSkillId: skill.id,
            saveStat: skill.saveStat,
            saveDc: skill.saveDc,
            aoeShape: skill.aoeShape,
            diceCount: skill.diceCount,
            diceSides: skill.diceSides,
            dmgType: skill.dmgType,
            halfOnSave: skill.halfOnSave,
            applyStatus: skill.applyStatus
          };
      unit.statuses = unit.statuses.filter(status => status.id !== preparedStatus.id);
      unit.statuses.push({ ...preparedStatus, concentration: Boolean(skill.concentration), sourceUid: unit.uid });
      spawnFloatingText(unit.x, unit.y, preparedStatus.name, 'text-amber-300');
      addCombatLog(
        `<span class="text-amber-300 font-bold">✨【${unit.name}】</span>準備《${skill.name}》；效果將於下次符合條件的武器命中時觸發。`,
        'border-amber-400 bg-amber-950/25'
      );
      finishPlayerStep(unit);
      finishActionUndoCapture(undoDiceCount);
      return;
    }
  }

  if (mode === 'basic' && !unit.hasAction) {
    showToast('本回合主要動作已用盡！');
    return;
  }

  battleState.selectedActionMode = mode;
  if (mode === 'move') {
    battleState.reachableTiles = computeReachableTiles(unit, unit.remainingMove);
    battleState.validTargetTiles = [];
    document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-shoe-prints"></i> <b>${unit.name}</b>：點擊藍色高亮格子移動（剩餘 <b>${formatMove(unit.remainingMove)}</b> 格），或選擇技能／動作`;
  } else {
    battleState.reachableTiles = [];
    battleState.validTargetTiles = computeValidTargetTiles(unit, mode);
    const skillObj = mode.startsWith('skill:') ? unit.skills.find(s => `skill:${s.id}` === mode) : null;
    const consumableObj = mode.startsWith('consumable:')
      ? CONSUMABLES[mode.slice('consumable:'.length)]
      : null;
    const label = mode === 'basic'
      ? unit.basicAttack.name
      : mode === 'offhand_attack'
        ? `副手：${unit.offhandAttack.name}`
      : mode === 'extra_attack'
        ? `額外攻擊：${unit.basicAttack.name}`
        : (skillObj?.name || consumableObj?.name || '技能');
    const shape = skillObj?.aoeShape || consumableObj?.aoeShape;
    const shapeTag = shape ? `（${getAoeShapeLabel(shape)}）` : '';
    if (battleState.validTargetTiles.length === 0) {
      showToast(`【${label}】目前射程與視線內沒有合法目標！`);
    }
    document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-crosshairs text-rose-400"></i> <b>${label}</b>${shapeTag}：滑鼠懸停預覽範圍，點擊高亮格施放`;
  }
  renderAllBattleUI();
}

export function undoPlayerMove() {
  if (!battleState.active || battleState.isAnimating) return;
  const unit = getCurrentUnit();
  const snapshot = battleState.undoHistory.at(-1);
  if (!unit || unit.faction !== 'player' || !snapshot) return;
  if (snapshot.diceRollCount !== getDiceRollCount()) {
    battleState.undoHistory = [];
    renderAllBattleUI();
    return;
  }

  playSfx('click');
  battleState.undoHistory.pop();
  battleState.units = structuredClone(snapshot.units);
  battleState.pillars = structuredClone(snapshot.pillars);
  battleState.activeZones = structuredClone(snapshot.activeZones);
  battleState.active = snapshot.active;
  battleState.round = snapshot.round;
  battleState.turnIndex = snapshot.turnIndex;
  battleState.selectedActionMode = snapshot.selectedActionMode;
  battleState.reachableTiles = structuredClone(snapshot.reachableTiles);
  battleState.validTargetTiles = structuredClone(snapshot.validTargetTiles);
  battleState.multiSelectState = structuredClone(snapshot.multiSelectState);
  battleState.hoverTile = structuredClone(snapshot.hoverTile);
  battleState.moveAnchorPos = structuredClone(snapshot.moveAnchorPos);
  battleState.moveAnchorMove = snapshot.moveAnchorMove;
  battleState.isAnimating = false;
  campaignState.pendingReward = structuredClone(snapshot.pendingReward);
  battleState.lastUndoDiceRollCount = getDiceRollCount();

  const boardHint = document.getElementById('board-hint');
  if (boardHint) boardHint.innerHTML = snapshot.boardHintHtml;

  const log = document.getElementById('combat-log-list');
  while (log && log.children.length > snapshot.combatLogCount) {
    log.firstElementChild.remove();
  }
  renderAllBattleUI();
  showToast('已還原上一個未擲骰行動；動作與資源已恢復。');
}

export function consumeSkillResources(unit, skill, { deferSuperiority = false } = {}) {
  if (!unit || !skill) return;
  const isSpell = skill.isSpell || skill.isCantrip || skill.spellLevel > 0 || skill.slotLevel > 0;
  const makesAnAttackRoll = [
    'attack', 'attack_save', 'multi_attack', 'twinned_attack'
  ].includes(skill.type);
  if (isSpell && !makesAnAttackRoll && endInvisibility(unit)) {
    addCombatLog(
      `<span class="text-violet-300 font-bold">👁️【${unit.name}】</span>施放法術時現身，《隱形術》對自身的效果結束。`,
      'border-violet-400 bg-violet-950/25'
    );
  }
  if (skill.isReaction) {
    unit.hasReaction = false;
  } else if (!skill.isFreeAction) {
    if (skill.requiresActionAndBonusAction) {
      unit.hasAction = false;
      unit.hasBonusAction = false;
    } else if (skill.isBonusAction) unit.hasBonusAction = false;
    else unit.hasAction = false;
  }
  if (skill.costType === 'encounter') {
    skill.usedInEncounter = true;
  }
  if (skill.costType === 'superiority' && unit.resourcePool && !deferSuperiority) {
    unit.resourcePool.current = Math.max(0, unit.resourcePool.current - (skill.diceCost || 1));
  }
  if (skill.costType === 'pool' && unit.resourcePool) {
    unit.resourcePool.current = Math.max(0, unit.resourcePool.current - (skill.poolCost || 1));
  }
  if ((skill.spellLevel || skill.slotLevel) && unit.spellSlots) {
    const slotLevel = getSpellSlotLevel(unit, skill);
    unit.spellSlots[slotLevel] = Math.max(0, (unit.spellSlots[slotLevel] || 0) - 1);
  }
  if (skill.spellLevel && !skill.isReaction) {
    unit.leveledSpellCastThisTurn = true;
  }
  if (skill.isSpell && skill.isBonusAction) unit.bonusActionSpellCastThisTurn = true;
  if (skill.concentration) {
    endConcentration(unit);
    unit.concentratingOn = { name: skill.name };
  }
  if (!skill.isReaction) {
    battleState.moveAnchorPos = { x: unit.x, y: unit.y };
    battleState.moveAnchorMove = unit.remainingMove;
  }
}

function endInvisibility(unit) {
  const invisibleStatuses = unit.statuses.filter(status => status.id === 'invisibility');
  if (!invisibleStatuses.length) return false;

  unit.statuses = unit.statuses.filter(status => status.id !== 'invisibility');
  if (invisibleStatuses.some(status =>
    status.sourceUid === unit.uid && status.concentration &&
    unit.concentratingOn?.name === status.name
  )) {
    unit.concentratingOn = null;
  }
  return true;
}

export function finishPlayerStep(unit) {
  if (!battleState.active || !unit) return;
  if (checkBattleOutcome()) return;
  if (unit.hp <= 0 || unit.isDead) {
    const advanceDownedUnit = () => {
      if (battleState.active && getCurrentUnit()?.uid === unit.uid) endCurrentUnitTurn();
    };
    if (battleState.isAnimating) setTimeout(advanceDownedUnit, 0);
    else advanceDownedUnit();
    return;
  }
  battleState.multiSelectState = null;

  const usableBonusSkills = (unit.skills || []).filter(sk => sk.isBonusAction && canUseSkill(unit, sk));
  const usableFreeSkills = (unit.skills || []).filter(sk => sk.isFreeAction && canUseSkill(unit, sk));
  const usableMainSkills = unit.hasAction ? (unit.skills || []).filter(sk => !sk.isBonusAction && !sk.isFreeAction && canUseSkill(unit, sk)) : [];
  const canStillMove = unit.remainingMove >= 1 && !isMovementDisabled(unit);
  const isInstantSelfSkill = (sk) => sk.targetSelfOnly || ['action_surge', 'self_heal', 'disengage', 'dash', 'monk_step', 'dodge'].includes(sk.type);

  const targetedCandidates = [];
  if (unit.hasAction) {
    usableMainSkills.forEach(sk => {
      if (!isInstantSelfSkill(sk)) targetedCandidates.push({ mode: `skill:${sk.id}`, name: sk.name });
    });
    if (unit.basicAttack) {
      targetedCandidates.push({ mode: 'basic', name: unit.basicAttack.name });
    }
  }
  if (canUseOffhandAttack(unit)) {
    targetedCandidates.push({ mode: 'offhand_attack', name: `副手：${unit.offhandAttack.name}` });
  }
  usableBonusSkills.forEach(sk => {
    if (!isInstantSelfSkill(sk)) targetedCandidates.push({ mode: `skill:${sk.id}`, name: sk.name });
  });
  usableFreeSkills.forEach(sk => {
    if (!isInstantSelfSkill(sk)) targetedCandidates.push({ mode: `skill:${sk.id}`, name: sk.name });
  });

  for (const cand of targetedCandidates) {
    const targets = computeValidTargetTiles(unit, cand.mode);
    if (targets.length > 0) {
      battleState.selectedActionMode = cand.mode;
      battleState.reachableTiles = [];
      battleState.validTargetTiles = targets;
      document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-bolt text-amber-300"></i> 自動切換至可用行動 <b>${cand.name}</b>：點擊高亮目標施放，或切換移動／結束回合`;
      renderAllBattleUI();
      return;
    }
  }

  if (unit.extraAttackPending) {
    const extraTargets = computeValidTargetTiles(unit, 'extra_attack');
    if (extraTargets.length > 0) {
      battleState.selectedActionMode = 'extra_attack';
      battleState.reachableTiles = [];
      battleState.validTargetTiles = extraTargets;
      document.getElementById('board-hint').innerHTML =
        `<i class="fa-solid fa-swords text-amber-300"></i> <b>${unit.name}</b> 尚有 ${unit.extraAttackPending} 次額外攻擊：請選擇高亮敵人目標，或略過。`;
      renderAllBattleUI();
      return;
    }
    unit.extraAttackPending = 0;
  }

  const instantSelfCandidates = [
    ...(unit.hasAction ? usableMainSkills.filter(isInstantSelfSkill) : []),
    ...usableBonusSkills.filter(isInstantSelfSkill),
    ...usableFreeSkills.filter(isInstantSelfSkill)
  ];
  if (instantSelfCandidates.length > 0) {
    const nextSelf = instantSelfCandidates[0];
    if (canStillMove) {
      selectActionMode('move', true);
      document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-sparkles text-amber-300"></i> 剩餘 <b>${formatMove(unit.remainingMove)}</b> 格可移動，或點擊下方可用技能 <b>${nextSelf.name}</b>`;
    } else {
      battleState.selectedActionMode = null;
      battleState.reachableTiles = [];
      battleState.validTargetTiles = [];
      document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-sparkles text-amber-300"></i> 尚可點擊發動 <b>${nextSelf.name}</b>，或按「結束本回合」`;
      renderAllBattleUI();
    }
    return;
  }

  if (canStillMove) {
    selectActionMode('move', true);
    return;
  }

  if (hasUndoableAction()) {
    battleState.selectedActionMode = null;
    battleState.reachableTiles = [];
    battleState.validTargetTiles = [];
    document.getElementById('board-hint').innerHTML =
      `<i class="fa-solid fa-rotate-left text-sky-300"></i> <b>${unit.name}</b> 本回合可悔棋還原未擲骰行動，或按「結束本回合」繼續。`;
    renderAllBattleUI();
    return;
  }

  battleState.selectedActionMode = null;
  battleState.reachableTiles = [];
  battleState.validTargetTiles = [];
  document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-circle-check text-emerald-400"></i> <b>${unit.name}</b> 本回合所有行動已完成，自動進入下一位行動者...`;
  renderAllBattleUI();
  setTimeout(() => {
    if (battleState.active && getCurrentUnit()?.uid === unit.uid) {
      advanceTurnIndex();
    }
  }, 420);
}

export function applyDamageToUnit(attacker, target, rawDmg, dmgType = '物理', isCrit = false, sourceLabel = '', spellMeta = {}) {
  if (!target || target.isDead) return 0;
  if (attacker?.faction !== target.faction &&
    target.faction === 'player' &&
    sourceLabel.includes('魔法飛彈') &&
    (target.statuses?.some(status => status.id === 'shield' || status.id === 'shield_spell') ||
      triggerShieldReaction(target, '被魔法飛彈指定'))) {
    addCombatLog(
      `<span class="text-sky-300 font-bold">🛡️《護盾術》</span>使《魔法飛彈》對【${target.name}】無效。`,
      'border-sky-400 bg-slate-900/75'
    );
    return 0;
  }
  const targetWasAlive = target.hp > 0;
  let finalDmg = Math.max(0, Math.floor(rawDmg));

  if (finalDmg > 0) target.attackedOrDamagedThisTurn = true;
  if (finalDmg > 0 && attacker?.statuses?.some(status => status.endsOnDealDamage)) {
    const expiredOnDeal = attacker.statuses.filter(status => status.endsOnDealDamage);
    attacker.statuses = attacker.statuses.filter(status => !status.endsOnDealDamage);
    expiredOnDeal.forEach(status => {
      addCombatLog(
        `<span class="text-slate-400">✨【${attacker.name}】造成傷害，《${status.name}》隨之消散。</span>`,
        'border-slate-700 bg-slate-900/60'
      );
    });
  }

  const physTypes = ['揮砍', '穿刺', '鈍擊', '物理'];
  const isPetrified = hasCondition(target, 'petrified');
  if (isPetrified && dmgType === '毒素') finalDmg = 0;
  const hasResistance = isPetrified ||
    (dmgType === '火焰' && target.fireResist) ||
    (physTypes.includes(dmgType) && target.statuses.some(status => status.physResist)) ||
    (target.subclassId === 'totem_warrior' &&
    target.statuses.some(status => status.id === 'raging') &&
    dmgType !== '心靈' && !physTypes.includes(dmgType));
  if (hasResistance) {
    finalDmg = Math.floor(finalDmg / 2);
  }

  if (target.faction === 'player' && target.hp <= 0) {
    const failAdd = isCrit ? 2 : 1;
    target.deathSaves.failure += failAdd;
    playSfx('hit');
    spawnFloatingText(target.x, target.y, `瀕死受擊 +${failAdd} 失敗`, 'text-rose-500');
    addCombatLog(`<span class="text-rose-400 font-bold">💀【${target.name}】</span>在瀕死狀態下受擊，累積 ${failAdd} 次死亡豁免失敗（${target.deathSaves.failure}/3）！`, 'border-rose-500 bg-rose-950/35');
    if (target.deathSaves.failure >= 3) {
      target.isDead = true;
      addCombatLog(`<span class="text-rose-500 font-black">⚰️【${target.name}】已陣亡！</span>`, 'border-rose-600 bg-rose-950/50');
    }
    return finalDmg;
  }

  const absorbedByTempHp = Math.min(target.tempHp || 0, finalDmg);
  target.tempHp = Math.max(0, (target.tempHp || 0) - absorbedByTempHp);
  if (target.arcaneWard?.created && absorbedByTempHp > 0 && target.arcaneWard.current > 0) {
    const wardAbsorbed = Math.min(target.arcaneWard.current, absorbedByTempHp);
    target.arcaneWard.current = Math.max(0, target.arcaneWard.current - wardAbsorbed);
    if (wardAbsorbed > 0) {
      addCombatLog(
        `<span class="text-sky-300 font-bold">🛡️【${target.name}】</span>奧術守護（臨時生命）吸收了 ${wardAbsorbed} 點傷害（護盾剩餘 ${target.arcaneWard.current}/${target.arcaneWard.max}）。`,
        'border-sky-400 bg-slate-900/75'
      );
      if (target.arcaneWard.current <= 0) {
        addCombatLog(
          `<span class="text-rose-400 font-bold">💥【${target.name}】</span>奧術守護臨時生命已歸零（再次施放 1 環以上防護法術可恢復護盾）。`,
          'border-rose-500 bg-rose-950/50'
        );
      }
    }
  }
  const hpDamage = finalDmg - absorbedByTempHp;
  const hpBeforeDamage = target.hp;
  target.hp = Math.max(0, target.hp - hpDamage);
  const wokeFromSleep = finalDmg > 0 && target.statuses.some(status => status.id === 'sleep');
  if (finalDmg > 0) {
    target.statuses = target.statuses.filter(status =>
      !status.endsOnDamage && !['sleep', 'hypnotic_pattern'].includes(status.id)
    );
  }
  if (wokeFromSleep) applyProneCondition(target);
  if (target.hp <= 0 && target.wildShapeOriginal) {
    const excessDamage = Math.max(0, hpDamage - hpBeforeDamage);
    const original = target.wildShapeOriginal;
    Object.assign(target, original);
    target.wildShapeOriginal = null;
    target.hp = Math.max(0, original.hp - excessDamage);
    target.statuses = target.statuses.filter(status => status.id !== 'wild_wolf');
    addCombatLog(`<span class="text-teal-300 font-bold">🐺【${target.name}】</span>恐狼形態生命值歸零，恢復原本形態；${excessDamage ? `剩餘 ${excessDamage} 傷害傳遞至本體。` : ''}`, 'border-teal-400 bg-slate-900/75');
  }
  playSfx(isCrit ? 'crit' : 'hit');
  spawnFloatingText(target.x, target.y, `${isCrit ? '暴擊 ' : ''}-${finalDmg}`, isCrit ? 'text-amber-300' : 'text-rose-400');

  if (target.hp > 0 && target.concentratingOn) {
    const conDc = Math.max(10, Math.floor(finalDmg / 2));
    const conDie = rollD20ForUnit(target, '專注豁免');
    const exhaustionDisadvantage = (target.exhaustion || 0) >= 3;
    const conSecondDie = target.warCaster && !exhaustionDisadvantage
      ? rollD20ForUnit(target, '戰地施法者專注豁免')
      : exhaustionDisadvantage && !target.warCaster
        ? rollD20ForUnit(target, '專注豁免')
        : conDie;
    const conMod = target.stats?.con || 0;
    const conBless = target.statuses.some(s => s.blessDice) ? rollDie(4) : 0;
    const conInspireIdx = target.statuses.findIndex(s => s.inspireDice);
    const conInspire = conInspireIdx >= 0 ? rollDie(6) : 0;
    if (conInspireIdx >= 0) target.statuses.splice(conInspireIdx, 1);
    const chosenConDie = target.warCaster && !exhaustionDisadvantage
      ? Math.max(conDie, conSecondDie)
      : exhaustionDisadvantage && !target.warCaster
        ? Math.min(conDie, conSecondDie)
        : conDie;
    const conTotal = chosenConDie + conMod + conBless + conInspire;
    if (conTotal < conDc) {
      const lostSpell = target.concentratingOn.name;
      endConcentration(target);
      addCombatLog(`<span class="text-amber-400 font-bold">💔【${target.name}】</span>體質專注檢定失敗（${conTotal} vs DC ${conDc}），中斷了《${lostSpell}》！`, 'border-amber-500 bg-slate-900/80');
    } else {
      addCombatLog(`<span class="text-sky-300">🛡️【${target.name}】</span>通過體質專注檢定（${conTotal} vs DC ${conDc}），維持《${target.concentratingOn.name}》。`, 'border-slate-700 bg-slate-900/60');
    }
  }

  if (target.hp > 0) {
    const damageSaveStatus = target.statuses.find(status => status.saveOnDamage);
    if (damageSaveStatus) {
      const firstDie = rollD20ForUnit(target, '受傷後豁免');
      const hasDisadvantage = (target.exhaustion || 0) >= 3;
      const secondDie = hasDisadvantage ? firstDie : rollD20ForUnit(target, '受傷後豁免');
      const die = hasDisadvantage ? firstDie : Math.max(firstDie, secondDie);
      const statMod = target.stats?.[damageSaveStatus.repeatSave] || 0;
      const blessVal = target.statuses.some(status => status.blessDice) ? rollDie(4) : 0;
      const inspireIdx = target.statuses.findIndex(status => status.inspireDice);
      const inspireVal = inspireIdx >= 0 ? rollDie(6) : 0;
      if (inspireIdx >= 0) target.statuses.splice(inspireIdx, 1);
      const total = die + statMod + blessVal + inspireVal;
      if (total >= damageSaveStatus.saveDc) {
        target.statuses = target.statuses.filter(status => status !== damageSaveStatus);
        if (damageSaveStatus.prone) applyProneCondition(target);
        const caster = battleState.units.find(unit => unit.uid === damageSaveStatus.sourceUid);
        if (caster) endConcentration(caster);
        addCombatLog(`<span class="text-emerald-300 font-bold">✨【${target.name}】</span>受傷後以優勢進行感知豁免（${total} vs DC ${damageSaveStatus.saveDc}），成功終止《${damageSaveStatus.name}》。`, 'border-emerald-400 bg-slate-900/75');
      }
    }
  }

  if (target.hp <= 0) {
    endConcentration(target);
    endRage(target, '生命值歸零');
    if (target.faction === 'player') {
      target.deathSaves = { success: 0, failure: 0 };
      target.isStabilized = false;
      addCombatLog(`<span class="text-rose-400 font-black">🩸【${target.name}】生命值歸零倒地瀕死！</span>（每回合需進行死亡豁免，或由隊友治療拉起）`, 'border-rose-500 bg-rose-950/40');
    } else {
      target.isDead = true;
      addCombatLog(`<span class="text-emerald-300 font-bold">💀【${target.name}】</span>被${sourceLabel}擊倒並退場！`, 'border-emerald-500 bg-slate-900/80');
    }
  }
  const hpOnKill = attacker?.faction === 'player' && target.faction === 'enemy' && targetWasAlive
    ? attacker.equipmentBonuses?.hpOnKill || 0
    : 0;
  if (target.hp <= 0 && hpOnKill > 0) {
    applyHealToUnit(attacker, attacker, hpOnKill, '擊殺回生裝備');
  }
  if (target.hp <= 0 && target.faction === 'enemy' && targetWasAlive &&
    attacker?.faction === 'player' && attacker.classId === 'warlock' &&
    attacker.subclassId === 'fiend') {
    const tempHp = Math.max(1, attacker.level + (attacker.stats?.cha || 0));
    if (tempHp > (attacker.tempHp || 0)) {
      attacker.tempHp = tempHp;
      spawnFloatingText(attacker.x, attacker.y, `+${tempHp} 暫時 HP`, 'text-fuchsia-300');
      addCombatLog(
        `<span class="text-fuchsia-300 font-bold">🔥【${attacker.name}】</span>觸發邪魔宗主「黑暗祝福」，獲得 ${tempHp} 點暫時生命值。`,
        'border-fuchsia-400 bg-slate-900/70'
      );
    }
  }

  /* 死靈學派 Grim Harvest：僅以 1 環或以上法術擊殺敵人時觸發（戲法不觸發） */
  const spellLevel = Number(spellMeta?.spellLevel || 0);
  const spellSchool = spellMeta?.spellSchool || null;
  if (
    target.hp <= 0 && target.faction === 'enemy' && targetWasAlive &&
    attacker?.faction === 'player' && attacker.classId === 'wizard' &&
    attacker.subclassId === 'necromancy' &&
    attacker.grimHarvestUsedThisTurn !== true &&
    spellLevel >= 1
  ) {
    const healAmount = spellSchool === 'necromancy' ? spellLevel * 3 : spellLevel * 2;
    attacker.grimHarvestUsedThisTurn = true;
    applyHealToUnit(attacker, attacker, healAmount, '冷酷收割');
    addCombatLog(
      `<span class="text-rose-400 font-bold">💀【${attacker.name}】</span>觸發死靈學派「冷酷收割」，從 ${spellLevel} 環${spellSchool === 'necromancy' ? '死靈' : ''}法術擊殺中汲取 ${healAmount} 點生命值！`,
      'border-rose-500 bg-rose-950/50'
    );
  }
  return finalDmg;
}

export function applyHealToUnit(healer, target, amount, skillName = '治療') {
  if (!target || target.isDead) return 0;
  if (target.statuses.some(status => status.noHealing)) {
    addCombatLog(
      `<span class="text-rose-300 font-bold">🚫【${target.name}】</span>受《${skillName}》的禁療效果影響，無法恢復生命值。`,
      'border-rose-400 bg-slate-900/75'
    );
    return 0;
  }
  const healVal = Math.max(1, Math.floor(amount));
  const wasDowned = target.faction === 'player' && target.hp <= 0;
  target.hp = Math.min(getEffectiveMaxHp(target), target.hp + healVal);
  if (wasDowned) {
    applyProneCondition(target);
    target.deathSaves = { success: 0, failure: 0 };
    target.isStabilized = false;
  }
  playSfx('heal');
  spawnFloatingText(target.x, target.y, `+${healVal} HP`, 'text-emerald-300');
  addCombatLog(
    `<span class="text-emerald-300 font-bold">💚【${healer.name}】</span>施放《${skillName}》，為【${target.name}】恢復 <b>${healVal}</b> 點生命值${wasDowned ? '並使其重返戰鬥' : ''}（${target.hp}/${getEffectiveMaxHp(target)}）！`,
    'border-emerald-400 bg-emerald-950/25'
  );
  return healVal;
}

function applyOpenHandTechnique(caster, target, skill) {
  const choice = window.prompt('開掌法選擇：1 倒地、2 推離 15 呎、3 直到你下回合結束前不能使用反應。輸入 1、2 或 3：', '1');
  if (!['1', '2', '3'].includes(choice)) return;
  if (choice === '3') {
    target.statuses = target.statuses.filter(status => status.id !== 'no_reactions');
    target.statuses.push({ id: 'no_reactions', name: '無法使用反應', duration: 2, sourceUid: caster.uid });
    target.hasReaction = false;
    return;
  }
  const effect = choice === '1'
    ? {
        saveStat: 'dex',
        applyStatus: { id: 'prone', name: '倒地', duration: 1, prone: true, attackDisadvantage: true }
      }
    : { saveStat: 'str', pushDistance: 3 };
  applySavingEffectOnTarget(caster, target, {
    name: '開掌法',
    ...effect,
    saveDc: skill.saveDc,
    diceCount: 0
  });
}

export async function resolveSingleAttack(attacker, target, spec, forceAdv = false, isSneakEligible = false) {
  if (!attacker || !target || target.isDead || target.hp <= 0) return { hit: false, crit: false, dmg: 0 };
  if (isIncapacitated(attacker)) return { hit: false, crit: false, dmg: 0 };
  if (isProhibitedHarmfulTarget(attacker, target)) {
    addCombatLog(`<span class="text-pink-300 font-bold">💗【${attacker.name}】</span>受魅惑影響，不能以攻擊傷害魅惑者【${target.name}】。`, 'border-pink-400 bg-slate-900/75');
    return { hit: false, crit: false, dmg: 0 };
  }
  if (!canMakeFiveFootMeleeAttack(attacker, target, spec)) {
    addCombatLog(
      `<span class="text-sky-300 font-bold">↟【${attacker.name}】</span>對【${target.name}】的 5 呎近戰攻擊因浮空而無效。`,
      'border-sky-400 bg-slate-900/75'
    );
    return { hit: false, crit: false, dmg: 0 };
  }
  if (attacker.faction === 'player') {
    attacker.attackSequence = (attacker.attackSequence || 0) + 1;
    attacker.lastAttackSequence = attacker.attackSequence;
    attacker.lastAttackHitTargetUid = null;
    attacker.lastAttackWasCrit = false;
    attacker.lastAttackCanSmite = false;
  }
  if (target.faction !== attacker.faction) {
    attacker.attackedOrDamagedThisTurn = true;
  }

  const dist = chebyshevDist(attacker.x, attacker.y, target.x, target.y);
  const isSpellAttack = Boolean(spec.isSpell || spec.spellLevel || spec.isRangedSpell || spec.isSpellAttack);
  const isWeaponAttack = spec.isWeaponAttack ??
    (!isSpellAttack && !['auto_hit', 'multi_attack', 'twinned_attack', 'aoe_save', 'aoe_attack', 'save_dmg', 'save_status'].includes(spec.type));
  const isRangedWeaponAttack = isWeaponAttack &&
    Boolean(spec.isRangedWeapon || (!spec.reachWeapon && (spec.range || 1) > 1));
  const isMelee = isWeaponAttack && !isRangedWeaponAttack && dist <= (spec.range || 1);
  const isWithinFiveFeet = dist <= 1;
  const canSmiteThisAttack = isWeaponAttack && isMelee;
  const ignoresCover = spec.ignoreCover || (attacker.ignoreCoverFeat && isRangedWeaponAttack);
  const cov = (isMelee || ignoresCover) ? { coverBonus: 0, coverName: '無掩體' } : evaluateLineAndCover(attacker.x, attacker.y, target.x, target.y);

  let effectiveAC = getEffectiveAC(target) + cov.coverBonus;

  let hasAdv = Boolean(forceAdv || spec.maneuverAdvantage);
  let hasDisadv = false;
  const attackerWasInvisible = attacker.statuses.some(status => status.id === 'invisibility');

  const protector = attacker.faction === 'enemy' && target.faction === 'player'
    ? battleState.units.find(unit =>
      unit.uid !== target.uid && unit.faction === 'player' && !unit.isDead && unit.hp > 0 &&
      unit.fighterStyle === 'protection' && unit.hasShield && unit.hasReaction &&
      !isIncapacitated(unit) &&
      chebyshevDist(unit.x, unit.y, target.x, target.y) <= 1
    )
    : null;
  if (protector) {
    protector.hasReaction = false;
    hasDisadv = true;
    addCombatLog(
      `<span class="text-sky-300 font-bold">🛡️【${protector.name}】</span>使用防護戰鬥風格，以反應干擾對【${target.name}】的攻擊。`,
      'border-sky-400 bg-slate-900/75'
    );
  }

  if (attacker.statuses.some(s => s.attackDisadvantage) ||
    hasCondition(attacker, 'blinded') ||
    hasCondition(attacker, 'poisoned') ||
    hasCondition(attacker, 'restrained') ||
    hasCondition(attacker, 'prone') ||
    ((attacker.exhaustion || 0) >= 3) ||
    hasVisibleFrightener(attacker)) hasDisadv = true;
  if (isRangedWeaponAttack && battleState.units.some(unit =>
    unit.faction !== attacker.faction && !unit.isDead && unit.hp > 0 &&
    chebyshevDist(attacker.x, attacker.y, unit.x, unit.y) <= 1
  )) hasDisadv = true;
  if (attackerWasInvisible) hasAdv = true;
  if (target.statuses.some(s => s.incomingDisadvantage)) hasDisadv = true;
  if (target.statuses.some(s => s.incomingAdvantage)) hasAdv = true;
  if (hasCondition(target, 'blinded') ||
    hasCondition(target, 'restrained') ||
    hasCondition(target, 'paralyzed') ||
    hasCondition(target, 'petrified') ||
    hasCondition(target, 'stunned') ||
    hasCondition(target, 'unconscious') ||
    hasCondition(target, 'invisible')) hasAdv = true;
  if (hasCondition(target, 'prone')) {
    if (isWithinFiveFeet) hasAdv = true;
    else hasDisadv = true;
  }
  if (isMelee && attacker.statuses.some(s => s.recklessAdvantage)) hasAdv = true;
  if (attacker.statuses.some(status => status.id === 'wild_wolf') &&
    battleState.units.some(ally =>
      ally.uid !== attacker.uid && ally.faction === attacker.faction && !ally.isDead && ally.hp > 0 &&
      chebyshevDist(ally.x, ally.y, target.x, target.y) <= 1
    )) hasAdv = true;
  if (attacker.assassin && !target.hasTakenTurnThisCombat) hasAdv = true;
  if (target.statuses.some(s => s.nextAttackDisadvantage)) {
    hasDisadv = true;
    target.statuses = target.statuses.filter(s => !s.nextAttackDisadvantage);
  }

  const guidedIdx = target.statuses.findIndex(s => s.nextAttackAdvantage);
  if (guidedIdx >= 0) {
    hasAdv = true;
    target.statuses.splice(guidedIdx, 1);
  }
  const selfAdvantageIdx = attacker.statuses.findIndex(s => s.nextAttackAdvantage);
  if (selfAdvantageIdx >= 0) {
    hasAdv = true;
    attacker.statuses.splice(selfAdvantageIdx, 1);
  }
  if (attackerWasInvisible) {
    endInvisibility(attacker);
    addCombatLog(
      `<span class="text-violet-300 font-bold">👁️【${attacker.name}】</span>攻擊時現身，《隱形術》對自身的效果結束。`,
      'border-violet-400 bg-violet-950/25'
    );
  }

  const d1 = rollD20ForUnit(attacker, '攻擊檢定');
  const d2 = rollD20ForUnit(attacker, '攻擊檢定');
  let chosenDie = d1;
  let advNote = '';

  if (hasAdv && !hasDisadv) {
    chosenDie = Math.max(d1, d2);
    advNote = ` [優勢:${d1},${d2}]`;
  } else if (hasDisadv && !hasAdv) {
    chosenDie = Math.min(d1, d2);
    advNote = ` [劣勢:${d1},${d2}]`;
  }

  const atkBonusStatus = attacker.statuses.reduce((acc, s) =>
    acc + (s.atkBonus || 0) + (isWeaponAttack ? s.weaponAtkBonus || 0 : 0) +
    (s.atkBonusFromCha ? (attacker.stats?.cha || 0) : 0), 0);
  const equipmentAttackBonus = isWeaponAttack
    ? attacker.equipmentBonuses?.atkBonus || 0
    : isSpellAttack
      ? attacker.equipmentBonuses?.spellDcBonus || 0
      : 0;
  const greatWeaponMasterActive = isWeaponAttack && spec.heavyWeapon &&
    !isRangedWeaponAttack && attacker.greatWeaponMaster && attacker.greatWeaponMasterMode;
  const featAttackPenalty = greatWeaponMasterActive ? -5 : 0;
  const blessVal = attacker.statuses.some(s => s.blessDice) ? rollDie(4) : 0;
  const maneuverAttackBonus = spec.maneuverAttackBonusDie
    ? rollDie(spec.superiorityDieSides || 8)
    : 0;
  const inspireIdx = attacker.statuses.findIndex(s => s.inspireDice);
  const inspireVal = inspireIdx >= 0 ? rollDie(6) : 0;
  if (inspireIdx >= 0) attacker.statuses.splice(inspireIdx, 1);
  let totalAtk = chosenDie + (spec.atkMod || 0) + atkBonusStatus + equipmentAttackBonus + featAttackPenalty + blessVal + inspireVal + maneuverAttackBonus;

  const critThreshold = attacker.critMin || 20;
  const isCrit = chosenDie >= critThreshold ||
    (isWithinFiveFeet && (target.statuses.some(status => status.meleeAutoCrit) ||
      hasCondition(target, 'paralyzed') || hasCondition(target, 'unconscious')));
  let isHit = chosenDie !== 1 && (isCrit || totalAtk >= effectiveAC);

  let precisionBonus = 0;
  if (!isHit && attacker.faction === 'player' && isWeaponAttack &&
    !spec.maneuverAttackBonusDie && chosenDie !== 1) {
    const missGap = effectiveAC - totalAtk;
    const precisionSkill = attacker.skills?.find(s => s.id === 'f_maneuver_precision');
    const hasSuperiorityDice = attacker.resourcePool && attacker.resourcePool.current >= 1 &&
      (precisionSkill || (attacker.subclassId === 'battle_master' && attacker.resourcePool.name === '卓越骰'));
    if (missGap >= 1 && missGap <= 8 && hasSuperiorityDice) {
      const dieSides = attacker.resourcePool.diceSides || 8;
      const wantsPrecision = await promptPrecisionAttackReaction({
        attacker,
        target,
        spec,
        totalAtk,
        effectiveAC,
        missGap,
        diceRemaining: attacker.resourcePool.current,
        dieSides
      });
      if (wantsPrecision) {
        attacker.resourcePool.current = Math.max(0, attacker.resourcePool.current - 1);
        precisionBonus = rollDie(dieSides);
        totalAtk += precisionBonus;
        isHit = chosenDie !== 1 && (isCrit || totalAtk >= effectiveAC);
        addCombatLog(
          `<span class="text-amber-300 font-bold">🎯【${attacker.name}】</span>消耗 1 顆卓越骰發動《精準攻擊》，擲出 1d${dieSides}(${precisionBonus})，命中總和提升為 <b>${totalAtk}</b>（vs AC ${effectiveAC}）。`,
          'border-amber-400 bg-amber-950/25'
        );
      }
    }
  }

  let shieldDeflected = false;
  if (isHit) {
    const shieldAvail = getShieldReactionAvailability(target);
    if (shieldAvail) {
      const wantsShield = await promptShieldReaction({
        target,
        attacker,
        spec,
        totalAtk,
        effectiveAC,
        newAC: effectiveAC + 5,
        slotLevel: shieldAvail.slotLevel,
        isCrit
      });
      if (wantsShield) {
        applyShieldReactionCast(target, shieldAvail.skill, shieldAvail.slotLevel);
        effectiveAC = getEffectiveAC(target) + cov.coverBonus;
        isHit = chosenDie !== 1 && (isCrit || totalAtk >= effectiveAC);
        if (!isHit) {
          shieldDeflected = true;
        }
      }
    }
  }

  const isPlayerAttacker = attacker.faction === 'player';
  const totalMod = (spec.atkMod || 0) + atkBonusStatus + equipmentAttackBonus + featAttackPenalty;
  const bonusBreakdown = [
    `1d20(${chosenDie})${advNote}`,
    totalMod >= 0 ? `+${totalMod}` : `${totalMod}`,
    blessVal ? `+祝福1d4(${blessVal})` : '',
    inspireVal ? `+激勵1d6(${inspireVal})` : '',
    maneuverAttackBonus ? `+卓越骰(${maneuverAttackBonus})` : '',
    precisionBonus ? `+精準攻擊1d${attacker.resourcePool?.diceSides || 8}(${precisionBonus})` : ''
  ].filter(Boolean).join(' ');

  if (!isHit) {
    if (attacker.faction === 'player') {
      attacker.lastAttackHitTargetUid = null;
      attacker.lastAttackWasCrit = false;
      attacker.lastAttackCanSmite = false;
    }
    playSfx('click');
    const missOutcome = shieldDeflected
      ? '護盾術偏轉未命中'
      : `未命中（${cov.coverName}）`;
    updateD20Display(
      isPlayerAttacker ? chosenDie : totalAtk,
      `${attacker.name} · ${spec.name}`,
      isPlayerAttacker ? `${bonusBreakdown} = ${totalAtk} vs AC ${effectiveAC}` : `最終命中檢定：${totalAtk} vs AC ${effectiveAC}`,
      missOutcome,
      false,
      true
    );
    spawnFloatingText(target.x, target.y, shieldDeflected ? '護盾偏轉未命中' : '未命中', shieldDeflected ? 'text-sky-300' : 'text-slate-400');
    if (shieldDeflected) {
      addCombatLog(
        `<span class="text-sky-300 font-bold">🛡️【${target.name}】</span>的《護盾術》將【${attacker.name}】《${spec.name}》攻擊偏轉（${totalAtk} vs AC ${effectiveAC}），護盾術偏轉未命中！`,
        'border-sky-400 bg-slate-900/75'
      );
    } else if (isPlayerAttacker) {
      addCombatLog(
        `<span class="text-sky-300 font-bold">⚔️【${attacker.name}】</span>《${spec.name}》攻擊【${target.name}】：<code class="text-amber-200">${bonusBreakdown}</code> = <b>${totalAtk}</b>（vs AC ${effectiveAC}${cov.coverBonus ? `含${cov.coverName}+${cov.coverBonus}` : ''}），未命中。`,
        'border-slate-700 bg-slate-900/60'
      );
    } else {
      addCombatLog(
        `<span class="text-slate-300">⚔️【${attacker.name}】</span>使用《${spec.name}》攻擊【${target.name}】，命中檢定結果 <b>${totalAtk}</b>（vs AC ${effectiveAC}${cov.coverBonus ? `含${cov.coverName}+${cov.coverBonus}` : ''}），未命中。`,
        'border-slate-700 bg-slate-900/60'
      );
    }
    const riposte = attacker.faction === 'enemy' && target.faction === 'player' && isMelee
      ? getAvailableManeuverReaction(target, 'f_maneuver_riposte')
      : null;
    if (riposte && target.basicAttack && !target.basicAttack.isSpell &&
      !target.basicAttack.isRangedSpell && !target.basicAttack.isRangedWeapon &&
      (target.basicAttack.range || 1) <= 1 &&
      await promptReactionModal({
        icon: 'fa-reply',
        accent: 'amber',
        title: '觸發戰技：《反擊 (Riposte)》',
        bodyHtml: `敵軍 <b class="text-rose-300">${attacker.name}</b> 的近戰攻擊未能命中 <b class="text-sky-300">${target.name}</b>！是否消耗反應與 1 顆卓越骰立即反擊？`,
        confirmLabel: '發動反擊',
        cancelLabel: '保留反應'
      })) {
      spendManeuverReaction(target, riposte);
      addCombatLog(
        `<span class="text-amber-300 font-bold">⚔️【${target.name}】</span>消耗反應與卓越骰發動《反擊》！`,
        'border-amber-400 bg-amber-950/25'
      );
      await resolveSingleAttack(target, attacker, {
        ...target.basicAttack,
        name: `${target.basicAttack.name}（反擊）`,
        extraDice: { count: 1, sides: riposte.diceSides || 8 }
      }, false, false);
    }
    return { hit: false, crit: false, dmg: 0, attackRoll: { natural: chosenDie, total: totalAtk } };
  }

  const mult = isCrit ? 2 : 1;
  const baseRoll = spec.noDamage
    ? { total: 0, rolls: [] }
    : rollDamageDice(
        (spec.diceCount || 1) * mult,
        spec.diceSides || 6,
        Boolean(spec.greatWeaponFighting && isMelee)
      );
  let extraDmg = 0;
  let hexDamage = 0;
  const dmgParts = spec.noDamage
    ? []
    : [`${(spec.diceCount || 1) * mult}d${spec.diceSides || 6}(${baseRoll.rolls.join('+')})`];

  if (spec.extraDice) {
    const exR = rollDiceSet(spec.extraDice.count * mult, spec.extraDice.sides);
    extraDmg += exR.total;
    dmgParts.push(`+${spec.extraDice.count * mult}d${spec.extraDice.sides}(${exR.rolls.join('+')})${spec.extraDmgType || ''}`);
  }

  const elementalRolls = isWeaponAttack
    ? (attacker.equipmentBonuses?.extraElemDice || []).map(extra => ({
        ...extra,
        roll: rollDiceSet(extra.count * mult, extra.sides)
      }))
    : [];
  elementalRolls.forEach(extra => {
    dmgParts.push(`+裝備${extra.count * mult}d${extra.sides}(${extra.roll.rolls.join('+')})${extra.dmgType}`);
  });

  if (spec.type === 'sneak_attack' || spec.type === 'shadow_strike') {
    const allyAdjacent = battleState.units.some(u =>
      u.faction === attacker.faction && u.uid !== attacker.uid && !u.isDead && u.hp > 0 &&
      chebyshevDist(u.x, u.y, target.x, target.y) <= 1
    );
    if (!attacker.sneakAttackUsedThisTurn && !hasDisadv && (isSneakEligible || hasAdv || allyAdjacent)) {
      const snkR = rollDiceSet((attacker.sneakDiceCount || 2) * mult, 6);
      extraDmg += snkR.total;
      dmgParts.push(`+偷襲${(attacker.sneakDiceCount || 2) * mult}d6(${snkR.rolls.join('+')})`);
      attacker.sneakAttackUsedThisTurn = true;
    }
  }

  if (attacker.colossusSlayer && !attacker.colossusUsedThisTurn && target.hp < getEffectiveMaxHp(target)) {
    attacker.colossusUsedThisTurn = true;
    const colR = rollDiceSet(1 * mult, 8);
    extraDmg += colR.total;
    dmgParts.push(`+巨像${1 * mult}d8(${colR.rolls.join('+')})`);
  }

  if (target.statuses.some(s =>
    s.hexTarget && s.sourceUid === attacker.uid && (!s.weaponOnly || isWeaponAttack)
  )) {
    const hexR = rollDiceSet(1 * mult, 6);
    if (target.statuses.some(status => status.id === 'hexed' && status.sourceUid === attacker.uid)) {
      hexDamage += hexR.total;
    } else {
      extraDmg += hexR.total;
    }
    dmgParts.push(`+印記${1 * mult}d6(${hexR.rolls.join('+')})`);
  }

  const rageBonus = isMelee ? attacker.statuses.reduce((acc, s) => acc + (s.rageDmgBonus || 0), 0) : 0;
  const statusDamageBonus = attacker.statuses.reduce((sum, status) =>
    sum + (status.dmgBonus || 0) + (isWeaponAttack ? status.weaponDmgBonus || 0 : 0), 0);
  const equipmentDamageBonus = isWeaponAttack ? attacker.equipmentBonuses?.dmgBonus || 0 : 0;
  const featDamageBonus = (isRangedWeaponAttack && attacker.ignoreCoverFeat ? 2 : 0) +
    (greatWeaponMasterActive ? 10 : 0);
  if (spec.dmgMod) dmgParts.push(spec.dmgMod > 0 ? `+${spec.dmgMod}` : `${spec.dmgMod}`);
  if (rageBonus) dmgParts.push(`+狂暴${rageBonus}`);
  if (statusDamageBonus) dmgParts.push(`+魔法增傷${statusDamageBonus}`);
  if (equipmentDamageBonus) dmgParts.push(`+裝備${equipmentDamageBonus}`);
  if (isRangedWeaponAttack && attacker.ignoreCoverFeat) dmgParts.push('+神射手2');
  if (greatWeaponMasterActive) dmgParts.push('+巨武器大師10');

  let rawTotal = baseRoll.total + extraDmg + (spec.dmgMod || 0) + rageBonus +
    statusDamageBonus + equipmentDamageBonus + featDamageBonus;
  const parry = isMelee && target.faction === 'player'
    ? getAvailableManeuverReaction(target, 'f_maneuver_parry')
    : null;
  if (parry && await promptReactionModal({
    icon: 'fa-shield',
    accent: 'sky',
    title: '觸發戰技：《招架 (Parry)》',
    bodyHtml: `<b class="text-sky-300">${target.name}</b> 即將受到 <b>${rawTotal}</b> 點近戰傷害，是否消耗反應與 1 顆卓越骰減免傷害？`,
    confirmLabel: '發動招架',
    cancelLabel: '保留反應'
  })) {
    spendManeuverReaction(target, parry);
    const parryDie = rollDie(parry.diceSides || 8);
    const reduction = Math.max(0, parryDie + (target.stats?.dex || 0));
    rawTotal = Math.max(0, rawTotal - reduction);
    dmgParts.push(`-招架(${parryDie}${(target.stats?.dex || 0) >= 0 ? '+' : ''}${target.stats?.dex || 0})`);
    addCombatLog(
      `<span class="text-sky-300 font-bold">🛡️【${target.name}】</span>發動《招架》，擲出 d8(${parryDie}) + 敏捷調整值，減少 ${reduction} 點傷害。`,
      'border-sky-400 bg-slate-900/75'
    );
  }
  const hadAgathysTempHp = (target.tempHp || 0) > 0 &&
    target.statuses.some(s => s.id === 'agathys' && s.thornsDmg);
  const spellMeta = isSpellAttack && !spec.isCantrip
    ? { spellLevel: spec.slotLevel || spec.spellLevel || 0, spellSchool: spec.spellSchool || null }
    : {};
  let applied = applyDamageToUnit(attacker, target, rawTotal, spec.dmgType || '物理', isCrit, `《${skillOrName(spec)}》`, spellMeta);
  elementalRolls.forEach(extra => {
    applied += applyDamageToUnit(
      attacker,
      target,
      extra.roll.total,
      extra.dmgType,
      isCrit,
      `《${skillOrName(spec)}／裝備附傷》`
    );
  });
  if (hexDamage > 0 && target.hp > 0 && !target.isDead) {
    applied += applyDamageToUnit(attacker, target, hexDamage, '死靈', false, '《妖火詛咒》');
  }
  if (spec.healOnHitFraction && applied > 0 && attacker.hp > 0 && !attacker.isDead) {
    applyHealToUnit(attacker, attacker, Math.floor(applied * spec.healOnHitFraction), spec.name);
  }
  if (attacker.faction === 'player') {
    attacker.lastAttackHitTargetUid = target.uid;
    attacker.lastAttackWasCrit = isCrit;
    attacker.lastAttackCanSmite = canSmiteThisAttack;
  }

  if (spec.applyStatusOnHit && target.hp > 0 && !target.isDead) {
    target.statuses = target.statuses.filter(s => s.id !== spec.applyStatusOnHit.id);
    target.statuses.push({ ...spec.applyStatusOnHit, sourceUid: attacker.uid });
  }

  if (isWeaponAttack) {
    const preparedEnsnaring = attacker.statuses.find(status => status.id === 'ensnaring_strike_ready');
    if (preparedEnsnaring) {
      attacker.statuses = attacker.statuses.filter(status => status.id !== preparedEnsnaring.id);
      if (target.hp > 0 && !target.isDead) {
        const saveResult = applySavingEffectOnTarget(attacker, target, {
          name: '誘捕打擊',
          saveStat: 'str',
          saveDc: preparedEnsnaring.saveDc,
          diceCount: 0,
          concentration: true,
          applyStatus: {
            ...preparedEnsnaring.applyStatus,
            incomingAdvantage: true,
            dexSaveDisadvantage: true,
            periodicDamage: { count: 1, sides: 6, type: '穿刺' }
          }
        });
        if (saveResult.saved) endConcentration(attacker);
      }
    }

    const preparedSmite = isMelee && attacker.statuses.find(status => status.id === 'thunderous_smite_ready');
    if (preparedSmite) {
      attacker.statuses = attacker.statuses.filter(status => status.id !== preparedSmite.id);
      if (target.hp > 0 && !target.isDead) {
        const smiteRoll = rollDiceSet(preparedSmite.extraDice.count * mult, preparedSmite.extraDice.sides);
        applyDamageToUnit(attacker, target, smiteRoll.total, '雷鳴', isCrit, '《雷鳴斬》');
        applySavingEffectOnTarget(attacker, target, {
          name: '雷鳴斬',
          saveStat: preparedSmite.saveStat,
          saveDc: preparedSmite.saveDc,
          diceCount: 0,
          applyStatus: { id: 'prone', name: '倒地', duration: 1, prone: true, attackDisadvantage: true, pushDistance: 2 }
        });
        endConcentration(attacker);
      }
    }

    const preparedThorns = !isMelee && attacker.statuses.find(status => status.id === 'hail_of_thorns_ready');
    if (preparedThorns) {
      attacker.statuses = attacker.statuses.filter(status => status.id !== preparedThorns.id);
      const sharedDamage = rollDiceSet(preparedThorns.diceCount, preparedThorns.diceSides);
      battleState.units.forEach(victim => {
        if (victim.uid === attacker.uid || victim.isDead || victim.hp <= 0 ||
          chebyshevDist(target.x, target.y, victim.x, victim.y) > 1) return;
        applySavingEffectOnTarget(attacker, victim, {
          name: '荊棘之雹',
          saveStat: preparedThorns.saveStat,
          saveDc: preparedThorns.saveDc,
          diceCount: preparedThorns.diceCount,
          diceSides: preparedThorns.diceSides,
          dmgType: preparedThorns.dmgType,
          halfOnSave: preparedThorns.halfOnSave
        }, 0, sharedDamage);
      });
      endConcentration(attacker);
    }
  }

  if (isMelee && hadAgathysTempHp) {
    const thorns = target.statuses.reduce((acc, s) => acc + (s.thornsDmg || 0), 0);
    if (thorns > 0) {
      applyDamageToUnit(target, attacker, thorns, '冷凍', false, '《阿加西斯之鎧反傷》');
      addCombatLog(`<span class="text-cyan-300 font-bold">❄️【${target.name}】</span>的寒冰護鎧反彈 <b>${thorns}</b> 點冷凍傷害予【${attacker.name}】！`, 'border-cyan-400 bg-slate-900/75');
    }
  }

  updateD20Display(
    isPlayerAttacker ? chosenDie : totalAtk,
    `${attacker.name} · ${spec.name}`,
    isPlayerAttacker ? `${bonusBreakdown} = ${totalAtk} vs AC ${effectiveAC}` : `最終命中檢定：${totalAtk} vs AC ${effectiveAC}`,
    `${isCrit ? '自然暴擊！' : '命中！'}造成 ${applied} 點${spec.dmgType || '物理'}傷害`,
    true,
    false
  );

  if (isPlayerAttacker) {
    addCombatLog(
      `<span class="text-amber-300 font-bold">⚔️【${attacker.name}】</span>《${spec.name}》${isCrit ? '<span class="text-amber-300 font-black">暴擊</span>' : '命中'}【${target.name}】！命中：<code class="text-sky-200">${bonusBreakdown}</code> = <b>${totalAtk}</b>（vs AC ${effectiveAC}）；傷害：<code class="text-amber-200">${dmgParts.join('')}</code> = <b>${applied}</b> 點${spec.dmgType || ''}傷害！`,
      'border-amber-400 bg-slate-900/80'
    );
  } else {
    addCombatLog(
      `<span class="text-rose-400 font-bold">⚔️【${attacker.name}】</span>《${spec.name}》${isCrit ? '<span class="text-amber-300 font-black">暴擊</span>' : '命中'}【${target.name}】（檢定結果 <b>${totalAtk}</b> vs AC ${effectiveAC}），造成 <b>${applied}</b> 點${spec.dmgType || ''}傷害！`,
      'border-rose-500 bg-rose-950/25'
    );
  }

  return { hit: true, crit: isCrit, dmg: applied, attackRoll: { natural: chosenDie, total: totalAtk } };
}

export function applySavingEffectOnTarget(caster, target, skill, coverBonus = 0, sharedDamage = null) {
  if (!skill.aoeShape && isProhibitedHarmfulTarget(caster, target)) {
    return { saved: true, total: 0, dc: skill.saveDc || 13, damage: 0 };
  }

  /* 塑能學派 Sculpt Spells：塑能法術中，友軍目標自動豁免成功且不受傷害 */
  if (
    caster.classId === 'wizard' &&
    caster.subclassId === 'evocation' &&
    skill.spellSchool === 'evocation' &&
    target.faction === caster.faction
  ) {
    addCombatLog(
      `<span class="text-orange-300 font-bold">🔥【${caster.name}】</span>塑形法術：【${target.name}】自動豁免成功，不受《${skill.name}》影響。`,
      'border-orange-400 bg-slate-900/75'
    );
    return { saved: true, total: 99, dc: skill.saveDc || 13, damage: 0 };
  }

  const statKey = skill.saveStat || 'dex';
  const dc = skill.saveDc || 13;
  const hasSaveAdvantage = (statKey === 'str' && target.statuses.some(s => s.id === 'raging')) ||
    (statKey === 'dex' && (
      target.statuses.some(s => s.dexSaveAdvantage) ||
      (target.dangerSense && !hasCondition(target, 'blinded') &&
        !hasCondition(target, 'deafened') && !isIncapacitated(target))
    ));
  const hasSaveDisadvantage = ((statKey === 'dex' && (
      target.statuses.some(s => s.dexSaveDisadvantage) ||
      hasCondition(target, 'restrained')
    )) ||
    (target.exhaustion || 0) >= 3) ||
    Boolean(skill.saveDisadvantage);
  const firstDie = rollD20ForUnit(target, `${statKey.toUpperCase()} 豁免`);
  const secondDie = hasSaveAdvantage !== hasSaveDisadvantage
    ? rollD20ForUnit(target, `${statKey.toUpperCase()} 豁免`)
    : firstDie;
  const die = hasSaveAdvantage && !hasSaveDisadvantage
    ? Math.max(firstDie, secondDie)
    : hasSaveDisadvantage && !hasSaveAdvantage
      ? Math.min(firstDie, secondDie)
      : firstDie;
  const statMod = (target.stats && typeof target.stats[statKey] === 'number') ? target.stats[statKey] : 0;
  const blessVal = target.statuses.some(s => s.blessDice) ? rollDie(4) : 0;
  const inspireIdx = target.statuses.findIndex(s => s.inspireDice);
  const inspireVal = inspireIdx >= 0 ? rollDie(6) : 0;
  if (inspireIdx >= 0) target.statuses.splice(inspireIdx, 1);
  const effectiveCover = statKey === 'dex' ? coverBonus : 0;
  const total = die + statMod + effectiveCover + blessVal + inspireVal;
  const autoFail = (statKey === 'str' || statKey === 'dex') &&
    (hasCondition(target, 'paralyzed') ||
      hasCondition(target, 'petrified') ||
      hasCondition(target, 'stunned') ||
      hasCondition(target, 'unconscious') ||
      target.statuses.some(status => status[`${statKey}SaveAutoFail`]));
  const saved = !autoFail && total >= dc;
  const isPlayerTarget = target.faction === 'player';
  const isPlayerCaster = caster.faction === 'player';

  let dmg = 0;
  let dmgFormula = '';
  if ((skill.diceCount || 0) > 0) {
    const diceRes = sharedDamage || rollDiceSet(skill.diceCount, skill.diceSides || 6);
    const rolled = diceRes.total + (skill.dmgMod || 0);
    dmgFormula = `${skill.diceCount}d${skill.diceSides || 6}(${diceRes.rolls.join('+')})${skill.dmgMod ? `+${skill.dmgMod}` : ''}`;
    dmg = saved ? (skill.halfOnSave ? Math.floor(rolled / 2) : 0) : rolled;
    if (dmg > 0) {
      const spellMeta = !skill.isCantrip
        ? { spellLevel: skill.slotLevel || skill.spellLevel || 0, spellSchool: skill.spellSchool || null }
        : {};
      applyDamageToUnit(caster, target, dmg, skill.dmgType || '法術', false, `《${skill.name}》`, spellMeta);
    }
  }

  const statusToApply = skill.applyStatusOnFail || skill.applyStatus;
  if (!saved && statusToApply && target.hp > 0 && !target.isDead) {
    target.statuses = target.statuses.filter(s => s.id !== statusToApply.id);
    target.statuses.push({
      ...statusToApply,
      saveDc: dc,
      saveStat: statKey,
      concentration: Boolean(skill.concentration),
      sourceUid: caster.uid
    });
    if (isIncapacitated(target)) endConcentration(target);
    spawnFloatingText(target.x, target.y, statusToApply.name, 'text-purple-300');
  } else if (saved && dmg === 0) {
    spawnFloatingText(target.x, target.y, '豁免成功', 'text-sky-300');
  }
  if (!saved && target.hp > 0 && !target.isDead) {
    const pushDistance = statusToApply?.pushDistance || skill.pushDistance || 0;
    if (pushDistance > 0) {
      const dx = Math.sign(target.x - caster.x);
      const dy = Math.sign(target.y - caster.y);
      let pushedSteps = 0;
      for (let step = 0; step < pushDistance; step++) {
        const nx = target.x + dx;
        const ny = target.y + dy;
        if (nx < 0 || nx >= BOARD_SIZE || ny < 0 || ny >= BOARD_SIZE || isPillar(nx, ny) || getOccupyingUnitAt(nx, ny)) break;
        target.x = nx;
        target.y = ny;
        pushedSteps += 1;
      }
      if (pushedSteps > 0) {
        spawnFloatingText(target.x, target.y, `擊退 ${pushedSteps} 格`, 'text-amber-300');
        addCombatLog(
          `<span class="text-amber-300 font-bold">💨【${target.name}】</span>豁免失敗，被沿直線擊退 ${pushedSteps} 格！`,
          'border-amber-400 bg-slate-900/75'
        );
        triggerZoneEffectsOnUnit(target, '被擊退踏入領域');
      }
    }
  }

  const targetSaveBreakdown = [
    `1d20(${die})`,
    statMod >= 0 ? `+${statMod}` : `${statMod}`,
    effectiveCover ? `+掩體(${effectiveCover})` : '',
    blessVal ? `+祝福1d4(${blessVal})` : '',
    inspireVal ? `+激勵1d6(${inspireVal})` : ''
  ].filter(Boolean).join(' ');

  updateD20Display(
    isPlayerTarget ? die : total,
    `${target.name} · ${statKey.toUpperCase()} 豁免 (DC ${dc})`,
    isPlayerTarget ? `${targetSaveBreakdown} = ${total}` : `豁免總和結果：${total} vs DC ${dc}`,
    saved ? `豁免成功${dmg > 0 ? `（減半受 ${dmg} 傷）` : '（完全閃過）'}` : `豁免失敗！${dmg > 0 ? `受 ${dmg} 傷` : '陷入負面狀態'}`,
    !saved,
    saved
  );

  const saveText = isPlayerTarget
    ? `<code class="text-sky-200">${targetSaveBreakdown}</code> = <b>${total}</b>`
    : `豁免結果 <b>${total}</b>`;
  const dmgText = dmg > 0
    ? (isPlayerCaster && dmgFormula ? `，傷害：<code class="text-amber-200">${dmgFormula}</code>${saved ? '÷2' : ''} = <b>${dmg}</b> 點${skill.dmgType || ''}傷` : `，造成 <b>${dmg}</b> 點${skill.dmgType || ''}傷`)
    : '';

  addCombatLog(
    `<span class="text-purple-300 font-bold">✨【${caster.name}】</span>《${skill.name}》➔【${target.name}】${statKey.toUpperCase()}豁免 ${saveText} vs DC ${dc}（${saved ? '成功' : '失敗'}）${dmgText}。`,
    'border-purple-400 bg-slate-900/75'
  );

  return { saved, total, dc, damage: dmg };
}

export function skillOrName(spec) {
  return spec && spec.name ? spec.name : '攻擊';
}

function endConcentration(unit) {
  unit.concentratingOn = null;
  battleState.units.forEach(other => {
    const losesProne = other.statuses.some(status =>
      status.sourceUid === unit.uid && status.concentration && status.prone
    );
    other.statuses = other.statuses.filter(status => status.sourceUid !== unit.uid || !status.concentration);
    if (losesProne) applyProneCondition(other);
  });
  battleState.activeZones = battleState.activeZones.filter(zone => zone.casterUid !== unit.uid);
}

export function getEffectiveAC(unit) {
  if (!unit) return 0;
  const acBonus = unit.statuses.reduce((sum, status) => sum + (status.acBonus || 0), 0);
  const mageArmorAC = unit.statuses.some(status => status.mageArmor) || unit.draconicResilience
    ? 13 + (unit.stats?.dex || 0)
    : unit.ac;
  return Math.max(unit.ac, mageArmorAC) + (unit.equipmentBonuses?.acBonus || 0) + acBonus;
}

export async function executePlayerAbilityOnTile(unit, tx, ty) {
  const mode = battleState.selectedActionMode;
  if (!mode) return;

  if (mode === 'extra_attack') {
    const target = getUnitAt(tx, ty);
    if (!unit.extraAttackPending || !target || target.faction === unit.faction ||
      !battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty)) return;
    unit.extraAttackPending = Math.max(0, (unit.extraAttackPending || 0) - 1);
    addCombatLog(
      `<span class="text-amber-300 font-bold">⚔️【${unit.name}】</span>發動《額外攻擊》，對【${target.name}】進行一次額外武器攻擊。`,
      'border-amber-400 bg-amber-950/25'
    );
    await resolveSingleAttack(unit, target, {
      ...unit.basicAttack,
      name: `${unit.basicAttack.name}（額外攻擊）`
    }, false, false);
    finishPlayerStep(unit);
    return;
  }

  if (mode === 'offhand_attack') {
    const target = getUnitAt(tx, ty);
    if (!canUseOffhandAttack(unit) || !target ||
      target.faction === unit.faction ||
      !battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty)) return;
    unit.hasBonusAction = false;
    unit.offhandAttackPending = false;
    addCombatLog(
      `<span class="text-amber-300 font-bold">⚔️【${unit.name}】</span>消耗附贈動作以副手《${unit.offhandAttack.name}》攻擊【${target.name}】。`,
      'border-amber-400 bg-amber-950/25'
    );
    await resolveSingleAttack(unit, target, unit.offhandAttack, false, false);
    finishPlayerStep(unit);
    return;
  }

  if (mode === 'basic') {
    const target = getUnitAt(tx, ty);
    if (!unit.hasAction || !target || target.faction === unit.faction) return;
    unit.hasAction = false;
    unit.attackActionUsedThisTurn = !unit.basicAttack.isRangedSpell;
    if (isLightMeleeWeaponAttack(unit.basicAttack)) {
      unit.mainHandLightAttackUsedThisTurn = true;
    }
    unit.offhandAttackPending = Boolean(
      unit.mainHandLightAttackUsedThisTurn &&
      isLightMeleeWeaponAttack(unit.offhandAttack) &&
      unit.hasBonusAction
    );
    if (unit.extraAttack) unit.extraAttackPending = (unit.extraAttackPending || 0) + 1;
    battleState.moveAnchorPos = { x: unit.x, y: unit.y };
    battleState.moveAnchorMove = unit.remainingMove;
    const result = await resolveSingleAttack(unit, target, unit.basicAttack, false, false);
    if (result.hit && unit.basicAttack.isWildWolfBite && target.hp > 0 && !target.isDead) {
      applySavingEffectOnTarget(unit, target, {
        name: '恐狼撲咬',
        saveStat: 'str',
        saveDc: 13,
        diceCount: 0,
        applyStatus: { id: 'prone', name: '倒地', duration: 1, prone: true, attackDisadvantage: true }
      });
    }
    finishPlayerStep(unit);
    return;
  }

  if (mode.startsWith('consumable:')) {
    const itemId = mode.slice('consumable:'.length);
    const item = CONSUMABLES[itemId];
    if (!item || item.id !== 'scroll_fireball' || !canUseCampaignConsumable(unit, itemId)) return;
    if (!battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty)) return;
    const undoDiceCount = beginActionUndoCapture();
    campaignState.consumables[itemId] -= 1;
    unit.hasAction = false;
    unit.leveledSpellCastThisTurn = true;
    battleState.moveAnchorPos = { x: unit.x, y: unit.y };
    battleState.moveAnchorMove = unit.remainingMove;
    const spell = { ...item, type: 'aoe_save', name: item.name, isSpell: true, spellLevel: 3, spellSchool: 'evocation' };
    const area = getAffectedTilesForAoe(unit, spell, tx, ty);
    const sharedDamage = rollDiceSet(spell.diceCount, spell.diceSides);
    addCombatLog(
      `<span class="text-orange-300 font-bold">📜【${unit.name}】</span>使用《${item.name}》，施放 6d6 火焰爆發！`,
      'border-orange-400 bg-orange-950/25'
    );
    area.forEach(point => {
      const target = getUnitAt(point.x, point.y);
      if (target && target.uid !== unit.uid) {
        applySavingEffectOnTarget(unit, target, spell, 0, sharedDamage);
      }
    });
    finishPlayerStep(unit);
    finishActionUndoCapture(undoDiceCount);
    return;
  }

  if (!mode.startsWith('skill:')) return;
  const skillId = mode.slice(6);
  let skill = unit.skills.find(s => s.id === skillId);
  if (!skill) return;
  skill = applyWarlockUpcast(unit, skill);

  if (skill.maneuverAllyAttack) {
    const selection = battleState.multiSelectState?.skillId === skill.id
      ? battleState.multiSelectState
      : null;
    if (!selection) {
      if (!canUseSkill(unit, skill) ||
        !battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty)) return;
      const ally = getUnitAt(tx, ty);
      if (!ally || ally.faction !== unit.faction || ally.uid === unit.uid ||
        !ally.hasReaction || isIncapacitated(ally)) return;
      battleState.multiSelectState = { skillId: skill.id, allyUid: ally.uid };
      battleState.validTargetTiles = computeValidTargetTiles(unit, mode);
      document.getElementById('board-hint').innerHTML =
        `<i class="fa-solid fa-people-group text-amber-300"></i> <b>${skill.name}</b>：${ally.name} 已準備以反應攻擊，請選擇其近戰觸及範圍內的敵人。`;
      renderAllBattleUI();
      return;
    }

    const ally = battleState.units.find(candidate => candidate.uid === selection.allyUid);
    const target = getUnitAt(tx, ty);
    if (!canUseSkill(unit, skill) || !ally || !target ||
      target.faction === unit.faction ||
      !battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty)) return;

    battleState.multiSelectState = null;
    ally.hasReaction = false;
    consumeSkillResources(unit, skill);
    battleState.moveAnchorPos = { x: unit.x, y: unit.y };
    battleState.moveAnchorMove = unit.remainingMove;
    addCombatLog(
      `<span class="text-amber-300 font-bold">📣【${unit.name}】</span>發動《${skill.name}》，消耗一次攻擊、附贈動作及卓越骰，命令【${ally.name}】以反應攻擊【${target.name}】！`,
      'border-amber-400 bg-amber-950/30'
    );
    await resolveSingleAttack(ally, target, {
      ...ally.basicAttack,
      name: `${ally.basicAttack.name}（指揮官突擊）`,
      extraDice: { count: 1, sides: skill.superiorityDieSides || 8 }
    }, false, false);
    finishPlayerStep(unit);
    return;
  }

  if (skill.maneuverAllyMove && battleState.multiSelectState?.skillId === skill.id) {
    const selection = battleState.multiSelectState;
    if (selection.phase === 'ally') {
      const ally = getUnitAt(tx, ty);
      if (!ally || ally.uid === unit.uid || ally.faction !== unit.faction ||
        !battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty)) return;
      const reachableTiles = computeReachableTiles(ally, Math.floor(ally.move / 2));
      if (reachableTiles.length === 0) {
        showToast(`${ally.name} 沒有可移動的空格。`);
        return;
      }
      selection.phase = 'move';
      selection.allyUid = ally.uid;
      battleState.selectedActionMode = 'maneuver_ally_move';
      battleState.reachableTiles = reachableTiles;
      battleState.validTargetTiles = [];
      document.getElementById('board-hint').innerHTML =
        `<i class="fa-solid fa-person-walking-arrow-right text-amber-300"></i> <b>${ally.name}</b>：選擇移動至藍色格子（最多 ${Math.floor(ally.move / 2)} 格；不會受到【${selection.targetName}】借機攻擊）。`;
      renderAllBattleUI();
      return;
    }
  }

  if (skill.maneuverSweep && battleState.multiSelectState?.skillId === skill.id &&
    battleState.multiSelectState.phase === 'sweep') {
    const selection = battleState.multiSelectState;
    const secondTarget = getUnitAt(tx, ty);
    if (!secondTarget || !battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty) ||
      !spendManeuverDie(unit, skill)) return;
    const attackRoll = selection.attackRoll;
    const cover = evaluateLineAndCover(unit.x, unit.y, secondTarget.x, secondTarget.y);
    const targetAc = getEffectiveAC(secondTarget) + cover.coverBonus;
    const hit = attackRoll.natural !== 1 &&
      (attackRoll.natural >= (unit.critMin || 20) || attackRoll.total >= targetAc);
    if (hit) {
      const damage = rollDie(skill.superiorityDieSides || 8);
      const applied = applyDamageToUnit(unit, secondTarget, damage, skill.dmgType || '揮砍', false, `《${skill.name}》`);
      spawnFloatingText(secondTarget.x, secondTarget.y, `-${applied}`, 'text-rose-300');
      addCombatLog(
        `<span class="text-amber-300 font-bold">⚔️【${unit.name}】</span>《${skill.name}》沿用原攻擊檢定 ${attackRoll.total} 命中【${secondTarget.name}】（AC ${targetAc}），卓越骰造成 <b>${applied}</b> 點${skill.dmgType || '武器'}傷害。`,
        'border-amber-400 bg-amber-950/25'
      );
    } else {
      addCombatLog(
        `<span class="text-slate-300">【${secondTarget.name}】避開《${skill.name}》的橫掃攻擊（沿用原攻擊檢定 ${attackRoll.total}，AC ${targetAc}）。</span>`,
        'border-slate-700 bg-slate-900/60'
      );
    }
    battleState.multiSelectState = null;
    finishPlayerStep(unit);
    return;
  }

  if (skill.maneuverAllyMove && battleState.multiSelectState?.skillId !== skill.id) {
    const target = getUnitAt(tx, ty);
    if (!target || target.faction === unit.faction) return;
    consumeSkillResources(unit, skill, { deferSuperiority: true });
    if (!skill.isBonusAction && isLightMeleeWeaponAttack(unit.basicAttack) && skill.isWeaponAttack) {
      unit.mainHandLightAttackUsedThisTurn = true;
      unit.offhandAttackPending = Boolean(isLightMeleeWeaponAttack(unit.offhandAttack) && unit.hasBonusAction);
    }
    const result = await resolveSingleAttack(unit, target, skill, false, false);
    if (!result.hit) {
      finishPlayerStep(unit);
      return;
    }
    if (!spendManeuverDie(unit, skill)) {
      finishPlayerStep(unit);
      return;
    }
    battleState.multiSelectState = {
      skillId: skill.id,
      phase: 'ally',
      targetUid: target.uid,
      targetName: target.name
    };
    battleState.validTargetTiles = computeValidTargetTiles(unit, mode);
    document.getElementById('board-hint').innerHTML =
      `<i class="fa-solid fa-person-walking-arrow-right text-amber-300"></i> <b>${skill.name}</b>：攻擊命中；選擇一名可反應的盟友，讓其移動最多半速且不受被攻擊目標的借機攻擊。`;
    renderAllBattleUI();
    return;
  }

  if (skill.maneuverSweep && battleState.multiSelectState?.skillId !== skill.id) {
    const target = getUnitAt(tx, ty);
    if (!target || target.faction === unit.faction) return;
    consumeSkillResources(unit, skill, { deferSuperiority: true });
    if (!skill.isBonusAction && isLightMeleeWeaponAttack(unit.basicAttack) && skill.isWeaponAttack) {
      unit.mainHandLightAttackUsedThisTurn = true;
      unit.offhandAttackPending = Boolean(isLightMeleeWeaponAttack(unit.offhandAttack) && unit.hasBonusAction);
    }
    const result = await resolveSingleAttack(unit, target, skill, false, false);
    if (!result.hit) {
      finishPlayerStep(unit);
      return;
    }
    const validTargets = getSweepingAttackTargets(unit, target.x, target.y, skill.range || 1);
    if (validTargets.length === 0) {
      finishPlayerStep(unit);
      return;
    }
    battleState.multiSelectState = {
      skillId: skill.id,
      phase: 'sweep',
      primaryX: target.x,
      primaryY: target.y,
      attackRoll: result.attackRoll
    };
    battleState.validTargetTiles = validTargets;
    document.getElementById('board-hint').innerHTML =
      `<i class="fa-solid fa-arrows-left-right text-amber-300"></i> <b>${skill.name}</b>：攻擊命中；選擇原目標 5 呎內、且在你觸及範圍內的另一名敵人。`;
    renderAllBattleUI();
    return;
  }

  if (skill.type === 'rally') {
    const ally = getUnitAt(tx, ty);
    if (!ally || ally.faction !== unit.faction || ally.uid === unit.uid ||
      ally.hp <= 0 || !battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty)) return;
    const undoDiceCount = beginActionUndoCapture();
    consumeSkillResources(unit, skill);
    const roll = rollDie(skill.diceSides || 8);
    const granted = Math.max(0, roll + (unit.stats?.cha || 0));
    const previousTempHp = ally.tempHp || 0;
    ally.tempHp = Math.max(previousTempHp, granted);
    const gained = ally.tempHp - previousTempHp;
    spawnFloatingText(ally.x, ally.y, gained ? `+${gained} 暫時 HP` : `${previousTempHp} 暫時 HP`, 'text-cyan-300');
    addCombatLog(
      `<span class="text-cyan-300 font-bold">💪【${unit.name}】</span>使用《${skill.name}》鼓舞【${ally.name}】，擲出 d8(${roll}) + 魅力調整值 ${(unit.stats?.cha || 0) >= 0 ? '+' : ''}${unit.stats?.cha || 0}，${gained ? `獲得 ${gained} 點暫時 HP` : `保留較高的 ${previousTempHp} 點暫時 HP`}。`,
      'border-cyan-400 bg-cyan-950/25'
    );
    finishPlayerStep(unit);
    finishActionUndoCapture(undoDiceCount);
    return;
  }

  if (skill.type === 'evasive_footwork') {
    if (tx !== unit.x || ty !== unit.y) return;
    const undoDiceCount = beginActionUndoCapture();
    consumeSkillResources(unit, skill);
    const acBonus = rollDie(skill.diceSides || 8);
    unit.statuses = unit.statuses.filter(status => status.id !== 'evasive_footwork');
    unit.statuses.push({
      id: 'evasive_footwork',
      name: '閃避步法',
      duration: 1,
      acBonus,
      expiresAfterMovement: true
    });
    addCombatLog(
      `<span class="text-amber-300 font-bold">🏃【${unit.name}】</span>發動《${skill.name}》，消耗卓越骰擲出 ${acBonus}，本次移動期間 AC +${acBonus}。`,
      'border-amber-400 bg-amber-950/25'
    );
    selectActionMode('move', true);
    finishActionUndoCapture(undoDiceCount);
    return;
  }

  if (skill.type === 'multi_buff' && battleState.multiSelectState?.skillId === skill.id) {
    const target = getUnitAt(tx, ty);
    if (!target || target.faction !== unit.faction) return;
    const selection = battleState.multiSelectState;
    if (selection.targetUids.includes(target.uid)) return;
    selection.targetUids.push(target.uid);
    const selectedNames = selection.targetUids
      .map(uid => battleState.units.find(candidate => candidate.uid === uid)?.name)
      .filter(Boolean);
    const maximum = skill.targetCount || 3;
    if (selection.targetUids.length >= maximum) {
      confirmMultiBuffSelection();
      return;
    }
    battleState.validTargetTiles = computeValidTargetTiles(unit, mode);
    document.getElementById('board-hint').innerHTML =
      `<i class="fa-solid fa-hands-praying text-emerald-300"></i> <b>${skill.name}</b>：已選 ${selectedNames.map(name => `【${name}】`).join('、')}（${selection.targetUids.length}/${maximum}）。` +
      `<button type="button" onclick="confirmMultiBuffSelection()" class="ml-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white">完成選取</button> 請繼續選擇，或完成施法。`;
    renderAllBattleUI();
    return;
  }

  if (battleState.multiSelectState && battleState.multiSelectState.skillId === skill.id) {
    const multiSelectState = battleState.multiSelectState;
    if (battleState.multiSelectState.dmgType) {
      skill = { ...skill, dmgType: battleState.multiSelectState.dmgType };
    }
    const target2 = getUnitAt(tx, ty);
    if (!target2 || target2.faction === unit.faction) return;
    battleState.multiSelectState = null;

    if (skill.type === 'twinned_attack') {
      await resolveSingleAttack(unit, target2, { ...skill, name: `${skill.name} (第2球)` }, false, false);
    } else if (skill.type === 'monk_flurry') {
      const hit2 = await resolveSingleAttack(unit, target2, { ...skill, name: `${skill.name} (第2拳)` }, false, false);
      if (hit2.hit && target2.hp > 0 && !target2.isDead) {
        applyOpenHandTechnique(unit, target2, skill);
      }
    } else if (skill.type === 'multi_attack') {
      await resolveSingleAttack(unit, target2, { ...skill, name: `${skill.name}（射線）` }, false, false);
      multiSelectState.remaining -= 1;
      if (multiSelectState.remaining > 0 && !checkBattleOutcome()) {
        battleState.multiSelectState = multiSelectState;
        battleState.validTargetTiles = computeValidTargetTiles(unit, mode);
        document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-burst text-amber-300"></i> <b>${skill.name}</b>：請選擇下一道射線目標（剩餘 ${multiSelectState.remaining} 道）。`;
        renderAllBattleUI();
        return;
      }
    }
    battleState.multiSelectState = null;
    finishPlayerStep(unit);
    return;
  }

  if (skill.damageChoices) {
    const selectedDamage = window.prompt(`選擇傷害類型：${skill.damageChoices.join('、')}`, skill.dmgType);
    if (!skill.damageChoices.includes(selectedDamage)) return;
    skill = { ...skill, dmgType: selectedDamage };
  }

  if (!canUseSkill(unit, skill)) return;

  if (skill.type === 'multi_buff') {
    const target = getUnitAt(tx, ty);
    if (!target || target.faction !== unit.faction) return;
    consumeSkillResources(unit, skill);
    battleState.multiSelectState = { skillId: skill.id, targetUids: [target.uid] };
    const maximum = skill.targetCount || 3;
    if (maximum === 1) {
      confirmMultiBuffSelection();
      return;
    }
    battleState.validTargetTiles = computeValidTargetTiles(unit, mode);
    document.getElementById('board-hint').innerHTML =
      `<i class="fa-solid fa-hands-praying text-emerald-300"></i> <b>${skill.name}</b>：已選【${target.name}】（1/${maximum}）。` +
      `<button type="button" onclick="confirmMultiBuffSelection()" class="ml-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white">完成選取</button> 請繼續選擇，或完成施法。`;
    renderAllBattleUI();
    return;
  }

  if (skill.type === 'teleport') {
    consumeSkillResources(unit, skill);
    unit.x = tx;
    unit.y = ty;
    battleState.moveAnchorPos = { x: unit.x, y: unit.y };
    battleState.moveAnchorMove = unit.remainingMove;
    playSfx('heal');
    spawnFloatingText(tx, ty, '迷蹤瞬移！', 'text-purple-300');
    addCombatLog(`<span class="text-purple-300 font-bold">🌫️【${unit.name}】</span>施放《${skill.name}》，瞬間移動至 (${tx + 1}, ${ty + 1})！`, 'border-purple-400 bg-slate-900/75');
    triggerZoneEffectsOnUnit(unit, '瞬移踏入領域');
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'minor_conjuration') {
    if (isPillar(tx, ty) || getOccupyingUnitAt(tx, ty) ||
      !battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty)) return;
    consumeSkillResources(unit, skill);
    const previous = battleState.pillars.find(p => p.conjuredByUid === unit.uid);
    battleState.pillars = battleState.pillars.filter(p => p.conjuredByUid !== unit.uid);
    battleState.pillars.push({
      x: tx,
      y: ty,
      isConjuredObstacle: true,
      conjuredByUid: unit.uid,
      conjuredByName: unit.name,
      name: '微型召喚障礙物'
    });
    playSfx('heal');
    spawnFloatingText(tx, ty, '召喚掩體！', 'text-sky-300');
    addCombatLog(
      `<span class="text-sky-300 font-bold">🧊【${unit.name}】</span>發動《${skill.name}》，在 (${tx + 1}, ${ty + 1}) 召喚中型障礙物（阻擋移動並提供半掩體 +2 AC）${previous ? '；先前的召喚物已消散' : ''}。`,
      'border-sky-400 bg-slate-900/75'
    );
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'heal' || skill.type === 'flat_heal' || skill.type === 'lay_on_hands') {
    const ally = battleState.units.find(u => u.faction === 'player' && !u.isDead && u.x === tx && u.y === ty);
    if (!ally) return;
    if (skill.type === 'lay_on_hands') {
      const requested = Number(window.prompt(`聖療池剩餘 ${unit.resourcePool.current} 點。輸入要恢復的 HP：`, String(Math.min(5, unit.resourcePool.current))));
      if (!Number.isInteger(requested) || requested < 1 || requested > unit.resourcePool.current) return;
      unit.resourcePool.current -= requested;
      unit.hasAction = false;
      applyHealToUnit(unit, ally, requested, skill.name);
      finishPlayerStep(unit);
      return;
    }
    consumeSkillResources(unit, skill);
    const healAmount = skill.type === 'flat_heal'
      ? (skill.flatHeal || 10)
      : rollDiceSet(skill.diceCount || 1, skill.diceSides || 4).total + (skill.healMod || 3);
    applyHealToUnit(unit, ally, healAmount, skill.name);
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'buff') {
    const target = getUnitAt(tx, ty);
    const validTarget = skill.targetSelfOrEnemy
      ? target && (target.uid === unit.uid || target.faction !== unit.faction)
      : target && target.faction === unit.faction;
    if (!validTarget) return;
    if (skill.applyStatus?.mageArmor && target.wearsArmor) {
      showToast('法師護甲只能施放於未穿著護甲的自願生物。');
      return;
    }
    consumeSkillResources(unit, skill);
    if (skill.applyStatus) {
      target.statuses = target.statuses.filter(s => s.id !== skill.applyStatus.id);
      target.statuses.push({ ...skill.applyStatus, concentration: Boolean(skill.concentration), sourceUid: unit.uid });
      if (skill.applyStatus.tempHp) {
        target.tempHp = Math.max(target.tempHp || 0, skill.applyStatus.tempHp);
      }
      if (skill.applyStatus.moveBonus) {
        target.remainingMove = Math.min(
          target.move + skill.applyStatus.moveBonus,
          (target.remainingMove || 0) + skill.applyStatus.moveBonus
        );
      }
      playSfx('heal');
      spawnFloatingText(target.x, target.y, skill.applyStatus.name, 'text-amber-300');
      addCombatLog(`<span class="text-amber-300 font-bold">✨【${unit.name}】</span>對【${target.name}】施放《${skill.name}》（${skill.applyStatus.name}，${formatStatusDuration(skill.applyStatus)}）！`, 'border-amber-400 bg-slate-900/75');
    }

    /* 奧術守護：防護學派施放1環或更高防護法術（buff）時創建/恢復護盾 */
    triggerArcaneWardOnCast(unit, skill);

    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'dispel_magic') {
    const target = getUnitAt(tx, ty);
    if (!target || (!skill.targetAny && !skill.targetEnemy && target.faction !== unit.faction) ||
      (skill.targetEnemy && target.faction === unit.faction) ||
      (skill.targetSelfOrAlly && target.faction !== unit.faction)) return;
    const statusIndex = target.statuses.findIndex(status =>
      status.concentration || status.sourceUid || status.magical
    );
    if (statusIndex < 0) {
      showToast(`【${target.name}】沒有可解除的魔法效果。`);
      return;
    }
    const [removedStatus] = target.statuses.splice(statusIndex, 1);
    const statusCaster = battleState.units.find(candidate => candidate.uid === removedStatus.sourceUid);
    if (statusCaster?.concentratingOn?.name === removedStatus.name) endConcentration(statusCaster);
    consumeSkillResources(unit, skill);
    triggerArcaneWardOnCast(unit, skill);
    addCombatLog(
      `<span class="text-sky-300 font-bold">✨【${unit.name}】</span>施放《${skill.name}》，解除【${target.name}】身上的《${removedStatus.name}》。`,
      'border-sky-400 bg-slate-900/75'
    );
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'spiritual_weapon') {
    const target = getUnitAt(tx, ty);
    if (!target || target.faction === unit.faction) return;
    const active = unit.statuses.some(s => s.id === 'spiritual_weapon');
    if (!active) {
      consumeSkillResources(unit, skill);
      unit.statuses.push({ id: 'spiritual_weapon', name: '靈體武器', duration: 10, sourceUid: unit.uid });
    } else {
      unit.hasBonusAction = false;
      battleState.moveAnchorPos = { x: unit.x, y: unit.y };
      battleState.moveAnchorMove = unit.remainingMove;
    }
    await resolveSingleAttack(unit, target, skill, false, false);
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'aoe_buff') {
    consumeSkillResources(unit, skill);
    triggerArcaneWardOnCast(unit, skill);
    const area = getAffectedTilesForAoe(unit, skill, tx, ty);
    const blessedNames = [];
    area.forEach(pt => {
      const ally = getUnitAt(pt.x, pt.y);
      if (ally && ally.faction === unit.faction && skill.applyStatus) {
        ally.statuses = ally.statuses.filter(s => s.id !== skill.applyStatus.id);
        ally.statuses.push({ ...skill.applyStatus, concentration: Boolean(skill.concentration), sourceUid: unit.uid });
        spawnFloatingText(ally.x, ally.y, '祝福 +1d4', 'text-emerald-300');
        blessedNames.push(ally.name);
      }
    });
    playSfx('heal');
    addCombatLog(`<span class="text-emerald-300 font-bold">🌟【${unit.name}】</span>施放《${skill.name}》，為【${blessedNames.join('、') || '範圍內友軍'}】加持祝福（${formatStatusDuration(skill.applyStatus)}）！`, 'border-emerald-400 bg-emerald-950/25');
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'aoe_save') {
    consumeSkillResources(unit, skill);
    triggerArcaneWardOnCast(unit, skill);
    const area = getAffectedTilesForAoe(unit, skill, tx, ty);
    const sharedDamage = skill.diceCount > 0
      ? rollDiceSet(skill.diceCount, skill.diceSides || 6)
      : null;

    let activeZone = null;
    if (skill.persistentZone) {
      activeZone = {
        id: `zone_${Date.now()}_${Math.random()}`,
        type: skill.persistentZone,
        name: skill.name,
        casterUid: unit.uid,
        casterName: unit.name,
        spellLevel: skill.slotLevel || skill.spellLevel || 0,
        spellSchool: skill.spellSchool || null,
        saveDc: skill.saveDc || 13,
        saveStat: skill.saveStat,
        duration: skill.zoneDuration || 3,
        diceCount: skill.diceCount,
        diceSides: skill.diceSides,
        dmgType: skill.dmgType,
        applyStatus: skill.applyStatus,
        tiles: area.filter(pt => !isPillar(pt.x, pt.y)),
        triggeredThisRound: {}
      };
      battleState.activeZones.push(activeZone);
    }

    addCombatLog(
      `<span class="text-purple-300 font-bold">🔥【${unit.name}】</span>施放範圍法術《${skill.name}》（${getAoeShapeLabel(skill.aoeShape)}${skill.persistentZone ? ` · 地形持續 ${skill.zoneDuration || 3} 輪` : ''}）！`,
      'border-purple-400 bg-purple-950/25'
    );
    area.forEach(pt => {
      const victim = getUnitAt(pt.x, pt.y);
      if (victim && victim.uid !== unit.uid && skill.persistentZone !== 'moonbeam' &&
        !['cloud_daggers', 'flaming_sphere'].includes(skill.persistentZone)) {
        if (['darkness', 'fog_cloud'].includes(skill.persistentZone)) {
          if (skill.applyStatus && !victim.statuses.some(status =>
            status.id === skill.applyStatus.id && status.sourceUid === unit.uid
          )) {
            victim.statuses.push({
              ...skill.applyStatus,
              duration: 1,
              concentration: true,
              sourceUid: unit.uid
            });
          }
        } else {
          const cov = (skill.ignoreCover ||
            ['cone15', 'cone30', 'cube15_self', 'line30', 'line60', 'line100'].includes(skill.aoeShape))
            ? { coverBonus: 0 }
            : evaluateLineAndCover(unit.x, unit.y, victim.x, victim.y);
          applySavingEffectOnTarget(unit, victim, skill, cov.coverBonus || 0, sharedDamage);
        }
      }
    });
    if ((skill.diceCount || 0) > 0) {
      const shattered = battleState.pillars.filter(p =>
        p.isConjuredObstacle && area.some(pt => pt.x === p.x && pt.y === p.y)
      );
      if (shattered.length > 0) {
        battleState.pillars = battleState.pillars.filter(p => !shattered.includes(p));
        shattered.forEach(obstacle => {
          addCombatLog(
            `<span class="text-slate-400">🧊 位於 (${obstacle.x + 1}, ${obstacle.y + 1}) 的《${obstacle.name}》因承受範圍傷害而消散。</span>`,
            'border-slate-700 bg-slate-900/60'
          );
        });
      }
    }
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'aoe_attack') {
    consumeSkillResources(unit, skill);
    const area = getAffectedTilesForAoe(unit, skill, tx, ty);
    for (const pt of area) {
      const victim = getUnitAt(pt.x, pt.y);
      if (victim && victim.uid !== unit.uid) {
        await resolveSingleAttack(unit, victim, skill, false, false);
      }
    }
    finishPlayerStep(unit);
    return;
  }

  const target = getUnitAt(tx, ty);
  if (!target || target.faction === unit.faction) return;

  if (skill.type === 'divine_smite') {
    if (target.uid !== unit.lastAttackHitTargetUid || !unit.attackActionUsedThisTurn ||
      !unit.lastAttackCanSmite || unit.divineSmiteUsedAttackSequence === unit.lastAttackSequence) return;
    unit.divineSmiteUsedAttackSequence = unit.lastAttackSequence;
    consumeSkillResources(unit, skill);
    const diceCount = (skill.extraDice?.count || 2) * (unit.lastAttackWasCrit ? 2 : 1);
    const extraRoll = rollDiceSet(diceCount, skill.extraDice?.sides || 8);
    const bonusUndeadOrFiend = target.creatureType === 'undead' || target.creatureType === 'fiend';
    const bonusRoll = bonusUndeadOrFiend
      ? rollDiceSet(unit.lastAttackWasCrit ? 2 : 1, skill.extraDice?.sides || 8)
      : { total: 0, rolls: [] };
    const radiantDamage = extraRoll.total + bonusRoll.total;
    applyDamageToUnit(unit, target, radiantDamage, skill.extraDmgType || '光耀', false, `《${skill.name}》`);
    addCombatLog(
      `<span class="text-amber-300 font-bold">☀️【${unit.name}】</span>消耗 1 環法術位發動《${skill.name}》，額外造成 <b>${radiantDamage}</b> 點光耀傷害${bonusUndeadOrFiend ? '（對不死生物／邪魔加成）' : ''}。`,
      'border-amber-400 bg-amber-950/25'
    );
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'auto_hit') {
    consumeSkillResources(unit, skill);
    let sum = 0;
    const parts = [];
    for (let i = 0; i < (skill.missiles || 3); i++) {
      const r = rollDie(skill.diceSides || 4) + (skill.dmgMod || 1);
      sum += r;
      parts.push(r);
    }
    const applied = applyDamageToUnit(unit, target, sum, skill.dmgType || '力場', false, `《${skill.name}》`, {
      spellLevel: skill.slotLevel || skill.spellLevel || 0,
      spellSchool: skill.spellSchool || null
    });
    updateD20Display(sum, `${unit.name} · ${skill.name}`, `3 枚必中飛彈：[${parts.join(' + ')}] = ${sum}`, `必中造成 ${applied} 點力場傷害`, true, false);
    addCombatLog(`<span class="text-purple-300 font-bold">✨【${unit.name}】</span>施放《${skill.name}》，3 枚力場飛彈（<code class="text-amber-200">${parts.join('+')}</code>）必中【${target.name}】，造成 <b>${applied}</b> 點力場傷害！`, 'border-purple-400 bg-slate-900/80');
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'multi_attack') {
    consumeSkillResources(unit, skill);
    await resolveSingleAttack(unit, target, { ...skill, name: `${skill.name}（第 1 道射線）` }, false, false);
    const remaining = (skill.rays || 3) - 1;
    if (remaining > 0 && !checkBattleOutcome()) {
      battleState.multiSelectState = { skillId: skill.id, remaining };
      battleState.validTargetTiles = computeValidTargetTiles(unit, mode);
      document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-burst text-amber-300"></i> <b>${skill.name}</b>：請選擇下一道射線目標（剩餘 ${remaining} 道）。`;
      renderAllBattleUI();
      return;
    }
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'twinned_attack') {
    consumeSkillResources(unit, skill);
    await resolveSingleAttack(unit, target, { ...skill, name: `${skill.name} (第1球)` }, false, false);
    const otherTargets = [];
    for (let ox = 0; ox < BOARD_SIZE; ox++) {
      for (let oy = 0; oy < BOARD_SIZE; oy++) {
        if (ox === tx && oy === ty) continue;
        const cand = getUnitAt(ox, oy);
        if (!cand || cand.faction === unit.faction) continue;
        if (chebyshevDist(unit.x, unit.y, ox, oy) <= skill.range && hasLineOfSight(unit.x, unit.y, ox, oy)) {
          otherTargets.push({ x: ox, y: oy });
        }
      }
    }
    if (otherTargets.length > 0 && !checkBattleOutcome()) {
      battleState.multiSelectState = { skillId: skill.id, firstTargetUid: target.uid, dmgType: skill.dmgType };
      battleState.validTargetTiles = otherTargets;
      document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-circle-nodes text-amber-300"></i> <b>孿生法術第 2 球</b>：請點選另一名高亮敵軍目標！`;
      renderAllBattleUI();
      return;
    }
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'monk_flurry') {
    consumeSkillResources(unit, skill);
    const hit1 = await resolveSingleAttack(unit, target, { ...skill, name: `${skill.name} (第1拳)` }, false, false);
    if (hit1.hit && target.hp > 0 && !target.isDead) {
      applyOpenHandTechnique(unit, target, skill);
    }
    const adjTargets = [];
    for (let ax = 0; ax < BOARD_SIZE; ax++) {
      for (let ay = 0; ay < BOARD_SIZE; ay++) {
        const cand = getUnitAt(ax, ay);
        if (!cand || cand.faction === unit.faction) continue;
        if (chebyshevDist(unit.x, unit.y, ax, ay) <= (skill.range || 1)) {
          adjTargets.push({ x: ax, y: ay });
        }
      }
    }
    if (adjTargets.length > 0 && !checkBattleOutcome()) {
      battleState.multiSelectState = { skillId: skill.id };
      battleState.validTargetTiles = adjTargets;
      document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-hands-clapping text-orange-300"></i> <b>疾風連擊第 2 拳</b>：請點選同一位或另一位相鄰敵軍！`;
      renderAllBattleUI();
      return;
    }
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'hex_curse') {
    const cursedTarget = battleState.units.find(candidate =>
      candidate.hp <= 0 && candidate.statuses.some(status => status.hexTarget && status.sourceUid === unit.uid)
    );
    const transferring = unit.concentratingOn?.name === skill.name && Boolean(cursedTarget);
    const previousCurse = battleState.units
      .flatMap(candidate => candidate.statuses)
      .find(status => status.hexTarget && status.sourceUid === unit.uid);
    let hexAbility = previousCurse?.hexAbility;
    if (skill.id === 'wl_hex' && !transferring) {
      hexAbility = window.prompt('妖火詛咒選擇一項能力檢定施加劣勢：str、dex、con、int、wis、cha', 'wis');
      if (!['str', 'dex', 'con', 'int', 'wis', 'cha'].includes(hexAbility)) return;
    }
    if (transferring) {
      cursedTarget.statuses = cursedTarget.statuses.filter(status => status.id !== skill.applyStatus.id);
      unit.hasBonusAction = false;
      battleState.moveAnchorPos = { x: unit.x, y: unit.y };
      battleState.moveAnchorMove = unit.remainingMove;
    } else {
      consumeSkillResources(unit, skill);
    }
    if (skill.applyStatus) {
      target.statuses = target.statuses.filter(s => s.id !== skill.applyStatus.id);
      target.statuses.push({
        ...skill.applyStatus,
        ...(hexAbility ? { hexAbility } : {}),
        concentration: Boolean(skill.concentration),
        sourceUid: unit.uid
      });
      playSfx('click');
      spawnFloatingText(target.x, target.y, skill.applyStatus.name, 'text-fuchsia-300');
      addCombatLog(`<span class="text-fuchsia-300 font-bold">🔮【${unit.name}】</span>對【${target.name}】施放《${skill.name}》（每次命中額外 +1d6 傷害，${formatStatusDuration(skill.applyStatus)}）！`, 'border-fuchsia-400 bg-slate-900/75');
    }
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'save_dmg' || skill.type === 'save_status') {
    if (skill.id === 'w_hypnotic_gaze') {
      const activeGaze = target.statuses.find(status => status.id === 'hypnotic_gaze' && status.sourceUid === unit.uid);
      if (activeGaze) {
        consumeSkillResources(unit, skill);
        activeGaze.duration = 2;
        spawnFloatingText(target.x, target.y, '維持催眠凝視', 'text-purple-300');
        addCombatLog(
          `<span class="text-purple-300 font-bold">👁️【${unit.name}】</span>消耗主要動作維持對【${target.name}】的《${skill.name}》，魅惑失能持續至下回合結束。`,
          'border-purple-400 bg-slate-900/75'
        );
        finishPlayerStep(unit);
        return;
      }
      unit.hypnoticGazeAttemptedUids ||= [];
      if (unit.hypnoticGazeAttemptedUids.includes(target.uid)) {
        showToast(`本場長休前已對【${target.name}】使用過《${skill.name}》，無法再次指定同一目標。`);
        return;
      }
      unit.hypnoticGazeAttemptedUids.push(target.uid);
    }
    let resolvedSkill = skill;
    if (skill.statusChoices?.length) {
      const options = skill.statusChoices
        .map((status, index) => `${index + 1}. ${status.name}`)
        .join('\n');
      const choice = Number(window.prompt(`選擇《${skill.name}》效果：\n${options}`, '1'));
      if (!Number.isInteger(choice) || choice < 1 || choice > skill.statusChoices.length) return;
      resolvedSkill = { ...skill, applyStatus: skill.statusChoices[choice - 1] };
    }
    consumeSkillResources(unit, skill);
    triggerArcaneWardOnCast(unit, skill);
    const cov = skill.ignoreCover ? { coverBonus: 0 } : evaluateLineAndCover(unit.x, unit.y, target.x, target.y);
    applySavingEffectOnTarget(unit, target, resolvedSkill, cov.coverBonus || 0);
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'shadow_strike') {
    let dest = null;
    for (let dx = -1; dx <= 1 && !dest; dx++) {
      for (let dy = -1; dy <= 1 && !dest; dy++) {
        if (dx === 0 && dy === 0) continue;
        const nx = target.x + dx;
        const ny = target.y + dy;
        if (nx >= 0 && nx < BOARD_SIZE && ny >= 0 && ny < BOARD_SIZE && !isPillar(nx, ny) && !getOccupyingUnitAt(nx, ny)) {
          dest = { x: nx, y: ny };
        }
      }
    }
    if (dest) {
      unit.x = dest.x;
      unit.y = dest.y;
    }
    consumeSkillResources(unit, skill);
    await resolveSingleAttack(unit, target, skill, true, true);
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'reckless_attack') {
    consumeSkillResources(unit, skill);
    unit.statuses = unit.statuses.filter(s => s.id !== 'reckless_vuln');
    unit.statuses.push({ id: 'reckless_vuln', name: '魯莽破綻 (被攻優勢)', duration: 1, incomingAdvantage: true, recklessAdvantage: true });
    await resolveSingleAttack(unit, target, skill, true, false);
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'frenzy_attack') {
    consumeSkillResources(unit, skill);
    unit.frenzyExhaustionPending = true;
    const rageStatus = unit.statuses.find(status => status.id === 'raging');
    if (rageStatus) rageStatus.frenzied = true;
    await resolveSingleAttack(unit, target, skill, false, false);
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'attack_save' || skill.type === 'wolf_bite') {
    consumeSkillResources(unit, skill);
    if (!skill.isBonusAction && !skill.isFreeAction && skill.isWeaponAttack && isLightMeleeWeaponAttack(unit.basicAttack)) {
      unit.mainHandLightAttackUsedThisTurn = true;
      unit.offhandAttackPending = Boolean(isLightMeleeWeaponAttack(unit.offhandAttack) && unit.hasBonusAction);
    }
    const res = await resolveSingleAttack(unit, target, skill, false, false);
    if (res.hit && target.hp > 0 && !target.isDead) {
      applySavingEffectOnTarget(unit, target, { ...skill, diceCount: 0, dmgMod: 0 });
    }
    finishPlayerStep(unit);
    return;
  }

  consumeSkillResources(unit, skill);
  triggerArcaneWardOnCast(unit, skill);
  if (!skill.isBonusAction && !skill.isFreeAction && skill.isWeaponAttack && isLightMeleeWeaponAttack(unit.basicAttack)) {
    unit.mainHandLightAttackUsedThisTurn = true;
    unit.offhandAttackPending = Boolean(isLightMeleeWeaponAttack(unit.offhandAttack) && unit.hasBonusAction);
  }
  await resolveSingleAttack(unit, target, skill, false, false);
  finishPlayerStep(unit);
}

export function confirmMultiBuffSelection() {
  const selection = battleState.multiSelectState;
  const unit = getCurrentUnit();
  const skill = unit?.skills.find(candidate => candidate.id === selection?.skillId);
  if (!selection || !unit || !skill || skill.type !== 'multi_buff' || !selection.targetUids.length) return;

  const targets = selection.targetUids
    .map(uid => battleState.units.find(candidate => candidate.uid === uid))
    .filter(target => target && target.faction === unit.faction && !target.isDead && target.hp > 0);
  if (!targets.length) return;

  targets.forEach(ally => {
    ally.statuses = ally.statuses.filter(status => status.id !== skill.applyStatus.id);
    ally.statuses.push({ ...skill.applyStatus, concentration: Boolean(skill.concentration), sourceUid: unit.uid });
    spawnFloatingText(ally.x, ally.y, skill.applyStatus.name, 'text-emerald-300');
  });
  playSfx('heal');
  addCombatLog(
    `<span class="text-emerald-300 font-bold">【${unit.name}】</span>施放《${skill.name}》，祝福 ${targets.map(ally => `【${ally.name}】`).join('、')}。`,
    'border-emerald-400 bg-emerald-950/25'
  );
  battleState.multiSelectState = null;
  finishPlayerStep(unit);
}

export function promptPlayerOpportunityAttack(defender, mover) {
  return new Promise(resolve => {
    const old = document.getElementById('dynamic-oa-overlay');
    if (old) old.remove();

    const overlay = document.createElement('div');
    overlay.id = 'dynamic-oa-overlay';
    overlay.className = 'fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4';
    overlay.innerHTML = `
      <div class="fantasy-panel max-w-sm w-full rounded-2xl p-5 border-2 border-amber-400/80 text-center">
        <div class="w-12 h-12 mx-auto rounded-xl bg-amber-500/20 border border-amber-400 flex items-center justify-center text-amber-300 text-xl mb-2.5">
          <i class="fa-solid fa-bolt"></i>
        </div>
        <h3 class="text-base font-black text-white mb-1">觸發近戰借機攻擊！</h3>
        <p class="text-xs text-slate-300 leading-relaxed mb-4">
          敵軍 <b class="text-rose-400">${mover.name}</b> 正試圖離開 <b class="text-sky-300">${defender.name}</b> 的近戰觸及範圍，是否消耗本輪唯一的「反應動作」發動借機攻擊？
        </p>
        <div class="flex gap-2.5 justify-center">
          <button id="oa-btn-yes" class="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition">
            發動借機攻擊！
          </button>
          <button id="oa-btn-no" class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-300 font-bold text-xs transition">
            保留反應
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const cleanup = (ans) => {
      overlay.remove();
      resolve(ans);
    };
    overlay.querySelector('#oa-btn-yes').onclick = () => cleanup(true);
    overlay.querySelector('#oa-btn-no').onclick = () => cleanup(false);
  });
}
