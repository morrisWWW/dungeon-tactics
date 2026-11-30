/** D&D 5e 擲骰與短暫等待。 */
let diceRollCount = 0;

export function rollDie(sides) {
  diceRollCount += 1;
  return Math.floor(Math.random() * sides) + 1;
}

export function getDiceRollCount() {
  return diceRollCount;
}

export function rollDiceSet(count, sides) {
  const rolls = [];
  let total = 0;
  for (let i = 0; i < Math.max(0, count); i++) {
    const v = rollDie(sides);
    rolls.push(v);
    total += v;
  }
  return { rolls, total };
}

export function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
