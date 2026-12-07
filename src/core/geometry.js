/** Odd-R 交錯六角格距離、視線、掩體、六方向移動範圍與法術作用幾何（含多格生物體型支援）。 */
import { battleState, getFootprintTiles, getOccupyingUnitAt, getPillarAt, getUnitAt, getUnitOccupiedTiles, isOpaquePillar, isPillar } from './state.js';
import { hasCondition, isIncapacitated, isMovementDisabled } from './conditions.js';
import { BOARD_COLS, BOARD_ROWS } from '../data/constants.js';

const SQRT3 = Math.sqrt(3);
const SECTOR_ANGLE = Math.PI / 3;

/** 順時針六方向立方單位向量（對應畫面座標 0° E, 60° SE, 120° SW, 180° W, -120° NW, -60° NE） */
export const CUBE_DIRECTIONS = [
  { x: 1, y: -1, z: 0 },  // 0: E
  { x: 0, y: -1, z: 1 },  // 1: SE
  { x: -1, y: 0, z: 1 },  // 2: SW
  { x: -1, y: 1, z: 0 },  // 3: W
  { x: 0, y: 1, z: -1 },  // 4: NW
  { x: 1, y: 0, z: -1 }   // 5: NE
];

export function isInsideBoard(x, y) {
  return Number.isInteger(x) && Number.isInteger(y) &&
    x >= 0 && x < BOARD_COLS && y >= 0 && y < BOARD_ROWS;
}

/** Odd-R 偏移座標 (col, row) 轉換為立方座標 (x, y, z)，滿足 x + y + z = 0 */
export function offsetToCube(col, row) {
  const x = col - ((row - (row & 1)) >> 1);
  const z = row;
  const y = -x - z;
  return { x, y, z };
}

/** 立方座標 (x, y, z) 轉換回 Odd-R 偏移座標 { x: col, y: row } */
export function cubeToOffset(cube) {
  const col = cube.x + ((cube.z - (cube.z & 1)) >> 1);
  const row = cube.z;
  return { x: col, y: row };
}

export function cubeDistance(a, b) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.z - b.z));
}

/**
 * 計算兩格之六角距離。支援兩種呼叫形式：
 * - hexDistance({ x: col1, y: row1 }, { x: col2, y: row2 })
 * - hexDistance(col1, row1, col2, row2)
 */
export function hexDistance(a, b, x2, y2) {
  if (typeof a === 'object' && a !== null && typeof b === 'object' && b !== null) {
    return cubeDistance(offsetToCube(a.x, a.y), offsetToCube(b.x, b.y));
  }
  return cubeDistance(offsetToCube(a, b), offsetToCube(x2, y2));
}

/** 相容別名，統一走標準 Odd-R 六角距離 */
export function chebyshevDist(x1, y1, x2, y2) {
  return hexDistance(x1, y1, x2, y2);
}

/** 計算兩組多格佔據簇之間的最短六角距離 */
export function getFootprintDistance(x1, y1, size1, x2, y2, size2) {
  const tilesA = getFootprintTiles(x1, y1, size1);
  const tilesB = getFootprintTiles(x2, y2, size2);
  let best = Infinity;
  for (const a of tilesA) {
    for (const b of tilesB) {
      const d = hexDistance(a.x, a.y, b.x, b.y);
      if (d < best) best = d;
      if (best <= 1) return best;
    }
  }
  return best;
}

/** 計算兩單位（支援大型 3 格／巨型 7 格）任意佔據格之間的最短六角距離 */
export function getUnitDistance(unitA, unitB) {
  if (!unitA || !unitB) return Infinity;
  return getFootprintDistance(unitA.x, unitA.y, unitA.size, unitB.x, unitB.y, unitB.size);
}

/** 計算單一格點至單位所有佔據格的最短六角距離 */
export function getPointToUnitDistance(px, py, unit) {
  if (!unit) return Infinity;
  let best = Infinity;
  for (const pt of getUnitOccupiedTiles(unit)) {
    const d = hexDistance(px, py, pt.x, pt.y);
    if (d < best) best = d;
    if (best === 0) return 0;
  }
  return best;
}

