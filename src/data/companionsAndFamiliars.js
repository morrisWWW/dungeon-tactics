/**
 * 遊俠馴獸師野獸夥伴（8 種 CR ≤ 1/4）、邪術師鎖鏈魔契進階魔寵（4 種）
 * 與法師《尋獲魔寵》標準魔寵數據表（PHB & MM 原文）
 * 嚴格對照 docs/rules/07_roster_decisions.md 第 8、11、12 節附錄建置。
 */

/** 8. 遊俠馴獸師可用野獸夥伴（CR ≤ 1/4 且體型 ≤ 中型，共 8 種） */
export const RANGER_BEAST_COMPANIONS = [
  {
    id: 'wolf',
    choiceId: 'rn_companion_wolf',
    name: '惡狼 (Wolf)',
    size: '中型',
    crLabel: 'CR 1/4',
    icon: 'fa-dog',
    baseAc: 13,
    baseHp: 11,
    move: 8,
    speedText: '40 呎 (8 格)',
    stats: { str: 1, dex: 2, con: 1, int: -4, wis: 1, cha: -2 },
    packTactics: true,
    traits: ['集群戰術（目標 5 呎內有盟友時攻擊優勢）'],
    basicAttack: {
      id: 'comp_wolf_bite',
      name: '惡狼啃咬',
      type: 'attack_save',
      range: 1,
      baseAtkMod: 4,
      diceCount: 2,
      diceSides: 4,
      baseDmgMod: 2,
      dmgType: '穿刺',
      isWeaponAttack: true,
      saveStat: 'str',
      saveDc: 11,
      applyStatus: { id: 'prone', name: '倒地', duration: 99, prone: true, attackDisadvantage: true },
      desc: '近戰武器攻擊：+4+熟練命中，2d4+2+熟練穿刺傷；目標須過 DC 11 力量豁免，失敗則倒地。'
    }
  },
  {
    id: 'panther',
    choiceId: 'rn_companion_panther',
    name: '黑豹／豹 (Panther)',
    size: '中型',
    crLabel: 'CR 1/4',
    icon: 'fa-cat',
    baseAc: 12,
    baseHp: 13,
    move: 10,
    speedText: '50 呎 (10 格)',
    stats: { str: 2, dex: 2, con: 0, int: -4, wis: 2, cha: -2 },
    pounce: { minMove: 4, saveDc: 12 },
    traits: ['撲擊（移動 20 呎後利爪命中，DC 12 力量豁免失敗倒地並可用附贈動作追加啃咬）'],
    basicAttack: {
      id: 'comp_panther_claw',
      name: '黑豹利爪',
      type: 'attack',
      range: 1,
      baseAtkMod: 4,
      diceCount: 1,
      diceSides: 4,
      baseDmgMod: 2,
      dmgType: '揮砍',
      isWeaponAttack: true,
      isPounceClaw: true,
      desc: '近戰武器攻擊：+4+熟練命中，1d4+2+熟練揮砍傷（移動滿 4 格命中觸發撲擊：DC 12 力量倒地並追加啃咬）。'
    },
    extraSkills: [
      {
        id: 'comp_panther_bite',
        name: '黑豹啃咬',
        icon: 'fa-teeth',
        type: 'attack',
        range: 1,
        baseAtkMod: 4,
        diceCount: 1,
        diceSides: 6,
        baseDmgMod: 2,
        dmgType: '穿刺',
        isWeaponAttack: true,
        desc: '近戰武器攻擊：+4+熟練命中，1d6+2+熟練穿刺傷。'
      }
    ]
  },
  {
    id: 'boar',
    choiceId: 'rn_companion_boar',
    name: '野豬 (Boar)',
    size: '中型',
    crLabel: 'CR 1/4',
    icon: 'fa-paw',
    baseAc: 11,
    baseHp: 11,
    move: 8,
    speedText: '40 呎 (8 格)',
    stats: { str: 1, dex: 0, con: 1, int: -4, wis: -1, cha: -3 },
    charge: { minMove: 4, extraDice: { count: 1, sides: 6 }, dmgType: '揮砍', saveDc: 11 },
    relentlessMaxDmg: 7,
    traits: [
      '衝鋒（移動 20 呎後命中額外 +1d6 傷且 DC 11 力量豁免失敗倒地）',
      '堅韌（HP 降至 0 且傷害 ≤ 7 時改為留 1 HP，1 次／休）'
    ],
    basicAttack: {
      id: 'comp_boar_tusk',
      name: '野豬獠牙',
      type: 'attack',
      range: 1,
      baseAtkMod: 3,
      diceCount: 1,
      diceSides: 6,
      baseDmgMod: 1,
      dmgType: '揮砍',
      isWeaponAttack: true,
      desc: '近戰武器攻擊：+3+熟練命中，1d6+1+熟練揮砍傷（移動滿 4 格觸發衝鋒）。'
    }
  },
  {
    id: 'giant_badger',
    choiceId: 'rn_companion_giant_badger',
    name: '巨獾 (Giant Badger)',
    size: '中型',
    crLabel: 'CR 1/4',
    icon: 'fa-paw',
    baseAc: 10,
    baseHp: 13,
    move: 6,
    speedText: '30 呎 (6 格)',
    stats: { str: 1, dex: 0, con: 2, int: -4, wis: 1, cha: -3 },
    beastMultiattack: true,
    traits: ['多重攻擊（1 次啃咬 + 1 次利爪）'],
    basicAttack: {
      id: 'comp_badger_bite',
      name: '巨獾啃咬',
      type: 'attack',
      range: 1,
      baseAtkMod: 2,
      diceCount: 1,
      diceSides: 6,
      baseDmgMod: 1,
      dmgType: '穿刺',
      isWeaponAttack: true,
      desc: '多重攻擊第一擊：+2+熟練命中，1d6+1+熟練穿刺傷，隨後追加利爪。'
    },
    secondaryAttack: {
      id: 'comp_badger_claws',
      name: '巨獾利爪',
      type: 'attack',
      range: 1,
      baseAtkMod: 2,
      diceCount: 2,
      diceSides: 4,
      baseDmgMod: 1,
      dmgType: '揮砍',
      isWeaponAttack: true,
      desc: '多重攻擊第二擊：+2+熟練命中，2d4+1+熟練揮砍傷。'
    }
  },
  {
    id: 'giant_poisonous_snake',
    choiceId: 'rn_companion_giant_poisonous_snake',
    name: '巨毒蛇 (Giant Poisonous Snake)',
    size: '中型',
    crLabel: 'CR 1/4',
    icon: 'fa-staff-snake',
    baseAc: 14,
    baseHp: 11,
    move: 6,
    speedText: '30 呎 (6 格)',
    stats: { str: 0, dex: 4, con: 1, int: -4, wis: 0, cha: -4 },
    traits: ['10 呎觸及毒牙（命中附加 DC 11 體質豁免 3d6 毒素傷害，成功減半）'],
    basicAttack: {
      id: 'comp_snake_bite',
      name: '巨毒蛇啃咬',
      type: 'attack_save',
      range: 2,
      reachWeapon: true,
      baseAtkMod: 6,
      diceCount: 1,
      diceSides: 4,
      baseDmgMod: 4,
      dmgType: '穿刺',
      isWeaponAttack: true,
      saveStat: 'con',
      saveDc: 11,
      saveExtraDamage: { diceCount: 3, diceSides: 6, dmgType: '毒素', halfOnSave: true },
      desc: '近戰武器攻擊：觸及 10 呎（2 格），+6+熟練命中，1d4+4+熟練穿刺傷，目標須過 DC 11 體質豁免，失敗受 3d6 毒素傷，成功減半。'
    }
  },
  {
    id: 'giant_owl',
    choiceId: 'rn_companion_giant_owl',
    name: '巨貓頭鷹 (Giant Owl)',
    size: '中型',
    crLabel: 'CR 1/4',
    icon: 'fa-feather',
    baseAc: 12,
    baseHp: 19,
    move: 12,
    speedText: '步行 5 呎 / 飛行 60 呎 (12 格)',
    stats: { str: 1, dex: 2, con: 1, int: -1, wis: 1, cha: 0 },
    flyby: true,
    hasFlySpeed: true,
    traits: ['飛掠（Flyby：飛離敵人觸及範圍時不觸發借機攻擊）'],
    basicAttack: {
      id: 'comp_owl_talons',
      name: '巨貓頭鷹利爪',
      type: 'attack',
      range: 1,
      baseAtkMod: 3,
      diceCount: 2,
      diceSides: 6,
      baseDmgMod: 1,
      dmgType: '揮砍',
      isWeaponAttack: true,
      desc: '近戰武器攻擊：+3+熟練命中，2d6+1+熟練揮砍傷（搭配飛掠特性可安全進出戰線）。'
    }
  },
  {
    id: 'blood_hawk',
    choiceId: 'rn_companion_blood_hawk',
    name: '血鷹 (Blood Hawk)',
    size: '小型',
    crLabel: 'CR 1/8',
    icon: 'fa-crow',
    baseAc: 12,
    baseHp: 7,
    move: 12,
    speedText: '步行 10 呎 / 飛行 60 呎 (12 格)',
    stats: { str: -2, dex: 2, con: 0, int: -4, wis: 2, cha: -3 },
    packTactics: true,
    hasFlySpeed: true,
    traits: ['集群戰術（目標 5 呎內有盟友時攻擊優勢）', '飛行 60 呎'],
    basicAttack: {
      id: 'comp_hawk_beak',
      name: '血鷹喙啄',
      type: 'attack',
      range: 1,
      baseAtkMod: 4,
      diceCount: 1,
      diceSides: 4,
      baseDmgMod: 2,
      dmgType: '穿刺',
      isWeaponAttack: true,
      desc: '近戰武器攻擊：+4+熟練命中，1d4+2+熟練穿刺傷（集群戰術提供優勢）。'
    }
  },
  {
    id: 'giant_crab',
    choiceId: 'rn_companion_giant_crab',
    name: '巨蟹 (Giant Crab)',
    size: '中型',
    crLabel: 'CR 1/8',
    icon: 'fa-shield',
    baseAc: 15,
    baseHp: 13,
    move: 6,
    speedText: '30 呎 (6 格)',
    stats: { str: 1, dex: 2, con: 0, int: -5, wis: -1, cha: -4 },
    traits: ['巨螯擒抱（命中即自動擒抱目標，逃脫 DC 11）'],
    basicAttack: {
      id: 'comp_crab_claw',
      name: '巨蟹巨螯',
      type: 'attack',
      range: 1,
      baseAtkMod: 3,
      diceCount: 1,
      diceSides: 6,
      baseDmgMod: 1,
      dmgType: '鈍擊',
      isWeaponAttack: true,
      applyStatusOnHit: {
        id: 'grappled',
        name: '擒抱 (巨螯)',
        duration: 99,
        grappled: true,
        rooted: true,
        escapeDc: 11
      },
      desc: '近戰武器攻擊：+3+熟練命中，1d6+1+熟練鈍擊傷，命中即自動擒抱目標（逃脫 DC 11）。'
    }
  }
];

