/**
 * D&D 5e (2014) Monster Manual 怪物圖鑑（CR 1/8–6 · 含 CR 2 召喚野獸與真實體型佔格）
 * 以及三幕多主題敵軍編制生成器（每階 4–5 種主題組合）。
 * 嚴格對齊 docs/rules/06_monster_manual.md 與 docs/rules/00_tactical_adaptation.md。
 */

/** 德魯伊 3 環《召喚動物》CR 2 野獸池（全 6 種，MM Appendix A 原文） */
export const CR2_SUMMON_BEASTS = [
  {
    id: 'cave_bear',
    name: '洞熊 (Cave Bear)',
    cr: 2,
    size: 'large',
    creatureType: 'beast',
    icon: 'fa-paw',
    tokenBg: 'from-amber-700 to-stone-900 border-amber-300',
    ac: 12,
    maxHp: 42,
    move: 8,
    stats: { str: 5, dex: 0, con: 3, int: -4, wis: 1, cha: -2 },
    basicAttack: {
      id: 'summon_cave_bear_bite',
      name: '洞熊啃咬',
      type: 'attack',
      range: 1,
      atkMod: 7,
      diceCount: 1,
      diceSides: 8,
      dmgMod: 5,
      dmgType: '穿刺',
      isWeaponAttack: true
    },
    secondaryAttack: {
      id: 'summon_cave_bear_claw',
      name: '洞熊利爪',
      type: 'attack',
      range: 1,
      atkMod: 7,
      diceCount: 2,
      diceSides: 6,
      dmgMod: 5,
      dmgType: '揮砍',
      isWeaponAttack: true
    },
    beastMultiattack: true,
    traitsSummary: '大型 (3格) · 多重攻擊（啃咬 1d8+5 ＋ 利爪 2d6+5）'
  },
  {
    id: 'giant_boar',
    name: '巨野豬 (Giant Boar)',
    cr: 2,
    size: 'large',
    creatureType: 'beast',
    icon: 'fa-hippo',
    tokenBg: 'from-orange-700 to-stone-900 border-orange-300',
    ac: 12,
    maxHp: 42,
    move: 8,
    stats: { str: 3, dex: 0, con: 3, int: -4, wis: -2, cha: -3 },
    basicAttack: {
      id: 'summon_giant_boar_tusk',
      name: '巨野豬獠牙',
      type: 'attack',
      range: 1,
      atkMod: 5,
      diceCount: 2,
      diceSides: 6,
      dmgMod: 3,
      dmgType: '揮砍',
      isWeaponAttack: true
    },
    charge: { minMove: 4, extraDice: { count: 2, sides: 6 }, saveDc: 13 },
    relentlessMaxDmg: 10,
    traitsSummary: '大型 (3格) · 衝鋒（移動≥4格 +2d6 & DC13倒地）、堅韌（≤10傷留1HP）'
  },
  {
    id: 'giant_constrictor_snake',
    name: '巨蟒 (Giant Constrictor Snake)',
    cr: 2,
    size: 'huge',
    creatureType: 'beast',
    icon: 'fa-worm',
    tokenBg: 'from-emerald-700 to-teal-950 border-emerald-300',
    ac: 12,
    maxHp: 60,
    move: 6,
    stats: { str: 4, dex: 2, con: 1, int: -5, wis: 0, cha: -4 },
    basicAttack: {
      id: 'summon_snake_constrict',
      name: '巨蟒絞纏',
      type: 'attack',
      range: 1,
      atkMod: 6,
      diceCount: 2,
      diceSides: 8,
      dmgMod: 4,
      dmgType: '鈍擊',
      isWeaponAttack: true,
      applyStatusOnHit: {
        id: 'constrict_grapple',
        name: '🐍巨蟒絞纏束縛 (DC 16 掙脫)',
        duration: 10,
        grappled: true,
        restrained: true,
        rooted: true,
        escapeDc: 16,
        incomingAdvantage: true,
        attackDisadvantage: true,
        dexSaveDisadvantage: true
      }
    },
    extraSkills: [
      {
        id: 'summon_snake_bite',
        name: '巨蟒遠距啃咬 (10呎)',
        icon: 'fa-teeth',
        type: 'attack',
        range: 2,
        reachWeapon: true,
        atkMod: 6,
        diceCount: 2,
        diceSides: 6,
        dmgMod: 4,
        dmgType: '穿刺',
        isWeaponAttack: true,
        isBeastSkill: true,
        desc: '觸及 10 呎（2 格）近戰啃咬，命中 +6，造成 2d6+4 穿刺傷害。'
      }
    ],
    traitsSummary: '巨型 (7格) · 絞纏命中自動束縛 (DC16) · 10呎觸及啃咬'
  },
  {
    id: 'saber_toothed_tiger',
    name: '劍齒虎 (Saber-Toothed Tiger)',
    cr: 2,
    size: 'large',
    creatureType: 'beast',
    icon: 'fa-cat',
    tokenBg: 'from-yellow-600 to-amber-950 border-yellow-300',
    ac: 12,
    maxHp: 52,
    move: 8,
    stats: { str: 4, dex: 2, con: 2, int: -4, wis: 1, cha: -1 },
    basicAttack: {
      id: 'summon_saber_claw',
      name: '劍齒虎利爪',
      type: 'attack',
      range: 1,
      atkMod: 6,
      diceCount: 2,
      diceSides: 6,
      dmgMod: 4,
      dmgType: '揮砍',
      isWeaponAttack: true,
      isPounceClaw: true
    },
    pounce: { minMove: 4, saveDc: 14 },
    extraSkills: [
      {
        id: 'summon_saber_bite',
        name: '劍齒虎啃咬',
        icon: 'fa-teeth',
        type: 'attack',
        range: 1,
        atkMod: 6,
        diceCount: 1,
        diceSides: 10,
        dmgMod: 4,
        dmgType: '穿刺',
        isWeaponAttack: true,
        isBeastSkill: true,
        desc: '近戰啃咬，命中 +6，造成 1d10+4 穿刺傷害（撲擊倒地後可附贈追加）。'
      }
    ],
    traitsSummary: '大型 (3格) · 撲擊（移動≥4格利爪命中 DC14 倒地＋附贈啃咬 1d10+4）'
  },
  {
    id: 'rhinoceros',
    name: '犀牛 (Rhinoceros)',
    cr: 2,
    size: 'large',
    creatureType: 'beast',
    icon: 'fa-shield-dog',
    tokenBg: 'from-slate-600 to-stone-900 border-slate-300',
    ac: 11,
    maxHp: 45,
    move: 8,
    stats: { str: 5, dex: -1, con: 2, int: -4, wis: 1, cha: -2 },
    basicAttack: {
      id: 'summon_rhino_gore',
      name: '犀牛重角衝撞',
      type: 'attack',
      range: 1,
      atkMod: 7,
      diceCount: 2,
      diceSides: 8,
      dmgMod: 5,
      dmgType: '鈍擊',
      isWeaponAttack: true
    },
    charge: { minMove: 4, extraDice: { count: 2, sides: 8 }, saveDc: 15 },
    traitsSummary: '大型 (3格) · 衝鋒（移動≥4格 +2d8 鈍擊 & DC15 力量倒地）'
  },
  {
    id: 'giant_elk',
    name: '巨麋鹿 (Giant Elk)',
    cr: 2,
    size: 'huge',
    creatureType: 'beast',
    icon: 'fa-horse',
    tokenBg: 'from-lime-700 to-emerald-950 border-lime-300',
    ac: 14,
    maxHp: 42,
    move: 12,
    stats: { str: 4, dex: 3, con: 2, int: -2, wis: 2, cha: 0 },
    basicAttack: {
      id: 'summon_elk_ram',
      name: '巨麋鹿頂撞 (10呎)',
      type: 'attack',
      range: 2,
      reachWeapon: true,
      atkMod: 6,
      diceCount: 2,
      diceSides: 6,
      dmgMod: 4,
      dmgType: '鈍擊',
      isWeaponAttack: true
    },
    charge: { minMove: 4, extraDice: { count: 2, sides: 6 }, saveDc: 14 },
    extraSkills: [
      {
        id: 'summon_elk_hooves',
        name: '巨麋鹿踐踏（倒地目標）',
        icon: 'fa-shoe-prints',
        type: 'attack',
        range: 1,
        atkMod: 6,
        diceCount: 4,
        diceSides: 8,
        dmgMod: 4,
        dmgType: '鈍擊',
        isWeaponAttack: true,
        isBeastSkill: true,
        requiresTargetProne: true,
        desc: '對倒地目標發動強力踐踏，命中 +6，造成 4d8+4 鈍擊傷害。'
      }
    ],
    traitsSummary: '巨型 (7格) · 速度 12 格 · 衝鋒 (+2d6 & DC14倒地) · 倒地踐踏 4d8+4'
  }
];

