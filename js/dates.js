// Les entrées du journal portent une date « JJ/MM/AAAA », les champs <input type="date"> « AAAA-MM-JJ ».

export const DAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
export const MONTHS = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'
];

const DAY_MS = 86400000;
const pad = n => String(n).padStart(2, '0');

export function parseFRDate(text) {
  const [day, month, year] = text.split('/');
  return new Date(year, month - 1, day);
}

export const formatDayMonth = date => `${pad(date.getDate())}/${pad(date.getMonth() + 1)}`;
export const formatDate = date => `${formatDayMonth(date)}/${date.getFullYear()}`;
export const isoToFR = iso => iso.split('-').reverse().join('/');

// Arrondi nécessaire : un jour de changement d'heure ne dure pas 24 h
export const daysBetween = (from, to) => Math.round((to - from) / DAY_MS);

export function dateRange(entries) {
  const dates = entries.map(entry => parseFRDate(entry.Date));
  return { first: new Date(Math.min(...dates)), last: new Date(Math.max(...dates)) };
}

export function filterByMonth(entries, year, month) {
  return entries.filter(({ Date: date }) => {
    const [, m, y] = date.split('/').map(Number);
    return y === year && m === month;
  });
}

export function filterBetween(entries, startISO, endISO) {
  return entries.filter(({ Date: date }) => {
    const iso = date.split('/').reverse().join('-');
    return iso >= startISO && iso <= endISO;
  });
}

export function formatDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return rest ? `${rest}\u00a0min` : '0\u00a0h';
  return rest ? `${hours}\u00a0h\u00a0${pad(rest)}` : `${hours}\u00a0h`;
}
