/**
 * Une note de version : le français, puis, après la marque <!-- en -->, sa traduction anglaise.
 * Le trait et le titre « English » qui entourent la marque ne sont là que pour le lecteur de GitHub.
 */
export function splitNotes(body) {
  const m = /\n*(?:-{3,}[ \t]*\r?\n\s*)?<!--\s*en\s*-->\s*(?:#+\s*English[ \t]*\r?\n\s*)?/.exec(body);
  if (!m) return { notes: body.trim().slice(0, 6000) };
  return { notes: body.slice(0, m.index).trim().slice(0, 6000), notes_en: body.slice(m.index + m[0].length).trim().slice(0, 6000) };
}