/** 檢查指定錨點與體型是否可完整放置於棋盤內且無石柱／單位衝突 */
export function canPlaceFootprint(x, y, size = 'medium', options = {}) {
  const {
    ignoreUid = null,
    allowAllyPass = false,
    moverFaction = null,
    pillarSet = null,
    occupiedSet = null
  } = options;
  const footprint = getFootprintTiles(x, y, size);
  for (const pt of footprint) {
    if (!isInsideBoard(pt.x, pt.y)) return false;
    const key = `${pt.x},${pt.y}`;
    if (pillarSet ? pillarSet.has(key) : isPillar(pt.x, pt.y)) return false;
    if (occupiedSet && occupiedSet.has(key)) return false;
    if (!occupiedSet) {
      const occ = getOccupyingUnitAt(pt.x, pt.y);
      if (occ && occ.uid !== ignoreUid) {
        if (occ.hp <= 0) return false;
        if (!allowAllyPass || !moverFaction || occ.faction !== moverFaction) return false;
      }
    }
  }
  return true;
}

/** 在指定中心附近尋找可完整容納該體型的空位 */
export function findFreeFootprintNear(cx, cy, size = 'medium', maxRadius = 4, options = {}) {
  for (let r = 0; r <= maxRadius; r++) {
    for (let x = 0; x < BOARD_COLS; x++) {
      for (let y = 0; y < BOARD_ROWS; y++) {
        if (hexDistance(cx, cy, x, y) === r && canPlaceFootprint(x, y, size, options)) {
          return { x, y };
        }
      }
    }
  }
  return null;
}

/** 判斷兩單位之間是否具有視線（取兩單位任意佔據格之間存在視線即成立） */
export function hasLineOfSightBetweenUnits(unitA, unitB) {
  if (!unitA || !unitB) return false;
  const tilesA = getUnitOccupiedTiles(unitA);
  const tilesB = getUnitOccupiedTiles(unitB);
  for (const a of tilesA) {
    for (const b of tilesB) {
      if (hasLineOfSight(a.x, a.y, b.x, b.y)) return true;
    }
  }
  return false;
}

/** 判斷單位任意佔據格至目標格 (tx, ty) 是否具有視線 */
export function hasLineOfSightFromUnit(unit, tx, ty) {
  if (!unit) return false;
  for (const a of getUnitOccupiedTiles(unit)) {
    if (hasLineOfSight(a.x, a.y, tx, ty)) return true;
  }
  return false;
}

/** 計算兩單位之間的最佳（最低）掩體判定，完整支援大型 3 格／巨型 7 格生物 */
export function evaluateLineAndCoverBetweenUnits(unitA, unitB) {
  if (!unitA || !unitB) return { coverBonus: 0, coverName: '無掩體' };
  const tilesA = getUnitOccupiedTiles(unitA);
  const tilesB = getUnitOccupiedTiles(unitB);
  if (tilesA.length <= 1 && tilesB.length <= 1) {
    return evaluateLineAndCover(unitA.x, unitA.y, unitB.x, unitB.y);
  }
  let best = null;
  for (const a of tilesA) {
    for (const b of tilesB) {
      if (!hasLineOfSight(a.x, a.y, b.x, b.y)) continue;
      const res = evaluateLineAndCover(a.x, a.y, b.x, b.y);
      if (!best || res.coverBonus < best.coverBonus) {
        best = res;
        if (best.coverBonus === 0) return best;
      }
    }
  }
  return best || evaluateLineAndCover(unitA.x, unitA.y, unitB.x, unitB.y);
}

/** 取得棋盤內合法的 6 個相鄰六角格 */
export function getHexNeighbors(x, y) {
  const center = offsetToCube(x, y);
  const neighbors = [];
  for (const dir of CUBE_DIRECTIONS) {
    const pt = cubeToOffset({
      x: center.x + dir.x,
      y: center.y + dir.y,
      z: center.z + dir.z
    });
    if (isInsideBoard(pt.x, pt.y)) neighbors.push(pt);
  }
  return neighbors;
}

