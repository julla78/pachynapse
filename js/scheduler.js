// Pachynapse — planification des révisions.
// FSRS (bibliothèque ts-fsrs, licence MIT) décide du moment ; les cinq boîtes décident de la forme de l'activité.
import { fsrs, generatorParameters, createEmptyCard, Rating } from '../vendor/ts-fsrs.js';

const engine = fsrs(generatorParameters({ request_retention: 0.9, enable_fuzz: true, enable_short_term: false }));
const DAY = 86400000;

export const HERD_BOX = 4;      // un mot rejoint le troupeau quand il atteint la boîte 4 (rappel écrit réussi après espacement)
// « Déjà su » (version 15c, garde-fou du 5 décembre 2026) : un mot que l'étudiant a coché puis écrit de tête, du premier
// coup et sans aide, avant de commencer son plan. Une déclaration ne suffit jamais : c'est la réponse écrite qui prouve.
// Et une seule réponse ne suffit pas non plus : l'étudiant vient de lire la liste, le mot est encore « sous ses yeux ».
// Le mot prouvé (recheck) est donc redemandé à l'écrit, sans aide, un AUTRE jour, en séance ordinaire (session.js). Réussi
// sans aide ce jour-là, il est « déjà su » (known) : il rejoint le troupeau et ne revient pas avant trente-cinq jours (la
// durée d'un cours de cinq semaines), tant qu'il est réussi sans aide. Raté ou aidé une seule fois, à la confirmation ou
// plus tard, il redevient un mot comme les autres. En attendant sa confirmation, il est en boîte 3, hors du troupeau :
// une seule réponse, le jour où la liste vient d'être lue, ne fait pas un éléphant adulte. Une confirmation aidée ou hésitante
// le laisse en boîte 3, sous le troupeau, sans le drapeau « déjà su » ni les trente-cinq jours (9 décembre 2026).
export const KNOWN_DAYS = 35;
export function known(now = Date.now()) {
  const st = review(undefined, 'good', now), next = new Date(now).setHours(24, 0, 0, 0);      // minuit prochain, heure de l'appareil : jamais le jour même
  return { ...st, box: HERD_BOX - 1, born: now, recheck: true, fsrs: { ...st.fsrs, due: next, scheduled_days: 1, last_review: now } };
}

// grade : 'again' (raté), 'hard' (réussi en reconnaissance : preuve faible), 'good' (réussi en rappel écrit)
export function review(state, grade, now = Date.now()) {
  const prev = state?.fsrs
    ? { ...state.fsrs, due: new Date(state.fsrs.due), last_review: state.fsrs.last_review ? new Date(state.fsrs.last_review) : undefined }
    : createEmptyCard(new Date(now));
  const rating = grade === 'again' ? Rating.Again : grade === 'hard' ? Rating.Hard : Rating.Good;
  let card;
  try { ({ card } = engine.next(prev, new Date(now), rating)); }
  catch { ({ card } = engine.next(createEmptyCard(new Date(now)), new Date(now), rating)); }      // état de mémoire illisible : on repart d'une fiche neuve
  const box0 = state?.box ?? 1;
  const box = grade === 'again' ? Math.max(1, box0 - 1) : Math.min(5, box0 + 1);
  const out = {
    seen: true, box, born: state?.born,
    fsrs: { ...card, due: card.due.getTime(), last_review: card.last_review ? card.last_review.getTime() : now },
    lastOk: grade !== 'again',
  };
  // L'éléphanteau naît à la première réussite (décision du 14 décembre 2026) : la fiche de découverte ne fait naître
  // personne, c'est le premier effort de mémoire réussi qui compte. Une fois né, il ne disparaît plus : il rajeunit.
  if (grade !== 'again' || state?.hatched === true) out.hatched = true;
  // Confirmation d'un mot prouvé au positionnement (recheck), ou mot déjà su réussi de nouveau : trente-cinq jours au moins.
  if ((state?.known === true || state?.recheck === true) && grade === 'good') { out.known = true; out.box = Math.max(out.box, HERD_BOX); out.fsrs.due = Math.max(out.fsrs.due, now + KNOWN_DAYS * DAY); }
  // Mot prouvé redemandé (recheck) et réussi seulement avec une aide ou une hésitation : il redevient un mot ordinaire et
  // reste SOUS le troupeau. Un éléphant ne rejoint le troupeau que par un mot écrit de tête, sans aide, un autre jour.
  else if (state?.recheck === true && grade !== 'again') out.box = Math.min(out.box, HERD_BOX - 1);
  return out;
}

