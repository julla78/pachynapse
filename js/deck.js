// Pachynapse — lecture des paquets de fiches (CSV) et modèle de données.
import { norm, noAcc, heads, clozes, unmark, unheld, mentionFinder, tonicAsk, dativeHead, slashAlts } from './match.js';
import { kindOf, takesHolder, kindAllowed, choosable, longUnit, KIND_GROUPS } from './kinds.js';
import { LIMITS } from './levels.js';

export function hash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

// Lecteur CSV : détecte le séparateur (; tabulation ,) et gère les guillemets.
export function parseCSV(text) {
  text = String(text).replace(/^﻿/, '');
  const first = text.split(/\r?\n/, 1)[0];
  const sep = [';', '\t', ','].map(c => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cur = '', q = false;
  const endRow = () => { row.push(cur); cur = ''; if (row.some(c => c.trim() !== '')) rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += ch;
    } else if (ch === '"' && cur === '') q = true;
    else if (ch === sep) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; endRow(); }
    else cur += ch;
  }
  if (cur !== '' || row.length) endRow();
  return rows;
}

// Noms de colonnes reconnus, en français, anglais et espagnol.
const COLUMNS = [
  [/^(word|mot|terme|term|palabra|expression|vocabulaire|vocabulary)$/, 'word'],
  [/^(definition|définition|definicion|definición)$/, 'definition'],
  [/^(example|exemple|ejemplo|phrase|sentence)\s*\d*$/, 'example'],
  [/^(image|imagen|picture|photo|illustration)$/, 'image'],
  [/^(image|imagen|picture|photo|illustration)\s*2$|^(seconde|deuxi[eè]me|second|segunda)\s+(image|imagen|picture)$/, 'image2'],      // image de la seconde forme (« une serveuse »)
  [/^(audio|son|sound)$/, 'audio'],
  [/^(ipa|api|prononciation|pronunciation)$/, 'ipa'],
  [/^(category|catégorie|categorie|categoria|categoría)$/, 'category'],
  [/^(theme|thème|tema)$/, 'theme'],
  [/^(register|registre|registro)$/, 'register'],
  [/^(family|famille|familia)$/, 'family'],
  [/^(pos|nature|catégorie grammaticale)$/, 'pos'],
  [/^(genre|gender|g[ée]nero)$/, 'gender'],
  [/^(doutes?|doubts?|dudas?)$/, 'doubt'],
  // Faux ami et mots à ne pas confondre : la langue, le mot qui ressemble, le mot juste ; pour deux mots qui ont parfois le même
  // sens, une colonne « partiel » et trois autres (sens commun, autre sens, autre mot). Une seconde langue : « Faux ami 2 : … ».
  [/^(?:faux[- ]amis?|false friends?|falsos? amigos?)\s*(?:[:(-]\s*)?(?:langue|language|lang|idioma|lengua)\)?$|^(?:langue|language|idioma) (?:du|of the|del) (?:pi[eè]ge|faux[- ]ami|false friend|falso amigo)$/, 'ff:lang'],
  [/^(?:faux[- ]amis?|false friends?|falsos? amigos?)\s*(?:[:(-]\s*)?(?:mot juste|juste|right word|right|palabra correcta|correct[oa]?)\)?$|^(?:mot juste|right word|palabra correcta)$/, 'ff:right'],
  [/^(?:faux[- ]amis?|false friends?|falsos? amigos?)\s*(?:[:(-]\s*)?(?:partiel|partial|parcial)\)?$/, 'ff:partial'],
  [/^(?:faux[- ]amis?|false friends?|falsos? amigos?)\s*(?:[:(-]\s*)?(?:sens commun|m[eê]me sens|same sense|shared sense|mismo sentido)\)?$/, 'ff:same'],
  [/^(?:faux[- ]amis?|false friends?|falsos? amigos?)\s*(?:[:(-]\s*)?(?:autre sens|other sense|otro sentido)\)?$/, 'ff:other'],
  [/^(?:faux[- ]amis?|false friends?|falsos? amigos?)\s*(?:[:(-]\s*)?(?:autre mot|other word|otra palabra)\)?$/, 'ff:alt'],
  [/^(?:faux[- ]amis?|false friends?|falsos? amigos?)(?:\s*(?:[:(-]\s*)?(?:mot trompeur|mot|word|palabra)\)?)?$|^(?:mot trompeur|misleading word|palabra enga[nñ]osa)$/, 'ff:word'],
  [/^(image litt[ée]rale|sens litt[ée]ral|litt[ée]ral|literal|literal image|imagen literal)$/, 'literal'],
  [/^(aussi apr[èe]s(?: la particule)?|deux ordres|either|both orders|ambos [oó]rdenes)$/, 'either'],
  [/^(pronom apr[èe]s [àa]|pronom tonique|pronom reste apr[èe]s [àa]|tonic|tonic pronoun|pronombre t[óo]nico|pronombre tras a)$/, 'tonic'],
  [/^(situation|contexte|context|situación|situacion)$/, 'situation'],
  [/^(distracteurs?|distractors?|distractores?|mots pi[eè]ges?|pi[eè]ges?)$/, 'distractors'],
];

// « Traduction FR », « Translation (EN) », « Trad. español »… : une colonne par langue de traduction.
const TR = /^(?:translation|traduction|traduccion|traducción|trad)\.?\s*(?:[-–:(]\s*)?(\p{L}*)\)?$/u;
const LANGS = { fr: 'fr', francais: 'fr', french: 'fr', frances: 'fr', en: 'en', anglais: 'en', english: 'en', ingles: 'en', es: 'es', espagnol: 'es', spanish: 'es', espanol: 'es' };
const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// Un identifiant venu d'un fichier sert de clé d'objet : lettres, chiffres, tiret et souligné seulement, jamais un nom réservé.
// Identifiant de fiche : jamais un nom réservé de la progression (« _plan », « _stages »… : la progression d'un paquet range
// le plan et les défis sous des clés qui commencent par « _ », dans le même objet que les états de fiches), ni un
// identifiant que la sauvegarde ne sait pas conserver (« * »). Relecture de sécurité, 15c.
export const cardKey = v => { const k = safeKey(v); return k && k[0] !== '_' && !k.includes('*') ? k : ''; };
export const safeKey = v => (typeof v === 'string' && /^[A-Za-z0-9_*-]{1,64}$/.test(v) && !['__proto__', 'constructor', 'prototype'].includes(v) ? v : '');

// Un texte venu d'Anki, d'un tableur ou d'une IA peut contenir des codes HTML à la place des caractères
// (« J&#x27;ai », « caf&eacute; », « &amp; ») : on rend le vrai caractère, partout.
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', bull: '•', middot: '·', euro: '€', deg: '°',
  oelig: 'œ', OElig: 'Œ', aelig: 'æ', AElig: 'Æ', szlig: 'ß', ccedil: 'ç', Ccedil: 'Ç', ntilde: 'ñ', Ntilde: 'Ñ', iquest: '¿', iexcl: '¡' };
