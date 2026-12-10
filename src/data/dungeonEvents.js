/**
 * 極簡六屬性＋職業天生擅長 D20 檢定資料庫（src/data/dungeonEvents.js）
 * - 20 張分佈於第 1～3 幕的羊皮紙跑團事件卡（機關、寶庫、祭壇、行腳商、營地痕跡等）
 * - 6 張戰前 DM 偵察／突襲遭遇卡（直接連動 14×12 六角格戰鬥開局狀態）
 * - 嚴格依循六大屬性直連＋職業自動熟練加值（PB：Lv.3–4 為 +2，Lv.5 為 +3），絕不引入 18 技能表
 */

export const ABILITY_CHECK_META = Object.freeze({
  str: { key: 'str', label: '力量', short: 'STR', domain: '破門／搬石／威嚇', icon: 'fa-dumbbell', badgeClass: 'border-rose-400/50 bg-rose-950/50 text-rose-200' },
  dex: { key: 'dex', label: '敏捷', short: 'DEX', domain: '潛行／拆陷阱／開鎖', icon: 'fa-feather', badgeClass: 'border-emerald-400/50 bg-emerald-950/50 text-emerald-200' },
  con: { key: 'con', label: '體質', short: 'CON', domain: '硬撐／抗毒', icon: 'fa-heart-pulse', badgeClass: 'border-orange-400/50 bg-orange-950/50 text-orange-200' },
  int: { key: 'int', label: '智力', short: 'INT', domain: '奧秘／調查機關', icon: 'fa-book-sparkles', badgeClass: 'border-sky-400/50 bg-sky-950/50 text-sky-200' },
  wis: { key: 'wis', label: '感知', short: 'WIS', domain: '察覺／祈禱／自然', icon: 'fa-eye', badgeClass: 'border-teal-400/50 bg-teal-950/50 text-teal-200' },
  cha: { key: 'cha', label: '魅力', short: 'CHA', domain: '交涉／欺騙／激勵', icon: 'fa-masks-theater', badgeClass: 'border-fuchsia-400/50 bg-fuchsia-950/50 text-fuchsia-200' }
});

/** 職業自動熟練對照表（天生擅長領域直接加上熟練加值 PB） */
export const CLASS_INNATE_PROFICIENCIES = Object.freeze({
  str: ['barbarian', 'fighter', 'paladin'],
  dex: ['rogue', 'ranger', 'monk'],
  con: ['barbarian', 'fighter', 'monk'],
  int: ['wizard', 'sorcerer', 'warlock', 'rogue'],
  wis: ['cleric', 'druid', 'ranger', 'monk'],
  cha: ['bard', 'paladin', 'sorcerer', 'warlock']
});

export const CLASS_DISPLAY_NAMES = Object.freeze({
  barbarian: '野蠻人',
  bard: '吟遊詩人',
  cleric: '牧師',
  druid: '德魯伊',
  fighter: '戰士',
  monk: '武僧',
  paladin: '聖武士',
  ranger: '遊俠',
  rogue: '盜賊',
  sorcerer: '術士',
  warlock: '邪術師',
  wizard: '法師'
});

export function isClassProficientInAbility(classId, ability) {
  const list = CLASS_INNATE_PROFICIENCIES[ability];
  return Array.isArray(list) ? list.includes(classId) : false;
}

export function getMemberAbilityCheckInfo(member, ability, partyLevel = 3) {
  if (!member) {
    return { abilityMod: 0, profBonus: 2, isProficient: false, totalBonus: 0 };
  }
  const classId = member.classId || member.id;
  const level = member.level || partyLevel || 3;
  const profBonus = member.profBonus || (level >= 5 ? 3 : 2);
  const abilityMod = member.stats?.[ability] ?? 0;
  const isProficient = isClassProficientInAbility(classId, ability);
  const totalBonus = abilityMod + (isProficient ? profBonus : 0);
  return { abilityMod, profBonus, isProficient, totalBonus };
}

/**
 * 計算 D20 檢定勝率（1d20 + totalBonus >= dc，依 D&D 5e 屬性檢定精確百分比）
 */
export function calculateCheckWinChance(totalBonus, dc) {
  const needed = dc - totalBonus;
  const successFaces = Math.max(0, Math.min(20, 21 - needed));
  return Math.round((successFaces / 20) * 100);
}

/**
 * 自動推薦全隊最高加值的存活隊員
 */
export function getRecommendedMemberForCheck(party, ability, partyLevel = 3) {
  const alive = (party || []).filter(m => (m.hp ?? 1) > 0 && !m.isDead);
  const pool = alive.length ? alive : (party || []);
  if (!pool.length) return null;
  let best = pool[0];
  let bestScore = -999;
  pool.forEach(member => {
    const info = getMemberAbilityCheckInfo(member, ability, partyLevel);
    // 總加值高優先；同分時優先天生熟練者，再比 HP
    const score = info.totalBonus * 100 + (info.isProficient ? 10 : 0) + (member.hp || 0) * 0.01;
    if (score > bestScore) {
      bestScore = score;
      best = member;
    }
  });
  return best;
}

export function findMatchingClassMember(party, classIds = []) {
  if (!Array.isArray(classIds) || !classIds.length) return null;
  return (party || []).find(member =>
    (member.hp ?? 1) > 0 && !member.isDead && classIds.includes(member.classId || member.id)
  ) || null;
}

/* =====================================================================
   一、20 張地城探索跑團事件卡（第 1～3 幕）
   outcome 支援欄位：
   - text: 結果敘事
   - xp: 獲得經驗值
   - gold: 增減金幣（可為負）
   - alertness: 增減警戒度（+1 / -1）
   - healParty: 全隊恢復 HP
   - healActor: 執行者恢復 HP
   - damageActor: { count, sides } 或固定數字，執行者受傷（最低留 1 HP）
   - damageParty: 固定數字，全隊受傷（最低留 1 HP）
   - tempHpParty: 全隊下場戰鬥前獲得暫時 HP（寫入 member.tempHp）
   - consumable: 獲得 1 個指定消耗品 ID（對應 MAGIC_CONSUMABLES）
   - randomLoot: true（獲得 1 件符合當前幕數的隨機魔法裝備進背包）
   - restoreHitDieParty: true（全隊恢復 1 顆已消耗生命骰）
   - nextBattleBuff: { partyBlessRounds?, partyInitBonus?, partyTempHp?, label? }
   ===================================================================== */
