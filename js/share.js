import { computeBilan } from './bilan.js';
import { DAYS, MONTHS, dateRange, daysBetween, formatDate, parseFRDate } from './dates.js';
import { byId } from './dom.js';

const SETTINGS_KEY = 'cr_share_settings';
const DEFAULT_SETTINGS = {
  userName: 'Sr Sabine 👩🏽‍🦱',
  objRdqd: '30',
  objPsHours: '38',
  objLb: '240',
  objJeune: '21'
};

const FIELDS = {
  userName: 'shareUserName',
  objRdqd: 'shareObjRdqd',
  objPsHours: 'shareObjPs',
  objLb: 'shareObjLb',
  objJeune: 'shareObjJeune'
};

let sharedEntries = [];

function loadSettings() {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY)) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

const pad = n => String(n).padStart(2, '0');

/** 45 → « 45min », 90 → « 1h30 » ; `suffix` ajoute « min » après les minutes. */
function hours(minutes, suffix = '') {
  if (!minutes) return `0h00${suffix}`;
  const h = Math.floor(minutes / 60);
  return h ? `${h}h${pad(minutes % 60)}${suffix}` : `${minutes}min`;
}

const paddedHours = minutes => `${pad(Math.floor(minutes / 60))}h${pad(minutes % 60)}`;
const longDate = date => `${DAYS[date.getDay()]} ${formatDate(date)}`;
const goal = (value, unit = '') => (value ? `/${value}${unit}` : '');

/** « Genèse 1-3 » puis « Exode 1-5 » donnent « Genèse 1 - Exode 5 » */
function bibleRange(readings, separator) {
  const refs = readings
    .flatMap(entry => (entry.Commentaire || '').split(/[,;]/))
    .map(ref => ref.trim())
    .filter(Boolean);
  if (refs.length < 2) return refs[0] || '';

  const chapters = /^(.+?)\s*(\d+)\s*[-‐‑‒–—]\s*(\d+)$/;
  const start = refs[0].replace(chapters, '$1 $2');
  const end = refs.at(-1).replace(chapters, '$1 $3');
  return start === end ? start : start + separator + end;
}

/** Nombre de jeûnes par durée : trois jours de suite comptent pour un jeûne de 3 jours. */
function fastingLines(dates, kind) {
  const days = [...new Set(dates)].map(parseFRDate).sort((a, b) => a - b);
  const streaks = [];
  days.forEach((day, i) => {
    if (i > 0 && daysBetween(days[i - 1], day) === 1) streaks[streaks.length - 1] += 1;
    else streaks.push(1);
  });

  return [...new Set(streaks)].sort((a, b) => a - b).map(length => {
    const count = streaks.filter(streak => streak === length).length;
    const s = length > 1 ? 's' : '';
    return `- ${count} jeûne${count > 1 ? 's' : ''} de ${length} jour${s} ${kind}${s}`;
  });
}

function traitesText({ count, titles }) {
  const list = titles.map(title => `${title.name} ×${title.count}`).join(', ');
  return list ? `${count} (${list})` : `${count}`;
}

function weeklyMessage(bilan, settings) {
  const { lb, llc } = bilan;
  const range = bibleRange(lb.entries, ' - ');

  let books = ['- Aucun'];
  if (llc.books.length) books = llc.books.map(({ title, pages }) => `- ${title}${pages ? ` ${pages}p` : ''}`);
  else if (llc.pages) books = [`- ${llc.pages}p (${hours(llc.minutes)})`];

  let fasts = `${bilan.fullFasts.length} jours complets`;
  if (settings.objJeune) fasts += ` / ${settings.objJeune}`;
  else if (bilan.partialFasts.length) fasts += `, ${bilan.partialFasts.length} partiels`;

  return [
    ['Bilan Hebdomadaire', settings.userName.trim()].filter(Boolean).join('\n'),
    `🗓️ ${longDate(bilan.first)} à ${longDate(bilan.last)}`,
    `🔹 RDQD : ${bilan.rdqd.count}`,
    `🔹 PS : ${paddedHours(bilan.ps.minutes)}`,
    `🔹 PEG : ${hours(bilan.peg.minutes, 'min')}`,
    `🔹 LB : ${lb.chapters} chaps (${range ? `${range} : ` : ''}${hours(lb.minutes)})`,
    ['🔹 LLC :', ...books].join('\n'),
    `🔷 Jeûnes : ${fasts}`,
    `🔷 Évangélisation : ${bilan.ev.minutes ? hours(bilan.ev.minutes) : '0'}`,
    `🔷 Traités distribués : ${traitesText(bilan.traites)}`
  ].join('\n\n');
}

