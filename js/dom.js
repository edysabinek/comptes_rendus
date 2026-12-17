export const byId = id => document.getElementById(id);

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = text => String(text).replace(/[&<>"']/g, char => ENTITIES[char]);

export const plural = (count, word) => `${count.toLocaleString('fr-FR')} ${word}${count > 1 ? 's' : ''}`;

export const emptyState = message => `<p class="empty">${escapeHtml(message)}</p>`;

let hideTimer;

export function notify(message, type = 'success') {
  const toast = byId('toast');
  toast.textContent = message;
  toast.className = `toast visible ${type}`;
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => toast.classList.remove('visible'), 5000);
}

/** Lit deux champs date. Prévient l'utilisateur et renvoie null si la période est incomplète ou inversée. */
export function readPeriod(startId, endId) {
  const start = byId(startId).value;
  const end = byId(endId).value;
  if (!start || !end) {
    notify('Indiquez une date de début et une date de fin.', 'error');
    return null;
  }
  if (start > end) {
    notify('La date de début doit précéder la date de fin.', 'error');
    return null;
  }
  return { start, end };
}