function hexCenterPixel(col, row) {
  return {
    px: SQRT3 * (col + 0.5 * (row & 1)),
    py: 1.5 * row
  };
}

function normalizeAngle(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** 根據起點與目標格的相對角度，計算最近的六角方向索引（0..5）與偏角方向 */
export function getHexDirectionInfo(fromX, fromY, toX, toY) {
  const p0 = hexCenterPixel(fromX, fromY);
  const p1 = hexCenterPixel(toX, toY);
  const angle = Math.atan2(p1.py - p0.py, p1.px - p0.px);
  const dirIdx = ((Math.round(angle / SECTOR_ANGLE) % 6) + 6) % 6;
  const centerAngle = normalizeAngle(dirIdx * SECTOR_ANGLE);
  const signedDiff = normalizeAngle(angle - centerAngle);
  return { dirIdx, signedDiff };
}

/** 沿六角方向推離目標（供《雷鳴波》《散打》《雷鳴斬》《斥力魔爆》等擊退使用，支援多格生物） */
export function computeHexPushDestination(originX, originY, targetX, targetY, pushDistance, targetUnit = null) {
  if (pushDistance <= 0 || (originX === targetX && originY === targetY)) {
    return { x: targetX, y: targetY, pushedSteps: 0 };
  }
  const { dirIdx } = getHexDirectionInfo(originX, originY, targetX, targetY);
  const dir = CUBE_DIRECTIONS[dirIdx];
  const size = targetUnit?.size || 'medium';
  const ignoreUid = targetUnit?.uid || null;
  let currCube = offsetToCube(targetX, targetY);
  let currOffset = { x: targetX, y: targetY };
  let pushedSteps = 0;

  for (let step = 0; step < pushDistance; step++) {
    const nextCube = {
      x: currCube.x + dir.x,
      y: currCube.y + dir.y,
      z: currCube.z + dir.z
    };
    const nextOffset = cubeToOffset(nextCube);
    if (!canPlaceFootprint(nextOffset.x, nextOffset.y, size, { ignoreUid })) {
      break;
    }
    currCube = nextCube;
    currOffset = nextOffset;
    pushedSteps += 1;
  }

  return { x: currOffset.x, y: currOffset.y, pushedSteps };
}

/** 沿六角方向拉近目標（供《荊棘之鞭》《水鞭》等強制拉近使用，支援多格生物） */
export function computeHexPullDestination(originX, originY, targetX, targetY, pullDistance, targetUnit = null) {
  if (pullDistance <= 0 || (originX === targetX && originY === targetY)) {
    return { x: targetX, y: targetY, pulledSteps: 0 };
  }
  const size = targetUnit?.size || 'medium';
  const ignoreUid = targetUnit?.uid || null;
  let curr = { x: targetX, y: targetY };
  let pulledSteps = 0;

  for (let step = 0; step < pullDistance; step++) {
    const currDist = getFootprintDistance(originX, originY, 'medium', curr.x, curr.y, size);
    if (currDist <= 1) break;
    const candidates = getHexNeighbors(curr.x, curr.y)
      .filter(pt =>
        canPlaceFootprint(pt.x, pt.y, size, { ignoreUid }) &&
        getFootprintDistance(originX, originY, 'medium', pt.x, pt.y, size) < currDist
      )
      .sort((a, b) =>
        getFootprintDistance(originX, originY, 'medium', a.x, a.y, size) -
        getFootprintDistance(originX, originY, 'medium', b.x, b.y, size)
      );
    if (!candidates.length) break;
    curr = candidates[0];
    pulledSteps += 1;
  }

  return { x: curr.x, y: curr.y, pulledSteps };
}

export function canMakeFiveFootMeleeAttack(attacker, target, attack) {
  const isRanged = Boolean(attack?.isRangedWeapon || attack?.isRangedSpell || attack?.ranged);
  const isMeleeAttack = Boolean(
    attack?.isWeaponAttack ||
    attack?.isSpellAttack ||
    attack?.type === 'attack' ||
    (!attack?.type && !attack?.isSpell)
  );
  if (!isMeleeAttack || isRanged || attack?.reachWeapon || (attack?.range || 1) > 1) return true;

  return ![attacker, target].some(unit =>
    unit?.statuses?.some(status => status.id === 'levitate')
  );
}

export function formatMove(val) {
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

/** 六方向六角格尋路：相鄰六向每格固定消耗 1 格；穿過友軍不計困難地形；困難地形消耗 2 格；不可停留在生物佔據格（支援多格體型） */
export function computeReachableTiles(unit, maxMove) {
  if (isMovementDisabled(unit) || maxMove <= 0) return [];
  const size = unit.size || 'medium';
  const bestCost = new Map();
  const parentMap = new Map();
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  bestCost.set(`${unit.x},${unit.y}`, 0);
  const frightenedSources = hasCondition(unit, 'frightened')
    ? (unit.statuses || [])
      .filter(status => status.frightened || ['frightened', 'fear'].includes(status.id))
      .map(status => battleState.units.find(candidate => candidate.uid === status.sourceUid))
      .filter(Boolean)
    : [];

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const curr = queue.shift();
    const currKey = `${curr.x},${curr.y}`;
    if (curr.cost > bestCost.get(currKey) + 1e-6) continue;

    const neighbors = getHexNeighbors(curr.x, curr.y);
    for (const { x: nx, y: ny } of neighbors) {
      if (!canPlaceFootprint(nx, ny, size, {
        ignoreUid: unit.uid,
        allowAllyPass: true,
        moverFaction: unit.faction
      })) continue;

      const footprintAtNext = getFootprintTiles(nx, ny, size);
      let stepCost = 1;
      if (hasCondition(unit, 'prone')) stepCost *= 2;
      if (battleState.activeZones.some(zone =>
        (['entangle', 'web', 'spike_growth', 'hunger_of_hadar'].includes(zone.type) ||
          (zone.type === 'spirit_guardians' && zone.casterFaction !== unit.faction)) &&
        footprintAtNext.some(fp => zone.tiles.some(tile => tile.x === fp.x && tile.y === fp.y))
      )) {
        stepCost *= 2;
      }

      const movesCloserToVisibleFearSource = frightenedSources.some(source =>
        hasLineOfSight(curr.x, curr.y, source.x, source.y) &&
        getFootprintDistance(nx, ny, size, source.x, source.y, source.size) <
        getFootprintDistance(curr.x, curr.y, size, source.x, source.y, source.size)
      );
      if (movesCloserToVisibleFearSource) continue;

      const nextCost = Math.round((curr.cost + stepCost) * 10) / 10;
      if (nextCost > maxMove + 1e-6) continue;

      const nKey = `${nx},${ny}`;
      if (!bestCost.has(nKey) || nextCost < bestCost.get(nKey) - 1e-6) {
        bestCost.set(nKey, nextCost);
        parentMap.set(nKey, currKey);
        queue.push({ x: nx, y: ny, cost: nextCost });
      }
    }
  }

  const result = [];
  for (const [key, cost] of bestCost.entries()) {
    if (cost <= 0) continue;
    const [x, y] = key.split(',').map(Number);
    if (!canPlaceFootprint(x, y, size, { ignoreUid: unit.uid, allowAllyPass: false })) continue;

    const path = [];
    let traceKey = key;
    while (traceKey) {
      const [px, py] = traceKey.split(',').map(Number);
      path.unshift({ x: px, y: py });
      traceKey = parentMap.get(traceKey);
    }
    result.push({ x, y, dist: cost, path });
  }
  return result;
}

/** 回傳整段移動路徑會觸發的所有借機攻擊詳情（含觸發步驟與敵軍清單，供移動預覽紅閃警訊與實際結算共用） */
export function getPathOpportunityEvents(mover, path, { ignoreAttackerUid = null } = {}) {
  if (!mover || mover.flyby || !path || path.length < 2) {
    return { attackers: [], triggerSteps: [] };
  }
  const attackers = [];
  const triggerSteps = [];
  const seenUids = new Set();
  const moverSize = mover.size || 'medium';

  for (let i = 0; i < path.length - 1; i++) {
    const from = path[i];
    const to = path[i + 1];

    battleState.units.forEach(other => {
      if (other.uid === mover.uid || other.uid === ignoreAttackerUid) return;
      if (other.faction === mover.faction || other.hp <= 0 || other.isDead) return;
      if (mover.isDisengaged && !other.sentinel) return;
      if (!other.hasReaction || seenUids.has(other.uid)) return;
      if (isIncapacitated(other)) return;

      const attack = other.basicAttack || other.attack;
      if (attack?.isRangedWeapon || ((attack?.range || 1) > 1 && !attack?.reachWeapon)) return;
      if (!canMakeFiveFootMeleeAttack(other, mover, attack)) return;
      const atkRange = attack?.range || 1;

      const wasWithinReach = getFootprintDistance(from.x, from.y, moverSize, other.x, other.y, other.size) <= atkRange;
      const stillWithinReach = getFootprintDistance(to.x, to.y, moverSize, other.x, other.y, other.size) <= atkRange;
      if (wasWithinReach && !stillWithinReach) {
        seenUids.add(other.uid);
        attackers.push(other);
        triggerSteps.push({ stepIndex: i, from, to, attacker: other });
      }
    });
  }
  return { attackers, triggerSteps };
}

export function getPathOpportunityAttackers(mover, path) {
  return getPathOpportunityEvents(mover, path).attackers;
}

function cubeRound(frac) {
  let rx = Math.round(frac.x);
  let ry = Math.round(frac.y);
  let rz = Math.round(frac.z);

  const xDiff = Math.abs(rx - frac.x);
  const yDiff = Math.abs(ry - frac.y);
  const zDiff = Math.abs(rz - frac.z);

  if (xDiff > yDiff && xDiff > zDiff) {
    rx = -ry - rz;
  } else if (yDiff > zDiff) {
    ry = -rx - rz;
  } else {
    rz = -rx - ry;
  }
  return { x: rx, y: ry, z: rz };
}

function cubeLerp(a, b, t) {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t
  };
}

