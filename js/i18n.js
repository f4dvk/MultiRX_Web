// Deux langues : le français est le texte du code et de la page, l'anglais vient du dictionnaire
// de en.js, rangé par texte français. Un texte absent du dictionnaire reste en français.
import { EN, EN_HTML } from './en.js';

function pick() {
  if (typeof location === 'undefined') return 'fr';            // essais hors navigateur
  const ok = (v) => (v === 'fr' || v === 'en' ? v : null);
  const asked = ok(new URLSearchParams(location.search).get('lang'));
  let kept = null;
  try {
    if (asked) localStorage.setItem('mrx.lang', asked);
    kept = ok(localStorage.getItem('mrx.lang'));
  } catch { /* stockage refusé */ }
  return asked || kept || (/^fr\b/i.test(navigator.language || '') ? 'fr' : 'en');
}

export const LANG = pick();
export const LOCALE = LANG === 'fr' ? 'fr-FR' : 'en-GB';

/** Un nombre écrit avec un point, dans l'écriture de la langue. */
export const dec = (s) => (LANG === 'fr' ? String(s).replace('.', ',') : String(s));

/**
 * Le texte dans la langue de la page. S'emploie en fonction, L('texte'), ou en gabarit,
 * L`Canal ${n} sur ${max}` : la clé du dictionnaire est alors « Canal {} sur {} », et la
 * traduction place les valeurs par leur rang, {0}, {1}.
 */
export function L(s, ...args) {
  if (typeof s === 'string') return (LANG === 'en' && EN[s]) || s;
  const to = LANG === 'en' && EN[s.join('{}')];
  if (to) return to.replace(/\{(\d)\}/g, (_, i) => String(args[+i]));
  return s.reduce((out, part, i) => out + String(args[i - 1]) + part);
}

const flat = (s) => s.replace(/\s+/g, ' ').trim();

/** Traduit la page écrite en français : blocs marqués data-i18n, puis textes et attributs. */
export function translatePage(root = document) {
  document.documentElement.lang = LANG;
  if (LANG === 'en') {
    for (const e of root.querySelectorAll('[data-i18n]')) {
      const to = EN_HTML[flat(e.innerHTML)];
      if (to) e.innerHTML = to;
    }
    const walk = document.createTreeWalker(root.body || root, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const key = flat(n.nodeValue);
      if (key && EN_HTML[key]) n.nodeValue = n.nodeValue.replace(n.nodeValue.trim(), EN_HTML[key]);
    }
    for (const e of root.querySelectorAll('[title],[placeholder],[aria-label]')) {
      for (const a of ['title', 'placeholder', 'aria-label']) {
        const v = e.getAttribute(a);
        if (v && EN_HTML[v]) e.setAttribute(a, EN_HTML[v]);
      }
    }
    if (EN_HTML[document.title]) document.title = EN_HTML[document.title];
    const d = document.querySelector('meta[name="description"]');
    if (d && EN_HTML[d.content]) d.content = EN_HTML[d.content];
  }
  document.documentElement.classList.remove('i18n-wait');
}

/** Change de langue : la page se recharge, ses textes sont fixés au chargement. */
export function setLang(lang) {
  if (lang === LANG) return;
  try { localStorage.setItem('mrx.lang', lang); } catch { /* stockage refusé */ }
  const u = new URL(location.href);
  u.searchParams.set('lang', lang);
  location.replace(u);
}
