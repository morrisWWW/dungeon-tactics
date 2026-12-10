/**
 * GBA 經典像素戰棋精靈圖庫（16×16 內置程序化像素小人 ＋ 外部 PNG 無痛替換接口）
 *
 * 外部素材擴充方式：
 * 只需將對應 PNG 放入 `public/sprites/{spriteId}.png`（例如 `public/sprites/fighter.png`），
 * 系統在首次渲染時會以內置 16×16 像素圖零延遲呈現，同時於背景偵測外部圖檔；
 * 一旦載入成功即自動快取並無縫切換，無須更動任何遊戲邏輯。
 */

/* =====================================================================
   一、色盤定義與 16×16 像素網格繪製器（Offscreen Canvas DataURL 快取）
   ===================================================================== */
const BASE_PALETTE = {
  '.': null,
  'k': '#120f1c', // 深暗輪廓線（GBA 戰棋經典黑紫描邊）
  'w': '#f8fafc', // 純白高光
  's': '#f4c7a1', // 膚色
  'S': '#d49a6a', // 膚色陰影
  'g': '#94a3b8', // 鋼銀灰
  'G': '#475569', // 深鐵灰
  'd': '#1e293b', // 暗藍黑
  'y': '#facc15', // 亮金黃
  'Y': '#ca8a04', // 深金
  'r': '#ef4444', // 鮮紅
  'R': '#991b1b', // 深紅
  'b': '#38bdf8', // 天藍
  'B': '#1d4ed8', // 深藍
  'n': '#1e3a8a', // 海軍藍
  'e': '#34d399', // 翡翠綠
  'E': '#15803d', // 森林綠
  'l': '#84cc16', // 毒綠／哥布林綠
  'L': '#3f6212', // 深草綠
  'p': '#c084fc', // 亮紫
  'P': '#6b21a8', // 深紫
  'v': '#3b0764', // 暗紫
  'o': '#fb923c', // 亮橘
  'O': '#c2410c', // 深橘
  'c': '#22d3ee', // 冰青
  'm': '#92400e', // 木棕
  'M': '#5c2d0c', // 深木棕
  't': '#d6b48c', // 淺褐／骨白
  'T': '#a8845c', // 沙褐
  'h': '#e2e8f0', // 骨白／銀白
  'f': '#f472b6', // 粉紅
  'z': '#64748b'  // 石灰
};

