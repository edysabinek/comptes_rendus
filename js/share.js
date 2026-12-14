// share.js
// Génération des bilans formatés (Hebdomadaire / Mensuel) et modal de partage

import { parseFRDate } from './excel.js?v=20261214';
import { countChapters, countPages } from './parser.js?v=20261214';

const SHARE_SETTINGS_KEY = 'cr_share_settings';

const DEFAULT_SETTINGS = {
  userName: 'Sr Sabine 👩🏽‍🦱',
  objRdqd: '30',
  objPsHours: '38',
  objLb: '240',
  objJeune: '21'
};

const DAYS_FR = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const MONTHS_FR = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'
];

let currentShareEntries = [];

export function loadShareSettings() {
  try {
    const raw = localStorage.getItem(SHARE_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveShareSettings(settings) {
  localStorage.setItem(SHARE_SETTINGS_KEY, JSON.stringify(settings));
}

function formatFullDateFR(date) {
  const dayName = DAYS_FR[date.getDay()];
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dayName} ${dd}/${mm}/${yyyy}`;
}

function formatHoursMinutesPadded(minutes) {
  if (!minutes || minutes <= 0) return '00h00';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}h${String(m).padStart(2, '0')}`;
}

function formatHoursMinutesCompact(minutes) {
  if (!minutes || minutes <= 0) return '0h00';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}min`;
  return `${h}h${String(m).padStart(2, '0')}`;
}

function formatHoursMinutesWithMin(minutes) {
  if (!minutes || minutes <= 0) return '0h00min';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}min`;
  return `${h}h${String(m).padStart(2, '0')}min`;
}

/**
 * Extrait la plage de lecture biblique (ex: "Esd 7 - Neh 10" ou "2 Sam24 à 2 Chron 9")
 * à partir des commentaires LB triés chronologiquement.
 */
function extractBibleRange(lbEntries, separator = ' - ') {
  const refs = [];
  lbEntries.forEach(entry => {
    if (!entry.Commentaire) return;
    const parts = entry.Commentaire.split(/[,;]/).map(s => s.trim()).filter(Boolean);
    refs.push(...parts);
  });

  if (refs.length === 0) return '';
  if (refs.length === 1) return refs[0];

  const firstRef = refs[0];
  const lastRef = refs[refs.length - 1];

  const startPart = extractStartRef(firstRef);
  const endPart = extractEndRef(lastRef);

  if (startPart === endPart) return startPart;
  return `${startPart}${separator}${endPart}`;
}

function extractStartRef(ref) {
  const m = ref.match(/^(.+?)\s*(\d+)\s*[-‐‑‒–—]\s*\d+\s*$/);
  if (m) return `${m[1].trim()} ${m[2]}`;
  return ref.trim();
}

function extractEndRef(ref) {
  const m = ref.match(/^(.+?)\s*\d+\s*[-‐‑‒–—]\s*(\d+)\s*$/);
  if (m) return `${m[1].trim()} ${m[2]}`;
  return ref.trim();
}

/**
 * Regroupe les livres lus (Livre) et associe les pages LLC du même jour si disponibles.
 */
function extractBooksSummary(entries) {
  const booksOrder = [];
  const booksMap = new Map();

  // Pages par date pour associer aux livres lus ce jour-là
  const pagesByDate = new Map();
  entries.forEach(e => {
    if (e.Accomplie === 1 && e.Activité === 'LLC') {
      const p = countPages(e.Commentaire || '');
      pagesByDate.set(e.Date, (pagesByDate.get(e.Date) || 0) + p);
    }
  });

  // Éviter de compter deux fois les pages d'une même journée si un seul livre est mentionné ce jour-là
  const usedDates = new Set();

  entries.forEach(e => {
    if (e.Accomplie === 1 && e.Activité === 'Livre' && e.Commentaire) {
      const title = e.Commentaire.trim();
      if (!title) return;
      if (!booksMap.has(title)) {
        booksMap.set(title, { title, pages: 0 });
        booksOrder.push(title);
      }
      if (!usedDates.has(e.Date) && pagesByDate.has(e.Date)) {
        booksMap.get(title).pages += pagesByDate.get(e.Date);
        usedDates.add(e.Date);
      }
    }
  });

  return booksOrder.map(title => booksMap.get(title));
}

/**
 * Regroupe les jours de jeûne consécutifs par type (JP / JC) pour le bilan mensuel.
 * Ex: [{ count: 8, days: 1, type: 'partiel' }, { count: 1, days: 3, type: 'Complet' }]
 */
function groupFastingStreaks(entries) {
  const jpDates = new Set();
  const jcDates = new Set();

  entries.forEach(e => {
    if (e.Accomplie !== 1) return;
    if (e.Activité === 'JP') jpDates.add(e.Date);
    if (e.Activité === 'JC') jcDates.add(e.Date);
  });

  const computeStreaks = (dateSet) => {
    if (dateSet.size === 0) return [];
    const sorted = [...dateSet]
      .map(d => parseFRDate(d))
      .sort((a, b) => a - b);

    const streakLengths = [];
    let currentLen = 1;

    for (let i = 1; i < sorted.length; i++) {
      const diffDays = Math.round((sorted[i] - sorted[i - 1]) / 86400000);
      if (diffDays === 1) {
        currentLen += 1;
      } else if (diffDays > 1) {
        streakLengths.push(currentLen);
        currentLen = 1;
      }
    }
    streakLengths.push(currentLen);

    const freq = new Map();
    streakLengths.forEach(len => freq.set(len, (freq.get(len) || 0) + 1));
    return [...freq.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([days, count]) => ({ days, count }));
  };

  return {
    jpStreaks: computeStreaks(jpDates),
    jcStreaks: computeStreaks(jcDates)
  };
}

function formatFastingLine(count, days, isComplete) {
  const jeuneWord = count > 1 ? 'jeunes' : 'jeune';
  const jourWord = days > 1 ? 'jours' : 'jour';
  const typeWord = isComplete
    ? (days > 1 ? 'Complets' : 'Complet')
    : (days > 1 ? 'partiels' : 'partiel');
  return `- ${count} ${jeuneWord} de ${days} ${jourWord} ${typeWord}`;
}

export function computeShareData(entries) {
  const sorted = [...entries].sort((a, b) => parseFRDate(a.Date) - parseFRDate(b.Date));
  const dates = sorted.map(e => parseFRDate(e.Date));
  const minDate = dates.length ? new Date(Math.min(...dates)) : new Date();
  const maxDate = dates.length ? new Date(Math.max(...dates)) : new Date();

  let rdqd = 0;
  let psMinutes = 0;
  let pegMinutes = 0;
  let lbChapters = 0;
  let lbMinutes = 0;
  let llcPages = 0;
  let llcMinutes = 0;
  let evMinutes = 0;
  let traites = 0;
  const traiteLibellesMap = new Map();
  let jpCount = 0;
  let jcCount = 0;
  const lbEntries = [];

  sorted.forEach(e => {
    if (e.Accomplie !== 1) return;
    const mins = e.Duree_minutes || 0;

    if (e.Activité === 'RDQD') rdqd += 1;
    if (e.Activité === 'PS' || e.Activité === 'ADG') psMinutes += mins;
    if (e.Activité && e.Activité.startsWith('PEG')) pegMinutes += mins;
    if (e.Activité === 'LB') {
      lbChapters += countChapters(e.Commentaire || '');
      lbMinutes += mins;
      lbEntries.push(e);
    }
    if (e.Activité === 'LLC') {
      llcPages += countPages(e.Commentaire || '');
      llcMinutes += mins;
    }
    if (e.Activité === 'EV') evMinutes += mins;
    if (e.Activité === 'Traités') {
      traites += (e.Traites || 0);
      if (Array.isArray(e.Libelles)) {
        e.Libelles.forEach(item => {
          if (!item || !item.name) return;
          const key = item.name.trim();
          traiteLibellesMap.set(key, (traiteLibellesMap.get(key) || 0) + (item.count || 1));
        });
      }
    }
    if (e.Activité === 'JP') jpCount += 1;
    if (e.Activité === 'JC') jcCount += 1;
  });

  const books = extractBooksSummary(sorted);
  const fastingStreaks = groupFastingStreaks(sorted);
  const spanDays = Math.round((maxDate - minDate) / 86400000) + 1;
  const traiteLibelles = [...traiteLibellesMap.entries()].map(([name, count]) => ({ name, count }));

  return {
    minDate,
    maxDate,
    spanDays,
    rdqd,
    psMinutes,
    pegMinutes,
    lbChapters,
    lbMinutes,
    lbRangeWeekly: extractBibleRange(lbEntries, ' - '),
    lbRangeMonthly: extractBibleRange(lbEntries, ' à '),
    llcPages,
    llcMinutes,
    books,
    evMinutes,
    traites,
    traiteLibelles,
    jpCount,
    jcCount,
    fastingStreaks
  };
}

export function detectReportType(entries) {
  if (!entries || entries.length === 0) return 'weekly';
  const dates = entries.map(e => parseFRDate(e.Date));
  const minDate = Math.min(...dates);
  const maxDate = Math.max(...dates);
  const spanDays = Math.round((maxDate - minDate) / 86400000) + 1;
  return spanDays <= 8 ? 'weekly' : 'monthly';
}

export function formatShareMessage(entries, type, settings) {
  const data = computeShareData(entries);
  const userName = (settings.userName || '').trim();

  if (type === 'weekly') {
    const dateRange = `${formatFullDateFR(data.minDate)} à ${formatFullDateFR(data.maxDate)}`;
    const lbDetail = data.lbRangeWeekly
      ? `(${data.lbRangeWeekly}:  ${formatHoursMinutesCompact(data.lbMinutes)})`
      : `(${formatHoursMinutesCompact(data.lbMinutes)})`;

    const llcLines = data.books.length > 0
      ? data.books.map(b => `- ${b.title}${b.pages > 0 ? ` ${b.pages}p` : ''}`).join('\n')
      : (data.llcPages > 0 ? `- ${data.llcPages}p (${formatHoursMinutesCompact(data.llcMinutes)})` : '- Aucun');

    const jeuneText = settings.objJeune
      ? `${data.jcCount} jours complets / ${settings.objJeune}`
      : `${data.jcCount} jours complets${data.jpCount > 0 ? `, ${data.jpCount} partiels` : ''}`;

    const evText = data.evMinutes > 0 ? formatHoursMinutesCompact(data.evMinutes) : '0';
    const traitesDetail = data.traiteLibelles.length > 0
      ? ` (${data.traiteLibelles.map(l => `${l.name} *${l.count}`).join(', ')})`
      : '';

    const lines = [
      'Bilan Hebdomadaire',
      ...(userName ? [userName] : []),
      '',
      `🗓️ ${dateRange}`,
      '',
      `🔹 Rdqd :  ${data.rdqd}`,
      '',
      `🔹 PS  :  ${formatHoursMinutesPadded(data.psMinutes)}`,
      '',
      `🔹 PEG : ${formatHoursMinutesWithMin(data.pegMinutes)}`,
      '',
      `🔹 LB : ${data.lbChapters} chaps ${lbDetail}`,
      '',
      '🔹 LLC : ',
      llcLines,
      '',
      `🔷 Jeunes :  ${jeuneText}`,
      '',
      `🔷️ Évangélisation :  ${evText}`,
      '',
      `🔷️ Traités distribués :  ${data.traites}${traitesDetail}`
    ];

    return lines.join('\n');
  }

  // Monthly template
  const monthName = MONTHS_FR[data.maxDate.getMonth()] || '';
  const rdqdObj = settings.objRdqd ? `/${settings.objRdqd}` : '';
  const psObj = settings.objPsHours ? `/${settings.objPsHours}h` : '';
  const lbObj = settings.objLb ? `/${settings.objLb}` : '';
  const lbRangeLine = data.lbRangeMonthly ? `\n(${data.lbRangeMonthly})` : '';

  const llcHeader = data.llcPages > 0 || data.llcMinutes > 0
    ? `${data.llcPages} pages en ${formatHoursMinutesCompact(data.llcMinutes)}`
    : '0 page';
  const llcBooks = data.books.length > 0
    ? '\n' + data.books.map(b => `- ${b.title}`).join('\n')
    : '';

  const fastingLines = [];
  data.fastingStreaks.jpStreaks.forEach(s => {
    fastingLines.push(formatFastingLine(s.count, s.days, false));
  });
  data.fastingStreaks.jcStreaks.forEach(s => {
    fastingLines.push(formatFastingLine(s.count, s.days, true));
  });
  const fastingBlock = fastingLines.length > 0 ? '\n' + fastingLines.join('\n') : ' 0';

  const evText = data.evMinutes > 0 ? formatHoursMinutesCompact(data.evMinutes) : '0';
  const traitesDetail = data.traiteLibelles.length > 0
    ? ` (${data.traiteLibelles.map(l => `${l.name} *${l.count}`).join(', ')})`
    : '';

  const lines = [
    `Bilan ${monthName}`,
    ...(userName ? [userName] : []),
    '',
    `🔹 Rdqd :  ${data.rdqd}${rdqdObj}`,
    '',
    `🔹 PS  :  ${formatHoursMinutesPadded(data.psMinutes)}${psObj}`,
    '',
    `🔹 PEG : ${formatHoursMinutesWithMin(data.pegMinutes)}`,
    '',
    `🔹 LB : ${data.lbChapters}${lbObj}${lbRangeLine}`,
    '',
    `🔹 LLC : ${llcHeader}${llcBooks}`,
    '',
    `🔷 Jeunes : ${fastingBlock}`,
    '',
    `🔷️ Évangélisation : ${evText}`,
    '',
    `🔷 Traités distribués :   ${data.traites}${traitesDetail}`
  ];

  return lines.join('\n');
}

export function openShareModal(entries) {
  if (!entries || entries.length === 0) return;
  currentShareEntries = entries;

  const modal = document.getElementById('shareModal');
  if (!modal) return;

  const settings = loadShareSettings();
  const detectedType = detectReportType(entries);

  document.getElementById('shareUserName').value = settings.userName;
  document.getElementById('shareObjRdqd').value = settings.objRdqd;
  document.getElementById('shareObjPs').value = settings.objPsHours;
  document.getElementById('shareObjLb').value = settings.objLb;
  document.getElementById('shareObjJeune').value = settings.objJeune;

  setActiveReportType(detectedType);
  updateSharePreview();

  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
}

function getActiveReportType() {
  const activeBtn = document.querySelector('.share-type-btn.active');
  return activeBtn ? activeBtn.dataset.type : 'weekly';
}

function setActiveReportType(type) {
  document.querySelectorAll('.share-type-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.type === type);
  });
  const monthlyObjs = document.getElementById('shareMonthlyObjectives');
  const weeklyObjs = document.getElementById('shareWeeklyObjectives');
  if (monthlyObjs) monthlyObjs.style.display = type === 'monthly' ? 'grid' : 'none';
  if (weeklyObjs) weeklyObjs.style.display = type === 'weekly' ? 'grid' : 'none';
}

