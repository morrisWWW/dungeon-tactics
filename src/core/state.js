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
  sessionId: 0,
  active: false,
  isAnimating: false,
  round: 1,
  turnIndex: 0,
  units: [],
  pillars: [],
  terrainName: '',
  encounterTheme: '',
  activeZones: [],
  selectedActionMode: 'move',
  aoeRotationIndex: 0,
  reachableTiles: [],
  validTargetTiles: [],
  multiSelectState: null,
  lockedAoeTarget: null,
  lockedMoveTarget: null,
  hoverTile: null,
  inspectedTile: null,
  moveAnchorPos: null,
  moveAnchorMove: 0,
  undoHistory: [],
  lastUndoDiceRollCount: 0,
  pendingRollResolution: null,
  lastD20Summary: null,
  endTurnConfirmArmedUid: null,
  endTurnConfirmArmedUntil: 0,
  boardZoomed: false,
  autoResolveSimpleRolls: typeof window !== 'undefined' && window.localStorage?.getItem('sdt_auto_resolve_rolls') === '1'
};

/** 順時針六方向立方向量（與 geometry.js 保持一致，避免循環依賴） */
const FOOTPRINT_CUBE_DIRS = [
  { x: 1, y: -1, z: 0 },  // E
  { x: 0, y: -1, z: 1 },  // SE
  { x: -1, y: 0, z: 1 },  // SW
  { x: -1, y: 1, z: 0 },  // W
  { x: 0, y: 1, z: -1 },  // NW
  { x: 1, y: 0, z: -1 }   // NE
];

function _offsetToCube(col, row) {
  const x = col - ((row - (row & 1)) >> 1);
  const z = row;
  return { x, y: -x - z, z };
}

function _cubeToOffset(cube) {
  return {
    x: cube.x + ((cube.z - (cube.z & 1)) >> 1),
    y: cube.z
  };
}

export function normalizeCreatureSize(size) {
  if (size === 'huge' || size === 'gargantuan') return 'huge';
  if (size === 'large') return 'large';
  return 'medium';
}

/**
 * 計算指定錨點 (x, y) 與體型之六角格佔據簇：
 * - medium/small/tiny: 1 格
 * - large: 3 格連通六角三角簇（錨點 + E + SE）
 * - huge: 7 格六角花瓣簇（中心 + 周圍 6 格）
 */
export function getFootprintTiles(x, y, size = 'medium') {
  const normalized = normalizeCreatureSize(size);
  if (normalized === 'medium') return [{ x, y }];
  const center = _offsetToCube(x, y);
  const tiles = [{ x, y }];
  if (normalized === 'large') {
    for (const dir of [FOOTPRINT_CUBE_DIRS[0], FOOTPRINT_CUBE_DIRS[1]]) {
      tiles.push(_cubeToOffset({
        x: center.x + dir.x,
        y: center.y + dir.y,
        z: center.z + dir.z
      }));
    }
    return tiles;
  }
  for (const dir of FOOTPRINT_CUBE_DIRS) {
    tiles.push(_cubeToOffset({
      x: center.x + dir.x,
      y: center.y + dir.y,
      z: center.z + dir.z
    }));
  }
  return tiles;
}

export function getUnitOccupiedTiles(unit) {
  if (!unit || !Number.isInteger(unit.x) || !Number.isInteger(unit.y)) return [];
  return getFootprintTiles(unit.x, unit.y, unit.size);
}

export function unitOccupiesTile(unit, x, y) {
  if (!unit) return false;
  if (unit.x === x && unit.y === y) return true;
  if (!unit.size || unit.size === 'medium' || unit.size === 'small' || unit.size === 'tiny') return false;
  return getUnitOccupiedTiles(unit).some(pt => pt.x === x && pt.y === y);
}

export function getCurrentUnit() {
  return battleState.units[battleState.turnIndex] || null;
}

export function getObstacleOccupiedTiles(obstacle) {
  if (!obstacle || !Number.isInteger(obstacle.x) || !Number.isInteger(obstacle.y)) return [];
  return getFootprintTiles(obstacle.x, obstacle.y, obstacle.size || 'medium');
}

export function obstacleOccupiesTile(obstacle, x, y) {
  if (!obstacle) return false;
  if (obstacle.x === x && obstacle.y === y) return true;
  const normalized = normalizeCreatureSize(obstacle.size);
  if (normalized === 'medium') return false;
  return getFootprintTiles(obstacle.x, obstacle.y, normalized).some(pt => pt.x === x && pt.y === y);
}

export function buildObstacleTileSet(obstacles = battleState.pillars) {
  const set = new Set();
  (obstacles || []).forEach(ob => {
    getObstacleOccupiedTiles(ob).forEach(pt => set.add(`${pt.x},${pt.y}`));
  });
  return set;
}

export function getPillarAt(x, y) {
  return battleState.pillars.find(p => obstacleOccupiesTile(p, x, y)) || null;
}

export function isPillar(x, y) {
  return Boolean(getPillarAt(x, y));
}

export function isOpaquePillar(x, y) {
  const pillar = getPillarAt(x, y);
  return Boolean(pillar && !pillar.isConjuredObstacle);
}

export function getUnitAt(x, y) {
  return battleState.units.find(u => !u.isDead && u.hp > 0 && unitOccupiesTile(u, x, y)) || null;
}

export function getOccupyingUnitAt(x, y) {
  return battleState.units.find(u => !u.isDead && unitOccupiesTile(u, x, y)) || null;
}

export function getDownedHeroAt(x, y) {
  return battleState.units.find(u => u.faction === 'player' && !u.isDead && u.hp <= 0 && unitOccupiesTile(u, x, y)) || null;
}
