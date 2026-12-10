import {
  CONSUMABLES,
  EQUIPMENT_SLOT_KEYS,
  canItemFitInSlot,
  countAttunedItems,
  createItemInstance,
  normalizeEquipmentSlots,
  rechargeItemOnLongRest
} from '../data/items.js';
import {
  getClassSkillOptions,
  getDefaultFightingStyleId,
  getDefaultMultiChoiceIds,
  getDefaultSubclassChoiceIds,
  getDefaultSubclassId,
  getFighterSelectionValidation,
  getSubclassResourcePool,
  isCantripSkill,
  getSpellSelectionLimit,
  getSubclassSpellValidation,
  getSubclass,
  getSubclassSpellSlots,
  isSpellSkill
} from '../data/classRules.js';
import {
  calculateArmorClass,
  getArmorsForClass,
  getDefaultArmorId,
  getDefaultWeaponLoadout,
  getShieldsForClass,
  getWeaponsForClass,
  STARTING_ARMORS
} from '../data/characterOptions.js';
import { getAvailableFamiliars } from '../data/companionsAndFamiliars.js';
import { getHeroTemplate } from './customHeroes.js';
import { getEffectiveMaxHp } from './conditions.js';
import { rollDiceSet, rollDie } from './dice.js';
import { generateActDungeon } from './dungeonGenerator.js';

export const HIT_DIE_SIDES_BY_CLASS = Object.freeze({
  barbarian: 12,
  fighter: 10,
  paladin: 10,
  ranger: 10,
  bard: 8,
  cleric: 8,
  druid: 8,
  monk: 8,
  rogue: 8,
  warlock: 8,
  sorcerer: 6,
  wizard: 6
});

export const SHORT_REST_ENCOUNTER_SKILL_IDS = new Set([
  'f_second_wind',
  'f_surge',
  'wl_fey_presence',
  'racial_dragon_breath'
]);

export function getHitDieSides(classId) {
  return HIT_DIE_SIDES_BY_CLASS[classId] || 8;
}

export function ensureMemberHitDice(member) {
  if (!member) return { current: 3, max: 3, sides: 8 };
  const classId = member.classId || member.id;
  const level = member.level || 3;
  const sides = getHitDieSides(classId);
  if (!member.hitDice) {
    member.hitDice = { current: level, max: level, sides };
  } else {
    member.hitDice.sides = sides;
    member.hitDice.max = level;
    member.hitDice.current = Math.max(0, Math.min(level, member.hitDice.current ?? level));
  }
  return member.hitDice;
}

export const STARTING_EXPEDITION_GOLD = 60;
export const MAX_ALERTNESS = 6;
export const MAX_PARTY_LEVEL = 5;
export const XP_THRESHOLDS = Object.freeze({
  3: 0,
  4: 300,
  5: 700
});

export function createInitialConsumables() {
  const stock = {};
  Object.keys(CONSUMABLES).forEach(id => {
    stock[id] = id === 'potion_heal' ? 2 : 0;
  });
  return stock;
}

export function rollBattleGoldReward(nodeType) {
  const randInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
  if (nodeType === 'boss') return randInt(120, 150);
  if (nodeType === 'elite') return randInt(60, 85);
  return randInt(30, 45);
}

export function rollBattleXpReward(nodeType, act = 1) {
  const actOffset = Math.max(0, Math.min(2, (act || 1) - 1));
  if (nodeType === 'boss') return 150 + actOffset * 15; // 150 / 165 / 180 XP
  if (nodeType === 'elite') return 95 + actOffset * 5;  // 95 / 100 / 105 XP
  return 80 + actOffset * 10;                           // 80 / 90 / 100 XP
}

export function getAlertnessTier(alertness = campaignState.alertness) {
  const value = Math.max(0, Math.min(MAX_ALERTNESS, Math.round(alertness || 0)));
  if (value >= 5) {
    return {
      value,
      tier: 'high',
      label: '高度戒備',
      shortLabel: '高度戒備',
      colorClass: 'text-rose-300 border-rose-500/60 bg-rose-950/55',
      barColor: 'bg-rose-500',
      enemyInitBonus: 3,
      enemyTempHp: 5,
      extraScout: true,
      summary: '敵軍已察覺入侵者：戰鬥中敵軍先攻 +3、全體開局獲得 +5 暫時 HP，且一般遭遇可能增派 1 名輕裝斥候！'
    };
  }
  if (value >= 3) {
    return {
      value,
      tier: 'suspicious',
      label: '起疑警戒',
      shortLabel: '起疑',
      colorClass: 'text-amber-300 border-amber-500/60 bg-amber-950/55',
      barColor: 'bg-amber-400',
      enemyInitBonus: 2,
      enemyTempHp: 0,
      extraScout: false,
      summary: '地城守軍提高警覺：接下來戰鬥中敵軍先攻檢定 +2。'
    };
  }
  return {
    value,
    tier: 'calm',
    label: '平靜無備',
    shortLabel: '平靜',
    colorClass: 'text-emerald-300 border-emerald-500/50 bg-emerald-950/45',
    barColor: 'bg-emerald-400',
    enemyInitBonus: 0,
    enemyTempHp: 0,
    extraScout: false,
    summary: '無懲罰，敵軍毫無防備。'
  };
}

export function adjustAlertness(delta) {
  const before = campaignState.alertness || 0;
  const after = Math.max(0, Math.min(MAX_ALERTNESS, before + delta));
  campaignState.alertness = after;
  return {
    before,
    after,
    delta: after - before,
    tier: getAlertnessTier(after)
  };
}

/**
 * 探索全新房間時的警戒度節奏控制：
 * - 探索安全室（safe）不增加警戒度。
 * - 其他房間每累積探索 2 間全新房間才使警戒度 +1（避免純走圖就鎖死在 6/6）。
 */
export function recordNewRoomExplored(roomType) {
  if (roomType === 'safe') {
    return {
      increased: false,
      alertRes: { before: campaignState.alertness, after: campaignState.alertness, delta: 0, tier: getAlertnessTier() },
      stepsUntilNext: Math.max(1, 2 - (campaignState.exploreAlertCounter || 0))
    };
  }
  campaignState.exploreAlertCounter = (campaignState.exploreAlertCounter || 0) + 1;
  if (campaignState.exploreAlertCounter >= 2) {
    campaignState.exploreAlertCounter = 0;
    const alertRes = adjustAlertness(1);
    return { increased: true, alertRes, stepsUntilNext: 2 };
  }
  return {
    increased: false,
    alertRes: { before: campaignState.alertness, after: campaignState.alertness, delta: 0, tier: getAlertnessTier() },
    stepsUntilNext: 2 - campaignState.exploreAlertCounter
  };
}

