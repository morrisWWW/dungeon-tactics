/** 普通難度哥布林敵軍編制。 */
/* 4 隻哥布林敵軍編制（普通難度） */
export const ENEMY_ROSTER = [
  {
    templateId: 'goblin_slasher', name: '哥布林刀兵 A', role: '近戰突襲兵', icon: 'fa-skull',
    maxHp: 15, ac: 14, move: 6, stats: { str: 1, dex: 2, con: 0, int: -1, wis: -1 },
    attack: { name: '彎刀劈砍', range: 1, atkMod: 4, diceCount: 1, diceSides: 6, dmgMod: 2, dmgType: '揮砍' },
    x: 13, y: 5
  },
  {
    templateId: 'goblin_archer', name: '哥布林弓箭手', role: '遠程狙擊手', icon: 'fa-bullseye',
    maxHp: 12, ac: 13, move: 6, stats: { str: -1, dex: 3, con: 0, int: 0, wis: 0 },
    attack: { name: '短弓射擊', range: 5, atkMod: 5, diceCount: 1, diceSides: 6, dmgMod: 3, dmgType: '穿刺' },
    x: 15, y: 6
  },
  {
    templateId: 'goblin_shaman', name: '哥布林巫醫薩滿', role: '暗影施法 / 治療', icon: 'fa-staff-snake',
    maxHp: 18, ac: 13, move: 6, stats: { str: -1, dex: 2, con: 1, int: 1, wis: 3 },
    attack: { name: '暗影毒箭', range: 5, atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '暗蝕' },
    healSpell: { name: '部落治療術', range: 5, diceCount: 1, diceSides: 8, dmgMod: 3 },
    x: 15, y: 9
  },
  {
    templateId: 'goblin_boss', name: '格魯克 · 哥布林督軍', role: '地牢頭目 (Boss)', icon: 'fa-crown', isBoss: true,
    maxHp: 32, ac: 15, move: 6, stats: { str: 3, dex: 2, con: 2, int: 0, wis: 0 },
    attack: { name: '戰斧重劈', range: 1, atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '揮砍' },
    warCryUsed: false,
    x: 14, y: 8
  }
];
