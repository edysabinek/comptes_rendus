// parser.js
// Parse le texte Samsung Note en lignes d'activités détaillées

/**
 * Découpe les notes en journées. Le numéro du jour est le premier nombre après le séparateur,
 * qu'il soit sur la ligne suivante ou collé au séparateur (« ≈≈===≈=====24 »).
 * `day` vaut null si la journée n'a pas de numéro.
 */
export function splitDays(text) {
  return text.split(/[=≈]*≈[=≈]*/).map(block => {
    const number = block.match(/^\s*(\d{1,2})(?![\dh])/)?.[1];
    return { day: number ? number.padStart(2, '0') : null, block };
  });
}

export function parseSamsungNote(text, year, month) {
  const activities = [];

  splitDays(text).forEach(({ day, block }) => {
    if (!day) return;
    const date = `${day}/${month}/${year}`;

    // LB : ([\p{L}0-9 -_|+*]*?)
    extract(block, /LB\s*=\s*(\d{1,2}h\d{2})\s*(?:[-‐‑‒–—]|a|à)\s*(\d{1,2}h\d{2})\s*:\s*([\p{L}0-9 -_|+*]*?)(?:\r?\n|$)/giu,
      m => activities.push(row(date, day, 'LB', m[1], m[2], m[3]))
    );

    // PS (capture le commentaire pour extraction de thème)
    extract(block, /PS\s*=\s*(\d{1,2}h\d{2})\s*(?:[-‐‑‒–—]|a|à)\s*(\d{1,2}h\d{2})\s*:?\s*([\p{L}0-9 -_|+*]*?)(?:\r?\n|$)/giu,
      m => activities.push(row(date, day, 'PS', m[1], m[2], m[3]))
    );

    // ADG
    extract(block, /ADG\s*=\s*(\d{1,2}h\d{2})\s*(?:[-‐‑‒–—]|a|à)\s*(\d{1,2}h\d{2})/gi,
      m => activities.push(row(date, day, 'ADG', m[1], m[2], m[3]))
    );

    // RDQD
    extract(block, /RDQD\s*=\s*(\d{1,2}h\d{2})\s*(?:[-‐‑‒–—]|a|à)\s*(\d{1,2}h\d{2})\s*:?\s*([\p{L}0-9 -_|+*]*?)(?:\r?\n|$)/giu,
      m => activities.push(row(date, day, 'RDQD', m[1], m[2], m[3]))
    );

    // PEG
    extract(block, /(Matin|Culte F|Autre)\s*=\s*(\d{1,2}h\d{2})\s*(?:[-‐‑‒–—]|a|à)\s*(\d{1,2}h\d{2})/gi,
      m => activities.push(row(date, day, `PEG_${normalize(m[1])}`, m[2], m[3], ''))
    );

    // LLC
    extract(block, /LLC\s*=\s*(\d{1,2}h\d{2})\s*(?:[-‐‑‒–—]|a|à)\s*(\d{1,2}h\d{2})\s*\[([^\]]*)\]/gi,
      m => activities.push(row(date, day, 'LLC', m[1], m[2], m[3]))
    );

    // LLC : Nom du livre.
    let livre = block.match(/Livre\s*=\s*([\p{L}0-9 -_|+*]*?)(?:\r?\n|$)/iu);
    if (livre) {
        activities.push({
                            Date: date,
                            Jour: day,
                            Activité: 'Livre',
                            Accomplie: 1,
                            Heure_Debut: '00:00',
                            Heure_Fin: '00:00',
                            Duree: '00:00',
                            Duree_minutes: 0,
                            'Commentaire': livre[1]
                          })
    }

    // EV
    extract(block, /EV\s*=\s*(\d{1,2}h\d{2})\s*[-‐‑‒–—]\s*(\d{1,2}h\d{2})/gi,
      m => activities.push(row(date, day, 'EV', m[1], m[2], ''))
    );


    // Traités (nombre de traités évangéliques distribués + libellés éventuels)
    const traiteMatch = block.match(/Trait[eé]s?\s*[=:]\s*(\d+)/i);
    const libelleMatch = block.match(/Libell[eé]s?\s*[=:]\s*([^\r\n]+)/i);
    const libelles = parseTraiteLibelles(libelleMatch ? libelleMatch[1] : '');
    const traiteCount = traiteMatch
      ? parseInt(traiteMatch[1], 10)
      : libelles.reduce((sum, item) => sum + item.count, 0);

    if (traiteMatch || libelles.length > 0) {
      activities.push({
        Date: date,
        Jour: day,
        Activité: 'Traités',
        Accomplie: 1,
        Heure_Debut: '00:00',
        Heure_Fin: '00:00',
        Duree: '00:00',
        Duree_minutes: 0,
        Commentaire: libelleMatch ? libelleMatch[1].trim() : '',
        Traites: traiteCount,
        Libelles: libelles
      });
    }

    // Importunités / Proclamations (détails de prière chiffrés par thème)
    const lines = block.split(/\r?\n/);
    lines.forEach(line => {
      const m = line.match(/^\s*(?:[✅️❌️*•◦\s]*)(Importunit[eé]s?|Proclamations?)\s*=\s*(.+)$/i);
      if (!m) return;
      const rawType = m[1].trim();
      const kind = rawType.toLowerCase().startsWith('imp') ? 'Importunités' : 'Proclamations';
      const contentStr = m[2];
      const segments = contentStr.split(/[,;]/);

      segments.forEach(seg => {
        const s = seg.trim();
        if (!s) return;
        const pairMatch = s.match(/^(\d+)\s*[:\s-]\s*(.+)$/);
        if (pairMatch) {
          const count = parseInt(pairMatch[1], 10);
          const themeName = pairMatch[2].trim();
          activities.push({
            Date: date,
            Jour: day,
            Activité: kind,
            Accomplie: 1,
            Heure_Debut: '00:00',
            Heure_Fin: '00:00',
            Duree: '00:00',
            Duree_minutes: 0,
            Commentaire: `${themeName} (${count})`,
            Theme: themeName,
            Nombre: count
          });
        }
      });
    });
    // Jeunes
    extract(block, /✅️\s*Jeune\s*=\s*(Partiel|Complet)/gi,
      m => activities.push(applyJeuneToDay(date, day, m[1]))
    );
  });

  return activities;
}