export const DUNGEON_EVENTS = [
  // ---------- 第 1 幕：暗影地牢外圍（7 張） ----------
  {
    id: 'evt_ironbound_chest',
    acts: [1, 2],
    icon: 'fa-treasure-chest',
    tag: '機關寶箱',
    title: '上鎖的鐵箍戰利品箱',
    description: '牆角石龕內放著一只鑲鐵橡木箱，黃銅鎖芯周圍刻有細微的毒針孔，顯然是地精斥候藏匿的私房寶庫。',
    options: [
      {
        id: 'class_rogue_pick',
        type: 'class_auto',
        requiredClasses: ['rogue'],
        label: '精巧解除雙重鎖芯',
        hint: '盜賊專屬免擲骰：無聲卸除毒針並取走全額寶物',
        success: {
          text: '你熟練地撥開毒針簧片，鎖芯應聲彈開！箱內滿滿金幣與一瓶精釀治療藥水全數入手，絲毫未驚動地城守衛。',
          gold: 55,
          consumable: 'potion_heal',
          xp: 40
        }
      },
      {
        id: 'dex_pick',
        type: 'check',
        ability: 'dex',
        dc: 13,
        label: '巧手拆陷阱並撬鎖',
        hint: '成功：獲得金幣、治療藥水與 +35 XP；失敗：誤觸毒針受傷',
        success: {
          text: '針尖停在距離指尖半吋處，鎖舌清脆彈開！你們取出裡頭的金幣與藥水。',
          gold: 45,
          consumable: 'potion_heal',
          xp: 35
        },
        failure: {
          text: '撥片一滑，隱藏毒針彈出刺中手背！雖然最後還是打開箱子撈走零星銀幣，但手掌隱隱作痛。',
          damageActor: { count: 1, sides: 6 },
          gold: 15
        }
      },
      {
        id: 'str_smash',
        type: 'check',
        ability: 'str',
        dc: 12,
        label: '以蠻力砸開鐵鎖（警戒 +1）',
        hint: '成功：硬撬出金幣與魔法裝備，但巨響使警戒度 +1；失敗：警戒 +1 且震傷手腕',
        success: {
          text: '一聲巨響，鐵鎖應聲斷裂！你們迅速搜刮其中的財寶，但走廊遠處傳來了急促的腳步回音。',
          gold: 40,
          randomLoot: true,
          alertness: 1,
          xp: 30
        },
        failure: {
          text: '重擊只在箱蓋留下凹痕，反震震麻了雙臂，更糟的是敲擊聲在石廊裡久久迴盪！',
          damageActor: 4,
          alertness: 1
        }
      }
    ]
  },
  {
    id: 'evt_goblin_alarm_wire',
    acts: [1],
    icon: 'fa-bell',
    tag: '敵軍陷阱',
    title: '哥布林絆線警鐘網',
    description: '拱門上方懸掛著一串生鏽鐵鈴與油瓶，細麻繩橫跨整個石階。若不謹慎處理，整個外圍哨隊都會被驚動。',
    options: [
      {
        id: 'class_scout_disarm',
        type: 'class_auto',
        requiredClasses: ['rogue', 'ranger'],
        label: '無聲拆除並倒置警戒索',
        hint: '盜賊／遊俠專屬免擲骰：警戒度 -1、獲得補給並 +35 XP',
        success: {
          text: '你俐落剪斷張力索並將鐵鈴塞滿破布，順手把巡邏隊藏在牆洞裡的緊急藥水與金幣一併收走。',
          alertness: -1,
          gold: 30,
          consumable: 'potion_heal',
          xp: 35
        }
      },
      {
        id: 'dex_cut',
        type: 'check',
        ability: 'dex',
        dc: 12,
        label: '屏息剪斷絆線拆除警鐘',
        hint: '成功：地城警戒度 -1 並獲得 +35 XP；失敗：警鐘大響（警戒 +1）',
        success: {
          text: '你們穩穩托住鐵鈴、俐落切斷引線，不僅消除了這條防線，還從後方暗格找到 25 G。',
          alertness: -1,
          gold: 25,
          xp: 35
        },
        failure: {
          text: '繃緊的繩索猛然彈開，鐵鈴在走廊裡噹啷狂響！敵軍巡哨已察覺異動。',
          alertness: 1
        }
      },
      {
        id: 'int_inspect',
        type: 'check',
        ability: 'int',
        dc: 13,
        label: '分析配重機關並逆向卡死',
        hint: '成功：警戒度 -1、獲得魔法捲軸與 +35 XP；失敗：油瓶翻落（警戒 +1）',
        success: {
          text: '你一眼看出滑輪配重破綻，用木楔卡死轉軸，並從機關槽中取出敵方薩滿預留的《魔法飛彈》捲軸。',
          alertness: -1,
          consumable: 'scroll_magic_missile',
          xp: 35
        },
        failure: {
          text: '木楔受力崩飛，連帶扯動警鈴，整個地牢通道迴盪著刺耳鈴聲！',
          alertness: 1
        }
      }
    ]
  },
  {
    id: 'evt_ancient_stele',
    acts: [1, 2],
    icon: 'fa-monument',
    tag: '古代石碑',
    title: '刻滿密文的古王國石碑',
    description: '一座半塌的玄武岩石碑聳立於廳中，碑面銘刻著失落的古精靈奧術符文，微弱的銀光在刻痕裡流動。',
    options: [
      {
        id: 'class_arcane_absorb',
        type: 'class_auto',
        requiredClasses: ['wizard', 'sorcerer'],
        label: '直接共鳴並汲取奧術印記',
        hint: '法師／術士專屬免擲骰：獲得捲軸、全隊 +6 暫時 HP 與 +40 XP',
        success: {
          text: '你輕誦起手式，石碑銀光化為溫暖護盾籠罩全隊，碑座暗匣隨之滑開露出一卷法術捲軸！',
          tempHpParty: 6,
          consumable: 'scroll_burning_hands',
          xp: 40
        }
      },
      {
        id: 'int_decipher',
        type: 'check',
        ability: 'int',
        dc: 13,
        label: '解讀碑面奧術銘文',
        hint: '成功：開啟碑座密格獲得隨機魔法裝備與 +40 XP；失敗：奧術反噬受傷',
        success: {
          text: '你成功破譯了古王國的口令！石碑基座緩緩開啟，裡面靜靜躺著一件保存完好的魔法裝備。',
          randomLoot: true,
          xp: 40
        },
        failure: {
          text: '念錯了一個重音符節，碑面迸出電弧灼傷了你的雙手，銀光隨即熄滅。',
          damageActor: { count: 1, sides: 6 }
        }
      },
      {
        id: 'wis_meditate',
        type: 'check',
        ability: 'wis',
        dc: 12,
        label: '以直覺感應碑靈庇佑',
        hint: '成功：全隊恢復 8 HP、獲得 +30 XP；失敗：一無所獲',
        success: {
          text: '古老的守護靈回應了你的敬意，淡金色靈光撫平了眾人的疲憊與擦傷。',
          healParty: 8,
          xp: 30
        },
        failure: {
          text: '石碑沉寂無聲，靈光在微風中緩緩散去，並未留下任何回應。'
        }
      }
    ]
  },
  {
    id: 'evt_cursed_altar',
    acts: [1, 2],
    icon: 'fa-place-of-worship',
    tag: '神秘祭壇',
    title: '受詛咒的暗影祭壇',
    description: '黑石祭壇上纏繞著紫黑色怨霧，祭壇中央嵌著一枚閃耀金芒的聖徽與幾枚古幣，陰寒低語不斷誘惑靠近者。',
    options: [
      {
        id: 'class_divine_purify',
        type: 'class_auto',
        requiredClasses: ['cleric', 'paladin'],
        label: '舉起聖徽淨化暗影祭壇',
        hint: '牧師／聖武士專屬免擲骰：全隊回血 +10、警戒度 -1 並獲得 +40 XP',
        success: {
          text: '燦爛神聖之光瞬間驅散怨霧！淨化後的祭壇綻放祝福，治癒全隊傷勢並平息了地城裡的躁動陰氣。',
          healParty: 10,
          tempHpParty: 5,
          alertness: -1,
          gold: 35,
          xp: 40
        }
      },
      {
        id: 'wis_pray',
        type: 'check',
        ability: 'wis',
        dc: 13,
        label: '以堅定意志祈禱驅邪',
        hint: '成功：淨化祭壇獲得全隊回血、金幣與 +35 XP；失敗：遭暗影侵蝕受傷',
        success: {
          text: '你的誠心驅散了祭壇上的黑霧，留下溫暖的治癒微光與祭壇底下的奉獻金幣。',
          healParty: 8,
          gold: 40,
          xp: 35
        },
        failure: {
          text: '怨霧反撲鑽入心神，陰冷的暗蝕能量灼痛了你的胸口，也驚動了附近的守衛！',
          damageActor: { count: 1, sides: 8 },
          alertness: 1
        }
      },
      {
        id: 'cha_command',
        type: 'check',
        ability: 'cha',
        dc: 14,
        label: '以強大氣場威懾祭壇邪靈',
        hint: '成功：迫使邪靈交出魔法裝備與 +40 XP；失敗：全隊受輕微暗影反噬',
        success: {
          text: '邪靈在你的威壓下哀鳴退散，祭壇裂開並吐出一件珍藏的魔法器物！',
          randomLoot: true,
          xp: 40
        },
        failure: {
          text: '祭壇爆出一陣尖嘯衝擊波，刮傷了眾人並使石室陷入死寂。',
          damageParty: 4
        }
      }
    ]
  },
  {
    id: 'evt_lost_peddler',
    acts: [1, 2, 3],
    icon: 'fa-sack-dollar',
    tag: '神秘行腳商',
    title: '迷途的地下行腳商',
    description: '一名背著發光藥囊的地侏商販縮在柱後，看見你們才鬆了一口氣：「噓！幫我指條出口，我這兒有批便宜好貨！」',
    options: [
      {
        id: 'class_bard_deal',
        type: 'class_auto',
        requiredClasses: ['bard'],
        label: '三寸不爛之舌換取贈禮與情報',
        hint: '吟遊詩人專屬免擲骰：免費獲得高等治療藥水、50 G 與警戒度 -1',
        success: {
          text: '你幾句風趣的冒險歌謠逗得地侏眉開眼笑，他大方奉上壓箱底的藥水、謝禮金幣，還繪出巡邏盲點幫你們降低警戒！',
          gold: 50,
          consumable: 'potion_greater',
          alertness: -1,
          xp: 40
        }
      },
      {
        id: 'cha_haggle',
        type: 'check',
        ability: 'cha',
        dc: 12,
        label: '熱情交涉並索取情報酬謝',
        hint: '成功：獲得 45 G、治療藥水與 +35 XP；失敗：僅換得些許零錢',
        success: {
          text: '商販感激地記下你們指出的安全路線，塞給你們一袋金幣與一瓶治療藥水。',
          gold: 45,
          consumable: 'potion_heal',
          xp: 35
        },
        failure: {
          text: '地侏商人狐疑地抱緊貨袋，只丟下幾枚硬幣便匆匆鑽進暗道。',
          gold: 15
        }
      },
      {
        id: 'wis_appraise',
        type: 'check',
        ability: 'wis',
        dc: 13,
        label: '敏銳識破貨堆裡的無名古物',
        hint: '成功：低價收得 1 件隨機魔法裝備與 +35 XP；失敗：看走眼白花 15 G',
        success: {
          text: '你在雜物堆底認出一件蒙塵的真品魔法裝備，商販毫不知情地當作謝禮送給了你們！',
          randomLoot: true,
          xp: 35
        },
        failure: {
          text: '那枚看似鑲嵌寶石的徽章其實只是玻璃贗品，讓你白白吃了一點虧。',
          gold: -15
        }
      }
    ]
  },
  {
    id: 'evt_collapsed_armory',
    acts: [1],
    icon: 'fa-hammer',
    tag: '塌方遺跡',
    title: '坍塌的矮人武器庫',
    description: '橫樑斷裂堵住了半個石門，縫隙裡隱約可見矮人銘文的鋼盾與未受損的補給架。',
    options: [
      {
        id: 'class_might_lift',
        type: 'class_auto',
        requiredClasses: ['barbarian', 'fighter'],
        label: '雙肩扛起斷樑清出通道',
        hint: '野蠻人／戰士專屬免擲骰：無傷搬開巨石獲得隨機魔法裝備與 +35 XP',
        success: {
          text: '你低吼一聲穩穩撐開斷樑，隊友迅速鑽入搬出保存完好的魔法裝備與矮人金幣！',
          randomLoot: true,
          gold: 30,
          xp: 35
        }
      },
      {
        id: 'str_heave',
        type: 'check',
        ability: 'str',
        dc: 13,
        label: '合力搬開巨石奪取庫藏',
        hint: '成功：獲得魔法裝備與 +35 XP；失敗：碎石滑落砸傷並引發聲響（警戒 +1）',
        success: {
          text: '巨石轟然滾開，你們從塵封架上取出一件精良的魔法裝備！',
          randomLoot: true,
          xp: 35
        },
        failure: {
          text: '碎石突然塌落砸中肩頭，巨大的坍塌聲傳遍整個外圍走廊！',
          damageActor: { count: 1, sides: 6 },
          alertness: 1
        }
      },
      {
        id: 'int_leverage',
        type: 'check',
        ability: 'int',
        dc: 12,
        label: '利用長矛槓桿無聲撐開縫隙',
        hint: '成功：安靜取得 45 G 與治療藥水，+30 XP；失敗：槓桿滑脫無功而返',
        success: {
          text: '精準找到受力支點後，石縫被無聲撐寬，你們順利勾出了補給袋與金幣。',
          gold: 45,
          consumable: 'potion_heal',
          xp: 30
        },
        failure: {
          text: '木柄承重不足應聲折斷，為避免進一步坍塌，眾人只好作罷。'
        }
      }
    ]
  },
  {
    id: 'evt_patrol_campfire',
    acts: [1, 2],
    icon: 'fa-fire',
    tag: '敵蹤殘跡',
    title: '巡邏隊留下的餘燼營火',
    description: '石室中央還冒著青煙，顯然一隊敵軍剛離開不久。地面凌亂的腳印與遺留的乾糧包透露出他們的巡邏路線。',
    options: [
      {
        id: 'class_nature_erase',
        type: 'class_auto',
        requiredClasses: ['druid', 'ranger'],
        label: '抹除隊伍氣味與足跡並設下誤導',
        hint: '德魯伊／遊俠專屬免擲骰：警戒度 -1、獲得 35 G 與 +35 XP',
        success: {
          text: '你迅速抹平隊伍的腳印並把敵軍路標轉向死胡同，整座地城的搜索壓力頓時大減！',
          alertness: -1,
          gold: 35,
          xp: 35
        }
      },
      {
        id: 'wis_track',
        type: 'check',
        ability: 'wis',
        dc: 12,
        label: '判讀巡邏規律並抹除自身蹤跡',
        hint: '成功：地城警戒度 -1、下場戰鬥全隊先攻 +2，+35 XP；失敗：未發現線索',
        success: {
          text: '你讀懂了巡邏交班間隔，悄悄抹去行蹤並為隊伍規劃出最佳突擊路線。',
          alertness: -1,
          nextBattleBuff: { partyInitBonus: 2, label: '巡邏路線洞察（先攻 +2）' },
          xp: 35
        },
        failure: {
          text: '灰燼已被氣流吹散，難以辨識敵軍去向，只好謹慎離開。'
        }
      },
      {
        id: 'dex_pilfer',
        type: 'check',
        ability: 'dex',
        dc: 13,
        label: '翻找敵營行囊搜刮物資',
        hint: '成功：獲得治療藥水、40 G 與 +30 XP；失敗：踢翻鐵鍋驚動巡哨（警戒 +1）',
        success: {
          text: '你手腳俐落地翻出敵軍藏匿的軍餉與藥水，未留下一絲痕跡。',
          gold: 40,
          consumable: 'potion_heal',
          xp: 30
        },
        failure: {
          text: '黑暗中不慎踢翻空鐵鍋，清脆的滾動聲響徹長廊！',
          alertness: 1
        }
      }
    ]
  },

  // ---------- 第 2 幕：腐化地穴（7 張） ----------
  {
    id: 'evt_poison_corridor',
    acts: [1, 2],
    icon: 'fa-skull-crossbones',
    tag: '毒霧機關',
    title: '毒霧噴射廊道與秘櫃',
    description: '地穴牆壁上的石像鬼口中正間歇噴吐淡綠色腐毒煙霧，廊道盡頭的石櫃裡放著閃亮的晶瓶。',
    options: [
      {
        id: 'class_monk_druid_pass',
        type: 'class_auto',
        requiredClasses: ['monk', 'druid'],
        label: '閉氣疾行或淨化毒氣取寶',
        hint: '武僧／德魯伊專屬免擲骰：無傷獲得抗性藥水、45 G 與 +40 XP',
        success: {
          text: '你以超凡體魄與自然之息穿行毒霧，毫髮無傷地帶回整盒藥劑與古幣！',
          consumable: 'potion_resistance',
          gold: 45,
          xp: 40
        }
      },
      {
        id: 'con_endure',
        type: 'check',
        ability: 'con',
        dc: 13,
        label: '屏息硬撐衝入毒霧奪櫃',
        hint: '成功：獲得抗性藥水、40 G 與 +35 XP；失敗：吸入毒煙受 1d8 傷害',
        success: {
          text: '憑藉過人肺活量與體質，你頂著刺鼻毒煙一把抓出秘櫃裡的珍貴藥劑與金幣！',
          consumable: 'potion_resistance',
          gold: 40,
          xp: 35
        },
        failure: {
          text: '一陣劇咳讓你吸入濃毒，胸口灼痛不已，只抓到幾枚散落硬幣便連忙退回。',
          damageActor: { count: 1, sides: 8 },
          gold: 15
        }
      },
      {
        id: 'dex_jam',
        type: 'check',
        ability: 'dex',
        dc: 13,
        label: '踩踏安全石磚堵死毒氣閥門',
        hint: '成功：徹底關閉陷阱獲得高等治療藥水與 +35 XP；失敗：踩中壓力板受傷',
        success: {
          text: '你精準避開陷落磚塊，迅速將石楔打入氣閥，毒霧隨即散去，露出櫃內高等藥水！',
          consumable: 'potion_greater',
          xp: 35
        },
        failure: {
          text: '腳下磚塊微微下沉，側面噴口立刻吐出一團毒霧燙傷了你的手臂。',
          damageActor: { count: 1, sides: 6 }
        }
      }
    ]
  },
  {
    id: 'evt_blighted_vines',
    acts: [2],
    icon: 'fa-seedling',
    tag: '腐化植物',
    title: '腐化荊棘封鎖的密室',
    description: '粗壯的暗紫色腐化藤蔓封死了拱門，荊棘尖端滴落黑汁，門後隱約閃動著銀色靈光。',
    options: [
      {
        id: 'class_druid_ranger_soothe',
        type: 'class_auto',
        requiredClasses: ['druid', 'ranger'],
        label: '撫平腐化藤蔓並喚醒地脈生機',
        hint: '德魯伊／遊俠專屬免擲骰：藤蔓退開、全隊回血 +10、警戒 -1 並獲魔法裝備',
        success: {
          text: '腐化荊棘在你的自然低語下溫順退開，密室內清澈的靈泉治癒眾人並獻出一件被藤蔓守護的魔法裝備！',
          healParty: 10,
          alertness: -1,
          randomLoot: true,
          xp: 40
        }
      },
      {
        id: 'wis_soothe',
        type: 'check',
        ability: 'wis',
        dc: 13,
        label: '尋找藤蔓主根以自然之力安撫',
        hint: '成功：警戒度 -1、全隊回血 +8 與 +35 XP；失敗：藤蔓反抽造成傷害',
        success: {
          text: '你割斷寄生在主根上的腐化菌核，藤蔓緩緩鬆開，露出底下的治癒泉眼與 40 G。',
          healParty: 8,
          gold: 40,
          alertness: -1,
          xp: 35
        },
        failure: {
          text: '荊棘感應到陌生氣息猛然抽打過來，在護甲上留下數道帶毒刮痕！',
          damageActor: { count: 1, sides: 8 }
        }
      },
      {
        id: 'str_hack',
        type: 'check',
        ability: 'str',
        dc: 13,
        label: '強行揮刃斬斷腐化藤蔓',
        hint: '成功：奪取隨機魔法裝備與 +35 XP（警戒 +1）；失敗：遭荊棘反傷',
        success: {
          text: '刀光連閃，藤蔓轟然斷落！你搶出門後的魔法裝備，但斷裂聲也驚動了陰影裡的巡守。',
          randomLoot: true,
          alertness: 1,
          xp: 35
        },
        failure: {
          text: '藤蔓韌性驚人，反彈的倒刺劃傷了雙手，腐液滋滋作響。',
          damageActor: { count: 1, sides: 6 }
        }
      }
    ]
  },
  {
    id: 'evt_arcane_crystal',
    acts: [2, 3],
    icon: 'fa-gem',
    tag: '奧術異象',
    title: '幽光奧術水晶簇',
    description: '地穴裂縫中生長著一簇嗡嗡作響的藍紫奧術結晶，純粹的魔網能量不斷向外擴散，稍有不慎便會引發爆裂。',
    options: [
      {
        id: 'class_caster_channel',
        type: 'class_auto',
        requiredClasses: ['wizard', 'sorcerer', 'warlock'],
        label: '精準導引並吸收奧術結晶',
        hint: '法師／術士／邪術師專屬免擲骰：獲得 2 環捲軸、全隊 +8 暫時 HP 與 +40 XP',
        success: {
          text: '你熟稔地編織導流法陣，將躁動魔力化作護體靈盾與一枚凝結的《灼熱射線》法術捲軸！',
          tempHpParty: 8,
          consumable: 'scroll_scorching_ray',
          xp: 40
        }
      },
      {
        id: 'int_stabilize',
        type: 'check',
        ability: 'int',
        dc: 14,
        label: '解析晶體頻率並穩定萃取',
        hint: '成功：獲得《粉碎音波》捲軸、50 G 與 +40 XP；失敗：水晶爆裂傷及全隊',
        success: {
          text: '你依魔網共振頻率輕敲晶核，成功凝出法術捲軸並拾取高純度魔晶碎塊！',
          consumable: 'scroll_shatter',
          gold: 50,
          xp: 40
        },
        failure: {
          text: '晶體瞬間過載炸裂，奧術衝擊波將眾人震退數步！',
          damageParty: 5,
          alertness: 1
        }
      },
      {
        id: 'con_harvest',
        type: 'check',
        ability: 'con',
        dc: 13,
        label: '強忍奧術灼熱徒手摘取晶核',
        hint: '成功：獲得 65 G 與 +35 XP；失敗：受奧術反噬 1d8 傷害',
        success: {
          text: '雙掌雖微微發麻，你仍硬生生掰下一大塊價值連城的奧術原晶！',
          gold: 65,
          xp: 35
        },
        failure: {
          text: '灼人的魔力順著手臂竄入經脈，迫使你鬆手跌退。',
          damageActor: { count: 1, sides: 8 }
        }
      }
    ]
  },
  {
    id: 'evt_imprisoned_scout',
    acts: [1, 2],
    icon: 'fa-key',
    tag: '地牢囚室',
    title: '被囚禁的銀焰斥候',
    description: '生鏽鐵籠內關著一名負傷的冒險者公會斥候，他緊握著半張地城草圖，低聲懇求你們救他脫身。',
    options: [
      {
        id: 'class_paladin_ranger_rescue',
        type: 'class_auto',
        requiredClasses: ['paladin', 'ranger'],
        label: '迅速救治並取得完整敵情佈防',
        hint: '聖武士／遊俠專屬免擲骰：警戒度 -1、下場戰鬥全隊祝福 2 輪與 +40 XP',
        success: {
          text: '你立刻替他止血並護送其由密道撤離。斥候感激地交付全部巡邏密報與防身金幣，眾人士氣高昂！',
          alertness: -1,
          gold: 40,
          nextBattleBuff: { partyBlessRounds: 2, label: '銀焰斥候戰前祝禱（+1d4 攻/豁）' },
          xp: 40
        }
      },
      {
        id: 'dex_unlock_cage',
        type: 'check',
        ability: 'dex',
        dc: 13,
        label: '無聲撬開鐵籠鎖具救人',
        hint: '成功：斥候贈送高等藥水、警戒度 -1 與 +35 XP；失敗：弄斷鎖片驚動附近（警戒 +1）',
        success: {
          text: '鐵籠悄然打開，斥候留下備用的高等治療藥水與巡邏換班時間後，敏捷地溜出地牢。',
          consumable: 'potion_greater',
          alertness: -1,
          xp: 35
        },
        failure: {
          text: '鏽死的鎖栓發出刺耳摩擦聲，雖然最後撬開救出了斥候，但也引來了遠處守衛的注意。',
          alertness: 1,
          xp: 20
        }
      },
      {
        id: 'cha_intel',
        type: 'check',
        ability: 'cha',
        dc: 12,
        label: '安撫斥候並詳細問出暗道與財寶位置',
        hint: '成功：獲得 55 G、警戒度 -1 與 +35 XP；失敗：斥候神智恍惚未得線索',
        success: {
          text: '在你的鼓舞下，斥候冷靜說出獄卒私藏金幣的暗磚位置與巡哨盲區，隨後順利脫困。',
          gold: 55,
          alertness: -1,
          xp: 35
        },
        failure: {
          text: '斥候因失血過度語無倫次，你們只能匆忙替他打開籠門便各自撤離。'
        }
      }
    ]
  },
  {
    id: 'evt_whispering_ossuary',
    acts: [2],
    icon: 'fa-skull',
    tag: '亡靈遺骸',
    title: '亡靈低語骨匣',
    description: '陵墓牆壁鑲嵌著數百具骸骨，正中央的銀製骨匣微微顫動，傳出古代騎士不甘的嘆息聲。',
    options: [
      {
        id: 'class_cleric_warlock_pact',
        type: 'class_auto',
        requiredClasses: ['cleric', 'warlock'],
        label: '超度／締結冥界安魂契約',
        hint: '牧師／邪術師專屬免擲骰：獲得隨機魔法裝備、全隊恢復 1 顆生命骰與 +40 XP',
        success: {
          text: '古老亡魂在你的儀式下獲得安息，骨匣自動彈開獻出騎士生前佩帶的魔法遺物，並賜予眾人振奮生機！',
          randomLoot: true,
          restoreHitDieParty: true,
          xp: 40
        }
      },
      {
        id: 'wis_resist',
        type: 'check',
        ability: 'wis',
        dc: 14,
        label: '直面低語並安撫古代騎士靈魂',
        hint: '成功：獲得隨機魔法裝備與 +40 XP；失敗：遭死靈寒意侵蝕受傷',
        success: {
          text: '你傾聽並承接了騎士的遺願，骨匣在柔和白光中開啟，奉上一件精良的魔法裝備。',
          randomLoot: true,
          xp: 40
        },
        failure: {
          text: '怨念如冰針刺入識海，你忍不住踉蹌後退，體力受損。',
          damageActor: { count: 1, sides: 8 }
        }
      },
      {
        id: 'int_unseal',
        type: 'check',
        ability: 'int',
        dc: 13,
        label: '破解骨匣上的死靈封印符陣',
        hint: '成功：獲得 60 G 與 +35 XP；失敗：觸發死靈警報（警戒 +1）',
        success: {
          text: '你逆轉了死靈鎖陣的最後一道符文，平靜地取走匣中的殉葬金幣與寶石。',
          gold: 60,
          xp: 35
        },
        failure: {
          text: '符陣失衡發出尖銳鬼哭，整層腐化地穴的亡靈似乎都轉頭望向這裡！',
          alertness: 1,
          damageActor: 4
        }
      }
    ]
  },
  {
    id: 'evt_alchemist_bench',
    acts: [2, 3],
    icon: 'fa-flask-vial',
    tag: '鍊金工坊',
    title: '古代鍊金蒸餾台',
    description: '長桌上擺滿尚在微微沸騰的玻璃曲頸瓶與泛著紅光的藥液，牆邊手札記錄著不完整的煉藥公式。',
    options: [
      {
        id: 'class_mage_brew',
        type: 'class_auto',
        requiredClasses: ['wizard', 'sorcerer'],
        label: '依奧術比例完成精煉蒸餾',
        hint: '法師／術士專屬免擲骰：獲得高等治療藥水＋40 G 與 +40 XP',
        success: {
          text: '你精準調整了火候與催化劑，頃刻間凝煉出一瓶色澤澄澈的高等治療藥水並收走剩餘金粉！',
          consumable: 'potion_greater',
          gold: 40,
          xp: 40
        }
      },
      {
        id: 'int_distill',
        type: 'check',
        ability: 'int',
        dc: 13,
        label: '推演手札配方提煉藥水',
        hint: '成功：獲得高等治療藥水與 +35 XP；失敗：藥瓶爆裂濺傷',
        success: {
          text: '補齊缺失的兩滴龍血草汁後，藥液化為深紅寶石色——一瓶完美的高等治療藥水誕生！',
          consumable: 'potion_greater',
          xp: 35
        },
        failure: {
          text: '比例微偏導致燒瓶驟然炸開，滾燙藥汁燙傷了前臂。',
          damageActor: { count: 1, sides: 6 }
        }
      },
      {
        id: 'con_taste',
        type: 'check',
        ability: 'con',
        dc: 13,
        label: '憑強健體魄直接飲下未知強化藥劑',
        hint: '成功：全隊恢復 10 HP、獲得 +6 暫時 HP 與 +35 XP；失敗：腸胃劇痛受傷',
        success: {
          text: '辛辣暖流迅速流遍四肢百骸！確認安全後眾人分飲剩餘藥液，傷勢大癒且氣力倍增！',
          healParty: 10,
          tempHpParty: 6,
          xp: 35
        },
        failure: {
          text: '藥液早已變質發苦，劇烈反胃令你臉色發白、氣血受損。',
          damageActor: { count: 1, sides: 8 }
        }
      }
    ]
  },
  {
    id: 'evt_echoing_well',
    acts: [2],
    icon: 'fa-water',
    tag: '神秘水井',
    title: '幽暗回音古井',
    description: '深不見底的石井迴盪著整個地穴的微弱回聲，井水清冽異常，井底似乎沉著發光的硬幣。',
    options: [
      {
        id: 'class_bard_cleric_echo',
        type: 'class_auto',
        requiredClasses: ['bard', 'cleric'],
        label: '吟唱安寧聖調平息井底回響',
        hint: '吟遊詩人／牧師專屬免擲骰：警戒度 -1、全隊恢復 1 顆生命骰與 +35 XP',
        success: {
          text: '悠揚的旋律隨回聲傳遍石井，井水湧起治癒微霧讓眾人恢復元氣，更掩蓋了隊伍的腳步聲。',
          alertness: -1,
          restoreHitDieParty: true,
          healParty: 6,
          xp: 35
        }
      },
      {
        id: 'wis_listen',
        type: 'check',
        ability: 'wis',
        dc: 13,
        label: '貼近井口聆聽地城守衛動向',
        hint: '成功：掌握敵蹤使警戒度 -1、下場戰鬥全隊先攻 +3，+35 XP；失敗：分神驚動回聲（警戒 +1）',
        success: {
          text: '古井天然的聲學結構把敵軍換班口令傳得一清二楚，你們從容避開巡邏線！',
          alertness: -1,
          nextBattleBuff: { partyInitBonus: 3, label: '回音古井敵情掌握（先攻 +3）' },
          xp: 35
        },
        failure: {
          text: '護甲擦過井沿落下一顆碎石，咚的一聲被古井放大數倍迴盪整個地穴！',
          alertness: 1
        }
      },
      {
        id: 'cha_wish',
        type: 'check',
        ability: 'cha',
        dc: 13,
        label: '投入 20 G 虔誠向井靈許願',
        hint: '成功：獲得英雄氣概藥水與全隊 +8 暫時 HP，+35 XP；失敗：金幣沉底無回音',
        success: {
          text: '銀色水柱輕輕托起一瓶閃耀金光的《英雄氣概藥水》，並為全隊披上勇氣靈光！',
          gold: -20,
          consumable: 'potion_heroism',
          tempHpParty: 8,
          xp: 35
        },
        failure: {
          text: '金幣墜入深井泛起幾圈漣漪，井底只傳來一聲模糊的嘆息。',
          gold: -20
        }
      }
    ]
  },

  // ---------- 第 3 幕：龍炎祭壇與深層高階事件（6 張） ----------
  {
    id: 'evt_rusted_portcullis',
    acts: [1, 3],
    icon: 'fa-dungeon',
    tag: '機關閘門',
    title: '鏽蝕的雙重機關閘門',
    description: '一道沉重的精鋼柵門擋住了側翼寶庫，牆邊的齒輪絞盤卡死在半途，門後堆著閃爍金輝的戰利品箱。',
    options: [
      {
        id: 'class_martial_lift',
        type: 'class_auto',
        requiredClasses: ['fighter', 'barbarian'],
        label: '硬生生抬起精鋼閘門',
        hint: '戰士／野蠻人專屬免擲骰：直接搬起鐵門取得魔法裝備與 45 G',
        success: {
          text: '你雙手扣住門底青筋暴起，硬是將重達數百磅的鐵柵高舉過頭，隊友火速搬空後方寶庫！',
          randomLoot: true,
          gold: 45,
          xp: 40
        }
      },
      {
        id: 'str_crank',
        type: 'check',
        ability: 'str',
        dc: 14,
        label: '強行扳動卡死的絞盤',
        hint: '成功：獲得魔法裝備與 +40 XP（警戒 +1）；失敗：絞盤反彈拉傷並發出巨響',
        success: {
          text: '鐵鏈喀啦作響被硬扯起來，你們衝入寶庫取走一件珍稀裝備，但鐵鍊聲驚動了深處守軍。',
          randomLoot: true,
          alertness: 1,
          xp: 40
        },
        failure: {
          text: '絞盤鐵柄猛地彈回撞上胸口，沉悶撞擊聲傳遍了石室！',
          damageActor: { count: 1, sides: 8 },
          alertness: 1
        }
      },
      {
        id: 'dex_gears',
        type: 'check',
        ability: 'dex',
        dc: 14,
        label: '以匕首與燈油修復齒輪咬合',
        hint: '成功：靜音升起鐵門獲得 70 G 與治療藥水，+40 XP；失敗：齒輪徹底卡死',
        success: {
          text: '清出卡住的碎骨並滴入燈油後，精鋼閘門無聲滑升，裡頭的軍餉與藥水全數入手！',
          gold: 70,
          consumable: 'potion_greater',
          xp: 40
        },
        failure: {
          text: '生鏽棘輪應聲崩牙，閘門徹底鎖死，只能另尋他路。'
        }
      }
    ]
  },
  {
    id: 'evt_rune_alcove',
    acts: [2, 3],
    icon: 'fa-hat-wizard',
    tag: '符文密格',
    title: '符文封印的奧術暗格',
    description: '黑曜石牆面上浮現著三層交錯的紅金封印法陣，隱約能看見後方懸浮著一卷散發熾熱火光的羊皮卷軸。',
    options: [
      {
        id: 'class_warlock_wizard_unseal',
        type: 'class_auto',
        requiredClasses: ['warlock', 'wizard'],
        label: '直接改寫契約符文節點',
        hint: '邪術師／法師專屬免擲骰：無傷獲得《火球術》捲軸、50 G 與 +40 XP',
        success: {
          text: '你指尖輕點三個隱藏魔力節點，三層封印如蓮花般無聲綻開，《火球術》捲軸穩穩落入掌心！',
          consumable: 'scroll_fireball',
          gold: 50,
          xp: 40
        }
      },
      {
        id: 'int_dispel',
        type: 'check',
        ability: 'int',
        dc: 14,
        label: '逐層拆解高階防護法陣',
        hint: '成功：獲得《火球術》捲軸與 +40 XP；失敗：火系反制符文引爆受傷',
        success: {
          text: '你精準切斷供能紋路，封印化為金粉消散，成功取得高階《火球術》捲軸！',
          consumable: 'scroll_fireball',
          xp: 40
        },
        failure: {
          text: '最後一道警戒符文驟然閃紅爆裂，烈焰灼傷了你的雙臂並驚動附近魔衛！',
          damageActor: { count: 2, sides: 6 },
          alertness: 1
        }
      },
      {
        id: 'cha_override',
        type: 'check',
        ability: 'cha',
        dc: 14,
        label: '以純正魔力血脈強行接管封印',
        hint: '成功：獲得隨機魔法裝備與 +40 XP；失敗：封印排斥造成傷害',
        success: {
          text: '法陣誤認你為古代密塔之主，恭敬地奉出暗格中的魔法裝備！',
          randomLoot: true,
          xp: 40
        },
        failure: {
          text: '法陣斥力將你狠狠推開，虎口震裂。',
          damageActor: { count: 1, sides: 8 }
        }
      }
    ]
  },
  {
    id: 'evt_dragonscale_remains',
    acts: [3],
    icon: 'fa-dragon',
    tag: '龍炎遺跡',
    title: '熔岩裂隙旁的龍鱗遺骸',
    description: '灼熱岩漿裂縫旁散落著一具焦黑的古代龍裔戰士遺骨，他懷中仍緊抱著一件泛著微光的魔法器物與藥囊。',
    options: [
      {
        id: 'class_tough_retrieve',
        type: 'class_auto',
        requiredClasses: ['barbarian', 'monk'],
        label: '頂著熱浪疾步掠取龍裔遺寶',
        hint: '野蠻人／武僧專屬免擲骰：無傷獲得魔法裝備、超強治療藥水與 +40 XP',
        success: {
          text: '灼熱氣流在你身周彷彿無物，你縱身一躍帶回全套龍裔遺寶與一瓶超強治療藥水！',
          randomLoot: true,
          consumable: 'potion_superior',
          xp: 40
        }
      },
      {
        id: 'con_heat',
        type: 'check',
        ability: 'con',
        dc: 14,
        label: '硬抗熔岩熱浪上前取走裝備',
        hint: '成功：獲得隨機魔法裝備與 +40 XP；失敗：遭火舌灼傷 2d6',
        success: {
          text: '你咬牙忍受炙熱高溫，在岩漿再次噴湧前穩穩取回龍裔戰士的魔法裝備！',
          randomLoot: true,
          xp: 40
        },
        failure: {
          text: '一道火舌猛然竄起舔過鎧甲，灼傷劇痛逼使你立刻退回安全石面。',
          damageActor: { count: 2, sides: 6 }
        }
      },
      {
        id: 'dex_snatch',
        type: 'check',
        ability: 'dex',
        dc: 14,
        label: '算準岩漿脈動間隙飛身奪囊',
        hint: '成功：獲得《加速藥水》、60 G 與 +40 XP；失敗：滑步擦傷 1d8',
        success: {
          text: '踩著滾燙玄武岩借力一躍，你精準勾回龍裔藥囊與金幣袋，衣角連焦痕都沒留下！',
          consumable: 'potion_speed',
          gold: 60,
          xp: 40
        },
        failure: {
          text: '碎石一滑險些摔向裂隙，雖及時穩住身形，掌心仍被高溫石面燙傷。',
          damageActor: { count: 1, sides: 8 }
        }
      }
    ]
  },
  {
    id: 'evt_cultist_chamber',
    acts: [2, 3],
    icon: 'fa-mask',
    tag: '敵軍密室',
    title: '邪教徒的密謀文書室',
    description: '長桌上攤開著龍炎邪教的換防密令與暗語簿，門外偶爾有巡衛經過的腳步聲。',
    options: [
      {
        id: 'class_face_forge',
        type: 'class_auto',
        requiredClasses: ['bard', 'rogue'],
        label: '偽造調防密令支開巡邏衛隊',
        hint: '吟遊詩人／盜賊專屬免擲骰：警戒度 -2、獲得 65 G 與 +40 XP',
        success: {
          text: '你模仿教團長老的筆跡寫下假命令並蓋上蠟印，把整層樓的巡衛全都調往偏殿，還順手搜刮了密室金庫！',
          alertness: -2,
          gold: 65,
          xp: 40
        }
      },
      {
        id: 'cha_bluff',
        type: 'check',
        ability: 'cha',
        dc: 13,
        label: '隔門模仿邪教暗語糊弄巡衛',
        hint: '成功：警戒度 -1、獲得 55 G 與 +35 XP；失敗：口令露餡（警戒 +1）',
        success: {
          text: '門外巡衛聽見純正暗語後毫無懷疑地轉身離去，你們從容帶走桌上的軍餉與情報！',
          alertness: -1,
          gold: 55,
          xp: 35
        },
        failure: {
          text: '回應暗語慢了半拍，門外傳來低聲驚呼與急促吹響的警報骨哨！',
          alertness: 1
        }
      },
      {
        id: 'str_ransack',
        type: 'check',
        ability: 'str',
        dc: 13,
        label: '劈開上鎖密櫃直接掠奪（警戒 +1）',
        hint: '成功：獲得《閃電束》捲軸、50 G 與 +35 XP；失敗：弄出巨響空手撤離',
        success: {
          text: '你一擊劈碎密櫃拿走裡頭的法術捲軸與金幣，並在敵軍趕來前迅速撤出！',
          consumable: 'scroll_lightning_bolt',
          gold: 50,
          alertness: 1,
          xp: 35
        },
        failure: {
          text: '鐵木密櫃堅硬異常，反倒因敲擊聲引來巡衛腳步，眾人只得急忙撤離。',
          alertness: 1
        }
      }
    ]
  },
  {
    id: 'evt_war_god_statue',
    acts: [3],
    icon: 'fa-shield-halved',
    tag: '古神試煉',
    title: '古代戰神青銅雕像',
    description: '高聳的戰神雕像單膝跪於祭台，掌中托著一把沉重無比的符文巨錘，基座銘文寫道：「唯勇武與智信者可得祝福」。',
    options: [
      {
        id: 'class_champion_trial',
        type: 'class_auto',
        requiredClasses: ['fighter', 'paladin'],
        label: '行古戰士禮並舉起試煉戰錘',
        hint: '戰士／聖武士專屬免擲骰：全隊回血 +12、下場戰鬥全隊祝福 3 輪與 +40 XP',
        success: {
          text: '雕像雙眼燃起金焰，戰神意志降臨全隊——傷勢癒合，並賦予下一場戰鬥強大的戰神祝禱！',
          healParty: 12,
          tempHpParty: 8,
          nextBattleBuff: { partyBlessRounds: 3, label: '古代戰神祝禱（+1d4 攻/豁）' },
          xp: 40
        }
      },
      {
        id: 'str_lift_hammer',
        type: 'check',
        ability: 'str',
        dc: 14,
        label: '以純粹臂力高舉符文巨錘',
        hint: '成功：全隊 +10 暫時 HP、下場戰鬥全隊先攻 +2 與 +40 XP；失敗：肌肉拉傷',
        success: {
          text: '沉重巨錘被你穩穩高舉！金色戰紋流過全隊兵器，眾人渾身充滿戰意！',
          tempHpParty: 10,
          nextBattleBuff: { partyInitBonus: 2, label: '戰神武勇激勵（先攻 +2）' },
          xp: 40
        },
        failure: {
          text: '巨錘彷彿重若千鈞，強行發力讓你肩胛一陣劇痛。',
          damageActor: { count: 1, sides: 6 }
        }
      },
      {
        id: 'wis_insight',
        type: 'check',
        ability: 'wis',
        dc: 13,
        label: '向雕像默禱領悟兵法真諦',
        hint: '成功：全隊恢復 1 顆生命骰、恢復 8 HP 與 +35 XP；失敗：雕像毫無動靜',
        success: {
          text: '平靜的戰場明悟湧上心頭，全隊氣息為之一振，恢復了體力與生命骰！',
          restoreHitDieParty: true,
          healParty: 8,
          xp: 35
        },
        failure: {
          text: '戰神雕像沉默不語，似乎期待更直接的武勇證明。'
        }
      }
    ]
  },
  {
    id: 'evt_void_mirror',
    acts: [3],
    icon: 'fa-wand-magic-sparkles',
    tag: '秘儀異境',
    title: '虛空裂縫低語鏡',
    description: '一面鑲嵌秘銀框架的落地古鏡矗立於廳中，鏡面映出的並非你們自己，而是滿室閃耀的魔法武器與翻湧星塵。',
    options: [
      {
        id: 'class_arcane_will',
        type: 'class_auto',
        requiredClasses: ['sorcerer', 'warlock'],
        label: '以天生魔力／契約意志號令鏡靈',
        hint: '術士／邪術師專屬免擲骰：獲得隨機魔法裝備、英雄氣概藥水與 +40 XP',
        success: {
          text: '鏡面漣漪盪開，鏡靈俯首從虛空寶庫中捧出一件魔法裝備與珍稀藥水！',
          randomLoot: true,
          consumable: 'potion_heroism',
          xp: 40
        }
      },
      {
        id: 'cha_dominate',
        type: 'check',
        ability: 'cha',
        dc: 14,
        label: '以壓倒性意志壓制鏡中幻影',
        hint: '成功：從鏡中拉出隨機魔法裝備與 +40 XP；失敗：心靈受創 1d8',
        success: {
          text: '鏡中幻影在你的氣勢下崩解，你探手入鏡穩穩抓出一件真實的魔法裝備！',
          randomLoot: true,
          xp: 40
        },
        failure: {
          text: '鏡中倒影露出詭笑並伸手反拽，冰冷的精神痛楚讓你急忙抽身。',
          damageActor: { count: 1, sides: 8 }
        }
      },
      {
        id: 'int_analyze',
        type: 'check',
        ability: 'int',
        dc: 14,
        label: '解析鏡框空間魔紋並安全提取',
        hint: '成功：獲得《閃電束》捲軸、60 G 與 +40 XP；失敗：空間波動（警戒 +1）',
        success: {
          text: '你精準解開鏡框上的空間錨點，將裡頭的高階捲軸與古金幣安穩移入現實！',
          consumable: 'scroll_lightning_bolt',
          gold: 60,
          xp: 40
        },
        failure: {
          text: '魔紋錯位引發一陣刺耳的裂隙鳴響，古鏡隨即龜裂黯淡。',
          alertness: 1
        }
      }
    ]
  }
];

