import { byId, emptyState, escapeHtml, notify } from './dom.js';
import { saveThemes, store } from './store.js';

export function renderThemes() {
  byId('themesList').innerHTML = store.themes.length === 0
    ? emptyState('Aucun sujet pour le moment.')
    : `<ul class="theme-list">
        ${store.themes.map((theme, index) => `
          <li>
            <span class="dot" style="--color: ${escapeHtml(theme.color)}"></span>
            <span class="theme-name">${escapeHtml(theme.name)}</span>
            <button type="button" class="btn-link" data-index="${index}" aria-label="Supprimer ${escapeHtml(theme.name)}">Supprimer</button>
          </li>`).join('')}
      </ul>`;
}

function addTheme(event) {
  event.preventDefault();
  const form = event.target;
  const name = byId('newTheme').value.trim();
  if (!name) return;

  if (store.themes.some(theme => theme.name.toLowerCase() === name.toLowerCase())) {
    notify('Ce sujet existe déjà.', 'error');
    return;
  }

  store.themes.push({ name, color: byId('themeColor').value });
  saveThemes();
  renderThemes();
  form.reset();
  byId('newTheme').focus();
}

function deleteTheme(event) {
  const button = event.target.closest('[data-index]');
  if (!button) return;
  const index = Number(button.dataset.index);
  if (!confirm(`Supprimer le sujet « ${store.themes[index].name} » ?`)) return;

  store.themes.splice(index, 1);
  saveThemes();
  renderThemes();
}

export function initThemes() {
  renderThemes();
  byId('themeForm').addEventListener('submit', addTheme);
  byId('themesList').addEventListener('click', deleteTheme);
}