/** 11. 邪術師鎖鏈魔契專屬進階魔寵（PHB p.107 & MM 原文，共 4 種） */
export const CHAIN_FAMILIARS = [
  {
    id: 'imp',
    name: '小魔鬼 (Imp)',
    isChainFamiliar: true,
    creatureType: 'fiend',
    size: '微型',
    icon: 'fa-fire',
    ac: 13,
    maxHp: 10,
    move: 8,
    speedText: '步行 20 呎 / 飛行 40 呎 (8 格)',
    stats: { str: -2, dex: 3, con: 1, int: 0, wis: 1, cha: 2 },
    fireImmune: true,
    poisonImmune: true,
    coldResist: true,
    physResist: true,
    magicResistance: true,
    devilsSight: true,
    traits: [
      '抗性：冷凍；非魔法且非鍍銀物理傷害',
      '免疫：火焰、毒素',
      '魔鬼視界（120 呎穿透魔法黑暗）',
      '魔法抗性（對抗法術與魔法效應豁免優勢）'
    ],
    basicAttack: {
      id: 'fam_imp_sting',
      name: '小魔鬼毒刺 (Sting)',
      type: 'attack_save',
      range: 1,
      atkMod: 5,
      diceCount: 1,
      diceSides: 4,
      dmgMod: 3,
      dmgType: '穿刺',
      isWeaponAttack: true,
      saveStat: 'con',
      saveDc: 11,
      saveExtraDamage: { diceCount: 3, diceSides: 6, dmgType: '毒素', halfOnSave: true },
      desc: '近戰武器攻擊：+5 命中，1d4+3 穿刺傷，目標過 DC 11 體質豁免，失敗受 3d6 毒素傷，成功減半。'
    },
    extraSkills: [
      {
        id: 'fam_imp_invisibility',
        name: '魔鬼隱形 (Invisibility)',
        icon: 'fa-eye-slash',
        type: 'buff',
        range: 0,
        targetSelfOnly: true,
        concentration: true,
        applyStatus: { id: 'invisibility', name: '隱形', duration: 99, invisible: true, incomingDisadvantage: true },
        durationText: '專注 · 攻擊時現形',
        desc: '【主要動作 · 專注】小魔鬼進入隱形狀態直到發動攻擊或專注中斷。'
      }
    ]
  },
  {
    id: 'pseudodragon',
    name: '偽龍 (Pseudodragon)',
    isChainFamiliar: true,
    creatureType: 'dragon',
    size: '微型',
    icon: 'fa-dragon',
    ac: 13,
    maxHp: 7,
    move: 12,
    speedText: '步行 15 呎 / 飛行 60 呎 (12 格)',
    stats: { str: -2, dex: 2, con: 1, int: 0, wis: 1, cha: 0 },
    blindsight: 2,
    magicResistance: true,
    traits: ['盲視 10 呎、黑暗視覺 60 呎', '敏銳感官', '魔法抗性（對抗法術豁免優勢）'],
    basicAttack: {
      id: 'fam_pseudo_sting',
      name: '偽龍毒刺 (Sting)',
      type: 'attack_save',
      range: 1,
      atkMod: 4,
      diceCount: 1,
      diceSides: 4,
      dmgMod: 2,
      dmgType: '穿刺',
      isWeaponAttack: true,
      saveStat: 'con',
      saveDc: 11,
      failByFiveUnconscious: true,
      applyStatus: { id: 'poisoned', name: '中毒 (偽龍毒)', duration: 99, poisoned: true, attackDisadvantage: true },
      desc: '近戰武器攻擊：+4 命中，1d4+2 穿刺傷；目標過 DC 11 體質豁免，失敗陷入中毒（失敗超過 5 點同時陷入昏迷，受傷甦醒）。'
    },
    extraSkills: [
      {
        id: 'fam_pseudo_bite',
        name: '偽龍啃咬 (Bite)',
        icon: 'fa-teeth',
        type: 'attack',
        range: 1,
        atkMod: 4,
        diceCount: 1,
        diceSides: 4,
        dmgMod: 2,
        dmgType: '穿刺',
        isWeaponAttack: true,
        desc: '近戰武器攻擊：+4 命中，1d4+2 穿刺傷。'
      }
    ]
  },
  {
    id: 'quasit',
    name: '夸塞魔 (Quasit)',
    isChainFamiliar: true,
    creatureType: 'fiend',
    size: '微型',
    icon: 'fa-skull',
    ac: 13,
    maxHp: 7,
    move: 8,
    speedText: '40 呎 (8 格)',
    stats: { str: -3, dex: 3, con: 0, int: -2, wis: 0, cha: 0 },
    poisonImmune: true,
    coldResist: true,
    fireResist: true,
    lightningResist: true,
    physResist: true,
    magicResistance: true,
    traits: [
      '抗性：冷凍、火焰、閃電；非魔法物理傷害',
      '免疫：毒素',
      '魔法抗性（對抗法術豁免優勢）'
    ],
    basicAttack: {
      id: 'fam_quasit_claws',
      name: '夸塞魔利爪 (Claws)',
      type: 'attack_save',
      range: 1,
      atkMod: 4,
      diceCount: 1,
      diceSides: 4,
      dmgMod: 3,
      dmgType: '穿刺',
      isWeaponAttack: true,
      saveStat: 'con',
      saveDc: 10,
      saveExtraDamage: { diceCount: 2, diceSides: 4, dmgType: '毒素', halfOnSave: false },
      applyStatus: { id: 'poisoned', name: '中毒 (惡魔爪毒)', duration: 10, poisoned: true, attackDisadvantage: true, repeatSave: 'con', saveDc: 10 },
      desc: '近戰武器攻擊：+4 命中，1d4+3 穿刺傷；目標過 DC 10 體質豁免，失敗受 2d4 毒素傷並陷入中毒 1 分鐘（每回合結束重骰）。'
    },
    extraSkills: [
      {
        id: 'fam_quasit_scare',
        name: '夸塞魔驚嚇 (Scare · 1/日)',
        icon: 'fa-face-grimace',
        costType: 'encounter',
        type: 'save_status',
        range: 4,
        saveStat: 'wis',
        saveDc: 10,
        durationText: '10 輪 · 1 次／日',
        applyStatus: { id: 'frightened', name: '恐懼', duration: 10, frightened: true, repeatSave: 'wis', saveDc: 10 },
        desc: '【主要動作 · 1 次／日 · 射程 20 呎】目標過 DC 10 感知豁免，失敗陷入恐懼 1 分鐘。'
      },
      {
        id: 'fam_quasit_invisibility',
        name: '惡魔隱形 (Invisibility)',
        icon: 'fa-eye-slash',
        type: 'buff',
        range: 0,
        targetSelfOnly: true,
        concentration: true,
        applyStatus: { id: 'invisibility', name: '隱形', duration: 99, invisible: true, incomingDisadvantage: true },
        durationText: '專注 · 攻擊時現形',
        desc: '【主要動作 · 專注】夸塞魔進入隱形狀態直到發動攻擊或專注中斷。'
      }
    ]
  },
  {
    id: 'sprite',
    name: '精類 (Sprite)',
    isChainFamiliar: true,
    creatureType: 'fey',
    size: '微型',
    icon: 'fa-sparkles',
    ac: 15,
    maxHp: 2,
    move: 8,
    speedText: '步行 10 呎 / 飛行 40 呎 (8 格)',
    stats: { str: -4, dex: 4, con: 0, int: 2, wis: 1, cha: 0 },
    traits: ['飛行 40 呎', '精類毒箭（命中 DC 10 體質中毒，結果 ≤ 5 同時昏迷）'],
    basicAttack: {
      id: 'fam_sprite_shortbow',
      name: '精類短弓 (Shortbow)',
      type: 'attack_save',
      range: 16,
      isRangedWeapon: true,
      atkMod: 6,
      diceCount: 1,
      diceSides: 1,
      dmgMod: 0,
      dmgType: '穿刺',
      isWeaponAttack: true,
      saveStat: 'con',
      saveDc: 10,
      resultFiveOrLessUnconscious: true,
      applyStatus: { id: 'poisoned', name: '中毒 (精類毒箭)', duration: 10, poisoned: true, attackDisadvantage: true },
      desc: '遠程武器攻擊：射程 40/160 呎，+6 命中，1 點穿刺傷；目標過 DC 10 體質豁免，失敗陷入中毒 1 分鐘（豁免結果 ≤ 5 同時陷入昏迷）。'
    },
    extraSkills: [
      {
        id: 'fam_sprite_longsword',
        name: '精類長劍 (Longsword)',
        icon: 'fa-sword',
        type: 'attack',
        range: 1,
        atkMod: 2,
        diceCount: 1,
        diceSides: 1,
        dmgMod: 0,
        dmgType: '揮砍',
        isWeaponAttack: true,
        desc: '近戰武器攻擊：+2 命中，1 點揮砍傷。'
      },
      {
        id: 'fam_sprite_invisibility',
        name: '精類隱形 (Invisibility)',
        icon: 'fa-eye-slash',
        type: 'buff',
        range: 0,
        targetSelfOnly: true,
        concentration: true,
        applyStatus: { id: 'invisibility', name: '隱形', duration: 99, invisible: true, incomingDisadvantage: true },
        durationText: '專注 · 攻擊或施法時現形',
        desc: '【主要動作 · 專注】精類進入隱形狀態直到發動攻擊、施法或專注中斷。'
      }
    ]
  }
];

