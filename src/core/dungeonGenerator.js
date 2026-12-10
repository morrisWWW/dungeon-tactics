/**
 * 羊皮紙微型地城平面圖生成器（重製版）
 * - 每幕預先決定本幕 Boss，並讓每一幕大關卡名稱、副標、Boss 房間名與地城線索皆對應此 Boss。
 * - Boss 位置不再固定於最右側盡頭，改為於多樣非線性平面圖中隨機出現在「遠離入口且不相鄰」之任意方位。
 * - 其他房間依與 Boss 的相對方位（八方位羅盤）與步數距離生成專屬暗示線索。
 */
import { ACT_ENCOUNTER_THEMES } from '../data/enemies.js';

export const ACT_DUNGEON_THEMES = Object.freeze({
  1: {
    title: '暗影地牢外圍',
    subtitle: '潮濕的石磚甬道與哥布林前哨據點',
    entranceName: '苔蘚石階入口',
    entranceDesc: '火把在陰冷的石階口搖曳，通往外圍地牢的厚重鐵門已然半開。',
    bossName: '督軍王座大廳',
    bossDesc: '青銅雙門後傳來沉重戰鼓與獰笑，區域首領正盤踞於此。',
    safeNames: ['廢棄守衛室', '暗道營火點', '封門儲物間'],
    safeDesc: '厚實的石門可從內側落栓，角落還留著冒險者前輩遺下的補給箱與暗火盆。',
    combatNames: ['地精哨衛室', '斷柱巡邏廳', '蛛網伏擊窟', '血斧兵營', '豺狼人掠奪廊', '活化衛兵石廳', '懸崖女妖巢道', '暗影邪教祈禱室'],
    eliteNames: ['重裝督戰營', '幽暗獵殺廳', '食人魔破牆廳', '酸蟲坑道窟', '血獵長戟室'],
    eventNames: ['上鎖的藏寶窖', '古碑石室', '機關長廊', '受詛咒的小祭壇', '坍塌的兵器庫', '廢棄工匠鍛房']
  },
  2: {
    title: '腐化地穴',
    subtitle: '瀰漫亡靈低語與奧術異變的古代陵墓',
    entranceName: '陵墓封石入口',
    entranceDesc: '刻滿褪色聖徽的石門滑開，地穴深處湧出帶著骨灰與濕氣的寒風。',
    bossName: '亡靈聖壇主殿',
    bossDesc: '幽綠鬼火在祭壇兩側跳動，腐化地穴的統治者正在深處凝視著闖入者。',
    safeNames: ['淨化祈禱室', '地下藏書暗室', '封印聖泉間'],
    safeDesc: '殘存的結界微光隔絕了地穴腐氣，適合鎖門紮營包紮傷勢與整備法術。',
    combatNames: ['白骨墓室', '食屍鬼長廳', '石像鬼迴廊', '腐蝕坑道', '靈界蛛網密道', '地獄犬炎獄哨室', '秘庫鐵甲衛廳'],
    eliteNames: ['詛咒石棺殿', '暗影獵場', '移位獸幻影廳', '黑酸鍊金實驗室', '骸骨秘法祭壇'],
    eventNames: ['低語骨匣廳', '鍊金蒸餾室', '奧術水晶窟', '藤蔓封鎖密室', '幽暗回音井', '破損魔像工坊']
  },
  3: {
    title: '龍炎祭壇',
    subtitle: '灼熱熔岩與深淵魔力交織的終焉核心',
    entranceName: '黑曜石玄關',
    entranceDesc: '腳下裂隙滲出暗紅火光，空氣中充滿硫磺與高階奧術的震顫。',
    bossName: '終焉龍炎王座',
    bossDesc: '最終試煉就在門後，擊敗盤踞於此的強敵即可征服整座暗影地牢。',
    safeNames: ['秘銀庇護所', '星界避難間', '結界觀星室'],
    safeDesc: '古代法師留下的隔熱結界仍在運作，讓小隊得以在探索途中喘息整頓。',
    combatNames: ['熔火前哨廳', '邪魔審判庭', '幽靈索命廊', '黑曜石衛廳', '血鬥競技回廊', '磐石元素殿', '深淵毒霧通道'],
    eliteNames: ['煉獄護衛殿', '紅龍幼裔巢穴', '弗洛魔深淵祭場', '角鬥冠軍死鬥廳', '熔岩雙煞裂谷'],
    eventNames: ['龍鱗遺骸窟', '戰神試煉殿', '符文封印暗格', '虛空低語鏡廳', '秘儀儲藏室', '泰坦遺碑大廳']
  }
});

/**
 * 每一幕各 Boss 專屬大關卡名稱、地城風格副標、Boss 房間名與遠／中／近三段線索模板
 * 鍵值對應 ACT_ENCOUNTER_THEMES[act].boss[*].theme
 */