/** Monster Manual 完整校準怪物資料庫（CR 1/8–6） */
export const MONSTER_DB = {
  /* ==================== 類人生物（Humanoids） ==================== */
  kobold: {
    templateId: 'kobold', name: '狗頭人', role: '集群斥候 (CR 1/8)', icon: 'fa-teeth',
    cr: 0.125, size: 'medium', creatureType: 'humanoid',
    maxHp: 5, ac: 12, move: 6, stats: { str: -2, dex: 2, con: -1, int: -1, wis: -2, cha: -1 },
    packTactics: true,
    attack: { name: '匕首突刺', range: 1, atkMod: 4, diceCount: 1, diceSides: 4, dmgMod: 2, dmgType: '穿刺' },
    rangedAttack: { name: '投石索', range: 6, atkMod: 4, diceCount: 1, diceSides: 4, dmgMod: 2, dmgType: '鈍擊', isRangedWeapon: true }
  },
  goblin: {
    templateId: 'goblin', name: '哥布林', role: '迅捷突襲兵 (CR 1/4)', icon: 'fa-skull',
    cr: 0.25, size: 'medium', creatureType: 'humanoid',
    maxHp: 7, ac: 15, move: 6, stats: { str: -1, dex: 2, con: 0, int: 0, wis: -1, cha: -1 },
    nimbleEscape: true,
    attack: { name: '彎刀劈砍', range: 1, atkMod: 4, diceCount: 1, diceSides: 6, dmgMod: 2, dmgType: '揮砍' }
  },
  goblin_archer: {
    templateId: 'goblin_archer', name: '哥布林弓箭手', role: '遠程狙擊 (CR 1/4)', icon: 'fa-bullseye',
    cr: 0.25, size: 'medium', creatureType: 'humanoid',
    maxHp: 7, ac: 15, move: 6, stats: { str: -1, dex: 2, con: 0, int: 0, wis: -1, cha: -1 },
    nimbleEscape: true,
    attack: { name: '短弓射擊', range: 10, atkMod: 4, diceCount: 1, diceSides: 6, dmgMod: 2, dmgType: '穿刺', isRangedWeapon: true }
  },
  drow: {
    templateId: 'drow', name: '卓爾精靈', role: '幽暗刺客 (CR 1/4)', icon: 'fa-user-secret',
    cr: 0.25, size: 'medium', creatureType: 'humanoid',
    maxHp: 13, ac: 15, move: 6, stats: { str: 0, dex: 2, con: 0, int: 0, wis: 0, cha: 1 },
    attack: {
      name: '毒手弩', range: 6, atkMod: 4, diceCount: 1, diceSides: 6, dmgMod: 2, dmgType: '穿刺', isRangedWeapon: true,
      onHitSave: {
        name: '卓爾睡眠毒', saveStat: 'con', saveDc: 13,
        applyStatus: { id: 'poisoned', name: '中毒 (卓爾毒)', duration: 10, poisoned: true, attackDisadvantage: true }
      }
    }
  },
  hobgoblin: {
    templateId: 'hobgoblin', name: '大地精', role: '軍陣重步兵 (CR 1/2)', icon: 'fa-khanda',
    cr: 0.5, size: 'medium', creatureType: 'humanoid',
    maxHp: 11, ac: 18, move: 6, stats: { str: 1, dex: 1, con: 1, int: 0, wis: 0, cha: -1 },
    martialAdvantageDice: 2,
    attack: { name: '軍陣長劍', range: 1, atkMod: 3, diceCount: 1, diceSides: 8, dmgMod: 1, dmgType: '揮砍' }
  },
  hobgoblin_archer: {
    templateId: 'hobgoblin_archer', name: '大地精長弓手', role: '軍陣射手 (CR 1/2)', icon: 'fa-bullseye',
    cr: 0.5, size: 'medium', creatureType: 'humanoid',
    maxHp: 11, ac: 16, move: 6, stats: { str: 1, dex: 1, con: 1, int: 0, wis: 0, cha: -1 },
    martialAdvantageDice: 2,
    attack: { name: '軍陣長弓', range: 12, atkMod: 3, diceCount: 1, diceSides: 8, dmgMod: 1, dmgType: '穿刺', isRangedWeapon: true }
  },
  lizardfolk: {
    templateId: 'lizardfolk', name: '蜥蜴人', role: '沼澤獵手 (CR 1/2)', icon: 'fa-frog',
    cr: 0.5, size: 'medium', creatureType: 'humanoid',
    maxHp: 22, ac: 15, move: 6, stats: { str: 2, dex: 0, con: 1, int: -2, wis: 1, cha: -2 },
    multiattackCount: 2,
    attack: { name: '啃咬／重棒', range: 1, atkMod: 4, diceCount: 1, diceSides: 6, dmgMod: 2, dmgType: '穿刺' }
  },
  orc: {
    templateId: 'orc', name: '獸人', role: '侵略狂兵 (CR 1/2)', icon: 'fa-gavel',
    cr: 0.5, size: 'medium', creatureType: 'humanoid',
    maxHp: 15, ac: 13, move: 6, stats: { str: 3, dex: 1, con: 3, int: -2, wis: 0, cha: 0 },
    aggressiveDash: true,
    attack: { name: '獸人巨斧', range: 1, atkMod: 5, diceCount: 1, diceSides: 12, dmgMod: 3, dmgType: '揮砍' }
  },
  bugbear: {
    templateId: 'bugbear', name: '熊地精', role: '蠻力伏擊手 (CR 1)', icon: 'fa-paw',
    cr: 1, size: 'medium', creatureType: 'humanoid',
    maxHp: 27, ac: 16, move: 6, stats: { str: 2, dex: 2, con: 1, int: -1, wis: 0, cha: -1 },
    attack: { name: '蠻力晨星錘', range: 1, atkMod: 4, diceCount: 2, diceSides: 8, dmgMod: 2, dmgType: '穿刺' }
  },
  goblin_boss: {
    templateId: 'goblin_boss', name: '哥布林頭目', role: '部落首領 (CR 1)', icon: 'fa-crown', isBoss: true,
    cr: 1, size: 'medium', creatureType: 'humanoid',
    maxHp: 21, ac: 17, move: 6, stats: { str: 0, dex: 2, con: 0, int: 0, wis: -1, cha: 0 },
    nimbleEscape: true,
    multiattackCount: 2,
    attack: { name: '頭目彎刀', range: 1, atkMod: 4, diceCount: 1, diceSides: 6, dmgMod: 2, dmgType: '揮砍' }
  },
  goblin_shaman: {
    templateId: 'goblin_shaman', name: '部落巫醫薩滿', role: '暗影施法／治療 (CR 1)', icon: 'fa-staff-snake',
    cr: 1, size: 'medium', creatureType: 'humanoid',
    maxHp: 18, ac: 13, move: 6, stats: { str: -1, dex: 2, con: 1, int: 1, wis: 3, cha: 0 },
    attack: { name: '暗影毒箭', range: 8, atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 2, dmgType: '暗蝕', isSpellAttack: true, isRangedSpell: true },
    healSpell: { name: '部落治療術', range: 6, diceCount: 1, diceSides: 8, dmgMod: 3 }
  },
  bandit_captain: {
    templateId: 'bandit_captain', name: '強盜首領', role: '連斬頭目 (CR 2)', icon: 'fa-crown', isElite: true,
    cr: 2, size: 'medium', creatureType: 'humanoid',
    maxHp: 65, ac: 15, move: 6, stats: { str: 2, dex: 3, con: 2, int: 2, wis: 0, cha: 2 },
    multiattackCount: 3,
    attack: { name: '雙持彎刀', range: 1, atkMod: 5, diceCount: 1, diceSides: 6, dmgMod: 3, dmgType: '揮砍' }
  },
  hobgoblin_captain: {
    templateId: 'hobgoblin_captain', name: '大地精隊長', role: '軍團指揮官 (CR 3)', icon: 'fa-crown', isBoss: true,
    cr: 3, size: 'medium', creatureType: 'humanoid',
    maxHp: 39, ac: 17, move: 6, stats: { str: 2, dex: 2, con: 2, int: 1, wis: 0, cha: 1 },
    martialAdvantageDice: 3,
    multiattackCount: 2,
    attack: { name: '軍團巨劍', range: 1, atkMod: 4, diceCount: 2, diceSides: 6, dmgMod: 2, dmgType: '揮砍' }
  },

  /* ==================== 不死生物（Undead · 中型 1 格） ==================== */
  skeleton: {
    templateId: 'skeleton', name: '骷髏兵', role: '亡靈步兵 (CR 1/4)', icon: 'fa-skull',
    cr: 0.25, size: 'medium', creatureType: 'undead',
    maxHp: 13, ac: 13, move: 6, stats: { str: 0, dex: 2, con: 2, int: -2, wis: -1, cha: -3 },
    poisonImmune: true,
    damageVulnerabilities: ['鈍擊'],
    attack: { name: '生鏽短劍', range: 1, atkMod: 4, diceCount: 1, diceSides: 6, dmgMod: 2, dmgType: '穿刺' }
  },
  skeleton_archer: {
    templateId: 'skeleton_archer', name: '骷髏射手', role: '亡靈弓手 (CR 1/4)', icon: 'fa-bullseye',
    cr: 0.25, size: 'medium', creatureType: 'undead',
    maxHp: 13, ac: 13, move: 6, stats: { str: 0, dex: 2, con: 2, int: -2, wis: -1, cha: -3 },
    poisonImmune: true,
    damageVulnerabilities: ['鈍擊'],
    attack: { name: '骨弓短箭', range: 10, atkMod: 4, diceCount: 1, diceSides: 6, dmgMod: 2, dmgType: '穿刺', isRangedWeapon: true }
  },
  zombie: {
    templateId: 'zombie', name: '喪屍', role: '不死堅韌 (CR 1/4)', icon: 'fa-biohazard',
    cr: 0.25, size: 'medium', creatureType: 'undead',
    maxHp: 22, ac: 8, move: 4, stats: { str: 1, dex: -2, con: 3, int: -4, wis: -2, cha: -3 },
    poisonImmune: true,
    undeadFortitude: true,
    attack: { name: '腐屍猛擊', range: 1, atkMod: 3, diceCount: 1, diceSides: 6, dmgMod: 1, dmgType: '鈍擊' }
  },
  shadow: {
    templateId: 'shadow', name: '暗影', role: '吸力幽影 (CR 1/2)', icon: 'fa-ghost',
    cr: 0.5, size: 'medium', creatureType: 'undead',
    maxHp: 16, ac: 12, move: 8, stats: { str: -2, dex: 2, con: 1, int: -2, wis: 0, cha: -1 },
    poisonImmune: true,
    damageVulnerabilities: ['光耀'],
    damageImmunities: ['暗蝕', '死靈', '毒素'],
    damageResistances: ['強酸', '冷凍', '火焰', '閃電', '雷鳴'],
    attack: { name: '吸取力量', range: 1, atkMod: 4, diceCount: 2, diceSides: 6, dmgMod: 2, dmgType: '暗蝕' }
  },
  ghoul: {
    templateId: 'ghoul', name: '食屍鬼', role: '麻痺利爪 (CR 1)', icon: 'fa-skull',
    cr: 1, size: 'medium', creatureType: 'undead',
    maxHp: 22, ac: 12, move: 6, stats: { str: 1, dex: 2, con: 0, int: -2, wis: 0, cha: -2 },
    poisonImmune: true,
    attack: {
      name: '麻痺利爪', range: 1, atkMod: 4, diceCount: 2, diceSides: 4, dmgMod: 2, dmgType: '揮砍',
      onHitSave: {
        name: '食屍鬼麻痺毒', saveStat: 'con', saveDc: 10, skipElvesAndUndead: true,
        applyStatus: {
          id: 'paralyzed', name: '⚡麻痺 (食屍鬼)', duration: 10,
          paralyzed: true, incapacitated: true, rooted: true,
          incomingAdvantage: true, meleeAutoCrit: true,
          strSaveAutoFail: true, dexSaveAutoFail: true, repeatSave: 'con', saveDc: 10
        }
      }
    }
  },
  ghast: {
    templateId: 'ghast', name: '妖鬼', role: '惡臭麻痺 (CR 2)', icon: 'fa-skull-crossbones', isElite: true,
    cr: 2, size: 'medium', creatureType: 'undead',
    maxHp: 36, ac: 13, move: 6, stats: { str: 3, dex: 3, con: 0, int: 0, wis: 0, cha: -1 },
    poisonImmune: true,
    damageResistances: ['暗蝕', '死靈'],
    stenchDc: 10,
    attack: {
      name: '妖鬼腐爪', range: 1, atkMod: 5, diceCount: 2, diceSides: 6, dmgMod: 3, dmgType: '揮砍',
      onHitSave: {
        name: '妖鬼麻痺毒', saveStat: 'con', saveDc: 10,
        applyStatus: {
          id: 'paralyzed', name: '⚡麻痺 (妖鬼)', duration: 10,
          paralyzed: true, incapacitated: true, rooted: true,
          incomingAdvantage: true, meleeAutoCrit: true,
          strSaveAutoFail: true, dexSaveAutoFail: true, repeatSave: 'con', saveDc: 10
        }
      }
    }
  },
  mummy: {
    templateId: 'mummy', name: '木乃伊', role: '腐朽詛咒 (CR 3)', icon: 'fa-bandage', isElite: true,
    cr: 3, size: 'medium', creatureType: 'undead',
    maxHp: 58, ac: 11, move: 4, stats: { str: 3, dex: -1, con: 2, int: -2, wis: 0, cha: 1 },
    poisonImmune: true,
    damageVulnerabilities: ['火焰'],
    damageImmunities: ['暗蝕', '死靈', '毒素'],
    attack: {
      name: '腐朽重拳', range: 1, atkMod: 5, diceCount: 2, diceSides: 6, dmgMod: 3, dmgType: '鈍擊',
      extraDice: { count: 3, sides: 6 }, extraDmgType: '暗蝕',
      onHitSave: {
        name: '木乃伊腐朽', saveStat: 'con', saveDc: 12,
        applyStatus: { id: 'mummy_rot', name: '腐朽詛咒 (禁療)', duration: 10, noHealing: true }
      }
    }
  },
  wight: {
    templateId: 'wight', name: '屍妖', role: '吸命亡靈武士 (CR 3)', icon: 'fa-skull-crossbones', isElite: true,
    cr: 3, size: 'medium', creatureType: 'undead',
    maxHp: 45, ac: 14, move: 6, stats: { str: 2, dex: 2, con: 3, int: 0, wis: 1, cha: 2 },
    poisonImmune: true,
    damageResistances: ['暗蝕', '死靈'],
    multiattackCount: 2,
    attack: { name: '冥界長劍', range: 1, atkMod: 4, diceCount: 1, diceSides: 8, dmgMod: 2, dmgType: '揮砍' }
  },
  banshee: {
    templateId: 'banshee', name: '女妖', role: '哀嚎怨靈 (CR 4)', icon: 'fa-ghost', isBoss: true,
    cr: 4, size: 'medium', creatureType: 'undead',
    maxHp: 58, ac: 12, move: 8, stats: { str: -5, dex: 2, con: 0, int: 1, wis: 0, cha: 3 },
    poisonImmune: true,
    damageImmunities: ['冷凍', '暗蝕', '死靈', '毒素'],
    damageResistances: ['強酸', '火焰', '閃電', '雷鳴'],
    attack: { name: '腐化之觸', range: 1, atkMod: 4, diceCount: 3, diceSides: 6, dmgMod: 2, dmgType: '暗蝕', isSpellAttack: true },
    horrifyingVisageDc: 13
  },
  vampire_spawn: {
    templateId: 'vampire_spawn', name: '吸血鬼衍體', role: '暗夜再生者 (CR 5)', icon: 'fa-teeth-open', isBoss: true,
    cr: 5, size: 'medium', creatureType: 'undead',
    maxHp: 82, ac: 15, move: 6, stats: { str: 3, dex: 3, con: 3, int: 0, wis: 0, cha: 1 },
    damageResistances: ['暗蝕', '死靈'],
    regeneration: { amount: 10, stoppedBy: ['光耀'] },
    multiattackCount: 2,
    attack: { name: '吸血鬼利爪', range: 1, atkMod: 6, diceCount: 2, diceSides: 4, dmgMod: 3, dmgType: '揮砍', healOnHitFraction: 0.5 }
  },
  wraith: {
    templateId: 'wraith', name: '幽靈', role: '索命死靈 (CR 5)', icon: 'fa-ghost', isBoss: true,
    cr: 5, size: 'medium', creatureType: 'undead',
    maxHp: 67, ac: 13, move: 12, stats: { str: -2, dex: 3, con: 3, int: 1, wis: 2, cha: 2 },
    poisonImmune: true,
    damageImmunities: ['暗蝕', '死靈', '毒素'],
    damageResistances: ['強酸', '冷凍', '火焰', '閃電', '雷鳴'],
    attack: { name: '吸取生命', range: 1, atkMod: 6, diceCount: 4, diceSides: 8, dmgMod: 3, dmgType: '暗蝕' }
  },

  /* ==================== 野獸與怪獸（含大型 3 格／巨型 7 格） ==================== */
  wolf: {
    templateId: 'wolf', name: '惡狼', role: '集群野獸 (CR 1/4)', icon: 'fa-dog',
    cr: 0.25, size: 'medium', creatureType: 'beast',
    maxHp: 11, ac: 13, move: 8, stats: { str: 1, dex: 2, con: 1, int: -4, wis: 1, cha: -2 },
    packTactics: true,
    attack: {
      name: '惡狼啃咬', range: 1, atkMod: 4, diceCount: 2, diceSides: 4, dmgMod: 2, dmgType: '穿刺',
      onHitSave: {
        name: '惡狼撲倒', saveStat: 'str', saveDc: 11,
        applyStatus: { id: 'prone', name: '倒地', duration: 99, prone: true, attackDisadvantage: true }
      }
    }
  },
  dire_wolf: {
    templateId: 'dire_wolf', name: '恐狼', role: '大型集群獵手 (CR 1 · 3格)', icon: 'fa-dog',
    cr: 1, size: 'large', creatureType: 'beast',
    maxHp: 37, ac: 14, move: 10, stats: { str: 3, dex: 2, con: 2, int: -4, wis: 1, cha: -2 },
    packTactics: true,
    attack: {
      name: '恐狼撕咬', range: 1, atkMod: 5, diceCount: 2, diceSides: 6, dmgMod: 3, dmgType: '穿刺',
      onHitSave: {
        name: '恐狼撲倒', saveStat: 'str', saveDc: 13,
        applyStatus: { id: 'prone', name: '倒地', duration: 99, prone: true, attackDisadvantage: true }
      }
    }
  },
  giant_spider: {
    templateId: 'giant_spider', name: '巨蜘蛛', role: '大型毒牙怪獸 (CR 1 · 3格)', icon: 'fa-spider',
    cr: 1, size: 'large', creatureType: 'beast',
    maxHp: 26, ac: 14, move: 6, stats: { str: 2, dex: 3, con: 1, int: -4, wis: 0, cha: -3 },
    attack: {
      name: '劇毒啃咬', range: 1, atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '穿刺',
      saveStat: 'con', saveDc: 11, saveExtraDamage: { diceCount: 2, diceSides: 8, dmgType: '毒素', halfOnSave: true }
    }
  },
  carrion_crawler: {
    templateId: 'carrion_crawler', name: '食腐蟲', role: '大型麻痺觸手 (CR 2 · 3格)', icon: 'fa-bug', isElite: true,
    cr: 2, size: 'large', creatureType: 'monstrosity',
    maxHp: 51, ac: 13, move: 6, stats: { str: 2, dex: 1, con: 3, int: -5, wis: 1, cha: -3 },
    multiattackCount: 2,
    attack: {
      name: '麻痺觸手 (10呎)', range: 2, reachWeapon: true, atkMod: 8, diceCount: 1, diceSides: 4, dmgMod: 2, dmgType: '毒素',
      onHitSave: {
        name: '食腐蟲麻痺毒', saveStat: 'con', saveDc: 13,
        applyStatus: {
          id: 'paralyzed', name: '⚡麻痺 (食腐蟲)', duration: 10,
          paralyzed: true, poisoned: true, incapacitated: true, rooted: true,
          incomingAdvantage: true, meleeAutoCrit: true,
          strSaveAutoFail: true, dexSaveAutoFail: true, repeatSave: 'con', saveDc: 13
        }
      }
    }
  },
  mimic: {
    templateId: 'mimic', name: '擬身怪', role: '黏附強酸伏擊 (CR 2)', icon: 'fa-box-open', isElite: true,
    cr: 2, size: 'medium', creatureType: 'monstrosity',
    maxHp: 58, ac: 12, move: 3, stats: { str: 3, dex: 1, con: 2, int: -3, wis: 1, cha: -1 },
    damageImmunities: ['強酸', '酸蝕'],
    attack: { name: '強酸啃咬', range: 1, atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '穿刺', extraDice: { count: 1, sides: 8 }, extraDmgType: '強酸' }
  },
  owlbear: {
    templateId: 'owlbear', name: '梟熊', role: '大型猛獸 (CR 3 · 3格)', icon: 'fa-paw', isElite: true,
    cr: 3, size: 'large', creatureType: 'monstrosity',
    maxHp: 59, ac: 13, move: 8, stats: { str: 5, dex: 1, con: 3, int: -4, wis: 1, cha: -2 },
    multiattackCount: 2,
    attack: { name: '梟熊利爪', range: 1, atkMod: 7, diceCount: 2, diceSides: 8, dmgMod: 5, dmgType: '揮砍' }
  },
  basilisk: {
    templateId: 'basilisk', name: '石化蜥蜴', role: '石化凝視 (CR 3)', icon: 'fa-worm', isElite: true,
    cr: 3, size: 'medium', creatureType: 'monstrosity',
    maxHp: 52, ac: 15, move: 4, stats: { str: 3, dex: -1, con: 2, int: -4, wis: -1, cha: -2 },
    petrifyingGaze: { range: 6, saveDc: 12, instantMargin: 99 },
    attack: { name: '劇毒啃咬', range: 1, atkMod: 5, diceCount: 2, diceSides: 6, dmgMod: 3, dmgType: '穿刺', extraDice: { count: 2, sides: 6 }, extraDmgType: '毒素' }
  },
  manticore: {
    templateId: 'manticore', name: '蝎尾獅', role: '大型飛翼尾刺 (CR 3 · 3格)', icon: 'fa-crow', isElite: true,
    cr: 3, size: 'large', creatureType: 'monstrosity',
    maxHp: 68, ac: 14, move: 10, stats: { str: 3, dex: 3, con: 3, int: -2, wis: 1, cha: -1 },
    multiattackCount: 3,
    attack: { name: '蝎尾毒刺齊射', range: 10, atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '穿刺', isRangedWeapon: true }
  },
  ettin: {
    templateId: 'ettin', name: '雙頭巨人', role: '大型重武巨人 (CR 4 · 3格)', icon: 'fa-user-ninja', isElite: true,
    cr: 4, size: 'large', creatureType: 'giant',
    maxHp: 85, ac: 12, move: 8, stats: { str: 5, dex: -1, con: 3, int: -2, wis: 0, cha: -1 },
    multiattackCount: 2,
    attack: { name: '巨人戰斧／晨星錘', range: 1, atkMod: 7, diceCount: 2, diceSides: 8, dmgMod: 5, dmgType: '揮砍' }
  },
  troll: {
    templateId: 'troll', name: '巨魔', role: '大型再生巨獸 (CR 5 · 3格)', icon: 'fa-skull-crossbones', isBoss: true,
    cr: 5, size: 'large', creatureType: 'giant',
    maxHp: 84, ac: 15, move: 6, stats: { str: 4, dex: 1, con: 5, int: -2, wis: -1, cha: -2 },
    regeneration: { amount: 10, stoppedBy: ['火焰', '強酸', '酸蝕'] },
    multiattackCount: 3,
    attack: { name: '巨魔利爪', range: 1, atkMod: 7, diceCount: 2, diceSides: 6, dmgMod: 4, dmgType: '揮砍' }
  },

  /* ==================== 異怪、泥怪、元素與邪魔 ==================== */
  gargoyle: {
    templateId: 'gargoyle', name: '石像鬼', role: '飛翼石像 (CR 2)', icon: 'fa-chess-rook',
    cr: 2, size: 'medium', creatureType: 'elemental',
    maxHp: 52, ac: 15, move: 10, stats: { str: 2, dex: 0, con: 3, int: -2, wis: 0, cha: -2 },
    poisonImmune: true,
    multiattackCount: 2,
    attack: { name: '石爪撕擊', range: 1, atkMod: 4, diceCount: 1, diceSides: 6, dmgMod: 2, dmgType: '揮砍' }
  },
  gelatinous_cube: {
    templateId: 'gelatinous_cube', name: '膠質怪', role: '大型強酸泥怪 (CR 2 · 3格)', icon: 'fa-cube', isElite: true,
    cr: 2, size: 'large', creatureType: 'ooze',
    maxHp: 84, ac: 6, move: 3, stats: { str: 2, dex: -4, con: 5, int: -5, wis: -2, cha: -5 },
    attack: {
      name: '強酸偽足吞沒', range: 1, atkMod: 4, diceCount: 3, diceSides: 6, dmgMod: 0, dmgType: '強酸',
      onHitSave: {
        name: '膠質吞沒', saveStat: 'dex', saveDc: 12,
        applyStatus: { id: 'restrained', name: '強酸吞沒 (束縛)', duration: 3, restrained: true, rooted: true, escapeDc: 12, periodicDamage: { count: 2, sides: 6, type: '強酸' } }
      }
    }
  },
  beholder_zombie: {
    templateId: 'beholder_zombie', name: '眼魔殭屍', role: '大型不死射線 (CR 5 · 3格)', icon: 'fa-spaghetti-monster-flying', isBoss: true,
    cr: 5, size: 'large', creatureType: 'undead',
    maxHp: 93, ac: 15, move: 4, stats: { str: 0, dex: -1, con: 3, int: -4, wis: -1, cha: -3 },
    poisonImmune: true,
    undeadFortitude: true,
    beholderRays: true,
    attack: { name: '眼魔啃咬', range: 1, atkMod: 3, diceCount: 4, diceSides: 6, dmgMod: 0, dmgType: '穿刺' }
  },
  barbed_devil: {
    templateId: 'barbed_devil', name: '倒鉤魔', role: '烈焰邪魔 (CR 5)', icon: 'fa-face-angry', isElite: true,
    cr: 5, size: 'medium', creatureType: 'fiend',
    maxHp: 110, ac: 15, move: 6, stats: { str: 3, dex: 3, con: 4, int: 1, wis: 2, cha: 2 },
    fireImmune: true,
    poisonImmune: true,
    coldResist: true,
    magicResistance: true,
    multiattackCount: 2,
    attack: { name: '投擲烈焰', range: 12, atkMod: 5, diceCount: 3, diceSides: 6, dmgMod: 0, dmgType: '火焰', isSpellAttack: true, isRangedSpell: true }
  },

  /* ==================== 高階法師、元素與巨龍頭目（CR 4–6） ==================== */
  fire_elemental: {
    templateId: 'fire_elemental', name: '火元素', role: '大型烈焰之軀 (CR 5 · 3格)', icon: 'fa-fire', isBoss: true,
    cr: 5, size: 'large', creatureType: 'elemental',
    maxHp: 102, ac: 13, move: 10, stats: { str: 0, dex: 3, con: 3, int: -2, wis: 0, cha: -2 },
    fireImmune: true,
    poisonImmune: true,
    fireFormThorns: { count: 1, sides: 10 },
    multiattackCount: 2,
    attack: {
      name: '火焰觸擊', range: 1, atkMod: 6, diceCount: 2, diceSides: 6, dmgMod: 3, dmgType: '火焰',
      applyStatusOnHit: { id: 'ignited', name: '🔥著火 (每輪 1d10 火)', duration: 3, periodicDamage: { count: 1, sides: 10, type: '火焰' } }
    }
  },
  red_dragon_wyrmling: {
    templateId: 'red_dragon_wyrmling', name: '紅龍雛龍', role: '大型龍焰首領 (CR 4 · 3格)', icon: 'fa-meteor', isBoss: true,
    cr: 4, size: 'large', creatureType: 'dragon',
    maxHp: 75, ac: 17, move: 10, stats: { str: 4, dex: 0, con: 3, int: 1, wis: 0, cha: 2 },
    fireImmune: true,
    breathWeapon: {
      name: '火焰吐息', aoeShape: 'cone15', range: 3, saveStat: 'dex', saveDc: 13,
      diceCount: 7, diceSides: 6, dmgType: '火焰', halfOnSave: true, rechargeMin: 5
    },
    attack: { name: '紅龍啃咬', range: 1, atkMod: 6, diceCount: 1, diceSides: 10, dmgMod: 4, dmgType: '穿刺', extraDice: { count: 1, sides: 6 }, extraDmgType: '火焰' }
  },
  mage_boss: {
    templateId: 'mage_boss', name: '法師頭目', role: '奧術大魔導 (CR 6)', icon: 'fa-book-skull', isBoss: true,
    cr: 6, size: 'medium', creatureType: 'humanoid',
    maxHp: 40, ac: 15, move: 6, stats: { str: -1, dex: 2, con: 0, int: 3, wis: 1, cha: 0 },
    mageSpellcaster: {
      saveDc: 14,
      atkMod: 6,
      fireballUses: 2,
      iceStormUses: 1,
      magicMissileUses: 3,
      shieldUses: 3,
      mistyStepUses: 2
    },
    attack: { name: '火焰箭 (3d10)', range: 12, atkMod: 6, diceCount: 3, diceSides: 10, dmgMod: 0, dmgType: '火焰', isSpellAttack: true, isRangedSpell: true }
  },
  medusa: {
    templateId: 'medusa', name: '美杜莎', role: '石化蛇妖首領 (CR 6)', icon: 'fa-staff-snake', isBoss: true,
    cr: 6, size: 'medium', creatureType: 'monstrosity',
    maxHp: 127, ac: 15, move: 6, stats: { str: 0, dex: 2, con: 3, int: 1, wis: 1, cha: 2 },
    petrifyingGaze: { range: 6, saveDc: 14, instantMargin: 5 },
    multiattackCount: 2,
    attack: { name: '毒箭長弓', range: 12, atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 2, dmgType: '穿刺', extraDice: { count: 2, sides: 6 }, extraDmgType: '毒素', isRangedWeapon: true }
  },
  abyssal_colossus: {
    templateId: 'abyssal_colossus', name: '深淵熔炎巨龍', role: '巨型終焉頭目 (CR 6 · 7格)', icon: 'fa-volcano', isBoss: true,
    cr: 6, size: 'huge', creatureType: 'dragon',
    maxHp: 138, ac: 17, move: 8, stats: { str: 5, dex: 0, con: 4, int: 1, wis: 1, cha: 3 },
    fireImmune: true,
    breathWeapon: {
      name: '深淵龍炎吐息', aoeShape: 'cone15', range: 3, saveStat: 'dex', saveDc: 14,
      diceCount: 8, diceSides: 6, dmgType: '火焰', halfOnSave: true, rechargeMin: 5
    },
    multiattackCount: 2,
    attack: { name: '巨龍利爪重擊', range: 2, reachWeapon: true, atkMod: 7, diceCount: 2, diceSides: 6, dmgMod: 5, dmgType: '揮砍' }
  }
};