export function getNextUnlockableLevel(level = campaignState.level, xp = campaignState.xp) {
  if (level < 4 && xp >= XP_THRESHOLDS[4]) return 4;
  if (level < 5 && xp >= XP_THRESHOLDS[5]) return 5;
  return null;
}

export function getXpProgressInfo() {
  const level = campaignState.level || 3;
  const xp = campaignState.xp || 0;
  const nextLevel = getNextUnlockableLevel(level, xp);
  if (level >= MAX_PARTY_LEVEL) {
    return {
      level,
      xp,
      isMax: true,
      nextTargetLevel: MAX_PARTY_LEVEL,
      currentFloor: XP_THRESHOLDS[5],
      nextThreshold: XP_THRESHOLDS[5],
      remaining: 0,
      percent: 100,
      canLevelUp: false,
      unlockableLevel: null
    };
  }
  const targetLevel = level + 1;
  const currentFloor = XP_THRESHOLDS[level] ?? 0;
  const nextThreshold = XP_THRESHOLDS[targetLevel] ?? 700;
  const span = Math.max(1, nextThreshold - currentFloor);
  const gainedInLevel = Math.max(0, xp - currentFloor);
  const percent = Math.max(0, Math.min(100, Math.round((gainedInLevel / span) * 100)));
  return {
    level,
    xp,
    isMax: false,
    nextTargetLevel: targetLevel,
    currentFloor,
    nextThreshold,
    remaining: Math.max(0, nextThreshold - xp),
    percent,
    canLevelUp: Boolean(nextLevel),
    unlockableLevel: nextLevel
  };
}

export function awardPartyXp(amount) {
  const gain = Math.max(0, Math.floor(Number(amount) || 0));
  const beforeUnlock = getNextUnlockableLevel(campaignState.level, campaignState.xp);
  campaignState.xp = (campaignState.xp || 0) + gain;
  const afterUnlock = getNextUnlockableLevel(campaignState.level, campaignState.xp);
  return {
    gained: gain,
    totalXp: campaignState.xp,
    canLevelUp: Boolean(afterUnlock),
    unlockableLevel: afterUnlock,
    justUnlockedLevel: afterUnlock && afterUnlock !== beforeUnlock ? afterUnlock : null
  };
}

export function deriveAbilityScores(hero) {
  if (hero?.abilityScores) return { ...hero.abilityScores };
  const stats = hero?.stats || {};
  return {
    str: 10 + (stats.str ?? 0) * 2,
    dex: 10 + (stats.dex ?? 0) * 2,
    con: 10 + (stats.con ?? 0) * 2,
    int: 10 + (stats.int ?? 0) * 2,
    wis: 10 + (stats.wis ?? 0) * 2,
    cha: 10 + (stats.cha ?? 0) * 2
  };
}

export const campaignState = {
  isCampaignMode: true,
  act: 1,
  level: 3,
  xp: 0,
  alertness: 0,
  exploreAlertCounter: 0,
  partySize: 4,
  gold: STARTING_EXPEDITION_GOLD,
  dungeonRooms: [],
  currentRoomId: null,
  bossRoomId: null,
  actBoss: null,
  mapLayers: [],
  currentNodeId: null,
  completedNodeIds: [],
  usedEventIds: [],
  usedPreCombatIds: [],
  pendingBattleModifiers: null,
  party: [],
  bagItems: [],
  consumables: createInitialConsumables(),
  pendingReward: null,
  isComplete: false
};

export function findDungeonRoom(roomId) {
  if (!roomId) return null;
  return (campaignState.dungeonRooms || []).find(room => room.id === roomId) || null;
}

export function getCurrentCampaignRoom() {
  const id = campaignState.currentRoomId || campaignState.currentNodeId;
  return findDungeonRoom(id) ||
    (campaignState.mapLayers || []).flat().find(node => node.id === id) ||
    null;
}

export function isRoomAdjacentToCurrent(roomId) {
  const current = getCurrentCampaignRoom();
  if (!current || !Array.isArray(current.neighbors)) return false;
  return current.neighbors.includes(roomId);
}

function setupActDungeon(act) {
  const { rooms, entranceId, bossRoomId, actBoss } = generateActDungeon(act);
  campaignState.dungeonRooms = rooms;
  campaignState.currentRoomId = entranceId;
  campaignState.currentNodeId = entranceId;
  campaignState.bossRoomId = bossRoomId || null;
  campaignState.actBoss = actBoss || null;
  campaignState.mapLayers = [rooms];
  campaignState.completedNodeIds = [entranceId];
  campaignState.pendingBattleModifiers = null;
}

function copySpellSlots(spellSlots) {
  return spellSlots ? { ...spellSlots } : null;
}

