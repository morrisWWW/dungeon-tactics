import { HERO_TEMPLATES } from '../data/heroes.js';
import { resolvePortraitConfig } from '../ui/pixelPortraits.js';

const STORAGE_KEY = 'shadow_dungeon_custom_heroes_v1';
const SLOT_ID_PATTERN = /::slot-(\d+)$/;

export function getBaseHeroId(heroId) {
  return String(heroId).replace(SLOT_ID_PATTERN, '');
}

export function createHeroSlotId(heroId, slotIndex) {
  if (typeof heroId !== 'string' || !Number.isInteger(slotIndex) || slotIndex < 0) {
    throw new TypeError('建立冒險者欄位需要有效角色編號與欄位索引。');
  }
  return `${getBaseHeroId(heroId)}::slot-${slotIndex}`;
}

function getStorage() {
  if (!globalThis.localStorage) {
    throw new Error('此環境不支援 localStorage，無法保存自訂冒險者。');
  }
  return globalThis.localStorage;
}

function validateHero(hero) {
  return hero && typeof hero.id === 'string' && hero.id.startsWith('custom_') &&
    typeof hero.name === 'string' && typeof hero.classId === 'string' &&
    typeof hero.maxHp === 'number' && typeof hero.ac === 'number' &&
    Array.isArray(hero.skills) && Array.isArray(hero.defaultSkills);
}

export function loadCustomHeroes() {
  const raw = getStorage().getItem(STORAGE_KEY);
  if (raw === null) return [];

  let heroes;
  try {
    heroes = JSON.parse(raw);
  } catch (error) {
    throw new Error(`自訂角色名冊無法讀取：${error.message}`);
  }
  if (!Array.isArray(heroes) || heroes.some(hero => !validateHero(hero))) {
    throw new TypeError('自訂角色名冊資料格式無效。');
  }
  return heroes.map(hero => ({
    ...hero,
    portraitConfig: resolvePortraitConfig(hero)
  }));
}

export function saveCustomHero(hero) {
  if (!validateHero(hero)) throw new TypeError('自訂冒險者資料格式無效。');
  const heroes = loadCustomHeroes();
  if (heroes.some(existing => existing.id === hero.id)) {
    throw new RangeError(`自訂角色已存在：${hero.id}`);
  }
  const normalized = structuredClone(hero);
  normalized.portraitConfig = resolvePortraitConfig(normalized);
  heroes.push(normalized);
  getStorage().setItem(STORAGE_KEY, JSON.stringify(heroes));
  return heroes;
}

export function deleteCustomHero(heroId) {
  if (typeof heroId !== 'string' || !heroId.startsWith('custom_')) {
    throw new TypeError('刪除自訂角色需要有效的角色編號。');
  }
  const heroes = loadCustomHeroes().filter(hero => hero.id !== heroId);
  getStorage().setItem(STORAGE_KEY, JSON.stringify(heroes));
  return heroes;
}

export function getHeroTemplate(heroId) {
  const baseId = getBaseHeroId(heroId);
  const hero = HERO_TEMPLATES.find(candidate => candidate.id === baseId) ||
    loadCustomHeroes().find(candidate => candidate.id === baseId) ||
    null;
  if (!hero || hero.id === heroId) return hero;
  return {
    ...hero,
    id: heroId,
    classId: hero.classId || hero.id,
    sourceHeroId: hero.id
  };
}
