import { computeBilan, prayerTopics } from './bilan.js';
import { formatDuration } from './dates.js';
import { emptyState, escapeHtml, plural } from './dom.js';
import { openShareDialog } from './share.js';
import { store } from './store.js';

const row = (label, quantity, minutes) => `
  <tr>
    <th scope="row">${label}</th>
    <td>${quantity}</td>
    <td>${minutes === undefined ? '' : formatDuration(minutes)}</td>
  </tr>`;

const detail = (label, quantity, duration = '', color = '') => `
  <tr class="detail">
    <th scope="row">${color ? `<span class="dot" style="--color: ${escapeHtml(color)}"></span>` : ''}${escapeHtml(label)}</th>
    <td>${quantity}</td>
    <td>${duration}</td>
  </tr>`;

export function renderSummary(container, entries, title) {
  if (entries.length === 0) {
    container.innerHTML = emptyState('Aucune note enregistrée sur cette période.');
    return;
  }

  const bilan = computeBilan(entries);
  const topics = prayerTopics(entries, store.themes);

  container.innerHTML = `
    <div class="report">
      <div class="report-head">
        <h3>${escapeHtml(title)}</h3>
        <button type="button" class="btn btn-primary">Partager</button>
      </div>
      <table>
        <thead>
          <tr><th scope="col">Activité</th><th scope="col">Nombre</th><th scope="col">Durée</th></tr>
        </thead>
        <tbody>
          ${row('Lecture biblique', plural(bilan.lb.chapters, 'chapitre'), bilan.lb.minutes)}
          ${row('Prière seul(e)', `${bilan.ps.count} fois`, bilan.ps.minutes)}
          ${topics.map(topic => detail(topic.name, `${topic.count} fois`, formatDuration(topic.minutes), topic.color)).join('')}
          ${row('RDQD', `${bilan.rdqd.count} fois`, bilan.rdqd.minutes)}
          ${row('PEG', `${bilan.peg.count} fois`, bilan.peg.minutes)}
          ${row('LLC', plural(bilan.llc.pages, 'page'), bilan.llc.minutes)}
          ${bilan.llc.books.map(book => detail(book.title, book.pages ? plural(book.pages, 'page') : '')).join('')}
          ${row('Évangélisation', '', bilan.ev.minutes)}
          ${row('Traités distribués', bilan.traites.count)}
          ${bilan.traites.titles.map(({ name, count }) => detail(name, count)).join('')}
          ${row('Jeûnes partiels', plural(bilan.partialFasts.length, 'jour'))}
          ${row('Jeûnes complets', plural(bilan.fullFasts.length, 'jour'))}
        </tbody>
      </table>
    </div>`;

  container.querySelector('button').addEventListener('click', () => openShareDialog(entries));
}