function recoverPartyResources(member, isLongRest = false, customRecoverySlots = null) {
  const classId = member.classId || member.id;
  const restoredNotes = [];

  if (member.resourcePool && member.maxResourcePool !== null) {
    const recoversOnShortRest = member.resourcePool.shortRest !== false &&
      !(classId === 'barbarian') &&
      !(classId === 'paladin') &&
      !(classId === 'sorcerer') &&
      !(classId === 'bard' && (member.level || 3) < 5);
    if (isLongRest || recoversOnShortRest) {
      member.resourcePool = {
        ...member.resourcePool,
        current: member.maxResourcePool,
        max: member.maxResourcePool
      };
      restoredNotes.push(`${member.resourcePool.name} (${member.maxResourcePool}/${member.maxResourcePool})`);
    }
  }
  if (classId === 'fighter') {
    member.shortRestSkillUsed = {};
    restoredNotes.push('回氣、動作如潮');
  }
  if (classId === 'warlock') {
    if (member.maxSpellSlots) {
      member.spellSlots = copySpellSlots(member.maxSpellSlots);
      restoredNotes.push('契約法術位全滿');
    }
    if (member.shortRestSkillUsed?.wl_fey_presence) {
      member.shortRestSkillUsed.wl_fey_presence = false;
      restoredNotes.push('精類風采');
    } else if (member.subclassId === 'archfey') {
      member.shortRestSkillUsed ||= {};
      member.shortRestSkillUsed.wl_fey_presence = false;
      restoredNotes.push('精類風采');
    }
  }
  if (classId === 'paladin') {
    member.channelDivinityRemaining = 1;
    restoredNotes.push('引導神力 (1/1)');
  }
  if (member.raceId === 'dragonborn' || member.dragonAncestryId) {
    member.shortRestSkillUsed ||= {};
    member.shortRestSkillUsed.racial_dragon_breath = false;
    restoredNotes.push('龍息噴吐 (1/1)');
  }
  /* 德魯伊大地結社：自然恢復 / 法師：奧術回想（每幕 1 次短休恢復總環階 ≤ ceil(level / 2) 之已消耗法術位） */
  const canRecoverSpellSlotsOnShortRest =
    !isLongRest &&
    member.spellSlots &&
    member.maxSpellSlots &&
    ((classId === 'druid' && member.subclassId === 'land' && !member.naturalRecoveryUsed) ||
      (classId === 'wizard' && !member.arcaneRecoveryUsed));
  if (canRecoverSpellSlotsOnShortRest) {
    const budgetCap = Math.ceil((member.level || 3) / 2);
    if (Array.isArray(customRecoverySlots)) {
      let budget = budgetCap;
      let recoveredAny = false;
      const recoveredSummary = [];
      for (const slotLevel of customRecoverySlots) {
        const lvl = Number(slotLevel);
        const maxSlots = member.maxSpellSlots[lvl] || 0;
        const curSlots = member.spellSlots[lvl] || 0;
        if (lvl >= 1 && lvl <= 5 && budget >= lvl && curSlots < maxSlots) {
          member.spellSlots[lvl] = curSlots + 1;
          budget -= lvl;
          recoveredAny = true;
          recoveredSummary.push(`${lvl}環`);
        }
      }
      if (recoveredAny) {
        if (classId === 'druid') member.naturalRecoveryUsed = true;
        if (classId === 'wizard') member.arcaneRecoveryUsed = true;
        restoredNotes.push(`${classId === 'druid' ? '自然恢復' : '奧術回想'}(+${recoveredSummary.join('+')})`);
      }
    }
  }
    if (isLongRest) {
      member.shortRestSkillUsed = {};
      member.naturalRecoveryUsed = false;
      member.arcaneRecoveryUsed = false;
      member.wardingFlareUsed = 0;
      member.wrathOfStormUsed = 0;
      member.warPriestUsed = 0;
      if (member.luckyFeat) member.luckyPoints = 3;
      if (member.infernalLegacy) member.infernalRebukeRemaining = 1;
      if (member.relentlessEndurance) member.relentlessEnduranceUsed = false;
      if (classId === 'sorcerer' && member.subclassId === 'wild_magic') {
        member.tidesOfChaosAvailable = true;
      }
    }
  return restoredNotes;
}

export function spendHeroHitDie(heroId, { songOfRestEligible = false } = {}) {
  const member = campaignState.party.find(candidate => candidate.id === heroId);
  if (!member) return { ok: false, reason: '找不到英雄。' };
  const hitDice = ensureMemberHitDice(member);
  if (hitDice.current <= 0) {
    return { ok: false, reason: `${member.name} 已沒有剩餘生命骰。` };
  }
  const effectiveMaxHp = getEffectiveMaxHp(member);
  const conMod = member.stats?.con || 0;
  const dieRoll = rollDie(hitDice.sides);
  const baseHeal = Math.max(1, dieRoll + conMod);
  const hasAliveBard = campaignState.party.some(ally =>
    (ally.classId || ally.id) === 'bard' && ally.hp > 0
  );
  const songBonus = songOfRestEligible && hasAliveBard ? rollDie(6) : 0;
  const totalHeal = baseHeal + songBonus;
  const hpBefore = member.hp;
  member.hp = Math.min(effectiveMaxHp, member.hp + totalHeal);
  const actualRestored = member.hp - hpBefore;
  hitDice.current = Math.max(0, hitDice.current - 1);
  return {
    ok: true,
    heroName: member.name,
    sides: hitDice.sides,
    dieRoll,
    conMod,
    baseHeal,
    songBonus,
    totalHeal,
    actualRestored,
    remainingDice: hitDice.current,
    maxDice: hitDice.max,
    wasFullHp: hpBefore >= effectiveMaxHp
  };
}

export function completeCampShortRest(spentHitDiceMap = {}, recoverySlotsMap = {}) {
  const summaries = [];
  campaignState.party.forEach(member => {
    const spentCount = spentHitDiceMap[member.id] || 0;
    if (spentCount <= 0) return;
    const customSlots = recoverySlotsMap[member.id] || [];
    const notes = recoverPartyResources(member, false, customSlots);
    if (notes.length > 0) {
      summaries.push(`${member.name}：恢復 ${notes.join('、')}`);
    }
  });
  return summaries;
}

export function isHeroUnarmored(member) {
  if (!member) return false;
  const armor = STARTING_ARMORS.find(item => item.id === member.armorId);
  return !armor || armor.category === 'none';
}

function consumeLowestSpellSlot(member, minLevel = 1) {
  if (!member?.spellSlots) return null;
  const levels = Object.keys(member.spellSlots)
    .map(Number)
    .filter(lvl => lvl >= minLevel && (member.spellSlots[lvl] || 0) > 0)
    .sort((a, b) => a - b);
  if (!levels.length) return null;
  const chosen = levels[0];
  member.spellSlots[chosen] = Math.max(0, (member.spellSlots[chosen] || 0) - 1);
  return chosen;
}

export function getHeroCampSpellCapabilities(member) {
  if (!member) {
    return {
      canMageArmor: false,
      freeMageArmorSelf: false,
      canArmorOfAgathys: false,
      canFindFamiliar: false,
      isChainWarlock: false,
      canLongstrider: false,
      canAid: false,
      canProtectionFromPoison: false,
      hasAnySlot: false
    };
  }
  const classId = member.classId || member.id;
  const skills = member.selectedSkills || [];
  const hasSlotLevel = minLvl => Object.entries(member.spellSlots || {}).some(([lvl, count]) => Number(lvl) >= minLvl && count > 0);
  const hasAnySlot = hasSlotLevel(1);
  const hasLvl2Slot = hasSlotLevel(2);
  const freeMageArmorSelf = classId === 'warlock' && skills.includes('wl_inv_armor_of_shadows');
  const canMageArmor = (skills.includes('mage_armor') && hasAnySlot) || freeMageArmorSelf;
  const canArmorOfAgathys = skills.includes('armor_of_agathys') && hasAnySlot;
  const isChainWarlock = classId === 'warlock' && skills.includes('wl_pact_chain');
  const canFindFamiliar = (skills.includes('find_familiar') && hasAnySlot) || isChainWarlock;
  const canLongstrider = skills.includes('longstrider') && hasAnySlot;
  const canAid = skills.includes('aid') && hasLvl2Slot;
  const canProtectionFromPoison = skills.includes('protection_from_poison') && hasLvl2Slot;
  return {
    canMageArmor,
    freeMageArmorSelf,
    canArmorOfAgathys,
    canFindFamiliar,
    isChainWarlock,
    canLongstrider,
    canAid,
    canProtectionFromPoison,
    hasAnySlot
  };
}

