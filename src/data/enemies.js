/** 三幕戰役敵軍模板與依隊伍規模調整的遭遇生成器。 */
export const ENEMY_ROSTER = [
  {
    templateId: 'goblin_slasher', name: '哥布林刀兵', role: '近戰突襲兵', icon: 'fa-skull',
    maxHp: 15, ac: 14, move: 6, stats: { str: 1, dex: 2, con: 0, int: -1, wis: -1 },
    attack: { name: '彎刀劈砍', range: 1, atkMod: 4, diceCount: 1, diceSides: 6, dmgMod: 2, dmgType: '揮砍' }
  },
  {
    templateId: 'goblin_archer', name: '哥布林弓箭手', role: '遠程狙擊手', icon: 'fa-bullseye',
    maxHp: 12, ac: 13, move: 6, stats: { str: -1, dex: 3, con: 0, int: 0, wis: 0 },
    attack: { name: '短弓射擊', range: 5, atkMod: 5, diceCount: 1, diceSides: 6, dmgMod: 3, dmgType: '穿刺' }
  },
  {
    templateId: 'goblin_shaman', name: '哥布林巫醫薩滿', role: '暗影施法 / 治療', icon: 'fa-staff-snake',
    maxHp: 18, ac: 13, move: 6, stats: { str: -1, dex: 2, con: 1, int: 1, wis: 3 },
    attack: { name: '暗影毒箭', range: 5, atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '暗蝕' },
    healSpell: { name: '部落治療術', range: 5, diceCount: 1, diceSides: 8, dmgMod: 3 }
  },
  {
    templateId: 'hobgoblin_guard', name: '大地精鐵衛', role: '重裝精英', icon: 'fa-shield-halved',
    maxHp: 27, ac: 16, move: 6, stats: { str: 3, dex: 1, con: 2, int: 0, wis: 1 },
    attack: { name: '軍用長劍', range: 1, atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '揮砍' }
  },
  {
    templateId: 'goblin_boss', name: '格魯克 · 哥布林督軍', role: '地牢頭目', icon: 'fa-crown', isBoss: true,
    maxHp: 48, ac: 16, move: 6, stats: { str: 4, dex: 2, con: 3, int: 0, wis: 1 },
    attack: { name: '戰斧重劈', range: 1, atkMod: 6, diceCount: 2, diceSides: 8, dmgMod: 4, dmgType: '揮砍' },
    warCryUsed: false
  }
];

