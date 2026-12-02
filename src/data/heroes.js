/** 十二職業 Lv.3 英雄模板（PHB 射程、幾何與效果）。 */
export const HERO_TEMPLATES = [
  {
    id: 'fighter',
    name: '亞瑟 · 鋼盾戰士',
    className: '戰士 Lv.3 (勇士)',
    roleTag: '重甲前衛 / 勇士：19–20 暴擊',
    icon: 'fa-shield-halved',
    tokenBg: 'from-amber-600 to-amber-800 border-amber-300',
    wearsArmor: true,
    maxHp: 31,
    baseAc: 17,
    ac: 18,
    hasShield: true,
    move: 6,
    profBonus: 2,
    critMin: 19,
    stats: { str: 3, dex: 1, con: 3, int: 0, wis: 1 },
    basicAttack: {
      id: 'basic_slash', name: '長劍劈砍', type: 'attack', range: 1,
      atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '揮砍',
      desc: '近戰武器攻擊：觸及 5 呎（1 格），+5 命中（19-20 暴擊），造成 1d8+3 揮砍傷害。'
    },
    skills: [
      {
        id: 'f_surge', name: '動作如潮 (Action Surge)', icon: 'fa-bolt', isFreeAction: true, costType: 'encounter', isCoreFeature: true,
        type: 'action_surge', range: 0, durationText: '即時生效',
        desc: '【不需動作 · 每次短休或長休恢復 1 次 · 即時】在自己的回合額外執行一個動作（不能再執行「動作如潮」）。'
      },
      {
        id: 'f_second_wind', name: '回氣復原 (Second Wind)', icon: 'fa-heart-pulse', isBonusAction: true, costType: 'encounter', isCoreFeature: true,
        type: 'self_heal', range: 0, diceCount: 1, diceSides: 10, healMod: 3, durationText: '即時恢復',
        desc: '【附贈動作 · 每次短休或長休恢復 1 次 · 即時】恢復 1d10+3 HP（不超過生命值上限）。'
      },
      {
        id: 'f_defense_style', name: '戰鬥風格：防禦', icon: 'fa-shield-halved', type: 'passive',
        range: 0, durationText: '持續生效',
        desc: '【戰士戰鬥風格】穿著護甲時 AC +1。'
      }
    ],
    classFeatures: ['勇士：攻擊檢定擲出 19 或 20 時為重擊。'],
    defaultSkills: ['f_defense_style']
  },
  {
    id: 'wizard',
    name: '梅林娜 · 星辰法師',
    className: '法師 Lv.3 (塑能學派)',
    roleTag: '奧術砲台 / 控場防護',
    icon: 'fa-hat-wizard',
    tokenBg: 'from-purple-600 to-indigo-900 border-purple-300',
    maxHp: 20,
    ac: 12,
    move: 6,
    profBonus: 2,
    stats: { str: -1, dex: 2, con: 2, int: 3, wis: 1 },
    spellSlots: { 1: 4, 2: 2 },
    basicAttack: {
      id: 'w_firebolt', name: '火焰箭 (Fire Bolt · 戲法)', type: 'attack', range: 24,
      atkMod: 5, diceCount: 1, diceSides: 10, dmgMod: 0, dmgType: '火焰', isRangedSpell: true,
      desc: '【戲法 · 5e 射程 120 呎 · 即時】遠程法術攻擊 (+5 命中)，造成 1d10 火焰傷害（無近戰借機能力）。'
    },
    skills: [
      {
        id: 'w_mage_armor', name: '法師護甲 (Mage Armor)', icon: 'fa-shield', spellLevel: 1, spellSchool: 'abjuration',
        type: 'buff', range: 1, targetSelfOrAlly: true, durationText: '8 小時（整場戰鬥）',
        applyStatus: { id: 'mage_armor', name: '法師護甲', duration: 99, mageArmor: true },
        desc: '【1 環防護 · 觸碰 · 專注否 · 最長 8 小時】觸碰一名未穿著護甲的自願生物；其 AC 變為 13 + 敏捷調整值。目標穿上護甲時法術結束。'
      },
      {
        id: 'w_magic_missile', name: '魔法飛彈 (Magic Missile)', icon: 'fa-wand-sparkles', spellLevel: 1, spellSchool: 'evocation',
        type: 'auto_hit', range: 24, missiles: 3, diceCount: 1, diceSides: 4, dmgMod: 1, dmgType: '力場', durationText: '即時必中',
        desc: '【1 環塑能 · 射程 120 呎 · 即時】創造 3 枚必中飛彈，每枚造成 1d4+1 力場傷害；本棋戰版本將三枚飛彈集中於所選可見目標。'
      },
      {
        id: 'w_burning_hands', name: '燃燒之手 (Burning Hands)', icon: 'fa-fire', spellLevel: 1, spellSchool: 'evocation',
        type: 'aoe_save', range: 3, aoeShape: 'cone15', saveStat: 'dex', saveDc: 13, halfOnSave: true,
        diceCount: 3, diceSides: 6, dmgMod: 0, dmgType: '火焰', durationText: '即時 15 呎錐形',
        desc: '【1 環塑能 · 自身發出 15 呎錐形 · 即時】錐形內生物進行敏捷豁免（DC 13），失敗受 3d6 火焰傷害，成功則傷害減半。所有生物均可能受影響。'
      },
      {
        id: 'w_thunderwave', name: '雷鳴波 (Thunderwave)', icon: 'fa-wave-square', spellLevel: 1, spellSchool: 'evocation',
        type: 'aoe_save', range: 1, aoeShape: 'cube15_self', saveStat: 'con', saveDc: 13, halfOnSave: true, pushDistance: 2,
        diceCount: 2, diceSides: 8, dmgMod: 0, dmgType: '雷鳴', durationText: '即時 15 呎立方',
        desc: '【1 環塑能 · 自身發出 15 呎立方體 · 即時】立方體內生物進行體質豁免（DC 13），失敗受 2d8 雷鳴傷害並被推離施法者 10 呎，成功則傷害減半且不被推動。所有生物均可能受影響。'
      },
      {
        id: 'w_hold_person', name: '人類定身術 (Hold Person)', icon: 'fa-link', spellLevel: 2, spellSchool: 'enchantment', concentration: true,
        type: 'save_status', range: 12, targetCreatureType: 'humanoid', saveStat: 'wis', saveDc: 13, durationText: '⚡專注 · 最長 1 分鐘',
        applyStatus: { id: 'paralyzed', name: '⚡麻痺', duration: 99, paralyzed: true, incapacitated: true, rooted: true, incomingAdvantage: true, meleeAutoCrit: true, strSaveAutoFail: true, dexSaveAutoFail: true, repeatSave: 'wis' },
        desc: '【2 環惑控 · 射程 60 呎 · 專注，最長 1 分鐘】人形生物進行感知豁免（DC 13）；失敗則麻痺。目標在其每回合結束時可重複豁免，成功即終止法術。'
      }
    ],
    classFeatures: [
      '防護學派：防護專精（抄錄防護法術金幣時間減半）；奧術守護（施放1環或更高防護法術時獲得等於 2×法師等級＋INT 的傷害吸收護盾）。',
      '咒法學派：咒法專精（抄錄咒法法術金幣時間減半）；微型召喚（動作召喚一個無生命物體，持續至受傷或造成傷害）。',
      '預言學派：預言專精（抄錄預言法術金幣時間減半）；預兆（長休後擲2d20，可替換自己或可見生物的一次d20檢定，每回合一次）。',
      '惑控學派：惑控專精（抄錄惑控法術金幣時間減半）；催眠凝視（5呎內動作，WIS豁免失敗則魅惑、失能、速度為0）。',
      '塑能學派：塑能專精（抄錄塑能法術金幣時間減半）；塑形法術（塑能法術中選擇 1＋法術環級 名生物自動豁免成功且不受傷害）。',
      '幻術學派：幻術專精（抄錄幻術法術金幣時間減半）；強化微型幻象（學習微型幻象戲法，可同時創造聲音與影像）。',
      '死靈學派：死靈專精（抄錄死靈法術金幣時間減半）；收割生命（以1環或更高法術擊殺生物時，每回合一次恢復 2×法術環級 HP，死靈學派法術則為 3×）。',
      '變化學派：變化專精（抄錄變化法術金幣時間減半）；微型鍊成（暫時改變非魔法物體材質）。'
    ],
    defaultSkills: [
      'w_blade_ward', 'w_fire_bolt', 'w_shocking_grasp',
      'w_mage_armor', 'w_magic_missile', 'w_burning_hands'
    ]
  },
  {
    id: 'cleric',
    name: '聖詠 · 晨曦牧師',
    className: '牧師 Lv.3 (生命領域)',
    roleTag: '重甲神術 / 急救祝福',
    icon: 'fa-sun',
    tokenBg: 'from-emerald-600 to-teal-900 border-emerald-300',
    wearsArmor: true,
    maxHp: 24,
    ac: 18,
    move: 6,
    profBonus: 2,
    stats: { str: 2, dex: 0, con: 2, int: 0, wis: 3 },
    spellSlots: { 1: 4, 2: 2 },
    basicAttack: {
      id: 'c_mace', name: '戰錘重擊 (Mace)', type: 'attack', range: 1,
      atkMod: 4, diceCount: 1, diceSides: 6, dmgMod: 2, dmgType: '鈍擊',
      desc: '近戰武器攻擊：觸及 5 呎（1 格），+4 命中，造成 1d6+2 鈍擊傷害（可用於近戰借機攻擊）。'
    },
    skills: [
      {
        id: 'c_sacred_flame', name: '聖火術 (Sacred Flame · 戲法)', icon: 'fa-fire-flame-curved',
        type: 'save_dmg', range: 12, saveStat: 'dex', saveDc: 13, halfOnSave: false, ignoreCover: true,
        diceCount: 1, diceSides: 8, dmgMod: 0, dmgType: '光耀', durationText: '即時無視掩體',
        desc: '【戲法 · 5e 射程 60 呎 (12 格) · 即時】天降聖火無視一切半掩體與四分之三掩體，目標敏捷豁免 (DC 13) 失敗受 1d8 光耀傷。'
      },
      {
        id: 'c_healing_word', name: '治癒真言 (Healing Word)', icon: 'fa-hand-holding-heart', spellLevel: 1, isBonusAction: true, isSpell: true,
        type: 'heal', range: 12, diceCount: 1, diceSides: 4, healMod: 6, durationText: '即時治療',
        desc: '【1 環塑能 · 附贈動作 · 5e 射程 60 呎 (12 格) · 即時】低語神聖禱言（生命領域 +3 強化），恢復 12 格內友軍 1d4+6 HP（可拉起瀕死隊友）。'
      },
      {
        id: 'c_bless', name: '祝福術 (Bless)', icon: 'fa-hands-praying', spellLevel: 1, concentration: true,
        type: 'multi_buff', range: 6, targetCount: 3, durationText: '專注，最長 1 分鐘',
        applyStatus: { id: 'blessed', name: '祝福', duration: 99, blessDice: true },
        desc: '【1 環惑控 · 射程 30 呎 · 專注，最長 1 分鐘】選擇射程內最多 3 名生物；其每次攻擊檢定或豁免檢定可在 d20 加上 1d4。'
      },
      {
        id: 'c_guiding_bolt', name: '引導箭 (Guiding Bolt)', icon: 'fa-star', spellLevel: 1,
        type: 'attack', range: 24, atkMod: 5, diceCount: 4, diceSides: 6, dmgMod: 0, dmgType: '光耀', durationText: '標記持續至你下回合結束',
        applyStatusOnHit: { id: 'guided', name: '聖光標記', duration: 2, nextAttackAdvantage: true },
        desc: '【1 環塑能 · 射程 120 呎 · 即時】遠程法術攻擊（+5），命中造成 4d6 光耀傷害；在你下回合結束前，下一次攻擊該目標的攻擊檢定具有優勢。'
      },
      {
        id: 'c_spiritual_weapon', name: '靈體武器 (Spiritual Weapon)', icon: 'fa-gavel', spellLevel: 2, isBonusAction: true, isSpell: true,
        type: 'spiritual_weapon', range: 12, atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '力場', durationText: '非專注，最長 1 分鐘',
        desc: '【2 環塑能 · 附贈動作 · 射程 60 呎 · 非專注，最長 1 分鐘】召喚浮空武器並對射程內生物進行一次近戰法術攻擊（+5），命中造成 1d8+3 力場傷害。其後每回合可用附贈動作再次攻擊。'
      }
    ],
    classFeatures: ['生命領域：你施放 1 環或更高環階的治療法術時，額外恢復 2 + 法術環級 HP；引導神力：保留生命（此戰棋未實作）。'],
    defaultSkills: ['c_sacred_flame', 'c_healing_word', 'c_bless']
  },
  {
    id: 'rogue',
    name: '影刃 · 暗影盜賊',
    className: '盜賊 Lv.3 (刺客)',
    roleTag: '高機動 / 每回合一次 2d6 偷襲',
    icon: 'fa-user-ninja',
    tokenBg: 'from-sky-600 to-slate-900 border-sky-300',
    wearsArmor: true,
    maxHp: 24,
    ac: 15,
    move: 6,
    profBonus: 2,
    hasCunningAction: true,
    assassin: true,
    sneakDiceCount: 2,
    stats: { str: 0, dex: 3, con: 2, int: 1, wis: 1 },
    basicAttack: {
      id: 'r_rapier', name: '細劍刺擊 (偷襲)', type: 'sneak_attack', range: 1,
      atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '穿刺',
      desc: '近戰靈巧武器：觸及 5 呎，+5 命中，1d8+3 穿刺傷；目標相鄰我方隊友或你有優勢時，額外附加 2d6 偷襲傷害！'
    },
    skills: [
      {
        id: 'r_cunning_disengage', name: '靈巧撤離 (Cunning Disengage)', icon: 'fa-person-running', isBonusAction: true,
        type: 'disengage', range: 0, durationText: '持續本回合',
        desc: '【附贈動作 · 每回合可用一次 · 持續本回合】使用靈巧動作執行撤離；本回合你的移動不會引發借機攻擊。'
      },
      {
        id: 'r_cunning_dash', name: '靈巧疾走 (Cunning Dash)', icon: 'fa-wind', isBonusAction: true,
        type: 'dash', range: 0, durationText: '持續本回合',
        desc: '【附贈動作 · 每回合可用一次 · 持續本回合】使用靈巧動作執行疾走，額外獲得等同速度的移動力。'
      },
      {
        id: 'r_shortbow', name: '短弓精射 (Shortbow · 偷襲)', icon: 'fa-bow-arrow',
        type: 'sneak_attack', range: 16, atkMod: 5, diceCount: 1, diceSides: 6, dmgMod: 3, dmgType: '穿刺', durationText: '即時偷襲',
        desc: '【攻擊動作 · 射程 80/320 呎】遠程武器攻擊（+5 命中），命中造成 1d6+3 穿刺傷害。符合偷襲條件時，每回合一次額外造成 2d6 傷害。'
      },
    ],
    classFeatures: ['刺客：對尚未在戰鬥中行動的生物攻擊具有優勢；命中受驚生物時為重擊。突襲狀態未在此戰棋模擬。'],
    defaultSkills: ['r_cunning_disengage', 'r_shortbow', 'r_cunning_dash']
  },
  {
    id: 'barbarian',
    name: '格羅姆 · 狂怒野蠻人',
    className: '野蠻人 Lv.3 (狂戰士)',
    roleTag: '狂戰士 / 狂暴與狂亂',
    dangerSense: true,
    icon: 'fa-axe-battle',
    tokenBg: 'from-red-600 to-rose-950 border-red-300',
    maxHp: 35,
    ac: 15,
    move: 6,
    profBonus: 2,
    stats: { str: 3, dex: 2, con: 3, int: -1, wis: 0 },
    resourcePool: { name: '狂暴次數', current: 3, max: 3 },
    basicAttack: {
      id: 'b_greataxe', name: '巨斧劈斬 (Greataxe)', type: 'attack', range: 1,
      atkMod: 5, diceCount: 1, diceSides: 12, dmgMod: 3, dmgType: '揮砍',
      desc: '近戰重型武器：觸及 5 呎，+5 命中，造成 1d12+3 揮砍傷（狂暴狀態下近戰攻擊額外 +2 狂暴傷害！）。'
    },
    skills: [
      {
        id: 'b_rage', name: '狂暴 (Rage)', icon: 'fa-fire-flame-simple', isBonusAction: true, costType: 'superiority', diceCost: 1,
        type: 'buff', range: 0, targetSelfOnly: true, durationText: '持續 10 輪 (1 分鐘)',
        applyStatus: { id: 'raging', name: '🔥狂暴 (物理抗性/+2傷)', duration: 10, physResist: true, rageDmgBonus: 2 },
        desc: '【附贈動作 · 每次長休可用 3 次 · 最長 1 分鐘】力量檢定與豁免具有優勢；抵抗揮砍、穿刺、鈍擊傷害；以力量進行近戰武器攻擊時傷害 +2。若本回合未攻擊敵對生物亦未受傷，狂暴提前結束。'
      },
      {
        id: 'b_reckless', name: '魯莽重擊 (Reckless Attack)', icon: 'fa-skull-crossbones',
        type: 'reckless_attack', range: 1, atkMod: 5, diceCount: 1, diceSides: 12, dmgMod: 3, dmgType: '揮砍', durationText: '破綻持續 1 輪',
        desc: '【攻擊動作的一部分】在自己回合的第一次攻擊中，選擇以力量進行近戰武器攻擊並取得優勢；直到你下回合開始前，對你的攻擊檢定也具有優勢。'
      },
      {
        id: 'b_frenzy_strike', name: '狂亂追擊 (Frenzy)', icon: 'fa-khanda', isBonusAction: true,
        type: 'frenzy_attack', range: 1, atkMod: 5, diceCount: 1, diceSides: 12, dmgMod: 3, dmgType: '揮砍', durationText: '需狂暴狀態',
        desc: '【附贈動作 · 需處於狂暴中】狂戰士道途特性：在進入狂暴後的每個回合，可用附贈動作進行一次近戰武器攻擊。狂暴結束時獲得一級力竭。'
      }
    ],
    classFeatures: ['危險感知：不會失能時，對可見來源的效果進行敏捷豁免具有優勢。', '狂戰士：狂暴期間可用附贈動作進行狂亂攻擊；狂暴結束後承受一級力竭。'],
    defaultSkills: ['b_rage', 'b_reckless', 'b_frenzy_strike']
  },
  {
    id: 'warlock',
    name: '維克多 · 魔契邪術師',
    className: '邪術師 Lv.3 (魔鬼宗主)',
    roleTag: '邪魔宗主 / 二環魔契法術',
    icon: 'fa-eye',
    tokenBg: 'from-fuchsia-700 to-purple-950 border-fuchsia-300',
    wearsArmor: true,
    maxHp: 24,
    ac: 14,
    move: 6,
    profBonus: 2,
    stats: { str: -1, dex: 2, con: 2, int: 1, wis: 0, cha: 3 },
    spellSlots: { 1: 0, 2: 2 },
    basicAttack: {
      id: 'wl_eb', name: '魔能爆 (Eldritch Blast · 戲法)', type: 'attack', range: 24,
      atkMod: 5, diceCount: 1, diceSides: 10, dmgMod: 3, dmgType: '力場', isRangedSpell: true,
      desc: '【戲法 · 5e 射程 120 呎 · 即時】遠程法術攻擊 (+5 命中)，附帶苦痛魔爆魅力加值造成 1d10+3 力場傷害！'
    },
    skills: [
      {
        id: 'wl_hex', name: '妖火詛咒 (Hex)', icon: 'fa-skull', spellLevel: 1, slotLevel: 2, isBonusAction: true, isSpell: true, concentration: true,
        type: 'hex_curse', range: 18, durationText: '專注，最長 8 小時',
        applyStatus: { id: 'hexed', name: '妖火詛咒 (+1d6 死靈)', duration: 99, hexTarget: true, hexAbilityDisadvantage: true },
        desc: '【1 環惑控 · 附贈動作 · 射程 90 呎 · 使用 2 環魔契法術位 · 專注，最長 8 小時】選擇一項能力，目標該能力檢定具有劣勢；你每次以攻擊命中目標時額外造成 1d6 死靈傷害。目標倒下後可用附贈動作轉移詛咒。'
      },
      {
        id: 'wl_scorching', name: '灼熱射線 (Scorching Ray)', icon: 'fa-fire-burner', spellLevel: 2,
        type: 'multi_attack', range: 24, rays: 3, atkMod: 5, diceCount: 2, diceSides: 6, dmgMod: 0, dmgType: '火焰', durationText: '即時三道射線',
        desc: '【2 環塑能 · 射程 120 呎 · 即時】發射 3 道射線；每道可指定射程內可見的生物並各自進行遠程法術攻擊（+5），命中造成 2d6 火焰傷害。'
      },
      {
        id: 'wl_agathys', name: '阿加西斯之鎧 (Armor of Agathys)', icon: 'fa-icicles', spellLevel: 2,
        type: 'buff', range: 0, targetSelfOnly: true, durationText: '最長 1 小時',
        applyStatus: { id: 'agathys', name: '寒冰護鎧', duration: 99, tempHp: 10, thornsDmg: 10 },
        desc: '【2 環防護 · 自身 · 最長 1 小時】獲得 10 點暫時生命值。只要仍有這些暫時生命值，近戰攻擊命中你時，攻擊者受到 10 點冷凍傷害；本法術不提高 AC。'
      },
      {
        id: 'wl_shatter', name: '粉碎音波 (Shatter)', icon: 'fa-explosion', spellLevel: 2,
        type: 'aoe_save', range: 12, aoeShape: 'radius10', saveStat: 'con', saveDc: 13, halfOnSave: true,
        diceCount: 3, diceSides: 8, dmgMod: 0, dmgType: '雷鳴', durationText: '即時 10 呎半徑 (2-4-4-2)',
        desc: '【2 環塑能 · 5e 射程 60 呎 · 10 呎半徑 (2-4-4-2) · 即時】以選定中心格展開 2-4-4-2 切角雷鳴震波，體質豁免 (DC 13) 失敗受 3d8 雷鳴傷、成功減半（會誤傷友軍！）。'
      },
      {
        id: 'wl_misty', name: '迷蹤步 (Misty Step)', icon: 'fa-shoe-prints', spellLevel: 2, isBonusAction: true, isSpell: true,
        type: 'teleport', range: 6, durationText: '即時傳送',
        desc: '【2 環咒法 · 附贈動作 · 5e 射程 30 呎 (6 格) · 即時】踏入暗影位面瞬移至 6 格內任意空地（不觸發借機攻擊）。'
      }
    ],
    defaultSkills: ['wl_hex', 'wl_scorching', 'wl_agathys']
  },
  {
    id: 'bard',
    name: '莉拉 · 逸聞吟遊詩人',
    className: '吟遊詩人 Lv.3 (逸聞學院)',
    roleTag: '逸聞學院 / 詩人激勵與反制',
    icon: 'fa-music',
    tokenBg: 'from-pink-600 to-rose-900 border-pink-300',
    wearsArmor: true,
    maxHp: 24,
    ac: 14,
    move: 6,
    profBonus: 2,
    stats: { str: -1, dex: 2, con: 2, int: 1, wis: 1 },
    spellSlots: { 1: 4, 2: 2 },
    resourcePool: { name: '詩人激勵骰 (d6)', current: 3, max: 3 },
    basicAttack: {
      id: 'bd_rapier', name: '決鬥細劍 (Rapier)', type: 'attack', range: 1,
      atkMod: 4, diceCount: 1, diceSides: 8, dmgMod: 2, dmgType: '穿刺',
      desc: '近戰武器攻擊：觸及 5 呎，+4 命中，造成 1d8+2 穿刺傷害（可用於近戰借機攻擊）。'
    },
    skills: [
      {
        id: 'bd_inspiration', name: '吟遊詩人激勵 (Bardic Inspiration)', icon: 'fa-guitar', isBonusAction: true, targetOtherOnly: true, requiresLineOfSight: false, costType: 'superiority', diceCost: 1,
        type: 'buff', range: 12, targetSelfOrAlly: true, durationText: '最多 10 分鐘或直到使用',
        applyStatus: { id: 'inspired', name: '🎵詩人激勵 (+1d6 檢定)', duration: 99, inspireDice: true },
        desc: '【附贈動作 · 射程 60 呎 · 最長 10 分鐘】選擇一名除自己以外、能聽見你的生物。其可在一次能力檢定、攻擊檢定或豁免檢定後、得知結果前，擲 1d6 加到該次檢定；每顆激勵骰只能使用一次。本戰棋在攻擊、豁免或專注檢定時自動消耗激勵骰，未模擬能力檢定。'
      },
      {
        id: 'bd_mockery', name: '惡言相加 (Vicious Mockery · 戲法)', icon: 'fa-comment-dots',
        type: 'save_dmg', range: 12, saveStat: 'wis', saveDc: 13, halfOnSave: false,
        diceCount: 1, diceSides: 4, dmgMod: 0, dmgType: '心靈', durationText: '劣勢持續 1 輪',
        applyStatusOnFail: { id: 'mocked', name: '精神動搖', duration: 2, nextAttackDisadvantage: true },
        desc: '【戲法 · 射程 60 呎 · 即時】目標進行感知豁免（DC 13），失敗受 1d4 心靈傷害，且在其下回合結束前的下一次攻擊檢定具有劣勢。'
      },
      {
        id: 'bd_healing_word', name: '治癒真言 (Healing Word)', icon: 'fa-heart', spellLevel: 1, isBonusAction: true, isSpell: true,
        type: 'heal', range: 12, diceCount: 1, diceSides: 4, healMod: 3, durationText: '即時治療',
        desc: '【1 環塑能 · 附贈動作 · 5e 射程 60 呎 (12 格) · 即時】詠唱治癒旋律，恢復 12 格內友軍 1d4+3 HP（可拉起瀕死隊友）。'
      },
      {
        id: 'bd_laughter', name: '塔莎狂笑術 (Tasha\'s Hideous Laughter)', icon: 'fa-face-laugh-squint', spellLevel: 1, concentration: true,
        type: 'save_status', range: 6, saveStat: 'wis', saveDc: 13, durationText: '專注，最長 1 分鐘',
        applyStatus: { id: 'tashas_laughter', name: '狂笑：倒地、失能', duration: 99, prone: true, incapacitated: true, rooted: true, attackDisadvantage: true, repeatSave: 'wis', saveOnDamage: true },
        desc: '【1 環惑控 · 射程 30 呎 · 專注，最長 1 分鐘】目標進行感知豁免（DC 13）；失敗則倒地且失能。目標智力須至少為 4，並在每回合結束及受傷時重複豁免；受傷時該豁免具有優勢。'
      },
      {
        id: 'bd_shatter', name: '粉碎音波 (Shatter)', icon: 'fa-volume-high', spellLevel: 2,
        type: 'aoe_save', range: 12, aoeShape: 'radius10', saveStat: 'con', saveDc: 13, halfOnSave: true,
        diceCount: 3, diceSides: 8, dmgMod: 0, dmgType: '雷鳴', durationText: '即時 10 呎半徑 (2-4-4-2)',
        desc: '【2 環塑能 · 5e 射程 60 呎 · 10 呎半徑 (2-4-4-2) · 即時】以選定中心格展開 2-4-4-2 切角音波爆破，體質豁免 (DC 13) 失敗受 3d8 雷鳴傷、成功減半（會誤傷友軍！）。'
      }
    ],
    classFeatures: ['逸聞學院：熟練三項自選技能；反制之語可消耗吟遊詩人激勵骰，削弱可聽見你的生物（此戰棋未實作）。'],
    defaultSkills: ['bd_inspiration', 'bd_mockery', 'bd_healing_word']
  },
  {
    id: 'ranger',
    name: '凱爾 · 獵手遊俠',
    className: '遊俠 Lv.3 (獵人 · 巨像殺手)',
    roleTag: '箭術 +7 命中 / 獵人印記',
    icon: 'fa-bow-arrow',
    tokenBg: 'from-lime-600 to-green-950 border-lime-300',
    wearsArmor: true,
    maxHp: 28,
    ac: 15,
    move: 6,
    profBonus: 2,
    colossusSlayer: true,
    stats: { str: 1, dex: 3, con: 2, int: 0, wis: 2, cha: 0 },
    spellSlots: { 1: 3, 2: 0 },
    basicAttack: {
      id: 'rn_longbow', name: '長弓精準射擊 (Longbow)', type: 'attack', range: 30, isWeaponAttack: true,
      atkMod: 7, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '穿刺',
      desc: '【遠程武器 · 箭術風格 +2】5e 射程 150/600 呎 (+7 命中)，造成 1d8+3 穿刺傷（攻擊受傷目標額外 +1d8 巨像殺手傷）。'
    },
    skills: [
      {
        id: 'rn_hunters_mark', name: '獵人印記 (Hunter\'s Mark)', icon: 'fa-crosshairs', spellLevel: 1, isBonusAction: true, isSpell: true, concentration: true,
        type: 'hex_curse', range: 18, durationText: '專注，最長 1 小時',
        applyStatus: { id: 'marked', name: '獵人印記', duration: 99, hexTarget: true, weaponOnly: true },
        desc: '【1 環預言 · 附贈動作 · 射程 90 呎 · 專注，最長 1 小時】標記一個生物；你每次以武器攻擊命中它時額外造成 1d6 力場傷害。目標降至 0 HP 時，可用附贈動作轉移印記。'
      },
      {
        id: 'rn_hail_thorns', name: '荊棘之雹 (Hail of Thorns)', icon: 'fa-spa', spellLevel: 1, isBonusAction: true, isSpell: true, concentration: true,
        type: 'hail_of_thorns', range: 0, targetSelfOnly: true, aoeShape: 'radius5', saveStat: 'dex', saveDc: 12, halfOnSave: true,
        diceCount: 1, diceSides: 10, dmgMod: 0, dmgType: '穿刺', durationText: '命中後爆發',
        desc: '【1 環咒法 · 附贈動作 · 專注，最長 1 分鐘】你下一次以遠程武器攻擊命中時，目標及其 5 呎內生物進行敏捷豁免（DC 12）；失敗受 1d10 穿刺傷害，成功傷害減半。'
      },
      {
        id: 'rn_cure_wounds', name: '治療傷勢 (Cure Wounds)', icon: 'fa-leaf', spellLevel: 1,
        type: 'heal', range: 1, diceCount: 1, diceSides: 8, healMod: 2, durationText: '即時治療',
        desc: '【1 環塑能 · 5e 射程 觸碰 (5 呎) · 即時】以草藥神術治療相鄰 1 格隊友，恢復 1d8+2 HP（可拉起瀕死隊友）。'
      },
      {
        id: 'rn_ensnaring', name: '誘捕打擊 (Ensnaring Strike)', icon: 'fa-seedling', spellLevel: 1, isBonusAction: true, isSpell: true, concentration: true,
        type: 'ensnaring_strike', range: 0, targetSelfOnly: true, saveStat: 'str', saveDc: 12, durationText: '專注，最長 1 分鐘',
        applyStatus: { id: 'restrained', name: '藤蔓束縛', duration: 99, restrained: true, rooted: true, incomingAdvantage: true, attackDisadvantage: true, dexSaveDisadvantage: true, escapeDc: 12 },
        desc: '【1 環咒法 · 附贈動作 · 專注，最長 1 分鐘】你下一次以武器攻擊命中時，目標進行力量豁免（DC 12）；失敗則受束縛，並在其每回合開始時受 1d6 穿刺傷害。目標可用動作進行力量檢定以掙脫。'
      },
    ],
    classFeatures: ['獵人：巨像殺手每回合一次，對已損失生命值的生物額外造成 1d8 武器傷害。'],
    defaultSkills: ['rn_hunters_mark', 'rn_hail_thorns', 'rn_cure_wounds']
  },
  {
    id: 'druid',
    name: '艾露恩 · 荒野德魯伊',
    className: '德魯伊 Lv.3 (月亮結社)',
    roleTag: '荒野變身 / 持續地形控場',
    icon: 'fa-paw',
    tokenBg: 'from-teal-600 to-emerald-950 border-teal-300',
    wearsArmor: true,
    maxHp: 24,
    ac: 15,
    move: 6,
    profBonus: 2,
    stats: { str: 0, dex: 2, con: 2, int: 1, wis: 3 },
    spellSlots: { 1: 4, 2: 2 },
    resourcePool: { name: '荒野形態次數', current: 2, max: 2 },
    basicAttack: {
      id: 'dr_thorn_whip', name: '荊棘之鞭 (Thorn Whip · 戲法)', type: 'attack', range: 6,
      atkMod: 5, diceCount: 1, diceSides: 6, dmgMod: 0, dmgType: '穿刺', isRangedSpell: true,
      desc: '【戲法 · 5e 射程 30 呎 (6 格) · 即時】召喚帶刺藤蔓抽擊 (+5 命中)，造成 1d6 穿刺傷害。'
    },
    skills: [
      {
        id: 'dr_wild_shape', name: '荒野形態：恐狼 (Wild Shape)', icon: 'fa-wolf-pack-battalion', isBonusAction: true, costType: 'superiority', diceCost: 1,
        type: 'buff', range: 0, targetSelfOnly: true, durationText: '持續 4 輪',
        applyStatus: { id: 'wild_wolf', name: '🐺恐狼形態', duration: 99, wolfForm: true },
        desc: '【附贈動作 · 每次短休或長休恢復 1 次 · 最長 1 小時】月亮結社可變形成 CR 1 以下野獸。此棋戰簡化為恐狼形態；變形時使用恐狼的 AC、HP、速度與撲咬資料，生命值歸零或主動解除時恢復原形。'
      },
      {
        id: 'dr_wolf_bite', name: '恐狼撲咬 (Dire Wolf Bite)', icon: 'fa-teeth',
        type: 'wolf_bite', range: 1, atkMod: 5, diceCount: 2, diceSides: 6, dmgMod: 3, dmgType: '穿刺',
        saveStat: 'str', saveDc: 13, durationText: '倒地持續 1 輪',
        applyStatus: { id: 'prone', name: '撲倒在地', duration: 1, prone: true, attackDisadvantage: true },
        desc: '【攻擊動作 · 觸及 5 呎 · 需恐狼形態】近戰武器攻擊（+5 命中），命中造成 2d6+3 穿刺傷害。若目標為大型或更小生物，進行力量豁免（DC 13）；失敗則倒地。僅在恐狼的「群體戰術」條件成立時攻擊才有優勢。'
      },
      {
        id: 'dr_moonbeam', name: '月華之光 (Moonbeam)', icon: 'fa-moon', spellLevel: 2, concentration: true,
        type: 'aoe_save', range: 24, aoeShape: 'radius5', saveStat: 'con', saveDc: 13, halfOnSave: true, ignoreCover: true,
        diceCount: 2, diceSides: 10, dmgMod: 0, dmgType: '光耀', persistentZone: 'moonbeam', zoneDuration: 10, durationText: '專注，最長 1 分鐘',
        desc: '【2 環塑能 · 射程 120 呎 · 專注，最長 1 分鐘】以 5 呎半徑、40 呎高的圓柱照亮區域。生物在其回合首次進入或於回合開始時位於其中，進行體質豁免（DC 13）；失敗受 2d10 光耀傷害，成功減半。'
      },
      {
        id: 'dr_entangle', name: '糾纏術 (Entangle)', icon: 'fa-seedling', spellLevel: 1, concentration: true,
        type: 'aoe_save', range: 18, aoeShape: 'cube20', saveStat: 'str', saveDc: 13, halfOnSave: false,
        diceCount: 0, diceSides: 0, dmgMod: 0, persistentZone: 'entangle', zoneDuration: 10, durationText: '專注，最長 1 分鐘',
        applyStatus: { id: 'restrained', name: '藤蔓束縛', duration: 99, restrained: true, rooted: true, incomingAdvantage: true, attackDisadvantage: true, dexSaveDisadvantage: true, escapeDc: 13 },
        desc: '【1 環咒法 · 射程 90 呎 · 20 呎方形 · 專注，最長 1 分鐘】區域成為困難地形；施法時其中生物進行力量豁免（DC 13），失敗則受束縛。受束縛者可用動作進行力量檢定以掙脫；進入區域本身不會再次觸發豁免。'
      },
      {
        id: 'dr_healing_word', name: '治癒真言 (Healing Word)', icon: 'fa-hand-holding-heart', spellLevel: 1, isBonusAction: true, isSpell: true,
        type: 'heal', range: 12, diceCount: 1, diceSides: 4, healMod: 3, durationText: '即時治療',
        desc: '【1 環塑能 · 附贈動作 · 5e 射程 60 呎 (12 格) · 即時】低語自然禱言，恢復 12 格內友軍 1d4+3 HP（可拉起瀕死隊友）。'
      }
    ],
    classFeatures: ['月亮結社：可用附贈動作變形成 CR 1 以下野獸；此戰棋將形態簡化為恐狼。可消耗法術位以附贈動作恢復荒野形態的 HP（此功能未實作）。'],
    defaultSkills: ['dr_wild_shape', 'dr_wolf_bite', 'dr_moonbeam']
  },
  {
    id: 'monk',
    name: '陳武 · 散打宗武僧',
    className: '武僧 Lv.3 (開掌宗)',
    roleTag: '40呎極速 / 疾風連擊',
    icon: 'fa-hand-fist',
    tokenBg: 'from-orange-500 to-amber-900 border-orange-300',
    maxHp: 24,
    ac: 16,
    move: 8,
    profBonus: 2,
    stats: { str: 0, dex: 3, con: 2, int: 0, wis: 3 },
    resourcePool: { name: '真氣點數 (Ki)', current: 3, max: 3 },
    basicAttack: {
      id: 'mk_quarterstaff', name: '雙手武僧棍擊 (Quarterstaff)', type: 'attack', range: 1,
      atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '鈍擊',
      desc: '近戰武僧武器：觸及 5 呎，+5 命中，造成 1d8+3 鈍擊傷害（可用於近戰借機攻擊）。'
    },
    skills: [
      {
        id: 'mk_martial_arts', name: '武術：徒手打擊 (Martial Arts)', icon: 'fa-hand-back-fist', isBonusAction: true, requiresAttackAction: true,
        type: 'attack', range: 1, atkMod: 5, diceCount: 1, diceSides: 4, dmgMod: 3, dmgType: '鈍擊', durationText: '即時追擊',
        desc: '【附贈動作 · 觸及 5 呎】只有在本回合以攻擊動作使用武僧武器或徒手打擊後，才可追加一次徒手打擊（+5 命中，1d4+3 鈍擊傷害）。'
      },
      {
        id: 'mk_flurry', name: '散打 · 疾風連擊 (Flurry of Blows)', icon: 'fa-hands-clapping', isBonusAction: true, requiresAttackAction: true, costType: 'superiority', diceCost: 1,
        type: 'monk_flurry', range: 1, atkMod: 5, diceCount: 1, diceSides: 4, dmgMod: 3, dmgType: '鈍擊',
        saveStat: 'dex', saveDc: 13, durationText: '即時',
        applyStatus: { id: 'prone', name: '倒地', duration: 2, prone: true, attackDisadvantage: true },
        desc: '【附贈動作 · 消耗 1 點氣 · 觸及 5 呎】作出兩次徒手打擊。每次命中後，可迫使目標進行敏捷豁免（DC 13）；失敗時選擇令其倒地、推離你最多 15 呎，或令其直到你下回合結束前不能使用反應。'
      },
      {
        id: 'mk_patient_defense', name: '患者防禦 (Patient Defense)', icon: 'fa-yin-yang', isBonusAction: true, costType: 'superiority', diceCost: 1,
        type: 'dodge', range: 0, durationText: '持續 1 輪',
        desc: '【附贈動作 · 消耗 1 點氣 · 直到下一回合開始】採取閃避動作；你看得見的攻擊者對你攻擊時具有劣勢，你進行敏捷豁免時具有優勢。失能或速度為 0 時不能使用。'
      },
      {
        id: 'mk_step_wind', name: '踏風步 (Step of the Wind)', icon: 'fa-wind', isBonusAction: true, costType: 'superiority', diceCost: 1,
        type: 'monk_step', range: 0, durationText: '持續本回合',
        desc: '【附贈動作 · 消耗 1 點氣 · 本回合】選擇疾走或撤離其中一項；本回合跳躍距離加倍（棋盤未模擬跳躍距離）。'
      },
    ],
    classFeatures: ['開掌宗：疾風連擊命中時可迫使目標通過豁免，否則倒地、被推離或失去反應；三種效果皆可選。'],
    defaultSkills: ['mk_martial_arts', 'mk_flurry', 'mk_patient_defense']
  },
  {
    id: 'paladin',
    name: '羅蘭 · 奉獻聖武士',
    className: '聖武士 Lv.3 (奉獻誓言)',
    roleTag: '奉獻誓言 / 神聖武器與聖療',
    icon: 'fa-cross',
    tokenBg: 'from-yellow-500 to-amber-800 border-yellow-200',
    wearsArmor: true,
    maxHp: 28,
    ac: 18,
    move: 6,
    profBonus: 2,
    stats: { str: 3, dex: 0, con: 2, int: 0, wis: 1, cha: 1 },
    spellSlots: { 1: 3, 2: 0 },
    resourcePool: { name: '聖療池 (HP)', current: 15, max: 15 },
    basicAttack: {
      id: 'pl_longsword', name: '聖光長劍斬 (Longsword)', type: 'attack', range: 1,
      atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '揮砍',
      desc: '近戰武器攻擊：觸及 5 呎，+5 命中，造成 1d8+3 揮砍傷害（可用於近戰借機攻擊）。'
    },
    skills: [
      {
        id: 'pl_divine_smite', name: '至聖斬 (Divine Smite)', icon: 'fa-sun', slotLevel: 1, isFreeAction: true, requiresAttackAction: true, requiresHit: true,
        type: 'divine_smite', range: 1, atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 3, extraDice: { count: 2, sides: 8 }, dmgType: '揮砍', extraDmgType: '光耀', durationText: '命中時追加',
        desc: '【命中近戰武器攻擊時 · 消耗一個法術位】命中後可選擇消耗法術位，額外造成 2d8 光耀傷害（對不死生物或邪魔再加 1d8）。此職業特性不是法術。'
      },
      {
        id: 'pl_lay_on_hands', name: '聖療 (Lay on Hands)', icon: 'fa-hands-holding-child', costType: 'pool',
        type: 'lay_on_hands', range: 1, durationText: '即時治療',
        desc: '【動作 · 觸碰】消耗聖療池中任意點數，為自己或觸碰到的生物恢復等量 HP；也可每花 5 點治療一種疾病或中和一種毒素（此戰棋未模擬疾病與毒素）。每次長休恢復聖療池。'
      },
      {
        id: 'pl_shield_faith', name: '信仰護盾 (Shield of Faith)', icon: 'fa-shield-halved', spellLevel: 1, isBonusAction: true, isSpell: true, concentration: true,
        type: 'buff', range: 12, targetSelfOrAlly: true, durationText: '⚡專注 · 持續 5 輪',
        applyStatus: { id: 'shield_faith', name: '信仰護盾 (AC+2)', duration: 99, acBonus: 2 },
        desc: '【1 環防護 · 附贈動作 · 射程 60 呎 · 專注，最長 10 分鐘】目標 AC 獲得 +2 加值。'
      },
      {
        id: 'pl_sacred_weapon', name: '引導神力：神聖武器 (Sacred Weapon)', icon: 'fa-wand-magic', costType: 'encounter',
        type: 'buff', range: 0, targetSelfOnly: true, durationText: '持續 4 輪',
        applyStatus: { id: 'sacred_wpn', name: '神聖武器', duration: 10, atkBonusFromCha: true },
        desc: '【動作 · 引導神力：每次短休或長休恢復 · 最長 1 分鐘】選擇手持的一把武器；以該武器進行攻擊檢定時可加上魅力調整值，且武器視為魔法武器並發出光亮。'
      },
      {
        id: 'pl_thunder_smite', name: '雷鳴斬 (Thunderous Smite)', icon: 'fa-bolt-lightning', spellLevel: 1, isBonusAction: true, isSpell: true, concentration: true,
        type: 'thunderous_smite', range: 0, targetSelfOnly: true, durationText: '下一次近戰武器命中時觸發',
        applyStatus: { id: 'thunderous_smite_ready', name: '雷鳴斬蓄勢', duration: 99, extraDice: { count: 2, sides: 6 }, saveStat: 'str', saveDc: 13, pushDistance: 2 },
        desc: '【1 環變化 · 附贈動作 · 專注，最長 1 分鐘】你下一次近戰武器攻擊命中時額外造成 2d6 雷鳴傷害；若目標為大型或更小生物，進行力量豁免（DC 13），失敗則被推離你 10 呎並倒地。'
      }
    ],
    classFeatures: ['奉獻誓言：引導神力可使武器成為神聖武器（角色卡有列出）；聖療池每長休恢復。疾病免疫及轉化邪魔未在戰棋模擬。'],
    defaultSkills: ['pl_divine_smite', 'pl_lay_on_hands', 'pl_shield_faith']
  },
  {
    id: 'sorcerer',
    name: '瑟琳娜 · 龍脈術士',
    className: '術士 Lv.3 (紅龍血脈)',
    roleTag: '超魔瞬發 / 繁彩球與炙焰',
    icon: 'fa-dragon',
    tokenBg: 'from-rose-600 to-orange-950 border-rose-300',
    maxHp: 26,
    ac: 15,
    move: 6,
    profBonus: 2,
    draconicResilience: true,
    stats: { str: -1, dex: 2, con: 3, int: 0, wis: 1, cha: 3 },
    spellSlots: { 1: 4, 2: 2 },
    resourcePool: { name: '術法點 (SP)', current: 3, max: 3 },
    basicAttack: {
      id: 'sr_firebolt', name: '火焰箭 (Fire Bolt · 戲法)', type: 'attack', range: 24,
      atkMod: 5, diceCount: 1, diceSides: 10, dmgMod: 0, dmgType: '火焰', isRangedSpell: true,
      desc: '【戲法 · 5e 射程 120 呎 · 即時】遠程法術攻擊 (+5 命中)，造成 1d10 火焰傷害（無近戰借機能力）。'
    },
    skills: [
      {
        id: 'sr_quicken_bolt', name: '瞬發法術 · 火焰箭 (Quickened)', icon: 'fa-bolt', isBonusAction: true, isSpell: true, costType: 'superiority', diceCost: 2,
        type: 'attack', range: 24, atkMod: 5, diceCount: 1, diceSides: 10, dmgMod: 0, dmgType: '火焰', durationText: '即時超魔',
        desc: '【附贈動作 · 2 術法點 · 5e 射程 120 呎 · 即時】消耗術法點將《火焰箭》轉化為附贈動作瞬發，讓你在同一回合能施放兩次法術！'
      },
      {
        id: 'sr_twinned_orb', name: '孿生法術 · 繁彩球 (Twinned)', icon: 'fa-circle-nodes', spellLevel: 1, costType: 'superiority', diceCost: 1,
        type: 'twinned_attack', range: 18, atkMod: 5, diceCount: 3, diceSides: 8, dmgMod: 0, dmgType: '火焰', damageChoices: ['酸蝕', '冷凍', '火焰', '閃電', '毒素', '雷鳴'], durationText: '即時雙目標',
        desc: '【1 環法術 + 1 術法點 · 5e 射程 90 呎 · 即時】向目標及另一名敵軍各轟出一顆 3d8 繁彩球（Chromatic Orb）！'
      },
      {
        id: 'sr_scorcher', name: '阿迦納薩炙焰 (Aganazzar\'s Scorcher)', icon: 'fa-fire-flame-curved', spellLevel: 2,
        type: 'aoe_save', range: 6, aoeShape: 'line30', saveStat: 'dex', saveDc: 13, halfOnSave: true,
        diceCount: 3, diceSides: 8, dmgMod: 0, dmgType: '火焰', durationText: '即時 30 呎直線',
        desc: '【2 環塑能 · 自身發出 30 呎長×5 呎寬直線 · 即時】點擊方向格噴出 30 呎（6 格）烈焰直線（遇石柱阻擋），敏捷豁免 (DC 13) 失敗受 3d8 火焰傷、成功減半（會誤傷友軍！）。'
      },
      {
        id: 'sr_chromatic_orb', name: '繁彩球 (Chromatic Orb)', icon: 'fa-gem', spellLevel: 1,
        type: 'attack', range: 18, atkMod: 5, diceCount: 3, diceSides: 8, dmgMod: 0, dmgType: '雷鳴', damageChoices: ['酸蝕', '冷凍', '火焰', '閃電', '毒素', '雷鳴'], durationText: '即時單體',
        desc: '【1 環塑能 · 射程 90 呎 · 即時】進行遠程法術攻擊（+5），命中造成 3d8 傷害；施法時選擇酸蝕、冷凍、火焰、閃電、毒素或雷鳴其中一種傷害類型。'
      },
      {
        id: 'sr_misty_step', name: '迷蹤步 (Misty Step)', icon: 'fa-cloud-bolt', spellLevel: 2, isBonusAction: true, isSpell: true,
        type: 'teleport', range: 6, durationText: '即時傳送',
        desc: '【2 環咒法 · 附贈動作 · 5e 射程 30 呎 (6 格) · 即時】化作火霧瞬移至 6 格內任意空地（不觸發借機攻擊）。'
      }
    ],
    classFeatures: ['龍脈血統：龍族韌性使未穿著護甲時 AC 為 13 + 敏捷調整值，生命值上限已包含每級額外 1 HP。'],
    defaultSkills: ['sr_quicken_bolt', 'sr_twinned_orb', 'sr_scorcher']
  }
];