function monthlyMessage(bilan, settings) {
  const { lb, llc } = bilan;
  const range = bibleRange(lb.entries, ' à ');
  const fasts = [...fastingLines(bilan.partialFasts, 'partiel'), ...fastingLines(bilan.fullFasts, 'complet')];

  return [
    [`Bilan ${MONTHS[bilan.last.getMonth()]}`, settings.userName.trim()].filter(Boolean).join('\n'),
    `🔹 RDQD : ${bilan.rdqd.count}${goal(settings.objRdqd)}`,
    `🔹 PS : ${paddedHours(bilan.ps.minutes)}${goal(settings.objPsHours, 'h')}`,
    `🔹 PEG : ${hours(bilan.peg.minutes, 'min')}`,
    `🔹 LB : ${lb.chapters}${goal(settings.objLb)}${range ? `\n(${range})` : ''}`,
    [
      `🔹 LLC : ${llc.pages || llc.minutes ? `${llc.pages} pages en ${hours(llc.minutes)}` : '0 page'}`,
      ...llc.books.map(book => `- ${book.title}`)
    ].join('\n'),
    fasts.length ? ['🔷 Jeûnes :', ...fasts].join('\n') : '🔷 Jeûnes : 0',
    `🔷 Évangélisation : ${bilan.ev.minutes ? hours(bilan.ev.minutes) : '0'}`,
    `🔷 Traités distribués : ${traitesText(bilan.traites)}`
  ].join('\n\n');
}

export function buildMessage(entries, type, settings) {
  const bilan = computeBilan(entries);
  return type === 'weekly' ? weeklyMessage(bilan, settings) : monthlyMessage(bilan, settings);
}

// Pas de lien wa.me : sa redirection remplace les émojis par des « � »
export const whatsappUrl = text => `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;

const selectedType = () => document.querySelector('input[name="reportType"]:checked').value;

function updatePreview() {
  const settings = Object.fromEntries(
    Object.entries(FIELDS).map(([key, id]) => [key, byId(id).value])
  );
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));

  const type = selectedType();
  byId('weeklyGoals').hidden = type !== 'weekly';
  byId('monthlyGoals').hidden = type !== 'monthly';
  byId('shareMessage').value = buildMessage(sharedEntries, type, settings);
}

export function openShareDialog(entries) {
  sharedEntries = entries;

  const settings = loadSettings();
  Object.entries(FIELDS).forEach(([key, id]) => { byId(id).value = settings[key]; });

  const { first, last } = dateRange(entries);
  const type = daysBetween(first, last) < 8 ? 'weekly' : 'monthly';
  document.querySelector(`input[name="reportType"][value="${type}"]`).checked = true;

  updatePreview();
  byId('shareFeedback').textContent = '';
  byId('shareDialog').showModal();
  byId('shareMessage').scrollTop = 0;
}

export function initShareDialog() {
  const dialog = byId('shareDialog');
  const message = byId('shareMessage');
  const feedback = byId('shareFeedback');
  const subject = () => message.value.split('\n')[0] || 'Bilan';

  byId('closeShare').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });

  document.querySelectorAll('input[name="reportType"]').forEach(radio => radio.addEventListener('change', updatePreview));
  Object.values(FIELDS).forEach(id => byId(id).addEventListener('input', updatePreview));

  byId('whatsappBtn').addEventListener('click', () => {
    window.open(whatsappUrl(message.value), '_blank', 'noopener');
  });

  byId('copyBtn').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(message.value);
      feedback.textContent = 'Message copié.';
    } catch {
      message.select();
      feedback.textContent = 'Copie impossible : le texte est sélectionné, copiez-le à la main.';
    }
  });

  byId('emailBtn').addEventListener('click', () => {
    const body = message.value.replace(/\n/g, '\r\n');
    window.location.href = `mailto:?subject=${encodeURIComponent(subject())}&body=${encodeURIComponent(body)}`;
  });

  const nativeBtn = byId('nativeShareBtn');
  nativeBtn.hidden = !navigator.share;
  nativeBtn.addEventListener('click', async () => {
    try {
      await navigator.share({ title: subject(), text: message.value });
    } catch (error) {
      if (error.name !== 'AbortError') feedback.textContent = 'Le partage n\'a pas pu s\'ouvrir.';
    }
  });
}