const ACT_ENCOUNTERS = {
  1: {
    combat: [ENEMY_ROSTER[0], ENEMY_ROSTER[1], ENEMY_ROSTER[2], ENEMY_ROSTER[0]],
    elite: [ENEMY_ROSTER[3], ENEMY_ROSTER[1], ENEMY_ROSTER[2], ENEMY_ROSTER[0], ENEMY_ROSTER[3]],
    boss: [ENEMY_ROSTER[4], ENEMY_ROSTER[2], ENEMY_ROSTER[1], ENEMY_ROSTER[0]],
    reinforcements: [ENEMY_ROSTER[0], ENEMY_ROSTER[1], ENEMY_ROSTER[2], ENEMY_ROSTER[3]]
  },
  2: {
    combat: [
      {
        templateId: 'skeleton_archer', name: '骷髏射手', role: '遠程亡靈', icon: 'fa-bullseye', creatureType: 'undead',
        maxHp: 24, ac: 14, move: 6, stats: { str: 0, dex: 3, con: 1, int: -2, wis: 0 },
        attack: { name: '骨弓射擊', range: 6, atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '穿刺' }
      },
      {
        templateId: 'ghoul', name: '食屍鬼', role: '近戰亡靈', icon: 'fa-skull', creatureType: 'undead',
        maxHp: 30, ac: 13, move: 6, stats: { str: 1, dex: 2, con: 1, int: -2, wis: 0 },
        attack: { name: '腐爪撕裂', range: 1, atkMod: 4, diceCount: 2, diceSides: 6, dmgMod: 2, dmgType: '揮砍' }
      },
      {
        templateId: 'shadow_necromancer', name: '暗影死靈師', role: '遠程死靈施法者', icon: 'fa-hat-wizard', creatureType: 'undead',
        maxHp: 34, ac: 14, move: 6, stats: { str: -1, dex: 2, con: 2, int: 3, wis: 2 },
        attack: { name: '死靈箭', range: 6, atkMod: 6, diceCount: 2, diceSides: 8, dmgMod: 3, dmgType: '死靈' }
      }
    ],
    elite: [
      {
        templateId: 'skeleton_archer_elite', name: '墓穴骷髏射手', role: '精銳亡靈射手', icon: 'fa-bullseye', creatureType: 'undead',
        maxHp: 29, ac: 15, move: 6, stats: { str: 0, dex: 4, con: 1, int: -2, wis: 1 },
        attack: { name: '墓弓齊射', range: 7, atkMod: 6, diceCount: 1, diceSides: 10, dmgMod: 4, dmgType: '穿刺' }
      },
      {
        templateId: 'ghoul_elite', name: '墓穴食屍鬼', role: '精銳近戰亡靈', icon: 'fa-skull', creatureType: 'undead',
        maxHp: 38, ac: 14, move: 6, stats: { str: 2, dex: 2, con: 2, int: -2, wis: 1 },
        attack: { name: '腐爪撕裂', range: 1, atkMod: 5, diceCount: 2, diceSides: 8, dmgMod: 3, dmgType: '揮砍' }
      },
      {
        templateId: 'shadow_necromancer_elite', name: '暗影死靈師', role: '死靈施法者', icon: 'fa-hat-wizard', creatureType: 'undead',
        maxHp: 42, ac: 15, move: 6, stats: { str: -1, dex: 2, con: 2, int: 4, wis: 3 },
        attack: { name: '暗影長矛', range: 7, atkMod: 7, diceCount: 2, diceSides: 10, dmgMod: 4, dmgType: '死靈' }
      },
      {
        templateId: 'bone_guard', name: '骸骨守衛', role: '重裝亡靈', icon: 'fa-shield-halved', creatureType: 'undead',
        maxHp: 40, ac: 17, move: 6, stats: { str: 3, dex: 1, con: 3, int: -2, wis: 0 },
        attack: { name: '墓穴長刃', range: 1, atkMod: 6, diceCount: 2, diceSides: 6, dmgMod: 4, dmgType: '揮砍' }
      }
    ],
    boss: [
      {
        templateId: 'necromancer_high_priest', name: '死靈大祭司', role: '腐化地穴首領', icon: 'fa-skull-crossbones', isBoss: true, creatureType: 'undead',
        maxHp: 92, ac: 17, move: 6, stats: { str: -1, dex: 2, con: 4, int: 4, wis: 5 },
        attack: { name: '冥界權杖', range: 5, atkMod: 8, diceCount: 3, diceSides: 8, dmgMod: 4, dmgType: '死靈' }
      },
      {
        templateId: 'ghoul_guardian', name: '祭司侍從食屍鬼', role: '首領護衛', icon: 'fa-skull', creatureType: 'undead',
        maxHp: 35, ac: 14, move: 6, stats: { str: 2, dex: 2, con: 2, int: -2, wis: 1 },
        attack: { name: '腐爪撕裂', range: 1, atkMod: 5, diceCount: 2, diceSides: 6, dmgMod: 3, dmgType: '揮砍' }
      },
      {
        templateId: 'skeleton_archer_guard', name: '墓穴骷髏射手', role: '首領護衛', icon: 'fa-bullseye', creatureType: 'undead',
        maxHp: 27, ac: 15, move: 6, stats: { str: 0, dex: 4, con: 1, int: -2, wis: 1 },
        attack: { name: '骨弓射擊', range: 7, atkMod: 6, diceCount: 1, diceSides: 8, dmgMod: 4, dmgType: '穿刺' }
      }
    ],
    reinforcements: []
  },
  3: {
    combat: [
      {
        templateId: 'lava_lizard', name: '熔岩火蜥蜴', role: '熾熱突襲者', icon: 'fa-dragon', creatureType: 'monstrosity',
        maxHp: 38, ac: 15, move: 6, stats: { str: 3, dex: 2, con: 3, int: -3, wis: 1 },
        attack: { name: '熔岩撕咬', range: 1, atkMod: 6, diceCount: 2, diceSides: 8, dmgMod: 4, dmgType: '火焰' }
      },
      {
        templateId: 'abyssal_berserker', name: '深淵狂戰士', role: '重型近戰', icon: 'fa-axe-battle', creatureType: 'fiend',
        maxHp: 46, ac: 16, move: 6, stats: { str: 4, dex: 2, con: 3, int: -1, wis: 1 },
        attack: { name: '深淵巨斧', range: 1, atkMod: 7, diceCount: 2, diceSides: 10, dmgMod: 4, dmgType: '揮砍' }
      },
      {
        templateId: 'red_dragon_priest', name: '紅龍祭司', role: '火焰祭司', icon: 'fa-fire', creatureType: 'humanoid',
        maxHp: 42, ac: 16, move: 6, stats: { str: 1, dex: 2, con: 3, int: 2, wis: 3 },
        attack: { name: '龍焰法杖', range: 6, atkMod: 7, diceCount: 2, diceSides: 10, dmgMod: 4, dmgType: '火焰' }
      }
    ],
    elite: [
      {
        templateId: 'lava_lizard_elite', name: '熔岩火蜥蜴', role: '精銳熾熱突襲者', icon: 'fa-dragon', creatureType: 'monstrosity',
        maxHp: 48, ac: 16, move: 6, stats: { str: 4, dex: 2, con: 4, int: -3, wis: 1 },
        attack: { name: '熔岩撕咬', range: 1, atkMod: 7, diceCount: 2, diceSides: 10, dmgMod: 4, dmgType: '火焰' }
      },
      {
        templateId: 'abyssal_berserker_elite', name: '深淵狂戰士', role: '深淵精英', icon: 'fa-axe-battle', creatureType: 'fiend',
        maxHp: 55, ac: 17, move: 6, stats: { str: 5, dex: 2, con: 4, int: -1, wis: 1 },
        attack: { name: '深淵巨斧', range: 1, atkMod: 8, diceCount: 2, diceSides: 10, dmgMod: 5, dmgType: '揮砍' }
      },
      {
        templateId: 'red_dragon_priest_elite', name: '紅龍大祭司', role: '精英火焰施法者', icon: 'fa-fire', creatureType: 'humanoid',
        maxHp: 54, ac: 17, move: 6, stats: { str: 1, dex: 2, con: 4, int: 3, wis: 4 },
        attack: { name: '龍焰法杖', range: 7, atkMod: 8, diceCount: 3, diceSides: 8, dmgMod: 4, dmgType: '火焰' }
      },
      {
        templateId: 'ember_guard', name: '祭壇餘燼衛士', role: '重裝守衛', icon: 'fa-shield-halved', creatureType: 'elemental',
        maxHp: 58, ac: 18, move: 6, stats: { str: 4, dex: 1, con: 4, int: -1, wis: 1 },
        attack: { name: '熾焰巨刃', range: 1, atkMod: 8, diceCount: 2, diceSides: 8, dmgMod: 5, dmgType: '火焰' }
      }
    ],
    boss: [
      {
        templateId: 'young_red_dragon', name: '幼年紅龍', role: '龍炎祭壇終焉首領', icon: 'fa-dragon', isBoss: true, creatureType: 'dragon',
        maxHp: 132, ac: 18, move: 8, stats: { str: 6, dex: 1, con: 5, int: 2, wis: 3 },
        attack: { name: '紅龍利爪', range: 1, atkMod: 9, diceCount: 3, diceSides: 8, dmgMod: 5, dmgType: '揮砍' }
      },
      {
        templateId: 'red_dragon_priest_guard', name: '紅龍祭司', role: '龍裔護衛', icon: 'fa-fire', creatureType: 'humanoid',
        maxHp: 48, ac: 16, move: 6, stats: { str: 1, dex: 2, con: 3, int: 2, wis: 3 },
        attack: { name: '龍焰法杖', range: 6, atkMod: 7, diceCount: 2, diceSides: 8, dmgMod: 4, dmgType: '火焰' }
      },
      {
        templateId: 'abyssal_berserker_guard', name: '深淵狂戰士', role: '龍裔護衛', icon: 'fa-axe-battle', creatureType: 'fiend',
        maxHp: 50, ac: 16, move: 6, stats: { str: 4, dex: 2, con: 3, int: -1, wis: 1 },
        attack: { name: '深淵巨斧', range: 1, atkMod: 7, diceCount: 2, diceSides: 10, dmgMod: 4, dmgType: '揮砍' }
      }
    ],
    reinforcements: []
  }
};

