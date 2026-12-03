/** 整備與戰鬥的共享可變狀態，以及棋盤佔位查詢。 */
/* =====================================================================
   三、戰前組隊狀態與長按典籍系統
   ===================================================================== */
export const prepState = {
  difficulty: 'normal',
  partySize: 4,
  heroSlots: Array(4).fill(''),
  activeHeroIds: [],
  selectedSkills: {},
  selectedSubclasses: {},
  equipmentChoices: {},
  selectedLegacyUid: null
};

export const battleState = {
  active: false,
  isAnimating: false,
  round: 1,
  turnIndex: 0,
  units: [],
  pillars: [],
  activeZones: [],
  selectedActionMode: 'move',
  reachableTiles: [],
  validTargetTiles: [],
  multiSelectState: null,
  hoverTile: null,
  moveAnchorPos: null,
  moveAnchorMove: 0,
  undoHistory: [],
  lastUndoDiceRollCount: 0
};

export function getCurrentUnit() {
  return battleState.units[battleState.turnIndex] || null;
}

export function getPillarAt(x, y) {
  return battleState.pillars.find(p => p.x === x && p.y === y) || null;
}

export function isPillar(x, y) {
  return Boolean(getPillarAt(x, y));
}

export function isOpaquePillar(x, y) {
  const pillar = getPillarAt(x, y);
  return Boolean(pillar && !pillar.isConjuredObstacle);
}

export function getUnitAt(x, y) {
  return battleState.units.find(u => !u.isDead && u.hp > 0 && u.x === x && u.y === y) || null;
}

export function getOccupyingUnitAt(x, y) {
  return battleState.units.find(u => !u.isDead && u.x === x && u.y === y) || null;
}

export function getDownedHeroAt(x, y) {
  return battleState.units.find(u => u.faction === 'player' && !u.isDead && u.hp <= 0 && u.x === x && u.y === y) || null;
}