function getLinePointsWithNudge(x0, y0, x1, y1, sign = 1) {
  const a = offsetToCube(x0, y0);
  const b = offsetToCube(x1, y1);
  const n = cubeDistance(a, b);
  if (n === 0) return [{ x: x0, y: y0 }];

  const epsX = 1e-6 * sign;
  const epsY = 2e-6 * sign;
  const epsZ = -3e-6 * sign;
  const aNudge = { x: a.x + epsX, y: a.y + epsY, z: a.z + epsZ };
  const bNudge = { x: b.x + epsX, y: b.y + epsY, z: b.z + epsZ };

  const points = [];
  for (let i = 0; i <= n; i++) {
    const rounded = cubeRound(cubeLerp(aNudge, bNudge, i / n));
    points.push(cubeToOffset(rounded));
  }
  return points;
}

/** 六角立方線性插值（Hex Lerp）計算起點至終點連線格點 */
export function getLinePoints(x0, y0, x1, y1) {
  return getLinePointsWithNudge(x0, y0, x1, y1, 1);
}

function pathHasOpaquePillar(pts) {
  for (let i = 1; i < pts.length - 1; i++) {
    if (isOpaquePillar(pts[i].x, pts[i].y)) return true;
  }
  return false;
}

function countLineObstructions(pts) {
  let obstructionCount = 0;
  let hitsOpaquePillar = false;
  const checkedKeys = new Set();

  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const key = `${p.x},${p.y}`;
    if (checkedKeys.has(key)) continue;
    checkedKeys.add(key);

    const pillar = getPillarAt(p.x, p.y);
    if (pillar) {
      if (pillar.isConjuredObstacle) {
        obstructionCount += 1;
      } else {
        obstructionCount += 2;
        hitsOpaquePillar = true;
      }
    } else {
      const u = getUnitAt(p.x, p.y);
      if (u) obstructionCount += 1;
    }
  }
  return { obstructionCount, hitsOpaquePillar };
}

