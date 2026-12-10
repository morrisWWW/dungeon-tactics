/** 棋盤尺寸、難度編制與石柱佈局。 */
import { ENEMY_ROSTER } from './enemies.js';

/* =====================================================================
   二、D&D 5e (2014) Lv.3 十二大職業資料庫（嚴格對齊 PHB 射程、幾何與效果）
   ===================================================================== */
export const BOARD_COLS = 14;
export const BOARD_ROWS = 12;
export const BOARD_SIZE = BOARD_COLS;

export const DIFFICULTY_PRESETS = {
  easy: {
    label: '簡單',
    badge: '標準編制 · 怪物 HP 100%',
    desc: '標準戰術遭遇（約原版普通強度，適合熟悉 5e 規則與小隊配合）',
    hpMultiplier: 1.0,
    extraReinforcements: 0,
    atkAndInitBonus: 0,
    enemies: [
      {
        templateId: 'goblin_scout_a', name: '哥布林突襲兵 (CR 1/4)', role: '輕裝近戰', icon: 'fa-skull', size: 'medium',
        maxHp: 10, ac: 15, move: 6, stats: { str: -1, dex: 2, con: 0, int: 0, wis: -1 },
        attack: { name: '彎刀劈砍', range: 1, atkMod: 4, diceCount: 1, diceSides: 6, dmgMod: 2, dmgType: '揮砍' },
        x: 10, y: 3
      },
      {
        templateId: 'hobgoblin_easy', name: '大地精前衛 (CR 1/2)', role: '重盾步兵', icon: 'fa-khanda', size: 'medium',
        maxHp: 14, ac: 18, move: 6, stats: { str: 1, dex: 1, con: 1, int: 0, wis: 0 },
        martialAdvantageDice: 2,
        attack: { name: '軍陣長劍', range: 1, atkMod: 3, diceCount: 1, diceSides: 8, dmgMod: 1, dmgType: '揮砍' },
        x: 10, y: 6
      },
      {
        templateId: 'goblin_archer_easy', name: '哥布林弓箭手 (CR 1/4)', role: '遠程狙擊', icon: 'fa-bullseye', size: 'medium',
        maxHp: 9, ac: 15, move: 6, stats: { str: -1, dex: 2, con: 0, int: 0, wis: -1 },
        attack: { name: '短弓射擊', range: 10, atkMod: 4, diceCount: 1, diceSides: 6, dmgMod: 2, dmgType: '穿刺', isRangedWeapon: true },
        x: 13, y: 4
      },
      {
        templateId: 'goblin_chief_mini', name: '斯尼克 · 哥布林頭目 (CR 1)', role: '部落首領', icon: 'fa-crown', isBoss: true, size: 'medium',
        maxHp: 24, ac: 17, move: 6, stats: { str: 0, dex: 2, con: 0, int: 0, wis: -1 },
        multiattackCount: 2,
        attack: { name: '頭目彎刀', range: 1, atkMod: 4, diceCount: 1, diceSides: 6, dmgMod: 2, dmgType: '揮砍' },
        warCryUsed: false,
        x: 12, y: 6
      }
    ]
  },
  normal: {
    label: '普通',
    badge: '每戰 +1 增援 · 怪物 HP +15%',
    desc: '進階戰術難度（每場戰鬥 +1 名增援敵軍、怪物採高生命骰 HP +15%，考驗站位與控場）',
    hpMultiplier: 1.15,
    extraReinforcements: 1,
    atkAndInitBonus: 0,
    enemies: [
      ...ENEMY_ROSTER,
      {
        templateId: 'hobgoblin_norm_extra', name: '大地精長弓手 (CR 1/2)', role: '軍陣射手', icon: 'fa-bullseye', size: 'medium',
        maxHp: 13, ac: 16, move: 6, stats: { str: 1, dex: 1, con: 1, int: 0, wis: 0 },
        martialAdvantageDice: 2,
        attack: { name: '軍陣長弓', range: 12, atkMod: 3, diceCount: 1, diceSides: 8, dmgMod: 1, dmgType: '穿刺', isRangedWeapon: true },
        x: 13, y: 8
      }
    ]
  },
  hard: {
    label: '困難',
    badge: '每戰 +2 精銳增援 · HP +30% · 命中/先攻 +1',
    desc: '硬核死鬥模式（每戰 +2 名精銳增援、怪物 HP +30%、攻擊命中與先攻 +1，頭目施法威脅提升）',
    hpMultiplier: 1.3,
    extraReinforcements: 2,
    atkAndInitBonus: 1,
    enemies: [
      {
        templateId: 'hobgoblin_inf_a', name: '大地精重裝步兵 (CR 1/2)', role: '重裝軍陣步兵', icon: 'fa-khanda', size: 'medium',
        maxHp: 22, ac: 18, move: 6, stats: { str: 1, dex: 1, con: 1, int: 0, wis: 0 },
        martialAdvantageDice: 2,
        attack: { name: '軍用長劍', range: 1, atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 2, dmgType: '揮砍' },
        x: 10, y: 3
      },
      {
        templateId: 'hobgoblin_inf_b', name: '大地精盾衛 (CR 1/2)', role: '軍陣盾兵', icon: 'fa-khanda', size: 'medium',
        maxHp: 22, ac: 18, move: 6, stats: { str: 1, dex: 1, con: 1, int: 0, wis: 0 },
        martialAdvantageDice: 2,
        attack: { name: '軍用長劍', range: 1, atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 2, dmgType: '揮砍' },
        x: 10, y: 8
      },
      {
        templateId: 'hobgoblin_archer', name: '大地精長弓手 (CR 1/2)', role: '精準遠程射手', icon: 'fa-bullseye', size: 'medium',
        maxHp: 19, ac: 16, move: 6, stats: { str: 1, dex: 3, con: 1, int: 0, wis: 1 },
        martialAdvantageDice: 2,
        attack: { name: '戰陣長弓', range: 12, atkMod: 6, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '穿刺', isRangedWeapon: true },
        x: 13, y: 3
      },
      {
        templateId: 'hobgoblin_shaman', name: '大地精戰祭司 (CR 2)', role: '軍團治療 / 暗焰', icon: 'fa-staff-snake', size: 'medium',
        maxHp: 30, ac: 14, move: 6, stats: { str: 0, dex: 2, con: 2, int: 1, wis: 3 },
        attack: { name: '死靈火球箭', range: 8, atkMod: 6, diceCount: 2, diceSides: 6, dmgMod: 3, dmgType: '火焰', isRangedSpell: true, isSpellAttack: true },
        healSpell: { name: '軍團治癒術', range: 6, diceCount: 2, diceSides: 8, dmgMod: 3 },
        x: 13, y: 8
      },
      {
        templateId: 'bugbear_chief', name: '喀爾格 · 熊地精酋長 (CR 1)', role: '高傷突擊手', icon: 'fa-paw', size: 'medium',
        maxHp: 35, ac: 16, move: 6, stats: { str: 3, dex: 2, con: 2, int: -1, wis: 1 },
        attack: { name: '巨型晨星錘', range: 1, atkMod: 6, diceCount: 2, diceSides: 8, dmgMod: 3, dmgType: '鈍擊' },
        x: 10, y: 6
      },
      {
        templateId: 'hobgoblin_warlord', name: '巴爾加斯 · 大地精戰領主 (CR 3)', role: '地牢魔王 (Hard Boss)', icon: 'fa-crown', isBoss: true, size: 'medium',
        maxHp: 56, ac: 18, move: 6, stats: { str: 4, dex: 2, con: 3, int: 1, wis: 2 },
        multiattackCount: 2,
        martialAdvantageDice: 3,
        attack: { name: '領主巨劍重斬', range: 1, atkMod: 7, diceCount: 2, diceSides: 6, dmgMod: 4, dmgType: '揮砍' },
        warCryUsed: false,
        x: 12, y: 6
      }
    ]
  }
};