export function castCampMageArmor(casterId, targetId) {
  const caster = campaignState.party.find(m => m.id === casterId);
  const target = campaignState.party.find(m => m.id === targetId);
  if (!caster || !target) return { ok: false, reason: '找不到施法者或目標。' };
  if (!isHeroUnarmored(target)) {
    return { ok: false, reason: `【${target.name}】身穿護甲，無法接受《法師護甲》。` };
  }
  const cap = getHeroCampSpellCapabilities(caster);
  if (!cap.canMageArmor) return { ok: false, reason: `${caster.name} 無法施放《法師護甲》或法術位不足。` };
  const useFreeSelf = cap.freeMageArmorSelf && caster.id === target.id && !caster.selectedSkills?.includes('mage_armor');
  let usedSlot = 0;
  if (!useFreeSelf && !(cap.freeMageArmorSelf && caster.id === target.id)) {
    usedSlot = consumeLowestSpellSlot(caster, 1);
    if (!usedSlot) return { ok: false, reason: `${caster.name} 沒有可用法術位。` };
  }
  target.campBuffs ||= { mageArmor: false, armorOfAgathys: null };
  target.campBuffs.mageArmor = true;
  /* 防護學派法師：施放 1 環以上防護法術順帶建立／充能奧術守衛 */
  if ((caster.classId || caster.id) === 'wizard' && caster.subclassId === 'abjuration' && usedSlot >= 1) {
    const wardMax = Math.max(1, (caster.level || 3) * 2 + (caster.stats?.int || 0));
    if (!caster.arcaneWard?.created) {
      caster.arcaneWard = { created: true, current: wardMax, max: wardMax };
    } else {
      caster.arcaneWard.current = Math.min(caster.arcaneWard.max, caster.arcaneWard.current + usedSlot * 2);
    }
  }
  const newAc = Math.max(target.ac, 13 + (target.stats?.dex || 0));
  return {
    ok: true,
    message: `${caster.name} ${usedSlot ? `消耗 ${usedSlot} 環法術位` : '以《暗影護甲》免費'}對【${target.name}】施放《法師護甲》（基礎 AC 提升至 ${newAc}，帶入下場戰鬥）！`
  };
}

export function castCampArmorOfAgathys(casterId) {
  const caster = campaignState.party.find(m => m.id === casterId);
  if (!caster) return { ok: false, reason: '找不到施法者。' };
  const cap = getHeroCampSpellCapabilities(caster);
  if (!cap.canArmorOfAgathys) {
    return { ok: false, reason: `${caster.name} 無法施放《艾嘉西斯之鎧》或法術位不足。` };
  }
  const usedSlot = consumeLowestSpellSlot(caster, 1);
  if (!usedSlot) return { ok: false, reason: `${caster.name} 沒有可用法術位。` };
  const amount = 5 * usedSlot;
  caster.campBuffs ||= { mageArmor: false, armorOfAgathys: null };
  caster.campBuffs.armorOfAgathys = { slotLevel: usedSlot, amount };
  caster.tempHp = Math.max(caster.tempHp || 0, amount);
  return {
    ok: true,
    message: `${caster.name} 消耗 ${usedSlot} 環法術位施放《艾嘉西斯之鎧》，獲得 ${amount} 點暫時 HP 與 ${amount} 點冷凍反傷（帶入下場戰鬥；可消耗生命骰短休補滿契約法術位）！`
  };
}

export function castCampFindFamiliar(casterId, familiarId) {
  const caster = campaignState.party.find(m => m.id === casterId);
  if (!caster) return { ok: false, reason: '找不到施法者。' };
  const cap = getHeroCampSpellCapabilities(caster);
  if (!cap.canFindFamiliar) {
    return { ok: false, reason: `${caster.name} 無法施放《尋獲魔寵》或法術位不足。` };
  }
  const options = getAvailableFamiliars(cap.isChainWarlock);
  const familiar = options.find(f => f.id === familiarId) || options[0];
  if (!familiar) return { ok: false, reason: '找不到指定的魔寵類型。' };
  let usedSlot = 0;
  if (!cap.isChainWarlock) {
    usedSlot = consumeLowestSpellSlot(caster, 1);
    if (!usedSlot) return { ok: false, reason: `${caster.name} 沒有可用法術位。` };
  }
  caster.campFamiliarId = familiar.id;
  return {
    ok: true,
    message: `${caster.name} ${usedSlot ? `消耗 ${usedSlot} 環法術位` : '以鎖鏈魔契儀式'}召喚／復活了魔寵【${familiar.name}】，將於下場戰鬥自動隨行參戰！`
  };
}

export function castCampLongstrider(casterId, targetId) {
  const caster = campaignState.party.find(m => m.id === casterId);
  const target = campaignState.party.find(m => m.id === targetId);
  if (!caster || !target) return { ok: false, reason: '找不到施法者或目標。' };
  const cap = getHeroCampSpellCapabilities(caster);
  if (!cap.canLongstrider) return { ok: false, reason: `${caster.name} 無法施放《大步奔行》或法術位不足。` };
  if (target.campBuffs?.longstrider) {
    return { ok: false, reason: `【${target.name}】已帶有《大步奔行》增益。` };
  }
  const usedSlot = consumeLowestSpellSlot(caster, 1);
  if (!usedSlot) return { ok: false, reason: `${caster.name} 沒有可用法術位。` };
  target.campBuffs ||= { mageArmor: false, armorOfAgathys: null };
  target.campBuffs.longstrider = true;
  return {
    ok: true,
    message: `${caster.name} 消耗 ${usedSlot} 環法術位對【${target.name}】施放《大步奔行》（移動速度 +2 格，帶入下場戰鬥）！`
  };
}

