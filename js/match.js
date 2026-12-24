// Pachynapse — comparaison des réponses et fabrication des phrases à trous.
// Aucune dépendance : ce module est testé seul dans tests/engine.test.mjs.

// Même nettoyage que norm, mais la casse est gardée : elle sert à dire si un accent manque sur une majuscule.
// La ponctuation finale est retirée par une boucle, pas par une expression régulière : sur un très long texte plein
// de ponctuation (paquet hostile), « [.!?;:,]+$ » coûtait un temps quadratique et figeait l'appli.
function clean(s) {
  const t = String(s ?? '').normalize('NFC').replace(/[’`´]/g, "'").replace(/…|\.\.\./g, ' ');
  let n = t.length;
  while (n && '.!?;:,'.includes(t[n - 1])) n--;
  return t.slice(0, n).replace(/\s+/g, ' ').trim();
}
export function norm(s) {
  return clean(s).toLowerCase();
}

export function noAcc(s) {
  return s.normalize('NFD').replace(/\p{M}/gu, '').replace(/œ/g, 'oe').replace(/æ/g, 'ae');
}

const ARTICLE = /^(?:(?:de la|un|une|des|le|la|les|du|the|an|a|to|el|los|las|una|unos|unas)\s+|de l'|l')/;      // « de l'eau » : pas d'espace après l'apostrophe

// Retire l'article initial, sauf si le mot entier est un article (fiche « Le »).
export function noArt(s) {
  const r = s.replace(ARTICLE, '').trim();
  return r || s;
}

// ---------- Mots d'attente ----------
// « To put up with someone », « penser à quelqu'un », « soñar con algo » : le mot d'attente tient la place du complément.
// Il est montré sur la fiche et n'est jamais exigé dans la réponse. Les mots d'une même ligne se valent (« someone »,
// « somebody », « sb »). Ce traitement n'est appliqué qu'aux fiches dont la catégorie l'admet (voir takesHolder, dans
// kinds.js) : ailleurs, « something », « algo » ou « quelqu'un » sont des mots comme les autres.
const HOLDERS = [['someone', 'somebody', 'sb', 'smb'], ['something', 'sth', 'smth'], ["quelqu'un", 'qqn', 'qn'], ['quelque chose', 'qqch', 'qqc', 'qch'], ['alguien', 'algn'], ['algo']];
const holderRe = list => new RegExp('(\\s)(?:' + [...list].sort((a, b) => b.length - a.length).join('|') + ')\\.?(?=\\s|$)', 'g');
const HOLD = holderRe(HOLDERS.flat());
// Forme sans mot d'attente. v est déjà normalisée (norm). Le premier mot n'est jamais retiré (« something else »), et
// une forme qui ne garderait rien reste entière.
export function unheld(v) {
  return v.replace(HOLD, '$1').replace(/\s+/g, ' ').trim() || v;
}
export const isHolder = token => HOLDERS.some(set => set.includes(String(token).replace(/\.$/, '')));
// Les deux écritures acceptées, et elles seules : sans le mot d'attente, ou avec lui à sa place (lui ou un mot qui le vaut).
function held(v) {
  const bare = unheld(v);
  if (bare === v) return [v];
  const out = [bare, v];
  for (const set of HOLDERS) { const re = holderRe(set); if (re.test(v)) for (const h of set) out.push(v.replace(holderRe(set), '$1' + h)); }
  return [...new Set(out)];
}

// Formes acceptées pour une fiche : « Un patron / une patronne », « Être recruté(e) », « En (durée) ».
// holds : la fiche est d'une catégorie où le complément s'écrit avec un mot d'attente, jamais exigé.
// Variantes collées (décision du 19 décembre 2026) : « to set the scene/stage » se lit « to set the scene » ou « to set the
// stage ». Une barre oblique SANS espaces entre deux mots fait des variantes d'un même mot ; entourée d'espaces, elle sépare les
// deux formes d'une fiche (« un serveur / une serveuse »). Huit écritures au plus, pour qu'un mot forgé ne coûte rien.
const ALT = /([\p{L}'’-]+(?:\/[\p{L}'’-]+)+)/gu, ALT_MAX = 8;
export function slashAlts(text) {
  const t = String(text ?? ''), groups = [...t.matchAll(ALT)];
  if (!groups.length || groups.length > 3) return [t];
  let out = [''], at = 0;
  for (const g of groups) {
    const lead = t.slice(at, g.index), opts = g[0].split('/').filter(Boolean).slice(0, 4);
    out = out.flatMap(o => opts.map(x => o + lead + x)).slice(0, ALT_MAX); at = g.index + g[0].length;
  }
  return out.map(o => o + t.slice(at));
}
// Une forme écrite dans une phrase (« set the scene »), et ses variantes d'après le mot de la fiche (« set the stage »).
export function swapAlts(text, word) {
  const t = String(text ?? ''), out = new Set([t]);
  for (const g of String(word ?? '').match(ALT) || []) {
    const opts = g.split('/').filter(Boolean).slice(0, 4);
    for (const o of opts) { const re = new RegExp(`(^|[^\\p{L}])${o.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\p{L}])`, 'iu'); if (re.test(t)) for (const x of opts) if (x !== o && out.size < ALT_MAX) out.add(t.replace(re, (m, pre) => pre + x)); }
  }
  return [...out];
}
export function variants(word, holds = false) {
  const out = new Set();
  const add = v => { for (const x of holds ? held(v) : [v]) out.add(x); };
  for (let part of String(word).split(/\s+\/\s+/).flatMap(slashAlts)) {
    const base = part.replace(/\s\([^)]*\)/g, '').trim();   // glose entre parenthèses
    if (/\([^)\s]+\)/.test(base)) {                          // suffixe facultatif collé : (e)
      add(norm(base.replace(/\(([^)\s]+)\)/g, '')));
      add(norm(base.replace(/\(([^)\s]+)\)/g, '$1')));
    } else add(norm(base));
  }
  out.delete('');
  return [...out];
}

// ---------- Réponses écrites d'une fiche à mot d'attente (5 décembre 2026) ----------
// variants dit ce qui est écrit sur la fiche ; answers dit tout ce qu'un étudiant peut écrire de JUSTE à sa place. Ce qui
// s'ajoute, pour une fiche dont la catégorie admet un mot d'attente (holds) :
// - plusieurs mots d'attente (« to put someone off something ») : toutes les écritures de chacun (« sb », « sth »), ensemble ;
// - en anglais, un pronom à la place du mot d'attente (« turn it on », « look after him ») : les deux grammaires lues
//   (Larreya et Rivière, 22.6 ; McCarthy et O'Dell, unités 1 et 3) placent le pronom là où la fiche écrit son complément ;
// - either (case de l'enseignant) : le complément se place aussi après la particule (« turn on something »), jamais un pronom
//   (« turn on it » reste une erreur) ;
// - une fiche écrite sans mot d'attente et qui finit par une préposition (« Penser à », « To look after », « Fier de ») :
//   le mot d'attente ajouté par l'étudiant (« penser à quelqu'un ») n'est pas une erreur. Liste fermée de prépositions par
//   langue : après « embaucher » ou « to break down », rien ne dit qu'un complément suit, et « dormir quelqu'un » ne doit
//   pas être compté juste. « on », « up », « off », « in », « out », « down » n'y sont pas : ce sont aussi des particules
//   de verbes sans complément (« to go on »). Aucun pronom n'est ajouté là.
// En français et en espagnol, le pronom de personne suit d'autres règles (voir TONIC, plus bas) : « se souvenir de lui » est
// toujours juste, « penser à lui » demande la case de l'enseignant, « téléphoner à lui » n'est jamais accepté.
// Ces formes ne servent qu'à juger une réponse, jamais à chercher le mot
// dans une phrase (heads) : « them » ou « that » y masqueraient un mot ordinaire.
const PRONOUNS = ['me', 'you', 'him', 'her', 'it', 'us', 'them', 'this', 'that'];
const EN_HOLDERS = new Set([...HOLDERS[0], ...HOLDERS[1]]);
const TAILS = { en: [...HOLDERS[0], ...HOLDERS[1]], fr: [...HOLDERS[2], ...HOLDERS[3]], es: [...HOLDERS[4], ...HOLDERS[5]] };
const SLOT = new RegExp('\\s(?:' + HOLDERS.flat().sort((a, b) => b.length - a.length).map(h => h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\.?(?=\\s|$)', 'g');
const LAST_PREP = { fr: new Set(['à', 'de', 'en', 'sur', 'avec', 'pour', 'contre', 'chez', 'par', 'dans', 'sans', 'vers', 'sous', 'envers', 'après']),
  en: new Set(['after', 'at', 'for', 'from', 'into', 'of', 'to', 'with', 'about', 'against', 'upon', 'towards', 'without']),
  es: new Set(['a', 'de', 'en', 'con', 'por', 'para', 'sobre', 'contra', 'sin', 'hacia']) };
// ---------- Pronom de personne après la préposition, en français et en espagnol (lot « Pronoms », décembre 2026) ----------
// « se souvenir de lui », « compter sur elle », « pensar en él », « soñar con ella », « soñar conmigo » : après une
// préposition, le complément de personne s'écrit avec le pronom tonique. C'est toujours juste, SAUF :
// - en français après « dans » (on dit « en lui ») ;
// - en français après « à » et en espagnol après « a » : là, cela dépend du verbe. « penser à lui », « s'adresser à elle »,
//   « acercarse a él » sont justes ; « téléphoner à lui » et « llamar a él » ne le sont pas (« lui téléphoner », « llamarlo »).
//   L'application ne le devine pas : il faut la case de l'enseignant (card.tonic === true, confirmée), et jamais pour un
//   verbe des listes ci-dessous, que la case soit cochée ou non (rien d'incorrect ne doit être appris).
// Sources lues (extraits) : Dictionnaire de l'Académie française, 9e édition, articles LUI (« Je me suis adressé à lui »,
// « Je réponds de lui » ; « Je vais lui écrire »), ELLE (« Je pense à elle ») et Y (« il pense souvent à lui ») ; Office
// québécois de la langue française, « Le complément indirect » (« Je lui téléphone ») ; RAE, Diccionario panhispánico de
// dudas, « pronombres personales tónicos » (sujet ou « término de preposición », « conmigo », « contigo ») ; Nueva gramática
// básica 20.1.2 et 20.2.2 (« *Vi a ella », « La vi a ella ») ; El buen uso del español (« Se acercó a mí »).
// Le pronom ne remplace qu'un mot d'attente de PERSONNE (« quelqu'un », « alguien »), ou s'ajoute après la préposition
// finale d'une fiche sans mot d'attente (« penser à »). Rien pour « quelque chose » : « y penser », « s'en souvenir »
// déplacent le verbe. Rien non plus pour « lui téléphoner » : la fiche se retient à l'infinitif, avec sa préposition.
const TONIC = { fr: ['moi', 'toi', 'lui', 'elle', 'nous', 'vous', 'eux', 'elles'],
  es: ['mí', 'ti', 'él', 'ella', 'usted', 'nosotros', 'nosotras', 'vosotros', 'vosotras', 'ellos', 'ellas', 'ustedes'] };
const PERSON = { fr: new Set(HOLDERS[2]), es: new Set(HOLDERS[4]) };
// Verbes qui prennent « lui, leur » (français) ou le pronom atone (espagnol) : jamais de pronom tonique seul après « à », « a ».
// Listes de garde, pas des listes complètes : l'enseignant confirme chaque case.
const DATIVE = {
  fr: new Set(['téléphoner', 'parler', 'écrire', 'répondre', 'dire', 'donner', 'demander', 'plaire', 'déplaire', 'ressembler', 'sourire', 'obéir', 'désobéir', 'mentir', 'envoyer', 'offrir', 'prêter', 'rendre', 'montrer', 'expliquer', 'raconter', 'conseiller', 'permettre', 'promettre', 'proposer', 'souhaiter', 'appartenir', 'convenir', 'manquer', 'nuire', 'succéder', 'pardonner', 'emprunter', 'acheter', 'vendre', 'apprendre', 'enseigner', 'interdire', 'reprocher', 'suffire', 'servir', 'apporter', 'annoncer', 'rappeler', 'répéter', 'transmettre', 'aller', 'arriver', 'cacher', 'voler', 'devoir', 'laisser', 'passer', 'poser', 'ordonner', 'indiquer', 'signaler', 'avouer', 'crier', 'résister', 'échapper', 'profiter', 'coûter', 'confier', 'retéléphoner', 'redire', 'redonner', 'réécrire', 'reparler', 'renvoyer', 'remettre', 'adresser', 'présenter', 'recommander', 'sembler', 'paraître', 'falloir', 'livrer', 'louer', 'payer', 'rembourser', 'refuser', 'accorder', 'attribuer', 'fournir', 'distribuer', 'chuchoter', 'murmurer', 'jurer', 'garantir', 'assurer', 'affirmer', 'déclarer', 'confirmer', 'préciser', 'révéler', 'suggérer', 'imposer', 'infliger', 'épargner', 'éviter', 'inspirer', 'pardonner']),
  es: new Set(['llamar', 'telefonear', 'ver', 'conocer', 'querer', 'ayudar', 'decir', 'dar', 'escribir', 'preguntar', 'pedir', 'responder', 'contestar', 'enviar', 'mandar', 'prestar', 'regalar', 'contar', 'explicar', 'enseñar', 'mostrar', 'gustar', 'encantar', 'invitar', 'visitar', 'esperar', 'buscar', 'escuchar', 'mirar', 'saludar', 'besar', 'abrazar', 'acompañar', 'obedecer', 'molestar', 'importar', 'interesar', 'doler', 'faltar', 'entregar', 'devolver', 'ofrecer', 'vender', 'comprar', 'traer', 'llevar', 'hablar', 'sonreír', 'mentir', 'agradecer', 'recordar', 'prometer', 'permitir', 'prohibir', 'aconsejar', 'recomendar', 'encontrar', 'entender', 'oír', 'amar', 'odiar', 'engañar', 'convencer', 'tocar', 'seguir', 'servir', 'pagar', 'cobrar', 'robar', 'quitar', 'poner', 'sacar', 'dejar', 'pegar', 'gritar', 'avisar', 'informar', 'felicitar', 'insultar', 'perdonar', 'castigar', 'cuidar', 'atender', 'recibir', 'despedir', 'elegir', 'necesitar', 'respetar', 'admirar', 'temer', 'envidiar', 'imitar', 'copiar']) };
const DATIVE_PHRASE = { fr: ['faire confiance', 'faire peur', 'faire plaisir', 'faire mal', 'faire signe', 'faire honte', 'rendre visite', 'rendre service', 'tenir tête', 'en vouloir', 'venir en aide', 'porter secours', 'tenir compagnie', 'tendre la main', 'couper la parole', 'donner raison', 'donner tort'], es: ['hacer caso', 'hacer daño', 'echar de menos', 'dar miedo', 'dar las gracias'] };
const A_PREP = { fr: 'à', es: 'a' };
// before : ce qui précède le pronom, préposition comprise (« penser à », « se souvenir de »), déjà normalisé.
// Vrai si le verbe est de ceux qui prennent le pronom conjoint : « téléphoner à », « donner quelque chose à ».
function dative(before, L) {
  // La garde lit le verbe comme le jugement le lit : sans caractère invisible ni ponctuation (« télé\u200bphoner », « téléphoner, à » :
  // relecture de sécurité du 9 décembre 2026, une fiche forgée passait la garde et faisait accepter « téléphoner à lui »).
  const head = before.replace(/[^\p{L}\p{N}\s'’-]/gu, '').replace(/\s+/g, ' ').trim().replace(/^(?:to|ne|no)\s+/, '').trim();
  if (/^(?:se\s|s'|me\s|m'|te\s|t')/.test(head)) return false;      // verbe pronominal français : « s'adresser à lui » ; « acercarse » s'écrit en un mot et n'est pas dans la liste
  if ((DATIVE_PHRASE[L] || []).some(p => head === p || head.startsWith(p + ' '))) return true;
  return head.split(' ').some(w => DATIVE[L]?.has(w));      // tous les mots : « ne pas téléphoner à », « bien parler à », « volver a llamar a »
}
// Les écritures « préposition + pronom tonique » qui remplacent le mot d'attente de personne placé juste après before.
function tonicForms(before, L, tonic) {
  const list = TONIC[L]; if (!list) return [];
  const b = before.replace(/\s+/g, ' ').trim(), at = b.lastIndexOf(' '), p = b.slice(at + 1), stem = at < 0 ? '' : b.slice(0, at + 1);
  if (at <= 0 || !LAST_PREP[L].has(p) || (L === 'fr' && p === 'dans')) return [];
  if (p === A_PREP[L] && (tonic !== true || dative(b, L))) return [];
  return list.map(x => (L === 'fr' && p === 'de' && /^e/.test(x) ? stem + "d'" + x : L === 'es' && p === 'con' && (x === 'mí' || x === 'ti') ? stem + (x === 'mí' ? 'conmigo' : 'contigo') : b + ' ' + x));
}
// Pour l'éditeur et le contrôle du paquet. tonicAsk : la fiche a un complément de personne après « à » (« a »), ou finit
// par « à » (« a ») : la place du pronom dépend du verbe, la case a un sens. dativeHead : son verbe prend « lui, leur ».
function aSlots(word, lang) {
  const L = String(lang || '').slice(0, 2), a = A_PREP[L], out = [];
  if (!a) return out;
  for (const v of variants(String(word ?? '').slice(0, 400), false)) {
    const slots = [...v.matchAll(SLOT)];
    if (!slots.length) { if (v.includes(' ') && v.slice(v.lastIndexOf(' ') + 1) === a) out.push(v); continue; }
    for (const m of slots) { const before = v.slice(0, m.index).trim(), t = m[0].trim().replace(/\.$/, ''); if (PERSON[L].has(t) && before.includes(' ') && before.slice(before.lastIndexOf(' ') + 1) === a) out.push(before); }
  }
  return out;
}
export const tonicAsk = (word, lang) => aSlots(word, lang).length > 0;
export const dativeHead = (word, lang) => { const L = String(lang || '').slice(0, 2); return aSlots(word, lang).some(b => dative(b, L)); };

const ANSWER_CAP = 600;      // jamais plus de formes qu'un téléphone n'en compare en un instant
export function answers(word, holds = false) {
  word = String(word ?? '').slice(0, 400);      // une fiche est coupée à 200 caractères à l'import : cette coupe ne dépend pas de l'appelant
  const base = variants(word, holds);
  if (!holds) return base;
  const { lang = '', either = false, tonic = false } = typeof holds === 'object' ? holds : {}, L = String(lang).slice(0, 2);
  const out = new Set(base), add = v => { if (out.size < ANSWER_CAP) out.add(v.replace(/\s+/g, ' ').trim()); };
  for (const v of variants(word, false)) {
    const slots = [...v.matchAll(SLOT)].map(m => ({ at: m.index, end: m.index + m[0].length, text: m[0].trim().replace(/\.$/, '') }));
    if (!slots.length) { if (LAST_PREP[L]?.has(v.slice(v.lastIndexOf(' ') + 1))) { for (const h of TAILS[L]) add(v + ' ' + h); for (const f of tonicForms(v, L, tonic)) add(f); } continue; }
    if (slots.length > 3) continue;      // une vraie fiche porte un ou deux mots d'attente : au-delà, seules les formes de la fiche valent
    const same = t => HOLDERS.find(set => set.includes(t)) || [t], pron = t => (L === 'en' && EN_HOLDERS.has(t) ? PRONOUNS : []);
    const pieces = []; let pos = 0;
    for (const sl of slots) { pieces.push(v.slice(pos, sl.at)); pos = sl.end; }
    const tail = v.slice(pos), last = slots.length - 1;
    // Toutes les écritures, chaque mot d'attente à sa place. Avec « either », le pronom ne va jamais après la particule.
    const fill = (i, acc) => {
      if (out.size >= ANSWER_CAP) return;      // un paquet forgé (« x someone someone someone… ») ne lance pas une exploration sans fin
      if (i === slots.length) { add(acc + tail); return; }
      const endSlot = i === last && !tail.trim();
      for (const h of [...same(slots[i].text), ...(either && endSlot ? [] : pron(slots[i].text))]) fill(i + 1, acc + pieces[i] + ' ' + h);
      if (PERSON[L]?.has(slots[i].text)) for (const f of tonicForms(acc + pieces[i], L, tonic)) fill(i + 1, f);      // « se souvenir de lui », « pensar en él »
    };
    fill(0, '');
    if (either && L === 'en' && slots.length === 1) {
      const pre = pieces[0].trim(), post = tail.trim(), t = slots[0].text;
      if (post) for (const h of same(t)) add(pre + ' ' + post + ' ' + h);                       // « turn something on » → « turn on something »
      else { const cut = pre.lastIndexOf(' '); if (cut > 0) for (const h of [...same(t), ...pron(t)]) add(pre.slice(0, cut) + ' ' + h + pre.slice(cut)); }      // « turn on something » → « turn something on », « turn it on »
    }
  }
  return [...out];
}

// Le mot de la fiche SANS sa préposition finale (5 décembre 2026) : « se souvenir » pour « Se souvenir de quelque chose »,
// « responsable » pour « Responsable de quelque chose », « to look » pour « To look after someone ». Ce n'est pas une
// réponse juste (la préposition est ce que la fiche fait apprendre), mais ce n'est pas une erreur non plus : judge donne un
// second essai, sans montrer la préposition. Seulement pour une fiche à mot d'attente (holds) qui finit par une préposition
// de la liste fermée LAST_PREP : « to turn » pour « To turn something on » reste une erreur (une particule change le verbe).
// more : les formes de la phrase à trous (« responsables de »), coupées de la même façon quand la fiche est concernée.
export function clipped(word, holds = false, more = []) {
  if (!holds || typeof holds !== 'object') return [];
  const preps = LAST_PREP[String(holds.lang || '').slice(0, 2)];
  if (!preps) return [];
  const out = new Set();
  const cut = (v, keep) => {
    const slots = [...v.matchAll(SLOT)], end = slots.length ? slots[slots.length - 1] : null;
    const w = (end && end.index + end[0].length === v.length ? v.slice(0, end.index) : v).trim(), at = w.lastIndexOf(' ');
    if (at <= 0 || !preps.has(w.slice(at + 1))) return false;
    const head = w.slice(0, at).trim();
    if (head) for (const x of keep ? held(head) : [head]) if (out.size < 60) out.add(x);
    return true;
  };
  let any = false;
  for (const v of variants(String(word ?? '').slice(0, 400), false)) any = cut(v, true) || any;
  if (any) for (const m of [].concat(more || []).slice(0, 12)) cut(norm(String(m ?? '').slice(0, 400)), false);
  return [...out];
}

// La réponse est-elle le mot de la fiche à une AUTRE forme (« embauché » pour « embauchent », « tombé dans les pommes »
// pour « tombées dans les pommes ») ? Même repérage que dans les phrases d'exemple (début commun du mot, voir sameWord),
// et il faut que TOUTE la réponse soit ce mot : « j'ai embauché » ou « embaucher vite » ne sont pas une forme du mot.
// known : les formes que le paquet montre ailleurs (les autres phrases de la fiche), pour les verbes irréguliers.
export function otherForm(input, word, holds = false, known = []) {
  word = String(word ?? '').slice(0, 400);
  const typed = clean(seen(String(input))).replace(PUNCT, ' ').replace(/\s+/g, ' ').trim();
  if (!typed || typed.length > 200) return false;
  const k = v => noAcc(norm(String(v)));
  if (known.some(f => k(f) === k(typed))) return true;
  const T = tokens(typed);
  for (const part of String(word).split(/\s+\/\s+/)) {
    const base = part.replace(/\s\([^)]*\)/g, '').replace(/\(([^)\s]+)\)/g, '').trim();
    if (/…|\.\.\./.test(base)) continue;
    const hs = noArt(holds ? unheld(norm(base)) : norm(base)).split(' ').filter(Boolean);
    if (hs.length !== T.length) continue;
    const r = findRun(T, hs, 0, false);
    if (r && r.start === T[0].i && r.next === T.length) return true;
  }
  return false;
}

// Mots-noyaux d'une fiche, sans article : servent à repérer le mot dans les exemples.
export function heads(word, holds = false) {
  return [...new Set(variants(word, holds).map(noArt))];
}

function lev1(a, b) {                       // vrai si la distance d'édition vaut 1 au plus
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, diff = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++diff > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return diff + (a.length - i) + (b.length - j) <= 1;
}

// Lettre par lettre : la lettre nue, la lettre telle qu'elle est écrite (en minuscule) et si elle a été tapée en
// majuscule. « œ » et « æ » comptent pour deux lettres, afin de s'aligner sur « oe » et « ae ».
function letters(s) {
  const out = []; let pend = '';
  for (const ch of s) {
    const low = ch.toLowerCase(), base = noAcc(low), up = ch !== low;
    // Accent isolé, en trop : il s'ajoute à la lettre qui le porte (ou à la suivante s'il vient avant toute lettre), et se voit.
    if (!base.length) { if (out.length) out[out.length - 1].c += low; else pend += low; continue; }
    const at = out.length;
    if (base.length === 1) out.push({ b: base, c: low, up });
    else for (const b of base) out.push({ b, c: low, up, lig: true });
    if (pend) { out[at].c += pend; pend = ''; }
  }
  return out;
}
// Nature de l'écart quand les lettres nues sont les mêmes et que seule leur écriture diffère.
//   ''       : rien à reprocher. La casse ne compte pas (« école », « École » et « ÉCOLE » sont la même réponse), mais
//              une majuscule garde son accent, sa cédille ou son tilde : « Ecole » pour « école » est un écart, comme
//              « ecole » (décision du 26 novembre 2026 : aucune tolérance ; la rangée de touches a une touche « Maj »).
//              Seule exception : « œ » tapé là où le paquet écrit « oe » ;
//   'accent' : accent aigu, grave ou circonflexe manquant, en trop ou confondu ;
//   sinon, la lettre attendue elle-même (« ç », « ñ », « œ », « ë »…), pour que le message puisse la nommer.
// cap : l'écart porte sur une lettre tapée en majuscule (le message rappelle alors la touche « Maj »).
// Les deux textes sont alignés par la fin : un article oublié au début ne décale rien.
function slipInfo(typed, expected) {
  const A = letters(clean(typed)), B = letters(norm(expected));
  let kind = '', cap = false;
  for (let i = 1; i <= Math.min(A.length, B.length); i++) {
    const a = A[A.length - i], b = B[B.length - i];
    if (a.b !== b.b) break;
    if (a.c === b.c || (a.lig && !b.lig && b.c === b.b)) continue;          // « sœur » tapé pour un paquet qui écrit « soeur » : l'étudiant n'a pas tort (mais « nœl » n'est pas « noël »)
    const marks = (b.c + a.c).normalize('NFD').replace(/[a-z]/g, '');
    const plain = /^[\u0300-\u0302]*$/.test(marks) && !a.lig && !b.lig;
    if (!plain) return { kind: b.c !== b.b ? b.c : a.c, cap: a.up };
    kind = 'accent'; cap = cap || a.up;
  }
  return { kind, cap };
}
export const slip = (typed, expected) => slipInfo(typed, expected).kind;

// ---------- Articles ----------
// Ce que dit chaque article, langue par langue : genre (m, f, ou '' quand l'article ne le montre pas), nombre, et
// pour le français s'il est élidé (« l' ») ou s'il devrait l'être devant une voyelle (« le », « la », « du », « de la »).
const ART = {
  fr: { re: /^(?:(de la|du|une|un|les|le|la|des)\s+|(de l'|l'))(?=\S)/,
    of: { un: 'ms', une: 'fs', le: 'ms-', la: 'fs-', du: 'ms-', 'de la': 'fs-', "l'": ' s+', "de l'": ' s+', les: ' p', des: ' p' } },
  es: { re: /^(?:(el|la|los|las|unos|unas|una|un)\s+)(?=\S)/,
    of: { el: 'ms', la: 'fs', los: 'mp', las: 'fp', un: 'ms', una: 'fs', unos: 'mp', unas: 'fp' } },
  en: { re: /^(?:(an|a|the|to)\s+)(?=\S)/, of: { a: ' sa', an: ' sn', the: ' s', to: ' st' } },
};
// L'article qui ouvre une forme (déjà en minuscules), ou null. « Le » seul est un mot, pas un article suivi d'un nom.
export function articleOf(form, lang) {
  const T = ART[lang], m = T && T.re.exec(form);
  if (!m) return null;
  const word = m[1] || m[2], f = T.of[word];
  return { word, g: f[0].trim(), n: f[1], x: f[2] || '' };
}
// Seul un nom (ou une fiche dont la catégorie n'est pas connue) a un article qui peut s'échanger contre un autre.
// « Un peu », « la plupart », « a lot », « to run » ne sont pas un nom précédé de son article : leur premier mot
// est exigé tel quel, et un article ajouté devant un verbe ou un adjectif ne convient jamais.
const fixedArt = kind => !!kind && kind !== 'autre' && kind !== 'nom';
// L'article tapé peut-il aller avec ce mot ? e : l'article de la fiche, s'il y en a un ; noun : le mot sans article.
function clash(t, e, noun, lang, gender) {
  if (lang === 'fr') {
    // Élision : elle dépend du début du nom. Devant une voyelle, « l' » et « de l' » sont les seules formes justes
    // (« l'école », jamais « la école ») ; devant une consonne, jamais (« l'café »). La fiche tranche quand son
    // article le montre (« l'hôtel », « le haricot », « la ouate ») ; sinon, devant « h », « y » et quelques mots à
    // part (« le onze », « le oui », « le iota »), les deux formes sont admises : l'appli ne devine pas.
    const n = noAcc(noun), x = e ? e.x : '';
    const start = x === '+' ? 'V' : x === '-' ? 'C' : /^(?:[hy]|onz|oui(?![a-z])|ouistiti|ouate|uhlan|ululement|iota|ola(?![a-z])|one-)/.test(n) ? 'H' : /^[aeiou]/.test(n) ? 'V' : 'C';
    if ((t.x === '+' && start === 'C') || (t.x === '-' && start === 'V')) return true;
  }
  // Espagnol, nom féminin qui commence par un « a » tonique (« el agua », « un aula ») : « el » est obligatoire, « la »
  // est une faute, et « una » reste admis à côté de « un » (Diccionario panhispánico de dudas, articles « el » et « uno »).
  if (lang === 'es' && e && gender === 'f' && (e.word === 'el' || e.word === 'un')) return t.word === 'la';
  const eg = gender === 'mf' ? '' : (e && e.g) || (gender === 'm' || gender === 'f' ? gender : '');
  return !!(eg && t.g && eg !== t.g);
}
// Écart d'article entre la réponse tapée et la forme attendue, toutes deux en minuscules :
//   null      : langue sans règle connue (l'appelant garde alors la simple remarque) ;
//   ''        : rien à dire. L'article tapé convient : le même, ou un autre du même genre et du même nombre
//               (« le café » pour « un café », « le pain » pour « du pain ») ; ou la forme attendue n'a pas
//               d'article (rien n'est exigé) et celui que l'étudiant ajoute peut aller avec le mot ;
//   'missing' : la forme attendue a un article, la réponse n'en a pas ;
//   'wrong'   : l'article tapé ne va pas avec ce mot : autre genre (« une café »), autre nombre (« des café »),
//               élision manquée ou en trop (« la addition », « l'café »), « a » pour « an », « the » pour « to ».
// gender : genre connu de la fiche ('m', 'f', 'mf'), utile quand l'article attendu ne le montre pas (« l'addition »).
function artGap(typed, expected, lang, gender, kind) {
  const T = ART[lang];
  if (!T) return null;
  const e = articleOf(expected, lang), t = articleOf(typed, lang), fixed = fixedArt(kind);
  // Article ajouté à une forme qui n'en a pas : pas une faute pour un nom, sauf s'il ne peut pas aller avec lui (« la école », « une café »).
  if (!e) return !t ? '' : fixed ? 'wrong' : lang !== 'en' && clash(t, null, expected, lang, gender) ? 'wrong' : '';
  if (!t) return 'missing';
  if (t.word === e.word) return '';
  if (fixed || t.n !== e.n) return 'wrong';
  if (lang === 'en') return (t.word === 'the' || e.word === 'the') && t.word !== 'to' && e.word !== 'to' ? '' : 'wrong';      // « the cat » pour « a cat » : rien à dire ; « a apple », « to » : non
  return clash(t, e, expected.replace(T.re, ''), lang, gender) ? 'wrong' : '';
}

// Signes invisibles : espace sans chasse, trait d'union virtuel (fréquent dans un texte copié), marques de sens
// d'écriture, sélecteurs de variante, caractères de commande. Ils sont ignorés dans la comparaison, des deux côtés :
// laissés dans le mot d'une fiche, ils la rendraient impossible à réussir (la réponse visible ne serait jamais égale).
const UNSEEN = /[\p{Cf}͏ᅟᅠ឴឵᠋-᠏ㅤﾠ︀-️\u{E0100}-\u{E01EF}]|(?![\t\n\v\f\r])\p{Cc}/gu;
const seen = s => String(s ?? '').replace(UNSEEN, '');
// Ce qui reste de visible dans un mot : rien, pour une fiche faite seulement de signes invisibles.
export const visible = s => seen(s).trim();

const OPENING = /[¿¡]/g, HAS_OPENING = /[¿¡]/;
// La ponctuation de phrase n'est jamais comptée (décision du 3 décembre 2026) : une virgule, un point ou des guillemets
// ajoutés ou oubliés ne sont ni une erreur ni un second essai, dans les trois langues. On mesure les mots, pas la
// ponctuation. L'apostrophe et le trait d'union restent exigés : ils font partie de l'orthographe du mot (« l'oiseau »,
// « peut-être »). Les parenthèses ne sont pas touchées : elles portent le mot d'attente. Une classe d'un seul caractère :
// le coût reste linéaire, même sur un texte hostile.
const PUNCT = /[.,;:!?…«»"“”„‹›—–]/g;
// Une fiche faite seulement de ces signes (« — ») garde sa forme : sinon rien ne pourrait plus y être écrit de juste.
const unpunct = s => s.replace(PUNCT, ' ').replace(/\s+/g, ' ').trim() || s.trim();

// Compare une réponse écrite aux formes acceptées.
//   ok:true                 : la forme exacte (casse et ponctuation de phrase à part), ou le bon mot avec un autre article
//                             qui lui convient ;
//   ok:true, note 'article' : le bon mot, mais son article manque (art:'missing') ou ne lui convient pas (art:'wrong') ;
//   ok:true, note 'open'    : il ne manque que le signe qui ouvre une question ou une exclamation en espagnol ;
//   ok:true, note 'accent'  : les bonnes lettres, mais un accent ou un signe à revoir (slip dit lequel, cap si la
//                             lettre a été tapée en majuscule, art s'il y a aussi un écart d'article) ;
//   ok:false, near:true     : une lettre d'écart (art s'il y a aussi un écart d'article).
// C'est à l'appelant de décider ce qu'il fait des notes 'accent' et 'article' : voir judge, dans session.js.
// opt.lang : langue du paquet (règles d'article) ; opt.gender : genre connu de la fiche ; opt.kind : sa catégorie
// grammaticale (seul un nom, ou une fiche de catégorie inconnue, a un article qui s'échange contre un autre).
export function check(input, accepted, minNear = 5, { lang = '', gender = '', kind = '' } = {}) {
  const typed = unpunct(clean(seen(input)).replace(OPENING, '')), a = typed.toLowerCase();
  if (!a) return { ok: false, empty: true };
  const strip = v => unpunct(norm(seen(v)).replace(OPENING, '')), acc = accepted.map(strip);
  // Le rappel du signe d'ouverture (« ¿ », « ¡ ») ne vaut que si la forme reconnue en porte un dans la fiche.
  const signless = new Set(accepted.filter(v => !HAS_OPENING.test(String(v))).map(strip)), bare1 = !HAS_OPENING.test(String(input));
  const fine = (forms, note) => (note ? { ok: true, note } : bare1 && forms.every(v => !signless.has(v)) ? { ok: true, note: 'open' } : { ok: true });
  if (acc.includes(a)) return fine([a]);
  const a2 = noAcc(a);
  const same = acc.filter(v => noAcc(v) === a2);
  if (same.length) {
    const kinds = same.map(v => slipInfo(typed, v));
    return kinds.some(k => !k.kind) ? fine(same.filter((v, i) => !kinds[i].kind)) : { ok: true, note: 'accent', slip: kinds[0].kind, ...(kinds[0].cap ? { cap: true } : {}) };
  }
  // L'article est retiré avant les accents : « à » n'est pas l'article anglais « a » (« côté » n'est pas « à côté »).
  // Quand la langue du paquet est connue, seul un article de cette langue est retiré : « a veces » n'est pas « veces »
  // en espagnol, ni « à bientôt » « bientôt » en français (« a » n'est un article qu'en anglais).
  const T = ART[lang], unArt = v => (T ? v.replace(T.re, '') : noArt(v)), bareOf = v => noAcc(unArt(v)), a3 = bareOf(a);
  const gap = v => artGap(a, v, lang, gender, kind), art = g => (g ? { art: g } : {});
  const bare = acc.filter(v => bareOf(v) === a3);
  if (bare.length) {
    const found = bare.map(v => ({ v, k: slipInfo(typed, v), g: gap(v) }));
    const clear = found.filter(f => !f.k.kind);
    if (clear.length) {
      const right = clear.filter(f => f.g === '');
      if (right.length) return fine(right.map(f => f.v));                    // un autre article, qui convient au mot
      return { ok: true, note: 'article', art: clear[0].g || 'missing' };    // langue sans règle (g null) : simple remarque, comme avant
    }
    const f = found.find(x => !x.g) || found[0];
    return { ok: true, note: 'accent', slip: f.k.kind, ...(f.k.cap ? { cap: true } : {}), ...art(f.g) };
  }
  // Une lettre d'écart, avec ou sans l'article (« chot » pour « un chat »).
  const close = acc.filter(v => (v.length >= minNear && lev1(noAcc(v), a2)) || (bareOf(v).length >= minNear && lev1(bareOf(v), a3)));
  if (close.length) { const gaps = close.map(gap); return { ok: false, near: true, ...(gaps.some(g => !g) ? {} : art(gaps[0])) }; }
  return { ok: false };
}

// Contractions de l'anglais (24 décembre 2026) : « I am done presenting » et « I'm done presenting » sont la même réponse. Chaque
// contraction est développée ; « 's » (is, has) et « 'd » (would, had) ne le sont qu'après un pronom ou un mot interrogatif, pour
// ne jamais toucher un possessif (« a stone's throw »).
const CON_ONE = [[/\bcan't\b|\bcannot\b/g, 'can not'], [/\bwon't\b/g, 'will not'], [/\bshan't\b/g, 'shall not'], [/\blet's\b/g, 'let us'], [/n't\b/g, ' not'], [/'m\b/g, ' am'], [/'re\b/g, ' are'], [/'ll\b/g, ' will'], [/'ve\b/g, ' have']];
const CON_LEAD = "\\b(i|you|he|she|it|we|they|that|this|there|here|what|who|where|how|when)", CON_S = new RegExp(CON_LEAD + "'s\\b", 'g'), CON_D = new RegExp(CON_LEAD + "'d\\b", 'g');
function spellOut(v) {
  let s = unpunct(norm(seen(v)).replace(/[’`´]/g, "'")).toLowerCase(); for (const [re, to] of CON_ONE) s = s.replace(re, to);
  return ['is', 'has'].flatMap(a => ['would', 'had'].map(b => noAcc(s.replace(CON_S, `$1 ${a}`).replace(CON_D, `$1 ${b}`)).replace(/\s+/g, ' ').trim()));
}
export function sameSpelledOut(input, accepted) {
  if (!String(input || '').trim()) return false;
  const mine = new Set(spellOut(String(input).slice(0, 400)));
  return (accepted || []).slice(0, 60).some(v => spellOut(v).some(x => mine.has(x)));
}
// Expression anglaise à l'infinitif avec un complément au milieu (« to take something offline », 24 décembre 2026) : le complément
// se dit, mais n'importe quel pronom convient (« take this offline », « take it offline »). Son oubli reste une erreur.
export function filled(word) {
  const w = String(word || '').slice(0, 400);
  if (!/^to\s/i.test(w) || !SLOT_ONE.test(w.replace(/\([^)]*\)/g, ' '))) return [];
  const without = new Set(variants(w, true).map(unheld)), full = new Set(variants(w, false).map(v => unheld(v)));
  return answers(w, { lang: 'en' }).filter(v => !without.has(v) && !full.has(v));
}
const SLOT_ONE = new RegExp(SLOT.source);
// Dans une phrase, un pronom complément en remplace un autre : « Let's take this offline » et « Let's take it offline ».
export function pronounSwaps(answer) {
  const toks = String(answer || '').split(' '), i = toks.findIndex((x, k) => k > 0 && /^(?:it|this|that)$/i.test(x));
  return i < 0 ? [] : ['it', 'this', 'that'].filter(p => p !== toks[i].toLowerCase()).map(p => toks.map((x, k) => (k === i ? p : x)).join(' '));
}