DIFFICULTY_PRESETS.elite = {
  label: '精英戰',
  desc: '精英敵軍：大地精步兵、長弓手、戰祭司、熊地精酋長與戰領主',
  enemies: DIFFICULTY_PRESETS.hard.enemies
};

const actOneBoss = DIFFICULTY_PRESETS.hard.enemies.find(enemy => enemy.isBoss);
DIFFICULTY_PRESETS.boss = {
  label: '幕末首領',
  desc: '幕末首領戰：直面大地精戰領主巴爾加斯',
  enemies: [{ ...actOneBoss, templateId: 'act1_final_boss', name: '巴爾加斯 · 大地精戰領主' }]
};

/** 多樣化障礙物類型定義（所有佔據格皆阻擋移動與視線，並提供全掩體／斜側四分之三掩體） */
export const OBSTACLE_TYPES = {
  pillar: {
    name: '戰術石柱',
    icon: 'fa-monument',
    theme: 'ruin',
    desc: '高聳的古代地牢承重石柱，完全阻隔移動與遠程視線。'
  },
  altar: {
    name: '古代血祭巨壇',
    icon: 'fa-landmark',
    theme: 'altar',
    desc: '龐大的石砌祭壇基座，佔據多格空間並徹底切斷中場視線。'
  },
  crag: {
    name: '斷崖玄武岩壁',
    icon: 'fa-mountain',
    theme: 'crag',
    desc: '嶙峋聳立的天然深淵岩塊，迫使雙方繞道南北隘口交鋒。'
  },
  monolith: {
    name: '黑曜石方尖碑',
    icon: 'fa-gem',
    theme: 'obsidian',
    desc: '刻滿幽暗符文的黑曜石巨碑，提供極佳的側翼伏擊掩體。'
  },
  brazier: {
    name: '巨型青銅火盆',
    icon: 'fa-fire-burner',
    theme: 'brazier',
    desc: '烈焰熊熊的鍛鐵火盆石座，阻斷直行路徑與遠程直射。'
  },
  statue: {
    name: '守衛騎士石像',
    icon: 'fa-chess-rook',
    theme: 'ruin',
    desc: '飽經風霜的古戰士雕像，可作為遠程射手的掩體支點。'
  },
  colossus_ruin: {
    name: '崩塌巨像殘骸',
    icon: 'fa-cubes',
    theme: 'altar',
    desc: '傾頹在遺跡中央的遠古石像巨骸，形成龐大的 7 格戰術堡壘。'
  },
  crystal: {
    name: '秘法晶簇巨柱',
    icon: 'fa-diamond',
    theme: 'crystal',
    desc: '散發幽光的厚重礦窟晶體群，折斷對射火線並製造伏擊死角。'
  },
  barricade: {
    name: '碎石拒馬路障',
    icon: 'fa-shield-halved',
    theme: 'crag',
    desc: '堆疊加固的戰地拒馬與崩石，迫使先鋒改變推進路線。'
  }
};