export function castCampAid(casterId) {
  const caster = campaignState.party.find(m => m.id === casterId);
  if (!caster) return { ok: false, reason: '找不到施法者。' };
  const cap = getHeroCampSpellCapabilities(caster);
  if (!cap.canAid) return { ok: false, reason: `${caster.name} 無法施放《援助術》或 2 環法術位不足。` };
  const candidates = campaignState.party
    .filter(m => m.hp > 0 && !m.campBuffs?.aid)
    .sort((a, b) => (a.hp / getEffectiveMaxHp(a)) - (b.hp / getEffectiveMaxHp(b)))
    .slice(0, 3);
  if (candidates.length === 0) {
    return { ok: false, reason: '全隊皆已帶有《援助術》增益。' };
  }
  const usedSlot = consumeLowestSpellSlot(caster, 2);
  if (!usedSlot) return { ok: false, reason: `${caster.name} 沒有可用的 2 環以上法術位。` };
  const bonus = 5 * Math.max(1, usedSlot - 1);
  candidates.forEach(t => {
    t.campBuffs ||= { mageArmor: false, armorOfAgathys: null };
    t.campBuffs.aid = bonus;
    t.hp = Math.min(getEffectiveMaxHp(t) + bonus, t.hp + bonus);
  });
  return {
    ok: true,
    message: `${caster.name} 消耗 ${usedSlot} 環法術位施放《援助術》，【${candidates.map(c => c.name.split(' · ')[0]).join('、')}】最大與當前 HP 皆 +${bonus}（帶入下場戰鬥）！`
  };
}

export function castCampProtectionFromPoison(casterId, targetId) {
  const caster = campaignState.party.find(m => m.id === casterId);
  const target = campaignState.party.find(m => m.id === targetId);
  if (!caster || !target) return { ok: false, reason: '找不到施法者或目標。' };
  const cap = getHeroCampSpellCapabilities(caster);
  if (!cap.canProtectionFromPoison) {
    return { ok: false, reason: `${caster.name} 無法施放《防護毒素》或 2 環法術位不足。` };
  }
  if (target.campBuffs?.protectionFromPoison) {
    return { ok: false, reason: `【${target.name}】已帶有《防護毒素》增益。` };
  }
  const usedSlot = consumeLowestSpellSlot(caster, 2);
  if (!usedSlot) return { ok: false, reason: `${caster.name} 沒有可用的 2 環以上法術位。` };
  target.campBuffs ||= { mageArmor: false, armorOfAgathys: null };
  target.campBuffs.protectionFromPoison = true;
  return {
    ok: true,
    message: `${caster.name} 消耗 ${usedSlot} 環法術位對【${target.name}】施放《防護毒素》（毒素抗性＋抗毒豁免優勢，帶入下場戰鬥）！`
  };
}

export function useCampPotion(heroId, itemId) {
  const member = campaignState.party.find(candidate => candidate.id === heroId);
  const item = CONSUMABLES[itemId];
  if (!member || !item || item.effectType !== 'heal') {
    return { ok: false, reason: '無效的治療藥水或目標。' };
  }
  if ((campaignState.consumables[itemId] || 0) <= 0) {
    return { ok: false, reason: `背包中沒有《${item.name}》。` };
  }
  const effectiveMaxHp = getEffectiveMaxHp(member);
  if (member.hp >= effectiveMaxHp) {
    return { ok: false, reason: `${member.name} 的生命值已全滿。` };
  }
  const rolled = rollDiceSet(item.diceCount, item.diceSides);
  const total = rolled.total + item.healBonus;
  const actual = Math.min(total, effectiveMaxHp - member.hp);
  member.hp += actual;
  campaignState.consumables[itemId] -= 1;
  return {
    ok: true,
    message: `${member.name} 飲用《${item.name}》（${item.diceCount}d${item.diceSides}(${rolled.rolls.join('+')})+${item.healBonus} = ${total}），恢復 ${actual} HP！`
  };
}