/** 12. 法師《尋獲魔寵》標準魔寵數據表（PHB p.240 & MM Appendix A 原文） */
export const STANDARD_FAMILIARS = [
  {
    id: 'owl',
    name: '貓頭鷹 (Owl)',
    size: '微型',
    icon: 'fa-feather',
    ac: 11,
    maxHp: 1,
    move: 12,
    speedText: '步行 5 呎 / 飛行 60 呎 (12 格)',
    stats: { str: -4, dex: 1, con: -1, int: -4, wis: 1, cha: -2 },
    flyby: true,
    hasFlySpeed: true,
    cannotAttack: true,
    traits: ['黑暗視覺 120 呎', '飛掠（Flyby：飛離敵人觸及範圍時不觸發借機攻擊，最強安全協助魔寵）']
  },
  {
    id: 'raven',
    name: '渡鴉 (Raven)',
    size: '微型',
    icon: 'fa-crow',
    ac: 12,
    maxHp: 1,
    move: 10,
    speedText: '步行 10 呎 / 飛行 50 呎 (10 格)',
    stats: { str: -4, dex: 2, con: -1, int: -4, wis: 1, cha: -2 },
    hasFlySpeed: true,
    cannotAttack: true,
    traits: ['擬聲（Mimicry）', '飛行 50 呎']
  },
  {
    id: 'hawk',
    name: '鷹 (Hawk)',
    size: '微型',
    icon: 'fa-feather-pointed',
    ac: 13,
    maxHp: 1,
    move: 12,
    speedText: '步行 10 呎 / 飛行 60 呎 (12 格)',
    stats: { str: -3, dex: 3, con: -1, int: -4, wis: 2, cha: -2 },
    hasFlySpeed: true,
    cannotAttack: true,
    traits: ['敏銳視覺（視覺察覺優勢）', '飛行 60 呎']
  },
  {
    id: 'bat',
    name: '蝙蝠 (Bat)',
    size: '微型',
    icon: 'fa-bat',
    ac: 12,
    maxHp: 1,
    move: 6,
    speedText: '步行 5 呎 / 飛行 30 呎 (6 格)',
    stats: { str: -4, dex: 2, con: -1, int: -4, wis: 1, cha: -3 },
    blindsight: 12,
    hasFlySpeed: true,
    cannotAttack: true,
    traits: ['盲視 60 呎（不受黑暗術或隱形遮蔽影響）']
  },
  {
    id: 'cat',
    name: '貓 (Cat)',
    size: '微型',
    icon: 'fa-cat',
    ac: 12,
    maxHp: 2,
    move: 8,
    speedText: '40 呎 (8 格) / 攀爬 30 呎',
    stats: { str: -4, dex: 2, con: 0, int: -4, wis: 1, cha: -2 },
    cannotAttack: true,
    traits: ['隱匿 +4', '敏捷機動 40 呎']
  },
  {
    id: 'weasel',
    name: '黃鼠狼 (Weasel)',
    size: '微型',
    icon: 'fa-paw',
    ac: 13,
    maxHp: 1,
    move: 6,
    speedText: '30 呎 (6 格)',
    stats: { str: -4, dex: 3, con: -1, int: -4, wis: 1, cha: -4 },
    cannotAttack: true,
    traits: ['隱匿 +5', '敏銳聽覺與嗅覺']
  },
  {
    id: 'poisonous_snake',
    name: '毒蛇 (Poisonous Snake)',
    size: '微型',
    icon: 'fa-staff-snake',
    ac: 13,
    maxHp: 2,
    move: 6,
    speedText: '30 呎 (6 格) / 游泳 30 呎',
    stats: { str: -4, dex: 3, con: 0, int: -5, wis: 0, cha: -4 },
    blindsight: 2,
    cannotAttack: true,
    traits: ['盲視 10 呎', '游泳 30 呎']
  },
  {
    id: 'crab',
    name: '螃蟹 (Crab)',
    size: '微型',
    icon: 'fa-shield',
    ac: 11,
    maxHp: 2,
    move: 4,
    speedText: '20 呎 (4 格) / 游泳 20 呎',
    stats: { str: -4, dex: 0, con: 0, int: -5, wis: -1, cha: -4 },
    blindsight: 6,
    cannotAttack: true,
    traits: ['盲視 30 呎', '兩棲']
  },
  {
    id: 'frog',
    name: '青蛙 (Frog)',
    size: '微型',
    icon: 'fa-frog',
    ac: 11,
    maxHp: 1,
    move: 4,
    speedText: '20 呎 (4 格) / 游泳 20 呎',
    stats: { str: -5, dex: 1, con: -1, int: -5, wis: -1, cha: -4 },
    cannotAttack: true,
    traits: ['兩棲', '立定跳躍', '適合偵察與傳遞觸碰法術']
  },
  {
    id: 'rat',
    name: '老鼠 (Rat)',
    size: '微型',
    icon: 'fa-paw',
    ac: 10,
    maxHp: 1,
    move: 4,
    speedText: '20 呎 (4 格)',
    stats: { str: -4, dex: 0, con: -1, int: -4, wis: 0, cha: -3 },
    cannotAttack: true,
    traits: ['黑暗視覺 30 呎', '敏銳嗅覺', '適合偵察與傳遞觸碰法術']
  },
  {
    id: 'lizard',
    name: '蜥蜴 (Lizard)',
    size: '微型',
    icon: 'fa-dragon',
    ac: 10,
    maxHp: 2,
    move: 4,
    speedText: '20 呎 (4 格) / 攀爬 20 呎',
    stats: { str: -4, dex: 0, con: 0, int: -5, wis: -1, cha: -4 },
    cannotAttack: true,
    traits: ['黑暗視覺 30 呎', '攀爬 20 呎']
  },
  {
    id: 'octopus',
    name: '章魚 (Octopus)',
    size: '小型',
    icon: 'fa-water',
    ac: 12,
    maxHp: 3,
    move: 6,
    speedText: '步行 5 呎 / 游泳 30 呎 (6 格)',
    stats: { str: -3, dex: 2, con: 0, int: -4, wis: 0, cha: -3 },
    cannotAttack: true,
    traits: ['水下偽裝', '黑暗視覺 30 呎']
  },
  {
    id: 'sea_horse',
    name: '海馬 (Sea Horse)',
    size: '微型',
    icon: 'fa-fish',
    ac: 11,
    maxHp: 1,
    move: 4,
    speedText: '游泳 20 呎 (4 格)',
    stats: { str: -5, dex: 1, con: -1, int: -5, wis: 0, cha: -4 },
    cannotAttack: true,
    traits: ['水下呼吸', '微型偵察魔寵']
  }
];