export const BOSS_ACT_PROFILES = Object.freeze({
  /* -------------------- 第 1 幕 Boss -------------------- */
  '格魯克哥布林督軍本營': {
    bossId: 'goblin_boss',
    bossLabel: '格魯克哥布林督軍',
    actTitle: '格魯克督軍的血刃巢穴',
    actSubtitle: '戰鼓轟鳴、伏擊哨網密布的哥布林部落要塞',
    bossRoomName: '格魯克督軍王座廳',
    bossRoomDesc: '獸皮戰旗高懸於石柱間，格魯克督軍正率領親衛揮舞彎刀迎戰闖入者！',
    clues: {
      far: '隱約聽見沉悶的哥布林戰鼓聲從【{dir}】深處傳來。',
      mid: '地上散落著粗製箭羽與焦黑火把灰燼，凌亂足跡皆朝【{dir}】集中。',
      near: '震耳的戰鼓與獰笑聲就在【{dir}】相鄰的石門之後——督軍本營近在咫尺！'
    }
  },
  '大地精軍團隊長要塞': {
    bossId: 'hobgoblin_captain',
    bossLabel: '大地精軍團隊長',
    actTitle: '鐵壁軍團的地下前哨',
    actSubtitle: '紀律森嚴、步盾與長弓協同佈防的大地精軍營',
    bossRoomName: '軍團隊長指揮廳',
    bossRoomDesc: '鐵甲碰撞聲整齊劃一，大地精隊長手持巨劍坐鎮要塞核心！',
    clues: {
      far: '規律的金屬軍靴踏步聲與號角回音，遙遙來自【{dir}】。',
      mid: '石壁上釘著紅黑軍團旗幟，巡邏班表的箭頭明確指向【{dir}】。',
      near: '低沉的軍令喝斥就在【{dir}】一牆之隔——軍團指揮廳就在旁邊！'
    }
  },
  '血刃強盜首領伏擊陣': {
    bossId: 'bandit_captain',
    bossLabel: '血刃強盜首領',
    actTitle: '血刃盜賊團的暗影密道',
    actSubtitle: '暗號遍布、埋伏與贓物庫交錯的地下盜匪巢窟',
    bossRoomName: '血刃首領藏金廳',
    bossRoomDesc: '滿地劫掠來的金箱與利刃寒光映入眼簾，血刃強盜首領已拔出雙刀！',
    clues: {
      far: '牆角刻有盜賊團暗記，細微的酒杯碰撞與談笑聲似乎來自【{dir}】。',
      mid: '拖拽重箱留下的輪痕與血紅布條一路延伸向【{dir}】。',
      near: '刀刃出鞘的輕響與低語就在【{dir}】相鄰門後——首領藏身處就在眼前！'
    }
  },
  '野性梟熊領地巢穴': {
    bossId: 'owlbear',
    bossLabel: '野性梟熊',
    actTitle: '狂嘯梟熊的斷骨岩窟',
    actSubtitle: '遍布巨大爪痕與獸骨殘骸的原始掠食者領地',
    bossRoomName: '梟熊血爪巢穴',
    bossRoomDesc: '刺耳的梟鳴與熊吼同時炸響，龐大的野性梟熊自骨堆中猛然撲出！',
    clues: {
      far: '地牢深處迴盪著奇異的尖嘯與低吼，聲源位於【{dir}】。',
      mid: '石柱上留著深可見骨的三道巨爪裂痕，斑駁羽毛指向【{dir}】。',
      near: '濃烈的野獸腥氣與沉重喘息正從【{dir}】相鄰石室湧來——巨獸就在隔壁！'
    }
  },
  '牛頭人迷宮霸主殿': {
    bossId: 'minotaur',
    bossLabel: '迷宮牛頭人',
    actTitle: '牛頭人霸主的血戰迷宮',
    actSubtitle: '石牆刻滿巨斧劈痕與公牛圖騰的地下迷城',
    bossRoomName: '迷宮牛頭人巨斧殿',
    bossRoomDesc: '沉重蹄聲撼動石磚，身形魁梧的牛頭人舉起雙手巨斧發出震天怒嚎！',
    clues: {
      far: '迷宮深處傳來悶雷般的低沉牛吼，回音明顯來自【{dir}】。',
      mid: '石壁上佈滿巨斧削出的深槽與焦黑火把，混亂蹄印指向【{dir}】。',
      near: '粗重鼻息與鐵蹄刨地的摩擦聲就在【{dir}】門後——迷宮霸主正等待決戰！'
    }
  },
  '血月狼人狩獵首領': {
    bossId: 'werewolf',
    bossLabel: '血月狼人首領',
    actTitle: '血月狼群的暗林石窖',
    actSubtitle: '迴盪著淒厲狼嚎與殘破銀器碎屑的荒廢古窖',
    bossRoomName: '血月狼王祭壇廳',
    bossRoomDesc: '數雙幽黃獸瞳在暗影亮起，高大的血月狼人首領亮出利爪率領狼群撲殺而來！',
    clues: {
      far: '陣陣令人寒毛直豎的狼嚎聲沿著通風井從【{dir}】傳來。',
      mid: '散落的殘破皮甲與深長爪痕一路引向【{dir}】，地上還留著銀箭殘片。',
      near: '低沉的喉嚨咆哮與群狼踱步聲就在【{dir}】相鄰門後——狼王就在裡面！'
    }
  },

  /* -------------------- 第 2 幕 Boss -------------------- */
  '女妖哭嚎亡靈聖壇': {
    bossId: 'banshee',
    bossLabel: '哀嚎女妖',
    actTitle: '哀嚎女妖的幽冥古墓',
    actSubtitle: '迴盪著淒厲泣聲與刺骨陰風的古代亡靈陵寢',
    bossRoomName: '女妖哭嚎聖壇',
    bossRoomDesc: '蒼白幽影浮現於祭壇上空，哀嚎女妖發出撕裂心神的怨靈悲鳴！',
    clues: {
      far: '斷續的女性低泣順著石縫飄來，寒意明顯源自【{dir}】。',
      mid: '沿途燭火無風自滅，白霜沿著石磚朝【{dir}】蔓延。',
      near: '令人毛骨悚然的怨靈低語就在【{dir}】門後迴盪——聖壇近在咫尺！'
    }
  },
  '吸血鬼衍體血宴廳': {
    bossId: 'vampire_spawn',
    bossLabel: '吸血鬼衍體',
    actTitle: '血裔衍體的永夜地宮',
    actSubtitle: '瀰漫鐵鏽血氣與蝙蝠振翅聲的暗夜狩獵廳堂',
    bossRoomName: '暗夜血宴主殿',
    bossRoomDesc: '緋紅帷幕與空置石棺環繞大殿，雙眼猩紅的吸血鬼衍體悄然現身！',
    clues: {
      far: '成群蝙蝠驚慌飛掠石頂，牠們皆從【{dir}】方向湧出。',
      mid: '石磚縫隙殘留著尚未乾涸的暗紅滴痕，一路延伸往【{dir}】。',
      near: '濃重血腥味與冰冷笑聲自【{dir}】相鄰門縫滲出——血宴廳就在隔壁！'
    }
  },
  '眼魔殭屍腐化核心': {
    bossId: 'beholder_zombie',
    bossLabel: '眼魔殭屍',
    actTitle: '腐化眼魔的異變地穴',
    actSubtitle: '石壁佈滿解離焦痕與腐敗氣息的詭異地下坑道',
    bossRoomName: '腐化魔眼核心室',
    bossRoomDesc: '數根扭曲眼柄在半空劇烈抽動，龐大的眼魔殭屍轉過死寂主眼鎖定小隊！',
    clues: {
      far: '空氣中浮動著詭異的腐朽焦味，異常魔力波動來自【{dir}】。',
      mid: '高處石牆出現數道筆直熔穿的圓形焦洞，射線軌跡全部源自【{dir}】。',
      near: '低沉的懸浮嗡鳴與刺眼邪光就在【{dir}】相鄰石室之後！'
    }
  },
  '巨魔沼澤再生巢穴': {
    bossId: 'troll',
    bossLabel: '再生巨魔',
    actTitle: '再生巨魔的腐沼溶洞',
    actSubtitle: '積水腐泥與巨型足印交錯的深層地下濕洞',
    bossRoomName: '巨魔腐沼巢穴',
    bossRoomDesc: '惡臭黑水劇烈翻湧，高大畸形的巨魔揮舞利爪從陰影中踏出！',
    clues: {
      far: '潮濕的腐沼惡臭隨地底氣流湧來，氣味最濃之處在【{dir}】。',
      mid: '泥濘地面印著碩大三趾足印與被啃碎的盾牌，足跡直指【{dir}】。',
      near: '沉重如雷的腳步聲與咀嚼低吼就在【{dir}】一門之隔——巨魔就在裡面！'
    }
  },
  '血肉魔像鍊金祭壇': {
    bossId: 'flesh_golem',
    bossLabel: '鍊金血肉魔像',
    actTitle: '狂人鍊金師的雷電魔像窖',
    actSubtitle: '銅線密布、電弧噼啪作響的禁忌縫合實驗地宮',
    bossRoomName: '雷霆縫合祭壇室',
    bossRoomDesc: '蒼白電弧劈落祭台，縫滿銅釘的龐大血肉魔像睜開雙眼邁步逼近！',
    clues: {
      far: '空氣中瀰漫著濃烈福馬林與臭氧焦味，沉重電流嗡鳴來自【{dir}】。',
      mid: '沿牆鋪設的粗銅導電管線與閃爍避雷針整齊通往【{dir}】。',
      near: '刺目電弧爆裂聲與如鐵錘般的沉重腳步就在【{dir}】相鄰門後！'
    }
  },
  '地底鯊蜥獸掠食巢窟': {
    bossId: 'bulette',
    bossLabel: '裝甲鯊蜥獸',
    actTitle: '裝甲鯊蜥獸的崩塌地窟',
    actSubtitle: '岩層被硬生生犁開、遍布碎石震顫的地下獵場',
    bossRoomName: '鯊蜥獸掠食岩窟',
    bossRoomDesc: '石板轟然炸裂，披著厚重骨甲的巨型鯊蜥獸破土躍出並張開巨顎！',
    clues: {
      far: '地底深處傳來岩石被硬生生掘裂的悶響，震動源自【{dir}】。',
      mid: '寬闊的犁地隧道貫穿石壁，掉落的厚實甲片與碎骨一路指向【{dir}】。',
      near: '腳下石磚劇烈抖動，背鰭刮擦岩層的刺耳巨響就在【{dir}】隔壁！'
    }
  },

  /* -------------------- 第 3 幕 Boss -------------------- */
  '紅龍巢穴 · 雛龍與元素護衛': {
    bossId: 'red_dragon_wyrmling',
    bossLabel: '紅龍雛龍',
    actTitle: '赤炎雛龍的熔岩龍穴',
    actSubtitle: '金幣碎屑、滾燙焦土與火元素巡弋的烈焰巢道',
    bossRoomName: '赤炎雛龍寶庫',
    bossRoomDesc: '成堆焦黑財寶上雙翼展開，紅龍雛龍張口吐出灼熱火星俯視眾人！',
    clues: {
      far: '一股灼熱硫磺熱浪自【{dir}】深處陣陣襲來。',
      mid: '地面出現高溫熔融的金屬滴塊與零星龍鱗，皆朝【{dir}】愈發密集。',
      near: '滾燙氣浪幾乎灼傷皮膚，龍吼就在【{dir}】相鄰石門之後炸響！'
    }
  },
  '奧術秘塔 · 法師頭目與重裝魔衛': {
    bossId: 'mage_boss',
    bossLabel: '暗影大魔導',
    actTitle: '大魔導的奧術秘塔',
    actSubtitle: '法陣微光閃爍、魔能電流四竄的高階秘法地底塔',
    bossRoomName: '奧術秘塔核心廳',
    bossRoomDesc: '懸浮法典翻頁作響，身披星辰黑袍的法師頭目已蓄滿毀滅法術！',
    clues: {
      far: '空氣中瀰漫著靜電與奧術臭氧味，法力洪流正匯聚於【{dir}】。',
      mid: '地板上的發光符文導線整齊延伸，將龐大魔力輸往【{dir}】。',
      near: '高亢的秘法詠唱與電弧爆鳴就在【{dir}】相鄰門後——大魔導就在其中！'
    }
  },
  '蛇髮神殿 · 美杜莎石化王座': {
    bossId: 'medusa',
    bossLabel: '蛇髮美杜莎',
    actTitle: '美杜莎的石化蛇神殿',
    actSubtitle: '佇立無數面露驚恐的冒險者石像之禁忌神殿',
    bossRoomName: '蛇妖石化王座廳',
    bossRoomDesc: '無數毒蛇嘶鳴盤繞，美杜莎自石像群後現身並拉開淬毒長弓！',
    clues: {
      far: '石廊深處傳來細碎的蛇鱗摩擦聲，令人不安的寂靜籠罩【{dir}】。',
      mid: '數尊姿態栩栩如生的冒險者石像皆面朝【{dir}】，彷彿逃離該處。',
      near: '密集的毒蛇嘶聲就在【{dir}】相鄰神殿門後——切忌直視其雙眼！'
    }
  },
  '深淵熔炎祭壇 · 巨型終焉魔龍': {
    bossId: 'abyssal_colossus',
    bossLabel: '深淵熔炎巨龍',
    actTitle: '深淵熔炎魔龍的終焉祭壇',
    actSubtitle: '岩漿脈絡奔流、大地隨巨龍呼吸微震的終極深淵',
    bossRoomName: '終焉熔炎龍壇',
    bossRoomDesc: '大地劇烈震顫，佔據七格戰場的巨型深淵熔炎巨龍昂首怒吼！',
    clues: {
      far: '腳下岩板傳來低沉如心跳般的震動，震源直指【{dir}】深處。',
      mid: '黑曜石壁龜裂滲出熔岩紅光，炙熱龍威壓迫感一路指向【{dir}】。',
      near: '震耳龍息與熔炎翻騰之聲就在【{dir}】相鄰大門後——終焉魔龍正盤踞於此！'
    }
  },
  '三首炎窟 · 奇美拉魔獸之王': {
    bossId: 'chimera',
    bossLabel: '三首奇美拉',
    actTitle: '三首奇美拉的烈焰魔獸窟',
    actSubtitle: '獅吼、羊鳴與龍嘯交織的灼熱焦黑岩穴',
    bossRoomName: '奇美拉三首炎廳',
    bossRoomDesc: '雙翼捲起火星狂風，獅首、山羊首與赤龍首並生的奇美拉俯衝現身！',
    clues: {
      far: '詭異的混合獸吼在岩窟間迴盪，灼熱氣流正從【{dir}】吹來。',
      mid: '焦黑石柱同時留著利爪撕痕與彎角撞裂的缺口，痕跡密布於【{dir}】。',
      near: '三重怒嚎與龍焰預熱的嘶鳴就在【{dir}】相鄰巨門之後——三首魔獸近在咫尺！'
    }
  },
  '永凍冰殿 · 幼年白龍寒霜王座': {
    bossId: 'young_white_dragon',
    bossLabel: '永凍幼年白龍',
    actTitle: '永凍白龍的極寒冰晶殿',
    actSubtitle: '覆滿厚冰、寒霧瀰漫且凍結著戰利品的地下冰窟',
    bossRoomName: '白龍永凍王座廳',
    bossRoomDesc: '極寒吐息凝結空氣，鱗甲如冰鑽閃耀的幼年白龍自冰柱王座振翼俯視！',
    clues: {
      far: '刺骨寒風毫無預兆地襲來，石壁上的霜花明顯朝【{dir}】增厚。',
      mid: '數具被堅冰封存的冒險者雕像映出藍光，冰層裂痕全部源自【{dir}】。',
      near: '呼出的白霧瞬間結霜，冰鱗摩擦與巨龍低吼就在【{dir}】一門之隔！'
    }
  },
  '古代巨神廟 · 獨眼巨人泰坦': {
    bossId: 'cyclops',
    bossLabel: '遠古獨眼巨人',
    actTitle: '獨眼巨人泰坦的遠古神廟',
    actSubtitle: '巨石樑柱參天、迴盪著洪荒戰鼓的失落巨人聖殿',
    bossRoomName: '泰坦獨眼巨神殿',
    bossRoomDesc: '佔據七格空間的獨眼巨人泰坦單目泛紅，雙手高舉石柱巨棒轟然踏前！',
    clues: {
      far: '宛如山崩般的沉重步伐震落塵土，轟鳴聲從【{dir}】遠處傳來。',
      mid: '兩層樓高的石門框與如樹幹粗細的碎棒殘片，無一不指向【{dir}】。',
      near: '巨石砸地的震撼就在【{dir}】相鄰巨門後爆發——泰坦神廟近在眼前！'
    }
  }
});