export function startNewCampaign(
  heroIds,
  selectedSkillsMap = {},
  legacyItem = null,
  selectedSubclassesMap = {},
  equipmentChoicesMap = {},
  difficulty = 'normal'
) {
  if (!Array.isArray(heroIds) || ![4, 6].includes(heroIds.length) || new Set(heroIds).size !== heroIds.length) {
    throw new RangeError('遠征需要恰好 4 名或 6 名已填妥的冒險者欄位。');
  }

  const heroNameCounts = new Map();
  const party = heroIds.map(id => {
    const hero = getHeroTemplate(id);
    if (!hero) throw new RangeError(`找不到英雄模板：${id}`);
    const classId = hero.classId || hero.id;
    const subclassId = selectedSubclassesMap[id] || hero.subclassId || getDefaultSubclassId(classId);
    const selectedSubclass = getSubclass(classId, subclassId);
    if (!selectedSubclass) {
      throw new RangeError(`找不到職業 ${classId} 的子職業：${subclassId}`);
    }
    const rawSelectedSkills = selectedSkillsMap[id] || hero.defaultSkills;
    const skillOptions = getClassSkillOptions(classId, subclassId, hero.skills || [], [], rawSelectedSkills);
    const selectedSkills = rawSelectedSkills
      .filter(skillId => skillOptions.some(skill => skill.id === skillId && !skill.isCoreFeature));
    const defaultStyleId = getDefaultFightingStyleId(classId);
    if (defaultStyleId && !selectedSkills.some(skillId =>
      skillOptions.some(skill => skill.id === skillId && skill.fighterChoiceGroup === 'fightingStyle')
    )) selectedSkills.push(defaultStyleId);
    getDefaultSubclassChoiceIds(classId, subclassId).forEach(defaultChoiceId => {
      const choiceSkill = skillOptions.find(skill => skill.id === defaultChoiceId);
      if (choiceSkill?.choiceGroup && !selectedSkills.some(skillId =>
        skillOptions.some(skill => skill.id === skillId && skill.choiceGroup === choiceSkill.choiceGroup)
      )) {
        selectedSkills.push(defaultChoiceId);
      }
    });
    const defaultMultiIds = getDefaultMultiChoiceIds(classId, subclassId);
    if (defaultMultiIds.length) {
      const targetGroup = classId === 'fighter'
        ? 'battleMasterManeuver'
        : classId === 'sorcerer'
          ? 'metamagic'
          : 'invocation';
      const groupKey = classId === 'fighter'
        ? 'fighterChoiceGroup'
        : classId === 'sorcerer'
          ? 'sorcererChoiceGroup'
          : 'warlockChoiceGroup';
      const requiredCount = classId === 'fighter' ? 3 : 2;
      const currentCount = selectedSkills.filter(skillId =>
        skillOptions.some(skill => skill.id === skillId && skill[groupKey] === targetGroup)
      ).length;
      if (currentCount === 0) {
        defaultMultiIds.slice(0, requiredCount).forEach(choiceId => {
          if (skillOptions.some(skill => skill.id === choiceId) && !selectedSkills.includes(choiceId)) {
            selectedSkills.push(choiceId);
          }
        });
      }
    }
    const fighterValidation = getFighterSelectionValidation(classId, subclassId, selectedSkills);
    if (fighterValidation) throw new RangeError(`${hero.name}：${fighterValidation}`);
    const selectedSpells = selectedSkills.map(skillId =>
      skillOptions.find(skill => skill.id === skillId)
    ).filter(skill => isSpellSkill(skill) || isCantripSkill(skill));
    const spellValidation = getSubclassSpellValidation(
      classId,
      subclassId,
      selectedSpells,
      getSpellSelectionLimit(classId, hero.stats, 3, subclassId)
    );
    if (spellValidation) throw new RangeError(`${hero.name}：${spellValidation}`);
    const equipmentChoice = equipmentChoicesMap[id] || {};
    const defaultWeaponLoadout = getDefaultWeaponLoadout(classId);
    const customEquipment = hero.equipmentChoices || {};
    const weaponLoadout = {
      mainHand: equipmentChoice.mainHand || customEquipment.weaponId || defaultWeaponLoadout.mainHand,
      offHand: equipmentChoice.offHand !== undefined
        ? equipmentChoice.offHand
        : customEquipment.shieldId || defaultWeaponLoadout.offHand
    };
    const armorId = equipmentChoice.armorId || customEquipment.armorId || getDefaultArmorId(classId, subclassId);
    const proficientWeapons = getWeaponsForClass(classId, subclassId, selectedSkills);
    if (!proficientWeapons.some(weapon => weapon.id === weaponLoadout.mainHand)) {
      throw new RangeError(`${hero.name}：所選主手武器不屬於其熟練武器。`);
    }
    const mainWeapon = proficientWeapons.find(weapon => weapon.id === weaponLoadout.mainHand);
    const offhandWeapon = proficientWeapons.find(weapon => weapon.id === weaponLoadout.offHand);
    const shield = getShieldsForClass(classId, subclassId).find(option => option.id === weaponLoadout.offHand);
    if (weaponLoadout.offHand && !offhandWeapon && !shield) {
      throw new RangeError(`${hero.name}：所選副手物品無效或未受熟練訓練。`);
    }
    if (mainWeapon.handedness === 'two' && weaponLoadout.offHand) {
      throw new RangeError(`${hero.name}：雙手武器不能同時裝備副手武器或盾牌。`);
    }
    if (offhandWeapon && (!mainWeapon.light || !offhandWeapon.light ||
      mainWeapon.ranged || offhandWeapon.ranged ||
      mainWeapon.handedness === 'two' || offhandWeapon.handedness === 'two')) {
      throw new RangeError(`${hero.name}：雙武器攻擊需要兩把輕型單手近戰武器。`);
    }
    if (!getArmorsForClass(classId, subclassId).some(armor => armor.id === armorId)) {
      throw new RangeError(`${hero.name}：所選護甲類型不屬於其護甲熟練範圍。`);
    }
    const armorStyleSelected = selectedSkills.some(skillId =>
      skillOptions.some(skill => skill.id === skillId &&
        skill.fighterChoiceGroup === 'fightingStyle' && skill.fighterStyle === 'defense')
    );
    const ac = calculateArmorClass(
      classId, hero.stats, armorId, shield?.id || '', subclassId, armorStyleSelected
    );
    const spellSlots = getSubclassSpellSlots(classId, subclassId, 3) || hero.spellSlots;
    const rawResourcePool = getSubclassResourcePool(classId, subclassId) || hero.resourcePool;
    const resourcePool = rawResourcePool && classId === 'bard'
      ? {
          ...rawResourcePool,
          current: Math.max(1, hero.stats?.cha ?? rawResourcePool.max ?? 3),
          max: Math.max(1, hero.stats?.cha ?? rawResourcePool.max ?? 3),
          diceSides: 6,
          shortRest: false
        }
      : rawResourcePool;
    const sourceHeroId = hero.sourceHeroId || hero.id;
    const occurrence = (heroNameCounts.get(sourceHeroId) || 0) + 1;
    heroNameCounts.set(sourceHeroId, occurrence);

    const draconicHpBonus = !hero.isCustom && classId === 'sorcerer' && subclassId === 'draconic' ? 3 : 0;
    const resolvedMaxHp = hero.maxHp + draconicHpBonus;
    const resolvedMove = hero.move + (classId === 'rogue' && subclassId === 'thief' ? 1 : 0);

    const initialAbilityScores = deriveAbilityScores(hero);
    const initialFeats = Array.isArray(hero.feats)
      ? [...hero.feats]
      : (hero.featId ? [hero.featId] : []);

    return {
      id: hero.id,
      classId,
      name: occurrence > 1 ? `${hero.name} ${occurrence}` : hero.name,
      className: `${hero.className.split(' Lv.')[0]} Lv.3（${selectedSubclass.name}）`,
      raceId: hero.raceId || null,
      raceName: hero.raceName || null,
      portraitConfig: hero.portraitConfig ? { ...hero.portraitConfig } : null,
      darkvision: hero.darkvision || 0,
      raceFeatures: Array.isArray(hero.raceFeatures) ? [...hero.raceFeatures] : [],
      dragonAncestryId: hero.dragonAncestryId || null,
      highElfCantripId: hero.highElfCantripId || null,
      feyAncestry: Boolean(hero.feyAncestry),
      brave: Boolean(hero.brave),
      halflingLuck: Boolean(hero.halflingLuck),
      poisonResist: Boolean(hero.poisonResist),
      fireResist: Boolean(hero.fireResist),
      coldResist: Boolean(hero.coldResist),
      lightningResist: Boolean(hero.lightningResist),
      acidResist: Boolean(hero.acidResist),
      damageResistances: Array.isArray(hero.damageResistances) ? [...hero.damageResistances] : [],
      relentlessEndurance: Boolean(hero.relentlessEndurance),
      savageAttacks: Boolean(hero.savageAttacks),
      dwarvenToughness: Boolean(hero.dwarvenToughness),
      gnomeCunning: Boolean(hero.gnomeCunning),
      infernalLegacy: Boolean(hero.infernalLegacy),
      subclassId,
      subclassName: selectedSubclass.name,
      level: 3,
      profBonus: hero.profBonus,
      icon: hero.icon,
      tokenBg: hero.tokenBg,
      maxHp: resolvedMaxHp,
      hp: resolvedMaxHp,
      tempHp: 0,
      hitDice: { current: 3, max: 3, sides: getHitDieSides(classId) },
      campBuffs: { mageArmor: false, armorOfAgathys: null },
      campFamiliarId: null,
      shortRestSkillUsed: {},
      exhaustion: 0,
      ac,
      hasShield: Boolean(shield),
      move: resolvedMove,
      stats: { ...hero.stats },
      abilityScores: initialAbilityScores,
      savingThrows: [...(hero.savingThrows || [])],
      spellSlots: copySpellSlots(spellSlots),
      maxSpellSlots: copySpellSlots(spellSlots),
      resourcePool: resourcePool ? { ...resourcePool } : null,
      maxResourcePool: resourcePool?.max ?? null,
      channelDivinityRemaining: classId === 'paladin' ? 1 : 0,
      infernalRebukeRemaining: hero.infernalLegacy ? 1 : 0,
      relentlessEnduranceUsed: false,
      tidesOfChaosAvailable: classId === 'sorcerer' && subclassId === 'wild_magic',
      backgroundGoldBonus: hero.backgroundGoldBonus || 0,
      initiativeBonus: hero.initiativeBonus || 0,
      spellDcBonus: hero.spellDcBonus || 0,
      healBonus: hero.healBonus || 0,
      feats: initialFeats,
      toughFeat: Boolean(hero.toughFeat),
      alertFeat: Boolean(hero.alertFeat),
      greatWeaponMaster: Boolean(hero.greatWeaponMaster || initialFeats.includes('great_weapon_master')),
      ignoreCoverFeat: Boolean(hero.ignoreCoverFeat || hero.sharpshooter || initialFeats.includes('sharpshooter')),
      sharpshooter: Boolean(hero.sharpshooter || hero.ignoreCoverFeat || initialFeats.includes('sharpshooter')),
      warCaster: Boolean(hero.warCaster),
      heavyArmorMaster: Boolean(hero.heavyArmorMaster),
      dualWielder: Boolean(hero.dualWielder),
      luckyFeat: Boolean(hero.luckyFeat),
      luckyPoints: hero.luckyFeat ? 3 : 0,
      mageSlayer: Boolean(hero.mageSlayer),
      sentinel: Boolean(hero.sentinel),
      mobileFeat: Boolean(hero.mobileFeat),
      selectedSkills: [...selectedSkills],
      weaponLoadout,
      armorId,
      equipment: { mainHand: null, offHand: null, armor: null, accessory1: null, accessory2: null }
    };
  });

  campaignState.isCampaignMode = true;
  campaignState.difficulty = ['easy', 'normal', 'hard'].includes(difficulty) ? difficulty : 'normal';
  campaignState.act = 1;
  campaignState.level = 3;
  campaignState.xp = 0;
  campaignState.alertness = 0;
  campaignState.exploreAlertCounter = 0;
  campaignState.partySize = party.length;
  campaignState.gold = STARTING_EXPEDITION_GOLD + party.reduce((sum, member) => sum + member.backgroundGoldBonus, 0);
  campaignState.usedEventIds = [];
  campaignState.usedPreCombatIds = [];
  setupActDungeon(campaignState.act);
  campaignState.party = party;
  campaignState.bagItems = legacyItem ? [createItemInstance(legacyItem, 'legacy')] : [];
  campaignState.consumables = createInitialConsumables();
  campaignState.pendingReward = null;
  campaignState.isComplete = false;
}