/** 12 職業專屬 16×16 像素小人 */
const HERO_SPRITE_GRIDS = {
  // 野蠻人：巨斧、紅披風、狂戰士頭冠與強壯胸甲
  barbarian: [
    '......kkkk......',
    '....kkMMMMkk....',
    '...kMMssssMMk...',
    '...kMsksskSMk...',
    '...kMMssssMMk...',
    '..kkRRRRRRRRkk..',
    '.kRRkssSSsskRRk.',
    '.kRkkssSSsskkRk.',
    '.kR.kmmYYmmk.Rk.',
    'kgggkmmYYmmk.kR.',
    'kwwgkddkkddk....',
    'kgggkddkkddk....',
    '.kkMkddkkddk....',
    '...MkMMkkMMk....',
    '...MkMMkkMMk....',
    '...k.kk..kk.....'
  ],
  // 戰士：鋼盔紅羽、長劍、堅實鋼盾
  fighter: [
    '......krrk......',
    '.....kggggk.....',
    '....kgwwggGk....',
    '....kgkkkkGk....',
    '....kGssssGk....',
    '...kkggggggkk...',
    '..kwwkggggkBBk..',
    '..kggkggYgkBBk..',
    '..kggkgYYgkBBk..',
    '..kggkggggkBBk..',
    '..kYYkGGGGkBBk..',
    '...kM.kGGk.kk...',
    '......kBBk......',
    '.....kGGkGGk....',
    '.....kddkddk....',
    '.....kkk.kkk....'
  ],
  // 聖武士：金甲頭盔、聖光長劍、十字金盾
  paladin: [
    '......kyyk......',
    '.....kywwyk.....',
    '....kyYYYYyk....',
    '....kykkkkYk....',
    '....kYssssYk....',
    '...kkyywwyykk...',
    '.kwwkyyYYyykYYk.',
    '.kwwkyYwwYykYwYk',
    '.kggkyyYYyykwwwk',
    '..kYkyyYYyykYwYk',
    '..kM.kYYYYk.kYYk',
    '.....kwwwwk..kk.',
    '.....kyykyyk....',
    '.....kYYkYYk....',
    '.....kddkddk....',
    '.....kkk.kkk....'
  ],
  // 遊俠：森林綠兜帽、長弓、箭筒
  ranger: [
    '.....kkkkkk.....',
    '....kEEEEEEk....',
    '...kEEeEEeEEk...',
    '...kEksssskEk...',
    '...kEkskskkEk...',
    '...kkEEEEEEkk...',
    '..kmkEEmmEEkMk..',
    '.km.kEmmYmEk.Mk.',
    '.km.kEEEEEEk.Mk.',
    '.km.kEEmmEEk.Mk.',
    '.km..kmmmmk..Mk.',
    '..km.kEkkEk.Mk..',
    '...kkMMkkMMkk...',
    '.....kMkkMk.....',
    '.....kdkkdk.....',
    '.....kk..kk.....'
  ],
  // 盜賊：暗黑兜帽、紅圍巾、雙匕首
  rogue: [
    '.....kkkkkk.....',
    '....kddddddk....',
    '...kddGGGGddk...',
    '...kdksssskdk...',
    '...kdkwkkwkdk...',
    '...kkRRRRRRkk...',
    '..kddkddddkddk..',
    '.kwgkddddddkgwk.',
    '.kggkddGGddkggk.',
    '..kMkddddddkMk..',
    '.....kddddk.....',
    '.....kdGGdk.....',
    '....kddkkddk....',
    '....kddkkddk....',
    '....kGGkkGGk....',
    '....kkk..kkk....'
  ],
  // 武僧：橘金僧袍、飄帶頭帶、雙拳套
  monk: [
    '.....kkkkkk.....',
    '....kMMMMMMk....',
    '...krrrrrrrrk...',
    '...kMsksskSMkrr.',
    '...kMMssssMMk...',
    '...kkooooookk...',
    '..ksskoYYooksk..',
    '.kwwskoOOookwwk.',
    '.kwwskooooookwwk',
    '..kk.koYYook.kk.',
    '.....kOOOOOk....',
    '.....kOkkOOk....',
    '....kOOkkOOk....',
    '....kwwkkwwk....',
    '....kMMkkMMk....',
    '....kkk..kkk....'
  ],
  // 法師：藍色尖帽、星辰長袍、發光法杖
  wizard: [
    '.......kk.......',
    '......kBBk......',
    '.....kBbbBk.....',
    '....kBBBBBBk....',
    '..kkBBBBBBBBkk..',
    '....kBssssBk..kc',
    '....kBskskBk.kcw',
    '...kkBBBBBBk..kc',
    '..kBBkBbbBBk..kM',
    '..kBBkBYYBBk..kM',
    '..kbbkBBBBBk..kM',
    '..kBBkBbbBBk..kM',
    '...kBBBBBBBBk.kM',
    '...kBnnBBnnBk.kM',
    '...kddddddddk.kM',
    '...kkkkkkkkkk..k'
  ],
  // 術士：紫紅華袍、漂浮火焰球
  sorcerer: [
    '.....kkkkkk.....',
    '....kppppppk....',
    '...kpPppppPpk...',
    '...kPssssssPk.ko',
    '...kPsksskSPkoyw',
    '...kkPPPPPPk.koo',
    '..kPPkPyyPPk..kk',
    '..kPPkPrrPPk....',
    '..kppkPyyPPk....',
    '..kPPkPPPPPk....',
    '...kPPRRRRPPk...',
    '...kPPPPPPPPk...',
    '...kPvvPPvvPk...',
    '...kPvvPPvvPk...',
    '...kddddddddk...',
    '...kkkkkkkkkk...'
  ],
  // 邪術師：暗紫兜帽、發光魔眼、邪能書與法杖
  warlock: [
    '.....kkkkkk.....',
    '....kvvvvvvk....',
    '...kvPppppPvk...',
    '...kvkkkkkkvk...',
    '...kvkfkfkfvk...',
    '...kkvvvvvvkk.kp',
    '..kvvkPppPvkkpfw',
    '..kvvkvvvvvk.kpp',
    '..kPPkvffvvk..kM',
    '..kvvkvvvvvk..kM',
    '...kvvPPPPvvk.kM',
    '...kvvvvvvvvk.kM',
    '...kvdkkkkdvk.kM',
    '...kvdkkkkdvk.kM',
    '...kddk..kddk.kM',
    '...kkk....kkk..k'
  ],
  // 牧師：白金聖袍、太陽冠冕、白金權杖
  cleric: [
    '......kyyk......',
    '.....kywwyk.....',
    '....kwwwwwwk....',
    '....kwsssswk.kyy',
    '....kwskskwkkywy',
    '...kkwwwwwwk.kyy',
    '..kwwkwYYwwk..kY',
    '..kwwkYYYYwk..kY',
    '..kwwkwYYwwk..kY',
    '..kYYkwwwwYk..kY',
    '...kwwYYYYwwk.kY',
    '...kwwwwwwwwk.kY',
    '...khhkwwkhhk.kY',
    '...kYYk..kYYk.kY',
    '...kddk..kddk.kY',
    '...kkk....kkk..k'
  ],
  // 德魯伊：鹿角頭飾、綠葉斗篷、翡翠木杖
  druid: [
    '..kM........Mk..',
    '...kM.kkkk.Mk...',
    '....kMEEEEkM....',
    '...kEEssssEEk...',
    '...kEsksskSEk.ke',
    '...kkEEEEEEkkewk',
    '..kEEkEmmEEk.kee',
    '..kEEkEmmeEk..kM',
    '..keEkEmmEEk..kM',
    '..kEEkEEEEkk..kM',
    '...kEEmmmmEEk.kM',
    '...kEEEEEEEkk.kM',
    '...kMMk..kMMk.kM',
    '...kMMk..kMMk.kM',
    '...kddk..kddk.kM',
    '...kkk....kkk..k'
  ],
  // 吟遊詩人：羽飾禮帽、華麗披風、木製魯特琴
  bard: [
    '........kwwk....',
    '.....kkkkrrk....',
    '...kkrrrrrrkk...',
    '....kMssssMk....',
    '....kMskskMk....',
    '...kkRRRRRRkk...',
    '..krrkRyyRRkmk..',
    '..krrkRRRRkmmmk.',
    '..kRRkRyyRkmyymk',
    '..kRRkRRRRkmmmk.',
    '...kkRRRRRRkmk..',
    '....kBBkkBBkk...',
    '....kBBkkBBk....',
    '....kMMkkMMk....',
    '....kddkkddk....',
    '....kkk..kkk....'
  ]
};

