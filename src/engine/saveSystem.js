/**
 * 本地存檔系統（支援 3 組手動存檔槽 + 自動存檔）
 */

const PREFIX = 'medieval_heroes_save_v1_';

function getStorage(customStorage) {
  if (customStorage) return customStorage;
  if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  return null;
}

export function saveGame(slotId, state, customStorage) {
  const storage = getStorage(customStorage);
  if (!storage) return false;
  const hero = state.generals.find((g) => g.isProtagonist);
  const ownedCities = state.cities.filter((c) => c.factionId === 'player').length;
  const payload = {
    version: 1,
    savedAt: Date.now(),
    meta: {
      heroName: hero ? hero.name : '無名小卒',
      level: hero ? hero.level : 1,
      rankIndex: hero ? hero.rankIndex : 0,
      ownedCities,
      year: state.year,
      month: state.month,
      day: state.day,
      gold: state.gold,
    },
    state,
  };
  try {
    storage.setItem(PREFIX + slotId, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadGame(slotId, customStorage) {
  const storage = getStorage(customStorage);
  if (!storage) return null;
  try {
    const raw = storage.getItem(PREFIX + slotId);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.state ? parsed.state : null;
  } catch {
    return null;
  }
}

export function listSaveSlots(customStorage) {
  const storage = getStorage(customStorage);
  const slots = ['autosave', 'slot_1', 'slot_2', 'slot_3'];
  return slots.map((id) => {
    if (!storage) return { id, meta: null };
    try {
      const raw = storage.getItem(PREFIX + id);
      if (!raw) return { id, meta: null };
      const parsed = JSON.parse(raw);
      return { id, savedAt: parsed.savedAt, meta: parsed.meta || null };
    } catch {
      return { id, meta: null };
    }
  });
}

export function deleteSave(slotId, customStorage) {
  const storage = getStorage(customStorage);
  if (!storage) return;
  storage.removeItem(PREFIX + slotId);
}