export function addItemToBag(item) {
  if (!item || typeof item.uid !== 'string' || typeof item.id !== 'string') {
    throw new TypeError('加入背包的裝備資料無效。');
  }
  if (campaignState.bagItems.some(candidate => candidate.uid === item.uid) ||
    campaignState.party.some(member =>
      Object.values(member.equipment || {}).some(equipped => equipped?.uid === item.uid)
    )) {
    throw new RangeError(`裝備已存在於遠征背包：${item.uid}`);
  }
  campaignState.bagItems.push(structuredClone(item));
}

export function equipCampaignItem(heroId, slot, itemUid) {
  if (!EQUIPMENT_SLOT_KEYS.includes(slot)) {
    throw new RangeError(`無效的裝備欄位：${slot}`);
  }
  const member = campaignState.party.find(candidate => candidate.id === heroId);
  if (!member) throw new RangeError(`找不到遠征英雄：${heroId}`);
  member.equipment = normalizeEquipmentSlots(member.equipment);
  const equipped = member.equipment[slot];
  if (equipped?.uid === itemUid) return;
  if (!itemUid) {
    if (equipped) campaignState.bagItems.push(equipped);
    member.equipment[slot] = null;
    return;
  }
  const itemIndex = campaignState.bagItems.findIndex(item => item.uid === itemUid);
  const item = campaignState.bagItems[itemIndex];
  if (!item || !canItemFitInSlot(item, slot)) {
    throw new RangeError('所選裝備不存在，或與裝備欄位類型不符。');
  }
  const otherSlots = Object.entries(member.equipment)
    .filter(([key, val]) => key !== slot && val)
    .map(([, val]) => val);
  if (otherSlots.some(other => other.id === item.id)) {
    throw new RangeError(`同一角色不可同時裝備兩件同名魔法物品（《${item.name}》）！`);
  }
  const currentAttunedExcludingSlot = otherSlots.filter(other => other.attunement).length;
  if (item.attunement && currentAttunedExcludingSlot >= 3) {
    throw new RangeError('每位角色同調上限為 3 件魔法物品，請先卸下其他需同調的裝備！');
  }
  const isCaster = Boolean(member.spellSlots || member.maxSpellSlots ||
    ['bard', 'cleric', 'druid', 'paladin', 'ranger', 'sorcerer', 'warlock', 'wizard'].includes(member.classId || member.id) ||
    ['eldritch_knight', 'arcane_trickster'].includes(member.subclassId));
  if (item.casterOnly && !isCaster) {
    throw new RangeError(`《${item.name}》僅限施法者同調使用！`);
  }
  if (equipped) campaignState.bagItems.push(equipped);
  member.equipment[slot] = item;
  campaignState.bagItems.splice(itemIndex, 1);
}