/** 怪物／召喚獸／頭目 16×16 像素圖 */
const MONSTER_SPRITE_GRIDS = {
  // 哥布林（尖耳、綠皮、彎刀）
  goblin: [
    '................',
    '................',
    '..kk..kkkk..kk..',
    '.kllkkllllkkllk.',
    '..kkllrkkrllkk..',
    '....kllllllk....',
    '....kllwwllk....',
    '...kkmmMMmmkk...',
    '..kllkmmmmkllk..',
    '.kgglkmmmmkllk..',
    '.kww.kmmmmk.....',
    '.kgg.kMkkMk.....',
    '..k..kMkkMk.....',
    '....kllkkllk....',
    '....kMMkkMMk....',
    '....kkk..kkk....'
  ],
  // 哥布林／大地精弓手
  goblin_archer: [
    '................',
    '..kk..kkkk..kk..',
    '.kllkkllllkkllk.',
    '..kkllrkkrllkk..',
    '....kllllllk.km.',
    '...kkmmMMmmk..mk',
    '..kllkmmmmkl.kMk',
    '..kllkmmmmklkwMk',
    '...kkmmmmmmk.kMk',
    '.....kmmmmk...mk',
    '.....kMkkMk..km.',
    '....kMMkkMMk....',
    '....kllkkllk....',
    '....kMMkkMMk....',
    '....kkk..kkk....',
    '................'
  ],
  // 大地精／獸人／熊地精戰士（紅褐戰甲、重武）
  hobgoblin: [
    '.....kkkkkk.....',
    '....kRRRRRRk....',
    '...kRRooooRRk...',
    '...kRorkkroRk...',
    '...kRRowwoRRk...',
    '..kkGGrrrrGGkk..',
    '.kggkGrrrrGkGGk.',
    '.kwwkGrrrrGkRRk.',
    '.kggkGGYYGGkRRk.',
    '.kggkGGGGGGkRRk.',
    '..kM.kRRRRk.kk..',
    '.....kRkkRk.....',
    '....kGGkkGGk....',
    '....kGGkkGGk....',
    '....kddkkddk....',
    '....kkk..kkk....'
  ],
  // 哥布林薩滿／法師頭目／美杜莎（秘法帽／骷髏杖）
  mage_shaman: [
    '......kkkk......',
    '.....kPPPPk.....',
    '....kPppppPk....',
    '...kPPkkkkPPk.kh',
    '...kPkryyrkPk.kw',
    '...kkPPPPPPk..kh',
    '..kPPkPppPPk..kM',
    '..kPPkPvvPPk..kM',
    '..kppkPppPPk..kM',
    '..kPPkPPPPPk..kM',
    '...kPPvvvvPPk.kM',
    '...kPPPPPPPPk.kM',
    '...kPvvPPvvPk.kM',
    '...kddddddddk.kM',
    '...kkkkkkkkkk..k',
    '................'
  ],
  // 骷髏兵／骷髏射手
  skeleton: [
    '.....kkkkkk.....',
    '....khhhhhhk....',
    '...khwwhhwwhk...',
    '...khkkhhkkhk...',
    '...khhhkkhhhk...',
    '....khkhhkhk....',
    '....kkhhhhkk....',
    '..kggkhhhhkhhk..',
    '.kww.khkkhk.khk.',
    '.kgg.khhhhk..hk.',
    '..kM.khkkhk.....',
    '.....khhhhk.....',
    '....khhkkhhk....',
    '....khhkkhhk....',
    '....kggkkggk....',
    '....kkk..kkk....'
  ],
  // 喪屍／食屍鬼／木乃伊／不死生物
  zombie: [
    '.....kkkkkk.....',
    '....kLLllLLk....',
    '...kLllLLllLk...',
    '...kLrkkkkrlk...',
    '...kLllRRllLk...',
    '...kkLLLLLLkk...',
    '..kllkGGGGkllk..',
    '.kllkGGrrGGkllk.',
    '.kllkGGGGGGkllk.',
    '..kk.kGmmGk.kk..',
    '.....kmmmmk.....',
    '....kmmkkmmk....',
    '....kLLkkLLk....',
    '....kMMkkMMk....',
    '....kddkkddk....',
    '....kkk..kkk....'
  ],
  // 幽靈／女妖／暗影
  wraith: [
    '.....kkkkkk.....',
    '....kvvvvvvk....',
    '...kvPppppPvk...',
    '...kvkkkkkkvk...',
    '...kvkckkckvk...',
    '..kkvvvvvvvvkk..',
    '.kvvPvvvvvvPvvk.',
    '.kvPvvvccvvvPvk.',
    '..kvvvvvvvvvvk..',
    '..kPvvvvvvvvPk..',
    '...kvvvvvvvvk...',
    '...kvPkvvkvPk...',
    '..kvvk.kv.kvvk..',
    '..kvk..kk..kvk..',
    '...k........k...',
    '................'
  ],
  // 惡狼／恐狼／野獸
  wolf: [
    '................',
    '..kk......kk....',
    '.kggk....kggk...',
    '.kgGGkkkkGGgk...',
    '.kGGGGGGGGGGk...',
    'kGGyrGGGGryGGk..',
    'kGGGGwwwwGGGGkk.',
    'kGGGGkwwkGGGGGgk',
    '.kkkkGGGGGGGGggk',
    '...kGGGGGGGGGGgk',
    '..kGGGGGGGGGGgk.',
    '..kGGkGGGGkGGk..',
    '..kGGk.kk.kGGk..',
    '..kggk....kggk..',
    '..kkk......kkk..',
    '................'
  ],
  // 巨蜘蛛／食腐蟲
  spider: [
    '................',
    '.kk..........kk.',
    'kddk..kkkk..kddk',
    '.kddkkddddkkddk.',
    '..kdkddddddkdk..',
    'kkdkddrrrrddkdkk',
    'kddkddddddddkddk',
    '..kdkddPPddkdk..',
    '.kddkddPPddkddk.',
    'kddk.kddddk.kddk',
    'kkk.kddkkddk.kkk',
    '...kddk..kddk...',
    '..kddk....kddk..',
    '..kkk......kkk..',
    '................',
    '................'
  ],
  // 巨熊／梟熊／巨魔／大型野獸
  bear: [
    '...kk......kk...',
    '..kMMk.kk.kMMk..',
    '..kMMmMMMMmMMk..',
    '.kMMMMMMMMMMMMk.',
    '.kMMkMMMMMMkMMk.',
    '.kMMMTwwwwTMMMk.',
    '.kMMMTkwwkTMMMk.',
    'kMMMMMTTTTMMMMMk',
    'kMMMMMMMMMMMMMMk',
    'kMMkMMMMMMMMkMMk',
    'kwwkMMMMMMMMkwwk',
    '.kk.kMMMMMMk.kk.',
    '....kMMkkMMk....',
    '...kMMMkkMMMk...',
    '...kddk..kddk...',
    '...kkk....kkk...'
  ],
  // 巨龍／紅龍雛龍／多格頭目
  dragon: [
    '.ky..........yk.',
    'kRRk..kkkk..kRRk',
    'kRRRkRrrrrRkRRRk',
    'kRrrRRrRRrRRrrRk',
    'kRrrRryRRyrRrrRk',
    '.kRRRrRRRRrRRRk.',
    '.kRrrRooooRrrRk.',
    '..kRRRoYYoRRRk..',
    '..kRRRoYYoRRRk..',
    '...kRRooooRRk...',
    '..kRRRRooRRRRk..',
    '..kRRkRYYRkRRk..',
    '.kRRk.kRRk.kRRk.',
    '.kyyk.kRRk.kyyk.',
    '..kk..kRRk..kk..',
    '......kkkk......'
  ],
  // 火元素／邪魔／眼魔等異界頭目
  fiend: [
    '......kYYk......',
    '....kkoookk.....',
    '...kooyyyyook...',
    '..koorrrrrrook..',
    '..korrkyykrror..',
    '.koorrkyykrrorok',
    '.kooorrrrrrooook',
    '.kooroYYYYorook.',
    '..korroYYorrok..',
    '..koorrrrrrook..',
    '...korrRRrrok...',
    '...kRRkRRkRRk...',
    '..kRRk.kk.kRRk..',
    '..kddk....kddk..',
    '..kkk......kkk..',
    '................'
  ],
  // 膠質怪／泥怪
  ooze: [
    '................',
    '................',
    '....kkkkkkkk....',
    '...kllllllllk...',
    '..klleeeeeellk..',
    '..klewwlllellk..',
    '.klllwlllllellk.',
    '.klllelllllellk.',
    '.klllhhlllhlllk.',
    '.klllelllllellk.',
    '.kllleeeeeelllk.',
    '..kllllllllllk..',
    '..kLLLLLLLLLLk..',
    '...kkkkkkkkkk...',
    '................',
    '................'
  ],
  // 魔寵（貓頭鷹／小妖精）
  familiar: [
    '................',
    '................',
    '.....kkkkkk.....',
    '....kTTTTTTk....',
    '...kTTttttTTk...',
    '...kTkykkykTk...',
    '...kTTtYYtTTk...',
    '..kTTtwwwwtTTk..',
    '..kTTtwwwwtTTk..',
    '..kTTtTTTTtTTk..',
    '...kTTttttTTk...',
    '....kTTTTTTk....',
    '.....kYkkYk.....',
    '.....kk..kk.....',
    '................',
    '................'
  ],
  // 牛頭人／獨眼巨人／巨獸戰士（彎角巨頭、寬肩與雙手巨斧）
  minotaur: [
    '..kk........kk..',
    '.khwk.kkkk.kwhk.',
    '.khhkkmmmmkkhhk.',
    '..kkmmMrrMmmmkk.',
    '...kmmMMMMmmk...',
    '..kkmmYYYYmmkk..',
    '.kmmkmmmmmmkmmk.',
    '.kmmkmmMMmmkmggk',
    '.kmmkmmMMmmkwwgk',
    '..kkmmYYYYmmkggk',
    '...kmmmmmmmmkMk.',
    '...kmmkMMkmmkMk.',
    '...kMMk..kMMkMk.',
    '...kddk..kddk.k.',
    '...kkk....kkk...',
    '................'
  ],
  // 活化鎧甲／恐懼魔盔／血肉魔像／土元素（重裝構裝體）
  construct: [
    '.....kkkkkk.....',
    '....kggggggk....',
    '...kggwwwwggk...',
    '...kggkcckggk...',
    '...kggggggggk...',
    '..kkGGyyyyGGkk..',
    '.kGGkggggggkGGk.',
    '.kggkggwwggkggk.',
    '.kGGkggGGggkGGk.',
    '..kkGGyyyyGGkk..',
    '...kGGGGGGGGk...',
    '...kGGkddkGGk...',
    '...kggk..kggk...',
    '...kGGk..kGGk...',
    '...kkk....kkk...',
    '................'
  ],
  // 幼年白龍（寒霜銀白巨翼與冰藍吐息）
  white_dragon: [
    '.kk..........kk.',
    'kcck..kkkk..kcck',
    'kcwwkkwwwwkkwwck',
    '.kcwwkcccckwwck.',
    '..kwwkwbbwkwwk..',
    '...kwwwwwwwwk...',
    '..kcckwwwwkcck..',
    '.kcwwkcccckwwck.',
    '..kwwkwwwwkwwk..',
    '...kwwcwwcwwk...',
    '....kwwwwwwk....',
    '...kcckwwkcck...',
    '..kcck.kk.kcck..',
    '..kbbk....kbbk..',
    '..kkk......kkk..',
    '................'
  ],
  // 鷹身女妖／弗洛魔／飛翼魔獸
  harpy: [
    'kppk........kppk',
    'kpPpk.kkkk.kpPpk',
    '.kpPkksssskkPpk.',
    '..kpPksrksrkPpk.',
    '...kkPssssPkk...',
    '..kPPkppppkPPk..',
    '.kPppkpPPpkppPk.',
    '.kpPpkppppkpPpk.',
    '..kkkppPPppkkk..',
    '.....kppppk.....',
    '....kPPkkPPk....',
    '....kYYkkYYk....',
    '....kYk..kYk....',
    '....kk....kk....',
    '................',
    '................'
  ],
  // 黑布丁怪（暗紫黑酸泥怪）
  black_ooze: [
    '................',
    '................',
    '....kkkkkkkk....',
    '...kddddddddk...',
    '..kddvvvvvvddk..',
    '..kdvppdddvddk..',
    '.kdddpddddvdddk.',
    '.kdddvddddvdddk.',
    '.kdddlllllddddk.',
    '.kdddvddddvdddk.',
    '.kdddvvvvvvdddk.',
    '..kddddddddddk..',
    '..kvvvvvvvvvvk..',
    '...kkkkkkkkkk...',
    '................',
    '................'
  ]
};