// ---------- Phrases à trous ----------

const TOK = /[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu;
const ELISION = /^(?:l|d|j|qu|n|s|m|t|c|lorsqu|puisqu)'/;
const ELIDABLE = { de: "d'", le: "l'", la: "l'", que: "qu'", je: "j'", ne: "n'", se: "s'", me: "m'", te: "t'", ce: "c'" };

function tokens(s) {
  const t = s.replace(/[’`´]/g, "'");
  return [...t.matchAll(TOK)].map(m => ({ t: m[0], i: m.index }));
}

const key = s => noAcc(s.toLowerCase());

function sameWord(s, h, strict) {
  if (strict) return s.toLowerCase() === h.toLowerCase();
  const a = key(s), b = key(h);
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4) return false;
  let p = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p++;
  return p >= Math.max(4, Math.ceil(b.length * 0.6)) && a.length - p <= 4 && b.length - p <= 3;
}

// Renvoie {off, len} si le mot de la phrase correspond au mot-noyau, sinon null.
function tokMatch(sTok, h, strict) {
  if (sameWord(sTok, h, strict)) return { off: 0, len: sTok.length };
  const m = sTok.toLowerCase().match(ELISION);
  if (m && sameWord(sTok.slice(m[0].length), h, strict)) return { off: m[0].length, len: sTok.length - m[0].length };
  const el = ELIDABLE[key(h)];
  if (el && sTok.toLowerCase().startsWith(el)) return { off: 0, len: el.length };
  return null;
}

function findRun(T, hs, from, strict) {
  for (let i = from; i + hs.length <= T.length; i++) {
    const ms = hs.map((h, j) => tokMatch(T[i + j].t, h, strict));
    if (ms.every(Boolean)) {
      const last = T[i + hs.length - 1], ml = ms[ms.length - 1];
      return { start: T[i].i + ms[0].off, end: last.i + ml.off + ml.len, next: i + hs.length, n: hs.length };
    }
  }
  return null;
}

function findRunAny(T, hs, from) {
  return findRun(T, hs, from, true) || findRun(T, hs, from, false);
}

// ---------- Mot en deux morceaux (lot « Verbe séparé », décembre 2026) ----------
// Trois écritures donnent un mot en deux morceaux :
// - la fiche le note ainsi (« Either … or », « Ne… pas », « To turn … on ») : voir pieces ;
// - la fiche d'un verbe à particule anglais écrit son complément au milieu (« To turn something on ») : voir heldPair ;
// - l'enseignant marque deux endroits dans la phrase (« Can you [turn] the light [on]? ») : voir unmark et clozes.
// Les deux morceaux de « to turn something on » : ['turn', 'on']. Le mot d'attente final ne compte pas (« to talk someone
// into something » : ['talk', 'into']). null si la fiche n'a pas exactement un mot d'attente au milieu, ou si un morceau a
// plus de trois mots. part : une forme de la fiche (entre deux « / »).
function heldPair(part) {
  const v = norm(String(part ?? '').slice(0, 400).replace(/\s\([^)]*\)/g, '').replace(/\(([^)\s]+)\)/g, ''));
  if (/…|\.\.\./.test(String(part))) return null;
  const slots = [...v.matchAll(SLOT)].slice(0, 4).map(m => ({ at: m.index, end: m.index + m[0].length }));
  const end = slots.length && slots[slots.length - 1].end === v.length ? slots.pop().at : v.length;
  if (slots.length !== 1) return null;
  const a = v.slice(0, slots[0].at).trim(), b = v.slice(slots[0].end, end).trim();      // l'article reste (« to turn ») : il est retiré pour chercher, pas pour juger
  const few = x => !!x && x.split(' ').length <= 3;
  return few(noArt(a)) && few(b) ? [a, b] : null;
}
// Le groupe de mots hs se lit-il exactement à partir du mot i de la phrase ? Même résultat que findRun.
function runAt(T, hs, i, strict) {
  if (i < 0 || i + hs.length > T.length) return null;
  const ms = hs.map((h, j) => tokMatch(T[i + j].t, h, strict));
  if (!ms.every(Boolean)) return null;
  const last = T[i + hs.length - 1], ml = ms[ms.length - 1];
  return { start: T[i].i + ms[0].off, end: last.i + ml.off + ml.len, next: i + hs.length };
}
// Le complément placé entre le verbe et sa particule est court : APART_MAX mots au plus, sans ponctuation ni mot de liaison
// (« She turned the page and went on. » n'est pas « turn … on »). La particule est cherchée telle quelle (« on », jamais « one »).
// Boucles bornées : huit départs au plus, APART_MAX places essayées pour chacun.
const APART_MAX = 5, APART_STOP = new Set('and or but then that which who when while because so if than'.split(' '));
function apart(T, sentence, [p1, p2]) {
  const h1 = noArt(p1).split(' '), h2 = p2.split(' ');
  for (const strict of [true, false]) for (let from = 0, tries = 0; tries < 8; tries++) {
    const a = findRun(T, h1, from, strict);
    if (!a) break;
    for (let j = a.next + 1; j <= a.next + APART_MAX && j + h2.length <= T.length; j++) {
      if (APART_STOP.has(T[j - 1].t.toLowerCase())) break;
      const b = runAt(T, h2, j, true);
      if (!b) continue;
      if (/[.,;:!?()«»"“”…]/.test(String(sentence).slice(a.end, b.start))) break;
      return [{ start: a.start, end: a.end }, { start: b.start, end: b.end }];
    }
    from = a.next;
  }
  return null;
}
// Les deux morceaux d'une fiche NOTÉE en deux morceaux (« Either … or », « Soit… soit », « Ne… pas », « To turn … on ») :
// une paire par forme de la fiche (« / »), chaque morceau tel qu'il s'écrit (minuscules, article gardé : « to turn »).
// Liste vide si la fiche n'est pas notée ainsi, ou si une forme n'a pas exactement deux morceaux (« De… à… en… »).
// holds : la catégorie admet un mot d'attente, retiré des morceaux (« To turn … on something »).
export function pieces(word, holds = false) {
  const out = [];
  for (const part of String(word ?? '').slice(0, 400).split(/\s+\/\s+/).slice(0, 6)) {
    const base = part.replace(/\s\([^)]*\)/g, '').replace(/\(([^)\s]+)\)/g, '').trim();
    if (!/…|\.\.\./.test(base)) return [];
    const two = base.split(/…|\.\.\./).map(x => (holds ? unheld(norm(x)) : norm(x))).filter(Boolean);
    if (two.length !== 2) return [];
    out.push(two);
  }
  return out;
}
// Les deux morceaux d'une fiche, quelle que soit son écriture : notée en deux morceaux (pieces), ou verbe à particule anglais
// qui écrit son complément au milieu (heldPair). Sert à accepter l'infinitif à la place de la forme de la phrase, morceau par
// morceau (« turn » et « off » pour « She turned the radio off. »). Liste vide pour toute autre fiche.
export function halves(word, holds = false) {
  const noted = pieces(word, holds);
  if (noted.length || !holds || typeof holds !== 'object' || String(holds.lang || '').slice(0, 2) !== 'en') return noted;
  const out = String(word ?? '').slice(0, 400).split(/\s+\/\s+/).slice(0, 6).map(heldPair);
  return out.every(Boolean) ? out : [];
}

// Cherche le mot de la fiche dans une phrase d'exemple.
export function findSpans(sentence, word, holds = false) {
  const T = tokens(sentence);
  const raw = String(word).split(/\s+\/\s+/);
  for (const part of raw) {
    const base = part.replace(/\s\([^)]*\)/g, '').replace(/\(([^)\s]+)\)/g, '').trim();
    if (/…|\.\.\./.test(base)) {                         // forme discontinue : « De… à… »
      const pieces = base.split(/…|\.\.\./).map(p => norm(p)).filter(Boolean);
      // Verbe noté en deux morceaux (« To turn … on ») : la phrase n'a pas le « to » de l'infinitif, ni le mot d'attente. Second
      // passage sans eux, seulement pour une catégorie de verbe (holds) et seulement si les morceaux tels quels n'y sont pas.
      const bare = holds ? pieces.map((p, i) => (i ? unheld(p) : noArt(unheld(p)))).filter(Boolean) : pieces;
      for (const list of bare.join('|') === pieces.join('|') ? [pieces] : [pieces, bare]) {
        const spans = []; let from = 0, ok = true;
        for (const p of list) {
          const r = findRunAny(T, p.split(' '), from);
          if (!r) { ok = false; break; }
          spans.push({ start: r.start, end: r.end }); from = r.next;
        }
        if (ok && spans.length) return { spans, multi: true, n: spans.length };
      }
      continue;
    }
    // Le mot d'attente n'est pas dans la phrase : on y cherche « put up with », pas « put up with someone ».
    const r = findRunAny(T, noArt(holds ? unheld(norm(base)) : norm(base)).split(' '), 0);
    if (r) return { spans: [{ start: r.start, end: r.end }], multi: false, n: r.n };
  }
  // Verbe à particule anglais séparé DANS la phrase (« Can you turn the light on? », « Turn it on, please. ») : la fiche écrit
  // son complément entre le verbe et la particule (« To turn something on »), et la suite « turn on » n'est pas dans la phrase.
  // Les deux morceaux sont alors cherchés à leur place, le complément entre eux (voir apart). Seulement quand rien n'a été
  // trouvé d'un seul tenant : « She turned on the radio. » garde son trou unique.
  if (holds && typeof holds === 'object' && String(holds.lang || '').slice(0, 2) === 'en') for (const part of raw.slice(0, 6)) {
    const two = heldPair(part), spans = two && apart(T, sentence, two);
    if (spans) return { spans, multi: true, n: 2 };
  }
  // Repli pour les expressions : on ne masque que le mot le plus long (« soif » dans « J'ai soif »).
  for (const part of raw) {
    const hs = heads(part, holds).flatMap(h => h.split(' ')).filter(h => h.length >= 3 && !(holds && isHolder(h))).sort((a, b) => b.length - a.length);
    for (const h of hs) {
      const r = findRunAny(T, [h], 0);
      if (r) return { spans: [{ start: r.start, end: r.end }], multi: false, n: 1 };
    }
  }
  return null;
}

// ---------- Fuites entre fiches ----------
// Règle du 29 novembre 2026 : une question ne doit jamais donner la réponse d'une autre. Il faut donc savoir quels AUTRES mots
// du paquet un texte montre (une phrase d'exemple, une définition, une situation). Le repérage est celui qui sert déjà à
// trouver le mot d'une fiche dans ses propres phrases, en un peu plus strict : les formes fléchies sont reconnues (« serveurs »,
// « embauché », « working »), l'élision aussi (« l'addition »), mais un mot grammatical de la phrase ne vaut que pour lui-même
// (« dans » n'est pas « la danse ») et le mot de la fiche doit se retrouver presque entier (« photo » n'est pas « photographie »).
// entries : [{ id, word, holds, tail }]. tail : pour une fiche dont le premier mot peut être conjugué (« avoir soif »,
// « tomber dans les pommes »), la suite du groupe suffit à la reconnaître (« J'ai très soif. »).
// Renvoie une fonction (texte, zones à ignorer, groupe entier exigé) → identifiants des fiches dont le mot se lit dans le texte.
// Dans une définition, seul le groupe entier compte : « boisson chaude » ne donne pas « avoir chaud ».
// Coût : chaque groupe de mots est rangé sous les quatre premières lettres de son mot le plus long ; un texte n'essaie que
// les groupes rangés sous le début d'un de ses propres mots, et le travail total est borné (voir ECHO_BUDGET).
// Mots grammaticaux courants (sans accents), par langue du paquet : ils sont dans toutes les phrases. Une fiche qui n'est
// faite que de tels mots n'est pas cherchée (on ne pourrait pas l'éviter), et dans une phrase ils ne sont jamais pris pour
// une forme d'un autre mot. Par langue : « the » est un mot outil en anglais, « thé » un nom à apprendre en français.
const FUNCTION_BY = {
  fr: 'les des une que qui est sont pas par sur son ses mes tes mon ton nos vos dans pour avec sans chez vers sous entre depuis pendant jusque jusqu contre comme mais donc quand tres plus bien aussi tout tous toute toutes cette cela elle elles nous vous leur leurs notre votre',
  en: 'the and for not with from into about over under after before that this these those there their they them then than what when where which who will would could should have has had been were was are his her our your its',
  es: 'los las una uno unos unas del con por para desde hasta sobre como pero cuando muy mas que quien este esta estos estas ese esa eso estan hay sus mis tus',
};
const functionWords = lang => { const two = String(lang ?? '').slice(0, 2).toLowerCase(); return new Set((Object.hasOwn(FUNCTION_BY, two) ? FUNCTION_BY[two] : Object.values(FUNCTION_BY).join(' ')).split(' ')); };
// a : clé d'un mot de la phrase ; b : clé d'un mot de la fiche (key : minuscules, sans accents).
function echoKey(a, b, F) {
  if (a === b) return true;
  if (F.has(a) || a.length < 4 || b.length < 4) return false;
  const n = Math.min(a.length, b.length); let p = 0;
  while (p < n && a.charCodeAt(p) === b.charCodeAt(p)) p++;
  return p >= Math.max(4, b.length - 2) && a.length - p <= 3;
}
// Bornes de coût (relecture de sécurité du 29 novembre 2026 : sans elles, un paquet forgé de mots tous semblables figeait
// l'appli à chaque ouverture). Les clés sont calculées une fois ; un mot de fiche de plus de ECHO_WORD lettres n'est pas du
// vocabulaire ; ECHO_BUCKET groupes au plus sous un même début ; ECHO_BUDGET mots comparés au plus pour tout un paquet : au-delà, le
// repérage s'arrête (plus rien n'est signalé), l'appli reste utilisable.
const ECHO_BUCKET = 40, ECHO_WORD = 40, ECHO_BUDGET = 1500000;
export function mentionFinder(entries, lang = '') {
  const F = functionWords(lang), index = new Map(); let budget = ECHO_BUDGET;
  // Les mêmes mots reviennent d'une phrase à l'autre : leur clé (sans accents) n'est calculée qu'une fois.
  const memo = new Map(), keyOf = w => { let k = memo.get(w); if (k === undefined) { k = key(w); if (memo.size < 20000) memo.set(w, k); } return k; };
  const solid = k => k.length >= 3 && !F.has(k);
  const put = (id, keys, part) => {
    let at = -1; keys.forEach((k, i) => { if (solid(k) && (at < 0 || k.length > keys[at].length)) at = i; });
    if (at < 0) return;      // « le », « à », « dans » : un tel mot est dans toutes les phrases, on ne pourrait pas l'éviter
    const b = keys[at].slice(0, 4); let list = index.get(b);
    if (!list) index.set(b, list = []);
    if (list.length < ECHO_BUCKET) list.push({ id, keys, at, part });
  };
  for (const e of Array.isArray(entries) ? entries : []) for (const part of String(e?.word ?? '').slice(0, 400).split(/\s+\/\s+/).slice(0, 6)) {
    const base = part.replace(/\s\([^)]*\)/g, '').replace(/\(([^)\s]+)\)/g, '').trim();
    if (!base || /…|\.\.\./.test(base)) continue;      // forme en deux morceaux (« de… à… ») : des mots grammaticaux
    const keys = tokens(noArt(e.holds ? unheld(norm(base)) : norm(base))).map(x => key(x.t));
    if (!keys.length || keys.length > 12 || keys.some(k => k.length > ECHO_WORD)) continue;
    put(e.id, keys, false);
    if (e.tail && keys.length > 1 && keys.slice(1).some(k => k.length >= 4 && !F.has(k))) put(e.id, keys.slice(1), true);
  }
  return (text, hide = [], whole = false) => {
    if (budget <= 0) return [];
    let s = String(text ?? '').slice(0, 2000).replace(/[’`´]/g, "'");
    for (const sp of Array.isArray(hide) ? hide.slice(0, 8) : []) if (sp && sp.end > sp.start) s = s.slice(0, sp.start) + ' '.repeat(Math.min(2000, sp.end - sp.start)) + s.slice(sp.end);
    s = s.normalize('NFC');      // un accent détaché (texte copié d'un Mac) couperait le mot en deux ; après les zones à ignorer, dont les positions valent pour le texte reçu
    const T = tokens(s).slice(0, 80);      // une phrase d'exemple a 300 caractères au plus, une définition 500
    const K = T.map(x => keyOf(x.t)), E = T.map(x => { if (!x.t.includes("'")) return ''; const m = x.t.toLowerCase().match(ELISION); return m ? keyOf(x.t.slice(m[0].length)) : ''; });
    const same = (i, b) => echoKey(K[i], b, F) || (E[i] !== '' && echoKey(E[i], b, F));
    const found = new Set();
    for (let i = 0; i < T.length && budget > 0; i++) for (const k of E[i] ? [K[i], E[i]] : [K[i]]) {
      for (const it of index.get(k.slice(0, 4)) || []) {
        const from = i - it.at;      // le groupe se lit-il ici, son mot le plus long étant ce mot de la phrase ?
        if (found.has(it.id) || (whole && it.part) || from < 0 || from + it.keys.length > T.length) continue;
        budget -= it.keys.length;      // le coût d'un essai suit la longueur du groupe
        if (it.keys.every((b, j) => same(from + j, b))) found.add(it.id);
      }
    }
    return [...found];
  };
}

