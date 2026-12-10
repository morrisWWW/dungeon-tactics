/**
 * 十二職業 Lv.3 純淨職業模板表（單一資料源架構）
 * 所有技能與法術均只以 SKILLS_DB 的唯一 id 參照，不在英雄模板內重複定義任何技能物件。
 */
export const HERO_TEMPLATES = [
  {
    id: 'fighter',
    name: '亞瑟 · 鋼盾戰士',
    className: '戰士 Lv.3 (勇士)',
    raceId: 'human_variant',
    raceName: '變體人類 (Variant Human)',
    darkvision: 0,
    alertFeat: true,
    initiativeBonus: 5,
    featId: 'alert',
    featName: '警覺 (Alert)',
    raceFeatures: ['額外專長：《警覺》（先攻 +5、免疫突襲、隱形敵人無優勢）'],
    roleTag: '重甲前衛 / 勇士：19–20 重擊',
    portraitConfig: { skinColor: '#d89d6a', hairStyle: 'short', hairColor: '#6e4326', facialDetail: 'stubble', accentColor: '#2563eb', showHeadgear: true },
    icon: 'fa-shield-halved',
    tokenBg: 'from-amber-600 to-amber-800 border-amber-300',
    hitDie: 10,
    savingThrows: ['str', 'con'],
    wearsArmor: true,
    maxHp: 31,
    baseAc: 17,
    ac: 18,
    hasShield: true,
    move: 6,
    profBonus: 2,
    critMin: 19,
    stats: { str: 3, dex: 1, con: 3, int: 0, wis: 1, cha: 0 },
    abilityScores: { str: 16, dex: 12, con: 16, int: 10, wis: 12, cha: 10 },
    basicAttack: {
      id: 'basic_slash', name: '長劍劈砍', type: 'attack', range: 1,
      atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '揮砍',
      desc: '近戰武器攻擊：觸及 5 呎（1 格），+5 命中（勇士 19–20 重擊），造成 1d8+3 揮砍傷害。'
    },
    skills: [],
    classFeatures: ['戰鬥風格（六選一）；回氣（1d10+戰士等級）；動作如潮；Lv.5 額外攻擊。'],
    defaultSkills: ['style_defense']
  },
  {
    id: 'wizard',
    name: '梅林娜 · 星辰法師',
    className: '法師 Lv.3 (塑能學派)',
    raceId: 'high_elf',
    raceName: '高等精靈 (High Elf)',
    darkvision: 60,
    feyAncestry: true,
    highElfCantripId: 'ray_of_frost',
    raceFeatures: [
      '黑暗視覺 60 呎',
      '精類血統（抗魅惑優勢＋免疫魔法睡眠）',
      '高等精靈戲法（智力施法）：《冷凍射線》'
    ],
    roleTag: '4 大保留學派 / 奧術回想與魔寵',
    portraitConfig: { skinColor: '#f4cba3', hairStyle: 'long', hairColor: '#dce5f2', facialDetail: 'none', accentColor: '#2563eb', showHeadgear: true },
    icon: 'fa-hat-wizard',
    tokenBg: 'from-purple-600 to-indigo-900 border-purple-300',
    hitDie: 6,
    savingThrows: ['int', 'wis'],
    maxHp: 20,
    ac: 12,
    move: 6,
    profBonus: 2,
    stats: { str: -1, dex: 2, con: 2, int: 3, wis: 1, cha: 0 },
    abilityScores: { str: 8, dex: 14, con: 14, int: 16, wis: 12, cha: 10 },
    spellSlots: { 1: 4, 2: 2 },
    basicAttack: {
      id: 'basic_fire_bolt', name: '火焰箭 (Fire Bolt · 戲法)', type: 'attack', range: 24,
      atkMod: 5, diceCount: 1, diceSides: 10, dmgMod: 0, dmgType: '火焰', isRangedSpell: true, isSpell: true, isSpellAttack: true,
      desc: '【戲法 · 射程 120 呎】遠程法術攻擊 (+5 命中)，造成 1d10（Lv.5 升 2d10）火焰傷害。'
    },
    skills: [],
    classFeatures: [
      '施法（智力）；奧術回想（每日 1 次短休恢復總環階 ≤ 一半法師等級向上取整之法術位）；可施放《尋獲魔寵》召喚含貓頭鷹（飛掠）在內之標準魔寵。',
      '保留 4 大學派：防護學派（奧術守衛）、惑控學派（催眠凝視）、塑能學派（塑形法術）、死靈學派（冷酷收割）。'
    ],
    defaultSkills: [
      'fire_bolt', 'chill_touch', 'shocking_grasp',
      'mage_armor', 'magic_missile', 'shield', 'burning_hands', 'find_familiar', 'hold_person'
    ]
  },
  {
    id: 'cleric',
    name: '聖詠 · 晨曦牧師',
    className: '牧師 Lv.3 (生命領域)',
    raceId: 'hill_dwarf',
    raceName: '丘陵矮人 (Hill Dwarf)',
    darkvision: 60,
    poisonResist: true,
    dwarvenToughness: true,
    damageResistances: ['毒素'],
    raceFeatures: [
      '速度 25 呎（5 格）',
      '黑暗視覺 60 呎',
      '矮人韌性（毒素傷害抗性＋對抗中毒豁免優勢）',
      '矮人堅韌（每級最大 HP +1）'
    ],
    roleTag: '重甲神術 / 5 大神聖領域',
    portraitConfig: { skinColor: '#d89d6a', hairStyle: 'braids', hairColor: '#b83c2b', facialDetail: 'long_beard', accentColor: '#d97706', showHeadgear: true },
    icon: 'fa-sun',
    tokenBg: 'from-emerald-600 to-teal-900 border-emerald-300',
    hitDie: 8,
    savingThrows: ['wis', 'cha'],
    wearsArmor: true,
    maxHp: 27,
    ac: 18,
    move: 5,
    profBonus: 2,
    stats: { str: 2, dex: 0, con: 2, int: 0, wis: 3, cha: 1 },
    abilityScores: { str: 14, dex: 10, con: 14, int: 10, wis: 16, cha: 12 },
    spellSlots: { 1: 4, 2: 2 },
    resourcePool: { name: '引導神力', current: 1, max: 1, shortRest: true },
    basicAttack: {
      id: 'c_mace', name: '硬頭錘重擊 (Mace)', type: 'attack', range: 1,
      atkMod: 4, diceCount: 1, diceSides: 6, dmgMod: 2, dmgType: '鈍擊',
      desc: '近戰武器攻擊：觸及 5 呎（1 格），+4 命中，造成 1d6+2 鈍擊傷害（可用於近戰借機攻擊）。'
    },
    skills: [],
    classFeatures: [
      '施法（感知）；引導神力：驅散不死生物（短休／長休恢復；Lv.5 摧毀 CR ≤ 1/2 不死生物）。',
      '神聖領域（生命／光明／自然／風暴／戰爭五選一）：領域法術永遠準備，不佔準備上限。'
    ],
    defaultSkills: ['sacred_flame', 'resistance', 'spare_the_dying', 'healing_word', 'guiding_bolt', 'shield_of_faith', 'aid', 'hold_person', 'warding_bond']
  },
  {
    id: 'rogue',
    name: '影刃 · 暗影盜賊',
    className: '盜賊 Lv.3 (竊賊)',
    raceId: 'lightfoot_halfling',
    raceName: '輕足半身人 (Lightfoot Halfling)',
    darkvision: 0,
    halflingLuck: true,
    brave: true,
    raceFeatures: [
      '速度 25 呎（5 格）',
      '半身人幸運（攻擊／屬性檢定／豁免擲出自然 1 重骰）',
      '勇敢（對抗恐懼豁免優勢）'
    ],
    roleTag: '靈巧機動 / 2d6 偷襲（Lv.5 升 3d6）',
    portraitConfig: { skinColor: '#d89d6a', hairStyle: 'short', hairColor: '#222634', facialDetail: 'none', accentColor: '#2a3040', showHeadgear: true },
    icon: 'fa-mask',
    tokenBg: 'from-sky-600 to-slate-900 border-sky-300',
    hitDie: 8,
    savingThrows: ['dex', 'int'],
    wearsArmor: true,
    maxHp: 24,
    ac: 15,
    move: 5,
    profBonus: 2,
    hasCunningAction: true,
    sneakDiceCount: 2,
    stats: { str: 0, dex: 3, con: 2, int: 2, wis: 1, cha: 0 },
    abilityScores: { str: 10, dex: 16, con: 14, int: 14, wis: 12, cha: 10 },
    basicAttack: {
      id: 'r_dagger', name: '匕首刺擊 (偷襲)', type: 'sneak_attack', range: 1,
      atkMod: 5, diceCount: 1, diceSides: 4, dmgMod: 3, dmgType: '穿刺',
      desc: '近戰靈巧輕型武器（兼可投擲 20/60 呎）：+5 命中，1d4+3 穿刺傷；目標相鄰我方隊友或你有優勢且無劣勢時，每回合一次額外附加 2d6（Lv.5 升 3d6）偷襲傷害！'
    },
    skills: [],
    classFeatures: [
      '偷襲（Lv.3–4 為 2d6、Lv.5 升 3d6）；靈巧動作（附贈撤離／疾走／躲藏）；Lv.5 直覺閃避（反應傷害減半）。',
      '保留 2 大範型：竊賊（快手／飛簷走壁）、詭術師（智力施法／法師之手巧技）。'
    ],
    defaultSkills: []
  },
  {
    id: 'barbarian',
    name: '格羅姆 · 狂怒野蠻人',
    className: '野蠻人 Lv.3 (狂戰士道途)',
    raceId: 'half_orc',
    raceName: '半獸人 (Half-Orc)',
    darkvision: 60,
    relentlessEndurance: true,
    savageAttacks: true,
    raceFeatures: [
      '黑暗視覺 60 呎',
      '堅韌不屈（降至 0 HP 改留 1 HP，1 次／長休）',
      '兇猛攻擊（近戰武器重擊額外 +1 武器傷害骰）'
    ],
    roleTag: '無甲防禦 / 狂暴與原初道途',
    portraitConfig: { skinColor: '#6e8f60', hairStyle: 'spiky', hairColor: '#222634', facialDetail: 'warpaint', accentColor: '#c53030', showHeadgear: false },
    hitDie: 12,
    savingThrows: ['str', 'con'],
    dangerSense: true,
    icon: 'fa-fire-flame-curved',
    tokenBg: 'from-red-600 to-rose-950 border-red-300',
    maxHp: 35,
    ac: 15,
    move: 6,
    profBonus: 2,
    stats: { str: 3, dex: 2, con: 3, int: -1, wis: 0, cha: -1 },
    abilityScores: { str: 16, dex: 14, con: 16, int: 8, wis: 10, cha: 8 },
    resourcePool: { name: '狂暴次數', current: 3, max: 3, shortRest: false },
    basicAttack: {
      id: 'b_greataxe', name: '巨斧劈斬 (Greataxe)', type: 'attack', range: 1,
      atkMod: 5, diceCount: 1, diceSides: 12, dmgMod: 3, dmgType: '揮砍',
      desc: '近戰重型武器：觸及 5 呎，+5 命中，造成 1d12+3 揮砍傷（狂暴狀態下力量近戰攻擊額外 +2 傷害！）。'
    },
    skills: [],
    classFeatures: [
      '無甲防禦（AC = 10 + 敏 + 體，可持盾）；危險感應（可見效應敏捷豁免優勢）；Lv.5 額外攻擊與快速移動（未穿重甲速度 +10 呎）。'
    ],
    defaultSkills: []
  },
  {
    id: 'warlock',
    name: '維克多 · 魔契邪術師',
    className: '邪術師 Lv.3 (魔鬼宗主)',
    raceId: 'tiefling',
    raceName: '提夫林 (Tiefling)',
    darkvision: 60,
    fireResist: true,
    infernalLegacy: true,
    damageResistances: ['火焰'],
    raceFeatures: [
      '黑暗視覺 60 呎',
      '地獄抗性（火焰傷害抗性）',
      '煉獄遺澤（每長休免費反應施放 1 次 2 環《地獄叱喝》3d10 火焰傷）'
    ],
    roleTag: '短休契約法術 / 魔能祈喚與進階魔寵',
    portraitConfig: { skinColor: '#b53a42', hairStyle: 'long', hairColor: '#222634', facialDetail: 'none', accentColor: '#7e22ce', showHeadgear: false },
    icon: 'fa-eye',
    tokenBg: 'from-fuchsia-700 to-purple-950 border-fuchsia-300',
    hitDie: 8,
    savingThrows: ['wis', 'cha'],
    wearsArmor: true,
    maxHp: 24,
    ac: 14,
    move: 6,
    profBonus: 2,
    stats: { str: -1, dex: 2, con: 2, int: 1, wis: 0, cha: 3 },
    abilityScores: { str: 8, dex: 14, con: 14, int: 12, wis: 10, cha: 16 },
    spellSlots: { 1: 0, 2: 2 },
    basicAttack: {
      id: 'wl_quarterstaff', name: '木杖揮擊 (Quarterstaff)', type: 'attack', range: 1,
      atkMod: 1, diceCount: 1, diceSides: 8, dmgMod: -1, dmgType: '鈍擊',
      desc: '近戰武器攻擊（若選刃契魔契則熟練所有軍用近戰武器）。'
    },
    skills: [],
    classFeatures: [
      '契約魔法（短休恢復全數法術位；Lv.3–4 為 2 環×2、Lv.5 升為 3 環×2）；9 項純戰鬥魔能祈喚；3 大魔契恩賜（鎖鏈／刃契／魔典）。',
      '保留 2 大宗主：至高妖精（精類風采）、魔鬼宗主（黑暗之主祝福）。'
    ],
    defaultSkills: [
      'wl_pact_chain', 'wl_inv_agonizing', 'wl_inv_repelling',
      'eldritch_blast', 'chill_touch',
      'hex', 'armor_of_agathys', 'scorching_ray', 'misty_step'
    ]
  },
  {
    id: 'bard',
    name: '莉拉 · 逸聞吟遊詩人',
    className: '吟遊詩人 Lv.3 (逸聞學院)',
    raceId: 'half_elf',
    raceName: '半精靈 (Half-Elf)',
    darkvision: 60,
    feyAncestry: true,
    raceFeatures: [
      '黑暗視覺 60 呎',
      '精類血統（抗魅惑優勢＋免疫魔法睡眠）'
    ],
    roleTag: '激勵控場 / 語出驚人與休憩之歌',
    portraitConfig: { skinColor: '#f4cba3', hairStyle: 'ponytail', hairColor: '#b83c2b', facialDetail: 'none', accentColor: '#c53030', showHeadgear: true },
    icon: 'fa-music',
    tokenBg: 'from-pink-600 to-rose-900 border-pink-300',
    hitDie: 8,
    savingThrows: ['dex', 'cha'],
    jackOfAllTrades: true,
    songOfRest: true,
    wearsArmor: true,
    maxHp: 24,
    ac: 14,
    move: 6,
    profBonus: 2,
    stats: { str: -1, dex: 2, con: 2, int: 1, wis: 1, cha: 3 },
    abilityScores: { str: 8, dex: 14, con: 14, int: 12, wis: 12, cha: 16 },
    spellSlots: { 1: 4, 2: 2 },
    resourcePool: { name: '詩人激勵骰 (d6)', current: 3, max: 3, diceSides: 6, shortRest: false },
    basicAttack: {
      id: 'bd_rapier', name: '決鬥細劍 (Rapier)', type: 'attack', range: 1,
      atkMod: 4, diceCount: 1, diceSides: 8, dmgMod: 2, dmgType: '穿刺',
      desc: '近戰武器攻擊：觸及 5 呎，+4 命中，造成 1d8+2 穿刺傷害（可用於近戰借機攻擊）。'
    },
    skills: [],
    classFeatures: [
      '萬事通（未熟練屬性檢定與先攻 +一半熟練加值）；休憩之歌（短休為隊友額外恢復 1d6 HP）；Lv.5 激勵升 1d8 與法術泉源（短休恢復）。'
    ],
    defaultSkills: ['vicious_mockery', 'blade_ward', 'healing_word', 'dissonant_whispers', 'faerie_fire', 'tashas_laughter', 'shatter', 'hold_person']
  },
  {
    id: 'ranger',
    name: '凱爾 · 獵手遊俠',
    className: '遊俠 Lv.3 (獵人)',
    raceId: 'wood_elf',
    raceName: '木精靈 (Wood Elf)',
    darkvision: 60,
    feyAncestry: true,
    raceFeatures: [
      '疾步（基礎速度 35 呎／7 格）',
      '黑暗視覺 60 呎',
      '精類血統（抗魅惑優勢＋免疫魔法睡眠）'
    ],
    roleTag: '獵人之掠 / 馴獸師 8 種野獸夥伴',
    portraitConfig: { skinColor: '#ab7043', hairStyle: 'ponytail', hairColor: '#e5b94c', facialDetail: 'scar', accentColor: '#15803d', showHeadgear: false },
    icon: 'fa-compass',
    tokenBg: 'from-lime-600 to-green-950 border-lime-300',
    hitDie: 10,
    savingThrows: ['str', 'dex'],
    wearsArmor: true,
    maxHp: 28,
    ac: 15,
    move: 7,
    profBonus: 2,
    stats: { str: 1, dex: 3, con: 2, int: 0, wis: 2, cha: 0 },
    abilityScores: { str: 12, dex: 16, con: 14, int: 10, wis: 14, cha: 10 },
    spellSlots: { 1: 3, 2: 0 },
    basicAttack: {
      id: 'rn_longbow', name: '長弓精準射擊 (Longbow)', type: 'attack', range: 30, isWeaponAttack: true,
      atkMod: 7, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '穿刺',
      desc: '【遠程武器 · 射程 150/600 呎】命中造成 1d8+3 穿刺傷害（搭配箭術風格額外 +2 命中）。'
    },
    skills: [],
    classFeatures: [
      '戰鬥風格（四選一）；施法（感知）；Lv.5 額外攻擊。',
      '保留 2 大範型：獵人（巨像殺手／巨人殺手／群體破壞者）、馴獸師（8 種 CR ≤ 1/4 野獸夥伴）。'
    ],
    defaultSkills: ['style_archery', 'rn_prey_colossus', 'hunters_mark', 'hail_of_thorns', 'cure_wounds']
  },
  {
    id: 'druid',
    name: '艾露恩 · 荒野德魯伊',
    className: '德魯伊 Lv.3 (月亮結社)',
    raceId: 'wood_elf',
    raceName: '木精靈 (Wood Elf)',
    darkvision: 60,
    feyAncestry: true,
    raceFeatures: [
      '疾步（基礎速度 35 呎／7 格）',
      '黑暗視覺 60 呎',
      '精類血統（抗魅惑優勢＋免疫魔法睡眠）'
    ],
    roleTag: '14 種野獸變身 / 自然控場',
    portraitConfig: { skinColor: '#f4cba3', hairStyle: 'long', hairColor: '#2b8258', facialDetail: 'warpaint', accentColor: '#15803d', showHeadgear: true },
    icon: 'fa-leaf',
    tokenBg: 'from-teal-600 to-emerald-950 border-teal-300',
    hitDie: 8,
    savingThrows: ['int', 'wis'],
    wearsArmor: true,
    maxHp: 24,
    ac: 15,
    move: 7,
    profBonus: 2,
    stats: { str: 0, dex: 2, con: 2, int: 1, wis: 3, cha: 0 },
    abilityScores: { str: 10, dex: 14, con: 14, int: 12, wis: 16, cha: 10 },
    spellSlots: { 1: 4, 2: 2 },
    resourcePool: { name: '荒野形態次數', current: 2, max: 2, shortRest: true },
    basicAttack: {
      id: 'dr_quarterstaff', name: '木杖揮擊 (Quarterstaff)', type: 'attack', range: 1,
      atkMod: 2, diceCount: 1, diceSides: 8, dmgMod: 0, dmgType: '鈍擊',
      desc: '近戰武器攻擊：+2 命中，1d8 鈍擊傷害（施放《橡棍術》後改以感知檢定與傷害）。'
    },
    skills: [],
    classFeatures: [
      '德魯伊語；施法（感知）；荒野形態（2 次／短休或長休，完整實裝 14 種 CR 1/4–1 野獸數據表）。'
    ],
    defaultSkills: ['thorn_whip', 'produce_flame', 'entangle', 'healing_word', 'faerie_fire', 'moonbeam', 'flaming_sphere', 'spike_growth']
  },
  {
    id: 'monk',
    name: '陳武 · 散打宗武僧',
    className: '武僧 Lv.3 (散打宗)',
    raceId: 'lightfoot_halfling',
    raceName: '輕足半身人 (Lightfoot Halfling)',
    darkvision: 0,
    halflingLuck: true,
    brave: true,
    raceFeatures: [
      '半身人基礎速度 25 呎（5 格）＋武僧無甲移動 +10 呎 = 7 格',
      '半身人幸運（攻擊／屬性檢定／豁免擲出自然 1 重骰）',
      '勇敢（對抗恐懼豁免優勢）'
    ],
    roleTag: '35呎無甲極速 / 真氣武術',
    portraitConfig: { skinColor: '#d89d6a', hairStyle: 'spiky', hairColor: '#222634', facialDetail: 'none', accentColor: '#d97706', showHeadgear: true },
    icon: 'fa-yin-yang',
    tokenBg: 'from-orange-500 to-amber-900 border-orange-300',
    hitDie: 8,
    savingThrows: ['str', 'dex'],
    maxHp: 24,
    ac: 16,
    move: 7,
    profBonus: 2,
    stats: { str: 0, dex: 3, con: 2, int: 0, wis: 3, cha: 0 },
    abilityScores: { str: 10, dex: 16, con: 14, int: 10, wis: 16, cha: 10 },
    resourcePool: { name: '真氣點數 (Ki)', current: 3, max: 3, shortRest: true },
    basicAttack: {
      id: 'mk_quarterstaff', name: '木杖武僧擊 (Quarterstaff)', type: 'attack', range: 1,
      atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '鈍擊',
      isWeaponAttack: true, finesse: true,
      desc: '【武僧武器攻擊 · 主要動作】雙手持木杖以敏捷調整值命中與傷害（1d8+3 鈍擊）；戰鬥面板同時提供獨立「👊 武術徒手打擊（主要動作）」按鈕自由切換。'
    },
    skills: [],
    classFeatures: [
      '無甲防禦（AC = 10 + 敏 + 感）；武術（Lv.1–4 d4 / Lv.5 d6）；無甲移動（+10 呎）；撥擋飛箭；Lv.5 額外攻擊與震懾拳。'
    ],
    defaultSkills: []
  },
  {
    id: 'paladin',
    name: '羅蘭 · 奉獻聖武士',
    className: '聖武士 Lv.3 (奉獻誓言)',
    raceId: 'dragonborn',
    raceName: '龍裔 · 金龍 (Dragonborn)',
    dragonAncestryId: 'gold',
    darkvision: 0,
    fireResist: true,
    damageResistances: ['火焰'],
    raceFeatures: [
      '金龍血脈（火焰傷害抗性）',
      '龍息噴吐（15 呎錐形 2d6 火焰傷 · 敏捷豁免 DC 12，每場／短休 1 次）'
    ],
    roleTag: '聖療 / 至聖斬與 3 大神聖誓言',
    portraitConfig: { skinColor: '#d9a438', hairStyle: 'long', hairColor: '#e5b94c', facialDetail: 'none', accentColor: '#d97706', showHeadgear: false },
    icon: 'fa-cross',
    tokenBg: 'from-yellow-500 to-amber-800 border-yellow-200',
    hitDie: 10,
    savingThrows: ['wis', 'cha'],
    immuneDisease: true,
    wearsArmor: true,
    maxHp: 28,
    ac: 18,
    move: 6,
    profBonus: 2,
    stats: { str: 3, dex: 0, con: 2, int: 0, wis: 1, cha: 2 },
    abilityScores: { str: 16, dex: 10, con: 14, int: 10, wis: 12, cha: 14 },
    spellSlots: { 1: 3, 2: 0 },
    resourcePool: { name: '聖療池 (HP)', current: 15, max: 15, shortRest: false },
    basicAttack: {
      id: 'pl_longsword', name: '聖光長劍斬 (Longsword)', type: 'attack', range: 1,
      atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '揮砍',
      desc: '近戰武器攻擊：觸及 5 呎，+5 命中，造成 1d8+3 揮砍傷害（命中後可接續發動至聖斬）。'
    },
    skills: [],
    classFeatures: [
      '聖療（5×等級 HP 池）；戰鬥風格（四選一）；至聖斬；神聖健康（免疫疾病）；Lv.5 額外攻擊。',
      '保留 3 大誓言：奉獻誓言、古賢誓言、復仇誓言（皆附帶引導神力與保留誓言法術）。'
    ],
    defaultSkills: ['style_defense', 'shield_of_faith', 'thunderous_smite', 'bless']
  },
  {
    id: 'sorcerer',
    name: '瑟琳娜 · 龍脈術士',
    className: '術士 Lv.3 (龍族血脈)',
    raceId: 'tiefling',
    raceName: '提夫林 (Tiefling)',
    darkvision: 60,
    fireResist: true,
    infernalLegacy: true,
    damageResistances: ['火焰'],
    raceFeatures: [
      '黑暗視覺 60 呎',
      '地獄抗性（火焰傷害抗性）',
      '煉獄遺澤（每長休免費反應施放 1 次 2 環《地獄叱喝》3d10 火焰傷）'
    ],
    roleTag: '魔力泉源 / 7 種超魔與狂野浪湧',
    portraitConfig: { skinColor: '#715d8f', hairStyle: 'long', hairColor: '#dce5f2', facialDetail: 'none', accentColor: '#c53030', showHeadgear: false },
    icon: 'fa-dragon',
    tokenBg: 'from-rose-600 to-orange-950 border-rose-300',
    hitDie: 6,
    savingThrows: ['con', 'cha'],
    maxHp: 23,
    ac: 15,
    move: 6,
    profBonus: 2,
    draconicResilience: true,
    stats: { str: -1, dex: 2, con: 3, int: 0, wis: 1, cha: 3 },
    abilityScores: { str: 8, dex: 14, con: 16, int: 10, wis: 12, cha: 16 },
    spellSlots: { 1: 4, 2: 2 },
    resourcePool: { name: '術法點 (SP)', current: 3, max: 3, shortRest: false },
    basicAttack: {
      id: 'basic_sorcerer_fire_bolt', name: '火焰箭 (Fire Bolt · 戲法)', type: 'attack', range: 24,
      atkMod: 5, diceCount: 1, diceSides: 10, dmgMod: 0, dmgType: '火焰', isRangedSpell: true, isSpell: true, isSpellAttack: true,
      desc: '【戲法 · 射程 120 呎】遠程法術攻擊 (+5 命中)，造成 1d10（Lv.5 升 2d10）火焰傷害。'
    },
    skills: [],
    classFeatures: [
      '施法（魅力）；魔力泉源（術法點與法術位雙向轉化）；7 種保留超魔（移除精妙法術）。',
      '保留 2 大起源：龍族血脈（每級 +1 HP、無甲 AC 13+敏）、狂野魔法（混沌之潮＋d100 浪湧表 50 條隨機效應）。'
    ],
    defaultSkills: [
      'sr_dragon_fire', 'sr_meta_quickened', 'sr_meta_twinned',
      'fire_bolt', 'ray_of_frost', 'shocking_grasp', 'acid_splash',
      'chromatic_orb', 'shield', 'scorching_ray', 'misty_step'
    ]
  }
];