/**
 * 6 套無走廊交叉的 5×3 有機地城拓樸藍圖（每套 9～10 個房間，具多條迴路與分支）
 * 支援隨機水平／垂直翻轉，且入口與 Boss 不再綁死「左進右出」。
 * 座標範圍：col ∈ [0..4], row ∈ [0..2]
 */
const DUNGEON_GRAPH_TEMPLATES = [
  {
    id: 'citadel_ring',
    entranceKeys: ['r0', 'r2', 'r4', 'r8'],
    rooms: [
      { key: 'r0', col: 0, row: 1 },
      { key: 'r1', col: 1, row: 0 },
      { key: 'r2', col: 1, row: 2 },
      { key: 'r3', col: 2, row: 0 },
      { key: 'r4', col: 2, row: 1 },
      { key: 'r5', col: 2, row: 2 },
      { key: 'r6', col: 3, row: 0 },
      { key: 'r7', col: 3, row: 2 },
      { key: 'r8', col: 4, row: 1 }
    ],
    edges: [
      ['r0', 'r1'], ['r0', 'r2'], ['r0', 'r4'],
      ['r1', 'r3'], ['r2', 'r5'],
      ['r3', 'r4'], ['r4', 'r5'],
      ['r3', 'r6'], ['r5', 'r7'],
      ['r6', 'r8'], ['r7', 'r8']
    ]
  },
  {
    id: 'catacomb_wings',
    entranceKeys: ['r0', 'r2', 'r5', 'r9'],
    rooms: [
      { key: 'r0', col: 0, row: 1 },
      { key: 'r1', col: 1, row: 1 },
      { key: 'r2', col: 1, row: 0 },
      { key: 'r3', col: 2, row: 0 },
      { key: 'r4', col: 2, row: 2 },
      { key: 'r5', col: 1, row: 2 },
      { key: 'r6', col: 3, row: 0 },
      { key: 'r7', col: 3, row: 1 },
      { key: 'r8', col: 3, row: 2 },
      { key: 'r9', col: 4, row: 1 }
    ],
    edges: [
      ['r0', 'r1'], ['r0', 'r5'],
      ['r1', 'r2'], ['r1', 'r7'],
      ['r2', 'r3'], ['r3', 'r6'], ['r6', 'r7'],
      ['r5', 'r4'], ['r4', 'r8'], ['r8', 'r7'],
      ['r7', 'r9'], ['r8', 'r9']
    ]
  },
  {
    id: 'vault_cross',
    entranceKeys: ['r0', 'r1', 'r4', 'r8'],
    rooms: [
      { key: 'r0', col: 0, row: 0 },
      { key: 'r1', col: 0, row: 2 },
      { key: 'r2', col: 1, row: 0 },
      { key: 'r3', col: 1, row: 1 },
      { key: 'r4', col: 2, row: 0 },
      { key: 'r5', col: 2, row: 2 },
      { key: 'r6', col: 3, row: 1 },
      { key: 'r7', col: 3, row: 2 },
      { key: 'r8', col: 4, row: 1 }
    ],
    edges: [
      ['r0', 'r2'], ['r0', 'r3'],
      ['r3', 'r1'], ['r1', 'r5'],
      ['r2', 'r4'], ['r3', 'r5'], ['r3', 'r6'],
      ['r4', 'r6'], ['r5', 'r7'],
      ['r6', 'r8'], ['r7', 'r8']
    ]
  },
  {
    id: 'serpent_sanctum',
    entranceKeys: ['r0', 'r1', 'r8', 'r9'],
    rooms: [
      { key: 'r0', col: 0, row: 2 },
      { key: 'r1', col: 0, row: 0 },
      { key: 'r2', col: 1, row: 2 },
      { key: 'r3', col: 1, row: 1 },
      { key: 'r4', col: 2, row: 0 },
      { key: 'r5', col: 2, row: 1 },
      { key: 'r6', col: 3, row: 0 },
      { key: 'r7', col: 3, row: 2 },
      { key: 'r8', col: 4, row: 0 },
      { key: 'r9', col: 4, row: 2 }
    ],
    edges: [
      ['r0', 'r2'], ['r0', 'r3'],
      ['r3', 'r1'], ['r1', 'r4'],
      ['r2', 'r5'], ['r3', 'r5'],
      ['r4', 'r5'], ['r4', 'r6'],
      ['r5', 'r7'], ['r6', 'r8'],
      ['r8', 'r9'], ['r7', 'r9']
    ]
  },
  {
    id: 'twin_courtyards',
    entranceKeys: ['r2', 'r7', 'r0', 'r9'],
    rooms: [
      { key: 'r0', col: 0, row: 0 },
      { key: 'r1', col: 0, row: 2 },
      { key: 'r2', col: 1, row: 1 },
      { key: 'r3', col: 2, row: 0 },
      { key: 'r4', col: 2, row: 1 },
      { key: 'r5', col: 2, row: 2 },
      { key: 'r6', col: 3, row: 0 },
      { key: 'r7', col: 3, row: 2 },
      { key: 'r8', col: 4, row: 0 },
      { key: 'r9', col: 4, row: 2 }
    ],
    edges: [
      ['r0', 'r2'], ['r1', 'r2'], ['r0', 'r3'], ['r1', 'r5'],
      ['r2', 'r4'], ['r3', 'r4'], ['r4', 'r5'],
      ['r3', 'r6'], ['r4', 'r7'], ['r5', 'r7'],
      ['r6', 'r8'], ['r7', 'r9'], ['r8', 'r9']
    ]
  },
  {
    id: 'radial_crypt',
    entranceKeys: ['r3', 'r5', 'r0', 'r8'],
    rooms: [
      { key: 'r0', col: 0, row: 1 },
      { key: 'r1', col: 1, row: 0 },
      { key: 'r2', col: 1, row: 2 },
      { key: 'r3', col: 2, row: 0 },
      { key: 'r4', col: 2, row: 1 },
      { key: 'r5', col: 2, row: 2 },
      { key: 'r6', col: 3, row: 0 },
      { key: 'r7', col: 3, row: 2 },
      { key: 'r8', col: 4, row: 0 },
      { key: 'r9', col: 4, row: 2 }
    ],
    edges: [
      ['r0', 'r1'], ['r0', 'r2'],
      ['r1', 'r3'], ['r1', 'r4'], ['r2', 'r4'], ['r2', 'r5'],
      ['r3', 'r4'], ['r4', 'r5'],
      ['r3', 'r6'], ['r5', 'r7'], ['r4', 'r6'], ['r4', 'r7'],
      ['r6', 'r8'], ['r7', 'r9']
    ]
  },
  {
    id: 'labyrinth_loops',
    entranceKeys: ['r0', 'r2', 'r7', 'r9'],
    rooms: [
      { key: 'r0', col: 0, row: 0 },
      { key: 'r1', col: 0, row: 1 },
      { key: 'r2', col: 1, row: 2 },
      { key: 'r3', col: 1, row: 0 },
      { key: 'r4', col: 2, row: 1 },
      { key: 'r5', col: 2, row: 2 },
      { key: 'r6', col: 3, row: 0 },
      { key: 'r7', col: 3, row: 1 },
      { key: 'r8', col: 4, row: 0 },
      { key: 'r9', col: 4, row: 2 }
    ],
    edges: [
      ['r0', 'r1'], ['r0', 'r3'],
      ['r1', 'r2'], ['r1', 'r4'],
      ['r2', 'r5'], ['r3', 'r4'], ['r3', 'r6'],
      ['r4', 'r5'], ['r4', 'r7'],
      ['r5', 'r9'], ['r6', 'r7'], ['r6', 'r8'],
      ['r7', 'r9'], ['r8', 'r9']
    ]
  },
  {
    id: 'citadel_bastions',
    entranceKeys: ['r1', 'r3', 'r6', 'r8'],
    rooms: [
      { key: 'r0', col: 0, row: 0 },
      { key: 'r1', col: 0, row: 2 },
      { key: 'r2', col: 1, row: 1 },
      { key: 'r3', col: 2, row: 0 },
      { key: 'r4', col: 2, row: 2 },
      { key: 'r5', col: 3, row: 1 },
      { key: 'r6', col: 4, row: 0 },
      { key: 'r7', col: 4, row: 1 },
      { key: 'r8', col: 4, row: 2 }
    ],
    edges: [
      ['r0', 'r2'], ['r0', 'r3'],
      ['r1', 'r2'], ['r1', 'r4'],
      ['r2', 'r3'], ['r2', 'r4'], ['r2', 'r5'],
      ['r3', 'r5'], ['r3', 'r6'],
      ['r4', 'r5'], ['r4', 'r8'],
      ['r5', 'r6'], ['r5', 'r7'], ['r5', 'r8'],
      ['r6', 'r7'], ['r7', 'r8']
    ]
  }
];

function shuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function getRoomCanvasPosition(col, row) {
  return {
    x: 110 + col * 190,
    y: 86 + row * 134
  };
}

/** 計算無向圖中由起點 key 出發到各節點的最短步數（BFS） */
function computeBfsDistances(startKey, adjacencyMap) {
  const dist = new Map();
  dist.set(startKey, 0);
  const queue = [startKey];
  while (queue.length > 0) {
    const cur = queue.shift();
    const curDist = dist.get(cur);
    for (const nxt of (adjacencyMap.get(cur) || [])) {
      if (!dist.has(nxt)) {
        dist.set(nxt, curDist + 1);
        queue.push(nxt);
      }
    }
  }
  return dist;
}

/** 計算從某房間指向 Boss 房間的八方位中文羅盤方向 */
export function getCompassDirectionLabel(fromRoom, toRoom) {
  const dx = (toRoom.x ?? 0) - (fromRoom.x ?? 0);
  const dy = (toRoom.y ?? 0) - (fromRoom.y ?? 0);
  if (dx === 0 && dy === 0) return '此處';
  const deg = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
  // 0°=東, 90°=南, 180°=西, 270°=北
  if (deg >= 337.5 || deg < 22.5) return '東方';
  if (deg < 67.5) return '東南方';
  if (deg < 112.5) return '南方';
  if (deg < 157.5) return '西南方';
  if (deg < 202.5) return '西方';
  if (deg < 247.5) return '西北方';
  if (deg < 292.5) return '北方';
  return '東北方';
}

