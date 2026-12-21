// Les textes passés à L() ou à L`…` dans le code : les clés que en.js doit traduire.
import { readFile, readdir } from 'node:fs/promises';

export async function jsKeys(dir = new URL('../js/', import.meta.url)) {
  const keys = new Set();
  for (const f of await readdir(dir)) {
    if (!f.endsWith('.js') || f === 'en.js' || f === 'i18n.js') continue;
    const s = await readFile(new URL(f, dir), 'utf8');
    for (let i = 0; i < s.length; i++) {
      if (s[i] !== 'L' || /[\w$.]/.test(s[i - 1] || '')) continue;
      const q = s[i + 1] === '(' ? s[i + 2] : s[i + 1];
      if (!(s[i + 1] === '`' || (s[i + 1] === '(' && (q === "'" || q === '"')))) continue;
      let j = i + (s[i + 1] === '(' ? 3 : 2), key = '';
      for (; s[j] !== q; j++) {
        if (s[j] === '\\') { key += s[++j] === 'n' ? '\n' : s[j]; continue; }
        if (q === '`' && s[j] === '$' && s[j + 1] === '{') {
          let depth = 1;
          for (j += 2; depth; j++) { if (s[j] === '{') depth++; else if (s[j] === '}') depth--; }
          j--; key += '{}';
          continue;
        }
        key += s[j];
      }
      keys.add(key);
    }
  }
  return [...keys];
}

const flat = (t) => t.replace(/\s+/g, ' ').trim();

/** Les textes de la page : blocs data-i18n (leur HTML), textes entre balises, attributs lus à voix ou au survol. */
export async function htmlKeys(file = new URL('../index.html', import.meta.url)) {
  let s = (await readFile(file, 'utf8')).replace(/<!--[\s\S]*?-->/g, '').replace(/<script[\s\S]*?<\/script>/g, '');
  const keys = new Set();
  const title = /<title>([\s\S]*?)<\/title>/.exec(s);
  const desc = /<meta name="description" content="([^"]*)"/.exec(s);
  if (title) keys.add(title[1]);
  if (desc) keys.add(desc[1]);
  s = s.slice(s.indexOf('<body'));
  s = s.replace(/<(\w+)[^>]*\sdata-i18n[^>]*>([\s\S]*?)<\/\1>/g, (_, tag, inner) => { keys.add(flat(inner)); return ''; });
  for (const m of s.matchAll(/\s(?:title|placeholder|aria-label)="([^"]*)"/g)) keys.add(m[1]);
  for (const t of s.split(/<[^>]*>/)) if (/\p{L}{2}|N°/u.test(t)) keys.add(flat(t));
  return [...keys];
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  for (const k of process.argv[2] === 'html' ? await htmlKeys() : await jsKeys()) console.log(JSON.stringify(k));
}
