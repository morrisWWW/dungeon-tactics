export const CONDITION_DEFINITIONS = [
  { id: 'blinded', name: '目盲', icon: 'fa-eye-slash', color: 'text-violet-200 border-violet-400' },
  { id: 'charmed', name: '魅惑', icon: 'fa-heart', color: 'text-pink-200 border-pink-400' },
  { id: 'deafened', name: '耳聾', icon: 'fa-ear-deaf', color: 'text-slate-200 border-slate-400' },
  { id: 'exhaustion', name: '力竭', icon: 'fa-battery-quarter', color: 'text-orange-200 border-orange-400' },
  { id: 'frightened', name: '恐懼', icon: 'fa-face-grimace', color: 'text-purple-200 border-purple-400' },
  { id: 'grappled', name: '擒抱', icon: 'fa-hand', color: 'text-amber-200 border-amber-400' },
  { id: 'incapacitated', name: '失能', icon: 'fa-ban', color: 'text-rose-200 border-rose-400' },
  { id: 'invisible', name: '隱形', icon: 'fa-eye', color: 'text-sky-200 border-sky-400' },
  { id: 'paralyzed', name: '麻痺', icon: 'fa-bolt', color: 'text-fuchsia-200 border-fuchsia-400' },
  { id: 'petrified', name: '石化', icon: 'fa-gem', color: 'text-stone-200 border-stone-400' },
  { id: 'poisoned', name: '中毒', icon: 'fa-skull-crossbones', color: 'text-lime-200 border-lime-400' },
  { id: 'prone', name: '倒地', icon: 'fa-person-falling', color: 'text-emerald-200 border-emerald-400' },
  { id: 'restrained', name: '束縛', icon: 'fa-link', color: 'text-yellow-200 border-yellow-400' },
  { id: 'stunned', name: '震懾', icon: 'fa-burst', color: 'text-cyan-200 border-cyan-400' },
  { id: 'unconscious', name: '昏迷', icon: 'fa-bed', color: 'text-rose-200 border-rose-400' }
];

const CONDITION_STATUS_IDS = {
  blinded: ['blinded'],
  charmed: ['charmed'],
  deafened: ['deafened'],
  frightened: ['frightened', 'fear'],
  grappled: ['grappled'],
  invisible: ['invisibility', 'invisible'],
  paralyzed: ['paralyzed'],
  petrified: ['petrified'],
  poisoned: ['poisoned'],
  prone: ['prone', 'grease_prone'],
  restrained: ['restrained', 'webbed'],
  stunned: ['stunned'],
  unconscious: ['unconscious', 'sleep']
};

function getExhaustion(unit) {
  return unit?.exhaustion ?? unit?.exhaustionLevel ?? 0;
}

function hasDirectCondition(unit, condition) {
  if (!unit) return false;
  if (condition === 'exhaustion') return getExhaustion(unit) > 0;
  const ids = CONDITION_STATUS_IDS[condition] || [condition];
  return (unit.statuses || []).some(status =>
    Boolean(status[condition]) || ids.includes(status.id)
  );
}

export function hasCondition(unit, condition) {
  if (hasDirectCondition(unit, condition)) return true;
  if (condition === 'prone') {
    return hasDirectCondition(unit, 'unconscious') ||
      (unit?.faction === 'player' && unit.hp <= 0);
  }
  if (condition === 'incapacitated') {
    return hasDirectCondition(unit, 'paralyzed') ||
      hasDirectCondition(unit, 'petrified') ||
      hasDirectCondition(unit, 'stunned') ||
      hasDirectCondition(unit, 'unconscious') ||
      (unit?.faction === 'player' && unit.hp <= 0);
  }
  if (condition === 'unconscious') {
    return unit?.faction === 'player' && unit.hp <= 0;
  }
  return false;
}

export function getUnitConditions(unit) {
  const conditions = CONDITION_DEFINITIONS
    .filter(condition => hasCondition(unit, condition.id))
    .map(condition => ({
      ...condition,
      ...(condition.id === 'exhaustion' ? { level: getExhaustion(unit) } : {})
    }));
  return conditions;
}

export function isMovementDisabled(unit) {
  return getExhaustion(unit) >= 5 ||
    hasCondition(unit, 'grappled') ||
    hasCondition(unit, 'restrained') ||
    hasCondition(unit, 'paralyzed') ||
    hasCondition(unit, 'petrified') ||
    hasCondition(unit, 'stunned') ||
    hasCondition(unit, 'unconscious') ||
    (unit?.statuses || []).some(status => status.rooted);
}

export function isIncapacitated(unit) {
  return hasCondition(unit, 'incapacitated');
}

export function getEffectiveSpeed(unit) {
  const movementBonus = (unit?.statuses || []).reduce((total, status) => total + (status.moveBonus || 0), 0);
  const movementPenalty = (unit?.statuses || []).reduce((total, status) => total + (status.movePenalty || 0), 0);
  const speedMultiplier = (unit?.statuses || []).reduce((mult, status) => mult * (status.speedMultiplier || 1), 1);
  const minSpeed = unit?.equipmentBonuses?.minMoveSpeed || 0;
  const baseMove = Math.max(unit?.move || 0, minSpeed);
  const adjustedSpeed = Math.max(0, Math.floor((baseMove + movementBonus - movementPenalty) * speedMultiplier));
  if (isMovementDisabled(unit)) return 0;
  return getExhaustion(unit) >= 2 ? Math.floor(adjustedSpeed / 2) : adjustedSpeed;
}

export function getEffectiveMaxHp(unit) {
  const statusMaxHpBonus = (unit?.statuses || []).reduce((total, status) => total + (status.maxHpBonus || 0), 0);
  const maxHp = Math.max(0, (unit?.maxHp || 0) + statusMaxHpBonus);
  return hasCondition(unit, 'exhaustion') && getExhaustion(unit) >= 4
    ? Math.max(1, Math.floor(maxHp / 2))
    : maxHp;
}

export function isProhibitedHarmfulTarget(attacker, target) {
  if (!hasCondition(attacker, 'charmed') || !target?.uid) return false;
  return (attacker.statuses || []).some(status =>
    (status.charmed || status.id === 'charmed') && status.sourceUid === target.uid
  );
}