/** 依 Boss 檔案與相對方位／步數產生探索線索文字 */
function buildRoomBossClue(room, bossRoom, stepsToBoss, bossProfile) {
  if (!room || !bossRoom || room.id === bossRoom.id) return null;
  const dir = getCompassDirectionLabel(room, bossRoom);
  const tier = stepsToBoss <= 1 ? 'near' : stepsToBoss === 2 ? 'mid' : 'far';
  const tpl = bossProfile?.clues?.[tier] || (
    tier === 'near'
      ? '門縫後傳來極為強烈的壓迫感，首領盤踞處就在【{dir}】相鄰的房間！'
      : tier === 'mid'
        ? '牆壁與地面留有異常痕跡，通往首領巢穴的路似乎偏向【{dir}】。'
        : '深處隱約傳來異樣動靜，源頭位於【{dir}】遠處。'
  );
  return {
    direction: dir,
    distanceTier: tier,
    steps: stepsToBoss,
    text: tpl.replace(/\{dir\}/g, dir)
  };
}

/** 依幕數隨機抽選本幕 Boss 並回傳對應檔案 */
function pickActBossProfile(act) {
  const bossThemes = ACT_ENCOUNTER_THEMES[act]?.boss || ACT_ENCOUNTER_THEMES[1].boss;
  const chosen = bossThemes[Math.floor(Math.random() * bossThemes.length)];
  const profile = BOSS_ACT_PROFILES[chosen.theme];
  const fallbackTheme = ACT_DUNGEON_THEMES[act] || ACT_DUNGEON_THEMES[1];
  return {
    bossEncounterTheme: chosen.theme,
    bossId: profile?.bossId || chosen.enemies[0] || 'goblin_boss',
    bossLabel: profile?.bossLabel || chosen.theme,
    actTitle: profile?.actTitle || fallbackTheme.title,
    actSubtitle: profile?.actSubtitle || fallbackTheme.subtitle,
    bossRoomName: profile?.bossRoomName || fallbackTheme.bossName,
    bossRoomDesc: profile?.bossRoomDesc || fallbackTheme.bossDesc,
    clues: profile?.clues || null
  };
}

