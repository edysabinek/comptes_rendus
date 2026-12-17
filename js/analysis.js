import { prayerTopics } from './bilan.js';
import { MONTHS, dateRange, filterBetween, filterByMonth, formatDayMonth, formatDuration, isoToFR, parseFRDate } from './dates.js';
import { byId, emptyState, escapeHtml, plural, readPeriod } from './dom.js';
import { readJournal, store } from './store.js';
import { renderSummary } from './summary.js';

let chart = null;

function showPeriodSummary() {
  const period = readPeriod('customStartDate', 'customEndDate');
  if (!period) return;
  const title = `Bilan du ${isoToFR(period.start)} au ${isoToFR(period.end)}`;
  renderSummary(byId('customPeriodSummary'), filterBetween(store.journal, period.start, period.end), title);
}

function showYearSummary() {
  const year = Number.parseInt(byId('globalStatsYear').value, 10) || store.year;
  const entries = year === store.year ? store.journal : readJournal(year);

  let title = `Bilan ${year}`;
  if (entries.length) {
    const { first, last } = dateRange(entries);
    title += `, du ${formatDayMonth(first)} au ${formatDayMonth(last)}`;
  }
  renderSummary(byId('globalSummary'), entries, title);
}

function toggleYearSummary() {
  const container = byId('globalSummary');
  const button = byId('showGlobalStatsBtn');
  container.hidden = !container.hidden;
  button.textContent = container.hidden ? 'Afficher' : 'Masquer';
  button.setAttribute('aria-expanded', String(!container.hidden));
  if (!container.hidden) showYearSummary();
}

function showProclamations() {
  const period = readPeriod('impStartDate', 'impEndDate');
  if (!period) return;

  const search = byId('impThemeInput').value.trim().toLowerCase();
  const totals = new Map();

  filterBetween(store.journal, period.start, period.end)
    .filter(entry => ['Importunités', 'Proclamations'].includes(entry.Activité))
    .forEach(entry => {
      const name = (entry.Theme || entry.Commentaire || 'Sans thème').trim();
      const key = name.toLowerCase();
      if (search && key !== search) return;

      const total = totals.get(key) || { name, Importunités: 0, Proclamations: 0 };
      total[entry.Activité] += Number(entry.Nombre) || 0;
      totals.set(key, total);
    });

  const container = byId('impResults');
  if (totals.size === 0) {
    container.innerHTML = emptyState('Aucune importunité ni proclamation sur cette période.');
    return;
  }

  const rows = [...totals.values()]
    .map(item => ({ ...item, total: item.Importunités + item.Proclamations }))
    .sort((a, b) => b.total - a.total);
  const add = key => rows.reduce((sum, item) => sum + item[key], 0).toLocaleString('fr-FR');

  container.innerHTML = `
    <div class="report">
      <div class="report-head">
        <h3>Du ${isoToFR(period.start)} au ${isoToFR(period.end)}</h3>
      </div>
      <table class="numbers">
        <thead>
          <tr>
            <th scope="col">Thème</th>
            <th scope="col"><abbr title="Importunités">Imp.</abbr></th>
            <th scope="col"><abbr title="Proclamations">Procl.</abbr></th>
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(item => `
            <tr>
              <th scope="row">${escapeHtml(item.name)}</th>
              <td>${item.Importunités.toLocaleString('fr-FR')}</td>
              <td>${item.Proclamations.toLocaleString('fr-FR')}</td>
              <td>${item.total.toLocaleString('fr-FR')}</td>
            </tr>`).join('')}
        </tbody>
        <tfoot>
          <tr><th scope="row">Total</th><td>${add('Importunités')}</td><td>${add('Proclamations')}</td><td>${add('total')}</td></tr>
        </tfoot>
      </table>
    </div>`;
}

/** Entrées et libellé de la période choisie, ou null si les dates manquent. */
function selectedPeriod() {
  const now = new Date();
  switch (byId('analysisPeriod').value) {
    case 'week': {
      const first = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
      return { label: 'Sept derniers jours', entries: store.journal.filter(entry => parseFRDate(entry.Date) >= first) };
    }
    case 'month':
      return {
        label: `${MONTHS[now.getMonth()]} ${now.getFullYear()}`,
        entries: filterByMonth(store.journal, now.getFullYear(), now.getMonth() + 1)
      };
    case 'year':
      return { label: `Année ${store.year}`, entries: store.journal };
    default: {
      const period = readPeriod('prayerStartDate', 'prayerEndDate');
      return period && {
        label: `Du ${isoToFR(period.start)} au ${isoToFR(period.end)}`,
        entries: filterBetween(store.journal, period.start, period.end)
      };
    }
  }
}

function analyzeTopics() {
  const period = selectedPeriod();
  if (!period) return;

  const topics = prayerTopics(period.entries, store.themes);
  const container = byId('analysisResults');
  drawChart(topics);

  if (topics.length === 0) {
    const reason = store.themes.length ? 'Aucun sujet suivi sur cette période.' : 'Ajoutez d\'abord vos sujets dans l\'onglet Thèmes.';
    container.innerHTML = emptyState(reason);
    return;
  }

  const total = topics.reduce((sum, topic) => sum + topic.minutes, 0);
  const longest = topics[0].minutes || 1;

  container.innerHTML = `
    <h3>${escapeHtml(period.label)}</h3>
    <p class="hint">${formatDuration(total)} de prière sur ${plural(topics.length, 'sujet')}, soit ${formatDuration(Math.round(total / topics.length))} en moyenne par sujet.</p>
    <ul class="topics">
      ${topics.map(topic => `
        <li style="--color: ${escapeHtml(topic.color)}; --share: ${topic.minutes / longest}">
          <span>${escapeHtml(topic.name)}</span>
          <span class="topic-time">${formatDuration(topic.minutes)} <small>${topic.count} fois</small></span>
          <span class="bar"></span>
        </li>`).join('')}
    </ul>`;
}

function drawChart(topics) {
  chart?.destroy();
  chart = null;
  byId('chartBox').hidden = topics.length === 0;
  if (topics.length === 0 || !window.Chart) return;

  const total = topics.reduce((sum, topic) => sum + topic.minutes, 0) || 1;
  chart = new window.Chart(byId('themeChart'), {
    type: 'doughnut',
    data: {
      labels: topics.map(topic => topic.name),
      datasets: [{ data: topics.map(topic => topic.minutes), backgroundColor: topics.map(topic => topic.color) }]
    },
    options: {
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ({ parsed }) => ` ${formatDuration(parsed)} (${Math.round(parsed / total * 100)} %)`
          }
        }
      }
    }
  });
}

export function initAnalysis() {
  byId('globalStatsYear').value = store.year;
  byId('showCustomStatsBtn').addEventListener('click', showPeriodSummary);
  byId('showImpStatsBtn').addEventListener('click', showProclamations);
  byId('analyzeBtn').addEventListener('click', analyzeTopics);

  byId('showGlobalStatsBtn').addEventListener('click', toggleYearSummary);
  byId('globalStatsYear').addEventListener('change', () => {
    if (!byId('globalSummary').hidden) showYearSummary();
  });

  byId('analysisPeriod').addEventListener('change', event => {
    const custom = event.target.value === 'custom';
    byId('prayerCustomDates').hidden = !custom;
    if (!custom) analyzeTopics();
  });
}
