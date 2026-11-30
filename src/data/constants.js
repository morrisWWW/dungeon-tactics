/** 棋盤尺寸、難度編制與石柱佈局。 */
import { ENEMY_ROSTER } from './enemies.js';

/* =====================================================================
   二、D&D 5e (2014) Lv.3 十二大職業資料庫（嚴格對齊 PHB 射程、幾何與效果）
   ===================================================================== */
export const BOARD_SIZE = 16;

export const DIFFICULTY_PRESETS = {
  easy: {
    label: '簡單',
    desc: '3 隻敵軍：哥布林斥候、座狼與哥布林頭目（4 名 Lv.3 冒險者）',
    enemies: [
      {
        templateId: 'goblin_scout_a', name: '哥布林斥候 (CR 1/4)', role: '輕裝近戰', icon: 'fa-skull',
        maxHp: 10, ac: 13, move: 6, stats: { str: 0, dex: 2, con: 0, int: -1, wis: -1 },
        attack: { name: '生鏽彎刀', range: 1, atkMod: 4, diceCount: 1, diceSides: 6, dmgMod: 2, dmgType: '揮砍' },
        x: 13, y: 6
      },
      {
        templateId: 'wolf_a', name: '地牢座狼 (CR 1/4)', role: '敏捷撲咬野獸', icon: 'fa-dog', creatureType: 'beast',
        maxHp: 11, ac: 13, move: 8, stats: { str: 1, dex: 2, con: 1, int: -4, wis: 1 },
        attack: { name: '座狼撕咬', range: 1, atkMod: 4, diceCount: 2, diceSides: 4, dmgMod: 2, dmgType: '穿刺' },
        x: 12, y: 9
      },
      {
        templateId: 'goblin_chief_mini', name: '斯尼克 · 哥布林頭目 (CR 1)', role: '小隊頭目', icon: 'fa-crown', isBoss: true,
        maxHp: 20, ac: 14, move: 6, stats: { str: 2, dex: 2, con: 1, int: 0, wis: 0 },
        attack: { name: '頭目戰斧', range: 1, atkMod: 4, diceCount: 1, diceSides: 8, dmgMod: 2, dmgType: '揮砍' },
        warCryUsed: false,
        x: 14, y: 8
      }
    ]
  },
  normal: {
    label: '普通',
    desc: '4 隻敵軍：哥布林刀兵、弓箭手、巫醫薩滿與哥布林督軍（4 名 Lv.3 冒險者）',
    enemies: ENEMY_ROSTER
  },
  hard: {
    label: '困難',
    desc: '5 隻敵軍：大地精步兵、長弓手、戰祭司、熊地精酋長與戰領主（4 名 Lv.3 冒險者）',
    enemies: [
      {
        templateId: 'hobgoblin_inf_a', name: '大地精步兵 (CR 1/2)', role: '重裝軍陣步兵', icon: 'fa-shield-halved',
        maxHp: 20, ac: 17, move: 6, stats: { str: 1, dex: 1, con: 1, int: 0, wis: 0 },
        attack: { name: '軍用長劍', range: 1, atkMod: 4, diceCount: 1, diceSides: 8, dmgMod: 2, dmgType: '揮砍' },
        x: 12, y: 6
      },
      {
        templateId: 'hobgoblin_archer', name: '大地精長弓手 (CR 1/2)', role: '精準遠程射手', icon: 'fa-bullseye',
        maxHp: 17, ac: 15, move: 6, stats: { str: 1, dex: 3, con: 1, int: 0, wis: 1 },
        attack: { name: '戰陣長弓', range: 6, atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '穿刺' },
        x: 15, y: 5
      },
      {
        templateId: 'hobgoblin_shaman', name: '大地精戰祭司 (CR 2)', role: '軍團治療 / 暗焰', icon: 'fa-staff-snake',
        maxHp: 26, ac: 14, move: 6, stats: { str: 0, dex: 2, con: 2, int: 1, wis: 3 },
        attack: { name: '死靈火球箭', range: 5, atkMod: 5, diceCount: 2, diceSides: 6, dmgMod: 3, dmgType: '火焰' },
        healSpell: { name: '軍團治癒術', range: 5, diceCount: 2, diceSides: 8, dmgMod: 3 },
        x: 15, y: 10
      },
      {
        templateId: 'bugbear_chief', name: '喀爾格 · 熊地精酋長 (CR 1)', role: '高傷突擊手', icon: 'fa-paw',
        maxHp: 30, ac: 15, move: 6, stats: { str: 3, dex: 2, con: 2, int: -1, wis: 1 },
        attack: { name: '巨型晨星錘', range: 1, atkMod: 5, diceCount: 2, diceSides: 8, dmgMod: 3, dmgType: '鈍擊' },
        x: 13, y: 9
      },
      {
        templateId: 'hobgoblin_warlord', name: '巴爾加斯 · 大地精戰領主 (CR 3)', role: '地牢魔王 (Hard Boss)', icon: 'fa-crown', isBoss: true,
        maxHp: 46, ac: 17, move: 6, stats: { str: 4, dex: 2, con: 3, int: 1, wis: 2 },
        attack: { name: '領主巨劍重斬', range: 1, atkMod: 6, diceCount: 2, diceSides: 6, dmgMod: 4, dmgType: '揮砍' },
        warCryUsed: false,
        x: 14, y: 8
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

export const PILLAR_PRESETS = [
  [ {x:5,y:4},{x:5,y:11},{x:6,y:7},{x:6,y:8},{x:8,y:3},{x:8,y:6},{x:8,y:9},{x:8,y:12},{x:10,y:7},{x:10,y:8},{x:11,y:4},{x:11,y:11},{x:4,y:8},{x:12,y:7} ],
  [ {x:4,y:5},{x:4,y:10},{x:6,y:3},{x:6,y:12},{x:7,y:6},{x:7,y:9},{x:9,y:6},{x:9,y:9},{x:10,y:3},{x:10,y:12},{x:12,y:5},{x:12,y:10},{x:8,y:4},{x:8,y:11} ],
  [ {x:5,y:6},{x:5,y:9},{x:6,y:4},{x:6,y:11},{x:7,y:7},{x:8,y:8},{x:9,y:4},{x:9,y:11},{x:10,y:6},{x:10,y:9},{x:11,y:3},{x:11,y:12},{x:4,y:7},{x:12,y:8} ]
];