/**
 * 為指定幕數生成 9～10 個連通房間的羊皮紙地城平面圖：
 * - 預先選定本幕 Boss，並使整幕標題、副標與線索對應此 Boss。
 * - Boss 位置完全隨機（絕不與入口相鄰、且距離入口至少 2 步且視覺距離足夠遠），不再鎖死於右側盡頭。
 * @param {number} act 1 | 2 | 3
 */
export function generateActDungeon(act) {
  const theme = ACT_DUNGEON_THEMES[act] || ACT_DUNGEON_THEMES[1];
  const bossProfile = pickActBossProfile(act);
  const template = DUNGEON_GRAPH_TEMPLATES[Math.floor(Math.random() * DUNGEON_GRAPH_TEMPLATES.length)];

  // 隨機水平／垂直翻轉，打破固定左進右出感
  const flipX = Math.random() < 0.5;
  const flipY = Math.random() < 0.5;

  const transformedSpecs = template.rooms.map(r => ({
    key: r.key,
    col: flipX ? (4 - r.col) : r.col,
    row: flipY ? (2 - r.row) : r.row
  }));
  const specByKey = new Map(transformedSpecs.map(s => [s.key, s]));

  // 建立無向鄰接表
  const adj = new Map();
  transformedSpecs.forEach(s => adj.set(s.key, []));
  template.edges.forEach(([aKey, bKey]) => {
    if (!adj.has(aKey) || !adj.has(bKey)) return;
    if (!adj.get(aKey).includes(bKey)) adj.get(aKey).push(bKey);
    if (!adj.get(bKey).includes(aKey)) adj.get(bKey).push(aKey);
  });

  // 隨機挑選入口點
  const entranceKey = template.entranceKeys[Math.floor(Math.random() * template.entranceKeys.length)];
  const entranceSpec = specByKey.get(entranceKey) || transformedSpecs[0];
  const distFromEntrance = computeBfsDistances(entranceKey, adj);

  // 篩選 Boss 候選格：不可為入口、不可與入口相鄰（步數 >= 2）且幾何距離遠離入口（>= 2.0）
  let bossCandidates = transformedSpecs.filter(s => {
    if (s.key === entranceKey) return false;
    const steps = distFromEntrance.get(s.key) ?? 0;
    const gridDist = Math.hypot(s.col - entranceSpec.col, s.row - entranceSpec.row);
    return steps >= 2 && gridDist >= 2.0;
  });
  // 保底：若極端拓樸條件不足，至少保證不與入口相鄰（步數 >= 2）
  if (bossCandidates.length === 0) {
    bossCandidates = transformedSpecs.filter(s => s.key !== entranceKey && (distFromEntrance.get(s.key) ?? 0) >= 2);
  }
  const bossSpec = bossCandidates[Math.floor(Math.random() * bossCandidates.length)];
  const bossKey = bossSpec.key;

  // 分配其餘房間角色（1～2 間安全室、1 間菁英戰、2～3 間戰鬥、其餘為事件）
  const remainingSpecs = shuffle(transformedSpecs.filter(s => s.key !== entranceKey && s.key !== bossKey));
  const roleByKey = new Map();
  roleByKey.set(entranceKey, 'entrance');
  roleByKey.set(bossKey, 'boss');

  // 優先讓至少 1 間安全室位於距入口 1～2 步內，方便中段整備短休
  const nearSafeCandidates = remainingSpecs.filter(s => {
    const d = distFromEntrance.get(s.key) ?? 9;
    return d >= 1 && d <= 2;
  });
  const firstSafe = nearSafeCandidates[0] || remainingSpecs[0];
  roleByKey.set(firstSafe.key, 'safe');

  const unassigned = remainingSpecs.filter(s => !roleByKey.has(s.key));
  // 決定房間數量配額
  const extraSafeCount = unassigned.length >= 7 ? 1 : 0;
  const eliteCount = 1;
  const combatCount = Math.min(3, Math.max(2, Math.floor(unassigned.length * 0.42)));

  // 讓菁英戰優先遠離入口（步數 >= 2）
  const elitePoolCandidates = unassigned.filter(s => (distFromEntrance.get(s.key) ?? 0) >= 2);
  const eliteSpec = elitePoolCandidates[0] || unassigned[0];
  if (eliteSpec && eliteCount > 0) {
    roleByKey.set(eliteSpec.key, 'elite');
  }

  let safeLeft = extraSafeCount;
  let combatLeft = combatCount;
  unassigned.forEach(s => {
    if (roleByKey.has(s.key)) return;
    if (combatLeft > 0) {
      roleByKey.set(s.key, 'combat');
      combatLeft -= 1;
    } else if (safeLeft > 0) {
      roleByKey.set(s.key, 'safe');
      safeLeft -= 1;
    } else {
      roleByKey.set(s.key, 'event');
    }
  });

  const combatPool = shuffle(theme.combatNames);
  const elitePool = shuffle(theme.eliteNames);
  const eventPool = shuffle(theme.eventNames);
  const safePool = shuffle(theme.safeNames);

  const roomsByKey = new Map();
  let combatIdx = 0;
  let eliteIdx = 0;
  let eventIdx = 0;
  let safeIdx = 0;

  const rooms = transformedSpecs.map(spec => {
    const role = roleByKey.get(spec.key) || 'event';
    const id = `act-${act}-room-${spec.key}`;
    const pos = getRoomCanvasPosition(spec.col, spec.row);
    const isEntrance = role === 'entrance';
    const isBoss = role === 'boss';
    const isSafe = role === 'safe';
    const isElite = role === 'elite';
    const isCombat = role === 'combat' || isElite;

    let name = '';
    let desc = '';
    if (isEntrance) {
      name = theme.entranceName;
      desc = theme.entranceDesc;
    } else if (isBoss) {
      name = bossProfile.bossRoomName;
      desc = bossProfile.bossRoomDesc;
    } else if (isSafe) {
      name = safePool[safeIdx % safePool.length];
      safeIdx += 1;
      desc = theme.safeDesc;
    } else if (isElite) {
      name = elitePool[eliteIdx % elitePool.length];
      eliteIdx += 1;
      desc = '門縫透出濃烈殺氣，精銳敵軍與重裝守衛盤踞其間（擊敗必掉稀有戰利品寶箱）。';
    } else if (isCombat) {
      name = combatPool[combatIdx % combatPool.length];
      combatIdx += 1;
      desc = '牆後傳來怪物低吼與兵器碰撞聲，進入前可先進行戰前偵察與突襲檢定。';
    } else {
      name = eventPool[eventIdx % eventPool.length];
      eventIdx += 1;
      desc = '塵封石室內似乎藏有古代機關、寶箱或神秘祭壇，等待冒險者查探。';
    }

    const room = {
      id,
      key: spec.key,
      act,
      col: spec.col,
      row: spec.row,
      x: pos.x,
      y: pos.y,
      type: role, // 'entrance' | 'combat' | 'elite' | 'event' | 'safe' | 'boss'
      name,
      desc,
      neighbors: [],
      explored: isEntrance,
      cleared: isEntrance || isSafe,
      eventId: null,
      preCombatId: null,
      preCombatResolved: false,
      eventResolved: false,
      shopNodeId: isSafe ? `safe-shop-${id}` : null,
      bossEncounterTheme: isBoss ? bossProfile.bossEncounterTheme : null,
      bossClue: null
    };
    roomsByKey.set(spec.key, room);
    return room;
  });

  // 寫入鄰居 ID
  template.edges.forEach(([aKey, bKey]) => {
    const roomA = roomsByKey.get(aKey);
    const roomB = roomsByKey.get(bKey);
    if (!roomA || !roomB) return;
    if (!roomA.neighbors.includes(roomB.id)) roomA.neighbors.push(roomB.id);
    if (!roomB.neighbors.includes(roomA.id)) roomB.neighbors.push(roomA.id);
  });

  // 計算每個非 Boss 房間到 Boss 房間的最短步數與方位線索
  const distToBoss = computeBfsDistances(bossKey, adj);
  const bossRoom = roomsByKey.get(bossKey);
  rooms.forEach(room => {
    if (room.type === 'boss') return;
    const steps = distToBoss.get(room.key) ?? 3;
    room.bossClue = buildRoomBossClue(room, bossRoom, steps, bossProfile);
  });

  const entrance = roomsByKey.get(entranceKey) || rooms[0];
  return {
    rooms,
    entranceId: entrance.id,
    bossRoomId: bossRoom.id,
    actBoss: bossProfile
  };
}
