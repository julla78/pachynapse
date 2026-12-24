// Pachynapse — interface : accueil, espace enseignant, session, bilan.
import * as store from './store.js';
import { deckFromCSV, deckFromJSON, appendCards, auditCounts, keepAsIs, keepKey, OK_MAX, DECK_LIMITS, deckFromAnki, mergeDecks, audit, REGISTERS, safeKey, deckToJSON, looksJSON, levelIn, prepare, serialize, loadSig, hash, demoDeck, MODELS, safeUrl, safeAudio, DEMO_IMAGES, DEMO_IMAGES2, DEMO_SCENE_IMAGES, SCENE_GAP_WORDS, LEVELS, PLAN_DAYS, adviseDays, normFriends, friendReady, FRIEND_MAX, friendLang, deckLangs, buildScenes, SCENE_LIMITS } from './deck.js';
import { summary, boxOf, hatched, dueInDays, isNew, isDue, stageOf, HERD_BOX, shiftProgress, nextDueIn } from './scheduler.js';
import { senseFirst, capDef, hintOf, Session, Challenge, Tour, Placement, markSceneRead, judge as judgeGap, meaning, gloss, pickNew, judge, roomFor, buildActivity, ANCHOR_BOX, SELF, SPLIT_FIELDS, kindOf, suggestKind, genderOf, needsGender, GENDERED_LANGS, cleanFirst, formsOf, faceOf } from './session.js';
import { clozeParts, norm, noAcc, noArt, diffParts, remark, spoken, slug, wordMisses, letterMisses, tonicAsk } from './match.js';
import { KINDS, kindsFor, alsoOf, withAlso, dualOf, kindExample, kindVariant, canBeLiteral, choosable, takesHolder } from './kinds.js';
import { unzip, typeOf } from './zip.js';
import { readXlsx, readCsv, guessCols, bestSheet, pickRows, valuesOf, copied, XL } from './excel.js';
import { readScenes, linkScenes, relink, sceneState } from './scenes.js';
import { parseList, checkScene, ownWords, CHECKED, CEFR_LANGS, firstUnchecked } from './cefr.js';
import { buildPrompts, buildSceneRequest, BRIEF, VARIETIES, buildSheets, sheetCount, GRIDS, gridOf, sceneImagePrompt } from './prompts.js';
import { gridCells } from './sheets.js';
import * as G from './games.js';
import { openSqlite } from './sqlite.js';
import { buildICS, WEEK, remDays, toggleDay } from './remind.js';
import { makeBackup, readBackup, mergeProgress, cleanProgress, countReplaced, countAdded, countLate } from './backup.js';
import { ACCESS, MIN_CODE, validAccess, makeAccess, checkAccess } from './acces.js';
import { STR, LANG_NAMES } from './i18n.js';
import { pachySVG, play as pachyPlay, stop as pachyStop, nextGreeting, durationOf, reduced, FIRST } from './pachy.js';
import { PACES, DAY, EXTRA_MIN, paceDays, simulate, today as planToday, outlook, startPlan, cleanMeasure, emptyMeasure, addTime, addTry, addWrite, addStay, rates, minutes, missedNow, markWorked, stepsLeft, milestone, dayEnd, dayIndex, OWN, SMALL, OFFER, staleIds, weakIds, loadAdvice } from './plan.js';

const app = document.getElementById('app');
// En ligne, l'application ne s'affiche pas à l'intérieur de la page d'un autre site (protection contre le détournement de clics).
if (window.top !== window.self && /\.github\.io$/i.test(location.hostname)) { document.body.textContent = ''; throw new Error('cadre'); }
// Deux interfaces sur le même code : index.html pour les étudiants (jouer), enseignant.html pour créer et modifier les paquets.
const TEACHER = document.body.dataset.mode === 'teacher';
// Version de l'application : Pachynapse VOC' (vocabulaire). Une version GRAM' (grammaire) est prévue, avec sa propre méthode.
const EDITION = 'voc’';
// Espace enseignant sur code d'accès (voir js/acces.js). Sur un poste de développement, le verrou ne s'applique que si
// l'adresse le demande (?verrou), pour que les tests automatiques puissent parcourir l'éditeur.
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const GATED = TEACHER && validAccess(ACCESS) && (!LOCAL || new URLSearchParams(location.search).has('verrou'));
// Adresse du dossier de l'appli, celle de la page des étudiants. La page peut être ouverte sans « .html » (« …/enseignant ») :
// on retire le dernier segment quel qu'il soit, sinon le message pour les étudiants donnerait l'adresse de l'espace enseignant.
const siteBase = () => location.origin + location.pathname.replace(/[^/]*$/, '');
const plainSp = s => String(s).replace(/\u00a0/g, ' ');      // espaces insécables de l'interface ramenées à des espaces simples
const colon = () => (uiLang() === 'fr' ? '\u00a0:' : ':');      // « Exemple : » en français, « Example: » en anglais et en espagnol
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = { sense: 'auto', locked: GATED, lang: 'auto', minutes: 5, maxNew: 3, help: 'fr', sound: true, voice: true, remind: { time: '18:00', days: 'daily' }, savedAt: 0, decks: [], progress: {}, view: 'home', notice: null, toast: null, confirmReset: null, confirmDel: null, editId: null, cardId: null, draft: {}, local: null, gate: false, sheets: [], loose: [], perm: 0, sandbox: false, sbDays: 0, confirmSb: false, measure: emptyMeasure(), planId: null, stepAt: 0, langs: [], langsAsked: [], langsOther: false, langsFor: null, hello: null, helloDue: null, done: [], noDemo: false, menuId: null, dropId: null, resetFrom: null, finUndo: null, finOpen: false };
// Langue des consignes et du feedback. En mode automatique : français jusqu'au niveau B1,
// langue apprise à partir de B2 (règle fixée par la responsable du projet). L'étudiant peut toujours choisir lui-même.
function uiLang() {
  if (S.lang !== 'auto') return S.lang;
  const d = (S.view === 'session' || S.view === 'done') && S.session?.deck;
  return d && ['B2', 'C1', 'C2'].includes(d.level) && STR[d.lang] ? d.lang : 'fr';
}
const tIn = (lang, k, ...a) => { let s = (STR[lang] || STR.fr)[k] ?? STR.fr[k] ?? k; if (typeof s !== 'string') return s; return s.replace(/\{(\d)\}/g, (m, i) => (i < a.length ? String(a[i]) : m)); };
const t = (k, ...a) => tIn(uiLang(), k, ...a);      // une seule passe : un argument qui contient « {0} » ou « $& » reste du texte
const tn = (k, n, ...a) => t(k + (n === 1 ? '_1' : '_n'), n, ...a);      // libellé qui s'accorde : « 1 nouveau », « 12 nouveaux »
const hue = theme => parseInt(hash(theme || 'x'), 36) % 360;
const VOICES = { fr: 'fr-FR', en: 'en-GB', es: 'es-ES' };
const pctOf = x => Math.round(100 * x);

// Éléphant original, dessiné pour Pachynapse, vu de profil. Cinq âges, un par boîte, inspirés des vrais éléphants :
// nouveau-né brun rosé et duveteux, éléphanteau beige, jeune gris aux premières défenses, adulte gris ardoise,
// ancienne aux longues défenses, aux grandes oreilles et au pique-bœuf blanc sur le dos.
const AGES = [null,
  { skin: '#cdb8ab', shade: '#b79f92', ear: '#dcc6bb', body: 0.8, head: 1.12, earS: 0.78, tusk: 0, fuzz: true, trunk: 'M98 46C104 50 104 58 101 63' },
  { skin: '#c8bdae', shade: '#b0a596', ear: '#d9cec1', body: 0.88, head: 1.06, earS: 0.88, tusk: 0, fuzz: true, trunk: 'M98 46C106 50 106 62 101 69C99 72 96 71 97 68' },
  { skin: '#babcc1', shade: '#a3a5ab', ear: '#cdcbcf', body: 0.94, head: 1, earS: 1, tusk: 5, trunk: 'M98 45C109 50 107 68 101 77C98 82 92 80 94 75' },
  { skin: '#a4aab4', shade: '#8d939e', ear: '#babac2', body: 1, head: 1, earS: 1.12, tusk: 10, trunk: 'M98 45C109 50 107 68 101 77C98 82 92 80 94 75' },
  { skin: '#98959b', shade: '#817e85', ear: '#aca5a8', body: 1.03, head: 1, earS: 1.22, tusk: 16, old: true, trunk: 'M98 45C109 50 107 68 101 77C98 82 92 80 94 75' },
];
function mascot(size = 72, cls = '', age = 2) {
  const A = AGES[age] || AGES[1], k = 1 - A.body;
  const tusk = A.tusk ? `<path d="M95 54q${A.tusk * 0.4} ${A.tusk * 0.6} ${A.tusk} ${A.tusk * 0.05}" fill="none" stroke="#fffaf0" stroke-width="${A.tusk > 8 ? 3.8 : 3.2}" stroke-linecap="round"/>` : '<path d="M92 55q3 3 6 0" fill="none" stroke="#7d6a61" stroke-width="1.4" stroke-linecap="round"/>';
  const fuzz = A.fuzz ? '<path d="M78 23l-1-5M83 21v-6M88 23l2-5" stroke="#9a7b6b" stroke-width="1.6" stroke-linecap="round"/>' : '';
  const old = A.old ? `<path d="M102 60h5M101 67h5M58 42q4 4 0 8" fill="none" stroke="${A.shade}" stroke-width="1.3" stroke-linecap="round"/>` : '';
  const bird = A.old ? '<g class="e-bird"><path d="M44 26v4M48 26v4" stroke="#6b6878" stroke-width="1"/><ellipse cx="46" cy="23" rx="5.5" ry="3.6" fill="#fff"/><circle cx="51.5" cy="18.5" r="2.4" fill="#fff"/><path d="M53.5 18l4.5 1-4.5 1z" fill="#f2a33a"/><circle cx="52" cy="18" r=".6" fill="#2b2a33"/></g>' : '';
  return `<svg class="mascot ${cls}" width="${Math.round(size * 1.2)}" height="${size}" viewBox="0 0 120 100" aria-hidden="true">
    <ellipse cx="58" cy="92" rx="${36 * A.body}" ry="4" fill="#000" opacity=".08"/>
    <g transform="translate(52 90) scale(${A.body}) translate(-52 -90)">
      <rect x="39" y="62" width="12" height="26" rx="5" fill="${A.shade}"/><rect x="71" y="62" width="12" height="26" rx="5" fill="${A.shade}"/>
      <path class="e-tail" d="M20 44C12 48 12 58 15 64" fill="none" stroke="${A.shade}" stroke-width="3" stroke-linecap="round"/>
      <ellipse cx="52" cy="52" rx="34" ry="24" fill="${A.skin}"/>
      <rect x="29" y="64" width="13" height="27" rx="6" fill="${A.skin}"/><rect x="61" y="64" width="13" height="27" rx="6" fill="${A.skin}"/>
      <path d="M31.500 89.500h2.500M36 89.500h2.500M63.500 89.500h2.500M68 89.500h2.500" stroke="#f6efe6" stroke-width="2" stroke-linecap="round"/>
      ${A.fuzz ? '<path d="M40 30l-1-4M47 29v-4" stroke="#9a7b6b" stroke-width="1.5" stroke-linecap="round"/>' : ''}${bird}
    </g>
    <g transform="translate(${-k * 30} ${k * 40}) translate(78 50) scale(${A.head}) translate(-78 -50)">
      <circle cx="84" cy="42" r="20" fill="${A.skin}"/>${fuzz}
      <g class="e-trunk"><path d="${A.trunk}" fill="none" stroke="${A.skin}" stroke-width="9" stroke-linecap="round"/>${old}</g>${tusk}
      <circle cx="96" cy="48" r="3" fill="#f0a08c" opacity=".4"/>
      <g class="e-eye"><circle cx="91" cy="38" r="${age === 1 ? 3.3 : 2.8}" fill="#2b2a33"/><circle cx="92" cy="37" r="1" fill="#fff"/></g>
      <g class="e-ear"><path d="M80 22C62 14 50 32 55 48C59 62 75 64 82 50C85 42 85 30 80 22Z" fill="${A.ear}" stroke="${A.shade}" stroke-width="1.2" transform="translate(81 38) scale(${A.earS}) translate(-81 -38)"/></g>
      <text class="e-zz" x="100" y="22" font-size="13" font-weight="700" fill="#8d939e">z</text><text class="e-zz z2" x="108" y="12" font-size="9" font-weight="700" fill="#8d939e">z</text>
    </g>
  </svg>`;
}
// L'éléphanteau de la barre de séance : le même dessin que celui de l'en-tête (âge 2), recadré, la trompe baissée jusqu'au sol. Sa trompe
// est la barre de progression : elle sort du dessin par la droite et se prolonge dans la piste (voir trunkBar et mealBar).
const calf = (cls = '') => { const A = AGES[2], T = 'translate(-3.6 4.8) translate(78 50) scale(1.06) translate(-78 -50)';
  return `<svg class="mascot calf ${cls}" width="73" height="52" viewBox="12 15.4 118 84" aria-hidden="true">
    <ellipse cx="58" cy="92" rx="31.7" ry="4" fill="#000" opacity=".08"/>
    <g transform="translate(52 90) scale(.88) translate(-52 -90)">
      <rect x="39" y="62" width="12" height="26" rx="5" fill="${A.shade}"/><rect x="71" y="62" width="12" height="26" rx="5" fill="${A.shade}"/>
      <path class="e-tail" d="M20 44C12 48 12 58 15 64" fill="none" stroke="${A.shade}" stroke-width="3" stroke-linecap="round"/>
      <ellipse cx="52" cy="52" rx="34" ry="24" fill="${A.skin}"/>
      <rect x="29" y="64" width="13" height="27" rx="6" fill="${A.skin}"/><rect x="61" y="64" width="13" height="27" rx="6" fill="${A.skin}"/>
      <path d="M31.500 89.500h2.500M36 89.500h2.500M63.500 89.500h2.500M68 89.500h2.500" stroke="#f6efe6" stroke-width="2" stroke-linecap="round"/>
      <path d="M40 30l-1-4M47 29v-4" stroke="#9a7b6b" stroke-width="1.5" stroke-linecap="round"/>
    </g>
    <g transform="${T}"><circle cx="84" cy="42" r="20" fill="${A.skin}"/><path d="M78 23l-1-5M83 21v-6M88 23l2-5" stroke="#9a7b6b" stroke-width="1.6" stroke-linecap="round"/></g>
    <path d="M95.600 50.600C106 53 108 64 111 72C113 78 119 80 128 80H130" fill="none" stroke="${A.skin}" stroke-width="9.700" stroke-linecap="round" stroke-linejoin="round"/>
    <path class="under" d="M126 82.450H131V84.850H126Z"/>
    <g transform="${T}"><path d="M92 55q3 3 6 0" fill="none" stroke="#7d6a61" stroke-width="1.4" stroke-linecap="round"/>
      <circle cx="96" cy="48" r="3" fill="#f0a08c" opacity=".4"/>
      <g class="e-eye"><circle cx="91" cy="38" r="2.8" fill="#2b2a33"/><circle cx="92" cy="37" r="1" fill="#fff"/></g>
      <g class="e-ear"><path d="M80 22C62 14 50 32 55 48C59 62 75 64 82 50C85 42 85 30 80 22Z" fill="${A.ear}" stroke="${A.shade}" stroke-width="1.2" transform="translate(81 38) scale(${A.earS}) translate(-81 -38)"/></g></g>
  </svg>`; };
// Sur l'accueil, l'éléphanteau entier est déjà dans l'en-tête : les cartes ne montrent donc que sa tête, la même, d'où sort la trompe.
const head = (cls = '') => { const A = AGES[2];
  return `<svg class="mascot face ${cls}" width="50" height="44" viewBox="54 13.330 66 58.670" aria-hidden="true"><circle cx="84" cy="42" r="20" fill="${A.skin}"/><path d="M78 23l-1-5M83 21v-6M88 23l2-5" stroke="#9a7b6b" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M97 42C103 42.800 110 43.900 118 44H121V52H118C110 52.300 103 52.800 96 52.600Z" fill="${A.skin}"/><path class="under" d="M103 52.600C108 52.500 113 52.200 118 52H121V50H118C113 50.300 108 50.600 103 50.800Z"/>
    <path d="M92 55q3 3 6 0" fill="none" stroke="#7d6a61" stroke-width="1.4" stroke-linecap="round"/><circle cx="96" cy="48" r="3" fill="#f0a08c" opacity=".4"/>
    <g class="e-eye"><circle cx="91" cy="38" r="2.8" fill="#2b2a33"/><circle cx="92" cy="37" r="1" fill="#fff"/></g>
    <g class="e-ear"><path d="M80 22C62 14 50 32 55 48C59 62 75 64 82 50C85 42 85 30 80 22Z" fill="${A.ear}" stroke="${A.shade}" stroke-width="1.2" transform="translate(81 38) scale(${A.earS}) translate(-81 -38)"/></g></svg>`; };
// Le bout de la trompe : deux « doigts », celui du haut plus long, comme chez l'éléphant d'Afrique, et trois plis juste avant.
const TIP = '<svg class="tip" width="25" height="10" viewBox="-17 -8 33 13.500" aria-hidden="true"><path d="M0 -4C4 -4 7 -4.600 10 -6.200C12.500 -7.600 15.800 -6.600 15.200 -4.200C14.700 -2.200 12 -1 9.200 -.300C11 .400 12.600 1.600 12.300 3.200C12 4.800 9.800 4.900 7.500 4.600C5 4.300 2.500 4 0 4Z" fill="#c8bdae"/><path class="under" d="M0 4C2.500 4 5 4.300 7.500 4.600C9.800 4.900 12 4.800 12.300 3.200C11.400 3.600 9.600 3.400 7.500 3C5 2.500 2.500 2.200 0 2.200Z"/><path d="M9.200 -.300C11 -.800 13 -1.700 14.300 -3C13.500 -1 12.200 .100 11 .500Z" fill="#b0a596" opacity=".7"/><path d="M-3 -3.200q1.300 3.200 0 6.400M-8.500 -3.200q1.300 3.200 0 6.400M-15.500 -3.200q1.300 3.200 0 6.400" fill="none" stroke="#b0a596" stroke-width="1" stroke-linecap="round" opacity=".85"/></svg>';

// La friandise au bout de la trompe : une touffe d'herbe tendre, dessinée avec les brins et le vert de la savane de l'en-tête,
// posée sur un petit monticule de la couleur de son sol. Le brin du milieu, plus foncé, garde la touffe repérable (contraste 3,2).
const GRASS = '<svg class="grass" width="29" height="21" viewBox="-17 -22 34 25" aria-hidden="true"><ellipse class="mound" cx="0" cy="0" rx="14" ry="2.400"/><path d="M-3 0q-6-10-13-12q4 8 9 12zM3 0q6-10 13-12q-4 8-9 12zM-1 0q-1-13-7-18q0 10 3 18zM1 0q1-13 7-18q0 10-3 18z" fill="#aebb8c"/><path d="M-2 0q0-14 2-21q2 7 2 21z" fill="#7f9152"/></svg>';
const BLADE = '<svg class="blade" width="8" height="18" viewBox="-1 -19 9 20" aria-hidden="true"><path d="M0 0q1-13 7-18q0 10-3 18z" fill="#7f9152"/></svg>';
// Bouton des règles du jeu : la trompe en point d'interrogation, fuselée et plissée (contour calculé, voir les planches).
const TROMPE = '<svg width="25" height="26" viewBox="0 0 32 34" aria-hidden="true"><path d="M11.06 12.03L11.02 12.19L10.98 12.27L10.94 12.34L10.9 12.4L10.87 12.44L10.83 12.47L10.8 12.48L10.78 12.49L10.76 12.49L10.75 12.49L10.75 12.48L10.76 12.47L10.77 12.46L10.8 12.45L10.83 12.44L10.88 12.44L10.92 12.45L10.96 12.46L11 12.48L11.03 12.49L11.05 12.5L11.06 12.5L11.06 12.48L11.05 12.44L11.05 12.37L11.04 12.28L11.04 12.15L11.04 12L11.07 11.6L11.12 11.21L11.19 10.84L11.27 10.49L11.37 10.15L11.48 9.82L11.6 9.52L11.74 9.22L11.89 8.95L12.05 8.68L12.22 8.44L12.4 8.21L12.59 7.99L12.79 7.79L12.99 7.6L13.21 7.43L13.43 7.27L13.66 7.13L13.9 7L14.14 6.88L14.39 6.78L14.64 6.7L14.9 6.63L15.17 6.57L15.44 6.53L15.72 6.51L16.01 6.5L16.3 6.5L16.61 6.53L16.91 6.57L17.2 6.62L17.48 6.68L17.76 6.76L18.02 6.86L18.27 6.96L18.51 7.07L18.74 7.2L18.96 7.33L19.16 7.48L19.36 7.63L19.54 7.79L19.72 7.96L19.88 8.13L20.03 8.32L20.16 8.5L20.29 8.7L20.4 8.9L20.5 9.1L20.58 9.31L20.66 9.52L20.72 9.74L20.77 9.96L20.8 10.19L20.83 10.42L20.83 10.66L20.83 10.91L20.81 11.12L20.79 11.31L20.76 11.5L20.72 11.67L20.67 11.83L20.62 11.98L20.56 12.12L20.5 12.26L20.43 12.39L20.36 12.52L20.28 12.64L20.19 12.76L20.1 12.89L20 13.01L19.89 13.13L19.77 13.25L19.65 13.38L19.51 13.5L19.37 13.63L19.22 13.76L19.07 13.88L18.9 14.01L18.73 14.15L18.56 14.28L18.37 14.41L18.19 14.55L17.99 14.69L17.8 14.84L17.6 14.98L17.39 15.13L17.19 15.3L16.98 15.46L16.78 15.64L16.57 15.81L16.37 16L16.18 16.2L15.98 16.4L15.79 16.61L15.61 16.84L15.43 17.07L15.26 17.31L15.09 17.56L14.93 17.83L14.79 18.1L14.65 18.38L14.52 18.67L14.41 18.97L14.31 19.27L14.22 19.58L14.14 19.9L14.07 20.22L14.01 20.55L13.97 20.88L13.94 21.21L13.91 21.55L13.9 21.86L14.1 22.93L14.69 23.85L15.59 24.47L16.66 24.7L17.73 24.5L18.65 23.91L19.27 23.01L19.5 21.94L19.49 21.72L19.49 21.55L19.5 21.4L19.51 21.26L19.52 21.13L19.53 21.02L19.55 20.91L19.57 20.81L19.59 20.72L19.61 20.64L19.64 20.56L19.67 20.48L19.7 20.41L19.74 20.34L19.77 20.26L19.82 20.18L19.87 20.11L19.93 20.02L19.99 19.94L20.07 19.85L20.15 19.75L20.24 19.66L20.34 19.55L20.45 19.45L20.57 19.34L20.7 19.22L20.84 19.1L21 18.96L21.19 18.81L21.39 18.64L21.59 18.47L21.8 18.3L22.01 18.12L22.22 17.93L22.44 17.73L22.66 17.52L22.88 17.31L23.1 17.08L23.32 16.85L23.53 16.6L23.75 16.34L23.95 16.07L24.16 15.78L24.35 15.48L24.54 15.17L24.71 14.84L24.87 14.5L25.02 14.14L25.16 13.77L25.27 13.39L25.37 13L25.45 12.6L25.51 12.19L25.55 11.77L25.57 11.34L25.57 10.89L25.54 10.38L25.48 9.86L25.4 9.36L25.28 8.86L25.13 8.38L24.96 7.91L24.76 7.45L24.53 7.01L24.28 6.59L24.01 6.18L23.71 5.79L23.4 5.42L23.06 5.07L22.71 4.74L22.34 4.43L21.95 4.14L21.54 3.87L21.12 3.63L20.69 3.4L20.24 3.2L19.78 3.03L19.31 2.88L18.83 2.75L18.34 2.65L17.84 2.57L17.33 2.52L16.82 2.49L16.3 2.5L15.78 2.53L15.27 2.58L14.77 2.67L14.28 2.79L13.8 2.93L13.34 3.1L12.88 3.29L12.44 3.51L12.02 3.76L11.61 4.03L11.22 4.32L10.85 4.64L10.49 4.98L10.16 5.34L9.85 5.71L9.56 6.11L9.29 6.53L9.05 6.96L8.82 7.4L8.63 7.87L8.45 8.34L8.3 8.83L8.18 9.33L8.08 9.85L8.01 10.37L7.97 10.91L7.95 11.45L7.96 12L7.98 12.38L8.04 12.75L8.12 13.1L8.23 13.44L8.38 13.76L8.56 14.07L8.77 14.35L9.01 14.6L9.28 14.81L9.57 14.99L9.88 15.13L10.2 15.22L10.53 15.27L10.85 15.28L11.17 15.24L11.47 15.17L11.76 15.07L12.04 14.93L12.3 14.77L12.54 14.57L12.75 14.36L12.95 14.12L13.12 13.86L13.26 13.58L13.38 13.28L13.47 12.97L13.52 12.65L13.54 12.37L13.51 11.89L13.3 11.45L12.93 11.12L12.47 10.96L11.99 10.99L11.55 11.2L11.22 11.57z" fill="currentColor"/><path d="M19.36 7.63 L20.98 5.45M20.83 10.66 L23.78 10.48M19.22 13.76 L21.37 16.11" fill="none" class="plis" stroke-width=".9" stroke-linecap="round"/><circle cx="16.7" cy="29.6" r="2.6" fill="currentColor"/></svg>';
// Empreinte d'éléphant : elle ne sert qu'aux jours du plan et aux trois pas.
// Pictogrammes et personnages dessinés dans le même style que les éléphants : formes pleines, contours ronds, mêmes teintes.
const ic = body => `<svg class="ic" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ICON = {
  sound: ic('<path d="M4 9.5v5h3.500l4.500 4v-13l-4.500 4z" fill="currentColor"/><path d="M15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11"/>'),
  mic: ic('<rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6"/>'),
  play: ic('<path d="M8 5.500v13l10-6.500z" fill="currentColor"/>'),
  stop: ic('<rect x="6.500" y="6.500" width="11" height="11" rx="2" fill="currentColor"/>'),
  bell: ic('<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 2h-15zM10 20.500a2 2 0 0 0 4 0"/>'),
  cal: ic('<rect x="4" y="5.500" width="16" height="14.500" rx="3"/><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4"/>'),
  gear: ic('<circle cx="12" cy="12" r="3.200"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M5.600 18.400l2.100-2.100M16.300 7.700l2.100-2.100"/>'),
  save: ic('<path d="M5 4h11l3 3v13H5z"/><path d="M8.500 4v5h6V4M8 20v-6h8v6"/>'),
  open: ic('<path d="M3.500 7.500a2 2 0 0 1 2-2h4l2 2.500h7a2 2 0 0 1 2 2v7.500a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>'),
};
// La souris : elle court au rythme du record de l'étudiant.
const mouse = (size = 34) => `<svg class="mouse" width="${Math.round(size * 1.3)}" height="${size}" viewBox="0 0 52 40" aria-hidden="true">
  <path d="M10 31C2 31 0 23 5 18" fill="none" stroke="#b79f92" stroke-width="2.200" stroke-linecap="round"/>
  <path d="M17 35v3M30 35v3" stroke="#b0a596" stroke-width="3" stroke-linecap="round"/>
  <ellipse cx="24" cy="27" rx="15" ry="10" fill="#c8bdae"/><circle cx="38" cy="22" r="9.500" fill="#c8bdae"/>
  <circle cx="34" cy="11.500" r="6.500" fill="#d9cec1" stroke="#b0a596" stroke-width="1.200"/><circle cx="34" cy="11.500" r="3.200" fill="#f0c4b8"/>
  <circle cx="41" cy="27" r="2.400" fill="#f0a08c" opacity=".4"/><circle cx="47.500" cy="23.500" r="1.800" fill="#e58f7c"/>
  <circle cx="42" cy="20" r="2" fill="#2b2a33"/><circle cx="42.700" cy="19.300" r=".7" fill="#fff"/></svg>`;
// Le crocodile : l'adversaire du match amical. Souriant, jamais menaçant.
const croc = (size = 60) => `<svg class="croc" width="${Math.round(size * 1.7)}" height="${size}" viewBox="0 0 120 70" aria-hidden="true">
  <ellipse cx="56" cy="65" rx="40" ry="4" fill="#000" opacity=".08"/>
  <path d="M16 46C4 44 3 31 10 27" fill="none" stroke="#7fb98a" stroke-width="9" stroke-linecap="round"/>
  <rect x="30" y="50" width="11" height="14" rx="5" fill="#6fae7a"/><rect x="60" y="50" width="11" height="14" rx="5" fill="#6fae7a"/>
  <path d="M30 32l5-6 5 6M43 30l5-6 5 6M56 31l5-6 5 6" fill="#6fae7a"/>
  <ellipse cx="50" cy="44" rx="34" ry="15" fill="#8cc497"/><ellipse cx="50" cy="51" rx="25" ry="7" fill="#dcefd0"/>
  <rect x="68" y="31" width="46" height="20" rx="10" fill="#8cc497"/><circle cx="79" cy="29" r="8.500" fill="#8cc497"/>
  <path d="M84 44q14 7 27 0" fill="none" stroke="#4f8a5b" stroke-width="1.800" stroke-linecap="round"/>
  <path d="M91 47l2.200 3.200 2.200-2.600M100 48l2.200 3 2.200-3.200" fill="#fffaf0" stroke="#fffaf0" stroke-width=".6" stroke-linejoin="round"/>
  <circle cx="109" cy="36" r="1.100" fill="#4f8a5b"/><circle cx="90" cy="40" r="3" fill="#f0a08c" opacity=".4"/>
  <circle cx="81" cy="28" r="2.800" fill="#2b2a33"/><circle cx="82" cy="27" r="1" fill="#fff"/></svg>`;
// Décor de l'accueil : un coin de savane, discret, derrière l'éléphanteau.
// Bandeau de savane : une bande d'herbe réservée tout en bas de l'en-tête. Rien ne passe derrière le titre, la phrase
// d'accroche, l'éléphanteau ni le bouton des règles : le texte se lit sur un fond uni.
const SAVANNA = `<svg class="savanna" viewBox="0 0 800 34" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><circle cx="524" cy="20" r="13" fill="#f3cf7c" opacity=".7"/>
  <path d="M0 20q100-9 200-3t200-2t200 3t200-4v20H0z" fill="#dfe3bd"/>
  <g fill="#aebb8c"><path d="M60 26q1-13 7-18q0 10-3 18zM70 26q6-10 13-12q-4 8-9 12zM236 24q2-12 7-16q0 9-3 16zM246 24q5-9 12-10q-4 7-8 10zM392 25q1-13 7-18q0 10-3 18zM402 25q6-10 13-12q-4 8-9 12zM486 24q2-11 6-15q0 9-2 15zM700 25q1-13 7-18q0 10-3 18zM710 25q6-10 13-12q-4 8-9 12z"/></g></svg>`;
// Paire de défenses : la récompense d'un défi d'étape réussi.
// Les défenses, dessinées comme Pachy (16 décembre 2026) : ivoire, bord beige doux, un reflet. Pas encore gagnées : en pointillé.
const tusks = (size = 30, on = true) => `<svg class="tusks${on ? '' : ' off'}" width="${size}" height="${Math.round(size * 0.8)}" viewBox="0 0 40 32" aria-hidden="true"><path d="M12 3c-7 3-10 12-6 19 3 5 9 7 13 6-5-2-8-6-8-11 0-5 1-9 4-13z"/><path d="M28 3c7 3 10 12 6 19-3 5-9 7-13 6 5-2 8-6 8-11 0-5-1-9-4-13z"/>${on ? '<path class="sh" d="M9 9c-3 5-3 10 0 14M31 9c3 5 3 10 0 14"/>' : ''}</svg>`;
const PRINT = '<ellipse cx="13" cy="15" rx="9" ry="8.500" fill="currentColor"/><ellipse cx="5.500" cy="6.500" rx="2.300" ry="2.800" fill="currentColor"/><ellipse cx="10.500" cy="3.800" rx="2.300" ry="2.800" fill="currentColor"/><ellipse cx="15.800" cy="3.800" rx="2.300" ry="2.800" fill="currentColor"/><ellipse cx="20.700" cy="6.500" rx="2.300" ry="2.800" fill="currentColor"/>';
// Pictogramme d'allure : la même patte pour les trois pas, avec deux points (velours), deux traits (trotteuse), ou trois
// traits et une patte penchée (pressée). Jamais seul : le nom du pas est toujours écrit à côté.
const PAW36 = `<g transform="translate(12 1) scale(.923)">${PRINT}</g>`, DASH = 'fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"';
const ALLURE = { slow: `${PAW36}<circle cx="7" cy="20" r="1.6" fill="currentColor"/><circle cx="2.5" cy="16.5" r="1.2" fill="currentColor"/>`,
  mid: `${PAW36}<path d="M3 11h6M1 17h8" ${DASH}/>`, fast: `<g transform="rotate(16 24 13)">${PAW36}</g><path d="M2 7h8M0 13h10M3 19h7" ${DASH}/>` };
const allure = pace => `<svg class="allure" width="30" height="22" viewBox="0 0 36 26" aria-hidden="true">${ALLURE[pace] || ALLURE.mid}</svg>`;
// Piste d'empreintes : l'icône d'un pas du plan personnel. La même patte pour les trois pas, une empreinte par jour du
// plan : l'icône montre la vraie différence entre les pas (le nombre de jours), jamais une taille ni un rang.
// done : jours déjà passés, dessinés en plein ; au-delà de douze empreintes, le reste est écrit en chiffres.
const trail = (days, done = -1) => `<span class="trail" aria-hidden="true">${Array.from({ length: Math.min(days, 12) }, (_, i) => `<svg class="paw${done >= 0 && i >= done ? ' todo' : ''}" width="16" height="16" viewBox="0 0 26 26">${PRINT}</svg>`).join('')}${days > 12 ? `<span class="trailmore">+${days - 12}</span>` : ''}</span>`;
// Barre de progression : la trompe de l'éléphanteau s'allonge vers la touffe d'herbe. L'herbe frémit quand la trompe approche
// (classe near) et n'est plus là quand tout est fait (classe eaten).
const trunkBar = (pct, cls, label) => `<div class="trunk${pct >= 100 ? ' eaten' : pct >= 70 ? ' near' : ''}" role="progressbar" aria-label="${esc(label)}" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">${head(cls)}<div class="track"><span style="width:calc((100% - 12px) * ${pct / 100})">${TIP}</span></div>${GRASS}</div>`;
// Barre de séance : pas de zone claire. Le chemin qui reste est planté de touffes d'herbe (autant que de mots nouveaux du jour,
// une seule pour une séance de révisions, douze au plus), que la trompe avale en avançant ; la dernière est mangée à la fin.
const mealBar = (pct, cls, label, n) => {
  const k = Math.max(1, Math.min(n || 0, 12));
  const plants = Array.from({ length: k }, (_, i) => pct >= (i + 1 === k ? 100 : (i + 0.7) / k * 100) ? '' : GRASS.replace('class="grass"', `class="grass" style="left:${((i + 1) / k * 100).toFixed(1)}%"`)).join('');
  return `<div class="trunk meal${k > 8 ? ' many' : k > 5 ? ' some' : ''}" role="progressbar" aria-label="${esc(label)}" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">${calf(cls)}<div class="track"><span style="width:calc((100% - 12px) * ${pct / 100})">${TIP}</span>${plants}</div></div>`;
};

// ---------- Sons ----------

let voices = [], audioCtx = null;
const loadVoices = () => { try { voices = speechSynthesis.getVoices(); } catch { voices = []; } };
try { loadVoices(); speechSynthesis.addEventListener('voiceschanged', () => { loadVoices(); if (S.view === 'home' && !S.session && !S.locked) render(); /* porte fermée : pas de redessin, la saisie du code serait effacée */ }); } catch { /* pas de synthèse vocale */ }

// Choix de la voix : la langue du paquet d'abord (variante attendue, sinon une autre variante de la même langue),
// puis les voix de bonne qualité ; les voix fantaisie de certains systèmes sont écartées.
const ODD = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|deranged|hysterical|junior|ralph|fred|eddy|flo\b|grandma|grandpa|reed|rocko|sandy|shelley/i;
const FINE = /natural|neural|enhanced|premium|siri/i;
const vlang = v => (v.lang || '').replace('_', '-').toLowerCase();
// Les voix installées sur l'appareil passent avant les voix « en ligne » du navigateur, qui restent parfois muettes.
function voicesFor(lang) {
  const code = (VOICES[lang] || lang).toLowerCase();
  const score = v => (vlang(v) === code ? 8 : 0) + (v.localService ? 3 : 0) + (FINE.test(v.name) ? 2 : 0) + (v.default ? 1 : 0) - (ODD.test(v.name) ? 6 : 0);
  // Confidentialité : l'application ne choisit jamais une voix « en ligne », qui enverrait le mot lu à un service extérieur.
  return voices.filter(v => v.localService !== false && (vlang(v) === code || vlang(v).startsWith(lang + '-') || vlang(v) === lang)).sort((a, b) => score(b) - score(a));
}
const voiceFor = lang => voicesFor(lang)[0] || null;

// Messages brefs : affichés dans leur propre zone, sans redessiner l'écran, pour ne jamais effacer une réponse en cours d'écriture.
const toastBox = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'toasts' }));
function toast(text) { S.toast = text; toastBox.innerHTML = `<p class="toast" role="alert">${esc(text)}</p>`; setTimeout(() => { if (S.toast === text) { S.toast = null; toastBox.innerHTML = ''; } }, 5000); }

// Dit un texte dans la langue du paquet. Si la première voix ne démarre pas, on essaie la suivante, puis la voix
// par défaut de l'appareil : l'échec n'est annoncé qu'après ces essais.
function sayText(text, lang, { auto = false, rate = 0.9, onend = null } = {}) {
  const fail = () => { if (!auto) toast(t(voices.length && !voiceFor(lang) ? 'noVoice' : 'ttsSilent', LANG_NAMES[lang] || lang)); onend?.(); };
  try {
    if (!voices.length) loadVoices();
    const code = VOICES[lang] || lang, list = [...voicesFor(lang).slice(0, 2), null];
    let k = 0, settled = false;
    const attempt = () => {
      const v = list[k++], u = new SpeechSynthesisUtterance(text); let started = false;
      if (v) u.voice = v;
      u.lang = v?.lang?.replace('_', '-') || code; u.rate = rate;
      const next = () => {
        if (started || settled) return;
        if (k < list.length) { try { speechSynthesis.cancel(); } catch { /* rien à annuler */ } setTimeout(attempt, 80); } else { settled = true; fail(); }
      };
      u.onstart = () => { started = true; };
      u.onend = () => { if (started && !settled) { settled = true; onend?.(); } };
      u.onerror = e => { if (e.error === 'interrupted' || e.error === 'canceled') { if (started && !settled) { settled = true; onend?.(); } return; } next(); };
      setTimeout(next, 1800);                                  // certaines voix, ou certains cadres, restent muets sans le dire
      speechSynthesis.resume?.();
      speechSynthesis.speak(u);
    };
    if (speechSynthesis.speaking || speechSynthesis.pending) { speechSynthesis.cancel(); setTimeout(attempt, 80); }   // Chrome reste muet si « speak » suit « cancel » sans délai
    else attempt();                                            // sans délai : iOS n'accepte la voix que dans le geste de l'utilisateur
  } catch { fail(); }
}
// Lit le mot : fichier audio de la fiche s'il existe, sinon voix de l'appareil dans la langue du paquet.
function speak(card, lang, opts = {}) {
  // opts.say : une seule forme d'une fiche qui en a deux (« une serveuse ») ; le fichier audio de la fiche dit les deux.
  const tts = () => sayText(spoken(opts.say || card.word), lang, opts);
  if (card.audio && !opts.say) { try { new Audio(card.audio).play().catch(tts); } catch { tts(); } } else tts();
}
// Enregistrement de la voix de l'étudiant, pour qu'il se réécoute à côté du modèle. Rien n'est envoyé ni conservé :
// l'enregistrement vit dans la page et disparaît à l'étape suivante.
let rec = null, recBusy = false, recStream = null, recTimer = null;
const stopMic = () => { clearTimeout(recTimer); try { recStream?.getTracks().forEach(tr => tr.stop()); } catch { /* déjà arrêté */ } recStream = null; };
async function recStart() {
  if (rec || recBusy) return;                              // un double appui n'ouvre pas deux fois le micro
  recBusy = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true }), step = S.step;
    recStream = stream;
    if (!S.session || S.step !== step || S.view !== 'session') return stopMic();
    const r = new MediaRecorder(stream), chunks = [];
    r.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    r.onstop = () => {
      stopMic(); rec = null;
      if (S.step !== step || !S.session) return;
      S.local = { ...(S.local || {}), recording: false, phase: 1, rec: URL.createObjectURL(new Blob(chunks, { type: r.mimeType || 'audio/webm' })) };
      S.spoke = S.step; render(); sayText(S.step.activity.model, S.session.deck.lang, { auto: true });      // le modèle : la phrase entière
    };
    r.start(); rec = r; recTimer = setTimeout(() => { try { r.stop(); } catch { /* déjà arrêté */ } }, 30000);   // jamais plus de trente secondes
    S.local = { ...(S.local || {}), recording: true }; render();
  } catch { stopMic(); S.local = { ...(S.local || {}), noMic: true }; toast(t('micRefused')); }
  finally { recBusy = false; }
}
window.addEventListener('pagehide', () => { try { rec?.stop(); } catch { /* déjà arrêté */ } stopMic(); });
function dropRecording() { const r = rec; rec = null; try { r?.stop(); } catch { /* déjà arrêté */ } stopMic(); if (S.local?.rec) URL.revokeObjectURL(S.local.rec); }
// « Je ne peux pas écouter maintenant » : la session continue sans exercice d'écoute ni d'oral.
function cantListen() {
  const s = S.session, card = S.step.card; S.quiet = true; s.audio = false; dropRecording(); S.local = null;
  if (s.tour || s.challenge) return advance();
  S.step.activity = buildActivity(s.deck, card, boxOf(s.progress[card.id]) || 1, Math.random, { prefer: s.today, gate: true });
  toast(t('quietOn')); render();
}
// Ce que l'étudiant a commencé à écrire est gardé quand l'écran se redessine.
function keepInputs() { for (const el of app.querySelectorAll('[data-keep]')) S.local = { ...(S.local || {}), [el.dataset.keep]: el.value }; }
// L'appareil sait-il lire les mots de ce paquet ? (voix de la langue, ou un son joint à chaque fiche)
const canListen = deck => !S.quiet && (deck.cards.every(c => c.audio) || ('speechSynthesis' in window && !(voices.length && !voiceFor(deck.lang))));

// Chaque mot s'entend sans rien demander : à sa découverte, puis après chaque réponse (réglage « Prononciation automatique »).
function autoSpeak() { const c = S.step?.card; if (!S.voice || !c || !S.session || S.spoke === S.step || S.step.activity?.multi) return; S.spoke = S.step; speak(c, S.session.deck.lang, { auto: true }); }

function sfx(kind) {
  if (!S.sound) return;
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    audioCtx.resume?.();
    const t0 = audioCtx.currentTime + 0.01;
    // Une note : type d'onde, fréquence de départ et d'arrivée, début, durée, volume.
    const note = (type, f1, f2, at, dur, vol, cut = 6000) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain(), f = audioCtx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = cut; o.type = type;
      o.frequency.setValueAtTime(f1, t0 + at); o.frequency.exponentialRampToValueAtTime(f2, t0 + at + dur);
      g.gain.setValueAtTime(0.0001, t0 + at); g.gain.linearRampToValueAtTime(vol, t0 + at + Math.min(0.04, dur * 0.3));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
      o.connect(f); f.connect(g); g.connect(audioCtx.destination); o.start(t0 + at); o.stop(t0 + at + dur + 0.03);
    };
    if (kind === 'trumpet') { note('sawtooth', 196, 415, 0, 0.3, 0.15, 1500); note('sawtooth', 415, 330, 0.3, 0.42, 0.15, 1500); }   // barrissement
    else if (kind === 'steps') { note('triangle', 190, 95, 0, 0.14, 0.22, 900); note('triangle', 170, 85, 0.18, 0.16, 0.2, 900); }     // deux pas d'éléphant, doux
    else if (kind === 'birds') [[0, 2600, 3900, 0.09], [0.12, 3000, 4200, 0.08], [0.24, 2600, 3900, 0.09], [0.52, 3500, 2500, 0.12], [0.7, 3600, 4600, 0.07], [0.8, 3600, 4600, 0.07], [1.05, 2800, 4000, 0.1]]
      .forEach(([at, f1, f2, d]) => note('sine', f1, f2, at, d, 0.08));                                                               // chants d'oiseaux
    else note('sine', 620, 930, 0, 0.18, 0.1);
  } catch { /* son indisponible */ }
}

// ---------- Données ----------

async function load() {
  if (GATED && (await store.get('access')) === ACCESS) S.locked = false;      // cet appareil a déjà saisi le code en vigueur
  const set = (await store.get('settings')) || {};
  const sb = TEACHER ? await store.get('essai') : null;      // l'interface étudiant ignore toujours le mode essai
  S.sandbox = !!(sb && typeof sb === 'object' && sb.on === true); S.sbDays = S.sandbox && typeof sb.days === 'number' && Number.isFinite(sb.days) ? Math.max(0, Math.min(36500, sb.days)) : 0;
  S.measure = cleanMeasure(await store.get(mkey()));      // vitesse et réussite mesurées sur cet appareil (plan personnel)
  // Réglages relus du stockage : chacun retrouve son type et ses valeurs permises (une valeur forgée ne doit jamais atteindre la page).
  // num : seuls un nombre ou un texte se convertissent ; toute autre valeur (un grand entier forgé ferait planter « + ») vaut « rien ».
  const num = v => (typeof v === 'number' || typeof v === 'string' ? Number(v) : NaN), oneOf = (v, list, d) => (list.includes(v) ? v : d), rem = set.remind && typeof set.remind === 'object' ? set.remind : {};
  const remDaysIn = Array.isArray(rem.days) ? rem.days.filter(x => typeof x === 'string' && x.length <= 10).slice(0, 7) : typeof rem.days === 'string' && rem.days.length <= 20 ? rem.days : 'daily';
  Object.assign(S, { sense: oneOf(set.sense, ['auto', 'target', 'own'], 'auto'), lang: oneOf(set.lang, ['auto', ...Object.keys(LANG_NAMES)], 'auto'), minutes: oneOf(num(set.minutes), [3, 5, 10, 15], 5), maxNew: oneOf(num(set.maxNew), [3, 5, 8], 3), help: oneOf(set.help, ['none', ...Object.keys(LANG_NAMES)], 'fr'), sound: set.sound !== false, voice: set.voice !== false, remind: { time: typeof rem.time === 'string' && /^\d\d:\d\d$/.test(rem.time) ? rem.time : '18:00', days: remDaysIn }, savedAt: Number.isFinite(num(set.savedAt)) ? num(set.savedAt) : 0, langs: langList(set.langs), langsAsked: langList(set.langsAsked), langsOther: set.langsOther === true, done: doneList(set.done), noDemo: set.noDemo === true });
  // Accueil de Pachy : une animation à la première ouverture du jour, jamais dans l'espace enseignant, jamais si l'appareil
  // demande moins d'animations. Le sac des animations reste sur l'appareil, hors de la sauvegarde ; il ne dépend d'aucun résultat.
  if (!TEACHER && !reduced()) { const g = await store.get('pachy'), was = g && typeof g === 'object' && !Array.isArray(g) ? g : {}; if (was.day !== localDay()) S.helloDue = was; }
  const saved = (await store.get('decks')) || [];
  // Un paquet abîmé dans le stockage ne doit pas empêcher les autres de s'ouvrir : il est laissé de côté.
  S.decks = (Array.isArray(saved) ? saved : []).flatMap(d => { try { return d && typeof d === 'object' ? [prepare(d)] : []; } catch (e) { console.error(e); return []; } });
  // Appareil sans paquet : la démonstration arrive, sauf si l'étudiant a lui-même vidé sa liste (elle ne revient pas à chaque ouverture).
  if (!S.decks.length && !S.noDemo) { S.decks = [demoDeck()]; await saveDecks(); }
  // Démonstration d'une ancienne version (aucune image, autre nombre de fiches) : remplacée par l'actuelle. Les mots
  // communs gardent leur progression ; un paquet de démonstration que l'enseignant a illustré, renommé ou modifié n'est pas touché.
  else {
    // Garde-fou (relecture de sécurité, 15a) : toutes les anciennes démonstrations n'avaient que des mots de l'actuelle. Un paquet où
    // un seul mot a été réécrit est donc un travail de l'enseignant, et il n'est jamais remplacé.
    const fresh = demoDeck(), words = new Set(fresh.cards.map(c => c.word));
    const i = S.decks.findIndex(d => d.demo === true && d.id === fresh.id && Array.isArray(d.cards) && !d.cards.some(c => c.image) && d.cards.length !== fresh.cards.length && d.cards.every(c => words.has(c?.word)));
    if (i >= 0) {
      // L'identifiant d'une fiche dépend de sa définition : la progression est reportée mot par mot, dans les deux rangements.
      const old = S.decks[i].cards, byWord = new Map(fresh.cards.map(c => [c.word, c.id]));
      for (const key of ['progress:', 'essai:']) {
        const P = cleanProgress(await store.get(key + fresh.id)); let moved = false;
        for (const c of Array.isArray(old) ? old : []) { const from = String(c?.id ?? ''), to = byWord.get(c?.word); if (to && to !== from && !from.startsWith('_') && Object.hasOwn(P, from) && !Object.hasOwn(P, to)) { P[to] = P[from]; delete P[from]; moved = true; } }
        if (moved) await store.set(key + fresh.id, P);
      }
      S.decks[i] = fresh; await saveDecks();
    }
  }
  // Sous-lot E1 : la démonstration porte six jours conseillés, pour que tout visiteur voie le positionnement et « Ton plan ». Celle
  // d'un appareil qui l'avait déjà les reçoit si ses fiches sont intactes ; une démonstration modifiée par l'enseignant n'est pas touchée.
  // Image par forme : la démonstration d'un appareil qui l'avait déjà reçoit la seconde image (la serveuse), si ses fiches sont
  // intactes par ailleurs ; une démonstration modifiée par l'enseignant n'est pas touchée.
  { const fresh = demoDeck(), old = S.decks.find(d => d.demo === true && d.id === fresh.id);
    const add = old ? fresh.cards.filter(c => c.image2).map(c => [c, old.cards.find(o => o.id === c.id && o.word === c.word && o.image === c.image && !o.image2)]).filter(([, o]) => o) : [];
    if (add.length) { for (const [c, o] of add) o.image2 = c.image2; if (pristineDemo(old)) await saveDecks(); else for (const [, o] of add) delete o.image2; } }
  { const fresh = demoDeck(), old = S.decks.find(d => d.demo === true && d.id === fresh.id && !d.days && pristineDemo(d)); if (old) { old.days = fresh.days; await saveDecks(); } }
  for (const d of S.decks) S.progress[d.id] = cleanProgress(await store.get(pkey(d.id)));     // état reconstruit champ par champ : rien de forgé n'atteint l'écran
  S.done = S.done.filter(id => S.decks.some(d => d.id === id));      // un paquet retiré puis rouvert par son lien revient comme un paquet neuf, jamais « fini »
  // Lien de partage : « …/?paquet=logement-a2 » ouvre le fichier paquets/logement-a2.json rangé à côté de l'application
  // L'étudiant n'a rien d'autre à faire que d'ouvrir le lien. Seul le dossier paquets/ du site est lu, en JSON strict.
  const ref = new URLSearchParams(location.search).get('paquet');
  if (ref) {
    try {
      const plain = ref.replace(/\.json$/i, '').replace(/[^\w.-]/g, '');
      let res = await fetch(`paquets/${plain}.json`);                 // seulement le dossier du site : un lien ne peut pas charger un paquet venu d'ailleurs
      if (!res.ok && slug(ref.replace(/\.json$/i, '')) !== plain) res = await fetch(`paquets/${slug(ref.replace(/\.json$/i, ''))}.json`);   // lien tapé avec des accents ou des majuscules
      if (!res.ok) throw new Error('link');
      const deck = deckFromJSON(JSON.stringify(await res.json()), undefined, undefined, true);      // JSON strict : un fichier qui serait aussi lisible comme un script est refusé
      S.progress[deck.id] ??= cleanProgress(await store.get(pkey(deck.id)));      // la progression d'abord : un redessin entre les deux ne doit jamais trouver un paquet sans elle
      await hardenImages(deck); keepDoubts(deck);
      myName(deck); markOpen(deck.id);
      S.decks = [...S.decks.filter(d => d.id !== deck.id && !(pristineDemo(d) && !S.sandbox && !Object.keys(S.progress[d.id] || {}).filter(k => !k.startsWith('_')).length)), deck];
      await saveDecks(); S.notice = { text: t(isDone(deck.id) ? 'finLink' : 'opened', deck.name) }; S.finOpen = isDone(deck.id);      // un lien ne relance pas un paquet fini : il dit où le reprendre
    } catch { S.notice = { bad: true, text: t('errLink') }; }
  }
  if (TEACHER) S.tuto = cleanTuto(await store.get('tuto'));      // pas à pas en cours : relu champ par champ
  if (TEACHER && location.hash !== '#accueil') S.view = location.hash === '#defis' ? 'defis' : 'teacher';
}
// Démonstration intacte : exactement les fiches livrées avec l'application. Seule celle-là peut être retirée d'office
// quand un autre paquet arrive ; une démonstration que l'enseignant a illustrée, classée ou modifiée est son travail.
let demoCards = null;
const pristineDemo = d => { if (!d?.demo) return false; try { demoCards ??= JSON.stringify(serialize(demoDeck()).cards); return JSON.stringify(serialize(d).cards) === demoCards; } catch { return false; } };
// Un paquet réimporté remplace le paquet de même identifiant. Les doutes notés par l'enseignant ne sont pas dans le
// fichier exporté : ils sont repris de l'ancienne fiche de même identifiant, pour ne pas disparaître en silence.
function keepDoubts(deck) {
  const old = S.decks.find(d => d.id === deck.id); if (!old?.byId) return;
  for (const c of deck.cards) if (!c.doubt && Object.hasOwn(old.byId, c.id) && typeof old.byId[c.id].doubt === 'string') c.doubt = old.byId[c.id].doubt;
  // Une note déjà confirmée ici le reste si le fichier la redonne à l'identique (le fichier seul ne confirme rien dans l'espace enseignant).
  // Même fiche, même mot, même sens ET même langue de paquet : une note ne suit pas une fiche qui a changé.
  const sameNote = (x, y) => ['lang', 'word', 'right', 'partial', 'same', 'other', 'alt'].every(k => x[k] === y[k]);
  for (const c of deck.cards) if (c.falseFriend && old.lang === deck.lang && Object.hasOwn(old.byId, c.id) && old.byId[c.id].word === c.word && old.byId[c.id].definition === c.definition) for (const f of c.falseFriend) if ((old.byId[c.id].falseFriend || []).some(o => o.checked === true && sameNote(o, f))) f.checked = true;
  // De même pour la case « le pronom reste après le verbe » : confirmée ici, elle le reste si le fichier la propose encore pour le même mot.
  for (const c of deck.cards) if (c.tonic === 'ask' && old.lang === deck.lang && Object.hasOwn(old.byId, c.id) && old.byId[c.id].word === c.word && old.byId[c.id].tonic === true) c.tonic = true;
}
const saveDecks = () => store.set('decks', S.decks.map(serialize));
const saveSettings = () => store.set('settings', { sense: S.sense, lang: S.lang, minutes: S.minutes, maxNew: S.maxNew, help: S.help, sound: S.sound, voice: S.voice, remind: S.remind, savedAt: S.savedAt, langs: S.langs, langsAsked: S.langsAsked, langsOther: S.langsOther, done: S.done, noDemo: S.noDemo });
// « Autres langues que je parle » : une liste courte de codes ou de noms de langue, relue champ par champ.
function langList(v) { return [...new Set((Array.isArray(v) ? v.slice(-400) : []).map(friendLang).filter(Boolean))].slice(-60); }      // les soixante dernières : une langue nouvelle n'est jamais refusée
// Mode essai (espace enseignant seulement) : la progression d'essai est rangée sous une autre clé que la vraie.
// Tant qu'il est actif, rien de ce que fait l'application ne lit ni n'écrit la vraie progression.
const pkey = id => (S.sandbox ? 'essai:' : 'progress:') + id;
const saveProgress = id => (id === '~mix' ? Promise.all((S.session?.deck?.mixed || []).filter(x => S.progress[x]).map(x => store.set(pkey(x), S.progress[x]))) : store.set(pkey(id), S.progress[id]));      // révision mélangée : chaque paquet garde la sienne
const saveSandbox = () => store.set('essai', { on: S.sandbox, days: S.sbDays });
// Mesure locale du plan personnel (durée d'une étape, part de premières réponses justes). Comme la progression, celle du
// mode essai est rangée à part : un enseignant qui teste ne fausse pas sa propre mesure.
const mkey = () => (S.sandbox ? 'mesure-essai' : 'mesure');
const saveMeasure = () => store.set(mkey(), S.measure);
// Un seul changement à la fois : pendant un basculement, un saut dans le temps ou une remise à zéro, aucun autre geste
// n'est accepté (sbBusy). Sans ce verrou, deux gestes rapprochés pourraient écrire des essais sous la clé de la vraie progression.
let sbBusy = false;
// Progression d'un paquet qui arrive (import) : lue sous la clé du mode en cours, et seulement si le mode n'a pas changé pendant la lecture.
async function ensureProgress(id) {
  for (let i = 0; i < 50; i++) {
    while (sbBusy) await new Promise(r => setTimeout(r, 20));
    const mode = S.sandbox, P = cleanProgress(await store.get(pkey(id)));
    if (mode === S.sandbox && !sbBusy) { S.progress[id] ??= P; return; }
  }
  S.progress[id] ??= {};
}
async function setSandbox(on) {
  if (!TEACHER || S.locked || sbBusy || S.sandbox === !!on) return;
  sbBusy = true;
  try {
    stopRace(); dropRecording();
    if (S.session && !S.session.challenge) await saveProgress(S.session.deck.id);      // sous la clé du mode que l'on quitte
    await saveMeasure();                                                              // la mesure aussi, avant de changer de clé
    S.session = null;
    const P = {}, M = cleanMeasure(await store.get(on ? 'mesure-essai' : 'mesure'));
    for (const d of S.decks) P[d.id] = cleanProgress(await store.get((on ? 'essai:' : 'progress:') + d.id));
    // Le drapeau et la progression changent ensemble, sans attente entre les deux : pkey() ne voit jamais un état mixte.
    Object.assign(S, { sandbox: !!on, progress: P, measure: M, pendingBackup: null, confirmReset: null, confirmSb: false, notice: null, view: on ? 'home' : 'teacher' });
    // Un paquet importé pendant le basculement n'était pas dans la boucle : sa progression est lue maintenant.
    for (let again = true; again;) { again = false; for (const d of S.decks) if (!S.progress[d.id]) { S.progress[d.id] = cleanProgress(await store.get(pkey(d.id))); again = true; } }
    await saveSandbox();
  } finally { sbBusy = false; }
  window.scrollTo?.(0, 0); render();
}
// Avancer le temps : days = 1 ou 7 ; days = 0 : jusqu'à la prochaine révision, tous paquets confondus (un jour si rien n'attend).
async function sandboxSkip(days) {
  if (!TEACHER || !S.sandbox || sbBusy || ![0, 1, 7].includes(days)) return;
  if (S.sbDays >= 36500) return;      // cent ans d'avance : au-delà, les dates n'auraient plus de sens
  const DAY = 86400000, now = Date.now();
  let ms = days * DAY;
  sbBusy = true;
  try {
  if (!days) { const waits = S.decks.map(d => nextDueIn(S.progress[d.id], now)).filter(x => x > 0); ms = waits.length ? Math.min(...waits) + 60000 : DAY; }
  if (S.session && !S.session.challenge) S.session = null;
  for (const d of S.decks) { S.progress[d.id] = cleanProgress(shiftProgress(S.progress[d.id], ms)); await store.set('essai:' + d.id, S.progress[d.id]); }      // clé d'essai écrite en dur : jamais la vraie
  S.sbDays = Math.min(36500, Math.round((S.sbDays + ms / DAY) * 10) / 10); await saveSandbox();
  } finally { sbBusy = false; }
  S.confirmSb = false; S.notice = { text: t('sbSkipped', String(Math.round(ms / DAY * 10) / 10).replace('.', uiLang() === 'en' ? '.' : ',')) }; S.view = 'home'; render();
}
async function sandboxReset() {
  if (!TEACHER || !S.sandbox || sbBusy) return;
  sbBusy = true;
  try {
    S.session = null;
    for (const d of S.decks) { S.progress[d.id] = {}; await store.set('essai:' + d.id, {}); }      // clé d'essai écrite en dur : jamais la vraie
    S.sbDays = 0; S.confirmSb = false; await saveSandbox();
    S.measure = emptyMeasure(); await store.set('mesure-essai', S.measure);      // clé d'essai écrite en dur, comme la progression
  } finally { sbBusy = false; }
  S.notice = { text: t('sbResetDone') }; S.view = 'home'; render();
}
// Bandeau du mode essai : toujours visible, pour qu'on ne confonde jamais un essai avec la vraie progression.
function sandboxBar(full) {
  if (!full) return `<p class="sandbox mini" role="status"><b>${t('sbOn')}</b> <button type="button" class="link" data-action="sb-off">${t('sbQuit')}</button></p>`;
  return `<section class="sandbox" aria-label="${t('sbOn')}"><p><b>${t('sbOn')}</b> ${t('sbExplain')}${S.sbDays ? ` <span class="meta">${t('sbDays', esc(String(S.sbDays)).replace('.', uiLang() === 'en' ? '.' : ','))}</span>` : ''}</p>
    <p class="sblabel" id="sbskip">${t('sbSkip')}</p>
    <div class="row" role="group" aria-labelledby="sbskip"><button type="button" class="secondary small" data-action="sb-skip" data-days="0">${t('sbNext')}</button>
      <button type="button" class="secondary small" data-action="sb-skip" data-days="1">${t('sbDay')}</button>
      <button type="button" class="secondary small" data-action="sb-skip" data-days="7">${t('sbWeek')}</button></div>
    <div class="row">${S.confirmSb ? `<button type="button" class="link danger" data-action="sb-reset-yes">${t('sbResetSure')}</button>` : `<button type="button" class="link" data-action="sb-reset">${t('sbReset')}</button>`}
      <button type="button" class="link" data-action="sb-off">${t('sbQuit')}</button></div></section>`;
}

// Langue des traductions affichées pour un paquet, selon le réglage de l'étudiant et ce que le paquet contient.
// A1 et A2 : le sens est d'abord donné dans la langue de l'étudiant. Une définition en langue apprise y coûte un effort de lecture de plus,
// et les gloses en langue première font apprendre davantage de mots (méta-analyse de Yanagisawa, Webb et Uchihara, 2020). À partir du B1,
// la définition vient d'abord. L'étudiant peut toujours choisir (réglages).
function setHelp(deck) {
  deck.help = helpFor(deck);
  const all = !!deck.help && deck.cards.every(c => gloss(c, deck.help));
  senseFirst(all && (S.sense === 'own' || (S.sense === 'auto' && ['A1', 'A2'].includes(deck.level)))); return deck.help;
}
function helpFor(deck) {
  if (S.help === 'none') return null;
  return deck.helpLangs.includes(S.help) ? S.help : deck.helpLangs.includes('*') ? '*' : null;
}

// ---------- Accueil ----------

// Le troupeau : un éléphanteau naît à la première réussite sur un mot (pas à sa découverte) et grandit de la boîte 1 à la boîte 5.
// La prairie montre les éléphants de l'étape en cours : dix au plus, assez grands pour qu'on voie leur âge.
function prairie(d, s, hop = [], sleeping = false, link = false) {
  const [from, to] = s.stage.bounds[s.stage.index - 1], ids = new Set(d.cards.slice(from, to).map(c => c.id));
  const sizes = link ? [0, 36, 40, 45, 50, 55] : [0, 46, 52, 58, 64, 70], mine = s.animals.filter(a => ids.has(a.id));
  const herd = mine.map(a => `<span class="ele${hop.includes(a.id) ? ' hop' : ''}">${mascot(sizes[a.box], sleeping ? 'sleep' : 'idle', a.box)}</span>`).join('');
  const inside = herd || `<span class="hintline">${t('emptyStage')}</span>`;
  if (link) return `<button type="button" class="prairie" data-action="herd" data-id="${d.id}" aria-label="${esc(t('herdBtn', s.animals.length) + '. ' + t('stageAria', s.stage.index, s.stage.count, s.stage.seen, s.stage.size))}">${inside}</button>`;
  return `<div class="prairie" role="img" aria-label="${esc(t('stageAria', s.stage.index, s.stage.count, s.stage.seen, s.stage.size))}">${inside}</div>`;
}

// Défi d'étape : proposé quand tous les mots d'une étape ont été découverts un jour précédent.
// C'est une révision espacée : le jour même de la découverte, il serait trop facile pour servir la mémoire.
// Où en est le défi : ouvert, ou ce qu'il manque pour l'ouvrir. Le but reste toujours visible.
function challengeLine(d, P, part = '') {
  const st = stageOf(d, P), done = P._stages || {}, won = Object.keys(done).length, open = pendingStage(d, P);
  const next = Array.from({ length: st.count }, (_, i) => i + 1).find(i => !done[i]);
  let line = '';
  if (open) line = `<button class="secondary challenge" data-action="challenge" data-id="${d.id}" data-stage="${open}">${tusks(26)}<span>${t('challengeBtn', open)}</span></button>`;
  else if (next) {
    const [a, b] = st.bounds[next - 1], left = d.cards.slice(a, b).filter(c => isNew(P[c.id])).length;
    line = `<p class="chlock" title="${esc(left ? t('chLockedNew', next, left) : t('chLockedNight', next))}">${tusks(22, false)}<span>${left ? tn('chShortNew', left) : t('chShortNight')}</span></p>`;
  }
  if (part === 'lock') return open ? '' : line;
  return `${part === 'rest' && !open ? '' : line}${won ? `<p class="tuskrow" aria-label="${t('tusksLine', won, st.count)}">${Array.from({ length: Math.min(won, 12) }, () => tusks(20)).join('')}<span>${t('tusksLine', won, st.count)}</span></p>` : ''}`;
}
function pendingStage(d, P) {
  const st = stageOf(d, P), done = P._stages || {}, today = new Date(Date.now()).setHours(0, 0, 0, 0);
  for (let i = 0; i < st.count; i++) {
    if (done[i + 1]) continue;
    const [a, b] = st.bounds[i];
    return d.cards.slice(a, b).every(c => !isNew(P[c.id]) && (P[c.id].born || 0) < today) ? i + 1 : 0;
  }
  return 0;
}

// ---------- Plan personnel ----------
// Premier temps (version 15b) : le plan vaut pour les paquets auxquels l'enseignant a conseillé un nombre de jours.
// Les autres paquets gardent le frein, et les trois pattes y règlent le nombre de mots nouveaux par séance (3, 5 ou 8),
// jusqu'à l'extension du plan à toutes les listes. Ce réglage est rangé par paquet, sous « _new » dans sa progression :
// un pas posé sur une carte ne vaut que pour elle. L'ancien réglage commun (« Appétit du jour ») sert de valeur de départ.
const planned = d => !!d?.days;
// Jours du rappel : ceux que l'étudiant a cochés ; tant qu'il n'a rien choisi, les jours conseillés (tous avec un plan, un sur deux sinon).
const myDays = () => remDays(S.remind.days, live().some(planned));
// Une liste est commencée dès qu'une fiche a été vue ou qu'un plan existe : c'est alors seulement qu'il y a quelque chose à effacer.
// ---------- Paquets finis (page de l'étudiant) ----------
// « Fini » est une liste d'identifiants rangée dans les réglages, pas une marque dans la progression : le nettoyage de la
// progression (cleanProgress) ne garde que les marques qu'il connaît, et « Recommencer à zéro » vide tout. Rien n'est effacé :
// le paquet et sa progression restent tels quels. L'espace enseignant ignore cette liste (il montre toujours tous les paquets).
const doneList = v => [...new Set((Array.isArray(v) ? v.slice(-400) : []).map(safeKey).filter(Boolean))].slice(-200);
const isDone = id => !TEACHER && S.done.includes(id);
const live = () => (TEACHER ? S.decks : S.decks.filter(d => !S.done.includes(d.id)));      // les paquets en cours : seuls à compter dans les séances, les rappels et les révisions
// Le dernier paquet ouvert (ou importé) d'abord (24 décembre 2026) ; un paquet jamais ouvert garde sa place, à la suite.
const openedAt = d => +S.progress[d.id]?._open?.at || 0;
const recent = () => live().map((d, i) => ({ d, i })).sort((a, b) => openedAt(b.d) - openedAt(a.d) || a.i - b.i).map(x => x.d);
// Le nom donné par l'étudiant survit à la réouverture du même paquet (lien de partage, fichier reçu de nouveau).
function myName(deck) { const D = TEACHER ? 0 : adviseDays(S.progress[deck.id]?._days?.n); if (D && !deck.days) deck.days = D; const n = TEACHER ? '' : S.progress[deck.id]?._name?.name; if (n) deck.name = n; }
function markOpen(id) { const P = S.progress[id]; if (P) { P._open = { at: Date.now() }; saveProgress(id); } }
const started = id => { const P = S.progress[id] || {}; return !!P._plan || Object.keys(P).some(k => !k.startsWith('_')); };
const resetLink = (d, label) => (S.confirmReset === d.id
  ? `<button class="link danger" data-action="reset-yes" data-id="${d.id}">${t('resetSure')}</button>`
  : `<button class="link" data-action="reset" data-id="${d.id}">${label}</button>`);
const NEW_BY_PACE = { slow: 3, mid: 5, fast: 8 };
const newFor = id => { const n = Object.hasOwn(S.progress, id) ? S.progress[id]?._new?.n : 0; return [3, 5, 8].includes(n) ? n : [3, 5, 8].includes(S.maxNew) ? S.maxNew : 3; };
// Étapes d'un mot nouveau : 3 avec l'écran de découverte ; 1 quand les mots ont été vus en classe ; 2 au niveau A1, où
// l'étudiant choisit le mot avant de l'écrire.
const perNew = d => (d.seen === true ? (d.level === 'A1' ? 2 : 1) : 3);
// Une autre liste qui attend aujourd'hui (la plus chargée) : proposée quand le paquet en cours est fini pour la journée.
function nextList(id) {
  let best = null; const now = Date.now();
  for (const o of S.decks) {
    const P = S.progress[o.id]; if (o.id === id || !P) continue;
    let n = 0;
    if (planned(o)) { const T = P._plan ? ensureDay(o) : null; n = T && !T.complete ? T.revLeft + T.freshLeft : 0; } else n = o.cards.filter(c => isDue(P[c.id], now)).length;
    if (n > (best?.n || 0)) best = { deck: o, n };
  }
  return best;
}
// Arrête le programme du jour à la première visite de la journée, puis le relit : il ne bouge plus si l'étudiant
// travaille en deux fois.
function ensureDay(d) {
  const P = S.progress[d.id], plan = P?._plan; if (!planned(d) || !plan) return null;
  const T = planToday(d, P, plan);
  if (plan.day !== T.d) { Object.assign(plan, T.snap); saveProgress(d.id); }
  return T;
}
// Les trois pas d'un paquet : durée totale, jours qui restent, minutes par jour. Au premier choix, le calcul porte sur
// tous les mots ; ensuite, sur ce qu'il reste, à partir de la vraie progression.
// Version 15c : au premier choix, le calcul part de la progression réelle. Les mots prouvés « déjà sus » au test de
// positionnement ne sont donc plus des mots à découvrir : le plan se calcule sur les mots restants.
function planOption(d, P, pace, total, now = Date.now()) {
  const plan = P._plan || null, R = ratesFor(d), dNow = plan ? Math.max(0, dayIndex(plan.start, now)) : 0;
  const sim = outlook(d, P, plan || startPlan(pace, total, now), now, { ok: R.ok, perNew: perNew(d), days: total, mark: plan ? 0 : pace === OWN ? total : d.days });
  return { pace, total, left: plan ? Math.max(1, total - dNow) : total, min: minutes(sim.avg, R.sec), peak: minutes(sim.max, R.sec), seen: sim.seen, again: sim.again };
}
const planOptions = (d, P, now = Date.now()) => paceDays(d.days).map(([pace, total]) => planOption(d, P, pace, total, now));
// Vitesse de départ, tant que rien n'est mesuré sur l'appareil : écrire un mot prend plus de temps que le choisir. Vingt
// secondes par étape pour un paquet « mots déjà vus en classe » (première question écrite), quinze sinon. Choix de
// conception (aucune étude ne fixe ce chiffre) ; la mesure de l'appareil le remplace dès dix étapes.
const startSec = d => (d?.seen === true ? 20 : 15);
const ratesFor = d => { const R = rates(S.measure); return R.timed ? R : { ...R, sec: startSec(d) }; };
// Révisions que les autres paquets demanderont pendant ce plan, en minutes par jour : elles se font depuis leur carte.
function otherReviews(d, now = Date.now()) {
  const R = rates(S.measure), until = now + d.days * DAY; let n = 0;
  for (const o of live()) if (o.id !== d.id) for (const c of o.cards) { const st = S.progress[o.id]?.[c.id]; if (!isNew(st) && (!st.fsrs || st.fsrs.due <= until)) n++; }
  const m = n * (2 - R.ok) / d.days * R.sec / 60;
  return m >= 1 ? Math.round(m) : 0;
}
function openPlan(id, own = false) {
  if (isDone(id)) return;
  const deck = S.decks.find(d => d.id === id && planned(d)); if (!deck || !S.progress[id]) return;
  S.planId = id; S.view = 'plan'; S.notice = null; S.ownDays = own ? Math.min(deck.days, 3) : 0; S.session = null;
  S.planOpts = { id, list: planOptions(deck, S.progress[id]) };      // les trois pas sont calculés une fois par ouverture de l'écran, pas à chaque geste
  window.scrollTo?.(0, 0); render();
}
// days : jours choisis par l'étudiant pour le pas « own » (« J'ai moins de jours »), comptés à partir d'aujourd'hui.
function choosePace(id, pace, days = 0, quiet = false) {
  const d = S.decks.find(x => x.id === id), P = S.progress[id]; if (!d || !planned(d) || !P || !(PACES.includes(pace) || pace === OWN)) return;
  const now = Date.now(), plan = P._plan, dNow = plan ? Math.max(0, dayIndex(plan.start, now)) : 0;
  const n = Math.round(Math.min(d.days, Math.max(0, +days || 0)));
  const o = pace === OWN ? (n >= 1 ? planOption(d, P, OWN, dNow + n, now) : null) : (one => one ? planOption(d, P, pace, one[1], now) : null)(paceDays(d.days).find(([x]) => x === pace)); if (!o) return;
  S.planOpts = null; S.ownDays = 0;
  if (!plan) { P._plan = startPlan(pace, o.total, now, o.min); saveProgress(id); return startSession(id); }      // premier choix : la première journée commence
  // Changement de pas : le premier jour ne bouge pas, la durée devient celle du nouveau pas. Le programme du jour est
  // refait, sauf si la journée est déjà faite : elle le reste, et le nouveau pas vaut à partir de demain.
  const T = ensureDay(d);
  Object.assign(plan, { pace, days: Math.min(PLAN_DAYS.long, o.total), est: o.min, ack: missedNow(plan, dNow) }); if (!T?.complete) plan.day = -1;
  if (o.total - 1 > dNow) plan.recap = -1;      // la fin du plan recule : la reprise générale aura lieu à la nouvelle fin
  saveProgress(id); S.view = 'home';
  // Depuis la carte (quiet) : aucune annonce de minutes. Un ancien message sur le plan serait faux et s'efface ; une alerte (import, fiches à compléter) reste.
  if (!quiet) { S.notice = { text: t('plNow', o.left, o.min) }; window.scrollTo?.(0, 0); } else if (S.notice && !S.notice.bad && !S.notice.sort) S.notice = null;
  render();
}

// ---------- « Déjà su » : test de positionnement avant le premier choix du pas (version 15c) ----------
// L'étudiant coche les mots qu'il pense déjà savoir écrire ; chacun reçoit aussitôt une question écrite (Placement).
// Rien n'est obligatoire : il peut passer, et le plan se calcule alors sur tous les mots.
// Paquet sans jours conseillés (décision du 19 décembre 2026) : l'étudiant choisit lui-même son délai, avec une durée recommandée et des
// bornes ; positionnement et plan suivent, comme pour les autres paquets. Il peut préférer des séances libres. Durée recommandée : un
// choix pratique, environ huit mots nouveaux par jour dans la première moitié du plan.
const wiseDays = d => Math.min(PLAN_DAYS.max, Math.max(PLAN_DAYS.min, Math.ceil(d.cards.length / 4)));
const wantsDelay = d => !TEACHER && !planned(d) && !!S.progress[d.id] && !started(d.id) && !S.progress[d.id]._free && d.cards.length >= 8;
function openDelay(id) { const d = S.decks.find(x => x.id === id); if (!d || planned(d) || TEACHER || isDone(id)) return; S.delay = { id, n: wiseDays(d) }; S.view = 'delay'; S.notice = null; window.scrollTo?.(0, 0); render(); }
function delayView() {
  const d = S.decks.find(x => x.id === S.delay.id), n = S.delay.n, best = wiseDays(d), a = Math.ceil(d.cards.length / Math.ceil(n / 2));
  return `<button class="link" data-action="home">← ${t('back')}</button><h1>${t('dlTitle')}</h1><p class="lead" lang="${d.lang}">${esc(d.name)} · ${tn('finWords', d.cards.length)}</p>
    <section class="card ownbox"><div class="stepper"><button type="button" class="secondary" data-action="delay-step" data-v="-1" aria-label="${esc(t('plOwnLess'))}"${n <= PLAN_DAYS.min ? ' disabled' : ''}>−</button><b class="ownn" aria-live="polite">${t('plOwnN', n)}</b><button type="button" class="secondary" data-action="delay-step" data-v="1" aria-label="${esc(t('plOwnMore'))}"${n >= PLAN_DAYS.max ? ' disabled' : ''}>+</button></div>
      <p class="ownsays">${t('dlSays', a)}</p><p class="pacenote">${n < best ? t('dlShort', best) : t('dlBest', best)}</p>
      <button class="primary" data-action="delay-go">${t('dlGo')}</button><button class="link" data-action="delay-free">${t('dlFree')}</button></section>`;
}
function delayGo(free) {
  const d = S.decks.find(x => x.id === S.delay?.id), P = d && S.progress[d.id]; if (!P || planned(d)) return;
  if (free) { P._free = { on: 1 }; saveProgress(d.id); S.delay = null; return startSession(d.id); }
  const n = adviseDays(S.delay.n); if (!n) return; P._days = { n }; d.days = n; saveProgress(d.id); saveDecks(); S.delay = null; openPlace(d.id);
}
// ---------- Réviser plusieurs paquets ensemble (24 décembre 2026) ----------
// Un paquet virtuel : les fiches à revoir aujourd'hui, venues de plusieurs paquets de la même langue. Chaque réponse s'enregistre dans
// la progression du paquet d'origine : le calendrier de chaque mot reste le sien. Aucun mot nouveau, aucune révision avancée.
const MIX = '~mix', MIX_MAX = 60;
const mixDue = d => { const P = S.progress[d.id]; return P ? d.cards.filter(c => isDue(P[c.id], dayEnd(Date.now()))) : []; };
const mixDecks = () => live().filter(d => S.progress[d.id] && started(d.id) && d.cards.some(c => !isNew(S.progress[d.id][c.id])));
const mixOffer = () => { const by = {}; for (const d of mixDecks()) (by[d.lang] ??= []).push(d); return Object.values(by).filter(L => L.length > 1).sort((a, b) => b.length - a.length)[0] || []; };
function openMix() { const L = mixOffer(); if (L.length < 2 || TEACHER) return; S.mix = { ids: L.filter(d => mixDue(d).length).map(d => d.id) }; S.view = 'mix'; S.notice = null; window.scrollTo?.(0, 0); render(); }
function mixView() {
  const L = mixOffer(), on = new Set(S.mix.ids), n = L.filter(d => on.has(d.id)).reduce((k, d) => k + mixDue(d).length, 0);
  return `<button class="link" data-action="home">← ${t('back')}</button><h1>${t('mxTitle')}</h1><p class="lead">${t('mxLead')}</p>
    <ul class="placelist mixlist">${L.map(d => { const k = mixDue(d).length; return `<li><button type="button" class="pick" data-action="mix-pick" data-id="${esc(d.id)}" aria-pressed="${on.has(d.id)}"${k ? '' : ' disabled'} lang="${d.lang}">${esc(d.name)} <span class="meta" lang="${uiLang()}">${k ? t('plRevN', k) : t('mxNone')}</span></button></li>`; }).join('')}</ul>
    <div class="stack">${n ? `<button class="primary" data-action="mix-go">${tn('mxGo', Math.min(n, MIX_MAX))}</button>` : `<p class="rest">${t('mxRest')}</p>`}</div>`;
}
function startMix() {
  const L = mixOffer().filter(d => S.mix?.ids.includes(d.id) && mixDue(d).length); if (!L.length) return;
  const P = {}, cards = [], ranks = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  L.forEach((d, k) => { const id = x => `${k}~${x}`; for (const c of d.cards) { cards.push({ ...c, id: id(c.id), neighbours: (c.neighbours || []).map(id), echoes: undefined, family: c.family ? `${k}~${c.family}` : '' }); Object.defineProperty(P, id(c.id), { enumerable: true, get: () => S.progress[d.id]?.[c.id], set: v => { S.progress[d.id][c.id] = v; } }); } });
  const due = new Set(L.flatMap((d, k) => mixDue(d).map(c => `${k}~${c.id}`)));
  const deck = { id: MIX, name: t('mxTitle'), lang: L[0].lang, level: L.map(d => d.level).sort((a, b) => ranks.indexOf(a) - ranks.indexOf(b))[0], cards, homographs: new Set(L.flatMap(d => [...(d.homographs || [])])), twins: [], pairs: [], sceneList: [], scenes: [], helpLangs: L[0].helpLangs.filter(h => L.every(d => d.helpLangs.includes(h))), mixed: L.map(d => d.id) };
  deck.byId = Object.assign(Object.create(null), Object.fromEntries(cards.map(c => [c.id, c]))); setHelp(deck); S.progress[MIX] = P;
  S.stageBefore = summary(deck, P).stage;
  S.session = new Session(deck, P, { minutes: S.minutes, maxNew: 0, audio: canListen(deck), plan: { fresh: 0, dueBy: dayEnd(Date.now()), chunk: { fresh: 0, rev: MIX_MAX } } });
  if (!due.size) return; S.view = 'session'; S.notice = null; S.stepAt = 0; advance();
}
function openPlace(id, asked = false) {
  if (isDone(id)) return;
  const d = S.decks.find(x => x.id === id), P = S.progress[id]; if (!d || !planned(d) || !P) return;
  if (!asked && askLangs(d, { go: 'place' })) return;      // « Autres langues que je parle » : avant le positionnement, une seule fois
  if (P._plan || !d.cards.some(c => isNew(P[c.id]))) return openPlan(id);
  S.placeId = id; S.placePick = new Set(); S.view = 'place'; S.notice = null; S.session = null; window.scrollTo?.(0, 0); render();
}
const placeGo = n => `${n ? `<button class="primary" data-action="place-go">${tn('plcGo', n)}</button>` : ''}<button class="${n ? 'secondary' : 'primary'}" data-action="place-skip">${t(n ? 'plcSkipSome' : 'plcSkip')}</button>`;
function placeView() {
  const d = S.decks.find(x => x.id === S.placeId), P = S.progress[d.id], fresh = d.cards.filter(c => isNew(P[c.id])), pick = S.placePick || new Set();
  return `<button class="link" data-action="home">← ${t('back')}</button>
    <h1>${t('plcTitle')}</h1><p class="lead" lang="${d.lang}">${esc(d.name)}</p>
    <p class="banner say">${t('plcLead')}</p>
    <ul class="placelist" aria-label="${esc(t('plcListAria', fresh.length))}">${fresh.map(c => `<li><button type="button" class="pick" data-action="place-pick" data-card="${esc(c.id)}" aria-pressed="${pick.has(c.id)}" lang="${d.lang}">${esc(c.word)}</button></li>`).join('')}</ul>
    <div class="stack placego" aria-live="polite">${placeGo(pick.size)}</div>`;
}
function startPlacement() {
  const d = S.decks.find(x => x.id === S.placeId), P = S.progress[S.placeId]; if (!d || !P || P._plan || !S.placePick?.size) return;
  setHelp(d);
  S.session = new Placement(d, P, [...S.placePick]); S.placePick = new Set();
  S.view = 'session'; S.notice = null; S.stepAt = 0; advance();
}
// « Tout revoir aujourd'hui » : la reprise générale à la demande, une fois par jour, quand le programme du jour est fait.
// Le nombre de mots nouveaux du jour ne change pas : seules les révisions du programme augmentent.
function recapNow(id) {
  if (isDone(id)) return;
  const d = S.decks.find(x => x.id === id), plan = S.progress[id]?._plan; if (!d || !planned(d) || !plan) return;
  const T = ensureDay(d); if (!T.complete || T.recap || !T.stale) return;
  plan.ask = T.d; plan.rev = Math.min(2000, (plan.rev || 0) + T.stale); saveProgress(id); startSession(id);
}
// Parcours adapté : proposé une seule fois, après deux jours travaillés et des mesures suffisantes, quand moins de trois
// premières réponses sur quatre sont justes ou quand le programme du jour dépasse vingt minutes. L'appli ne nomme aucun
// profil : elle propose des séances plus courtes, et l'étudiant décide. Il peut revenir en arrière depuis le menu du pas.
function offerDue(d, P, T) {
  const plan = P._plan, R = rates(S.measure); if (!plan || plan.offer || plan.small || !R.measured || plan.last + 1 - plan.missed < 2) return false;
  return R.ok < OFFER.ok || minutes(T.rev * (2 - R.ok) + T.fresh * (perNew(d) + 1 - R.ok), R.sec) > OFFER.min;
}
function setSmall(id, on, offered = false) {
  const plan = S.progress[id]?._plan; if (!plan) return;
  plan.small = !!on; if (offered || plan.offer === 0) plan.offer = on ? 2 : 1;
  saveProgress(id); toast(t(on ? 'plSmallOk' : 'plSmallEnd')); render();
}
// Jour manqué, quand rattraper coûte plus de cinq minutes par jour : l'étudiant choisit de garder la fin ou ses minutes.
function keepPlan(id, v, k) {
  const d = S.decks.find(x => x.id === id), plan = S.progress[id]?._plan; if (!d || !planned(d) || !plan) return;
  const now = Date.now(), dNow = Math.max(0, dayIndex(plan.start, now)), miss = missedNow(plan, dNow) - plan.ack;
  if (miss <= 0) return;
  if (v === 'min') plan.days = Math.min(PLAN_DAYS.long, plan.days + Math.min(miss, Math.max(1, Math.round(k) || 1)));
  plan.ack = missedNow(plan, dNow); plan.day = -1;
  saveProgress(id); render();
}
function planView() {
  const d = S.decks.find(x => x.id === S.planId), P = S.progress[d.id], plan = P._plan || null, now = Date.now();
  const left = d.cards.filter(c => isNew(P[c.id])).length, others = otherReviews(d, now);
  const card = o => `<article class="pace card${plan?.pace === o.pace ? ' current' : ''}">
      <p class="pacetags">${o.pace === 'mid' ? `<span class="tag ok">${t('plAdvised')}</span>` : ''}${plan?.pace === o.pace ? `<span class="tag">${t('plCurrent')}</span>` : ''}</p>
      ${trail(o.total)}
      <h2>${t('pace_' + o.pace)}</h2>
      <p class="big">${t('plMin', o.min)}</p>
      <p>${plan ? t('plDaysLeft', o.left) : t('plDays', o.total)}${o.peak - o.min >= 3 ? ` <span class="meta">· ${t('plPeak', o.peak)}</span>` : ''}</p>
      <p class="pacenote">${t('plNote_' + o.pace)}</p>
      ${!plan && o.total > d.days ? `<p class="pacenote">${t('plReady', d.days, pctOf(o.seen), pctOf(o.again))}</p>` : ''}
      <button class="${o.pace === 'mid' ? 'primary' : 'secondary'}" data-action="pace" data-pace="${o.pace}">${t('plPick', t('pace_' + o.pace))}</button></article>`;
  // « Quand feras-tu ta séance ? » : décider à l'avance du moment aide à tenir un but (Gollwitzer et Sheeran 2006).
  // Depuis le lot « Accueil et plan » (décisions du 29 novembre 2026) : l'heure ET les jours se règlent ici, à tout
  // moment (toucher la piste de la carte rouvre cet écran), avec les mêmes contrôles que le volet des listes sans plan :
  // le champ d'heure, les sept pastilles, le bouton d'agenda. Aucune phrase ne redit ce que ces contrôles montrent.
  const moment = `<section class="moment card"><h2>${t('plMomQ')}</h2>
      <div class="timerow"><label for="remtime">${t('remTime')}</label><input id="remtime" type="time" data-remind="time" value="${esc(S.remind.time)}"></div>
      ${dayPills(`aria-label="${esc(t('remDays'))}"`)}
      ${myDays().length < 7 ? `<p class="pacenote">${t('remAdvPlan')}</p>` : ''}
      <div class="stack"><button class="secondary" data-action="remind">${ICON.cal} ${t('remAdd')}</button></div></section>`;
  // « J'ai moins de jours » : l'étudiant dit ses jours, l'appli répond ce qui sera prêt, sans rien embellir.
  const dNow = plan ? Math.max(0, dayIndex(plan.start, now)) : 0, n = Math.round(Math.min(d.days, Math.max(0, S.ownDays || 0)));
  const own = !n ? `<p class="ownlink"><button class="link" data-action="own-open">${t('plOwnLink')}</button></p>` : (o => `<section class="card ownbox"><h2>${t('plOwnQ')}</h2>
      <div class="stepper"><button type="button" class="secondary" data-action="own-step" data-v="-1" aria-label="${esc(t('plOwnLess'))}"${n <= 1 ? ' disabled' : ''}>−</button><b class="ownn" aria-live="polite">${t('plOwnN', n)}</b><button type="button" class="secondary" data-action="own-step" data-v="1" aria-label="${esc(t('plOwnMore'))}"${n >= d.days ? ' disabled' : ''}>+</button></div>
      <p class="ownsays">${plan ? t('plOwnSaysLeft', n, o.min) : t('plOwnSays', n, pctOf(o.seen), pctOf(o.again), o.min)}</p>
      ${!plan && o.again < 0.9 ? `<p class="pacenote">${t('plOwnWarn')}</p>` : ''}
      <button class="secondary" data-action="pace" data-pace="${OWN}">${t('plOwnPick', n)}</button></section>`)(planOption(d, P, OWN, dNow + n, now));
  return `<button class="link" data-action="home">← ${t('back')}</button>
    <h1>${t('plTitle')}</h1><p class="lead" lang="${d.lang}">${esc(d.name)}</p>
    <p class="planlead">${plan ? t('plLeadChange', left) : t('plLead', left, d.days)}</p>
    <p class="banner say">${t('plMust')}</p>
    <details class="more why"><summary>${t('plWhyAsk')}</summary><p class="planlead why">${t('plWhy', d.days)}</p></details>
    ${moment}
    <section class="paces">${(S.planOpts?.id === d.id ? S.planOpts.list : planOptions(d, P, now)).map(card).join('')}</section>
    ${own}
    ${started(d.id) ? `<p class="ownlink">${resetLink(d, t('reset'))}</p>` : ''}
    <p class="pacenote">${t('plFoot')}</p>
    ${others ? `<p class="pacenote">${t('plOthers', others)}</p>` : ''}`;
}
// Les sept pastilles de jours : les mêmes dans « Ton plan » et dans le volet de l'accueil des listes sans plan.
const dayPills = attr => `<div class="days" role="group" ${attr}>${WEEK.map((d, i) => `<button type="button" data-action="rem-day" data-v="${d}" aria-pressed="${myDays().includes(d)}" aria-label="${esc(t('dayNames')[i])}">${t('dayInitials')[i]}</button>`).join('')}</div>`;
// Sur la carte (design du 27 novembre) : les trois pas restent visibles, chacun avec son pictogramme d'allure et son nom.
// Dessous, une seule piste d'empreintes, une par jour du plan : jours faits en plein, jour en cours plus gros, jours à
// venir en contour. Toucher un pas le choisit ; toucher la piste ouvre « Ton plan ». Aucune minute ici.
const paceTwo = pace => t('paceBoldFirst') ? `<b>${t('paceB_' + pace)}</b><span>${t('paceS')}</span>` : `<span>${t('paceS')}</span><b>${t('paceB_' + pace)}</b>`;
// Sur une carte sans jours conseillés : les trois mêmes pas, sans piste (il n'y a pas de jours à compter). Une ligne dit ce que le
// pas choisi règle, parce que le dessin ne le montre pas.
const newRow = d => { const n = newFor(d.id);
  return `<div class="pacegroup" role="group" aria-label="${esc(t('paceGroup'))}">${PACES.map(pace => `<button type="button" class="pacepick" data-action="pace-new" data-id="${d.id}" data-pace="${pace}" aria-pressed="${NEW_BY_PACE[pace] === n}">${allure(pace)}${paceTwo(pace)}</button>`).join('')}</div>
    <p class="planline"><span class="meta planday">${t('newPerSession', n)}</span>${S.paceSaid === d.id ? `<span class="vh" role="status">${t('paceChanged', t('pace_' + PACES.find(p => NEW_BY_PACE[p] === n)))} ${t('newPerSession', n)}</span>` : ''}</p>`; };
function paceRow(d, P, T) {
  const plan = P._plan, today = T.over ? plan.days : T.d, n = Math.min(plan.days, 12);
  const where = T.over ? t('plOverTag') : t('plDayCap', T.d + 1, plan.days), note = t('paceNote_' + (PACES.includes(plan.pace) ? plan.pace : 'own'));
  // Au-delà de douze jours, la fenêtre de douze empreintes suit le jour en cours ; le reste est écrit en chiffres, avant et après.
  const first = Math.max(0, Math.min(today - 6, plan.days - n)), rest = plan.days - first - n, more = k => k > 0 ? `<span class="trailmore">+${k}</span>` : '';
  const path = `<span class="path${n > 9 ? ' many' : ''}${S.paceAnim === d.id ? ' fresh' : ''}" aria-hidden="true">${more(first)}${Array.from({ length: n }, (_, i) => `<svg class="paw${first + i < today ? '' : first + i === today ? ' now' : ' todo'}" viewBox="0 0 26 26">${PRINT}</svg>`).join('')}${more(rest)}</span>`;
  const undo = S.paceUndo?.id === d.id ? `<span class="vh" role="status">${t('paceChanged', t(PACES.includes(plan.pace) ? 'pace_' + plan.pace : 'pace_own'))}</span><button type="button" class="link paceundo" data-action="pace-undo" data-id="${d.id}">${t('paceUndo')}</button>` : '';
  return `<div class="pacegroup" role="group" aria-label="${esc(t('paceGroup'))}">${PACES.map(pace => `<button type="button" class="pacepick" data-action="pace" data-id="${d.id}" data-pace="${pace}" aria-pressed="${plan.pace === pace}">${allure(pace)}${paceTwo(pace)}</button>`).join('')}</div>
    <div class="planline"><button type="button" class="pathbtn" data-action="plan" data-id="${d.id}" aria-label="${esc(t('plPathAria', where, note))}">${path}</button><span class="meta planday">${T.over ? where.charAt(0).toUpperCase() + where.slice(1) : `${where} · ${note}`}</span>${undo}${!T.over && (plan.offer || plan.small) ? `<button class="link" data-action="small" data-id="${d.id}" data-v="${plan.small ? 'off' : 'on'}">${t(plan.small ? 'plSmallOff' : 'plSmallOn')}</button>` : ''}</div>`;
}
// Sur la carte du paquet : une seule barre, la trompe, qui mesure le programme du jour ; les nombres du jour sont écrits
// dans le bouton (« + 3 nouveaux · 5 à revoir »). Aucune minute ici. Une fois la journée faite, l'herbe est mangée et la
// carte propose la seconde séance (mots ratés ou aidés du jour) et « Tout revoir » (reprise générale à la demande).
const AGAIN = '<svg class="ico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.2-5.1" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M17.6 2.8v4.6h-4.6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function planBlock(d, P, T, nextDays) {
  const plan = P._plan, R = ratesFor(d);
  if (!plan) return `<p class="planline">${t('plNone', d.cards.filter(c => isNew(P[c.id])).length, d.days)}</p><button class="primary" data-action="place" data-id="${d.id}">${t('plBegin')}</button>`;
  const now = Date.now(), miss = T.over ? 0 : missedNow(plan, T.d) - plan.ack; let missed = '';
  if (miss > 0 && !T.complete) {
    const opt = { ok: R.ok, perNew: perNew(d) }, a = minutes(outlook(d, P, plan, now, opt).avg, R.sec), b = minutes(outlook(d, P, plan, now, { ...opt, days: Math.min(PLAN_DAYS.long, plan.days + miss) }).avg, R.sec);
    missed = a - b > EXTRA_MIN ? `<div class="banner warn planmiss"><p>${t('plMissedAsk', miss)}</p><div class="stack"><button class="secondary" data-action="plan-keep" data-v="end" data-id="${d.id}">${t('plKeepEnd', a)}</button>
        <button class="secondary" data-action="plan-keep" data-v="min" data-k="${miss}" data-id="${d.id}">${t('plKeepMin', b, miss)}</button></div></div>`
      : `<p class="banner planmiss">${t('plMissed', miss, a)}</p>`;
  }
  const offer = offerDue(d, P, T) ? `<div class="banner planoffer"><p>${t('plOffer', SMALL.fresh)}</p><div class="stack"><button class="secondary" data-action="offer" data-v="yes" data-id="${d.id}">${t('plOfferYes')}</button><button class="link" data-action="offer" data-v="no" data-id="${d.id}">${t('plOfferNo')}</button></div></div>` : '';
  const pct = T.total ? Math.min(100, Math.round(100 * T.done / T.total)) : 100;
  const more = `${T.weak ? `<button class="secondary" data-action="second" data-id="${d.id}">${AGAIN} ${t('plSecond', T.weak)}</button>` : ''}${T.stale ? `<button class="secondary" data-action="recap" data-id="${d.id}">${t('plRecap', T.stale)}</button>` : ''}`;
  const sub = [T.freshLeft ? `+ ${tn('plNewN', T.freshLeft)}` : '', T.revLeft ? t(T.recap ? 'plRevAllN' : 'plRevN', T.revLeft) : ''].filter(Boolean).join(' · ');
  return `${paceRow(d, P, T)}${missed}${offer}
    ${T.over && T.complete ? '' : trunkBar(pct, 'idle', t('plDayAria', T.done, T.total))}
    ${T.complete ? `<p class="rest dayok">${T.over ? t('nothing', nextDays) : t('plDayDone')}</p>${more ? `<div class="stack daymore">${more}</div>` : ''}`
      : `<button class="primary go" data-action="start" data-id="${d.id}"><span class="golabel">${t(T.done ? 'plResume' : 'plGo')}</span>${sub ? `<span class="gosub">${sub}</span>` : ''}</button>`}`;
}
// Où en est l'étudiant par rapport aux jours conseillés, en un mot ; le détail n'apparaît qu'en cas de retard.
function planStatus(d, P) {
  const plan = P._plan, m = milestone(d, P, plan, Date.now());
  const ok = k => `<span class="status ok"><span aria-hidden="true">✓</span> ${t(k)}</span>`, warn = (k, n) => `<span class="status late">${t(k, n)}</span>`;
  return m.d >= d.days ? (m.unseen ? warn('plLateUnseen', m.unseen) : ok('plAllSeen')) : m.behind ? warn('plBehind', m.behind) : ok('plOnTime');
}

// Bouton « Plus » d'un paquet de l'accueil (page de l'étudiant) : un petit menu, puis la confirmation dans la carte elle-même.
// Le menu est une simple liste de boutons : la touche de tabulation suffit, Échap le ferme et rend le focus au bouton.
const DOTS = '<svg class="ic" width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2.200"/><circle cx="12" cy="12" r="2.200"/><circle cx="19" cy="12" r="2.200"/></svg>';
const MI = { pen: ic('<path d="M5 19l1-4L16 5l3 3L9 18z"/><path d="M14 7l3 3"/>'), fin: ic('<circle cx="12" cy="12" r="8.500"/><path d="M8.300 12.300l2.600 2.600 4.800-5.400"/>'), back: ic('<path d="M5 12.500a7 7 0 1 0 2.200-5.600"/><path d="M6.400 2.800v4.600h4.600"/>'), drop: ic('<path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/>'), join: ic('<circle cx="8.500" cy="8.500" r="3"/><circle cx="16" cy="9.500" r="2.500"/><path d="M3 19c.6-3.200 2.800-5 5.500-5s4.900 1.800 5.500 5M14.500 14.200c2.600-.4 5.200.9 6 4.300"/>') };
const dropAsk = d => `<div class="ask" role="group" tabindex="-1" aria-label="${esc(t('dropAsk') + ' ' + t('dropWarn'))}"><p><b>${t('dropAsk')}</b> ${t('dropWarn')}</p>
  <div class="askrow"><button type="button" class="primary yes" data-action="drop-yes" data-id="${esc(d.id)}">${MI.drop} ${t('dropYes')}</button><button type="button" class="secondary" data-action="ask-no" data-id="${esc(d.id)}">${t('cancel')}</button></div></div>`;
// Renommer un paquet : seul le nom affiché change ; les fiches et la progression ne bougent pas.
const nameAsk = d => `<form class="ask soft" data-submit="deck-name" data-id="${esc(d.id)}" tabindex="-1"><label>${t('deckName')} <input name="name" value="${esc(d.name)}" maxlength="80" autocomplete="off"></label>
  <div class="askrow"><button class="primary">${t('renameOk')}</button><button type="button" class="secondary" data-action="ask-no" data-id="${esc(d.id)}">${t('cancel')}</button></div></form>`;
function moreMenu(d) {
  const open = S.menuId === d.id, id = esc(d.id);
  const item = (action, icon, label, cls = '') => `<li><button type="button" class="moreitem${cls}" data-action="${action}" data-id="${id}">${icon}<span>${t(label)}</span></button></li>`;
  // « Recommencer à zéro » garde sa confirmation (la même que dans la vue du troupeau), avec en plus « Annuler ».
  const ask = S.nameId === d.id ? nameAsk(d) : S.dropId === d.id ? dropAsk(d) : S.resetFrom === d.id && S.confirmReset === d.id ? `<div class="ask soft" role="group" tabindex="-1" aria-label="${esc(t('reset'))}"><div class="askrow">${resetLink(d, '')}<button type="button" class="secondary" data-action="ask-no" data-id="${id}">${t('cancel')}</button></div></div>` : '';
  return `<div class="morewrap"><button type="button" class="morebtn" data-action="more" data-id="${id}" aria-expanded="${open}" aria-label="${esc(t('moreFor', d.name))}">${DOTS}</button>${open ? `<ul class="moremenu">${Object.keys(S.progress[d.id]?._stages || {}).length ? item('defi-again', tusks(22), 'chReplay') : ''}${item('join-mate', MI.join, 'joinDo')}${!planned(d) ? item('delay', ICON.cal, 'dlMenu') : ''}${item('name-ask', MI.pen, 'renameDo')}${item('fin', MI.fin, 'finDo')}${item('reset-ask', MI.back, 'reset')}${item('drop', MI.drop, 'dropDo', ' danger')}</ul>` : ''}</div>${ask}`;
}
// Le message qui suit « J'ai fini ce paquet », avec « Annuler » ; puis la liste des paquets finis, repliée, en bas de l'accueil.
const finMsg = () => { const d = TEACHER ? null : S.decks.find(x => x.id === S.finUndo && S.done.includes(x.id));
  return d ? `<p class="banner good finmsg" role="status"><span><b>${t('finBravo')}</b> ${esc(t('finDone', d.name))}</span><button type="button" class="link" data-action="fin-undo" data-id="${esc(d.id)}">${MI.back}${t('cancel')}</button></p>` : ''; };
function finished() {
  const fin = TEACHER ? [] : S.decks.filter(d => S.done.includes(d.id)), open = S.finOpen; S.finOpen = false; if (!fin.length) return '';
  return `<details class="card settings finis" data-k="fin"${open ? ' open' : ''}><summary>${t('finTitle', fin.length)}</summary><p class="sethint">${t('finHint')}</p>
    <ul class="finlist">${fin.map(d => `<li><h3 lang="${esc(d.lang)}">${esc(d.name)}</h3><p class="meta">${esc(Object.hasOwn(LANG_NAMES, d.lang) ? LANG_NAMES[d.lang] : d.lang)} · ${lvLabel(d)} · ${tn('finWords', d.cards.length)}</p>
      ${S.dropId === d.id ? dropAsk(d) : `<div class="finrow"><button type="button" class="secondary small" data-action="resume" data-id="${esc(d.id)}" aria-label="${esc(t('finResumeOf', d.name))}">${ICON.play} ${t('finResume')}</button><button type="button" class="link" data-action="drop" data-id="${esc(d.id)}" aria-label="${esc(t('dropOf', d.name))}">${MI.drop}${t('del')}</button></div>`}</li>`).join('')}</ul></details>`;
}
// Supprimer un paquet (page de l'étudiant) : le paquet, sa progression et ses essais quittent l'appareil. L'état change d'abord,
// d'un seul coup ; l'enregistrement suit. Une liste vidée par l'étudiant le reste : la démonstration ne revient pas d'elle-même.
async function dropDeck(id) {
  const d = S.decks.find(x => x.id === id); if (!d || TEACHER) return;
  S.decks = S.decks.filter(x => x.id !== id); delete S.progress[id]; S.done = S.done.filter(x => x !== id);
  if (d.demo === true || !S.decks.length) S.noDemo = true;
  for (const k of ['planId', 'placeId', 'herdId']) if (S[k] === id) S[k] = null;
  if (S.imgId === id) { S.imgId = null; S.loose = []; S.sheets = []; }
  if (S.langsFor?.id === id) S.langsFor = null;
  Object.assign(S, { dropId: null, confirmReset: null, finUndo: null, notice: { text: t('dropDone') } }); render(); focusStatus();
  await saveDecks(); await store.del('progress:' + id); await store.del('essai:' + id); await saveSettings();
}
const moreBtn = id => [...app.querySelectorAll('.morebtn')].find(b => b.dataset.id === id);
const focusAsk = () => { const a = app.querySelector('.ask'); a?.focus({ preventScroll: true }); a?.scrollIntoView?.({ block: 'nearest' }); };
const focusStatus = () => { const p = app.querySelector('.banner[role=status]'); if (p) { p.tabIndex = -1; p.focus({ preventScroll: true }); p.scrollIntoView?.({ block: 'nearest' }); } };
// Fermer le menu sans redessiner la page : un champ en cours de saisie ou un volet ouvert ne bougent pas.
function shutMenu() { S.menuId = null; for (const m of app.querySelectorAll('.moremenu')) m.remove(); for (const b of app.querySelectorAll('.morebtn')) b.setAttribute('aria-expanded', 'false'); }

function deckCard(d) {
  if (!S.progress[d.id]) return '';      // paquet dont la progression n'est pas encore chargée : il s'affichera au prochain dessin
  const P = S.progress[d.id], s = summary(d, P), plan = planned(d), T = plan ? ensureDay(d) : null, canStart = plan ? !T?.complete : s.due + pickNew(d, P, newFor(d.id)).length > 0;
  const nextDays = Math.min(...d.cards.map(c => dueInDays(P[c.id])).filter(n => n > 0), 999);
  const pct = s.stage.size ? Math.round(100 * s.stage.seen / s.stage.size) : 0;
  const held = !plan && pickNew(d, P, newFor(d.id)).length > roomFor(s.due, newFor(d.id));
  const mute = voices.length && !voiceFor(d.lang) && d.cards.some(c => !c.audio);
  const lang = esc(Object.hasOwn(LANG_NAMES, d.lang) ? LANG_NAMES[d.lang] : d.lang);
  const foot = `${plan && P._plan ? planStatus(d, P) : ''}${challengeLine(d, P, 'lock')}`;
  // Une seule barre par carte : avec un plan, la trompe mesure le programme du jour ; sans plan, elle mesure l'étape.
  return `<article class="deck card${TEACHER ? '' : ' hasmore'}" style="--th:${hue(d.cards[0]?.theme || d.name)}">
    <div class="deckhead"><h2 lang="${d.lang}">${esc(d.name)}</h2><p class="meta"><i class="dot" aria-hidden="true"></i>${lang} · ${lvLabel(d)}${d.demo ? ' · ' + t('demo') : ''}</p></div>
    ${TEACHER ? '' : moreMenu(d)}
    ${prairie(d, s, [], !canStart, true)}
    ${plan ? planBlock(d, P, T, nextDays) : `${newRow(d)}<div class="stagebar"><span>${t('stageN', s.stage.index)}</span>${trunkBar(pct, 'idle', t('stageAria', s.stage.index, s.stage.count, s.stage.seen, s.stage.size))}</div>
    ${canStart ? `<button class="primary" data-action="start" data-id="${d.id}">${S.sandbox ? t('sbGo') : esc(t('start', S.minutes))}</button>` : `<p class="rest">${t('nothing', nextDays)}</p>`}`}
    ${held ? `<p class="heldline">${t('heldHome')} <button class="link" data-action="start-force" data-id="${d.id}">${t('heldForce')}</button></p>` : ''}
    ${mute ? `<p class="banner warn">${t('noVoiceDeck', lang)}</p>` : ''}
    ${challengeLine(d, P, 'rest')}
    ${d.cards.filter(c => !isNew(P[c.id])).length >= 6 ? `<button class="secondary race" data-action="race" data-id="${d.id}">${mouse(22)} ${t('raceBtn')}${P._race?.best ? ` <span class="meta">${t('raceBest', +P._race.best || 0)}</span>` : ''}</button>` : ''}
    ${foot ? `<div class="deckfoot">${foot}</div>` : ''}
  </article>`;
}

// Tout le troupeau d'un paquet, étape par étape, avec le mot écrit sous chaque éléphant.
function herdView() {
  const d = S.decks.find(x => x.id === S.herdId), P = S.progress[d.id], s = summary(d, P), ages = t('ageNames');
  const stages = s.stage.bounds.map(([a, b], i) => {
    const cards = d.cards.slice(a, b), seen = cards.filter(c => hatched(P[c.id]));
    if (!seen.length && i > s.stage.index - 1) return '';
    return `<section class="card"><h2>${t('stageN', i + 1)} ${(P._stages || {})[i + 1] ? tusks(26) : ''}</h2><ul class="herdlist">${seen.map(c => `<li>${mascot(54, 'idle', boxOf(P[c.id]))}<b lang="${d.lang}">${esc(c.bare)}</b><span class="vh">${ages[boxOf(P[c.id]) - 1]}</span></li>`).join('')}</ul>
      ${cards.length > seen.length ? `<p class="meta">${t('notHatched', cards.length - seen.length)}</p>` : ''}</section>`;
  }).join('');
  return `<button class="link" data-action="home">← ${t('back')}</button>
    <h1>${t('herdView')}</h1><p class="lead" lang="${d.lang}">${esc(d.name)}</p>
    ${stages}
    ${S.confirmReset === d.id
      ? `<button class="link danger" data-action="reset-yes" data-id="${d.id}">${t('resetSure')}</button>`
      : `<button class="link" data-action="reset" data-id="${d.id}">${t('reset')}</button>`}`;
}

// Confidentialité : ce qui est enregistré, où, ce qui sort de l'appareil, et le moyen de tout effacer.
function privacyView() {
  return `<button class="link" data-action="home">← ${t('back')}</button>
    <h1>${t('pvTitle')}</h1><p class="lead">${t('pvLead')}</p>
    <section class="card privacy"><dl>${t('pvItems').map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></section>
    <section class="card privacy"><h2>${t('pvRights')}</h2><p>${t('pvRightsText')}</p>
      <div class="stack"><button class="secondary" data-action="backup">${t('bkSave')}</button>
      ${S.confirmWipe ? `<button class="secondary danger" data-action="wipe-yes">${t('pvWipeSure')}</button><button class="secondary" data-action="wipe-no">${t('cancel')}</button>` : `<button class="secondary danger" data-action="wipe">${t('pvWipe')}</button>`}</div>
      <p class="sethint">${t('pvContact')}</p></section>`;
}

// ---------- Règles du jeu : sept rubriques qui s'ouvrent au toucher, une seule à la fois ----------
// La langue se choisit sur cette page, pour cette page seulement : un étudiant débutant lit les règles dans une langue qu'il
// comprend sans changer la langue de toute l'appli (elle se règle dans les réglages). Le choix n'est pas enregistré.
const rjLang = () => (Object.hasOwn(LANG_NAMES, S.rjLang) ? S.rjLang : uiLang());
// Le texte copié : une consigne pour l'outil de traduction, puis le titre et les sept rubriques, en texte simple.
// La langue demandée est celle de l'appareil quand l'appli ne la propose pas ; sinon « dans ma langue ».
function rjClip(L) {
  const r = (k, ...a) => tIn(L, k, ...a), code = String(navigator.language || '').split('-')[0].toLowerCase();
  let name = '';
  try { name = /^[a-z]{2,3}$/.test(code) && !Object.hasOwn(LANG_NAMES, code) ? new Intl.DisplayNames([L], { type: 'language' }).of(code) || '' : ''; } catch { name = ''; }
  if (name === code || name.length > 40) name = '';
  return plainSp([r('rjAsk', name ? r('rjInto', name) : r('rjMine')), r('rules'), ...r('rulesText').map(([title, text]) => title + '\n' + text)].join('\n\n'));
}
// Une illustration par rubrique, dessinée par l'appli avec ses propres éléments (la trompe, les éléphants, les empreintes des
// jours, les touches d'accents, les pastilles à cocher, le signe « attention ») : elle suit le thème clair ou sombre et ne
// vieillit pas comme une capture d'écran. Elle est décorative : le texte dit déjà tout, les lecteurs d'écran ne la lisent pas.
const RJ_COPY = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8.5" y="8.5" width="11.5" height="12" rx="3.5"/><path d="M15.5 5.2A3 3 0 0 0 13 4H7.5A3.5 3.5 0 0 0 4 7.5V14a3 3 0 0 0 1.4 2.5"/></svg>';
const RJ_KEYS = ['é', 'è', 'ç', 'ñ', 'ü'];
// « Pourquoi cette méthode » (16 décembre 2026) : la courbe de l'oubli, sans révision et avec des révisions espacées (jours 1, 2, 4
// et 8, comme les empreintes). C'est un SCHÉMA, pas des données : sa forme suit la courbe d'Ebbinghaus (1885), reproduite par
// Murre et Dros (2015), et l'effet des révisions espacées (méta-analyse de Cepeda et al., 2006). La référence est écrite dessous.
const RJ_CURVE = { off: 'M40.0 16.0 L42.5 24.3 L45.0 31.7 L47.4 38.3 L49.9 44.2 L52.4 49.6 L54.9 54.3 L57.4 58.6 L59.8 62.4 L62.3 65.8 L64.8 68.8 L67.3 71.5 L69.8 74.0 L72.2 76.2 L74.7 78.1 L77.2 79.9 L79.7 81.4 L82.2 82.8 L84.6 84.1 L87.1 85.2 L89.6 86.2 L92.1 87.1 L94.6 87.9 L97.0 88.6 L99.5 89.3 L102.0 89.8 L104.5 90.3 L107.0 90.8 L109.4 91.2 L111.9 91.6 L114.4 91.9 L116.9 92.2 L119.4 92.5 L121.8 92.7 L124.3 92.9 L126.8 93.1 L129.3 93.3 L131.8 93.4 L134.2 93.6 L136.7 93.7 L139.2 93.8 L141.7 93.9 L144.2 94.0 L146.6 94.1 L149.1 94.1 L151.6 94.2 L154.1 94.2 L156.6 94.3 L159.0 94.3 L161.5 94.4 L164.0 94.4 L166.5 94.4 L169.0 94.5 L171.4 94.5 L173.9 94.5 L176.4 94.5 L178.9 94.6 L181.4 94.6 L183.8 94.6 L186.3 94.6 L188.8 94.6 L191.3 94.6 L193.8 94.6 L196.2 94.6 L198.7 94.7 L201.2 94.7 L203.7 94.7 L206.2 94.7 L208.6 94.7 L211.1 94.7 L213.6 94.7 L216.1 94.7 L218.6 94.7 L221.0 94.7 L223.5 94.7 L226.0 94.7 L228.5 94.7 L231.0 94.7 L233.4 94.7 L235.9 94.7 L238.4 94.7 L240.9 94.7 L243.4 94.7 L245.8 94.7 L248.3 94.7 L250.8 94.7 L253.3 94.7 L255.8 94.7 L258.2 94.7 L260.7 94.7 L263.2 94.7 L265.7 94.7 L268.2 94.7 L270.6 94.7 L273.1 94.7 L275.6 94.7 L278.1 94.7 L280.6 94.7 L283.0 94.7 L285.5 94.7 L288.0 94.7', on: 'M40.0 16.0 L40.6 17.6 L41.2 19.1 L41.9 20.7 L42.5 22.2 L43.1 23.7 L43.7 25.1 L44.3 26.6 L45.0 28.0 L45.6 29.4 L46.2 30.7 L46.8 32.1 L47.4 33.4 L48.1 34.7 L48.7 36.0 L49.3 37.2 L49.9 38.5 L50.5 39.7 L51.2 40.9 L51.8 42.1 L52.4 43.2 L53.0 44.3 L53.6 45.5 L54.3 46.6 L54.9 47.6 L55.5 48.7 L56.1 49.8 L56.7 50.8 L57.4 51.8 L58.0 52.8 L58.6 53.8 L59.2 54.7 L59.8 55.7 L60.5 56.6 L61.1 57.5 L61.7 58.4 L62.3 59.3 L62.9 60.2 L63.6 61.0 L64.2 61.9 L64.8 62.7 L64.8 16.0 L64.8 16.0 L65.4 16.8 L66.0 17.6 L66.7 18.4 L67.3 19.1 L67.9 19.9 L68.5 20.7 L69.1 21.4 L69.8 22.2 L70.4 22.9 L71.0 23.7 L71.6 24.4 L72.2 25.1 L72.9 25.9 L73.5 26.6 L74.1 27.3 L74.7 28.0 L75.3 28.7 L76.0 29.4 L76.6 30.1 L77.2 30.7 L77.8 31.4 L78.4 32.1 L79.1 32.7 L79.7 33.4 L80.3 34.1 L80.9 34.7 L81.5 35.3 L82.2 36.0 L82.8 36.6 L83.4 37.2 L84.0 37.9 L84.6 38.5 L85.3 39.1 L85.9 39.7 L86.5 40.3 L87.1 40.9 L87.7 41.5 L88.4 42.1 L89.0 42.6 L89.6 43.2 L89.6 16.0 L89.6 16.0 L90.8 16.8 L92.1 17.6 L93.3 18.4 L94.6 19.1 L95.8 19.9 L97.0 20.7 L98.3 21.4 L99.5 22.2 L100.8 22.9 L102.0 23.7 L103.2 24.4 L104.5 25.1 L105.7 25.9 L107.0 26.6 L108.2 27.3 L109.4 28.0 L110.7 28.7 L111.9 29.4 L113.2 30.1 L114.4 30.7 L115.6 31.4 L116.9 32.1 L118.1 32.7 L119.4 33.4 L120.6 34.1 L121.8 34.7 L123.1 35.3 L124.3 36.0 L125.6 36.6 L126.8 37.2 L128.0 37.9 L129.3 38.5 L130.5 39.1 L131.8 39.7 L133.0 40.3 L134.2 40.9 L135.5 41.5 L136.7 42.1 L138.0 42.6 L139.2 43.2 L139.2 16.0 L139.2 16.0 L141.7 16.8 L144.2 17.6 L146.6 18.4 L149.1 19.1 L151.6 19.9 L154.1 20.7 L156.6 21.4 L159.0 22.2 L161.5 22.9 L164.0 23.7 L166.5 24.4 L169.0 25.1 L171.4 25.9 L173.9 26.6 L176.4 27.3 L178.9 28.0 L181.4 28.7 L183.8 29.4 L186.3 30.1 L188.8 30.7 L191.3 31.4 L193.8 32.1 L196.2 32.7 L198.7 33.4 L201.2 34.1 L203.7 34.7 L206.2 35.3 L208.6 36.0 L211.1 36.6 L213.6 37.2 L216.1 37.9 L218.6 38.5 L221.0 39.1 L223.5 39.7 L226.0 40.3 L228.5 40.9 L231.0 41.5 L233.4 42.1 L235.9 42.6 L238.4 43.2 L238.4 16.0 L238.4 16.0 L239.6 16.2 L240.9 16.4 L242.1 16.6 L243.4 16.8 L244.6 17.0 L245.8 17.2 L247.1 17.4 L248.3 17.6 L249.6 17.8 L250.8 18.0 L252.0 18.2 L253.3 18.4 L254.5 18.6 L255.8 18.8 L257.0 19.0 L258.2 19.1 L259.5 19.3 L260.7 19.5 L262.0 19.7 L263.2 19.9 L264.4 20.1 L265.7 20.3 L266.9 20.5 L268.2 20.7 L269.4 20.9 L270.6 21.1 L271.9 21.3 L273.1 21.4 L274.4 21.6 L275.6 21.8 L276.8 22.0 L278.1 22.2 L279.3 22.4 L280.6 22.6 L281.8 22.8 L283.0 22.9 L284.3 23.1 L285.5 23.3 L286.8 23.5 L288.0 23.7', rev: [64.8, 89.6, 139.2, 238.4] };
const rjCurve = r => `<svg class="rjsvg rjcurve" viewBox="0 -12 300 162" role="presentation">
    <path class="ax" d="M40 12V112H292"/><text class="lb" x="36" y="-2" text-anchor="start">${esc(r('rjCurveY'))}</text><text class="lb" x="292" y="128" text-anchor="end">${esc(r('rjCurveX'))}</text>
    <path class="off" d="${RJ_CURVE.off}"/><path class="on" d="${RJ_CURVE.on}"/>
    ${RJ_CURVE.rev.map(x => `<g class="p" transform="translate(${x - 8} 120) scale(.62)">${PRINT}</g>`).join('')}
  </svg>
  <p class="rjlegend"><span class="it"><span class="k on"></span>${esc(r('rjCurveOn'))}</span><span class="it"><span class="k off"></span>${esc(r('rjCurveOff'))}</span></p>
  <p class="rjsrc">${esc(r('rjCurveSrc'))}</p>`;
// « À propos » (15 décembre 2026) : l'autrice en avatar, portée par Pachy dans sa trompe, comme un bébé, plus bas que sa tête (choix de l'autrice), en blanc, pieds nus, cheveux bruns, lunettes. Une silhouette
// SANS visage ni traits reconnaissables, choix de l'autrice : le site est public, une photo permettrait de la reconnaître.
// Le dessin de Pachy est celui de l'appli (âge 2), seule la trompe change : elle l'entoure à la taille.
// Dessinée comme Pachy : formes rondes et pleines, sans contour, grosse tête, joues roses, robe crème. Décorative comme les autres illustrations.
const RJ_SEAT = 'M98 46C106 50 113 58 121 61';      // la trompe descend derrière elle…
const RJ_WRAP = '<path d="M116 69C119 77 132 77 133.5 67C134 63 131 61 129 63" fill="none" stroke="#c8bdae" stroke-width="8.5" stroke-linecap="round"/>';      // … et l'entoure par devant
const RJ_ME = `<g class="rjme" transform="translate(125 63) scale(1.1)">
    <rect class="skin2" x="1" y="0" width="4.6" height="14" rx="2.3"/><rect class="skin" x="-5.6" y="0" width="4.8" height="14.5" rx="2.4"/>
    <path class="hair" d="M-9.5 -19C-10 -31 10 -31 9.5 -19L10 -9C7 -6 -7 -6 -10 -9Z"/>
    <rect class="dress" x="-7.5" y="-12" width="15" height="16" rx="6.5"/>
    <circle class="skin" cx="0" cy="-19" r="7.8"/>
    <path class="hair" d="M-8.3 -18C-10 -31.5 10 -31.5 8.3 -18C5 -23 -5 -23 -8.3 -18Z"/>
    <circle class="blush" cx="-4.6" cy="-15.6" r="1.6"/><circle class="blush" cx="4.6" cy="-15.6" r="1.6"/>
    <path class="specs" d="M-0.9 -18.6a2.3 2.3 0 1 1 -4.6 0a2.3 2.3 0 1 1 4.6 0M5.5 -18.6a2.3 2.3 0 1 1 -4.6 0a2.3 2.3 0 1 1 4.6 0M-0.9 -19h1.8"/>
  </g>`;
const RJ_HANDS = '<g class="rjme"><circle class="skin" cx="118.6" cy="69.6" r="2.4"/><circle class="skin" cx="131.4" cy="70.4" r="2.4"/></g>';      // ses mains posées sur la trompe
const rjAuthor = () => `<div class="rjauthor">${mascot(110, 'rjseat', 2).replace(AGES[2].trunk, RJ_SEAT)
    .replace(/width="\d+" height="\d+" viewBox="0 0 120 100"/, 'width="180" height="120" viewBox="0 0 150 100"').replace('</svg>', RJ_ME + RJ_WRAP + RJ_HANDS + '</svg>')}</div>`;
const RJ_ART = [
  () => trunkBar(60, '', ''),
  () => `<div class="rjages">${[1, 2, 3, 4, 5].map(k => mascot(22 + 6 * k, '', k)).join('')}</div>`,
  rjCurve,
  r => `<div class="rjkeys">${RJ_KEYS.map(k => `<span class="key">${k}</span>`).join('')}</div>
    <p class="rjhint"><span>${esc(String(r('rjExPhrase')).split(' ').map(w => w[0] + '…').join(' '))}</span><span class="rjto">→</span><b>${esc(r('rjExPhrase'))}</b></p>`,
  r => { const [a, w, z] = r('rjExScene'); return `<p class="rjscene"><span>${esc(a)}</span><u>${esc(w)}</u><span>${esc(z)}</span></p><p class="rjto rjdown">↓</p><p class="rjscene"><span>${esc(a)}</span><span class="gap num">1</span><span>${esc(z)}</span></p>`; },
  r => `<div class="rjchips">${r('rjExWords').map((w, i) => `<span class="rjchip${i % 2 ? '' : ' on'}">${esc(w)}</span>`).join('')}</div>`,
  r => { const F = r('rjExFriend'); return `<div class="rjff"><span class="ffdot">${warnIcon()}</span><b>${esc(r('ffCmp', F[0]))}</b></div><p class="rjffline">${esc(r('ffLine', F[1], F[2], F[3]))}</p>`; },
  rjAuthor,
];
function rulesView() {
  const L = rjLang(), r = (k, ...a) => tIn(L, k, ...a), ok = S.rjCopied === 'ok';
  return `<div class="rjpage" lang="${L}"><button class="link" data-action="home">← ${r('back')}</button>
    <h1>${r('rules')}</h1>
    <div class="rjtop"><div class="seg" role="group" aria-label="${esc(r('rjLang'))}">${Object.entries(LANG_NAMES).map(([k, n]) => `<button type="button" data-action="rj-lang" data-value="${k}" lang="${k}" aria-pressed="${k === L}">${n}</button>`).join('')}</div>
      <button type="button" class="secondary small rjcopy${ok ? ' done' : ''}" data-action="rj-copy">${RJ_COPY}<span>${r(ok ? 'rjCopied' : 'rjCopy')}</span></button>
      ${S.rjCopied === 'fail' ? `<p class="banner" role="status">${r('rjFail')}</p><textarea class="rjmanual" data-rjmanual readonly rows="6" aria-label="${esc(r('rjManual'))}">${esc(rjClip(L))}</textarea>` : ''}</div>
    ${r('rulesText').map(([title, text], i) => `<details class="card rj" name="rj" data-rj="${i}"${S.rjOpen === i ? ' open' : ''}><summary><h2>${title}</h2></summary><div class="rjbody${RJ_ART[i] === rjAuthor ? ' rjside' : ''}"><div class="rjtext">${text.split('\n').map(l => `<p>${l}</p>`).join('')}</div>
      ${RJ_ART[i] ? `<div class="rjart" aria-hidden="true">${RJ_ART[i](r)}</div>` : ''}</div></details>`).join('')}</div>`;
}

const opt = (v, cur, label) => `<option value="${v}"${String(v) === String(cur) ? ' selected' : ''}>${label}</option>`;
const seg = (key, cur, items) => `<div class="seg" role="group">${items.map(([v, l]) => `<button type="button" data-action="set" data-key="${key}" data-value="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join('')}</div>`;
const setrow = (label, control) => `<div class="setrow"><span>${t(label)}</span>${control}</div>`;
const langOpts = cur => Object.entries(LANG_NAMES).map(([k, n]) => opt(k, cur, n)).join('');
const banners = () => `${store.isPersistent() ? '' : `<p class="banner warn">${t('notSaved')}</p>`}
  ${S.notice ? `<p class="banner ${S.notice.bad ? 'warn' : 'good'}" role="status">${esc(S.notice.text)}</p>` : ''}
  ${S.notice?.sort && TEACHER && S.view !== 'sort' ? `<p class="banner warn" role="status">${t('sortAlert', +S.notice.sort.n || 0)} <button type="button" class="secondary small" data-action="sort" data-id="${esc(String(S.notice.sort.id))}">${t('sortBtn')}</button></p>` : ''}`;

// Catégories proposées à l'enseignant, dans l'éditeur de fiche et dans l'écran de classement.
// Le nom d'une catégorie peut dépendre de la langue du paquet : « prepositional & phrasal verbs » dans un paquet d'anglais.
const kindName = (k, lang) => { const v = kindVariant(k, lang); return Object.hasOwn(STR.fr, 'pos_' + v) ? t('pos_' + v) : Object.hasOwn(STR.fr, 'pos_' + k) ? t('pos_' + k) : esc(k); };
// Dans la liste, chaque catégorie porte son exemple entre parenthèses, dans la langue du paquet.
const kindLabel = (k, lang) => { const ex = kindExample(k, lang); return cap(kindName(k, lang)) + (ex ? ` (${esc(ex)})` : ''); };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
// Sélecteur de catégorie : trois blocs, et seulement les catégories qui existent dans la langue du paquet. Chaque choix
// se comprend sans le nom de son bloc (tous les lecteurs d'écran ne l'annoncent pas). Une catégorie déjà portée par la
// fiche mais absente de la liste (venue d'un paquet, ou d'une autre langue) reste proposée : elle n'est jamais changée
// sans que l'enseignant le décide.
const kindOptions = (lang, current, first) => {
  const groups = kindsFor(lang), known = groups.some(([, ks]) => ks.includes(current));
  return `<option value="">${first}</option>${groups.map(([g, ks]) => `<optgroup label="${esc(t('posGroup_' + g))}">${ks.map(k => `<option value="${esc(k)}"${current === k ? ' selected' : ''}>${kindLabel(k, lang)}</option>`).join('')}</optgroup>`).join('')}${current && !known ? `<option value="${esc(current)}" selected>${cap(kindName(current, lang))}</option>` : ''}`;
};
// « Les catégories, avec un exemple » : une ligne par catégorie, l'exemple dans la langue du paquet.
// Ligne sous le champ « Catégorie » : l'exemple de la catégorie choisie, redit là où l'enseignant regarde après son choix ;
// et, pour une catégorie qui n'a jamais de question à choix, ce que ce choix change pour l'étudiant.
const kindLine = (k, lang) => { const ex = k && k !== 'autre' ? kindExample(k, lang) : ''; return ex ? `${t('kindEx')} <span lang="${esc(String(lang || '').slice(0, 2))}">${esc(ex)}</span>${choosable(k) ? '' : `<br>${t('kindWritten')}`}` : ''; };
// La case « Cette image montre les mots de l'expression » n'a de sens que s'il y a une image, et pour une expression ou un proverbe.
// Image par forme : la seconde image n'est proposée que pour un NOM à deux formes (« un serveur / une serveuse ») ; l'enseignant
// ne la donne que si le mot désigne une personne (l'appli ne le devine pas). Rend la seconde forme, ou '' s'il n'y en a pas.
const pairOf = (word, pos, lang) => { const f = kindOf({ pos }) === 'nom' ? formsOf({ word, pos }, lang) : []; return f.length === 2 ? f.map(x => x.text) : ['', '']; };
const secondOf = (word, pos, lang) => pairOf(word, pos, lang)[1];
function syncSecond(form) {
  const box = form?.querySelector('[data-img2]'); if (!box) return;
  const second = secondOf(form.word?.value || '', form.pos?.value || '', editing()?.lang);
  const gone = form.querySelector('[data-img2gone]'); if (gone) gone.hidden = !!second || !S.draft?.image2;      // jamais de perte silencieuse : l'enseignant est prévenu avant d'enregistrer
  box.hidden = !second; if (second) { box.querySelector('legend').textContent = t('fImg2', second); box.querySelector('input[type=file]').setAttribute('aria-label', t('fImg2', second)); }
  const one = form.querySelector('[data-img1]'); if (one) one.textContent = second ? t('fImg2', pairOf(form.word?.value || '', form.pos?.value || '', editing()?.lang)[0]) : t('fImg');      // avec deux images, chacune dit sa forme
}
// Case « Le complément se place aussi après la particule » : seulement pour un « prepositional & phrasal verb » d'un paquet
// d'anglais. C'est l'enseignant qui le dit : l'application ne devine pas si « turn on the light » se dit.
// La case « le pronom reste après le verbe » (penser à lui, acercarse a él) : français et espagnol, fiche à mot d'attente
// dont le complément de personne suit « à » (« a »). Exemples dans la langue du paquet.
const tonicFits = (lang, kind, word) => ['fr', 'es'].includes(String(lang || '').slice(0, 2)) && takesHolder(kind) && tonicAsk(word, lang);
const TONIC_EX = { fr: ['à', 'penser à lui', 's’intéresser à elle', 'lui téléphoner'], es: ['a', 'acercarse a él', 'referirse a ella', 'llamarlo'] };
const tonicEx = lang => TONIC_EX[String(lang || '').slice(0, 2)] || TONIC_EX.fr;
const syncTonic = form => { const box = form?.querySelector('[data-tonic]'), d = editing(); if (box && d) box.hidden = !tonicFits(d.lang, form.pos?.value ? kindOf({ pos: form.pos.value }) : '', form.word?.value || ''); };
const eitherFits = (lang, kind) => String(lang || '').slice(0, 2) === 'en' && kind === 'verbe prépositionnel';
function syncLiteral(form) { const lit = form?.querySelector('[data-literal]'); if (lit) lit.hidden = !(S.draft?.image && canBeLiteral(kindOf({ pos: form.pos?.value }))); }
const kindHelp = lang => `<details class="more kindhelp"><summary>${t('kindHelp')}</summary><p class="sethint">${t('kindHelpNote')}</p>${kindsFor(lang).map(([g, ks]) => `<h3>${t('posGroup_' + g)}</h3>
  <dl class="kinds">${ks.map(k => `<dt${kindVariant(k, lang) !== k ? ` lang="${esc(String(lang).slice(0, 2))}"` : ''}>${cap(kindName(k, lang))}</dt>${Object.hasOwn(STR.fr, 'posDef_' + kindVariant(k, lang)) ? `<dd>${t('posDef_' + kindVariant(k, lang))}</dd>` : Object.hasOwn(STR.fr, 'posDef_' + k) ? `<dd>${t('posDef_' + k)}</dd>` : ''}${kindExample(k, lang) ? `<dd class="ex" lang="${esc(lang)}">${esc(kindExample(k, lang))}</dd>` : ''}`).join('')}</dl>`).join('')}</details>`;
// Ce qu'il reste à compléter à la main dans un paquet : fiches sans catégorie, noms sans genre (français, espagnol).
const unsorted = d => d.cards.filter(c => kindOf(c) === 'autre');
const ungendered = d => d.cards.filter(c => needsGender(c, d.lang));
const sortNotice = deck => { const n = unsorted(deck).length + ungendered(deck).length; return n ? { id: deck.id, n } : undefined; };

function home() {
  // « Le troupeau a commencé » : au moins un mot déjà travaillé, dans n'importe quel paquet.
  const begun = S.decks.some(d => { const P = S.progress[d.id]; return !!P && d.cards.some(c => !isNew(P[c.id])); });
  return `${TEACHER ? `<button class="link" data-action="teacher">← ${t('eBack')}</button>` : ''}<header class="top${begun ? ' short' : ''}">${pachySVG(147, 'idle')}<h1>Pachynapse<span class="edition">${EDITION}</span></h1>
      ${begun ? '' : `<p class="tagline">${t('tagline')}</p>`}
      <button class="rulesbtn" data-action="rules" aria-label="${esc(t('rules'))}" title="${esc(t('rules'))}">${TROMPE}</button>${SAVANNA}</header>
    ${S.sandbox ? sandboxBar(true) : ''}${banners()}
    ${finMsg()}${!TEACHER && mixOffer().length > 1 ? `<button class="secondary mixbtn" data-action="mix">${AGAIN} ${t('mxTitle')}</button>` : ''}<section class="decks">${recent().map(deckCard).join('')}</section>${!TEACHER && !live().length ? `<p class="nodeck">${t('finNone')}</p>` : ''}
    <section class="tools" aria-label="${t('toolsLabel')}">
    <details class="card settings" data-k="set"><summary>${ICON.gear} ${t('settings')}</summary>
      ${setrow('appLang', seg('lang', S.lang, [['auto', t('auto')], ...Object.entries(LANG_NAMES)]))}
      <p class="sethint">${t('autoHint')}</p>
      ${setrow('help', seg('help', S.help, [['none', t('helpNone')], ...Object.entries(LANG_NAMES)]))}
      ${S.help !== 'none' && live().some(d => d.cards.length && d.cards.every(c => c.definition && gloss(c, helpFor(d)))) ? setrow('senseSet', seg('sense', S.sense, [['auto', t('auto')], ['target', t('senseTarget')], ['own', t('senseOwn')]])) + `<p class="sethint">${t('senseHint')}</p>` : ''}
      ${S.langsAsked.length ? `<div class="setrow"><span id="lgset">${t('lgTitle')}</span><div class="placelist" role="group" aria-labelledby="lgset">${S.langsAsked.map(l => `<button type="button" class="pick" data-action="lang-set" data-value="${esc(l)}" aria-pressed="${S.langs.includes(l)}"${ownLang(l)}>${esc(ownName(l))}</button>`).join('')}<button type="button" class="pick" data-action="lang-other" aria-pressed="${S.langsOther}">${t('lgOther')}</button></div></div>` : ''}
      ${live().some(d => !planned(d)) ? setrow('duration', seg('minutes', S.minutes, [3, 5, 10, 15].map(m => [m, t('min', m)]))) : ''}
      ${setrow('sound', seg('sound', S.sound ? '1' : '0', [['1', t('on')], ['0', t('off')]]))}
      ${setrow('voiceAuto', seg('voice', S.voice ? '1' : '0', [['1', t('onF')], ['0', t('offF')]]))}
      <p class="sethint">${t('voiceHint')}</p>
      ${live().filter(d => !planned(d) && started(d.id)).map(d => `<p class="resetrow">${resetLink(d, esc(t('resetOf', d.name)))}</p>`).join('')}
    </details>
    ${backupView()}
    ${live().some(planned) ? '' : `<details class="card settings remind" data-k="rem"><summary>${ICON.bell} ${t('remTitle')}</summary>
      <p class="sethint">${t('remIntro')}</p>
      <div class="setrow"><label for="remtime">${t('remTime')}</label><input id="remtime" type="time" data-remind="time" value="${esc(S.remind.time)}"></div>
      <div class="setrow"><span id="remdays">${t('remDays')}</span>${dayPills('aria-labelledby="remdays"')}</div>
      <p class="sethint">${t('remAdvFree')}</p>
      <div class="stack"><button class="secondary" data-action="remind">${ICON.cal} ${t('remAdd')}</button></div>
      <p class="sethint">${t('remHint')}</p>
    </details>`}
    <label class="toolrow filelabel dropzone">${ICON.open} <span class="droptext">${t('openPacket')}<small class="drophint">${t('dropHint')}</small></span><input type="file" class="vh" data-file="packet" accept=".json,.zip,.apkg,application/json,application/zip"></label>
    </section>
    ${finished()}
    <p class="footlinks">${TEACHER ? `<button class="link" data-action="teacher">${t('teacher')}</button>` : ''}<button class="link" data-action="privacy">${t('pvLink')}</button></p>`;
}

// ---------- Espace enseignant ----------

function teacherView() {
  const T = S.tuto;
  const model = (k, title, sub) => `<li><b>${t(title)}</b><span class="meta">${t(sub)}</span>
    <span class="row"><button class="secondary small" data-action="dl" data-model="${k}">${t('download')}</button>
    <button class="secondary small" data-action="copy" data-model="${k}">${t('copy')}</button>
    <button class="secondary small" data-action="try" data-model="${k}">${t('tryIt')}</button></span></li>`;
  const row = (name, need, what) => `<tr><th scope="row">${name}</th><td>${t(need)}</td><td>${t(what)}</td></tr>`;
  const levels = cur => `<option value="">${t('choose')}</option>${LEVELS.map(l => opt(l, cur, l)).join('')}`;
  // Les trois nombres du contrôle, sous le nom du paquet ; un nombre à zéro ne s'affiche pas.
  return `<header class="thead"><button class="link" data-action="home">${t('asStudent')} →</button>
    <h1 tabindex="-1">${t('tTitle')}</h1><p class="lead">${t('tuLead')}</p><button class="secondary" data-action="defis">${tusks(20)} ${t('labTitle')}</button></header>
    ${banners()}
    <section class="card tcreate"><h2>${t('tuCreate')}</h2><p>${t('tuCreateLead')}</p>
      ${T ? `<div class="turesume"><p>${fill('tuAt', `<b>${esc(tuLabel(T))}</b>`, tuScreen(T).step)}</p><button type="button" class="primary" data-action="tuto-open">${t('tuResume')}</button></div>
        ${S.tu.confirmNew ? `<div class="banner warn" role="alert"><p>${t('tuNewSure')}</p><div class="row"><button type="button" class="secondary" data-action="tuto-new-yes">${t('tuNewYes')}</button><button type="button" class="link" data-action="tuto-new-no">${t('cancel')}</button></div></div>`
        : `<button type="button" class="link" data-action="tuto-new">${t('tuNew')}</button>`}`
      : `<button type="button" class="primary" data-action="tuto-start">${t('tuCreate')}</button>`}</section>
    <section class="card"><h2>${t('myDecks')}</h2><ul class="decklist">${S.decks.map(d => `<li class="tdeck" data-id="${esc(d.id)}">
      <span><b lang="${esc(d.lang)}">${esc(d.name)}</b><br><span class="meta">${esc(Object.hasOwn(LANG_NAMES, d.lang) ? LANG_NAMES[d.lang] : d.lang)} · ${lvLabel(d)} · ${t('nCards', d.cards.length)}${d.days ? ' · ' + t('tDaysMeta', d.days) : ''}${d.seen ? ' · ' + t('tSeenMeta') : ''}</span>${auditChips(d)}</span>
      <span class="row"><button class="secondary small" data-action="edit" data-id="${esc(d.id)}">${t('edit')}</button>
      <button class="secondary small" data-action="images" data-id="${esc(d.id)}">${t('imgBtn')}</button>
      <button class="secondary small" data-action="tour" data-id="${esc(d.id)}">${t('tourBtn')}</button>
      <button class="secondary small" data-action="export" data-id="${esc(d.id)}">${t('exportBtn')}</button>
      ${S.confirmDel === d.id ? `<button class="link danger" data-action="del-yes" data-id="${esc(d.id)}">${t('delSure')}</button>` : `<button class="link" data-action="name-ask" data-id="${esc(d.id)}">${t('renameShort')}</button><button class="link" data-action="del" data-id="${esc(d.id)}">${t('del')}</button>`}</span>${S.nameId === d.id ? nameAsk(d) : ''}</li>`).join('')}</ul></section>
    <details class="card more tfold import" data-k="timport"><summary>${t('openPacket')}</summary>
      <form data-submit="import">
        <label>${t('filesLabel')} <input name="files" type="file" multiple accept=".zip,.apkg,.json,.csv,.tsv,.txt,image/*,audio/*"><span class="sethint">${t('filesHint')}</span></label>
        <details class="more"><summary>${t('pasteSum')}</summary>
          <label>${t('pasteLabel')} <textarea name="text" rows="4" spellcheck="false"></textarea></label></details>
        <details class="more"><summary>${t('csvOpts')}</summary>
          <label>${t('deckName')} <input name="name" autocomplete="off"></label>
          <label>${t('deckLang')} <select name="lang">${langOpts('fr')}</select></label>
          <label>${t('level')} <select name="level">${levels('')}</select></label></details>
        <details class="more"><summary>${t('fRhythmSum')}</summary>
        <fieldset class="rhythm"><legend>${t('fRhythm')}</legend>
          <p class="sethint">${t('fRhythmHint')}</p>
          <label>${t('fDays')} <input name="days" type="number" min="${PLAN_DAYS.min}" max="${PLAN_DAYS.max}" step="1" inputmode="numeric" value="" autocomplete="off"><span class="sethint">${t('fDaysHint', PLAN_DAYS.min, PLAN_DAYS.max)}</span></label>
          <label class="pick"><input type="checkbox" name="seen"> <span>${t('fSeen')}</span></label><p class="sethint">${t('fSeenHint')}</p></fieldset>
        </details>
        <button class="primary">${t('importBtn')}</button>
      </form></details>
    <details class="card more tfold sbcard" data-k="tsb"${S.sandbox ? ' open' : ''}><summary>${t('sbTitle')}</summary>
      <p>${t('tuSbLine')}</p>${infoNote(t('sbMore'), t('sbTitle'))}
      <div class="row"><button type="button" class="primary" data-action="sb-on">${t(S.sandbox ? 'sbResume' : 'sbStart')}</button>${S.sandbox ? `<button type="button" class="link" data-action="sb-off">${t('sbQuit')}</button>` : ''}</div></details>
    <details class="card more tfold" data-k="tmanual"><summary>${t('manual')}</summary>
      <ol class="steps">${t('tSteps').map(s => `<li>${s}</li>`).join('')}</ol>
      <h2>${t('tModels')}</h2><ul class="models">
      ${model('fr', 'tModelFr', 'tModelFrSub')}${model('en', 'tModelEn', 'tModelEnSub')}${model('es', 'tModelEs', 'tModelEsSub')}</ul>
      <h2>${t('tCols')}</h2><div class="scroll"><table>
      <thead><tr><th>${t('colName')}</th><th>${t('colNeed')}</th><th>${t('colWhat')}</th></tr></thead><tbody>
      ${row('Word', 'yes', 'cWord')}${row('Definition', 'oneOf', 'cDef')}${row('Traduction FR<br>Traduction EN', 'oneOf', 'cTr')}
      ${row('Example 1', 'advised', 'cEx')}${row('Example 2<br>… Example 5', 'advised', 'cEx2')}${row('Situation', 'advised', 'cSit')}${row('Distracteurs', 'advised', 'cTraps')}
      ${row('Nature', 'advised', 'cPos')}${row('Genre', 'advised', 'cGender')}
      ${row('Category', 'advised', 'cCat')}${row('Famille', 'optional', 'cFam')}
      ${row('Image', 'optional', 'cImg')}${row('Image 2', 'optional', 'cImg2')}${row('Audio', 'optional', 'cAudio')}${row('IPA', 'optional', 'cIpa')}${row('Faux ami', 'optional', 'cFriend')}
      </tbody></table></div></details>
    ${accessCard()}`;
}

// ---------- Pas à pas « Créer un paquet » ----------
// Une chose à la fois : chaque écran dit où l'on est (ici, ou dans son IA), le geste à faire et ce qui prouve qu'il a réussi.
// L'état (écran, réglages, paquet reçu) est enregistré à chaque changement : l'enseignant peut fermer la page et reprendre.
const MAC = /Mac|iPhone|iPad|iPod/i.test(navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || '');
const modKey = () => (MAC ? 'Cmd' : 'Ctrl');
const TU_MAX = 5e6, TU_WORDS = 500;      // une réponse collée ou déposée : cinq millions de caractères au plus ; une liste : 500 mots
const TU_STEPS = ['tuStep1', 'tuStep2', 'tuStep3', 'tuStep4'];
const tuFresh = () => ({ copy: {}, err: '', help: false, paste: null, shown: '', confirmNew: false, all: false, note: null, out: new Map() });      // ce qui ne s'enregistre pas : messages de l'écran en cours
const tuBlank = () => ({ at: 'describe', lang: 'fr', level: '', multi: false, topic: '', has: true, words: '', count: 20, examples: 4, langs: '', grid: '3x3', deckId: '', pick: '', want: null, got: [], seen: [], brief: briefBlank(), extra: 0, src: [], linked: 0 });
const briefBlank = () => ({ goal: '', ctx: '', who: 'univ', kind: 'voc', need: 'base', spec: 'general', jargon: false, clear: false, variety: '', like: '', avoid: '' });
const tuWords = T => String(T.words || '').split(/\n+/).map(w => w.trim()).filter(Boolean);
const tuExpect = T => (T.has ? tuWords(T).length + T.extra : T.count);
const tuGoalErr = T => (T.brief.goal.trim().length < 12 ? ['tuErrGoal', 'goal'] : null);
const tuDeck = (T = S.tuto) => (T?.deckId && S.decks.find(d => d.id === T.deckId)) || null;
const tuLabel = T => tuDeck(T)?.name || T.topic.trim() || t('tuNoName');
const tuDescribeErr = T => (!LEVELS.includes(T.level) ? ['tuErrLevel', 'level'] : !T.topic.trim() ? ['tuErrTopic', 'topic'] : T.has && tuWords(T).length < 3 ? ['tuErrWords', 'words'] : T.has && tuWords(T).length > TU_WORDS ? ['tuErrMany', 'words'] : null);
const lvLabel = d => (d.multi ? t('multi') : esc(d.level));      // ce que l'on affiche comme niveau d'un paquet
const exportName = d => { const lv = (d.multi ? '' : d.level || '').toLowerCase(), base = slug(d.name); return lv && !base.split('-').includes(lv) ? `${base}-${lv}` : base; };
S.tuto = null; S.tu = tuFresh();

// Les écrans, dans l'ordre. Pour en ajouter un (les écrans d'images, par exemple) : une ligne de plus dans cette liste, à sa
// place. « when » dit si l'écran s'applique (sinon il est sauté, dans les deux sens) ; « check » refuse d'avancer et renvoie
// [clé du message, champ fautif] ; « acts » remplace le bouton « C'est fait » ; « help » nomme les cas de dépannage montrés.
const TUTO = [
  { id: 'describe', step: 1, place: 'here', title: 'tuT1', body: tuDescribeView, check: tuDescribeErr, see: T => (T.has ? fill('tuSee1', `<span data-tucount>${esc(tn('tuWordsN', tuWords(T).length))}</span>`) : ''), help: ['nocount'] },
  { id: 'goal', step: 1, place: 'here', title: 'tuTGoal', body: tuGoalView, check: tuGoalErr, help: [] },
  { id: 'copy', step: 2, place: 'here', title: 'tuT2', body: tuCopyView, see: () => esc(t('tuSee2')), help: ['nocopy'] },
  { id: 'ai', step: 2, place: 'ai', title: 'tuT3', body: () => `<ol class="tunum"><li>${t('tuAi1')}</li><li>${t('tuAi2')}</li><li>${t('tuAi3', modKey())}</li></ol>`, see: () => esc(t('tuSee3')), help: ['ask', 'stop', 'panel', 'file', 'noicon', 'notcards', 'limit'] },
  { id: 'paste', step: 3, place: 'here', title: 'tuT4', body: tuPasteView, acts: tuPasteActs, help: ['stop', 'panel', 'file', 'noicon', 'notcards', 'limit'] },
  { id: 'review', step: 3, place: 'here', title: 'tuT5', body: tuReviewView, ok: 'tuReviewed', see: T => esc(tn('tuSee5', tuDeck(T).cards.length, tuDeck(T).name)), help: [] },
  // Les scènes, une fois les fiches validées (24 décembre 2026) : la demande est écrite d'après les fiches, la réponse est vérifiée ici.
  { id: 'scask', step: 3, place: 'here', title: 'scT1', body: scAskView, acts: () => `<button type="button" class="primary" data-action="tu-done">${t('scPasted')}</button><button type="button" class="link" data-action="tu-scskip">${t('scSkip')}</button>`, help: ['nocopy'] },
  { id: 'scpaste', step: 3, place: 'here', title: 'scT2', body: scPasteView, help: ['stop', 'notcards'] },
  { id: 'images', step: 3, place: 'here', title: 'tuT6', body: tuImagesView, acts: T => (T.pick === 'ai' || T.pick === 'own' ? `<button type="button" class="primary tuwide" data-action="tu-done">${t('tuDone')}</button>` : `<p class="sethint">${t('tuPickHint')}</p>`), help: [] },
  // Les images (facultatif). Avec les dessins de son IA : cinq gestes ; puis, s'il en manque, l'écran des images manquantes.
  { id: 'imwords', im: 'imTagOpt', step: 3, place: 'here', title: 'imT1', when: T => T.pick === 'ai', body: imWordsView, acts: () => `<button type="button" class="primary" data-action="im-save">${t('imSaveList')}</button>`, help: [] },
  { id: 'imask', im: 'imTag', step: 3, place: 'here', title: 'imT2', when: T => T.pick === 'ai', body: imAskView, see: () => esc(t('imSee2')), help: ['imcopy'] },
  { id: 'imdraw', im: 'imTag', step: 3, place: 'ai', title: 'imT3', when: T => T.pick === 'ai', body: imDrawView, see: T => esc(tn('imSeeDraw', imSheets(T), gridOf(tuDeck(T).grid).n)), after: () => `<p class="sethint">${t('imRefuse')}</p>`, help: ['imrefuse', 'imtext', 'limit', 'ask'] },
  { id: 'imdrop', im: 'imTag', step: 3, place: 'here', title: 'imT4', when: T => T.pick === 'ai', body: imDropView, see: imDropSee, after: T => (T.got.length < imSheets(T) ? `<p class="sethint">${t('imDropMore')}</p>` : ''), help: ['imfile', 'imtext'] },
  { id: 'imcheck', im: 'imTag', step: 3, place: 'here', title: 'imT5', when: T => T.pick === 'ai', body: imCheckView, after: T => (imCheckList(T).length ? `<p class="sethint">${t('imCheckTip')}</p>` : ''),
    acts: T => `<button type="button" class="primary tuwide" data-action="tu-done">${t('tuDone')}</button><p class="sethint imleft" data-imleft>${esc(imLeftText(T))}</p>`, help: ['imwrong'] },
  { id: 'imown', im: 'imTagOwn', step: 3, place: 'here', title: 'imT7', when: T => T.pick === 'own', body: imOwnView, help: ['imfile'] },
  { id: 'immiss', im: 'imTagEnd', step: 3, place: 'here', title: T => tn('imMissTitle', imMissing(T).length), when: T => (T.pick === 'ai' || T.pick === 'own') && imMissing(T).length > 0, body: imMissView, acts: () => `<p class="sethint">${t('tuPickHint')}</p>`, help: [] },
  { id: 'export', step: 4, place: 'here', title: 'tuT7', body: tuExportView, ok: 'tuFinish', help: ['nofile'] },
];
const tuList = T => TUTO.filter(s => !s.when || s.when(T));
const tuScreen = T => tuList(T).find(s => s.id === T.at) || TUTO[0];
// Aucun écran n'est montré avant que ce qui le précède soit fait : sans réglages, on décrit ; sans paquet reçu, on colle.
function tuSettle(T) {
  const i = TUTO.findIndex(s => s.id === T.at), max = tuDescribeErr(T) ? 0 : tuGoalErr(T) && !tuDeck(T) ? 1 : tuDeck(T) ? TUTO.length : TUTO.findIndex(s => s.id === 'paste');
  if (i < 0 || i > max) T.at = TUTO[Math.max(0, Math.min(i, max))].id;
  // Un écran qui ne s'applique plus (plus d'image manquante, autre choix d'images) : le suivant qui s'applique.
  if (!tuList(T).some(s => s.id === T.at)) T.at = (TUTO.slice(TUTO.findIndex(s => s.id === T.at)).find(s => !s.when || s.when(T)) || TUTO[0]).id;
  return T;
}
// État relu depuis le stockage : chaque champ est contrôlé (forme et bornes) avant de servir.
function cleanTuto(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const str = (x, n) => (typeof x === 'string' ? x.slice(0, n) : ''), int = (x, lo, hi, d) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.round(x))) : d);
  const T = { at: TUTO.some(s => s.id === v.at) ? v.at : 'describe', lang: typeof v.lang === 'string' && Object.hasOwn(LANG_NAMES, v.lang) ? v.lang : 'fr', level: LEVELS.includes(v.level) ? v.level : '', multi: v.multi === true, topic: str(v.topic, 80), has: v.has !== false,
    words: str(v.words, 40000), count: int(v.count, 3, 500, 20), examples: int(v.examples, 2, 5, 4), langs: str(v.langs, 80), grid: GRIDS.includes(v.grid) ? v.grid : '3x3', deckId: safeKey(v.deckId), pick: ['none', 'ai', 'own'].includes(v.pick) ? v.pick : '',
    brief: (b => { const o = briefBlank(), x = b && typeof b === 'object' ? b : {}; for (const [k, n] of [['goal', 400], ['ctx', 200], ['like', 300], ['avoid', 300]]) o[k] = str(x[k], n); for (const k of ['who', 'kind', 'need', 'spec']) if (BRIEF[k].includes(x[k])) o[k] = x[k]; o.jargon = x.jargon === true; o.clear = x.clear === true; if (Object.values(VARIETIES).flat().includes(x.variety)) o.variety = x.variety; return o; })(v.brief),
    extra: int(v.extra, 0, 200, 0), linked: int(v.linked, 0, 999, 0), src: Array.isArray(v.src) ? v.src.slice(0, TU_WORDS).map(x => ({ word: str(x?.word, 120), def: str(x?.def, 400) })).filter(x => x.def) : [],
    // Images : mots cochés (identifiants de fiches), planches reçues (numéro et vignette redessinée par l'appli), dessins jugés bons.
    want: Array.isArray(v.want) ? v.want.filter(x => safeKey(x)).slice(0, DECK_LIMITS.cards) : null,
    got: Array.isArray(v.got) ? v.got.filter(g => g && Number.isInteger(g.n) && g.n >= 1 && g.n <= 999).slice(0, 250).map(g => ({ n: g.n, th: imThumb(g.th) })) : [],
    seen: Array.isArray(v.seen) ? v.seen.filter(x => safeKey(x)).slice(0, 2 * DECK_LIMITS.cards) : [] };
  if (T.deckId && !S.decks.some(d => d.id === T.deckId)) T.deckId = '';      // le paquet a été supprimé depuis
  return tuSettle(T);
}
let tuTimer = 0;
const tuSave = () => { clearTimeout(tuTimer); return store.set('tuto', S.tuto ? { ...S.tuto } : null); };
function tuShow(id, err = '') {      // changement d'écran : le haut de la page, et le titre reçoit le focus
  const T = S.tuto; if (!TEACHER || !T) return;
  if (id) T.at = id; tuSettle(T); S.tu = { ...tuFresh(), copy: S.tu.copy, err }; S.view = 'tuto'; S.notice = null; S.focusTitle = true; tuSave(); window.scrollTo?.(0, 0); render();
}
const tuStep = by => { const T = S.tuto, L = tuList(T), i = L.findIndex(s => s.id === T.at) + by; if (i >= 0 && i < L.length) tuShow(L[i].id); };
function tuEnd() {      // « C'est fini » : le pas à pas est oublié, le paquet reste dans « Mes paquets »
  const name = tuLabel(S.tuto); S.tuto = null; S.tu = tuFresh(); tuSave(); S.view = 'teacher'; S.notice = { text: t('tuFinished', name) }; S.focusTitle = true; window.scrollTo?.(0, 0); render();
}
function tuDone() {
  const T = S.tuto, s = tuScreen(T), L = tuList(T), bad = s.check?.(T);
  if (bad) {      // le message s'affiche sans redessiner l'écran : rien de ce qui est écrit n'est perdu, et le champ fautif reçoit le focus
    S.tu.err = bad[0]; const p = app.querySelector('[data-tuerr]'); if (p) { p.textContent = t(bad[0]); p.hidden = false; }
    return app.querySelector(`[data-tu="${bad[1]}"]`)?.focus();
  }
  if (L.indexOf(s) === L.length - 1) tuEnd(); else tuStep(1);
}

// Étape atteignable depuis la frise : celles déjà faites, et les suivantes si ce qui les précède est fait. Le paquet reçu n'est jamais perdu.
const TU_FIRST = { 1: 'describe', 2: 'copy', 3: 'paste', 4: 'export' };
const tuReach = (T, n) => n === 1 || (!tuDescribeErr(T) && (!!tuDeck(T) || (n < 4 && !tuGoalErr(T))));
function tutoView() {
  const T = S.tuto, U = S.tu, L = tuList(T), s = tuScreen(T), i = L.indexOf(s), same = L.filter(x => x.step === s.step && !x.im);      // les écrans d'images, facultatifs, ont leur propre compte
  const imG = ['imask', 'imdraw', 'imdrop', 'imcheck'], tag = !s.im ? '' : ' · ' + t('imTag') + ' · ' + (imG.includes(s.id) ? t('tuGesture', imG.indexOf(s.id) + 1, imG.length) : t(s.im));
  const frieze = `<ol class="tufrise" aria-label="${esc(t('tuSteps'))}">${TU_STEPS.map((k, j) => { const st = j + 1 < s.step ? 'done' : j + 1 === s.step ? 'now' : '';
    const inner = `<span class="num" aria-hidden="true">${st === 'done' ? '✓' : j + 1}</span><span>${t(k)}</span>${st === 'done' ? `<span class="vh"> ${t('tuStepDone')}</span>` : ''}`, open = st !== 'now' && tuReach(T, j + 1);
    return `<li class="${st}"${st === 'now' ? ' aria-current="step"' : ''}>${open ? `<button type="button" data-action="tu-goto" data-v="${j + 1}">${inner}</button>` : inner}</li>`; }).join('')}</ol>`;
  const where = `<p class="tuwhere"><span class="tuplace ${s.place}">${t(s.place === 'ai' ? 'tuInAi' : 'tuHere')}</span><span class="meta">${t('tuStepN', s.step)}${s.im ? tag : same.length > 1 ? ' · ' + t('tuGesture', same.indexOf(s) + 1, same.length) : ''}</span></p>`;
  const see = U.help ? '' : s.see?.(T) || '';
  const card = U.help ? tuHelpView(s) : `<h1 tabindex="-1">${typeof s.title === 'function' ? esc(s.title(T)) : t(s.title)}</h1>${s.body(T, U)}
    ${see ? `<p class="tusee"><b>${t('tuSee')}</b> ${see}</p>` : ''}${s.after ? s.after(T, U) : ''}
    <p class="again" role="alert" data-tuerr${U.err ? '' : ' hidden'}>${U.err ? esc(t(U.err)) : ''}</p>
    <div class="tuacts">${s.acts ? s.acts(T, U) : `<button type="button" class="primary tuwide" data-action="tu-done">${t(s.ok || 'tuDone')}</button>`}</div>
    <p class="tulinks"><button type="button" class="link" data-action="tu-help">${t('tuNotThat')}</button>${i > 0 ? `<button type="button" class="link" data-action="tu-back">${t('tuBack')}</button>` : ''}</p>`;
  return `<header class="tuhead"><p class="tuname">${t('tuCreate')}</p><button type="button" class="link" data-action="tuto-quit">${t('tuQuit')}</button></header>
    ${frieze}${store.isPersistent() ? '' : `<p class="banner warn">${t('notSaved')}</p>`}
    <section class="card tucard">${where}${card}</section>`;
}

function tuDescribeView(T) {
  return `<div class="tufields"><label>${t('bLang')} <select data-tu="lang">${langOpts(T.lang)}</select></label>
      <label>${t('tuLevel')} <select data-tu="level"><option value="">${t('choose')}</option>${LEVELS.map(l => opt(l, T.level, l)).join('')}</select><span class="sethint">${t('tuLevelHint')}</span></label>
      <label>${t('tuMulti')} <select data-tu="multi">${opt('0', T.multi ? '1' : '0', t('tuMulti0'))}${opt('1', T.multi ? '1' : '0', t('tuMulti1'))}</select><span class="sethint">${t('tuMultiHint')}</span></label>
      <label>${t('tuName')} <input data-tu="topic" value="${esc(T.topic)}" maxlength="60" autocomplete="off"><span class="sethint">${t('tuNameHint')}</span></label></div>
    <fieldset class="tuhas"><legend>${t('tuHasQ')}</legend>
      <label class="tuopt"><input type="radio" name="tuhas" data-tu="has" value="1"${T.has ? ' checked' : ''}><span><b>${t('tuHasYes')}</b><span>${t('tuHasYesSub')}</span></span></label>
      <label class="tuopt"><input type="radio" name="tuhas" data-tu="has" value="0"${T.has ? '' : ' checked'}><span><b>${t('tuHasNo')}</b><span>${t('tuHasNoSub')}</span></span></label></fieldset>
    ${T.has ? `<label class="tufield">${t('tuWords')} <textarea data-tu="words" rows="6" spellcheck="false" autocomplete="off">${esc(T.words)}</textarea><span class="sethint">${t('tuWordsHint')}</span></label>
      <p class="tucount" data-tucount aria-live="polite">${esc(tn('tuWordsN', tuWords(T).length))}</p>
      ${xlView()}
      <label class="tufield">${t('tuExtra')} <input data-tu="extra" type="number" min="0" max="200" inputmode="numeric" value="${T.extra}"><span class="sethint">${t('tuExtraHint')}</span></label>`
    : `<label class="tufield">${t('tuCount')} <input data-tu="count" type="number" min="3" max="500" inputmode="numeric" value="${T.count}"></label>`}
    <details class="more tumore" data-k="tumore"><summary>${t('tuMore')}</summary>
      <label class="tufield">${t('bEx')} <select data-tu="examples">${[2, 3, 4, 5].map(n => opt(n, T.examples, t('bExN', n))).join('')}</select><span class="sethint">${t('bExHint')}</span></label>
      <p class="banner" role="status" data-exwarn${T.examples > 2 ? ' hidden' : ''}>${T.examples === 2 ? t('bExWarn2') : ''}</p>
      <label class="tufield">${t('bLangs')} <input data-tu="langs" value="${esc(T.langs)}" placeholder="${t('bLangsPh')}" maxlength="80" autocomplete="off"><span class="sethint">${t('bLangsHint')}</span></label>
      <label class="tufield">${t('bGrid')} <select data-tu="grid">${GRIDS.map(g => opt(g, T.grid, t('gridOpt', gridOf(g).n, gridOf(g).cols, gridOf(g).rows))).join('')}</select></label></details>`;
}
// Saisie de l'écran 1 : l'état suit chaque frappe, sans redessiner la page (le curseur et le texte restent en place).
function tuInput(k, el) {
  const T = S.tuto, v = String(el.value ?? '');
  if (k === 'lang') { if (Object.hasOwn(LANG_NAMES, v)) T.lang = v; }
  else if (k === 'level') T.level = LEVELS.includes(v) ? v : '';
  else if (k === 'multi') { T.multi = v === '1'; const d = tuDeck(T); if (d) { d.multi = T.multi || undefined; saveDecks(); } }
  else if (k === 'topic') T.topic = v.slice(0, 80);
  else if (k === 'words') { T.words = v.slice(0, 40000); const n = tn('tuWordsN', tuWords(T).length); for (const x of app.querySelectorAll('[data-tucount]')) x.textContent = n; }
  else if (k === 'count') T.count = Math.min(500, Math.max(3, Math.round(+v) || 20));
  else if (k === 'extra') T.extra = Math.min(200, Math.max(0, Math.round(+v) || 0));
  else if (['goal', 'ctx', 'like', 'avoid'].includes(k)) T.brief[k] = v.slice(0, k === 'goal' ? 400 : k === 'ctx' ? 200 : 300);
  else if (['who', 'kind', 'need', 'spec'].includes(k)) { if (BRIEF[k].includes(v)) T.brief[k] = v; }
  else if (k === 'variety') { if ((VARIETIES[T.lang] || []).includes(v)) T.brief.variety = v; }
  else if (k === 'jargon' || k === 'clear') T.brief[k] = v === '1';
  else if (k === 'examples') { T.examples = Math.min(5, Math.max(2, Math.round(+v) || 4)); const w = app.querySelector('[data-exwarn]'); if (w) { w.hidden = T.examples > 2; w.textContent = T.examples === 2 ? t('bExWarn2') : ''; } }
  else if (k === 'langs') T.langs = v.slice(0, 80);
  else if (k === 'grid') { if (GRIDS.includes(v)) T.grid = v; }
  else if (k === 'has') { T.has = v === '1'; S.tu.err = ''; tuSave(); render(); return app.querySelector('[data-tu=has]:checked')?.focus(); }      // un autre champ apparaît : seul cas où l'écran est redessiné
  else return;
  const p = app.querySelector('[data-tuerr]'); if (p && !p.hidden) { p.hidden = true; p.textContent = ''; S.tu.err = ''; }
  clearTimeout(tuTimer); tuTimer = setTimeout(tuSave, 250);
}

// Bouton « Copier » à trois états : avant ; « copiée », écrit à côté du bouton ; échec, avec le texte à sélectionner à la main.
const TU_COPY = { sc: ['scCopy', 'scCopied', 'scManual'], scmore: ['scCopyMore', 'scCopied', 'scManual'], defs: ['defCopy', 'scCopied', 'scManual'], d1: ['tuCopy1', 'tuCopied1', 'tuManual1'], d2: ['imCopy2', 'imCopied2', 'imManual2'], msg: ['tuCopyMsg', 'tuCopiedMsg'], ask: ['tuCopyShort', 'tuCopiedShort'], cont: ['tuCopyShort', 'tuCopiedShort'] };
const tuPrompt = T => buildPrompts({ lang: T.lang, level: T.level, topic: T.topic, count: T.count, words: T.has ? T.words : '', grid: T.grid, examples: T.examples, langs: T.langs, brief: T.brief, extra: T.has ? T.extra : 0, scenes: false, multi: T.multi }).cards;
const tuMessage = T => plainSp(t('tuMsg', tuLabel(T), siteBase(), t('openPacket'), t('importedHome')));      // les mots exacts que l'étudiant verra sur sa page
function tuText(k) { const T = S.tuto; return (!T ? '' : k === 'd1' ? tuPrompt(T) : k === 'sc' || k === 'scmore' ? scPrompt(T, k === 'scmore') : k === 'defs' ? defPrompt(T) : k === 'd2' ? imPrompt(T) : k === 'msg' ? tuMessage(T) : k === 'ask' ? t('tuAskLine') : k === 'cont' ? t('tuContWord') : '').slice(0, 200000); }
function tuCopyBox(k, cls = 'secondary') {
  const st = S.tu.copy[k], [btn, ok, manual] = TU_COPY[k], short = k === 'ask' || k === 'cont';
  return `<div class="tucopy"><button type="button" class="${cls}" data-action="tu-copy" data-k="${k}">${t(btn)}</button><span class="tucopied" role="status" data-copied="${k}">${st === 'ok' ? t(ok) : ''}</span></div>
    <div class="tufail" data-fail="${k}"${st === 'fail' ? '' : ' hidden'}><p class="again"><b>${t('tuCopyFail')}</b> ${t(short ? 'tuCopyHowShort' : 'tuCopyHow', modKey())}</p>
      ${manual ? `<label>${t(manual)} <textarea readonly rows="6" data-manual="${k}">${st === 'fail' ? esc(tuText(k)) : ''}</textarea></label>` : ''}</div>`;
}
// Le résultat d'une copie s'écrit sans redessiner l'écran ; si l'écran a changé entre-temps, il n'y a plus rien à mettre à jour.
function tuCopied(k, st, text) {
  S.tu.copy[k] = st;
  for (const x of app.querySelectorAll(`[data-copied="${k}"]`)) x.textContent = st === 'ok' ? t(TU_COPY[k][1]) : '';
  for (const x of app.querySelectorAll(`[data-fail="${k}"]`)) x.hidden = st !== 'fail';
  const box = app.querySelector(`[data-manual="${k}"]`); if (box && st === 'fail') { box.value = text; box.focus(); box.select(); }
}
function tuCopy(k) {
  if (!Object.hasOwn(TU_COPY, k) || !S.tuto) return; const text = tuText(k);
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => tuCopied(k, 'ok', text), () => tuCopied(k, 'fail', text)); else tuCopied(k, 'fail', text);
}
function tuCopyView(T) {
  return `<p>${t('tuCopyLead')}</p><p class="sethint">${t('tuAiIs')}</p>${tuCopyBox('d1')}
    <details class="more"><summary>${t('tuShow1')}</summary><pre class="prompt" data-prompt="cards" tabindex="0">${esc(tuPrompt(T))}</pre></details>`;
}

// La réponse de l'IA : un texte collé, ou un fichier déposé ou choisi. Seules les fiches sont gardées ; le paquet est enregistré
// tout de suite dans « Mes paquets ». Une suite (« continue ») s'ajoute au même paquet, sans doublon.
function tuPasteView(T, U) {
  const d = tuDeck(T), N = tuExpect(T), n = d ? d.cards.length : 0, miss = Math.max(0, N - n), P = U.paste;
  return `<ol class="tunum"><li>${t('tuPaste1')}</li><li>${t('tuPaste2', modKey())}</li></ol>
    <label class="tufield tudrop" data-tudrop>${t('tuAnswer')} <textarea data-tupaste rows="6" spellcheck="false" autocomplete="off">${esc(U.shown)}</textarea></label>
    <p class="sethint">${t('tuPasteHint')}</p>
    <label class="secondary small filelabel tufile">${t('tuPickFile')}<input type="file" class="vh" data-file="tuanswer" accept=".json,.txt,.md,application/json,text/plain,text/markdown"></label>
    ${P?.more || P?.swap ? `<p class="banner" role="status">${t(P.swap ? 'tuSwapNow' : 'tuMoreNow')}</p>` : ''}
    ${P?.bad ? `<div class="banner warn tubad" role="alert"><p>${esc(t(P.key))}</p><button type="button" class="link" data-action="tu-help" data-case="notcards">${t('tuH_notcards')}</button></div>` : ''}
    ${d ? `<div class="banner ${miss ? 'warn' : 'good'} tugot" role="status"><p><b>${esc(tn('tuGot', n, N))}${miss ? ' ' + esc(tn('tuMiss', miss)) : ''}</b></p>
      ${miss ? `<progress class="tubar" max="${N}" value="${n}" aria-hidden="true"></progress><p>${t('tuMissHow')}</p>` : ''}${P?.note ? `<p>${esc(P.note)}</p>` : ''}</div><p class="sethint">${t('tuAddOr')} <button type="button" class="link" data-action="tu-replace">${t('tuReplace')}</button></p>` : ''}`;
}
function tuPasteActs(T) {
  const d = tuDeck(T), n = d ? d.cards.length : 0;
  return !d ? `<button type="button" class="primary tuwide" data-action="tu-read">${t('tuDone')}</button>`
    : n < tuExpect(T) ? `<button type="button" class="primary" data-action="tu-more">${t('tuMoreBtn')}</button><button type="button" class="link" data-action="tu-done">${esc(tn('tuGoWith', n))}</button>`
    : `<button type="button" class="primary tuwide" data-action="tu-done">${t('tuDone')}</button><button type="button" class="link" data-action="tu-more">${t('tuMoreBtn')}</button>`;
}
// Un nom libre : jamais celui d'un paquet déjà là, pour ne rien écraser (l'identifiant d'un paquet vient de son nom).
function tuFreeName(base) {
  const taken = n => S.decks.some(d => d.name === n || d.id === 'd' + hash(norm(n)));
  if (!taken(base)) return base;
  for (let i = 2; i < 200; i++) if (!taken(`${base} (${i})`)) return `${base} (${i})`;
  return `${base} (${Date.now()})`;
}
let tuBusy = false;      // une lecture à la fois : deux collages rapprochés ne se mélangent pas
async function tuRead(raw) {
  const T = S.tuto, U = S.tu; if (!T || tuBusy || S.view !== 'tuto' || T.at !== 'paste' || U.help) return;
  const text = String(raw ?? ''); U.err = '';
  U.shown = text.slice(0, 2000) + (text.length > 2000 ? '\n…' : '');      // la case ne montre que le début : un très long collage ne ralentit pas la page
  if (!text.trim()) { U.paste = { bad: true, key: 'tuErrPaste' }; return render(); }
  if (text.length > TU_MAX) { U.shown = ''; U.paste = { bad: true, key: 'tuTooBig' }; return render(); }
  tuBusy = true;
  try {
    const old = tuDeck(T); let deck, added, note = '';
    if (old) { const r = appendCards(old, text); deck = r.deck; added = r.added; note = added ? tn('tuAdded', added) : t('tuNoNew'); if (added) await hardenImages({ cards: deck.cards.slice(old.cards.length) }); }
    else {
      const want = T.topic.trim(), name = tuFreeName(want);
      deck = deckFromJSON(text, name, T.level); if (deck.lang !== T.lang) deck = prepare({ ...serialize(deck), lang: T.lang });      // la langue choisie à l'étape 1 fait foi
      deck.multi = T.multi || undefined; added = deck.cards.length; if (name !== want) note = t('tuRenamed', name); await hardenImages(deck);
    }
    if (added) { await ensureProgress(deck.id); keepDoubts(deck); S.decks = [...S.decks.filter(d => d.id !== deck.id), deck]; await saveDecks(); T.deckId = deck.id; await tuSave(); }
    U.paste = { note };
  } catch (e) { U.paste = { bad: true, key: e?.message === 'too-many' ? 'errMany' : e?.message === 'too-few' ? 'errFew' : 'tuErrRead' }; }
  finally { tuBusy = false; }
  if (S.view !== 'tuto' || S.tuto !== T) return;
  render(); (app.querySelector('.tugot') || app.querySelector('.tubad'))?.scrollIntoView?.({ block: 'nearest' });
}
async function tuFile(f) {
  const bad = key => { S.tu.paste = { bad: true, key }; render(); };
  if (!f || S.view !== 'tuto' || S.tuto?.at !== 'paste' || S.tu.help) return;
  if (!/\.(json|txt|md)$/i.test(f.name || '')) return bad('tuErrFileType');
  if (f.size > TU_MAX) return bad('tuTooBig');
  let text = ''; try { text = await f.text(); } catch { return bad('tuErrFile'); }
  tuRead(text);
}

function tuReviewView(T) {
  const d = tuDeck(T), n = ctCounts(d);
  return `<p>${t('tuReviewLead')}</p>
    <ul class="tunums">${[['fix', 'tuNFix'], ['check', 'tuNCheck'], ['tip', 'tuNTip']].map(([k, key]) => `<li class="${k}"><b>${n[k]}</b><span>${t(key)}</span></li>`).join('')}</ul>
    <button type="button" class="secondary" data-action="audit" data-id="${esc(d.id)}" data-back="tuto">${t('tuOpenAudit')}</button>
    ${defView(T, d)}
    ${d.sceneList?.length ? `<p>${tn('tuScenes', d.sceneList.length)}</p><button type="button" class="secondary" data-action="edit-scenes" data-id="${esc(d.id)}" data-back="tuto">${t('tuOpenScenes')}</button>` : ''}`;
}
// ---------- L'objectif ----------
const tuPick1 = (k, cur, opts) => `<label class="tufield">${t('tuB_' + k)} <select data-tu="${k}">${opts.map(([v, l]) => opt(v, cur, l)).join('')}</select></label>`;
function tuGoalView(T) {
  const B = T.brief, many = (k, list) => tuPick1(k, B[k], list.map(v => [v, t(`tuB_${k}_${v}`)])), yn = k => tuPick1(k, B[k] ? '1' : '0', [['0', t(`tuB_${k}_0`)], ['1', t(`tuB_${k}_1`)]]);
  return `<p>${t('tuGoalLead')}</p>
    <label class="tufield">${t('tuGoalQ')} <textarea data-tu="goal" rows="3" maxlength="400" autocomplete="off" placeholder="${esc(t('tuGoalPh'))}">${esc(B.goal)}</textarea></label>
    <details class="more tumore"><summary>${t('tuGoalShow')}</summary>${t('tuGoalEx').map((x, i) => `<button type="button" class="tuopt" data-action="tu-goalex" data-v="${i}"><span>${esc(x)}</span></button>`).join('')}</details>
    <label class="tufield">${t('tuB_ctx')} <input data-tu="ctx" value="${esc(B.ctx)}" maxlength="200" autocomplete="off" placeholder="${esc(t('tuCtxPh'))}"></label>
    <div class="tufields">${many('kind', BRIEF.kind)}${many('who', BRIEF.who)}${many('need', BRIEF.need)}${many('spec', BRIEF.spec)}${yn('jargon')}${T.lang === 'fr' ? '' : yn('clear')}${tuPick1('variety', B.variety, VARIETIES[T.lang].map(v => [v, t('tuVar_' + (v || 'any'))]))}</div>
    <p class="sethint">${t('tuKindHint')}</p>
    <label class="tufield">${t('tuB_like')} <input data-tu="like" value="${esc(B.like)}" maxlength="300" autocomplete="off" placeholder="${esc(t('tuLikePh'))}"></label>
    <label class="tufield">${t('tuB_avoid')} <input data-tu="avoid" value="${esc(B.avoid)}" maxlength="300" autocomplete="off"></label>`;
}
// ---------- Ma liste dans un fichier Excel ----------
// Le fichier est lu sur l'appareil. Seuls les mots choisis entrent dans la liste, donc dans la demande à l'IA : ni définition, ni phrase,
// ni traduction. Les définitions du fichier restent ici, pour vérifier que l'IA n'en a pas écrit de trop proches.
function xlView() {
  const X = S.tu.xl; if (!X?.sheets) return `<label class="secondary small filelabel tufile">${t('xlPick')}<input type="file" class="vh" data-file="tulist" accept=".xlsx,.csv"></label>${X?.bad ? `<p class="again" role="alert">${t(X.bad)}</p>` : ''}${X?.ok ? `<p class="banner good" role="status">${esc(X.ok)}</p>` : ''}`;
  const rows = X.sheets[X.at].rows, C = X.cols, name = i => rows[0][i] && C.header ? rows[0][i] : t('xlCol', String.fromCharCode(65 + i)), wide = Math.max(...rows.slice(0, 50).map(r => r.length));
  const col = (k, none) => `<label class="tufield">${t('xl_' + k)} <select data-xl="${k}">${none ? opt(-1, C[k], t('xlNone')) : ''}${Array.from({ length: Math.min(26, wide) }, (_, i) => opt(i, C[k], esc(name(i)))).join('')}</select></label>`;
  const got = pickRows(rows, C, { level: X.level, list: X.list, max: X.max }), all = pickRows(rows, C, { level: X.level, list: X.list, max: XL.rows }).length;
  return `<section class="banner xlbox" aria-label="${esc(t('xlPick'))}"><p><b>${t('xlTitle')}</b> ${t('xlLead')}</p>
    <div class="tufields">${X.sheets.length > 1 ? `<label class="tufield">${t('xl_sheet')} <select data-xl="at">${X.sheets.map((s, i) => opt(i, X.at, esc(s.name))).join('')}</select></label>` : ''}${col('word')}${col('level', true)}${col('list', true)}${col('def', true)}
      ${C.level >= 0 ? `<label class="tufield">${t('xlLevel')} <select data-xl="flevel">${opt('', X.level, t('xlAll'))}${LEVELS.filter(l => valuesOf(rows, C, 'level').some(v => v.toUpperCase() === l)).map(l => opt(l, X.level, l)).join('')}</select></label>` : ''}
      ${C.list >= 0 ? `<label class="tufield">${t('xlList')} <select data-xl="flist">${opt('', X.list, t('xlAll'))}${valuesOf(rows, C, 'list', X.level).map(v => opt(esc(v), esc(X.list), esc(v))).join('')}</select></label>` : ''}
      <label class="tufield">${t('xlMax')} <input data-xl="max" type="number" min="3" max="${TU_WORDS}" inputmode="numeric" value="${X.max}"></label></div>
    <p>${t('xlSome', all)} ${got.slice(0, 5).map(x => `<span class="chip">${esc(x.word)}</span>`).join(' ')}</p>
    <div class="tuacts"><button type="button" class="primary" data-action="tu-xluse"${got.length < 3 ? ' disabled' : ''}>${t('xlUse', got.length)}</button><button type="button" class="link" data-action="tu-xloff">${t('cancel')}</button></div></section>`;
}
async function xlFile(f) {
  const bad = k => { if (S.view === 'tuto') { S.tu.xl = { bad: k }; render(); } }; if (!f || S.view !== 'tuto' || S.tuto?.at !== 'describe') return;
  if (!/\.(xlsx|csv)$/i.test(f.name || '')) return bad('xlErrType'); if (f.size > XL.file) return bad('tuTooBig');
  try { const sheets = /\.csv$/i.test(f.name) ? readCsv(await f.text()) : await readXlsx(await f.arrayBuffer()), at = bestSheet(sheets); if (S.view !== 'tuto') return;
    S.tu.xl = { sheets, at, cols: guessCols(sheets[at].rows), level: '', list: '', max: 25 }; if (!S.tuto.multi && LEVELS.includes(S.tuto.level) && valuesOf(sheets[at].rows, S.tu.xl.cols, 'level').includes(S.tuto.level)) S.tu.xl.level = S.tuto.level; render(); app.querySelector('.xlbox')?.scrollIntoView?.({ block: 'nearest' });
  } catch { bad('xlErrRead'); }
}
function xlSet(k, el) {
  const X = S.tu.xl; if (!X?.sheets) return; const v = el.value;
  if (k === 'at') { const i = +v; if (X.sheets[i]) Object.assign(X, { at: i, cols: guessCols(X.sheets[i].rows), level: '', list: '' }); }
  else if (['word', 'level', 'list', 'def'].includes(k)) { X.cols[k] = Math.max(k === 'word' ? 0 : -1, Math.min(XL.cols - 1, Math.round(+v))); if (k !== 'def') { X.level = k === 'level' ? '' : X.level; X.list = ''; } }
  else if (k === 'flevel') { X.level = LEVELS.includes(v) ? v : ''; X.list = ''; }
  else if (k === 'flist') X.list = v.slice(0, XL.cell);
  else if (k === 'max') X.max = Math.min(TU_WORDS, Math.max(3, Math.round(+v) || 25));
  render(); app.querySelector(`[data-xl="${k}"]`)?.focus({ preventScroll: true });
}
function xlUse() {
  const T = S.tuto, X = S.tu.xl; if (!X?.sheets || T.at !== 'describe') return;
  const got = pickRows(X.sheets[X.at].rows, X.cols, { level: X.level, list: X.list, max: X.max }); if (got.length < 3) return;
  T.words = got.map(x => x.word).join('\n'); T.src = got.filter(x => x.def).map(x => ({ word: x.word, def: x.def })); if (X.level && !T.multi) T.level = X.level; if (!T.topic.trim() && X.list) T.topic = X.list.slice(0, 60);
  S.tu.xl = { ok: t('xlDone', got.length) }; tuSave(); render();
}
// ---------- Définitions trop proches de celles du fichier ----------
const defNear = T => { const d = tuDeck(T); return d && T.src.length ? copied(d.cards, T.src) : []; };
const defPrompt = T => { const L = defNear(T), d = tuDeck(T); return L.length ? `Voici ${L.length} mots d'un paquet de vocabulaire de niveau ${d.level}. Leur définition ressemble trop à celle d'un manuel. Réécris chaque définition dans la même langue, avec tes propres mots et une autre construction : concrète, claire, sans mot plus difficile que le mot expliqué, sans le mot lui-même.\n\n${L.map(c => `- ${oneLn(c.word)} : ${oneLn(c.definition)}`).join('\n')}\n\nRéponds par un seul bloc de code JSON, avec les mots recopiés à l'identique :\n{"definitions":[{"word":"","definition":""}]}` : ''; };
const oneLn = v => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 300);
function defView(T) {
  const L = defNear(T); if (!L.length) return T.src.length ? `<p class="banner good">${t('defOk')}</p>${S.tu.defs ? `<p role="status">${esc(S.tu.defs)}</p>` : ''}` : '';
  return `<section class="banner warn tudefs"><p><b>${tn('defNear', L.length)}</b> ${t('defWhy')}</p><p>${L.map(c => `<span class="chip">${esc(c.bare || c.word)}</span>`).join(' ')}</p>
    <p>${t('defHow')}</p>${tuCopyBox('defs')}<label class="tufield">${t('tuAnswer')} <textarea data-tudefs rows="3" spellcheck="false" autocomplete="off"></textarea></label>
    <button type="button" class="secondary" data-action="tu-defs">${t('defPut')}</button>${S.tu.defs ? `<p role="status">${esc(S.tu.defs)}</p>` : ''}</section>`;
}
async function tuDefs(text) {
  const T = S.tuto, d = tuDeck(T); let n = 0; if (!d) return;
  try { const v = JSON.parse(String(text).slice(text.indexOf('{'), text.lastIndexOf('}') + 1)), by = new Map(d.cards.map(c => [norm(c.word), c]));
    for (const x of (Array.isArray(v.definitions) ? v.definitions : []).slice(0, TU_WORDS)) { const c = by.get(norm(String(x?.word || ''))), def = typeof x?.definition === 'string' ? oneLn(x.definition) : ''; if (c && def) { c.definition = def; n++; } }
  } catch { n = 0; }
  if (n) { d.demo = false; prepare(d); await saveDecks(); }
  S.tu.defs = n ? tn('defDone', n) : t('tuErrRead'); render();
}
// ---------- Les scènes, après les fiches ----------
const scPrompt = (T, missing) => { const d = tuDeck(T); return d ? buildSceneRequest({ lang: d.lang, level: d.level, name: d.name, goal: T.brief.goal, cards: d.cards, only: missing ? sceneState(d).missing : null }) : ''; };
function scAskView(T) {
  const d = tuDeck(T), st = sceneState(d), has = d.sceneList?.length;
  return `<p>${t('scLead')}</p>${has ? `<p class="banner good">${tn('scHave', has)}${st.missing.length ? ' ' + tn('scMiss', st.missing.length) : ''}</p>` : ''}<ol class="tunum"><li>${t('scDo1')}</li><li>${t('scDo2')}</li></ol>${tuCopyBox(has && st.missing.length ? 'scmore' : 'sc')}`;
}
// ---------- Niveau des mots des scènes ----------
// La liste d'une langue n'est lue que dans l'espace enseignant, au premier affichage de scènes. Le résultat remplit des emplacements
// ([data-lv]) sans redessiner l'écran : un texte en cours de saisie n'est jamais perdu. C'est un signalement : rien n'est refusé.
const LVL = new Map();
const lvHole = (d, i = '') => (TEACHER && d.sceneList?.length && CEFR_LANGS.includes(d.lang) ? `<div data-lv="${esc(d.id)}" data-i="${i}"></div>` : '');
async function lvList(lang) {
  try { const r = await fetch(`cefrlex/${lang}.txt`); if (!r.ok) throw new Error(r.status); const L = parseList(await r.text(), lang); if (L.size < 1000) throw new Error('liste'); LVL.set(lang, L); } catch { LVL.set(lang, 'err'); }
  fillLv();
}
function fillLv() {
  for (const el of app.querySelectorAll('[data-lv]')) {
    const d = S.decks.find(x => x.id === el.dataset.lv), one = el.dataset.i; if (!d) continue;
    if (!CHECKED[d.lang].includes(d.level)) { el.innerHTML = one ? '' : `<p class="sethint">${t('lvOff', firstUnchecked(d.lang))}</p>`; continue; }
    const L = LVL.get(d.lang); if (!L) { LVL.set(d.lang, 'wait'); lvList(d.lang); continue; } if (L === 'wait') continue;
    if (L === 'err') { el.innerHTML = one ? '' : `<p class="sethint">${t('lvErr')}</p>`; continue; }
    const own = ownWords(d), R = d.sceneList.map(s => checkScene(s.parts, L, d.lang, d.level, own));
    if (one) { const r = R[+one], W = r ? [...r.above.map(x => `${x.word} (${x.level})`), ...r.unknown.map(w => w + ' (?)')] : []; el.innerHTML = W.length ? `<p class="sethint">${t('lvIn', d.level, `<span lang="${d.lang}">${esc(W.join(', '))}</span>`)}</p>` : ''; continue; }
    const n = new Set(R.flatMap(r => [...r.above.map(x => x.word), ...r.unknown])).size;
    const src = `<p class="sethint"><a href="https://cental.uclouvain.be/cefrlex/" target="_blank" rel="noopener noreferrer">${t('lvSrc')}</a>, <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener noreferrer">${t('lvLic')}</a></p>`;
    el.innerHTML = `<section class="banner lvbox"><h2>${t('lvT')}</h2>${n ? `<p><b>${tn('lvLead', n, d.level)}</b> ${t('lvHow')}${R.some(r => r.unknown.length) ? ' ' + t('lvUnk') : ''}</p>${R.map((r, i) => (r.above.length + r.unknown.length ? `<p><b>${t('scLabel', i + 1)}</b> <span lang="${d.lang}">${r.marks.map(m => (m.level ? `<u class="lvw">${esc(m.text)}</u><small class="lvn">${m.level}</small>` : esc(m.text))).join('')}</span></p>` : '')).join('')}` : `<p>${t('lvOk', d.level)}</p>`}${src}</section>`;
  }
}
function scPasteView(T, U) {
  const d = tuDeck(T), st = sceneState(d), n = d.sceneList?.length || 0;
  return `<label class="tufield tudrop">${t('tuAnswer')} <textarea data-scpaste rows="5" spellcheck="false" autocomplete="off"></textarea></label><button type="button" class="secondary" data-action="tu-scread">${t('scRead')}</button>
    ${U.sc ? `<p class="${U.sc.bad ? 'again' : 'banner good'}" role="${U.sc.bad ? 'alert' : 'status'}">${esc(U.sc.text)}</p>` : ''}
    ${n ? `<p><b>${tn('scHave', n)}</b>${T.linked ? ' ' + tn('scLinked', T.linked) : ''}</p>` : ''}
    ${n && st.lost.length ? `<section class="banner warn"><p><b>${t('scLostT')}</b> ${t('scLostHow')}</p>${st.lost.slice(0, 30).map((w, i) => `<label class="tufield"><span lang="${d.lang}">« ${esc(w)} »</span> <select data-sclost="${i}"><option value="">${t('scWhich')}</option>${d.cards.map(c => opt(esc(c.id), '', esc(c.word))).join('')}<option value="-">${t('scNoCard')}</option></select></label>`).join('')}</section>` : ''}
    ${n && st.missing.length ? `<section class="banner"><p><b>${tn('scMiss', st.missing.length)}</b> ${st.missing.slice(0, 40).map(c => `<span class="chip" lang="${d.lang}">${esc(c.bare || c.word)}</span>`).join(' ')}</p><p>${t('scMissHow')}</p>${tuCopyBox('scmore')}</section>` : ''}
    ${n && !st.lost.length && !st.missing.length ? `<p class="banner good">${t('scAll')}</p>` : ''}
    ${lvHole(d)}
    ${n ? `<button type="button" class="link" data-action="edit-scenes" data-id="${esc(d.id)}" data-back="tuto">${t('tuOpenScenes')}</button>` : ''}`;
}
async function scRead(text) {
  const T = S.tuto, d = tuDeck(T); if (!d) return; const got = readScenes(text), U = S.tu;
  if (!got.length) { U.sc = { bad: true, text: t('scErr') }; return render(); }
  const r = linkScenes(d, got), had = d.scenes?.length || 0; d.scenes = [...(d.scenes || []), ...r.texts]; buildScenes(d); d.demo = false; T.linked = Math.min(999, T.linked + r.linked);
  await saveDecks(); await tuSave(); U.sc = { text: tn('scGot', Math.max(0, d.scenes.length - had)) }; render(); app.querySelector('.tucard .banner')?.scrollIntoView?.({ block: 'nearest' });
}
async function scFix(el) {
  const T = S.tuto, d = tuDeck(T), w = d && sceneState(d).lost[+el.dataset.sclost], v = el.value; if (!w || !v) return;
  if (v === '-') d.scenes = d.scenes.map(x => x.replace(/\[([^\[\]|]{1,80})(?:\|([^\[\]|]{1,80}))?\]/g, (all, a, k) => ((k || a.replace(/^\s*=\s*/, '')).trim() === w ? a.replace(/^\s*=\s*/, '') : all)));
  else { const c = d.byId[v]; if (!Object.hasOwn(d.byId, v)) return; d.scenes = relink(d.scenes, w, c.word); }
  buildScenes(d); await saveDecks(); render();
}
function tuImagesView(T) {
  const pick = (v, a, b) => `<button type="button" class="tuopt" data-action="tu-pick" data-v="${v}" aria-pressed="${T.pick === v}"><span><b>${t(a)}</b><span>${t(b)}</span></span></button>`;
  return `<p>${t('tuImgLead')}</p><div class="tupicks">${pick('none', 'tuImgNone', 'tuImgNoneSub')}${pick('ai', 'tuImgAi', 'tuImgAiSub')}${pick('own', 'tuImgOwn', 'tuImgOwnSub')}</div>`;
}
// ---------- Pas à pas : les images ----------
// Les mots à dessiner sont ceux que l'enseignant coche. Pachynapse donne lui-même une case à chacun, dans l'ordre du paquet
// (« P1-1 », « P1-2 »…) : la Demande 2, les places des planches et le découpage lisent tous ces mêmes cases.
// Enregistré : les mots cochés, les planches reçues, les dessins jugés bons. Un dessin retiré peut être remis tant que l'on
// reste sur l'écran (il n'est gardé qu'en mémoire).
const IM_TYPES = /^image\/(png|jpeg|webp)$/, IM_MAX = 12 * 1024 * 1024;      // une planche : une image en points, douze mégaoctets au plus
const imThumb = u => (typeof u === 'string' && u.length <= 60000 && /^data:image\/(webp|jpeg|png);base64,/.test(u) ? safeUrl(u) || '' : '');
const imKey = j => j.c.id + (j.two ? '*2' : '');
const imWordOf = (d, c, two) => (two ? secondOf(c.word, c.pos, d.lang) : c.sheet2 ? pairOf(c.word, c.pos, d.lang)[0] : '') || c.bare || c.word;
// Les cases, dans l'ordre : une par dessin demandé (« sheet », et « sheet2 » pour la seconde forme d'un nom de personne).
function imJobs(d) {
  return d.cards.flatMap(c => [[c, 'sheet', 'image', false], [c, 'sheet2', 'image2', true]])
    .map(([c, from, to, two]) => { const m = /^P(\d{1,3})-(\d{1,3})$/i.exec(c[from] || ''); return m ? { c, to, two, at: +m[1] * 1000 + +m[2] } : null; })
    .filter(Boolean).sort((a, b) => a.at - b.at);
}
const imSheets = T => { const d = tuDeck(T); return d ? sheetCount(imJobs(d).length, d.grid) : 0; };
const imProposed = d => d.cards.filter(c => c.sheet || c.sheet2 || c.draw);      // ce que l'IA a marqué « à dessiner »
const imPicked = (T, d) => { const want = new Set(T.want || imProposed(d).map(c => c.id)); return d.cards.filter(c => want.has(c.id)); };
const imMissing = T => { const d = tuDeck(T); return d && T.want ? imPicked(T, d).filter(c => !c.image) : []; };
const imPrompt = T => { const d = tuDeck(T); return d ? buildSheets({ lang: d.lang, grid: d.grid, items: imJobs(d).map(j => ({ word: imWordOf(d, j.c, j.two), draw: j.c.draw || '' })) }) : ''; };
// Une case par fiche cochée qui n'a pas encore d'image, dans l'ordre du paquet ; les autres fiches perdent la leur.
function imAssign(d, T) {
  if (!d.grid) d.grid = T.grid;
  const G = gridOf(d.grid), want = new Set(T.want || []); let k = 0;
  const cell = () => { const s = `P${Math.floor(k / G.n) + 1}-${k % G.n + 1}`; k++; return s; };
  for (const c of d.cards) {
    const on = want.has(c.id), two = on && !!c.sheet2 && !c.image2 && !!secondOf(c.word, c.pos, d.lang);
    if (on && !c.image) c.sheet = cell(); else delete c.sheet;
    if (two) c.sheet2 = cell(); else delete c.sheet2;
  }
  T.got = []; T.seen = [];
  return k;
}
const imNote = U => (U.note ? `<p class="banner ${U.note.bad ? 'warn' : 'good'}" role="${U.note.bad ? 'alert' : 'status'}" data-imnote>${esc(U.note.text)}</p>` : '');

function imWordsView(T, U) {
  const d = tuDeck(T), prop = imProposed(d), on = new Set(imPicked(T, d)), all = U.all || !prop.length, list = all ? d.cards : d.cards.filter(c => on.has(c) || prop.includes(c));
  return `<p>${prop.length ? esc(tn('imLead', prop.length)) : t('imLeadNone')}</p>
    <ul class="imwords">${list.map(c => `<li><label class="imword"><input type="checkbox" data-imw="${esc(c.id)}"${on.has(c) ? ' checked' : ''}><span lang="${esc(d.lang)}">${esc(c.bare)}</span></label></li>`).join('')}</ul>
    <div class="imline"><p class="tucount" data-imcount role="status">${esc(tn('imCount', on.size, d.cards.length))}</p>
      ${prop.length && (U.all || list.length < d.cards.length) ? `<button type="button" class="link imlink" data-action="im-all">${U.all ? t('imLess') : esc(tn('imAll', d.cards.length))}</button>` : ''}</div>`;
}
// Une case cochée ou décochée : le compteur suit, sans redessiner la page (le clavier reste sur la case).
function imToggle(el) {
  const T = S.tuto, d = tuDeck(T), id = el.dataset.imw; if (!TEACHER || !d || S.view !== 'tuto' || T.at !== 'imwords' || S.tu.help || !d.cards.some(c => c.id === id)) return;
  const want = new Set(imPicked(T, d).map(c => c.id)); if (el.checked) want.add(id); else want.delete(id);
  T.want = d.cards.filter(c => want.has(c.id)).map(c => c.id);
  const p = app.querySelector('[data-imcount]'); if (p) p.textContent = tn('imCount', T.want.length, d.cards.length);
  const e = app.querySelector('[data-tuerr]'); if (e && !e.hidden) { e.hidden = true; e.textContent = ''; S.tu.err = ''; }
  clearTimeout(tuTimer); tuTimer = setTimeout(tuSave, 250);
}
function imAskView(T) {
  const n = imJobs(tuDeck(T)).length;
  return `<p>${esc(tn('imAskLead', n))}</p>${tuCopyBox('d2')}
    <details class="more"><summary>${t('imShow2')}</summary><pre class="prompt" data-prompt="sheets" tabindex="0">${esc(imPrompt(T))}</pre></details>
    <p><button type="button" class="link imlink" data-action="im-words">${esc(tn('imChange', n))}</button></p>`;
}
function imDrawView(T) {
  const N = imSheets(T);
  return `<ol class="tunum"><li>${t('imDraw1', modKey())}</li><li>${t('imDraw2')}</li>${N > 1 ? `<li>${N === 2 ? t('imDraw3two') : t('imDraw3', N)}</li>` : ''}</ol>`;
}
function imDropSee(T) { const d = tuDeck(T), put = imJobs(d).filter(j => j.c[j.to]).length; return esc(tn('imSeeDrop', T.got.length, imSheets(T), tn('imPlaced', put))); }
function imDropView(T, U) {
  const d = tuDeck(T), jobs = imJobs(d), G = gridOf(d.grid), N = imSheets(T);
  const slot = n => {
    const mine = jobs.slice((n - 1) * G.n, n * G.n), got = T.got.find(g => g.n === n), words = mine.slice(0, 2).map(j => imWordOf(d, j.c, j.two)).join(', ') + (mine.length > 2 ? '…' : '');
    return `<li class="imslot${got ? ' got' : ''}" data-imslot="${n}"><b>${t('imSheetN', n)}</b><span class="meta" lang="${esc(d.lang)}">${esc(words)}</span>
      ${got ? `${got.th ? `<img src="${esc(got.th)}" alt="">` : ''}<span class="imgood">${t('imGot')}</span>` : ''}
      <label class="${got ? 'link' : 'secondary small'} filelabel">${t(got ? 'imReplace' : 'imDropHere')}<span class="vh"> ${t('imSheetN', n)}</span><input type="file" class="vh" accept="image/png,image/jpeg,image/webp" data-file="imsheet" data-n="${n}"></label></li>`;
  };
  return `<p>${t('imDropLead')}</p>${imNote(U)}<ol class="imslots">${Array.from({ length: N }, (_, i) => slot(i + 1)).join('')}</ol>`;
}
// Une planche déposée à sa place : contrôlée (type, poids), redessinée et coupée par l'appli ; le fichier lui-même n'est jamais gardé.
let imBusy = false;
async function imSheet(n, file) {
  const T = S.tuto, d = tuDeck(T), U = S.tu; if (!TEACHER || !d || imBusy || S.view !== 'tuto' || T.at !== 'imdrop' || U.help || !file) return;
  const jobs = imJobs(d), G = gridOf(d.grid), N = sheetCount(jobs.length, d.grid); if (!Number.isInteger(n) || n < 1 || n > N) return;
  const say = (text, bad) => { if (S.tuto !== T || S.view !== 'tuto' || T.at !== 'imdrop') return; S.tu.note = { text, bad }; render(); app.querySelector(`[data-imslot="${n}"] input`)?.focus({ preventScroll: true }); };
  if (!IM_TYPES.test(file.type || '')) return say(t('imBadType'), true);
  if (file.size > IM_MAX) return say(t('imTooBig'), true);
  imBusy = true; let r = null;
  try {
    const mine = jobs.slice((n - 1) * G.n, n * G.n).map((j, i) => ({ c: j.c, to: j.to, cell: i + 1 }));
    r = await cutBoard(file, G, mine, { left: 60e6 }, true);
    if (r) { const keys = new Set(jobs.slice((n - 1) * G.n, n * G.n).map(imKey)); T.seen = T.seen.filter(k => !keys.has(k)); T.got = [...T.got.filter(g => g.n !== n), { n, th: r.thumb }].sort((a, b) => a.n - b.n); await saveDecks(); await tuSave(); }
  } catch { r = null; } finally { imBusy = false; }
  say(r ? tn('imSheetOk', r.n, n) : t('imUnreadable'), !r);
}
const imCheckList = (T, d = tuDeck(T)) => (d ? imJobs(d).filter(j => j.c[j.to] || S.tu.out.has(imKey(j))) : []);
const imDone = (T, L) => L.filter(j => !j.c[j.to] || T.seen.includes(imKey(j))).length;
const imLeftText = T => { const L = imCheckList(T), left = L.length - imDone(T, L); return left ? tn('imLeft', left) : ''; };
function imJudgeHTML(d, j, T) {
  const k = imKey(j), w = imWordOf(d, j.c, j.two), out = !j.c[j.to], ok = !out && T.seen.includes(k);
  const a = (act, key, cls) => `<button type="button" class="${cls}" data-action="${act}" data-k="${esc(k)}" aria-label="${esc(t(key) + ', ' + w)}">${t(key)}</button>`;
  return out ? `<span class="meta">${t('imOut')}</span>${a('im-put', 'imPut', 'link')}` : ok ? `<span class="imgood">${t('imOk')}</span>${a('im-undo', 'imUndo', 'link')}` : `${a('im-ok', 'imRight', 'secondary small')}${a('im-out', 'imRemove', 'link')}`;
}
function imCheckView(T, U) {
  const d = tuDeck(T), L = imCheckList(T, d), x = imDone(T, L);
  if (!L.length) return `<p>${t('imNoDraw')}</p>`;
  return `<p>${t('imCheckLead')}</p><p class="tucount" data-imdone role="status">${esc(tn('imChecked', x, L.length))}</p><progress class="tubar imbar" max="${L.length}" value="${x}" aria-hidden="true"></progress>
    <ul class="imcards">${L.map(j => { const k = imKey(j), w = imWordOf(d, j.c, j.two); return `<li class="imcard${j.c[j.to] ? '' : ' out'}" data-imcard="${esc(k)}"><img src="${esc(j.c[j.to] || U.out.get(k))}" alt="${esc(t('imAlt', w))}" loading="lazy"><b lang="${esc(d.lang)}">${esc(w)}</b><div class="imjudge">${imJudgeHTML(d, j, T)}</div></li>`; }).join('')}</ul>`;
}
// Un dessin jugé : seule sa carte et le compteur changent, la page ne bouge pas.
function imJudge(action, k) {
  const T = S.tuto, d = tuDeck(T), U = S.tu; if (!d || T.at !== 'imcheck' || U.help || !safeKey(k)) return;
  const L = imCheckList(T, d), j = L.find(x => imKey(x) === k); if (!j) return;
  const c = j.c, seen = new Set(T.seen); let disk = false;
  if (action === 'im-ok' && c[j.to]) seen.add(k);
  else if (action === 'im-undo') seen.delete(k);
  else if (action === 'im-out' && c[j.to]) { U.out.set(k, c[j.to]); delete c[j.to]; seen.delete(k); disk = true; }
  else if (action === 'im-put' && !c[j.to] && U.out.has(k)) { const u = safeUrl(U.out.get(k)); if (u) c[j.to] = u; U.out.delete(k); disk = true; }
  else return;
  T.seen = [...seen]; if (disk) saveDecks(); tuSave();
  const li = [...app.querySelectorAll('[data-imcard]')].find(x => x.dataset.imcard === k), x = imDone(T, L);
  if (li) { li.classList.toggle('out', !c[j.to]); const box = li.querySelector('.imjudge'); box.innerHTML = imJudgeHTML(d, j, T); box.querySelector('button')?.focus(); }
  const p = app.querySelector('[data-imdone]'), bar = app.querySelector('.imbar'), left = app.querySelector('[data-imleft]');
  if (p) p.textContent = tn('imChecked', x, L.length); if (bar) bar.value = x; if (left) left.textContent = imLeftText(T);
}
function imMissView(T) {
  const d = tuDeck(T), miss = imMissing(T), all = imPicked(T, d).length, k = miss.length;
  const pick = (v, a, sub) => `<button type="button" class="tuopt" data-action="im-miss" data-v="${v}"><span><b>${t(a)}</b><span>${sub}</span></span></button>`;
  return `<p class="tucount">${esc(tn('imHave', all - k, all))}</p><progress class="tubar imbar" max="${all}" value="${all - k}" aria-hidden="true"></progress>
    <h2>${esc(tn('imMissList', k))}</h2><ul class="chips imchips" lang="${esc(d.lang)}">${miss.map(c => `<li class="chip">${esc(c.bare)}</li>`).join('')}</ul>
    <div class="tupicks">${pick('ask', 'imAgain', esc(tn('imAgainSub', k)))}${pick('own', 'imAddOwn', t('imAddOwnSub'))}${pick('skip', 'imLeave', t('imLeaveSub'))}</div>`;
}
function imOwnView(T, U) {
  const d = tuDeck(T), mine = S.imgId === d.id ? S.loose : [], miss = new Set(imMissing(T)), free = d.cards.filter(c => !c.image).sort((a, b) => miss.has(b) - miss.has(a)), has = d.cards.length - free.length;
  return `<ol class="tunum"><li>${t('imOwn1')}</li><li>${t('imOwn2')}</li></ol>
    <label class="secondary filelabel imchoose" data-imdropown>${t('imChoose')}<input type="file" class="vh" multiple accept="image/*" data-file="imown"></label>
    ${imNote(U)}
    ${mine.length ? `<section class="imloose"><img src="${esc(mine[0])}" alt=""><div><p><b>${t('imWhich')}</b>${mine.length > 1 ? ` <span class="meta">${esc(tn('imWaiting', mine.length))}</span>` : ''}</p>
      <div class="imgive" lang="${esc(d.lang)}">${free.map(c => `<button type="button" class="secondary small" data-action="im-give" data-id="${esc(c.id)}">${esc(c.bare)}</button>`).join('')}</div>
      <button type="button" class="link imlink" data-action="im-skip">${t('imgSkip')}</button></div></section>` : ''}
    <p class="tucount" role="status">${esc(tn('imHasPic', has, d.cards.length))}</p><p class="sethint">${t('imOwnHint')}</p>`;
}
// Mes propres images : chacune est contrôlée et redessinée (« placeLoose ») ; celles qui ne portent pas le nom d'un mot attendent.
async function imOwnAdd(files) {
  const T = S.tuto, d = tuDeck(T); if (!TEACHER || !d || imBusy || S.view !== 'tuto' || T.at !== 'imown' || S.tu.help || !files.length) return;
  imBusy = true; let r;
  try { r = await placeLoose(d, files); await saveDecks(); } catch { r = { n: 0, wait: [], bad: files.length }; } finally { imBusy = false; }
  if (S.tuto !== T || !S.decks.includes(d)) return;
  if (S.imgId !== d.id) { S.imgId = d.id; S.loose = []; S.sheets = []; }
  const room = Math.max(0, 200 - S.loose.length), wait = Math.min(room, r.wait.length), bad = r.bad + (files.length - files.filter(f => (f.type || '').startsWith('image/')).length) + r.wait.length - wait;
  S.loose.push(...r.wait.slice(0, room));
  S.tu.note = { text: [r.n ? tn('imOwnPut', r.n) : '', wait ? tn('imOwnWait', wait) : '', bad ? tn('imOwnBad', bad) : ''].filter(Boolean).join(' '), bad: !r.n && !wait };
  if (S.view === 'tuto' && T.at === 'imown') { render(); (app.querySelector('.imgive button') || app.querySelector('.imchoose input'))?.focus({ preventScroll: true }); }
}
// Gestes des écrans d'images.
function imAction(action, b) {
  const T = S.tuto, d = tuDeck(T), U = S.tu; if (!d || U.help) return;
  if (action === 'im-all') { if (T.at !== 'imwords') return; U.all = !U.all; render(); app.querySelector('[data-action=im-all]')?.focus(); }
  else if (action === 'im-save') {      // la liste enregistrée : Pachynapse redonne les cases, puis écrit la Demande 2
    if (T.at !== 'imwords' || imBusy) return; T.want = imPicked(T, d).map(c => c.id);
    if (!T.want.length) { T.pick = ''; return tuShow('images', 'imNoWord'); }
    const n = imAssign(d, T); imBusy = true; saveDecks().catch(() => {}).then(() => { imBusy = false; if (S.tuto === T) tuShow(n ? 'imask' : 'export'); });      // tous les mots cochés ont déjà leur image : rien à demander
  }
  else if (action === 'im-words') { if (T.at === 'imask') tuShow('imwords'); }
  else if (['im-ok', 'im-undo', 'im-out', 'im-put'].includes(action)) imJudge(action, b.dataset.k);
  else if (action === 'im-miss') {
    const v = b.dataset.v; if (T.at !== 'immiss' || imBusy) return;
    if (v === 'own') { T.pick = 'own'; tuShow('imown'); }
    else if (v === 'skip') tuShow('export');
    else if (v === 'ask') { T.pick = 'ai'; const n = imAssign(d, T); imBusy = true; saveDecks().catch(() => {}).then(() => { imBusy = false; if (S.tuto === T) tuShow(n ? 'imask' : 'export'); }); }      // une nouvelle Demande 2, avec les seuls mots sans image
  }
  else if (action === 'im-give' || action === 'im-skip') {
    if (T.at !== 'imown' || S.imgId !== d.id || !S.loose.length) return;
    if (action === 'im-give') { const c = d.cards.find(x => x.id === b.dataset.id), img = safeUrl(S.loose[0]); if (!c) return; S.loose.shift(); if (img) { c.image = img; saveDecks(); } } else S.loose.shift();
    U.note = null; render(); (app.querySelector('.imgive button') || app.querySelector('.imchoose input'))?.focus({ preventScroll: true });
  }
}

function tuExportView(T) {
  const d = tuDeck(T);
  return `<h2>${t('tuEx1')}</h2><p>${t('tuEx1Lead')}</p>
    <div class="tucopy"><button type="button" class="secondary" data-action="tu-export">${t('tuExport')}</button><span class="tucopied" role="status" data-exported></span></div>
    <p class="tusee"><b>${t('tuSee')}</b> ${esc(t('tuSee7', exportName(d) + '.json'))}</p>
    <h2>${t('tuEx2')}</h2><p>${t('tuEx2Lead')}</p>
    <label class="tufield">${t('tuMsgLabel')} <textarea readonly rows="7" data-manual="msg">${esc(tuMessage(T))}</textarea></label>${tuCopyBox('msg')}`;
}
// Dépannage : « Que vois-tu à la place ? ». Les cas dépendent de l'écran d'où l'on vient ; « Autre chose » est toujours là.
const tuHk = c => (c.startsWith('im') ? 'imH_' + c.slice(2) : 'tuH_' + c);      // les cas des écrans d'images ont leurs textes à part
const TU_HELP = { imcopy: '', imrefuse: '', imtext: '', imfile: '', imwrong: '', ask: 'ask', stop: 'cont', panel: '', file: '', noicon: '', notcards: 'd1', limit: '', nocount: '', nocopy: '', nofile: '', other: '' };
function tuHelpView(s) {
  const open = S.tu.help;
  const one = c => `<details class="more tucase"${open === c ? ' open' : ''}><summary>${t(tuHk(c))}</summary>
    <p>${t(tuHk(c) + '_a', modKey())}</p>
    ${TU_HELP[c] === 'd1' ? tuCopyBox('d1') : TU_HELP[c] ? `<p class="tusay" lang="fr">${esc(tuText(TU_HELP[c]))}</p>${tuCopyBox(TU_HELP[c])}` : ''}</details>`;
  return `<p class="tuname">${t('tuNotThat')}</p><h1 tabindex="-1">${t('tuHelpTitle')}</h1>
    ${[...(s.help || []), 'other'].map(one).join('')}
    <div class="tuacts"><button type="button" class="primary tuwide" data-action="tu-help-off">${t('tuHelpBack')}</button></div>`;
}
// Gestes du pas à pas. Renvoie vrai si le geste était pour lui.
function tutoAction(action, b) {
  const T = S.tuto, on = S.view === 'tuto' && !!T;
  if (!TEACHER || !/^(tuto|tu|im)-/.test(action)) return false;
  if (action === 'tuto-start') { if (!T) { S.tuto = tuBlank(); S.tu = tuFresh(); tuShow(); } else tuShow(); }
  else if (action === 'tuto-open') { if (T) tuShow(); }
  else if (action === 'tuto-new') { if (!T) return true; S.tu.confirmNew = true; S.armedAt = Date.now(); render(); app.querySelector('[data-action=tuto-new-no]')?.focus(); }
  else if (action === 'tuto-new-no') { S.tu.confirmNew = false; render(); app.querySelector('[data-action=tuto-new]')?.focus(); }
  else if (action === 'tuto-new-yes') { if (!S.tu.confirmNew || !armed()) return true; S.tuto = tuBlank(); S.tu = tuFresh(); tuShow(); }
  else if (!on) return true;
  else if (action === 'tuto-quit') { S.view = 'teacher'; S.tu.help = false; S.focusTitle = true; tuSave(); window.scrollTo?.(0, 0); render(); }
  else if (action === 'tu-help') { const c = b.dataset.case; S.tu.help = Object.hasOwn(TU_HELP, c) ? c : true; S.focusTitle = true; window.scrollTo?.(0, 0); render(); }
  else if (action === 'tu-help-off') { S.tu.help = false; S.focusTitle = true; window.scrollTo?.(0, 0); render(); }
  else if (action === 'tu-back') { if (S.tu.help) { S.tu.help = false; S.focusTitle = true; render(); } else tuStep(-1); }
  else if (action === 'tu-goto') { const n = +b.dataset.v; if (Object.hasOwn(TU_FIRST, n) && tuReach(T, n)) tuShow(TU_FIRST[n]); }
  else if (action === 'tu-goalex') { const v = t('tuGoalEx')[+b.dataset.v]; if (T.at === 'goal' && v) { T.brief.goal = v; tuSave(); render(); app.querySelector('[data-tu=goal]')?.focus(); } }
  else if (action === 'tu-replace') { if (T.at === 'paste' && tuDeck(T)) { T.deckId = ''; Object.assign(T, { pick: '', want: null, got: [], seen: [], linked: 0 }); tuSave(); S.tu.shown = ''; S.tu.paste = { swap: true }; render(); app.querySelector('[data-tupaste]')?.focus(); } }
  else if (action === 'tu-scskip') { if (T.at === 'scask') tuShow('images'); }
  else if (action === 'tu-scread') { if (T.at === 'scpaste') scRead(app.querySelector('[data-scpaste]')?.value || ''); }
  else if (action === 'tu-defs') { if (T.at === 'review') tuDefs(app.querySelector('[data-tudefs]')?.value || ''); }
  else if (action === 'tu-xluse') xlUse();
  else if (action === 'tu-xloff') { S.tu.xl = null; render(); }
  else if (action === 'tu-done') { if (!S.tu.help) tuDone(); }
  else if (action === 'tu-copy') tuCopy(b.dataset.k);
  else if (action === 'tu-read') { if (T.at === 'paste') tuRead(app.querySelector('[data-tupaste]')?.value || ''); }
  else if (action === 'tu-more') {      // « Coller la suite » : un texte déjà écrit dans la case est lu ; sinon la case se vide et attend le collage
    if (T.at !== 'paste') return true; const v = app.querySelector('[data-tupaste]')?.value || '';
    if (v.trim() && v !== S.tu.shown) tuRead(v); else { S.tu.shown = ''; S.tu.paste = { more: true }; render(); app.querySelector('[data-tupaste]')?.focus(); }
  }
  else if (action === 'tu-pick') {
    const v = b.dataset.v, d = tuDeck(T); if (T.at !== 'images' || !d || !['none', 'ai', 'own'].includes(v)) return true;
    T.pick = v; tuSave();
    tuStep(1);      // l'écran suivant dépend du choix : les mots à dessiner, mes propres images, ou l'étape 4
  }
  else if (action.startsWith('im-')) imAction(action, b);
  else if (action === 'tu-export') {
    const d = tuDeck(T); if (T.at !== 'export' || !d) return true;
    download(exportName(d) + '.json', deckToJSON(d), false); const p = app.querySelector('[data-exported]'); if (p) p.textContent = t('tuExported');
  }
  return true;
}

async function addDeck(text, name, lang, json = false, level) {
  try {
    const deck = json ? deckFromJSON(text, name, level) : deckFromCSV(text, name, lang, level);
    await ensureProgress(deck.id); keepDoubts(deck); markOpen(deck.id);
    S.decks = [...S.decks.filter(d => d.id !== deck.id), deck];
    await saveDecks();
    S.notice = { text: t('imported', deck.name, deck.cards.length, deck.skipped), sort: sortNotice(deck) };
    S.view = 'home';
  } catch (e) {
    S.notice = { bad: true, text: t(ERR[e.message] || 'errEmpty') };
  }
  render();
}
const ERR = { 'too-many': 'errMany', 'zip-big': 'errBig', zip: 'errEmpty', 'anki-new': 'errAnki', sqlite: 'errAnki', 'no-word-column': 'errNoWord', 'too-few': 'errFew', 'bad-json': 'errJson', 'no-level': 'errLevel', 'no-name': 'errName', nothing: 'errNothing' };

// Import : un texte collé ou un fichier de paquet (.json, .csv), accompagné ou non d'images, de sons et de planches,
// le tout éventuellement réuni dans une archive .zip. Rien n'est envoyé nulle part : tout est lu sur l'appareil.
let importing = false;      // un import à la fois : deux dépôts rapprochés ne se mélangent pas
async function importPacket({ files = [], text = '', name = '', lang = 'fr', level = '', home = false, days = 0, seen = false }) {
  if (importing) return; importing = true;
  const from = S.view || 'home', moved = () => (S.view || 'home') !== from;      // l'écran d'où l'import est parti
  try {
    files = files.map(f => ({ name: f.name, blob: f }));
    const budget = { left: 250e6 };                 // place totale pour tout ce qui se décompresse pendant cet import
    if (files.length > 400 || files.reduce((n, f) => n + f.blob.size, 0) > 250e6) throw new Error('zip-big');
    for (const z of files.filter(f => /\.zip$/i.test(f.name))) files.push(...await unzip(await z.blob.arrayBuffer(), budget));
    files = files.filter(f => !/\.zip$/i.test(f.name));
    // Paquet Anki (.apkg) : une archive qui contient une base de notes et des médias numérotés.
    let anki = null; const ankis = [];
    for (const a of files.filter(f => /\.(apkg|colpkg)$/i.test(f.name))) {
      if (ankis.length >= 12) throw new Error('zip-big');
      const inside = await unzip(await a.blob.arrayBuffer(), budget), get = n => inside.find(f => f.name === n);
      const base = get('collection.anki21') || get('collection.anki2');
      if (!base) throw new Error('anki-new');
      let names = {}; try { names = JSON.parse(await get('media').blob.text()); } catch { /* table des médias absente ou d'un autre format */ }
      for (const f of inside) if (names[f.name]) files.push({ name: names[f.name], blob: new Blob([f.blob], { type: typeOf(names[f.name]) }) });
      anki = { db: openSqlite(await base.blob.arrayBuffer()), file: a.name }; ankis.push(anki);
    }
    files = files.filter(f => !/\.(apkg|colpkg)$/i.test(f.name));
    const packet = files.find(f => /\.json$/i.test(f.name)) || files.find(f => /\.(csv|tsv|txt)$/i.test(f.name));
    text = anki ? '' : text.trim() || (packet ? await packet.blob.text() : '');
    if (!text && !anki) throw new Error('nothing');
    if (!anki && !looksJSON(text) && !name) throw new Error('no-name');
    // Plusieurs paquets Anki choisis ensemble : ils sont réunis en un seul paquet.
    const fromAnki = k => { const d = deckFromAnki(k.db, ankis.length > 1 ? '' : name, lang, level || levelIn(name) || levelIn(k.file)); if (d.levelGuessed && levelIn(d.name)) d.levelGuessed = false; return d; };
    const deck = ankis.length > 1 ? mergeDecks(ankis.map(fromAnki), name) : anki ? fromAnki(anki)
      : looksJSON(text) ? deckFromJSON(text, name, level, !!home && !TEACHER) : deckFromCSV(text, name, lang, level || levelIn(name));      // reçu par un étudiant : la confirmation de l'enseignant est gardée ; dans l'espace enseignant, même ouvert depuis l'accueil, un fichier ne confirme rien
    const room = { left: 2000e6 };      // réserve de points pour toutes les images de cet import : un fichier forgé ne peut pas occuper l'appareil sans fin
    let lost = await hardenImages(deck, room);      // images intégrées au fichier : redessinées en pixels avant tout le reste
    if (deck.levelGuessed && !home) throw new Error('no-level');      // l'enseignant choisit le niveau ; un paquet reçu par un étudiant s'ouvre quand même
    const media = files.filter(f => f !== packet), kind = f => (f.blob.type || typeOf(f.name)).split('/')[0];
    const base = n => n.split('/').pop().toLowerCase(), stem = n => base(n).replace(/\.\w+$/, '');
    const find = (k, ref) => media.find(f => kind(f) === k && base(f.name) === base(ref)) || media.find(f => kind(f) === k && stem(f.name) === stem(ref));
    const used = new Set(), local = u => u && !/^(https?:|data:)/i.test(u);
    const pic = async blob => { try { return safeUrl(await imageToDataURL(blob, room)); } catch { lost++; return ''; } };      // image illisible : écartée et comptée, l'import continue
    const sound = async f => safeAudio(await blobToDataURL(new Blob([f.blob], { type: f.blob.type || typeOf(f.name) })));
    for (const c of deck.cards) {          // images et sons désignés par leur nom de fichier
      for (const k of ['image', 'image2']) if (local(c[k])) { const f = find('image', c[k]), u = f ? await pic(f.blob) : ''; if (f) used.add(f); if (u) c[k] = u; else delete c[k]; }      // image trop lourde : écartée tout de suite, comme au rechargement
      if (local(c.audio)) { const f = find('audio', c.audio); const u = f && f.blob.size <= 600 * 1024 ? await sound(f) : ''; if (f) used.add(f); if (u) c.audio = u; else { delete c.audio; if (f) lost++; } }      // un son doit être un vrai fichier son, de 600 Ko au plus
    }
    let images = media.filter(f => kind(f) === 'image' && !used.has(f));
    S.sheets = []; S.loose = []; S.perm = 0;
    if (deck.cards.some(c => c.sheet || c.sheet2)) { S.sheets = sortSheets(images); await cutSheets(deck, S.sheets); }
    else {                                  // images sans référence : rangées d'après leur nom, sinon à ranger à la main
      const squash = x => noAcc(norm(x)).replace(/[^a-z0-9]/g, '');
      for (const f of images) {
        const name = squash(stem(f.name)), c = name && deck.cards.find(c => !c.image && [c.key, noArt(c.key)].map(squash).includes(name));
        if (c) { const url = await pic(f.blob); if (url) c.image = url; used.add(f); }      // image trop lourde : écartée, comme au rechargement
      }
      for (const f of images.filter(f => !used.has(f)).slice(0, 200)) { const url = await pic(f.blob); if (url) S.loose.push(url); }
    }
    await ensureProgress(deck.id); keepDoubts(deck);
    // Rythme du paquet. Dans l'espace enseignant, ce qui est saisi au moment de l'import l'emporte ; sinon le fichier ; sinon
    // le réglage du paquet qu'on remplace (un fichier refait par une IA ne le contient jamais). Un paquet reçu par un
    // étudiant est pris tel quel : c'est le fichier de l'enseignant qui fait foi.
    let fromFile = '';
    if (!home || TEACHER) {      // dans l'espace enseignant, même ouvert depuis l'accueil : le rythme écrit dans le fichier est annoncé
      const old = S.decks.find(d => d.id === deck.id), typed = adviseDays(days);
      // Un rythme écrit dans le fichier (par une IA, par un tiers) et non saisi ici est annoncé : l'enseignant doit le voir.
      if ((deck.days && !typed) || (deck.seen && !seen)) fromFile = ' ' + t('importedRhythm', deck.days && !typed ? deck.days : '–', t(deck.seen && !seen ? 'rhYes' : 'rhNo'));
      deck.days = typed || deck.days || old?.days; if (seen || (deck.seen === undefined && old?.seen)) deck.seen = true;
    }
    myName(deck); S.decks = [...S.decks.filter(d => d.id !== deck.id), deck]; markOpen(deck.id);
    await saveDecks();
    // L'étudiant lit une seule phrase (décision du 3 décembre) ; l'enseignant lit le compte, et ce qui a été écarté par le contrôle.
    if (isDone(deck.id)) S.finOpen = true;      // paquet déjà fini, rouvert depuis un fichier : il reste fini, et l'accueil dit où le reprendre
    S.notice = home && !TEACHER ? { text: isDone(deck.id) ? t('finLink', deck.name) : t('importedHome') } : { text: t('imported', deck.name, deck.cards.length, deck.skipped) + fromFile + (lost ? ' ' + t('importedLost', lost) : ''), sort: sortNotice(deck) };
    const toCheck = S.sheets.length || S.loose.length || deck.cards.some(c => c.image || c.sheet);   // toute image se vérifie d'un coup d'œil
    S.imgId = deck.id; if (!moved()) S.view = toCheck && !home ? 'images' : 'home';      // un autre écran ouvert pendant un long import (séance, jeu, plan) n'est pas remplacé
  } catch (e) {
    S.notice = { bad: true, text: t(ERR[e.message] || 'errEmpty') };
  } finally { importing = false; }
  if (moved() && !['home', 'images', 'teacher'].includes(S.view || 'home')) return;      // l'écran ouvert entre-temps reste tel quel ; le message attend le retour à l'accueil
  window.scrollTo?.(0, 0); render();
}

// ---------- Images du paquet : planches découpées et images à ranger ----------

const naturally = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
// Une planche nommée « planche2.png » est la planche 2 ; sinon l'ordre des noms de fichiers décide.
function sortSheets(files) {
  const num = f => +(f.name.match(/(?:planche|sheet|l[aá]mina|page)[\s_-]*(\d+)/i) || [])[1] || 0;
  return [...files].sort((a, b) => (num(a) || 999) - (num(b) || 999) || naturally(a, b));
}
function nthPerm(arr, n) {
  const pool = [...arr], out = [];
  for (let i = pool.length; i > 0; i--) { let f = 1; for (let k = 2; k < i; k++) f *= k; out.push(pool.splice(Math.floor(n / f) % i, 1)[0]); n %= f; }
  return out;
}
// Découpe chaque planche selon la grille du paquet et pose chaque dessin sur la fiche qui le réclame (« P1-3 » : planche 1, case 3).
async function cutSheets(deck, sheets) {
  // Une planche est lue comme toute image : sa taille est vérifiée AVANT le décodage (60 millions de points par planche,
  // 600 millions pour l'ensemble, soixante planches au plus) ; une planche hors bornes ou illisible est ignorée.
  // Une seule planche décodée à la fois, rendue aussitôt découpée (relecture de sécurité du 3 décembre 2026 : dix grandes planches
  // gardées ensemble pesaient plus de deux gigaoctets) ; une planche qu'aucune fiche ne demande n'est jamais décodée.
  const room = { left: 600e6 }, G = gridOf(deck.grid), list = sheets.slice(0, 60); let n = 0;
  const jobs = deck.cards.flatMap(c => [[c, 'sheet', 'image'], [c, 'sheet2', 'image2']])      // « sheet2 » : la case de la seconde forme
    .map(([c, from, to]) => { const m = (c[from] || '').match(/^P(\d+)-(\d+)$/i); return m ? { c, to, sheet: m[1] - 1, cell: +m[2] } : null; })
    .filter(j => j && j.cell >= 1 && j.cell <= G.n && j.sheet >= 0 && j.sheet < list.length);
  for (let i = 0; i < list.length; i++) {
    const mine = jobs.filter(j => j.sheet === i); if (!mine.length) continue;
    n += (await cutBoard(list[i].blob, G, mine, room))?.n || 0;
  }
  return n;
}
// Une planche : ses marges réelles sont cherchées sur ses pixels (« gridCells », essai du 12 décembre 2026 : une IA laisse une
// marge, une autre décale sa grille), puis chaque case demandée est coupée à ses bornes. Les pixels sont lus sur une copie de
// 2048 points de côté au plus (une planche d'IA en fait rarement plus) ; les bornes sont ensuite reportées sur l'image entière,
// arrondies vers l'intérieur de la case. Rend { n, thumb } ; « null » pour une planche illisible ou hors bornes.
// Une case vide : réduite à 24 points de côté (chaque point est la moyenne d'un morceau de la case), elle est partout blanche ou partout transparente.
function blankCell(cv) {
  const s = document.createElement('canvas'); s.width = s.height = 24; const g = s.getContext('2d', { willReadFrequently: true }); g.drawImage(cv, 0, 0, 24, 24);
  const px = g.getImageData(0, 0, 24, 24).data;
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] >= 16 && (px[i] < 246 || px[i + 1] < 246 || px[i + 2] < 246)) return false;
  return true;
}
async function cutBoard(blob, G, mine, room, thumb = false) {
  const u = URL.createObjectURL(blob); let bmp = null;
  try { const im = await loadImage(u), w = im.naturalWidth, h = im.naturalHeight; if (w > 0 && h > 0 && w * h <= 60e6 && (room.left -= w * h) >= 0) bmp = await createImageBitmap(im); } catch { /* planche illisible */ } finally { URL.revokeObjectURL(u); }
  if (!bmp) return null;
  let n = 0, th = '';
  try {
    const W = bmp.width, H = bmp.height, f = Math.min(1, 2048 / Math.max(W, H)), w = Math.max(1, Math.round(W * f)), h = Math.max(1, Math.round(H * f)), look = document.createElement('canvas');
    look.width = w; look.height = h; const cx = look.getContext('2d', { willReadFrequently: true }); cx.drawImage(bmp, 0, 0, w, h);
    const { xs, ys } = gridCells(cx.getImageData(0, 0, w, h).data, w, h, G.cols, G.rows);
    const span = ([a, b], k, max) => { const from = Math.min(max - 1, Math.ceil(a / k)), to = Math.min(max, Math.max(from + 1, Math.floor((b + 1) / k))); return [from, to - from]; };      // de la copie vers l'image entière
    for (const { c, to, cell } of mine) {
      const [x, cw] = span(xs[(cell - 1) % G.cols], w / W, W), [y, ch] = span(ys[Math.floor((cell - 1) / G.cols)], h / H, H), k = Math.min(1, 480 / Math.max(cw, ch)), cv = document.createElement('canvas');
      cv.width = Math.round(cw * k); cv.height = Math.round(ch * k);
      if (cv.width < 1 || cv.height < 1) continue;      // planche trop petite pour sa grille : pas d'image vide
      cv.getContext('2d').drawImage(bmp, x, y, cw, ch, 0, 0, cv.width, cv.height);
      if (blankCell(cv)) continue;      // case laissée vide par l'IA : pas de dessin blanc sur la fiche, elle comptera parmi les images qui manquent
      const cut = safeUrl(canvasToDataURL(cv)); if (cut) { c[to] = cut; n++; }
    }
    if (thumb) { const k = Math.min(1, 160 / Math.max(w, h)), cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k)); cv.getContext('2d').drawImage(look, 0, 0, cv.width, cv.height); th = imThumb(canvasToDataURL(cv)); }
  } finally { bmp.close?.(); }
  return { n, thumb: th };
}

// ---------- Contrôle du paquet : la page entière (décisions du 12 décembre 2026) ----------
// Tous les constats d'un paquet : ceux du moteur (audit), plus ceux que seule l'appli sait calculer (catégories, genre,
// seconde image, gros paquet). Chacun porte son rangement : « fix », à corriger ; « check », à vérifier ; « tip », un conseil.
function findings(d) {
  const found = audit(d);
  // Catégories grammaticales : une fiche dont la catégorie reste inconnue, ou presque seule de sa catégorie, n'aura jamais de
  // question à choix (on ne mêle pas les catégories).
  const kinds = d.cards.map(c => kindOf(c, d.lang)), sizes = new Map(); for (const k of kinds) sizes.set(k, (sizes.get(k) || 0) + 1);      // un seul passage : un paquet de deux mille fiches reste rapide
  const unknown = d.cards.filter((c, i) => kinds[i] === 'autre'), alone = d.cards.filter((c, i) => kinds[i] !== 'autre' && sizes.get(kinds[i]) < 3), nogender = ungendered(d);
  if (unknown.length) found.unshift({ key: 'auNoKind', cards: unknown, warn: true, group: 'fix' });
  if (nogender.length) found.push({ key: 'auNoGender', cards: nogender, warn: true, group: 'fix' });
  if (alone.length) found.push({ key: 'auAlone', cards: alone, warn: false, group: 'tip' });
  { const one = d.cards.filter(c => c.image && !c.image2 && !c.sheet2 && secondOf(c.word, c.pos, d.lang)); if (one.length) found.push({ key: 'auOneImage', cards: one, warn: false, group: 'tip' }); }
  // Gros paquet : minutes par jour au pas du cours, jours à conseiller, taille de paquet qui tiendrait (plan.js, loadAdvice).
  { const L = loadAdvice({ cards: d.cards.length, days: d.days, perNew: perNew(d), sec: startSec(d) });
    if (L && d.loadSeen !== loadSig(d)) found.push({ ack: true, key: !L.days ? (L.advise ? 'auLoadFree' : 'auLoadFreeMax') : L.advise ? 'auLoad' : 'auLoadMax', cards: [], warn: false, group: 'tip', args: [L.cards, L.days || PLAN_DAYS.min, L.avg, L.max, L.target, L.advise || PLAN_DAYS.max, L.split] }); }
  return keepAsIs(d, found);      // « Je laisse tel quel » vaut aussi pour les constats calculés ici
}
// Les trois nombres, tels que l'enseignant les lit partout (pastilles, titres des rangements) : ceux du moteur, plus le conseil des gros paquets.
const ctCounts = (d, items = findings(d)) => { const n = auditCounts(d, items); return { ...n, tip: n.tip + items.filter(f => f.ack).length }; };
// Résumé court, là où le contrôle n'est pas la page : trois pastilles (une pastille à zéro ne s'affiche pas) et le bouton qui ouvre la page.
function auditChips(d, back = '') {
  const n = ctCounts(d), chip = (k, text) => (n[k] ? `<span class="ctchip ${k}">${text}</span>` : '');
  return `<span class="ctsum">${chip('fix', t('ctNFix', n.fix))}${chip('check', t('ctNCheck', n.check))}${chip('tip', tn('ctNTip', n.tip))}${n.fix + n.check + n.tip ? '' : `<span class="meta">${t('ctClean')}</span>`}
    <button type="button" class="secondary small" data-action="audit" data-id="${esc(d.id)}"${back === 'tuto' ? ' data-back="tuto"' : ''}>${t('ctTitle')}</button></span>`;
}
// Ce que l'enseignant a fait depuis qu'il a ouvert la page : doutes marqués « Vu » (pour « Annuler »), constats réglés à
// l'instant, recherche en cours. Oublié quand il quitte la page.
const newAudit = () => ({ seen: new Map(), solved: [], order: [], confirmAll: false, msg: false, q: '', ret: null });
let CT = null;      // constats de la page affichée : les gestes y retrouvent fiches et paires, sans rien croire de ce qui est écrit dans la page
const ctFold = x => noAcc(norm(String(x ?? '')));
const ctOpenBtn = (c, at, label = 'ctOpen', cls = 'secondary small') => `<button type="button" class="${cls}" data-action="ct-open" data-id="${esc(c.id)}" data-at="${esc(at)}" aria-label="${esc(t(label) + ' : ' + c.word)}">${t(label)}</button>`;
// « Je laisse tel quel » : écarte un constat pour cette fiche (ou un constat sans fiche en entier). Le choix voyage avec le paquet.
const keepBtn = (key, fh, word) => `<button type="button" class="link" data-action="ct-keep" data-key="${esc(key)}" data-fh="${esc(fh)}"${word ? ` aria-label="${esc(t('ctKeep') + ' : ' + word)}"` : ''}>${t('ctKeep')}</button>`;
// Repères de chaque constat, pour savoir après un enregistrement ce qui vient d'être réglé : « constat|fiche » ou « p|paire ».
function ctSnap(items) {
  const out = new Map();
  for (const f of items) {
    if (f.ack) continue;
    if (f.pairs) f.pairs.filter(p => !p.ok).forEach((p, i) => out.set('p|' + p.key, { fkey: f.key, group: f.group, i, pair: { a: p.a, b: p.b, key: p.key, note: p.note } }));
    else for (const c of f.cards) out.set(f.key + '|' + c.id, { fkey: f.key, group: f.group, id: c.id });
  }
  return out;
}
// Recherche d'une fiche par son mot, sans accents ni majuscules : huit résultats au plus, chacun avec ce qu'il lui reste.
function ctResults(q) {
  q = ctFold(q).slice(0, 80); if (!q || !CT) return '';
  const hits = []; for (const c of CT.d.cards) if (ctFold(c.word).includes(q)) { hits.push(c); if (hits.length >= 8) break; }
  if (!hits.length) return `<p class="ctnone">${t('ctNone')}</p>`;
  return `<ul class="ctrows">${hits.map(c => {
    const n = CT.left.get(c.id), parts = n ? [n.fix && t('ctNFix', n.fix), n.check && t('ctNCheck', n.check), n.tip && tn('ctNTip', n.tip)].filter(Boolean) : [];
    return `<li class="ctrow" data-row="${esc('q|' + c.id)}" tabindex="-1"><span><b lang="${esc(CT.d.lang)}">${esc(c.word)}</b><br><span class="meta">${parts.length ? parts.join(', ') : t('ctDone')}</span></span>${ctOpenBtn(c, 'q|' + c.id)}</li>`; }).join('')}</ul>`;
}
function auditPage() {
  const d = S.decks.find(x => x.id === S.auditId), A = S.audit ||= newAudit(), items = findings(d), n = ctCounts(d, items), lang = esc(d.lang), has = id => Object.hasOwn(d.byId, id);
  const left = new Map(); for (const f of items) for (const c of f.cards) { const e = left.get(c.id) || { fix: 0, check: 0, tip: 0 }; e[f.group]++; left.set(c.id, e); }
  CT = { d, items, left };
  for (const f of items) if (!A.order.includes(f.key)) A.order.push(f.key);      // l'ordre des constats pendant la visite : un constat entièrement réglé garde sa place
  const solved = A.solved.filter(s => (s.pair ? has(s.pair.a) && has(s.pair.b) : has(s.id)));
  // Au-delà de huit lignes, les suivantes sont repliées ; au-delà de trois cents, la recherche prend le relais (la page reste légère).
  const list = (rows, k, cls = 'ctrows') => `<ul class="${cls}">${rows.slice(0, 8).join('')}</ul>${rows.length > 8 ? `<details class="more" data-k="${esc('ct-' + k)}"><summary>${t('ctMore', rows.length - 8)}</summary><ul class="${cls}">${rows.slice(8, 308).join('')}</ul>${rows.length > 308 ? `<p class="ctnone">${t('ctCapped', rows.length - 308)}</p>` : ''}</details>` : ''}`;
  const done = (c, at) => `<span class="ctdone">${t('ctSolved')}</span>${ctOpenBtn(c, at, 'ctReview', 'link')}`;
  const go = { auNoImage: ['images', 'imgBtn'], auNoKind: ['sort', 'sortBtn'], auNoGender: ['sort', 'sortBtn'], auKindLang: ['sort', 'sortBtn'], auLoad: ['edit-days', 'edit'], auLoadMax: ['edit-days', 'edit'], auLoadFree: ['edit-days', 'edit'], auLoadFreeMax: ['edit-days', 'edit'], auSceneLost: ['edit-scenes', 'scOpen'], auSceneDense: ['edit-scenes', 'scOpen'], auNoScene: ['edit-scenes', 'scOpen'], auNoScenes: ['edit-scenes', 'scOpen'] };
  const todo = f => (Object.hasOwn(STR.fr, f.key + 'Do') ? `<p>${t(f.key + 'Do', ...(f.args || []))}</p>` : '');      // jamais de constat sans action
  // Un constat ordinaire : son titre, ce qu'il faut faire, puis une ligne par fiche.
  const plain = f => {
    const gone = new Set(solved.filter(s => s.fkey === f.key && !s.pair).map(s => s.id)), cur = new Set(f.cards.map(c => c.id));
    const rows = d.cards.filter(c => cur.has(c.id) || gone.has(c.id)).map(c => { const at = f.key + '|' + c.id, ok = !cur.has(c.id);
      return `<li class="ctrow${ok ? ' solved' : ''}" data-row="${esc(at)}" tabindex="-1"><b lang="${lang}">${esc(c.word)}</b>${ok ? done(c, at) : `<span class="ctacts">${ctOpenBtn(c, at)}${keepBtn(keepKey(f.key, c.id), f.key, c.word)}</span>`}</li>`; });
    const title = Object.hasOwn(STR.fr, 'ctT_' + f.key) ? t('ctT_' + f.key) + (f.cards.length ? ` · ${tn('ctCards', f.cards.length)}` : '') :      /* tout est réglé : le titre seul, sans « 0 fiche » */ t(f.key, ...(f.args || [f.cards.length, d.cards.length, d.level]));
    return `<div class="ctblock"><h3 data-fh="${esc(f.key)}" tabindex="-1">${title}</h3>${todo(f)}
      ${f.lines?.length && !f.pairs ? `<ul class="aulines" lang="${lang}">${f.lines.slice(0, 8).map(x => `<li>${Array.isArray(x) ? t('auSceneDenseLine', ...x.map(v => +v || 0)) : esc(x)}</li>`).join('')}${f.lines.length > 8 ? '<li>…</li>' : ''}</ul>` : ''}
      ${list(rows, f.key)}
      ${go[f.key] || f.ack || (!f.cards.length && cur.size === 0 && !gone.size) ? `<p class="row">${go[f.key] ? `<button type="button" class="secondary small" data-action="${go[f.key][0]}" data-id="${esc(d.id)}">${t(go[f.key][1])}</button>` : ''}${f.ack ? `<button type="button" class="link" data-action="ack-load" data-id="${esc(d.id)}">${t('auGotIt')}</button>` : !f.cards.length ? keepBtn(keepKey(f.key), f.key, '') : ''}</p>` : ''}</div>`;
  };
  // Les doutes de l'IA : le tableau complet. Une ligne marquée « Vu » reste affichée, avec « Annuler », tant qu'on ne quitte pas la page.
  const doubts = () => {
    const fixed = new Map(solved.filter(s => s.fkey === 'auDoubt').map(s => [s.id, s.text || '']));
    const cards = d.cards.filter(c => c.doubt || A.seen.has(c.id) || fixed.has(c.id)), open = d.cards.filter(c => c.doubt).length, seen = d.doubtsSeen || 0;
    if (!cards.length && !seen) return '';      // plus aucun doute, mais le compteur reste : « 4 sur 4 vérifiés »
    const row = c => { const at = 'auDoubt|' + c.id, st = c.doubt ? '' : A.seen.has(c.id) ? 'seen' : 'solved';
      return `<tr${st ? ` class="${st}"` : ''} data-row="${esc(at)}" tabindex="-1"><th scope="row" lang="${lang}">${esc(c.word)}</th><td>${esc(c.doubt || (st === 'seen' ? A.seen.get(c.id) : fixed.get(c.id)))}</td>
        <td class="ctacts">${!st ? `<button type="button" class="secondary small" data-action="ct-seen" data-id="${esc(c.id)}" aria-label="${esc(t('ctSeen') + ' : ' + c.word)}">${t('ctSeen')}</button>${ctOpenBtn(c, at, 'ctOpen', 'link')}`
          : st === 'seen' ? `<span class="ctdone">${t('ctSeen')}</span><button type="button" class="link" data-action="ct-unseen" data-id="${esc(c.id)}" aria-label="${esc(t('ctUndo') + ' : ' + c.word)}">${t('ctUndo')}</button>` : done(c, at)}</td></tr>`; };
    return `<div class="ctblock"><h3 data-fh="auDoubt" tabindex="-1">${t('ctT_auDoubt')}</h3><p>${t('ctDoubtDo')}</p>
      <p class="ctcount" role="status"><b>${t('ctDoubtN', seen, seen + open)}</b></p><progress class="ctbar" max="${seen + open}" value="${seen}" aria-hidden="true"></progress>
      ${cards.length ? `<table class="cttable"><thead><tr><th scope="col">${t('ctColCard')}</th><th scope="col">${t('ctColAI')}</th><th scope="col">${t('ctColYou')}</th></tr></thead><tbody>${cards.map(row).join('')}</tbody></table>` : ''}
      ${open ? `<div class="ctall"><p>${t('ctAllLead')}</p>${A.confirmAll ? `<p class="row" data-row="ct-all" tabindex="-1"><b>${t('ctAllSure', open)}</b><button type="button" class="secondary small" data-action="ct-all-yes">${t('ctAllYes')}</button><button type="button" class="link" data-action="ct-all-no">${t('cancel')}</button></p>` : `<span data-row="ct-all"><button type="button" class="secondary" data-action="ct-all">${t('ctAll')}</button></span>`}</div>` : ''}</div>`;
  };
  // Un conseil fait de paires : les deux fiches côte à côte, avec ce qui se ressemble, et « C'est voulu » paire par paire.
  const side = (f, p, c, first) => `<div><b lang="${lang}">${esc(c.word)}</b><span class="meta"${f.key === 'auTwinDef' ? ` lang="${lang}"` : ''}>${f.key === 'auTwinDef' ? esc(c.definition || '') : f.key === 'auTrapEcho' ? (first ? t('ctTrap', esc(p.note || '')) : '') : esc(Object.values(c.translations || {})[0] || '')}</span></div>`;
  const pairs = f => {
    const open = (f.pairs || []).filter(p => !p.ok && has(p.a) && has(p.b)).map(p => ({ p })), gone = solved.filter(s => s.fkey === f.key && s.pair);
    for (const s of gone) open.splice(Math.min(s.i, open.length), 0, { p: s.pair, s });      // la paire réglée garde sa place
    if (!open.length) return '';
    const rows = open.map(({ p, s }) => { const a = d.byId[p.a], b = d.byId[p.b], at = 'p|' + p.key;
      return `<li class="ctpair${s ? ' solved' : ''}" data-row="${esc(at)}" tabindex="-1"><div class="cttwo">${side(f, p, a, true)}${side(f, p, b, false)}</div>
        <p class="row">${s ? done(has(s.by) ? d.byId[s.by] : a, at) : `${ctOpenBtn(a, at, 'ctOpen1')}${ctOpenBtn(b, at, 'ctOpen2')}<button type="button" class="link" data-action="ct-ok" data-key="${esc(p.key)}" data-fh="${esc(f.key)}" aria-label="${esc(t('ctKeep') + ' : ' + a.word + ' · ' + b.word)}">${t('ctKeep')}</button>`}</p></li>`; });
    return `<div class="ctblock"><h3 data-fh="${esc(f.key)}" tabindex="-1">${t(f.key)}${open.length > gone.length ? ` · ${tn('ctPairs', open.length - gone.length)}` : ''}</h3>${todo(f)}
      ${f.key === 'auTwinDef' || f.key === 'auTwinTr' ? `<p class="ctex"><b>${t('ctEx')}</b> ${t(f.key === 'auTwinDef' ? 'ctExDef' : 'ctExTr')}</p>` : ''}
      ${list(rows, f.key, 'ctrows ctpairs')}</div>`;
  };
  const section = (g, title, lead, none) => {
    const mine = items.filter(f => f.group === g && f.key !== 'auDoubt');
    for (const s of solved) if (s.group === g && s.fkey !== 'auDoubt' && !mine.some(f => f.key === s.fkey)) { const at = mine.findIndex(f => A.order.indexOf(f.key) > A.order.indexOf(s.fkey)); mine.splice(at < 0 ? mine.length : at, 0, { key: s.fkey, group: g, cards: [], ...(s.pair ? { pairs: [] } : {}) }); }      // un constat entièrement réglé reste affiché, à sa place, jusqu'au départ
    const body = (g === 'check' ? doubts() : '') + mine.map(f => (f.pairs ? pairs(f) : plain(f))).join('');
    const ignored = g === 'tip' ? items.flatMap(f => (f.pairs || []).filter(p => p.ok && has(p.a) && has(p.b)).map(p => ({ f, p }))) : [];
    const kept = (items.kept || []).filter(k => k.group === g), kname = k => (Object.hasOwn(STR.fr, 'ctT_' + k.key) ? t('ctT_' + k.key) : t(k.key, ...(k.args || [k.card ? 1 : 0, d.cards.length, d.level])));
    const keptRows = kept.slice(0, OK_MAX).map(k => `<li class="ctrow" data-row="${esc('ok|' + k.okKey)}" tabindex="-1"><span>${k.card ? `<b lang="${lang}">${esc(k.card.word)}</b><br>` : ''}<span class="meta">${esc(kname(k))}</span></span><button type="button" class="link" data-action="ct-unok" data-key="${esc(k.okKey)}" aria-label="${esc(t('ctRestore') + (k.card ? ' : ' + k.card.word : ''))}">${t('ctRestore')}</button></li>`);
    return `<section class="card ctsec"><h2><span class="ctchip ${g}">${t(title)} · ${n[g]}</span></h2><p class="meta">${t(lead)}</p>
      ${body || `<p class="ctnone">${t(none)}</p>`}
      ${ignored.length ? `<details class="more ctignored" data-k="ct-ignored"><summary>${t('ctIgnored', ignored.length + keptRows.length)}</summary><ul class="ctrows">${ignored.slice(0, OK_MAX).map(({ f, p }) => `<li class="ctrow" data-row="${esc('ok|' + p.key)}" tabindex="-1"><span><b lang="${lang}">${esc(d.byId[p.a].word)}</b> · <b lang="${lang}">${esc(d.byId[p.b].word)}</b><br><span class="meta">${t(f.key)}</span></span><button type="button" class="link" data-action="ct-unok" data-key="${esc(p.key)}" aria-label="${esc(t('ctRestore') + ' : ' + d.byId[p.a].word + ' · ' + d.byId[p.b].word)}">${t('ctRestore')}</button></li>`).join('')}${g === 'tip' ? keptRows.join('') : ''}</ul></details>` : ''}
      ${keptRows.length && (g !== 'tip' || !ignored.length) ? `<details class="more ctignored" data-k="${esc(g === 'tip' ? 'ct-ignored' : 'ct-kept-' + g)}"><summary>${t('ctIgnored', kept.length)}</summary><ul class="ctrows">${keptRows.join('')}</ul></details>` : ''}</section>`;
  };
  return `${S.auditBack === 'tuto' ? `<button class="link" data-action="tuto-open">← ${t('ctBackTuto')}</button>` : `<button class="link" data-action="teacher">← ${t('ctBack')}</button>`}
    ${A.msg ? `<p class="banner good ctmsg" role="status"><b>${t('ctSaved')}</b> ${t('ctSavedBack')}</p>` : ''}
    <h1 tabindex="-1">${t('ctTitle')}</h1><p class="lead"><span lang="${lang}">${esc(d.name)}</span> · ${Object.hasOwn(STR.fr, 'lang_' + d.lang) ? cap(t('lang_' + d.lang)) : esc(d.lang)} · ${lvLabel(d)} · ${tn('ctCards', d.cards.length)}</p>
    ${banners()}
    <div class="ctsearch"><label for="ct-q">${t('ctSearch')}</label><input id="ct-q" type="search" data-input="ct-search" placeholder="${t('ctSearchPh')}" value="${esc(A.q)}" maxlength="80" autocomplete="off" spellcheck="false" aria-describedby="ct-qh">
      <p class="meta" id="ct-qh">${t('ctSearchHint')}</p><div id="ct-res" aria-live="polite">${ctResults(A.q)}</div></div>
    ${section('fix', 'ctFix', 'ctFixLead', 'ctFix0')}${section('check', 'ctCheck', 'ctCheckLead', 'ctCheck0')}${section('tip', 'ctTip', 'ctTipLead', 'ctTip0')}`;
}
// Après un geste dans la page : la page est redessinée au même endroit, et le clavier repart de la ligne touchée (ou, si elle a
// disparu, du titre de son constat).
function ctFocus(row, fh) {
  const r = row ? [...app.querySelectorAll('[data-row]')].find(x => x.dataset.row === row) : null;
  for (let p = r?.parentElement; p && p !== app; p = p.parentElement) if (p.tagName === 'DETAILS') p.open = true;      // une ligne repliée est dépliée avant de recevoir le clavier
  const el = r ? r.querySelector('button') || r : (fh && ([...app.querySelectorAll('[data-fh]')].find(x => x.dataset.fh === fh && x.tagName === 'H3') || app.querySelector('details.ctignored > summary'))) || app.querySelector('h1');      // dernière paire d'un conseil écartée : le clavier va à « Conseils ignorés », où elle se trouve maintenant
  el?.focus({ preventScroll: true }); el?.scrollIntoView?.({ block: 'nearest' });
}
function ctPaint(row, fh) { const y = window.scrollY; render(); window.scrollTo?.(0, y); ctFocus(row, fh); }
// Retour de l'éditeur de fiche vers le contrôle : au même endroit (volets ouverts, défilement, ligne de départ). Après un
// enregistrement, ce qui vient d'être réglé reste affiché, marqué « Réglé à l'instant », jusqu'à ce qu'on quitte la page.
function ctReturn(saved) {
  const d = S.decks.find(x => x.id === S.auditId), A = S.audit, R = A?.ret; S.cardFrom = null;
  if (!TEACHER || !d || !A) { S.view = TEACHER ? 'teacher' : 'home'; return render(); }
  if (saved && R) {
    const now = ctSnap(findings(d)), has = id => Object.hasOwn(d.byId, id);
    A.solved = A.solved.filter(s => !now.has(s.k));      // un constat revenu n'est plus « réglé »
    for (const [k, e] of R.before) if (!now.has(k) && !A.solved.some(s => s.k === k) && A.solved.length < 400 && (e.pair ? has(e.pair.a) && has(e.pair.b) : has(e.id))) A.solved.push({ ...e, k, by: R.id, text: e.fkey === 'auDoubt' ? R.doubt : undefined });
    // Un doute effacé dans la fiche elle-même est un doute vérifié : il compte dans « x sur y vérifiés ».
    if (R.doubt && has(R.id) && !d.byId[R.id].doubt) { d.doubtsSeen = Math.min(DECK_LIMITS.cards, (d.doubtsSeen || 0) + 1); saveDecks(); }
    A.msg = true;
  }
  A.ret = null; S.notice = null; S.view = 'audit'; render();
  for (const x of app.querySelectorAll('details[data-k]')) if (R?.open.includes(x.dataset.k)) x.open = true;
  window.scrollTo?.(0, R?.y || 0);
  // Le message « Fiche enregistrée. » et les lignes réglées changent la hauteur de la page : la ligne de départ revient à la même hauteur de l'écran.
  const r = R?.row ? [...app.querySelectorAll('[data-row]')].find(x => x.dataset.row === R.row) : null; if (r && Number.isFinite(R.top)) window.scrollBy?.(0, r.getBoundingClientRect().top - R.top);
  const y = window.scrollY; ctFocus(R?.row); if (r) window.scrollTo?.(0, y);
}
// Les gestes de la page. Fiches et paires sont retrouvées dans le paquet et dans les constats calculés, jamais crues sur parole.
function ctAct(action, b) {
  const d = S.decks.find(x => x.id === S.auditId), A = S.audit; if (!TEACHER || !d || !A) return;
  if (action === 'ct-back') { if (S.view === 'card' && S.cardFrom === 'audit') ctReturn(false); return; }
  if (S.view !== 'audit' || CT?.d !== d) return;
  const id = b.dataset.id, card = typeof id === 'string' && Object.hasOwn(d.byId, id) ? d.byId[id] : null, at = b.dataset.at || b.closest('[data-row]')?.dataset.row || '', sure = A.confirmAll;
  A.msg = false; A.confirmAll = false;
  if (action === 'ct-open') {
    if (!card) return;
    A.ret = { y: window.scrollY, top: b.closest('[data-row]')?.getBoundingClientRect().top, row: at, open: [...app.querySelectorAll('details[data-k]')].filter(x => x.open).map(x => x.dataset.k), before: ctSnap(CT.items), id: card.id, doubt: card.doubt || '' };
    S.editId = d.id; S.cardId = card.id; S.draft = { image: card.image, image2: card.image2, audio: card.audio }; S.cardFrom = 'audit'; S.notice = null; S.view = 'card'; window.scrollTo?.(0, 0); render();
    const h = app.querySelector('h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }      // écran nouveau : le titre est annoncé
  }
  // « Vu » : le doute de la fiche s'efface sans l'ouvrir. Il est gardé le temps de la visite, pour « Annuler ».
  else if (action === 'ct-seen') { if (!card?.doubt) return; A.seen.set(card.id, card.doubt); delete card.doubt; d.doubtsSeen = Math.min(DECK_LIMITS.cards, (d.doubtsSeen || 0) + 1); saveDecks(); ctPaint(at); }
  else if (action === 'ct-unseen') { if (!card || !A.seen.has(card.id)) return; if (!card.doubt) card.doubt = A.seen.get(card.id); A.seen.delete(card.id); d.doubtsSeen = Math.max(0, (d.doubtsSeen || 0) - 1) || undefined; saveDecks(); ctPaint(at); }
  // « Tout marquer comme vu » : en deux temps, dans la page ; le second geste n'est accepté qu'un instant après le premier.
  else if (action === 'ct-all') { A.confirmAll = true; S.armedAt = Date.now(); ctPaint('ct-all'); }
  else if (action === 'ct-all-no') ctPaint('ct-all');
  else if (action === 'ct-all-yes') {
    if (!sure || !armed()) { A.confirmAll = sure; return; }
    let k = 0; for (const c of d.cards) if (c.doubt) { A.seen.set(c.id, c.doubt); delete c.doubt; k++; }
    if (k) { d.doubtsSeen = Math.min(DECK_LIMITS.cards, (d.doubtsSeen || 0) + k); saveDecks(); } ctPaint(null, 'auDoubt');
  }
  // « C'est voulu » : la paire est écartée, et ce choix voyage avec le paquet (liste bornée, relue à chaque ouverture).
  else if (action === 'ct-ok') {
    const key = b.dataset.key, f = CT.items.find(x => (x.pairs || []).some(p => p.key === key && !p.ok)); if (!f) return;
    if ((d.ok || []).length >= OK_MAX) { ctPaint(at); return toast(t('ctOkFull')); }
    d.ok = [...(d.ok || []), key]; saveDecks(); ctPaint(at, f.key);
  }
  // « Je laisse tel quel » sur un constat ordinaire : la fiche (ou le constat entier) sort des constats, et le choix voyage avec le paquet.
  else if (action === 'ct-keep') {
    const key = b.dataset.key, fk = b.dataset.fh, f = CT.items.find(x => x.key === fk && !x.pairs && !x.ack); if (!f || typeof key !== 'string') return;
    if (key !== keepKey(f.key) && !f.cards.some(c => key === keepKey(f.key, c.id))) return;      // seulement ce que la page montre
    if ((d.ok || []).length >= OK_MAX) { ctPaint(at); return toast(t('ctOkFull')); }
    d.ok = [...new Set([...(d.ok || []), key])]; saveDecks(); ctPaint(at, f.key);
  }
  else if (action === 'ct-unok') { const key = b.dataset.key; if (typeof key !== 'string' || !(d.ok || []).includes(key)) return; const rest = d.ok.filter(k => k !== key); d.ok = rest.length ? rest : undefined; saveDecks(); ctPaint('p|' + key, null); }
}

function imagesView() {
  const d = S.decks.find(x => x.id === S.imgId), waiting = d.cards.filter(c => (c.sheet && !c.image) || (c.sheet2 && !c.image2)).length, wantsSheets = d.cards.some(c => c.sheet || c.sheet2);
  return `<button class="link" data-action="teacher">← ${t('eBack')}</button>
    ${S.tuto?.deckId === d.id ? `<p><button type="button" class="secondary" data-action="tuto-open">← ${t('tuBackToTuto')}</button></p>` : ''}
    <h1>${t('imgTitle')}</h1><p class="lead" lang="${d.lang}">${esc(d.name)}</p>
    ${deckTabs(d, 'images')}
    ${banners()}
    <p class="ctline">${auditChips(d)}</p>
    <section class="card import"><h2>${t('imgAddTitle')}</h2><p class="sethint">${t('imgAddHint')}</p>
      <input type="file" multiple accept="image/*" data-file="loose" aria-label="${t('imgAddTitle')}"></section>
    ${wantsSheets ? `<section class="card import"><h2>${t('imgSheets')}</h2><p class="sethint">${t('imgSheetsHint')}</p>
      ${waiting ? `<p class="banner warn">${t('imgNone', waiting)}</p>` : ''}
      <input type="file" multiple accept="image/*" data-file="sheets" aria-label="${t('imgSheets')}">
      <div class="row"><span>${t('imgGrid')}</span>${['cols', 'rows'].map(k => `<label class="inline">${t(k === 'cols' ? 'cols' : 'rowsL')} <select data-grid="${k}">${Array.from({ length: 12 }, (_, i) => opt(i + 1, gridOf(d.grid)[k], i + 1)).join('')}</select></label>`).join('')}</div>
      ${S.sheets.length > 1 ? `<button type="button" class="secondary" data-action="swap-sheets">${t('imgSwap')}</button>` : ''}</section>` : ''}
    ${S.loose.length ? `<section class="card loose"><img class="illus" src="${esc(S.loose[0])}" alt=""><p><b>${t('imgLoose')}</b> <span class="meta">(${S.loose.length})</span></p>
      <button type="button" class="link" data-action="skip-image">${t('imgSkip')}</button></section>` : ''}
    <ul class="imggrid">${d.cards.map(c => `<li><button type="button" class="imgtile" data-action="assign-image" data-id="${c.id}" style="--th:${hue(c.theme)}" ${S.loose.length ? '' : 'disabled'}>
      ${c.image && faceOf(c, 1) !== c.image ? `<span class="pair"><img src="${esc(c.image)}" alt=""><img src="${esc(faceOf(c, 1))}" alt=""></span>` : c.image ? `<img src="${esc(c.image)}" alt="">` : '<span class="swatch"></span>'}<span lang="${d.lang}">${esc(c.bare)}</span></button></li>`).join('')}</ul>
    <button class="primary" data-action="teacher">${t('imgDone')}</button>`;
}

// Les trois écrans d'un paquet (fiches, classement, images) se rejoignent d'un geste, sans repasser par la liste.
const deckTabs = (d, cur) => `<nav class="decktabs" aria-label="${esc(d.name)}">${[['edit', 'tabCards'], ['sort', 'sortBtn'], ['images', 'imgBtn']].map(([a, k]) => `<button type="button" class="${a === cur ? 'on' : ''}" data-action="${a}" data-id="${esc(d.id)}"${a === cur ? ' aria-current="page"' : ''}>${t(k)}</button>`).join('')}</nav>`;

// ---------- Classer les mots : catégorie grammaticale et genre, par lot ----------
// L'application ne devine pas la catégorie d'un mot. Quand le paquet ne la donne pas, l'enseignant la donne ici : les
// mots arrivent déjà rangés selon une suggestion, il déplace ceux qui sont mal rangés puis confirme chaque groupe.
function sortView() {
  const d = S.decks.find(x => x.id === S.sortId), gendered = GENDERED_LANGS.includes(d.lang);
  const item = (c, name, note = '') => `<li><label class="pick"><input type="checkbox" name="${name}" value="${esc(c.id)}"> <span><b lang="${esc(d.lang)}">${esc(c.word)}</b>${note ? ` <span class="tag">${note}</span>` : ''}<br><span class="meta">${esc(short(meaning(c), 60))}</span></span></label></li>`;
  const todo = unsorted(d), groups = new Map();
  for (const c of todo) { const k = suggestKind(c, d.lang); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); }
  const order = [...KINDS.filter(k => groups.has(k)), ...[...groups.keys()].filter(k => !KINDS.includes(k) && k !== 'autre'), ...(groups.has('autre') ? ['autre'] : [])];
  const done = d.cards.filter(c => kindOf(c) !== 'autre'), byKind = new Map();
  for (const c of done) { const k = kindOf(c); if (!byKind.has(k)) byKind.set(k, []); byKind.get(k).push(c); }      // un seul passage, même avec des centaines de catégories
  const nouns = ungendered(d), known = d.cards.filter(c => kindOf(c) === 'nom' && genderOf(c));
  return `<button class="link" data-action="teacher">← ${t('eBack')}</button>
    <h1>${t('sortTitle')}</h1><p class="lead" lang="${esc(d.lang)}">${esc(d.name)}</p>
    ${deckTabs(d, 'sort')}
    ${banners()}
    <section class="card sort" data-sort="kind"><h2>${t('sortKinds')}</h2>
      ${kindHelp(d.lang)}
      ${todo.length ? `<p class="sethint">${t('sortHow')}</p>
      ${order.map(k => `<fieldset class="sortgroup"><legend>${k === 'autre' ? t('sortNoHint') : t('sortHint', kindName(k, d.lang))} · ${t('nWords', groups.get(k).length)}</legend>
        <ul class="picks">${groups.get(k).map(c => item(c, 'pick')).join('')}</ul>
        <div class="row"><button type="button" class="link" data-action="sort-all">${t('sortAll')}</button>
        ${k === 'autre' ? '' : `<button type="button" class="primary small" data-action="sort-confirm" data-kind="${esc(k)}">${t('sortConfirm', kindName(k, d.lang))}</button>`}</div></fieldset>`).join('')}` : `<p class="audit ok">${t('sortKindsOk')}</p>`}
      ${done.length ? `<details class="more"><summary>${t('sortDone', done.length)}</summary>
        ${[...byKind].map(([k, cs]) => `<fieldset class="sortgroup"><legend>${cap(kindName(k, d.lang))} · ${t('nWords', cs.length)}</legend><ul class="picks">${cs.map(c => item(c, 'pick')).join('')}</ul></fieldset>`).join('')}</details>` : ''}
      <div class="sortbar"><label>${t('sortMoveTo')} <select data-sortkind>${kindOptions(d.lang, '', t('sortChoose'))}</select></label>
        <button type="button" class="primary" data-action="sort-move">${t('sortMove')}</button></div>
    </section>
    ${gendered ? `<section class="card sort" data-sort="gender"><h2>${t('sortGenders')}</h2>
      ${nouns.length ? `<p class="sethint">${t('sortGenderHow')}</p><ul class="picks">${nouns.map(c => item(c, 'gpick')).join('')}</ul>` : `<p class="audit ok">${t(todo.length ? 'sortGendersLater' : 'sortGendersOk')}</p>`}
      ${known.length ? `<details class="more"><summary>${t('sortGenderDone', known.length)}</summary><ul class="picks">${known.map(c => item(c, 'gpick', t('gen_' + genderOf(c)))).join('')}</ul></details>` : ''}
      ${nouns.length || known.length ? `<div class="sortbar"><span>${t('sortGenderTo')}</span>${['m', 'f', 'mf'].map(g => `<button type="button" class="secondary small" data-action="sort-gender" data-g="${g}">${t('gen_' + g)}</button>`).join('')}</div>` : ''}
    </section>` : ''}
    <button class="primary" data-action="teacher">${t('imgDone')}</button>`;
}
// Applique une catégorie ou un genre à plusieurs fiches d'un coup, puis enregistre le paquet.
async function sortApply(cards, change, text) {
  const d = S.decks.find(x => x.id === S.sortId);
  if (!d || !cards.length) return toast(t('sortNone'));
  for (const c of cards) change(c);
  // La catégorie décide si le mot d'attente (« someone ») fait partie du mot : la clé et les phrases à trous sont recalculées.
  // Le genre, lui, ne touche aucun champ calculé.
  if (text === 'sortSaved') prepare(d);
  S.notice = { text: t(text, cards.length) }; render();      // l'écran suit le geste tout de suite ; l'enregistrement suit
  await saveDecks();
}

// ---------- Éditeur de paquet ----------

const editing = () => S.decks.find(d => d.id === S.editId);
const short = (x, n = 70) => (x.length > n ? x.slice(0, n - 1) + '…' : x);

function editView() {
  const d = editing();
  return `${S.editBack === 'tuto' && S.tuto ? `<button class="link" data-action="tuto-open">← ${t('ctBackTuto')}</button>` : `<button class="link" data-action="teacher">← ${t('eBack')}</button>`}
    <h1>${t('eTitle')}</h1>
    ${deckTabs(d, 'edit')}
    ${banners()}
    <section class="card import"><form data-submit="rename">
      <label>${t('deckName')} <input name="name" value="${esc(d.name)}" autocomplete="off"></label>
      <label>${t('deckLang')} <select name="lang">${langOpts(d.lang)}</select></label>
      <label>${t('level')} <select name="level">${LEVELS.map(l => opt(l, d.level, l)).join('')}</select></label>
      <label>${t('tuMulti')} <select name="multi">${opt('0', d.multi ? '1' : '0', t('tuMulti0'))}${opt('1', d.multi ? '1' : '0', t('tuMulti1'))}</select><span class="sethint">${t('tuMultiHint')}</span></label>
      <fieldset class="rhythm"><legend>${t('fRhythm')}</legend>
        <p class="sethint">${t('fRhythmHint')}</p>
        <label>${t('fDays')} <input name="days" type="number" min="${PLAN_DAYS.min}" max="${PLAN_DAYS.max}" step="1" inputmode="numeric" value="${d.days || ''}" autocomplete="off"><span class="sethint">${t('fDaysHint', PLAN_DAYS.min, PLAN_DAYS.max)}</span></label>
        <label class="pick"><input type="checkbox" name="seen"${d.seen ? ' checked' : ''}> <span>${t('fSeen')}</span></label><p class="sethint">${t('fSeenHint')}</p></fieldset>
      ${d.days ? (e => `<p class="banner" role="status">${t('fEstimate', d.cards.length, d.days, minutes(e.avg, startSec(d)), minutes(e.max, startSec(d)), startSec(d))}${(L => (L?.advise ? ' ' + t('fEstimateDays', L.target, L.advise) : ''))(loadAdvice({ cards: d.cards.length, days: d.days, perNew: perNew(d), sec: startSec(d) }))}</p>`)(simulate({ fresh: d.cards.length, days: d.days, perNew: perNew(d), cap: d.days })) : ''}
      <button class="primary">${t('save')}</button></form></section>
    <section class="card">
      <div class="row tools"><input type="search" data-input="search" placeholder="${t('eSearch')}" aria-label="${t('eSearch')}">
      <button class="secondary" data-action="card" data-id="new">+ ${t('eAdd')}</button></div>
      <ul class="cardlist">${d.cards.map(c => `<li data-text="${esc((c.word + ' ' + meaning(c)).toLowerCase())}">
        <button class="cardrow" data-action="card" data-id="${c.id}" style="--th:${hue(c.theme)}">
        ${c.image ? `<img src="${esc(c.image)}" alt="">` : '<span class="swatch"></span>'}
        <span><b lang="${d.lang}">${esc(c.word)}</b><br><span class="meta">${esc(short(meaning(c)))}</span></span>
        <span class="marks">${c.audio ? '🔊' : ''}</span></button></li>`).join('')}</ul>
      ${d.trash?.length ? `<details class="more trash"><summary>${t('trashTitle', d.trash.length)}</summary><p class="sethint">${t('trashHint')}</p>
        <ul class="trashlist">${d.trash.map((c, i) => `<li><span lang="${d.lang}">${esc(c.word)}</span><button type="button" class="link" data-action="undel-card" data-i="${i}">${t('trashBack')}</button></li>`).join('')}</ul></details>` : ''}</section>
    ${scenesEditor(d)}`;
}
// Scènes du paquet (15 décembre 2026) : un champ par scène, et un champ vide pour en ajouter une. Vider un champ retire la
// scène. Sous chaque scène : les mots du paquet qu'elle reprend, et ce qui ne désigne aucune fiche (à corriger).
function scenesEditor(d) {
  const all = new Set((d.sceneList || []).flatMap(sc => sc.ids)), none = d.cards.filter(c => !all.has(c.id));
  const box = (sc, i) => `<div class="scedit"><label>${t('scLabel', i + 1)} <textarea name="scene" data-i="${sc ? i : -1}" rows="5" lang="${d.lang}" maxlength="${SCENE_LIMITS.text}">${esc(sc ? sc.text : '')}</textarea></label>
      ${sc ? `<p class="sethint">${sc.ids.length ? t('scWords', esc(sc.ids.map(id => d.byId[id]?.bare || d.byId[id]?.word).filter(Boolean).join(', '))) : t('scNoWord')}</p>${sc.lost.length ? `<p class="sethint bad">${t('scLost', esc(sc.lost.join(', ')))}</p>` : ''}
      <p class="sethint${sc.dense ? ' bad' : ''}">${t(sc.dense ? 'scDense' : 'scLength', sc.words, Math.min(sc.gapIds.length, 8) * SCENE_GAP_WORDS)}</p>${lvHole(d, i)}
      <div class="scimg">${sc.image ? `<img class="sceneimg" src="${esc(sc.image)}" alt="${esc(t('scImgAlt', i + 1))}">` : `<p class="sethint">${t('scNoImg')}</p>`}
        <div class="row"><button type="button" class="secondary small" data-action="scene-img-ask" data-i="${i}">${t('scImgAsk')}</button>
        <label class="secondary small filebtn">${t(sc.image ? 'scImgChange' : 'scImgAdd')}<input type="file" class="vh" accept="image/*" data-file="sceneimg" data-i="${i}"></label>
        ${sc.image ? `<button type="button" class="link danger" data-action="scene-img-del" data-i="${i}">${t('scImgDel')}</button>` : ''}</div></div>` : ''}</div>`;
  return `<section class="card import scenes-edit"><h2>${t('scTitle')}</h2><p class="sethint">${t('scHint')}</p>
    <form data-submit="scenes">${(d.sceneList || []).map(box).join('')}${(d.sceneList || []).length < SCENE_LIMITS.scenes ? box(null, (d.sceneList || []).length) : ''}
      ${d.sceneList?.length && none.length ? `<p class="sethint">${t('scMissing', none.length)}</p>` : ''}
      <button class="primary">${t('save')}</button></form></section>`;
}

// Faux ami et mots à ne pas confondre : une note par langue, quatre au plus. Enregistrer la fiche confirme ce qu'une IA a
// proposé. Pour deux mots qui ont parfois le même sens, le mot juste laisse la place aux deux sens du mot de la fiche.
function friendFields(c, d) {
  const list = Array.isArray(c.falseFriend) ? c.falseFriend : [], known = FRIEND_LANGS.filter(l => l !== d.lang), shown = Math.max(1, list.length);
  const field = (name, label, value, attrs = '', wrap = '') => `<label${wrap}>${label} <input name="${name}" value="${esc(value || '')}" autocomplete="off" maxlength="80" ${attrs}></label>`;
  const hint = k => t(Object.hasOwn(STR.fr, k + d.lang) ? k + d.lang : k + 'fr');
  const block = i => {
    const f = list[i] || {}, other = !!f.lang && !known.includes(f.lang);
    return `<div class="ffblock" data-ffblock role="group" aria-label="${esc(t('fFriendLang'))} ${i + 1}"${i >= shown ? ' hidden' : ''}>
        <div class="two"><label>${t('fFriendLang')} <select name="ff_lang_${i}" data-fflang>${[['', t('fFriendNone')], ...known.map(l => [l, cap(t('lang_' + l))]), ['+', t('fFriendOther')]].map(([v, label]) => opt(v, other ? '+' : f.lang || '', label)).join('')}</select></label>
        <label data-ffother${other ? '' : ' hidden'}>${t('fFriendWhich')} <input name="ff_other_${i}" value="${esc(other ? f.lang : '')}" autocomplete="off" maxlength="30"></label></div>
        <div class="two">${field(`ff_word_${i}`, t('fFriendWord'), f.word)}${field(`ff_right_${i}`, t('fFriendRight'), f.right, `lang="${d.lang}"`, ` data-fftotal${f.partial ? ' hidden' : ''}`)}</div>
        <label class="pick"><input type="checkbox" name="ff_partial_${i}" data-ffpartial${f.partial ? ' checked' : ''}> <span>${t('fFriendPartial')}</span></label>
        <div class="ffparts" data-ffparts${f.partial ? '' : ' hidden'}>
          ${field(`ff_same_${i}`, t('fFriendSame'), f.same, `lang="${d.lang}"`)}
          <div class="two">${field(`ff_sense_${i}`, t('fFriendSense'), f.other, `lang="${d.lang}"`)}${field(`ff_alt_${i}`, t('fFriendAlt'), f.alt)}</div>
          ${i ? '' : `<p class="sethint">${hint('fFriendHint2_')}</p>`}</div>
        ${i ? '' : `<p class="sethint" data-fftotal${f.partial ? ' hidden' : ''}>${hint('fFriendHint_')}</p>`}</div>`;
  };
  // Mode d'emploi de l'encart (demande du 3 décembre) : ce qui est facultatif, ce qui se remplit ensemble, ce qui est au choix.
  return `<fieldset data-friend><legend>${t('fFriend')}</legend>
        <p class="ffhow">${t('fFriendHow')}</p><ol class="ffhow">${t('fFriendCases').map(x => `<li>${x}</li>`).join('')}</ol><p class="ffhow">${t('fFriendSaved')}</p>
        ${Array.from({ length: FRIEND_MAX }, (_, i) => block(i)).join('')}
        <button type="button" class="secondary small" data-action="ff-add"${shown >= FRIEND_MAX ? ' hidden' : ''}>${t('fFriendAdd')}</button></fieldset>`;
}

function cardView() {
  const d = editing(), c = d.byId[S.cardId] || { translations: {}, examples: [] }, isNew = !d.byId[S.cardId];
  const langs = [...new Set([...Object.keys(LANG_NAMES).filter(l => l !== d.lang), ...Object.keys(c.translations)])];
  const raw = isNew ? 'autre' : suggestKind(c, d.lang), guessed = kindName(raw, d.lang);
  const art = isNew ? '' : genderOf({ word: c.word });      // genre que l'article de la fiche donne déjà (« un », « une »)
  const field = (name, label, value, attrs = '') => `<label>${label} <input name="${name}" value="${esc(value || '')}" autocomplete="off" ${attrs}></label>`;
  const back = S.cardFrom === 'audit' ? 'data-action="ct-back"' : `data-action="edit" data-id="${d.id}"`;      // venu du contrôle du paquet : on y retourne, au même endroit
  return `<button class="link" ${back}>← ${S.cardFrom === 'audit' ? t('ctBackHere') : esc(d.name)}</button>
    <h1>${t(isNew ? 'cTitleNew' : 'cTitle')}</h1>
    ${banners()}
    <form class="card import" data-submit="card">
      ${field('word', t('fWord'), c.word, `lang="${d.lang}" required`)}
      <label>${t('fDef')} <textarea name="definition" rows="2" lang="${d.lang}">${esc(c.definition || '')}</textarea></label>
      ${langs.map(l => field('tr_' + l, t('fTr', LANG_NAMES[l] || (l === '*' ? '' : l)), c.translations[l])).join('')}
      <label>${t('fEx')} <textarea name="examples" rows="3" lang="${d.lang}">${esc(c.examples.map((e, i) => remark(e, c.marks?.[i])).join('\n'))}</textarea></label>
      ${field('situation', t('fSit'), c.situation)}${field('distractors', t('fTraps'), (c.distractors || []).join(' | '))}
      <div class="two">${field('theme', t('fTheme'), c.theme)}<label>${t('fReg')} <select name="register">${['', ...REGISTERS, ...(c.register && !REGISTERS.includes(c.register) ? [c.register] : [])].map(r => `<option value="${esc(r)}" ${(c.register || '') === r ? 'selected' : ''}>${r ? regName(r) : t('regNone')}</option>`).join('')}</select></label></div>
      <div class="two">${field('family', t('fFam'), c.family)}${field('ipa', t('fIpa'), c.ipa)}</div>
      <label>${t('fPos')} <select name="pos" data-pos>${kindOptions(d.lang, c.pos ? kindOf(c) : '', t('posAuto', isNew ? '…' : guessed))}</select></label>
      <p class="sethint kindline" data-kindline${c.pos && kindLine(kindOf(c), d.lang) ? '' : ' hidden'}>${c.pos ? kindLine(kindOf(c), d.lang) : ''}</p>
      <p class="sethint">${t('fPosHint')}</p>
      <div data-either${eitherFits(d.lang, c.pos ? kindOf(c) : '') ? '' : ' hidden'}><label class="pick"><input type="checkbox" name="either"${c.either === true ? ' checked' : ''}> <span>${t('fEither')}</span></label>
      <p class="sethint">${t('fEitherHint')}</p></div>
      <div data-tonic${tonicFits(d.lang, c.pos ? kindOf(c) : '', c.word || '') ? '' : ' hidden'}><label class="pick"><input type="checkbox" name="tonic"${c.tonic ? ' checked' : ''}> <span>${t('fTonic', ...tonicEx(d.lang))}</span></label>
      <p class="sethint">${t('fTonicHint', ...tonicEx(d.lang))}</p></div>
      <label class="pick" data-also${c.pos && dualOf(kindOf(c)) ? '' : ' hidden'}><input type="checkbox" name="also"${alsoOf(c) ? ' checked' : ''}> <span>${t(c.pos && dualOf(kindOf(c)) === 'verbe' ? 'fAlsoVerb' : 'fAlsoAux')}</span></label>
      ${GENDERED_LANGS.includes(d.lang) ? `<label>${t('fGender')} <select name="gender">${[['', art ? t('genArt', t('gen_' + art)) : t('genNone')], ['m', t('gen_m')], ['f', t('gen_f')], ['mf', t('gen_mf')]].map(([v, label]) => opt(v, c.gender || '', label)).join('')}</select></label>
      <p class="sethint">${t('fGenderHint')}</p>` : ''}
      ${c.doubt ? field('doubt', t('fDoubt'), c.doubt) : ''}
      ${friendFields(c, d)}
      <fieldset><legend data-img1>${secondOf(c.word, c.pos, d.lang) ? t('fImg2', esc(pairOf(c.word, c.pos, d.lang)[0])) : t('fImg')}</legend>
        <img class="illus" data-preview="image" src="${esc(S.draft.image || '')}" alt="" ${S.draft.image ? '' : 'hidden'}>
        <input type="file" data-file="image" accept="image/*" aria-label="${t('fImg')}">
        <div data-literal${S.draft.image && canBeLiteral(kindOf(c)) ? '' : ' hidden'}><label class="pick"><input type="checkbox" name="literal"${c.literal && canBeLiteral(kindOf(c)) ? ' checked' : ''}> <span>${t('fImgLiteral')}</span></label>
        <p class="sethint">${t('fImgLiteralHint')}</p></div>
        <button type="button" class="link" data-action="clear" data-key="image">${t('remove')}</button></fieldset>
      <fieldset data-img2${secondOf(c.word, c.pos, d.lang) ? '' : ' hidden'}><legend>${t('fImg2', esc(secondOf(c.word, c.pos, d.lang)))}</legend>
        <img class="illus" data-preview="image2" src="${esc(S.draft.image2 || '')}" alt="" ${S.draft.image2 ? '' : 'hidden'}>
        <input type="file" data-file="image2" accept="image/*" aria-label="${t('fImg2', esc(secondOf(c.word, c.pos, d.lang)))}">
        <p class="sethint">${t('fImg2Hint')}</p>
        <button type="button" class="link" data-action="clear" data-key="image2">${t('remove')}</button></fieldset>
      <p class="banner warn" data-img2gone${!secondOf(c.word, c.pos, d.lang) && S.draft.image2 ? '' : ' hidden'}>${t('fImg2Gone')}</p>
      <fieldset><legend>${t('fAudio')}</legend>
        <p class="meta" data-preview="audio">${S.draft.audio ? '🔊 ✓' : '—'}</p>
        <input type="file" data-file="audio" accept="audio/*" aria-label="${t('fAudio')}">
        <span class="row"><button type="button" class="secondary small" data-action="test-audio">${t('listen')}</button>
        <button type="button" class="link" data-action="clear" data-key="audio">${t('remove')}</button></span></fieldset>
      <div class="row"><button class="primary">${t('save')}</button><button type="button" class="link" ${back}>${t('cancel')}</button>
      ${isNew ? '' : `<button type="button" class="link danger" data-action="del-card">${t('delCard')}</button>`}</div>
    </form>`;
}

async function saveCard(form) {
  const d = editing(), v = n => form[n]?.value.trim() || '';
  const translations = {};
  for (const el of form.querySelectorAll('[name^="tr_"]')) if (el.value.trim()) translations[el.name.slice(3)] = el.value.trim();
  if (!v('word') || !(v('definition') || Object.keys(translations).length)) { S.notice = { bad: true, text: t('errCard') }; return toast(t('errCard')); }
  // Faux ami et mots à ne pas confondre : un bloc par langue. Un bloc commencé doit être complet (la langue, le mot qui
  // ressemble, puis le mot juste ou l'autre mot) : rien n'est perdu sans que l'enseignant le sache.
  const friends = []; let badFriend = '', badAt = '';
  for (let i = 0; i < FRIEND_MAX && !badFriend; i++) {
    const g = k => String(form[`ff_${k}_${i}`]?.value || '').trim(), lang = g('lang') === '+' ? g('other') : g('lang'), partial = !!form[`ff_partial_${i}`]?.checked;
    if (!(lang || g('word') || (partial ? g('same') || g('sense') || g('alt') : g('right')))) continue;      // bloc laissé vide
    const f = normFriends({ lang, word: g('word'), right: g('right'), partial, same: g('same'), other: g('sense'), alt: g('alt'), checked: true })?.[0];
    if (!f || !friendReady(f) || f.lang === d.lang) badFriend = 'errFriend';
    else if (friends.some(x => x.lang === f.lang)) badFriend = 'errFriendDup';
    else friends.push(f);
    if (badFriend) badAt = !lang || badFriend === 'errFriendDup' || f?.lang === d.lang ? `ff_${g('lang') === '+' ? 'other' : 'lang'}_${i}` : !g('word') ? `ff_word_${i}` : `ff_${partial ? 'alt' : 'right'}_${i}`;
  }
  if (badFriend) {
    S.notice = { bad: true, text: t(badFriend) };
    for (const x of form.querySelectorAll('[data-friend] [aria-invalid]')) x.removeAttribute('aria-invalid');
    const el = form[badAt]; if (el) { el.setAttribute('aria-invalid', 'true'); el.focus(); }      // le champ à corriger, parmi quatre blocs possibles
    return toast(t(badFriend));
  }
  const friend = friends.length ? friends : undefined;
  const data = { word: v('word'), definition: v('definition') || undefined, translations, examples: v('examples').split(/\n+/).map(x => x.trim()).filter(Boolean),
    situation: v('situation') || undefined, distractors: v('distractors').split('|').map(x => x.trim()).filter(Boolean),
    theme: v('theme') || undefined, register: v('register') || undefined, family: v('family') || undefined, ipa: v('ipa') || undefined, pos: withAlso(v('pos'), !!form.also?.checked) || undefined, gender: v('gender') || undefined, doubt: v('doubt') || undefined, falseFriend: friend, either: (!!form.either?.checked && eitherFits(d.lang, kindOf({ pos: v('pos') }))) || undefined, tonic: (!!form.tonic?.checked && tonicFits(d.lang, v('pos') ? kindOf({ pos: v('pos') }) : '', v('word'))) || undefined, literal: (!!form.literal?.checked && !!safeUrl(S.draft.image) && canBeLiteral(kindOf({ pos: v('pos') }))) || undefined,
    image: safeUrl(S.draft.image) || undefined, image2: (secondOf(v('word'), v('pos'), d.lang) && safeUrl(S.draft.image2)) || undefined, audio: safeAudio(S.draft.audio) || undefined };
  d.demo = false;      // une fiche modifiée : ce n'est plus la démonstration d'origine, elle ne sera jamais remplacée
  const old = d.byId[S.cardId];
  if (old) { delete old.marks; Object.assign(old, data); } else d.cards.push({ id: 'c' + hash(data.word + Date.now()), extra: {}, ...data });
  prepare(d); await saveDecks();
  if (S.cardFrom === 'audit') return ctReturn(true);      // fiche ouverte depuis le contrôle du paquet : retour au même endroit
  S.notice = { text: t('saved') }; S.view = 'edit'; window.scrollTo?.(0, 0); render();
}

// Réduit une image à 640 pixels de côté au plus, pour que les paquets restent légers.
const blobToDataURL = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
const canvasToDataURL = (cv, clear = false) => { const webp = cv.toDataURL('image/webp', 0.85); return webp.startsWith('data:image/webp') ? webp : cv.toDataURL(clear ? 'image/png' : 'image/jpeg', 0.85); };      // un dessin garde son fond transparent
// Toute image qui entre dans l'appli est redessinée en pixels par l'appareil, dessins vectoriels compris : du fichier reçu,
// il ne reste que des points de couleur (ni texte caché, ni script, ni lien). Une image illisible est écartée.
const loadImage = src => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('image')); im.src = src; });
// Bornes, vérifiées AVANT de dessiner (c'est le dessin qui décode l'image) : 60 millions de points par image, et, pendant
// un import, une réserve commune à toutes les images du fichier (« room »). Au-delà, l'image est écartée.
async function redraw(src, vector, room, side = 640) {
  const im = await loadImage(src); let w = im.naturalWidth, h = im.naturalHeight;
  if (!(w > 0 && h > 0)) { w = 480; h = 480; }      // dessin vectoriel sans taille déclarée
  if (w * h > 60e6 || (room && (room.left -= w * h) < 0)) throw new Error('image-big');
  const k = vector ? side / Math.max(w, h) : Math.min(1, side / Math.max(w, h)), cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
  cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
  return canvasToDataURL(cv, vector);      // un dessin que le navigateur refuse de relire (canevas verrouillé) lève une erreur : il est écarté
}
const viaBlob = async (blob, vector, room, side) => { const u = URL.createObjectURL(blob); try { return await redraw(u, vector, room, side); } finally { URL.revokeObjectURL(u); } };
const SCENE_SIDE = 960;      // image de scène : toute la largeur du texte, nette sur un écran de téléphone
// Images intégrées à un fichier reçu (paquet, lien de partage, sauvegarde) : chacune est redessinée ; les dessins de la démonstration,
// écrits dans l'appli elle-même, restent tels quels. Rend le nombre d'images écartées.
const OWN_ART = new Set([...Object.values(DEMO_IMAGES), ...Object.values(DEMO_IMAGES2), ...DEMO_SCENE_IMAGES]);
async function hardenImages(deck, room = { left: 2000e6 }) {
  let lost = 0;
  for (const c of deck.cards) for (const k of ['image', 'image2']) {
    const u = c[k]; if (typeof u !== 'string' || !/^data:/i.test(u) || OWN_ART.has(u)) continue;
    let out = ''; try { out = safeUrl(await redraw(u, /^data:image\/svg\+xml/i.test(u), room)); } catch { /* illisible, ou refusée par le navigateur */ }
    if (out) c[k] = out; else { delete c[k]; lost++; }
  }
  // Images de scène : redessinées comme les autres ; une image illisible est retirée, la scène reste.
  if (Array.isArray(deck.sceneImages)) for (let i = 0; i < deck.sceneImages.length; i++) {
    const u = deck.sceneImages[i]; if (typeof u !== 'string' || !u || OWN_ART.has(u)) continue;
    let out = ''; try { out = safeUrl(await redraw(u, /^data:image\/svg\+xml/i.test(u), room, SCENE_SIDE)); } catch { /* illisible */ }
    if (out) deck.sceneImages[i] = out; else { deck.sceneImages[i] = ''; lost++; }
  }
  if (Array.isArray(deck.sceneImages)) buildScenes(deck);
  return lost;
}
async function imageToDataURL(file, room, side) {
  const vector = (file.type || '') === 'image/svg+xml';
  try { return await viaBlob(file, vector, room, side); }
  catch (e) { if (vector || file.type || e?.message === 'image-big') throw e; return viaBlob(new Blob([file], { type: 'image/svg+xml' }), true, room, side); }      // fichier sans type annoncé (archive) : essayé comme dessin vectoriel, sinon écarté
}

async function attach(input) {
  const kind = input.dataset.file, file = input.files[0]; if (!file) return;
  if (kind === 'sheets') return addSheets([...input.files]);
  if (kind === 'loose') return addLoose([...input.files]);
  if (kind === 'imsheet') { const n = +input.dataset.n; input.value = ''; return imSheet(n, file); }      // pas à pas : une planche, à sa place
  if (kind === 'imown') { const all = [...input.files]; input.value = ''; return imOwnAdd(all); }
  if (kind === 'sceneimg') {
    const d = editing(), i = +input.dataset.i; input.value = '';
    if (!TEACHER || !d || !Number.isInteger(i) || i < 0 || i >= (d.scenes || []).length) return;
    let u = ''; try { u = safeUrl(await imageToDataURL(file, undefined, SCENE_SIDE)); } catch { u = ''; }
    if (!u) return toast(t('errEmpty'));
    d.sceneImages = d.scenes.map((_, k) => (k === i ? u : (d.sceneImages || [])[k] || '')); buildScenes(d); d.demo = false; saveDecks(); S.notice = { text: t('saved') }; render(); return;
  }
  if (kind === 'packet') return importPacket({ files: [...input.files], home: true });
  if (kind === 'backup') return restoreBackup(file);
  try {
    if (kind === 'image' || kind === 'image2') S.draft[kind] = await imageToDataURL(file);
    else {
      if (file.size > 600 * 1024) return toast(t('tooBig', 600));
      const u = safeAudio(await blobToDataURL(file)); if (!u) return toast(t('badSound'));      // le contenu doit être un vrai son, pas seulement le nom du fichier
      S.draft.audio = u;
    }
    showDraft();
  } catch { toast(t('errEmpty')); }
}
// Images ajoutées après coup : celle dont le nom de fichier est un mot du paquet va sur sa fiche (elle remplace
// l'ancienne) ; les autres attendent que l'enseignant touche le mot qu'elles illustrent.
async function addLoose(files) {
  const id = S.imgId, d = S.decks.find(x => x.id === id); if (!TEACHER || !d) return;
  let { n, wait, bad } = await placeLoose(d, files);
  await saveDecks();
  // L'enseignant a changé de paquet pendant le traitement : les images en attente ne suivent pas.
  if (S.imgId !== id || !S.decks.includes(d)) return;
  const room = Math.max(0, 200 - S.loose.length);      // compté au dernier moment : deux lots lancés ensemble ne dépassent pas le plafond
  S.loose.push(...wait.slice(0, room)); bad += Math.max(0, wait.length - room);
  S.notice = { text: t('imgAdded', n, S.loose.length) + (bad ? ' ' + t('imgRefused', bad) : ''), bad: !n && !S.loose.length && bad > 0 }; render();
}
// Chaque image est redessinée par l'appli ; celle qui porte le nom d'un mot va sur sa fiche. Rend { n, wait, bad }.
async function placeLoose(d, files) {
  const squash = x => noAcc(norm(x)).replace(/[^a-z0-9]/g, ''), stem = n => n.split('/').pop().toLowerCase().replace(/\.\w+$/, '');
  const images = files.filter(f => (f.type || '').startsWith('image/')), wait = []; let n = 0, bad = Math.max(0, images.length - 200);
  for (const f of images.slice(0, 200)) {
    try {                                    // un fichier illisible ne fait pas perdre les autres
      if (f.size > 12 * 1024 * 1024) { bad++; continue; }
      const url = safeUrl(await imageToDataURL(f)), name = squash(stem(f.name));
      if (!/^data:image\//.test(url)) { bad++; continue; }
      // Un fichier nommé d'après la seconde forme d'un nom (« serveuse.png ») est l'image de cette forme.
      const c = name && d.cards.find(c => [c.key, noArt(c.key)].map(squash).includes(name));      // la fiche qui porte exactement ce mot passe d'abord
      const second = !c && name && d.cards.find(c => { const s = secondOf(c.word, c.pos, d.lang); return s && [s, noArt(norm(s))].map(squash).includes(name); });
      if (c) { c.image = url; n++; } else if (second) { second.image2 = url; n++; } else wait.push(url);
    } catch { bad++; }
  }
  return { n, wait, bad };
}
async function addSheets(files) {
  const d = S.decks.find(x => x.id === S.imgId);
  try {
    S.sheets = sortSheets(files.map(f => ({ name: f.name, blob: f }))); S.perm = 0;
    const n = await cutSheets(d, S.sheets);
    await saveDecks(); S.notice = { text: t('imgCut', n) };
  } catch { S.notice = { bad: true, text: t('errEmpty') }; }
  render();
}
// Met à jour l'aperçu sans redessiner le formulaire, pour ne pas effacer ce qui vient d'être saisi.
function showDraft() {
  const img = app.querySelector('[data-preview=image]'), au = app.querySelector('[data-preview=audio]');
  if (img) { img.hidden = !S.draft.image; img.src = S.draft.image || ''; }
  const img2 = app.querySelector('[data-preview=image2]'); if (img2) { img2.hidden = !S.draft.image2; img2.src = S.draft.image2 || ''; syncSecond(img2.closest('form')); }
  if (au) au.textContent = S.draft.audio ? '🔊 ✓' : '—';
  syncLiteral(img?.closest('form'));
}

function download(name, text, bom = true) {
  try {
    const a = document.createElement('a');
    const type = /\.ics$/i.test(name) ? 'text/calendar;charset=utf-8' : bom ? 'text/csv;charset=utf-8' : 'application/json';
    a.href = URL.createObjectURL(new Blob([(bom ? '\uFEFF' : '') + text], { type }));
    a.download = name; document.body.append(a); a.click(); a.remove();
  } catch { toast(t('downloadFail')); }
}
// ---------- Sauvegarde de la progression ----------
const hasProgress = () => Object.values(S.progress).some(P => Object.keys(P || {}).some(k => !k.startsWith('_')));
const iosSafari = () => /iP(hone|ad|od)/.test(navigator.userAgent) && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches;
function saveBackup() {
  if (S.sandbox) return;      // une sauvegarde contient la vraie progression, jamais des essais
  const d = new Date(), name = `pachynapse-sauvegarde-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
  download(name, makeBackup({ decks: S.decks.map(serialize), progress: Object.fromEntries(Object.entries(S.progress).filter(([k]) => k !== MIX)), settings: { lang: S.lang, minutes: S.minutes, maxNew: S.maxNew, help: S.help, done: S.done } }), false);      // « fini » voyage avec les réglages : le fichier garde sa forme
  S.savedAt = Date.now(); saveSettings(); S.notice = { text: t('bkSaved', name) }; render();
}
// Restauration en deux temps : on lit le fichier, on montre ce qu'il changerait, et l'étudiant confirme.
async function restoreBackup(file) {
  if (S.sandbox) return;
  const b = file.size < 60e6 ? readBackup(await file.text()) : null;
  if (!b) { S.notice = { bad: true, text: t('bkBad') }; return render(); }
  const decks = [], fin = doneList(b.settings?.done);
  for (const raw of b.decks) {
    let d; try { d = deckFromJSON(JSON.stringify(raw), undefined, undefined, true); } catch { continue; }
    d.id = safeKey(raw?.id) || d.id; await hardenImages(d);
    const cur = S.progress[d.id] || cleanProgress(await store.get(pkey(d.id)));
    decks.push({ deck: d, saved: b.progress[d.id], replaced: countReplaced(cur, b.progress[d.id]), added: countAdded(cur, b.progress[d.id]), late: countLate(cur, b.progress[d.id]), fresh: !S.decks.some(x => x.id === d.id), done: fin.includes(d.id) });
  }
  if (!decks.length) { S.notice = { bad: true, text: t('bkBad') }; return render(); }
  const when = new Date(b.date); S.pendingBackup = { decks, date: Number.isNaN(+when) ? '' : when.toLocaleDateString(uiLang()) }; S.notice = null; render();
}
async function applyBackup() {
  const pb = S.pendingBackup; if (!pb || S.sandbox || sbBusy) return; S.pendingBackup = null;
  let cards = 0;
  sbBusy = true;      // une restauration va jusqu'au bout avant tout changement de mode : elle ne concerne que la vraie progression
  try {
    for (const { deck: d, saved, done } of pb.decks) {
      // Un paquet fini dans la sauvegarde arrive fini ; un paquet déjà présent garde l'état de cet appareil.
      if (!S.decks.some(x => x.id === d.id)) { S.decks.push(d); if (done && !S.done.includes(d.id)) S.done = [...S.done, d.id]; }
      S.progress[d.id] = mergeProgress(S.progress[d.id] || cleanProgress(await store.get('progress:' + d.id)), saved);
      cards += Object.keys(S.progress[d.id]).filter(k => !k.startsWith('_')).length;
      await store.set('progress:' + d.id, S.progress[d.id]);
    }
    S.decks = S.decks.filter(d => !(pristineDemo(d) && !Object.keys(S.progress[d.id] || {}).filter(k => !k.startsWith('_')).length && S.decks.length > 1));
    await saveDecks(); await saveSettings();
  } finally { sbBusy = false; } S.notice = { text: t('bkRestored', cards) }; render();
}
function backupView() {
  if (S.sandbox) return `<p class="toolrow sethint">${ICON.save} ${t('sbNoBackup')}</p>`;
  const days = S.savedAt ? Math.floor((Date.now() - S.savedAt) / 86400000) : -1, late = hasProgress() && (days < 0 || days >= 14);
  // Fermé par défaut (décision du 16 décembre 2026) : une sauvegarde en retard, ou Safari sur iPhone (qui peut effacer les données d'un
  // site inutilisé), ne l'ouvrent plus ; une mention « À faire » sur le titre suffit à le signaler.
  const due = late || iosSafari();
  return `<details class="card settings backup" data-k="bk"${S.pendingBackup ? ' open' : ''}><summary>${ICON.save} ${t('bkTitle')}${due ? ` <span class="duetag">${t('bkDue')}</span>` : ''}</summary>
      <p class="sethint">${t('bkIntro')}</p>
      ${iosSafari() ? `<p class="banner warn">${t('bkIos')}</p>` : ''}
      ${late ? `<p class="banner warn">${days < 0 ? t('bkNever') : t('bkLate', days)}</p>` : days >= 0 ? `<p class="sethint">${t('bkWhen', days)}</p>` : ''}
      ${S.pendingBackup ? `<div class="banner warn bkask" role="alert"><p><b>${S.pendingBackup.date ? t('bkAsk', esc(S.pendingBackup.date)) : t('bkAskNoDate')}</b></p><ul>${S.pendingBackup.decks.map(x => `<li><span lang="${esc(x.deck.lang)}">${esc(x.deck.name)}</span> : ${t(x.fresh ? 'bkAskNew' : 'bkAskOld', x.deck.cards.length, x.replaced, x.added)}${x.late ? ` ${t('bkAskLate', x.late)}` : ''}</li>`).join('')}</ul>
        <div class="row"><button class="primary" data-action="backup-yes">${t('bkYes')}</button><button class="secondary" data-action="backup-no">${t('cancel')}</button></div></div>` : ''}
      <div class="stack"><button class="secondary" data-action="backup">${t('bkSave')}</button>
      <label class="secondary filebtn">${t('bkRestore')}<input type="file" class="vh" data-file="backup" accept=".json,application/json"></label></div>
    </details>`;
}

// ---------- Course : la fluidité ----------
// Soixante secondes sur des mots déjà rencontrés : retrouver vite un mot connu. La course ne déplace aucune fiche et ne
// compare l'étudiant qu'à lui-même : la souris court au rythme de son record, l'éléphant avance à chaque bonne réponse.
const RACE_MS = 60000;
let raceTimer = null;
function stopRace() { clearInterval(raceTimer); raceTimer = null; if (S.race && !S.race.over) S.race = null; }
function raceQuestion(r) {
  const pool = r.deck.cards.filter(c => !isNew(S.progress[r.deck.id][c.id]) && c.id !== r.card?.id);
  for (let i = 0; i < 12; i++) {
    const card = pool[Math.floor(Math.random() * pool.length)], a = card && buildActivity(r.deck, card, 2, Math.random, { force: 'qcm-rev' });
    if (a?.options) { r.card = card; r.activity = a; r.flash = null; return; }
  }
  r.over = true;
}
function startRace(id) {
  if (isDone(id)) return;
  const deck = S.decks.find(d => d.id === id), P = S.progress[id]; setHelp(deck);
  const best = P._race?.best || 0;
  S.race = { deck, score: 0, miss: 0, missed: [], goal: Math.max(10, Math.min(30, best + 1)), best, startAt: Date.now(), over: false };
  markOpen(id); raceQuestion(S.race); S.view = 'race'; S.session = null; S.notice = null; window.scrollTo?.(0, 0); render();
  clearInterval(raceTimer);
  raceTimer = setInterval(() => {
    const r = S.race; if (!r || r.over || S.view !== 'race') return clearInterval(raceTimer);
    const left = Math.max(0, 1 - (Date.now() - r.startAt) / RACE_MS), bar = app.querySelector('.racetime span'), hare = app.querySelector('.hare');
    if (bar) bar.style.width = (100 * left).toFixed(1) + '%';
    if (hare) hare.style.left = (12 + 76 * (1 - left)).toFixed(1) + '%';
    if (!left) endRace(false);
  }, 200);
}
// L'éléphant avance d'un pas par bonne réponse, et il gagne en atteignant l'objectif annoncé : la règle affichée (« Objectif : N bonnes
// réponses ») et le compteur disent la même chose (corrigé le 16 décembre 2026 : une erreur retirait un demi-pas, invisible à l'écran).
// Une erreur coûte déjà le temps de lire la bonne réponse : cela suffit à décourager les réponses au hasard.
const raceGain = r => r.score;
function endRace(won) {
  const r = S.race; if (!r || r.over) return;
  clearInterval(raceTimer); r.over = true; r.won = won;
  const P = S.progress[r.deck.id], old = P._race || {};
  r.record = r.score > (old.best || 0);
  P._race = { best: Math.max(old.best || 0, r.score), runs: (old.runs || 0) + 1 }; saveProgress(r.deck.id);
  sfx(won ? 'trumpet' : 'birds'); render();
}
function racePick(i) {
  const r = S.race; if (!r || r.over || r.flash) return;
  const picked = r.activity.options[i]; if (picked === undefined) return;
  if (picked === r.activity.answer) {
    r.score++; sfx('pop');
    if (raceGain(r) >= r.goal) return endRace(true);
    raceQuestion(r); render();
  } else {                                  // une erreur coûte le temps de lire la bonne réponse
    r.miss++; if (!r.missed.includes(r.card.id)) r.missed.push(r.card.id);
    r.flash = picked; sfx('steps'); render();
    setTimeout(() => { if (S.race === r && !r.over) { raceQuestion(r); render(); } }, 900);
  }
}
function raceView() {
  const r = S.race, lang = r.deck.lang, pos = Math.min(88, 5 + 83 * raceGain(r) / r.goal), left = Math.max(0, 1 - (Date.now() - r.startAt) / RACE_MS);
  if (r.over) {
    return `<div class="card done">${mascot(104, r.won ? 'joy' : 'idle', 4)}
      <h2>${t(r.won ? 'raceWon' : 'raceLost')}</h2>
      ${r.won ? '' : `<p>${tn('raceShort', Math.max(1, r.goal - r.score))}</p>`}
      <p class="big">${t('raceScore', r.score)}</p>
      <p>${r.record ? t('raceRecord') : t('raceBestLine', Math.max(r.best, r.score))}</p>
      ${r.missed.length ? `<p><span class="label">${t('doneAgain')}</span><br>${r.missed.map(id => `<span class="chip" lang="${lang}">${esc(r.deck.byId[id].word)}</span>`).join(' ')}</p>` : ''}
      ${r.miss ? '' : `<p class="win">${t('raceClean')}</p>`}
      <p class="quip">${t('raceNote')}</p>
      <div class="row"><button class="secondary" data-action="race" data-id="${r.deck.id}">${t('raceAgain')}</button><button class="primary" data-action="home" autofocus>${t('home')}</button></div></div>`;
  }
  const a = r.activity, card = r.card;
  return `<div class="bar"><button class="icon" data-action="home" aria-label="${t('quit')}" title="${t('quit')}">✕</button>
      <div class="racetime" role="timer" aria-label="${t('raceTime')}"><span style="width:${(100 * left).toFixed(1)}%"></span></div><span class="racescore" aria-label="${t('raceScore', r.score)}">${r.score}</span></div>
    <div class="track" aria-hidden="true"><span class="finish">${GRASS}</span><span class="hare" style="left:${(12 + 76 * (1 - left)).toFixed(1)}%">${mouse(34)}</span><span class="runner" style="left:${pos.toFixed(1)}%">${mascot(40, 'joy', 3)}</span></div>
    <div class="card study racecard" style="--th:${hue(card.theme)}"><p class="question">${t('raceQ')} <span class="meta">${t('raceGoal', r.goal)}</span></p>
      ${card.image && !literal(card) ? `<img class="illus small" src="${esc(card.image)}" alt="">` : ''}<p class="def big" lang="${card.definition ? lang : ''}">${esc(gloss(card, r.deck.help) || meaning(card, r.deck.help))}</p>
      <div class="options">${a.options.map((o, i) => {
        const cls = r.flash ? (o === a.answer ? 'right' : o === r.flash ? 'wrong' : '') : '';
        return `<button class="option ${cls}" data-action="race-pick" data-i="${i}" ${r.flash ? 'disabled' : ''} lang="${lang}"><kbd>${i + 1}</kbd> ${esc(o)}</button>`;
      }).join('')}</div></div>`;
}

// ---------- Session ----------

function startSession(id, force = false, mode = '', asked = false) {
  if (isDone(id)) return;      // un paquet fini ne propose plus de séance, par aucun chemin (bouton resté à l'écran, question des langues, plan)
  const deck = S.decks.find(d => d.id === id);
  if (wantsDelay(deck) && !force) return openDelay(id);
  setHelp(deck);
  if (!asked && askLangs(deck, { go: 'start', force, mode })) return;      // jamais deux fois dans le même geste (asked) : la question ne peut pas tourner en rond
  let plan = null;
  if (planned(deck)) {
    // Plan personnel : pas de séance sans pas choisi ; la séance contient le programme du jour, ou ce qu'il en reste.
    const P = S.progress[id]; if (!P._plan) return openPlace(id, asked);
    const now = Date.now(), T = ensureDay(deck), weak = weakIds(deck, P, now), small = P._plan.small === true;
    if (T.complete) {      // journée faite : seule la seconde séance (mots ratés ou aidés du jour) peut encore s'ouvrir
      if (mode !== 'second' || !weak.length) return render();
      plan = { fresh: 0, dueBy: -1, again: weak };
    } else {
      P._plan.ack = missedNow(P._plan, T.d);      // commencer sans choisir, après un jour manqué : la fin du plan ne bouge pas
      // Reprise générale : ses fiches s'ajoutent aux révisions. Séances courtes : cinq mots nouveaux et dix révisions au
      // plus, et les mots ratés ou aidés de la séance précédente reviennent en tête de la suivante.
      plan = { fresh: T.freshLeft, dueBy: dayEnd(now), also: T.recap ? staleIds(deck, P, now) : [], again: small ? weak : [], chunk: small ? SMALL : null };
    }
  }
  markOpen(id); S.stageBefore = summary(deck, S.progress[id]).stage;
  // Mode essai : ni frein sur les nouveaux mots, ni fin de session à l'heure (l'enseignant examine chaque écran à son rythme).
  S.session = new Session(deck, S.progress[id], { minutes: S.sandbox ? 600 : S.minutes, maxNew: newFor(id), force: force || S.sandbox, audio: canListen(deck), plan, scenes: true });
  S.view = 'session'; S.notice = null; S.stepAt = 0;
  advance();
  store.keep();                            // demande au navigateur de ne pas effacer la progression s'il manque de place
  if (S.session?.held) toast(t('heldNew'));
}

function startChallenge(id, stage) {
  if (isDone(id)) return;
  const deck = S.decks.find(d => d.id === id), P = S.progress[id];
  setHelp(deck);
  const [a, b] = stageOf(deck, P).bounds[stage - 1];
  S.session = new Challenge(deck, P, deck.cards.slice(a, b));
  S.chStage = stage; S.view = 'session'; S.notice = null; S.stepAt = 0;
  advance();
}

// ---------- Le défi du crocodile (décision du 16 décembre 2026) ----------
// À la fin de chaque étape de dix mots, après une nuit de repos : l'étudiant choisit de jouer seul ou à deux.
// Seul, il choisit un des trois jeux qui font écrire les mots de tête et se corrigent tout seuls ; tous ont la même valeur
// (l'appli choisit le type d'effort, l'étudiant choisit le jeu). À deux, les jeux du pluvier font parler ; le camarade juge.
// Victoire : une paire de défenses. Seul, au plus une erreur au premier essai sur les mots de l'étape ; à deux, 80 % des
// mots trouvés. Le défi ne touche jamais au calendrier des révisions : c'est un jeu, pas une séance.
// Le pluvier, « l'oiseau du crocodile » : l'entraide. Gris-beige, calotte et bandeau noirs : rien à voir avec le petit
// oiseau blanc du vieil éléphant.
const PLOVER = '<ellipse cx="60" cy="92" rx="26" ry="3.5" fill="#000" opacity=".08"/><path d="M50 70l-3 20M64 70l2 20" stroke="#8f9bb0" stroke-width="3" stroke-linecap="round"/><path d="M22 52C30 44 44 42 56 44L92 40C86 48 76 52 70 54C66 70 44 74 30 66C24 62 20 58 22 52Z" fill="#b7b2a6"/><path d="M34 62C44 70 62 70 70 56C60 60 46 62 34 62Z" fill="#f2d6b3"/><path d="M40 50C52 46 66 46 80 44" stroke="#2b2a33" stroke-width="3.5" stroke-linecap="round" fill="none"/><circle cx="76" cy="38" r="13" fill="#f6f1ea"/><path d="M63 36C64 26 86 22 89 34C82 31 72 31 63 36Z" fill="#2b2a33"/><path d="M64 40H90" stroke="#2b2a33" stroke-width="3.2" stroke-linecap="round"/><path d="M88 40l11 2-11 3Z" fill="#2b2a33"/><circle cx="80" cy="37" r="2.6" fill="#2b2a33"/><circle cx="80.9" cy="36.2" r=".9" fill="#fff"/><circle cx="83" cy="45" r="2.6" fill="#f0a08c" opacity=".45"/>';
const plover = (size = 48) => `<svg class="plover" width="${Math.round(size * 1.16)}" height="${size}" viewBox="10 10 100 86" aria-hidden="true">${PLOVER}</svg>`;
// Pachy porte ses défenses : le dessin de l'éléphanteau, avec deux petites défenses ivoire.
const TUSK_ON = '<path d="M95 54q4 6 10 0.5" fill="none" stroke="#b9a891" stroke-width="5.6" stroke-linecap="round"/><path d="M95 54q4 6 10 0.5" fill="none" stroke="#fffaf0" stroke-width="3.6" stroke-linecap="round"/>';
const pachyTusks = (size = 104, cls = 'joy') => mascot(size, cls, 2).replace('<circle cx="96" cy="48"', TUSK_ON + '<circle cx="96" cy="48"');
const defiCards = (deck, P, stage) => { const [a, b] = stageOf(deck, P).bounds[stage - 1]; return deck.cards.slice(a, b); };
const canSay = deck => !S.quiet && 'speechSynthesis' in window && !(voices.length && !voiceFor(deck.lang));
// Ce que chaque jeu peut faire avec les mots de l'étape. Un jeu impossible n'est pas proposé (raison dite à côté).
// Mots déjà vus hors de l'étape. Sur la page « Tester les défis », l'enseignant n'a pas de progression : tout compte comme vu.
const knownFor = (D, ids) => D.deck.cards.filter(c => !ids.includes(c.id) && (D.lab || !isNew(D.P[c.id]))).map(c => c.id);
function soloOffers(D) {
  return {
    cross: !!G.crossword(D.cards, Math.random),
    pass: passFor(D).rounds.length > 0,
    phrase: phraseItems(D).length >= Math.min(3, D.cards.length),
    stolen: D.cards.length > 0,      // toujours possible : le sens, puis le mot à écrire
  };
}
// Trois jeux à chaque étape, quel que soit le paquet (24 décembre 2026) : « Les mots volés » prend la place du jeu qui manque (par
// exemple les mots croisés, impossibles avec une liste d'expressions).
const SOLO = [['cross', 'gCross', 'gCrossSub'], ['pass', 'gPass', 'gPassSub'], ['phrase', 'gPhrase', 'gPhraseSub'], ['stolen', 'gStolen', 'gStolenSub']];
const soloGames = D => { const o = soloOffers(D); return SOLO.filter(([k]) => o[k]).slice(0, 3).map(g => (g[0] === 'pass' && passFor(D).rounds[0].sentences ? ['pass', 'gPass', 'gPassSubS'] : g)); };
function passFor(D) {
  const ids = D.cards.map(c => c.id), known = knownFor(D, ids), sc = G.passRounds(D.deck, ids, known, Math.random);
  return sc.rounds.length ? sc : G.sentenceRounds(D.deck, ids, known, Math.random, 3, c => kindOf(c, D.deck.lang));
}
const phraseItems = D => D.cards.map(c => G.phraseItem(c, lvl(D))).filter(Boolean);
const lvl = D => D.level || D.deck.level;      // niveau du paquet, ou celui choisi pour l'essai (page « Tester les défis »)
function startDefi(id, stage, preview = false, lab = null) {
  if (!preview && isDone(id)) return;
  if (preview && !TEACHER) return;
  const deck = lab?.deck || S.decks.find(d => d.id === id); if (!deck) return;
  setHelp(deck);
  const P = preview ? structuredClone(S.progress[id] || {}) : S.progress[id];
  const cards = lab?.cards || (preview ? deck.cards.slice(0, 10) : defiCards(deck, P, stage));
  S.defi = { id, stage, preview, deck, P, cards, phase: 'mode', errors: new Set(), resolved: new Set(), missed: [], found: 0, total: 0, timer: true, ...(lab ? { lab: true, level: lab.level } : {}) };
  if (!preview) markOpen(id);
  S.session = null; S.view = 'defi'; S.notice = null; window.scrollTo?.(0, 0);
  // Sur la page « Tester les défis », « Qui est-ce ? » et « Les mots glissés » se lancent comme chez les étudiants : chacun son
  // téléphone, avec un code (un second onglet sert de second téléphone).
  if (lab?.game && ['who', 'slip'].includes(lab.game)) { const D = S.defi, seed = Math.floor(Math.random() * 10); D.phase = 'tw-code'; D.twPlan = { game: lab.game, seed, stage: 0 }; D.twCode = G.makeCode(0, lab.game, seed, G.deckCheck(deck)); render(); }
  else if (lab?.game) defiPlay(lab.game); else render();
}
// « Rejoindre un camarade » (décision du 16 décembre 2026) : l'étudiant qui n'a pas de défi ouvert (moins de dix mots ce
// jour-là, ou défi déjà gagné) tape le code de son camarade et joue avec les mots de l'étape de celui-ci. Il ne crée jamais la
// partie et ne gagne pas de défenses : rien n'est enregistré sur son téléphone, et son calendrier n'est pas touché.
function startJoin(id) {
  const deck = S.decks.find(d => d.id === id); if (!deck) return;
  setHelp(deck);
  S.defi = { id, stage: null, join: true, preview: false, deck, P: S.progress[id] || {}, cards: [], phase: 'tw-join', errors: new Set(), resolved: new Set(), missed: [], found: 0, total: 0, timer: true, twErr: '' };
  S.session = null; S.view = 'defi'; S.notice = null; window.scrollTo?.(0, 0); render();
}
// Une question écrite, jugée comme dans les séances (article, accent, second essai) : réutilisée par tous les jeux.
const writeAct = (D, card) => buildActivity(D.deck, card, 5, Math.random, { force: 'type' }) || { type: 'type', accepted: [card.bare] };
// Résultat d'une réponse écrite : 'ok', 'retry' (second essai permis) ou 'no'. Une erreur d'accent ou d'article corrigée au
// second essai ne compte pas comme erreur (règle des séances) ; tout autre second essai, si.
function judgeWrite(D, card, value, second) {
  const a = D.acts[card.id] ??= writeAct(D, card), r = judge(value, a, D.deck, second);
  if (r.empty) return { empty: true };
  if (r.ok) return { ok: true, slip: !!D.slip?.[card.id] };
  if (!second && (r.near || r.retry || r.accent || r.article)) { (D.slip ??= {})[card.id] = true; return { retry: true, near: true }; }
  return second ? { no: true } : { retry: true };
}
// Mots croisés (décision du 16 décembre 2026) : on ne demande jamais l'article. La grille ne prend que des mots seuls, sans
// espace, trait d'union ni ponctuation (crossKey). Le mot est juste écrit sans article ; un article tapé quand même est
// accepté. L'accent compte : oublié au premier essai, il donne un second essai qui ne compte pas comme erreur.
function judgeCross(D, card, value, second) {
  const clean = v => noArt(norm(String(v || '').replace(/[’ʼ`]/g, "'"))).trim().toLowerCase();
  const want = clean(noArtWord(card.bare || card.word)), got = clean(noArtWord(value));
  if (!got) return { empty: true };
  if (got === want) return { ok: true, slip: !!D.slip?.[card.id] };
  if (!second && noAcc(got) === noAcc(want)) { (D.slip ??= {})[card.id] = true; return { retry: true, near: true }; }
  return second ? { no: true } : { retry: true };
}
// Mots restants du défi : même règle que les mots croisés (décision du 16 décembre 2026), l'article n'est jamais demandé.
// Le mot sans article (ou avec, s'il est tapé quand même) est juste ; un accent oublié donne un second essai. Pour le reste
// (expressions, verbes à pronom, formes acceptées), on garde le jugement des séances.
function judgeLeft(D, card, value, second) {
  const clean = v => noArt(norm(String(v || '').replace(/[’ʼ`]/g, "'"))).trim().toLowerCase().replace(/\s+/g, ' ');
  const a = D.acts[card.id] ??= writeAct(D, card), forms = [...(a.accepted || []), ...(a.lemmas || []), card.bare, card.word].filter(Boolean).flatMap(f => String(f).split(/\s\/\s/));
  const got = clean(noArtWord(value)); if (!got) return { empty: true };
  const wants = forms.map(f => clean(noArtWord(f)));
  const parts = String(value).split(/\s*\/\s*/).map(v => clean(noArtWord(v))).filter(Boolean);      // « serveur / serveuse » : chaque forme
  if (wants.includes(got) || (parts.length > 1 && parts.every(x => wants.includes(x)))) return { ok: true, slip: !!D.slip?.[card.id] };
  if (!second && wants.some(w => noAcc(w) === noAcc(got))) { (D.slip ??= {})[card.id] = true; return { retry: true, near: true, accent: true }; }
  return judgeWrite(D, card, value, second);
}
const defiError = (D, id) => { D.errors.add(id); D.resolved.add(id); if (!D.missed.includes(id)) D.missed.push(id); };
// Choix du jeu, mise en place de son état.
function defiPlay(game) {
  const D = S.defi; if (!D) return;
  D.game = game; D.phase = 'play'; D.acts = {}; D.slip = {}; D.left = [];
  const ids = D.cards.map(c => c.id), known = knownFor(D, ids);
  if (game === 'cross') { const set = G.crosswords(D.cards, Math.random); Object.assign(D, { grids: set.grids, gi: 0, left: set.left, done: {}, tries: {}, cur: set.grids[0]?.entries[0]?.id }); D.total = ids.length; }
  else if (game === 'stolen') { D.left = shuffleIds(ids); D.total = ids.length; clearInterval(duoClock); defiLeft(); return; }
  else if (game === 'pass') { const pr = passFor(D); Object.assign(D, { rounds: pr.rounds, ri: 0, picked: [], shown: false, left: pr.left }); D.total = ids.length; }
  else if (game === 'phrase') { const items = phraseItems(D), got = new Set(items.map(x => x.id)); Object.assign(D, { items, pi: 0, tries: 0, diff: null, pairs: [], draft: '', hints: [], mute: !canSay(D.deck), left: ids.filter(id => !got.has(id)) }); D.total = ids.length; }
  else if (game === 'taboo' || game === 'mime') { const list = game === 'mime' ? G.mimable(D.cards) : D.cards; Object.assign(D, { list: shuffleIds(list.map(c => c.id)), li: 0, manche: 1, until: 0, swap: false, step: 'rules' }); D.total = D.list.length; }
  else if (game === 'who') { const w = G.whoRounds(ids, known, Math.random, 4); Object.assign(D, { grid: w.grid, secrets: w.secrets, wi: 0, down: [], step: 'how' }); D.total = w.secrets.length; }
  else if (game === 'slip') { const sets = G.slipSets(ids, lvl(D), Math.random); Object.assign(D, { sets, step: 'rules', glisse: [] }); D.total = sets[0].length + sets[1].length; }
  D.li2 = 0; D.wstep = null; D.fb = null;
  tickDuo(); render();
}
const shuffleIds = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);
// Chrono des jeux à deux : une manche de 60 secondes, puis on change de rôle. Le chiffre se met à jour sans redessiner l'écran.
let duoClock = null;
function tickDuo() {
  clearInterval(duoClock); duoClock = null;
  const D = S.defi; if (!D || !D.until || !['taboo', 'mime'].includes(D.game)) return;
  duoClock = setInterval(() => {
    const E = S.defi; if (!E || S.view !== 'defi' || !E.until) { clearInterval(duoClock); duoClock = null; return; }
    const left = Math.max(0, Math.ceil((E.until - Date.now()) / 1000)), el = app.querySelector('[data-clock]');
    if (el) el.textContent = t('duTimer', left);
    if (!left) { clearInterval(duoClock); duoClock = null; E.swap = true; render(); }
  }, 500);
}
// ---------- Chacun son téléphone (décision du 16 décembre 2026) ----------
// Camarade 1 lance la partie et lit un code ; camarade 2 le tape. Chacun joue sur son téléphone et gagne ses défenses sur
// son téléphone. Les mots viennent de l'étape de celui qui lance (00 : essai de l'enseignant, les dix premiers mots).
const twStage = D => (D.preview || D.lab ? 0 : D.stage);
function twWords(deck, game, stage) {
  if (!stage) return game === 'mime' ? labPick(deck, 'mime') : deck.cards.slice(0, 10);
  const b = stageOf(deck, {}).bounds[stage - 1]; return b ? deck.cards.slice(b[0], b[1]) : null;
}
function twExtra(deck, words) {
  const ids = new Set(words.map(c => c.id)), i = deck.cards.findIndex(c => ids.has(c.id));
  return [...deck.cards.slice(0, Math.max(0, i)).reverse(), ...deck.cards.slice(i)].filter(c => !ids.has(c.id)).map(c => c.id);
}
function twGames(D, words) {
  const all = D.lab ? ['taboo', 'mime', 'who', 'slip'] : G.duoGames(lvl(D), words);
  return all.filter(k => k !== 'mime' || G.mimable(words).length >= 4);
}
function twStart(D, deck, game, stage, seed, role) {
  const words = twWords(deck, game, stage); if (!words) return false;
  if (deck !== D.deck) { setHelp(deck); D.deck = deck; }
  D.cards = words; D.game = game; D.phase = 'play'; D.found = 0; D.li2 = 0; D.wstep = null; D.fb = null; D.peek = false;
  const ids = words.map(c => c.id), plan = G.duoPlan(game, ids, twExtra(deck, words), lvl(D), seed, stage);
  D.two = { role, code: G.makeCode(stage, game, seed, G.deckCheck(deck)) };
  if (game === 'who') Object.assign(D, { grid: plan.grid, secrets: plan.secrets[role], theirs: plan.secrets[1 - role], wi: 0, down: [], step: 'rules', total: plan.secrets[1 - role].length });
  else if (game === 'slip') Object.assign(D, { sets: [plan.sets[role], plan.sets[1 - role]], step: 'rules', glisse: [], total: plan.sets[0].length + plan.sets[1].length });
  else Object.assign(D, { list: plan.lists[role], their: plan.lists[1 - role].length, li: 0, manche: 1, turn: role ? 'you' : 'me', mineDone: false, pdone: false, swap: false, step: 'rules',
    until: 0, total: plan.lists[0].length + plan.lists[1].length });
  if (['taboo', 'mime'].includes(game) && !D.list.length) D.mineDone = true;
  tickDuo(); render(); return true;
}
// Tour suivant de « Fais deviner » et « Mime » à deux téléphones.
function twNext(D) {
  D.swap = false;
  if (D.mineDone && D.pdone) { D.step = 'count'; D.until = 0; }
  else if (D.turn === 'me') D.turn = D.pdone ? 'me' : 'you';
  else D.turn = D.mineDone ? 'you' : 'me';
  if (D.step !== 'count' && D.turn === 'me') { D.manche++; D.until = D.timer ? Date.now() + 60000 : 0; } else D.until = 0;
  tickDuo(); render();
}
function twJoin(D, text) {
  const c = G.readCode(text); D.twErr = '';
  if (!c) { D.twErr = 'twBad'; render(); return; }
  if (D.twGame && c.game !== D.twGame) { D.twErr = 'twWrongGame'; D.twErrGame = c.game; render(); return; }
  let deck = D.deck;
  if (G.deckCheck(deck) !== c.check) { const demo = D.lab || D.preview ? demoForLab() : null; if (demo && !c.stage && G.deckCheck(demo) === c.check) deck = demo; else { D.twErr = 'twOther'; render(); return; } }
  const words = twWords(deck, c.game, c.stage);
  if (!words || (c.game === 'mime' && G.mimable(words).length < 4) || words.length < 4) { D.twErr = 'twOther'; render(); return; }
  twStart(D, deck, c.game, c.stage, c.seed, 1);
}
// Fin du défi : défenses gagnées ou non. Rien n'est enregistré dans l'aperçu de l'enseignant.
function defiEnd() {
  const D = S.defi; if (!D) return;
  clearInterval(duoClock); duoClock = null;
  const duo = ['taboo', 'mime', 'who', 'slip'].includes(D.game);
  D.won = duo ? (D.game === 'who' ? D.found >= D.total - 1 && D.total > 0 : G.duoWon(D.found, D.total)) : G.soloWon(D.errors.size);
  if (D.won && !D.preview && !D.join && !D.extra) { (S.progress[D.id]._stages ??= {})[D.stage] = Date.now(); saveProgress(D.id); }
  D.phase = 'done'; sfx(D.won ? 'trumpet' : 'birds'); window.scrollTo?.(0, 0); render();
}
// Passe aux mots restants (écrits un par un), ou termine.
function defiLeft() { const D = S.defi; if (D.left.length) { D.wstep = { k: 0, second: false, fb: null }; D.phase = 'write'; render(); } else defiEnd(); }

// La liane (décision du 16 décembre 2026) : pendant les trois jeux faits seul, Pachy et le crocodile se font face de part et
// d'autre de l'eau et tirent une liane souple, du bas de la trompe de Pachy à la gueule du crocodile. Chaque mot réussi du
// premier coup la tire vers Pachy, chaque erreur vers le crocodile. Pas de liane à deux : on y joue ensemble, avec le pluvier.
const LIANE = { a: [102, 106], c1: [132, 134], c2: [198, 134], b: [229, 103] };
const bez = (t, k) => (1 - t) ** 3 * LIANE.a[k] + 3 * (1 - t) ** 2 * t * LIANE.c1[k] + 3 * (1 - t) * t * t * LIANE.c2[k] + t ** 3 * LIANE.b[k];
const crocInner = () => croc(70).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
function lianeBar(D) {
  const ok = D.resolved.size - D.errors.size, no = D.errors.size, n = Math.max(1, D.total);
  const tt = Math.max(0.12, Math.min(0.88, 0.5 - 0.38 * (ok - no) / n)), sag = -Math.min(10, Math.abs(ok - no) * 2);
  const d = `M${LIANE.a.join(' ')}C${LIANE.c1[0]} ${LIANE.c1[1] + sag} ${LIANE.c2[0]} ${LIANE.c2[1] + sag} ${LIANE.b.join(' ')}`;
  const pachy = mascot(120, 'idle', 2).replace(/^<svg class="mascot ([^"]*)" width="\d+" height="\d+"/, '<svg class="mascot $1" x="4" y="30" width="120" height="100"');
  const leaves = [[0.22, -20], [0.7, 15], [0.86, -30]].map(([u, r]) => `<path d="M${bez(u, 0).toFixed(1)} ${bez(u, 1).toFixed(1)}q4 -6 9 -3q-4 5 -9 3Z" fill="#8cc497" transform="rotate(${r} ${bez(u, 0).toFixed(1)} ${bez(u, 1).toFixed(1)})"/>`).join('');
  const lead = ok > no ? 'lnPachy' : ok < no ? 'lnCroc' : 'lnEven';
  return `<div class="liane" role="img" aria-label="${esc(t('lnAria', ok, no))}"><svg viewBox="0 0 340 150" aria-hidden="true">
    <rect width="340" height="150" rx="16" class="lsky"/><path d="M0 112H130Q170 100 210 112H340V150H0Z" class="lgrass"/><path d="M130 112Q170 100 210 112L222 150H118Z" fill="#bfe0e6"/>
    <path d="M138 128q10-4 20 0M176 138q10-4 20 0" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".8"/>
    <line x1="170" y1="24" x2="170" y2="112" stroke="#6c63b5" stroke-width="2" stroke-dasharray="4 5" opacity=".45"/>
    ${pachy}<g transform="translate(334 62) scale(-0.933 0.933)">${crocInner()}</g>
    <path d="${d}" fill="none" stroke="#8a6a4f" stroke-width="4.2" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#b08d6a" stroke-width="1.6" stroke-dasharray="2 7" stroke-linecap="round"/>${leaves}
    <g class="knot" transform="translate(${bez(tt, 0).toFixed(1)} ${bez(tt, 1).toFixed(1)})"><circle r="6.5" fill="#ff7a59"/><circle r="2.4" fill="#fff3e2"/></g>
    <text x="170" y="17" text-anchor="middle" class="ltxt">${esc(t(lead, ok, no))}</text></svg></div>`;
}
// Un mot dont le sort est joué (réussi ou non) : la liane bouge.
const settle = (D, id) => D.resolved.add(id);

// ---------- Écrans ----------
const GAME_NAME = { stolen: 'gStolen', cross: 'gCross', pass: 'gPass', phrase: 'gPhrase', taboo: 'duTaboo', mime: 'duMime', who: 'duWho', slip: 'duSlip' };
const dfName = D => { const g = D.phase === 'play' || D.phase === 'write' ? D.game : ['duo-game', 'tw-code', 'tw-join'].includes(D.phase) ? D.twGame || D.twPlan?.game : null; return g && GAME_NAME[g] ? `<span class="chip gname">${t(GAME_NAME[g])}</span>` : ''; };
const dfBar = D => `<div class="bar"><button class="icon" data-action="defi-quit" aria-label="${t('dfQuit')}" title="${t('dfQuit')}">✕</button><p class="where"><span class="chip box">${D.join ? t('joinBar') : t('challengeN', D.stage)}</span>${dfName(D)}</p></div>`;
// La progression du pluvier dans les jeux à deux (décision du 16 décembre 2026) : un galet par mot (ou par manche), le
// pluvier saute de galet en galet ; son nid (galets et œufs, comme les vrais pluviers) marque ce qu'il faut atteindre pour gagner.
function ploverBar(D) {
  let n, done, need;
  if (D.game === 'who') { n = (D.two ? D.theirs : D.secrets).length; done = D.found; need = Math.max(1, n - 1); }
  else if (D.game === 'slip') { n = D.total; done = D.step === 'reveal' ? D.glisse.length : 0; need = Math.ceil(n * 0.8); }
  else { n = D.two ? D.list.length : D.total; done = D.found; need = D.two ? n : Math.ceil(n * 0.8); }
  if (!n) return '';
  const W = 320, gap = (W - 40) / Math.max(1, n - 1), x = i => 20 + i * gap, at = Math.min(done, n) - 1;
  const stones = Array.from({ length: n }, (_, i) => `<ellipse cx="${x(i).toFixed(1)}" cy="58" rx="${Math.min(11, gap / 2.4).toFixed(1)}" ry="5" class="${i < done ? 'pst on' : 'pst'}"/>`).join('');
  const flag = !D.two || D.game !== 'taboo' && D.game !== 'mime' ? `<g transform="translate(${x(need - 1).toFixed(1)} 50)" class="pnest"><ellipse cx="0" cy="1" rx="13" ry="5" fill="#a98b6a"/><path d="M-13 0q13 9 26 0" stroke="#8a6d4f" stroke-width="1.6" fill="none"/><ellipse cx="-4" cy="-2" rx="3.6" ry="4.4" fill="#efe6d3"/><ellipse cx="4" cy="-2.4" rx="3.6" ry="4.4" fill="#e9dfca"/><circle cx="-5" cy="-3" r=".8" fill="#6b5a45"/><circle cx="3" cy="-1.5" r=".8" fill="#6b5a45"/><circle cx="5" cy="-4" r=".6" fill="#6b5a45"/></g>` : '';
  const px = at < 0 ? 4 : x(at) - 17;
  return `<div class="pbar" role="img" aria-label="${esc(t('pbAria', done, n))}"><svg viewBox="0 0 ${W} 72" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><rect width="${W}" height="72" rx="14" class="psky"/><path d="M0 60Q${W / 2} 52 ${W} 60V72H0Z" class="pwater"/>
    ${stones}${flag}<svg x="${px.toFixed(1)}" y="28" width="34" height="30" viewBox="10 10 100 86" class="pbird">${PLOVER}</svg></svg><p class="ptxt">${t('pbText', done, n)}</p></div>`;
}

const crocSays = (text, size = 70) => `<div class="dfhead">${croc(size * 0.58)}<p class="bub">${text}</p></div>`;
const tilesHtml = (cells, cls = 'tiles') => `<div class="${cls}" aria-hidden="true">${cells.map(x => `<span class="t ${x.st}">${esc(x.ch)}</span>`).join('')}</div>`;
const legendLetters = () => `<p class="legend"><span class="t g s">A</span> ${t('crIn')} <span class="t y s">A</span> ${t('crElse')} <span class="t x s">A</span> ${t('crOut')}</p>`;
// Après deux essais : le mot, toujours avec un exemple (jamais un mot seul dans un retour).
const showWord = (D, card) => `<div class="feedback no"><p><b>${t('crWas')}</b> <span class="word" lang="${D.deck.lang}">${esc(card.word)}</span></p>${card.examples[0] ? `<p class="ex" lang="${D.deck.lang}">${esc(card.examples[0])}</p>` : ''}</div>`;
const DUO_NAMES = { taboo: ['duTaboo', 'duTabooSub'], mime: ['duMime', 'duMimeSub'], who: ['duWho', 'duWhoSub'], slip: ['duSlip', 'duSlipSubA'] };
function defiView() {
  const D = S.defi; if (!D) return home();
  const L = D.deck.lang;
  if (D.phase === 'mode') return `${dfBar(D)}<section class="card defi">${crocSays(t('dfCroc'))}
    <button class="choice" data-action="defi-mode" data-v="solo"><b>${t('dfSolo')}</b><span>${t('dfSoloSub')}</span></button>
    <button class="choice" data-action="defi-mode" data-v="duo"><span class="hd">${plover(34)}<b>${t('dfDuo')}</b></span><span>${t('dfDuoSub')}</span></button>
    <p class="hintline">${t('dfWords', D.cards.length)}</p></section>`;
  if (D.phase === 'pick') {
    const games = soloGames(D);
    return `${dfBar(D)}<section class="card defi"><h2>${t('dfSolo')}</h2><p>${t('dfPick')}</p>
      ${games.map(([k, n, s]) => `<button class="choice" data-action="defi-game" data-v="${k}"><b>${t(n)}</b><span>${t(s)}</span></button>`).join('')}
      <p class="hintline">${t('dfSame')}</p><button class="link" data-action="defi-back">← ${t('dfBack')}</button></section>`;
  }
  if (D.phase === 'duo') {
    const adv = G.advanced(lvl(D)), games = twGames(D, D.cards);
    return `${dfBar(D)}<section class="card defi"><div class="dfhead">${plover(48)}<p class="bub">${t('duBub')}</p></div><p>${t('duPickGame')}</p>
      ${games.map(k => `<button class="choice" data-action="tw-pickgame" data-v="${k}"><b>${t(DUO_NAMES[k][0])}</b><span>${t(k === 'slip' && adv ? 'duSlipSubB' : DUO_NAMES[k][1])}</span></button>`).join('')}
      <p class="hintline">${t('dfHonor')}</p><button class="link" data-action="defi-back">← ${t('dfBack')}</button></section>`;
  }
  if (D.phase === 'duo-game') {
    const g = D.twGame, one = ['taboo', 'mime'].includes(g), adv = G.advanced(lvl(D));
    return `${dfBar(D)}<section class="card defi"><div class="dfhead">${plover(48)}<p class="bub"><b>${t(DUO_NAMES[g][0])}</b><br>${t(g === 'slip' && adv ? 'duSlipSubB' : DUO_NAMES[g][1])}</p></div>
      <h2>${t('twTitle')}</h2><p class="hintline">${t('twLead')}</p>
      <button class="choice" data-action="tw-launch"><b>${t('twLaunch')}</b><span>${t('twLaunchSub')}</span></button>
      <button class="choice" data-action="tw-join"><b>${t('twJoin')}</b><span>${t('twJoinSub')}</span></button>
      ${one ? `<h2>${t('oneTitle')}</h2><p class="hintline">${t('oneLead')}</p><button class="choice" data-action="defi-game" data-v="${g}"><b>${t('onePlay')}</b><span>${t(g === 'taboo' ? 'oneTabooSub' : 'oneMimeSub')}</span></button>` : ''}
      ${one ? `<label class="switch"><input type="checkbox" data-action="defi-timer" ${D.timer ? 'checked' : ''}> ${t('duTimerOn')}</label>` : ''}
      <button class="link" data-action="defi-mode" data-v="duo">← ${t('duOther')}</button></section>`;
  }
  if (D.phase === 'tw-code') return `${dfBar(D)}<section class="card defi big1">${plover(56)}<p class="label">${t('twCode')}</p>
      <p class="huge twcode" aria-label="${esc(D.twCode.split('').join(' '))}">${esc(D.twCode)}</p><p>${t('twCodeSay')}</p><p class="hintline">${t('twTwoCodes')}</p>
      <button class="primary" data-action="tw-begin" autofocus>${t('twBegin')}</button><button class="link" data-action="tw-back">← ${t('dfBack')}</button></section>`;
  if (D.phase === 'tw-join') return `${dfBar(D)}<section class="card defi">${D.join ? `<div class="dfhead">${plover(48)}<p class="bub">${t('joinLead')}</p></div>` : plover(48)}
      <form data-submit="twjoin" class="answer"><label>${t('twJoinAsk')} <input name="code" inputmode="numeric" pattern="[0-9 ]*" maxlength="7" autocomplete="off" class="twcode" autofocus></label>
      ${D.twErr ? `<p class="again" role="alert">${t(D.twErr, t(DUO_NAMES[D.twErrGame || 'taboo'][0]))}</p>` : ''}<button class="primary">${t('twJoinGo')}</button></form>
      <button class="link" data-action="${D.join ? 'defi-quit' : 'tw-back'}">← ${t('dfBack')}</button></section>`;
  if (D.phase === 'write') return `${dfBar(D)}${lianeBar(D)}${writeView(D)}`;
  if (D.phase === 'done') return defiDone(D);
  return dfBar(D) + (['cross', 'pass', 'phrase', 'stolen'].includes(D.game) ? lianeBar(D) : '') + ({ cross: crossView, pass: passView, phrase: phraseView, taboo: D.two ? twCardView : duoCardView, mime: D.two ? twCardView : duoCardView, who: D.two ? twWhoView : whoView, slip: slipView }[D.game] || (() => ''))(D, L);
}
// Aide du second essai pour un groupe de plusieurs mots (décision du 19 décembre 2026) : les initiales de chaque mot, comme au
// premier rattrapage des séances (« t… b… t… b… » pour « to be the breadwinner »). Rien pour un mot seul : ses lettres colorées suffisent.
function defiAid(D, card) {
  const a = D.acts[card.id] ??= writeAct(D, card), ans = String(a.parts ? a.accepted?.[0] || '' : a.answer || card.bare || card.word).replace(/\s\([^)]*\)/g, '').split(/\s+\/\s+/)[0].trim();
  if (ans.split(/\s+/).length < 2) return '';
  const hint = hintOf(ans, 'initials');
  return `<p class="helpline"><span class="tag">${t('hintLabel')}</span> <span><span class="vh">${t('aidInitials', ans.split(/\s+/).length)} </span><span class="letters" lang="${esc(D.deck.lang)}">${esc(hint)}</span></span></p>`;
}
// Les mots qui restent (hors grille, hors scène, sans phrase) : un par un, le sens et le champ.
function writeView(D) {
  const W = D.wstep, card = D.deck.byId[D.left[W.k]], L = D.deck.lang;
  return `<section class="card defi study${W.second ? ' second' : ''}">${crocSays(t(D.game === 'stolen' ? 'stBub' : 'wrBub'))}<p class="meta">${t('wrN', W.k + 1, D.left.length)}</p>
    <p class="question">${esc(meaning(card, D.deck.help))}</p>
    ${W.fb === 'show' ? showWord(D, card) + `<button class="primary" data-action="defi-next" autofocus>${t('dfNext')}</button>` : `
    ${W.second ? (W.colours ? tilesHtml(W.colours) : '') + `<p class="again">${t(W.accent ? 'cwAccent' : W.near ? 'crNear' : W.colours ? 'crWrong' : 'wrAgain')}</p>` + defiAid(D, card) : ''}
    <form data-submit="defi-write" class="answer">${(D.acts[card.id] ??= writeAct(D, card)).parts
      ? `<div class="pair">${[0, 1].map(i => `<label>${t(i ? 'part2' : 'part1')} <input name="${i ? 'answer2' : 'answer'}" lang="${L}" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="120" ${i ? '' : 'autofocus'}></label>`).join('')}</div>`
      : `<input name="answer" lang="${L}" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="120" aria-label="${esc(t('crAsk'))}" autofocus>`}${keyRow(D.deck, L)}<button class="primary">${t('validate')}</button></form>`}
    </section>`;
}
const accentsOf = e => { const card = S.defi.deck.byId[e.id], a = G.accented(noArtWord(card.bare || card.word)); return a.length === e.key.length ? a : [...e.key]; };
function crossView(D) {
  const g = D.grids[D.gi], L = D.deck.lang, done = D.done, cur = g.entries.find(e => e.id === D.cur) || g.entries[0];
  const at = new Map(g.cells.map(x => [x.r + ',' + x.c, x])), nums = new Map(g.entries.map(e => [e.r + ',' + e.c, e.n]));
  const inCur = (r, c) => cur && (cur.dir === 'H' ? r === cur.r && c >= cur.c && c < cur.c + cur.key.length : c === cur.c && r >= cur.r && r < cur.r + cur.key.length);
  let grid = '';
  for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
    const x = at.get(r + ',' + c);
    if (!x) { grid += '<span class="cw no"></span>'; continue; }
    const shown = x.ids.some(id => done[id]);
    // La lettre avec son accent, si les mots trouvés qui passent par cette case l'écrivent de la même façon.
    const marks = [...new Set(x.ids.filter(id => done[id]).map(id => { const e = g.entries.find(z => z.id === id); return e ? accentsOf(e)[e.dir === 'H' ? c - e.c : r - e.r] : x.ch; }))];
    const ch = marks.length === 1 && marks[0] && G.letters(marks[0]) === x.ch ? marks[0] : x.ch;
    grid += `<span class="cw${shown ? ' ok' : ''}${inCur(r, c) && !done[cur.id] ? ' act' : ''}">${nums.has(r + ',' + c) ? `<sup>${nums.get(r + ',' + c)}</sup>` : ''}${shown ? esc(ch) : ''}</span>`;
  }
  const card = D.deck.byId[cur.id], tr = D.tries[cur.id] || {};
  const clues = g.entries.map(e => `<li class="${done[e.id] ? 'd' : e.id === cur.id ? 'on' : ''}"><button type="button" class="clue" data-action="cw-pick" data-v="${esc(e.id)}" ${done[e.id] ? 'disabled' : ''}><b>${e.n} ${e.dir === 'H' ? '→' : '↓'}</b> ${esc(meaning(D.deck.byId[e.id], D.deck.help))} <i>(${G.letters(e.key).length})</i></button></li>`).join('');
  return `<section class="card defi">${crocSays(t('crBub'))}${D.grids.length > 1 ? `<p class="meta">${t('crGrid', D.gi + 1, D.grids.length)}</p>` : ''}
    <div class="cwbox" role="img" aria-label="${esc(t('crAria', g.entries.filter(e => done[e.id]).length, g.entries.length))}"><div class="cwg" style="grid-template-columns:repeat(${g.cols},minmax(0,1fr))">${grid}</div></div></section>
    <section class="card defi study${tr.second ? ' second' : ''}"><p class="question">${cur.n} ${cur.dir === 'H' ? '→' : '↓'} ${esc(meaning(card, D.deck.help))} <span class="meta">(${G.letters(cur.key).length})</span></p>
    ${tr.fb === 'show' ? showWord(D, card) + `<button class="primary" data-action="cw-next" autofocus>${t('dfNext')}</button>` : `
    ${tr.colours ? tilesHtml(tr.colours) + `<p class="again">${t(tr.near ? 'cwAccent' : 'crWrong')}</p>` + legendLetters() : ''}
    <form data-submit="cw" class="answer"><input name="answer" lang="${L}" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="120" aria-label="${esc(t('crAsk'))}" placeholder="${esc(t('crAsk'))}" autofocus>${keyRow(D.deck, L)}<button class="primary">${t('validate')}</button></form>`}<p class="label">${t('crAll')}</p><ol class="clues">${clues}</ol></section>`;
}
function passView(D) {
  const R = D.rounds[D.ri], L = D.deck.lang, n = R.answer.length, picked = new Set(D.picked);
  const res = D.shown ? G.passScore(R, D.picked) : null;
  const tile = id => { const c = D.deck.byId[id]; let cls = picked.has(id) ? ' on' : '';
    if (res) cls = R.answer.includes(id) ? (picked.has(id) ? ' ok' : ' miss') : picked.has(id) ? ' no' : ' off';
    return `<button type="button" class="w${cls}" data-action="ps-pick" data-v="${esc(id)}" lang="${L}" aria-pressed="${picked.has(id)}" ${res ? 'disabled' : ''}>${esc(c.word)}</button>`; };
  const lines = R.sentences?.map(x => `<li>${esc(x.before)}${res ? `<mark${picked.has(x.id) ? '' : ' class="m2"'}>${esc(x.hidden)}</mark>` : '<span class="gap" aria-label="…">&nbsp;…&nbsp;</span>'}${esc(x.after)}</li>`).join('');
  const scene = lines ? '' : R.clue.map(p => (p.gap ? (res ? '' : `<span class="gap" aria-label="…">&nbsp;…&nbsp;</span>`) : esc(p.text))).join('');
  const full = res && !lines ? D.deck.sceneList.find(s => s.id === R.sceneId).parts.map(p => (p.id && R.answer.includes(p.id) && !p.given ? `<mark${picked.has(p.id) ? '' : ' class="m2"'}>${esc(p.text)}</mark>` : esc(p.text))).join('') : '';
  return `<section class="card defi">${crocSays(t(lines ? 'psBubS' : 'psBub', n))}<p class="meta">${t(lines ? 'psRoundS' : 'psRound', D.ri + 1, D.rounds.length)}</p>
    ${lines ? `<ul class="story lines" lang="${L}">${lines}</ul>` : `<p class="story" lang="${L}">${res ? full : scene}</p>`}</section>
    <section class="card defi"><div class="grid3" role="group" aria-label="${esc(t('psPick', n))}">${R.grid.map(tile).join('')}</div>
    ${res ? `${res.ok ? `<p class="win">${t('psOk')}</p>` : `${res.wrong.length ? `<p class="again">${t('psWrong', res.wrong.map(id => t('quoted', esc(D.deck.byId[id].word))).join(', '))}</p>` : ''}${res.missed.length ? `<p class="again">${t('psMissed', res.missed.map(id => t('quoted', esc(D.deck.byId[id].word))).join(', '))}</p>` : ''}`}
      <button class="primary" data-action="ps-next" autofocus>${t('dfNext')}</button>`
    : `<button class="primary" data-action="ps-go" ${picked.size === n ? '' : 'disabled'}>${t('psGo', n)}</button>`}</section>`;
}
function phraseView(D) {
  const it = D.items[D.pi], L = D.deck.lang, n = G.words(it.text).length, last = D.diff;
  const legend = `<p class="legend"><span class="w2 g s">${t('phMot')}</span> ${t('phG')} <span class="w2 n s">${t('phMot')}</span> ${t('phN')} <span class="w2 y s">${t('phMot')}</span> ${t('phY')} <span class="w2 x s">${t('phMot')}</span> ${t('phX')}</p>`;
  const cells = d => `<div class="wt" lang="${L}">${d.cells.map(c => `<span class="w2 ${c.st}">${esc(c.w)}</span>`).join('')}${d.missing ? `<span class="w2 miss">${tn('phMissing', d.missing)}</span>` : ''}</div>`;
  const recap = () => D.pairs.length ? `<div class="recap"><p class="label">${t('phRecap')}</p>${D.pairs.map(p => { const x = G.letterDiff(p.mine, p.good);
    return `<p class="rc" lang="${L}"><span class="rcm">${x.mine.map(z => (z.st === 'del' ? `<s>${esc(z.t)}</s>` : esc(z.t))).join('')}</span><span class="to" aria-hidden="true">→</span><span class="rcg">${x.good.map(z => (z.st === 'add' ? `<b>${esc(z.t)}</b>` : esc(z.t))).join('')}</span>${p.fixed ? `<span class="ok2">${t('phFixed')}</span>` : ''}</p>`; }).join('')}</div>` : '';
  // La partie déjà écrite est affichée ; l'indice donne un mot à la fois, jamais celui de la fiche. Sans voix, les initiales la remplacent.
  const toks = G.words(it.text), given = i => D.hints.includes(i), rest = toks.map((_, i) => i).filter(i => !it.keep.includes(i) && !given(i));
  const dots = `<p class="phline" lang="${L}">${esc(it.before)}<span class="phgap">${toks.map((w, i) => (given(i) ? `<b>${esc(w)}</b>` : D.mute ? esc(hintOf(w, 'first')) : '…')).join(' ')}</span>${esc(it.after)}</p>`;
  const whole = `<p class="ex" lang="${L}">${esc(it.before)}<mark>${esc(it.text)}</mark>${esc(it.after)}</p>`;
  if (D.fb === 'won' || D.fb === 'lost') return `<section class="card defi">
    ${D.fb === 'won' ? `<p class="win">${tn('phFound', D.tries)}</p>` : `<p class="again">${t('phWas')}</p>`}${it.before || it.after || D.fb === 'lost' ? whole : ''}
    ${last ? cells(last) : ''}${recap()}<p class="quip">${t(D.fb === 'won' && !D.pairs.length && D.tries === 1 ? 'phPerfect' : 'phBack')}</p>
    <button class="primary" data-action="ph-next" autofocus>${t('dfNext')}</button></section>`;
  return `<section class="card defi study${D.tries ? ' second' : ''}"><div class="dfhead">${mascot(56, 'idle', 2)}<p class="bub">${t(D.mute ? 'phBubMute' : it.before || it.after ? 'phBubPart' : 'phBub')}</p></div>
    <p class="meta">${t('phItem', D.pi + 1, D.items.length)} · ${t('phTry', D.tries + 1)}</p>
    ${D.mute ? `<p class="question">${esc(meaning(D.deck.byId[it.id], D.deck.help))}</p>` : `<div class="row"><button type="button" class="secondary" data-action="ph-say">▶ ${t('phListen')}</button><button type="button" class="secondary" data-action="ph-slow">${t('phSlow')}</button></div>`}
    ${D.mute || it.before || it.after || D.hints.length ? dots : ''}
    ${last ? cells(last) + legend + `<p class="again">${t('phFix')}</p>` : `<p class="meta">${tn('phWords', n)}</p>`}
    <form data-submit="ph" class="answer"><textarea name="mine" rows="3" lang="${L}" autocomplete="off" autocapitalize="sentences" spellcheck="false" maxlength="300" aria-label="${esc(t('phAria'))}" autofocus>${esc(D.draft || '')}</textarea>${keyRow(D.deck, L)}<button class="primary">${t('validate')}</button></form>
    ${rest.length ? `<button type="button" class="link" data-action="ph-hint">${t('phHint')}</button>` : ''}</section>`;
}
// Les règles d'abord, dans tous les jeux à deux (décision du 16 décembre 2026) : trois lignes courtes, puis on joue.
const RULES = {
  taboo: ['ruTaboo1', 'ruTaboo2', 'ruTaboo3'], tabooOne: ['ruTabooOne1', 'ruTaboo2', 'ruTabooOne3'],
  mime: ['ruMime1', 'ruMime2', 'ruMime3'], mimeOne: ['ruMimeOne1', 'ruMime2', 'ruMimeOne3'],
  who: ['ruWho1', 'ruWho2', 'ruWho3'], whoOne: ['whoHow1', 'whoHow2', 'whoHow4'], slip: ['ruSlip1', 'ruSlip2', 'ruSlip3'], slipOne: ['ruSlip1', 'ruSlip2', 'ruSlip3'],
};
const duoRules = D => `<section class="card defi"><div class="dfhead">${plover(48)}<p class="bub">${t('ruTitle', t(DUO_NAMES[D.game][0]))}</p></div>
  <ol class="steps">${RULES[D.game + (D.two ? '' : 'One')].map(k => `<li>${t(k)}</li>`).join('')}</ol>
  <button class="primary" data-action="du-rules" autofocus>${t('ruGo')}</button></section>`;
function duoCardView(D, L) {
  if (D.step === 'rules') return duoRules(D);
  if (!D.two && !D.noBar) { D.noBar = true; try { return ploverBar(D) + duoCardView(D, L); } finally { D.noBar = false; } }
  if (D.li >= D.list.length) return '';
  const c = D.deck.byId[D.list[D.li]], tb = D.game === 'taboo' ? G.tabooOf(c, lvl(D)) : null;
  if (D.swap) return `<section class="card defi big1">${plover(56)}<h2>${t('duTime')}</h2><p>${t('duRound', D.manche, D.found)}</p><button class="primary" data-action="du-swap" autofocus>${t('duGo')}</button></section>`;
  return `<section class="card defi big1"><p class="meta">${t('duRound', D.manche, D.found)}${D.until ? ` · <span data-clock>${t('duTimer', Math.max(0, Math.ceil((D.until - Date.now()) / 1000)))}</span>` : ''}</p>
    <p class="label">${t(tb ? 'duTabooSay' : 'duMimeSay')}</p><p class="huge" lang="${L}">${esc(c.word)}</p>
    ${tb ? `<p class="taboo" lang="${L}">${tb.words.map(w => `<span>${esc(w)}</span>`).join('')}</p>${tb.family ? `<p class="meta">${t('duFamily', esc(tb.family))}</p>` : ''}` : c.image ? `<img class="mimeimg" src="${esc(c.image)}" alt="">` : ''}</section>
    <div class="row2"><button class="secondary" data-action="du-pass">${t('duPass')}</button><button class="primary" data-action="du-found">${t('duFound')}</button></div>
    <p class="hintline">${t(D.two ? 'twHowMe' : D.game === 'taboo' ? 'duHowTaboo' : 'duHowMime')}</p>`;
}
// « Qui est-ce ? » (revu le 16 décembre 2026, l'écran n'était pas clair) : les rôles sont nommés à chaque écran
// (camarade 1 et camarade 2, qui s'échangent à chaque manche), une règle en trois temps s'affiche au début, et des idées
// de questions aident les A1 à formuler leurs questions fermées.
function whoView(D, L) {
  if (D.step === 'rules') return duoRules(D);
  const secret = D.deck.byId[D.secrets[D.wi]], A = D.wi % 2 ? 2 : 1, B = 3 - A;
  if (D.step === 'how') return `<section class="card defi"><div class="dfhead">${plover(48)}<p class="bub">${t('whoHowTitle')}</p></div>
    <ol class="steps">${['whoHow1', 'whoHow2', 'whoHow3', 'whoHow4'].map(k => `<li>${t(k)}</li>`).join('')}</ol>
    <button class="primary" data-action="who-start" autofocus>${t('whoStart')}</button></section>`;
  if (D.step === 'secret') return `<section class="card defi big1">${plover(56)}<p class="meta">${t('whoRound', D.wi + 1, D.secrets.length)}</p>
    <p class="who-role">${t('whoRoles', A, B)}</p><p>${t('whoHide', A, B)}</p>
    ${D.peek ? `<p class="huge" lang="${L}">${esc(secret.word)}</p><button class="primary" data-action="who-hidden" autofocus>${t('whoHidden', B)}</button>` : `<button class="secondary" data-action="who-peek" autofocus>${t('whoPeek')}</button>`}</section>`;
  const down = new Set(D.down), up = D.grid.filter(id => !down.has(id));
  if (D.step === 'res') return `<section class="card defi big1"><p class="${D.lastOk ? 'win' : 'again'}">${t(D.lastOk ? 'whoYes' : 'whoNo', esc(secret.word))}</p>${D.wi + 1 < D.secrets.length ? `<p>${t('whoSwap')}</p>` : ''}<button class="primary" data-action="who-next" autofocus>${t('dfNext')}</button></section>`;
  return `<section class="card defi"><p class="meta">${t('whoRound', D.wi + 1, D.secrets.length)} · ${tn('whoLeft', up.length)}</p>
    <p class="who-role">${t('whoAsk', B, A)}</p>
    <details class="ideas"><summary>${t('whoIdeas')}</summary><ul>${t('whoQs').split('|').map(q => `<li lang="${L}">${q}</li>`).join('')}</ul></details>
    <p>${t('whoTap', B)}</p>
    <div class="grid3 who">${D.grid.map(id => `<button type="button" class="w${down.has(id) ? ' down' : ''}" data-action="who-flip" data-v="${esc(id)}" lang="${L}" aria-pressed="${down.has(id)}">${down.has(id) ? '<span class="x" aria-hidden="true">✕</span>' : ''}${esc(D.deck.byId[id].word)}</button>`).join('')}</div>
    <button class="primary" data-action="who-guess" ${up.length === 1 ? '' : 'disabled'}>${up.length === 1 ? t('whoPropose', esc(D.deck.byId[up[0]].word)) : t('whoOne')}</button></section>`;
}
// « Fais deviner » et « Mime », chacun son téléphone : à mon tour, mes mots et le chrono ; au tour de mon camarade, je devine.
function twCardView(D, L) {
  if (D.step === 'rules') return duoRules(D);
  if (D.step === 'count') return `<section class="card defi big1">${plover(56)}<p>${t('twCountMine', D.found, D.list.length)}</p><p>${t('twCount')}</p>
    <div class="grid3">${Array.from({ length: D.their + 1 }, (_, n) => `<button type="button" class="w" data-action="tw-count" data-v="${n}">${n}</button>`).join('')}</div></section>`;
  if (D.swap) return `<section class="card defi big1">${plover(56)}<h2>${t('duTime')}</h2><p>${t('twMeNext')}</p><button class="primary" data-action="tw-turn" autofocus>${t('twGoYou')}</button></section>`;
  if (D.turn === 'you') return `${ploverBar(D)}<section class="card defi big1">${plover(56)}<h2>${t('twYou')}</h2><p class="hintline">${t('twYouSub')}</p>
    ${D.mineDone ? `<p>${t('twMineDone')}</p>` : `<button class="primary" data-action="tw-turn">${t('twTurnBack')}</button>`}
    <button class="secondary" data-action="tw-pdone">${t('twPDone')}</button></section>`;
  return ploverBar(D) + duoCardView(D, L);
}
// « Qui est-ce ? », chacun son téléphone : mon mot secret (caché par défaut), la grille où je barre, et ma proposition.
// « Qui est-ce ? », chacun son téléphone (revu le 16 décembre 2026) : une tâche par écran. D'abord mon mot secret, seul à
// l'écran ; puis la grille pour trouver le mot de mon camarade, sans mon propre mot (il ne peut pas être la réponse).
function twWhoView(D, L) {
  if (D.step === 'rules') return duoRules(D);
  const theirs = D.deck.byId[D.theirs[D.wi]], mine = D.deck.byId[D.secrets[D.wi]];
  if (D.step === 'secret') return `${ploverBar(D)}<section class="card defi big1 twbox mine"><p class="meta">${t('whoRound', D.wi + 1, D.theirs.length)}</p>
    <h2>${t('twSecretBox')}</h2>${D.peek ? `<p class="huge" lang="${L}">${esc(mine.word)}</p><p>${t('twSecretSub')}</p>
    <button class="primary" data-action="tw-who-go" autofocus>${t('twKept')}</button>` : `<p>${t('twSecretHide')}</p><button class="primary" data-action="tw-peek" autofocus>${t('twShowSecret')}</button>`}</section>`;
  if (D.step === 'res') return `${ploverBar(D)}<section class="card defi big1"><p class="${D.lastOk ? 'win' : 'again'}">${t(D.lastOk ? 'whoYes' : 'whoNo', esc(theirs.word))}</p><p>${t('twWait')}</p>
    <button class="primary" data-action="who-next" autofocus>${t('dfNext')}</button></section>`;
  const grid = D.grid.filter(id => id !== mine.id), down = new Set(D.down), up = grid.filter(id => !down.has(id));
  return `${ploverBar(D)}<section class="card defi twbox"><p class="meta">${t('whoRound', D.wi + 1, D.theirs.length)}</p><h2>${t('twFind')}</h2><p class="hintline">${t('twFindSub')}</p>
      <div class="grid3 who">${grid.map(id => `<button type="button" class="w${down.has(id) ? ' down' : ''}" data-action="who-flip" data-v="${esc(id)}" lang="${L}" aria-pressed="${down.has(id)}">${down.has(id) ? '<span class="x" aria-hidden="true">✕</span>' : ''}${esc(D.deck.byId[id].word)}</button>`).join('')}</div>
      ${up.length === 1 ? `<button class="primary" data-action="who-guess" autofocus>${t('whoPropose', esc(D.deck.byId[up[0]].word))}</button>` : `<p class="meta">${tn('whoLeft', up.length)}</p>`}
      <details class="ideas"><summary>${t('whoIdeas')}</summary><ul>${t('whoQs').split('|').map(q => `<li lang="${L}">${q}</li>`).join('')}</ul></details>
      <p class="twremind">${D.peek ? `${t('twSecret')} <b lang="${L}">${esc(mine.word)}</b> <button class="link" data-action="tw-peek">${t('twHide')}</button>` : `<button class="link" data-action="tw-peek">${t('twRemind')}</button>`}</p></section>`;
}
function slipView(D, L) {
  if (D.step === 'rules') return duoRules(D);
  const adv = G.advanced(lvl(D)), words = k => D.sets[k].map(id => `<span class="chip" lang="${L}">${esc(D.deck.byId[id].word)}</span>`).join(' ');
  if (D.step === 'a' || D.step === 'b') { const k = D.step === 'a' ? 0 : 1;
    return `${ploverBar(D)}<section class="card defi big1">${plover(56)}<p>${t(D.two ? 'twSlA' : k ? 'slB' : 'slA')}</p>${D.peek ? `<p class="secretw">${words(k)}</p><button class="primary" data-action="sl-seen" autofocus>${t('slSeen')}</button>` : `<button class="secondary" data-action="who-peek" autofocus>${t('whoPeek')}</button>`}</section>`; }
  if (D.step === 'talk') return `${ploverBar(D)}<section class="card defi"><div class="dfhead">${plover(48)}<p class="bub">${t(adv ? 'slTalkB' : 'slTalkA', esc(String(D.deck.name).replace(/\s*\([^)]*\)\s*$/, '')))}</p></div>
    <p class="hintline">${t('slTime')}</p><button class="primary" data-action="sl-stop" autofocus>${t('slStop')}</button></section>`;
  const on = new Set(D.glisse);
  return `${ploverBar(D)}<section class="card defi"><p>${t('slReveal')}</p>${[0, 1].map(k => `<p class="label">${D.two ? t(k ? 'twTheirs' : 'twMine') : t('slMine', k + 1)}</p><div class="grid3">${D.sets[k].map(id => `<button type="button" class="w${on.has(id) ? ' ok' : ''}" data-action="sl-tick" data-v="${esc(id)}" lang="${L}" aria-pressed="${on.has(id)}">${esc(D.deck.byId[id].word)}</button>`).join('')}</div>`).join('')}
    <button class="primary" data-action="sl-done">${t('slDone')}</button></section>`;
}
// Un autre jeu avec les mêmes mots, défi déjà gagné (24 décembre 2026) : pour le plaisir, sans nouvelle paire de défenses.
function defiAgain(id, stage) {
  const P = S.progress[id], n = Math.round(+stage) || Math.max(0, ...Object.keys(P?._stages || {}).map(Number)); if (!P?._stages?.[n] || !S.decks.some(d => d.id === id)) return;
  startDefi(id, n); if (S.defi) { S.defi.extra = true; S.defi.phase = 'mode'; render(); }
}
function defiDone(D) {
  if (D.join) return `<div class="card done">${plover(96)}<h2>${t('joinEnd')}</h2><p>${t('dfStatsDuo', D.found, D.total)}</p><p class="quip">${t('joinNote')}</p>
    <div class="row"><button class="primary" data-action="home" autofocus>${t('home')}</button></div></div>`;
  const duo = ['taboo', 'mime', 'who', 'slip'].includes(D.game), deck = D.deck;
  const stat = duo ? t('dfStatsDuo', D.found, D.total) : t('dfStatsSolo', D.total - D.errors.size, D.total);
  const need = D.game === 'who' ? Math.max(0, D.total - 1) : Math.ceil(D.total * 0.8);
  return `<div class="card done">
    ${D.won ? `<div class="rain" aria-hidden="true">${Array.from({ length: 16 }, (_, i) => `<i style="left:${(i * 37 + 11) % 96}%;animation-delay:${(i * 0.13).toFixed(2)}s;font-size:${1 + (i % 3) * 0.3}rem">${BLADE}</i>`).join('')}</div>` : ''}
    ${D.won ? pachyTusks(110) : mascot(104, 'idle', 2)}
    <h2>${t(D.won ? 'chDone' : 'chTried', D.stage)}</h2>
    <p class="win tuskwin">${tusks(44, D.won)}<span>${D.won ? t(D.extra ? 'chWonExtra' : 'chWon') : duo ? t('dfDuoAlmost', need, D.total) : t('chAlmost')}</span></p>
    <p>${stat}</p>
    ${!duo && D.missed.length ? `<p><span class="label">${t('doneAgain')}</span><br>${D.missed.map(id => `<span class="chip" lang="${deck.lang}">${esc(deck.byId[id].word)}</span>`).join(' ')}</p>` : ''}
    ${D.preview ? `<p class="quip">${t('pvNote')}</p>` : `<p class="quip">${t('chNote')}</p>`}
    <div class="row">${D.won || D.preview ? '' : `<button class="secondary" data-action="challenge" data-id="${deck.id}" data-stage="${D.stage}">${t('chRetry')}</button>`}${D.won && !D.preview ? `<button class="secondary" data-action="defi-again" data-id="${esc(deck.id)}" data-stage="${D.stage}">${t('chOther')}</button>` : ''}<button class="primary" data-action="${D.lab ? 'defis' : D.preview ? 'teacher' : 'home'}" autofocus>${t(D.lab ? 'labBack' : D.preview ? 'eBack' : 'home')}</button></div></div>`;
}


// ---------- Tester les défis (espace enseignant, 16 décembre 2026) ----------
// Une page directe (enseignant.html#defis) : chaque jeu du défi, à chaque niveau, se lance tout de suite avec les dix premiers
// mots du paquet choisi, sans refaire le parcours. Rien n'est enregistré (aperçu).
const LAB_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'];
// Page « Tester les défis » : chaque jeu doit pouvoir s'essayer. On prend dans le paquet les 10 mots qui rendent le jeu
// possible (une scène pour « Le mot de passe », des images pour « Mime »...). Si le paquet n'a pas ce qu'il faut, l'essai se fait
// avec le paquet de démonstration, et l'écran le dit. Les règles de niveau ne s'appliquent pas ici : on voit tout.
function labPick(deck, game) {
  const all = deck.cards, ten = list => [...new Set([...list, ...all])].slice(0, 10);
  if (game === 'pass') {
    const sc = (deck.sceneList || []).map(x => x.gapIds).sort((a, b) => b.length - a.length);
    const ids = []; for (const g of sc) for (const id of g) if (!ids.includes(id) && ids.length < 10) ids.push(id);
    return ten(ids.map(id => deck.byId?.[id] || all.find(c => c.id === id)).filter(Boolean));
  }
  if (game === 'phrase') return ten(all.filter(c => G.phraseItem(c, 'A2')));
  if (game === 'mime') return ten(G.mimable(all));
  if (game === 'cross') return ten(all.filter(c => !/\s/.test(String(c.bare || c.word || '').trim())));
  return all.slice(0, 10);
}
function labCan(deck, game) {
  const cards = labPick(deck, game), D = { deck, cards, P: {}, level: 'A1', lab: true };
  if (['cross', 'pass', 'phrase', 'stolen'].includes(game)) return soloOffers(D)[game] ? cards : null;
  if (game === 'mime') return G.mimable(cards).length >= 4 ? cards : null;
  return cards.length >= 4 ? cards : null;
}
let labDemo = null;
const demoForLab = () => { if (!labDemo) { const d = demoDeck(); d.id = 'essai-demo'; labDemo = prepare(d) || d; } return labDemo; };
// Pour un jeu : le paquet choisi s'il le permet, sinon la démonstration ; null si même la démonstration ne le permet pas.
function labSource(deck, game) {
  const own = labCan(deck, game); if (own) return { deck, cards: own, demo: false };
  const d = demoForLab(), c = labCan(d, game); return c ? { deck: d, cards: c, demo: true } : null;
}
function defisView() {
  const deck = S.decks.find(d => d.id === S.lab?.id) || S.decks[0];
  if (!deck) return `<div class="card"><p>${t('labNone')}</p><button class="primary" data-action="teacher">${t('eBack')}</button></div>`;
  const level = S.lab?.level || (LAB_LEVELS.includes(deck.level) ? deck.level : 'A2');
  const D = { deck, cards: deck.cards.slice(0, 10), P: structuredClone(S.progress[deck.id] || {}), level };
  const adv = G.advanced(level);
  const why = { cross: 'labWhyCross', pass: 'labWhyPass', phrase: 'labWhyPhrase', mime: 'labWhyMime' };
  const rule = { who: 'labRuleWho', slip: 'labRuleSlip' };
  const btn = (k, name, _on, sub) => { const src = labSource(deck, k);
    return `<button class="choice" data-action="lab-go" data-v="${k}" ${src ? '' : 'disabled'}><b>${t(name)}</b><span>${src ? t(sub) : t(why[k])}</span>${src?.demo ? `<span class="labdemo">${t('labDemo')}</span>` : ''}${rule[k] ? `<span class="labdemo">${t(rule[k])}</span>` : ''}</button>`; };
  return `<header class="thead"><button class="link" data-action="teacher">← ${t('eBack')}</button><h1 tabindex="-1">${t('labTitle')}</h1><p class="lead">${t('labLead')}</p></header>
    <section class="card defi"><label>${t('labDeck')} <select data-action="lab-deck">${S.decks.map(d => `<option value="${esc(d.id)}"${d.id === deck.id ? ' selected' : ''}>${esc(d.name)}</option>`).join('')}</select></label>
      <p class="label">${t('labLevel')}</p><div class="seg" role="group" aria-label="${esc(t('labLevel'))}">${LAB_LEVELS.map(l => `<button type="button" data-action="lab-level" data-v="${l}" aria-pressed="${l === level}">${l}</button>`).join('')}</div>
      <button class="secondary" data-action="lab-go" data-v="">${t('labFull')}</button></section>
    <section class="card defi"><h2>${t('dfSolo')}</h2>
      ${btn('cross', 'gCross', true, 'gCrossSub')}${btn('pass', 'gPass', true, 'gPassSub')}${btn('phrase', 'gPhrase', true, 'gPhraseSub')}${btn('stolen', 'gStolen', true, 'gStolenSub')}</section>
    <section class="card defi"><div class="dfhead">${plover(40)}<h2>${t('dfDuo')}</h2></div>
      ${btn('taboo', 'duTaboo', true, adv ? 'labTabooB' : 'duTabooSub')}${btn('mime', 'duMime', true, 'duMimeSub')}
      ${btn('who', 'duWho', true, 'duWhoSub')}${btn('slip', 'duSlip', true, adv ? 'duSlipSubB' : 'duSlipSubA')}
      <p class="hintline">${t('labDuoNote')}</p></section>
    <p class="sethint">${t('labUrl')}</p>`;
}
function labAction(action, b) {
  if (!TEACHER) return false;
  if (action === 'defis') { clearInterval(duoClock); S.defi = null; S.view = 'defis'; S.focusTitle = true; window.scrollTo?.(0, 0); render(); return true; }
  if (S.view !== 'defis') return false;
  const deck = S.decks.find(d => d.id === S.lab?.id) || S.decks[0]; if (!deck) return false;
  if (action === 'lab-level') { S.lab = { id: deck.id, level: b.dataset.v }; render(); return true; }
  if (action === 'lab-go') { if (b.disabled) return true; const level = S.lab?.level || (LAB_LEVELS.includes(deck.level) ? deck.level : 'A2'), game = b.dataset.v || null;
    const src = game ? labSource(deck, game) : null; if (game && !src) return true;
    startDefi(src?.deck.id || deck.id, 1, true, { level, game, deck: src?.deck, cards: src?.cards }); return true; }
  return false;
}
// ---------- Gestes ----------
function defiAction(action, b) {
  const D = S.defi; if (!D || S.view !== 'defi') return false;
  const v = b.dataset.v;
  if (action === 'defi-quit') { clearInterval(duoClock); S.defi = null; S.view = D.lab ? 'defis' : D.preview ? 'teacher' : 'home'; render(); return true; }
  if (action === 'defi-mode') { D.phase = v === 'duo' ? 'duo' : 'pick'; D.two = null; D.twGame = null; D.twPlan = null; render(); return true; }
  if (action === 'defi-back') { D.phase = 'mode'; render(); return true; }
  if (action === 'defi-timer') { D.timer = b.checked; return true; }
  if (action === 'defi-game') { if (b.disabled) return true; defiPlay(v); return true; }
  if (action === 'defi-next') { const W = D.wstep; W.k++; W.second = false; W.fb = null; W.colours = null; W.near = false; W.accent = false; if (W.k >= D.left.length) defiEnd(); else render(); return true; }
  if (action === 'cw-pick') { if (!D.done[v]) { D.cur = v; render(); } return true; }
  if (action === 'cw-next') { cwAdvance(); return true; }
  if (action === 'ps-pick') { const i = D.picked.indexOf(v), n = D.rounds[D.ri].answer.length; if (i >= 0) D.picked.splice(i, 1); else if (D.picked.length < n) D.picked.push(v); render(); return true; }
  if (action === 'ps-go') { const R = D.rounds[D.ri], r = G.passScore(R, D.picked); D.shown = true;
    for (const id of r.missed) defiError(D, id);
    for (const id of R.answer) settle(D, id);      // chaque mot caché non trouvé ; un mauvais choix prend forcément sa place
    render(); return true; }
  if (action === 'ps-next') { D.ri++; D.picked = []; D.shown = false; if (D.ri >= D.rounds.length) defiLeft(); else render(); return true; }
  if (action === 'ph-say' || action === 'ph-slow') { sayText(D.items[D.pi].full, D.deck.lang, { rate: action === 'ph-slow' ? 0.6 : 0.9 }); return true; }
  if (action === 'ph-next') { D.pi++; D.tries = 0; D.diff = null; D.pairs = []; D.draft = ''; D.fb = null; D.hints = []; if (D.pi >= D.items.length) defiLeft(); else { render(); if (!D.mute) sayText(D.items[D.pi].full, D.deck.lang, { auto: true }); } return true; }
  if (action === 'ph-hint') {      // un mot de plus, le plus long d'abord ; jamais le mot de la fiche. Cet indice ne retire rien.
    const it = D.items[D.pi], toks = G.words(it.text), left = toks.map((_, i) => i).filter(i => !it.keep.includes(i) && !D.hints.includes(i)).sort((x, y) => toks[y].length - toks[x].length);
    if (left.length) D.hints.push(left[0]); D.draft = app.querySelector('textarea[name=mine]')?.value ?? D.draft; render(); return true; }
  if (action === 'du-found' || action === 'du-pass') { if (action === 'du-found') D.found++; D.li++;
    if (D.li < D.list.length) { render(); return true; }
    if (!D.two) { defiEnd(); return true; }
    D.mineDone = true; twNext(D); return true; }
  if (action === 'du-rules') {
    if (D.game === 'who') D.step = 'secret';
    else if (D.game === 'slip') D.step = 'a';
    else { D.step = 'play'; if (!D.two || D.turn === 'me') { D.until = D.timer ? Date.now() + 60000 : 0; tickDuo(); } }
    D.down = []; D.peek = false; render(); return true; }
  if (action === 'tw-pickgame') { D.twGame = v; D.phase = 'duo-game'; D.twErr = ''; render(); return true; }
  if (action === 'tw-back') { D.twGame ??= D.twPlan?.game; D.phase = 'duo-game'; render(); return true; }
  if (action === 'tw-launch') { const g = D.twGame, seed = Math.floor(Math.random() * 10), stage = twStage(D); D.twPlan = { game: g, seed, stage }; D.twCode = G.makeCode(stage, g, seed, G.deckCheck(D.deck)); D.phase = 'tw-code'; render(); return true; }
  if (action === 'tw-join') { D.phase = 'tw-join'; D.twErr = ''; render(); return true; }
  if (action === 'tw-game') { const seed = Math.floor(Math.random() * 10), stage = twStage(D); D.twPlan = { game: v, seed, stage }; D.twCode = G.makeCode(stage, v, seed, G.deckCheck(D.deck)); D.phase = 'tw-code'; render(); return true; }
  if (action === 'tw-begin') { const P2 = D.twPlan; if (P2) twStart(D, D.deck, P2.game, P2.stage, P2.seed, 0); return true; }
  if (action === 'tw-turn') { twNext(D); return true; }
  if (action === 'tw-pdone') { D.pdone = true; if (D.turn === 'you') D.turn = D.mineDone ? 'you' : 'me'; if (D.mineDone) { D.step = 'count'; D.until = 0; tickDuo(); render(); } else { D.manche++; D.until = D.timer ? Date.now() + 60000 : 0; tickDuo(); render(); } return true; }
  if (action === 'tw-count') { D.found += Math.max(0, Math.min(D.their, Number(v) || 0)); defiEnd(); return true; }
  if (action === 'tw-peek') { D.peek = !D.peek; render(); return true; }
  if (action === 'tw-who-go') { D.step = 'grid'; D.peek = false; render(); return true; }
  if (action === 'du-swap') { D.swap = false; D.manche++; D.until = D.timer ? Date.now() + 60000 : 0; tickDuo(); render(); return true; }
  if (action === 'who-start') { D.step = 'secret'; render(); return true; }
  if (action === 'who-peek') { D.peek = true; render(); return true; }
  if (action === 'who-hidden') { D.peek = false; D.step = 'grid'; D.down = []; render(); return true; }
  if (action === 'who-flip') { const i = D.down.indexOf(v); if (i >= 0) D.down.splice(i, 1); else D.down.push(v); render(); return true; }
  if (action === 'who-guess') { const up = D.grid.filter(id => !D.down.includes(id) && !(D.two && id === D.secrets[D.wi])); if (up.length !== 1) return true; D.lastOk = up[0] === (D.two ? D.theirs : D.secrets)[D.wi]; if (D.lastOk) D.found++; D.step = 'res'; render(); return true; }
  if (action === 'who-next') { D.wi++; D.step = 'secret'; D.peek = false; D.down = []; if (D.wi >= (D.two ? D.theirs : D.secrets).length) defiEnd(); else render(); return true; }
  if (action === 'sl-seen') { D.peek = false; D.step = D.step === 'a' && !D.two ? 'b' : 'talk'; render(); return true; }
  if (action === 'sl-stop') { D.step = 'reveal'; render(); return true; }
  if (action === 'sl-tick') { const i = D.glisse.indexOf(v); if (i >= 0) D.glisse.splice(i, 1); else D.glisse.push(v); render(); return true; }
  if (action === 'sl-done') { D.found = D.glisse.length; defiEnd(); return true; }
  return false;
}
// Grille suivante, ou mot suivant de la grille.
function cwAdvance() {
  const D = S.defi, g = D.grids[D.gi], next = g.entries.find(e => !D.done[e.id]);
  if (next) { D.cur = next.id; render(); return; }
  D.gi++; if (D.gi >= D.grids.length) defiLeft(); else { D.cur = D.grids[D.gi].entries[0].id; render(); }
}
function defiSubmit(kind, form) {
  const D = S.defi; if (!D || S.view !== 'defi') return;
  if (kind === 'twjoin') { twJoin(D, form.code.value); return; }
  if (kind === 'cw') {
    const id = D.cur, card = D.deck.byId[id], tr = D.tries[id] ??= {}, value = form.answer.value;
    const r = judgeCross(D, card, value, !!tr.second); if (r.empty) return;
    if (r.ok) { if (tr.second && !r.slip) defiError(D, id); settle(D, id); D.done[id] = true; cwAdvance(); return; }
    if (r.retry) { tr.second = true; tr.near = !!r.near; tr.colours = G.colours(noArtWord(value), D.grids[D.gi].entries.find(e => e.id === id).key); render(); return; }
    defiError(D, id); D.done[id] = true; tr.fb = 'show'; render(); return;
  }
  if (kind === 'defi-write') {
    const W = D.wstep, card = D.deck.byId[D.left[W.k]], value = form.answer2 ? [form.answer.value, form.answer2.value] : form.answer.value;      // « De… à… » : deux champs, comme dans les séances
    const r = typeof value === 'string' ? judgeLeft(D, card, value, W.second) : judgeWrite(D, card, value, W.second); if (r.empty) return;
    if (r.ok) { if (W.second && !r.slip) defiError(D, card.id); settle(D, card.id); W.k++; W.second = false; W.colours = null; W.near = false; W.accent = false; if (W.k >= D.left.length) defiEnd(); else render(); return; }
    if (r.retry) { W.second = true; W.near = !!r.near; W.accent = !!r.accent; const key = G.crossKey(card); W.colours = key && typeof value === 'string' ? G.colours(noArtWord(value), key) : null; render(); return; }
    defiError(D, card.id); W.fb = 'show'; render(); return;
  }
  if (kind === 'ph') {
    const it = D.items[D.pi], value = form.mine.value; if (!value.trim()) return;
    const d = G.phraseDiff(it.text, value, D.deck.lang), head = G.headOf(D.deck.byId[it.id]);
    D.tries++; D.draft = value;
    // Bilan : chaque mot raté pendant la partie, même corrigé ensuite (décision du 16 décembre 2026).
    for (const p of d.pairs) if (!D.pairs.some(q => q.i === p.i)) D.pairs.push({ ...p });
    for (const q of D.pairs) q.fixed = d.cells.some(c => c.st === 'g' && c.i === q.i);
    if (D.tries === 1 && !G.headOk(d, head)) defiError(D, it.id);
    settle(D, it.id);
    D.diff = d;
    // Le mot de la fiche est juste, et il ne reste que des fautes d'une ou deux lettres dans les autres mots : la phrase est gagnée,
    // le bilan montre les lettres à corriger (24 décembre 2026).
    if (d.ok || (!d.missing && d.cells.every(c => c.st === 'g' || c.st === 'n') && G.headOk(d, head))) D.fb = 'won';
    else if (D.tries >= 3) D.fb = 'lost';
    render();
  }
}
const noArtWord = v => String(v || '').replace(/^\s*(?:(?:le|la|les|un|une|des|du|de la|the|an?|to|el|los|las|una|unos|unas)\s+|l['’]|de l['’])/i, '');

// Aperçu : un exemple de chaque exercice, tout de suite. Sans lui, les exercices des boîtes 2 à 5 ne se voient qu'après plusieurs jours.
function startTour(id) {
  const deck = S.decks.find(d => d.id === id);
  setHelp(deck);
  S.session = new Tour(deck, S.progress[id]);
  S.view = 'session'; S.notice = null; S.stepAt = 0;
  advance();
}

function advance() {
  dropRecording(); S.feedback = null; S.local = null; S.gate = false; S.wordShown = false; S.sceneOpen = null;
  // Mesure locale : durée de l'étape qui s'achève (découverte ou question, retour compris), dans une vraie séance seulement.
  if (S.stepAt && S.step && !S.session.challenge) addTime(S.measure, Date.now() - S.stepAt);
  if (S.step?.intro) S.prevIntro = { card: S.step.card, ex: S.step.ex }; else S.prevIntro = null;      // « Fiche précédente » : pendant la découverte seulement
  S.step = S.session.next();
  S.stepAt = S.step ? Date.now() : 0;
  S.gapRun = S.step?.gaps ? { phase: 'offer', k: 0, res: [], fb: false } : null;
  if (!S.step) {
    if (!S.session.challenge) saveMeasure();
    const id = S.session.deck.id;
    if (S.session.preview) { /* aperçu de l'enseignant : rien n'est enregistré */ }
    else if (S.session.challenge && !S.session.tour) { S.chWon = S.session.stats.answered - S.session.stats.ok <= 1; if (S.chWon) (S.progress[id]._stages ??= {})[S.chStage] = Date.now(); }
    S.view = 'done'; if (!S.session.preview) saveProgress(id); sfx(S.session.challenge ? 'trumpet' : 'birds');
  } else if (S.step.intro) { saveProgress(S.session.deck.id); if (!twoTimes(S.step.card)) autoSpeak(); }      // fiche en deux temps : le mot est dit quand il paraît
  render();
  if (S.step?.activity?.listen) speak(S.step.card, S.session.deck.lang, { auto: true, say: S.step.activity.say });      // exercice d'écoute : le mot est dit dès l'affichage
}

function sentence(cl, lang, reveal) {
  return `<p class="sentence" lang="${lang}">${clozeParts(cl).map(p => (p.blank
    ? (reveal ? `<mark>${esc(p.text)}</mark>` : `<span class="gap" aria-label="…">${'&nbsp;'.repeat(Math.max(6, p.text.length + 2))}</span>`)
    : esc(p.text))).join('')}</p>`;
}

const listenBtn = card => `<button class="icon" data-action="speak" data-id="${card.id}" aria-label="${t('listen')}" title="${t('listen')}">${ICON.sound}</button>`;
// Registre : nom dans la langue de l'interface, et note (i) qui explique les sept registres à l'étudiant.
const regKey = r => 'reg_' + REGISTERS.indexOf(r);
const regName = r => (REGISTERS.includes(r) ? t(regKey(r)) : esc(r));
// Point (i) : une explication rangée derrière un rond « i », dans le coin supérieur droit de son encart ou de son titre. Ce qui est
// nécessaire pour agir reste écrit en clair ; le (i) ne porte que le détail et le pourquoi. Jamais dans un bouton : un bouton logé
// dans un bouton est inutilisable au clavier et avec un lecteur d'écran.
const infoNote = (text, about) => `<details class="infonote"><summary><span class="info" aria-hidden="true">i</span><span class="vh">${esc(t('moreAbout', about))}</span></summary><p class="infobox">${text}</p></details>`;
const regNote = c => `<details class="reginfo"><summary><span class="chip">${regName(c.register)}</span><span class="info" aria-hidden="true">i</span><span class="vh">${t('regWhat')}</span></summary>
  <div class="regbox"><p>${t('regIntro')}</p><dl>${REGISTERS.map(r => `<dt${r === c.register ? ' class="on"' : ''}>${t(regKey(r))}</dt><dd>${t(regKey(r) + 'Def')}</dd>`).join('')}</dl></div></details>`;
// « Aussi auxiliaire », « Aussi verbe » : l'autre nature du mot, avant le registre (ouvert, celui-ci prend toute la largeur).
const chips = c => `<div class="chips">${c.theme ? `<span class="chip theme">${esc(c.theme)}</span>` : ''}${alsoOf(c) ? `<span class="chip">${t('also_' + alsoOf(c))}</span>` : ''}${c.register ? regNote(c) : ''}</div>`;
// Image par forme : l'image de la forme que la question montre ou demande (a.nth) ; à défaut, la première.
const face = (c, a) => faceOf(c, a?.nth);
const illus = (c, a) => (face(c, a) ? `<img class="illus" src="${esc(face(c, a))}" alt="">` : '');
// Image du sens littéral d'une expression ou d'un proverbe (case cochée par l'enseignant) : elle montre ce que disent les
// mots, pas ce que l'expression veut dire. Elle aide à comprendre et à retenir le sens, mais elle montrerait aussi des mots
// de la réponse (les pommes de « tomber dans les pommes ») : visible à la découverte et dans le retour, jamais dans une
// question tant que l'étudiant n'a pas répondu (décision du 28 novembre 2026).
const literal = c => !!c && c.literal === true && !!c.image && canBeLiteral(kindOf(c));
// À la découverte d'un nom à deux formes, les deux images, dans l'ordre des deux formes.
const duo = (c, lang) => (c.image && faceOf(c, 1) !== c.image && formsOf(c, lang).length === 2 ? `<div class="twoforms"><img class="illus" src="${esc(c.image)}" alt=""><img class="illus" src="${esc(faceOf(c, 1))}" alt=""></div>` : illus(c));
// Faux ami et mots à ne pas confondre : la note de la fiche, à la découverte et dans le retour après une erreur, jamais
// pendant une question. L'étudiant ne lit jamais les mots « faux ami » : une icône « attention », puis une ligne par langue
// qu'il a dit parler (à la découverte, le signe seul : les lignes s'ouvrent au toucher). « En anglais, « actually » se traduit par « en fait ». » ; pour deux mots qui ont parfois le même sens,
// deux lignes, une par sens du mot de la fiche : « « L'Histoire » se dit « history » en anglais. », « « Une histoire »
// (pour enfants, par exemple) se dit « story ». ». Une ligne n'est pas montrée tant que son mot juste attend sa propre
// question dans la séance (règle des fuites entre fiches).
const FRIEND_LANGS = ['fr', 'en', 'es'];
const langWord = l => (FRIEND_LANGS.includes(l) ? t('lang_' + l) : l);
// Sur les pastilles (écran « Autres langues que je parle », réglages), chaque langue s'écrit dans la langue elle-même : l'étudiant
// y reconnaît la sienne quelle que soit la langue de l'interface, et le lecteur d'écran la prononce dans cette langue (attribut lang).
// Une langue écrite à la main par l'enseignant garde le nom qu'il a écrit. Les notes (« En anglais, … ») gardent langWord.
const OWN_NAMES = new Map([['fr', 'Français'], ['en', 'English'], ['es', 'Español']]);
const ownName = l => OWN_NAMES.get(l) ?? cap(l);
const ownLang = l => (OWN_NAMES.has(l) ? ` lang="${l}"` : '');
const fill = (key, ...parts) => esc(t(key, ...parts.map((_, i) => `\u0001${i}\u0002`))).replace(/\u0001(\d)\u0002/g, (m, i) => parts[+i] ?? '');
// Un signe « attention » au trait, aux angles ronds : ni plein ni carré.
const warnIcon = () => `<svg class="ffico" viewBox="0 0 24 24" role="img" aria-label="${esc(t('ffWarn'))}"><path d="M12 3.6c.8 0 1.5.4 1.9 1.1l7.2 12.4c.8 1.4-.2 3.2-1.9 3.2H4.8c-1.7 0-2.7-1.8-1.9-3.2L10.1 4.7c.4-.7 1.1-1.1 1.9-1.1z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M12 9.3v4.6" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><circle cx="12" cy="16.9" r="1.2" fill="currentColor"/></svg>`;
// « Une addition (en maths) » : le mot, puis sa précision entre parenthèses.
const senseParts = (text, word) => { const v = String(text || word || '').trim(), m = v.match(/^([^()]+?)\s*\(([^()]*)\)$/); return m ? [m[1], m[2].trim()] : [v, '']; };
// L'étudiant ne voit que les notes confirmées par l'enseignant (décision du 2 décembre 2026) : une note fausse apprendrait une chose fausse.
const friendsFor = card => (Array.isArray(card.falseFriend) ? card.falseFriend : []).filter(f => f.checked === true && friendReady(f) && S.langs.includes(f.lang));
// Nom d'une langue après « Compare avec » : « l'anglais », « le français » ; une langue écrite par l'enseignant reçoit « l' » ou
// « le » d'après sa première lettre, sauf devant « h », où l'appli ne devine pas (« une autre langue »).
function compareWith(langs) {
  if (langs.length !== 1) return t('ffCmpMany');
  const l = langs[0], ui = uiLang();
  if (FRIEND_LANGS.includes(l)) return t('ffCmp', t('ffArt_' + l));
  if (ui === 'en') return t('ffCmp', cap(l));
  if (ui !== 'fr' || /^h/i.test(l)) return t('ffCmpOther');
  return t('ffCmp', (/^[aeiouyàâäéèêëîïôöûü]/i.test(l) ? 'l’' : 'le ') + l);
}
// only : les seules entrées à écrire (retour après une confusion constatée) ; free : la ligne est écrite même si son mot juste
// attend encore une question (c'est alors la fiche de ce mot juste qui est à l'écran, avec sa réponse).
function friendNote(card, lang, folded = false, only = null, free = false) {
  const avoid = free ? null : S.session?.pending?.(card.id), span = (text, l) => `<span${FRIEND_LANGS.includes(l) ? ` lang="${l}"` : ''}>${esc(text)}</span>`;
  const own = text => `<b lang="${lang}">${esc(cap(text))}</b>`, gl = g => (g ? ` (${esc(g)})` : ''), langs = [];
  const notes = friendsFor(card).filter(f => !only || only.includes(f)).map(f => {
    const i = card.falseFriend.indexOf(f), name = esc(langWord(f.lang));
    let lines;
    if (f.partial) {
      const [h1, g1] = senseParts(f.same, card.word), [h2, g2] = senseParts(f.other, card.word);
      lines = [fill('ffSame', own(h1), gl(g1), span(f.word, f.lang), name), fill('ffOther', own(h2), gl(g2), span(f.alt, f.lang))];
    } else {
      if (avoid && (card.echoes?.ff?.[i] || []).some(id => avoid.has(id))) return null;
      lines = [fill('ffLine', name, span(f.word, f.lang), `<b lang="${lang}">${esc(f.right)}</b>`)];
    }
    langs.push(f.lang);
    return lines.join('<br>');
  }).filter(Boolean);
  if (!notes.length) return '';
  // Replié (découverte, et retour après une erreur sans confusion) : le signe et trois mots qui disent ce qu'il ouvre ; les
  // lignes s'ouvrent au toucher. Écrit en entier quand l'étudiant vient de confondre les deux mots.
  return folded ? `<details class="ffnote"><summary><span class="ffdot">${warnIcon()}</span><span class="fflabel">${esc(compareWith(langs))}</span></summary>${notes.map(x => `<p>${x}</p>`).join('')}</details>` : notes.map(x => `<p class="ffnote">${warnIcon()} ${x}</p>`).join('');
}
// Retour après une erreur (décision du 2 décembre 2026) : la note est écrite en entier seulement si l'étudiant vient d'écrire le
// mot confondu : le mot qui ressemble, sur la fiche qui porte la note ; ou le mot d'une fiche à note, sur la fiche de son mot
// juste (on demande « en fait », il écrit « actuellement »). Sinon la fiche garde son signe replié.
const ARTICLE = /^(?:(?:une|unos|unas|una|un|les|las|los|le|la|des|du|the|to|an|a|el)\s+|l['’]\s*)/i;      // un article entier, suivi d'une espace : jamais le début d'un mot (« addition », « tomate »)
const loose = x => String(x ?? '').normalize('NFC').toLowerCase().replace(/[’`´]/g, "'").replace(/\s+/g, ' ').trim().replace(ARTICLE, '');
function confusionNote(card, lang, typed) {
  const said = loose(typed);
  if (said) {
    const mine = friendsFor(card).filter(f => loose(f.word) === said || (f.partial && loose(f.alt) === said));
    if (mine.length) return friendNote(card, lang, false, mine) || friendNote(card, lang, true);
    for (const c of S.session?.deck?.cards || []) {
      if (c === card || !c.falseFriend || ![c.word, c.bare].some(w => loose(w) === said)) continue;
      const theirs = friendsFor(c).filter(f => !f.partial && (c.echoes?.ff?.[c.falseFriend.indexOf(f)] || []).includes(card.id));
      if (theirs.length) return friendNote(c, lang, false, theirs, true) + friendNote(card, lang, true);
    }
  }
  return friendNote(card, lang, true);
}
// « Autres langues que je parle » : demandé une fois, au début d'un paquet qui a de telles notes, avec les seules langues
// de ce paquet que l'étudiant n'a pas encore vues. La réponse reste sur l'appareil (réglages) et se change dans les réglages.
// Depuis le 3 décembre : la liste commence toujours par l'anglais, l'espagnol et le français (sauf la langue étudiée), pour que
// l'écran se lise comme complet ; la question n'est posée que si le paquet apporte au moins une langue pas encore demandée.
const COMMON_LANGS = ['en', 'es', 'fr'];
const langsToAsk = deck => {
  const fresh = deckLangs(deck, true).kept.filter(l => !S.langsAsked.includes(l));      // huit langues au plus par paquet (deck.js)
  if (!fresh.length) return [];
  const common = COMMON_LANGS.filter(l => l !== deck.lang && !S.langsAsked.includes(l));
  return [...common, ...fresh.filter(l => !common.includes(l))];
};
// Ouvre la question si ce paquet a des langues que l'étudiant n'a pas encore vues ; « then » dit où reprendre ensuite.
function askLangs(deck, then) {
  const list = langsToAsk(deck); if (!list.length) return false;
  const help = helpFor(deck);
  S.langsFor = { id: deck.id, ...then, list, pick: list.filter(l => l === help || S.langs.includes(l)), none: S.langsOther }; S.view = 'langs'; S.notice = null; S.session = null; window.scrollTo?.(0, 0); render();
  return true;
}
function langsView() {
  const L = S.langsFor;
  return `<button class="link" data-action="home">← ${t('back')}</button>
    <h1 id="lgh" tabindex="-1">${t('lgTitle')}</h1>
    <p class="banner say">${t('lgLead')}</p>
    <ul class="placelist" aria-labelledby="lgh">${L.list.map(l => `<li><button type="button" class="pick" data-action="lang-pick" data-value="${esc(l)}" aria-pressed="${L.pick.includes(l)}"${ownLang(l)}>${esc(ownName(l))}</button></li>`).join('')}<li><button type="button" class="pick" data-action="lang-none" aria-pressed="${!!L.none}">${t('lgOther')}</button></li></ul>
    <div class="stack"><button class="primary" data-action="lang-go">${t('next')}</button></div>`;
}
// Image d'appui, plus petite : partout où l'indice donné est le sens du mot, l'image l'accompagne.
const pic = (c, a) => (face(c, a) ? `<img class="illus mid" src="${esc(face(c, a))}" alt="">` : '');
// Phrase avec le mot étudié en gras.
const boldIn = (text, cloze, lang) => `<span lang="${lang}">${cloze ? clozeParts(cloze).map(p => (p.blank ? `<b class="target">${esc(p.text)}</b>` : esc(p.text))).join('') : esc(text)}</span>`;

// Sens de la fiche : définition en langue apprise, puis traduction dans la langue d'aide si elle existe.
function sense(card, lang, cls = 'def') {
  const h = S.session.deck.help, g = card.definition ? gloss(card, h) : '', hl = h && h !== '*' ? h : '';
  if (g && meaning(card, h) === g) return `<p class="${cls}" lang="${hl}">${esc(g)}</p><p class="gloss" lang="${lang}">${esc(capDef(card.definition))}</p>`;      // la langue de l'étudiant d'abord
  return `<p class="${cls}" lang="${card.definition ? lang : (h && h !== '*' ? h : '')}">${esc(meaning(card, h))}</p>${g ? `<p class="gloss"${h !== '*' ? ` lang="${h}"` : ''}>${esc(g)}</p>` : ''}`;
}

// Fiche de découverte en deux temps (décision du 15 décembre 2026) : le sens d'abord (image, définition, traduction),
// puis le mot, son son et l'exemple, au toucher de « Voir le mot ». Rien n'est à deviner : on montre le sens avant la
// forme parce que c'est dans ce sens-là qu'il faudra retrouver le mot pour l'écrire (Griffin et Harley, 1996), parce que
// l'image et la définition sont ainsi vraiment regardées, et parce que le court moment où l'on connaît le sens sans le
// mot éveille la curiosité (Kang et al., 2009). Tous les niveaux : en A1, l'image vient d'abord (texte après l'image).
// Une fiche sans image, sans définition ni traduction n'a pas de sens à montrer seul : elle s'affiche d'un coup.
const twoTimes = card => !!(face(card) || card.definition || gloss(card, S.session?.deck.help));
// La fiche précédente se rouvre sous la nouvelle, sans revenir en arrière dans la séance : rien n'est noté deux fois.
function prevCard(lang) {
  const P = S.prevIntro; if (!P?.card || P.card.id === S.step?.card?.id) return ''; const c = P.card;
  return `<details class="more"><summary>${t('prevCard')}</summary><p><b lang="${lang}">${esc(c.word)}</b></p>${sense(c, lang)}${c.examples[P.ex || 0] ? `<p class="example" lang="${lang}">${esc(c.examples[P.ex || 0])}</p>` : ''}</details>`;
}
function introView(card, lang, ex = 0) {
  const shown = card.examples[Number.isInteger(ex) ? ex : 0] ?? card.examples[0];      // la première phrase, sauf fuite vers un mot attendu (session.js)
  if (twoTimes(card) && !S.wordShown) return `<div class="card study intro sense-first" style="--th:${hue(card.theme)}">
    <p class="kicker">${t('newCard')}</p>
    ${duo(card, lang)}
    ${sense(card, lang)}
    <button class="primary" data-action="showword" autofocus>${t('showWord')}</button>
  </div>`;
  return `<div class="card study intro" style="--th:${hue(card.theme)}">
    <p class="kicker">${t('newCard')}</p>
    ${duo(card, lang)}
    <h2 class="word" lang="${lang}">${esc(card.word)} ${listenBtn(card)}</h2>
    ${card.ipa ? `<p class="ipa">${esc(card.ipa)}</p>` : ''}
    ${chips(card)}
    ${sense(card, lang)}
    ${friendNote(card, lang, true)}
    ${shown ? `<p class="example" lang="${lang}">${esc(shown)}</p>` : ''}
    <button class="primary" data-action="next" autofocus>${t('gotIt')}</button>${prevCard(lang)}
  </div>`;
}

function activityView(step, lang) {
  const { card, activity: a } = step, fb = S.feedback, L = S.local || {};
  if (a.type === 'match') return matchView(step, lang);
  if (a.type === 'bank') return bankView(step, lang);
  const skip = `<button type="button" class="link" data-action="skip">${t('dontKnow')}</button>`;
  // Après la réponse, l'exercice d'orthographe ne laisse à l'écran que la bonne forme : une faute qu'on relit s'imprime.
  const options = () => `<div class="options">${a.options.map((o, i) => {
    const cls = fb ? (o === a.answer ? 'right' : o === fb.chosen ? 'wrong' : '') : '';
    const mark = cls === 'right' ? ' <span class="mark">✓</span>' : cls === 'wrong' ? ' <span class="mark">✗</span>' : '';
    if (a.pics && a.options.every(x => Object.hasOwn(a.pics, x) && a.pics[x])) return `<button class="option pic ${cls}" data-action="choose" data-i="${i}" ${fb ? 'disabled' : ''} aria-label="${esc(o)}"><kbd>${i + 1}</kbd><img src="${esc(a.pics[o])}" alt=""><span class="cap${fb ? ' on' : ''}" lang="${lang}">${esc(o)}</span>${mark}</button>`;
    return `<button class="option ${cls}" data-action="choose" data-i="${i}" ${fb ? 'disabled' : ''} lang="${lang}"><kbd>${i + 1}</kbd> ${esc(o)}${mark}</button>`;
  }).join('')}</div>${fb ? '' : skip}`;
  // Écoute : un gros bouton pour réentendre le mot, et une sortie pour qui ne peut pas écouter maintenant.
  const ear = `<p class="earrow"><button type="button" class="earbtn" data-action="speak" data-id="${card.id}" aria-label="${t('listenAgain')}">${ICON.sound} <span>${t('listenAgain')}</span></button></p>`;
  const quiet = fb ? '' : `<button type="button" class="link" data-action="cant-listen">${t('cantListen')}</button>`;
  const selfRow = `<p class="askline">${t(a.type === 'speak' ? 'selfSpeak' : a.type === 'recall' ? 'selfRecall' : 'selfSentence')}</p><div class="row felt"><button class="primary" data-action="self" data-v="good">${t('selfGood')}</button><button class="secondary" data-action="self" data-v="again">${t('selfAgain')}</button></div>
    ${a.type === 'recall' ? '' : `<button type="button" class="link" data-action="self-retry">${t(a.type === 'speak' ? 'speakRetry' : 'sentenceRetry')}</button>`}`;
  // Rappel de tête : l'étudiant cherche d'abord sa réponse, les choix n'arrivent qu'ensuite pour la vérifier.
  // Choisir le sens d'un mot montré (qcm) : c'est le sens qu'on cherche de tête, pas le mot.
  const gate = () => `<div class="gate"><p>${t(a.type === 'qcm' ? 'gateSense' : 'gateWord')}</p>
    <div class="row"><button class="primary" data-action="reveal" autofocus>${t('reveal')}</button>${skip}</div></div>`;
  const choice = () => (a.gated && !S.gate && !fb ? gate() : options());
  // veil : image littérale, jamais dans le corps d'une question (qIllus, qPic : les images d'une question). Après la réponse,
  // elle revient dans la fiche du retour seulement : la remontrer aussi ici ferait sauter l'écran de la hauteur de l'image.
  const veil = literal(card), qPic = () => (veil ? '' : pic(card, a)), qIllus = () => (!veil && cueImage(card, step) ? illus(card, a) : '');
  // Pas d'image quand il faut retrouver le MOT (décision du 16 décembre 2026). Une image montrée pendant la recherche, qui
  // souffle la réponse, fait moins bien retenir les mots, même quand elle n'en donne qu'une partie, et les élèves ne s'en
  // rendent pas compte ; montrée APRÈS la tentative, elle ne nuit pas (van den Broek et al., 2021, trois expériences en classe).
  // L'image reste donc sur la fiche de découverte et dans le retour, après la réponse. Elle reste aussi quand le mot est déjà
  // à l'écran (dire la phrase, en écrire une, la remettre en ordre) : là, elle ne souffle rien.
  const hint = `<div class="hint"><span class="tag">${t('hint')}</span>${face(card, a) && !veil && cueImage(card, step) ? `<img class="hintimg" src="${esc(face(card, a))}" alt="">` : ''}${sense(card, lang, 'hintdef')}</div>`;
  let body;
  if (a.type === 'qcm') body = `<p class="question">${t('qMeaning')}</p><h2 class="word" lang="${lang}">${esc(card.bare)} ${listenBtn(card)}</h2>${choice()}`;
  else if (a.type === 'listen') body = `<p class="question">${t('qListen')}</p>${ear}${fb ? `<h2 class="word" lang="${lang}">${esc(card.bare)}</h2>` : ''}${options()}${quiet}`;
  else if (a.type === 'speak') {
    // Oral : l'étudiant dit la phrase entière, qu'il a sous les yeux ; il écoute ensuite le modèle, compare avec sa voix,
    // puis répète en même temps que la voix (shadowing). Tout porte sur la même phrase, du début au retour.
    const can = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder) && !L.noMic, phrase = `<p class="saythis">${boldIn(a.model, a.cloze, lang)}</p>`;
    body = !L.phase && !fb ? `<p class="question">${t('qSpeak')}</p>${qPic()}${phrase}
        <div class="stack">${L.recording ? `<button class="primary rec on" data-action="rec-stop">${ICON.stop} ${t('recStop')}</button>` : `${can ? `<button class="primary rec" data-action="rec-start">${ICON.mic} ${t('recStart')}</button>` : ''}<button class="${can ? 'secondary' : 'primary'}" data-action="reveal-self">${t('saidIt')}</button>`}</div>
        ${L.recording ? `<p class="again" role="status">${t('recOn')}</p>` : `<p class="sethint oral">${t(can ? 'recHint' : 'noRecHint')}</p>`}${quiet}`
      : `<p class="question">${t('qSpeakCheck')}</p>${pic(card, a)}${phrase}
        <ol class="steps">
          <li><span class="meta">${t('stepModel')}</span><button type="button" class="secondary" data-action="say-sentence">${ICON.sound} ${t('hearModel')}</button></li>
          ${L.rec ? `<li><span class="meta">${t('stepMine')}</span><audio controls src="${esc(L.rec)}"></audio></li>` : ''}
          <li><span class="meta">${t('shadowHow')}</span><button type="button" class="secondary" data-action="shadow">${ICON.play} ${t('shadowGo')}</button></li>
        </ol>
        ${fb ? '' : selfRow}`;
  } else if (a.type === 'recall') {
    // Rappel de tête : dernier recours quand la fiche ne peut être ni choisie parmi des mots de sa catégorie, ni écrite.
    body = !L.phase && !fb ? `<p class="question">${t('qRecall')}</p>${qIllus()}${sense(card, lang, 'def big')}
        <div class="row"><button class="primary" data-action="reveal-self">${t('seeAnswer')}</button>${skip}</div>`
      : `<p class="question">${t('qRecallCheck')}</p>${pic(card, a)}<h2 class="word" lang="${lang}">${esc(card.bare)} ${listenBtn(card)}</h2>${sense(card, lang)}${fb ? '' : selfRow}`;
  } else if (a.type === 'sentence') {
    // Phrase libre : l'étudiant compose sa phrase, puis la compare aux phrases modèles et se juge lui-même.
    body = !L.phase && !fb ? `<p class="question">${t('qSentence')}</p>${qPic()}<h2 class="word" lang="${lang}">${esc(card.bare)} ${listenBtn(card)}</h2>${sense(card, lang)}
        <label class="mysentence">${t('mySentence')}<textarea name="mine" rows="2" lang="${lang}" autocomplete="off" autocapitalize="sentences" spellcheck="false" data-keep="mine">${esc(L.mine || '')}</textarea></label>
        ${keyRow(S.session.deck, lang)}
        <div class="row"><button class="primary" data-action="reveal-self">${t('seeModel')}</button>${skip}</div>`
      : `<p class="question">${t('qSentenceCheck')}</p>${L.mine ? `<p class="mine"><span class="meta">${t('yours')}</span><span lang="${lang}">${esc(L.mine)}</span></p>` : ''}
        <ul class="models">${a.models.map((m, i) => `<li><button type="button" class="icon small" data-action="say-model" data-i="${i}" aria-label="${t('listen')}">${ICON.sound}</button> ${boldIn(m, a.modelClozes?.[i], lang)}</li>`).join('')}</ul>
        ${fb ? '' : selfRow}`;
  }
  else if (a.type === 'qcm-rev') body = `<p class="question">${t('qWord')}</p>${qIllus()}${sense(card, lang, 'def big')}${choice()}`;
  else if (a.type === 'cloze-choice') body = `<p class="question">${t('qCloze')}</p>${sentence(a.cloze, lang, !!fb)}${hint}${choice()}`;
  else if (a.type === 'situation') body = `<p class="question">${t('qSituation')}</p>${qIllus()}<p class="situation">${esc(a.situation)}</p>${options()}`;
  else if (a.type === 'order') {
    const picked = L.picked || [], lock = L.lock || 0, by = k => a.chunks.find(c => c.k === k);
    // Dans la phrase en construction, le premier morceau reçoit sa majuscule et la ponctuation s'ajoute toute seule :
    // les morceaux à choisir, eux, ne donnent aucun indice sur le début ni sur la fin.
    const up = x => x.charAt(0).toUpperCase() + x.slice(1);
    const chip = (c, fixed, first) => `<button type="button" class="chunk${fixed ? ' locked' : ''}" data-action="chunk" data-k="${c.k}" lang="${lang}" ${fb || fixed ? 'disabled' : ''}>${esc(first ? up(c.text) : c.text)}</button>`;
    const punct = x => (x ? `<span class="punct" lang="${lang}">${esc(x)}</span>` : '');
    body = `<p class="question">${t('qOrder')}</p>${qPic()}
      <div class="line" data-zone="line" role="group" aria-label="${t('yourSentence')}">${fb ? `<span lang="${lang}">${esc(a.answer)}</span>` : picked.length ? punct(a.lead) + picked.map((k, i) => chip(by(k), i < lock, i === 0)).join('') + punct(a.tail) : `<span class="placeholder">${t('tapWords')}</span>`}</div>
      ${fb ? '' : `<div class="bank" data-zone="bank">${a.chunks.filter(c => !picked.includes(c.k)).map(c => chip(c)).join('')}</div>
      ${L.again ? `<p class="again" role="status">${t('orderAgain')}</p>` : ''}
      <div class="row"><button class="primary" data-action="check-order" ${picked.length === a.chunks.length ? '' : 'disabled'}>${t('validate')}</button>${skip}</div>`}`;
  } else {
    // Réponse courte écrite : un mot ou une expression. L'aide dépend du niveau du paquet ; la forme exacte est exigée partout (voir judge).
    // La ligne « Aide » est AU-DESSUS du champ : sur un téléphone, le clavier cache ce qui est sous le champ actif, jamais ce qui
    // est au-dessus (simulation du 3 décembre 2026 : sous les touches d'accents, elle était cachée sur un grand et un petit écran).
    // Le message du second essai suit la même règle : au-dessus du champ, jamais sous les touches d'accents.
    // Mot en deux morceaux (a.parts ; session.js, SPLIT_FIELDS). Variante A : un champ par morceau, côte à côte, chacun avec son
    // libellé ; « Entrée » dans le premier passe au second (voir l'écoute du clavier, plus bas). Variante B : le champ habituel,
    // où les deux morceaux s'écrivent à la suite ; deux marques dans le champ vide rappellent qu'il y a deux morceaux.
    const pair = !!a.parts && SPLIT_FIELDS === 2, wordy = pair && a.parts.some(x => String(x.answer || '').trim().split(/\s+/).length > 1);      // « not only … but also » : un morceau de plusieurs mots n'est pas « un mot »
    const typed = `<form class="typed${pair ? ' split' : ''}" data-submit="typed">
      ${a.hint && !fb ? `<p class="helpline" id="helpline"><span class="tag">${t('hintLabel')}</span> <span>${a.aid ? `<span class="vh">${t(a.aid === 'opening' ? 'aidOpening' : 'aidInitials', String(a.hint).trim().split(/\s+/).length)} </span>` : ''}<span class="letters" lang="${lang}">${esc(a.hint)}</span></span></p>` : ''}
      ${L.again && !fb ? `<p class="again" id="againline" role="status">${againText(L)}</p>` : ''}
      ${pair ? `<p class="vh" id="pairstatus" role="status" aria-live="polite"></p><div class="pair">${[0, 1].map(i => `<label${L.again && !fb && L.part === i ? ' class="fixlab"' : ''}>${t((i ? 'part2' : 'part1') + (wordy ? 'w' : ''))} <input name="${i ? 'answer2' : 'answer'}" maxlength="200" lang="${lang}" enterkeyhint="${i ? 'done' : 'next'}" aria-required="true" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" ${!fb && (a.hint || (L.again && L.part === i)) ? `aria-describedby="${[L.again && L.part === i ? 'againline' : '', a.hint ? 'helpline' : ''].filter(Boolean).join(' ')}" ` : ''}${fb ? `disabled value="${esc(fb.typedParts?.[i] ?? '')}"` : `${i === (L.part === 1 ? 1 : 0) ? 'autofocus ' : ''}${L.again && L.part === i ? 'class="fix" aria-invalid="true" ' : ''}value="${esc(L.values?.[i] || '')}"`}></label>`).join('')}</div>`
      : `<label>${t('answerLabel')} <input name="answer" maxlength="200" lang="${lang}" ${a.type === 'number' ? 'inputmode="numeric"' : ''} ${a.parts ? 'placeholder="…  …" ' : ''}autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" ${a.hint && !fb ? 'aria-describedby="helpline" ' : ''}${fb ? `disabled value="${esc(fb.typed ?? '')}"` : `autofocus value="${esc(L.value || '')}"`}></label>`}
      ${fb || a.type === 'number' ? '' : keyRow(S.session.deck, lang)}
      ${fb ? '' : `<div class="row"><button class="primary">${t('validate')}</button>${skip}</div>`}</form>`;
    if (a.type === 'cloze-type') body = `<p class="question">${t(canBeLiteral(a.kind) || a.wide ? 'qClozeLong' : 'qClozeType')}</p>${sentence(a.cloze, lang, !!fb)}${hint}${typed}`;
    else if (a.type === 'listen-type') body = `<p class="question">${t('qListenType')}</p>${ear}${typed}${quiet}`;
    else if (a.type === 'situation-type') body = `<p class="question">${t('qSitType')}</p>${qIllus()}<p class="situation">${esc(a.situation)}</p>${sentence(a.cloze, lang, !!fb)}${typed}`;
    else if (a.type === 'type') body = `<p class="question">${a.ask === 'm' || a.ask === 'f' ? t(a.art ? 'qTypeArtAsk' : 'qTypeAsk', `<b class="formword">${t('ask_' + a.ask)}</b>`) : t(a.situation ? 'qSitType' : a.art ? 'qTypeArt' : a.kind === 'proverbe' ? 'qTypeProverb' : a.kind === 'expression' ? 'qTypeExpr' : a.kind === 'formule' ? 'qTypeLine' : 'qType')}</p>${qIllus()}${a.situation ? `<p class="situation">${esc(a.situation)}</p>` : sense(card, lang, 'def big')}${typed}`;
    else body = `<p class="question">${t('qNumber')}</p><h2 class="word" lang="${lang}">${esc(card.bare)} ${listenBtn(card)}</h2>${typed}`;
  }
  // Second essai d'une réponse écrite (classe « second ») : sur un petit écran, le bloc « Sens » se replie pour que la phrase reste visible (app.css).
  return `<div class="card study${L.again && !fb && a.accepted ? ' second' : ''}" style="--th:${hue(card.theme)}">${body}</div>${fb ? feedbackView(step, lang) : ''}`;
}

// Défi d'étape : associer chaque mot à son sens. Sans chronomètre : la vitesse pousserait à deviner.
function matchView(step, lang) {
  const a = step.activity, L = S.local || {}, done = L.done || [];
  const tile = (p, side) => {
    const ok = done.includes(p.id), sel = L.sel?.side === side && L.sel.id === p.id, bad = (L.bad || []).includes(side + p.id), left = !!p.spare && done.length === a.left.length;      // le sens en trop, une fois tous les mots associés
    return `<button type="button" class="tile${ok ? ' ok' : ''}${sel ? ' sel' : ''}${bad ? ' bad' : ''}${left ? ' spare' : ''}" data-action="match" data-side="${side}" data-id="${esc(p.id)}" aria-pressed="${sel}" ${ok || left ? 'disabled' : ''} ${side === 'l' ? `lang="${lang}"` : ''}>${esc(side === 'l' ? p.word : p.meaning)}${ok ? ' <span class="mark">✓</span>' : bad ? ' <span class="mark">✗</span>' : left ? ` <span class="vh">(${t('spareLeft')})</span>` : ''}</button>`;
  };
  return `<div class="card study" style="--th:${hue(step.card.theme)}"><p class="question">${t('qMatch')}${a.spare ? ' ' + t('qMatchSpare') : ''}</p>
    <div class="matchgrid"><div>${a.left.map(p => tile(p, 'l')).join('')}</div><div>${a.right.map(p => tile(p, 'r')).join('')}</div></div></div>${S.feedback ? feedbackView(step, lang) : ''}`;
}

// Défi d'étape : compléter plusieurs phrases avec une banque de mots commune (deux mots sont en trop).
function bankView(step, lang) {
  const a = step.activity, fb = S.feedback, L = S.local || {}, fill = L.fill || a.items.map(() => null), cur = L.cur ?? 0;
  // Premier essai sans indice : il faut lire la phrase. Si une phrase est manquée, son indice de sens (image, traduction)
  // apparaît et l'étudiant réessaie une fois : un mot manquant contestable ne coûte donc jamais la réponse.
  const kept = L.kept || [];
  const cue = it => { const c = S.session.deck.byId[it.id]; return `<span class="cue" lang="">${c.image && !literal(c) ? `<img src="${esc(c.image)}" alt="">` : ''}${esc(gloss(c, S.session.deck.help) || meaning(c, S.session.deck.help))}</span>`; };
  const rows = a.items.map((it, i) => `<li>${fb ? `<button type="button" class="icon small" data-action="say-line" data-i="${i}" aria-label="${t('listen')}">${ICON.sound}</button> ` : ''}${clozeParts(it.cloze).map(p => (!p.blank ? esc(p.text)
    : fb ? `<mark>${esc(p.text)}</mark> <span class="mark">${(L.missed || []).includes(it.id) ? '✗' : '✓'}</span>`
      : `<button type="button" class="slot${i === cur ? ' cur' : ''}" data-action="bank-gap" data-i="${i}" aria-label="${t('gapN', i + 1)}" ${kept.includes(i) ? 'disabled' : ''}>${fill[i] === null ? '&nbsp;'.repeat(9) : esc(a.bank[fill[i]])}</button>`)).join('')}${fb || (L.cue || []).includes(i) ? cue(it) : ''}</li>`).join('');
  return `<div class="card study" style="--th:${hue(step.card.theme)}"><p class="question">${t('qBank')}</p>
    <ol class="banklist" lang="${lang}">${rows}</ol>
    ${L.again && !fb ? `<p class="again" role="status">${t('bankAgain')}</p>` : ''}
    ${fb ? '' : `<div class="bank">${a.bank.map((w, k) => `<button type="button" class="chunk" data-action="bank-word" data-k="${k}" lang="${lang}" ${fill.includes(k) ? 'disabled' : ''}>${esc(w)}</button>`).join('')}</div>
    <div class="row"><button class="primary" data-action="check-bank" ${fill.includes(null) ? 'disabled' : ''}>${t('validate')}</button></div>`}</div>${fb ? feedbackView(step, lang) : ''}`;
}

// Après une erreur, la bonne réponse reste à l'écran jusqu'au toucher de « Continuer », qui ne répond qu'au bout de trois secondes
// (Pashler et al. 2005 affichaient la bonne réponse cinq secondes ; aucune étude lue ne compare des durées en vocabulaire : choix de conception).
const HOLD_MS = 2000;      // deux secondes (28 novembre 2026) : une garde contre le toucher réflexe ; la fiche reste jusqu'au toucher
const holdLeft = () => { const l = (S.feedback?.holdUntil || 0) - Date.now(); return l > 0 && l <= HOLD_MS ? l : 0; };      // borné : une horloge qui recule ne bloque rien
const held = () => holdLeft() > 0;
let holdTimer = 0;
function holdRelease() {
  clearTimeout(holdTimer);
  const left = holdLeft();
  if (left > 0 && S.view === 'session') holdTimer = setTimeout(() => { const b = app.querySelector('.hold[aria-disabled]'); if (b) { b.removeAttribute('aria-disabled'); b.removeAttribute('style'); b.classList.remove('hold'); } }, left + 30);
}
const nextBtn = () => { const left = holdLeft(); return `<button class="primary${left > 0 ? ' hold' : ''}" data-action="next"${left > 0 ? ` aria-disabled="true" style="--hold:${HOLD_MS}ms;--held:${left - HOLD_MS}ms"` : ''} autofocus>${t('next')}</button>`; };
function feedbackView(step, lang) {
  const { card, activity: a } = step, fb = S.feedback, s = S.session, help = s.deck.help;
  // Positionnement : seule une réussite du premier coup est une preuve (Placement.answer). Une réussite au second essai
  // (lettre, article, préposition) reçoit donc le même retour qu'un mot à apprendre : l'écran ne dit jamais « Prouvé ! »
  // d'un mot qui n'est pas enregistré comme prouvé.
  const plc = !!s.placement, proved = fb.ok && !fb.assisted, title = plc ? t(proved ? 'plcYes' : 'plcNo') : fb.ok && fb.assisted && a.aided ? t('okAided') : fb.ok ? t(['ok1', 'ok2', 'ok3'][fb.n % 3]) : a.multi ? t('almost') : t('no');
  if (a.multi) {
    const missed = (S.local?.missed || S.local?.errors || []).map(id => s.deck.byId[id]);
    return `<div class="card feedback ${fb.ok ? 'good' : 'soft'}" role="status" aria-live="polite"><h3>${title}</h3>
      ${missed.length ? `<p>${t('toReview')}</p><ul class="missed">${missed.map(c => `<li><b lang="${lang}">${esc(c.bare)}</b>${colon()} ${esc(meaning(c, help))}</li>`).join('')}</ul>` : ''}
      <button class="primary" data-action="next" autofocus>${t('next')}</button></div>`;
  }
  // Un retour qui explique : ce que voulait dire la réponse choisie, ou les lettres sur lesquelles on s'est trompé.
  const other = !fb.ok && fb.chosen && a.from?.[fb.chosen] ? s.deck.byId[a.from[fb.chosen]] : null;
  const explain = !other ? '' : a.type === 'qcm' || a.type === 'listen' ? t('exMeaning', other.bare) : a.type === 'situation' ? t('exSituation', other.bare) : t('exWord', fb.chosen, meaning(other, help));
  const note = ['article', 'form', 'variant', 'open'].includes(fb.note) ? t({ article: 'noteArticle', form: 'noteForm', variant: 'noteVariant', open: 'noteOpen' }[fb.note], fb.shown) : '';
  // Réponse écrite à une lettre ou à un accent près, manquée au second essai : on montre l'endroit de l'écart dans la bonne orthographe.
  let sp = null;
  if (typeof a.answer === 'string' && fb.typed && fb.near && a.answer.length === a.answer.toLowerCase().length) { const d = diffParts(a.answer.toLowerCase(), fb.typed.trim().toLowerCase()), i = d[0].length, j = i + d[1].length; sp = [a.answer.slice(0, i), a.answer.slice(i, j), a.answer.slice(j)]; }
  const ex = a.type === 'order' ? '' : a.type === 'speak' ? a.model : fbExamples(card, a, fb, 1)[0] || '';
  const move = fb.retry || plc ? '' : fb.boxAfter > fb.boxBefore ? t('boxUp', fb.boxAfter) : fb.boxAfter < fb.boxBefore ? t('boxDown', fb.boxAfter) : '';
  const when = s.challenge || plc || fb.ask ? '' : fb.ok && !fb.retry ? t('nextIn', Math.max(1, fb.days)) : '';
  const wins = plc ? (proved ? [t('plcJoined')] : []) : [fb.joined ? t('joined') : '', fb.tamed ? t('tamed', card.word, s.tamed.length, s.today.length) : '',
    fb.ok && [3, 5, 10].includes(s.stats.streak) ? t('streak', s.stats.streak) : ''].filter(Boolean);
  // Après une erreur, l'étudiant réétudie la fiche : le verdict (avec ce qui a été confondu, ou la lettre qui diffère), puis la fiche
  // complète (le mot avec son image et sa voix, son sens mis en avant, un ou deux exemples où le mot est en gras), puis « Continuer ».
  // Un mot n'est jamais montré sans son sens ni ses exemples : sans eux, il n'y aurait rien à étudier pendant l'attente.
  // Ni phrase d'humour, ni recopie, ni second éléphanteau : celui de la barre réagit déjà.
  const same = sp && a.answer.toLowerCase() === String(card.word).toLowerCase(), marked = sp ? `${esc(sp[0])}<mark>${esc(sp[1])}</mark>${esc(sp[2])}` : '';
  // Unité longue ratée : les mots manqués sont marqués dans le mot de la fiche, sans un mot de plus à l'écran (décision du
  // 3 décembre 2026). La bonne réponse de la question (forme de la phrase, ou mot de la fiche) et le mot de la fiche ont le
  // même nombre de mots : sinon rien n'est marqué, plutôt que de marquer au mauvais endroit.
  const cardWords = String(card.word).trim().split(/\s+/);
  const misses = !fb.ok && !sp && fb.typed && typeof a.answer === 'string' && canBeLiteral(kindOf(card)) ? wordMisses(a.answer, fb.typed) : null;
  // Tout autre mot raté : les lettres à revoir sont marquées de la même façon (« montrer où est la faute », décision du
  // 3 décembre 2026), seulement quand la bonne réponse se retrouve telle quelle dans le mot de la fiche (le mot entier, ou
  // l'une de ses deux formes) : une forme conjuguée de la phrase ne se marque pas dans l'infinitif.
  const letters = () => {
    if (fb.ok || sp || misses || !fb.typed || typeof a.answer !== 'string') return '';
    const W = String(card.word).normalize('NFC'), ans = a.answer.normalize('NFC'), at = W.toLowerCase().indexOf(ans.toLowerCase()), end = at + ans.length, edge = c => !c || !/[\p{L}\p{N}]/u.test(c);      // même forme (NFC) que letterMisses : les marques tombent sur les bonnes lettres
    if (at < 0 || W.length !== W.toLowerCase().length || !edge(W[at - 1]) || !edge(W[end])) return '';
    const m = letterMisses(W.slice(at, end), fb.typed); if (!m) return '';
    let out = '', open = false; [...W.slice(at, end)].forEach((c, i) => { if (!!m[i] !== open) { out += open ? '</mark>' : '<mark>'; open = !open; } out += esc(c); });
    return esc(W.slice(0, at)) + out + (open ? '</mark>' : '') + esc(W.slice(end));
  };
  const recapWord = misses && misses.length === cardWords.length ? cardWords.map((w, i) => (misses[i] ? `<mark>${esc(w)}</mark>` : esc(w))).join(' ') : letters() || esc(card.word);
  if (!fb.ok && !plc) {
    const flat = x => String(x).replace(/[’`´]/g, "'");
    const exs = fbExamples(card, a, fb, ['A1', 'A2'].includes(s.deck.level) ? 1 : 2);      // une seule phrase en A1 et A2 (moins à lire), deux ensuite
    const complete = !!meaning(card, help) && exs.length > 0;
    return `<div class="card feedback soft miss" role="status" aria-live="polite">
    <div class="verdict"><h3>${title}</h3>${complete ? `<p class="todo">${t('studyAgain')}</p>` : ''}${step.item?.final && s.planned ? `<p class="todo">${t('finalMiss')}</p>` : ''}
      ${explain ? `<p class="explain">${esc(explain)}</p>` : ''}${note ? `<p class="explain">${esc(note)}</p>` : ''}
      ${sp && !same ? `<p class="spelling" lang="${lang}">${marked}</p>` : ''}</div>
    <div class="fiche">
      <p class="recap${same ? ' spelling' : ''}">${face(card, a) ? `<img class="recapimg" src="${esc(face(card, a))}" alt="">` : ''}<b lang="${lang}">${same ? marked : recapWord}</b> ${listenBtn(card)}</p>
      ${meaning(card, help) ? sense(card, lang, 'def fichedef') : ''}
      ${confusionNote(card, lang, fb.typed)}
      ${exs.map(e => `<p class="example">${boldIn(e, card.clozes.find(c => c.text === flat(e)), lang)}</p>`).join('')}</div>
    ${nextBtn()}
  </div>`;
  }
  return `<div class="card feedback ${fb.ok && (!plc || proved) ? 'good' : 'soft'}" role="status" aria-live="polite">
    <h3>${title}</h3>
    ${wins.length ? `<p class="win">${mascot(44, 'joy', Math.max(1, fb.boxAfter))}<span>${wins.map(esc).join('<br>')}</span></p>` : ''}
    ${proved || !plc ? '' : `<p class="explain">${t('plcLater')}</p>`}
    ${explain ? `<p class="explain">${esc(explain)}</p>` : ''}
    ${note ? `<p class="explain">${esc(note)}</p>` : ''}
    ${sp ? `<p class="spelling" lang="${lang}">${esc(sp[0])}<mark>${esc(sp[1])}</mark>${esc(sp[2])}</p>` : ''}
    <p class="recap">${face(card, a) ? `<img class="recapimg" src="${esc(face(card, a))}" alt="">` : ''}<b lang="${lang}">${esc(card.word)}</b> ${listenBtn(card)}</p>
    ${sense(card, lang, 'recapdef')}
    ${ex ? `<p class="example" lang="${lang}"><span class="meta">${t('example')}${colon()}</span> ${esc(ex)}</p>` : ''}
    <p class="meta">${[move, when].filter(Boolean).join(' ')}</p>
    ${fb.ask ? `<p class="askline">${t('askFelt')}</p><div class="row felt"><button class="primary" data-action="felt" data-v="easy" autofocus>${t('easy')}</button>
      <button class="secondary" data-action="felt" data-v="hard">${t('hesitated')}</button>${a.options ? `<button class="secondary" data-action="felt" data-v="lucky">${t('lucky')}</button>` : ''}</div>`
      : `<button class="primary" data-action="next" autofocus>${t('next')}</button>`}
  </div>`;
}

// Phrases d'un retour (« ancrer puis varier ») : tant que le mot est en boîte 1, avant ou après la réponse, la première phrase et
// elle seule ; ensuite, dans l'ordre de cette rencontre, d'abord une phrase qui n'est pas déjà à l'écran.
// Fuites entre fiches : une phrase qui contient le mot d'une fiche encore attendue dans la séance passe après les autres.
function fbExamples(card, a, fb, n) {
  const all = card.examples.map((_, i) => i), avoid = S.session?.pending?.(card.id) || null, text = i => card.examples[i];
  if (Math.min(fb.boxBefore || 1, fb.boxAfter || 1) <= ANCHOR_BOX) {
    // La phrase d'ancrage : la première, ou celle de la découverte quand la première contenait un mot attendu.
    const lead = S.session?.lead?.[card.id], first = Number.isInteger(lead) && lead > 0 && lead < all.length ? lead : 0;
    return cleanFirst(card, [first, ...all.filter(i => i !== first)], avoid).slice(0, 1).map(text);
  }
  const flat = x => String(x).replace(/[’`´]/g, "'"), shown = a.cloze ? a.cloze.text : a.type === 'speak' ? flat(a.model || '') : '', onScreen = i => flat(text(i)) === shown;
  const turn = (Array.isArray(a.rank) ? a.rank : []).filter(i => Number.isInteger(i) && typeof text(i) === 'string'), base = turn.length ? turn : all;
  return cleanFirst(card, [...base.filter(i => !onScreen(i)), ...base.filter(onScreen)], avoid).slice(0, n).map(text);
}

// Une bonne réponse n'est enregistrée qu'après que l'étudiant a dit comment elle est venue : « Facile », « J'ai hésité »
// ou, pour un choix, « Coup de chance ». Ces boutons remplacent « Continuer » : ils ne coûtent aucun appui de plus.
// Dans un défi ou un aperçu, rien n'est enregistré : la question n'est pas posée.
function ask(result, extra = {}) {
  if (S.session.challenge || S.session.placement) { cheer(commit(result, extra)); return render(); }      // défi, aperçu, preuve du « déjà su » : rien à déclarer
  // Dernier essai sans aide d'une unité longue : la note du jour est fixée depuis la première réponse, la déclaration n'y
  // changerait rien. Une question dont la réponse est ignorée n'est pas posée (décision du 3 décembre 2026).
  if (S.step.item?.final) { cheer(commit(result, extra)); return render(); }
  const box = boxOf(S.session.progress[S.step.card.id]);
  S.feedback = { ...result, ...extra, ask: true, retry: true, boxBefore: box, boxAfter: box, days: 0, n: S.session.served };
  sfx('pop'); autoSpeak(); render();
}

function commit(result, extra = {}) {
  const step = S.step, s = S.session, before = boxOf(s.progress[step.card.id]);
  const st = s.answer(step, result.ok, undefined, { assisted: extra.assisted, hesitated: extra.hesitated, chosen: result.ok || extra.lucky ? null : extra.chosen, missed: extra.missed });
  // Mesure locale : seule la première réponse à une question compte pour le taux de réussite, jamais un rattrapage.
  if (!s.challenge && !s.placement && !step.activity.multi && !step.item.retry) { addTry(S.measure, !!result.ok); saveMeasure(); }      // les mots cochés « déjà sus » ne disent rien du taux de réussite
  if (s.deck.id === MIX) { const from = s.deck.mixed[parseInt(step.card.id, 10)], pl = S.progress[from]?._plan; if (pl) markWorked(pl); }
  if (s.planned && s.progress._plan && !step.activity.multi) markWorked(s.progress._plan);      // la journée est travaillée ; les jours manqués sont constatés
  const after = boxOf(st), retry = !!s.challenge || (!!step.item.retry && after === before);
  S.feedback = { ...result, ...extra, retry, boxBefore: before, boxAfter: after, days: dueInDays(st), n: s.served,
    tamed: s.lastTamed, joined: before < HERD_BOX && after >= HERD_BOX, ...(!result.ok && !s.placement && !step.activity.multi ? { holdUntil: Date.now() + HOLD_MS, shownAt: Date.now() } : {}) };
  saveProgress(s.deck.id); autoSpeak();
  return S.feedback;
}
const cheer = fb => sfx(!fb.ok ? 'steps' : fb.tamed || fb.joined ? 'trumpet' : 'pop');

// Touches des lettres accentuées et des signes, sous le champ de réponse : puisque la forme exacte est exigée, tout
// ce qu'il faut pour l'écrire est à portée de doigt, quel que soit le clavier. Les touches de la langue du paquet,
// puis toute autre lettre latine spéciale présente dans ses mots et ses exemples (un paquet d'anglais qui contient « café »
// reçoit la touche « é »). Rien pour un paquet sans lettre spéciale.
// Le calcul est fait une fois par session (le paquet ne change pas pendant qu'on joue).
const KEYS = { fr: 'éèàêçùâîôûëïüœ', es: 'áéíóúüñ¿¡' }, KEYS_MAX = 20, keyCache = new WeakMap();
function accentKeys(deck) {
  const owner = S.session || deck;
  if (keyCache.has(owner)) return keyCache.get(owner);
  // Anglais (décision du 19 décembre 2026) : aucune touche. L'accent d'un mot emprunté y est facultatif (« cafe » vaut « café »).
  if (String(deck.lang || '').slice(0, 2) === 'en') { keyCache.set(owner, []); return []; }
  const keys = [...(KEYS[String(deck.lang || '').slice(0, 2)] || '')];
  for (const c of deck.cards || []) {
    if (keys.length >= KEYS_MAX) break;
    for (const ch of `${c.word} ${(c.examples || []).join(' ')}`.normalize('NFC').toLowerCase()) {
      if (keys.length < KEYS_MAX && ch > '\u007f' && !keys.includes(ch) && (/^\p{Script=Latin}$/u.test(ch) || ch === '¿' || ch === '¡')) keys.push(ch);   // lettres latines seulement : un paquet en cyrillique ou en grec recevrait sinon vingt lettres ordinaires, qui souffleraient la réponse
    }
  }
  keyCache.set(owner, keys);
  return keys;
}
// Majuscule d'une touche, quand elle tient en un seul signe différent (« é » : « É » ; « ¿ » n'en a pas, « ß » en a deux).
const upKey = ch => { const u = ch.toUpperCase(); return u !== ch && [...u].length === 1 ? u : ''; };
function keyRow(deck, lang) {
  const keys = accentKeys(deck);
  if (!keys.length) return '';
  // Une majuscule garde son accent (« École », « Ça va ») : la touche « Maj » donne É, È, À, Ç… pour la lettre
  // suivante, comme sur un téléphone, puis la rangée revient d'elle-même aux minuscules.
  const shift = keys.some(upKey) ? `<button type="button" class="key shift" data-action="shift" aria-pressed="false" aria-label="${t('shiftLabel')}" title="${t('shiftLabel')}"><span aria-hidden="true">⇧</span></button>` : '';
  return `<div class="keys" role="group" aria-label="${t('keysLabel')}">${shift}${keys.map(ch => `<button type="button" class="key" data-action="key" data-ch="${esc(ch)}" data-low="${esc(ch)}" lang="${lang}">${esc(ch)}</button>`).join('')}</div>`;
}
// Bascule la rangée entre minuscules et majuscules, sans redessiner l'écran (le texte tapé et le curseur restent en place).
function shiftKeys(row, on) {
  if (!row) return;
  const b = row.querySelector('.key.shift'); if (!b) return;
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
  for (const k of row.querySelectorAll('.key[data-low]')) { const low = k.dataset.low || '', ch = on ? upKey(low) || low : low; k.dataset.ch = ch; k.textContent = ch; }
}
// Écrit la lettre d'une touche à l'endroit du curseur, sans redessiner l'écran : le texte déjà tapé et le curseur restent en place.
// Avec deux champs (mot en deux morceaux), la touche écrit dans celui où l'on écrivait en dernier.
let lastField = '';
const answerField = study => (lastField === 'answer2' && study?.querySelector('input[name="answer2"]:not(:disabled)')) || study?.querySelector('input[name="answer"], textarea[name="mine"]');
function typeKey(b) {
  const el = answerField(b.closest('.study')), ch = b.dataset.ch || '';
  if (!el || el.disabled || [...ch].length !== 1) return;
  const from = el.selectionStart ?? el.value.length, to = el.selectionEnd ?? from;
  if (el.maxLength > 0 && el.value.length - (to - from) + ch.length > el.maxLength) return el.focus({ preventScroll: true });
  el.setRangeText(ch, from, to, 'end');
  el.focus({ preventScroll: true });
  shiftKeys(b.closest('.keys'), false);      // « Maj » ne vaut que pour une lettre
}

// Message du second essai : il dit quoi regarder, sans donner la réponse. Un écart d'article (oublié, ou qui ne va
// pas avec le mot) peut être le seul écart, ou s'ajouter à un autre : le message dit alors les deux, pour que
// l'étudiant ne corrige pas l'un et échoue sur l'autre.
function againText(L) {
  const art = L.article === 'wrong' ? 'wrong' : L.article === 'missing' ? 'missing' : '';
  const main = L.prep ? t('tryPrep') : L.shape ? t('tryShape') : L.form ? t(L.form === 'm' || L.form === 'f' ? 'tryForm_' + L.form : 'tryForm')
    : L.accent ? (L.slip && L.slip !== 'accent' ? t('tryChar', esc(L.slip)) : t('tryAccent')) + (L.cap ? ' ' + t('tryCap') : '')
    : art ? '' : t('tryAgain');
  return main ? main + (art ? ' ' + t(art === 'wrong' ? 'alsoArtWrong' : 'alsoArtMissing') : '') : t(art === 'wrong' ? 'tryArtWrong' : 'tryArtMissing');
}

// Réponse courte écrite. Un écart d'une lettre, d'un accent ou d'un signe donne droit à un second essai, à tous les niveaux ;
// la réussite au second essai compte comme aidée (assisted).
function submitTyped(value) {
  // L'autre forme du mot écrite d'abord (« un serveur » quand on demande le féminin), sans autre écart : ce n'est pas une
  // faute, le mot est su. L'essai suivant est jugé comme un premier essai, et sa réussite n'est pas comptée comme aidée.
  // La même autre forme une seconde fois : la forme demandée n'est pas sue.
  const a = S.step.activity, L = S.local || {}, formOnly = !!L.again && !!L.form && !L.accent && !L.slip && !L.cap && !L.article;
  // Mot en deux morceaux, variante A : value est le couple des deux champs.
  const both = Array.isArray(value);
  let r = judge(value, a, S.session.deck, !!L.again && !formOnly);
  // Mot en deux morceaux, deux champs : un champ laissé vide n'est jamais une erreur. Rien n'est jugé, le curseur va dans le champ vide.
  if (r.empty) {
    if (both && r.part != null) {
      app.querySelector(`form.typed.split input[name="${r.part ? 'answer2' : 'answer'}"]`)?.focus({ preventScroll: true });
      // Rien ne s'affiche (décision du 11 décembre 2026) ; un lecteur d'écran, lui, dit quel champ est vide : la zone est vidée puis remplie, pour être relue même deux fois de suite.
      const say = app.querySelector('#pairstatus'), wordy = a.parts.some(x => String(x.answer || '').trim().split(/\s+/).length > 1);
      if (say) { say.textContent = ''; requestAnimationFrame(() => { say.textContent = t('partEmpty', t((r.part ? 'part2' : 'part1') + (wordy ? 'w' : ''))); }); }
    }
    return;
  }
  if (formOnly && r.retry && r.form) r = { ok: false, near: true };
  // Mesure locale : secondes entre l'affichage d'une question écrite et sa première validation (vraie séance, hors nombres).
  if (!L.again && S.stepAt && !S.session.challenge && !S.session.placement && a.type !== 'number') addWrite(S.measure, Date.now() - S.stepAt);
  if (r.retry) { S.local = { again: true, accent: r.accent, slip: r.slip, cap: r.cap, article: r.article, form: r.form, shape: r.shape, prep: r.prep, ...(both ? { values: value, part: r.part } : { value }) }; sfx('steps'); return render(); }
  const extra = { typed: both ? value.map(x => String(x).trim()).filter(Boolean).join(' ') : value, ...(both ? { typedParts: value } : {}), shown: a.cloze ? a.answer : S.step.card.word };
  // a.aided : l'aide graduée a donné les initiales ou les premiers mots (rattrapage d'une expression ou d'un proverbe) ; la réussite compte comme aidée.
  if (r.ok && (!L.again || formOnly) && !a.aided) return ask({ ok: true, note: r.note }, extra);
  cheer(commit({ ok: !!r.ok, note: r.note, near: r.near }, { ...extra, assisted: (!!L.again && !formOnly) || (!!r.ok && !!a.aided) })); render();
}

// Phrase à reconstruire : deux essais. Au second, ce qui était bien placé reste en place.
function checkOrder() {
  const a = S.step.activity, L = S.local, text = k => a.chunks.find(c => c.k === k).text;
  if (L.picked.map(text).join(' ') === a.solution.join(' ')) { if (!L.again) return ask({ ok: true }); cheer(commit({ ok: true }, { assisted: true })); }
  else if (!L.again) {
    let lock = 0; while (lock < L.picked.length && text(L.picked[lock]) === a.solution[lock]) lock++;
    S.local = { picked: L.picked.slice(0, lock), lock, again: true }; sfx('steps');
  } else cheer(commit({ ok: false }));
  render();
}
// Dépose un morceau glissé : sur la ligne (à l'endroit visé) ou de retour dans la réserve.
function dropChunk(k, x, y) {
  const L = S.local ??= { picked: [], lock: 0 }, under = document.elementFromPoint(x, y), zone = under?.closest('[data-zone]');
  const from = L.picked.indexOf(k);
  if (!zone || (from >= 0 && from < L.lock)) return;
  if (from >= 0) L.picked.splice(from, 1);
  if (zone.dataset.zone === 'line') {
    const over = under.closest('.chunk'), at = over ? L.picked.indexOf(+over.dataset.k) : -1;
    L.picked.splice(at >= L.lock ? at : L.picked.length, 0, k);
  }
  render();
}

// Scène : un court texte où reviennent des mots déjà découverts (deck.js, scènes). Chaque mot du paquet est un bouton
// qui ouvre, sous le texte, le sens de sa fiche (image, mot, son, définition) : une glose, pas une question. L'écoute de
// toute la scène est proposée, jamais imposée. La scène ne compte pas dans le calendrier des fiches.
// La ponctuation qui suit un mot reste collée à lui (« terrasse. ») : un bouton ne doit pas laisser le point seul en début de ligne.
const sceneLine = (sc, open) => sc.parts.map((p, i, all) => {
  if (!p.id) return esc(i && all[i - 1].id ? p.text.replace(/^[\u00a0\u202f]?[.,;:!?…»)\]]+/u, '') : p.text);
  const tail = (all[i + 1] && !all[i + 1].id && all[i + 1].text.match(/^[\u00a0\u202f]?[.,;:!?…»)\]]+/u)?.[0]) || '';
  return `<span class="nw"><button type="button" class="sw" data-action="scene-word" data-id="${esc(p.id)}" aria-expanded="${open === p.id}">${esc(p.text)}</button>${esc(tail)}</span>`;
}).join('');
const sceneText = sc => sc.parts.map(p => p.text).join('');
function sceneView() {
  const { session: s, step } = S, sc = step.scene, lang = s.deck.lang, open = S.sceneOpen && s.deck.byId[S.sceneOpen] ? S.sceneOpen : '', c = open ? s.deck.byId[open] : null;
  const html = sceneLine(sc, open).split('\n').map(x => x.trim()).filter(Boolean).map(x => `<p>${x}</p>`).join('');
  return `<div class="bar">
      <button class="icon" data-action="quit" aria-label="${t('quit')}" title="${t('quit')}">✕</button>
      ${mealBar(100, 'idle', t('sessionBar'), s.today.length)}
    </div>
    <div class="card study scene">
      <p class="kicker">${t('sceneKicker')}</p>
      <p class="meta">${t('sceneLead')}</p>
      ${sceneImg(sc)}
      <div class="scenetext" lang="${lang}">${html}</div>
      ${c ? `<div class="scenegloss" role="region" aria-live="polite" aria-label="${esc(c.word)}">${pic(c)}<p class="sgword"><b lang="${lang}">${esc(c.word)}</b> ${listenBtn(c)}</p>${sense(c, lang)}</div>` : ''}
      <div class="row"><button class="secondary" data-action="scene-listen">${ICON.sound} ${t('sceneListen')}</button><button class="primary" data-action="scene-next" autofocus>${t('next')}</button></div>
    </div>`;
}

// Scène à trous (session.js, gapScenes) : la scène lue un autre jour revient, ses mots du paquet effacés. Proposée en début de
// séance, jamais imposée (« Plus tard »). Les trous se font un par un, dans l'ordre du texte ; chacun est corrigé tout de
// suite, et son premier essai compte pour le calendrier du mot. L'écoute de la scène vient à la fin seulement : avant les
// trous, elle soufflerait les réponses. Un autre passage d'un mot à trouver reste masqué tant que son trou n'est pas fait.
function gapText(sc, gaps, R, from = 0, to = sc.parts.length) {
  const at = new Map(gaps.map((g, j) => [g.part, j])), done = j => R.phase === 'done' || j < R.k || (j === R.k && R.fb);
  const solved = id => gaps.some((g, j) => g.id === id && done(j));
  const html = sc.parts.slice(from, to).map((p, i0) => { const i = i0 + from;
    if (at.has(i)) {
      const j = at.get(i), r = R.res[j];
      if (r && done(j)) return `<mark class="${r.ok ? 'gapok' : 'gapko'}">${esc(p.text)}</mark>`;
      return `<span class="gap num${R.phase === 'fill' && j === R.k ? ' cur' : ''}" role="img" aria-label="${t('gapN', j + 1)}">${j + 1}</span>`;
    }
    if (p.id && !p.given && gaps.some(g => g.id === p.id) && !solved(p.id)) return `<span class="gap mute" role="img" aria-label="…">…</span>`;
    return esc(p.text);
  }).join('');
  return html.split('\n').map(x => x.trim()).filter(Boolean).map(x => `<p>${x}</p>`).join('');
}
// La phrase du trou en cours, redite juste au-dessus du champ : sur un téléphone, le clavier cache le haut de l'écran, et le
// trou ne doit jamais être séparé de l'endroit où l'on écrit (principe de contiguïté spatiale, Ginns 2006).
// La phrase va du signe de fin de la phrase précédente (. ! ? … ou retour à la ligne) au signe de fin de la sienne.
function gapSentence(sc, gaps, R) {
  const k = gaps[R.k].part, starts = [];
  let full = '';
  for (const p of sc.parts) { starts.push(full.length); full += p.text; }
  const g0 = starts[k], g1 = g0 + sc.parts[k].text.length;
  let from = 0; for (const m of full.slice(0, g0).matchAll(/[.!?…]\s+|\n/g)) from = m.index + m[0].length;
  const m = /[.!?…]|\n/.exec(full.slice(g1)), to = m ? g1 + m.index + (m[0] === '\n' ? 0 : 1) : full.length;
  // Les morceaux qui touchent la phrase : un mot du paquet reste entier, un texte ordinaire est coupé aux limites de la phrase.
  const parts = [], idx = [];
  sc.parts.forEach((p, i) => { const s0 = starts[i], s1 = s0 + p.text.length; if (s1 <= from || s0 >= to) return;
    parts.push(p.id ? p : { ...p, text: full.slice(Math.max(s0, from), Math.min(s1, to)) }); idx.push(i); });
  const local = { ...sc, parts: sc.parts.map((p, i) => (idx.includes(i) ? parts[idx.indexOf(i)] : p)) };
  return gapText(local, gaps, R, idx[0], idx[idx.length - 1] + 1).replace(/<\/?p>/g, ' ').trim();
}
// Image de la scène, sur toute la largeur du texte (décision du 16 décembre 2026) : à la lecture, et à la fin de la scène à trous
// avec le texte entier, jamais pendant les trous (même raison que pour les questions : une image qui souffle le mot pendant la
// recherche fait moins bien retenir, van den Broek et al., 2021). Décorative pour un lecteur d'écran : le texte dit tout.
const sceneImg = sc => (sc?.image ? `<img class="sceneimg" src="${esc(sc.image)}" alt="">` : '');
function gapsView() {
  const { session: s, step } = S, sc = step.scene, gaps = step.gaps, lang = s.deck.lang, R = S.gapRun, L = S.local || {};
  let body = '';
  if (R.phase === 'offer') body = `<p class="meta">${t('gapOffer', gaps.length)}</p><div class="scenetext" lang="${lang}">${gapText(sc, gaps, R)}</div>
      <div class="row"><button class="secondary" data-action="gap-later">${t('gapLater')}</button><button class="primary" data-action="gap-start" autofocus>${t('gapStart')}</button></div>`;
  else if (R.phase === 'fill') {
    const g = gaps[R.k], c = s.deck.byId[g.id], r = R.res[R.k];
    const same = x => String(x || '').trim().toLowerCase() === String(c.word || '').trim().toLowerCase();
    const say = !R.fb ? '' : r.ok ? `<p class="gapfb ok" role="status">${t(r.assisted ? 'gapAided' : 'gapYes')}</p>`
      : `<p class="gapfb ko" role="status">${t('gapNo', `<b lang="${lang}">${esc(g.act.answer)}</b>`)}${same(g.act.answer) ? '' : ' ' + t('gapCard', `<b lang="${lang}">${esc(c.word)}</b>`)}${r.counted ? ' ' + t('gapBack') : ''}</p>`;
    body = `<div class="scenetext" lang="${lang}">${gapText(sc, gaps, R)}</div>
      ${R.fb ? `${say}<div class="row">${nextBtn().replace('data-action="next"', 'data-action="gap-next"')}</div>`
      : `<form class="typed" data-submit="gap">
        <p class="question">${t('gapAsk', R.k + 1, gaps.length)}</p>
        <p class="gapline" lang="${lang}">${gapSentence(sc, gaps, R)}</p>
        ${L.again ? `<p class="again" id="againline" role="status">${againText(L)}</p>` : ''}
        <label>${t('answerLabel')} <input name="answer" maxlength="200" lang="${lang}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" autofocus value="${esc(L.value || '')}"></label>
        ${keyRow(s.deck, lang)}
        <div class="row"><button class="primary">${t('validate')}</button><button type="button" class="link" data-action="gap-skip">${t('dontKnow')}</button></div></form>`}`;
  } else {
    const first = R.res.filter(r => r?.ok && !r.assisted).length;
    body = `<div class="scenetext" lang="${lang}">${gapText(sc, gaps, R)}</div>
      <p class="meta">${t('gapDone', first, gaps.length)} ${t('gapListen')}</p>
      <div class="row"><button class="secondary" data-action="scene-listen">${ICON.sound} ${t('sceneListen')}</button><button class="primary" data-action="gap-end" autofocus>${t('next')}</button></div>`;
  }
  return `<div class="bar">
      <button class="icon" data-action="quit" aria-label="${t('quit')}" title="${t('quit')}">✕</button>
      ${mealBar(0, 'idle', t('sessionBar'), s.today.length)}
    </div>
    <div class="card study scene gaps">
      <p class="kicker">${t('gapKicker')}</p>
      ${R.phase === 'done' ? sceneImg(sc) : ''}
      ${body}
    </div>`;
}
// Un trou jugé : son premier essai (ou le second, après un écart d'une lettre) compte pour le calendrier du mot (session.js, answerGap).
function submitGap(value) {
  const R = S.gapRun, L = S.local || {};
  if (!R || R.phase !== 'fill' || R.fb) return;
  const g = S.step.gaps[R.k], r = judgeGap(value, g.act, S.session.deck, !!L.again);
  if (r.empty) return app.querySelector('form[data-submit="gap"] input[name="answer"]')?.focus({ preventScroll: true });
  if (r.retry) { S.local = { again: true, accent: r.accent, slip: r.slip, cap: r.cap, article: r.article, form: r.form, shape: r.shape, prep: r.prep, value }; sfx('steps'); return render(); }
  settleGap(!!r.ok, { typed: value, assisted: !!L.again && !!r.ok });
}
function settleGap(ok, extra = {}) {
  const R = S.gapRun, s = S.session, g = S.step.gaps[R.k];
  const counted = s.answerGap(g.id, ok, Date.now(), { assisted: !!extra.assisted });
  R.res[R.k] = { ok, ...extra, counted }; R.fb = true; S.local = null;
  S.feedback = { gap: true, ok, ...(ok ? {} : { holdUntil: Date.now() + HOLD_MS }) };
  saveProgress(s.deck.id); sfx(ok ? 'pop' : 'steps'); render();
}
// Image dans une question où il faut retrouver le mot : un échafaudage qui s'efface (décision du 16 décembre 2026).
// Une image visible pendant la recherche fait moins bien retenir quand le mot pourrait être retrouvé sans elle (van den Broek
// et al., 2021) ; mais quand la récupération échouerait presque toujours, une aide qui s'efface peu à peu rend à l'entraînement
// son effet (Finley et al., 2011 ; Fiechter et Benjamin, 2018). Le sens écrit n'est pas encore lisible pour tous en A1 : l'image
// y porte le sens plus longtemps. Elle revient aussi pour un mot raté la dernière fois, et pendant une séance qui devient difficile.
//   A1 : boîtes 1 et 2 ; A2 : boîte 1 ; B1 et au-delà : jamais d'office.
function cueImage(card, step) {
  const s = S.session, st = s?.progress?.[card.id], box = boxOf(st), lv = String(s?.deck?.level || '').toUpperCase();
  if (!s || s.challenge || s.placement) return false;      // défi, aperçu, positionnement : la règle de base, sans aide
  if (st && st.seen && st.lastOk === false) return true;      // mot raté la dernière fois : l'aide revient, puis s'efface à la réussite suivante
  if (s.struggling) return true;
  return lv === 'A1' ? box <= 2 : lv === 'A2' ? box <= 1 : false;
}
function sessionView() {
  if (S.step?.gaps) return gapsView();
  if (S.step?.scene) return sceneView();
  const { session: s, step } = S, lang = s.deck.lang;
  const done = s.served - (S.feedback || step.intro ? 0 : 1) - (step.intro ? 1 : 0);
  const pct = Math.min(100, Math.round(100 * Math.max(0, done) / Math.max(1, s.served + s.remaining)));
  const box = S.feedback ? S.feedback.boxBefore : boxOf(s.progress[step.card.id]);
  return `<div class="bar">
      <button class="icon" data-action="quit" aria-label="${t('quit')}" title="${t('quit')}">✕</button>
      ${mealBar(pct, S.feedback ? (S.feedback.ok ? 'joy' : 'oops') : 'idle', t('sessionBar'), s.today.length)}
    </div>
    ${(tag => tag ? `<p class="where"><span class="chip box">${tag}</span></p>` : '')(s.placement ? t('plcChip') : s.tour ? (s.box ? t('tourN', s.box) : t('tourAll')) : s.challenge ? t('challengeN', S.chStage) : step.intro ? '' : step.activity.multi ? t('recap') : t('box', +box || 1))}
    ${step.intro ? introView(step.card, lang, step.ex) : activityView(step, lang)}`;
}

function doneView() {
  if (S.session.preview) return `<div class="card done">${mascot(104, 'joy', 3)}<h2>${t('pvChDone')}</h2><p>${t('pvNote')}</p>
    <div class="row"><button class="primary" data-action="teacher" autofocus>${t('eBack')}</button></div></div>`;
  if (S.session.tour) return `<div class="card done">${mascot(104, 'joy', 3)}<h2>${t('tourDone')}</h2><p>${t('tourNote')}</p>
    <p>${t('tourMore')}</p><div class="row"><button class="secondary" data-action="pv-challenge" data-id="${esc(S.session.deck.id)}">${tusks(20)} ${t('pvChBtn')}</button></div>
    <div class="row"><button class="primary" data-action="teacher" autofocus>${t('eBack')}</button><button class="secondary" data-action="home">${t('home')}</button></div></div>`;
  if (S.session.challenge) {
    const { stats, deck } = S.session;
    return `<div class="card done">
      <div class="rain" aria-hidden="true">${Array.from({ length: 16 }, (_, i) => `<i style="left:${(i * 37 + 11) % 96}%;animation-delay:${(i * 0.13).toFixed(2)}s;font-size:${1 + (i % 3) * 0.3}rem">${BLADE}</i>`).join('')}</div>
      ${mascot(104, S.chWon ? 'joy' : 'idle', 5)}
      <h2>${t(S.chWon ? 'chDone' : 'chTried', S.chStage)}</h2>
      <p class="win tuskwin">${tusks(44, S.chWon)}<span>${t(S.chWon ? 'chWon' : 'chAlmost')}</span></p>
      <p>${t('chStats', stats.ok, stats.answered)}</p>
      ${stats.missed.length ? `<p><span class="label">${t('doneAgain')}</span><br>${stats.missed.map(id => `<span class="chip" lang="${deck.lang}">${esc(deck.byId[id].word)}</span>`).join(' ')}</p>` : ''}
      <p class="quip">${t('chNote')}</p>
      <div class="row">${S.chWon ? '' : `<button class="secondary" data-action="challenge" data-id="${deck.id}" data-stage="${S.chStage}">${t('chRetry')}</button>`}<button class="primary" data-action="home" autofocus>${t('home')}</button></div>
    </div>`;
  }
  if (S.session.placement) {              // test « déjà su » : ce qui est prouvé sera confirmé un autre jour (éléphant pas encore adulte), le reste s'apprendra ; puis le choix du pas
    const { stats, deck } = S.session, left = deck.cards.filter(c => isNew(S.progress[deck.id][c.id])).length;
    return `<div class="card done">${mascot(104, stats.known.length ? 'joy' : 'idle', HERD_BOX - 1)}
      <h2>${t('plcDone')}</h2>
      ${stats.known.length ? `<p class="big">${t('plcKnownN', stats.known.length)}</p><p>${stats.known.map(id => `<span class="chip" lang="${deck.lang}">${esc(deck.byId[id].word)}</span>`).join(' ')}</p>` : `<p>${t('plcNone')}</p>`}
      <p>${t('plcLeft', left)}</p>
      <div class="row"><button class="primary" data-action="plan" data-id="${deck.id}" autofocus>${t('plChoose')}</button></div>
    </div>`;
  }
  const { stats, deck, tamed, today } = S.session, P = S.progress[deck.id];
  const words = ids => [...new Set(ids)].map(id => `<span class="chip" lang="${deck.lang}">${esc(deck.byId[id].word)}</span>`).join(' ');
  const T = S.session.planned && deck.id !== MIX ? ensureDay(deck) : null;
  const s = summary(deck, P), mixed = deck.id === MIX, more = mixed ? false : T ? !T.complete : s.due + pickNew(deck, P, newFor(deck.id)).length > 0, other = more || mixed ? null : nextList(deck.id);
  const stageDone = !mixed && s.stage.count > 1 && (s.stage.index > S.stageBefore.index || (s.stage.allSeen && !S.stageBefore.allSeen));
  const line = (label, ids) => (ids.length ? `<p><span class="label">${t(label)}</span><br>${words(ids)}</p>` : '');
  return `<div class="card done">
    <div class="rain" aria-hidden="true">${Array.from({ length: 16 }, (_, i) => `<i style="left:${(i * 37 + 11) % 96}%;animation-delay:${(i * 0.13).toFixed(2)}s;font-size:${1 + (i % 3) * 0.3}rem">${BLADE}</i>`).join('')}</div>
    ${mascot(104, 'joy', Math.min(5, 1 + Math.floor(summary(deck, P).memory * 5)))}
    <h2>${t('doneTitle')}</h2>
    ${tamed.length ? `<p class="big">${t('doneTamed', tamed.length)}</p>` : ''}
    <p>${stats.answered ? t('doneStats', stats.ok, stats.answered) : t('doneNone')}${stats.best >= 3 ? ' ' + t('doneBest', stats.best) : ''}</p>
    ${stageDone ? `<p class="win">${mascot(44, 'joy', 3)}<span>${t('stageDone', S.stageBefore.index)}</span></p>` : ''}
    ${mixed ? '' : `<p class="label">${t('herdCount', s.animals.length)}</p>
    ${prairie(deck, s, [...today, ...stats.up])}`}
    <p class="quip">${t('quips')[(stats.answered + s.animals.length) % t('quips').length]}</p>
    ${line('doneHerd', stats.herd)}${line('doneUp', stats.up)}${line('doneAgain', stats.again)}
    ${T ? `<p class="win planwin">${trail(1)}<span>${T.complete ? t('plDayDone') : t('plDonePart', T.freshLeft, T.revLeft)}</span></p>` : ''}
    ${T?.complete && T.weak ? `<p class="pacenote">${t('plSecondWhy', T.weak)}</p>` : ''}
    ${S.session.held ? `<p class="heldline">${t('heldDone')} <button class="link" data-action="start-force" data-id="${deck.id}">${t('heldForce')}</button></p>` : ''}
    <div class="row">${more ? `<button class="secondary" data-action="start" data-id="${deck.id}">${t(T ? 'plResume' : 'again')}</button>` : ''}${T?.complete && T.weak ? `<button class="secondary" data-action="second" data-id="${deck.id}">${AGAIN} ${t('plSecond', T.weak)}</button>` : ''}${other ? `<button class="secondary" data-action="start" data-id="${other.deck.id}">${t('nextList', esc(other.deck.name), other.n)}</button>` : ''}<button class="primary" data-action="home" autofocus>${t('home')}</button></div>
    ${TEACHER && rates(S.measure).wn ? `<p class="meta measure">${t('wMeasure', rates(S.measure).wsec.toLocaleString(uiLang(), { maximumFractionDigits: 1 }), rates(S.measure).wn)}</p>` : ''}
    ${TEACHER && rates(S.measure).en ? `<p class="meta measure">${t('eMeasure', rates(S.measure).esec.toLocaleString(uiLang(), { maximumFractionDigits: 1 }), rates(S.measure).en)}</p>` : ''}
    <button class="link" data-action="share">${t('share')}</button>
    <button class="link" data-action="remind">${ICON.bell} ${t('remDone')}</button>
  </div>`;
}

// ---------- Rendu et événements ----------

const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// L'accueil de Pachy. Dû seulement si le premier écran est l'accueil (jamais au retour au milieu d'une séance). L'écran peut se
// redessiner pendant l'animation : elle reprend là où elle en était. Un toucher ou une touche la passe (voir « hush »).
function hello() {
  if (S.helloDue) {
    const was = S.helloDue; S.helloDue = null;
    if (S.view === 'home' && !S.locked && !S.rescue) {
      const nx = was.met === true ? nextGreeting(was) : { id: FIRST, bag: [], last: FIRST };      // la toute première fois : toujours la même
      S.hello = { id: nx.id, t0: performance.now() };
      store.set('pachy', { day: localDay(), bag: nx.bag, last: nx.last, met: true });
    }
  }
  if (!S.hello) return;
  const svg = S.view === 'home' && !S.rescue ? app.querySelector('header.top .pachy') : null, done = performance.now() - S.hello.t0;
  if (!svg || done >= durationOf(S.hello.id)) { S.hello = null; pachyStop(); return; }
  const mine = S.hello; pachyPlay(svg, mine.id, done, () => { if (S.hello === mine) S.hello = null; });
}
// Glisser-déposer. Sur l'accueil, un fichier lâché n'importe où s'ouvre comme un paquet reçu (la zone en pointillé le montre) ;
// ailleurs il est ignoré : sans cela, le navigateur quitterait l'appli pour afficher le fichier. Un champ de fichier garde son dépôt.
const dragged = e => [...(e.dataTransfer?.types || [])].includes('Files') && !e.target?.closest?.('input[type=file]');
const dropHere = e => (S.locked || S.session ? null : S.view === 'home' ? app.querySelector('.dropzone') : S.view === 'tuto' ? app.querySelector('[data-tudrop]') || e.target?.closest?.('[data-imslot]') || app.querySelector('[data-imdropown]') : null);      // l'accueil, la case « La réponse de ton IA », la place d'une planche, ou « mes propres images »
const dropOff = keep => { for (const z of document.querySelectorAll('.dropzone.over, .tudrop.over, .imslot.over, .imchoose.over')) if (z !== keep) z.classList.remove('over'); };
document.addEventListener('dragover', e => { if (!dragged(e)) return; e.preventDefault(); const z = dropHere(e); e.dataTransfer.dropEffect = z ? 'copy' : 'none'; dropOff(z); z?.classList.add('over'); });
document.addEventListener('dragleave', e => { if (!e.relatedTarget) dropOff(); });
document.addEventListener('drop', e => { if (!dragged(e)) return; e.preventDefault(); const z = dropHere(e); dropOff(); if (z && e.dataTransfer.files.length) { if (z.dataset.imslot) imSheet(+z.dataset.imslot, e.dataTransfer.files[0]); else if (z.dataset.imdropown !== undefined) imOwnAdd([...e.dataTransfer.files]); else if (S.view === 'tuto') tuFile(e.dataTransfer.files[0]); else importPacket({ files: [...e.dataTransfer.files], home: true }); } });
// Collage dans la case « La réponse de ton IA » : le texte est lu tout de suite ; la case n'en montre que le début.
app.addEventListener('paste', e => { if (S.locked || S.view !== 'tuto' || !e.target?.closest?.('[data-tupaste]')) return; const text = e.clipboardData?.getData('text/plain') || ''; if (!text) return; e.preventDefault(); tuRead(text); });
const hush = () => { if (S.hello) { S.hello = null; pachyStop(); } };      // le geste passe l'animation ET agit : rien n'est retenu
for (const ev of ['pointerdown', 'keydown', 'click']) document.addEventListener(ev, hush, true);
// Pas de correcteur ni de correction automatique dans Pachynapse (décision du 16 décembre 2026) : la réponse doit venir de
// la mémoire de l'étudiant, pas du téléphone. Tout champ qui apparaît, quel que soit l'écran, est réglé ainsi.
const TYPED = 'input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):not([type=color]), textarea, [contenteditable]';
function noSpell(root) {
  for (const el of root.querySelectorAll?.(TYPED) || []) { el.spellcheck = false; el.setAttribute('spellcheck', 'false'); el.setAttribute('autocorrect', 'off'); el.setAttribute('autocomplete', el.getAttribute('autocomplete') || 'off'); }
}
try { new MutationObserver(() => noSpell(document)).observe(document.documentElement, { childList: true, subtree: true }); } catch { /* très vieux navigateur */ }
function render() {
  try { paint(); fillLv(); noSpell(document); S.rescue = false; hello(); } catch (e) {
    S.rescue = true;
    // Écran de secours : revenir à l'accueil, ou retirer le paquet qui empêche l'affichage. La progression des autres est intacte.
    console.error(e);
    const onHome = S.view === 'home' || !S.view;
    app.innerHTML = `<div class="card"><h2>${esc(STR.fr.rescueTitle)}</h2><p>${esc(STR.fr.rescueText)}</p>
      ${onHome ? `<ul class="decklist">${S.decks.map(d => `<li><span>${esc(d.name)}</span><button class="link danger" data-action="rescue-del" data-id="${esc(d.id)}">${esc(STR.fr.rescueDel)}</button></li>`).join('')}</ul>` : `<button class="primary" data-action="home">${esc(STR.fr.home)}</button>`}</div>`;
  }
}
// Porte de l'espace enseignant : tant que le code n'a pas été saisi sur cet appareil, rien d'autre ne s'affiche.
function gateView() {
  const G = S.door || {};
  return `<div class="card gate-card">${mascot(96, 'idle', 2)}<h1>${t('gTitle')}</h1><p>${t('gLead')}</p>
    <form data-submit="gate" class="stack"><input name="username" autocomplete="username" value="enseignant" hidden><label>${t('gLabel')} <input name="code" type="password" autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false" required ${G.busy ? 'disabled' : 'autofocus'}></label>
      ${G.error ? `<p class="again" role="alert">${t(G.error)}</p>` : ''}
      <button class="primary" ${G.busy ? 'disabled' : ''}>${t(G.busy ? 'gBusy' : 'gEnter')}</button></form>
    <p class="sethint">${t('gHelp')}</p>
    <p><a class="link" href="./">${t('gStudent')}</a></p></div>`;
}
// Dans l'espace enseignant : créer la ligne à ranger dans js/acces.js pour définir ou changer le code.
function accessCard() {
  const G = S.door || {}, on = validAccess(ACCESS);
  return `<details class="card more"${G.line || G.makeError ? ' open' : ''}><summary>${t('gCardTitle')} ${on ? `<span class="tag ok">${t('gOn')}</span>` : `<span class="tag warn">${t('gOff')}</span>`}</summary>
    <p>${t(on ? 'gCardOn' : 'gCardOff')}</p>
    <form data-submit="gate-make" class="stack"><input name="username" autocomplete="username" value="enseignant" hidden><label>${t('gNew')} <input name="code" type="password" autocomplete="new-password" autocapitalize="off" autocorrect="off" spellcheck="false" minlength="${MIN_CODE}" required><span class="sethint">${t('gNewHint', MIN_CODE)}</span></label>
      <label>${t('gNew2')} <input name="again" type="password" autocomplete="new-password" autocapitalize="off" autocorrect="off" spellcheck="false" required></label>
      ${G.makeError ? `<p class="again" role="alert">${t(G.makeError, MIN_CODE)}</p>` : ''}
      <button class="secondary">${t('gMake')}</button></form>
    ${G.line ? `<p>${t('gLineHow')}</p><textarea class="codeline" readonly rows="3" data-line>${esc(G.line)}</textarea><button class="secondary small" data-action="gate-copy">${t('copy')}</button>` : ''}
    <p class="sethint">${t('gLimits')}</p></details>`;
}
async function openGate(code) {
  S.door = { busy: true }; render();
  const fails = S.doorFails || 0;
  if (fails) await new Promise(r => setTimeout(r, Math.min(8000, 1000 * fails)));      // chaque erreur allonge l'attente
  let ok = false; try { ok = await checkAccess(code); } catch { ok = false; }
  if (ok) { S.locked = false; S.door = null; S.doorFails = 0; await store.set('access', ACCESS); }
  else { S.doorFails = fails + 1; S.door = { error: window.crypto?.subtle ? 'gWrong' : 'gNoCrypto' }; }
  render();
}
async function makeGate(code, again) {
  if (code !== again) S.door = { makeError: 'gDiffer' };
  else { try { S.door = { line: await makeAccess(code) }; } catch (e) { S.door = { makeError: e.message === 'short' ? 'gShort' : e.message === 'weak' ? 'gWeak' : 'gNoCrypto' }; } }
  render();
}
function paint() {
  if (S.locked) { document.documentElement.lang = 'fr'; app.innerHTML = gateView(); app.querySelector('[autofocus]')?.focus({ preventScroll: true }); return; }
  document.documentElement.lang = uiLang();
  const open = [...app.querySelectorAll('details[data-k]')].filter(d => d.open).map(d => d.dataset.k);      // volets ouverts de l'accueil : ils le restent quand la page se redessine
  app.innerHTML = (S.sandbox && !['home', 'teacher', 'tuto'].includes(S.view || 'home') ? sandboxBar(false) : '') + (S.view === 'session' ? sessionView() : S.view === 'defi' && S.defi ? defiView() : S.view === 'defis' && TEACHER ? defisView() : S.view === 'done' ? doneView() : S.view === 'tuto' && TEACHER && S.tuto ? tutoView() : S.view === 'teacher' && TEACHER ? teacherView() : S.view === 'delay' && S.delay && S.decks.some(d => d.id === S.delay.id) ? delayView() : S.view === 'mix' && S.mix ? mixView() : S.view === 'rules' ? rulesView() : S.view === 'herd' ? herdView() : S.view === 'images' ? imagesView() : S.view === 'edit' ? editView() : S.view === 'sort' && TEACHER && S.decks.some(d => d.id === S.sortId) ? sortView() : S.view === 'card' ? cardView() : S.view === 'audit' && TEACHER && S.decks.some(d => d.id === S.auditId) ? auditPage() : S.view === 'race' ? raceView() : S.view === 'privacy' ? privacyView() : S.view === 'langs' && S.langsFor && S.decks.some(d => d.id === S.langsFor.id) ? langsView() : S.view === 'plan' && S.decks.some(d => d.id === S.planId && planned(d)) && S.progress[S.planId] ? planView() : S.view === 'place' && S.decks.some(d => d.id === S.placeId && planned(d)) && S.progress[S.placeId] && !S.progress[S.placeId]._plan ? placeView() : home());
  for (const d of app.querySelectorAll('details[data-k]')) if (open.includes(d.dataset.k)) d.open = true;
  holdRelease();
  if (S.view === 'langs') app.querySelector('h1')?.focus({ preventScroll: true });
  if (S.focusTitle) { S.focusTitle = false; if (S.view === 'tuto' || S.view === 'teacher' || S.view === 'defis') app.querySelector('h1')?.focus({ preventScroll: true }); }      // écran nouveau du pas à pas : même règle      // écran nouveau : le titre est annoncé, le clavier repart de lui
  if (S.view === 'session' || S.view === 'done' || S.view === 'defi') {
    app.querySelector('[autofocus]')?.focus({ preventScroll: true });
    app.querySelector('.feedback')?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    // Second essai sur un petit écran : la consigne revient en haut de la fenêtre, pour que la phrase, le message et le champ
    // tiennent ensemble au-dessus du clavier (l'étudiant avait fait défiler la page pour atteindre « Valider »).
    if (window.innerHeight < 700) app.querySelector('.study.second .question')?.scrollIntoView?.({ block: 'start' });
  }
}

// Une confirmation n'est acceptée qu'un instant après la demande : un double-clic ne peut pas tout effacer par accident.
const armed = () => Date.now() - (S.armedAt || 0) >= 800;
app.addEventListener('click', e => {
  const b = e.target.closest('[data-action]'); if (!b || S.locked || sbBusy) return;      // porte fermée : aucun geste de l'appli n'est possible
  const { action, id, model } = b.dataset;
  if (action !== 'pace' && action !== 'pace-undo') S.paceUndo = null;      // « Annuler » ne vaut que juste après un changement de pas fait sur la carte
  // Menu « Plus » et ses confirmations : tout autre geste les referme, et « Annuler » ne vaut que juste après « J'ai fini ce paquet ».
  const menu = S.menuId; if (menu && action !== 'more') shutMenu();
  if (action !== 'fin-undo') S.finUndo = null;
  if (action !== 'drop' && action !== 'drop-yes') S.dropId = null;
  if (action !== 'name-ask') S.nameId = null;
  if (action !== 'reset-ask' && action !== 'reset-yes') S.resetFrom = null;
  if (tutoAction(action, b)) return;
  if (labAction(action, b)) return;
  if (defiAction(action, b)) return;
  if (action === 'start') startSession(id);
  else if (action === 'sb-on') { if (S.sandbox) { S.view = 'home'; S.notice = null; window.scrollTo?.(0, 0); render(); } else setSandbox(true); }
  else if (action === 'sb-off') setSandbox(false);
  else if (action === 'sb-skip') sandboxSkip(+b.dataset.days);
  else if (action === 'sb-reset') { if (!S.sandbox) return; S.confirmSb = true; S.armedAt = Date.now(); render(); }
  else if (action === 'sb-reset-yes') { if (!S.sandbox || !S.confirmSb || !armed()) return; sandboxReset(); }
  else if (action === 'gate-copy') { navigator.clipboard?.writeText(S.door?.line || '').then(() => toast(t('copied')), () => app.querySelector('[data-line]')?.select()); }
  else if (action === 'start-force') startSession(id, true);
  else if (action === 'plan') openPlan(id, b.dataset.own === '1');
  else if (action === 'pace') { if (S.view === 'plan') choosePace(S.planId, b.dataset.pace, S.ownDays); else if ((S.view || 'home') === 'home') {
      // Un toucher change de pas, sans confirmation : le plan d'avant est gardé, et la carte propose « Annuler ».
      const pl = S.progress[id]?._plan; if (!pl || pl.pace === b.dataset.pace) return;
      const keep = S.paceUndo?.id === id ? S.paceUndo : { id, plan: JSON.parse(JSON.stringify(pl)) };
      S.paceAnim = id; S.paceUndo = keep; choosePace(id, b.dataset.pace, 0, true); S.paceAnim = null;
      const now = S.progress[id]?._plan; if (!now || (now.pace === keep.plan.pace && now.days === keep.plan.days)) { S.paceUndo = null; render(); }
      app.querySelector(`.pacepick[data-id="${CSS.escape(id || '')}"][aria-pressed=true]`)?.focus();
    }
  }
  else if (action === 'pace-new') {      // paquet sans jours conseillés : le pas règle les mots nouveaux par séance, pour ce paquet seulement
    const P = Object.hasOwn(S.progress, id) ? S.progress[id] : null, n = Object.hasOwn(NEW_BY_PACE, b.dataset.pace) ? NEW_BY_PACE[b.dataset.pace] : 0;
    if ((S.view || 'home') !== 'home' || !P || !n || !S.decks.some(x => x.id === id && !planned(x)) || newFor(id) === n) return;
    P._new = { n }; saveProgress(id); S.paceSaid = id; render(); S.paceSaid = null;
    app.querySelector(`.pacepick[data-id="${CSS.escape(id || '')}"][aria-pressed=true]`)?.focus();
  }
  else if (action === 'pace-undo') {
    const u = S.paceUndo, P = S.progress[id]; S.paceUndo = null;
    if ((S.view || 'home') !== 'home' || !u || u.id !== id || !P?._plan || !S.decks.some(x => x.id === id && planned(x))) return;
    P._plan = u.plan; saveProgress(id); S.paceAnim = id; render(); S.paceAnim = null;
    app.querySelector(`.pacepick[data-id="${CSS.escape(id || '')}"][aria-pressed=true], .pathbtn[data-id="${CSS.escape(id || '')}"]`)?.focus();
  }
  else if (action === 'own-open' || action === 'own-step') {
    const d = S.view === 'plan' ? S.decks.find(x => x.id === S.planId) : null; if (!d || !planned(d)) return;
    S.ownDays = action === 'own-open' ? Math.min(d.days, 3) : Math.min(d.days, Math.max(1, (S.ownDays || 1) + (b.dataset.v === '1' ? 1 : -1)));
    render(); app.querySelector(action === 'own-open' ? '.ownbox .stepper button:not([disabled])' : `.ownbox [data-action=own-step][data-v="${b.dataset.v === '1' ? '1' : '-1'}"]:not([disabled]), .ownbox .stepper button:not([disabled])`)?.focus();
  }
  else if (action === 'place') openPlace(id);
  else if (action === 'place-pick') {      // cocher un mot : sans redessiner l'écran, pour ne perdre ni la place ni le focus
    const d = S.view === 'place' ? S.decks.find(x => x.id === S.placeId) : null, cid = b.dataset.card; if (!d || !Object.hasOwn(d.byId, cid) || !isNew(S.progress[d.id]?.[cid])) return;
    const pick = S.placePick ??= new Set(); if (pick.has(cid)) pick.delete(cid); else pick.add(cid);
    b.setAttribute('aria-pressed', String(pick.has(cid))); const go = app.querySelector('.placego'); if (go) go.innerHTML = placeGo(pick.size);
  }
  else if (action === 'delay') openDelay(id);
  else if (action === 'delay-step') { if (S.view !== 'delay' || !S.delay) return; S.delay.n = Math.min(PLAN_DAYS.max, Math.max(PLAN_DAYS.min, S.delay.n + (+b.dataset.v < 0 ? -1 : 1))); render(); app.querySelector(`[data-action="delay-step"][data-v="${+b.dataset.v < 0 ? -1 : 1}"]`)?.focus({ preventScroll: true }); }
  else if (action === 'delay-go' || action === 'delay-free') { if (S.view === 'delay') delayGo(action === 'delay-free'); }
  else if (action === 'mix') openMix();
  else if (action === 'mix-pick') { if (S.view !== 'mix') return; S.mix.ids = S.mix.ids.includes(id) ? S.mix.ids.filter(x => x !== id) : [...S.mix.ids, id]; render(); [...app.querySelectorAll('[data-action="mix-pick"]')].find(x => x.dataset.id === id)?.focus({ preventScroll: true }); }
  else if (action === 'mix-go') { if (S.view === 'mix') startMix(); }
  else if (action === 'place-go') { if (S.view === 'place') startPlacement(); }
  else if (action === 'place-skip') { if (S.view === 'place') openPlan(S.placeId); }
  else if (action === 'second') { if (['home', 'done'].includes(S.view || 'home') && S.decks.some(x => x.id === id)) startSession(id, false, 'second'); }
  else if (action === 'recap') { if ((S.view || 'home') === 'home') recapNow(id); }
  else if (action === 'offer') { if ((S.view || 'home') === 'home') setSmall(id, b.dataset.v === 'yes', true); }
  else if (action === 'small') { const pl = S.progress[id]?._plan; if ((S.view || 'home') === 'home' && pl && (pl.offer || pl.small) && S.decks.some(x => x.id === id && planned(x))) setSmall(id, b.dataset.v === 'on'); }
  else if (action === 'plan-keep') keepPlan(id, b.dataset.v, +b.dataset.k);
  else if (action === 'rem-day') { if (!['home', 'plan'].includes(S.view || 'home')) return; if (S.sandbox) return toast(t('sbNoRemind')); S.remind = { ...S.remind, days: toggleDay(myDays(), b.dataset.v) }; saveSettings(); render(); app.querySelector(`[data-action=rem-day][data-v="${CSS.escape(String(b.dataset.v))}"]`)?.focus({ preventScroll: true }); }
  else if (action === 'next') { if (held()) return; if (S.feedback?.shownAt && S.session && !S.session.challenge) addStay(S.measure, Date.now() - S.feedback.shownAt); advance(); }      // après une erreur, la bonne réponse reste au moins trois secondes
  else if (action === 'home' || action === 'quit') { stopRace(); dropRecording(); if (S.session) { saveProgress(S.session.deck.id); if (!S.session.challenge) saveMeasure(); } S.stepAt = 0; S.view = 'home'; S.session = null; window.scrollTo?.(0, 0); render(); }
  else if (action === 'teacher') { if (!TEACHER) return; if (S.session) S.session = null; S.view = 'teacher'; S.notice = null; S.confirmDel = null; window.scrollTo?.(0, 0); render(); }
  else if (action === 'set') applySetting(b.dataset.key, b.dataset.value);
  else if (action === 'lang-pick') { const L = S.view === 'langs' ? S.langsFor : null, l = b.dataset.value; if (!L || !L.list.includes(l)) return; L.pick = L.pick.includes(l) ? L.pick.filter(x => x !== l) : [...L.pick, l]; b.setAttribute('aria-pressed', String(L.pick.includes(l))); }
  // « Autre » (demandes du 2 décembre 2026) : l'étudiant dit qu'il parle aussi d'autres langues. Il se coche avec les
  // langues proposées, sans rien décocher, et n'ajoute aucune note. Gardé sur l'appareil (réglages), pour que l'étudiant
  // le retrouve dans « Réglages » ; comme les langues, il n'entre pas dans la sauvegarde.
  else if (action === 'lang-none') { const L = S.view === 'langs' ? S.langsFor : null; if (!L) return; L.none = !L.none; b.setAttribute('aria-pressed', String(L.none)); }
  else if (action === 'lang-go') {
    const L = S.view === 'langs' ? S.langsFor : null; if (!L) return;
    S.langsAsked = langList([...S.langsAsked, ...L.list]); S.langs = langList([...S.langs.filter(l => !L.list.includes(l)), ...L.pick]).filter(l => S.langsAsked.includes(l)); S.langsOther = !!L.none;
    S.langsFor = null; S.view = 'home'; saveSettings();
    if (L.go === 'place') openPlace(L.id, true); else startSession(L.id, L.force, L.mode, true);
  }
  else if (action === 'lang-other') { S.langsOther = !S.langsOther; saveSettings(); render(); app.querySelector('[data-action=lang-other]')?.focus({ preventScroll: true }); }
  else if (action === 'lang-set') { const l = b.dataset.value; if (!S.langsAsked.includes(l)) return; S.langs = S.langs.includes(l) ? S.langs.filter(x => x !== l) : langList([...S.langs, l]); saveSettings(); render(); app.querySelector(`[data-action=lang-set][data-value="${CSS.escape(l)}"]`)?.focus({ preventScroll: true }); }
  else if (action === 'ff-add') { const box = b.closest('[data-friend]'), nxt = box?.querySelector('[data-ffblock][hidden]'); if (nxt) { nxt.hidden = false; nxt.querySelector('select')?.focus(); } if (box && !box.querySelector('[data-ffblock][hidden]')) b.hidden = true; }
  else if (action === 'rules') { S.view = 'rules'; S.rjOpen = null; S.rjCopied = null; window.scrollTo?.(0, 0); render(); }
  else if (action === 'rj-lang') { if (S.view !== 'rules' || !Object.hasOwn(LANG_NAMES, b.dataset.value)) return; S.rjLang = b.dataset.value; S.rjCopied = null; render(); app.querySelector(`[data-action="rj-lang"][aria-pressed="true"]`)?.focus(); }
  else if (action === 'rj-copy') {      // la réponse du presse-papier arrive plus tard : on ne redessine que si l'étudiant est encore sur la page
    if (S.view !== 'rules') return; const text = rjClip(rjLang());
    const done = how => { if (S.view !== 'rules') return; S.rjCopied = how; render(); const el = app.querySelector(how === 'fail' ? '[data-rjmanual]' : '.rjcopy'); el?.focus(); if (how === 'fail') el?.select(); };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => done('ok'), () => done('fail')); else done('fail');
  }
  else if (action === 'privacy') { S.view = 'privacy'; S.confirmWipe = false; S.notice = null; window.scrollTo?.(0, 0); render(); }
  else if (action === 'wipe') { S.confirmWipe = true; S.armedAt = Date.now(); render(); }
  else if (action === 'wipe-no') { S.confirmWipe = false; render(); }
  else if (action === 'wipe-yes') { if (!S.confirmWipe || S.view !== 'privacy' || !armed()) return; store.wipe().then(() => location.reload()); }       // tout est effacé sur cet appareil, puis l'application repart de zéro
  else if (action === 'herd') { if (!S.decks.some(x => x.id === id) || !S.progress[id] || isDone(id)) return; S.herdId = id; S.view = 'herd'; S.confirmReset = null; window.scrollTo?.(0, 0); render(); }
  else if (action === 'share') { const st = S.session.stats; navigator.clipboard?.writeText(plainSp(t('shareText', S.session.deck.name, S.session.tamed.length, st.ok, st.answered))).then(() => toast(t('copied')), () => toast(t('downloadFail'))); }
  else if (action === 'edit') { if (!TEACHER || !S.decks.some(d => d.id === id)) return; S.editId = id; S.view = 'edit'; S.editBack = null; if (b.closest('form')) S.notice = null; window.scrollTo?.(0, 0); render(); }
  // Conseil des gros paquets : « Modifier » ouvre le paquet sur le champ des jours conseillés.
  else if (action === 'edit-scenes') { if (!TEACHER || !S.decks.some(d => d.id === id)) return; S.editId = id; S.view = 'edit'; S.editBack = b.dataset.back === 'tuto' ? 'tuto' : null; S.notice = null; render(); const f = app.querySelector('.scenes-edit'); f?.scrollIntoView?.({ block: 'start' }); f?.querySelector('h2')?.setAttribute('tabindex', '-1'); f?.querySelector('h2')?.focus({ preventScroll: true }); }
  else if (action === 'edit-days') { if (!TEACHER || !S.decks.some(d => d.id === id)) return; S.editId = id; S.view = 'edit'; S.editBack = null; S.notice = null; render(); const f = app.querySelector('input[name=days]'); f?.scrollIntoView?.({ block: 'center' }); f?.focus({ preventScroll: true }); }
  // « J'ai compris » : le conseil des gros paquets se replie pour ce paquet ; il revient si le nombre de mots, les jours
  // conseillés ou « mots déjà vus en classe » changent (l'estimation n'est alors plus la même).
  else if (action === 'ack-load') { const dk = S.decks.find(x => x.id === id); if (!TEACHER || !dk) return; dk.loadSeen = loadSig(dk); saveDecks(); render(); }
  // Contrôle du paquet : la page entière. « data-back="tuto" » : on vient du pas à pas, le lien de retour y ramène.
  else if (action === 'audit') { if (!TEACHER || !S.decks.some(d => d.id === id)) return; if (S.session) S.session = null; S.auditId = id; S.auditBack = b.dataset.back === 'tuto' ? 'tuto' : null; S.audit = newAudit(); S.cardFrom = null; S.notice = null; S.view = 'audit'; window.scrollTo?.(0, 0); render(); app.querySelector('h1')?.focus({ preventScroll: true }); }
  else if (action.startsWith('ct-')) ctAct(action, b);
  // Repli provisoire : « Retour au pas à pas » est écrit par le morceau C ; d'ici la fusion, il ramène à l'espace enseignant.
  else if (action === 'fix-card') {      // depuis le contrôle du paquet : ouvre la fiche du mot touché
    const dk = S.decks.find(x => x.id === b.dataset.deck); if (!TEACHER || !dk || !Object.hasOwn(dk.byId, id)) return;
    const c = dk.byId[id]; S.cardFrom = null; S.editId = dk.id; S.cardId = id; S.draft = { image: c.image, image2: c.image2, audio: c.audio }; S.notice = null; S.view = 'card'; window.scrollTo?.(0, 0); render();
  }
  else if (action === 'card') { if (!TEACHER || !editing()) return; const c = Object.hasOwn(editing().byId, id) ? editing().byId[id] : undefined; S.cardFrom = null; S.cardId = id; S.draft = { image: c?.image, image2: c?.image2, audio: c?.audio }; S.notice = null; S.view = 'card'; window.scrollTo?.(0, 0); render(); }
  else if (action === 'clear') { S.draft[b.dataset.key] = undefined; const f = b.closest('form'), u = f[b.dataset.key + 'Url']; if (u) u.value = ''; for (const i of f.querySelectorAll('input[type=file][data-file]')) if (i.dataset.file === b.dataset.key) i.value = ''; showDraft(); }      // le champ de fichier est vidé aussi : sans cela, rechoisir le même fichier ne ferait rien
  else if (action === 'test-audio') { const f = b.closest('form'); speak({ word: f.word.value, audio: safeAudio(S.draft.audio) }, editing().lang); }
  else if (action === 'del-card') {
    // La fiche n'est pas détruite : elle passe dans « Fiches supprimées », d'où l'enseignant peut la remettre. La
    // progression des étudiants, rangée par identifiant de fiche, n'est pas touchée : une fiche remise la retrouve.
    if (!TEACHER || !editing()) return;
    const d = editing(), at = d.cards.findIndex(c => c.id === S.cardId);
    if (at < 0) return;
    const [gone] = d.cards.splice(at, 1);
    d.trash = [...(d.trash || []), { ...gone, trashedAt: at }]; d.demo = false; prepare(d); saveDecks(); if (S.cardFrom === 'audit') ctReturn(false); else { S.view = 'edit'; render(); } toast(t('cardDeleted'));
  }
  else if (action === 'undel-card') {
    if (!TEACHER || !editing()) return;
    const d = editing(), k = /^\d+$/.test(b.dataset.i || '') ? Number(b.dataset.i) : -1, tr = d.trash || [];
    if (!Object.hasOwn(tr, k)) return;
    const { trashedAt, ...c } = tr[k];
    if (Object.hasOwn(d.byId, c.id)) return toast(t('trashDup'));
    d.trash = tr.filter((_, j) => j !== k);
    d.cards.splice(Math.min(Number.isInteger(trashedAt) ? trashedAt : d.cards.length, d.cards.length), 0, c);
    d.demo = false; prepare(d); saveDecks(); render(); toast(t('cardRestored'));
  }
  else if (action === 'export') {
    const d = S.decks.find(x => x.id === id); if (!d) return; const name = exportName(d);
    download(name + '.json', deckToJSON(d), false);
    S.notice = { text: t('exported', name + '.json', siteBase(), t('openPacket')) }; render();      // l'enseignant envoie lui-même son fichier : plus de dossier du site ni de lien
  }
  else if (action === 'more') { if (TEACHER || (S.view || 'home') !== 'home' || !S.decks.some(x => x.id === id)) return; S.menuId = menu === id ? null : id; render(); (S.menuId ? app.querySelector('.moremenu button') : moreBtn(id))?.focus({ preventScroll: true }); app.querySelector('.moremenu')?.scrollIntoView?.({ block: 'nearest' }); }
  else if (action === 'join-mate') { if (TEACHER || (S.view || 'home') !== 'home' || !S.decks.some(x => x.id === id)) return; S.menuId = null; startJoin(id); }
  else if (action === 'fin') { if (TEACHER || (S.view || 'home') !== 'home' || !S.decks.some(x => x.id === id) || S.done.includes(id)) return; S.done = [...S.done, id]; S.finUndo = id; S.notice = null; S.confirmReset = null; saveSettings(); render(); app.querySelector('.finmsg')?.scrollIntoView?.({ block: 'nearest' }); app.querySelector('.finmsg button')?.focus({ preventScroll: true }); }
  else if (action === 'fin-undo' || action === 'resume') { if (TEACHER || !S.done.includes(id)) return; S.done = S.done.filter(x => x !== id); S.notice = null; saveSettings(); render(); const m = moreBtn(id); m?.closest('.deck')?.scrollIntoView?.({ block: 'nearest' }); m?.focus({ preventScroll: true }); }
  else if (action === 'reset-ask') { if (TEACHER || !S.decks.some(x => x.id === id) || isDone(id)) return; S.confirmReset = id; S.resetFrom = id; S.armedAt = Date.now(); render(); focusAsk(); }
  else if (action === 'drop') { if (TEACHER || (S.view || 'home') !== 'home' || !S.decks.some(x => x.id === id)) return; S.dropId = id; S.confirmReset = null; S.armedAt = Date.now(); render(); focusAsk(); }
  else if (action === 'name-ask') { if (!S.decks.some(x => x.id === id)) return; S.nameId = id; S.confirmReset = null; S.confirmDel = null; render(); const f = app.querySelector('form[data-submit=deck-name] input'); f?.focus({ preventScroll: true }); f?.select(); }
  else if (action === 'drop-yes') { if (TEACHER || S.dropId !== id || !armed()) return; dropDeck(id); }
  else if (action === 'ask-no') { if (TEACHER) { render(); return; } S.confirmReset = null; render(); (moreBtn(id) || [...app.querySelectorAll('[data-action="drop"]')].find(x => x.dataset.id === id))?.focus({ preventScroll: true }); }
  else if (action === 'del') { S.confirmDel = id; S.armedAt = Date.now(); render(); }
  else if (action === 'del-yes') { if (S.confirmDel !== id || !armed()) return; S.decks = S.decks.filter(d => d.id !== id); S.confirmDel = null; if (S.imgId === id) { S.imgId = null; S.loose = []; S.sheets = []; } saveDecks(); render(); }
  else if (action === 'rescue-del') { if (!S.rescue) return; S.decks = S.decks.filter(d => d.id !== id); S.rescue = false; S.view = 'home'; saveDecks(); render(); }
  else if (action === 'speak') speak(S.session.deck.byId[id], S.session.deck.lang, S.step?.activity?.say && S.step.card?.id === id && !S.feedback ? { say: S.step.activity.say } : {});
  else if (action === 'choose' && !S.feedback) {
    const o = S.step.activity.options[+b.dataset.i];
    if (o === S.step.activity.answer) ask({ ok: true }, { chosen: o }); else { cheer(commit({ ok: false }, { chosen: o })); render(); }
  }
  else if (action === 'skip' && !S.feedback) { commit({ ok: false }, { typed: '', chosen: null }); sfx('steps'); render(); }
  else if (action === 'reveal') { S.gate = true; render(); }
  else if (action === 'scene-img-del') { const d = editing(), i = +b.dataset.i; if (!TEACHER || !d || !d.sceneImages?.[i]) return; d.sceneImages[i] = ''; buildScenes(d); saveDecks(); S.notice = { text: t('saved') }; render(); }
  else if (action === 'scene-img-ask') {
    const d = editing(), sc = d?.sceneList?.[+b.dataset.i]; if (!TEACHER || !sc) return;
    const text = sceneImagePrompt({ lang: d.lang, text: sc.parts.map(p => p.text).join('') });
    const done = ok => { if (ok) toast(t('scImgCopied')); else { S.notice = { text: t('scImgCopyFail') }; render(); } };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => done(true), () => done(false)); else done(false);
  }
  else if (action === 'gap-start') { if (S.gapRun?.phase === 'offer') { S.gapRun.phase = 'fill'; render(); } }
  else if (action === 'gap-later') { if (S.gapRun?.phase === 'offer') { S.session.gapsLater(); saveProgress(S.session.deck.id); advance(); } }
  else if (action === 'gap-skip') { if (S.gapRun?.phase === 'fill' && !S.gapRun.fb) settleGap(false, { typed: '', skipped: true }); }
  else if (action === 'gap-next') {
    const R = S.gapRun; if (!R || !R.fb || held()) return;
    R.k++; R.fb = false; S.local = null; S.feedback = null;
    if (R.k >= S.step.gaps.length) { R.phase = 'done'; S.session.gapsFinished(S.step.scene.id); saveProgress(S.session.deck.id); }
    render();
  }
  else if (action === 'gap-end') { if (S.gapRun?.phase === 'done') advance(); }
  else if (action === 'scene-word') { S.sceneOpen = S.sceneOpen === id ? null : id; render(); }
  else if (action === 'scene-listen') { if (S.step?.scene) sayText(sceneText(S.step.scene), S.session.deck.lang); }
  else if (action === 'scene-next') { if (S.step?.scene && !S.session?.tour && !S.session?.preview) { markSceneRead(S.session.progress, S.step.scene.id); saveProgress(S.session.deck.id); } S.sceneOpen = null; advance(); }
  else if (action === 'showword') { S.wordShown = true; render(); autoSpeak(); }
  else if (action === 'remind') { download('pachynapse-rappel.ics', buildICS({ ...S.remind, days: myDays(), url: siteBase(), title: plainSp(t('remEvent')), note: plainSp(t('remNote')) }), false); toast(t('remOk')); }
  else if (action === 'race') startRace(id);
  else if (action === 'pv-challenge') startDefi(id, 1, true);
  else if (action === 'backup') saveBackup();
  else if (action === 'backup-yes') applyBackup();
  else if (action === 'backup-no') { S.pendingBackup = null; render(); }
  else if (action === 'race-pick') racePick(+b.dataset.i);
  else if (action === 'cant-listen' && !S.feedback) cantListen();
  else if (action === 'rec-start') recStart();
  else if (action === 'rec-stop') rec?.stop();
  else if (action === 'reveal-self' && !S.feedback) { keepInputs(); S.local = { ...(S.local || {}), phase: 1 }; S.spoke = S.step; render(); if (S.step.activity.type === 'speak') sayText(S.step.activity.model, S.session.deck.lang, { auto: true }); }
  else if (action === 'shadow') sayText(S.step.activity.model, S.session.deck.lang, { rate: 0.8 });
  else if (action === 'say-sentence') sayText(S.step.activity.model, S.session.deck.lang);
  else if (action === 'say-line') sayText(S.step.activity.items[+b.dataset.i].cloze.text, S.session.deck.lang);
  else if (action === 'self-retry' && !S.feedback) { const mine = S.local?.mine; dropRecording(); S.local = mine ? { mine } : null; render(); }      // recommencer tout de suite, sans être noté
  else if (action === 'say-model') sayText(S.step.activity.models[+b.dataset.i], S.session.deck.lang);
  else if (action === 'self' && !S.feedback) {
    // L'étudiant se juge en comparant avec le modèle : « comme le modèle », « j'ai hésité » ou « à revoir ».
    const v = b.dataset.v; S.spoke = S.step;
    // Se juger soi-même est indulgent : un « oui » compte comme une réussite hésitante, donc une révision plus proche.
    const fb = commit({ ok: v !== 'again' }, { hesitated: true, self: true });
    if (fb.tamed || fb.joined || !fb.ok) { sfx(fb.ok ? 'trumpet' : 'steps'); render(); } else { sfx('pop'); advance(); }
  }
  else if (action === 'felt' && S.feedback?.ask) {
    const v = b.dataset.v, was = S.feedback;
    const fb = commit({ ok: v !== 'lucky', note: was.note }, { chosen: was.chosen, typed: was.typed, shown: was.shown, hesitated: v === 'hard', lucky: v === 'lucky' });
    if (v === 'lucky') { toast(t('luckyNote')); advance(); }
    else if (fb.tamed || fb.joined) { sfx('trumpet'); render(); } else advance();
  }
  else if (action === 'tour') startTour(id);
  else if (action === 'key') { if ((S.view === 'session' && !S.feedback) || S.view === 'defi') typeKey(b); }
  else if (action === 'shift') { if ((S.view === 'session' && !S.feedback) || S.view === 'defi') { shiftKeys(b.closest('.keys'), b.getAttribute('aria-pressed') !== 'true'); answerField(b.closest('.study'))?.focus({ preventScroll: true }); } }
  else if (action === 'chunk' && !S.feedback && !S.dragged) {
    const L = S.local ??= { picked: [], lock: 0 }, k = +b.dataset.k, i = L.picked.indexOf(k);
    if (i < 0) L.picked.push(k); else if (i >= L.lock) L.picked.splice(i, 1);
    render();
  }
  else if (action === 'check-order' && !S.feedback) checkOrder();
  else if (action === 'match' && !S.feedback) {
    const a = S.step.activity, L = S.local ??= { done: [], errors: [] }, side = b.dataset.side;
    L.bad = null;
    if (side === 'l' && S.voice) speak(S.session.deck.byId[id], S.session.deck.lang, { auto: true });      // chaque mot se fait entendre quand on le touche
    if (!L.sel || L.sel.side === side) L.sel = { side, id };
    else {
      const word = side === 'l' ? id : L.sel.id, sense = side === 'r' ? id : L.sel.id;
      if (word === sense) { L.done.push(id); sfx('pop'); }
      else { if (!L.errors.includes(word)) L.errors.push(word); L.bad = ['l' + word, 'r' + sense]; sfx('steps'); }
      L.sel = null;
      if (L.done.length === a.left.length) commit({ ok: !L.errors.length }, { missed: L.errors });
    }
    render();
  }
  else if ((action === 'bank-word' || action === 'bank-gap') && !S.feedback) {
    const L = S.local ??= { fill: S.step.activity.items.map(() => null), cur: 0 };
    if (action === 'bank-gap') { if ((L.kept || []).includes(+b.dataset.i)) return; L.cur = +b.dataset.i; L.fill[L.cur] = null; }
    else if (L.cur >= 0) { L.fill[L.cur] = +b.dataset.k; L.cur = L.fill.indexOf(null); }
    render();
  }
  else if (action === 'check-bank' && !S.feedback) {
    const a = S.step.activity, L = S.local;
    const wrong = a.items.map((it, i) => (a.bank[L.fill[i]] !== it.answer ? i : -1)).filter(i => i >= 0);
    if (wrong.length && !L.again) {      // second essai : les phrases justes restent, les autres reçoivent leur indice de sens
      L.again = true; L.kept = a.items.map((_, i) => i).filter(i => !wrong.includes(i)); L.cue = wrong;
      wrong.forEach(i => { L.fill[i] = null; }); L.cur = wrong[0]; sfx('steps'); return render();
    }
    L.missed = wrong.map(i => a.items[i].id);
    cheer(commit({ ok: !L.missed.length }, { missed: L.missed, assisted: !!L.again })); render();
  }
  else if (action === 'challenge') startDefi(id, +b.dataset.stage);
  else if (action === 'defi-again') defiAgain(id, b.dataset.stage);
  else if (action === 'sort') { if (!TEACHER || !S.decks.some(d => d.id === id)) return; S.sortId = id; S.notice = null; S.view = 'sort'; window.scrollTo?.(0, 0); render(); }
  else if (action === 'sort-all') { const boxes = [...(b.closest('fieldset')?.querySelectorAll('input[type=checkbox]') ?? [])], on = boxes.some(x => !x.checked); for (const x of boxes) x.checked = on; }
  else if (action === 'sort-confirm' || action === 'sort-move' || action === 'sort-gender') {
    if (!TEACHER || S.view !== 'sort') return;
    const d = S.decks.find(x => x.id === S.sortId); if (!d) return;
    const picked = name => [...app.querySelectorAll(`input[name="${name}"]:checked`)].filter(x => Object.hasOwn(d.byId, x.value)).map(x => d.byId[x.value]);      // jamais une clé héritée (« __proto__ »)
    if (action === 'sort-gender') { const g = b.dataset.g; if (!['m', 'f', 'mf'].includes(g)) return; sortApply(picked('gpick').filter(c => kindOf(c) === 'nom'), c => { c.gender = g; }, 'sortSavedG'); return; }
    // Confirmer un groupe : toutes ses fiches encore sans catégorie. Ranger : seulement les fiches cochées, où qu'elles soient.
    const kind = action === 'sort-confirm' ? b.dataset.kind : app.querySelector('[data-sortkind]')?.value;
    if (!KINDS.includes(kind)) { if (action === 'sort-move') toast(t('sortChooseFirst')); return; }      // « Choisis une catégorie » : rien n'est rangé par défaut
    sortApply(action === 'sort-confirm' ? unsorted(d).filter(c => suggestKind(c, d.lang) === kind) : picked('pick'), c => { c.pos = kind; }, 'sortSaved');
  }
  else if (action === 'images') { if (!TEACHER || !S.decks.some(d => d.id === id)) return; if (S.imgId !== id) { S.sheets = []; S.loose = []; } S.imgId = id; /* les images en attente d'un paquet ne se perdent pas quand on passe par un autre écran */ S.notice = null; S.view = 'images'; window.scrollTo?.(0, 0); render(); }
  else if (action === 'swap-sheets') {
    const d = S.decks.find(x => x.id === S.imgId), n = S.sheets.length, total = [1, 1, 2, 6, 24, 120][Math.min(n, 5)];
    S.perm = (S.perm + 1) % total;
    cutSheets(d, nthPerm(S.sheets, S.perm)).then(() => saveDecks()).catch(() => {}).then(render);
  }
  else if (action === 'assign-image' && S.loose.length) { const d = S.decks.find(x => x.id === S.imgId); if (!TEACHER || !d || !d.byId[id]) return; const img = safeUrl(S.loose.shift()); if (!img) return render(); d.byId[id].image = img; saveDecks(); render(); }
  else if (action === 'skip-image') { S.loose.shift(); render(); }
  else if (action === 'reset') { S.confirmReset = id; S.armedAt = Date.now(); render(); }
  else if (action === 'reset-yes') { if (S.confirmReset !== id || !armed()) return; S.progress[id] = {}; S.confirmReset = null; saveProgress(id); if (S.view === 'plan') { S.view = 'home'; S.planId = null; S.planOpts = null; window.scrollTo?.(0, 0); } render(); }
  else if (action === 'dl') download(MODELS[model].file, MODELS[model].csv);
  else if (action === 'copy') navigator.clipboard?.writeText(MODELS[model].csv).then(() => toast(t('copied')), () => toast(t('downloadFail')));
  else if (action === 'try') addDeck(MODELS[model].csv, MODELS[model].name, MODELS[model].lang, false, MODELS[model].level || 'A2');
});
// Règles du jeu : une seule rubrique ouverte à la fois. Les navigateurs récents le font seuls (attribut « name ») ; les autres
// passent par ici. La rubrique ouverte est retenue, pour rester ouverte quand la page se redessine (langue, copie).
app.addEventListener('toggle', e => { const d = e.target; if (S.view !== 'rules' || !d?.matches?.('details.rj')) return; const i = +d.dataset.rj;
  if (d.open) { S.rjOpen = i; for (const o of app.querySelectorAll('details.rj[open]')) if (o !== d) o.open = false; } else if (S.rjOpen === i) S.rjOpen = null; }, true);
app.addEventListener('submit', e => {
  e.preventDefault();
  const kind = e.target.dataset.submit;
  if (kind === 'gate') { if (S.locked && !S.door?.busy) openGate(e.target.code.value); return; }
  if (S.locked || sbBusy) return;
  if (kind === 'gate-make') { makeGate(e.target.code.value, e.target.again.value); return; }
  if (kind === 'import') {
    if (!TEACHER) return;      // ce formulaire n'existe que dans l'espace enseignant
    const f = e.target, raw = f.days.value.trim();
    if (raw && !adviseDays(raw)) { S.notice = { bad: true, text: t('errDays', PLAN_DAYS.min, PLAN_DAYS.max) }; toast(S.notice.text); return; }
    importPacket({ files: [...f.files.files], text: f.text.value, name: f.name.value.trim(), lang: f.lang.value, level: f.level.value, days: adviseDays(raw), seen: f.seen.checked });
  }
  else if (kind === 'card') { if (TEACHER && editing()) saveCard(e.target); }
  else if (kind === 'scenes') {
    if (!TEACHER || !editing()) return; const d = editing();
    const areas = [...e.target.querySelectorAll('textarea[name=scene]')], old = d.sceneImages || [];
    d.scenes = areas.map(x => x.value); d.sceneImages = areas.map(x => old[+x.dataset.i] || '');      // chaque image reste avec sa scène
    buildScenes(d); d.demo = false; saveDecks(); S.notice = { text: t('saved') }; render();
  }
  else if (kind === 'rename') {
    if (!TEACHER || !editing()) return; const d = editing(), f = e.target, n = f.name.value.trim(), raw = f.days.value.trim(), days = adviseDays(raw);
    // Jours conseillés : un nombre de 4 à 60, ou rien. Une valeur refusée n'est jamais enregistrée en silence : le message dit quoi écrire.
    if (raw && !days) { S.notice = { bad: true, text: t('errDays', PLAN_DAYS.min, PLAN_DAYS.max) }; toast(S.notice.text); return; }
    if (n) { d.name = n; d.lang = f.lang.value; d.level = f.level.value; d.multi = f.multi.value === '1' || undefined; d.days = days || undefined; d.seen = f.seen.checked ? true : undefined; d.demo = false; saveDecks(); S.notice = { text: t('saved') }; render(); }
  }
  else if (kind === 'deck-name') {
    const d = S.decks.find(x => x.id === S.nameId && x.id === e.target.dataset.id), n = e.target.elements.name.value.replace(/\s+/g, ' ').trim().slice(0, 80); if (!d || !n) return;
    S.nameId = null; if (n !== d.name) { d.name = n; saveDecks(); const P = S.progress[d.id]; if (P) { if (TEACHER) delete P._name; else P._name = { name: n }; saveProgress(d.id); } S.notice = { text: t('renamed', n) }; } render();
  }
  else if (kind === 'cw' || kind === 'defi-write' || kind === 'ph' || kind === 'twjoin') defiSubmit(kind, e.target);
  else if (kind === 'gap' && !S.feedback) submitGap(e.target.answer.value);
  else if (kind === 'typed' && !S.feedback) submitTyped(e.target.answer2 ? [e.target.answer.value, e.target.answer2.value] : e.target.answer.value);
});
function applySetting(k, v) {
  if (!['sense', 'lang', 'help', 'minutes', 'sound', 'voice'].includes(k)) return;          // seuls les réglages connus se modifient
  S[k] = k === 'minutes' ? +v : k === 'sound' || k === 'voice' ? v === '1' : v;
  // Lire les traductions dans une langue, c'est la parler : elle est cochée aussi dans « Autres langues que je parle » (3 décembre).
  if (k === 'help' && COMMON_LANGS.includes(v)) { S.langsAsked = langList([...S.langsAsked, v]); S.langs = langList([...S.langs, v]); }
  saveSettings(); render();
  app.querySelector(`[data-action=set][data-key="${k}"][data-value="${CSS.escape(String(v))}"]`)?.focus({ preventScroll: true });      // le réglage touché garde la touche active
  if (k === 'sound' && S.sound) sfx('pop');
}
// Une image qui ne peut pas s'afficher ne laisse jamais un exercice sans contenu : dans un choix parmi des images,
// tous les choix repassent en texte ; ailleurs, l'image disparaît simplement.
app.addEventListener('error', e => {
  const img = e.target; if (img?.tagName !== 'IMG' || img.dataset.preview) return;      // l'aperçu de l'éditeur reste en place, même vide
  const options = img.closest('.options');
  if (!img.getAttribute('src') && !options) return;      // dans un choix, une image sans adresse est une image manquante comme une autre
  if (options) options.classList.add('nopics'); else img.remove();
}, true);
app.addEventListener('change', e => {
  if (S.locked || sbBusy) return;
  if (e.target.dataset.action === 'lab-deck' && TEACHER) { S.lab = { id: e.target.value }; return render(); }      // page « Tester les défis » : un autre paquet
  if (e.target.dataset.file === 'tuanswer') { const f = e.target.files?.[0]; e.target.value = ''; return tuFile(f); }      // la réponse de l'IA, en fichier
  if (e.target.dataset.file === 'tulist') { const f = e.target.files?.[0]; e.target.value = ''; return xlFile(f); }      // ma liste de mots, dans un fichier Excel
  if (e.target.dataset.xl !== undefined && TEACHER) return xlSet(e.target.dataset.xl, e.target);
  if (e.target.dataset.sclost !== undefined && TEACHER) return scFix(e.target);
  if (e.target.dataset.file) return attach(e.target);
  if (e.target.dataset.imw !== undefined) return imToggle(e.target);      // pas à pas : un mot à dessiner coché ou décoché
  if (e.target.dataset.remind) { if (S.sandbox) { e.target.value = (S.remind && S.remind.time) || '18:00'; return toast(t('sbNoRemind')); } S.remind = { ...S.remind, time: e.target.value || '18:00' }; return saveSettings(); }      // en mode essai, les vrais rappels de l'appareil ne changent pas
  if (e.target.dataset.fflang !== undefined) { const o = e.target.closest('[data-ffblock]')?.querySelector('[data-ffother]'); if (o) o.hidden = e.target.value !== '+'; return; }      // « Autre langue » : un champ pour l'écrire
  if (e.target.dataset.ffpartial !== undefined) { const k = e.target.closest('[data-ffblock]'); if (k) { k.querySelectorAll('[data-fftotal]').forEach(x => { x.hidden = e.target.checked; }); k.querySelector('[data-ffparts]').hidden = !e.target.checked; } return; }      // deux mots qui ont parfois le même sens : deux sens à écrire, plus de mot juste
  if (e.target.name === 'word' && e.target.form?.dataset.submit === 'card') syncTonic(e.target.form);      // la case du pronom suit le mot
  if (e.target.name === 'word' && e.target.form?.dataset.submit === 'card') syncSecond(e.target.form);      // la seconde image suit le mot (deux formes ou une seule)
  if (e.target.dataset.pos !== undefined) {      // la case « aussi… » n'existe que pour un verbe, un auxiliaire ou un modal
    const box = e.target.form?.querySelector('[data-also]'), dual = dualOf(e.target.value);
    if (box) { box.hidden = !dual; box.querySelector('input').checked = false; if (dual) box.querySelector('span').textContent = t(dual === 'verbe' ? 'fAlsoVerb' : 'fAlsoAux'); }
    { const ei = e.target.form?.querySelector('[data-either]'); if (ei) ei.hidden = !eitherFits(editing()?.lang, e.target.value); }      // la case de la particule : verbes à particule anglais seulement
    syncTonic(e.target.form);        // la case du pronom suit la catégorie et le mot
    syncSecond(e.target.form);       // la seconde image suit la catégorie et le mot
    syncLiteral(e.target.form);      // la case de l'image littérale suit la catégorie et l'image ; la coche est gardée si l'on ne fait que traverser une autre catégorie, l'enregistrement la retire pour un nom ou sans image
    const line = e.target.form?.querySelector('[data-kindline]'), text = e.target.value ? kindLine(kindOf({ pos: e.target.value }), editing()?.lang) : '';
    if (line) { line.innerHTML = text; line.hidden = !text; }      // kindLine ne rend que des textes de l'appli, échappés : une catégorie inconnue, venue d'un paquet, n'a pas d'exemple
    return;
  }
  if (e.target.dataset.grid) {                 // grille des planches : colonnes ou rangées
    const d = S.decks.find(x => x.id === S.imgId), G = gridOf(d.grid);
    G[e.target.dataset.grid] = +e.target.value; d.grid = `${G.cols}x${G.rows}`;
    (S.sheets.length ? cutSheets(d, nthPerm(S.sheets, S.perm)) : Promise.resolve()).then(() => saveDecks()).catch(() => {}).then(render);
  }
});
app.addEventListener('input', e => {
  if (S.locked || sbBusy) return;
  if (e.target.dataset?.tu && S.view === 'tuto' && S.tuto && !S.tu.help) return tuInput(e.target.dataset.tu, e.target);
  if (e.target.dataset.input === 'ct-search') { if (S.view !== 'audit' || !S.audit) return; S.audit.q = e.target.value.slice(0, 80); const box = app.querySelector('#ct-res'); if (box) box.innerHTML = ctResults(S.audit.q); return; }      // seule la liste des résultats change : le champ garde le clavier
  if (e.target.dataset.input !== 'search') return;
  const q = e.target.value.trim().toLowerCase();
  for (const li of app.querySelectorAll('.cardlist li')) li.hidden = !!q && !li.dataset.text.includes(q);
});
document.addEventListener('keydown', e => {
  if (S.locked || sbBusy) return;
  if (S.view === 'race' && !S.race?.over) { const k = ['1', '2', '3', '4'].indexOf(e.key); if (k >= 0) racePick(k); return; }
  if (S.view !== 'session' || S.feedback || !S.step?.activity?.options) return;
  const i = ['1', '2', '3', '4'].indexOf(e.key);
  if (i >= 0) app.querySelector(`.option[data-i="${i}"]`)?.click();
});

// Menu « Plus » : un toucher ailleurs le ferme ; Échap le ferme et rend le focus au bouton ; les flèches passent d'un choix à l'autre.
// Échap annule aussi une confirmation ouverte depuis ce menu.
document.addEventListener('pointerdown', e => { if (S.menuId && !e.target.closest?.('.morewrap')) shutMenu(); });      // « pointerdown » : sur iPhone, un « click » hors d'un bouton ne remonte pas jusqu'au document
app.addEventListener('focusout', e => { if (S.menuId && e.relatedTarget && !e.relatedTarget.closest?.('.morewrap')) shutMenu(); });
document.addEventListener('keydown', e => {
  if (TEACHER || S.locked || sbBusy || (S.view || 'home') !== 'home') return;
  if (e.key === 'Escape' && S.menuId) { const id = S.menuId; shutMenu(); moreBtn(id)?.focus({ preventScroll: true }); }
  else if (e.key === 'Escape' && (S.dropId || (S.resetFrom && S.confirmReset === S.resetFrom))) { const id = S.dropId || S.resetFrom; S.dropId = S.resetFrom = S.confirmReset = null; render(); (moreBtn(id) || [...app.querySelectorAll('[data-action="drop"]')].find(x => x.dataset.id === id))?.focus({ preventScroll: true }); }
  else if (S.menuId && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
    const items = [...app.querySelectorAll('.moremenu button')], i = items.indexOf(document.activeElement), n = items.length; if (!n) return;
    e.preventDefault(); items[e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : e.key === 'ArrowDown' ? (i + 1) % n : (i - 1 + n) % n].focus({ preventScroll: true });
  }
});

// Mot en deux morceaux, deux champs : « Entrée » (la touche « suivant » d'un téléphone) dans le premier champ passe au second,
// sans valider ; dans le second, elle valide. La validation se fait aussi par le bouton, quel que soit le champ actif.
app.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.isComposing || S.locked || sbBusy) return;
  const f = e.target.closest?.('form.typed.split'), next = f && e.target.name === 'answer' ? f.querySelector('input[name="answer2"]:not(:disabled)') : null;
  if (next) { e.preventDefault(); next.focus({ preventScroll: true }); }
});
app.addEventListener('focusin', e => { if (e.target.matches?.('form.typed input')) lastField = e.target.name; });

// Appuyer sur une touche d'accent ne retire pas le curseur du champ : le clavier du téléphone reste ouvert.
app.addEventListener('mousedown', e => { if (e.target.closest?.('.key')) e.preventDefault(); });

// Glisser-déposer des morceaux de phrase (souris, doigt ou stylet). Toucher un morceau fait la même chose :
// le glisser n'est jamais obligatoire, pour le clavier et les personnes qui ne peuvent pas maintenir un appui.
let drag = null;
app.addEventListener('pointerdown', e => {
  const c = e.target.closest?.('.chunk[data-action="chunk"]:not(:disabled)');
  if (c && !S.feedback && !S.locked) drag = { k: +c.dataset.k, x: e.clientX, y: e.clientY, el: c, ghost: null };
});
document.addEventListener('pointermove', e => {
  if (!drag) return;
  if (!drag.ghost) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 10) return;
    drag.ghost = drag.el.cloneNode(true); drag.ghost.classList.add('ghost'); document.body.append(drag.ghost); drag.el.classList.add('lifted');
  }
  drag.ghost.style.left = e.clientX + 'px'; drag.ghost.style.top = e.clientY + 'px';
});
const endDrag = e => {
  const d = drag; drag = null;
  if (!d?.ghost) return;
  d.ghost.remove(); S.dragged = true; setTimeout(() => { S.dragged = false; }, 0);
  if (e.type === 'pointerup') dropChunk(d.k, e.clientX, e.clientY); else render();
};
document.addEventListener('pointerup', endDrag);
document.addEventListener('pointercancel', endDrag);

load().then(render).catch(err => { app.innerHTML = `<p class="banner warn">${esc(err.message)}</p>`; });

// Accès réservé aux tests automatiques (tests/browser_test.py).
// Accès à l'état pour les tests : seulement sur un poste de développement, jamais sur le site en ligne.
if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) window.__pachynapse = { get step() { return S.step; }, get state() { return S; }, rerender: render, pachy: id => { S.hello = { id, t0: performance.now() }; render(); } };