/** 像素地牢障礙物 16×16 精靈圖 */
const OBSTACLE_SPRITE_GRIDS = {
  ruin: [
    '..kkkkkkkkkkkk..',
    '.khhzzzzzzzzGGk.',
    '.kzzzzzzzzzzGGk.',
    '..kkzzzzzzzzkk..',
    '...kzzhhzzzzk...',
    '...kzzzhzzzzk...',
    '...kzzzzkzzzk...',
    '...kzzzzkzzGk...',
    '...kzzhzzzzGk...',
    '...kzzzzzzzGk...',
    '...kzzzzzzGGk...',
    '..kkzzzzzzzzkk..',
    '.khhzzzzzzzzGGk.',
    '.kGGGGGGGGGGGGk.',
    '..kkkkkkkkkkkk..',
    '................'
  ],
  altar: [
    '......kyyk......',
    '.....kywwyk.....',
    '..kkkkYYYYkkkk..',
    '.kyyyyYYYYyyyyk.',
    '.kYYYYmmmmYYYYk.',
    '..kkmmmmmmmmkk..',
    '...kmmYYYYmmk...',
    '...kmmYwwYmmk...',
    '...kmmYYYYmmk...',
    '...kmmmmmmmmk...',
    '..kkMMMMMMMMkk..',
    '.kMMMMMMMMMMMMk.',
    '.kddddddddddddk.',
    '..kkkkkkkkkkkk..',
    '................',
    '................'
  ],
  obsidian: [
    '.......kk.......',
    '......kppk......',
    '.....kpPPpk.....',
    '....kPpvPPPk....',
    '...kPppvvPPPk...',
    '...kPpvvwPPPk...',
    '..kPppvvvPPPPk..',
    '..kPvvvvvvPPPk..',
    '..kPvvvppvPPPk..',
    '..kPvvvvvvvPPk..',
    '...kPvvvvvPPk...',
    '...kdvvvvvddk...',
    '..kddddddddddk..',
    '..kkkkkkkkkkkk..',
    '................',
    '................'
  ],
  brazier: [
    '.......ko.......',
    '......koyk......',
    '.....koywyk.....',
    '....kooyyyok....',
    '....korooork....',
    '..kkkkRRRRkkkk..',
    '.kGGGGGGGGGGGGk.',
    '..kGGYYYYYYGGk..',
    '...kGGGGGGGGk...',
    '....kGGkkGGk....',
    '...kGGGkkGGGk...',
    '..kGGGGGGGGGGk..',
    '..kddddddddddk..',
    '...kkkkkkkkkk...',
    '................',
    '................'
  ],
  crystal: [
    '.......kk.......',
    '......kcck......',
    '.....kcwwck.....',
    '....kccwwcck....',
    '...kccwccccbk...',
    '..kccwccccbbbk..',
    '..kccccccccbbk..',
    '..kccbcwwccbbk..',
    '...kccbbbbbbk...',
    '...kccbbbbbbk...',
    '..kdbbbbbbbbdk..',
    '..kddddddddddk..',
    '...kkkkkkkkkk...',
    '................',
    '................',
    '................'
  ],
  crag: [
    '......kkkk......',
    '....kkzzzzkk....',
    '...kzzhhzzzzk...',
    '..kzzhzzzzzzGk..',
    '.kzzzzzzzzGGzzk.',
    '.kzzzkzzzzGGzzk.',
    'kzzzzkzzzzGGGzzk',
    'kzzhzzzzzzGGGzzk',
    'kzzzzzzzzGGGGGGk',
    'kGGGGzzzzGGGGGGk',
    '.kGGGGGGGGGGGGk.',
    '.kMMMMMMMMMMMMk.',
    '..kkkkkkkkkkkk..',
    '................',
    '................',
    '................'
  ],
  conjured: [
    '................',
    '...kkkkkkkkkk...',
    '..kcccccccccck..',
    '.kcwwwwwwwwwwck.',
    '.kcwbbbbbbbbwck.',
    '.kcwbccccccbwck.',
    '.kcwbcwwwwcbwck.',
    '.kcwbcwbbwcbwck.',
    '.kcwbcwwwwcbwck.',
    '.kcwbccccccbwck.',
    '.kcwbbbbbbbbwck.',
    '.kcwwwwwwwwwwck.',
    '..kcccccccccck..',
    '...kkkkkkkkkk...',
    '................',
    '................'
  ]
};