// Toutes les phrases à trous possibles pour une fiche.
// Si le paquet a marqué le mot dans l'exemple (« Mon dossier [stood out] parmi… »), cette marque fait foi :
// aucune devinette sur les formes conjuguées ou irrégulières. Sinon, le mot est cherché dans la phrase.
export function clozes(card, holds = false) {
  const out = [];
  (card.examples || []).forEach((ex, i) => {
    const s = ex.replace(/[’`´]/g, "'"), m = card.marks?.[i];
    // Deux endroits marqués par l'enseignant (« Can you [turn] the light [on]? ») : un mot en deux morceaux, deux trous.
    // Des marques abîmées ou forgées ne donnent jamais un trou hors de la phrase : une seconde marque fausse est ignorée, une première aussi.
    const sound = (a, b) => Number.isInteger(a) && Number.isInteger(b) && a >= 0 && b > a && b <= s.length;
    if (m && m.length === 4 && sound(m[0], m[1]) && sound(m[2], m[3]) && m[2] >= m[1]) {
      const spans = [{ start: m[0], end: m[1] }, { start: m[2], end: m[3] }], answer = spans.map(sp => s.slice(sp.start, sp.end)).join(' … ');
      out.push({ text: s, spans, answer, multi: true, n: spans.reduce((k, sp) => k + s.slice(sp.start, sp.end).trim().split(/\s+/).length, 0) }); return;
    }
    // Une marque négative, non entière ou hors de la phrase est ignorée (relecture de sécurité : « [[-5, 3]] » donnait un trou vide, puis une exception en boîte 4).
    if (m && sound(m[0], m[1])) { out.push({ text: s, spans: [{ start: m[0], end: m[1] }], answer: s.slice(m[0], m[1]), multi: false, n: s.slice(m[0], m[1]).trim().split(/\s+/).length }); return; }
    const f = findSpans(ex, card.word, holds);
    if (!f) return;
    const answer = f.spans.map(sp => s.slice(sp.start, sp.end)).join(' … ');
    out.push({ text: s, spans: f.spans, answer, multi: f.multi, n: f.n });
  });
  return out;
}
// Retire les crochets d'un exemple et renvoie la place du mot marqué : « Je paie un [loyer]. » → ['Je paie un loyer.', [11, 16]].
// Deux mots marqués, et deux seulement (« Can you [turn] the light [on]? ») : les deux places, [start, end, start2, end2].
export function unmark(ex) {
  const m = ex.match(/\[([^\]]+)\]/), text = ex.replace(/[\[\]]/g, '');
  if (!m) return [text, null];
  const one = [m.index, m.index + m[1].length], all = [...ex.matchAll(/\[([^\]]+)\]/g)];
  if (all.length !== 2) return [text, one];
  const at = all[1].index - (ex.slice(0, all[1].index).match(/[\[\]]/g) || []).length;      // les crochets d'avant ne comptent pas
  return at >= one[1] ? [text, [...one, at, at + all[1][1].length]] : [text, one];
}
// Remet les crochets, pour l'éditeur et l'export.
export const remark = (ex, m) => (!m ? ex : m.length === 4 ? ex.slice(0, m[0]) + '[' + ex.slice(m[0], m[1]) + ']' + ex.slice(m[1], m[2]) + '[' + ex.slice(m[2], m[3]) + ']' + ex.slice(m[3]) : ex.slice(0, m[0]) + '[' + ex.slice(m[0], m[1]) + ']' + ex.slice(m[1]));

// Découpe une phrase à trous en morceaux affichables : [{text}|{blank:true}]
export function clozeParts(cl) {
  const parts = []; let pos = 0;
  for (const sp of cl.spans) {
    if (sp.start > pos) parts.push({ text: cl.text.slice(pos, sp.start) });
    parts.push({ blank: true, text: cl.text.slice(sp.start, sp.end) });
    pos = sp.end;
  }
  if (pos < cl.text.length) parts.push({ text: cl.text.slice(pos) });
  return parts;
}

// Met en évidence, dans la bonne orthographe, l'endroit où la réponse écrite s'en écartait.
export function diffParts(right, wrong) {
  let a = 0; while (a < right.length && a < wrong.length && right[a] === wrong[a]) a++;
  let b = 0; while (b < right.length - a && b < wrong.length - a && right[right.length - 1 - b] === wrong[wrong.length - 1 - b]) b++;
  let from = a, to = right.length - b;
  if (to <= from) { from = Math.max(0, from - 1); to = Math.min(right.length, to + 1); }   // lettre en trop : on montre l'endroit
  return [right.slice(0, from), right.slice(from, to), right.slice(to)];
}

// Ce que la voix doit dire : le mot sans ses précisions entre parenthèses ; « Petit / petite » se lit en deux temps,
// « Minuscule / minuscule » une seule fois.
export const spoken = word => [...new Map(word.replace(/\s*\([^)]*\)/g, '').replace(/…|\.{2,}/g, ' ').split(/\s\/\s/).map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean).map(x => [x.toLowerCase(), x])).values()].join(', ');

// Nom de fichier sûr pour un lien : minuscules, sans accent, chiffres et tirets (« Week-end à Londres » → « week-end-a-londres »).
export const slug = text => noAcc(String(text).toLowerCase()).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// Mot raté : quelles lettres de la bonne réponse manquent dans ce que l'étudiant a écrit (« montrer où est la faute »,
// décision du 3 décembre 2026) ? Renvoie un tableau de booléens, un par caractère attendu (vrai = à revoir), ou null quand
// il n'y a rien d'utile à montrer : réponse vide, tout juste, ou trop peu de lettres communes (moins de la moitié des lettres
// attendues, ou moins de trois cinquièmes des lettres écrites : l'étudiant a écrit un autre mot, tout marquer n'apprendrait rien). La casse, les espaces et la ponctuation de phrase ne sont jamais
// marqués ; un accent l'est (« e » écrit pour « é »), comme l'apostrophe et le trait d'union. Les lettres sont comparées
// dans l'ordre (plus longue suite commune). Quatre-vingts caractères lus au plus de chaque côté : coût borné.
export function letterMisses(expected, typed) {
  const prep = x => [...String(x || '').slice(0, 400).normalize('NFC').replace(/[’`´]/g, "'")].slice(0, 80);      // coupé avant tout travail
  const E = prep(expected), T = prep(typed).map(c => c.toLowerCase()).filter(c => /[\p{L}\p{N}'-]/u.test(c));
  const K = E.map(c => (/[\p{L}\p{N}'-]/u.test(c) ? c.toLowerCase() : ''));      // '' : espace ou ponctuation, jamais marqué
  const due = K.filter(Boolean).length;
  if (!due || !T.length) return null;
  const L = Array.from({ length: E.length + 1 }, () => new Array(T.length + 1).fill(0));
  for (let i = E.length - 1; i >= 0; i--) for (let j = T.length - 1; j >= 0; j--) L[i][j] = K[i] && K[i] === T[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const miss = K.map(k => !!k);
  for (let i = 0, j = 0; i < E.length && j < T.length;) { if (!K[i]) i++; else if (K[i] === T[j]) { miss[i] = false; i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
  const n = miss.filter(Boolean).length;
  const found = due - n;      // « un bateau » pour « une voiture » : quelques lettres communes ne font pas le même mot
  return n === 0 || found * 2 < due || found * 5 < T.length * 3 ? null : miss;
}

// Unité longue ratée (expression, proverbe) : quels mots de la bonne réponse manquent dans ce que l'étudiant a écrit ?
// Renvoie un tableau de booléens, un par mot attendu (vrai = manqué), ou null quand il n'y a rien d'utile à montrer : réponse
// vide, tout juste, ou rien de juste (tout marquer n'apprendrait rien). Les mots sont comparés sans casse ni ponctuation de
// bord, dans l'ordre (plus longue suite commune) : un mot juste mais déplacé compte comme manqué à sa place.
export function wordMisses(expected, typed) {
  // Bords d'un mot retirés par une boucle, sur un texte déjà coupé : une expression régulière « ^…+|…+$ » coûtait un temps
  // quadratique sur un mot du type « a!!!…!!!a » (relecture de sécurité du 3 décembre 2026).
  const LN = /[\p{L}\p{N}]/u;
  const key = w => { const c = [...String(w).toLowerCase().replace(/[’`´]/g, "'")]; let a = 0, b = c.length; while (a < b && !LN.test(c[a])) a++; while (b > a && !LN.test(c[b - 1])) b--; return c.slice(a, b).join(''); };
  const split = x => String(x || '').slice(0, 600).trim().split(/\s+/).filter(Boolean).slice(0, 60);
  const E = split(expected), T = split(typed).map(key).filter(Boolean), K = E.map(key);
  const due = K.filter(Boolean).length;      // un signe de ponctuation isolé (« verra ! ») n'est pas un mot : jamais marqué, jamais compté
  if (due < 2 || !T.length) return null;
  const L = Array.from({ length: E.length + 1 }, () => new Array(T.length + 1).fill(0));
  for (let i = E.length - 1; i >= 0; i--) for (let j = T.length - 1; j >= 0; j--) L[i][j] = K[i] && K[i] === T[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const miss = K.map(k => !!k);
  for (let i = 0, j = 0; i < E.length && j < T.length;) { if (!K[i]) i++; else if (K[i] === T[j]) { miss[i] = false; i++; j++; } else if (L[i + 1][j] > L[i][j + 1]) i++; else j++; }      // à égalité, on avance dans la réponse écrite : le mot attendu garde sa première chance
  const n = miss.filter(Boolean).length;
  return n === 0 || n === due ? null : miss;
}