function m(id) {
  return structuredClone(MONSTER_DB[id]);
}

/** 預設快速開戰普通難度陣容（相容舊引用） */
export const ENEMY_ROSTER = [
  m('goblin'),
  m('goblin_archer'),
  m('goblin_shaman'),
  m('hobgoblin'),
  m('goblin_boss')
];

/**
 * 三幕主題敵軍編制池（嚴格依 DMG Lv.3 / Lv.4 / Lv.5 遭遇預算校準，支援 4 人與 6 人小隊）
 * - 第 1 幕（Lv.3）：普通戰 Medium（550–800 XP）、精英戰 Hard（1,000–1,400 XP）、首領戰 Deadly（1,500–2,200 XP）
 * - 第 2 幕（Lv.4）：普通戰 Medium–Hard（1,100–1,500 XP）、精英戰 Hard–Deadly（1,700–2,300 XP）、首領戰 Deadly（2,200–3,000 XP）
 * - 第 3 幕（Lv.5）：普通戰 Medium–Hard（2,200–3,100 XP）、精英戰 Hard–Deadly（3,200–4,200 XP）、首領戰 Deadly（4,200–5,600 XP）
 */
export const ACT_ENCOUNTER_THEMES = {
  1: {
    combat: [
      { theme: '哥布林伏擊哨隊', enemies: ['goblin', 'hobgoblin', 'goblin_archer', 'wolf'] },
      { theme: '狗頭人坑道游擊群', enemies: ['kobold', 'kobold', 'kobold', 'goblin_archer', 'goblin_shaman'] },
      { theme: '大地精軍陣前鋒', enemies: ['hobgoblin', 'hobgoblin', 'goblin_archer', 'goblin'] },
      { theme: '獸人突擊先遣隊', enemies: ['orc', 'orc', 'wolf', 'goblin_archer'] },
      { theme: '幽暗卓爾巡邏組', enemies: ['drow', 'drow', 'giant_spider'] }
    ],
    elite: [
      { theme: '熊地精伏擊小隊', enemies: ['bugbear', 'hobgoblin', 'goblin_archer', 'goblin_shaman'] },
      { theme: '沼澤蜥蜴人獵殺隊', enemies: ['lizardfolk', 'lizardfolk', 'dire_wolf', 'goblin_archer'] },
      { theme: '地精重裝督戰營', enemies: ['hobgoblin', 'hobgoblin_archer', 'bugbear', 'goblin_shaman'] },
      { theme: '獸人血斧突擊隊', enemies: ['orc', 'orc', 'orc', 'dire_wolf'] },
      { theme: '幽暗蛛穴獵捕隊', enemies: ['giant_spider', 'drow', 'drow', 'goblin_shaman'] }
    ],
    boss: [
      { theme: '格魯克哥布林督軍本營', enemies: ['goblin_boss', 'bugbear', 'hobgoblin_archer', 'goblin_shaman', 'wolf'] },
      { theme: '大地精軍團隊長要塞', enemies: ['hobgoblin_captain', 'hobgoblin', 'hobgoblin_archer', 'goblin_shaman'] },
      { theme: '血刃強盜首領伏擊陣', enemies: ['bandit_captain', 'drow', 'orc', 'hobgoblin_archer'] },
      { theme: '野性梟熊領地巢穴', enemies: ['owlbear', 'dire_wolf', 'goblin_shaman'] }
    ],
    reinforcements: {
      combat: ['goblin', 'goblin_archer', 'wolf', 'hobgoblin'],
      elite: ['hobgoblin', 'hobgoblin_archer', 'orc', 'drow'],
      boss: ['hobgoblin', 'hobgoblin_archer', 'bugbear', 'wolf']
    }
  },
  2: {
    combat: [
      { theme: '亡靈墓穴巡守隊', enemies: ['ghoul', 'ghoul', 'skeleton_archer', 'zombie', 'skeleton'] },
      { theme: '暗影食屍鬼獵群', enemies: ['shadow', 'shadow', 'ghoul', 'skeleton_archer', 'skeleton_archer'] },
      { theme: '地穴泥怪與伏箱', enemies: ['gelatinous_cube', 'mimic', 'skeleton_archer'] },
      { theme: '食腐蟲巢道清掃隊', enemies: ['carrion_crawler', 'ghoul', 'skeleton_archer', 'zombie'] },
      { theme: '石像鬼古墓守衛', enemies: ['gargoyle', 'ghoul', 'skeleton_archer', 'zombie'] }
    ],
    elite: [
      { theme: '妖鬼腐化屍群', enemies: ['ghast', 'ghoul', 'ghoul', 'skeleton_archer'] },
      { theme: '木乃伊詛咒墓室', enemies: ['mummy', 'skeleton_archer', 'shadow', 'ghoul'] },
      { theme: '屍妖亡靈武士團', enemies: ['wight', 'ghoul', 'skeleton_archer', 'skeleton'] },
      { theme: '石化蜥蜴深穴', enemies: ['basilisk', 'gargoyle', 'carrion_crawler'] },
      { theme: '蝎尾獅空中狩獵陣', enemies: ['manticore', 'gargoyle', 'hobgoblin_archer', 'orc'] }
    ],
    boss: [
      { theme: '女妖哭嚎亡靈聖壇', enemies: ['banshee', 'wight', 'ghoul', 'skeleton_archer'] },
      { theme: '吸血鬼衍體血宴廳', enemies: ['vampire_spawn', 'ghast', 'shadow', 'skeleton_archer'] },
      { theme: '眼魔殭屍腐化核心', enemies: ['beholder_zombie', 'ghoul', 'skeleton_archer', 'zombie'] },
      { theme: '巨魔沼澤再生巢穴', enemies: ['troll', 'carrion_crawler', 'goblin_shaman'] }
    ],
    reinforcements: {
      combat: ['skeleton', 'skeleton_archer', 'zombie', 'shadow'],
      elite: ['ghoul', 'skeleton_archer', 'shadow', 'gargoyle'],
      boss: ['ghoul', 'ghast', 'skeleton_archer', 'shadow']
    }
  },
  3: {
    combat: [
      { theme: '元素邪魔前哨祭壇', enemies: ['barbed_devil', 'gargoyle', 'shadow'] },
      { theme: '巨人與怪獸深淵衛隊', enemies: ['ettin', 'manticore', 'hobgoblin_archer'] },
      { theme: '不死幽靈索命陣', enemies: ['wraith', 'wight', 'ghast'] },
      { theme: '熔火元素先鋒隊', enemies: ['fire_elemental', 'gargoyle', 'hobgoblin_archer'] },
      { theme: '古墓石化與詛咒衛隊', enemies: ['mummy', 'basilisk', 'gargoyle'] }
    ],
    elite: [
      { theme: '巨魔與雙頭巨人重拳組', enemies: ['troll', 'ettin', 'hobgoblin_archer'] },
      { theme: '倒鉤魔煉獄衛隊', enemies: ['barbed_devil', 'fire_elemental', 'shadow'] },
      { theme: '眼魔殭屍與幽靈死陣', enemies: ['beholder_zombie', 'wight', 'shadow', 'skeleton_archer'] },
      { theme: '紅龍幼裔火焰哨所', enemies: ['red_dragon_wyrmling', 'gargoyle', 'gargoyle', 'goblin_shaman'] },
      { theme: '吸血鬼衍體與女妖暗庭', enemies: ['vampire_spawn', 'banshee', 'skeleton_archer'] }
    ],
    boss: [
      { theme: '紅龍巢穴 · 雛龍與元素護衛', enemies: ['red_dragon_wyrmling', 'fire_elemental', 'gargoyle', 'kobold'] },
      { theme: '奧術秘塔 · 法師頭目與重裝魔衛', enemies: ['mage_boss', 'barbed_devil', 'gargoyle', 'hobgoblin_archer'] },
      { theme: '蛇髮神殿 · 美杜莎石化王座', enemies: ['medusa', 'basilisk', 'gargoyle', 'skeleton_archer'] },
      { theme: '深淵熔炎祭壇 · 巨型終焉魔龍', enemies: ['abyssal_colossus', 'barbed_devil', 'gargoyle'] }
    ],
    reinforcements: {
      combat: ['gargoyle', 'ghast', 'hobgoblin_archer', 'shadow'],
      elite: ['gargoyle', 'wight', 'ghast', 'manticore'],
      boss: ['gargoyle', 'wight', 'manticore', 'hobgoblin_archer']
    }
  }
};

