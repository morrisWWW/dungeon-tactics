/** 裝備與戰鬥消耗品資料（橋接至 DMG 魔法裝備庫 src/data/magicItems.js）。 */
import {
  EQUIPMENT_SLOT_KEYS,
  MAGIC_CONSUMABLES,
  MAGIC_EQUIPMENT_ITEMS,
  canItemFitInSlot,
  countAttunedItems,
  createMagicItemInstance,
  formatMagicItemBonuses,
  getMagicEquipmentBonuses,
  getRarityBadgeClass,
  getRarityLabel,
  normalizeEquipmentSlots,
  rechargeItemOnLongRest,
  rollMagicLootPool,
  rollShopInventory
} from './magicItems.js';

export const EQUIPMENT_ITEMS = MAGIC_EQUIPMENT_ITEMS;
export const CONSUMABLES = MAGIC_CONSUMABLES;

export {
  EQUIPMENT_SLOT_KEYS,
  canItemFitInSlot,
  countAttunedItems,
  getRarityLabel,
  getRarityBadgeClass,
  normalizeEquipmentSlots,
  rechargeItemOnLongRest,
  rollShopInventory
};

export function rollLootPool(act, rarityBias, count = 3) {
  return rollMagicLootPool(act, rarityBias, count);
}

export function createItemInstance(item, source = 'loot') {
  return createMagicItemInstance(item, source);
}

export function getEquipmentBonuses(equipment = {}, context = {}) {
  return getMagicEquipmentBonuses(equipment, context);
}

export function formatItemBonuses(item) {
  return formatMagicItemBonuses(item);
}