function readSettingsFromModal() {
  const settings = {
    userName: document.getElementById('shareUserName').value,
    objRdqd: document.getElementById('shareObjRdqd').value.trim(),
    objPsHours: document.getElementById('shareObjPs').value.trim(),
    objLb: document.getElementById('shareObjLb').value.trim(),
    objJeune: document.getElementById('shareObjJeune').value.trim()
  };
  saveShareSettings(settings);
  return settings;
}

function updateSharePreview() {
  const type = getActiveReportType();
  const settings = readSettingsFromModal();
  const preview = document.getElementById('shareMessagePreview');
  if (preview) {
    preview.value = formatShareMessage(currentShareEntries, type, settings);
  }
}

export function initializeShareModal() {
  const modal = document.getElementById('shareModal');
  if (!modal) return;

  const closeModal = () => {
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  };

  document.getElementById('closeShareModalBtn')?.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  document.querySelectorAll('.share-type-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      setActiveReportType(btn.dataset.type);
      updateSharePreview();
    });
  });

  ['shareUserName', 'shareObjRdqd', 'shareObjPs', 'shareObjLb', 'shareObjJeune'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', updateSharePreview);
  });

  const feedbackEl = document.getElementById('shareFeedback');
  const showFeedback = (msg) => {
    if (!feedbackEl) return;
    feedbackEl.textContent = msg;
    feedbackEl.classList.add('visible');
    setTimeout(() => feedbackEl.classList.remove('visible'), 2500);
  };

  document.getElementById('copyShareBtn')?.addEventListener('click', async () => {
    const text = document.getElementById('shareMessagePreview')?.value || '';
    try {
      await navigator.clipboard.writeText(text);
      showFeedback('✓ Message copié dans le presse-papiers !');
    } catch {
      const textarea = document.getElementById('shareMessagePreview');
      textarea?.select();
      document.execCommand('copy');
      showFeedback('✓ Message copié !');
    }
  });

  document.getElementById('whatsappShareBtn')?.addEventListener('click', () => {
    const text = document.getElementById('shareMessagePreview')?.value || '';
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  });

  document.getElementById('emailShareBtn')?.addEventListener('click', () => {
    const text = document.getElementById('shareMessagePreview')?.value || '';
    const firstLine = text.split('\n')[0] || 'Bilan';
    const url = `mailto:?subject=${encodeURIComponent(firstLine)}&body=${encodeURIComponent(text)}`;
    window.location.href = url;
  });

  const nativeBtn = document.getElementById('nativeShareBtn');
  if (nativeBtn) {
    if (!navigator.share) {
      nativeBtn.style.display = 'none';
    } else {
      nativeBtn.addEventListener('click', async () => {
        const text = document.getElementById('shareMessagePreview')?.value || '';
        const firstLine = text.split('\n')[0] || 'Bilan';
        try {
          await navigator.share({ title: firstLine, text });
        } catch (err) {
          if (err.name !== 'AbortError') {
            showFeedback('Impossible d’ouvrir le partage système.');
          }
        }
      });
    }
  }
}
