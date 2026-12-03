import { createItemInstance } from '../data/items.js';
import {
  getClassSkillOptions,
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
  getWeaponsForClass
} from '../data/characterOptions.js';
import { getHeroTemplate } from './customHeroes.js';
import { getEffectiveMaxHp } from './conditions.js';

const MAX_SHORT_RESTS = 3;

export const campaignState = {
  isCampaignMode: true,
  act: 1,
  level: 3,
  partySize: 4,
  gold: 50,
  shortRests: MAX_SHORT_RESTS,
  maxShortRests: MAX_SHORT_RESTS,
  mapLayers: [],
  currentNodeId: null,
  completedNodeIds: [],
  party: [],
  bagItems: [],
  consumables: { potion_heal: 2, potion_greater: 0, scroll_fireball: 0 },
  pendingReward: null,
  isComplete: false
};

function makeNode(act, layer, index, type) {
  return {
    id: `act-${act}-layer-${layer}-node-${index}`,
    act,
    layer,
    type,
    nextNodeIds: []
  };
}

function shuffle(items) {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function connectLayers(currentLayer, nextLayer) {
  currentLayer.forEach((node, index) => {
    const first = Math.min(index, nextLayer.length - 1);
    const second = Math.min(index + 1, nextLayer.length - 1);
    node.nextNodeIds = [...new Set([first, second])].map(nextIndex => nextLayer[nextIndex].id);
  });
}

function createMapLayers(act) {
  const startCount = 2 + Math.floor(Math.random() * 2);
  const middleTypes = shuffle(['combat', 'combat', 'elite', 'elite', 'shop', 'shop']);
  const layers = [
    Array.from({ length: startCount }, (_, index) => makeNode(act, 0, index, 'combat')),
    Array.from({ length: 3 }, (_, index) => makeNode(act, 1, index, middleTypes[index])),
    Array.from({ length: 3 }, (_, index) => makeNode(act, 2, index, middleTypes[index + 3])),
    [makeNode(act, 3, 0, 'boss')]
  ];

  connectLayers(layers[0], layers[1]);
  connectLayers(layers[1], layers[2]);
  connectLayers(layers[2], layers[3]);
  return layers;
}

function copySpellSlots(spellSlots) {
  return spellSlots ? { ...spellSlots } : null;
}

function recoverPartyResources(member) {
  if (member.resourcePool && member.maxResourcePool !== null) {
    member.resourcePool = {
      ...member.resourcePool,
      current: member.maxResourcePool,
      max: member.maxResourcePool
    };
  }
  if (member.id === 'warlock' && member.maxSpellSlots) {
    member.spellSlots = copySpellSlots(member.maxSpellSlots);
  }
}

function restoreParty(percent) {
  campaignState.party.forEach(member => {
    if (member.hp > 0) {
      member.hp = Math.min(getEffectiveMaxHp(member), member.hp + Math.floor(member.maxHp * percent));
    }
    recoverPartyResources(member);
  });
}

export function startNewCampaign(
  heroIds,
  selectedSkillsMap = {},
  legacyItem = null,
  selectedSubclassesMap = {},
  equipmentChoicesMap = {}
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
    const skillOptions = getClassSkillOptions(classId, subclassId, hero.skills || []);
    const selectedSkills = (selectedSkillsMap[id] || hero.defaultSkills)
      .filter(skillId => skillOptions.some(skill => skill.id === skillId && !skill.isCoreFeature));
    if (classId === 'fighter' && !selectedSkills.some(skillId =>
      skillOptions.some(skill => skill.id === skillId && skill.fighterChoiceGroup === 'fightingStyle')
    )) selectedSkills.push('f_defense_style');
    if (classId === 'ranger' && !selectedSkills.some(skillId =>
      skillOptions.some(skill => skill.id === skillId && skill.fighterChoiceGroup === 'fightingStyle')
    )) selectedSkills.push('r_archery_style');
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
    if (!getWeaponsForClass(classId, subclassId).some(weapon => weapon.id === weaponLoadout.mainHand)) {
      throw new RangeError(`${hero.name}：所選主手武器不屬於其熟練武器。`);
    }
    const mainWeapon = getWeaponsForClass(classId, subclassId).find(weapon => weapon.id === weaponLoadout.mainHand);
    const offhandWeapon = getWeaponsForClass(classId, subclassId).find(weapon => weapon.id === weaponLoadout.offHand);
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
    const resourcePool = getSubclassResourcePool(classId, subclassId) || hero.resourcePool;
    const sourceHeroId = hero.sourceHeroId || hero.id;
    const occurrence = (heroNameCounts.get(sourceHeroId) || 0) + 1;
    heroNameCounts.set(sourceHeroId, occurrence);

    return {
      id: hero.id,
      classId,
      name: occurrence > 1 ? `${hero.name} ${occurrence}` : hero.name,
      className: `${hero.className.split(' Lv.')[0]} Lv.3（${selectedSubclass.name}）`,
      subclassId,
      subclassName: selectedSubclass.name,
      level: 3,
      profBonus: hero.profBonus,
      icon: hero.icon,
      tokenBg: hero.tokenBg,
      maxHp: hero.maxHp,
      hp: hero.maxHp,
      exhaustion: 0,
      ac,
      hasShield: Boolean(shield),
      move: hero.move,
      stats: { ...hero.stats },
      spellSlots: copySpellSlots(spellSlots),
      maxSpellSlots: copySpellSlots(spellSlots),
      resourcePool: resourcePool ? { ...resourcePool } : null,
      maxResourcePool: resourcePool?.max ?? null,
      backgroundGoldBonus: hero.backgroundGoldBonus || 0,
      toughFeat: Boolean(hero.toughFeat),
      selectedSkills: [...selectedSkills],
      weaponLoadout,
      armorId,
      equipment: { weapon: null, armor: null, relic: null }
    };
  });

  campaignState.isCampaignMode = true;
  campaignState.act = 1;
  campaignState.level = 3;
  campaignState.partySize = party.length;
  campaignState.gold = 50 + party.reduce((sum, member) => sum + member.backgroundGoldBonus, 0);
  campaignState.shortRests = MAX_SHORT_RESTS;
  campaignState.mapLayers = createMapLayers(campaignState.act);
  campaignState.currentNodeId = null;
  campaignState.completedNodeIds = [];
  campaignState.party = party;
  campaignState.bagItems = legacyItem ? [createItemInstance(legacyItem, 'legacy')] : [];
  campaignState.consumables = { potion_heal: 2, potion_greater: 0, scroll_fireball: 0 };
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
  if (!['weapon', 'armor', 'relic'].includes(slot)) {
    throw new RangeError(`無效的裝備欄位：${slot}`);
  }
  const member = campaignState.party.find(candidate => candidate.id === heroId);
  if (!member) throw new RangeError(`找不到遠征英雄：${heroId}`);
  member.equipment ||= { weapon: null, armor: null, relic: null };
  const equipped = member.equipment[slot];
  if (equipped?.uid === itemUid) return;
  if (!itemUid) {
    if (equipped) campaignState.bagItems.push(equipped);
    member.equipment[slot] = null;
    return;
  }
  const itemIndex = campaignState.bagItems.findIndex(item => item.uid === itemUid);
  const item = campaignState.bagItems[itemIndex];
  if (!item || item.type !== slot) {
    throw new RangeError('所選裝備不存在，或與裝備欄位類型不符。');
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
    const unit = battleUnits.find(candidate => candidate.faction === 'player' && candidate.id === member.id);
    if (!unit) return;

    member.hp = Math.max(1, Math.min(getEffectiveMaxHp(unit), unit.hp));
    member.exhaustion = unit.exhaustion ?? unit.exhaustionLevel ?? 0;
    member.exhaustionLevel = member.exhaustion;
    member.arcaneWard = unit.arcaneWard ? { ...unit.arcaneWard } : null;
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

export function executeShortRest() {
  if (campaignState.shortRests <= 0) return false;
  campaignState.shortRests = Math.min(MAX_SHORT_RESTS, campaignState.shortRests - 1);
  restoreParty(0.4);
  return true;
}

export function beginNextAct() {
  campaignState.act += 1;
  campaignState.mapLayers = createMapLayers(campaignState.act);
  campaignState.currentNodeId = null;
  campaignState.completedNodeIds = [];
  campaignState.party.forEach(member => {
    member.exhaustion = Math.max(0, (member.exhaustion ?? member.exhaustionLevel ?? 0) - 1);
    member.exhaustionLevel = member.exhaustion;
    member.arcaneWard = null;
    member.hp = getEffectiveMaxHp(member);
    member.spellSlots = copySpellSlots(member.maxSpellSlots);
    recoverPartyResources(member);
  });
}