export function getRangerCompanionById(id) {
  return RANGER_BEAST_COMPANIONS.find(beast => beast.id === id || beast.choiceId === id) || RANGER_BEAST_COMPANIONS[0];
}

export function getAvailableFamiliars(isPactOfTheChain = false) {
  return isPactOfTheChain
    ? [...CHAIN_FAMILIARS, ...STANDARD_FAMILIARS]
    : [...STANDARD_FAMILIARS];
}

/** 依遊俠等級與熟練加值建立馴獸師野獸夥伴戰鬥數據 */
export function buildScaledRangerCompanion(template, rangerLevel = 3, profBonus = 2) {
  const maxHp = Math.max(template.baseHp, 4 * rangerLevel);
  const scaleAtk = (atk) => atk ? ({
    ...structuredClone(atk),
    atkMod: (atk.baseAtkMod ?? atk.atkMod ?? 0) + profBonus,
    dmgMod: (atk.baseDmgMod ?? atk.dmgMod ?? 0) + profBonus
  }) : null;
  return {
    ...structuredClone(template),
    ac: template.baseAc + profBonus,
    maxHp,
    hp: maxHp,
    basicAttack: scaleAtk(template.basicAttack),
    secondaryAttack: scaleAtk(template.secondaryAttack),
    extraSkills: (template.extraSkills || []).map(scaleAtk)
  };
}
