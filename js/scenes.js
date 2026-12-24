// Pachynapse — les scènes d'un paquet, demandées une fois les fiches validées (24 décembre 2026) : lecture de la réponse, et
// rattachement de chaque mot marqué à sa fiche. Ce fichier ne contient que des calculs.
import { norm, noAcc, answers, otherForm, slashAlts, unheld } from './match.js';
import { takesHolder, kindOf } from './kinds.js';
import { buildScenes, SCENE_LIMITS } from './deck.js';
const MARK = /\[([^\[\]|]{1,80})(?:\|([^\[\]|]{1,80}))?\]/g;
// La réponse d'une IA : {"scenes":[…]}, une liste de textes, ou de simples paragraphes avec des mots entre crochets.
export function readScenes(text) {
  const src = String(text || '').slice(0, 2e6), good = v => { const L = Array.isArray(v) ? v : Array.isArray(v?.scenes) ? v.scenes : null; return L && L.map(x => (typeof x === 'string' ? x : typeof x?.text === 'string' ? x.text : '')).filter(x => /\[[^\[\]]+\]/.test(x)); };
  for (const [o, c] of [['{', '}'], ['[', ']']]) { const i = src.indexOf(o), j = src.lastIndexOf(c); if (i >= 0 && j > i) { try { const L = good(JSON.parse(src.slice(i, j + 1))); if (L?.length) return L.slice(0, SCENE_LIMITS.scenes); } catch { /* ce n'est pas du JSON : on lit les paragraphes */ } } }
  return src.replace(/```\w*/g, '\n').split(/\n+/).map(x => x.trim().replace(/^["']|["'],?$/g, '')).filter(x => /\[[^\[\]]+\]/.test(x) && x.split(/\s+/).length >= 15).slice(0, SCENE_LIMITS.scenes);
}
const LEAD = /^(?:(?:to|be|is|are|was|were|been|being|the|an?|un|une|des|du|de la|le|la|les|el|los|las|una|unos|unas)\s+|l'|de l')/;
const strip = s => { let v = noAcc(norm(String(s || '').replace(/[’`´]/g, "'"))).replace(/\([^)]*\)/g, ' ').replace(/[.!?,;:…]+/g, ' ').replace(/\s+/g, ' ').trim(); for (let i = 0; i < 3 && LEAD.test(v) && v.replace(LEAD, '').trim(); i++) v = v.replace(LEAD, '').trim(); return v; };
// Fiches que ce texte peut désigner : la même suite de mots une fois retirés « to », l'article et le mot d'attente, une variante
// (« scene/stage »), une forme montrée dans les phrases de la fiche, ou une autre forme du même mot (« wrapped up »).
export function candidates(deck, shown) {
  const k = strip(shown); if (!k) return []; const exact = [], loose = [];
  for (const c of deck.cards) {
    const holds = takesHolder(kindOf(c)) ? { lang: String(deck.lang).slice(0, 2), either: c.either === true } : false;
    const forms = new Set([...String(c.word).split(/\s+\/\s+/).flatMap(slashAlts), ...answers(c.word, holds), ...(c.clozes || []).map(x => x.answer)].flatMap(f => [strip(f), strip(unheld(' ' + norm(f)))]));
    if (forms.has(k)) exact.push(c.id); else if (otherForm(shown, c.word, holds, (c.clozes || []).filter(x => !x.multi).map(x => x.answer))) loose.push(c.id);
  }
  return exact.length ? exact : loose;
}
// Chaque marque qui ne désigne aucune fiche est rattachée quand UNE seule fiche est possible. Rend les textes réparés.
export function linkScenes(deck, texts) {
  let linked = 0;
  const out = texts.map(text => {
    const probe = buildScenes({ cards: deck.cards, scenes: [text] }).sceneList[0], lost = new Set(probe?.lost || []);
    return String(text).replace(MARK, (all, shown, key) => {
      const raw = shown.trim().replace(/^=\s*/, ''), eq = /^=/.test(shown.trim()) ? '=' : ''; if (!lost.has((key || raw).trim())) return all;
      const c = [...new Set([...(key ? candidates(deck, key) : []), ...candidates(deck, raw)])]; if (c.length !== 1) return all;
      linked++; return `[${eq}${raw}|${deck.byId[c[0]].word}]`;
    });
  });
  return { texts: out, linked };
}
export const relink = (texts, lostWord, word) => texts.map(t => String(t).replace(MARK, (all, shown, key) => ((key || shown.replace(/^\s*=\s*/, '')).trim() === lostWord ? `[${/^\s*=/.test(shown) ? '=' : ''}${shown.trim().replace(/^=\s*/, '')}|${word}]` : all)));
export function sceneState(deck) {
  const inSome = new Set((deck.sceneList || []).flatMap(s => s.ids)), lost = [...new Set((deck.sceneList || []).flatMap(s => s.lost))];
  return { lost, missing: deck.cards.filter(c => !inSome.has(c.id)), dense: (deck.sceneList || []).filter(s => s.dense).length };
}