export const isNew = st => !st || !st.seen;
export const isDue = (st, now = Date.now()) => !!st?.seen && (!st.fsrs || st.fsrs.due <= now);
export const inHerd = st => !!st?.seen && (st.box ?? 1) >= HERD_BOX;
export const boxOf = st => (isNew(st) ? 0 : st.box ?? 1);
// Le mot a-t-il son éléphanteau ? Né à la première réussite. Une fiche en boîte 2 ou plus a forcément réussi une fois
// (une progression enregistrée avant le 14 décembre 2026 n'a pas le drapeau).
export const hatched = st => !isNew(st) && (st.hatched === true || (st.box ?? 1) >= 2);
export const dueInDays = (st, now = Date.now()) => (st?.fsrs ? Math.max(0, Math.round((st.fsrs.due - now) / DAY)) : 0);

// Un grand paquet est découpé en étapes d'une dizaine de mots, pour que l'objectif visible reste proche.
export const STAGE = 10;
export function stageOf(deck, progress) {
  const n = deck.cards.length, count = Math.max(1, Math.floor(n / STAGE) + (n % STAGE >= 5 ? 1 : 0));
  const bounds = i => [i * STAGE, i === count - 1 ? n : (i + 1) * STAGE];
  let index = count - 1, allSeen = true;
  for (let i = 0; i < count; i++) {
    const [a, b] = bounds(i);
    if (deck.cards.slice(a, b).some(c => isNew(progress[c.id]))) { index = i; allSeen = false; break; }
  }
  const [a, b] = bounds(index), cards = deck.cards.slice(a, b);
  return { index: index + 1, count, size: cards.length, seen: cards.filter(c => !isNew(progress[c.id])).length, allSeen, bounds: Array.from({ length: count }, (_, i) => bounds(i)) };
}

// Résumé d'un paquet pour l'écran d'accueil.
// memory : part du chemin parcouru par l'ensemble des fiches vers la boîte 5 (0 à 1). Elle baisse quand on oublie.
export function summary(deck, progress, now = Date.now()) {
  const boxes = [0, 0, 0, 0, 0, 0], animals = []; let due = 0, herd = 0, sum = 0, closest = null;
  for (const c of deck.cards) {
    const st = progress[c.id], b = boxOf(st);
    boxes[b]++; sum += b;
    if (hatched(st)) animals.push({ id: c.id, word: c.word, box: b });
    if (isDue(st, now)) due++;
    if (inHerd(st)) herd++;
    else if (b > 0 && (!closest || b > closest.box)) closest = { word: c.word, box: b };
  }
  return { total: deck.cards.length, fresh: boxes[0], due, herd, boxes, closest, animals, stage: stageOf(deck, progress), memory: sum / (5 * deck.cards.length) };
}

// Mode essai de l'espace enseignant (« Tester sans limites ») : pour voir en une séance ce qu'un étudiant ne rencontre
// qu'au fil des semaines, on « avance le temps ». L'horloge de l'appareil ne change pas : ce sont toutes les dates de la
// progression d'essai qui reculent de la même durée. Les écarts entre révisions restent donc exacts pour FSRS.
export function shiftProgress(P, ms) {
  if (!P || typeof P !== 'object' || !(ms > 0)) return P;
  const back = v => (Number.isFinite(+v) ? Math.max(0, +v - ms) : v), out = {};
  for (const [id, st] of Object.entries(P)) {
    if (!st || typeof st !== 'object') continue;
    if (id === '_stages') out[id] = Object.fromEntries(Object.entries(st).map(([k, v]) => [k, back(v)]));
    else if (id === '_plan') out[id] = { ...st, start: back(st.start) };      // le plan personnel recule avec le reste : un jour d'avance est un jour de plan
    else if (id === '_scenes') out[id] = { ...st, ...(st.at ? { at: Object.fromEntries(Object.entries(st.at).map(([k, v]) => [k, back(v)])) } : {}), ...('later' in st ? { later: back(st.later) } : {}) };      // les scènes lues « reculent » aussi : la scène à trous devient visible en essai
    else if (id.startsWith('_')) out[id] = { ...st };
    else {
      out[id] = { ...st };
      if ('born' in st) out[id].born = back(st.born);
      if ('weak' in st) out[id].weak = back(st.weak);
      if (st.fsrs && typeof st.fsrs === 'object') out[id].fsrs = { ...st.fsrs, due: back(st.fsrs.due), last_review: back(st.fsrs.last_review) };
    }
  }
  return out;
}
// Durée à attendre avant la prochaine révision d'une progression (0 si une fiche est déjà due ou si rien n'est commencé).
export function nextDueIn(P, now = Date.now()) {
  let best = Infinity;
  for (const [id, st] of Object.entries(P || {})) {
    if (id.startsWith('_') || !st?.seen) continue;
    if (!st.fsrs || st.fsrs.due <= now) return 0;
    best = Math.min(best, st.fsrs.due - now);
  }
  return Number.isFinite(best) ? best : 0;
}