const SPAWN_CELLS = [
  { x: 12, y: 3 }, { x: 14, y: 4 }, { x: 15, y: 6 }, { x: 12, y: 8 },
  { x: 14, y: 9 }, { x: 15, y: 11 }, { x: 13, y: 13 }, { x: 11, y: 5 }
];

function shuffle(items) {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

export function generateEncounterForNode(act, nodeType, partySize) {
  const actPool = ACT_ENCOUNTERS[act];
  if (!actPool || !['combat', 'elite', 'boss'].includes(nodeType)) {
    throw new RangeError(`無效的戰役遭遇：Act ${act} / ${nodeType}`);
  }
  if (![4, 6].includes(partySize)) {
    throw new RangeError('遭遇生成只支援 4 人或 6 人隊伍。');
  }

  const encounter = actPool[nodeType].map(enemy => structuredClone(enemy));
  if (partySize === 6) {
    const reinforcements = actPool.reinforcements.length
      ? actPool.reinforcements
      : actPool.combat;
    const extraCount = 1 + Math.floor(Math.random() * 2);
    for (let index = 0; index < extraCount; index++) {
      encounter.push(structuredClone(reinforcements[Math.floor(Math.random() * reinforcements.length)]));
    }
  }

  const spawnCells = shuffle(SPAWN_CELLS).slice(0, encounter.length);
  const nameCounts = new Map();
  return encounter.map((enemy, index) => {
    const count = (nameCounts.get(enemy.name) || 0) + 1;
    nameCounts.set(enemy.name, count);
    return {
      ...enemy,
      templateId: `${enemy.templateId}_${index}`,
      name: count > 1 ? `${enemy.name} ${count}` : enemy.name,
      stats: { ...enemy.stats },
      attack: { ...enemy.attack },
      x: spawnCells[index].x,
      y: spawnCells[index].y
    };
  });
}