/** 視線檢查：若正反微偏兩條 Hex Lerp 路徑皆經過戰術石柱（全掩體），則阻斷單體視線 */
export function hasLineOfSight(x0, y0, x1, y1) {
  const ptsPos = getLinePointsWithNudge(x0, y0, x1, y1, 1);
  if (!pathHasOpaquePillar(ptsPos)) return true;
  const ptsNeg = getLinePointsWithNudge(x0, y0, x1, y1, -1);
  return !pathHasOpaquePillar(ptsNeg);
}

/** 掩體判定：石柱斜向擦邊提供四分之三掩體 (+5 AC)；路徑上其他單位或微型障礙物提供半掩體 (+2 AC) */
export function evaluateLineAndCover(x0, y0, x1, y1) {
  const ptsPos = getLinePointsWithNudge(x0, y0, x1, y1, 1);
  const ptsNeg = getLinePointsWithNudge(x0, y0, x1, y1, -1);
  const evalPos = countLineObstructions(ptsPos);
  const evalNeg = countLineObstructions(ptsNeg);

  // 若連線沿六角格邊緣擦過戰術石柱側面（一側無柱、一側有柱），視為四分之三掩體 (+5 AC)
  if (evalPos.hitsOpaquePillar !== evalNeg.hitsOpaquePillar) {
    return { coverBonus: 5, coverName: '四分之三掩體' };
  }

  const obstructionCount = Math.min(evalPos.obstructionCount, evalNeg.obstructionCount);
  if (obstructionCount >= 2) {
    return { coverBonus: 5, coverName: '四分之三掩體' };
  }
  if (obstructionCount === 1) {
    return { coverBonus: 2, coverName: '半掩體' };
  }
  return { coverBonus: 0, coverName: '無掩體' };
}