/* =====================================================================
   二、6 張戰前 DM 偵察／突襲遭遇卡（直接連動 14×12 六角格戰鬥開局！）
   battleEffect 支援欄位：
   - enemySurprised: true（戰鬥第 1 輪所有敵軍陷入「驚訝」跳過行動）
   - partyInitBonus: number（我方全體開局先攻檢定加值）
   - enemyFrightenedCount: number（距離最近的 N 名敵軍開局陷入恐懼 1 輪）
   - enemyAcPenalty: number（敵軍首輪 AC 減值，如 -2）
   - partyBlessRounds: number（我方全體開局獲得祝福 +1d4 攻/豁）
   - partyTempHp: number（我方全體開局獲得暫時 HP）
   ===================================================================== */
export const PRE_COMBAT_ENCOUNTERS = [
  {
    id: 'pre_ambush_doorway',
    acts: [1, 2, 3],
    icon: 'fa-user-ninja',
    tag: '戰前偵察 · 突襲契機',
    title: '半掩石門後的敵軍巡哨',
    description: '透過微開的石門縫隙，你們看見室內敵軍正背對門口整頓兵器，尚未察覺異狀。現在正是決定開場戰術的絕佳時機！',
    options: [
      {
        id: 'pre_class_rogue_ranger',
        type: 'class_auto',
        requiredClasses: ['rogue', 'ranger'],
        label: '手勢引導完美無聲包抄',
        hint: '盜賊／遊俠專屬免擲骰：全體敵軍首輪【驚訝】失能、警戒 -1 並獲 +30 XP',
        success: {
          text: '你打出手勢帶領隊友沿柱影摸入，無聲壓制敵哨（警戒 -1），敵軍首輪全面陷入驚訝！',
          alertness: -1,
          xp: 30,
          battleEffect: {
            label: '完美潛行突襲（敵軍首輪驚訝失能）',
            enemySurprised: true
          }
        }
      },
      {
        id: 'pre_dex_stealth',
        type: 'check',
        ability: 'dex',
        dc: 13,
        label: '敏捷潛行突襲（奪取先機）',
        hint: '成功：敵軍第 1 輪【驚訝】失能、警戒 -1 與 +30 XP；失敗：驚動敵軍正常開戰',
        success: {
          text: '全隊放輕腳步悄然逼近，搶先壓制敵哨未走漏風聲（警戒 -1、敵軍第 1 輪全體驚訝）！',
          alertness: -1,
          xp: 30,
          battleEffect: {
            label: '潛行突襲成功（敵軍首輪驚訝失能）',
            enemySurprised: true
          }
        },
        failure: {
          text: '門軸發出一聲輕微吱呀，室內敵軍猛然轉身拔刃，雙方隨即正面交鋒！'
        }
      },
      {
        id: 'pre_str_kick',
        type: 'check',
        ability: 'str',
        dc: 14,
        label: '力量暴力破門威嚇（警戒 +1）',
        hint: '成功：最近 2 名敵軍開局【恐懼】1 輪並 +30 XP（警戒 +1）；失敗：警戒 +1 正常開戰',
        success: {
          text: '石門轟然炸開，震耳戰吼令最前排的 2 名敵軍魂飛魄散、開局陷入恐懼！',
          alertness: 1,
          xp: 30,
          battleEffect: {
            label: '暴力破門威嚇（前排 2 名敵軍開局恐懼）',
            enemyFrightenedCount: 2
          }
        },
        failure: {
          text: '你一腳踹開木門，聲勢雖大卻未能嚇倒對方，反倒讓地城警戒度上升！',
          alertness: 1
        }
      }
    ]
  },
  {
    id: 'pre_arcane_ward',
    acts: [1, 2, 3],
    icon: 'fa-wand-sparkles',
    tag: '戰前偵察 · 結界破綻',
    title: '敵軍佈下的防禦符文陣',
    description: '門檻內側刻著一圈微弱發光的防禦結界，室內敵軍正仰賴其護持陣地。若能搶先干擾符文或洞察死角，將大占上風。',
    options: [
      {
        id: 'pre_class_mage_break',
        type: 'class_auto',
        requiredClasses: ['wizard', 'sorcerer'],
        label: '反相魔紋瞬解敵軍護盾結界',
        hint: '法師／術士專屬免擲骰：全體敵軍首輪 AC -2、+30 XP',
        success: {
          text: '你彈指逆轉結界核心，護體魔光瞬間反噬瓦解，敵軍防線大開（首輪 AC -2）！',
          xp: 30,
          battleEffect: {
            label: '奧術破陣（敵軍首輪 AC -2）',
            enemyAcPenalty: 2
          }
        }
      },
      {
        id: 'pre_int_break_ward',
        type: 'check',
        ability: 'int',
        dc: 13,
        label: '智力破解敵軍防禦結界',
        hint: '成功：全體敵軍首輪 AC -2、警戒 -1 並額外 +30 XP；失敗：結界照常運轉正常開戰',
        success: {
          text: '你精準切斷符文與警戒迴路（警戒 -1），爆散的魔力火花擾亂了敵軍護甲（首輪全體 AC -2）！',
          alertness: -1,
          xp: 30,
          battleEffect: {
            label: '結界破解（敵軍首輪 AC -2）',
            enemyAcPenalty: 2
          }
        },
        failure: {
          text: '符文結構比預想更複雜，反擊火花逼退了你們，敵軍立刻進入戰備！'
        }
      },
      {
        id: 'pre_wis_bless',
        type: 'check',
        ability: 'wis',
        dc: 13,
        label: '感知勘察陣型並先行祝禱',
        hint: '成功：我方全體開局獲得【祝福（+1d4 攻/豁，2 輪）】與 +30 XP；失敗：正常開戰',
        success: {
          text: '你迅速標記出敵軍射擊盲點並低聲祝禱，全隊士氣與命中大增（開局祝福 2 輪）！',
          xp: 30,
          battleEffect: {
            label: '戰前祝禱（我方全體開局祝福 +1d4）',
            partyBlessRounds: 2
          }
        },
        failure: {
          text: '敵軍哨兵忽然望向門口，祝禱被迫中斷，只能立刻迎戰！'
        }
      }
    ]
  },
  {
    id: 'pre_feint_taunt',
    acts: [1, 2, 3],
    icon: 'fa-bullhorn',
    tag: '戰前偵察 · 心理奇襲',
    title: '混亂爭執中的敵軍守衛',
    description: '牆後敵軍似乎正因戰利品分配而起內訌，陣型鬆散。你們可以趁機製造聲東擊西的假象或猛然強攻。',
    options: [
      {
        id: 'pre_cha_feint',
        type: 'check',
        ability: 'cha',
        dc: 13,
        label: '魅力佯聲挑釁擾亂敵陣',
        hint: '成功：我方全體先攻 +5、前排 1 名敵軍開局恐懼，+30 XP；失敗：正常開戰',
        success: {
          text: '你模仿敵軍頭領的怒吼製造混亂，趁對方互相推擠之際全隊搶先殺入（我方先攻 +5、前排敵軍恐懼）！',
          xp: 30,
          battleEffect: {
            label: '佯聲擾陣（我方全體先攻 +5 · 敵方前排恐懼）',
            partyInitBonus: 5,
            enemyFrightenedCount: 1
          }
        },
        failure: {
          text: '對方立刻識破你的假口音，隨即停止爭執掉頭舉起武器迎戰！'
        }
      },
      {
        id: 'pre_dex_flank',
        type: 'check',
        ability: 'dex',
        dc: 13,
        label: '趁敵內訌潛步搶佔先機',
        hint: '成功：我方全體先攻 +5、警戒 -1 與 +30 XP；失敗：正常開戰',
        success: {
          text: '全隊如幽靈般佔據有利射界並切斷外圍聯絡（警戒 -1、全隊先攻 +5）！',
          alertness: -1,
          xp: 30,
          battleEffect: {
            label: '搶佔先機（我方全體先攻 +5）',
            partyInitBonus: 5
          }
        },
        failure: {
          text: '鎧甲碰撞聲打破了靜謐，雙方迅速進入戰鬥位置！'
        }
      }
    ]
  },
  {
    id: 'pre_toxic_smoke_breach',
    acts: [2, 3],
    icon: 'fa-smog',
    tag: '戰前偵察 · 瘴氣突入',
    title: '煙霧瀰漫的敵軍據點',
    description: '門後燃燒著刺鼻的硫磺火盆與腐毒薰香，敵軍正倚仗煙霧掩護守株待兔。',
    options: [
      {
        id: 'pre_class_divine_ward',
        type: 'class_auto',
        requiredClasses: ['cleric', 'paladin'],
        label: '施展聖潔庇護驅散瘴氣突入',
        hint: '牧師／聖武士專屬免擲骰：全隊開局 +6 暫時 HP 與祝福 2 輪，+30 XP',
        success: {
          text: '柔和聖光如晨風吹散惡臭濃煙，全隊披上神聖護盾氣勢如虹地踏入戰場！',
          xp: 30,
          battleEffect: {
            label: '聖潔突入（全隊 +6 暫時 HP · 祝福 2 輪）',
            partyTempHp: 6,
            partyBlessRounds: 2
          }
        }
      },
      {
        id: 'pre_con_charge',
        type: 'check',
        ability: 'con',
        dc: 13,
        label: '體質硬扛毒煙逆風強襲',
        hint: '成功：全隊開局獲得 +6 暫時 HP 與我方先攻 +3，+30 XP；失敗：領隊嗆傷 1d4 HP 後開戰',
        success: {
          text: '你們屏息衝破煙幕，強悍的氣勢讓全隊腎上腺素飆升（開局 +6 暫時 HP、先攻 +3）！',
          xp: 30,
          battleEffect: {
            label: '逆風強襲（全隊 +6 暫時 HP · 先攻 +3）',
            partyTempHp: 6,
            partyInitBonus: 3
          }
        },
        failure: {
          text: '濃煙刺得眼淚直流，領隊不慎嗆傷，隨即與室內敵軍短兵相接！',
          damageActor: { count: 1, sides: 4 }
        }
      },
      {
        id: 'pre_int_douse',
        type: 'check',
        ability: 'int',
        dc: 13,
        label: '利用氣流反灌吹散火盆煙霧',
        hint: '成功：敵軍陷入嗆咳（首輪 AC -2）並 +30 XP；失敗：正常開戰',
        success: {
          text: '你精準利用側風口將濃煙倒灌回敵軍陣地，敵軍陣腳大亂（首輪 AC -2）！',
          xp: 30,
          battleEffect: {
            label: '煙霧倒灌（敵軍首輪 AC -2）',
            enemyAcPenalty: 2
          }
        },
        failure: {
          text: '氣流不如預期，煙霧仍舊籠罩大廳，雙方直接展開交戰。'
        }
      }
    ]
  },
  {
    id: 'pre_elite_vanguard',
    acts: [1, 2, 3],
    icon: 'fa-crown',
    tag: '戰前偵察 · 強敵前哨',
    title: '重裝精銳的嚴密防線',
    description: '門內敵軍訓練有素、陣列井然，顯然是此地城的精銳部隊。在推門硬闖前，先尋求戰術破口將大大提高勝算。',
    options: [
      {
        id: 'pre_wis_weakspot',
        type: 'check',
        ability: 'wis',
        dc: 14,
        label: '感知洞察敵陣側翼破綻',
        hint: '成功：我方全體開局祝福 2 輪且先攻 +3，+35 XP；失敗：正常開戰',
        success: {
          text: '你精準看穿重裝精銳的輪防縫隙，全隊以絕佳默契搶先突入（開局祝福 2 輪、先攻 +3）！',
          xp: 35,
          battleEffect: {
            label: '陣型破綻洞察（全隊先攻 +3 · 祝福 2 輪）',
            partyInitBonus: 3,
            partyBlessRounds: 2
          }
        },
        failure: {
          text: '對方陣線滴水不漏，察覺視線後立刻舉盾迎敵！'
        }
      },
      {
        id: 'pre_str_intimidate_elite',
        type: 'check',
        ability: 'str',
        dc: 14,
        label: '力量破門震懾重裝前鋒（警戒 +1）',
        hint: '成功：最近 2 名敵軍開局【恐懼】1 輪且敵軍首輪 AC -2，+35 XP；失敗：警戒 +1 開戰',
        success: {
          text: '雷霆般的破門衝擊震碎了對方盾牆架勢，前排精銳一時膽寒！',
          alertness: 1,
          xp: 35,
          battleEffect: {
            label: '雷霆破陣（前排 2 敵恐懼 · 首輪 AC -2）',
            enemyFrightenedCount: 2,
            enemyAcPenalty: 2
          }
        },
        failure: {
          text: '重裝盾牌穩穩接下了破門衝擊，巨響反而招致地城戒備提升！',
          alertness: 1
        }
      },
      {
        id: 'pre_dex_silent_drop',
        type: 'check',
        ability: 'dex',
        dc: 14,
        label: '敏捷高處潛行發動奇襲',
        hint: '成功：敵軍首輪【驚訝】失能、警戒 -1 與 +35 XP；失敗：正常開戰',
        success: {
          text: '你們沿著石樑無聲滑降並切斷哨音（警戒 -1），從死角瞬間切入敵陣核心——敵軍首輪全體驚訝！',
          alertness: -1,
          xp: 35,
          battleEffect: {
            label: '死角奇襲（敵軍首輪驚訝失能）',
            enemySurprised: true
          }
        },
        failure: {
          text: '落石滾下柱腳，精銳敵軍立刻拉響戒備迎戰！'
        }
      }
    ]
  },
  {
    id: 'pre_shadow_ritual',
    acts: [2, 3],
    icon: 'fa-fire-flame-curved',
    tag: '戰前偵察 · 打斷儀式',
    title: '正在念誦增幅咒文的敵軍',
    description: '石室中央的敵軍正圍著祭火念誦戰歌，若能趁他們專注未畢之際搶先打斷，必能大幅削弱其防備。',
    options: [
      {
        id: 'pre_int_counter_ritual',
        type: 'check',
        ability: 'int',
        dc: 13,
        label: '智力干擾儀式魔網節點',
        hint: '成功：敵軍首輪 AC -2、前排 1 敵恐懼、警戒 -1 與 +30 XP；失敗：正常開戰',
        success: {
          text: '你拋出干擾符石靜音打斷戰歌共鳴（警戒 -1），祭火反撲灼得敵軍陣腳大亂！',
          alertness: -1,
          xp: 30,
          battleEffect: {
            label: '打斷戰歌儀式（敵軍首輪 AC -2 · 前排恐懼）',
            enemyAcPenalty: 2,
            enemyFrightenedCount: 1
          }
        },
        failure: {
          text: '敵軍施法者搶先完成收尾，冷笑著轉身迎擊你們！'
        }
      },
      {
        id: 'pre_cha_rally',
        type: 'check',
        ability: 'cha',
        dc: 13,
        label: '魅力高呼戰前誓詞激勵全隊',
        hint: '成功：我方全體開局獲得 +8 暫時 HP 與祝福 2 輪，+30 XP；失敗：正常開戰',
        success: {
          text: '慷慨激昂的戰吼壓過了敵方吟唱，隊伍士氣直衝雲霄（開局 +8 暫時 HP、祝福 2 輪）！',
          xp: 30,
          battleEffect: {
            label: '戰前誓詞激勵（全隊 +8 暫時 HP · 祝福 2 輪）',
            partyTempHp: 8,
            partyBlessRounds: 2
          }
        },
        failure: {
          text: '敵軍被你們的戰吼驚覺，迅速中斷儀式擺開戰鬥陣勢！'
        }
      }
    ]
  }
];

