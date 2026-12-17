// Tout reste dans le navigateur : un journal par année, et la liste des sujets de prière.

export const store = {
  year: new Date().getFullYear(),
  journal: [],
  themes: []
};

function read(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Array.isArray(value) ? value : [];
  } catch (error) {
    console.error(`Données illisibles : ${key}`, error);
    return [];
  }
}

export const readJournal = year => read(`journal_${year}`);

export function openYear(year) {
  store.year = year;
  store.journal = readJournal(year);
}

export function loadStore() {
  openYear(store.year);
  store.themes = read('prayer_themes');
}

export const saveJournal = () => localStorage.setItem(`journal_${store.year}`, JSON.stringify(store.journal));
export const saveThemes = () => localStorage.setItem('prayer_themes', JSON.stringify(store.themes));
