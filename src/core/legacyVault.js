import { EQUIPMENT_ITEMS } from '../data/items.js';

const STORAGE_KEY = 'shadow_dungeon_legacy_vault_v1';
const MAX_VAULT_ITEMS = 12;

function normalizeVaultItem(item) {
  const template = EQUIPMENT_ITEMS.find(candidate => candidate.id === item?.id);
  if (!template || typeof item.uid !== 'string' || !item.uid) {
    throw new TypeError('傳承寶庫包含無效的裝備資料。');
  }
  return { ...structuredClone(template), uid: item.uid };
}

function getStorage() {
  if (!globalThis.localStorage) {
    throw new Error('此環境不支援 localStorage，無法使用公會傳承寶庫。');
  }
  return globalThis.localStorage;
}

export function loadVaultItems() {
  const raw = getStorage().getItem(STORAGE_KEY);
  if (raw === null) return [];

  let items;
  try {
    items = JSON.parse(raw);
  } catch (error) {
    throw new Error(`傳承寶庫資料無法讀取：${error.message}`);
  }
  if (!Array.isArray(items) || items.length > MAX_VAULT_ITEMS) {
    throw new TypeError('傳承寶庫資料格式無效。');
  }
  return items
    .filter(item => EQUIPMENT_ITEMS.some(candidate => candidate.id === item?.id))
    .map(normalizeVaultItem);
}

export function saveItemsToVault(selectedItems) {
  if (!Array.isArray(selectedItems) || selectedItems.length > 2) {
    throw new RangeError('每次通關最多可存入 2 件傳承裝備。');
  }
  const currentItems = loadVaultItems();
  const existingUids = new Set(currentItems.map(item => item.uid));
  const selectedByUid = new Map(selectedItems.map(item => {
    const normalized = normalizeVaultItem(item);
    return [normalized.uid, normalized];
  }));
  const additions = [...selectedByUid.values()].filter(item => !existingUids.has(item.uid));
  if (currentItems.length + additions.length > MAX_VAULT_ITEMS) {
    throw new RangeError(`傳承寶庫最多保存 ${MAX_VAULT_ITEMS} 件裝備。`);
  }
  const updatedItems = [...currentItems, ...structuredClone(additions)];
  getStorage().setItem(STORAGE_KEY, JSON.stringify(updatedItems));
  return updatedItems;
}

export function removeVaultItem(uid) {
  if (typeof uid !== 'string' || !uid) {
    throw new TypeError('移除傳承裝備需要有效的 UID。');
  }
  const updatedItems = loadVaultItems().filter(item => item.uid !== uid);
  getStorage().setItem(STORAGE_KEY, JSON.stringify(updatedItems));
  return updatedItems;
}
