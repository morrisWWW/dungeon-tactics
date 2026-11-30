import { HERO_TEMPLATES } from '../data/heroes.js';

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
      member.hp = Math.min(member.maxHp, member.hp + Math.floor(member.maxHp * percent));
    }
    recoverPartyResources(member);
  });
}

export function startNewCampaign(heroIds, selectedSkillsMap = {}) {
  if (!Array.isArray(heroIds) || ![4, 6].includes(heroIds.length) || new Set(heroIds).size !== heroIds.length) {
    throw new RangeError('遠征需要恰好 4 名或 6 名不同的英雄。');
  }

  const party = heroIds.map(id => {
    const hero = HERO_TEMPLATES.find(template => template.id === id);
    if (!hero) throw new RangeError(`找不到英雄模板：${id}`);
    const selectedSkills = selectedSkillsMap[id] || hero.defaultSkills;

    return {
      id: hero.id,
      name: hero.name,
      className: hero.className.replace(/Lv\.\d+/, 'Lv.3'),
      level: 3,
      profBonus: hero.profBonus,
      icon: hero.icon,
      tokenBg: hero.tokenBg,
      maxHp: hero.maxHp,
      hp: hero.maxHp,
      ac: hero.ac,
      move: hero.move,
      stats: { ...hero.stats },
      spellSlots: copySpellSlots(hero.spellSlots),
      maxSpellSlots: copySpellSlots(hero.spellSlots),
      resourcePool: hero.resourcePool ? { ...hero.resourcePool } : null,
      maxResourcePool: hero.resourcePool?.max ?? null,
      selectedSkills: [...selectedSkills]
    };
  });

  campaignState.isCampaignMode = true;
  campaignState.act = 1;
  campaignState.level = 3;
  campaignState.partySize = party.length;
  campaignState.gold = 50;
  campaignState.shortRests = MAX_SHORT_RESTS;
  campaignState.mapLayers = createMapLayers(campaignState.act);
  campaignState.currentNodeId = null;
  campaignState.completedNodeIds = [];
  campaignState.party = party;
  campaignState.pendingReward = null;
  campaignState.isComplete = false;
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

    member.hp = Math.max(1, Math.min(member.maxHp, unit.hp));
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
    member.hp = member.maxHp;
    member.spellSlots = copySpellSlots(member.maxSpellSlots);
    recoverPartyResources(member);
  });
}