function makeObstacle(x, y, size = 'medium', kind = 'pillar', customName = null) {
  const meta = OBSTACLE_TYPES[kind] || OBSTACLE_TYPES.pillar;
  return {
    x,
    y,
    size,
    kind,
    theme: meta.theme,
    name: customName || meta.name,
    icon: meta.icon,
    desc: meta.desc
  };
}

/**
 * 7 種多樣化戰場地形模板（支援 medium 1格 / large 3格 / huge 7格 多格障礙物）
 * 所有障礙物全部佔據格嚴格位於 x: 4..9，絕不阻擋我方出生區（x: 1..3）與敵方出生區（x: 10..13）
 */
export const BATTLEFIELD_TEMPLATES = [
  {
    id: 'altar_colonnade',
    name: '中央巨壇柱陣',
    desc: '中央矗立 7 格古代血祭巨壇，四角環繞神殿石柱，南北兩翼開闊適合包抄。',
    pillars: [
      makeObstacle(6, 5, 'huge', 'altar'),
      makeObstacle(4, 2, 'medium', 'pillar'),
      makeObstacle(4, 9, 'medium', 'pillar'),
      makeObstacle(9, 2, 'medium', 'pillar'),
      makeObstacle(9, 9, 'medium', 'pillar')
    ]
  },
  {
    id: 'twin_bastion_crags',
    name: '雙峰岩壁峽谷',
    desc: '南北兩座大型 3 格斷崖岩壁夾峙中路拒馬，將戰場劃分為三道戰術隘口。',
    pillars: [
      makeObstacle(6, 2, 'large', 'crag'),
      makeObstacle(6, 8, 'large', 'crag'),
      makeObstacle(5, 5, 'medium', 'barricade'),
      makeObstacle(8, 6, 'medium', 'barricade'),
      makeObstacle(4, 10, 'medium', 'pillar'),
      makeObstacle(9, 1, 'medium', 'pillar')
    ]
  },
  {
    id: 'obsidian_monoliths',
    name: '黑曜石方尖陣',
    desc: '三座錯落的大型 3 格黑曜石巨碑交錯切割視線，極適合伏擊與斜角法術。',
    pillars: [
      makeObstacle(4, 3, 'large', 'monolith'),
      makeObstacle(7, 6, 'large', 'monolith'),
      makeObstacle(8, 2, 'large', 'monolith'),
      makeObstacle(5, 9, 'medium', 'pillar', '符文斷柱'),
      makeObstacle(9, 9, 'medium', 'pillar', '符文斷柱')
    ]
  },
  {
    id: 'brazier_citadel',
    name: '烈焰火盆堡壘',
    desc: '雙座大型 3 格青銅火盆與四尊守衛石像構成蜂巢火線，掩體與射界層次分明。',
    pillars: [
      makeObstacle(5, 4, 'large', 'brazier'),
      makeObstacle(8, 6, 'large', 'brazier'),
      makeObstacle(5, 1, 'medium', 'statue'),
      makeObstacle(5, 10, 'medium', 'statue'),
      makeObstacle(8, 1, 'medium', 'statue'),
      makeObstacle(8, 10, 'medium', 'statue')
    ]
  },
  {
    id: 'sunken_colossus_ruin',
    name: '巨像殘骸遺跡',
    desc: '7 格崩塌巨像橫亙中右腹地，搭配北翼傾倒石梁，形成非對稱立體攻防格局。',
    pillars: [
      makeObstacle(7, 6, 'huge', 'colossus_ruin'),
      makeObstacle(4, 2, 'large', 'crag', '傾倒巨梁'),
      makeObstacle(4, 9, 'medium', 'pillar', '斷裂石柱'),
      makeObstacle(9, 2, 'medium', 'statue', '殘破雕像')
    ]
  },
  {
    id: 'pillared_throne_hall',
    name: '王座雙排巨柱廳',
    desc: '南北兩側各排佈大型 3 格廳堂巨柱，中央保留寬闊御道供大型與巨型頭目正面對決。',
    pillars: [
      makeObstacle(4, 1, 'large', 'pillar', '北翼廳堂巨柱'),
      makeObstacle(8, 1, 'large', 'pillar', '北翼廳堂巨柱'),
      makeObstacle(4, 9, 'large', 'pillar', '南翼廳堂巨柱'),
      makeObstacle(8, 9, 'large', 'pillar', '南翼廳堂巨柱')
    ]
  },
  {
    id: 'crystal_cavern_vault',
    name: '幽暗晶簇礦窟',
    desc: '三座大型 3 格秘法晶簇呈三角鼎立，輔以鐘乳石筍營造豐富的視線盲區與側翼通道。',
    pillars: [
      makeObstacle(5, 2, 'large', 'crystal'),
      makeObstacle(5, 8, 'large', 'crystal'),
      makeObstacle(8, 5, 'large', 'crystal'),
      makeObstacle(7, 1, 'medium', 'crag', '鐘乳石筍'),
      makeObstacle(7, 10, 'medium', 'crag', '鐘乳石筍')
    ]
  },
  {
    id: 'labyrinth_pillars',
    name: '迷宮交錯石陣',
    desc: '錯落的迷宮巨牆與角柱切出數道伏擊轉角，考驗小隊的側翼推進與視線掌控。',
    pillars: [
      makeObstacle(5, 2, 'large', 'monolith', '迷宮巨牆'),
      makeObstacle(7, 7, 'large', 'monolith', '迷宮巨牆'),
      makeObstacle(4, 7, 'medium', 'pillar', '迷宮角柱'),
      makeObstacle(9, 3, 'medium', 'pillar', '迷宮角柱'),
      makeObstacle(6, 5, 'medium', 'statue', '遠古守衛石雕')
    ]
  },
  {
    id: 'frozen_spire_rift',
    name: '永凍冰晶裂谷',
    desc: '五座冰晶巨簇如星芒分佈於戰場四角與核心，極適合借掩體規避吐息與遠程火力。',
    pillars: [
      makeObstacle(4, 1, 'large', 'crystal', '寒霜巨晶'),
      makeObstacle(8, 1, 'large', 'crystal', '寒霜巨晶'),
      makeObstacle(6, 5, 'large', 'crystal', '冰核尖塔'),
      makeObstacle(4, 9, 'large', 'crystal', '寒霜巨晶'),
      makeObstacle(8, 9, 'large', 'crystal', '寒霜巨晶')
    ]
  },
  {
    id: 'arena_colosseum',
    name: '血鬥圓形競技場',
    desc: '開闊對稱的地下角鬥場，僅以雙座火盆與角鬥木柵點綴掩體，鼓勵正面交鋒。',
    pillars: [
      makeObstacle(6, 3, 'medium', 'brazier', '血鬥火盆'),
      makeObstacle(6, 8, 'medium', 'brazier', '血鬥火盆'),
      makeObstacle(4, 2, 'medium', 'pillar', '看台圓柱'),
      makeObstacle(9, 2, 'medium', 'pillar', '看台圓柱'),
      makeObstacle(4, 9, 'medium', 'pillar', '看台圓柱'),
      makeObstacle(9, 9, 'medium', 'pillar', '看台圓柱'),
      makeObstacle(5, 5, 'medium', 'barricade', '角鬥木柵'),
      makeObstacle(8, 6, 'medium', 'barricade', '角鬥木柵')
    ]
  },
  {
    id: 'sunken_crypt_bridge',
    name: '古墓雙廊石棺廳',
    desc: '南北兩座大型 3 格石棺壇隔出三條進攻通道，中路寬闊而兩翼易守難攻。',
    pillars: [
      makeObstacle(6, 2, 'large', 'altar', '北翼石棺壇'),
      makeObstacle(6, 8, 'large', 'altar', '南翼石棺壇'),
      makeObstacle(4, 5, 'medium', 'statue', '守墓石像'),
      makeObstacle(9, 5, 'medium', 'statue', '守墓石像')
    ]
  },
  {
    id: 'arcane_nexus_ring',
    name: '秘法核心環陣',
    desc: '中央 7 格秘法巨壇與四角導魔水晶構成環形決戰場，方便拉打與分兵包抄。',
    pillars: [
      makeObstacle(6, 5, 'huge', 'altar', '秘法核心巨壇'),
      makeObstacle(4, 2, 'medium', 'crystal', '導魔水晶'),
      makeObstacle(9, 2, 'medium', 'crystal', '導魔水晶'),
      makeObstacle(4, 9, 'medium', 'crystal', '導魔水晶'),
      makeObstacle(9, 9, 'medium', 'crystal', '導魔水晶')
    ]
  }
];

export const PILLAR_PRESETS = BATTLEFIELD_TEMPLATES.map(tpl => tpl.pillars);