export const AOE_ROTATION_LABELS = [
  '東→東南 ↘',
  '東南→西南 ↓',
  '西南→西 ↙',
  '西→西北 ↖',
  '西北→東北 ↑',
  '東北→東 ↗'
];

export function isRotatableAoeShape(shape) {
  return shape === 'cube20' || shape === 'cube10' || shape === 'cube5';
}

export function getAoeRotationLabel(rotIdx = battleState.aoeRotationIndex) {
  const rot = (((rotIdx ?? 0) % 6) + 6) % 6;
  return `${AOE_ROTATION_LABELS[rot]} (${rot + 1}/6)`;
}

export function getAoeShapeLabel(shape) {
  if (shape === 'cone15') return '15 呎錐形 (六角 1➔2➔3 扇形 6 格)';
  if (shape === 'cone30') return '30 呎錐形 (六角 6 層扇形 21 格)';
  if (shape === 'cube15_self') return '15 呎立方體 (六角 3×3 連通 9 格)';
  if (shape === 'line30') return '30 呎直線 (六角 6 格直線)';
  if (shape === 'line60') return '60 呎直線 (六角 12 格直線)';
  if (shape === 'line100') return '100 呎直線 (六角 20 格直線)';
  if (shape === 'radius1' || shape === 'radius5') return '5 呎半徑 (六角 1 圈 7 格)';
  if (shape === 'radius2' || shape === 'radius10') return '10 呎半徑 (六角 2 圈 19 格)';
  if (shape === 'radius3' || shape === 'radius15' || shape === 'radius20') return '15–20 呎半徑 (六角 3 圈 37 格)';
  if (shape === 'cube40') return '40 呎立方體 (六角 3 圈 37 格)';
  if (shape === 'cube20') return `20 呎方形 (六角 4×4 簇 16 格 · 可按 R 旋轉：${getAoeRotationLabel()})`;
  if (shape === 'cube10') return `10 呎方形 (六角 2×2 簇 4 格 · 可按 R 旋轉：${getAoeRotationLabel()})`;
  if (shape === 'cube5') return `5 呎方形 (單格 · 方向：${getAoeRotationLabel()})`;
  return '5 呎半徑 (六角 1 圈 7 格)';
}

