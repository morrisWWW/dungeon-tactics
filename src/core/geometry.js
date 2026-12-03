/** 距離、視線、掩體、移動範圍與法術作用幾何。 */
import { battleState, getOccupyingUnitAt, getPillarAt, getUnitAt, isOpaquePillar, isPillar } from './state.js';
import { hasCondition, isIncapacitated, isMovementDisabled } from './conditions.js';
import { BOARD_SIZE } from '../data/constants.js';

export function chebyshevDist(x1, y1, x2, y2) {
  return Math.max(Math.abs(x1 - x2), Math.abs(y1 - y2));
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

export function computeReachableTiles(unit, maxMove) {
  if (isMovementDisabled(unit) || maxMove <= 0) return [];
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

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (dx === 0 && dy === 0) continue;
        const nx = curr.x + dx;
        const ny = curr.y + dy;
        if (nx < 0 || nx >= BOARD_SIZE || ny < 0 || ny >= BOARD_SIZE) continue;
        if (isPillar(nx, ny)) continue;

        const occupant = getOccupyingUnitAt(nx, ny);
        if (occupant && occupant.hp <= 0) continue;
        if (occupant && occupant.faction !== unit.faction) continue;

        const isDiag = dx !== 0 && dy !== 0;
        let stepCost = isDiag ? 1.5 : 1;
        if (hasCondition(unit, 'prone')) stepCost *= 2;
        if (occupant && occupant.faction === unit.faction) {
          stepCost *= 2;
        }
        if (battleState.activeZones.some(zone =>
          zone.type === 'entangle' && zone.tiles.some(tile => tile.x === nx && tile.y === ny)
        )) {
          stepCost *= 2;
        }

        const movesCloserToVisibleFearSource = frightenedSources.some(source =>
          hasLineOfSight(curr.x, curr.y, source.x, source.y) &&
          chebyshevDist(nx, ny, source.x, source.y) < chebyshevDist(curr.x, curr.y, source.x, source.y)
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
  }

  const result = [];
  for (const [key, cost] of bestCost.entries()) {
    if (cost <= 0) continue;
    const [x, y] = key.split(',').map(Number);
    if (getOccupyingUnitAt(x, y)) continue;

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

export function getPathOpportunityAttackers(mover, path) {
  if (mover.isDisengaged || !path || path.length < 2) return [];
  const attackers = [];
  const seenUids = new Set();

  for (let i = 0; i < path.length - 1; i++) {
    const from = path[i];
    const to = path[i + 1];

    battleState.units.forEach(other => {
      if (other.uid === mover.uid || other.faction === mover.faction || other.hp <= 0 || other.isDead) return;
      if (!other.hasReaction || seenUids.has(other.uid)) return;
      if (isIncapacitated(other)) return;

      const attack = other.basicAttack || other.attack;
      if (attack?.isRangedWeapon || ((attack?.range || 1) > 1 && !attack?.reachWeapon)) return;
      if (!canMakeFiveFootMeleeAttack(other, mover, attack)) return;
      const atkRange = attack?.range || 1;

      const wasWithinReach = chebyshevDist(from.x, from.y, other.x, other.y) <= atkRange;
      const stillWithinReach = chebyshevDist(to.x, to.y, other.x, other.y) <= atkRange;
      if (wasWithinReach && !stillWithinReach) {
        seenUids.add(other.uid);
        attackers.push(other);
      }
    });
  }
  return attackers;
}

export function getLinePoints(x0, y0, x1, y1) {
  const points = [];
  let cx = x0, cy = y0;
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  while (true) {
    points.push({ x: cx, y: cy });
    if (cx === x1 && cy === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; cx += sx; }
    if (e2 < dx) { err += dx; cy += sy; }
  }
  return points;
}

export function hasLineOfSight(x0, y0, x1, y1) {
  const pts = getLinePoints(x0, y0, x1, y1);
  for (let i = 1; i < pts.length - 1; i++) {
    if (isOpaquePillar(pts[i].x, pts[i].y)) return false;
  }
  return true;
}

export function evaluateLineAndCover(x0, y0, x1, y1) {
  const pts = getLinePoints(x0, y0, x1, y1);
  let obstructionCount = 0;
  const checkedKeys = new Set();

  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const key = `${p.x},${p.y}`;
    if (checkedKeys.has(key)) continue;
    checkedKeys.add(key);

    const pillar = getPillarAt(p.x, p.y);
    if (pillar) {
      obstructionCount += pillar.isConjuredObstacle ? 1 : 2;
    } else {
      const u = getUnitAt(p.x, p.y);
      if (u) obstructionCount += 1;
    }
  }

  if (obstructionCount >= 2) {
    return { coverBonus: 5, coverName: '四分之三掩體' };
  }
  if (obstructionCount === 1) {
    return { coverBonus: 2, coverName: '半掩體' };
  }
  return { coverBonus: 0, coverName: '無掩體' };
}

export function getAoeShapeLabel(shape) {
  if (shape === 'cone15') return '15 呎錐形 (1➔2➔3 格扇面)';
  if (shape === 'cone30') return '30 呎錐形 (戰棋近似)';
  if (shape === 'cube15_self') return '15 呎立方體 (3×3 鄰接)';
  if (shape === 'line30') return '30 呎直線 (6×1 格)';
  if (shape === 'line60') return '60 呎直線 (12×1 格)';
  if (shape === 'line100') return '100 呎直線 (20×1 格)';
  if (shape === 'radius10') return '10 呎半徑 (2-4-4-2 切角)';
  if (shape === 'radius15') return '15 呎半徑 (6×6 格戰棋近似)';
  if (shape === 'radius20') return '20 呎半徑 (8×8 格戰棋近似)';
  if (shape === 'cube40') return '40 呎立方體 (8×8 格戰棋近似)';
  if (shape === 'cube20') return '20 呎方形 (4×4 格)';
  if (shape === 'cube10') return '10 呎方形 (2×2 格)';
  if (shape === 'cube5') return '5 呎方形 (1 格)';
  return '5 呎半徑 (2×2 格)';
}

/* 嚴格對照 D&D 5e (2014) 幾何計算作用格 */
export function getAffectedTilesForAoe(caster, ability, tx, ty) {
  const tiles = [];
  const seen = new Set();
  const addTile = (px, py) => {
    if (px < 0 || px >= BOARD_SIZE || py < 0 || py >= BOARD_SIZE) return;
    const k = `${px},${py}`;
    if (!seen.has(k)) {
      seen.add(k);
      tiles.push({ x: px, y: py });
    }
  };
  const shape = ability.aoeShape;

  // 15 呎錐形以 3 格深度，30 呎錐形以 6 格深度近似。
  if (shape === 'cone15' || shape === 'cone30') {
    const dx = Math.sign(tx - caster.x);
    const dy = Math.sign(ty - caster.y);
    if (dx === 0 && dy === 0) return [];
    const depth = shape === 'cone15' ? 3 : 6;
    for (let step = 1; step <= depth; step++) {
      const centerX = caster.x + dx * step;
      const centerY = caster.y + dy * step;
      const width = step;
      const firstOffset = -Math.floor((width - 1) / 2);
      for (let index = 0; index < width; index++) {
        const offset = firstOffset + index;
        const px = dx === 0
          ? centerX + offset
          : dy === 0
            ? centerX
            : centerX + offset * dx;
        const py = dx === 0
          ? centerY
          : dy === 0
            ? centerY + offset
            : centerY - offset * dy;
        if (chebyshevDist(caster.x, caster.y, px, py) <= depth) addTile(px, py);
      }
    }
    return tiles;
  }

  // 2. 15 呎立方體（Thunderwave）：以施法者為邊緣向選定相鄰方向推出 3×3 立方
  if (shape === 'cube15_self') {
    const dx = Math.sign(tx - caster.x);
    const dy = Math.sign(ty - caster.y);
    if (dx === 0 && dy === 0) return [];
    let minX, maxX, minY, maxY;
    if (dx === 0) {
      minX = caster.x - 1; maxX = caster.x + 1;
      minY = dy > 0 ? caster.y + 1 : caster.y - 3;
      maxY = dy > 0 ? caster.y + 3 : caster.y - 1;
    } else if (dy === 0) {
      minY = caster.y - 1; maxY = caster.y + 1;
      minX = dx > 0 ? caster.x + 1 : caster.x - 3;
      maxX = dx > 0 ? caster.x + 3 : caster.x - 1;
    } else {
      minX = dx > 0 ? caster.x + 1 : caster.x - 3;
      maxX = dx > 0 ? caster.x + 3 : caster.x - 1;
      minY = dy > 0 ? caster.y + 1 : caster.y - 3;
      maxY = dy > 0 ? caster.y + 3 : caster.y - 1;
    }
    for (let px = minX; px <= maxX; px++) {
      for (let py = minY; py <= maxY; py++) {
        addTile(px, py);
      }
    }
    return tiles;
  }

  if (shape === 'cube5') {
    addTile(tx, ty);
    return tiles;
  }

  if (shape === 'cube10') {
    const startX = Math.min(tx, BOARD_SIZE - 2);
    const startY = Math.min(ty, BOARD_SIZE - 2);
    for (let px = startX; px < startX + 2; px++) {
      for (let py = startY; py < startY + 2; py++) addTile(px, py);
    }
    return tiles;
  }

  if (shape === 'radius15') {
    const startX = Math.max(0, Math.min(tx - 3, BOARD_SIZE - 6));
    const startY = Math.max(0, Math.min(ty - 3, BOARD_SIZE - 6));
    for (let px = startX; px < startX + 6; px++) {
      for (let py = startY; py < startY + 6; py++) addTile(px, py);
    }
    return tiles;
  }

  if (shape === 'cube40') {
    const startX = Math.max(0, Math.min(tx - 4, BOARD_SIZE - 8));
    const startY = Math.max(0, Math.min(ty - 4, BOARD_SIZE - 8));
    for (let px = startX; px < startX + 8; px++) {
      for (let py = startY; py < startY + 8; py++) addTile(px, py);
    }
    return tiles;
  }

  // 3. 20 呎方形 Cube（Entangle）：4×4 格區域
  if (shape === 'cube20') {
    const startX = Math.min(tx, BOARD_SIZE - 4);
    const startY = Math.min(ty, BOARD_SIZE - 4);
    for (let px = startX; px < startX + 4; px++) {
      for (let py = startY; py < startY + 4; py++) {
        addTile(px, py);
      }
    }
    return tiles;
  }

  if (shape === 'radius20') {
    const startX = Math.max(0, Math.min(tx - 4, BOARD_SIZE - 8));
    const startY = Math.max(0, Math.min(ty - 4, BOARD_SIZE - 8));
    for (let px = startX; px < startX + 8; px++) {
      for (let py = startY; py < startY + 8; py++) addTile(px, py);
    }
    return tiles;
  }

  if (shape === 'line30' || shape === 'line60' || shape === 'line100') {
    const dx = Math.sign(tx - caster.x);
    const dy = Math.sign(ty - caster.y);
    if (dx === 0 && dy === 0) return [];
    const length = shape === 'line30' ? 6 : shape === 'line60' ? 12 : 20;
    for (let step = 1; step <= length; step++) {
      const px = caster.x + dx * step;
      const py = caster.y + dy * step;
      if (px < 0 || px >= BOARD_SIZE || py < 0 || py >= BOARD_SIZE) break;
      if (isOpaquePillar(px, py)) break;
      addTile(px, py);
    }
    return tiles;
  }

  // 5. 10 呎半徑（Shatter）：以選定中心格展開 2-4-4-2 切角輪廓
  if (shape === 'radius10') {
    const startX = Math.max(0, Math.min(tx - 1, BOARD_SIZE - 4));
    const startY = Math.max(0, Math.min(ty - 1, BOARD_SIZE - 4));
    const rowWidths = [2, 4, 4, 2];
    for (let ry = 0; ry < 4; ry++) {
      const w = rowWidths[ry];
      const offset = w === 2 ? 1 : 0;
      for (let rx = offset; rx < offset + w; rx++) {
        addTile(startX + rx, startY + ry);
      }
    }
    return tiles;
  }

  // 6. 5 呎半徑（Moonbeam / Hail of Thorns / 祝福術 / 震地裂斬）：以選定格為起點展開 2×2 格
  const startX = Math.min(tx, BOARD_SIZE - 2);
  const startY = Math.min(ty, BOARD_SIZE - 2);
  for (let px = startX; px < startX + 2; px++) {
    for (let py = startY; py < startY + 2; py++) {
      addTile(px, py);
    }
  }
  return tiles;
}