// Helpers
function row(date, day, activity, start, end, comment) {
  return {
    Date: date,
    Jour: day,
    Activité: activity,
    Accomplie: activity_done(start, end),
    Heure_Debut: formatTime(start),
    Heure_Fin: formatTime(end),
    Duree: duration(start, end),
    Duree_minutes: duration_minutes(start, end),
    'Commentaire': comment?.trim() || ''
  };
}

function formatTime(timeStr) {
  if (!timeStr) return '00:00';
  const [h, m] = timeStr.split('h');
  return `${h.padStart(2, '0')}:${m.padStart(2, '0')}`;
}

function duration_minutes(s, e) {
  const [sh, sm] = s.split('h').map(Number);
  const [eh, em] = e.split('h').map(Number);
  return (eh * 60 + em) - (sh * 60 + sm);
}

function duration(s, e) {
  const m = duration_minutes(s, e);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

function activity_done(s, e) {
  const m = duration_minutes(s, e);
  if (m == 0) return 0;
  return 1;
}

function extract(text, regex, cb) {
  [...text.matchAll(regex)].forEach(cb);
}

function normalize(str) {
  return str.replace(' ', '');
}

export function parseTraiteLibelles(rawStr) {
  if (!rawStr || !rawStr.trim()) return [];

  return rawStr
    .split(/[,;]/)
    .map(part => part.trim())
    .filter(Boolean)
    .map(part => {
      const m = part.match(/^(.+?)\s*[*x×]\s*(\d+)\s*$/i);
      if (m) {
        return {
          name: m[1].trim(),
          count: parseInt(m[2], 10)
        };
      }
      return {
        name: part,
        count: 1
      };
    })
    .filter(item => item.name.length > 0 && item.count > 0);
}

function applyJeuneToDay(date, day, comment) {
  let activite = 'JP';

  if (comment.toLowerCase() === 'complet') {
    activite = 'JC';
  }
  return {
    Date: date,
    Jour: day,
    Activité: activite,
    Accomplie: 1,
    Heure_Debut: '00:00',
    Heure_Fin: '00:00',
    Duree: '00:00',
    Duree_minutes: 0,
    'Commentaire': 'Jeune ' + comment?.trim() || ''
  };
}

export function countChapters(txt) {
  if (!txt) return 0;
  const references = txt
    .split(/[,;]/)
    .map((ref) => ref.trim())
    .filter(Boolean);
  let totalChapters = 0;

  for (const ref of references) {
    totalChapters += parseChapterCount(ref);
  }

  return totalChapters;
}

function parseChapterCount(ref) {
  const trimmed = ref.trim();
  if (!trimmed) return 0;

  const rangeMatch = trimmed.match(/(\d+)\s*(?:[-‐‑‒–—]\s*(\d+))?\s*$/);
  if (!rangeMatch) return 1;

  const before = trimmed.slice(0, rangeMatch.index).trim();
  if (!before || !/[a-zA-Z\p{L}]/u.test(before)) return 0;

  const start = parseInt(rangeMatch[1], 10);
  const end = rangeMatch[2] ? parseInt(rangeMatch[2], 10) : start;

  if (end < start) return 0;
  return end - start + 1;
}

export function countPages(txt) {
  if (!txt) return 0;
  // « p109 - p » (page de fin oubliée) ne compte rien
  const m = txt.match(/p\s*(\d+)\s*[-‐‑‒–—]\s*p\s*(\d+)/i);
  if (!m || Number(m[2]) < Number(m[1])) return 0;
  return Number(m[2]) - Number(m[1]) + 1;
}