/* =====================================================================
   二、Offscreen Canvas DataURL 快取與外部 PNG 素材包無痛替換接口
   ===================================================================== */
const proceduralUrlCache = new Map();
const externalUrlCache = new Map();
const externalProbeState = new Map(); // 'pending' | 'loaded' | 'missing'
const portraitUrlCache = new Map();
const portraitProbeState = new Map(); // 'pending' | 'loaded' | 'missing'

/**
 * 外部像素素材包對照表：
 * 將外部 PNG 放置於 `public/sprites/{id}.png` 即可自動覆蓋內置 16×16 像素圖。
 */
export const EXTERNAL_SPRITE_MANIFEST = {
  // 12 玩家職業
  barbarian: 'sprites/barbarian.png',
  fighter: 'sprites/fighter.png',
  paladin: 'sprites/paladin.png',
  ranger: 'sprites/ranger.png',
  rogue: 'sprites/rogue.png',
  monk: 'sprites/monk.png',
  wizard: 'sprites/wizard.png',
  sorcerer: 'sprites/sorcerer.png',
  warlock: 'sprites/warlock.png',
  cleric: 'sprites/cleric.png',
  druid: 'sprites/druid.png',
  bard: 'sprites/bard.png',
  // 怪物與召喚類型
  goblin: 'sprites/goblin.png',
  goblin_archer: 'sprites/goblin_archer.png',
  hobgoblin: 'sprites/hobgoblin.png',
  mage_shaman: 'sprites/mage_shaman.png',
  skeleton: 'sprites/skeleton.png',
  zombie: 'sprites/zombie.png',
  wraith: 'sprites/wraith.png',
  wolf: 'sprites/wolf.png',
  spider: 'sprites/spider.png',
  bear: 'sprites/bear.png',
  dragon: 'sprites/dragon.png',
  fiend: 'sprites/fiend.png',
  ooze: 'sprites/ooze.png',
  black_ooze: 'sprites/black_ooze.png',
  minotaur: 'sprites/minotaur.png',
  construct: 'sprites/construct.png',
  white_dragon: 'sprites/white_dragon.png',
  harpy: 'sprites/harpy.png',
  familiar: 'sprites/familiar.png',
  // 障礙物
  obs_ruin: 'sprites/obs_ruin.png',
  obs_altar: 'sprites/obs_altar.png',
  obs_obsidian: 'sprites/obs_obsidian.png',
  obs_brazier: 'sprites/obs_brazier.png',
  obs_crystal: 'sprites/obs_crystal.png',
  obs_crag: 'sprites/obs_crag.png',
  obs_conjured: 'sprites/obs_conjured.png'
};

