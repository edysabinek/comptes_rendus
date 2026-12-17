import { countChapters, countPages } from './parser.js';
import { dateRange, parseFRDate } from './dates.js';

const sum = (list, value) => list.reduce((total, item) => total + value(item), 0);
const minutesOf = list => sum(list, entry => entry.Duree_minutes || 0);

/** Totaux d'une période, utilisés à la fois par le tableau affiché et par le message partagé. */
export function computeBilan(entries) {
  const done = entries
    .filter(entry => entry.Accomplie === 1)
    .sort((a, b) => parseFRDate(a.Date) - parseFRDate(b.Date));
  const only = (...activities) => done.filter(entry => activities.includes(entry.Activité));

  const lb = only('LB');
  const ps = only('PS', 'ADG');
  const rdqd = only('RDQD');
  const peg = done.filter(entry => entry.Activité.startsWith('PEG'));
  const llc = only('LLC');
  const traites = only('Traités');

  return {
    ...dateRange(entries),
    lb: { entries: lb, chapters: sum(lb, entry => countChapters(entry.Commentaire)), minutes: minutesOf(lb) },
    ps: { count: ps.length, minutes: minutesOf(ps) },
    rdqd: { count: rdqd.length, minutes: minutesOf(rdqd) },
    peg: { count: peg.length, minutes: minutesOf(peg) },
    llc: {
      pages: sum(llc, entry => countPages(entry.Commentaire)),
      minutes: minutesOf(llc),
      books: groupBooks(only('Livre'), llc)
    },
    ev: { minutes: minutesOf(only('EV')) },
    traites: { count: sum(traites, entry => entry.Traites || 0), titles: groupTraites(traites) },
    partialFasts: only('JP').map(entry => entry.Date),
    fullFasts: only('JC').map(entry => entry.Date)
  };
}

/** Les pages (LLC) et le titre (Livre) sont sur deux lignes de la note : la date les relie. */
function groupBooks(books, readings) {
  const pagesByDate = new Map();
  readings.forEach(({ Date: date, Commentaire }) => {
    pagesByDate.set(date, (pagesByDate.get(date) || 0) + countPages(Commentaire));
  });

  const pagesByTitle = new Map();
  books.forEach(({ Date: date, Commentaire }) => {
    const title = Commentaire?.trim();
    if (!title) return;
    pagesByTitle.set(title, (pagesByTitle.get(title) || 0) + (pagesByDate.get(date) || 0));
    pagesByDate.delete(date);
  });
  return [...pagesByTitle].map(([title, pages]) => ({ title, pages }));
}

function groupTraites(traites) {
  const counts = new Map();
  traites.flatMap(entry => entry.Libelles || []).forEach(({ name, count }) => {
    counts.set(name, (counts.get(name) || 0) + count);
  });
  return [...counts].map(([name, count]) => ({ name, count }));
}

/** Temps de prière par sujet suivi, du plus prié au moins prié. */
export function prayerTopics(entries, themes) {
  const prayers = entries.filter(entry => entry.Activité === 'PS' && entry.Accomplie === 1 && entry.Commentaire);
  return themes
    .map(({ name, color }) => {
      const matching = prayers.filter(entry => entry.Commentaire.toLowerCase().includes(name.toLowerCase()));
      return { name, color, count: matching.length, minutes: minutesOf(matching) };
    })
    .filter(topic => topic.count > 0)
    .sort((a, b) => b.minutes - a.minutes);
}