export function syncPartyFromBattle(battleUnits, goldReward = 0) {
  if (!Array.isArray(battleUnits)) {
    throw new TypeError('戰鬥隊伍資料必須是陣列。');
  }
  const reward = Number(goldReward);
  if (!Number.isFinite(reward) || reward < 0) {
    throw new RangeError('金幣獎勵必須是非負數。');
  }

  campaignState.party.forEach(member => {
    const unit = battleUnits.find(candidate => candidate.faction === 'player' && !candidate.isSummon && candidate.id === member.id);
    if (!unit) return;

    member.hp = Math.max(1, Math.min(getEffectiveMaxHp(unit), unit.hp));
    member.exhaustion = unit.exhaustion ?? unit.exhaustionLevel ?? 0;
    member.exhaustionLevel = member.exhaustion;
    member.arcaneWard = unit.arcaneWard ? { ...unit.arcaneWard } : null;
    member.campBuffs ||= { mageArmor: false, armorOfAgathys: null, longstrider: false, aid: 0, protectionFromPoison: false };
    member.campBuffs.mageArmor = unit.statuses?.some(s => s.mageArmor) || false;
    member.campBuffs.longstrider = unit.statuses?.some(s => s.id === 'longstrider') || false;
    const activeAid = unit.statuses?.find(s => s.id === 'aid' && s.maxHpBonus);
    member.campBuffs.aid = activeAid ? activeAid.maxHpBonus : 0;
    member.campBuffs.protectionFromPoison = unit.statuses?.some(s => s.id === 'prot_poison') || false;
    const activeAgathys = unit.statuses?.find(s => s.id === 'agathys' && s.thornsDmg);
    if (activeAgathys && (unit.tempHp || 0) > 0) {
      member.campBuffs.armorOfAgathys = {
        slotLevel: Math.max(1, Math.round(activeAgathys.thornsDmg / 5)),
        amount: activeAgathys.thornsDmg
      };
      member.tempHp = unit.tempHp;
    } else {
      member.campBuffs.armorOfAgathys = null;
      member.tempHp = 0;
    }
    const aliveFamiliar = battleUnits.find(candidate =>
      candidate.isSummon &&
      ['familiar', 'chain_familiar'].includes(candidate.summonType) &&
      candidate.summonerUid === unit.uid &&
      !candidate.isDead &&
      candidate.hp > 0
    );
    if (aliveFamiliar) {
      member.campFamiliarId = aliveFamiliar.familiarTemplateId || aliveFamiliar.id.replace(/^familiar_/, '');
    } else {
      const deadFamiliar = battleUnits.find(candidate =>
        candidate.isSummon &&
        ['familiar', 'chain_familiar'].includes(candidate.summonType) &&
        candidate.summonerUid === unit.uid
      );
      if (deadFamiliar) {
        member.campFamiliarId = null;
      }
    }
    member.shortRestSkillUsed ||= {};
    (unit.skills || []).forEach(sk => {
      if (SHORT_REST_ENCOUNTER_SKILL_IDS.has(sk.id)) {
        member.shortRestSkillUsed[sk.id] = Boolean(sk.usedInEncounter);
      }
    });
    if (typeof unit.channelDivinityRemaining === 'number') {
      member.channelDivinityRemaining = unit.channelDivinityRemaining;
    }
    if (typeof unit.infernalRebukeRemaining === 'number' && member.infernalLegacy) {
      member.infernalRebukeRemaining = unit.infernalRebukeRemaining;
    }
    if (typeof unit.relentlessEnduranceUsed === 'boolean' && member.relentlessEndurance) {
      member.relentlessEnduranceUsed = unit.relentlessEnduranceUsed;
    }
    if (typeof unit.tidesOfChaosAvailable === 'boolean') {
      member.tidesOfChaosAvailable = unit.tidesOfChaosAvailable;
    }
    if (typeof unit.luckyPoints === 'number' && member.luckyFeat) {
      member.luckyPoints = unit.luckyPoints;
    }
    if (unit.equipment) {
      member.equipment = normalizeEquipmentSlots(member.equipment);
      const battleEquip = normalizeEquipmentSlots(unit.equipment);
      EQUIPMENT_SLOT_KEYS.forEach(slotKey => {
        if (member.equipment[slotKey] && battleEquip[slotKey] &&
          member.equipment[slotKey].uid === battleEquip[slotKey].uid &&
          typeof battleEquip[slotKey].charges === 'number') {
          member.equipment[slotKey].charges = battleEquip[slotKey].charges;
        }
      });
    }
    if (unit.spellSlots) member.spellSlots = copySpellSlots(unit.spellSlots);
    if (unit.resourcePool && member.maxResourcePool !== null) {
      member.resourcePool = {
        ...unit.resourcePool,
        current: Math.max(0, Math.min(member.maxResourcePool, unit.resourcePool.current)),
        max: member.maxResourcePool
      };
    }
  });

  campaignState.gold += Math.floor(reward);
}

export function beginNextAct() {
  campaignState.act += 1;
  campaignState.alertness = 0;
  campaignState.exploreAlertCounter = 0;
  setupActDungeon(campaignState.act);
  campaignState.party.forEach(member => {
    member.exhaustion = Math.max(0, (member.exhaustion ?? member.exhaustionLevel ?? 0) - 1);
    member.exhaustionLevel = member.exhaustion;
    member.arcaneWard = null;
    member.campBuffs = { mageArmor: false, armorOfAgathys: null, longstrider: false, aid: 0, protectionFromPoison: false };
    member.tempHp = 0;
    const hitDice = ensureMemberHitDice(member);
    const recoverDice = Math.max(1, Math.floor(hitDice.max / 2));
    hitDice.current = Math.min(hitDice.max, hitDice.current + recoverDice);
    member.hp = getEffectiveMaxHp(member);
    member.spellSlots = copySpellSlots(member.maxSpellSlots);
    member.equipment = normalizeEquipmentSlots(member.equipment);
    Object.values(member.equipment).filter(Boolean).forEach(item => rechargeItemOnLongRest(item));
    recoverPartyResources(member, true);
  });
  (campaignState.bagItems || []).forEach(item => rechargeItemOnLongRest(item));
}

const CAMPAIGN_SAVE_KEY = 'sdt_saved_campaign_v1';

export function saveCampaignToStorage() {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  if (!campaignState.party?.length || !campaignState.dungeonRooms?.length || campaignState.isComplete) {
    return false;
  }
  try {
    const payload = {
      savedAt: Date.now(),
      state: structuredClone(campaignState)
    };
    window.localStorage.setItem(CAMPAIGN_SAVE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function getSavedCampaignSummary() {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(CAMPAIGN_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const st = parsed?.state;
    if (!st || !Array.isArray(st.party) || st.party.length === 0 || !Array.isArray(st.dungeonRooms) || st.dungeonRooms.length === 0 || st.isComplete) {
      return null;
    }
    return {
      act: st.act || 1,
      level: st.level || 3,
      partySize: st.party.length,
      gold: st.gold || 0,
      savedAt: parsed.savedAt || Date.now()
    };
  } catch {
    return null;
  }
}

export function hasSavedCampaign() {
  return Boolean(getSavedCampaignSummary());
}

export function loadCampaignFromStorage() {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    const raw = window.localStorage.getItem(CAMPAIGN_SAVE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    const st = parsed?.state;
    if (!st || !Array.isArray(st.party) || st.party.length === 0 || !Array.isArray(st.dungeonRooms) || st.dungeonRooms.length === 0) {
      return false;
    }
    Object.assign(campaignState, st);
    return true;
  } catch {
    return false;
  }
}

export function clearSavedCampaign() {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(CAMPAIGN_SAVE_KEY);
  } catch {}
}
