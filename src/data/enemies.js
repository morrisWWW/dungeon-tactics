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
  gnoll: {
    templateId: 'gnoll', name: '豺狼人', role: '荒原掠奪兵 (CR 1/2)', icon: 'fa-dog',
    cr: 0.5, size: 'medium', creatureType: 'humanoid',
    maxHp: 22, ac: 15, move: 6, stats: { str: 2, dex: 1, con: 0, int: -2, wis: 0, cha: -2 },
    attack: { name: '豺狼人戰矛', range: 1, atkMod: 4, diceCount: 1, diceSides: 8, dmgMod: 2, dmgType: '穿刺' },
    rangedAttack: { name: '豺狼人長弓', range: 12, atkMod: 3, diceCount: 1, diceSides: 8, dmgMod: 1, dmgType: '穿刺', isRangedWeapon: true }
  },
  gnoll_pack_lord: {
    templateId: 'gnoll_pack_lord', name: '豺狼人首領', role: '長戟狂獵者 (CR 2)', icon: 'fa-crown', isElite: true,
    cr: 2, size: 'medium', creatureType: 'humanoid',
    maxHp: 49, ac: 15, move: 6, stats: { str: 3, dex: 2, con: 1, int: -1, wis: 0, cha: -1 },
    multiattackCount: 2,
    attack: { name: '殘忍長戟 (10呎)', range: 2, reachWeapon: true, atkMod: 5, diceCount: 1, diceSides: 10, dmgMod: 3, dmgType: '揮砍' }
  },
  cult_fanatic: {
    templateId: 'cult_fanatic', name: '邪教狂熱者', role: '邪能施法／治療 (CR 2)', icon: 'fa-book-skull',
    cr: 2, size: 'medium', creatureType: 'humanoid',
    maxHp: 33, ac: 13, move: 6, stats: { str: 0, dex: 2, con: 1, int: 0, wis: 1, cha: 2 },
    attack: { name: '邪能暗焰箭', range: 10, atkMod: 4, diceCount: 2, diceSides: 6, dmgMod: 1, dmgType: '暗蝕', isSpellAttack: true, isRangedSpell: true },
    healSpell: { name: '邪教療傷術', range: 6, diceCount: 1, diceSides: 8, dmgMod: 2 }
  },
  werewolf: {
    templateId: 'werewolf', name: '血月狼人', role: '變形掠殺首領 (CR 3)', icon: 'fa-wolf-pack-battalion', isBoss: true,
    cr: 3, size: 'medium', creatureType: 'humanoid',
    maxHp: 58, ac: 12, move: 6, stats: { str: 2, dex: 1, con: 2, int: 0, wis: 0, cha: 0 },
    multiattackCount: 2,
    attack: { name: '狼人撕裂利爪', range: 1, atkMod: 4, diceCount: 2, diceSides: 4, dmgMod: 2, dmgType: '揮砍' }
  },
  gladiator: {
    templateId: 'gladiator', name: '角鬥士冠軍', role: '三連擊戰神 (CR 5)', icon: 'fa-shield-halved', isElite: true,
    cr: 5, size: 'medium', creatureType: 'humanoid',
    maxHp: 112, ac: 16, move: 6, stats: { str: 4, dex: 2, con: 3, int: 0, wis: 1, cha: 2 },
    multiattackCount: 3,
    attack: { name: '殘暴戰矛', range: 1, atkMod: 7, diceCount: 2, diceSides: 6, dmgMod: 4, dmgType: '穿刺' }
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
  bone_naga: {
    templateId: 'bone_naga', name: '骸骨娜迦', role: '大型秘法亡靈 (CR 4 · 3格)', icon: 'fa-staff-snake', isElite: true,
    cr: 4, size: 'large', creatureType: 'undead',
    maxHp: 58, ac: 15, move: 6, stats: { str: 2, dex: 3, con: 1, int: 2, wis: 2, cha: 3 },
    poisonImmune: true,
    damageImmunities: ['毒素'],
    mageSpellcaster: {
      saveDc: 12,
      atkMod: 5,
      fireballUses: 0,
      iceStormUses: 1,
      magicMissileUses: 3,
      shieldUses: 2
    },
    attack: {
      name: '骸骨劇毒啃咬', range: 1, atkMod: 5, diceCount: 2, diceSides: 6, dmgMod: 3, dmgType: '穿刺',
      extraDice: { count: 3, sides: 6 }, extraDmgType: '毒素'
    }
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
  harpy: {
    templateId: 'harpy', name: '鷹身女妖', role: '飛翼魔歌獵手 (CR 1)', icon: 'fa-crow',
    cr: 1, size: 'medium', creatureType: 'monstrosity',
    maxHp: 38, ac: 11, move: 8, stats: { str: 1, dex: 1, con: 1, int: -2, wis: 0, cha: 1 },
    multiattackCount: 2,
    attack: {
      name: '女妖利爪', range: 1, atkMod: 3, diceCount: 1, diceSides: 6, dmgMod: 1, dmgType: '揮砍',
      onHitSave: {
        name: '誘惑魔歌', saveStat: 'wis', saveDc: 11,
        applyStatus: { id: 'frightened', name: '🎵迷亂魔歌 (劣勢)', duration: 2, frightened: true, repeatSave: 'wis', saveDc: 11 }
      }
    }
  },
  ogre: {
    templateId: 'ogre', name: '食人魔', role: '大型重棒巨人 (CR 2 · 3格)', icon: 'fa-gavel', isElite: true,
    cr: 2, size: 'large', creatureType: 'giant',
    maxHp: 59, ac: 11, move: 8, stats: { str: 4, dex: -1, con: 3, int: -3, wis: -2, cha: -2 },
    attack: { name: '巨木重棒', range: 1, atkMod: 6, diceCount: 2, diceSides: 8, dmgMod: 4, dmgType: '鈍擊' }
  },
  ankheg: {
    templateId: 'ankheg', name: '掘地蟲', role: '大型強酸甲蟲 (CR 2 · 3格)', icon: 'fa-bug', isElite: true,
    cr: 2, size: 'large', creatureType: 'monstrosity',
    maxHp: 39, ac: 14, move: 6, stats: { str: 3, dex: 0, con: 1, int: -5, wis: 1, cha: -2 },
    breathWeapon: {
      name: '強酸噴射', aoeShape: 'line30', range: 6, saveStat: 'dex', saveDc: 13,
      diceCount: 3, diceSides: 6, dmgType: '強酸', halfOnSave: true, rechargeMin: 6
    },
    attack: {
      name: '酸顎啃咬', range: 1, atkMod: 5, diceCount: 2, diceSides: 6, dmgMod: 3, dmgType: '揮砍',
      extraDice: { count: 1, sides: 6 }, extraDmgType: '強酸'
    }
  },
  phase_spider: {
    templateId: 'phase_spider', name: '相位蜘蛛', role: '大型靈界毒蛛 (CR 3 · 3格)', icon: 'fa-spider', isElite: true,
    cr: 3, size: 'large', creatureType: 'monstrosity',
    maxHp: 32, ac: 13, move: 6, stats: { str: 2, dex: 2, con: 1, int: -2, wis: 0, cha: -2 },
    attack: {
      name: '靈界劇毒啃咬', range: 1, atkMod: 4, diceCount: 1, diceSides: 10, dmgMod: 2, dmgType: '穿刺',
      saveStat: 'con', saveDc: 11, saveExtraDamage: { diceCount: 4, diceSides: 8, dmgType: '毒素', halfOnSave: true }
    }
  },
  minotaur: {
    templateId: 'minotaur', name: '牛頭人', role: '大型迷宮霸主 (CR 3 · 3格)', icon: 'fa-helmet-battle', isBoss: true,
    cr: 3, size: 'large', creatureType: 'monstrosity',
    maxHp: 76, ac: 14, move: 8, stats: { str: 4, dex: 0, con: 3, int: -2, wis: 3, cha: -1 },
    attack: { name: '迷宮雙手巨斧', range: 1, atkMod: 6, diceCount: 2, diceSides: 12, dmgMod: 4, dmgType: '揮砍' }
  },
  displacer_beast: {
    templateId: 'displacer_beast', name: '移位獸', role: '大型幻影觸手獸 (CR 3 · 3格)', icon: 'fa-cat', isElite: true,
    cr: 3, size: 'large', creatureType: 'monstrosity',
    maxHp: 85, ac: 13, move: 8, stats: { str: 4, dex: 2, con: 3, int: -2, wis: 1, cha: -1 },
    multiattackCount: 2,
    attack: {
      name: '帶刺觸手鞭擊 (10呎)', range: 2, reachWeapon: true, atkMod: 6, diceCount: 1, diceSides: 6, dmgMod: 4, dmgType: '鈍擊',
      extraDice: { count: 1, sides: 6 }, extraDmgType: '穿刺'
    }
  },
  bulette: {
    templateId: 'bulette', name: '鯊蜥獸', role: '大型裝甲地行鯊 (CR 5 · 3格)', icon: 'fa-teeth-open', isBoss: true,
    cr: 5, size: 'large', creatureType: 'monstrosity',
    maxHp: 94, ac: 17, move: 8, stats: { str: 4, dex: 0, con: 5, int: -4, wis: 0, cha: -3 },
    attack: { name: '破甲巨顎啃咬', range: 1, atkMod: 7, diceCount: 4, diceSides: 12, dmgMod: 4, dmgType: '穿刺' }
  },
  chimera: {
    templateId: 'chimera', name: '奇美拉', role: '大型三首魔獸 (CR 6 · 3格)', icon: 'fa-dragon', isBoss: true,
    cr: 6, size: 'large', creatureType: 'monstrosity',
    maxHp: 114, ac: 14, move: 10, stats: { str: 4, dex: 0, con: 4, int: -4, wis: 2, cha: 0 },
    breathWeapon: {
      name: '龍首烈焰吐息', aoeShape: 'cone15', range: 3, saveStat: 'dex', saveDc: 15,
      diceCount: 7, diceSides: 8, dmgType: '火焰', halfOnSave: true, rechargeMin: 5
    },
    multiattackCount: 3,
    attack: { name: '三首爪角連擊', range: 1, atkMod: 7, diceCount: 2, diceSides: 6, dmgMod: 4, dmgType: '揮砍' }
  },
  cyclops: {
    templateId: 'cyclops', name: '獨眼巨人', role: '巨型遠古泰坦 (CR 6 · 7格)', icon: 'fa-eye', isBoss: true,
    cr: 6, size: 'huge', creatureType: 'giant',
    maxHp: 138, ac: 14, move: 6, stats: { str: 6, dex: 0, con: 5, int: -1, wis: -2, cha: 0 },
    multiattackCount: 2,
    attack: { name: '泰坦石柱巨棒 (10呎)', range: 2, reachWeapon: true, atkMod: 9, diceCount: 3, diceSides: 8, dmgMod: 6, dmgType: '鈍擊' }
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
  animated_armor: {
    templateId: 'animated_armor', name: '活化鎧甲', role: '重裝秘法構裝體 (CR 1)', icon: 'fa-shield-halved',
    cr: 1, size: 'medium', creatureType: 'construct',
    maxHp: 33, ac: 18, move: 5, stats: { str: 2, dex: 0, con: 1, int: -5, wis: -4, cha: -5 },
    poisonImmune: true,
    damageImmunities: ['毒素', '心靈'],
    multiattackCount: 2,
    attack: { name: '鐵拳猛擊', range: 1, atkMod: 4, diceCount: 1, diceSides: 6, dmgMod: 2, dmgType: '鈍擊' }
  },
  hell_hound: {
    templateId: 'hell_hound', name: '地獄犬', role: '煉獄吐息獵犬 (CR 3)', icon: 'fa-fire', isElite: true,
    cr: 3, size: 'medium', creatureType: 'fiend',
    maxHp: 45, ac: 15, move: 10, stats: { str: 3, dex: 1, con: 2, int: -2, wis: 1, cha: -2 },
    fireImmune: true,
    packTactics: true,
    breathWeapon: {
      name: '煉獄火焰吐息', aoeShape: 'cone15', range: 3, saveStat: 'dex', saveDc: 12,
      diceCount: 6, diceSides: 6, dmgType: '火焰', halfOnSave: true, rechargeMin: 5
    },
    attack: {
      name: '烈焰撕咬', range: 1, atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '穿刺',
      extraDice: { count: 2, sides: 6 }, extraDmgType: '火焰'
    }
  },
  helmed_horror: {
    templateId: 'helmed_horror', name: '恐懼魔盔', role: '抗魔鐵壁構裝體 (CR 4)', icon: 'fa-chess-knight', isElite: true,
    cr: 4, size: 'medium', creatureType: 'construct',
    maxHp: 60, ac: 20, move: 6, stats: { str: 4, dex: 1, con: 3, int: 0, wis: 0, cha: 0 },
    magicResistance: true,
    poisonImmune: true,
    damageImmunities: ['力場', '暗蝕', '死靈', '毒素'],
    multiattackCount: 2,
    attack: { name: '魔盔長劍', range: 1, atkMod: 6, diceCount: 1, diceSides: 8, dmgMod: 4, dmgType: '揮砍' }
  },
  black_pudding: {
    templateId: 'black_pudding', name: '黑布丁怪', role: '大型強酸黑泥 (CR 4 · 3格)', icon: 'fa-cube', isElite: true,
    cr: 4, size: 'large', creatureType: 'ooze',
    maxHp: 85, ac: 7, move: 4, stats: { str: 3, dex: -3, con: 3, int: -5, wis: -2, cha: -5 },
    damageImmunities: ['強酸', '酸蝕', '冷凍', '閃電', '揮砍'],
    attack: {
      name: '蝕骨黑酸偽足', range: 1, atkMod: 5, diceCount: 1, diceSides: 6, dmgMod: 3, dmgType: '鈍擊',
      extraDice: { count: 4, sides: 8 }, extraDmgType: '強酸'
    }
  },
  flesh_golem: {
    templateId: 'flesh_golem', name: '血肉魔像', role: '鍊金巨力首領 (CR 5)', icon: 'fa-biohazard', isBoss: true,
    cr: 5, size: 'medium', creatureType: 'construct',
    maxHp: 93, ac: 9, move: 6, stats: { str: 4, dex: -1, con: 4, int: -2, wis: 0, cha: -3 },
    magicResistance: true,
    poisonImmune: true,
    damageImmunities: ['閃電', '毒素'],
    multiattackCount: 2,
    attack: { name: '魔像重拳砸擊', range: 1, atkMod: 7, diceCount: 2, diceSides: 8, dmgMod: 4, dmgType: '鈍擊' }
  },
  earth_elemental: {
    templateId: 'earth_elemental', name: '土元素', role: '大型磐石巨靈 (CR 5 · 3格)', icon: 'fa-mountain', isElite: true,
    cr: 5, size: 'large', creatureType: 'elemental',
    maxHp: 126, ac: 17, move: 6, stats: { str: 5, dex: -1, con: 5, int: -3, wis: 0, cha: -3 },
    poisonImmune: true,
    damageImmunities: ['毒素'],
    damageVulnerabilities: ['雷鳴'],
    multiattackCount: 2,
    attack: { name: '震地岩拳 (10呎)', range: 2, reachWeapon: true, atkMod: 8, diceCount: 2, diceSides: 8, dmgMod: 5, dmgType: '鈍擊' }
  },
  vrock: {
    templateId: 'vrock', name: '弗洛魔', role: '大型深淵毒羽惡魔 (CR 6 · 3格)', icon: 'fa-crow', isElite: true,
    cr: 6, size: 'large', creatureType: 'fiend',
    maxHp: 104, ac: 15, move: 8, stats: { str: 3, dex: 2, con: 4, int: -1, wis: 1, cha: -1 },
    magicResistance: true,
    poisonImmune: true,
    damageImmunities: ['毒素'],
    damageResistances: ['冷凍', '火焰', '閃電'],
    breathWeapon: {
      name: '深淵劇毒孢子', aoeShape: 'radius1', range: 1, saveStat: 'con', saveDc: 14,
      diceCount: 2, diceSides: 10, dmgType: '毒素', halfOnSave: true, rechargeMin: 6
    },
    multiattackCount: 2,
    attack: { name: '惡魔巨爪撕裂', range: 1, atkMod: 6, diceCount: 2, diceSides: 8, dmgMod: 3, dmgType: '揮砍' }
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
  },
  young_white_dragon: {
    templateId: 'young_white_dragon', name: '幼年白龍', role: '大型永凍龍首領 (CR 6 · 3格)', icon: 'fa-snowflake', isBoss: true,
    cr: 6, size: 'large', creatureType: 'dragon',
    maxHp: 133, ac: 17, move: 10, stats: { str: 4, dex: 0, con: 4, int: -2, wis: 0, cha: 1 },
    damageImmunities: ['冷凍'],
    breathWeapon: {
      name: '極寒冰霜吐息', aoeShape: 'cone15', range: 3, saveStat: 'con', saveDc: 15,
      diceCount: 10, diceSides: 8, dmgType: '冷凍', halfOnSave: true, rechargeMin: 5
    },
    multiattackCount: 3,
    attack: {
      name: '白龍霜爪啃咬', range: 1, atkMod: 7, diceCount: 2, diceSides: 6, dmgMod: 4, dmgType: '揮砍',
      extraDice: { count: 1, sides: 4 }, extraDmgType: '冷凍'
    }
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
      { theme: '哥布林伏擊哨隊', enemies: ['goblin', 'hobgoblin', 'goblin_archer', 'wolf', 'goblin_shaman'] },
      { theme: '狗頭人坑道游擊群', enemies: ['kobold', 'kobold', 'hobgoblin', 'goblin_archer', 'goblin_shaman'] },
      { theme: '大地精軍陣前鋒', enemies: ['hobgoblin', 'hobgoblin', 'hobgoblin_archer', 'goblin'] },
      { theme: '獸人突擊先遣隊', enemies: ['orc', 'orc', 'wolf', 'hobgoblin_archer'] },
      { theme: '幽暗卓爾巡邏組', enemies: ['drow', 'drow', 'giant_spider', 'goblin_archer'] },
      { theme: '豺狼人荒原獵殺群', enemies: ['gnoll', 'gnoll', 'gnoll', 'wolf'] },
      { theme: '古代秘室活化衛兵', enemies: ['animated_armor', 'skeleton_archer', 'skeleton_archer', 'skeleton'] },
      { theme: '鷹身女妖懸崖伏擊隊', enemies: ['harpy', 'harpy', 'goblin_archer', 'goblin'] },
      { theme: '暗影邪教祈禱小組', enemies: ['cult_fanatic', 'hobgoblin', 'goblin_archer', 'goblin'] }
    ],
    elite: [
      { theme: '熊地精伏擊小隊', enemies: ['bugbear', 'hobgoblin', 'hobgoblin_archer', 'goblin_shaman', 'wolf'] },
      { theme: '沼澤蜥蜴人獵殺隊', enemies: ['lizardfolk', 'lizardfolk', 'dire_wolf', 'hobgoblin_archer'] },
      { theme: '地精重裝督戰營', enemies: ['hobgoblin', 'hobgoblin', 'hobgoblin_archer', 'bugbear', 'goblin_shaman'] },
      { theme: '獸人血斧突擊隊', enemies: ['orc', 'orc', 'orc', 'dire_wolf', 'goblin_shaman'] },
      { theme: '幽暗蛛穴獵捕隊', enemies: ['giant_spider', 'drow', 'drow', 'bugbear', 'goblin_shaman'] },
      { theme: '食人魔蠻力破陣組', enemies: ['ogre', 'goblin_archer', 'goblin_archer', 'goblin_shaman'] },
      { theme: '掘地蟲強酸坑道隊', enemies: ['ankheg', 'giant_spider', 'kobold', 'kobold'] },
      { theme: '豺狼人首領血獵隊', enemies: ['gnoll_pack_lord', 'gnoll', 'gnoll', 'dire_wolf'] },
      { theme: '秘壇活化鎧甲護衛隊', enemies: ['animated_armor', 'animated_armor', 'cult_fanatic', 'skeleton_archer'] }
    ],
    boss: [
      { theme: '格魯克哥布林督軍本營', enemies: ['goblin_boss', 'bugbear', 'hobgoblin', 'hobgoblin_archer', 'goblin_shaman'] },
      { theme: '大地精軍團隊長要塞', enemies: ['hobgoblin_captain', 'hobgoblin', 'hobgoblin', 'hobgoblin_archer', 'goblin_shaman'] },
      { theme: '血刃強盜首領伏擊陣', enemies: ['bandit_captain', 'drow', 'orc', 'hobgoblin_archer', 'goblin_shaman'] },
      { theme: '野性梟熊領地巢穴', enemies: ['owlbear', 'dire_wolf', 'wolf', 'goblin_shaman'] },
      { theme: '牛頭人迷宮霸主殿', enemies: ['minotaur', 'gnoll', 'gnoll', 'goblin_shaman'] },
      { theme: '血月狼人狩獵首領', enemies: ['werewolf', 'dire_wolf', 'wolf', 'goblin_shaman'] }
    ],
    reinforcements: {
      combat: ['hobgoblin', 'goblin_archer', 'orc', 'gnoll', 'wolf'],
      elite: ['hobgoblin', 'hobgoblin_archer', 'orc', 'bugbear', 'gnoll', 'harpy'],
      boss: ['hobgoblin', 'hobgoblin_archer', 'bugbear', 'orc', 'gnoll']
    }
  },
  2: {
    combat: [
      { theme: '亡靈墓穴巡守隊', enemies: ['ghoul', 'ghoul', 'skeleton_archer', 'skeleton_archer', 'zombie'] },
      { theme: '暗影食屍鬼獵群', enemies: ['shadow', 'shadow', 'ghoul', 'ghoul', 'skeleton_archer'] },
      { theme: '地穴泥怪與伏箱', enemies: ['gelatinous_cube', 'mimic', 'skeleton_archer', 'ghoul'] },
      { theme: '食腐蟲巢道清掃隊', enemies: ['carrion_crawler', 'ghoul', 'ghoul', 'skeleton_archer'] },
      { theme: '石像鬼古墓守衛', enemies: ['gargoyle', 'ghoul', 'shadow', 'skeleton_archer'] },
      { theme: '相位蜘蛛幽暗獵網', enemies: ['phase_spider', 'giant_spider', 'drow', 'drow'] },
      { theme: '地獄犬烈焰巡獵群', enemies: ['hell_hound', 'gnoll', 'gnoll', 'goblin_shaman'] },
      { theme: '食人魔與豺狼人傭兵隊', enemies: ['ogre', 'gnoll_pack_lord', 'gnoll', 'hobgoblin_archer'] },
      { theme: '活化鎧甲密庫守備隊', enemies: ['animated_armor', 'animated_armor', 'gargoyle', 'skeleton_archer'] }
    ],
    elite: [
      { theme: '妖鬼腐化屍群', enemies: ['ghast', 'ghoul', 'ghoul', 'shadow', 'skeleton_archer'] },
      { theme: '木乃伊詛咒墓室', enemies: ['mummy', 'skeleton_archer', 'shadow', 'ghoul', 'zombie'] },
      { theme: '屍妖亡靈武士團', enemies: ['wight', 'ghoul', 'shadow', 'skeleton_archer', 'skeleton_archer'] },
      { theme: '石化蜥蜴深穴', enemies: ['basilisk', 'gargoyle', 'carrion_crawler', 'skeleton_archer'] },
      { theme: '蝎尾獅空中狩獵陣', enemies: ['manticore', 'gargoyle', 'hobgoblin_archer', 'orc', 'goblin_shaman'] },
      { theme: '移位獸暗影伏擊廳', enemies: ['displacer_beast', 'phase_spider', 'drow', 'goblin_shaman'] },
      { theme: '恐懼魔盔秘庫重兵', enemies: ['helmed_horror', 'animated_armor', 'gargoyle', 'skeleton_archer'] },
      { theme: '黑布丁怪腐蝕實驗室', enemies: ['black_pudding', 'mimic', 'ghoul', 'skeleton_archer'] },
      { theme: '骸骨娜迦秘法祭壇', enemies: ['bone_naga', 'ghast', 'skeleton_archer', 'ghoul'] }
    ],
    boss: [
      { theme: '女妖哭嚎亡靈聖壇', enemies: ['banshee', 'wight', 'ghoul', 'shadow', 'skeleton_archer'] },
      { theme: '吸血鬼衍體血宴廳', enemies: ['vampire_spawn', 'ghast', 'shadow', 'ghoul', 'skeleton_archer'] },
      { theme: '眼魔殭屍腐化核心', enemies: ['beholder_zombie', 'ghast', 'ghoul', 'skeleton_archer'] },
      { theme: '巨魔沼澤再生巢穴', enemies: ['troll', 'carrion_crawler', 'hobgoblin_archer', 'goblin_shaman'] },
      { theme: '血肉魔像鍊金祭壇', enemies: ['flesh_golem', 'cult_fanatic', 'ghoul', 'skeleton_archer'] },
      { theme: '地底鯊蜥獸掠食巢窟', enemies: ['bulette', 'ankheg', 'giant_spider', 'hobgoblin_archer'] }
    ],
    reinforcements: {
      combat: ['ghoul', 'skeleton_archer', 'shadow', 'zombie', 'animated_armor'],
      elite: ['ghoul', 'ghast', 'shadow', 'gargoyle', 'hell_hound', 'cult_fanatic'],
      boss: ['ghast', 'wight', 'skeleton_archer', 'shadow', 'gargoyle']
    }
  },
  3: {
    combat: [
      { theme: '元素邪魔前哨祭壇', enemies: ['barbed_devil', 'gargoyle', 'shadow', 'skeleton_archer'] },
      { theme: '巨人與怪獸深淵衛隊', enemies: ['ettin', 'manticore', 'hobgoblin_archer', 'orc'] },
      { theme: '不死幽靈索命陣', enemies: ['wraith', 'wight', 'ghast', 'shadow'] },
      { theme: '熔火元素先鋒隊', enemies: ['fire_elemental', 'gargoyle', 'gargoyle', 'hobgoblin_archer'] },
      { theme: '古墓石化與詛咒衛隊', enemies: ['mummy', 'basilisk', 'gargoyle', 'shadow'] },
      { theme: '地獄犬與倒鉤魔煉獄哨隊', enemies: ['barbed_devil', 'hell_hound', 'goblin_shaman', 'skeleton_archer'] },
      { theme: '角鬥士競技場死鬥班', enemies: ['gladiator', 'displacer_beast', 'hobgoblin_archer', 'goblin_shaman'] },
      { theme: '土元素與恐懼魔盔石陣', enemies: ['earth_elemental', 'helmed_horror', 'skeleton_archer', 'skeleton_archer'] },
      { theme: '骸骨娜迦與黑布丁怪死窟', enemies: ['bone_naga', 'black_pudding', 'ghast', 'shadow'] }
    ],
    elite: [
      { theme: '巨魔與雙頭巨人重拳組', enemies: ['troll', 'ettin', 'hobgoblin_archer', 'goblin_shaman'] },
      { theme: '倒鉤魔煉獄衛隊', enemies: ['barbed_devil', 'fire_elemental', 'gargoyle', 'shadow'] },
      { theme: '眼魔殭屍與幽靈死陣', enemies: ['beholder_zombie', 'wight', 'ghast', 'shadow'] },
      { theme: '紅龍幼裔火焰哨所', enemies: ['red_dragon_wyrmling', 'gargoyle', 'gargoyle', 'hobgoblin_archer', 'goblin_shaman'] },
      { theme: '吸血鬼衍體與女妖暗庭', enemies: ['vampire_spawn', 'banshee', 'ghast', 'skeleton_archer'] },
      { theme: '弗洛魔深淵腐毒先鋒', enemies: ['vrock', 'hell_hound', 'gargoyle', 'shadow'] },
      { theme: '角鬥士冠軍與移位獸決鬥陣', enemies: ['gladiator', 'displacer_beast', 'gargoyle', 'goblin_shaman'] },
      { theme: '元素雙煞熔岩崩裂陣', enemies: ['earth_elemental', 'fire_elemental', 'gargoyle', 'hobgoblin_archer'] },
      { theme: '牛頭人與鯊蜥獸裂谷獵群', enemies: ['bulette', 'minotaur', 'manticore', 'goblin_shaman'] }
    ],
    boss: [
      { theme: '紅龍巢穴 · 雛龍與元素護衛', enemies: ['red_dragon_wyrmling', 'fire_elemental', 'gargoyle', 'gargoyle', 'goblin_shaman'] },
      { theme: '奧術秘塔 · 法師頭目與重裝魔衛', enemies: ['mage_boss', 'barbed_devil', 'gargoyle', 'wight', 'hobgoblin_archer'] },
      { theme: '蛇髮神殿 · 美杜莎石化王座', enemies: ['medusa', 'basilisk', 'gargoyle', 'wight', 'skeleton_archer'] },
      { theme: '深淵熔炎祭壇 · 巨型終焉魔龍', enemies: ['abyssal_colossus', 'barbed_devil', 'gargoyle', 'goblin_shaman'] },
      { theme: '三首炎窟 · 奇美拉魔獸之王', enemies: ['chimera', 'hell_hound', 'manticore', 'cult_fanatic'] },
      { theme: '永凍冰殿 · 幼年白龍寒霜王座', enemies: ['young_white_dragon', 'helmed_horror', 'gargoyle', 'cult_fanatic'] },
      { theme: '古代巨神廟 · 獨眼巨人泰坦', enemies: ['cyclops', 'helmed_horror', 'minotaur', 'cult_fanatic'] }
    ],
    reinforcements: {
      combat: ['gargoyle', 'ghast', 'hobgoblin_archer', 'shadow', 'hell_hound'],
      elite: ['gargoyle', 'wight', 'ghast', 'manticore', 'helmed_horror'],
      boss: ['gargoyle', 'wight', 'manticore', 'ghast', 'hell_hound']
    }
  }
};

const CAMPAIGN_DIFFICULTY_TUNING = {
  easy: { extraReinforcements: 0, hpMultiplier: 1.0, atkBonus: 0, initBonus: 0, bossExtraSpellUses: 0 },
  normal: { extraReinforcements: 1, hpMultiplier: 1.15, atkBonus: 0, initBonus: 0, bossExtraSpellUses: 0 },
  hard: { extraReinforcements: 2, hpMultiplier: 1.3, atkBonus: 1, initBonus: 1, bossExtraSpellUses: 1 }
};

export function generateEncounterForNode(act, nodeType, partySize, preferredThemeName = null, difficulty = 'normal') {
  const actPool = ACT_ENCOUNTER_THEMES[act];
  if (!actPool || !['combat', 'elite', 'boss'].includes(nodeType)) {
    throw new RangeError(`無效的戰役遭遇：Act ${act} / ${nodeType}`);
  }
  if (![4, 6].includes(partySize)) {
    throw new RangeError('遭遇生成只支援 4 人或 6 人隊伍。');
  }

  const tuning = CAMPAIGN_DIFFICULTY_TUNING[difficulty] || CAMPAIGN_DIFFICULTY_TUNING.normal;
  const themePool = actPool[nodeType];
  const matchedTheme = preferredThemeName
    ? themePool.find(entry => entry.theme === preferredThemeName)
    : null;
  const chosenTheme = matchedTheme || themePool[Math.floor(Math.random() * themePool.length)];
  const encounterIds = [...chosenTheme.enemies];

  const rawReinforcements = actPool.reinforcements;
  const reinforcements = Array.isArray(rawReinforcements)
    ? rawReinforcements
    : (rawReinforcements?.[nodeType] || rawReinforcements?.combat || ['goblin']);

  const partyExtra = partySize === 6 ? 2 : 0;
  const totalExtra = partyExtra + (tuning.extraReinforcements || 0);
  const maxEnemies = partySize === 6 ? (difficulty === 'hard' ? 9 : 8) : (difficulty === 'hard' ? 8 : 7);

  for (let i = 0; i < totalExtra && encounterIds.length < maxEnemies; i++) {
    encounterIds.push(reinforcements[Math.floor(Math.random() * reinforcements.length)]);
  }

  const nameCounts = new Map();
  const enemies = encounterIds.map((id, index) => {
    const base = MONSTER_DB[id] ? structuredClone(MONSTER_DB[id]) : structuredClone(MONSTER_DB.goblin);
    const count = (nameCounts.get(base.name) || 0) + 1;
    nameCounts.set(base.name, count);
    const scaledMaxHp = Math.max(base.maxHp, Math.round(base.maxHp * tuning.hpMultiplier));
    const scaledAttack = base.attack
      ? { ...base.attack, atkMod: (base.attack.atkMod || 0) + tuning.atkBonus }
      : base.attack;
    const scaledMage = base.mageSpellcaster && tuning.bossExtraSpellUses > 0
      ? {
          ...base.mageSpellcaster,
          fireballUses: (base.mageSpellcaster.fireballUses || 0) + tuning.bossExtraSpellUses,
          shieldUses: (base.mageSpellcaster.shieldUses || 0) + tuning.bossExtraSpellUses
        }
      : base.mageSpellcaster;
    return {
      ...base,
      maxHp: scaledMaxHp,
      attack: scaledAttack,
      mageSpellcaster: scaledMage,
      difficultyInitBonus: tuning.initBonus,
      size: base.size || 'medium',
      templateId: `${base.templateId}_${index}`,
      name: count > 1 ? `${base.name} ${count}` : base.name,
      encounterTheme: chosenTheme.theme
    };
  });
  return enemies;
}