function getSpriteBaseUrl() {
  try {
    return (import.meta?.env?.BASE_URL || '/').replace(/\/?$/, '/');
  } catch {
    return '/';
  }
}

/** 允許外部或控制台註冊自訂 PNG 素材包對照表 */
export function registerExternalSpritePack(overrideMap = {}) {
  Object.entries(overrideMap).forEach(([spriteId, url]) => {
    if (typeof url === 'string' && url.trim()) {
      EXTERNAL_SPRITE_MANIFEST[spriteId] = url.trim();
      externalProbeState.delete(spriteId);
      externalUrlCache.delete(spriteId);
    }
  });
}

function renderGridToDataUrl(grid, palette = BASE_PALETTE) {
  if (typeof document === 'undefined') return '';
  const size = 16;
  const scale = 2; // 32x32 清晰整數倍像素圖，配合 image-rendering: pixelated
  const canvas = document.createElement('canvas');
  canvas.width = size * scale;
  canvas.height = size * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < grid.length && y < size; y++) {
    const row = grid[y];
    for (let x = 0; x < row.length && x < size; x++) {
      const ch = row[x];
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  return canvas.toDataURL('image/png');
}

function getProceduralDataUrl(spriteId) {
  if (proceduralUrlCache.has(spriteId)) {
    return proceduralUrlCache.get(spriteId);
  }
  let grid = HERO_SPRITE_GRIDS[spriteId] || MONSTER_SPRITE_GRIDS[spriteId];
  if (!grid && spriteId.startsWith('obs_')) {
    grid = OBSTACLE_SPRITE_GRIDS[spriteId.slice(4)];
  }
  if (!grid) {
    grid = MONSTER_SPRITE_GRIDS.goblin;
  }
  const url = renderGridToDataUrl(grid);
  proceduralUrlCache.set(spriteId, url);
  return url;
}

function probeExternalSprite(spriteId) {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return;
  if (externalProbeState.has(spriteId)) return;
  const relPath = EXTERNAL_SPRITE_MANIFEST[spriteId];
  if (!relPath) {
    externalProbeState.set(spriteId, 'missing');
    return;
  }
  externalProbeState.set(spriteId, 'pending');
  const fullUrl = /^(https?:|data:|\/)/i.test(relPath) ? relPath : `${getSpriteBaseUrl()}${relPath}`;
  const img = new Image();
  img.onload = () => {
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      externalProbeState.set(spriteId, 'loaded');
      externalUrlCache.set(spriteId, fullUrl);
      document.querySelectorAll(`img[data-pixel-sprite="${spriteId}"]`).forEach(el => {
        el.src = fullUrl;
      });
    } else {
      externalProbeState.set(spriteId, 'missing');
    }
  };
  img.onerror = () => {
    externalProbeState.set(spriteId, 'missing');
  };
  img.src = fullUrl;
}