export function generateEncounterForNode(act, nodeType, partySize, preferredThemeName = null) {
  const actPool = ACT_ENCOUNTER_THEMES[act];
  if (!actPool || !['combat', 'elite', 'boss'].includes(nodeType)) {
    throw new RangeError(`無效的戰役遭遇：Act ${act} / ${nodeType}`);
  }
  if (![4, 6].includes(partySize)) {
    throw new RangeError('遭遇生成只支援 4 人或 6 人隊伍。');
  }

  const themePool = actPool[nodeType];
  const matchedTheme = preferredThemeName
    ? themePool.find(entry => entry.theme === preferredThemeName)
    : null;
  const chosenTheme = matchedTheme || themePool[Math.floor(Math.random() * themePool.length)];
  const encounterIds = [...chosenTheme.enemies];

  if (partySize === 6) {
    const rawReinforcements = actPool.reinforcements;
    const reinforcements = Array.isArray(rawReinforcements)
      ? rawReinforcements
      : (rawReinforcements?.[nodeType] || rawReinforcements?.combat || ['goblin']);
    const extraCount = 2;
    for (let i = 0; i < extraCount && encounterIds.length < 7; i++) {
      encounterIds.push(reinforcements[Math.floor(Math.random() * reinforcements.length)]);
    }
  }

  const nameCounts = new Map();
  const enemies = encounterIds.map((id, index) => {
    const base = MONSTER_DB[id] ? structuredClone(MONSTER_DB[id]) : structuredClone(MONSTER_DB.goblin);
    const count = (nameCounts.get(base.name) || 0) + 1;
    nameCounts.set(base.name, count);
    return {
      ...base,
      size: base.size || 'medium',
      templateId: `${base.templateId}_${index}`,
      name: count > 1 ? `${base.name} ${count}` : base.name,
      encounterTheme: chosenTheme.theme
    };
  });
  return enemies;
}