export function pickDungeonEvent(act, usedIds = []) {
  const used = new Set(usedIds);
  let pool = DUNGEON_EVENTS.filter(evt => evt.acts.includes(act) && !used.has(evt.id));
  if (!pool.length) {
    pool = DUNGEON_EVENTS.filter(evt => !used.has(evt.id));
  }
  if (!pool.length) {
    pool = DUNGEON_EVENTS;
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

export function getDungeonEventById(id) {
  return DUNGEON_EVENTS.find(evt => evt.id === id) || null;
}

export function pickPreCombatEncounter(act, roomType = 'combat', usedIds = []) {
  const used = new Set(usedIds);
  if (roomType === 'elite' && !used.has('pre_elite_vanguard')) {
    const eliteCard = PRE_COMBAT_ENCOUNTERS.find(e => e.id === 'pre_elite_vanguard');
    if (eliteCard) return eliteCard;
  }
  let pool = PRE_COMBAT_ENCOUNTERS.filter(evt => evt.acts.includes(act) && !used.has(evt.id));
  if (!pool.length) {
    pool = PRE_COMBAT_ENCOUNTERS.filter(evt => evt.acts.includes(act));
  }
  if (!pool.length) {
    pool = PRE_COMBAT_ENCOUNTERS;
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

export function getPreCombatEncounterById(id) {
  return PRE_COMBAT_ENCOUNTERS.find(evt => evt.id === id) || null;
}