/** 取得精靈圖 URL（已載入外部 PNG 時優先使用外部圖，否則即時回傳快取的 16×16 內置像素圖） */
export function getPixelSpriteUrl(spriteId) {
  if (externalUrlCache.has(spriteId)) {
    return externalUrlCache.get(spriteId);
  }
  probeExternalSprite(spriteId);
  return getProceduralDataUrl(spriteId);
}

function getPortraitBaseUrl() {
  const base = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || './';
  const normalized = base.endsWith('/') ? base : `${base}/`;
  return `${normalized}portraits/`;
}

function probeHeroPortrait(classId) {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return;
  if (!classId || portraitProbeState.has(classId)) return;
  portraitProbeState.set(classId, 'pending');
  const fullUrl = `${getPortraitBaseUrl()}${encodeURIComponent(classId)}.png`;
  const img = new Image();
  img.onload = () => {
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      portraitProbeState.set(classId, 'loaded');
      portraitUrlCache.set(classId, fullUrl);
      document.querySelectorAll(`img[data-hero-portrait="${classId}"]`).forEach(el => {
        el.src = fullUrl;
        el.classList.add('is-custom-portrait');
      });
    } else {
      portraitProbeState.set(classId, 'missing');
    }
  };
  img.onerror = () => {
    portraitProbeState.set(classId, 'missing');
  };
  img.src = fullUrl;
}

/** 取得英雄立繪資訊（若 public/portraits/{classId}.png 存在則自動切換，否則退回 16×16 像素小人） */
export function getHeroPortraitInfo(classId, fallbackSpriteId = classId) {
  const safeClass = String(classId || 'fighter').toLowerCase().replace(/^custom_/, '');
  const spriteId = HERO_SPRITE_GRIDS[fallbackSpriteId] ? fallbackSpriteId : (HERO_SPRITE_GRIDS[safeClass] ? safeClass : 'fighter');
  if (portraitUrlCache.has(safeClass)) {
    return { url: portraitUrlCache.get(safeClass), isPortrait: true, spriteId };
  }
  probeHeroPortrait(safeClass);
  return { url: getPixelSpriteUrl(spriteId), isPortrait: false, spriteId };
}

/* =====================================================================
   三、單位與障礙物 Sprite ID 解析器
   ===================================================================== */
function resolveBeastSpriteId(beastOrName) {
  const text = typeof beastOrName === 'string'
    ? beastOrName
    : `${beastOrName?.id || ''} ${beastOrName?.name || ''}`;
  if (/spider|蛛|bug|crawler|蟲/i.test(text)) return 'spider';
  if (/bear|熊|boar|豬|rhino|犀|elk|鹿|tiger|虎/i.test(text)) return 'bear';
  if (/owl|鷹|hawk|cat|imp|pseudodragon|quasit|sprite|魔寵/i.test(text)) return 'familiar';
  return 'wolf';
}