const ACC = { acute: '́', grave: '̀', circ: '̂', uml: '̈', tilde: '̃', ring: '̊' };
export function decode(text) {
  let s = String(text ?? '');
  for (let pass = 0; pass < 2 && s.includes('&'); pass++) {            // deux passes : « &amp;#x27; » existe aussi
    s = s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e) => {
      if (e[0] === '#') { const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return n ? String.fromCodePoint(n) : m; } catch { return m; } }
      if (ENT[e] !== undefined) return ENT[e];
      const a = e.match(/^([a-z])(acute|grave|circ|uml|tilde|ring)$/i);        // &eacute; &Agrave; &ntilde;…
      return a ? (a[1] + ACC[a[2].toLowerCase()]).normalize('NFC') : m;
    });
  }
  return s;
}
const TEXTS = ['word', 'definition', 'situation', 'theme', 'register', 'family', 'ipa', 'pos', 'gender', 'doubt', 'draw'];
// Plafonds : un paquet démesuré ralentirait chaque ouverture de l'application sur un téléphone.
export const SCENE_LIMITS = { scenes: 40, text: 1500, marks: 20 };
// Scène à trous (décision du 16 décembre 2026) : un trou pour 20 mots au moins. Il faut connaître 95 % des mots d'un texte pour le
// comprendre de façon acceptable (Hu et Nation, 2000) : au-delà d'un trou pour 20 mots, le contexte ne permet plus de deviner.
// Huit trous au plus par scène. Une scène plus dense reste à lire, sans trous, et le contrôle du paquet demande de l'allonger.
export const SCENE_GAP_WORDS = 20, SCENE_GAPS_MAX = 8;
export const DECK_LIMITS = { cards: 2000, word: 200, definition: 500, situation: 400, theme: 80, register: 40, family: 80, ipa: 80, pos: 40, gender: 20, doubt: 300, draw: 200, example: 300, examples: 6, trap: 80, traps: 6 };
// Genre d'un nom, tel que le paquet l'écrit (« m », « masculin », « f », « féminin », « mf » pour un nom qui a les deux).
export const normGender = v => { const g = plain(String(v || '')).trim(); return /^(mf|m\s*\/\s*f|m et f|epicene|les deux|both|ambos)/.test(g) ? 'mf' : /^m/.test(g) ? 'm' : /^f/.test(g) ? 'f' : ''; };
// Registres proposés à l'enseignant et expliqués à l'étudiant. Un registre écrit autrement (« Registre courant »,
// « Neutral », « coloquial ») est ramené à l'un d'eux ; un mot inconnu est gardé tel quel.
export const REGISTERS = ['soutenu', 'courant', 'familier', 'très familier', 'vulgaire', 'argotique', 'jargon'];
const REG_ALIASES = [      // mot entier seulement : « vulgarisation » n'est pas « vulgaire »
  [/^(tres familier|very informal|muy coloquial|tres fam)(?![a-z])/, 'très familier'],
  [/^(soutenu|formal|formel|culto|soigne)(?![a-z])/, 'soutenu'],
  [/^(courant|neutre|neutral|neutro|standard|estandar)(?![a-z])/, 'courant'],
  [/^(familier|informal|informel|coloquial|colloquial|fam)(?![a-z])/, 'familier'],
  [/^(vulgaire|vulgar|grossier)(?![a-z])/, 'vulgaire'],
  [/^(argotique|argot|slang)(?![a-z])/, 'argotique'],
  [/^(jargon|jerga)(?![a-z])/, 'jargon'],
];
export function normRegister(v) {
  if (typeof v !== 'string') return '';
  const p = plain(v).trim().replace(/^(registre|register|registro)\s*:?\s*/, '');
  for (const [re, key] of REG_ALIASES) if (re.test(p)) return key;
  return v.trim();
}
const cut = (v, n) => (typeof v === 'string' && v.length > n ? v.slice(0, n) : v);
// Faux amis et mots à ne pas confondre (décisions des 29 et 30 novembre et du 1er décembre 2026) : une information en plus
// sur la fiche, jamais une catégorie. Une liste, une entrée par langue que des étudiants peuvent parler :
//   lang    : la langue où se trouve le mot qui ressemble (« en », « fr », « es », ou un nom de langue) ;
//   word    : le mot qui ressemble (« actually », pour la fiche « actuellement ») ;
//   right   : le mot juste, celui qui dit dans la langue étudiée ce que le mot qui ressemble veut dire (« en fait ») ;
//   partial : vrai quand les deux mots ont parfois le même sens (« une histoire » et « history »). Il n'y a plus de mot
//             juste, mais deux sens du mot de la fiche, chacun avec son mot dans l'autre langue :
//     same  : le sens commun, tel qu'il s'affiche (« L'Histoire », ou « Une addition (en maths) ») ; vide : le mot de la fiche ;
//     other : l'autre sens (« Une histoire (pour enfants, par exemple) ») ; vide : le mot de la fiche ;
//     alt   : le mot de l'autre langue pour cet autre sens (« story ») ;
//   checked : vrai quand l'enseignant l'a confirmé en enregistrant la fiche. L'IA propose, l'enseignant confirme.
// Sans langue ou sans mot qui ressemble, l'entrée n'est pas gardée.
const YES = /^(?:oui|yes|s[ií]|true|vrai|x|1)$/i;
const FRIEND_NAMES = new Map([['fr', 'français'], ['en', 'anglais'], ['es', 'espagnol']]);      // une table, pas un objet : « constructor » n'y trouve rien
export const FRIEND_MAX = 4;      // quatre langues au plus par fiche
// Le nom d'une langue écrite en toutes lettres doit sortir identique à chaque relecture (réglages, paquet, sauvegarde) : minuscules
// d'abord, coupe à trente caractères entiers, espaces retirées en dernier. Jamais une propriété héritée (« constructor »).
export const friendLang = v => {
  if (typeof v !== 'string') return '';
  const s = [...v.slice(0, 400).normalize('NFC').replace(/[^\p{L}\p{M} '’-]/gu, '').toLowerCase().normalize('NFC')].slice(0, 30).join('').trim();
  return Object.hasOwn(LANGS, plain(s)) ? LANGS[plain(s)] : s;
};
export const LANGS_PER_DECK = 8;      // langues distinctes demandées à l'étudiant pour un paquet : au-delà, les notes des langues suivantes ne lui sont pas montrées
// Langues des notes d'un paquet, dans l'ordre des fiches : seules comptent les notes complètes, dans une autre langue que celle du
// paquet. « kept » : les huit premières, demandées à l'étudiant ; « extra » : les suivantes, que le contrôle du paquet signale.
// Rien n'est retiré du paquet : l'enseignant garde ses notes et décide (un paquet forgé en portait des milliers).
export function deckLangs(deck, confirmedOnly = false) {      // confirmedOnly : ce que l'étudiant verra (notes confirmées par l'enseignant)
  const all = new Set();
  for (const c of deck.cards) for (const f of Array.isArray(c.falseFriend) ? c.falseFriend : []) if (friendReady(f) && f.lang !== deck.lang && (!confirmedOnly || f.checked === true)) all.add(f.lang);
  const list = [...all]; return { kept: list.slice(0, LANGS_PER_DECK), extra: list.slice(LANGS_PER_DECK) };
}
export function normFriend(v, keep = true) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const str = (...keys) => { for (const k of keys) if (Object.hasOwn(v, k) && typeof v[k] === 'string' && v[k].trim()) return v[k].trim(); return ''; };
  const fix = s => cut((s.includes('&') ? decode(s) : s).replace(/\s+/g, ' '), DECK_LIMITS.trap);
  const lang = friendLang(str('lang', 'langue', 'language', 'idioma')), word = fix(str('word', 'mot', 'palabra')), right = fix(str('right', 'juste', 'correct', 'correcto'));
  if (!lang || !word) return undefined;
  const yes = (...keys) => keys.some(k => Object.hasOwn(v, k) && (v[k] === true || (typeof v[k] === 'string' && YES.test(v[k].trim()))));
  const same = fix(str('same', 'commun', 'comun')), other = fix(str('other', 'autre', 'otro')), alt = fix(str('alt', 'autreMot', 'otherWord', 'otraPalabra'));
  const body = yes('partial', 'partiel', 'parcial') ? { partial: true, ...(same ? { same } : {}), ...(other ? { other } : {}), ...(alt ? { alt } : {}) } : right ? { right } : {};
  return { lang, word, ...body, ...(keep && v.checked === true ? { checked: true } : {}) };
}
// La liste d'une fiche : une entrée par langue (la première gagne), quatre au plus. L'ancienne forme, un seul objet, est lue.
export function normFriends(v, keep = true) {
  const seen = new Set(), out = [];
  for (const x of Array.isArray(v) ? v.slice(0, 12) : [v]) { const f = normFriend(x, keep); if (f && !seen.has(f.lang) && out.length < FRIEND_MAX) { seen.add(f.lang); out.push(f); } }
  return out.length ? out : undefined;
}
// Une entrée est complète quand elle a de quoi écrire sa ligne : le mot juste, ou l'autre mot pour deux sens à ne pas confondre.
export const friendReady = f => !!f && (f.partial ? !!f.alt : !!f.right);
// Nom d'un paquet : coupé à 120 caractères avant tout calcul (identifiant, niveau lu dans le nom).
const nameOf = v => String(v || '').slice(0, 120);
// Nettoie une fiche déjà enregistrée ou tout juste importée. Les positions du mot dans les exemples (marks) sont
// oubliées si un exemple change de longueur : elles seront retrouvées d'après le mot.
function tidyCard(c) {
  if (!Array.isArray(c.examples)) c.examples = [];      // stockage abîmé ou modifié à la main : jamais une chaîne à la place d'une liste
  if (c.translations !== undefined && (typeof c.translations !== 'object' || c.translations === null || Array.isArray(c.translations))) c.translations = {};
  for (const k of TEXTS) if (c[k] !== undefined && typeof c[k] !== 'string') delete c[k]; else if (c[k]) c[k] = cut(c[k], DECK_LIMITS[k] * 4);     // coupe large avant décodage
  // « Cette image montre les mots de l'expression » : vrai ou absent, rien d'autre. Un tableur l'écrit « oui », « yes », « sí », « x ».
  if (c.literal === true || (typeof c.literal === 'string' && /^(?:oui|yes|s[ií]|true|vrai|x|1)$/i.test(c.literal.trim()))) c.literal = true; else delete c.literal;
  if (c.either === true || (typeof c.either === 'string' && /^(?:oui|yes|s[ií]|true|vrai|x|1)$/i.test(c.either.trim()))) c.either = true; else delete c.either;      // le complément va aussi après la particule (verbe à particule anglais)
  // « Le pronom reste après le verbe » (penser à lui) : vrai quand l'enseignant l'a confirmé en enregistrant la fiche ; 'ask' quand
  // une IA ou un tableur le propose (sans effet tant que l'enseignant n'a pas confirmé) ; sinon rien.
  if (c.tonic === true) c.tonic = true; else if (c.tonic === 'ask' || (typeof c.tonic === 'string' && /^(?:oui|yes|s[ií]|true|vrai|x|1)$/i.test(c.tonic.trim()))) c.tonic = 'ask'; else delete c.tonic;
  const fix = v => (typeof v === 'string' && v.includes('&') ? decode(v) : v);
  for (const k of TEXTS) if (c[k]) c[k] = cut(fix(c[k]), DECK_LIMITS[k]);
  { const f = normFriends(c.falseFriend); if (f) c.falseFriend = f; else delete c.falseFriend; }      // faux amis : liste contrôlée, ou rien
  // Le genre est gardé sous une seule forme (m, f, mf). « Nom masculin » dans la catégorie le donne aussi.
  const pg = plain(c.pos || '').trim(), g = normGender(c.gender) || (/^(?:nom|noun|sustantivo|n\.?)\s*(?:m\.?|masc\w*)$/.test(pg) ? 'm' : /^(?:nom|noun|sustantivo|n\.?)\s*(?:f\.?|fem\w*)$/.test(pg) ? 'f' : '');
  if (g) c.gender = g; else delete c.gender;
  if (c.register) c.register = cut(normRegister(c.register), DECK_LIMITS.register);
  if (Array.isArray(c.examples)) {
    c.examples = c.examples.filter(e => typeof e === 'string');
    const before = c.examples.join('\n');
    c.examples = c.examples.slice(0, 24).map(e => fix(cut(e, 4000))).flatMap(e => (/(^|\s)[•▪◦‣]\s/.test(e) ? e.split(/(?:^|\s)[•▪◦‣]\s+/).map(x => x.trim()).filter(Boolean) : [e]));   // « • phrase • phrase » : une phrase par exemple
    const n = c.examples.length; c.examples = c.examples.slice(0, DECK_LIMITS.examples).map(e => cut(e, DECK_LIMITS.example));
    if (c.marks && (c.examples.join('\n') !== before || n !== c.examples.length)) delete c.marks;
  }
  if (Array.isArray(c.distractors)) c.distractors = c.distractors.filter(x => typeof x === 'string').slice(0, DECK_LIMITS.traps).map(x => cut(fix(x), DECK_LIMITS.trap)); else delete c.distractors;
  // Traductions plafonnées comme la définition : c'était le seul champ de texte sans limite (un paquet hostile s'en servait pour figer l'appli).
  if (c.translations) for (const k of Object.keys(c.translations).slice(0, 12)) c.translations[k] = cut(fix(cut(c.translations[k], DECK_LIMITS.definition * 4)), DECK_LIMITS.definition);
  if (c.translations && Object.keys(c.translations).length > 12) c.translations = Object.fromEntries(Object.entries(c.translations).slice(0, 12));
  if (c.translation) c.translation = cut(fix(cut(c.translation, DECK_LIMITS.definition * 4)), DECK_LIMITS.definition);
}

// Images et sons : seulement un contenu intégré au paquet (data:) ou un fichier rangé à côté de l'application.
// Jamais une adresse d'un autre site : elle révélerait à ce site chaque étudiant qui ouvre la fiche.
export function safeUrl(u) {
  u = String(u || '').trim();
  if (/^data:(image\/(png|jpeg|webp|gif|svg\+xml)|audio\/[\w.+-]+|video\/webm)[;,]/i.test(u)) {
    // Après la marque « base64 » (quelle que soit sa casse), rien d'autre que l'alphabet de base64. Sans cette marque (les
    // dessins de la démonstration, encodés pour une adresse) : ni guillemet, ni chevron, ni espace, ni saut de ligne.
    const mark = /^data:[^,]{0,120};\s*base64,/i.exec(u);
    if (mark ? !/^[A-Za-z0-9+/=]*$/.test(u.slice(mark[0].length)) : /["<>\s]/.test(u)) return '';
    return u.length <= 1500000 ? u : '';
  }
  return u.length <= 200 && /^(?:[\w -]+\/)*[\w -]+(?:\.[\w-]+)+$/.test(u) ? u : '';       // chemin relatif simple : ni « / » initial, ni « .. », ni « % »
}

// Sons : seulement des types audio connus, 600 Ko au plus, et un contenu qui commence comme un vrai fichier son. Les premiers
// octets sont lus : le nom et le type annoncés ne suffisent pas. Sinon, un fichier rangé à côté de l'application.
export const AUDIO_MAX = 600 * 1024;
const AUDIO_TYPE = /^data:(?:audio\/(?:mpeg|mp3|mp4|m4a|x-m4a|aac|x-aac|aacp|ogg|opus|wav|x-wav|wave|webm|flac|x-flac)|video\/webm)(?:;[\w=. +-]*)*;base64,/i;
export function soundOk(u) {
  if (typeof u !== 'string') return false;
  const m = AUDIO_TYPE.exec(u.slice(0, 120)); if (!m) return false;
  const body = u.length - m[0].length; if (body < 16 || body * 3 / 4 > AUDIO_MAX + 2) return false;
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(u.slice(m[0].length))) return false;      // rien d'autre que du base64 jusqu'au bout : pas de texte ajouté derrière le son
  let b; try { b = atob(u.slice(m[0].length, m[0].length + 32)); } catch { return false; }
  const at = (i, s) => b.startsWith(s, i), c = i => b.charCodeAt(i);
  return at(0, 'ID3') || (c(0) === 0xff && (c(1) & 0xe0) === 0xe0) || at(0, 'OggS') || (at(0, 'RIFF') && at(8, 'WAVE')) || at(0, 'fLaC') || at(4, 'ftyp') || (c(0) === 0x1a && c(1) === 0x45 && c(2) === 0xdf && c(3) === 0xa3);
}
export const safeAudio = u => { u = typeof u === 'string' ? u.trim() : ''; return /^data:/i.test(u) ? (soundOk(u) ? u : '') : safeUrl(u); };

// Champ « image » d'une fiche : une case de planche (« P1-3 ») ou une image sûre.
// Repère d'une case de planche d'images : « P2-5 ». Trois chiffres au plus de chaque côté, partout où il est lu.
const SHEET = /^P\d{1,3}-\d{1,3}$/i;
const imgRef = v => (typeof v === 'string' && v.length < 16 && SHEET.test(v.trim()) ? v.trim() : safeUrl(v));

// Niveau du paquet (A1 à C2) : il décide de la langue des consignes et du feedback.
export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
// Plan personnel (version 15b). L'enseignant peut conseiller un nombre de jours pour apprendre la liste (« days ») et
// dire que les mots ont déjà été vus en classe (« seen »). Les deux sont facultatifs. Pas de plan de moins de quatre
// jours : plus court, trop peu de mots sont rappelés un autre jour que celui de leur découverte (simulation du
// calendrier). « long » borne la durée d'un plan d'étudiant (pas lent, jours manqués reportés).
export const PLAN_DAYS = { min: 4, max: 60, long: 180 };
export const adviseDays = v => { const n = typeof v === 'number' || (typeof v === 'string' && /^\s*\d{1,3}\s*$/.test(v)) ? Math.round(+v) : 0; return n >= PLAN_DAYS.min && n <= PLAN_DAYS.max ? n : 0; };
export const levelIn = name => (String(name).toUpperCase().match(/(?<![A-Z0-9])([ABC][12])(?![0-9])/) || [])[1] || '';      // « Logement (A2) », « A1SQ2_Londres »
export const guessLevel = name => (String(name).toUpperCase().match(/(?<![A-Z0-9])([ABC][12])(?![A-Z0-9])/) || [])[1] || 'A2';

export const deckFromCSV = (text, name, lang = 'fr', level) => deckFromRows(parseCSV(text), name, lang, level);

// Paquet construit à partir d'un tableau : première ligne = noms des colonnes.
export function deckFromRows(rows, name, lang = 'fr', level) {
  if (rows.length < 2) throw new Error('empty');
  if (rows.length > DECK_LIMITS.cards * 5) throw new Error('too-many');
  const cols = rows[0].map(h => {
    const k0 = h.trim().slice(0, 80).toLowerCase(), num = k0.match(/^(faux[- ]amis?|false friends?|falsos? amigos?)\s*([1-4])(?=\s|:|$)/);
    const k = num ? k0.replace(num[0], num[1]) : k0;      // « Faux ami 2 : langue » : la même colonne, pour une seconde langue
    const tr = k.match(TR);
    if (tr) return 'tr:' + (LANGS[plain(tr[1])] || safeKey(plain(tr[1])) || '*');
    const hit = COLUMNS.find(([re]) => re.test(k));
    return hit ? (num && hit[1].startsWith('ff:') ? 'ff' + (num[2] - 1) + hit[1].slice(2) : hit[1]) : 'extra:' + h.trim();
  });
  if (!cols.includes('word')) throw new Error('no-word-column');
  const cards = []; let skipped = 0; const seen = new Set();
  for (const r of rows.slice(1)) {
    const c = { examples: [], extra: {}, translations: {} };
    cols.forEach((col, i) => {
      const v = (r[i] ?? '').trim();
      if (!v) return;
      if (col === 'example') c.examples.push(v);
      else if (col.startsWith('tr:')) c.translations[col.slice(3)] = v;
      else if (col === 'image' || col === 'image2' || col === 'audio') { const u = col === 'audio' ? safeAudio(v) : imgRef(v); if (u) c[col] = u; }
      else if (col === 'distractors') c.distractors = v.split('|').map(x => x.trim()).filter(Boolean);
      else if (/^ff[0-3]?:/.test(col)) { const i = col[2] === ':' ? 0 : +col[2]; ((c.falseFriend ??= [])[i] ??= {})[col.slice(col.indexOf(':') + 1)] = cut(v, 200); }
      else if (col.startsWith('extra:')) { if (Object.keys(c.extra).length < 20) c.extra[col.slice(6, 86)] = cut(v, 300); }   // colonnes non reconnues : bornées (20 par fiche, 300 caractères)
      else c[col] = v;
    });
    if (c.category) {                       // « Monde du travail · Registre familier »
      const [a, b] = c.category.split('·').map(s => s.trim());
      c.theme ??= a; if (b) c.register ??= b;
      delete c.category;
    }
    const anyTr = Object.values(c.translations)[0];
    if (!c.word || !(c.definition || anyTr)) { skipped++; continue; }
    c.id = hash(c.word + '|' + (c.definition || anyTr));
    if (seen.has(c.id)) { skipped++; continue; }
    seen.add(c.id);
    cards.push(c);
  }
  if (cards.length < 3) throw new Error('too-few');
  name = nameOf(name);
  return prepare({ id: 'd' + hash(norm(name)), name, lang, level: LEVELS.includes(level) ? level : '', cards, skipped, fields: [...new Set(cols)] });
}

// ---------- Paquets Anki (.apkg) ----------
// N'importe quel paquet Anki : chaque type de note est lu à part. Le rôle d'un champ se reconnaît d'abord à son nom
// (« Expression », « Front », « Picture », « Exemple »…), sinon à ce qu'il contient (une image, un son, un mot court,
// une phrase). Les notes « texte à trous » deviennent des fiches dont le mot est la partie cachée.
const ROLES = [
  ['word', /^(word|words|mot|mots|terme?|expressions?|vocab|vocabulary|vocabulaire|front|recto|anverso|vorderseite|question|pregunta|palabra|wort|parola|headword|lemma|lemme|entr[ée]e|entry|item|target|kanji|hanzi|simplified|hangul)$/],
  ['definition', /^(d[ée]finitions?|definici[oó]n|meaning|sens|signification|significado|explication|explanation|back|verso|reverso|r[üu]ckseite|answer|r[ée]ponse|respuesta|gloss|glose|description)$/],
  ['example', /^(examples?|exemples?|ejemplos?|sentences?|phrases?|frases?|contextes?|usage|beispiele?|satz)\s*\d*$/],
  ['image', /^(images?|pictures?|pics?|photos?|illustrations?|dessins?|imagen|img|visuel|bild|foto)$/],
  ['audio', /^(audio|sound|sons?|voix|voice|mp3|pronunciation audio|audio du mot)$/],
  ['ipa', /^(ipa|api|prononciation|pronunciation|phon[ée]tique|phonetics?|transcription|pinyin|reading|lecture)$/],
  ['category', /^(cat[ée]gor(y|ie|ies|ia|ía)|th[èe]mes?|temas?|topics?|sujet|rubrique|domaine|champ lexical|chapitre|chapter|le[cç]on|lesson|unit|unité)$/],
  ['pos', /^(pos|nature|part of speech|classe grammaticale|cat[ée]gorie grammaticale)$/],
  ['gender', /^(genre|gender|g[ée]nero)$/],
  ['register', /^(register|registre|registro)$/],
  ['situation', /^(situation|situaci[oó]n)$/],
  ['distractors', /^(distracteurs?|distractors?|distractores?|mots pi[eè]ges?|pi[eè]ges?)$/],
  ['extra', /^(extra|verso suppl[ée]mentaire|back extra|notes?|remarques?|hint|indice|comment(aire)?s?|tags?)$/],
];
const TR_NAMES = { fr: /^(fran[cç]ais|french|franc[eé]s|fr)$/, en: /^(anglais|english|ingl[eé]s|en)$/, es: /^(espagnol|spanish|espa[nñ]ol|es)$/ };
const BREAK = /<br\s*\/?>|<\/(div|p|li|tr|h\d)>|\r?\n/gi;
const FIELD_MAX = 2000;                       // un champ de vocabulaire n'approche jamais cette longueur
const CLOZE = /\{\{c(\d+)::((?:(?!\}\}|::)[\s\S])*)(?:::((?:(?!\}\})[\s\S])*))?\}\}/g;
const strip = html => decode(String(html).slice(0, FIELD_MAX).replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ').replace(/\[sound:[^\]\[]*\]/g, ' ').replace(BREAK, ' ').replace(/<[^<>]*>/g, '')).replace(/\s+/g, ' ').trim();
const imgOf = html => { const m = String(html).slice(0, FIELD_MAX * 2).match(/<img[^>]+src\s*=\s*["']?([^"'>\s]+)/i); return m ? decode(m[1]) : ''; };
const sndOf = html => { const m = String(html).slice(0, FIELD_MAX).match(/\[sound:([^\]\[]+)\]/); return m ? decode(m[1]) : ''; };
// Un champ d'exemples peut en réunir plusieurs : lignes, puces « • », éléments de liste.
const lines = html => String(html).slice(0, FIELD_MAX).replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ').split(/<br\s*\/?>|<\/(?:div|p|li|tr)>|\r?\n|\s[•▪◦‣·]\s|^\s*[•▪◦‣]\s*/gi)
  .map(x => strip(x || '').replace(/^[-–—•▪◦‣*]\s+|^\d+[.)]\s+/, '')).filter(Boolean);
const wordsIn = t => (t ? t.split(/\s+/).length : 0);

function ankiRoles(model, notes) {
  const flds = [...(model.flds || [])].sort((a, b) => a.ord - b.ord), n = Math.max(1, notes.length);
  const stat = flds.map((f, i) => {
    const raw = notes.map(x => x.f[i] || ''), txt = raw.map(strip), filled = txt.filter(Boolean);
    return { img: raw.filter(r => /<img/i.test(r)).length / n, snd: raw.filter(r => /\[sound:/.test(r)).length / n, text: filled.length / n,
      len: filled.reduce((a, t) => a + wordsIn(t), 0) / Math.max(1, filled.length), sent: filled.filter(t => /[.!?…。]["»”)]?$/.test(t)).length / Math.max(1, filled.length) };
  });
  const role = flds.map(f => {
    const k = plain(f.name.trim()).replace(/[_-]+/g, ' '), tr = k.match(TR) || null;
    const lang = Object.keys(TR_NAMES).find(l => TR_NAMES[l].test(k));
    if (lang) return 'tr:' + lang;
    if (tr) return 'tr:' + (LANGS[plain(tr[1])] || plain(tr[1]) || '*');
    const hit = ROLES.find(([, re]) => re.test(k) || re.test(f.name.trim().toLowerCase()));
    return hit ? hit[0] : '';
  });
  const free = i => !role[i], has = r => role.some(x => x === r || (r === 'tr' && x.startsWith('tr:')));
  // Champs sans nom reconnu : d'abord ceux qui ne contiennent qu'une image ou qu'un son.
  stat.forEach((s, i) => { if (free(i) && s.text < 0.2 && s.img >= 0.3 && !has('image')) role[i] = 'image'; else if (free(i) && s.text < 0.2 && s.snd >= 0.3 && !has('audio')) role[i] = 'audio'; });
  const texty = i => free(i) && stat[i].text >= 0.5;
  if (!has('word')) {                      // le champ de tri d'Anki est le plus souvent le mot ; sinon le premier champ de texte court
    const sortf = model.sortf ?? 0, pick = texty(sortf) ? sortf : stat.findIndex((s, i) => texty(i) && s.len <= 8);
    const any = pick >= 0 ? pick : stat.findIndex((s, i) => texty(i));
    if (any >= 0) role[any] = 'word';
  }
  if (!has('definition') && !has('tr')) {  // le premier autre champ de texte donne le sens
    const d = stat.findIndex((s, i) => texty(i));
    if (d >= 0) role[d] = 'definition';
  }
  stat.forEach((s, i) => { if (texty(i)) role[i] = s.len >= 4 && s.sent >= 0.5 ? 'example' : 'extra'; });
  return role;
}

// Note « texte à trous » : {{c1::mot::indice}} dans une phrase.
function clozeCard(text, extra) {
  text = String(text).slice(0, FIELD_MAX);
  const all = [...text.matchAll(CLOZE)];
  if (!all.length) return null;
  const first = all[0], word = strip(first[2]), open = t => t.replace(CLOZE, '$2');
  const marked = strip(open(String(text).replace(first[0], '\u0001' + first[2] + '\u0002'))).replace('\u0001', '[').replace('\u0002', ']');
  const holed = strip(open(String(text).replace(first[0], '\u0001'))).replace('\u0001', '…');
  return { word, example: marked, definition: strip(extra || '') || strip(first[3] || '') || `Le mot qui manque dans : « ${holed} »` };
}

export function deckFromAnki(db, name, lang = 'fr', level) {
  const col = db.table('col')[0] || [];
  let models = {}, decks = {};
  try { models = JSON.parse(col[9] || '{}'); decks = JSON.parse(col[10] || '{}'); } catch { /* base d'un autre format */ }
  const notes = db.table('notes').map(n => ({ id: String(n[0]), mid: String(n[2]), tags: String(n[5] || '').trim().split(/\s+/).filter(Boolean), f: String(n[6] ?? '').slice(0, 60000).split('\x1f').slice(0, 40).map(x => x.slice(0, FIELD_MAX)) }));
  if (notes.length > DECK_LIMITS.cards * 5) throw new Error('too-many');
  if (!notes.length || !Object.keys(models).length) throw new Error('anki-new');
  // Sous-paquets : le nom du sous-paquet d'une note sert de thème quand la note n'en a pas.
  const deckName = id => String(decks[id]?.name || '').split('::').pop().trim();
  const used = {}; try { for (const c of db.table('cards')) used[String(c[1])] ??= String(c[2]); } catch { /* table absente */ }
  const real = (Object.keys(used).length ? [...new Set(Object.values(used))] : Object.keys(decks)).filter(id => deckName(id) && deckName(id) !== 'Default' && deckName(id) !== 'Par défaut');
  const levelTag = t => LEVELS.includes(t.toUpperCase());
  const maxEx = 4, header = ['Word', 'Definition', 'Translation', 'Translation FR', 'Translation EN', 'Translation ES', ...Array.from({ length: maxEx }, (_, i) => 'Example ' + (i + 1)), 'Image', 'Audio', 'Category', 'IPA', 'POS', 'Genre', 'Register', 'Situation', 'Distracteurs'];
  const rows = [header]; let tagLevel = '';
  for (const mid of Object.keys(models)) {
    const mine = notes.filter(n => n.mid === mid); if (!mine.length) continue;
    const model = models[mid], flds = [...(model.flds || [])].sort((a, b) => a.ord - b.ord), isCloze = model.type === 1 || mine.some(n => /\{\{c\d+::/.test(n.f.join(' ')));
    const role = ankiRoles(model, mine), at = r => role.indexOf(r);
    for (const n of mine) {
      const get = r => (at(r) >= 0 ? strip(n.f[at(r)] || '') : ''), c = { ex: [] };
      tagLevel ||= n.tags.find(levelTag) || '';
      if (isCloze) {
        const ti = n.f.findIndex(x => /\{\{c\d+::/.test(x)), z = ti >= 0 ? clozeCard(n.f[ti], n.f.filter((_, i) => i !== ti && !/<img|\[sound:/.test(n.f[i])).map(strip).filter(Boolean).join(' — ')) : null;
        if (!z) continue;
        Object.assign(c, { word: z.word, definition: z.definition }); c.ex.push(z.example);
      } else {
        c.word = get('word'); c.definition = get('definition');
        role.forEach((r, i) => { if (r === 'example') c.ex.push(...lines(n.f[i] || '')); else if (r.startsWith('tr:')) c[r] = strip(n.f[i] || ''); });
      }
      c.image = (at('image') >= 0 && (imgOf(n.f[at('image')]) || (/\.(png|jpe?g|gif|webp|svg)$/i.test(get('image')) ? get('image') : ''))) || imgOf(n.f.join(' '));
      c.audio = (at('audio') >= 0 && sndOf(n.f[at('audio')])) || sndOf(n.f.join(' '));
      const tag = n.tags.find(t => !levelTag(t) && !/^(leech|marked)$/i.test(t));
      c.category = get('category') || (real.length > 1 ? deckName(used[n.id]) : '') || (tag ? tag.replace(/::/g, ' · ').replace(/_/g, ' ') : '');
      rows.push([c.word, c.definition, c['tr:*'] || '', c['tr:fr'] || '', c['tr:en'] || '', c['tr:es'] || '', ...Array.from({ length: maxEx }, (_, i) => c.ex[i] || ''), c.image, c.audio, c.category, get('ipa'), get('pos'), get('gender'), get('register'), get('situation'), get('distractors')]);
    }
  }
  const own = real.map(id => String(decks[id].name)).sort((a, b) => a.length - b.length)[0]?.split('::')[0];
  const first = models[Object.keys(models).find(mid => notes.some(n => n.mid === mid))];
  const deck = deckFromRows(rows, name || own || first?.name || 'Paquet Anki', lang, level || tagLevel.toUpperCase());
  deck.fields = [];
  return deck;
}

// Plusieurs paquets réunis en un seul : les fiches en double (même mot, même sens) ne sont gardées qu'une fois.
export function mergeDecks(decks, name) {
  const seen = new Set(), cards = [];
  for (const d of decks) for (const c of d.cards) { if (seen.has(c.id)) continue; seen.add(c.id); cards.push(c); }
  const nm = nameOf(name || decks.map(d => d.name).join(' + ')), first = decks[0];
  const level = decks.every(d => d.level === first.level && !d.levelGuessed) ? first.level : '';
  return prepare({ id: 'd' + hash(norm(nm)), name: nm, lang: first.lang, level, multi: decks.some(d => d.multi), grid: first.grid, cards, skipped: decks.reduce((a, d) => a + (d.skipped || 0), 0), fields: [] });
}

// Une IA laisse parfois l'article dans les crochets (« My [a cracked screen]… », « [The charger] is broken. ») ou le « to » d'un
// verbe anglais (« I need [to back up] my photos. ») : la réponse attendue le contiendrait, et l'étudiant qui écrit le mot seul
// aurait faux (essai du 12 décembre 2026). La marque est resserrée à la lecture, sans toucher à la phrase. Seulement pour une
// fiche dont le mot porte lui-même un article indéfini (un nom, par convention) ou « to » : « The Hague » ou « a piece of cake »
// (expression) gardent leurs crochets tels quels.
const MARK_ART = { en: /^(?:an?|the|my|your|his|her|our|their)\s+/i, fr: /^(?:une?|des|les?|la|du|de la|de l['’]|mon|ma|mes|ton|ta|tes|son|sa|ses)\s+|^[ld]['’]/i, es: /^(?:una?|unos|unas|el|la|los|las|mi|mis|tu|tus|su|sus)\s+/i };
const WORD_ART = { en: /^an?\s/i, fr: /^(?:une?|des|du|de la|de l['’])\s*/i, es: /^(?:una?|unos|unas)\s/i };
export function trimMarks(card, lang) {
  const l = String(lang || '').slice(0, 2), kind = kindOf(card), word = String(card.bare || card.word || '');
  if (!Array.isArray(card.marks) || !Object.hasOwn(MARK_ART, l)) return;
  const noun = (kind === 'nom' || kind === 'autre') && WORD_ART[l].test(word), verb = l === 'en' && (kind === 'autre' || kind.startsWith('verbe')) && /^to\s/i.test(word);
  // Un nom sans article (« water damage », que l'on ne compte pas) : l'article n'est retiré que si le reste est exactement le mot.
  const bareNoun = !noun && !verb && kind === 'nom', same = rest => norm(rest) === norm(word);
  if (!noun && !verb && !bareNoun) return;
  const lead = verb ? /^to\s+/i : MARK_ART[l];
  card.marks = card.marks.map((m, i) => {
    const ex = card.examples?.[i];
    if (!Array.isArray(m) || typeof ex !== 'string' || !Number.isInteger(m[0]) || !Number.isInteger(m[1]) || m[0] < 0 || m[1] > ex.length || m[1] <= m[0]) return m;
    const inside = ex.slice(m[0], m[1]), cut = lead.exec(inside);
    return cut && /\p{L}/u.test(inside.slice(cut[0].length)) && (!bareNoun || same(inside.slice(cut[0].length))) ? [m[0] + cut[0].length, ...m.slice(1)] : m;      // jamais une marque vide
  });
}

// Calcule ce qui se déduit des fiches : phrases à trous et fiches « voisines » (sens proche).
export const TRASH_MAX = 30;
export const OK_MAX = 1500;      // paires écartées et constats laissés tels quels, ensemble
export const PAIRS_MAX = 600;
const OK_KEY = /^(?:(?:tr|def|fam|trap):[A-Za-z0-9_-]{1,64}:[A-Za-z0-9_-]{1,64}|c:au[A-Za-z]{2,24}:[A-Za-z0-9_-]{1,64}|g:au[A-Za-z]{2,24})$/;
// Identifiants de fiches que désigne une entrée : les deux d'une paire, celui d'une fiche (« c:constat:fiche »), aucun (« g:constat »).
const okIds = k => (k.startsWith('g:') ? [] : k.startsWith('c:') ? [k.split(':')[2]] : k.split(':').slice(1));
export const okKey = (kind, a, b) => `${kind}:${a}:${b}`;
// Scènes (décision du 15 décembre 2026) : de courts textes où reviennent les mots du paquet, lus APRÈS la découverte de
// ces mots. Lire un texte après avoir appris ses mots fait mieux apprendre que lire seul (Pellicer-Sánchez, Conklin et
// Vilkaitė-Lozdienė, 2021) ; lire sans cette préparation apprend peu de mots par rencontre (Webb, Uchihara et Yanagisawa,
// 2023), et un texte n'est compris que si l'on en connaît presque tous les mots (Hu et Nation, 2000). Un mot du paquet
// est entouré de crochets : « Je prends [un café]. », ou « [cafés|un café] » quand le texte l'emploie sous une autre forme
// que celle de la fiche. Au toucher, il ouvre le sens de sa fiche (glose). Ce qui n'est pas une scène lisible est écarté.
const ARTICLE = /^(?:(?:le|la|les|un|une|des|du|de la|de l'|l'|the|an?|to|el|los|las|unos|unas|lo)\s+|l'|de l')/;
const sceneKey = w => noAcc(norm(String(w || '').replace(/[’`´]/g, "'"))).replace(ARTICLE, '').trim();
export const sceneId = text => 's' + hash(String(text));
// Fiches désignées par une marque : le mot de la fiche, chacune de ses formes (« un serveur / une serveuse »), avec ou sans article.
function sceneIndex(cards) {
  const by = new Map();
  for (const c of cards) for (const f of [c.word, ...String(c.word).split(/\s+\/\s+/).flatMap(slashAlts), ...String(c.word).split(/\s*\/\s*/)]) for (const k of [noAcc(norm(f)), sceneKey(f)]) if (k && !by.has(k)) by.set(k, c.id);
  return by;
}
// Découpe d'une scène en morceaux : texte simple, ou mot du paquet ({ word, id }). Une marque qui ne désigne aucune fiche
// reste du texte (le contrôle du paquet la signale), comme des crochets vides ou trop longs.
export function sceneParts(text, by) {
  const parts = [], re = /\[([^\[\]|]{1,80})(?:\|([^\[\]|]{1,80}))?\]/g; let at = 0, m, marks = 0;
  while ((m = re.exec(text))) {
    // « [=la note] » : mot DONNÉ (décision du 16 décembre 2026). Il ouvre sa fiche comme les autres, mais ne devient jamais un
    // trou : il sert d'indice pour un autre mot du paquet, par exemple un synonyme dans un dialogue où un personnage qui apprend
    // la langue demande « C'est comme [l'addition] ? ». Sans lui, deux mots de même sens dans une scène feraient deux trous à
    // deux réponses justes.
    const given = /^=/.test(m[1].trim()), raw = m[1].trim().replace(/^=\s*/, ''), shown = raw;
    const key = m[2] || raw, id = by.get(noAcc(norm(key))) || by.get(sceneKey(key));
    if (m.index > at) parts.push({ text: text.slice(at, m.index) });
    if (id && shown && marks < SCENE_LIMITS.marks) { parts.push({ text: shown, id, ...(given ? { given: true } : {}) }); marks++; } else parts.push({ text: shown, lost: !id ? key.trim() : undefined });
    at = re.lastIndex;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}
// Scènes reçues d'un fichier : du texte borné, et une image facultative par scène (« sceneImages », dans le même ordre, ou
// { text, image }). On garde l'ordre et l'on écarte les doublons. Une image n'est gardée que si elle est intégrée au paquet
// (data:image) ; à l'import, l'appli la redessine en pixels comme toute image (app.js, hardenImages).
const sceneImg = u => { const v = safeUrl(u); return /^data:image\//i.test(v) ? v : ''; };
export function scenePairs(v, imgs) {
  const out = [], seen = new Set(), im = Array.isArray(imgs) ? imgs : [];
  (Array.isArray(v) ? v : []).forEach((x, i) => {
    if (out.length >= SCENE_LIMITS.scenes) return;
    const t = typeof x === 'string' ? x : x && typeof x === 'object' && typeof x.text === 'string' ? x.text : '';
    const text = t.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, SCENE_LIMITS.text);
    if (text && !seen.has(text)) { seen.add(text); out.push({ text, image: sceneImg(x && typeof x === 'object' ? x.image : im[i]) }); }
  });
  return out;
}
export const normScenes = v => scenePairs(v).map(x => x.text);
// Nombre de mots d'une scène, marques comprises (« [un café] » compte deux mots).
export const sceneWordCount = parts => parts.map(p => p.text).join('').split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;

// Scènes du paquet, découpées : à refaire chaque fois que les scènes ou les fiches changent.
export function buildScenes(deck) {
  const pairs = scenePairs(deck.scenes, deck.sceneImages);
  deck.scenes = pairs.map(x => x.text);
  if (pairs.some(x => x.image)) deck.sceneImages = pairs.map(x => x.image); else delete deck.sceneImages;
  const by = sceneIndex(deck.cards);
  deck.sceneList = pairs.map(({ text, image }) => {
    const parts = sceneParts(text, by), ids = [...new Set(parts.filter(p => p.id).map(p => p.id))], words = sceneWordCount(parts);
    const gapIds = [...new Set(parts.filter(p => p.id && !p.given).map(p => p.id))];      // les mots donnés ne sont jamais des trous
    return { id: sceneId(text), text, image, parts, ids, gapIds, words, dense: Math.min(gapIds.length, SCENE_GAPS_MAX) * SCENE_GAP_WORDS > words, lost: parts.filter(p => p.lost).map(p => p.lost) };
  });
  return deck;
}

export function prepare(deck) {
  deck.name = nameOf(deck.name) || 'Paquet';
  // Niveau absent : on le lit dans le nom (« Logement (A2) ») ; sinon A2 par défaut, et l'import demande de le choisir.
  if (!LEVELS.includes(deck.level)) { deck.levelGuessed = !levelIn(deck.name); deck.level = guessLevel(deck.name); }
  // Ce qui sert d'attribut ou de clé ne vient jamais tel quel d'un fichier : code de langue et identifiants sont contrôlés.
  if (!/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/.test(deck.lang || '')) deck.lang = 'fr';
  if (!safeKey(deck.id)) deck.id = 'd' + hash(norm(String(deck.name || 'paquet')));
  deck.name = String(deck.name || 'Paquet').slice(0, 120);
  deck.cards = (Array.isArray(deck.cards) ? deck.cards : []).filter(c => c && typeof c === 'object' && typeof c.word === 'string' && c.word.trim());
  // Fiches supprimées par l'enseignant : gardées à part pour pouvoir être remises (les dernières seulement). Elles ne sont
  // dans aucune séance et ne partent jamais dans le fichier donné aux étudiants (deckToJSON).
  deck.trash = (Array.isArray(deck.trash) ? deck.trash : []).filter(c => c && typeof c === 'object' && typeof c.word === 'string' && c.word.trim()).slice(-TRASH_MAX)
    .map(({ echoes, ...c }) => ({ ...c, word: c.word.slice(0, 200) }));      // seul le mot s'affiche tant que la fiche est à part ; remise, elle repasse par tous les contrôles
  if (deck.cards.length > DECK_LIMITS.cards) { deck.skipped = (deck.skipped || 0) + deck.cards.length - DECK_LIMITS.cards; deck.cards = deck.cards.slice(0, DECK_LIMITS.cards); }
  if (deck.fields !== undefined) deck.fields = (Array.isArray(deck.fields) ? deck.fields : []).filter(f => typeof f === 'string').slice(0, 60).map(f => f.slice(0, 80));
  const ids = new Set();
  for (const c of deck.cards) {
    if (!cardKey(c.id) || c.id === 'new' || ids.has(c.id)) c.id = hash(c.word + '|' + (c.definition || '') + '|' + ids.size);
    ids.add(c.id);
    if (c.image && !imgRef(c.image)) delete c.image;
    if (c.image2 !== undefined && !imgRef(c.image2)) delete c.image2;      // image de la seconde forme : mêmes bornes que la première
    if (c.audio && !safeAudio(c.audio)) delete c.audio;
    if (c.translations && typeof c.translations === 'object') c.translations = Object.fromEntries(Object.entries(c.translations).filter(([k, v]) => safeKey(k) && typeof v === 'string'));
  }
  deck.cards.forEach(tidyCard);
  const FILLER = new Set('un une des les le la de du et ou qui que pour dans sur avec par est sont pas plus tres the an of to and or that which for in on with is are not very el los las una y o para en con es son muy quelqu quelque chose something someone alguien algo'.split(' '));
  const tokSet = s => new Set(noAcc(norm(s || '')).split(/[^\p{L}\p{N}]+/u).filter(Boolean));
  const info = deck.cards.map(c => ({
    heads: heads(c.word).map(noAcc).filter(h => !h.includes(' ') && h.length >= 4),
    def: tokSet(c.definition),
    // Mots pleins de la définition et traductions : deux fiches qui se définissent ou se traduisent presque de la même
    // façon (« embaucher » et « recruter ») ne peuvent pas être départagées par leur sens : l'enseignant en est averti.
    core: new Set([...tokSet(c.definition)].filter(w => (w.length > 2 || /\d/.test(w)) && !FILLER.has(w))),
    tr: new Set(Object.values(c.translations || (c.translation ? { '*': c.translation } : {})).map(x => noAcc(norm(String(x || '')))).filter(Boolean)),
  }));
  const alikeDef = (a, b) => { if (a.size < 2 || b.size < 2) return false; let n = 0; for (const w of a) if (b.has(w)) n++; return n / (a.size + b.size - n) >= 0.75; };   // « mot familier qui signifie travail » et « … entreprise » ne diffèrent que d'un mot, mais c'est le mot qui compte : seuil haut
  deck.twins = []; deck.pairs = [];
  // Traduction sans sa précision entre parenthèses : « une franchise (au Royaume-Uni) » et « une franchise (aux États-Unis) »
  // ont la même traduction de base. Ces deux fiches doivent porter la même famille (essai du 12 décembre 2026).
  const baseTr = c => new Set(Object.values(c.translations || {}).map(x => noAcc(norm(String(x || '').slice(0, 120).replace(/\s*\([^)]*\)/g, '')))).filter(Boolean));
  const bases = deck.cards.map(baseTr);
  deck.cards.forEach((c, i) => {
    c.translations ??= c.translation ? { '*': c.translation } : {};
    c.examples ??= [];
    // Mot marqué entre crochets dans un exemple : on retient sa place et on retire les crochets.
    if (c.examples.some(e => /\[[^\]]+\]/.test(e))) { const u = c.examples.map(unmark); c.examples = u.map(x => x[0]); c.marks = u.map(x => x[1]); }
    else if (c.marks && c.marks.length !== c.examples.length) delete c.marks;
    // « P1-3 » : le dessin de cette fiche est la case 3 de la planche 1, découpée à l'import des planches.
    if (typeof c.image === 'string' && SHEET.test(c.image.trim())) { c.sheet = c.image.trim().toUpperCase(); delete c.image; }
    if (c.sheet !== undefined && !(typeof c.sheet === 'string' && SHEET.test(c.sheet))) delete c.sheet;      // paquet déjà enregistré : même borne
    if (typeof c.image2 === 'string' && SHEET.test(c.image2.trim())) { c.sheet2 = c.image2.trim().toUpperCase(); delete c.image2; }
    if (c.sheet2 !== undefined && !(typeof c.sheet2 === 'string' && SHEET.test(c.sheet2))) delete c.sheet2;
    // « Au (siècle) » : la glose entre parenthèses aide l'enseignant, mais donnerait la réponse dans une question.
    c.bare = c.word.replace(/\s\([^)]*\)/g, '').trim() || c.word;
    trimMarks(c, deck.lang);
    const holds = takesHolder(kindOf(c));      // « to put up with someone » : le mot d'attente n'est ni cherché ni exigé
    c.key = noAcc(holds ? unheld(norm(c.bare)) : norm(c.bare));
    c.clozes = clozes(c, holds ? { lang: String(deck.lang || '').slice(0, 2) } : false);      // la langue : un verbe à particule anglais peut être séparé dans sa phrase (match.js, apart)
    const nb = new Set();
    deck.cards.forEach((d, j) => {
      if (i === j) return;
      const fam = c.family && d.family && norm(c.family) === norm(d.family);
      // Sans champ « famille » : deux fiches du même thème, de registres différents, dont l'une est
      // définie à l'aide de l'autre (« boulot : mot familier pour un emploi ») sont jugées proches.
      const mention = info[j].heads.some(h => info[i].def.has(h)) || info[i].heads.some(h => info[j].def.has(h));
      const variant = mention && c.theme === d.theme && c.register && d.register && c.register !== d.register;
      // Signalées dans le contrôle du paquet, sans effet sur le calendrier : la séance écarte elle-même, question par
      // question, les sens qui s'affichent presque à l'identique (voir sameSense dans session.js).
      // Listes bornées : au-delà, le paquet est à refaire, pas à détailler. Les paires de même traduction de base ne font pas
      // grandir `twins` : elles ont leur propre borne, sans quoi un paquet de 2 000 fiches en produirait deux millions.
      if (i < j && deck.twins.length < 200 && deck.pairs.length < PAIRS_MAX) {
        const sameTr = [...info[i].tr].some(x => info[j].tr.has(x)), sameDef = alikeDef(info[i].core, info[j].core);
        if (sameDef || sameTr) deck.twins.push([c.word, d.word]);
        if (sameTr) deck.pairs.push({ kind: 'tr', a: c.id, b: d.id });
        if (sameDef) deck.pairs.push({ kind: 'def', a: c.id, b: d.id });
        if (!sameTr && !fam && [...bases[i]].some(x => bases[j].has(x))) deck.pairs.push({ kind: 'fam', a: c.id, b: d.id });
      }
      if (fam || variant) nb.add(d.id);
    });
    c.neighbours = [...nb];
  });
  // Deux variantes d'un même mot sont voisines entre elles : « job », « boulot » et « taf » sont chacun définis à l'aide
  // de « emploi », donc aucun des trois ne peut servir de mot piège aux deux autres (« Ce ___ étudiant lui permet de
  // payer son loyer » les accepterait tous). Un seul niveau : pas de chaîne qui avalerait tout un thème.
  // Coût borné : un paquet entier rangé sous la même « famille » (des centaines de voisines) ne doit pas figer l'appli ;
  // ces fiches sont de toute façon déjà voisines deux à deux.
  const cardOf = new Map(deck.cards.map(c => [c.id, c])), direct = new Map(deck.cards.map(c => [c.id, [...c.neighbours]]));
  for (const hub of deck.cards) {
    const group = direct.get(hub.id); if (group.length < 2 || group.length > 30) continue;
    for (const a of group) { const A = cardOf.get(a), have = new Set(A.neighbours); for (const b of group) if (a !== b && !have.has(b)) { A.neighbours.push(b); have.add(b); } }
  }
  // Fuites entre fiches : pour chaque fiche, les AUTRES fiches du paquet dont le mot se lit dans ce qu'elle montre (chaque
  // phrase d'exemple, hors du mot de la fiche lui-même ; la définition ; la situation). La séance s'en sert pour ne pas
  // montrer le mot d'une fiche juste avant de le demander (session.js) ; le contrôle du paquet, pour conseiller l'enseignant.
  // Une fiche de même écriture (« en » et « en ») n'est pas une fuite. Champ calculé, jamais enregistré.
  // Les mots grammaticaux ne sont pas cherchés : ils sont dans toutes les phrases. Pour un verbe ou une expression, dont le
  // premier mot se conjugue (« avoir soif », « J'ai très soif. »), la suite du groupe suffit à le reconnaître.
  const GRAMMAR = new Set(['préposition', 'déterminant', 'pronom', 'conjonction', 'auxiliaire', 'modal', 'nombre']);
  const tailed = new Set([...KIND_GROUPS[1][1], 'verbe prépositionnel', 'expression', 'formule', 'proverbe']);
  const find = mentionFinder(deck.cards.filter(c => !GRAMMAR.has(kindOf(c))).map(c => ({ id: c.id, word: c.bare, holds: takesHolder(kindOf(c)), tail: tailed.has(kindOf(c)) })), deck.lang);
  const keyOf = new Map(deck.cards.map(c => [c.id, c.key]));
  for (const c of deck.cards) {
    const others = ids => ids.filter(id => id !== c.id && keyOf.get(id) !== c.key);
    c.echoes = {
      ex: c.examples.map(e => { const s = String(e).replace(/[’`´]/g, "'"), own = c.clozes.find(x => x.text === s); return others(find(s, own ? own.spans : [])); }),
      def: others(find(c.definition || '', [], true)), sit: others(find(c.situation || '')),
      ff: (Array.isArray(c.falseFriend) ? c.falseFriend : []).map(f => others(find(f.right || '', [], true))),      // le mot juste de chaque entrée, s'il est aussi une fiche du paquet
    };
  }
  const seen = new Map();
  for (const c of deck.cards) seen.set(c.key, (seen.get(c.key) || 0) + 1);
  deck.homographs = new Set([...seen].filter(([, n]) => n > 1).map(([k]) => k));   // deux fiches « En »
  deck.helpLangs = [...new Set(deck.cards.flatMap(c => Object.keys(c.translations)))];
  if (typeof deck.grid !== 'string' || !/^(?:[1-9]|1\d|20)x(?:[1-9]|1\d|20)$/.test(deck.grid)) deck.grid = '3x3';        // cases d'une planche d'images : colonnes x rangées
  deck.days = adviseDays(deck.days) || undefined;      // jours conseillés : un entier de 4 à 60, sinon rien
  // Paquet multiniveau (24 décembre 2026) : le thème prime, ses mots vont de A1 à C2. « level » reste le niveau visé pour l'étudiant
  // (réglages, définitions, scènes) ; il n'est plus affiché comme le niveau du paquet.
  deck.multi = deck.multi === true ? true : undefined;
  deck.seen = deck.seen === true ? true : undefined;   // mots déjà vus en classe : vrai, ou rien
  // Conseil des gros paquets replié par l'enseignant (« J'ai compris ») : l'empreinte du paquet à ce moment-là, ou rien.
  // « C'est voulu » : les conseils que l'enseignant a écartés, paire par paire (« tr:idA:idB »). Liste bornée ; une entrée
  // qui ne désigne plus deux fiches du paquet est oubliée.
  { const ids = new Set(deck.cards.map(c => c.id));
    const ok = (Array.isArray(deck.ok) ? deck.ok : []).filter(k => typeof k === 'string' && OK_KEY.test(k) && okIds(k).every(id => ids.has(id)));
    deck.ok = ok.length ? [...new Set(ok)].slice(0, OK_MAX) : undefined; }
  deck.loadSeen = typeof deck.loadSeen === 'string' && /^\d{1,5}\/\d{1,2}\/[01]$/.test(deck.loadSeen) ? deck.loadSeen : undefined;
  // Doutes déjà vérifiés par l'enseignant (« Vu ») : un simple compteur pour « x sur y vérifiés », entier borné par le nombre
  // maximal de fiches. Il reste chez l'enseignant : ni lu dans un fichier reçu, ni écrit dans le fichier donné aux étudiants.
  deck.doubtsSeen = Number.isInteger(deck.doubtsSeen) && deck.doubtsSeen > 0 && deck.doubtsSeen <= DECK_LIMITS.cards ? deck.doubtsSeen : undefined;
  // Table sans prototype : un identifiant forgé (« __proto__ », « constructor ») n'y trouve jamais rien.
  deck.byId = Object.assign(Object.create(null), Object.fromEntries(deck.cards.map(c => [c.id, c])));
  return buildScenes(deck);
}

// Contrôle d'un paquet : ce qu'une machine peut vérifier. La justesse et le naturel des phrases restent à relire.
// Renvoie une liste de constats { key, cards } (fiches concernées), du plus gênant au moins gênant.
// Phrases « de manuel » en anglais. Deux repérages, de fiabilité différente.
// 1. bookish : sujet en « a / an » + présent simple + un ancrage dans une scène précise (lieu défini, possessif, « this »).
//    « A rabbit eats carrots in the garden. » est signalée ; la définition « A nurse helps sick people. » ne l'est pas.
// 2. sceneLike : sujet précis (« the », « my ») + verbe d'action au présent simple, sans repère d'habitude.
//    « The dog plays with my friends. » : action en cours (présent continu) ou habitude sans repère ? À relire.
const bare1 = ex => String(ex).replace(/[\[\]]/g, '').replace(/[’`´]/g, "'").trim();
const ANCHOR = /\b(?:this|that|these|those|my|your|his|her|our|their|here|now|today|tonight)\b|\b(?:in|on|at|under|behind|near|next to|with|into|by|from)\s+(?:the|us|me|him|them)\b/i;
const A_SUBJECT = /^an?\s+[a-z-]+\s+(?!is\b|was\b|has\b|does\b)[a-z]+[^s\W]s\b(.*)$/i;
export const bookish = ex => { const m = A_SUBJECT.exec(bare1(ex)); return !!m && ANCHOR.test(m[1]); };
const ACTIONS = new Set('play eat run sleep read cook drink walk swim jump sit stand watch write drive ride dance sing cry laugh bark fly wash clean carry pull push roll look wait climb draw paint talk listen cut open close throw catch kick hide dig'.split(' '));
const HABIT = /\b(?:always|usually|often|sometimes|never|rarely|every|each|once|twice|when|whenever|if)\b|\bon \w+days\b|\bat (?:night|weekends?)\b|\bin the (?:morning|afternoon|evening)\b|\ba (?:day|week|month|year)\b/i;
const THE_SUBJECT = /^(?:the|my|our|his|her|their|your)\s+[a-z-]+\s+([a-z]+s)\b/i;
const stem = v => v.toLowerCase().replace(/ies$/, 'y').replace(/(ch|sh|x|ss|o)es$/, '$1').replace(/s$/, '');
export const sceneLike = ex => { const p = bare1(ex), m = THE_SUBJECT.exec(p); return !!m && ACTIONS.has(stem(m[1])) && !HABIT.test(p); };
// Chaque constat porte son rangement (décision du 12 décembre 2026) : « fix », à corriger ; « check », à vérifier (ce que
// seul l'enseignant peut trancher : doutes de l'IA, faux amis proposés) ; « tip », un conseil. Un constat fait de paires
// (deux fiches trop proches, un mot piège qui reprend une autre fiche) donne aussi `pairs` : l'enseignant peut écarter une
// paire (« C'est voulu »), elle reste alors dans `pairs` avec ok: true et sort de `cards` et de `lines`.
const CHECK = new Set(['auDoubt', 'auFriend', 'auTonic']);
// Mots grammaticaux et verbes « légers » d'un groupe de mots, jamais pris pour le mot à cacher dans sa définition.
const LIGHT = new Set(('with from into onto upon over under about after before than that this what have been being does done make made take took give gave someone somebody something '
  + 'avoir etre faire dans pour avec sans sous chez quelqu quelque chose cela cette leur leurs '
  + 'tener estar hacer para como sobre desde hasta entre alguien algo esta este').split(' '));
export function audit(deck) {
  const lim = LIMITS[deck.level] || {}, wc = t => (t || '').trim().split(/\s+/).filter(Boolean).length, out = [];
  const add = (key, cards, warn = true, lines, pairs) => { if (cards.length || pairs?.length) out.push({ key, cards, warn, lines, group: CHECK.has(key) ? 'check' : warn ? 'fix' : 'tip', ...(pairs ? { pairs } : {}) }); };
  const okSet = new Set(deck.ok || []), by = id => deck.byId?.[id];
  const paired = (key, kind, list) => {
    const pairs = list.filter(p => by(p.a) && by(p.b)).map(p => ({ a: p.a, b: p.b, note: p.note, key: okKey(kind, p.a, p.b), ok: okSet.has(okKey(kind, p.a, p.b)) })), open = pairs.filter(p => !p.ok), ids = new Set(open.flatMap(p => [p.a, p.b]));
    add(key, deck.cards.filter(c => ids.has(c.id)), false, open.map(p => `${by(p.a).bare} / ${by(p.b).bare}${p.note ? ` (${p.note})` : ''}`), pairs);
  };
  // Une image pour chaque mot aux niveaux A1 et A2 seulement. Au-delà, seuls les mots qui nomment un objet ou un comportement
  // observable en reçoivent une (décision du 12 décembre 2026) : une fiche sans image n'y est plus un conseil.
  add('auNoImage', lim.image ? deck.cards.filter(c => !c.image && !c.sheet) : [], true);
  add('auLongDef', deck.cards.filter(c => c.definition && lim.def && wc(c.definition) > lim.def));
  add('auNoExample', deck.cards.filter(c => !c.examples.length));
  add('auNoCloze', deck.cards.filter(c => c.examples.length && !c.clozes.length));
  // « Modal » dans un paquet de français ou d'espagnol, « verbe pronominal » dans un paquet d'anglais : à reclasser.
  add('auKindLang', deck.cards.filter(c => !kindAllowed(kindOf(c), deck.lang)));
  // Pour un verbe ou un mot suivi de sa préposition (« penser à quelqu'un », « se souvenir de quelque chose », « fier de quelque chose »),
  // le mot cherché est le mot lui-même, jamais la préposition qui le suit : « à » ou « de » sont dans presque toutes les définitions.
  // Un groupe de plusieurs mots (« in the wake of », « avoir soif ») : seuls ses mots pleins comptent. Avant le 19 décembre 2026,
  // le dernier mot servait seul, et « of » ou « avoir » dans une définition faisaient un faux signalement.
  const heads = c => { const w = c.key.split(' ').map(x => x.replace(/^[sdlmtnj]'/, '')).filter(x => x.length >= 4 && !LIGHT.has(x)); return c.key.includes(' ') ? w : [c.key.split(' ').pop()]; };
  add('auDefHasWord', deck.cards.filter(c => c.definition && c.key.length >= 4 && (h => h.length && (d => h.some(x => d.includes(x)))(noAcc(norm(c.definition)).split(/[^\p{L}\p{N}]+/u)))(heads(c))));
  // « A rabbit eats carrots in the garden. » : sujet en a/an suivi d'un présent simple. Naturel pour une définition
  // (« A nurse helps sick people. »), pas pour une scène : ces phrases sont à relire par l'enseignant.
  if (deck.lang === 'en') {
    add('auBookish', deck.cards.filter(c => c.examples.some(bookish)), true, deck.cards.flatMap(c => c.examples.filter(bookish)));
    add('auScene', deck.cards.filter(c => c.examples.some(sceneLike)), false, deck.cards.flatMap(c => c.examples.filter(sceneLike)));
  }
  // Deux fiches que l'étudiant ne peut pas départager par leur sens. Coupé en deux le 12 décembre 2026 : des définitions trop
  // proches se réécrivent ; une même traduction est normale pour deux synonymes, et se précise entre parenthèses.
  { const P = deck.pairs || [];
    paired('auTwinDef', 'def', P.filter(p => p.kind === 'def'));
    paired('auTwinTr', 'tr', P.filter(p => p.kind === 'tr'));
    paired('auNoFamily', 'fam', P.filter(p => p.kind === 'fam')); }
  // Un mot piège qui reprend le mot d'une autre fiche dans un groupe plus long (« an accidental deductible » quand « a deductible »
  // est dans le paquet). Le mot d'une autre fiche tel quel (« payer » parmi les choix de « commander ») est un leurre normal, de
  // même catégorie, qui ne va pas dans la phrase : il n'est plus signalé (décision du 19 décembre 2026).
  // l'étudiant voit ce mot juste avant qu'on le lui demande, ou hésite entre deux réponses justes.
  // Paquet de 600 fiches au plus : au-delà, le contrôle ne construit rien (un paquet hostile ne doit pas coûter de temps).
  { const hits = [];
    if (deck.cards.length <= 600) {
      const art = MARK_ART[String(deck.lang || '').slice(0, 2)] || /^$/, core = c => noAcc(norm(c.bare.replace(art, '').replace(/^to\s+/i, ''))).slice(0, 80), esc = v => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const keys = deck.cards.map(c => ({ id: c.id, core: core(c) })).filter(k => k.core.length >= 4).map(k => ({ ...k, re: new RegExp(`(?:^|[^\\p{L}\\p{N}])${esc(k.core)}(?:$|[^\\p{L}\\p{N}])`, 'u') }));
      for (const c of deck.cards) for (const trap of c.distractors || []) { const t = noAcc(norm(String(trap).slice(0, 120))), tc = noAcc(norm(String(trap).replace(art, '').replace(/^to\s+/i, ''))).slice(0, 80); for (const k of keys) if (k.id !== c.id && hits.length < 200 && tc !== k.core && t.includes(k.core) && k.re.test(t)) hits.push({ a: c.id, b: k.id, note: trap }); }
    }
    paired('auTrapEcho', 'trap', hits.filter((h, i) => hits.findIndex(x => x.a === h.a && x.b === h.b) === i)); }
  // Doutes que l'IA (ou l'enseignant) a notés sur une fiche : à lire avant de donner le paquet aux étudiants.
  add('auDoubt', deck.cards.filter(c => c.doubt), true, deck.cards.filter(c => c.doubt).map(c => `${c.word} : ${c.doubt}`));
  // Faux amis et mots à ne pas confondre proposés par une IA ou venus d'un tableur : à confirmer par l'enseignant, fiche par
  // fiche (une erreur ici apprendrait une chose fausse). Enregistrer la fiche confirme. Une entrée incomplète est signalée aussi.
  const open = c => (c.falseFriend || []).filter(f => !f.checked || !friendReady(f)), toCheck = deck.cards.filter(c => open(c).length);
  { const more = deckLangs(deck).extra;      // plus de huit langues : les suivantes ne sont pas montrées aux étudiants
    add('auLangsMax', more.length ? deck.cards.filter(c => (c.falseFriend || []).some(f => more.includes(f.lang))) : [], true, [more.slice(0, 12).map(l => FRIEND_NAMES.get(l) || l).join(', ') + (more.length > 12 ? '…' : '')]); }
  add('auFriend', toCheck, true, toCheck.flatMap(c => open(c).map(f => `${c.bare} : ${f.word}${f.partial ? (f.alt ? ' / ' + f.alt : '') : f.right ? ' → ' + f.right : ''} (${FRIEND_NAMES.get(f.lang) || f.lang})`)));
  // Pronom après « à » (« a ») : proposé par une IA ou un tableur, à confirmer ; coché pour un verbe qui prend « lui, leur » : à décocher.
  { const lg = String(deck.lang || '').slice(0, 2), fits = c => takesHolder(kindOf(c)) && tonicAsk(c.word, lg);
    add('auTonicNo', deck.cards.filter(c => c.tonic && fits(c) && dativeHead(c.word, lg)), true);
    add('auTonic', deck.cards.filter(c => c.tonic === 'ask' && fits(c) && !dativeHead(c.word, lg)), true); }
  add('auFewExamples', deck.cards.filter(c => c.examples.length === 1), false);      // une seule phrase : rien à faire varier
  // Fuites entre fiches : seul le cas que la séance ne peut pas éviter d'elle-même est signalé, avec son action. Une phrase
  // qui contient un autre mot du paquet n'est pas un défaut tant que la fiche en a une autre à montrer. Une définition qui
  // en contient un n'est pas signalée : dans une liste par thème c'est le cas d'une fiche sur trois (« un job : mot familier
  // pour un emploi »), l'enseignant n'y peut souvent rien, et la séance pose alors les deux questions dans le bon ordre.
  const named = ids => [...new Set(ids)].map(id => deck.byId?.[id]?.bare).filter(Boolean).join(', '), E = c => c.echoes || { ex: [] };
  const allEcho = deck.cards.filter(c => c.examples.length && E(c).ex.length === c.examples.length && E(c).ex.every(x => x.length));
  add('auEchoAll', allEcho, false, allEcho.map(c => `${c.bare} (${named(E(c).ex.flat())})`));
  // Une phrase toute faite se demande à partir de sa situation : sans elle, l'étudiant n'a que la définition.
  const isLine = c => !!c.pos && kindOf(c) === 'formule';
  add('auLineNoSit', deck.cards.filter(c => isLine(c) && !c.situation), false);
  add('auNoSituation', deck.cards.filter(c => !c.situation && !isLine(c)), false);
  // Expressions et proverbes s'écrivent toujours en entier : au-delà d'une fiche sur cinq (et de quatre fiches), le paquet
  // demande beaucoup d'écriture. Décision du 5 décembre 2026 : l'enseignant est prévenu, avec ce qu'il peut faire.
  { const longs = deck.cards.filter(c => !!c.pos && longUnit(kindOf(c))); add('auManyLong', longs.length > 4 && longs.length * 5 > deck.cards.length ? longs : [], false); }
  // Une fiche toujours écrite (expression, mot + préposition) n'a pas besoin de mots pièges : pas de conseil sans action possible.
  add('auNoTraps', deck.cards.filter(c => !(c.distractors || []).length && !(c.pos && (!choosable(kindOf(c)) || kindOf(c) === 'formule'))), false);      // phrase toute faite : ses choix viennent des autres phrases du paquet
  // Scènes (15 décembre 2026). Une marque qui ne désigne aucune fiche est à corriger : le mot reste du texte simple, sans
  // glose. Des mots absents de toute scène ne sont qu'un conseil : l'étudiant les apprend quand même, sans les lire en contexte.
  { const L = deck.sceneList || [], lost = L.flatMap(sc => sc.lost);
    if (lost.length) out.push({ key: 'auSceneLost', cards: [], warn: true, lines: [...new Set(lost)], group: 'fix', args: [lost.length] });
    // Scène trop dense pour devenir une scène à trous : elle reste à lire, mais ses trous ne seront jamais proposés.
    const dense = L.map((sc, i) => [sc, i]).filter(([sc]) => sc.gapIds.length && sc.dense);
    if (dense.length) out.push({ key: 'auSceneDense', cards: [], warn: true, lines: dense.map(([sc, i]) => [i + 1, sc.words, Math.min(sc.gapIds.length, SCENE_GAPS_MAX) * SCENE_GAP_WORDS]), group: 'fix', args: [dense.length] });
    const inSome = new Set(L.flatMap(sc => sc.ids));
    if (L.length) add('auNoScene', deck.cards.filter(c => !inSome.has(c.id)), false);
    else if (deck.cards.length >= 8) out.push({ key: 'auNoScenes', cards: [], warn: false, group: 'tip', args: [] }); }
  return keepAsIs(deck, out);
}
// « Je laisse tel quel » (décision du 19 décembre 2026, remplace « C'est voulu ») : l'enseignant écarte un constat fiche par
// fiche (« c:constat:fiche »), ou un constat sans fiche en entier (« g:constat »). Ce qu'il a écarté sort des constats et des
// nombres, et se retrouve dans `kept` (avec de quoi le remettre). Les paires gardent leur propre rangement (« tr:a:b »), les
// doutes de l'IA leur bouton « Vu », le conseil des gros paquets son « J'ai compris ».
export const keepKey = (fkey, id) => (id ? `c:${fkey}:${id}` : `g:${fkey}`);
export function keepAsIs(deck, list) {
  const ok = new Set(deck.ok || []), kept = list.kept || [], res = [];
  for (const f of list) {
    if (f.ack || f.pairs || f.key === 'auDoubt') { res.push(f); continue; }
    if (!f.cards.length) { if (ok.has(keepKey(f.key))) kept.push({ key: f.key, group: f.group, okKey: keepKey(f.key), args: f.args }); else res.push(f); continue; }
    const mine = f.cards.filter(c => ok.has(keepKey(f.key, c.id)));
    if (!mine.length) { res.push(f); continue; }
    for (const c of mine) kept.push({ key: f.key, group: f.group, card: c, okKey: keepKey(f.key, c.id) });
    const open = f.cards.filter(c => !mine.includes(c));
    if (open.length) res.push({ ...f, cards: open });
  }
  res.kept = kept;
  return res;
}

// Les trois nombres du contrôle du paquet, tels que l'enseignant les lit : fiches à corriger, fiches à vérifier, conseils.
// Un conseil fait de paires compte une fois par paire non écartée ; un autre conseil compte une fois.
export function auditCounts(deck, items = audit(deck)) {
  const cardsOf = g => new Set(items.filter(a => a.group === g).flatMap(a => a.cards.map(c => c.id))).size;
  return { fix: cardsOf('fix') + items.filter(a => a.group === 'fix' && !a.cards.length && a.lines?.length).length, check: cardsOf('check'), tip: items.filter(a => a.group === 'tip').reduce((n, a) => n + (a.pairs ? a.pairs.filter(p => !p.ok).length : a.cards.length || a.key === 'auNoScenes' ? 1 : 0), 0) };
}

// Forme enregistrable d'un paquet (sans les champs calculés).
export const loadSig = deck => `${deck.cards.length}/${deck.days || 0}/${deck.seen === true ? 1 : 0}`;   // ce dont dépend le conseil des gros paquets
export function serialize(deck) {
  return {
    id: deck.id, name: deck.name, lang: deck.lang, level: deck.level, multi: deck.multi, grid: deck.grid, days: deck.days, seen: deck.seen, loadSeen: deck.loadSeen, doubtsSeen: deck.doubtsSeen, ok: deck.ok, fields: deck.fields, demo: deck.demo,
    cards: deck.cards.map(({ clozes, neighbours, bare, key, echoes, ...c }) => c),   // helpLangs, byId et twins sont recalculés
    trash: deck.trash?.length ? deck.trash.map(({ clozes, neighbours, bare, key, echoes, ...c }) => c) : undefined,
    scenes: deck.scenes?.length ? [...deck.scenes] : undefined,
    sceneImages: deck.scenes?.length && deck.sceneImages?.some(Boolean) ? deck.scenes.map((_, i) => deck.sceneImages[i] || '') : undefined,
  };
}

// Paquet complet (avec images et sons intégrés) : format d'échange .json de Pachynapse.
export function deckToJSON(deck) {
  // Le doute noté sur une fiche est une note de travail de l'enseignant : il reste dans son navigateur, pas dans le fichier donné aux étudiants.
  // Il en va de même des colonnes que Pachynapse n'a pas reconnues dans un tableur (« Notes perso », « Commentaires ») :
  // elles ne s'affichent nulle part, et leur contenu peut être personnel. Ni ces colonnes (extra) ni la liste des
  // noms de colonnes du tableur (fields, que rien ne relit : elle dirait encore « Notes perso » ou « Doute ») ne
  // partent dans le fichier (décision du 26 novembre 2026).
  const { fields, trash, loadSeen, doubtsSeen, ...out } = serialize(deck);      // les fiches supprimées, le conseil replié et le compteur des doutes vus restent chez l'enseignant
  // « draw » (ce que le dessin doit montrer) ne sert qu'à écrire la Demande 2 : il reste lui aussi chez l'enseignant.
  return JSON.stringify({ pachynapse: 1, ...out, cards: out.cards.map(({ doubt, extra, draw, ...c }) => c) }, null, 1);
}
// Une IA entoure souvent le paquet d'un bloc de code ou d'une phrase : on ne garde que l'objet JSON.
export const looksJSON = text => /^\s*(```\w*\s*)?\{/.test(text);
// Si l'IA a répondu en plusieurs fois, plusieurs blocs peuvent être collés à la suite : leurs fiches sont réunies.
function jsonBlocks(text) {
  const out = []; let depth = 0, start = -1, str = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (str) { if (ch === '\\') i++; else if (ch === '"') str = false; continue; }
    if (ch === '"' && depth) str = true;
    else if (ch === '{') { if (!depth++) start = i; }
    else if (ch === '}' && depth && !--depth) out.push(text.slice(start, i + 1));
  }
  return out;
}
// confirmed : garder la confirmation de l'enseignant (« checked ») écrite dans le fichier. Vrai pour un paquet reçu par un
// étudiant, pour un paquet du site et pour une sauvegarde ; faux dans l'espace enseignant, où un fichier venu d'une IA ne
// peut pas se confirmer lui-même.
// min : nombre minimal de fiches. Trois pour un paquet ; une pour la suite d'un paquet (« continue »), collée à part.
// Quand une IA donne la suite d'un paquet, elle répète parfois la dernière fiche du bloc précédent : d'un bloc à l'autre, une
// fiche de même mot n'est gardée qu'une fois. Dans un même bloc, deux fiches de même mot (« en » et « en ») sont voulues.
const wordId = c => (c && typeof c.word === 'string' ? noAcc(norm(c.word)) : '');
export function deckFromJSON(text, name, level, confirmed = false, min = 3) {
  let d = null; const seen = new Set();
  for (const block of jsonBlocks(String(text))) {
    let x; try { x = JSON.parse(block); } catch { continue; }
    if (!x || !Array.isArray(x.cards)) continue;
    const fresh = x.cards.filter(c => !seen.has(wordId(c)));
    for (const c of x.cards) seen.add(wordId(c));
    if (d) { d.cards.push(...fresh); if (Array.isArray(x.scenes)) { const pad = (s, im) => (Array.isArray(s) ? s : []).map((_, i) => (Array.isArray(im) ? im[i] : '') || ''); d.sceneImages = [...pad(d.scenes, d.sceneImages), ...pad(x.scenes, x.sceneImages)]; d.scenes = [...(Array.isArray(d.scenes) ? d.scenes : []), ...x.scenes]; } } else d = x;
  }
  if (!d) throw new Error('bad-json');
  if (!d || !Array.isArray(d.cards)) throw new Error('empty');
  if (d.cards.length > DECK_LIMITS.cards * 5) throw new Error('too-many');     // au-delà, on ne tente même pas la lecture
  const str = v => (typeof v === 'string' ? v : '');
  const cards = d.cards.filter(c => c && str(c.word)).map(c => ({
    id: cardKey(c.id) || hash(c.word + '|' + (str(c.definition) || Object.values(c.translations || {}).find(str) || '')), word: str(c.word), definition: str(c.definition) || undefined,
    translations: Object.fromEntries(Object.entries(c.translations && typeof c.translations === 'object' ? c.translations : {}).filter(([k, v]) => safeKey(k) && str(v))),
    examples: (Array.isArray(c.examples) ? c.examples : []).filter(str), theme: str(c.theme) || undefined, register: str(c.register) || undefined,
    family: str(c.family) || undefined, ipa: str(c.ipa) || undefined, image: imgRef(c.image) || undefined, image2: imgRef(c.image2) || undefined, audio: safeAudio(c.audio) || undefined, extra: {},
    sheet: SHEET.test(str(c.sheet)) ? c.sheet : undefined, sheet2: SHEET.test(str(c.sheet2)) ? c.sheet2 : undefined, pos: str(c.pos) || undefined, literal: c.literal === true || undefined, either: c.either === true || undefined, tonic: c.tonic === true ? (confirmed ? true : 'ask') : c.tonic === 'ask' ? 'ask' : undefined, falseFriend: normFriends(c.falseFriend ?? c.falseFriends ?? c.fauxAmi ?? c.fauxAmis, confirmed), gender: str(c.gender) || str(c.genre) || undefined, doubt: str(c.doubt) || str(c.doute) || undefined, draw: str(c.draw) || str(c.dessin) || undefined,
    marks: Array.isArray(c.marks) ? c.marks.map(m => (Array.isArray(m) && (m.length === 2 || m.length === 4) ? m.map(x => +x) : null)) : undefined, situation: str(c.situation) || undefined, distractors: (Array.isArray(c.distractors) ? c.distractors : []).filter(str),
  })).filter(c => c.definition || Object.keys(c.translations).length);
  if (cards.length < Math.max(1, min)) throw new Error('too-few');
  const nm = nameOf(name || str(d.name) || 'Paquet');
  return prepare({ id: 'd' + hash(norm(nm)), name: nm, lang: str(d.lang) || 'fr', level: LEVELS.includes(level) ? level : str(d.level).toUpperCase(), multi: d.multi === true, grid: str(d.grid), days: d.days ?? d.jours, seen: d.seen === true || d.vus === true, ok: d.ok, cards, skipped: d.cards.length - cards.length, fields: d.fields || [], scenes: d.scenes ?? d.scènes, sceneImages: d.sceneImages });
}
// La suite d'un paquet, collée après coup : ses fiches s'ajoutent à la fin, dans l'ordre, sans doublon (même mot). Le paquet
// garde son nom, sa langue, son niveau et tout ce que l'enseignant y a déjà réglé. Renvoie le paquet et le nombre de fiches ajoutées.
export function appendCards(deck, text) {
  const more = deckFromJSON(text, deck.name, deck.level, false, 1), have = new Set(deck.cards.map(wordId)), ids = new Set(deck.cards.map(c => c.id));
  const fresh = more.cards.filter(c => !have.has(wordId(c))).map(({ clozes, neighbours, bare, key, echoes, ...c }) => (ids.has(c.id) ? { ...c, id: undefined } : c));
  if (!fresh.length && !more.scenes.length) return { deck, added: 0 };
  const { cards, ...rest } = serialize(deck);
  const pad = (s, im) => (s || []).map((_, i) => (im || [])[i] || '');
  return { deck: prepare({ ...rest, cards: [...cards, ...fresh], scenes: [...(rest.scenes || []), ...more.scenes], sceneImages: [...pad(rest.scenes, rest.sceneImages), ...pad(more.scenes, more.sceneImages)] }), added: fresh.length };
}

// Paquet de démonstration, écrit pour Pachynapse.
export const DEMO_CSV = `Word;Definition;Example 1;Example 2;Category;Family;Situation;Distracteurs;Nature;Genre
Un café;Boisson chaude et noire, préparée avec des grains torréfiés.;Je prends un café le matin.;Elle boit son café sans sucre.;Au café · Registre courant;;Le matin, tu as besoin de te réveiller avant le cours.;lait|chocolat;nom;m
Un thé;Boisson chaude préparée avec des feuilles infusées dans l'eau.;Il commande un thé au citron.;Nous buvons du thé l'après-midi.;Au café · Registre courant;;Ton ami n'aime pas le café. Que fait-il ?;sirop|gâteau;nom;m
Commander;Demander un plat ou une boisson au serveur.;Je voudrais commander un sandwich.;Ils commandent deux jus d'orange.;Au café · Registre courant;;Le serveur arrive à ta table et attend.;manger|préparer;verbe;
L'addition;Papier avec le prix à payer au café.;L'addition, s'il vous plaît !;Le serveur apporte l'addition.;Au café · Registre courant;addition;Tu as fini de manger et tu veux payer.;;nom;f
La note;Autre mot pour l'addition, au restaurant ou à l'hôtel.;Je demande la note avant de partir.;La note est de douze euros.;Au café · Registre courant;addition;Tu quittes l'hôtel et tu veux savoir combien tu dois.;carte|clé;nom;f
Un serveur / une serveuse;Personne qui apporte les plats et les boissons aux clients.;La serveuse arrive avec les boissons.;Le serveur est très aimable.;Au café · Registre courant;;Vous attendez vos boissons. Qui arrive ?;cliente|voisine;nom;mf
Un pourboire;Petite somme d'argent laissée en plus pour remercier du service.;Nous laissons un pourboire sur la table.;Elle donne un pourboire de deux euros.;Au café · Registre courant;;Le service était très bien et vous voulez dire merci.;billet|message;nom;m
Payer;Donner de l'argent pour un produit ou un service.;Je peux payer par carte ?;Vous pouvez payer à la caisse.;Au café · Registre courant;;Tu n'as pas d'argent liquide sur toi.;commander|réserver;verbe;
Avoir soif;Avoir envie ou besoin de boire.;J'ai soif, je voudrais de l'eau.;Les enfants ont soif après le match.;Au café · Registre courant;;Il fait très chaud et tu n'as rien bu depuis ce matin.;froid|sommeil;verbe;
Avoir faim;Avoir envie ou besoin de manger.;Tu as faim ? Il y a des croissants.;Nous avons faim à midi.;Au café · Registre courant;;Ton amie n'a rien mangé ce matin. Tu lui proposes quelque chose.;froid|peur;verbe;
Cher / chère;Qui coûte beaucoup d'argent.;Ce restaurant est trop cher.;La limonade est chère ici.;Au café · Registre courant;;Tu regardes les prix sur la carte et tu préfères partir.;loin|petit;adjectif;
Boire;Avaler un liquide.;J'ai soif : je voudrais boire quelque chose.;Qu'est-ce que vous voulez boire ?;Au café · Registre courant;;Tu as très soif et le serveur te demande ce que tu veux.;manger|payer;verbe;
Réserver;Demander à l'avance une table dans un restaurant.;Je voudrais réserver une table pour samedi soir.;Nous réservons toujours avant de venir.;Au café · Registre courant;;Le restaurant est souvent plein le samedi. Tu téléphones avant d'y aller.;commander|payer;verbe;
Avoir chaud;Sentir que la température est trop élevée.;J'ai trop chaud au soleil, on s'installe à l'ombre ?;Ils ont chaud en terrasse l'été.;Au café · Registre courant;;Le soleil tape sur ta table et tu veux changer de place.;froid|faim;verbe;
Une terrasse;Partie d'un café dehors, avec des tables.;Nous nous installons en terrasse.;La terrasse est pleine en été.;Au café · Registre courant;;Il fait beau et vous voulez boire un verre dehors.;cuisine|ville;nom;f
`;

// Illustrations du paquet de démonstration, dessinées pour Pachynapse.
const svg = body => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 140">${body}</svg>`);
export const DEMO_IMAGES = {
  'Un café': svg('<rect width="200" height="140" rx="16" fill="#fdebd8"/><ellipse cx="96" cy="112" rx="62" ry="10" fill="#e9c9a6"/><path d="M52 52h88v26a36 36 0 0 1-36 36H88a36 36 0 0 1-36-36z" fill="#fff"/><path d="M140 60h10a14 14 0 0 1 0 28h-12" fill="none" stroke="#fff" stroke-width="9"/><ellipse cx="96" cy="53" rx="44" ry="9" fill="#6b4226"/><path d="M80 36c-6-8 6-10 0-20M100 36c-6-8 6-10 0-20M120 36c-6-8 6-10 0-20" fill="none" stroke="#c9a27e" stroke-width="4" stroke-linecap="round"/>'),
  'Un thé': svg('<rect width="200" height="140" rx="16" fill="#e6f4e4"/><ellipse cx="96" cy="114" rx="62" ry="9" fill="#bfdcb9"/><path d="M50 54h92l-10 46a14 14 0 0 1-14 11H74a14 14 0 0 1-14-11z" fill="#fff"/><path d="M140 62h10a13 13 0 0 1 0 26h-12" fill="none" stroke="#fff" stroke-width="8"/><ellipse cx="96" cy="55" rx="46" ry="8" fill="#c98a3b"/><path d="M112 56V30" stroke="#8a8a8a" stroke-width="2"/><rect x="104" y="14" width="18" height="18" rx="3" fill="#7fb77e"/>'),
  "L'addition": svg('<rect width="200" height="140" rx="16" fill="#e8ecfb"/><path d="M62 14h76v112l-9.5-8-9.5 8-9.5-8-9.5 8-9.5-8-9.5 8-9.5-8-9.5 8z" fill="#fff"/><path d="M76 36h48M76 52h30M76 68h38" stroke="#b7bfe0" stroke-width="5" stroke-linecap="round"/><path d="M118 52h6M118 68h6" stroke="#b7bfe0" stroke-width="5" stroke-linecap="round"/><path d="M76 92h48" stroke="#2b2a33" stroke-width="6" stroke-linecap="round"/><circle cx="150" cy="104" r="22" fill="#ff7a59"/><path d="M158 94a12 12 0 1 0 0 20M140 100h14M140 108h14" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>'),
  'Un pourboire': svg('<rect width="200" height="140" rx="16" fill="#fff3d6"/><ellipse cx="100" cy="100" rx="76" ry="22" fill="#fff"/><ellipse cx="100" cy="97" rx="56" ry="14" fill="#f3ead2"/><g fill="#f2b632" stroke="#c98f12" stroke-width="3"><ellipse cx="82" cy="92" rx="18" ry="8"/><ellipse cx="82" cy="84" rx="18" ry="8"/><ellipse cx="118" cy="94" rx="18" ry="8"/><ellipse cx="104" cy="74" rx="18" ry="8"/></g>'),
  'Une terrasse': svg('<rect width="200" height="140" rx="16" fill="#dff1fb"/><rect y="104" width="200" height="36" fill="#cfe3c0"/><path d="M100 22l62 34H38z" fill="#ff7a59"/><path d="M100 22l22 34H78z" fill="#ffd0c2"/><path d="M100 52v62" stroke="#7a6a58" stroke-width="5"/><rect x="74" y="88" width="52" height="7" rx="3" fill="#7a6a58"/><path d="M52 112V84h16v28M148 112V84h-16v28" fill="none" stroke="#7a6a58" stroke-width="5" stroke-linejoin="round"/>'),
  'Commander': svg('<rect width="200" height="140" rx="16" fill="#eaf3fb"/><rect x="58" y="20" width="70" height="100" rx="8" fill="#fff"/><rect x="58" y="20" width="70" height="16" rx="8" fill="#b7cbe6"/><path d="M72 54h42M72 70h42M72 86h28" stroke="#b7bfe0" stroke-width="5" stroke-linecap="round"/><path d="M150 44l-34 50-4 14 12-8 34-50z" fill="#f2b632"/><path d="M150 44l8 6" stroke="#c98f12" stroke-width="5" stroke-linecap="round"/><path d="M112 108l4-14 8 6z" fill="#5a5360"/>'),
  'La note': svg('<rect width="200" height="140" rx="16" fill="#f1ecfb"/><path d="M44 16h72v108l-9-8-9 8-9-8-9 8-9-8-9 8-9-8-9 8z" fill="#fff"/><path d="M58 38h44M58 54h30M58 70h36" stroke="#b7bfe0" stroke-width="5" stroke-linecap="round"/><path d="M96 54h6M96 70h6" stroke="#b7bfe0" stroke-width="5" stroke-linecap="round"/><path d="M58 92h44" stroke="#2b2a33" stroke-width="5" stroke-linecap="round"/><circle cx="146" cy="56" r="16" fill="none" stroke="#c98f12" stroke-width="8"/><path d="M146 72v44M146 96h14M146 110h10" stroke="#c98f12" stroke-width="8" stroke-linecap="round"/>'),
  'Un serveur / une serveuse': svg('<rect width="200" height="140" rx="16" fill="#fdebd8"/><circle cx="84" cy="40" r="18" fill="#e8c3a0"/><path d="M68 34a16 16 0 0 1 32 0c-8-8-22-8-32 0z" fill="#5a4a3c"/><path d="M52 124V86a22 22 0 0 1 22-22h20a22 22 0 0 1 22 22v38z" fill="#3d3a4a"/><path d="M70 78h28v46H70z" fill="#fff"/><path d="M112 78l36-10" stroke="#3d3a4a" stroke-width="12" stroke-linecap="round"/><ellipse cx="152" cy="60" rx="30" ry="6" fill="#b9bcc6"/><path d="M140 34h10l-2 22h-6z" fill="#8fd0f0"/><path d="M158 40h12v10a6 6 0 0 1-12 0z" fill="#fff"/><path d="M164 34c-3 3 3 4 0 7" fill="none" stroke="#b9bcc6" stroke-width="2"/>'),
  'Payer': svg('<rect width="200" height="140" rx="16" fill="#e3f5ec"/><rect x="30" y="24" width="60" height="96" rx="10" fill="#3d3a4a"/><rect x="38" y="34" width="44" height="26" rx="4" fill="#bfe9d2"/><g fill="#8d8a9a"><circle cx="46" cy="74" r="4"/><circle cx="60" cy="74" r="4"/><circle cx="74" cy="74" r="4"/><circle cx="46" cy="88" r="4"/><circle cx="60" cy="88" r="4"/><circle cx="74" cy="88" r="4"/></g><rect x="52" y="100" width="16" height="8" rx="3" fill="#1f8a5b"/><g transform="rotate(-14 140 70)"><rect x="100" y="44" width="78" height="50" rx="8" fill="#6c63b5"/><rect x="100" y="56" width="78" height="10" fill="#3f3880"/><rect x="110" y="74" width="20" height="12" rx="3" fill="#f2b632"/></g><path d="M92 46c8-4 8-14 0-18M98 52c14-8 14-26 0-34" fill="none" stroke="#1f8a5b" stroke-width="4" stroke-linecap="round"/>'),
  'Avoir soif': svg('<rect width="200" height="140" rx="16" fill="#fff3d6"/><circle cx="72" cy="72" r="40" fill="#f6d08a"/><circle cx="58" cy="62" r="5" fill="#2b2a33"/><circle cx="86" cy="62" r="5" fill="#2b2a33"/><ellipse cx="72" cy="88" rx="11" ry="9" fill="#7a3b2e"/><path d="M66 90h12v12a6 6 0 0 1-12 0z" fill="#f08a8a"/><path d="M108 40c5 8 8 12 8 16a8 8 0 0 1-16 0c0-4 3-8 8-16z" fill="#8fd0f0"/><circle cx="136" cy="48" r="5" fill="#fff"/><circle cx="150" cy="36" r="8" fill="#fff"/><rect x="146" y="14" width="42" height="40" rx="12" fill="#fff"/><path d="M158 22h18l-3 26h-12z" fill="#dff1fb"/><path d="M160 34h14l-2 14h-10z" fill="#8fd0f0"/>'),
  'Avoir faim': svg('<rect width="200" height="140" rx="16" fill="#fbe9e4"/><ellipse cx="100" cy="76" rx="52" ry="46" fill="#fff"/><ellipse cx="100" cy="76" rx="34" ry="30" fill="#f6efe6"/><path d="M30 28v28a8 8 0 0 0 8 8v52" fill="none" stroke="#8d8a9a" stroke-width="6" stroke-linecap="round"/><path d="M38 28v30M46 28v28a8 8 0 0 1-8 8" fill="none" stroke="#8d8a9a" stroke-width="6" stroke-linecap="round"/><path d="M166 116V28c-12 8-14 30-8 48h8" fill="#8d8a9a" stroke="#8d8a9a" stroke-width="6" stroke-linejoin="round"/><path d="M84 70q6-8 12 0M104 70q6-8 12 0" fill="none" stroke="#c9b9a6" stroke-width="4" stroke-linecap="round"/><path d="M88 90q12-10 24 0" fill="none" stroke="#c9b9a6" stroke-width="4" stroke-linecap="round"/>'),
  'Cher / chère': svg('<rect width="200" height="140" rx="16" fill="#fde8ef"/><path d="M36 60l48-40h76a10 10 0 0 1 10 10v80a10 10 0 0 1-10 10H84L36 80a12 12 0 0 1 0-20z" fill="#fff" stroke="#e5a4bb" stroke-width="4"/><circle cx="60" cy="70" r="8" fill="#fde8ef" stroke="#e5a4bb" stroke-width="4"/><g fill="none" stroke="#b3261e" stroke-width="6" stroke-linecap="round"><path d="M112 50a16 20 0 1 0 0 40M92 64h16M92 76h16"/><path d="M150 50a16 20 0 1 0 0 40M130 64h16M130 76h16"/></g><path d="M96 104h60" stroke="#e5a4bb" stroke-width="5" stroke-linecap="round"/>'),
  'Boire': svg('<rect width="200" height="140" rx="16" fill="#dff1fb"/><ellipse cx="100" cy="120" rx="50" ry="8" fill="#bfdcee"/><path d="M68 34h64l-8 82a8 8 0 0 1-8 7H84a8 8 0 0 1-8-7z" fill="#fff"/><path d="M72 62h56l-5 52a6 6 0 0 1-6 5H83a6 6 0 0 1-6-5z" fill="#8fd0f0"/><path d="M110 104L128 14h18" fill="none" stroke="#ff7a59" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><circle cx="90" cy="84" r="5" fill="#dff1fb"/><circle cx="100" cy="100" r="4" fill="#dff1fb"/>'),
  'Réserver': svg('<rect width="200" height="140" rx="16" fill="#e6f4e4"/><ellipse cx="100" cy="92" rx="76" ry="16" fill="#fff"/><path d="M24 92v6a76 16 0 0 0 152 0v-6" fill="#e9e3da"/><path d="M96 108h8v24h-8z" fill="#b9a78f"/><path d="M76 86l24-40 24 40z" fill="#fff" stroke="#1f8a5b" stroke-width="4" stroke-linejoin="round"/><path d="M90 72l8 8 14-16" fill="none" stroke="#1f8a5b" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><rect x="140" y="20" width="40" height="38" rx="6" fill="#fff" stroke="#8d8a9a" stroke-width="3"/><rect x="140" y="20" width="40" height="11" rx="5" fill="#ff7a59"/><circle cx="160" cy="44" r="6" fill="#ff7a59"/>'),
  'Avoir chaud': svg('<rect width="200" height="140" rx="16" fill="#fff0d9"/><circle cx="62" cy="58" r="26" fill="#f2b632"/><g stroke="#f2b632" stroke-width="7" stroke-linecap="round"><path d="M62 14v10M62 92v10M18 58h10M96 58h10M31 27l7 7M86 82l7 7M31 89l7-7M86 34l7-7"/></g><rect x="132" y="16" width="22" height="84" rx="11" fill="#fff" stroke="#8d8a9a" stroke-width="4"/><circle cx="143" cy="108" r="18" fill="#fff" stroke="#8d8a9a" stroke-width="4"/><circle cx="143" cy="108" r="11" fill="#e0483a"/><rect x="138" y="32" width="10" height="72" rx="5" fill="#e0483a"/><path d="M160 34h10M160 50h10M160 66h10" stroke="#8d8a9a" stroke-width="4" stroke-linecap="round"/><path d="M104 96c4 7 6 10 6 13a6 6 0 0 1-12 0c0-3 2-6 6-13z" fill="#8fd0f0"/>'),
};

// Image par forme : la seconde image d'un nom de personne à deux formes. Même fond, même tenue, mêmes couleurs, même plateau que
// le serveur ; seules la coiffure et la carrure changent (un carré ouvert sous le menton : un bloc fermé se lisait comme une capuche).
export const DEMO_IMAGES2 = {
  'Un serveur / une serveuse': svg('<rect width="200" height="140" rx="16" fill="#fdebd8"/><path d="M64 40a20 20 0 0 1 40 0v17a5 5 0 0 1-10 0V40H74v17a5 5 0 0 1-10 0z" fill="#5a4a3c"/><circle cx="84" cy="40" r="18" fill="#e8c3a0"/><path d="M66 40a18 18 0 0 1 36 0q-4-9-14-11q-12 3-22 11z" fill="#5a4a3c"/><path d="M56 124V88a22 22 0 0 1 22-22h12a22 22 0 0 1 22 22v36z" fill="#3d3a4a"/><path d="M71 80h26v44H71z" fill="#fff"/><path d="M108 80l40-12" stroke="#3d3a4a" stroke-width="12" stroke-linecap="round"/><ellipse cx="152" cy="60" rx="30" ry="6" fill="#b9bcc6"/><path d="M140 34h10l-2 22h-6z" fill="#8fd0f0"/><path d="M158 40h12v10a6 6 0 0 1-12 0z" fill="#fff"/><path d="M164 34c-3 3 3 4 0 7" fill="none" stroke="#b9bcc6" stroke-width="2"/>'),
};
export const DEMO_DAYS = 6;      // jours conseillés de la démonstration (décision du 27 novembre 2026)
// Trois scènes de la démonstration (réécrites le 16 décembre 2026) : une centaine de mots chacune, cinq mots du paquet au plus,
// soit un trou pour 20 mots au moins ; le contexte de chaque mot permet de le deviner. « La note » n'y est pas : synonyme de
// « l'addition », son trou aurait deux réponses justes.
export const DEMO_SCENES = [
  'C’est samedi, il est midi et il fait beau. Léa et Tom marchent dans la ville depuis une heure. Le soleil est fort. Tom enlève sa veste : il [a chaud|avoir chaud]. Devant un petit restaurant, il y a des tables dehors, au soleil et à l’ombre. Léa demande : « On s’assoit en [terrasse] ? » Tom est d’accord et il choisit une table à l’ombre. Il n’a rien bu depuis ce matin : il [a soif|avoir soif]. Il veut [boire] quelque chose de froid. Léa, elle, n’aime pas les boissons froides, même en plein été. Elle regarde la carte et elle choisit [un thé] à la menthe.',
  'Un jeune homme arrive avec un carnet et un stylo. C’est le [serveur]. Il sourit et demande : « Vous avez choisi ? » Tom [commande|commander] une limonade bien froide, et Léa son thé à la menthe. Le jeune homme écrit tout dans son carnet, puis il repart vers la cuisine. Puis Léa regarde les gâteaux près de la caisse. Elle n’a rien mangé ce matin : elle [a faim|avoir faim]. Elle prend une tarte aux pommes. Tom lit les prix sur la carte : la tarte coûte neuf euros ! « C’est [cher] ! », dit-il. Léa rit. Après sa tarte, elle prend encore [un café] noir, sans sucre, pour bien se réveiller.',
  'Une heure plus tard, leur amie Ana arrive. Elle est mexicaine et elle apprend le français. Tom lève la main et il appelle le serveur\u00a0: «\u00a0[=La note|la note], s’il vous plaît\u00a0!\u00a0» Ana ne comprend pas\u00a0: «\u00a0La note\u00a0? Je ne connais pas ce mot. C’est comme [l’addition|l’addition]\u00a0?\u00a0» Léa sourit\u00a0: «\u00a0Oui, c’est pareil.\u00a0» Il y a vingt-deux euros en tout. Tom sort sa carte bancaire et demande\u00a0: «\u00a0Je peux [payer] par carte\u00a0?\u00a0» Le serveur dit oui. Ana laisse deux euros sur la table pour lui, en plus du prix\u00a0: c’est [un pourboire]. Avant de partir, Léa appelle le restaurant et elle [réserve|réserver] une table pour samedi prochain.',
];
// Une image par scène (décision du 16 décembre 2026) : la scène entière, en largeur, dans le style des dessins du paquet. Aucun mot écrit.
const svgW = body => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180">${body}</svg>`);
export const DEMO_SCENE_IMAGES = [
  svgW('<rect width="320" height="180" rx="16" fill="#dff1fb"/><circle cx="40" cy="34" r="16" fill="#ffd98a"/><rect y="140" width="320" height="40" fill="#efe3d0"/><rect x="196" y="40" width="110" height="100" rx="8" fill="#fdebd8"/><rect x="214" y="62" width="34" height="40" rx="6" fill="#cfe7f5"/><rect x="258" y="62" width="34" height="78" rx="6" fill="#b08d6a"/><path d="M150 46l46 22H104z" fill="#f4b6a0"/><path d="M150 46l14 22H136z" fill="#fde0d4"/><path d="M150 66v74" stroke="#a08a72" stroke-width="4"/><ellipse cx="150" cy="140" rx="70" ry="6" fill="#e3d3bb"/><path d="M106 120h24" stroke="#c9a27a" stroke-width="5" stroke-linecap="round"/><path d="M108 120v22M128 120v22" stroke="#c9a27a" stroke-width="4"/><path d="M106 120v-26" stroke="#c9a27a" stroke-width="5" stroke-linecap="round"/><path d="M101 96h12v22h-12z" fill="#7fae8a" rx="3"/><path d="M109.65 93.9V92a14.35 14.35 0 0 1 28.7 0v1.9h-6V90.1h-16.7v3.8z" fill="#2f2a2a"/><path d="M109.75 135.7V120.5a13.299999999999999 13.299999999999999 0 0 1 13.299999999999999-13.299999999999999h1.9a13.299999999999999 13.299999999999999 0 0 1 13.299999999999999 13.299999999999999v15.2z" fill="#9cc9a6"/><circle cx="124" cy="92" r="12.35" fill="#a9714b"/><path d="M111.65 91a12.35 12.35 0 0 1 24.7 0q-6-7-14-7q-8 1-10.7 7z" fill="#2f2a2a"/><circle cx="127.8" cy="93" r="1.71" fill="#3d3a4a"/><circle cx="132.55" cy="97.7" r="2.8499999999999996" fill="#f4a9a0"/><path d="M172 120h24" stroke="#c9a27a" stroke-width="5" stroke-linecap="round"/><path d="M174 120v22M194 120v22" stroke="#c9a27a" stroke-width="4"/><path d="M172 120v-26" stroke="#c9a27a" stroke-width="5" stroke-linecap="round"/><rect x="120.0" y="112" width="60" height="7" rx="3" fill="#b08d6a"/><path d="M150 118v26" stroke="#b08d6a" stroke-width="5"/><ellipse cx="150" cy="145" rx="16" ry="3" fill="#b08d6a"/><path d="M159 105h14v6a7 7 0 0 1-14 0z" fill="#fff"/><path d="M173 107h3a3 3 0 0 1 0 6h-3" fill="none" stroke="#fff" stroke-width="2"/><path d="M169.65 105.3V92a14.35 14.35 0 0 1 28.7 0v13.299999999999999h-6V90.1h-16.7v15.2z" fill="#7a4b2a"/><path d="M169.75 135.7V120.5a13.299999999999999 13.299999999999999 0 0 1 13.299999999999999-13.299999999999999h1.9a13.299999999999999 13.299999999999999 0 0 1 13.299999999999999 13.299999999999999v15.2z" fill="#c9a3d6"/><circle cx="184" cy="92" r="12.35" fill="#e8c3a0"/><path d="M171.65 91a12.35 12.35 0 0 1 24.7 0q-6-7-14-7q-8 1-10.7 7z" fill="#7a4b2a"/><circle cx="180.2" cy="93" r="1.71" fill="#3d3a4a"/><circle cx="175.45" cy="97.7" r="2.8499999999999996" fill="#f4a9a0"/><ellipse cx="150" cy="146" rx="60" ry="4" fill="#000" opacity=".07"/>'),
  svgW('<rect width="320" height="180" rx="16" fill="#fdebd8"/><rect y="140" width="320" height="40" fill="#efd9c0"/><rect x="228" y="70" width="80" height="70" rx="8" fill="#f6d2b8"/><path d="M240 70v-12a6 6 0 0 1 6-6h44a6 6 0 0 1 6 6v12" fill="#e7f3ec"/><circle cx="256" cy="64" r="7" fill="#e7a86b"/><circle cx="276" cy="64" r="7" fill="#d98c5f"/><ellipse cx="70" cy="144" rx="26" ry="4" fill="#000" opacity=".07"/><path d="M64 116V140M76 116V140" stroke="#5a5566" stroke-width="7" stroke-linecap="round"/><path d="M54.35 72.1V70a15.65 15.65 0 0 1 31.3 0v2.1h-6V67.9h-19.3v4.2z" fill="#c78b4f"/><path d="M54.25 118.30000000000001V101.5a14.700000000000001 14.700000000000001 0 0 1 14.700000000000001-14.700000000000001h2.1a14.700000000000001 14.700000000000001 0 0 1 14.700000000000001 14.700000000000001v16.8z" fill="#3d3a4a"/><circle cx="70" cy="70" r="13.65" fill="#f1cfae"/><path d="M56.35 69a13.65 13.65 0 0 1 27.3 0q-6-7-14-7q-8 1-13.3 7z" fill="#c78b4f"/><circle cx="74.2" cy="71" r="1.8900000000000001" fill="#3d3a4a"/><circle cx="79.45" cy="76.3" r="3.1500000000000004" fill="#f4a9a0"/><rect x="50" y="88" width="40" height="34" rx="4" fill="#fff" opacity=".0"/><rect x="88" y="92" width="16" height="20" rx="3" fill="#fff"/><path d="M104 96l8-8" stroke="#6b6878" stroke-width="3" stroke-linecap="round"/><rect x="120.0" y="116" width="80" height="7" rx="3" fill="#b08d6a"/><path d="M160 122v26" stroke="#b08d6a" stroke-width="5"/><ellipse cx="160" cy="149" rx="16" ry="3" fill="#b08d6a"/><path d="M116 120h24" stroke="#c9a27a" stroke-width="5" stroke-linecap="round"/><path d="M118 120v22M138 120v22" stroke="#c9a27a" stroke-width="4"/><path d="M116 120v-26" stroke="#c9a27a" stroke-width="5" stroke-linecap="round"/><path d="M182 120h24" stroke="#c9a27a" stroke-width="5" stroke-linecap="round"/><path d="M184 120v22M204 120v22" stroke="#c9a27a" stroke-width="4"/><path d="M182 120v-26" stroke="#c9a27a" stroke-width="5" stroke-linecap="round"/><path d="M117.65 105.3V92a14.35 14.35 0 0 1 28.7 0v13.299999999999999h-6V90.1h-16.7v15.2z" fill="#7a4b2a"/><path d="M117.75 135.7V120.5a13.299999999999999 13.299999999999999 0 0 1 13.299999999999999-13.299999999999999h1.9a13.299999999999999 13.299999999999999 0 0 1 13.299999999999999 13.299999999999999v15.2z" fill="#c9a3d6"/><circle cx="132" cy="92" r="12.35" fill="#e8c3a0"/><path d="M119.65 91a12.35 12.35 0 0 1 24.7 0q-6-7-14-7q-8 1-10.7 7z" fill="#7a4b2a"/><circle cx="135.8" cy="93" r="1.71" fill="#3d3a4a"/><circle cx="140.55" cy="97.7" r="2.8499999999999996" fill="#f4a9a0"/><path d="M175.65 93.9V92a14.35 14.35 0 0 1 28.7 0v1.9h-6V90.1h-16.7v3.8z" fill="#2f2a2a"/><path d="M175.75 135.7V120.5a13.299999999999999 13.299999999999999 0 0 1 13.299999999999999-13.299999999999999h1.9a13.299999999999999 13.299999999999999 0 0 1 13.299999999999999 13.299999999999999v15.2z" fill="#9cc9a6"/><circle cx="190" cy="92" r="12.35" fill="#a9714b"/><path d="M177.65 91a12.35 12.35 0 0 1 24.7 0q-6-7-14-7q-8 1-10.7 7z" fill="#2f2a2a"/><circle cx="186.2" cy="93" r="1.71" fill="#3d3a4a"/><circle cx="181.45" cy="97.7" r="2.8499999999999996" fill="#f4a9a0"/><ellipse cx="162" cy="150" rx="56" ry="4" fill="#000" opacity=".07"/><path d="M146 109l14-8 14 8z" fill="#e7a86b"/><path d="M148 109h24" stroke="#d98c5f" stroke-width="3"/><path d="M171 104h14v6a7 7 0 0 1-14 0z" fill="#fff"/><path d="M185 106h3a3 3 0 0 1 0 6h-3" fill="none" stroke="#fff" stroke-width="2"/><path d="M196 103h8v10h-8z" fill="#fff6a8"/>'),
  svgW('<rect width="320" height="180" rx="16" fill="#e7f3ec"/><rect y="140" width="320" height="40" fill="#d6e6d9"/><rect x="107.0" y="112" width="86" height="7" rx="3" fill="#b08d6a"/><path d="M150 118v26" stroke="#b08d6a" stroke-width="5"/><ellipse cx="150" cy="145" rx="16" ry="3" fill="#b08d6a"/><path d="M100 120h24" stroke="#c9a27a" stroke-width="5" stroke-linecap="round"/><path d="M102 120v22M122 120v22" stroke="#c9a27a" stroke-width="4"/><path d="M100 120v-26" stroke="#c9a27a" stroke-width="5" stroke-linecap="round"/><path d="M178 120h24" stroke="#c9a27a" stroke-width="5" stroke-linecap="round"/><path d="M180 120v22M200 120v22" stroke="#c9a27a" stroke-width="4"/><path d="M178 120v-26" stroke="#c9a27a" stroke-width="5" stroke-linecap="round"/><path d="M101.65 93.9V92a14.35 14.35 0 0 1 28.7 0v1.9h-6V90.1h-16.7v3.8z" fill="#2f2a2a"/><path d="M101.75 135.7V120.5a13.299999999999999 13.299999999999999 0 0 1 13.299999999999999-13.299999999999999h1.9a13.299999999999999 13.299999999999999 0 0 1 13.299999999999999 13.299999999999999v15.2z" fill="#9cc9a6"/><circle cx="116" cy="92" r="12.35" fill="#a9714b"/><path d="M103.65 91a12.35 12.35 0 0 1 24.7 0q-6-7-14-7q-8 1-10.7 7z" fill="#2f2a2a"/><circle cx="119.8" cy="93" r="1.71" fill="#3d3a4a"/><circle cx="124.55" cy="97.7" r="2.8499999999999996" fill="#f4a9a0"/><path d="M106 112l-14-32" stroke="#a9714b" stroke-width="7" stroke-linecap="round"/><circle cx="91" cy="78" r="5" fill="#a9714b"/><path d="M171.65 105.3V92a14.35 14.35 0 0 1 28.7 0v13.299999999999999h-6V90.1h-16.7v15.2z" fill="#7a4b2a"/><path d="M171.75 135.7V120.5a13.299999999999999 13.299999999999999 0 0 1 13.299999999999999-13.299999999999999h1.9a13.299999999999999 13.299999999999999 0 0 1 13.299999999999999 13.299999999999999v15.2z" fill="#c9a3d6"/><circle cx="186" cy="92" r="12.35" fill="#e8c3a0"/><path d="M173.65 91a12.35 12.35 0 0 1 24.7 0q-6-7-14-7q-8 1-10.7 7z" fill="#7a4b2a"/><circle cx="182.2" cy="93" r="1.71" fill="#3d3a4a"/><circle cx="177.45" cy="97.7" r="2.8499999999999996" fill="#f4a9a0"/><ellipse cx="150" cy="150" rx="60" ry="4" fill="#000" opacity=".07"/><rect x="132" y="98" width="22" height="14" rx="3" fill="#fff"/><path d="M136 103h14M136 107h9" stroke="#c9c3d6" stroke-width="2"/><rect x="158" y="100" width="18" height="12" rx="2" fill="#7fb3d9"/><rect x="158" y="103" width="18" height="3" fill="#3d3a4a"/><circle cx="168" cy="109" r="4" fill="#e8c35a"/><circle cx="176" cy="109" r="4" fill="#d9b04a"/><ellipse cx="266" cy="144" rx="26" ry="4" fill="#000" opacity=".07"/><path d="M260 118V140M272 118V140" stroke="#5a5566" stroke-width="7" stroke-linecap="round"/><path d="M251.0 74.0V72a15.0 15.0 0 0 1 30.0 0v2.0h-6V70.0h-18.0v4.0z" fill="#c78b4f"/><path d="M251.0 118.0V102.0a14.0 14.0 0 0 1 14.0-14.0h2.0a14.0 14.0 0 0 1 14.0 14.0v16.0z" fill="#3d3a4a"/><circle cx="266" cy="72" r="13.0" fill="#f1cfae"/><path d="M253.0 71a13.0 13.0 0 0 1 26.0 0q-6-7-14-7q-8 1-12.0 7z" fill="#c78b4f"/><circle cx="262.0" cy="73" r="1.8" fill="#3d3a4a"/><circle cx="257.0" cy="78.0" r="3.0" fill="#f4a9a0"/><ellipse cx="44" cy="144" rx="26" ry="4" fill="#000" opacity=".07"/><path d="M38 118V140M50 118V140" stroke="#7a5a4a" stroke-width="7" stroke-linecap="round"/><path d="M29.0 86.0V72a15.0 15.0 0 0 1 30.0 0v14.0h-6V70.0h-18.0v16.0z" fill="#1f1a1a"/><path d="M29.0 118.0V102.0a14.0 14.0 0 0 1 14.0-14.0h2.0a14.0 14.0 0 0 1 14.0 14.0v16.0z" fill="#f2a48f"/><circle cx="44" cy="72" r="13.0" fill="#c98e63"/><path d="M31.0 71a13.0 13.0 0 0 1 26.0 0q-6-7-14-7q-8 1-12.0 7z" fill="#1f1a1a"/><circle cx="48.0" cy="73" r="1.8" fill="#3d3a4a"/><circle cx="53.0" cy="78.0" r="3.0" fill="#f4a9a0"/>'),
];
export function demoDeck() {
  const d = deckFromCSV(DEMO_CSV, 'Au café (A1)', 'fr');
  d.demo = true; d.days = DEMO_DAYS;
  for (const c of d.cards) { if (DEMO_IMAGES[c.word]) c.image = DEMO_IMAGES[c.word]; if (DEMO_IMAGES2[c.word]) c.image2 = DEMO_IMAGES2[c.word]; }
  d.scenes = DEMO_SCENES; d.sceneImages = DEMO_SCENE_IMAGES;
  return buildScenes(d);
}

// Modèles de fichiers pour les enseignants : un par situation d'enseignement.
export const MODELS = {
  fr: { name: 'Modèle français', lang: 'fr', file: 'modele-francais.csv', csv: `Word;Definition;Example 1;Example 2;Example 3;Example 4;Example 5;Category;Famille;Image;Audio;IPA;Nature;Genre
Un loyer;Somme d'argent payée chaque mois pour habiter un logement.;Mon loyer est de 600 euros par mois.;Le loyer augmente en janvier.;;;;Logement · Registre courant;;;;;nom;m
Un colocataire / une colocataire;Personne qui partage un logement avec d'autres.;Ma colocataire est étudiante en droit.;Je cherche un colocataire pour septembre.;;;;Logement · Registre courant;;;;;nom;mf
Déménager;Quitter un logement pour aller habiter ailleurs.;Nous allons déménager à Lyon cet été.;Il déménage la semaine prochaine.;;;;Logement · Registre courant;;;;;verbe;
Un appart;Mot familier pour un appartement.;Elle a trouvé un appart près de la fac.;Ton appart est super lumineux.;;;;Logement · Registre familier;appartement;;;;nom;m
` },
  en: { name: 'Modèle anglais', lang: 'en', level: 'B1', file: 'modele-anglais.csv', csv: `Word;Definition;Traduction FR;Example 1;Example 2;Example 3;Example 4;Example 5;Category;Famille;Image;Audio;IPA;Nature;Genre
A deadline;The latest time or date by which something must be finished.;Une date limite;The deadline for the essay is Friday.;We missed the deadline by two days.;;;;University · Neutral;;;;/ˈded.laɪn/;nom;
To hand something in;To give a piece of work to a teacher.;Rendre (un devoir);Please hand in your report by Monday.;She handed in her essay late.;;;;University · Neutral;;;;/hænd ɪn/;verbe prépositionnel;
A lecture;A formal talk given to a group of students.;Un cours magistral;The lecture starts at nine.;I took notes during the lecture.;;;;University · Neutral;;;;/ˈlek.tʃər/;nom;
A tutorial;A class in which a small group of students discusses a subject with a teacher.;Un TD (travaux dirigés);We have a tutorial every Thursday.;The tutorial was cancelled today.;;;;University · Neutral;;;;/tjuːˈtɔː.ri.əl/;nom;
` },
  es: { name: 'Modèle espagnol', lang: 'es', file: 'modele-espagnol.csv', csv: `Word;Definition;Traduction FR;Traduction EN;Example 1;Example 2;Example 3;Example 4;Example 5;Category;Famille;Image;Audio;IPA;Nature;Genre
Una cita;Encuentro acordado entre dos o más personas a una hora y en un lugar.;Un rendez-vous;An appointment;Tengo una cita con el médico a las diez.;Llegó tarde a la cita.;;;;Vida diaria · Neutro;;;;;nom;f
Madrugar;Levantarse muy temprano por la mañana.;Se lever très tôt;To get up very early;Mañana tengo que madrugar.;No me gusta madrugar los domingos.;;;;Vida diaria · Neutro;;;;;verbe;
El sueldo;Dinero que recibe una persona cada mes por su trabajo.;Le salaire;The salary;Cobro el sueldo a final de mes.;Su sueldo no es muy alto.;;;;Vida diaria · Neutro;;;;;nom;m
Quedar;Acordar un encuentro con alguien.;Se donner rendez-vous;To arrange to meet;Hemos quedado en la plaza a las ocho.;¿Quedamos mañana por la tarde?;;;;Vida diaria · Coloquial;;;;;verbe;
` },
};
