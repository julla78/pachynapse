// Pachynapse — déroulement d'une session : quelles fiches, dans quel ordre, sous quelle forme.
// Les questions se répondent par un choix ou par une réponse courte écrite (un mot ou une expression).
import { review, isNew, isDue, boxOf, HERD_BOX, known } from './scheduler.js';
import { check, variants, articleOf, visible, unheld, norm, noAcc, noArt, answers, otherForm, clipped, pieces, halves, swapAlts, sameSpelledOut, filled, pronounSwaps } from './match.js';
import { kindOf, isVerb, takesHolder, choosable, longUnit } from './kinds.js';
export { kindOf };
import { spec, LIMITS } from './levels.js';
import { SCENE_GAPS_MAX } from './deck.js';

const shuffle = (a, rnd) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a, rnd) => a[Math.floor(rnd() * a.length)];
// Sens affiché comme question : la définition en langue cible, sinon une traduction.
export const gloss = (c, help) => c.translations?.[help] || '';
// Une définition s'affiche avec une majuscule (24 décembre 2026) ; la fiche, elle, n'est pas modifiée (son identifiant en dépend).
export const capDef = s => String(s).replace(/^([«"“(¿¡\s]*)(\p{Ll})/u, (_, a, b) => a + b.toUpperCase());
// Sens dans la langue de l'étudiant (24 décembre 2026) : la traduction d'abord, la définition ensuite. Réglé pour toute une séance, et
// seulement quand chaque fiche du paquet a sa traduction : dans un choix, tous les sens sont alors dans la même langue.
let ownFirst = false; export const senseFirst = on => { ownFirst = !!on; };
export const senseOwn = c => ownFirst && !!c.definition;
export const meaning = (c, help) => (ownFirst && gloss(c, help) ? gloss(c, help) : '') || (c.definition ? capDef(c.definition) : '') || gloss(c, help) || Object.values(c.translations || {})[0] || '';

// Nouvelles fiches du jour. Deux fiches de sens proche ne sont jamais introduites ensemble ;
// avec un champ « famille » explicite, la suivante attend que la première ait atteint la boîte 3.
export function pickNew(deck, progress, max) {
  const chosen = [];
  for (const c of deck.cards) {
    if (chosen.length >= max) break;
    if (!isNew(progress[c.id])) continue;
    if (c.neighbours.some(id => chosen.some(x => x.id === id))) continue;
    const waiting = c.family && deck.cards.some(d => d.id !== c.id && d.family === c.family
      && !isNew(progress[d.id]) && boxOf(progress[d.id]) < 3);
    if (waiting) continue;
    chosen.push(c);
  }
  return chosen;
}
// Plan personnel : les mots nouveaux du jour sont pris dans l'ordre des fiches, qui est l'ordre de priorité donné par
// l'enseignant. Rien n'est écarté : tous les mots doivent être découverts dans la première moitié du plan.
// Une seule exception à l'ordre : deux mots de sens proche (même « famille », ou définis l'un par l'autre) ne sont jamais
// découverts le même jour. Le second cède sa place au mot suivant et passe en tête du lendemain. S'il ne reste que des
// voisins (dernier jour de découverte), ils entrent quand même, en fin de séance : le plus loin possible de leur voisin.
export function orderNew(deck, progress, max, now = Date.now()) {
  const t0 = new Date(now).setHours(0, 0, 0, 0), n = Math.max(0, Math.round(max) || 0), chosen = [], held = [];
  // Voisinage tenu dans des ensembles : le coût reste linéaire, même sur un paquet de deux mille fiches d'une même famille
  // (relecture de sécurité, 15b).
  const ids = new Set(), around = new Set(), fams = new Set();
  const take = c => { ids.add(c.id); for (const id of c.neighbours || []) around.add(id); if (c.family) fams.add(c.family); };
  const near = c => around.has(c.id) || (!!c.family && fams.has(c.family)) || (c.neighbours || []).some(id => ids.has(id));
  for (const c of deck.cards) { const st = progress[c.id]; if (!isNew(st) && (st.born || 0) >= t0) take(c); }      // découverts aujourd'hui
  for (const c of deck.cards) {
    if (chosen.length >= n) break;
    if (!isNew(progress[c.id])) continue;
    if (near(c)) held.push(c); else { chosen.push(c); take(c); }
  }
  return [...chosen, ...held.slice(0, n - chosen.length)];
}

// Leurres : [{text, id}]. Des leurres qu'on peut vraiment confondre avec la réponse obligent à retrouver
// ce qu'on sait de chacun pour l'écarter : c'est ce qui rend un choix utile à la mémoire.
const apos = s => s.replace(/[’`´]/g, "'");
// Ce qui permet d'écarter un mot piège sans connaître le sens : sa nature (un verbe parmi des noms), son genre
// (« une ___ » devant un masculin) et son début (« l'___ » ou « an ___ » devant une consonne). Les mots proposés
// ensemble partagent donc ces trois traits, et de préférence le thème : il ne reste que le sens pour choisir.
const ARTS = /^(?:un|une|des|du|le|la|les|l'|a|an|the|to|el|los|las|una|unos|unas)(?:\s+|(?<=')\s*)/i;
// Catégorie d'une fiche : voir kinds.js. Celle du paquet (« pos ») fait foi, quelle que soit son écriture.
// Deux mots ne sont proposés ensemble que s'ils ont la même catégorie : c'est une règle, pas une préférence.
const BEFORE = {      // le mot qui précède la forme étudiée, dans une phrase d'exemple
  nom: /(?:^|[\s'’])(?:le|la|les|l|un|une|des|du|au|aux|mon|ma|mes|ton|ta|tes|son|sa|ses|notre|nos|votre|vos|leur|leurs|ce|cet|cette|ces|quel|quelle|the|a|an|my|your|his|her|its|our|their|this|that|these|those|some|el|los|las|unos|unas|mi|mis|tu|tus|su|sus|este|esta|del|al)['’]?\s*$/i,
  verbe: /(?:^|[\s'’])(?:je|j|tu|il|elle|on|nous|vous|ils|elles|ne|n|i|you|he|she|it|we|they|to|will|can|could|must|should|don't|doesn't|didn't|yo|tú|él|ella|nosotros|ellos|ellas|no|me|te|se)['’]?\s*$/i,
  adjectif: /(?:^|[\s'’])(?:très|trop|assez|plus|moins|si|est|sont|suis|es|êtes|sommes|était|very|too|so|quite|is|are|am|was|were|muy|más|menos|está|están|soy|eres|era)\s*$/i,
};
const VERB_END = { fr: /(?:er|ir|re|oir)$/i, es: /(?:ar|er|ir|arse|erse|irse)$/i, en: /^$/ };
// Mots grammaticaux : des listes fermées, donc reconnaissables sans se tromper. Une préposition (« depuis », « jusqu'à »,
// « au mois de ») n'est jamais proposée avec un nom ou un verbe, ni un article seul (« le ») avec une préposition.
const PREP = {
  fr: 'à au aux de du des d en dans sur sous vers chez pour par avec sans entre avant après depuis pendant durant dès jusque jusqu contre malgré selon envers parmi devant derrière',
  en: 'in on at for since during until till by from to with without before after between among under over above below into onto through across towards toward against near of off',
  es: 'a al de del en con sin por para desde durante hasta sobre entre hacia ante tras bajo contra según',
};
// Particules adverbiales les plus courantes des « phrasal verbs » anglais : elles servent seulement à proposer un classement.
const PARTICLES = 'up down on off in out away back over around round through along apart aside forward together about by'.split(' ');
const PREP_END = { fr: ['de', 'd', 'à', 'au', 'aux', 'du', 'des'], en: ['of', 'to', 'from', 'with'], es: ['de', 'a', 'del', 'al'] };
const PREP_PHRASE = { fr: ['il y a'], en: [], es: ['hace'] };
// Premier mot des locutions prépositives courantes : « près de », « grâce à », « because of », « cerca de ».
const PREP_HEAD = { fr: 'près loin grâce lors afin autour hors face quant auprès', en: 'because instead out next close according due ahead', es: 'cerca lejos junto dentro fuera delante detrás encima debajo alrededor después antes frente' };
const DET = {
  fr: 'le la les l un une des du ce cet cette ces mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs quel quelle quels quelles chaque',
  en: 'the a an this that these those some any my your his her its our their each every',
  es: 'el la los las un una unos unas este esta estos estas ese esa mi mis tu tus su sus cada',
};
const sets = new Map(), setOf = (table, lang) => { const key = table === PREP ? 'p' + lang : 'd' + lang; if (!sets.has(key)) sets.set(key, new Set((table[lang] || table.fr).split(' '))); return sets.get(key); };
function closedClass(word, lang) {
  const w = word.toLowerCase().replace(/…|\.\.\./g, ' ').trim(), toks = w.split(/[\s']+/).filter(Boolean);
  if (!toks.length) return '';
  const prep = setOf(PREP, lang), det = setOf(DET, lang);
  if ((PREP_PHRASE[lang] || []).includes(toks.join(' '))) return 'préposition';
  if (toks.every(x => det.has(x)) && !toks.every(x => prep.has(x))) return 'déterminant';
  if (toks.every(x => prep.has(x))) return 'préposition';
  const head = (PREP_HEAD[lang] || PREP_HEAD.fr).split(' ');
  if (toks.length > 1 && (prep.has(toks[0]) || head.includes(toks[0])) && (PREP_END[lang] || PREP_END.fr).includes(toks.at(-1)) && !det.has(toks[1])) return 'préposition';   // « au mois de », « à partir de », « in front of »
  return '';
}
// L'article qui annonce un nom, langue par langue : « a menudo » n'est pas un nom en espagnol, « de la paperasse » en est un en français.
const ART_OF = { fr: /^(?:un|une|des|du|le|la|les|de la|de l'|l')(?:\s+|(?<=')\s*)\S/i, en: /^(?:a|an|the)\s+\S/i, es: /^(?:el|la|los|las|un|una|unos|unas)\s+\S/i };
const hints = new WeakMap();
// Suggestion de catégorie, montrée à l'enseignant dans l'écran de classement. Elle ne sert à aucun exercice tant qu'il
// ne l'a pas confirmée.
export function suggestKind(c, lang = 'fr') {
  const sig = `${c.word}|${c.theme || ''}|${lang}|${(c.clozes || []).length}`, known = hints.get(c);
  if (known && known.sig === sig) return known.kind;
  const put = kind => { hints.set(c, { sig, kind }); return kind; };
  const word = apos(String(c.word || '')).replace(/\s\([^)]*\)/g, '').trim(), parts = word.split(/\s+/);
  // Suggestions pour les verbes à construction, toujours à confirmer. Le mot d'attente et sa place sont les seuls
  // indices sûrs : « to turn something on » (le complément entre le verbe et une particule), « to put up with someone »
  // (deux mots après le verbe), « to look after someone », « penser à quelqu'un », « soñar con algo » (une préposition,
  // puis le complément). Sans mot d'attente, un verbe de plusieurs mots est proposé comme « verbe ».
  const l2 = String(lang || '').slice(0, 2), low = word.toLowerCase(), bare = unheld(low), held = bare !== low, after = bare.split(/\s+/).slice(1);
  if (l2 !== 'en' && (/^(?:se\s|s')/i.test(word) || (l2 === 'es' && /^\S+(?:ar|er|ir)se(?:\s|$)/i.test(word)))) return put('verbe pronominal');
  if (l2 === 'en' && /^to\s/.test(low) && held) {
    const words = after.slice(1), between = /^to\s+\S+\s+(?:some\w+|sb|sth|smb|smth)\s/.test(low);
    if (words.length === 1 && between && PARTICLES.includes(words[0])) return put('verbe prépositionnel');
    if (words.length === 2 && !between && PARTICLES.includes(words[0]) && setOf(PREP, 'en').has(words[1])) return put('verbe prépositionnel');
    if (words.length === 1 && !between && setOf(PREP, 'en').has(words[0])) return put('verbe prépositionnel');
  }
  if (/^(?:to|se)\s/i.test(word) || /^s'/i.test(word)) return put('verbe');
  // « Le (jour ou date) », rangé par l'enseignant parmi les prépositions de temps : il se choisit contre « en », « à », « au ».
  const closed = closedClass(word, lang); if (closed) return put(closed === 'déterminant' && /pr[ée]posi/i.test(c.theme || '') ? 'préposition' : closed);
  if ((ART_OF[lang] || ARTS).test(word)) return put('nom');      // « de la paperasse » : article partitif
  const end = VERB_END[lang] || VERB_END.fr;
  if (parts.length > 1) return put(end.test(parts[0]) && end.source !== '^$' ? (held && after.length === 1 && setOf(PREP, l2).has(after[0]) ? 'verbe prépositionnel' : 'verbe') : 'expression');
  // Un seul mot, sans article : sa place dans les phrases d'exemple tranche.
  const votes = { nom: 0, verbe: 0, adjectif: 0 };
  for (const cl of (c.clozes || []).slice(0, 4)) { const before = apos(cl.text.slice(0, cl.spans[0].start)); for (const k in votes) if (BEFORE[k].test(before)) { votes[k]++; break; } }
  const best = Object.keys(votes).sort((x, y) => votes[y] - votes[x])[0];
  if (votes[best]) return put(best);
  if (lang === 'en' ? /ly$/i.test(word) : lang === 'es' ? /mente$/i.test(word) : /ment$/i.test(word)) return put('adverbe');
  if (end.test(word)) return put('verbe');
  const fr = apos(String(c.translations?.fr || ''));
  if (ARTS.test(fr)) return put('nom');
  if (lang !== 'fr' && /(?:er|ir|re|oir)$/i.test(fr.split(/\s+/)[0] || '')) return put('verbe');
  return put('autre');
}
// Genre d'un nom : le champ « gender » de la fiche d'abord ; sinon l'article écrit sur la fiche quand il le dit sans
// ambiguïté (« un », « une », « le », « la »). Avec « l' », « les » ou « des », l'article ne dit rien : le genre doit
// être donné par le paquet ou par l'enseignant.
export const genderOf = c => (c.gender === 'm' || c.gender === 'f' || c.gender === 'mf' ? c.gender : /^(?:un|le|el|los|unos)\s/i.test(c.word) ? 'm' : /^(?:une|la|una|las|unas)\s/i.test(c.word) ? 'f' : '');
// Fiche à deux formes : « Un serveur / une serveuse », « Cher / chère ». Une question n'en demande jamais qu'une, et dit
// laquelle (masculin, féminin) quand la fiche permet de le savoir : par l'article de chaque forme, sinon par l'ordre
// convenu (masculin d'abord) pour un nom ou un adjectif d'une langue à genre.
export function formsOf(c, lang) {
  const raw = apos(String(c.word || ''));
  if (/\([^)\s]+\)/.test(raw)) return [];      // « recruté(e) » : une seule forme écrite, les deux sont déjà acceptées
  const parts = raw.split(/\s+\/\s+/).map(x => x.replace(/\s\([^)]*\)/g, '').trim()).filter(Boolean);
  if (parts.length !== 2) return [];
  const g = parts.map(x => genderOf({ word: x }));
  const gs = g[0] && g[1] && g[0] !== g[1] ? g : !g[0] && !g[1] && ['fr', 'es'].includes(lang) && ['nom', 'adjectif'].includes(kindOf(c)) ? ['m', 'f'] : ['', ''];
  return parts.map((text, i) => ({ text, gender: gs[i] }));
}
// Langues où le genre d'un nom compte dans les exercices.
// Image par forme (décision du 29 novembre 2026) : un nom à deux formes qui désigne une personne peut avoir une image par forme
// (« image » pour la première, « image2 » pour la seconde). L'image montrée est celle de la forme que la question montre ou
// demande ; s'il manque la seconde, la première sert pour les deux.
const inlineImage = u => typeof u === 'string' && /^data:image\//i.test(u);
export const faceOf = (c, nth) => (nth === 1 && c && inlineImage(c.image2) ? c.image2 : c?.image);
// Laquelle des deux formes ce texte porte-t-il ? Celle avec laquelle il partage le plus long début (« serveuses » : la seconde).
export function formIndex(forms, text) {
  if (!Array.isArray(forms) || forms.length !== 2) return 0;
  const k = noAcc(noArt(norm(String(text ?? '')))), lcp = f => { const x = noAcc(noArt(norm(f.text))); let n = 0; while (n < x.length && n < k.length && x[n] === k[n]) n++; return n; };
  return lcp(forms[1]) > lcp(forms[0]) ? 1 : 0;
}
export const GENDERED_LANGS = ['fr', 'es'];
export const needsGender = (c, lang) => GENDERED_LANGS.includes(lang) && kindOf(c) === 'nom' && !genderOf(c);
export const startOf = (text, lang) => {
  const w = String(text || '').replace(/[’`´]/g, "'").replace(ARTS, '').trim().toLowerCase().normalize('NFD');
  return !w ? '' : /^[aeiouœæ]/.test(w) || (lang !== 'en' && w[0] === 'h') ? 'V' : 'C';
};
// Ressemblance entre deux fiches pour un même exercice : nature d'abord, puis début, genre, thème.
const alike = (deck, a, b, ta, tb) => (startOf(ta, deck.lang) === startOf(tb, deck.lang) ? 8 : 0)
  + (!genderOf(a) || !genderOf(b) || genderOf(a) === genderOf(b) ? 4 : 0) + (a.theme && a.theme === b.theme ? 2 : 0);
// Réunit jusqu'à n fiches de la MÊME catégorie grammaticale, de préférence de même début et de même thème, autour d'une
// fiche tirée au sort. S'il n'existe pas « min » fiches d'une même catégorie, renvoie une liste vide : mieux vaut pas
// d'exercice de groupe qu'un groupe où la grammaire donne la réponse.
export function cluster(deck, cards, n, rnd, min = 3) {
  const pool = shuffle(cards, rnd), by = new Map();
  for (const c of pool) { const k = kindOf(c, deck.lang); if (choosable(k)) by.set(k, [...(by.get(k) || []), c]); }      // fiche sans catégorie, « adjectif ou nom + préposition », expression : jamais dans un groupe
  const groups = [...by.values()].filter(g => g.length >= min); if (!groups.length) return [];
  const group = groups.find(g => g.includes(pool[0])) || groups.sort((x, y) => y.length - x.length)[0], seed = group[0];
  return [seed, ...group.slice(1).map((c, k) => ({ c, k, v: alike(deck, seed, c, seed.bare, c.bare) })).sort((x, y) => y.v - x.v || x.k - y.k).slice(0, n - 1).map(x => x.c)];
}
// Le mot qui précède le trou impose-t-il le début ou le genre du mot attendu ? « l'___ », « an ___ », « une ___ » : oui.
const TIGHT = { en: /(?:^|\s)an?\s$/i, fr: /(?:['’]|(?:^|\s)(?:le|la|de|je|ne|que|se|me|te|ce|cet|du|au|un|une|mon|ma|ton|ta|son|sa|cette|bel|nouvel|vieil|beau|nouveau|vieux)\s)$/i, es: /(?:^|\s)(?:el|la|un|una|del|al|este|esta)\s$/i };
// Ce que le mot placé juste avant le trou impose au mot manquant, en plus de son début : un genre (« un ___ », « sa ___ »).
const GENDERED = { fr: /(?:^|\s)(?:un|une|le|la|mon|ma|ton|ta|son|sa|ce|cet|cette|du|au|quel|quelle|aucun|aucune|tout|toute)\s(?:\S+\s){0,2}$/i, es: /(?:^|\s)(?:el|la|un|una|los|las|unos|unas|este|esta|ese|esa|del|al|mucho|mucha)\s(?:\S+\s){0,2}$/i };      // « une grande ___ » : l'adjectif entre les deux ne change rien
export const genderGap = (cloze, lang) => !!cloze && !!GENDERED[lang] && GENDERED[lang].test(apos(cloze.text.slice(0, cloze.spans[0].start)));
// Nombre d'une fiche, lu sur son article (« les papiers », « des loisirs ») ; sans article pluriel, c'est un singulier.
export const numberOf = c => (/^(?:les|des|mes|ses|los|las|unos|unas)\s/i.test(String(c.word || '')) ? 'p' : 's');
// Terminaison d'une forme verbale : « virée » et « recrutée » vont dans la même phrase, « travaille » non.
const SHAPES = { fr: ['ées', 'és', 'ée', 'é', 'er', 'ir', 'oir', 're', 'ons', 'ez', 'ent', 'aient', 'ait', 'ais', 'ant'], en: ['ing', 'ed', 's'],
  es: ['ando', 'iendo', 'ados', 'adas', 'idos', 'idas', 'ado', 'ada', 'ido', 'ida', 'ar', 'er', 'ir', 'amos', 'emos', 'imos', 'an', 'en', 'as', 'es'] };
const shapeOf = (form, lang, verb) => { const f = String(form).trim().toLowerCase(); return (verb && (SHAPES[lang] || []).find(x => f.endsWith(x))) || f.slice(-1); };
// Même casse que la réponse : un mot piège en majuscule parmi des minuscules se repère sans lire (les sigles restent tels quels).
const caseLike = (f, answer) => (!f || /^\p{Lu}{2}/u.test(f) ? f : /^\p{Ll}/u.test(answer) || /^\p{Lu}{2}/u.test(answer) ? f[0].toLowerCase() + f.slice(1) : /^\p{Lu}/u.test(answer) ? f[0].toUpperCase() + f.slice(1) : f);
export const tightGap = (cloze, lang) => !!cloze && !!TIGHT[lang] && TIGHT[lang].test(apos(cloze.text.slice(0, cloze.spans[0].start)));
// Deux sens qui s'affichent presque à l'identique (« donner un travail à quelqu'un » pour embaucher et pour recruter) :
// les opposer dans une question donnerait deux bonnes réponses.
const FILLER = new Set('un une des les le la de du et ou qui que pour dans sur avec par est sont pas plus tres the an of to and or that which for in on with is are not very el los las una y o para en con es son muy quelqu quelque chose something someone alguien algo'.split(' '));
const core = s => new Set(String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^\p{L}\p{N}]+/u).filter(w => (w.length > 2 || /\d/.test(w)) && !FILLER.has(w)));
export function sameSense(a, b) {
  if (!a || !b) return false;
  const x = core(a), y = core(b);
  if (!x.size || !y.size) return String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
  let n = 0; for (const w of x) if (y.has(w)) n++;
  return n === x.size && n === y.size || (x.size >= 2 && y.size >= 2 && n / (x.size + y.size - n) >= 0.75);
}
// form : les options sont des mots de la langue étudiée (et non des sens) ; le début et le genre comptent alors.
// sense : fonction qui donne le sens affiché d'une fiche ; une fiche de sens presque identique n'est jamais proposée.
// strict : le mot d'avant le trou les impose ; un mot piège qui ne s'y plie pas se verrait tout de suite, il passe en dernier.
function distractors(deck, card, n, rnd, textOf, prefer = [], { form = false, strict = false, mixed = false, sense = null, gender = false, number = false, known = null } = {}) {
  const mine = textOf(card), used = new Set([mine]), out = [], kind = kindOf(card, deck.lang);
  // Règle : même catégorie grammaticale, toujours. « mixed » n'est qu'un dernier recours, quand aucune forme d'exercice
  // n'a pu être construite autrement (fiche seule de sa catégorie) : la fiche doit tout de même pouvoir être révisée.
  // « Adjectif ou nom + préposition » et les expressions : aucune question à choix, l'étudiant écrit (voir choosable).
  const same = d => mixed || (choosable(kind) && kindOf(d, deck.lang) === kind);
  // Dans une phrase à trou, ce que la phrase impose n'est pas une préférence mais un filtre : le début du mot après
  // « l' » ou « an » (strict), le genre après « un » ou « sa » (gender), le nombre d'un nom (number). Un mot piège qui
  // ne tiendrait pas dans la phrase s'élimine sans connaître son sens ; mieux vaut alors une autre forme d'exercice.
  const single = x => apos(String(x)).trim().replace(ARTICLE, '').trim().split(/\s+/).length === 1;      // l'article ne compte pas : « l'addition » et « un café » sont deux mots seuls
  // Propositions équilibrées : dans un choix entre des mots, un mot seul n'est jamais proposé avec des groupes de mots
  // (un « le » seul face à trois groupes se repère sans rien savoir). Dans une phrase à trou, la règle est plus stricte
  // encore : même nombre de mots que la réponse (voir formFor).
  // Entre deux groupes de mots, la longueur ne doit pas trahir la réponse : un mot d'écart au plus (« to give up » et
  // « to look after someone », jamais « Mieux vaut tard que jamais. » face à un proverbe de dix mots). Le mot d'attente ne compte pas.
  const holds = takesHolder(kind), size = x => { const w = apos(String(x)).replace(/\s*\([^)]*\)/g, '').trim().toLowerCase(); return (holds ? unheld(w) : w).replace(ARTICLE, '').trim().split(/\s+/).length; };
  const near = t => Math.abs(size(t) - size(mine)) <= 1;
  const fits = (d, t) => (!form || (single(t) === single(mine) && near(t))) && (!strict || startOf(t, deck.lang) === startOf(mine, deck.lang)) && (!gender || (!!genderOf(card) && genderOf(d) === genderOf(card))) && (!number || (numberOf(d) === numberOf(card) && !(genderOf(card) && genderOf(d) && genderOf(d) !== genderOf(card))));      // un nom : jamais un genre contraire, l'accord peut être n'importe où dans la phrase
  // Même allure (24 décembre 2026) : une phrase entière (« I didn't catch that. ») n'est jamais proposée parmi des verbes ou des noms.
  const ok = d => d.id !== card.id && d.key !== card.key && same(d) && (!form || lookOf(textOf(d)) === lookOf(mine)) && !(sense && sameSense(sense(d), sense(card)));
  const score = (d, t) => (form && startOf(t, deck.lang) === startOf(mine, deck.lang) ? (strict ? 100 : 8) : 0)
    + (form && genderOf(card) && genderOf(d) && genderOf(d) !== genderOf(card) ? 0 : strict ? 60 : 4) + (form && numberOf(d) === numberOf(card) ? 3 : 0) + (card.theme && d.theme === card.theme ? 2 : 0) + (prefer.includes(d.id) ? 1 : 0)
    + (known && known.has(d.id) ? 40 : 0) + (form && lookOf(mine) === 'phrase' && firstWord(t) === firstWord(mine) ? 5 : 0);
  const ranked = (pool) => shuffle(pool, rnd).map((d, k) => ({ d, k, t: textOf(d) })).filter(x => x.t).map(x => ({ ...x, v: score(x.d, x.t) })).sort((x, y) => y.v - x.v || x.k - y.k);
  // Les fiches de sens voisin (même famille, mots définis l'un par l'autre) ne sont jamais proposées
  // face à face : deux réponses seraient défendables. Mieux vaut moins de choix, ou une autre forme d'exercice.
  for (const pool of [deck.cards.filter(d => ok(d) && !card.neighbours.includes(d.id) && !d.neighbours.includes(card.id))]) for (const { d, t } of ranked(pool)) {
    if (used.has(t) || !fits(d, t)) continue;
    used.add(t); out.push({ text: t, id: d.id });
    if (out.length === n) return out;
  }
  return out;
}

// Allure d'une proposition : phrase entière, verbe à l'infinitif anglais, ou le reste. Une phrase se reconnaît à sa ponctuation
// finale, ou à un sujet suivi de son verbe.
const SUBJECT = /^(?:i|you|he|she|it|we|they|let's|there|that's|je|j'|tu|il|elle|on|nous|vous|ils|elles|c'est|yo|él|ella|nosotros|ellos)(?:\s|$|(?<=')|'(?:m|re|ll|ve|d|s)\b)/i;
export const lookOf = t => { const x = apos(String(t || '')).trim(); return /[.!?…]$/.test(x) || (x.split(/\s+/).length > 1 && SUBJECT.test(x)) ? 'phrase' : /^to\s/i.test(x) ? 'to' : 'mot'; };
const firstWord = t => (apos(String(t || '')).toLowerCase().match(/^[¿¡]?([\p{L}]+)/u) || [])[1] || '';
const lowerFirst = (s, word) => (/^\p{Lu}/u.test(word.replace(/^\S+\s/, '')) || /^\p{Lu}{2}/u.test(s) ? s : s[0].toLowerCase() + s.slice(1));
// Article en tête d'un mot piège : retiré quand le trou de la phrase ne contient pas d'article.
const ARTICLE = /^(?:un|une|des|du|le|la|les|l'|a|an|the|to|el|los|las|una|unos|unas)(?:\s+|(?<=')\s*)/i;
const isNumber = s => /^\d[\d\s.,]*$/.test(s || '');

// Découpe une phrase en morceaux à remettre dans l'ordre (la ponctuation reste collée au mot qui la précède).
export function chunks(text, max) {
  const w = [];
  for (const tok of text.trim().split(/\s+/)) { if (/^[?!:;»]+$/.test(tok) && w.length) w[w.length - 1] += ' ' + tok; else if (w.length && /^[«¿¡]$/.test(w[w.length - 1])) w[w.length - 1] += ' ' + tok; else w.push(tok); }
  if (w.length < 3) return null;
  const k = Math.min(w.length, max), out = [];
  for (let i = 0; i < k; i++) out.push(w.slice(Math.round(i * w.length / k), Math.round((i + 1) * w.length / k)).join(' '));
  return out;
}

// Phrase à reconstruire « sans indices » : la majuscule du début et la ponctuation de la fin désigneraient le premier
// et le dernier morceau. On les retire des morceaux ; l'écran les remet tout seul autour de la phrase construite.
const STARTERS = {
  en: "the a an my your his her its our their this that these those there here we you he she it they what where when why who how is are do does did can will in on at for with from to some any many every all no yes please now today tomorrow yesterday sometimes often always never then if and but so because let's don't can't",
  fr: "le la les l' un une des du de d' mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs ce cet cette ces je j' tu il elle on nous vous ils elles c'est il y a qui que quand où comment pourquoi est-ce aujourd'hui demain hier parfois souvent toujours maintenant ici là dans sur à en pour avec chez sans chaque tous toutes quel quelle oui non merci et mais donc alors si ne n' quelques plusieurs beaucoup au aux",
  es: 'el la los las un una unos unas mi mis tu tus su sus nuestro nuestra este esta estos estas yo tú él ella nosotros vosotros ellos ellas hay qué quién cuándo dónde cómo por no hoy mañana ayer siempre nunca ahora aquí en con para sin cada todos todas sí y pero porque si cuando muchos muchas algunos algunas del al me te se nos le lo',
};
export function neutral(parts, lang, known = new Set()) {
  const out = [...parts]; let lead = '', tail = '';
  // Ponctuation finale cherchée depuis la fin. Les phrases d'exemple sont coupées à 300 caractères à l'import : le coût reste négligeable.
  const last = out[out.length - 1], end = last.match(/[.!?…]+["»”)]*$/), body = end ? last.slice(0, end.index).trimEnd() : '';
  if (end && body) { out[out.length - 1] = body; tail = end[0]; }
  const start = out[0].match(/^([¿¡«"“(]+\s*)(.+)$/);
  if (start) { lead = start[1].trim(); out[0] = start[2]; }
  // Le premier mot perd sa majuscule seulement si c'est sans risque : mot-outil courant, ou mot vu en minuscules ailleurs
  // dans le paquet. Un nom propre (« Paris », « Marie ») et le « I » anglais gardent la leur.
  const first = (out[0].match(/^[^\s'’]+['’]?/) || [''])[0], low = first.toLowerCase().replace('’', "'");
  const safe = first !== low && !/^I(['’]|$)/.test(first) && (` ${STARTERS[lang] || ''} `.includes(` ${low} `) || known.has(low) || (low.length > 4 && low.endsWith('s') && known.has(low.slice(0, -1))));
  if (safe) out[0] = first.toLowerCase() + out[0].slice(first.length);
  return { parts: out, lead, tail };
}
// Mots vus en minuscules à l'intérieur des phrases du paquet (donc pas des noms propres).
const lowerWords = deck => (deck._lower ??= new Set(deck.cards.flatMap(c => [...c.examples.flatMap(e => e.split(/\s+/).slice(1)), ...c.word.split(/\s+/), ...(c.definition || '').split(/\s+/).slice(1)]).map(w => w.replace(/[^\p{L}'’-]/gu, '')).filter(w => w && w === w.toLowerCase())));

// Aide à l'écriture : la première lettre, avec ou sans la longueur du mot. Jamais plus : on n'épelle pas à la place de l'étudiant.
// 'initials' (premier rattrapage d'une expression de plusieurs mots, décision du 29 novembre 2026) : l'initiale de chaque
// mot, donc aussi le nombre de mots, sans aucune longueur (« t… d… l… p… » pour « tomber dans les pommes »).
// 'opening' (second rattrapage) : la première moitié des mots en toutes lettres (arrondie vers le bas, un mot au moins,
// jamais le dernier), puis l'initiale des suivants (« tomber dans l… p… », « Mieux vaut t… q… j… »).
const initial = w => (/^[^\p{L}\p{N}]*[\p{L}\p{N}]/u.exec(w) || [[...w][0] || ''])[0];
export const wordCount = answer => String(answer || '').trim().split(/\s+/).filter(Boolean).length;
const words2 = text => String(text || '').split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;
export function hintOf(answer, mode) {
  if (!mode || !answer) return '';
  if (mode === 'initials') return answer.trim().split(/\s+/).map(w => initial(w) + '…').join(' ');
  if (mode === 'opening') { const w = answer.trim().split(/\s+/), full = Math.min(w.length - 1, Math.max(1, Math.floor(w.length / 2))); return w.map((x, i) => (i < full ? x : initial(x) + '…')).join(' '); }
  if (mode === 'first') return answer[0] + '…';
  return answer.split(' ').map((w, i) => (i ? '_' : w[0]) + ' _'.repeat(Math.max(0, [...w].length - 1))).join('   ');
}

// Langues où l'accent d'un mot emprunté est facultatif : en anglais, « café » et « cafe » sont deux graphies admises.
const ACCENT_FREE = ['en'];
// Langues où l'article fait partie de ce qu'il faut savoir d'un nom (il porte le genre) : il est exigé quand la fiche
// l'écrit. Ailleurs (anglais), un article oublié ne donne qu'une remarque.
const ARTICLE_DUE = GENDERED_LANGS;
// Juge une réponse courte écrite (voir levels.js). second : c'est déjà le second essai.
// La forme exacte est exigée à tous les niveaux, mais un écart d'une lettre, d'un accent ou d'un signe (ç, ñ, œ)
// n'est jamais compté faux d'emblée : il donne un second essai, et la réussite compte alors comme aidée (voir
// submitTyped dans app.js). Au second essai, le même écart est une erreur.
// Il en va de même, en français et en espagnol, de l'article écrit sur la fiche (décision du 26 novembre 2026) :
// oublié (« café » pour « un café », « addition » pour « l'addition ») ou qui ne va pas avec le mot (« une café »),
// il donne un second essai. Un autre article qui convient au mot (« le café ») est accepté sans remarque. Seul ce
// que la forme attendue contient est exigé : dans une phrase à trou, l'article écrit hors du trou n'est pas demandé.
export const RETRY_GAP = 5;      // mots intercalés avant le premier rattrapage d'un mot raté
// Renvoie {ok, note} ; {retry:true, accent, slip, cap, article} pour un second essai (slip : 'accent' ou la lettre à
// revoir ; cap : sur une majuscule ; article : 'missing' ou 'wrong', seul ou en plus d'un autre écart) ;
// {retry:true, form} quand c'est l'autre forme du mot ; {retry:true, shape} pour le bon mot à une autre forme que celle
// de la phrase ; {retry:true, prep} pour le mot de la fiche sans sa préposition ; {empty:true} si rien n'est écrit.
export function judge(value, a, deck, second = false, fields = SPLIT_FIELDS) {
  if (a.parts) return judgeSplit(value, a, deck, second, fields);
  if (a.type === 'number') { const c = v => String(v).replace(/[\s.,]/g, ''); return c(value) ? { ok: c(value) === c(a.answer) } : { empty: true }; }
  const lang = String(deck.lang || '').slice(0, 2), free = ACCENT_FREE.includes(lang), due = ARTICLE_DUE.includes(lang);
  const near = spec(deck).near;
  // Un accent à revoir : accepté comme autre graphie en anglais, écart à corriger ailleurs.
  const accents = r => (r.ok && r.note === 'accent' ? (free ? { ok: true, note: 'variant' } : { ok: false, near: true, accent: true, slip: r.slip || 'accent', cap: !!r.cap, art: r.art }) : r);
  // L'article : écart à corriger là où il est exigé, simple remarque ailleurs.
  const strict = r0 => { const r = accents(r0); return due && r.ok && r.note === 'article' ? { ok: false, near: true, article: r.art || 'missing' } : r; };
  const plus = r => (due && r.art ? { article: r.art } : {});                 // écart d'article qui s'ajoute à un autre écart
  const opt = { lang, kind: a.kind }, loose = (x, list) => check(x, list, near, opt).ok;      // loose : le bon mot, accent ou article à part
  let r = strict(check(value, a.accepted, near, { ...opt, gender: a.gender }));
  if (r.empty) return r;
  if (!r.ok && lang === 'en' && sameSpelledOut(value, a.accepted)) return { ok: true };
  if (!r.ok && !r.accent && !r.article && a.both) {
    // Fiche à deux formes. Les deux formes écrites ensemble (« un serveur, une serveuse ») : c'est juste. L'autre forme
    // seule : le bon mot, mais pas la forme demandée ; l'étudiant a droit à un second essai.
    const parts = visible(value).replace(/\s+/g, ' ').trim().slice(0, 400).split(/\s*[\/,;]\s*|\s+(?:et|ou|and|or|y|o)\s+/i).map(x => x.trim()).filter(Boolean);
    if (parts.length > 1 && parts.length <= 3 && parts.every(x => loose(x, a.both)) && parts.some(x => loose(x, a.accepted))) {
      const each = parts.map(x => strict(check(x, a.both, near, opt)));
      if (each.every(x => x.ok)) return { ok: true, note: 'both' };
      r = each.find(x => !x.ok);                                              // les deux formes, mais un accent ou un article à revoir
    }
    else if (loose(value, a.both)) {
      if (second) return { ok: false, near: true };
      const art = strict(check(value, a.both, near, opt)).article;           // l'autre forme, et sans son article : le message dit les deux
      return { retry: true, form: a.ask || 'other', ...(art ? { article: art } : {}) };
    }
  }
  if (!r.ok && !r.accent && !r.article && a.lemmas) {                         // forme de base au lieu de la forme de la phrase
    const l = accents(check(value, a.lemmas, near, opt));
    if (l.ok) return { ok: true, note: 'form' };
    if (l.accent) r = l;
  }
  // Le mot de la fiche sans sa préposition (« se souvenir » pour « Se souvenir de quelque chose ») : le mot est retrouvé,
  // la préposition reste à trouver. Second essai, sans la montrer (décision du 5 décembre 2026) ; la même réponse au second
  // essai est une erreur. Un accent à revoir dans cette réponse ne change rien : le message dit ce qui manque.
  if (!r.ok && !r.near && !r.accent && !r.article && a.clipped?.length && (c => c.ok || c.note === 'accent')(check(value, a.clipped, near, opt))) return second ? { ok: false, near: true } : { retry: true, prep: true };
  // Le bon mot à une autre forme que celle de la phrase (« embauché » pour « embauchent ») : le mot est retrouvé, la
  // forme reste à trouver. Second essai, sans dire la forme (décision du 5 décembre 2026) ; l'infinitif, lui, est accepté
  // plus haut (lemmas). Une lettre d'écart garde son message à elle (near).
  if (!r.ok && !r.near && !r.accent && !r.article && a.shapes && otherForm(value, a.shapes.word, a.shapes.holds, a.shapes.known)) return second ? { ok: false, near: true } : { retry: true, shape: true };
  if (!r.ok && r.near) {
    if (second) return { ok: false, near: true };
    return r.accent ? { retry: true, accent: true, slip: r.slip, ...(r.cap ? { cap: true } : {}), ...plus(r) } : r.article ? { retry: true, article: r.article } : { retry: true, accent: false, ...plus(r) };
  }
  return r;
}

// ---------- Mot en deux morceaux (lot « Verbe séparé », décembre 2026) ----------
// « Can you ___ the light ___? », « ___ you come with us ___ you stay here. » : UN mot, écrit en deux morceaux. Deux écrans
// sont à l'essai, et ce réglage choisit entre eux (il est lu par l'affichage, app.js, et par le jugement, ci-dessous) :
//   2 : variante A, un champ par trou (« Entrée » dans le premier passe au second) ;
//   1 : variante B, un seul champ où les deux morceaux s'écrivent dans l'ordre, séparés par une espace (« turn on »,
//       « either or ») ; « turn … on » et « turn ... on » sont acceptés aussi.
export const SPLIT_FIELDS = 2;
// Ce que l'étudiant a écrit, ramené aux couples [premier morceau, second morceau] à juger. Avec deux champs : un seul couple.
// Avec un seul champ : la coupe est aux points de suspension s'il y en a ; sinon chaque espace est une coupe possible (un
// morceau peut avoir plusieurs mots : « not only … but also »), et la meilleure lecture est retenue. Douze mots lus au plus.
export function splitTyped(value, fields = SPLIT_FIELDS) {
  if (fields === 2) { const v = Array.isArray(value) ? value : [value, '']; return [[String(v[0] ?? '').slice(0, 200), String(v[1] ?? '').slice(0, 200)]]; }
  const text = String((Array.isArray(value) ? value.join(' ') : value) ?? '').slice(0, 400), dots = /…|\.{2,}/.exec(text);
  if (dots) return [[text.slice(0, dots.index), text.slice(dots.index + dots[0].length)]];
  const w = text.trim().split(/\s+/).filter(Boolean).slice(0, 12);
  if (w.length < 2) return [[w[0] || '', '']];
  return w.slice(1).map((_, k) => [w.slice(0, k + 1).join(' '), w.slice(k + 1).join(' ')]);
}
// Chaque morceau est jugé À SA PLACE, avec les règles d'un mot seul (judge) : forme exacte, accents exigés, infinitif accepté
// dans une phrase, autre forme du bon verbe. Les deux morceaux justes : c'est juste. Un seul écart qui donne droit à un second
// essai (une lettre, un accent, une autre forme), l'autre morceau étant juste : second essai, avec le message de cet écart.
// Tout le reste est une erreur ordinaire, sans demi-point : un morceau faux, les deux morceaux inversés (« on turn »),
// un écart dans chacun des deux. Rien d'écrit du tout : {empty:true}, comme pour un mot seul. Avec DEUX champs, un seul champ
// vide n'est jamais une erreur : {empty:true, part} (part : le champ vide), rien n'est jugé et le curseur y va (app.js).
// Avec un seul champ (variante B, gardée pour les tests), un morceau manquant reste une erreur ordinaire.
function judgeSplit(value, a, deck, second, fields) {
  const sub = i => ({ type: a.type, accepted: a.parts[i].accepted, lemmas: a.parts[i].lemmas, shapes: a.parts[i].shapes, kind: a.kind, gender: '' });
  let best = null, rank = -1;
  for (const pair of splitTyped(value, fields)) {
    const rs = [0, 1].map(i => judge(pair[i], sub(i), deck, second));
    const hard = rs.filter(r => !r.ok && !r.retry && !r.empty).length, retry = rs.filter(r => r.retry);
    const r = rs.every(x => x.empty) ? { ok: false, empty: true, ...(fields === 2 ? { part: 0 } : {}) } : fields === 2 && rs.some(x => x.empty) ? { ok: false, empty: true, part: rs.findIndex(x => x.empty) } : rs.some(x => x.empty) || hard ? { ok: false } : rs.every(x => x.ok) ? { ok: true, ...(rs.find(x => x.note) ? { note: rs.find(x => x.note).note } : {}) }
      : retry.length === 1 ? { ...retry[0], part: rs.indexOf(retry[0]) } : { ok: false };
    const v = r.ok ? 3 : r.retry ? 2 : r.empty ? 0 : 1;
    if (v > rank) { best = r; rank = v; }
    if (rank === 3) break;
  }
  return best || { ok: false, empty: true };
}

// L'échelle : la forme de l'exercice dépend de la boîte, et chaque boîte travaille un autre aspect du mot.
//   découverte : reconnaître le sens, puis choisir le mot dans une phrase ;
//   boîte 2 : retrouver le mot de tête à partir du sens, avant de voir les choix ;
//   boîte 3 : écrire le mot dans une phrase (réponse courte) ;
//   boîte 4 : reconstruire une phrase qui emploie le mot ;
//   boîte 5 : écrire le mot dans une situation de communication, sans la définition.
// Si une forme est impossible pour une fiche (pas d'exemple, expression en deux morceaux…), la suivante la remplace.
// Écoute (entendre le mot), oral (le dire, puis répéter une phrase avec la voix) et phrase libre alternent avec les
// formes écrites : une fiche sur deux, d'après son identifiant et le nombre de fois où elle a été revue (alt).
// audio = l'appareil peut lire le mot et l'étudiant peut écouter maintenant.
function ladder(deck, card, box, { audio = false, alt = false } = {}) {
  const cl = card.clozes.length > 0;
  // Mot grammatical avec glose (« Au (siècle) ») ou homographe (deux fiches « En ») : seule la phrase lève l'ambiguïté.
  const needsContext = (card.bare !== card.word || deck.homographs.has(card.key)) && cl;
  if (box <= 1) return needsContext ? ['cloze-choice'] : ['qcm'];
  if (box === 2) return needsContext ? ['cloze-choice', 'qcm-rev'] : audio && alt ? ['listen', 'qcm-rev'] : ['qcm-rev'];
  if (box === 3) return ['number', ...(audio && alt && !cl ? ['listen-type'] : []), 'cloze-type', 'type', 'cloze-choice', 'qcm-rev'];
  if (box === 4) return [...(audio && alt && !needsContext ? ['speak'] : []), 'order', 'cloze-type', 'type', 'cloze-choice', 'qcm-rev'];
  return ['number', ...(alt && !needsContext ? ['sentence'] : []), 'situation-type', 'type', 'cloze-type', 'cloze-choice', 'qcm-rev'];
}
// Aide graduée des unités longues (expressions, proverbes : longUnit, kinds.js), décision du 3 décembre 2026. Le premier
// essai est toujours sans cette aide. Après un échec à l'écrit sur une réponse de plusieurs mots : au premier rattrapage,
// l'initiale de chaque mot ; au second, les premiers mots en toutes lettres et l'initiale des suivants. Une réussite
// obtenue avec l'une ou l'autre aide est comptée comme aidée : l'éléphant ne grandit pas. Écrire d'emblée une expression
// ou un proverbe entier est une marche haute ; l'échelle garde à l'étudiant la fin à retrouver de tête. Choix
// « evidence-informed » : aucune étude lue en entier ne compare ces échelles pour des séquences en langue étrangère.
export const aidFor = (kind, tries) => (!longUnit(kind) ? null : tries === 1 ? 'initials' : tries === 2 ? 'opening' : null);
const hashInt = id => [...String(id)].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
// Formes où l'étudiant se juge lui-même en comparant avec un modèle.
export const SELF = ['speak', 'sentence', 'recall'];

// « Ancrer puis varier » : une fiche n'a qu'UNE réserve de phrases, dans l'ordre donné par l'enseignant. Tant que le mot est en
// boîte 1 (nouveau, ou retombé après une erreur), tous les écrans montrent la PREMIÈRE phrase : un contexte stable au tout début.
// Ensuite les AUTRES phrases tournent, une par révision (turn = nombre de révisions déjà faites) : des contextes variés. La première
// ne revient en tête que si le mot retombe en boîte 1. Rend les rangs des phrases, dans l'ordre où les montrer. Registre, section M.
export const ANCHOR_BOX = 1;

// ---------- Fuites entre fiches ----------
// Règle du 29 novembre 2026 : une question ne doit jamais donner la réponse d'une autre. Ce qu'une fiche montre (une phrase,
// son sens, sa situation) peut contenir le mot d'une autre fiche : deck.js le note dans card.echoes. Tant que cette autre
// fiche attend encore une question dans la séance (avoid : ensemble d'identifiants), la séance :
//   1. montre de préférence une phrase de la fiche qui ne contient aucun mot attendu (cleanFirst) ;
//   2. s'il n'y en a pas, ou si c'est le sens lui-même qui contient ce mot, pose la question APRÈS celle du mot concerné
//      (requeue), MOVES fois au plus par question : un mot raté revient deux fois, et deux fiches qui se citent l'une l'autre
//      ne peuvent pas se renvoyer la balle sans fin.
// Ce qui reste (deux fiches qui se citent, un mot raté qui revient) est compté dans stats.echo, pour pouvoir le mesurer.
// Les propositions d'un choix ne sont pas concernées : elles montrent des mots sans leur sens.
export const echoIn = (card, i, avoid) => (avoid && avoid.size ? (card.echoes?.ex?.[i] || []).filter(id => avoid.has(id)) : []);
export function cleanFirst(card, order, avoid) {
  if (!avoid || !avoid.size) return order;
  const bad = i => echoIn(card, i, avoid).length > 0;
  return [...order.filter(i => !bad(i)), ...order.filter(bad)];
}
const MOVES = 3, HOPS = 20, BUILDS = 3;      // déplacements au plus par question ; questions déplacées au plus avant d'en montrer une ; dont, au plus, celles qu'il a fallu construire pour le savoir
const movedOf = item => (Number.isInteger(item.moved) && item.moved > 0 ? item.moved : 0);
const AGAIN = Symbol('again');
const pendingOf = (queue, except) => { const s = new Set(); for (const i of queue) if (i.kind === 'quiz' && i.id !== except) s.add(i.id); return s; };
// Repose la question juste après la prochaine question de chaque mot qu'elle montrerait.
function requeue(queue, item, ids) {
  const at = Math.max(-1, ...ids.map(id => queue.findIndex(i => i.kind === 'quiz' && i.id === id)));
  queue.splice(at + 1, 0, { ...item, moved: movedOf(item) + 1 });
}
export function exampleOrder(card, box, turn = 0) {
  const n = (card.examples || []).length, all = Array.from({ length: n }, (_, i) => i);
  if (n < 2 || !(box > ANCHOR_BOX)) return all;      // une boîte illisible vaut la boîte 1 : on ancre
  const m = n - 1, k = Number.isFinite(+turn) ? Math.round(+turn) - 1 : 0, start = 1 + ((k % m) + m) % m, rest = all.slice(1);
  return [...rest.slice(start - 1), ...rest.slice(0, start - 1), 0];      // la phrase du tour, les autres, puis la première
}

// opts.force : forme imposée (rattrapage, phrase « bonus » du jour, défi, aperçu). opts.contrast : {text, id} de la
// mauvaise réponse donnée juste avant ; le rattrapage oppose alors la bonne réponse à cette erreur précise.
// opts.help : aide maximale à l'écriture (rattrapage). opts.gate : impose le rappel de tête (aperçu des exercices).
// opts.initials, opts.opening : premier et second rattrapage d'une expression ou d'un proverbe de plusieurs mots ; l'aide
// donne l'initiale de chaque mot, puis les premiers mots (voir aidFor), et la réussite est alors comptée comme aidée (activity.aided).
export function buildActivity(deck, card, box, rnd = Math.random, { force = null, prefer = [], contrast = null, help = false, gate = false, initials = false, opening = false, audio = false, vary = false, turn = 0, mixed = false, avoid = null, lead = null, known = null } = {}) {
  const mean = c => meaning(c, deck.help), L = spec(deck), lures = L.options - 1;
  // holds : la catégorie de la fiche admet un mot d'attente. La langue et la case « aussi après la particule » (either)
  // disent quelles écritures du complément sont justes (answers, match.js).
  const holds = takesHolder(kindOf(card, deck.lang)) ? { lang: String(deck.lang || '').slice(0, 2), either: card.either === true, tonic: card.tonic === true } : false;
  // Trois mots au plus dans un trou. Une expression ou un proverbe (longUnit) s'écrit en entier dans sa phrase, quelle que
  // soit sa longueur, sauf si le trou prend toute la phrase : la question « écris le mot », d'après le sens, est alors plus claire.
  const long = longUnit(kindOf(card, deck.lang)), sentenceWide = c => words2(c.text) <= c.n;
  const line = kindOf(card, deck.lang) === 'formule';      // phrase toute faite : écrite en entier, comme une unité longue
  const typable = c => c && !c.multi && (c.n <= 3 || ((long || line) && !sentenceWide(c))) && !!visible(c.answer), discontinuous = /…|\.\.\./.test(card.word);
  // Mot en deux morceaux (voir SPLIT_FIELDS) : une phrase à deux trous s'écrit quand elle a exactement deux trous, de trois
  // mots au plus chacun, et qu'il reste des mots autour. duo : les deux morceaux d'une fiche NOTÉE en deux morceaux (« Either
  // … or ») ; base2 : ceux de la fiche à l'infinitif, pour l'accepter à la place de la forme de la phrase (« turn », « off »).
  const duo = pieces(card.word, holds), base2 = halves(card.word, holds);
  const bit = (c, i) => c.text.slice(c.spans[i].start, c.spans[i].end);
  const two = c => !!c && c.multi === true && c.spans.length === 2 && [0, 1].every(i => { const x = visible(bit(c, i)).trim(); return !!x && x.split(/\s+/).length <= 3; }) && !sentenceWide(c);
  // Verbe prépositionnel (en anglais : « prepositional & phrasal verbs ») : un trou qui ne prend que le verbe (« turn » dans
  // « Turn the light on. », « pense » dans « J'y pense. ») laisserait à l'écran, ou hors de la question, le petit mot
  // qu'il faut justement retenir. La phrase à trous n'est proposée à l'écrit que si le trou
  // contient le verbe entier ; sinon l'étudiant écrit le verbe d'après son sens.
  const words = unheld(apos(card.bare).toLowerCase().replace(/…|\.\.\./g, ' ')).replace(ARTICLE, '').trim().split(/\s+/).length;      // les points de « To turn … on » ne sont pas un mot
  const whole = c => kindOf(card, deck.lang) !== 'verbe prépositionnel' || c.n >= words;
  const first = card.clozes.find(c => card.examples[0] && c.text === apos(card.examples[0]));      // phrase à trous du premier exemple
  // Ordre des phrases pour cette rencontre. En séance, il suit le nombre de révisions ; ailleurs (défi, aperçu), le départ est tiré au sort.
  // lead : la phrase montrée à la découverte quand ce n'était pas la première (elle en contenait un mot attendu) ; tant que
  // le mot est en boîte 1, elle reste la phrase de tous les écrans. avoid : les fiches qui attendent encore une question ;
  // une phrase qui contient le mot de l'une d'elles passe après les autres (voir « Fuites entre fiches »).
  const exs = card.examples.map(apos), base = exampleOrder(card, box, vary ? turn : card.clozes.length ? Math.floor(rnd() * exs.length) : 0);
  const led = box <= ANCHOR_BOX && Number.isInteger(lead) && base.includes(lead) ? [lead, ...base.filter(i => i !== lead)] : base;
  const rank = cleanFirst(card, led, avoid), bad = i => echoIn(card, i, avoid).length > 0, idxOf = c => (c ? exs.indexOf(c.text) : -1);
  const awaited = ids => (avoid && avoid.size ? (ids || []).filter(id => avoid.has(id)) : []);
  const turnClozes = rank.map(i => card.clozes.find(c => c.text === exs[i])).filter(Boolean), cl = turnClozes[0] || null;
  const surface = d => (d.clozes.length ? lowerFirst(pick(d.clozes, rnd).answer, d.word) : null);
  // Forme d'un mot piège pour le trou d'une phrase. Si la réponse est le mot à sa forme de base (« embaucher », « cow »),
  // le mot piège est donné à sa forme de base lui aussi. Si la réponse est fléchie (« embauché », « cows »), il faut une
  // forme du mot piège qui se termine de la même façon (« licencié », « pigs »). Aucune forme convenable : la fiche n'est
  // pas proposée, plutôt qu'un mot qui ne tiendrait pas dans la phrase.
  const lemma = c => apos(c.bare).replace(/^de (?:la\s+|l')/i, '').replace(ARTICLE, '').trim(), count = x => x.trim().split(/\s+/).length, verb = isVerb(kindOf(card, deck.lang));
  // Terminaison d'une forme : pour un verbe en plusieurs mots, elle se lit sur le verbe lui-même (« breaks » dans « breaks down »,
  // « souvient » dans « se souvient de »), pas sur le petit mot qui le suit : sinon « rely on » passerait pour la forme de « breaks down ».
  const headOf = x => { const w = apos(String(x)).trim().split(/\s+/); return verb && w.length > 1 ? (/^(?:me|te|se|nous|vous|nos|os|[mts]')$/i.test(w[0]) ? w[1] : w[0]) : String(x); };
  const last = x => shapeOf(headOf(x), deck.lang, verb);
  const formFor = (answer, d) => {
    const base = answer.toLowerCase() === lemma(card).toLowerCase();
    const pool = base ? [lemma(d)] : d.clozes.filter(x => !x.multi).map(x => lowerFirst(x.answer, d.word)).filter(f => f.toLowerCase() !== lemma(d).toLowerCase() && last(f) === last(answer));
    return caseLike(pool.find(f => f && count(f) === count(answer)) || null, answer);
  };
  // Les signes invisibles ne comptent pas dans l'indice. Les initiales ne valent que pour une réponse de plusieurs mots.
  const byInitials = answer => (initials || opening) && wordCount(visible(answer)) > 1;
  const hint = answer => hintOf(visible(answer), byInitials(answer) ? (opening ? 'opening' : 'initials') : help ? 'pattern' : L.hint);
  // Un proverbe est une phrase : son aide garde la majuscule de la fiche (« M… v… t… q… j… »), que les formes acceptées n'ont pas.
  const asWritten = v => (kindOf(card, deck.lang) === 'proverbe' && /^\p{Lu}/u.test(visible(card.word).trim()) ? v.charAt(0).toUpperCase() + v.slice(1) : v);
  // Une seule forme par question pour une fiche qui en a deux ; elle alterne d'une révision à l'autre.
  const forms = formsOf(card, deck.lang), fi = forms.length ? (hashInt(card.id) + box + turn) % forms.length : 0, form = forms[fi] || null;
  // Une proposition s'écrit comme sa fiche : la seconde forme (« une serveuse ») prend la majuscule de « Un serveur / une serveuse »,
  // sinon elle se repérerait à sa minuscule parmi « Un bateau » et « Un loyer » (règle : rien ne s'élimine par la casse).
  const cased = (d, v) => (/^\p{Lu}/u.test(visible(d.word).trim()) ? v.charAt(0).toUpperCase() + v.slice(1) : v);
  const one = d => { const f = d.id === card.id ? forms : formsOf(d, deck.lang); return f.length ? cased(d, f[Math.min(fi, f.length - 1)].text) : d.bare; };
  const asked = form ? { both: answers(card.word, holds), ask: form.gender, say: form.text } : {};
  // Genre connu de la forme demandée (pour juger l'article quand celui de la fiche ne le montre pas : « l'addition »),
  // et consigne : là où l'article est exigé, la question le dit (« Écris le mot avec son article »).
  const sex = form ? form.gender : genderOf(card), lang2 = String(deck.lang || '').slice(0, 2), kind = kindOf(card, deck.lang);
  const wantsArticle = v => ARTICLE_DUE.includes(lang2) && (kind === 'nom' || kind === 'autre') && v.length > 0 && v.every(x => !!articleOf(x, lang2));
  const choice = (answer, ds, extra = {}) => {
    if (!answer || ds.length < (mixed || contrast ? 1 : Math.min(2, lures))) return null;
    // Même casse pour toutes les propositions (décision du 19 décembre 2026) : une seule majuscule désignerait la réponse, ou
    // l'écarterait. La casse de la réponse fait foi (un nom propre garde la sienne). Pas pour un choix entre images ou phrases.
    // Une phrase entière garde toujours sa majuscule : « bear with me. » parmi « I didn't catch that. » désignerait la réponse.
    if (!extra.pics && !extra.situation && !extra.cloze && lookOf(answer) === 'phrase') {
      const cap1 = x => (x ? x.replace(/^([^\p{L}]*)(\p{L})/u, (_, a, b) => a + b.toUpperCase()) : x);
      answer = cap1(answer); ds = ds.map(d => (d && typeof d.text === 'string' ? { ...d, text: cap1(d.text) } : d));
      if (contrast?.text) contrast = { ...contrast, text: cap1(contrast.text) };
    }
    else if (!extra.pics && !extra.situation) {
      const up = /^\p{Lu}\p{Ll}/u.test(answer), fix = x => (typeof x !== 'string' || !x ? x : up ? x[0].toUpperCase() + x.slice(1) : /^\p{Lu}\p{Ll}/u.test(x) ? x[0].toLowerCase() + x.slice(1) : x);
      ds = ds.map(d => (d && typeof d.text === 'string' ? { ...d, text: fix(d.text) } : d)).filter((d, i, all) => d?.text !== answer && all.findIndex(x => x?.text === d?.text) === i);
      if (contrast?.text) contrast = { ...contrast, text: fix(contrast.text) };
    }
    const keep = contrast && contrast.text !== answer ? [contrast] : ds;
    const options = shuffle([answer, ...keep.map(d => d.text)], rnd);
    // Choix parmi des images : chaque proposition doit avoir la sienne. La mauvaise réponse du rattrapage (contrast) n'a pas
    // toujours été tirée parmi les mots pièges : son image est alors celle de sa fiche. S'il en manque une seule, tout le
    // choix repasse en texte : jamais une case vide à côté d'un dessin.
    let pics = extra.pics || null;
    if (pics) {
      const own = o => { const c = contrast && o === contrast.text && Object.hasOwn(deck.byId, contrast.id) ? deck.byId[contrast.id] : null; return c && /^data:image\//i.test(c.image || '') && mean(c) === o ? c.image : ''; };
      pics = Object.fromEntries(options.map(o => [o, (Object.hasOwn(pics, o) && pics[o]) || own(o)]));
      if (options.some(o => !pics[o])) pics = null;
    }
    const { pics: _, ...rest } = extra;
    return { answer, options, from: Object.fromEntries(keep.filter(d => d.id).map(d => [d.text, d.id])), ...rest, ...(pics ? { pics } : {}) };
  };
  // Fiche anglaise à complément (« to take something offline ») : dans la phrase, « this » vaut « it ».
  const slotted = String(deck.lang || '').slice(0, 2) === 'en' && /\b(?:something|sth)\b/i.test(card.word);
  const written = (c, extra = {}) => (typable(c) ? { cloze: c, answer: c.answer, accepted: [...swapAlts(c.answer, card.word), ...(slotted ? pronounSwaps(c.answer) : [])], wide: noArt(norm(c.answer)).split(' ').filter(Boolean).length > 1, lemmas: answers(card.word, holds), clipped: clipped(card.word, holds, [c.answer]), shapes: { word: card.word, holds: !!holds, known: card.clozes.filter(x => !x.multi).map(x => x.answer) }, hint: hint(c.answer), kind, gender: forms.length ? '' : genderOf(card), ...extra } : null);
  // Phrase à deux trous, écrite : chaque morceau a sa forme attendue, son infinitif accepté et ses autres formes (second essai).
  // Aucune forme « sans préposition » (clipped) : un seul morceau juste est une erreur ordinaire.
  const written2 = c => {
    const got = [0, 1].map(i => bit(c, i)), all = card.clozes.filter(two);
    const parts = got.map((x, i) => ({ answer: x, accepted: [x], lemmas: [...new Set(base2.map(h => h[i]))], ...(base2.length ? { shapes: { word: [...new Set(base2.map(h => h[i]))].join(' / '), holds: false, known: all.map(k => bit(k, i)) } } : {}) }));
    return { cloze: c, answer: c.answer, accepted: [got.join(' ')], parts, wide: true, hint: hint(got.join(' ')), kind, gender: '' };
  };
  // Fiche notée en deux morceaux, écrite à partir du sens : les deux morceaux de la fiche, dans l'ordre.
  const typed2 = () => (duo.length && !isNumber(card.definition) && duo[0].every(visible) ? { answer: card.word, accepted: [duo[0].join(' ')], parts: [0, 1].map(i => ({ answer: duo[0][i], accepted: [...new Set(duo.map(h => h[i]))] })), hint: hint(duo[0].join(' ')), kind, gender: '' } : null);
  // Aux niveaux A1 et A2, le sens se choisit parmi des images quand le paquet en a assez : une définition en langue
  // apprise est elle-même difficile à lire pour un débutant.
  const meanings = extra => {
    const shown = c => /^data:image\//i.test(c.image || '');      // image intégrée au paquet : elle s'affichera à coup sûr
    if (LIMITS[deck.level]?.image && shown(card)) {
      const ds = distractors(deck, card, lures, rnd, d => (shown(d) ? mean(d) : null), prefer, { known, mixed, sense: mean });
      // Écoute d'une seule forme (« une serveuse ») : l'image de cette forme, quand la fiche en a une.
      if (ds.length === lures) return choice(mean(card), ds, { pics: Object.fromEntries([[mean(card), faceOf(card, extra.say && form ? fi : 0)], ...ds.map(d => [d.text, deck.byId[d.id].image])]), ...extra });
    }
    return choice(mean(card), distractors(deck, card, lures, rnd, mean, prefer, { known, mixed, sense: mean }), extra);
  };
  const sayable = !isNumber(card.definition);
  const make = {
    qcm: () => meanings({}),
    // Écoute : le mot est entendu, pas montré. L'étudiant choisit son sens, ou l'écrit.
    listen: () => (sayable ? meanings({ listen: true, ...(form ? { say: form.text } : {}) }) : null),
    'listen-type': () => (discontinuous || !sayable ? null : (v => (v.length ? { answer: form ? form.text : card.word, accepted: v, hint: hint(v[0]), listen: true, ...asked, ask: '', gender: sex, kind } : null))(answers(form ? form.text : card.word, holds).filter(visible))),      // la forme entendue : inutile de la nommer
    // Oral : l'étudiant dit le mot à partir de son sens, compare avec la voix, puis répète une phrase en même temps qu'elle.
    speak: () => {
      const cloze = turnClozes.find(c => !c.multi) || null, model = cloze ? cloze.text : exs[rank[0]] || '';
      return sayable && model ? { answer: card.bare, model, cloze, self: true } : null;
    },
    // Phrase libre : l'étudiant compose une phrase avec le mot, puis la compare aux phrases modèles.
    // Pas pour une phrase toute faite (« À tes souhaits ! ») ni pour un proverbe : ce sont déjà des phrases entières, on ne fait
    // pas « une phrase avec » (signalé le 16 décembre 2026). L'échelle passe à la suite : la situation (« Que dis-tu… ? »).
    sentence: () => {
      if (kind === 'formule' || kind === 'proverbe') return null;
      const five = card.examples.slice(0, 5).map((_, i) => i), clean = five.filter(i => !bad(i)), models = (clean.length ? clean : five).map(i => exs[i]);
      return models.length ? { answer: card.bare, models, modelClozes: models.map(m => card.clozes.find(c => c.text === m) || null), self: true } : null;
    },
    'qcm-rev': () => choice(one(card), distractors(deck, card, lures, rnd, one, prefer, { known, form: true, mixed, sense: mean })),
    // Phrase à compléter par un choix. Quand la fiche fournit des mots pièges écrits pour son premier exemple, ce sont
    // eux les leurres : ils s'insèrent dans la phrase sans faute de grammaire. Sinon, les leurres sont des mots du paquet.
    'cloze-choice': () => {
      const fit = w => (first && !ARTICLE.test(first.answer) ? w.replace(ARTICLE, '') : w).trim();
      // Un mot piège écrit pour la fiche n'est gardé que s'il commence comme la réponse : sinon l'élision ou « a / an » le trahit.
      const own = first ? [...new Set((card.distractors || []).map(fit))].filter(w => w && w.toLowerCase() !== first.answer.toLowerCase() && w.trim().split(/\s+/).length === first.answer.trim().split(/\s+/).length && (!tightGap(first, deck.lang) || startOf(w, deck.lang) === startOf(first.answer, deck.lang))).slice(0, lures) : [];
      // « Adjectif ou nom + préposition », expression : aucun choix, même avec des mots pièges écrits pour la fiche. Verbe prépositionnel :
      // un trou qui ne prend que le verbe laisse la préposition dans la phrase, et elle désigne la réponse (« Il ___ des soldes. »).
      // Après la première réussite, la phrase change (décision du 19 décembre 2026) : revoir le mot dans des phrases variées le fait mieux
      // retenir que revoir toujours la même (Pagán et Nation, 2019). Les leurres sont alors des mots du paquet déjà découverts.
      if (own.length && known && box > ANCHOR_BOX && cl && cl !== first && !cl.multi && !bad(idxOf(cl)) && choosable(kindOf(card, deck.lang)) && whole(cl)) {
        const answer = lowerFirst(cl.answer, card.word), ds = distractors(deck, card, lures, rnd, d => (d.id === card.id ? answer : formFor(answer, d)), prefer, { known, form: true, strict: tightGap(cl, deck.lang), gender: kindOf(card, deck.lang) === 'nom' && genderGap(cl, deck.lang), number: kindOf(card, deck.lang) === 'nom', sense: mean });
        if (ds.length === lures && ds.every(d => known.has(d.id))) { const a = choice(answer, ds, { cloze: cl }); if (a) return a; }
      }
      const c = own.length && (!bad(0) || !cl || bad(idxOf(cl))) ? first : cl; if (!c || !choosable(kindOf(card, deck.lang)) || !whole(c)) return null;
      if (c.multi && (!discontinuous || holds)) return null;      // verbe en deux morceaux (« To turn something on », « To turn … on ») : pas de choix, comme avant ; les autres fiches notées en deux morceaux (« Either … or ») gardent le leur
      const answer = lowerFirst(c.answer, card.word), mine = shuffle(own, rnd).map(text => ({ text }));
      const rest = distractors(deck, card, lures, rnd, d => (d.id === card.id ? answer : formFor(answer, d)), prefer, { known, form: true, strict: tightGap(c, deck.lang), gender: kindOf(card, deck.lang) === 'nom' && genderGap(c, deck.lang), number: kindOf(card, deck.lang) === 'nom', mixed, sense: mean }).filter(d => !own.includes(d.text));
      // Des leurres déjà rencontrés (24 décembre 2026) : si la bonne réponse est le seul mot connu, on la trouve sans rien lire. Un mot
      // piège de la fiche au plus, puis des mots du paquet déjà découverts ; les autres pièges complètent s'il en manque.
      const met = known ? rest.filter(d => known.has(d.id)) : [], few = met.length >= lures - 1 ? [...met.slice(0, lures - 1), ...mine.slice(0, 1), ...met.slice(lures - 1)] : [...met, ...mine, ...rest.filter(d => !met.includes(d))];
      return choice(answer, (known ? few : [...mine, ...rest]).slice(0, lures), { cloze: c });
    },
    'cloze-type': () => { const c = turnClozes.find(x => ((typable(x) || two(x)) && whole(x))); return two(c) ? written2(c) : written(c); },
    'situation-type': () => (card.situation && !bad(0) && !awaited(card.echoes?.sit).length ? written(first, { situation: card.situation }) : null),
    type: () => (discontinuous ? typed2() : isNumber(card.definition) ? null : (v => (v.length ? { answer: form ? form.text : card.word, accepted: v, hint: hint(asWritten(v[0])), ...asked, gender: sex, kind, art: wantsArticle(v), clipped: clipped(form ? form.text : card.word, holds), ...(kind === 'formule' && card.situation && !awaited(card.echoes?.sit).length ? { situation: card.situation } : {}) } : null))([...answers(form ? form.text : card.word, holds), ...(!holds && lang2 === 'en' ? filled(form ? form.text : card.word) : [])].filter(visible))),
    order: () => {
      for (const text of rank.map(i => exs[i])) {
        const raw = chunks(text, L.chunks);
        if (!raw) continue;
        // Le mot de la fiche lui-même, en tête de phrase (« Horses live on farms. »), perd sa majuscule comme les autres.
        const all = lowerWords(deck), own = new Set(card.clozes.map(c => lowerFirst(c.answer, card.word).split(/\s+/)[0]).filter(w => w === w.toLowerCase()));
        const { parts, lead, tail } = neutral(raw, deck.lang, { has: w => all.has(w) || own.has(w) });
        let mixed = parts.map((t, k) => ({ k, text: t }));
        for (let i = 0; i < 6; i++) { mixed = shuffle(mixed, rnd); if (mixed.map(c => c.text).join(' ') !== parts.join(' ')) break; }
        return { answer: text, solution: parts, chunks: mixed, lead, tail };
      }
      return null;
    },
    situation: () => (card.situation && card.examples[0] && !bad(0) && !awaited(card.echoes?.sit).length
      ? (ds => (ds.length === 2 ? choice(card.examples[0], ds, { situation: card.situation }) : null))(distractors(deck, card, 2, rnd, d => d.examples[0], prefer, { known, mixed }))
      : null),
    number: () => (isNumber(card.definition) ? { answer: card.definition.trim(), accepted: [card.definition.trim()] } : null),
  };
  // Mots attendus que cette activité montrerait malgré tout : dans la phrase retenue, dans le sens (affiché dans la question
  // ou dans le retour, quelle que soit la forme) ou dans la situation. La séance s'en sert pour déplacer la question.
  const left = (type, a) => {
    if (!avoid || !avoid.size) return {};
    const shown = a.cloze ? [idxOf(a.cloze)] : a.model ? [exs.indexOf(a.model)] : a.models ? a.models.map(m => exs.indexOf(m)) : type === 'order' ? [exs.indexOf(a.answer)] : [];
    const ids = [...new Set([...shown.flatMap(i => echoIn(card, i, avoid)), ...awaited(card.definition ? card.echoes?.def : []), ...(a.situation ? awaited(card.echoes?.sit) : [])])];
    return ids.length ? { echo: ids } : {};
  };
  // Image par forme : « nth » dit laquelle des deux formes la question montre ou demande (0 ou 1). Une phrase porte la forme qu'elle
  // contient ; une question sur une seule forme (écrire, entendre, choisir le mot) porte la forme tirée pour cette révision.
  const nthOf = (type, a) => {
    if (forms.length !== 2) return {};
    const sentence = a.cloze && !a.cloze.multi ? a.cloze : card.clozes.find(c => !c.multi && c.text === (type === 'order' ? a.answer : type === 'situation' ? card.examples[0] : a.model));
    if (sentence) return { nth: formIndex(forms, sentence.answer) };
    return ['type', 'listen-type', 'listen', 'qcm-rev'].includes(type) ? { nth: fi } : {};
  };
  const alt = vary && (hashInt(card.id) + box + turn) % 2 === 0;     // vary : la session fait alterner les formes ; sinon l'échelle écrite seule
  // Phrase toute faite (« À tes souhaits ! ») : elle se demande à partir de sa situation dès la première question écrite,
  // et non plus seulement en boîte 5 (décisions des 28 novembre et 5 décembre 2026) : savoir QUAND on la dit fait partie de
  // ce qu'il faut retenir. Une forme imposée (force) n'est pas changée.
  const sited = list => (kind === 'formule' && card.situation ? list.flatMap(t => (t === 'cloze-type' || t === 'type' ? ['situation-type', t] : [t])) : list);
  for (const type of [force, ...sited(ladder(deck, card, box, { audio, alt }))]) {
    const a = type && make[type]?.();
    if (!a) continue;
    // gated : l'étudiant cherche d'abord la réponse de tête, les choix n'apparaissent qu'ensuite.
    // Dès la boîte 1 (décision du 14 décembre 2026) : le premier choix après la fiche de découverte commence lui aussi par
    // une recherche de tête. Choisir parmi des propositions ne sollicite que la reconnaissance ; chercher d'abord dans sa
    // mémoire en fait un vrai rappel, sans rien écrire ni ajouter d'échec visible.
    const gated = !!a.options && type !== 'situation' && type !== 'listen' && (gate || (!contrast && !force));
    return { type, cardId: card.id, gated, rank, ...a, ...(a.accepted && byInitials(a.accepted[0]) ? { aided: true, aid: opening ? 'opening' : 'initials' } : {}), ...nthOf(type, a), ...left(type, a) };
  }
  // Aucune forme de l'échelle n'est possible en respectant la règle des catégories (fiche seule de sa catégorie) :
  // plutôt que de mêler les catégories, on demande d'écrire le mot (phrase à trou, sinon le mot d'après son sens).
  if (!mixed) for (const type of sited(['cloze-type', 'type'])) { const a = make[type]?.(); if (a) return { type, cardId: card.id, gated: false, rank, ...a, ...(a.accepted && byInitials(a.accepted[0]) ? { aided: true, aid: opening ? 'opening' : 'initials' } : {}), ...nthOf(type, a), ...left(type, a) }; }
  // Dernier recours, quand rien ne peut être choisi ni écrit (fiche seule de sa catégorie, sans phrase, mot en deux parties) :
  // un rappel de tête. L'étudiant retrouve le mot d'après son sens, le découvre, puis se juge. Aucune catégorie n'est mêlée
  // et aucune fiche ne reste sans exercice.
  return { type: 'recall', cardId: card.id, gated: false, rank, answer: card.bare, self: true, ...left('recall', {}) };
}

// Tableau d'association (mots et sens) et banque de mots : formes à plusieurs fiches, sans effet sur les boîtes.
// Un sens en trop (décision du 1er décembre 2026) : avec autant de sens que de mots, la dernière paire serait donnée. Le
// sens ajouté vient d'une autre fiche de la même catégorie, la plus proche possible des mots du tableau (début, thème), jamais
// une voisine ni un sens presque identique à l'un de ceux du tableau : il doit pouvoir tromper sans être une seconde bonne
// réponse. Si le paquet n'a aucune fiche qui convienne, un mot du tableau est retiré et son sens reste : il y a toujours un
// sens de plus que de mots. Le tableau est réussi quand tous les mots sont associés ; le sens en trop reste seul.
export function matchStep(deck, ids, rnd) {
  const sense = c => gloss(c, deck.help) || meaning(c, deck.help);
  let cards = ids.map(id => deck.byId[id]);
  const lead = cards[0], fits = c => !ids.includes(c.id) && kindOf(c) === kindOf(lead) && !!sense(c)
    && !cards.some(m => m.neighbours?.includes(c.id) || c.neighbours?.includes(m.id) || sameSense(sense(c), sense(m)));
  const near = shuffle(deck.cards.filter(fits), rnd).map((c, k) => ({ c, k, v: alike(deck, lead, c, lead.bare, c.bare) })).sort((x, y) => y.v - x.v || x.k - y.k).slice(0, 3).map(x => x.c);
  let spare = null;
  if (near.length) { const c = pick(near, rnd); spare = { id: '+' + c.id, meaning: sense(c), spare: true }; }
  else if (cards.length >= 3) { const out = cards[cards.length - 1]; cards = cards.slice(0, -1); spare = { id: '+' + out.id, meaning: sense(out), spare: true }; }
  const pairs = cards.map(c => ({ id: c.id, word: c.bare, meaning: sense(c) }));
  return { card: lead, activity: { type: 'match', multi: true, left: shuffle(pairs, rnd), right: shuffle(spare ? [...pairs, spare] : pairs, rnd), spare: !!spare } };
}
function bankStep(deck, ids, pool, rnd) {
  const items = ids.map(id => deck.byId[id]).map(c => { const cloze = c.clozes.find(x => !x.multi); return { id: c.id, cloze, answer: lowerFirst(cloze.answer, c.word) }; });
  const answers = items.map(i => i.answer), extra = [];
  const lead = deck.byId[ids[0]], near = shuffle(pool.filter(c => !ids.includes(c.id) && c.clozes.length), rnd).map((c, k) => ({ c, k, v: alike(deck, lead, c, lead.bare, c.bare) })).sort((x, y) => y.v - x.v || x.k - y.k).map(x => x.c);
  for (const c of near) {
    const s = lowerFirst(c.clozes[0].answer, c.word);
    if (!answers.includes(s) && !extra.includes(s)) extra.push(s);
    if (extra.length === 2) break;
  }
  return { card: deck.byId[ids[0]], activity: { type: 'bank', multi: true, items, bank: shuffle([...answers, ...extra], rnd) } };
}

// Nombre de nouveaux mots admis selon le nombre de révisions dues.
export const roomFor = (due, maxNew) => (due >= 20 ? 0 : due >= 10 ? Math.min(maxNew, 2) : maxNew);

// Scènes prêtes : tous leurs mots du paquet ont été découverts, et l'étudiant ne les a pas encore lues. Une scène sans
// mot du paquet n'est jamais montrée. La liste des scènes lues est gardée dans la progression du paquet (_scenes).
export const SCENES_PER_SESSION = 2;
export const scenesRead = P => new Set(Array.isArray(P?._scenes?.read) ? P._scenes.read : []);
export function readyScenes(deck, P) {
  const read = scenesRead(P);
  return (deck.sceneList || []).filter(sc => sc.ids.length && !read.has(sc.id) && sc.ids.every(id => P[id] && !isNew(P[id])));
}
// _scenes : { read : scènes lues ; at : jour de lecture de chacune ; gaps : scènes déjà faites en trous ; later : jour du dernier « Plus tard » }.
// Une scène lue avant ce lot n'a pas de date : elle a forcément été lue un jour précédent.
export function markSceneRead(P, id, now = Date.now()) {
  const old = P._scenes || {}, read = [...scenesRead(P)].filter(x => x !== id), keep = [...read, id].slice(-200);
  const at = Object.fromEntries(Object.entries(old.at || {}).filter(([k]) => keep.includes(k)));
  if (!Number.isFinite(at[id])) at[id] = now;      // relire une scène ne repousse pas sa scène à trous
  P._scenes = { ...old, read: keep, at };
}

// ---------- Scène à trous (lot du 15 décembre 2026) ----------
// La même scène revient, un autre jour, avec ses mots du paquet effacés. Elle revient quand elle a été lue au moins un jour
// plus tôt (texte entier jamais affiché le jour même) et que tous ses mots ont dépassé la boîte 1 (chacun a déjà été
// retrouvé de tête au moins une fois). Les trous viennent AVANT l'écoute : l'écoute soufflerait les réponses.
// Elle est proposée en DÉBUT de séance, jamais imposée (« Plus tard ») : en fin de séance, ses mots viendraient d'être
// révisés quelques minutes plus tôt, et une réussite comptée serait une réussite facile.
// Chaque trou compte comme le premier essai du jour pour son mot, réussi ou raté, et remplace sa question du jour.
// Il ne compte pas si le mot a déjà répondu aujourd'hui (une seule réponse par jour compte pour le calendrier), ni pour un
// mot prouvé au positionnement qui attend sa preuve écrite à partir du sens. Le troupeau ne bouge pas : un éléphant ne
// rejoint le troupeau que par un mot écrit à partir de son sens, jamais par un trou entouré d'une histoire qu'il a déjà lue.
export const GAPS_MAX = SCENE_GAPS_MAX;      // trous au plus par scène : au-delà, la scène devient une liste de mots
const dayStart = now => new Date(now).setHours(0, 0, 0, 0);
export const gapsDone = P => new Set(Array.isArray(P?._scenes?.gaps) ? P._scenes.gaps : []);
export function gapScenes(deck, P, now = Date.now()) {
  const read = scenesRead(P), done = gapsDone(P), at = P?._scenes?.at || {}, today = dayStart(now);
  if (Number.isFinite(P?._scenes?.later) && P._scenes.later >= today) return [];      // « Plus tard » : plus proposée aujourd'hui
  // Chaque trou doit pouvoir compter : aucun de ses mots n'a déjà répondu aujourd'hui, aucun n'attend sa preuve « déjà su ».
  // Sinon la scène attend le lendemain : « chaque trou compte comme une question » reste vrai.
  const fresh = st => !(Number.isFinite(st.fsrs?.last_review) && st.fsrs.last_review >= today) && st.recheck !== true;
  return (deck.sceneList || []).filter(sc => sc.gapIds?.length && read.has(sc.id) && !done.has(sc.id) && !(Number.isFinite(at[sc.id]) && at[sc.id] >= today)
    && !sc.dense && sc.ids.every(id => P[id] && boxOf(P[id]) >= 2 && fresh(P[id])));      // trop dense (un trou pour moins de 20 mots) : à lire seulement
}
export function markGapsDone(P, id) {
  const old = P._scenes || {}, gaps = [...gapsDone(P)].filter(x => x !== id);
  P._scenes = { ...old, read: Array.isArray(old.read) ? old.read : [], gaps: [...gaps, id].slice(-200) };
}
export function markGapsLater(P, now = Date.now()) { P._scenes = { ...(P._scenes || {}), read: Array.isArray(P._scenes?.read) ? P._scenes.read : [], later: now }; }
// Ce qu'on attend dans un trou : la forme de la scène. Le mot de la fiche (l'infinitif, le singulier) est accepté aussi ;
// une autre forme du bon mot donne un second essai, comme dans toute phrase à trous (judge).
export function gapActivity(deck, card, shown) {
  const kind = kindOf(card, deck.lang), holds = takesHolder(kind) ? { lang: String(deck.lang || '').slice(0, 2), either: card.either === true, tonic: card.tonic === true } : false;
  return { type: 'gap', cardId: card.id, answer: shown, accepted: swapAlts(shown, card.word), lemmas: answers(card.word, holds), clipped: clipped(card.word, holds, [shown]),
    shapes: { word: card.word, holds: !!holds, known: [shown, ...card.clozes.filter(x => !x.multi).map(x => x.answer)] }, kind, gender: '' };
}
// Les trous d'une scène : le premier passage de chaque mot du paquet, dans l'ordre du texte, GAPS_MAX au plus. Les autres
// passages du même mot restent masqués tant que son trou n'est pas fait (sinon le texte donnerait la réponse).
export function gapsOf(deck, sc) {
  const out = [], seen = new Set();
  sc.parts.forEach((p, i) => { if (p.id && !p.given && !seen.has(p.id) && deck.byId[p.id] && out.length < GAPS_MAX) { seen.add(p.id); out.push({ part: i, id: p.id, act: gapActivity(deck, deck.byId[p.id], p.text) }); } });
  return out;
}

export class Session {
  // plan : {fresh, dueBy} en plan personnel. La séance contient alors le programme du jour (toutes les révisions dues
  // avant « dueBy », puis « fresh » mots nouveaux dans l'ordre des fiches) et ne s'arrête pas à l'heure : c'est le
  // programme qui la borne, pas un minuteur. Sans plan, rien ne change (durée choisie, « Appétit du jour », frein).
  // Paquet « mots déjà vus en classe » (deck.seen) : pas d'écran de découverte ; la première question d'un mot nouveau
  // demande de l'écrire à partir de son sens, et la fiche complète s'affiche après la réponse, juste ou fausse.
  // Version 15c, toujours en plan personnel :
  //   plan.also  : fiches de la reprise générale, ajoutées aux révisions du jour (enregistrées comme des révisions) ;
  //   plan.again : seconde séance. Les mots dont la première réponse du jour a été ratée ou aidée sont redemandés, à
  //                l'écrit quand la fiche le permet. Comme tout rattrapage, cette réponse ne déplace pas la fiche : seule
  //                la première réponse du jour compte pour le calendrier ;
  //   plan.chunk : séances courtes du parcours adapté ({fresh, rev} : mots nouveaux et révisions au plus par séance).
  constructor(deck, progress, { minutes = 5, maxNew = 3, now = Date.now(), rnd = Math.random, force = false, audio = false, plan = null, scenes = false } = {}) {
    Object.assign(this, { deck, progress, rnd, audio, scenes, startedAt: now, endAt: plan ? Infinity : now + minutes * 60000, planned: !!plan, noIntro: deck.seen === true });
    // Niveau A1, mots déjà vus en classe : écrire d'emblée un mot entier dépasse ce que le niveau permet. L'étudiant
    // choisit d'abord le mot (reconnaître sa forme), puis l'écrit un peu plus loin dans la séance avec la première lettre
    // et la longueur : c'est cette réponse écrite qui compte. À partir de A2, il écrit tout de suite.
    this.ease = this.noIntro && deck.level === 'A1';
    this.stats = { answered: 0, ok: 0, fresh: 0, up: [], again: [], herd: [], streak: 0, best: 0, echo: 0 };
    this.served = 0; this.today = []; this.tamed = []; this.waiting = new Set(); this.lead = Object.create(null);
    const also = new Set(plan?.also || []), chunk = plan?.chunk || null;
    const due = deck.cards.filter(c => isDue(progress[c.id], plan ? plan.dueBy : now) || (also.has(c.id) && !isNew(progress[c.id])))
      .sort((a, b) => (progress[a.id].fsrs?.due ?? 0) - (progress[b.id].fsrs?.due ?? 0)).slice(0, chunk ? Math.max(0, chunk.rev) : Infinity);
    // Mot prouvé au positionnement, à confirmer un autre jour (scheduler.js, known) : la même question qu'au positionnement,
    // écrite à partir du sens, sans aide. C'est cette réponse qui décide s'il est « déjà su ».
    const reviews = due.map(c => ({ id: c.id, kind: 'quiz', ...(progress[c.id].recheck === true ? { force: 'type', proof: true } : {}) }));
    const again = (plan?.again || []).filter(id => deck.byId[id] && !isNew(progress[id]) && !due.some(c => c.id === id)).map(id => ({ id, kind: 'quiz', retry: true, second: true, force: 'type' }));
    // Principe de Leitner : les révisions passent avant les nouveautés. Introduire trop de mots nouveaux quand les
    // révisions s'accumulent fait s'effondrer l'apprentissage (Reddy et al., 2016) ; les seuils (10 et 20) sont un choix pratique.
    // L'étudiant garde la main : « J'en veux quand même » (force) lève ce frein pour la session.
    const room = plan ? Math.min(Math.max(0, Math.round(plan.fresh) || 0), chunk ? Math.max(0, chunk.fresh) : Infinity) : force ? maxNew : roomFor(due.length, maxNew);
    const fresh = plan ? orderNew(deck, progress, room, now) : pickNew(deck, progress, room);
    this.held = !plan && room < maxNew && pickNew(deck, progress, maxNew).length > fresh.length;
    this.today = fresh.map(c => c.id);
    // Une question posée juste après la découverte est trop facile pour servir la mémoire (le mot est encore
    // « sous les yeux »). On découvre donc trois mots d'affilée, puis découvertes et premières questions alternent :
    // au moins deux autres étapes séparent chaque mot de sa première question.
    // Mots déjà vus en classe : la leçon a tenu lieu de découverte. La première question est donc un rappel écrit, à
    // distance de la rencontre du mot ; si la fiche ne peut pas être écrite, l'échelle habituelle la remplace.
    const intros = this.noIntro ? [] : fresh.map(c => ({ id: c.id, kind: 'intro' })), firsts = fresh.map(c => ({ id: c.id, kind: 'quiz', first: true, ...(this.noIntro ? { force: this.ease ? 'qcm-rev' : 'type', ...(this.ease ? { gate: true } : {}) } : {}) }));
    const news = intros.splice(0, 3);
    while (intros.length) news.push(firsts.shift(), intros.shift());
    news.push(...firsts);
    // Les révisions du jour s'intercalent : deux pour commencer, puis une toutes les deux étapes.
    const q = reviews.splice(0, 2);
    news.forEach((item, i) => { q.push(item); if (i % 2 === 1 && reviews.length) q.push(reviews.shift()); });
    q.push(...reviews);
    this.queue = [...again, ...q];      // les mots à redemander d'abord : ils sont loin de leur première réponse
    this.total = this.queue.length;
    // Scène à trous : une au plus par séance, en tête. Jamais en seconde séance (tous ses mots ont déjà répondu ce jour-là).
    const sc = scenes && !(plan && plan.dueBy < 0) ? gapScenes(deck, progress, now)[0] : null;
    this.gapScene = sc ? { scene: sc, gaps: gapsOf(deck, sc) } : null;
    if (this.gapScene && !this.gapScene.gaps.length) this.gapScene = null;
  }

  // Prochaine étape, ou null quand la session est finie. Passé la durée choisie, on n'introduit plus rien.
  // Une boucle, pas une récursion : sur une très longue file, des déplacements en chaîne ne doivent pas épuiser la pile.
  next(now = Date.now()) {
    this.built = 0;
    for (let hops = 0; ; hops++) { const step = this.take(now, hops < HOPS); if (step !== AGAIN) return step; }
  }
  take(now, canMove) {
    if (this.gapScene && !this.gapOffered) { this.gapOffered = true; this.served++; return { item: { kind: 'gaps', id: this.gapScene.scene.id }, scene: this.gapScene.scene, gaps: this.gapScene.gaps }; }
    if (now > this.endAt) {
      const unseen = new Set(this.queue.filter(i => i.kind === 'intro').map(i => i.id));
      this.queue = this.queue.filter(i => i.retry && !i.bonus && !unseen.has(i.id));
    }
    let item = this.queue.shift();
    // Pour finir : un tableau d'association des mots du jour. Il ne déplace aucune fiche ; il fait revoir une dernière
    // fois, quelques minutes après la découverte, les mots qu'on vient d'apprendre, sous une autre forme.
    if (!item && !this.recap && this.today.filter(id => !isNew(this.progress[id])).length >= 3) {
      // Comme tout exercice de groupe : une seule catégorie grammaticale, et jamais de fiche sans catégorie. Si les mots
      // du jour ne sont pas trois de la même catégorie, des mots déjà vus de cette catégorie complètent le tableau.
      this.recap = true; const day = this.today.filter(id => !isNew(this.progress[id])).map(id => this.deck.byId[id]).filter(c => c && choosable(kindOf(c))), by = new Map();
      for (const c of day) by.set(kindOf(c), [...(by.get(kindOf(c)) || []), c]);
      const main = [...by.values()].sort((x, y) => y.length - x.length)[0] || [];
      const more = main.length && main.length < 3 ? shuffle(this.deck.cards.filter(c => !main.includes(c) && kindOf(c) === kindOf(main[0]) && this.progress[c.id] && !isNew(this.progress[c.id]) && !main.some(m => m.neighbours.includes(c.id) || c.neighbours.includes(m.id))), this.rnd).slice(0, 3 - main.length) : [];
      const ids = [...main, ...more].slice(0, 5).map(c => c.id);
      if (ids.length >= 3) item = { kind: 'match', ids };
    }
    // Après le tableau, une scène : un court texte où reviennent des mots déjà découverts (deck.js, scènes). Elle vient
    // après la découverte de tous ses mots, jamais avant : lire un texte dont on vient d'apprendre les mots fait mieux
    // apprendre que le lire d'emblée. Deux scènes au plus par séance ; une scène lue ne revient pas ici.
    if (!item && this.scenes && (this.scenesShown || 0) < SCENES_PER_SESSION) {
      const sc = readyScenes(this.deck, this.progress).find(x => !(this.sceneSeen ||= new Set()).has(x.id));
      if (sc) { this.sceneSeen.add(sc.id); this.scenesShown = (this.scenesShown || 0) + 1; return { item: { kind: 'scene', id: sc.id }, scene: sc }; }
    }
    if (!item) return null;
    if (item.kind === 'match') { this.served++; return { item, ...matchStep(this.deck, item.ids, this.rnd) }; }
    const card = this.deck.byId[item.id], avoid = this.pending(card.id);
    if (item.kind === 'intro') {
      this.served++;
      this.progress[card.id] = { seen: true, box: 1, born: now };
      this.stats.fresh++;
      // Découverte : la première phrase, sauf si elle contient un mot qui attend une question et qu'une autre n'en contient pas.
      const ex = cleanFirst(card, card.examples.map((_, i) => i), avoid)[0] ?? 0;
      if (ex) this.lead[card.id] = ex;
      if (echoIn(card, ex, avoid).length || (card.definition && (card.echoes?.def || []).some(id => avoid.has(id)))) this.stats.echo++;
      return { item, card, intro: true, ex };
    }
    // Si l'étudiant a dit qu'il ne pouvait pas écouter, une forme d'écoute imposée (rattrapage) redevient une forme écrite.
    const force = !this.audio && ['listen', 'listen-type', 'speak'].includes(item.force) ? null : item.force;
    // Le sens de la fiche contient un mot attendu : aucune forme de question ne l'évite. Inutile de construire l'activité
    // pour le savoir (sur une très longue file, c'est cette construction répétée qui ferait attendre).
    const inDef = canMove && movedOf(item) < MOVES && card.definition ? (card.echoes?.def || []).filter(id => avoid.has(id)) : [];
    if (inDef.length) { requeue(this.queue, item, inDef); return AGAIN; }
    let activity = buildActivity(this.deck, card, boxOf(this.progress[card.id]) || 1, this.rnd, { force, prefer: this.today, known: this.met(), contrast: item.contrast, help: item.help, gate: item.gate, initials: item.initials, opening: item.opening, audio: this.audio, vary: true, turn: this.progress[card.id]?.fsrs?.reps || 0, avoid, lead: this.lead[card.id] });
    // Cette question montrerait le mot d'une fiche qui attend la sienne : elle passe après (voir « Fuites entre fiches »).
    // Construire une question coûte cher sur un très gros paquet : après BUILDS questions construites puis déplacées, la suivante est montrée.
    if (activity.echo && canMove && movedOf(item) < MOVES && ++this.built <= BUILDS) { requeue(this.queue, item, activity.echo); return AGAIN; }
    if (activity.echo) this.stats.echo++;
    if (item.proof && activity.type === 'type') activity = { ...activity, hint: '' };      // confirmation d'un mot prouvé : aucune aide, comme au positionnement
    this.served++;
    return { item, card, activity };
  }

  // Fiches qui attendent encore une question dans cette séance (sauf celle qu'on montre) : leur mot ne doit pas être donné.
  met() { return new Set(this.deck.cards.filter(c => !isNew(this.progress[c.id])).map(c => c.id)); }      // fiches déjà découvertes
  pending(except) { return pendingOf(this.queue, except); }

  // Enregistre une réponse. Seule la première réponse du jour compte pour FSRS ; les rattrapages non.
  // Un mot découvert aujourd'hui ne monte en boîte 2 qu'après deux réussites de formes différentes (choisir le sens,
  // puis compléter une phrase), comme les « étapes d'apprentissage » d'Anki : une réponse au hasard ne suffit pas.
  // info.assisted : réussi au second essai seulement. info.hesitated : l'étudiant dit avoir hésité.
  // info.chosen : la mauvaise option choisie. Une réussite « au hasard » déclarée arrive ici comme un échec (ok = false).
  answer(step, ok, now = Date.now(), info = {}) {
    const { item, card, activity } = step, P = this.progress;
    if (activity.multi) return P[card.id];
    const before = boxOf(P[card.id]);
    const record = grade => {
      const fresh = isNew(P[card.id]);
      // Un mot prouvé au positionnement ne devient « déjà su » que par la preuve écrite sans aide (item.proof). Si la fiche ne
      // peut plus être écrite (définition devenue un nombre, fiche en deux morceaux), ou si l'état vient d'une sauvegarde,
      // la question posée n'est pas une preuve : le mot redevient un mot comme les autres (relecture de sécurité du 5 décembre 2026).
      const unproved = P[card.id]?.recheck === true && !(item.proof && activity.type === 'type' && !activity.aided);
      if (unproved) { P[card.id] = { ...P[card.id] }; delete P[card.id].recheck; }
      P[card.id] = review(P[card.id], grade, now);
      if (unproved && P[card.id].box >= HERD_BOX) P[card.id].box = HERD_BOX - 1;      // pas de preuve écrite sans aide ce jour-là : pas encore dans le troupeau
      if (fresh) { P[card.id].born = now; this.stats.fresh++; }      // sans écran de découverte, le mot naît à sa première réponse
      if (this.planned && grade !== 'good') P[card.id].weak = now;      // raté, aidé ou hésité : proposé en seconde séance le jour même
      if (P[card.id].box > before) this.stats.up.push(card.id);
      if (before < HERD_BOX && P[card.id].box >= HERD_BOX) this.stats.herd.push(card.id);
    };
    const twoStep = this.today.includes(card.id) && (this.noIntro ? this.ease : card.clozes.length > 0);      // mot déjà vu en classe : une réponse écrite suffit, précédée d'un choix en A1
    let tamedNow = false;
    if (item.second && P[card.id]) delete P[card.id].weak;      // redemandé : il ne le sera plus aujourd'hui
    if (!item.retry) {                                   // première réponse du jour sur cette fiche
      this.recent = [...(this.recent || []), !!ok].slice(-5);
      this.stats.answered++;
      if (ok) this.stats.ok++; else this.stats.again.push(card.id);
      if (twoStep && item.first && ok) this.waiting.add(card.id);            // réussite 1 sur 2 : rien n'est encore acquis
      else record(!ok ? 'again' : info.assisted || info.hesitated ? 'hard' : 'good');
    } else if (item.bonus && this.waiting.has(card.id)) {  // phrase à trous du mot du jour : c'est elle qui décide
      this.waiting.delete(card.id);
      record(!ok ? 'again' : info.assisted || info.hesitated ? 'hard' : 'good');
    }
    // Une réussite obtenue avec l'aide graduée (initiales, premiers mots) ne casse pas la suite de bonnes réponses, et ne l'allonge pas non plus.
    this.stats.streak = ok ? this.stats.streak + (activity.aided ? 0 : 1) : 0;
    this.stats.best = Math.max(this.stats.best, this.stats.streak);
    if (ok && this.today.includes(card.id) && !this.tamed.includes(card.id)) {
      if (item.first && twoStep) this.queue.splice(Math.min(this.queue.length, 3), 0, { id: card.id, kind: 'quiz', retry: true, bonus: true, ...(this.ease ? { force: 'type', help: true } : { force: 'cloze-choice', gate: true }) });
      else if (!this.waiting.has(card.id) && P[card.id].lastOk) { this.tamed.push(card.id); tamedNow = true; }
    }
    this.lastTamed = tamedNow;
    // Une fiche ratée revient plus loin, sous la même forme, deux fois au plus par séance pour ne pas s'acharner.
    // Si l'étudiant a choisi une mauvaise réponse, le rattrapage l'oppose à la bonne : il travaille sa confusion précise.
    const tries = (item.tries || 0) + 1;
    if (!ok && tries <= 2) {
      const contrast = info.chosen ? { text: info.chosen, id: activity.from?.[info.chosen] } : item.contrast;
      // Premier rattrapage RETRY_GAP mots plus loin, second en fin de séance : un rappel un peu éloigné demande plus d'effort et tient mieux
      // (Karpicke et Roediger 2007, exp. 3 ; Pyc et Rawson 2009 : études hors rattrapage d'erreur, transposées).
      this.queue.splice(tries === 1 ? Math.min(this.queue.length, RETRY_GAP) : this.queue.length, 0, { id: card.id, kind: 'quiz', retry: true, tries, bonus: item.bonus, force: item.force || activity.type, contrast, gate: true, ...(activity.accepted && !activity.options && aidFor(kindOf(card), tries) ? { [aidFor(kindOf(card), tries)]: true } : {}) });      // de tête : les choix n'arrivent qu'après la recherche ; aucune aide ajoutée, sauf les initiales d'une expression au premier rattrapage
    }
    // Dernier essai SANS aide (décision du 3 décembre 2026) : une unité longue réussie avec les initiales est redemandée une
    // fois en fin de séance, sans aucune aide, parce que le contrôle n'en donne pas. Jamais plus de trois questions sur la même
    // unité dans une séance : essai, initiales, puis ce dernier essai (ou les premiers mots si les initiales ont échoué).
    // tries: 2 : un échec à ce dernier essai n'ajoute plus rien. La note du jour, fixée à la première réponse, ne change pas.
    if (ok && item.retry && item.initials && activity.aided && !item.final) this.queue.push({ id: card.id, kind: 'quiz', retry: true, tries: 2, final: true, bonus: item.bonus, force: item.force || activity.type, contrast: item.contrast, gate: true });
    return P[card.id];
  }

  // Un trou de la scène à trous, jugé (ok : réussi ; assisted : réussi au second essai seulement). Renvoie true si le trou a
  // compté pour le calendrier. Ce qui compte remplace la question du jour du mot ; un trou raté ramène le mot plus loin
  // dans la séance, comme toute réponse ratée.
  answerGap(id, ok, now = Date.now(), { assisted = false } = {}) {
    const P = this.progress, st = P[id], card = this.deck.byId[id];
    if (!card || !st || isNew(st) || st.recheck === true) return false;
    if (Number.isFinite(st.fsrs?.last_review) && st.fsrs.last_review >= dayStart(now)) return false;      // déjà répondu aujourd'hui
    if ((this.gapCounted ||= new Set()).has(id)) return false;
    this.gapCounted.add(id);
    const before = boxOf(st), grade = !ok ? 'again' : assisted ? 'hard' : 'good';
    P[id] = review(st, grade, now);
    if (before < HERD_BOX && P[id].box >= HERD_BOX) P[id].box = HERD_BOX - 1;      // le troupeau ne bouge pas par un trou
    if (this.planned && grade !== 'good') P[id].weak = now;
    if (P[id].box > before) this.stats.up.push(id);
    this.stats.answered++;
    if (ok) this.stats.ok++; else this.stats.again.push(id);
    this.stats.streak = ok && !assisted ? this.stats.streak + 1 : ok ? this.stats.streak : 0; this.stats.best = Math.max(this.stats.best, this.stats.streak);
    this.queue = this.queue.filter(i => !(i.id === id && i.kind === 'quiz' && !i.retry && !i.first));      // le trou a tenu lieu de question du jour
    if (!ok) this.queue.splice(Math.min(this.queue.length, RETRY_GAP), 0, { id, kind: 'quiz', retry: true, tries: 1, gate: true });
    return true;
  }
  gapsLater(now = Date.now()) { markGapsLater(this.progress, now); }
  // Séance difficile : deux échecs au moins sur les cinq dernières premières réponses. L'appli redonne alors l'image dans les
  // questions (app.js, cueImage) jusqu'à ce que les réussites reviennent : un apprentissage avance le mieux quand on réussit
  // la plupart du temps sans réussir à coup sûr (Wilson et al., 2019, environ 85 % de réussite, modèle d'apprentissage), et
  // une aide qui s'ajuste à l'apprenant garde l'effet de la récupération quand elle échouerait sinon (Fiechter et Benjamin, 2019).
  get struggling() { return (this.recent || []).filter(x => !x).length >= 2; }
  gapsFinished(id) { markGapsDone(this.progress, id); }

  get remaining() { return this.queue.length; }
}

// « Déjà su » (version 15c) : avant de choisir son pas, l'étudiant coche les mots qu'il pense savoir écrire. Chaque mot
// coché reçoit aussitôt une question écrite à partir du sens, sans indice, le mot n'étant pas montré ; la forme exacte et
// l'article sont exigés comme partout. Réussi du premier coup : le mot est prouvé, et sera redemandé une fois, un autre
// jour, avant d'être tenu pour « déjà su » (scheduler.js, known). Raté, aidé
// par le second essai, ou impossible à écrire (expression en deux morceaux) : il reste un mot à apprendre, sans pénalité.
// Les questions arrivent dans le désordre, pour que la liste que l'étudiant vient de lire ne lui serve pas d'appui.
// Garde-fou (décision du 27 novembre 2026, codée le 5 décembre) : après PROOF_STOP échecs de suite, la preuve s'arrête
// d'elle-même et les mots qui restaient à prouver deviennent des mots à apprendre. Un étudiant qui a coché trop large ne
// passe pas dix minutes à échouer avant sa première séance. Une réussite au second essai n'est pas un échec.
export const PROOF_STOP = 3;
export class Placement {
  constructor(deck, progress, ids, { rnd = Math.random } = {}) {
    Object.assign(this, { deck, progress, rnd, placement: true, planned: false, today: [], tamed: [], served: 0 });
    this.stats = { answered: 0, ok: 0, known: [], later: [], streak: 0, best: 0, again: [], up: [], herd: [], fresh: 0 };
    this.queue = shuffle([...new Set(ids)].filter(id => deck.byId[id] && isNew(progress[id])), rnd).map(id => ({ id, kind: 'quiz', first: true }));
    this.total = this.queue.length;
  }
  next() {
    let hops = 0, built = 0;
    for (let item = this.queue.shift(); item; item = this.queue.shift()) {
      const card = this.deck.byId[item.id], activity = buildActivity(this.deck, card, 5, this.rnd, { force: 'type', avoid: pendingOf(this.queue, item.id) });
      if (activity?.type !== 'type') { this.stats.later.push(card.id); continue; }
      if (activity.echo && movedOf(item) < MOVES && ++hops <= HOPS && ++built <= BUILDS) { requeue(this.queue, item, activity.echo); continue; }      // son sens contient un mot qui reste à prouver : après lui      // pas de preuve écrite possible : le mot s'apprendra avec les autres
      this.served++;
      const { echo, ...shown } = activity;
      return { item, card, activity: { ...shown, hint: '' } };
    }
    return null;
  }
  answer(step, ok, now = Date.now(), info = {}) {
    const { card } = step, proven = !!ok && !info.assisted;
    if (step.item.done) return this.progress[card.id];      // une réponse déjà enregistrée ne se rejoue pas
    step.item.done = true; this.stats.answered++;
    if (proven) { this.stats.ok++; this.stats.known.push(card.id); this.progress[card.id] = known(now); } else this.stats.later.push(card.id);
    this.stats.streak = proven ? this.stats.streak + 1 : 0; this.stats.best = Math.max(this.stats.best, this.stats.streak);
    this.fails = ok ? 0 : (this.fails || 0) + 1;
    if (this.fails >= PROOF_STOP && this.queue.length) { for (const i of this.queue) this.stats.later.push(i.id); this.queue = []; this.stopped = true; }
    return this.progress[card.id];
  }
  get remaining() { return this.queue.length; }
}

// Défi d'étape : un récapitulatif des dix mots d'une étape, quand ils ont tous été découverts un jour précédent.
// Trois moments : associer les mots à leur sens, compléter des phrases avec une banque de mots, puis employer
// les mots en situation. Le défi ne déplace aucune fiche : c'est un entraînement, pas une mesure.
export class Challenge {
  constructor(deck, progress, cards, { rnd = Math.random } = {}) {
    Object.assign(this, { deck, progress, rnd, challenge: true, cards });
    this.stats = { answered: 0, ok: 0, missed: [] };
    this.served = 0; this.today = []; this.tamed = [];
    const cs = shuffle(cards, rnd), q = [];
    const half = cs.length >= 8 ? Math.ceil(cs.length / 2) : cs.length;
    // Les mots associés ou proposés ensemble se ressemblent (nature, début, thème) : on ne peut pas trier par la grammaire.
    const g1 = cluster(deck, cs, 5, rnd), g2 = half < cs.length ? cluster(deck, cs.filter(c => !g1.includes(c)), 5, rnd) : [];
    for (const part of [g1, g2]) if (part.length >= 3) q.push({ kind: 'match', ids: part.map(c => c.id) });
    const gaps = cluster(deck, cards.filter(c => c.clozes.some(x => !x.multi)), 4, rnd);
    if (gaps.length >= 3) q.push({ kind: 'bank', ids: gaps.map(c => c.id) });
    const sit = shuffle(cards.filter(c => c.situation && c.examples[0]), rnd).slice(0, 2);
    const ord = shuffle(cards.filter(c => !sit.includes(c) && c.examples.length), rnd).slice(0, 2);
    [...sit.map(c => [c, 'situation']), ...ord.map(c => [c, 'order'])].slice(0, 3).forEach(([c, force]) => q.push({ kind: 'quiz', id: c.id, force }));
    this.queue = q; this.total = q.length;
  }

  next() {
    const item = this.queue.shift();
    if (!item) return null;
    this.served++;
    const { deck, rnd } = this, by = id => deck.byId[id];
    if (item.kind === 'match') return { item, ...matchStep(deck, item.ids, rnd) };
    if (item.kind === 'bank') return { item, ...bankStep(deck, item.ids, this.cards, rnd) };
    const card = by(item.id);
    return { item, card, activity: buildActivity(deck, card, 5, rnd, { force: item.force, prefer: this.cards.map(c => c.id) }) };
  }

  answer(step, ok, now, info = {}) {
    this.stats.answered++;
    if (ok) this.stats.ok++;
    for (const id of info.missed || (ok ? [] : [step.card.id])) if (!this.stats.missed.includes(id)) this.stats.missed.push(id);
    return this.progress[step.card.id];
  }

  get remaining() { return this.queue.length; }
}

// Aperçu des exercices : un exemple de chaque forme, dans l'ordre des boîtes, pour qu'un enseignant voie en deux
// minutes ce qu'un étudiant ne rencontre qu'au fil des jours. Rien n'est enregistré.
export class Tour {
  constructor(deck, progress, { rnd = Math.random } = {}) {
    Object.assign(this, { deck, progress, rnd, challenge: true, tour: true });
    this.stats = { answered: 0, ok: 0, missed: [] }; this.served = 0; this.today = []; this.tamed = [];
    const used = new Set(), q = [];
    for (const [box, type] of [[1, 'qcm'], [1, 'cloze-choice'], [2, 'qcm-rev'], [2, 'listen'], [3, 'cloze-type'], [3, 'listen-type'], [4, 'order'], [4, 'speak'], [5, 'situation-type'], [5, 'type'], [5, 'sentence']]) {
      const fits = c => buildActivity(deck, c, box, rnd, { force: type })?.type === type;
      const some = deck.cards.slice(0, 200);      // sur un très gros paquet, les 200 premières fiches suffisent à trouver un exemple de chaque forme
      const card = some.find(c => !used.has(c.id) && fits(c)) || some.find(fits);       // petit paquet : une fiche peut servir deux fois
      if (card) { used.add(card.id); q.push({ kind: 'quiz', id: card.id, force: type, box }); }
    }
    // Mot en deux morceaux (« Soit… soit », « Either … or ») : la phrase à deux trous et ses deux champs sont une forme à part,
    // montrée elle aussi quand le paquet en a une. Seulement une fiche dont toutes les phrases ont deux trous : le tirage ne peut
    // pas tomber sur une phrase à un seul trou.
    { const two = deck.cards.slice(0, 200).find(c => c.clozes.length && c.clozes.every(x => x.multi) && !!buildActivity(deck, c, 3, rnd, { force: 'cloze-type' })?.parts);
      if (two && !q.some(x => x.id === two.id && x.force === 'cloze-type')) q.splice(Math.max(0, q.findIndex(x => x.force === 'listen-type')), 0, { kind: 'quiz', id: two.id, force: 'cloze-type', box: 3 }); }
    const ids = cluster(deck, deck.cards, 5, rnd).map(c => c.id), gaps = cluster(deck, deck.cards.filter(c => c.clozes.some(x => !x.multi)), 4, rnd).map(c => c.id);
    if (ids.length >= 3) q.push({ kind: 'match', ids, box: 0 });
    if (gaps.length >= 3) q.push({ kind: 'bank', ids: gaps, box: 0 });
    // Scène à trous : la première scène du paquet, pour que l'enseignant voie l'écran sans attendre un jour (rien n'est enregistré).
    const sc = (deck.sceneList || []).find(x => x.ids.length);
    if (sc) q.push({ kind: 'scene', scene: sc, box: 0 }, { kind: 'gaps', scene: sc, box: 0 });      // la scène à lire, puis la même avec ses trous
    this.queue = q; this.total = q.length;
  }
  answerGap() { return false; }
  gapsLater() {}
  gapsFinished() {}
  next() {
    const item = this.queue.shift();
    if (!item) return null;
    this.served++; this.box = item.box;
    if (item.kind === 'scene') return { item: { kind: 'scene', id: item.scene.id }, scene: item.scene };
    if (item.kind === 'gaps') return { item: { kind: 'gaps', id: item.scene.id }, scene: item.scene, gaps: gapsOf(this.deck, item.scene) };
    if (item.kind === 'match') return { item, ...matchStep(this.deck, item.ids, this.rnd) };
    if (item.kind === 'bank') return { item, ...bankStep(this.deck, item.ids, this.deck.cards, this.rnd) };
    const card = this.deck.byId[item.id];
    return { item, card, activity: buildActivity(this.deck, card, item.box, this.rnd, { force: item.force, gate: true }) };
  }
  answer(step, ok) { this.stats.answered++; if (ok) this.stats.ok++; return this.progress[step.card.id]; }
  get remaining() { return this.queue.length; }
}