export function resolveUnitSpriteId(unit) {
  if (!unit) return 'fighter';

  // 1. 德魯伊荒野形態或召喚野獸／魔寵
  if (unit.wildShapeBeast) {
    return resolveBeastSpriteId(unit.wildShapeBeast);
  }
  if (unit.isSummon) {
    if (unit.summonType === 'familiar' || unit.summonType === 'chain_familiar') {
      return 'familiar';
    }
    return resolveBeastSpriteId(unit.name || unit.templateId || 'wolf');
  }

  // 2. 玩家 12 大職業
  if (unit.faction === 'player') {
    const classKey = String(unit.classId || unit.id || '').toLowerCase().replace(/^custom_/, '');
    if (HERO_SPRITE_GRIDS[classKey]) return classKey;
    const rawName = `${unit.className || ''} ${unit.name || ''}`;
    if (/野蠻人|barbarian/i.test(rawName)) return 'barbarian';
    if (/聖武士|paladin/i.test(rawName)) return 'paladin';
    if (/遊俠|ranger/i.test(rawName)) return 'ranger';
    if (/盜賊|rogue/i.test(rawName)) return 'rogue';
    if (/武僧|monk/i.test(rawName)) return 'monk';
    if (/法師|wizard/i.test(rawName)) return 'wizard';
    if (/術士|sorcerer/i.test(rawName)) return 'sorcerer';
    if (/邪術師|warlock/i.test(rawName)) return 'warlock';
    if (/牧師|cleric/i.test(rawName)) return 'cleric';
    if (/德魯伊|druid/i.test(rawName)) return 'druid';
    if (/吟遊詩人|bard/i.test(rawName)) return 'bard';
    return 'fighter';
  }

  // 3. 怪物與頭目精靈映射
  const tpl = String(unit.templateId || unit.id || '').replace(/_\d+$/, '').toLowerCase();
  const ctype = String(unit.creatureType || '').toLowerCase();
  const name = String(unit.name || '');

  if (/young_white_dragon|白龍/i.test(`${tpl} ${name}`)) return 'white_dragon';
  if (ctype === 'dragon' || /dragon|abyssal_colossus|chimera|龍|奇美拉/i.test(`${tpl} ${name}`)) return 'dragon';
  if (/goblin_shaman|mage_boss|medusa|cult_fanatic|bone_naga|薩滿|巫醫|法師頭目|美杜莎|邪教|娜迦/i.test(`${tpl} ${name}`)) return 'mage_shaman';
  if (/minotaur|cyclops|ogre|牛頭人|獨眼巨人|食人魔/i.test(`${tpl} ${name}`)) return 'minotaur';
  if (ctype === 'construct' || /animated_armor|helmed_horror|flesh_golem|earth_elemental|鎧甲|魔盔|魔像|土元素/i.test(`${tpl} ${name}`)) return 'construct';
  if (/harpy|vrock|manticore|鷹身女妖|弗洛魔|蝎尾獅/i.test(`${tpl} ${name}`)) return 'harpy';
  if (/black_pudding|黑布丁/i.test(`${tpl} ${name}`)) return 'black_ooze';
  if (/goblin_archer|hobgoblin_archer|弓|射手/i.test(`${tpl} ${name}`)) return 'goblin_archer';
  if (/goblin|kobold|哥布林|狗頭人/i.test(`${tpl} ${name}`)) return 'goblin';
  if (/hobgoblin|orc|bugbear|bandit|drow|lizardfolk|gnoll|gladiator|大地精|獸人|熊地精|強盜|卓爾|蜥蜴人|豺狼人|角鬥士/i.test(`${tpl} ${name}`)) return 'hobgoblin';
  if (/skeleton|骷髏/i.test(`${tpl} ${name}`)) return 'skeleton';
  if (/shadow|banshee|wraith|幽靈|女妖|暗影/i.test(`${tpl} ${name}`)) return 'wraith';
  if (/beholder|fire_elemental|barbed_devil|hell_hound|elemental|fiend|眼魔|火元素|倒鉤魔|地獄犬/i.test(`${tpl} ${ctype} ${name}`)) return 'fiend';
  if (/gelatinous|ooze|膠質|泥怪/i.test(`${tpl} ${ctype} ${name}`)) return 'ooze';
  if (ctype === 'undead' || /zombie|ghoul|ghast|mummy|wight|vampire|喪屍|食屍鬼|妖鬼|木乃伊|屍妖|吸血鬼/i.test(`${tpl} ${name}`)) return 'zombie';
  if (/spider|carrion_crawler|ankheg|蜘蛛|食腐蟲|掘地蟲/i.test(`${tpl} ${name}`)) return 'spider';
  if (/owlbear|troll|ettin|gargoyle|bulette|熊|巨魔|巨人|石像鬼|鯊蜥獸/i.test(`${tpl} ${name}`)) return 'bear';
  if (ctype === 'beast' || ctype === 'monstrosity' || /wolf|werewolf|displacer_beast|basilisk|mimic|狼|移位獸|蜥蜴|擬身/i.test(`${tpl} ${name}`)) return 'wolf';
  if (unit.size === 'huge' || unit.isBoss) return 'dragon';
  return 'goblin';
}

export function resolveObstacleSpriteId(pillar) {
  if (!pillar) return 'obs_ruin';
  if (pillar.isConjuredObstacle) return 'obs_conjured';
  const theme = pillar.theme || 'ruin';
  if (OBSTACLE_SPRITE_GRIDS[theme]) return `obs_${theme}`;
  return 'obs_ruin';
}

/** 產出內嵌於棋盤或頭像的像素精靈 HTML 標籤 */
export function buildPixelSpriteImgHtml(spriteId, altText = '', extraClass = '') {
  const url = getPixelSpriteUrl(spriteId);
  const safeAlt = String(altText || spriteId).replace(/"/g, '&quot;');
  return `<img src="${url}" data-pixel-sprite="${spriteId}" alt="${safeAlt}" draggable="false" class="pixel-sprite-img ${extraClass}" />`;
}

/** 產出英雄檔案展示台立繪 HTML（支援 public/portraits/{classId}.png 自動無痛升級） */
export function buildHeroPortraitImgHtml(classId, altText = '', extraClass = '') {
  const safeClass = String(classId || 'fighter').toLowerCase().replace(/^custom_/, '');
  const info = getHeroPortraitInfo(safeClass, safeClass);
  const safeAlt = String(altText || safeClass).replace(/"/g, '&quot;');
  const portraitCls = info.isPortrait ? 'is-custom-portrait' : '';
  return `<img src="${info.url}" data-hero-portrait="${safeClass}" data-pixel-sprite="${info.spriteId}" alt="${safeAlt}" draggable="false" class="pixel-sprite-img ${portraitCls} ${extraClass}" />`;
}