function addHexRadiusTiles(centerX, centerY, radius, addTile) {
  const centerCube = offsetToCube(centerX, centerY);
  for (let dx = -radius; dx <= radius; dx++) {
    const minY = Math.max(-radius, -dx - radius);
    const maxY = Math.min(radius, -dx + radius);
    for (let dy = minY; dy <= maxY; dy++) {
      const dz = -dx - dy;
      const pt = cubeToOffset({
        x: centerCube.x + dx,
        y: centerCube.y + dy,
        z: centerCube.z + dz
      });
      addTile(pt.x, pt.y);
    }
  }
}

/** 嚴格對照 00_tactical_adaptation.md 第二章計算 Odd-R 六角格法術作用範圍（支援 cube5 / cube10 / cube20 六方向旋轉） */
export function getAffectedTilesForAoe(caster, ability, tx, ty, rotationOverride = null) {
  const tiles = [];
  const seen = new Set();
  const addTile = (px, py) => {
    if (!isInsideBoard(px, py)) return;
    const k = `${px},${py}`;
    if (!seen.has(k)) {
      seen.add(k);
      tiles.push({ x: px, y: py });
    }
  };
  const shape = ability.aoeShape;
  const rot = (((rotationOverride ?? battleState.aoeRotationIndex ?? 0) % 6) + 6) % 6;

  // 1. 15 呎錐形（cone15: 1->2->3 共 6 格）/ 30 呎錐形（cone30: 6 層共 21 格），不含施法者自身
  if (shape === 'cone15' || shape === 'cone30') {
    if (tx === caster.x && ty === caster.y) return [];
    const depth = shape === 'cone15' ? 3 : 6;
    const { dirIdx, signedDiff } = getHexDirectionInfo(caster.x, caster.y, tx, ty);
    const dirA = CUBE_DIRECTIONS[dirIdx];
    const dirB = CUBE_DIRECTIONS[(dirIdx + (signedDiff >= 0 ? 1 : 5)) % 6];
    const origin = offsetToCube(caster.x, caster.y);

    for (let step = 1; step <= depth; step++) {
      for (let b = 0; b < step; b++) {
        const a = step - b;
        const cube = {
          x: origin.x + dirA.x * a + dirB.x * b,
          y: origin.y + dirA.y * a + dirB.y * b,
          z: origin.z + dirA.z * a + dirB.z * b
        };
        const pt = cubeToOffset(cube);
        addTile(pt.x, pt.y);
      }
    }
    return tiles;
  }

  // 2. 15 呎立方體（cube15_self，如《雷鳴波》）：以施法者為邊緣向選定方向推出 3×3 = 9 格連通六角塊（不含施法者自身）
  if (shape === 'cube15_self') {
    if (tx === caster.x && ty === caster.y) return [];
    const { dirIdx } = getHexDirectionInfo(caster.x, caster.y, tx, ty);
    const dirFwd = CUBE_DIRECTIONS[dirIdx];
    const dirLeft = CUBE_DIRECTIONS[(dirIdx + 5) % 6];
    const dirRight = CUBE_DIRECTIONS[(dirIdx + 1) % 6];
    const origin = offsetToCube(caster.x, caster.y);
    const baseOffsets = [dirLeft, dirFwd, dirRight];

    for (let step = 0; step < 3; step++) {
      for (const base of baseOffsets) {
        const cube = {
          x: origin.x + base.x + dirFwd.x * step,
          y: origin.y + base.y + dirFwd.y * step,
          z: origin.z + base.z + dirFwd.z * step
        };
        const pt = cubeToOffset(cube);
        addTile(pt.x, pt.y);
      }
    }
    return tiles;
  }

  // 3. 30 / 60 / 100 呎直線（line30: 6 格、line60: 12 格、line100: 20 格，遇石柱或邊界截斷）
  if (shape === 'line30' || shape === 'line60' || shape === 'line100') {
    if (tx === caster.x && ty === caster.y) return [];
    const length = shape === 'line30' ? 6 : shape === 'line60' ? 12 : 20;
    const origin = offsetToCube(caster.x, caster.y);
    const targetCube = offsetToCube(tx, ty);
    const dist = cubeDistance(origin, targetCube);
    if (dist === 0) return [];

    const scale = length / dist;
    const endFrac = {
      x: origin.x + (targetCube.x - origin.x) * scale,
      y: origin.y + (targetCube.y - origin.y) * scale,
      z: origin.z + (targetCube.z - origin.z) * scale
    };
    const originNudge = { x: origin.x + 1e-6, y: origin.y + 2e-6, z: origin.z - 3e-6 };
    const endNudge = { x: endFrac.x + 1e-6, y: endFrac.y + 2e-6, z: endFrac.z - 3e-6 };

    for (let step = 1; step <= length; step++) {
      const rounded = cubeRound(cubeLerp(originNudge, endNudge, step / length));
      const pt = cubeToOffset(rounded);
      if (!isInsideBoard(pt.x, pt.y)) break;
      if (isOpaquePillar(pt.x, pt.y)) break;
      addTile(pt.x, pt.y);
    }
    return tiles;
  }

  // 4. 單格（5 呎方形，依旋轉方向索引對齊朝向）
  if (shape === 'cube5') {
    const dir = CUBE_DIRECTIONS[rot];
    void dir;
    addTile(tx, ty);
    return tiles;
  }

  // 5. 10 呎方形（2×2 = 4 格六角菱形簇，依 aoeRotationIndex 0..5 旋轉展開）
  if (shape === 'cube10') {
    const origin = offsetToCube(tx, ty);
    const u = CUBE_DIRECTIONS[rot];
    const v = CUBE_DIRECTIONS[(rot + 1) % 6];
    for (let du = 0; du <= 1; du++) {
      for (let dv = 0; dv <= 1; dv++) {
        const pt = cubeToOffset({
          x: origin.x + u.x * du + v.x * dv,
          y: origin.y + u.y * du + v.y * dv,
          z: origin.z + u.z * du + v.z * dv
        });
        addTile(pt.x, pt.y);
      }
    }
    return tiles;
  }

  // 6. 20 呎方形（cube20，如《糾纏術》《蛛網術》《妖火》《催眠圖紋》）：4×4 = 16 格六角菱形簇，依 aoeRotationIndex 0..5 旋轉展開
  if (shape === 'cube20') {
    const origin = offsetToCube(tx, ty);
    const u = CUBE_DIRECTIONS[rot];
    const v = CUBE_DIRECTIONS[(rot + 1) % 6];
    for (let du = -1; du <= 2; du++) {
      for (let dv = -1; dv <= 2; dv++) {
        const pt = cubeToOffset({
          x: origin.x + u.x * du + v.x * dv,
          y: origin.y + u.y * du + v.y * dv,
          z: origin.z + u.z * du + v.z * dv
        });
        addTile(pt.x, pt.y);
      }
    }
    return tiles;
  }

  // 7. 15–20 呎半徑（radius3 / radius15 / radius20 / cube40）：3 圈六角環（共 37 格；若為自身中心大型／巨型光環則從所有佔據格展開）
  if (shape === 'radius3' || shape === 'radius15' || shape === 'radius20' || shape === 'cube40') {
    if (caster && tx === caster.x && ty === caster.y && (caster.size === 'large' || caster.size === 'huge') && (ability?.range === 0 || ability?.persistentZone === 'spirit_guardians')) {
      getUnitOccupiedTiles(caster).forEach(pt => addHexRadiusTiles(pt.x, pt.y, 3, addTile));
    } else {
      addHexRadiusTiles(tx, ty, 3, addTile);
    }
    return tiles;
  }

  // 8. 10 呎半徑（radius2 / radius10，如《粉碎音波》）：2 圈六角環（共 19 格）
  if (shape === 'radius2' || shape === 'radius10') {
    if (caster && tx === caster.x && ty === caster.y && (caster.size === 'large' || caster.size === 'huge') && ability?.range === 0) {
      getUnitOccupiedTiles(caster).forEach(pt => addHexRadiusTiles(pt.x, pt.y, 2, addTile));
    } else {
      addHexRadiusTiles(tx, ty, 2, addTile);
    }
    return tiles;
  }

  // 9. 5 呎半徑（radius1 / radius5，如《月華之光》《荊棘雹》）：1 圈六角環（共 7 格）
  addHexRadiusTiles(tx, ty, 1, addTile);
  return tiles;
}
