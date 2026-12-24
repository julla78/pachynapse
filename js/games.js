// Pachynapse — les jeux du défi du crocodile (décision du 16 décembre 2026).
// Chaque étape de dix mots se termine par un défi : l'étudiant joue seul ou à deux, et gagne une paire de défenses.
// Seul : trois jeux qui font écrire les mots de tête et se corrigent tout seuls (mots croisés, mot de passe, phrase cachée).
// À deux : des jeux qui font parler, avec le pluvier ; c'est le camarade qui juge.
// Ce fichier ne contient que des calculs, sans écran : ils se testent seuls (tests/engine.test.mjs).
import { norm, noAcc, noArt } from './match.js';

const shuffle = (a, rnd) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const apos = s => String(s || '').replace(/[’`´]/g, "'");
const FILLER = new Set('une des les qui que pour dans sur avec par est sont pas plus tres tout elle ils elles cette quand comme mais donc chose quelque quelqu someone something that which with from have this they when what your their there into about also more than very para como pero esta este estos estas cuando algo alguien sobre entre tiene'.split(' '));

// ---------- Règle de victoire ----------
// La même pour tous les jeux faits seul : au plus une erreur au premier essai sur les mots de l'étape (règle du défi d'avant).
// À deux, l'appli ne peut pas corriger : la paire gagne quand elle trouve au moins 80 % des mots (8 sur 10).
export const soloWon = (errors) => errors <= 1;
export const duoWon = (found, total) => total > 0 && found >= Math.ceil(total * 0.8);

// ---------- Lettres colorées (d'après Wordle) ----------
// Pour chaque lettre écrite : « g » bien placée, « y » présente ailleurs dans le mot, « x » absente. Une lettre n'est comptée
// présente qu'autant de fois qu'elle figure dans le mot attendu (deux « o » écrits pour un seul « o » : le second est gris).
export const letters = s => noAcc(norm(apos(s))).replace(/[^a-z]/g, '').toUpperCase();
// Les mêmes lettres, avec leurs accents (É, È, Ç...), une par case : pour afficher un mot trouvé tel qu'il s'écrit
// (décision du 16 décembre 2026 : l'accent est exigé, la grille le montre). Une ligature (œ) reste en deux lettres.
export function accented(s) {
  const out = [];
  for (const ch of norm(apos(s))) { const b = noAcc(ch.toLowerCase()).replace(/[^a-z]/g, ''); if (b.length === 1) out.push(ch.toUpperCase()); else out.push(...b.toUpperCase()); }
  return out;
}
export function colours(guess, target) {
  const g = [...letters(guess)], tg = [...letters(target)], out = g.map(() => 'x'), left = {};
  tg.forEach((ch, i) => { if (g[i] === ch) out[i] = 'g'; else left[ch] = (left[ch] || 0) + 1; });
  g.forEach((ch, i) => { if (out[i] !== 'g' && left[ch]) { out[i] = 'y'; left[ch]--; } });
  return g.map((ch, i) => ({ ch, st: out[i] }));
}

// ---------- Mots croisés du marigot ----------
// Les mots seuls de l'étape (sans article, sans espace ni trait d'union), de 3 à 12 lettres. La grille porte les lettres
// sans accent ; l'accent et l'article restent exigés dans le champ de réponse.
export function crossKey(card) {
  const w = String(card.bare || card.word || '');
  if (w.includes('/') || /[()]/.test(w)) return '';
  const bare = noArt(norm(apos(w)));
  if (!/^[\p{L}]+$/u.test(bare)) return '';                 // un seul mot, rien que des lettres
  const k = letters(bare);
  return k.length >= 3 && k.length <= 12 ? k : '';
}
// Grille : on pose le mot le plus long, puis chaque mot là où il croise le plus de lettres déjà posées, sans jamais toucher
// une autre lettre par le côté (règle des mots croisés). On s'arrête à six mots : au-delà, la grille devient illisible sur un
// téléphone. Moins de trois mots posés : pas de grille (le jeu n'est pas proposé).
export const CROSS = { min: 3, max: 6, side: 10 };      // 10 cases de côté au plus : lisible sur un petit téléphone
export function crossword(cards, rnd = Math.random, max = CROSS.max) {
  const items = shuffle(cards, rnd).map(c => ({ id: c.id, key: crossKey(c) })).filter(x => x.key).sort((a, b) => b.key.length - a.key.length);
  if (items.length < CROSS.min) return null;
  const cell = new Map(), at = (r, c) => cell.get(r + ',' + c), placed = [];
  const box = { r0: 0, r1: 0, c0: 0, c1: 0 };
  const fits = (key, r, c, dir) => {
    const dr = dir === 'V' ? 1 : 0, dc = dir === 'H' ? 1 : 0, re = r + dr * (key.length - 1), ce = c + dc * (key.length - 1);
    if (Math.max(box.r1, re) - Math.min(box.r0, r) + 1 > CROSS.side || Math.max(box.c1, ce) - Math.min(box.c0, c) + 1 > CROSS.side) return -1;
    if (at(r - dr, c - dc) || at(r + dr * key.length, c + dc * key.length)) return -1;      // rien juste avant ni juste après
    let cross = 0;
    for (let i = 0; i < key.length; i++) {
      const rr = r + dr * i, cc = c + dc * i, here = at(rr, cc);
      if (here) { if (here.ch !== key[i] || here[dir]) return -1; cross++; continue; }
      if (at(rr + dc, cc + dr) || at(rr - dc, cc - dr)) return -1;                           // pas de lettre collée sur le côté
    }
    return cross;
  };
  const put = (it, r, c, dir) => {
    const dr = dir === 'V' ? 1 : 0, dc = dir === 'H' ? 1 : 0;
    for (let i = 0; i < it.key.length; i++) { const k = (r + dr * i) + ',' + (c + dc * i), o = cell.get(k) || { ch: it.key[i] }; o[dir] = it.id; cell.set(k, o); }
    placed.push({ ...it, r, c, dir });
    box.r0 = Math.min(box.r0, r); box.c0 = Math.min(box.c0, c); box.r1 = Math.max(box.r1, r + dr * (it.key.length - 1)); box.c1 = Math.max(box.c1, c + dc * (it.key.length - 1));
  };
  put(items[0], 0, 0, 'H');
  for (const it of items.slice(1)) {
    if (placed.length >= max) break;
    let best = null;
    for (const p of placed) for (let i = 0; i < p.key.length; i++) for (let j = 0; j < it.key.length; j++) {
      if (p.key[i] !== it.key[j]) continue;
      const dir = p.dir === 'H' ? 'V' : 'H';
      const r = p.dir === 'H' ? p.r - j : p.r + i, c = p.dir === 'H' ? p.c + i : p.c - j;
      const s = fits(it.key, r, c, dir);
      if (s > 0 && (!best || s > best.s || (s === best.s && rnd() < 0.5))) best = { r, c, dir, s };
    }
    if (best) put(it, best.r, best.c, best.dir);
  }
  if (placed.length < CROSS.min) return null;
  const r0 = Math.min(...[...cell.keys()].map(k => +k.split(',')[0])), c0 = Math.min(...[...cell.keys()].map(k => +k.split(',')[1]));
  const cells = [...cell.entries()].map(([k, v]) => { const [r, c] = k.split(',').map(Number); return { r: r - r0, c: c - c0, ch: v.ch, ids: [v.H, v.V].filter(Boolean) }; });
  const entries = placed.map(p => ({ id: p.id, key: p.key, r: p.r - r0, c: p.c - c0, dir: p.dir }))
    .sort((a, b) => a.r - b.r || a.c - b.c);
  // Numéros dans l'ordre de lecture ; deux mots qui partent de la même case partagent le numéro.
  const nums = new Map(); let n = 0;
  for (const e of entries) { const k = e.r + ',' + e.c; if (!nums.has(k)) nums.set(k, ++n); e.n = nums.get(k); }
  return { rows: Math.max(...cells.map(x => x.r)) + 1, cols: Math.max(...cells.map(x => x.c)) + 1, cells, entries };
}

// Plusieurs grilles, jusqu'à ce que moins de trois mots restent : ces derniers, et les mots qui n'entrent dans aucune grille
// (expressions, mots à deux formes), s'écrivent ensuite un par un. Ainsi chaque mot de l'étape est demandé une fois.
export function crosswords(cards, rnd = Math.random) {
  const grids = []; let rest = [...cards];
  for (let k = 0; k < 3; k++) {
    const g = crossword(rest, rnd); if (!g) break;
    grids.push(g); const used = new Set(g.entries.map(e => e.id)); rest = rest.filter(c => !used.has(c.id));
  }
  return { grids, left: rest.map(c => c.id) };
}

// ---------- Mot de passe du crocodile (d'après Codenames) ----------
// Le crocodile a caché 2 à 4 mots de l'étape dans une scène du paquet. La grille mêle ces mots et des mots déjà découverts
// qui ne sont pas dans la scène : on retrouve les mots cachés grâce au contexte. Une seule bonne réponse possible.
// La scène elle-même sert d'indice : ses mots de la manche sont cachés (« … »), le reste se lit. Les premières idées (un titre,
// la première phrase) ne suffisaient pas : toutes les scènes d'un paquet parlent du même thème, la réponse n'était pas unique.
export function sceneClue(scene, answer) {
  const hide = new Set(answer);
  return scene.parts.map(p => (p.id && hide.has(p.id) && !p.given ? { gap: true } : { text: p.text })).reduce((a, x) => {
    const last = a[a.length - 1];
    if (x.text !== undefined && last && last.text !== undefined) last.text += x.text; else a.push({ ...x });
    return a;
  }, []);
}
export function passRounds(deck, stageIds, known, rnd = Math.random, rounds = 3) {
  const stage = new Set(stageIds), out = [], covered = new Set();
  // Même règle que la scène à trous des séances (décision du 15 décembre 2026) : jamais une scène trop dense (un trou pour
  // moins de 20 mots), et jamais une scène dont un mot du paquet n'a pas encore été vu : le contexte doit aider à deviner.
  const ok = new Set([...stageIds, ...known]);
  const scenes = (deck.sceneList || []).filter(s => !s.dense && (s.ids || []).every(id => ok.has(id)))
    .map(s => ({ s, mine: s.gapIds.filter(id => stage.has(id)) })).filter(x => x.mine.length >= 2);
  while (out.length < rounds) {
    const next = scenes.filter(x => !out.some(o => o.sceneId === x.s.id)).map(x => ({ ...x, fresh: x.mine.filter(id => !covered.has(id)).length }))
      .filter(x => x.fresh > 0).sort((a, b) => b.fresh - a.fresh)[0];
    if (!next) break;
    const answer = shuffle(next.mine, rnd).sort((a, b) => covered.has(a) - covered.has(b)).slice(0, 4);
    const away = shuffle([...new Set([...stageIds, ...known])].filter(id => !next.s.ids.includes(id)), rnd);
    const size = answer.length <= 2 ? 6 : 9, lures = away.slice(0, size - answer.length);
    if (lures.length < 2) { scenes.splice(scenes.indexOf(scenes.find(x => x.s.id === next.s.id)), 1); continue; }
    answer.forEach(id => covered.add(id));
    out.push({ sceneId: next.s.id, clue: sceneClue(next.s, answer), answer, grid: shuffle([...answer, ...lures], rnd) });
  }
  return { rounds: out, left: stageIds.filter(id => !covered.has(id)) };
}
// Sans scène utilisable (paquet sans scènes, scène dont un mot n'a pas encore été vu), les mots se cachent dans leurs phrases
// d'exemple : trois phrases par manche (24 décembre 2026). Les autres mots de la grille sont d'abord de la même catégorie, jamais des
// mots de sens voisin : la phrase, et non la grammaire, permet de choisir.
export function sentenceRounds(deck, stageIds, known, rnd = Math.random, rounds = 3, kind = () => '') {
  const byId = deck.byId || {}, has = id => (byId[id]?.clozes || []).find(c => !c.multi && c.spans.length === 1 && words(c.text).length - words(c.answer).length >= 3);
  const able = shuffle(stageIds.filter(has), rnd), out = [], covered = new Set();
  const near = (a, b) => (byId[a]?.neighbours || []).includes(b) || (byId[b]?.neighbours || []).includes(a) || (!!byId[a]?.family && byId[a].family === byId[b]?.family);
  while (out.length < rounds && able.length >= 2) {
    const answer = []; for (const id of [...able]) { if (answer.length >= 3) break; if (!answer.some(x => near(x, id))) { answer.push(id); able.splice(able.indexOf(id), 1); } }
    if (answer.length < 2) break;
    const kinds = new Set(answer.map(id => kind(byId[id]))), away = shuffle([...new Set([...stageIds, ...known])].filter(id => byId[id] && !answer.includes(id) && !answer.some(x => near(x, id))), rnd);
    const lures = [...away.filter(id => kinds.has(kind(byId[id]))), ...away.filter(id => !kinds.has(kind(byId[id])))].slice(0, (answer.length <= 2 ? 6 : 9) - answer.length);
    if (lures.length < answer.length) break;      // autant de mots à écarter que de mots à trouver, au moins
    answer.forEach(id => covered.add(id));
    out.push({ sentences: answer.map(id => { const c = has(id), sp = c.spans[0]; return { id, before: c.text.slice(0, sp.start), hidden: c.text.slice(sp.start, sp.end), after: c.text.slice(sp.end) }; }), answer, grid: shuffle([...answer, ...lures], rnd) });
  }
  return { rounds: out, left: stageIds.filter(id => !covered.has(id)) };
}
// Erreurs d'une manche : chaque mot de la bonne réponse oublié, chaque mot choisi à tort. Elles sont comptées par mot.
export function passScore(round, picked) {
  const want = new Set(round.answer), got = new Set(picked);
  return { missed: round.answer.filter(id => !got.has(id)), wrong: picked.filter(id => !want.has(id)), ok: round.answer.every(id => got.has(id)) && picked.every(id => want.has(id)) };
}

// ---------- La phrase cachée (un Wordle de la phrase) ----------
// Une phrase d'exemple de la fiche, de 3 à 12 mots (au-delà, on mesure la mémoire de travail, pas le mot).
// La ponctuation ne compte jamais ; la casse non plus ; l'accent, si (un mot sans son accent est « presque juste »).
const EDGE = /^[\s.,;:!?¡¿«»"“”()\[\]…—–\-]+|[\s.,;:!?¡¿«»"“”()\[\]…—–\-]+$/gu;
export const words = s => apos(String(s || '').normalize('NFC')).replace(/ /g, ' ').split(/\s+/).map(w => w.replace(EDGE, '')).filter(w => /[\p{L}\p{N}]/u.test(w));
export const PHRASE = { min: 3, max: 12 };
export function phraseFor(card) {
  const ok = (card.examples || []).filter(e => { const n = words(e).length; return n >= PHRASE.min && n <= PHRASE.max && !/[\[\]]/.test(e); });
  if (!ok.length) return '';
  const head = headOf(card);
  return ok.find(e => targets(words(e), head).length) || ok[0];
}
// La phrase à écrire dans le jeu (24 décembre 2026). Une phrase longue ne s'écrit pas en entier : on n'écrit que la partie qui entoure
// le mot de la fiche, le reste est affiché. L'étudiant n'a donc pas à orthographier des mots qu'il n'a pas appris, et une phrase du
// niveau C1 (jusqu'à 18 mots) reste jouable. Nombre de mots à écrire par niveau : choix pratique, aucune étude ne le fixe.
const LOOSE = new Set('the a an and or but of to in on at for with from by that this our your my his her their its le la les un une des du de et ou mais à au aux en dans sur pour par avec que qui ce cette mon ma mes son sa ses el los las una unos unas y o pero del al con por para su sus mi mis'.split(' '));
export const PART = { A1: 5, A2: 6, B1: 7, B2: 8, C1: 9, C2: 10 };
export function phraseItem(card, level) {
  const max = PART[level] || PART.A2, head = headOf(card); let best = null;
  for (const e of (card.examples || []).slice(0, 12)) {
    if (/[\[\]]/.test(e)) continue;
    const text = String(e).replace(/\s+/g, ' ').trim(), toks = [...text.matchAll(/\S+/g)].filter(m => /[\p{L}\p{N}]/u.test(m[0]));
    if (toks.length < PHRASE.min) continue;
    // La marque de la fiche dit où est l'unité entière (« take this offline ») ; à défaut, le mot plein le plus long.
    const cl = (card.clozes || []).find(c => c.text === apos(text) || c.text === text), marked = cl ? toks.map((m, i) => (cl.spans.some(s => m.index < s.end && m.index + m[0].length > s.start) ? i : -1)).filter(i => i >= 0) : [];
    const hit = marked.length ? marked : targets(words(text), head);
    const a0 = hit.length ? hit[0] : 0, b0 = hit.length ? hit[hit.length - 1] : 0, size = Math.min(toks.length, Math.max(max, b0 - a0 + 1));
    let a = Math.max(0, Math.min(a0 - Math.floor((size - (b0 - a0 + 1)) / 2), toks.length - size)), b = a + size - 1;
    // Couper à une virgule quand elle tombe entre le bord et le mot : la partie à écrire se lit alors d'un seul tenant.
    if (size < toks.length) {
      for (let i = a0 - 1; i >= a; i--) if (/[,;:!?.]$/.test(toks[i][0]) && b0 - i >= PHRASE.min) { a = i + 1; break; }
      for (let i = b0; i < b; i++) if (/[,;:!?.]$/.test(toks[i][0]) && i - a + 1 >= PHRASE.min) { b = i; break; }
    }
    // Ni article, ni petit mot de liaison laissé seul au bout de la partie à écrire.
    if (b < toks.length - 1) while (b > b0 && b - a + 1 > PHRASE.min && LOOSE.has(low(toks[b][0].replace(/[^\p{L}']/gu, '')))) b--;
    const s = toks[a].index, f = b === toks.length - 1 ? text.length : toks[b].index + toks[b][0].length;
    const it = { id: card.id, full: text, text: text.slice(a === 0 ? 0 : s, f), before: a === 0 ? '' : text.slice(0, s), after: text.slice(f), keep: hit.map(i => i - a).filter(i => i >= 0 && i <= b - a), n: toks.length, hit: hit.length > 0 };
    if (!best || it.hit > best.hit || (it.hit === best.hit && it.n < best.n)) best = it;      // la phrase la plus courte qui contient le mot
  }
  return best;
}
// Le mot de la fiche dans la phrase : le mot plein le plus long de la fiche, reconnu par son début (« réserve » pour
// « réserver »). C'est sur lui que se compte la réussite du défi ; les autres mots sont corrigés aussi, sans compter.
export function headOf(card) {
  const ws = words(noArt(norm(apos(card.bare || card.word || '')))).map(w => noAcc(w.toLowerCase()));
  return ws.sort((a, b) => b.length - a.length)[0] || '';
}
export function targets(toks, head) {
  if (!head) return [];
  const stem = head.length > 5 ? head.slice(0, head.length - 2) : head.slice(0, Math.max(3, head.length - 1));
  return toks.map((w, i) => (noAcc(w.toLowerCase()).replace(/^[a-z]{1,2}'/, '').startsWith(stem) ? i : -1)).filter(i => i >= 0);
}
const lev = (a, b) => {
  if (Math.abs(a.length - b.length) > 3) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
};
const low = w => w.toLowerCase();
const close = (a, b) => noAcc(low(a)) === noAcc(low(b)) || lev(low(a), low(b)) <= Math.min(3, Math.max(1, Math.floor(b.length / 3)));
// ---------- Les nombres dans « La phrase cachée » (décision du 16 décembre 2026) ----------
// Un nombre se lit comme un seul bloc (« deux cents », « deux-cents », « 200 ») : il est juste s'il est écrit en chiffres, ou
// en lettres avec l'orthographe attendue, ou avec l'orthographe de 1990 (traits d'union partout, en français), ou avec
// l'orthographe traditionnelle. Le bilan corrige alors tout le bloc, pas un seul de ses mots.
const NUMW = {
  fr: { zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, cent: 100, cents: 100, mille: 1000, million: 1e6, millions: 1e6, milliard: 1e9, milliards: 1e9 },
  en: { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000, million: 1e6, billion: 1e9 },
  es: { cero: 0, uno: 1, una: 1, un: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintiun: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300, cuatrocientos: 400, cuatrocientas: 400, quinientos: 500, quinientas: 500, seiscientos: 600, seiscientas: 600, setecientos: 700, setecientas: 700, ochocientos: 800, ochocientas: 800, novecientos: 900, novecientas: 900, mil: 1000, millon: 1e6, millones: 1e6 },
};
const JOIN = { fr: 'et', en: 'and', es: 'y' };
const ALONE = new Set(['un', 'une', 'one', 'uno', 'una']);      // « un manteau » : un article, pas un nombre
const nkey = w => noAcc(low(w));
const DIGITS = /^\d+$/;
// Valeur d'une suite de mots-nombres (traits d'union compris), ou -1.
function numValue(parts, L) {
  const W = NUMW[L]; if (!W) return -1;
  let total = 0, cur = 0;
  for (const raw of parts) {
    const w = nkey(raw);
    if (w === JOIN[L]) continue;
    const v = W[w]; if (v === undefined) return -1;
    if (L === 'fr' && v === 20 && cur % 100 === 4) cur += 76;      // quatre-vingt(s)
    else if (v === 100 && L !== 'es') cur = (cur || 1) * 100;
    else if (v >= 1000) { total += (cur || 1) * v; cur = 0; }
    else cur += v;
  }
  return total + cur;
}
// Regroupe les nombres d'une phrase découpée en mots : chaque bloc devient un seul mot, avec sa valeur.
export function numGroups(toks, lang) {
  const L = String(lang || '').slice(0, 2), W = NUMW[L], out = [];
  const isN = w => !!W && w.split('-').every(x => W[nkey(x)] !== undefined || nkey(x) === JOIN[L]) && W[nkey(w.split('-')[0])] !== undefined;
  for (let i = 0; i < toks.length;) {
    if (DIGITS.test(toks[i])) {      // « 1 000 » ou « 200 »
      let j = i + 1, txt = toks[i];
      while (j < toks.length && /^\d{3}$/.test(toks[j])) txt += ' ' + toks[j++];
      out.push({ w: txt, v: Number(txt.replace(/\s/g, '')), digits: true }); i = j; continue;
    }
    if (W && isN(toks[i])) {
      let j = i + 1;
      while (j < toks.length && (isN(toks[j]) || (nkey(toks[j]) === JOIN[L] && j + 1 < toks.length && isN(toks[j + 1])))) j++;
      const txt = toks.slice(i, j).join(' '), v = numValue(txt.split(/[\s-]+/), L);
      if (v >= 0 && !(j === i + 1 && ALONE.has(nkey(txt)))) { out.push({ w: txt, v }); i = j; continue; }
    }
    out.push({ w: toks[i] }); i++;
  }
  return out;
}
// Le nombre en lettres, en français, orthographe traditionnelle (traits d'union sous cent seulement).
const FR_U = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize'];
const FR_T = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante'];
function fr99(n) {
  if (n < 17) return FR_U[n];
  if (n < 20) return 'dix-' + FR_U[n - 10];
  const t = Math.floor(n / 10), u = n % 10;
  if (t === 7 || t === 9) { const base = t === 7 ? 'soixante' : 'quatre-vingt'; return base + (t === 7 && u === 1 ? ' et ' : '-') + fr99(10 + u); }
  if (t === 8) return 'quatre-vingt' + (u ? '-' + FR_U[u] : 's');
  return FR_T[t] + (u === 1 ? ' et un' : u ? '-' + FR_U[u] : '');
}
function fr999(n, last) {
  const h = Math.floor(n / 100), r = n % 100;
  const head = h === 0 ? '' : h === 1 ? 'cent' : FR_U[h] + ' cent' + (r === 0 && last ? 's' : '');
  const tail = r ? fr99(r) : '';
  const s = [head, tail].filter(Boolean).join(' ');
  return last ? s : s.replace(/quatre-vingts$/, 'quatre-vingt');
}
export function frWords(n) {
  if (!Number.isInteger(n) || n < 0 || n >= 1e9) return '';
  if (n === 0) return 'zéro';
  const m = Math.floor(n / 1e6), k = Math.floor(n / 1000) % 1000, r = n % 1000, out = [];
  if (m) out.push(fr999(m, false) + (m > 1 ? ' millions' : ' million'));
  if (k) out.push((k === 1 ? '' : fr999(k, false) + ' ') + 'mille');
  if (r) out.push(fr999(r, true));
  return out.join(' ');
}
const flat = s => low(String(s)).replace(/\s+/g, ' ').trim();
const hy = s => flat(s).replace(/ /g, '-');
// Un nombre écrit est-il juste ? Chiffres de même valeur, ou forme attendue, ou ses variantes d'orthographe (français).
export function numOk(typed, expected, lang) {
  if (typed.v === undefined || expected.v === undefined || typed.v !== expected.v) return false;
  if (typed.digits) return true;
  const L = String(lang || '').slice(0, 2), ok = new Set([flat(expected.w)]);
  if (L === 'fr') { const trad = frWords(expected.v); [expected.w, trad].filter(Boolean).forEach(x => { ok.add(flat(x)); ok.add(hy(x)); }); }
  return ok.has(flat(typed.w));
}
// Compare la phrase écrite à la phrase attendue, mot par mot. Pour chaque mot écrit : « g » juste, « n » presque juste
// (une ou deux lettres, un accent), « y » juste mais mal placé, « x » pas dans la phrase. « missing » : mots attendus
// absents. « pairs » : ce qu'on a écrit et la forme juste, pour le bilan de fin de partie.
export function phraseDiff(expected, typed, lang = '') {
  const EG = numGroups(words(expected), lang), TG = numGroups(words(typed), lang);
  const E = EG.map(x => x.w), T = TG.map(x => x.w), m = E.length, n = T.length;
  const same = (i, j) => (EG[i].v !== undefined || TG[j].v !== undefined ? numOk(TG[j], EG[i], lang) : low(E[i]) === low(T[j]));
  const near = (j, i) => (EG[i].v !== undefined || TG[j].v !== undefined ? EG[i].v === TG[j].v || (EG[i].v !== undefined && TG[j].v === undefined && close(T[j], E[i])) : close(T[j], E[i]));
  const L = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) L[i][j] = same(i, j) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const match = [];      // couples [i, j] alignés
  for (let i = 0, j = 0; i < m && j < n;) { if (same(i, j)) { match.push([i, j]); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
  const cells = T.map(w => ({ w, st: 'x' })), usedE = new Set(match.map(x => x[0])), pairs = [];
  match.forEach(([i, j]) => { cells[j].i = i; });
  for (const [, j] of match) cells[j].st = 'g';
  // Entre deux mots alignés, les mots écrits et attendus restants se répondent dans l'ordre.
  const anchors = [[-1, -1], ...match, [m, n]];
  for (let k = 0; k + 1 < anchors.length; k++) {
    const es = [], ts = [];
    for (let i = anchors[k][0] + 1; i < anchors[k + 1][0]; i++) es.push(i);
    for (let j = anchors[k][1] + 1; j < anchors[k + 1][1]; j++) ts.push(j);
    ts.forEach((j, q) => {
      const i = es[q];
      if (i !== undefined && near(j, i)) { cells[j].st = 'n'; cells[j].i = i; usedE.add(i); pairs.push({ mine: T[j], good: E[i], i }); }
    });
  }
  for (const c of cells) if (c.st === 'x') {
    const j = cells.indexOf(c), i = E.findIndex((w, k) => !usedE.has(k) && same(k, j));
    if (i >= 0) { c.st = 'y'; usedE.add(i); }
  }
  // Un mot faux qui tient la place d'un mot attendu : le bilan donne aussi la forme juste.
  for (let k = 0; k + 1 < anchors.length; k++) {
    const es = [], ts = [];
    for (let i = anchors[k][0] + 1; i < anchors[k + 1][0]; i++) if (!usedE.has(i)) es.push(i);
    for (let j = anchors[k][1] + 1; j < anchors[k + 1][1]; j++) if (cells[j].st === 'x') ts.push(j);
    ts.forEach((j, q) => { if (es[q] !== undefined) { pairs.push({ mine: T[j], good: E[es[q]], i: es[q] }); usedE.add(es[q]); cells[j].i = es[q]; } });
  }
  // Mots attendus restés sans réponse : ni justes, ni presque, ni remplacés par un mot faux.
  const missing = m - usedE.size;
  return { cells, missing, ok: match.length === m && n === m, pairs: pairs.sort((x, y) => x.i - y.i), words: E };
}
// Lettres qui changent entre ce qu'on a écrit et la forme juste, pour le bilan : [{ t, st }] avec st « same », « del » (à
// enlever, sur le mot écrit) ou « add » (à mettre, sur la forme juste).
export function letterDiff(mine, good) {
  const a = [...mine], b = [...good], m = a.length, n = b.length;
  const L = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) L[i][j] = low(a[i]) === low(b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const mineOut = [], goodOut = [];
  let i = 0, j = 0;
  while (i < m || j < n) {
    if (i < m && j < n && low(a[i]) === low(b[j])) { mineOut.push({ t: a[i], st: 'same' }); goodOut.push({ t: b[j], st: 'same' }); i++; j++; }
    else if (j < n && (i >= m || L[i][j + 1] >= L[i + 1][j])) { goodOut.push({ t: b[j], st: 'add' }); j++; }
    else { mineOut.push({ t: a[i], st: 'del' }); i++; }
  }
  return { mine: mineOut, good: goodOut };
}
// Réussite du mot de la fiche au premier essai : tous les mots qui le portent sont justes.
export function headOk(diff, head) {
  const idx = targets(diff.words, head);
  if (!idx.length) return diff.ok;
  const fine = new Set();
  diff.cells.forEach((c, j) => { if (c.st === 'g') { const w = low(c.w); diff.words.forEach((e, i) => { if (low(e) === w && idx.includes(i)) fine.add(i); }); } });
  return idx.every(i => fine.has(i));
}

// ---------- Jeux à deux (le pluvier) ----------
// Mots interdits de « Fais deviner » : les mots pleins de la définition (4 lettres ou plus), sans le mot lui-même.
// 4 au plus jusqu'à l'A2, 6 à partir du B1, où la famille du mot est interdite aussi.
export const advanced = level => /^(B1|B2|C1|C2)$/.test(String(level || ''));
export function tabooOf(card, level) {
  const head = headOf(card), stem = head.slice(0, Math.max(3, head.length - 3));
  const seen = new Set(), out = [];
  for (const w of words(card.definition || '')) {
    const k = noAcc(low(w)).replace(/^[a-z]{1,2}'/, '');
    if (k.length < 4 || FILLER.has(k) || (stem && k.startsWith(stem)) || seen.has(k)) continue;
    seen.add(k); const v = w.replace(/^[a-z]{1,2}'/i, ''); out.push(v === v.toUpperCase() ? v : v[0].toLowerCase() + v.slice(1));
  }
  return { words: out.slice(0, advanced(level) ? 6 : 4), family: advanced(level) ? head : '' };
}
// Le mime : seulement les mots qu'on peut montrer, ceux dont la fiche a une image (objets, actions observables).
export const mimable = cards => cards.filter(c => c.image);
// Les jeux à deux proposés selon le niveau du paquet.
export function duoGames(level, cards) {
  const A1 = String(level || '') === 'A1', list = ['taboo'];
  if (mimable(cards).length >= 4) list.push('mime');
  list.push(A1 ? 'who' : 'slip');
  return list;
}
// « Les mots glissés » : chaque camarade reçoit ses mots secrets, 3 en A2, 5 à partir du B1 (débat).
export function slipSets(cardIds, level, rnd = Math.random) {
  const k = advanced(level) ? 5 : 3, ids = shuffle(cardIds, rnd), each = Math.min(k, Math.floor(ids.length / 2));
  return [ids.slice(0, each), ids.slice(each, 2 * each)];
}
// « Qui est-ce ? » : 4 manches ; à chaque manche un mot secret parmi la grille (12 mots au plus).
export function whoRounds(cardIds, extra, rnd = Math.random, n = 4) {
  const grid = shuffle([...cardIds, ...extra.filter(id => !cardIds.includes(id))].slice(0, 12), rnd);
  const secrets = shuffle(cardIds, rnd).slice(0, n);
  return { grid, secrets };
}

// ---------- Chacun son téléphone (décision du 16 décembre 2026) ----------
// Les deux téléphones ne se parlent pas (pas de serveur). Camarade 1 lance la partie et lit un code de 5 chiffres ;
// camarade 2 le tape. Le code dit l'étape (2 chiffres, 00 = essai de l'enseignant), le jeu, un tirage, et un chiffre de
// contrôle du paquet. Les deux téléphones refont alors exactement le même tirage : même grille, mêmes mots secrets.
export const DUO_GAMES = ['taboo', 'mime', 'who', 'slip'];
export function seeded(n) {
  let a = n >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function deckCheck(deck) {
  let h = 5381;
  for (const c of deck.cards || []) for (const ch of String(c.word || '')) h = ((h << 5) + h + ch.charCodeAt(0)) >>> 0;
  return h % 10;
}
export const makeCode = (stage, game, seed, check) => `${String(stage).padStart(2, '0')}${DUO_GAMES.indexOf(game)}${seed}${check}`;
export function readCode(text) {
  const s = String(text || '').replace(/\D/g, '');
  if (s.length !== 5) return null;
  const game = DUO_GAMES[Number(s[2])]; if (!game) return null;
  return { stage: Number(s.slice(0, 2)), game, seed: Number(s[3]), check: Number(s[4]) };
}
// Le tirage commun. « who » : une grille et, pour chaque camarade, ses mots secrets (un par manche) ; « slip » : les mots
// secrets de chacun ; « taboo » et « mime » : les mots que chacun fait deviner.
export function duoPlan(game, ids, extra, level, seed, stage) {
  const rnd = seeded(seed * 1009 + stage * 31 + DUO_GAMES.indexOf(game) + 1);
  if (game === 'who') {
    const grid = shuffle([...ids, ...extra.filter(id => !ids.includes(id))].slice(0, 12), rnd);
    const n = Math.min(4, Math.floor(ids.length / 2)), s = shuffle(ids, rnd).slice(0, 2 * n);
    return { grid, secrets: [s.filter((_, i) => i % 2 === 0), s.filter((_, i) => i % 2 === 1)] };
  }
  if (game === 'slip') return { sets: slipSets(ids, level, rnd) };
  const list = shuffle(ids, rnd);
  return { lists: [list.filter((_, i) => i % 2 === 0), list.filter((_, i) => i % 2 === 1)] };
}
