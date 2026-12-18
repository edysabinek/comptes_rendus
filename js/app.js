import { initAnalysis } from './analysis.js';
import { dateRange, filterByMonth, formatDayMonth, parseFRDate } from './dates.js';
import { byId, escapeHtml, notify, plural } from './dom.js';
import { generateExcel } from './excel.js';
import { parseSamsungNote } from './parser.js';
import { initShareDialog } from './share.js';
import { loadStore, openYear, saveJournal, saveThemes, store } from './store.js';
import { renderSummary } from './summary.js';
import { initThemes, renderThemes } from './themes.js';
import { validateSamsungNote } from './validator.js';

const noteInput = byId('noteInput');
const yearInput = byId('year');
const monthInput = byId('month');

function initTabs() {
  const tabs = [...document.querySelectorAll('[role="tab"]')];

  const select = tab => {
    tabs.forEach(other => {
      const selected = other === tab;
      other.setAttribute('aria-selected', String(selected));
      other.tabIndex = selected ? 0 : -1;
      byId(other.getAttribute('aria-controls')).hidden = !selected;
    });
  };

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', event => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      const next = tabs[(index + step + tabs.length) % tabs.length];
      select(next);
      next.focus();
    });
  });
}

function checkNotes() {
  const issues = validateSamsungNote(noteInput.value);
  byId('charCount').textContent = plural(noteInput.value.length, 'caractère');
  renderIssues(issues);
  return issues;
}

function renderIssues(issues) {
  const container = byId('syntaxErrorsReport');
  if (issues.length === 0) {
    container.innerHTML = '';
    return;
  }

  const errors = issues.filter(issue => issue.type === 'error');
  const warnings = issues.filter(issue => issue.type === 'warning');

  const list = (items, title) => items.length === 0 ? '' : `
    <h3>${title}</h3>
    <ul>
      ${items.map(issue => `
        <li>
          <strong>${escapeHtml(issue.day)}</strong> ${escapeHtml(issue.message)}
          <code>${escapeHtml(issue.line)}</code>
        </li>`).join('')}
    </ul>`;

  container.innerHTML = `
    <div class="issues ${errors.length ? 'has-errors' : ''}">
      ${list(errors, `${plural(errors.length, 'erreur')} à corriger avant d'enregistrer`)}
      ${list(warnings, `${plural(warnings.length, 'ligne')} à vérifier (n'empêche pas d'enregistrer)`)}
    </div>`;
}

/** Mois choisi (« 01 » à « 12 »), ou null après avoir renvoyé l'utilisateur au champ. */
function requireMonth() {
  if (monthInput.value) return monthInput.value;
  notify('Choisissez d\'abord le mois.', 'error');
  monthInput.focus();
  return null;
}

function saveNotes() {
  if (!noteInput.value.trim()) {
    notify('Collez vos notes avant d\'enregistrer.', 'error');
    noteInput.focus();
    return;
  }

  const issues = checkNotes();
  if (issues.some(issue => issue.type === 'error')) {
    notify('Rien n\'a été enregistré : corrigez les heures signalées.', 'error');
    return;
  }

  const month = requireMonth();
  if (!month) return;

  const entries = parseSamsungNote(noteInput.value.trim(), store.year, month);
  if (entries.length === 0) {
    notify('Aucune activité reconnue dans ces notes.', 'error');
    return;
  }

  // Réenregistrer une semaine corrigée remplace l'ancienne version
  const { first, last } = dateRange(entries);
  const otherDays = store.journal.filter(entry => {
    const date = parseFRDate(entry.Date);
    return date < first || date > last;
  });
  store.journal = [...otherDays, ...entries].sort((a, b) => parseFRDate(a.Date) - parseFRDate(b.Date));
  saveJournal();

  const [from, to] = [formatDayMonth(first), formatDayMonth(last)];
  renderSummary(byId('weeklySummary'), entries, from === to ? `Bilan du ${from}` : `Bilan du ${from} au ${to}`);
  notify(`${plural(entries.length, 'activité')} enregistrée${entries.length > 1 ? 's' : ''}.`);
}

async function exportExcel(entries, label, type) {
  if (entries.length === 0) {
    notify('Aucune note enregistrée sur cette période.', 'error');
    return;
  }
  try {
    await generateExcel(entries, label, store.themes, type);
    notify('Fichier Excel téléchargé.');
  } catch (error) {
    console.error(error);
    notify('Le fichier Excel n\'a pas pu être créé.', 'error');
  }
}

function exportMonth() {
  const month = requireMonth();
  if (month) exportExcel(filterByMonth(store.journal, store.year, Number(month)), `${month}-${store.year}`, 'monthly');
}

function downloadBackup() {
  const now = new Date().toISOString();
  const backup = { journal: store.journal, themes: store.themes, year: store.year, exportDate: now };
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `journal_backup_${store.year}_${now.split('T')[0]}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

async function restoreBackup(event) {
  const [file] = event.target.files;
  if (!file) return;

  try {
    const backup = JSON.parse(await file.text());
    if (!Array.isArray(backup.journal)) throw new TypeError('Sauvegarde sans journal');

    const year = backup.year || store.year;
    const date = new Date(backup.exportDate).toLocaleDateString('fr-FR');
    if (!confirm(`Restaurer la sauvegarde du ${date} ?\nElle remplacera vos notes de ${year} et vos sujets de prière.`)) return;

    store.year = year;
    store.journal = backup.journal;
    store.themes = backup.themes || [];
    saveJournal();
    saveThemes();
    yearInput.value = year;
    renderThemes();
    notify('Sauvegarde restaurée.');
  } catch (error) {
    console.error(error);
    notify('Ce fichier n\'est pas une sauvegarde valide.', 'error');
  } finally {
    event.target.value = '';
  }
}

loadStore();
yearInput.value = store.year;

initTabs();
initThemes();
initAnalysis();
initShareDialog();

yearInput.addEventListener('change', () => {
  const year = Number.parseInt(yearInput.value, 10);
  if (year) openYear(year);
  else yearInput.value = store.year;
});

noteInput.addEventListener('input', checkNotes);
byId('clearBtn').addEventListener('click', () => {
  noteInput.value = '';
  checkNotes();
  noteInput.focus();
});

byId('saveBtn').addEventListener('click', saveNotes);
byId('generateMonthBtn').addEventListener('click', exportMonth);
byId('generateYearBtn').addEventListener('click', () => exportExcel(store.journal, String(store.year), 'yearly'));
byId('backupBtn').addEventListener('click', downloadBackup);
byId('restoreBtn').addEventListener('click', () => byId('restoreFile').click());
byId('restoreFile').addEventListener('change', restoreBackup);
