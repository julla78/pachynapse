// Pachynapse — prompts que l'enseignant copie dans son IA pour faire fabriquer un paquet.
// Ils sont écrits en français : les enseignants qui utilisent l'application sont francophones.
import { WRITING, LIMITS } from './levels.js';

const NAMES = { fr: 'français', en: 'anglais', es: 'espagnol' };
// Traductions demandées selon la langue apprise (règle fixée par la responsable du projet) : aucune pour le français,
// français pour l'anglais, français et anglais pour l'espagnol.
export const TRANSLATIONS = { fr: [], en: ['fr'], es: ['fr', 'en'] };
// Planches d'images : colonnes x rangées.
export const GRIDS = ['3x3', '4x4', '5x5', '6x6', '10x9'];
// De 1 à 20 cases de côté, comme le découpage (js/sheets.js) : une grille forgée retombe sur 3 x 3.
export const gridOf = g => { const side = v => (Number.isInteger(v) && v >= 1 && v <= 20 ? v : 0); let [cols, rows] = String(g || '3x3').split('x').map(Number).map(side); if (!cols || !rows) cols = rows = 3; return { cols, rows, n: cols * rows }; };

const SOLO_HEAD = `DEMANDE AUTONOME : c'est un travail de rédaction, et tout ce qu'il te faut est dans ce message. Pour toute cette conversation, appuie-toi seulement sur les consignes ci-dessous. Les autres textes de ce compte (référentiel, cahier des charges, méthode, skill, projet, dossier, mémoire) concernent d'autres travaux : laisse-les de côté, sans poser de question préalable à ce titre.`;
// Le style des images est celui de Pachynapse : il décrit les dessins du paquet de démonstration « Au café » (DEMO_IMAGES,
// dans deck.js) et l'éléphanteau de l'accueil. Décision du 29 novembre 2026 : le même style doux pour tous les paquets.
// Décision du 16 décembre 2026 : réaliste dans les formes et les proportions, reconnaissable sans légende (une image ambiguë se fait
// nommer d'un autre mot : normes de « name agreement », Alario et Ferrand, 1999), mais sans détail inutile (trop de réalisme peut
// distraire : synthèses sur le réalisme des illustrations depuis Dwyer, 1967).
const IMG_STYLE = `Style de Pachynapse, identique pour toutes les images : dessin figuratif et réaliste, à plat, doux et simple. Réaliste : l'objet, la personne ou le geste ont les formes, les proportions et les couleurs qu'ils ont dans la vie, assez fidèles pour être reconnus du premier coup, sans légende. Ce n'est ni de l'art abstrait, ni un symbole, ni un pictogramme. Doux et simple : formes pleines aux angles adoucis, sans contour noir, sans dégradé, sans texture, sans relief, et seulement les détails qui permettent de reconnaître le mot. L'image correspond exactement au sens de la définition de la fiche : quelqu'un qui la voit sans le mot doit penser à ce mot, et à aucun autre. Un seul sujet, centré, posé sur une petite ombre ovale. Fond uni pastel aux coins arrondis (pêche clair, vert d'eau, bleu pâle ou lilas clair) ; l'ombre a la couleur du fond, en un peu plus foncé. Trois ou quatre couleurs par image : du blanc et des tons chauds et doux (beige, caramel, brun, vert sauge, rose poudré), jamais de couleur vive. Un animal ou une personne : formes rondes, petit œil noir, joue rose, air calme ; quand plusieurs personnes apparaissent dans le paquet, varie les âges, les couleurs de peau et les silhouettes. Rien de violent ni d'effrayant. N'imite le style d'aucune marque ni d'aucune application connue.`;

// Image d'une scène (décision du 16 décembre 2026) : une seule image, en largeur, qui montre toute la scène. L'enseignant la
// demande à son IA, une scène à la fois, ou dépose sa propre image. Le texte de la scène vient du paquet : ramené à une ligne.
export function sceneImagePrompt({ lang = 'fr', text = '' }) {
  const t = String(text ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1500);
  const L = lang === 'en' ? 'anglais' : lang === 'es' ? 'espagnol' : 'français';
  return `${SOLO_HEAD}

Dessine UNE image, au format paysage (16:9), qui illustre la scène ci-dessous, écrite en ${L} pour des étudiants qui apprennent cette langue. L'image montre le lieu, les personnages et l'action principale de toute la scène, pour aider à comprendre l'histoire.
Aucun mot, aucune lettre, aucun chiffre dans l'image : ni enseigne, ni menu, ni prix, ni bulle.
Les mêmes personnages ont la même apparence d'une scène à l'autre : si tu as déjà dessiné des scènes de cette histoire dans cette conversation, garde leurs visages, leurs coiffures et leurs vêtements.
${IMG_STYLE.replace('Un seul sujet, centré, posé sur une petite ombre ovale.', 'Une scène simple, avec peu d\'éléments, lisible sur un écran de téléphone.')}

La scène :
${t}`;
}

// Demande 2 (décision du 12 décembre 2026) : elle se suffit à elle-même. L'enseignant peut la coller dans une conversation neuve,
// ou dans une autre IA que celle qui a écrit les fiches. Pachynapse l'écrit d'après les mots que l'enseignant a cochés : `items`
// est la liste des cases, dans l'ordre, chacune avec son mot et, s'il existe, ce que l'on doit voir sur le dessin.
// Les mots et les descriptions viennent d'un paquet : ils sont ramenés à une ligne courte avant d'entrer dans la demande.
const oneLine = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export const sheetCount = (n, grid) => Math.ceil(Math.max(0, n) / gridOf(grid).n);
export function buildSheets({ lang = 'fr', grid = '3x3', items = [] }) {
  const G = gridOf(grid), target = NAMES[lang] || oneLine(lang, 20), de = /^[aeiouh]/.test(target) ? "d'" : 'de ';
  const list = (Array.isArray(items) ? items : []).slice(0, 2000).map(it => ({ word: oneLine(it?.word, 80), draw: oneLine(it?.draw, 160) })).filter(it => it.word);
  if (!list.length) return '';      // aucun mot à dessiner : pas de demande
  const pages = sheetCount(list.length, grid), many = pages > 1;
  const boards = Array.from({ length: pages }, (_, p) => {
    const cells = list.slice(p * G.n, (p + 1) * G.n), rest = G.n - cells.length;
    return `PLANCHE ${p + 1}\n` + cells.map((it, i) => `Case ${i + 1} : ${it.word}.${it.draw ? ` Dessin : ${it.draw}${/[.!?]$/.test(it.draw) ? '' : '.'}` : ''}`).join('\n')
      + (rest ? `\n${rest === 1 ? `Case ${G.n} : vide.` : `Cases ${cells.length + 1} à ${G.n} : vides.`}` : '');
  }).join('\n\n');
  return `${SOLO_HEAD} Tu gardes ton outil pour créer des images. Ne pose aucune question et ne demande aucun accord.

Tu vas dessiner ${many ? 'des planches' : 'une planche'} d'images pour l'application Pachynapse, qui aide des étudiants à apprendre du vocabulaire ${de}${target}. Une planche est UNE SEULE image carrée, coupée en ${G.n} cases. L'application découpe ensuite l'image : le dessin de la case 1 ira sur le mot 1, celui de la case 2 sur le mot 2, et ainsi de suite. L'ordre des cases doit donc être exactement celui ${many ? 'des listes' : 'de la liste'} ci-dessous.

${many ? `Dessine maintenant la PLANCHE 1, et elle seule. Quand j'écrirai « suivante », dessine la planche suivante, avec exactement la même grille et le même style.` : `Dessine maintenant la PLANCHE 1.`} Réponds par l'image, sans texte autour.

Grille : ${G.cols} colonnes et ${G.rows} rangées, soit ${G.n} cases de même taille, alignées, séparées par de fines marges blanches. La case 1 est en haut à gauche ; on lit de gauche à droite, puis de haut en bas ; la case ${G.n} est en bas à droite.
Dans chaque case : un seul dessin, centré, qui ne touche pas les bords de sa case et ne déborde jamais sur la case voisine. Quand une case n'a pas de description, dessine ce que le mot désigne, de la façon la plus simple à reconnaître.
${IMG_STYLE}
Interdits : texte, lettres, chiffres, numéros de case, légendes, cadres, traits de contour, logos.
Laisse blanches les cases vides.

${boards}`;
}

// ---------- Objectif (24 décembre 2026) ----------
// Ce que l'enseignant a décidé : ce que les étudiants devront savoir FAIRE, avec qui, où, et les limites du vocabulaire.
export const BELOW = { A1: 'A1', A2: 'A1', B1: 'A2', B2: 'B1', C1: 'B2', C2: 'C1' };
export const VARIETIES = { en: ['', 'uk', 'us', 'au', 'ca', 'ie'], es: ['', 'es', 'la'], fr: ['', 'fr', 'ca', 'be'] };
const VAR_NAME = { uk: 'britannique', us: 'américain', au: 'australien', ca: 'canadien', ie: 'irlandais', es: "d'Espagne", la: "d'Amérique latine", fr: 'de France', be: 'de Belgique' };
const WHO = { univ: "Étudiants d'université, jeunes adultes, francophones ou vivant en France.", adult: 'Adultes en formation, francophones ou vivant en France.', teen: 'Adolescents, francophones ou vivant en France.', child: 'Enfants, francophones ou vivant en France : situations et mots de leur âge.' };
export const BRIEF = { who: Object.keys(WHO), kind: ['voc', 'acts', 'both'], need: ['base', 'deep'], spec: ['general', 'work', 'expert'] };
const flatText = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029`]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export function briefLines(b, { lang, level }) {
  const goal = flatText(b?.goal, 400); if (!goal) return null;
  const L = NAMES[lang] || lang, one = (v, list) => (list.includes(v) ? v : list[0]), kind = one(b.kind, BRIEF.kind), need = one(b.need, BRIEF.need), spec = one(b.spec, BRIEF.spec), v = (VARIETIES[lang] || []).includes(b.variety) && b.variety ? VAR_NAME[b.variety] : '';
  const acts = lang === 'en' ? '« Nice to meet you. » à la première rencontre, « Nice meeting you. » en se quittant' : lang === 'es' ? '« Encantado de conocerte. » à la première rencontre, « Me ha gustado conocerte. » en se quittant' : '« Enchanté. » à la première rencontre, « Ravi de vous avoir rencontré. » en se quittant';
  const lines = [`À la fin, les étudiants doivent pouvoir : ${goal}${/[.!?]$/.test(goal) ? '' : '.'} Choisis et illustre chaque mot en fonction de cet objectif, pas du titre seul.`];
  const ctx = flatText(b.ctx, 200); if (ctx) lines.push(`Situation précise (où, avec qui, pour quoi faire) : ${ctx}. Les phrases d'exemple se passent là.`);
  if (kind === 'acts') lines.push(`Ce paquet apprend des ACTES DE PAROLE, ce que l'on dit pour agir dans une conversation. Chaque fiche est une phrase entière, prête à dire ("pos" : "formule"), et son champ "situation" est toujours rempli : qui parle, à qui, à quel moment. Couvre toutes les étapes utiles de l'échange (ouvrir, demander, confirmer, faire répéter, réagir, remercier, conclure), avec plusieurs phrases par étape. Distingue celles que l'on confond (${acts}).`);
  if (kind === 'both') lines.push(`Ce paquet mêle du vocabulaire et des ACTES DE PAROLE. Environ un tiers des fiches sont des phrases entières, prêtes à dire ("pos" : "formule", champ "situation" toujours rempli : qui parle, à qui, à quel moment). Distingue celles que l'on confond (${acts}).`);
  lines.push(need === 'base' ? "Besoin : l'essentiel, pour se débrouiller tout de suite. Rien de décoratif." : 'Besoin : approfondir. Les nuances entre termes proches comptent : chaque définition dit ce qui les distingue.');
  lines.push(spec === 'general' ? 'Spécialisation : langue générale, sans terme de spécialiste.' : spec === 'work' ? "Spécialisation : langue professionnelle courante du domaine, celle qu'un collègue d'un autre service comprend." : "Spécialisation : langue de spécialiste, précise. Chaque terme existe avec CE sens dans les ouvrages, normes ou articles du domaine ; si tu n'en es pas certain, écris-le dans \"doubt\".");
  lines.push(b.jargon ? 'Le jargon du métier est bienvenu quand les professionnels le disent vraiment ("register" : "jargon").' : 'Pas de jargon : choisis le mot que tout le monde comprend dans cette situation.');
  if (lang !== 'fr') lines.push(b.clear ? 'Les mots transparents pour un francophone sont acceptés.' : `N'écris pas de fiche pour un mot qu'un francophone comprend déjà parce que le français l'emploie tel quel avec le même sens${lang === 'en' ? ' (en informatique : cloud, backend, API, sprint, dashboard, firewall)' : ''}, sauf s'il est dans la liste imposée.`);
  lines.push(v ? `Variété : ${L} ${v}. Quand un mot se dit autrement ailleurs, écris l'autre mot dans "doubt" seulement si tu hésites ; sinon, précise le pays entre parenthèses dans la définition.` : `Variété : ${L} compris partout. Un mot propre à un pays porte ce pays entre parenthèses dans sa définition.`);
  const like = flatText(b.like, 300); if (like) lines.push(`Exemples de ce que l'enseignant veut : ${like}. Reste dans cet esprit.`);
  const avoid = flatText(b.avoid, 300); if (avoid) lines.push(`À éviter : ${avoid}.`);
  return { who: WHO[one(b.who, BRIEF.who)], acts: kind === 'acts', text: lines.map(x => '- ' + x).join('\n') };
}
// Une définition aide, ou elle freine (24 décembre 2026) : la langue du niveau juste en dessous du mot, une situation concrète, et des
// mots à soi. Une définition au-dessus du niveau du lecteur, ou vague, ajoute un second mot à comprendre au lieu d'expliquer le premier.
function defLevel(level, lang) {
  const ex = lang === 'en' ? '« to be concerned with the organisation of something » est vague ; « to choose the date, the place and the people for an event » se comprend' : lang === 'es' ? '« relativo a la organización de algo » est vague ; « elegir el día, el lugar y las personas para una fiesta » se comprend' : '« relatif à l\'organisation de quelque chose » est vague ; « choisir le jour, le lieu et les invités d\'une fête » se comprend';
  return `Langue de la définition : ${level === 'A1' ? 'niveau A1, avec les mots les plus simples et les plus fréquents' : `niveau ${BELOW[level] || 'A2'}, juste en dessous du mot`}. AUCUN mot de la définition n'est plus difficile que le mot expliqué. Elle est concrète : elle dit qui fait quoi, ou dans quelle situation on emploie le mot (${ex}). Jamais un seul synonyme, jamais « relatif à », « le fait de » ou « une sorte de » sans dire ce qui le distingue. Écris-la avec TES PROPRES mots : ne recopie et ne paraphrase de près aucun dictionnaire ni aucun manuel. Contrôle : un étudiant qui ne connaît pas le mot peut, avec cette seule définition, donner un exemple juste.`;
}

// Règles des scènes : les mêmes quand elles sont demandées avec les fiches ou, dans le pas à pas, une fois les fiches validées.
const sceneMarks = lang => (lang === 'en' ? { a: '« [a coffee] »', b: '« [orders|to order] », « [coffees|a coffee] »' } : lang === 'es' ? { a: '« [un café] »', b: '« [pide|pedir] », « [los cafés|un café] »' } : { a: '« [un café] »', b: '« [commande|commander] », « [les cafés|un café] »' });
function sceneRules({ lang, level, n, target }) {
  const SM = sceneMarks(lang), SL = level === 'A1' ? [90, 120, 4, 5] : level === 'A2' ? [100, 140, 5, 6] : [120, 170, 6, 8];
  const nScenes = Math.max(1, Math.ceil(n / SL[3])), short = ['A1', 'A2'].includes(level);
  return `SCÈNES ("scenes")
Après la dernière fiche, écris "scenes" : environ ${nScenes} scènes en ${target}, où reviennent les mots du paquet. L'étudiant lit une scène une fois qu'il a découvert tous ses mots, et touche un mot pour revoir sa fiche. Un autre jour, la même scène revient avec des trous à la place des mots du paquet : il doit pouvoir les retrouver grâce au texte.
1. Chaque scène fait ${SL[0]} à ${SL[1]} mots et reprend ${SL[2]} à ${SL[3]} mots du paquet : au plus UN mot du paquet pour 20 mots de texte. Chaque mot du paquet apparaît dans au moins une scène.
2. ${short ? 'Des phrases courtes' : 'Des phrases de longueur variée'}, aux temps du niveau ${level}.
2b. Autour de chaque mot du paquet, la phrase ou la phrase voisine donne un indice clair (une cause, une conséquence, un contraire, un geste, un lieu), pour qu'un lecteur puisse deviner le mot s'il était effacé. Un seul mot du paquet par phrase.
2c. Un mot du paquet n'apparaît qu'une fois dans sa scène, entre crochets : jamais une deuxième fois sans crochets, ni sous une forme de la même famille. Dans une même scène, deux mots du paquet de même sens (« la note », « l'addition ») ne vont que dans un dialogue où un personnage qui apprend la langue demande le sens de l'un : le mot qu'on lui DONNE s'écrit avec un signe égal, [=la note], et n'est jamais effacé ; l'autre s'écrit entre crochets normaux (« Je ne connais pas ce mot. C'est comme [l'addition] ? »). Un personnage étranger qui apprend la langue peut aussi apparaître dans d'autres scènes : il pose les questions que se pose l'étudiant.
3. En dehors des mots du paquet, seulement des mots très courants d'un niveau INFÉRIEUR à ${level === 'A1' ? 'la moyenne du A1' : level}${level === 'A1' ? '' : ` (${BELOW[level]} ou moins)`} : les mots du paquet sont déjà les seuls mots difficiles du texte, tous les autres doivent être connus. Pas de mot rare, pas d'expression imagée qui ne soit pas dans la liste.
4. Une petite histoire suivie, tirée de la vie d'étudiants : les mêmes deux ou trois personnages d'une scène à l'autre, avec des prénoms courts. Chaque phrase est celle qu'un locuteur natif dirait vraiment, grammaticalement irréprochable.
5. Une vraie petite histoire, avec des actions : ni liste de mots, ni phrases sans lien entre elles.
6. Marques : entoure chaque mot du paquet de crochets, tel qu'il apparaît dans la scène, avec son article s'il en a un : ${SM.a}. Si la forme n'est pas exactement le "word" de sa fiche (verbe conjugué, pluriel, féminin, autre article), écris la forme, une barre verticale, puis le "word" EXACT de la fiche : ${SM.b}. Ne mets entre crochets que des mots du paquet.
7. Chaque scène est une seule chaîne de texte, sans retour à la ligne et sans guillemet droit.`;
}
// Demande des scènes (24 décembre 2026) : écrite d'après les fiches VALIDÉES, avec la liste exacte des mots. « only » : les mots absents.
export function buildSceneRequest({ lang = 'fr', level = 'B1', name = '', goal = '', cards = [], only = null }) {
  const target = NAMES[lang] || lang, clip = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  const list = (only || cards).slice(0, 500).map(c => `- ${clip(c.word, 120)}${c.definition ? ` : ${clip(c.definition, 200)}` : ''}`); if (!list.length) return '';
  return `${SOLO_HEAD} Écris du texte, directement dans la conversation, sans outil ni question.

Écris de courtes histoires en ${target} pour des étudiants de niveau ${level} du CECRL qui apprennent les mots ci-dessous dans l'application Pachynapse.
Paquet : ${clip(name, 80)}.${goal ? ` Objectif : ${clip(goal, 400)}` : ''}

LES MOTS (${list.length}), écrits exactement comme sur leurs fiches :
${list.join('\n')}

${sceneRules({ lang, level, n: list.length, target }).replace('Après la dernière fiche, écris "scenes" : environ', 'Écris environ').replace(goal ? "tirée de la vie d'étudiants" : '\u0000', "située dans le contexte de l'objectif")}

AVANT DE RÉPONDRE, vérifie sans l'écrire : chaque mot de la liste est entre crochets dans au moins une scène ; après chaque barre verticale, le mot est recopié à l'identique depuis la liste ; aucune scène ne contient plus d'un mot de la liste pour 20 mots.

RÉPONSE ATTENDUE : un seul bloc de code JSON, sans rien autour :
{"scenes":["première scène","deuxième scène"]}`;
}

export function buildPrompts({ lang = 'fr', level = 'A2', topic = '', count = 20, words = '', grid = '3x3', examples = 4, langs = '', brief = null, extra = 0, scenes = true }) {
  // Nombre de phrases d'exemple par fiche, choisi par l'enseignant : de deux à cinq, quatre par défaut. C'est un nombre exact.
  // Deux au moins : l'appli montre d'abord la première phrase, toujours la même, puis fait tourner les autres.
  const nEx = Math.min(5, Math.max(2, Math.round(+examples) || 4)), numEx = ['', 'une', 'deux', 'trois', 'quatre', 'cinq'][nEx];
  const exShape = Array.from({ length: nEx }, () => '""').join(',');
  const target = NAMES[lang] || lang, tr = TRANSLATIONS[lang] || ['fr'], W = WRITING[level] || WRITING.A2, G = gridOf(grid);
  const de = /^[aeiouh]/.test(target) ? "d'" : 'de ';
  const list = words.trim().split(/\n+/).map(w => w.trim()).filter(Boolean);
  const more = list.length ? Math.min(200, Math.max(0, Math.round(+extra) || 0)) : 0, n = list.length ? list.length + more : count, B = briefLines(brief, { lang, level }), sitLang = ['B2', 'C1', 'C2'].includes(level) ? target : 'français';
  const theme = topic.trim() || '(à préciser)', title = JSON.stringify(`${topic.trim() || 'Thème'} (${level})`).slice(1, -1);      // le titre entre dans un modèle JSON : guillemets et barres obliques inverses y sont échappés
  const trJson = tr.length ? '{' + tr.map(k => `"${k}":""`).join(',') + '}' : '{}';
  const gendered = lang === 'fr' || lang === 'es';      // langues où le genre d'un nom compte dans les exercices
  const slotEx = lang === 'en' ? '« on » (on Monday), « in » (in May) et « at » (at noon)' : lang === 'es' ? '« el » (el lunes), « en » (en mayo) et « a » (a las dos)' : '« le » (le lundi), « en » (en mai), « au » (au printemps) et « à » (à midi)';
  const twinsEx = lang === 'en' ? 'hire et recruit, job et work' : lang === 'es' ? 'contratar et emplear, trabajo et empleo' : 'embaucher et recruter, boulot et travail';
  // Catégories (lot « Catégories », 29 novembre 2026). Les noms sont toujours écrits en français dans "pos", quelle que soit
  // la langue du paquet. « Modal » ne vaut que pour l'anglais ; « verbe pronominal » n'existe pas en anglais. Reclassement du
  // 29 novembre 2026 : « verbe prépositionnel » réunit verbes à préposition et verbes à particule ; « expression » réunit
  // collocations, expressions imagées et autres groupes de mots.
  const kindList = ['nom', 'verbe', 'adjectif', 'adverbe', 'préposition', 'déterminant', 'pronom', 'conjonction', 'nombre', 'interjection', 'auxiliaire', ...(lang === 'en' ? ['modal'] : ['verbe pronominal']), 'verbe prépositionnel', 'mot + préposition', 'expression', 'formule', 'proverbe'].join(', ');
  const KX = {
    fr: { prep: '« penser à quelqu\'un »', adj: '« fier de quelque chose »', col: '« poser une question »', idiom: '« tomber dans les pommes »', prov: '« Mieux vaut tard que jamais. »', provEx: '« Tu arrives enfin ! [Mieux vaut tard que jamais]. »', form: '« À tes souhaits ! »', aux: '« être » et « avoir »', who: '« quelqu\'un »', what: '« quelque chose »', opt: '« tirer les vers du nez (à quelqu\'un) »', par: '« donner un coup de main (à quelqu\'un) »', lex: '« ça me dit quelque chose »', noun: '« une salle de bains »', gram: '« à cause de » est une « préposition », « parce que » une « conjonction »' },
    en: { prep: '« to look after someone »', adj: '« afraid of something »', col: '« heavy rain »', idiom: '« a piece of cake »', prov: '« Better late than never. »', provEx: '« You are here at last! [Better late than never]. »', form: '« Nice to meet you. »', aux: '« be », « have » et « do »', who: '« someone »', what: '« something »', opt: '« to explain something (to someone) »', par: '« to give (someone) a hand »', lex: '« something else »', noun: '« a shout-out »', gram: '« in spite of » est une « préposition », « a lot of » un « déterminant »' },
    es: { prep: '« soñar con algo »', adj: '« apto para algo »', col: '« cometer un error »', idiom: '« estar en las nubes »', prov: '« A quien madruga, Dios le ayuda. »', provEx: '« Me levanto a las seis para estudiar: [a quien madruga, Dios le ayuda]. »', form: '« ¡Que aproveche! »', aux: '« haber »', who: '« alguien »', what: '« algo »', opt: '« tomar el pelo (a alguien) »', par: '« echar una mano (a alguien) »', lex: '« por algo será »', noun: '« un cuarto de baño »', gram: '« a pesar de » est une « préposition », « así que » une « conjonction »' },
  }[lang] || null;
  const kindRules = KX ? ` Catégories à plusieurs mots : « verbe prépositionnel » (${lang === 'en' ? 'en anglais, cette catégorie réunit les « prepositional verbs » et les « phrasal verbs » : « to look after someone », « to turn something on », « to give up », « to put up with someone » ; le verbe et son petit mot forment un seul sens' : `${KX.prep} : le verbe exige cette préposition`}) ;${lang === 'en' ? '' : ` « verbe pronominal » (${lang === 'es' ? '« arrepentirse de algo »' : '« se souvenir de quelque chose »'}) ;`} « mot + préposition » (un adjectif ou un nom qui exige une préposition : ${KX.adj}) ; « expression » (une collocation, c'est-à-dire des mots qui vont ensemble par habitude : ${KX.col} ; une expression au sens imagé : ${KX.idiom} ; ou tout autre groupe de mots figé) ; « formule » (une phrase toute faite, dite telle quelle dans une situation précise : ${KX.form}) ; « proverbe » (une phrase complète de sagesse populaire, proverbe ou dicton : ${KX.prov} ; l'étudiant l'écrit en entier, donc ses phrases d'exemple le montrent dans une situation, avec quelques mots autour, jamais seul : ${KX.provEx}). Un nom en plusieurs mots reste un « nom » (${KX.noun}), et un mot grammatical en plusieurs mots se range d'après sa nature (${KX.gram}) : n'écris « expression » que si aucune autre catégorie ne convient. « auxiliaire » : ${KX.aux} quand la fiche apprend l'auxiliaire.${lang === 'en' ? ' « modal » : can, could, may, might, must, shall, should, will, would, ought to, et need ou dare quand ils se construisent sans « to » (« you needn\'t go »). « have to », « be able to », « used to », « had better » ne sont ni des auxiliaires ni des modaux : écris « verbe » ou « expression ». Un mot qui est à la fois verbe et auxiliaire (be, have, do, need, dare) s\'écrit « verbe (aussi auxiliaire) » ou « modal (aussi verbe) », selon l\'emploi que la fiche apprend ; s\'il faut les deux emplois, fais deux fiches.' : ` N'écris JAMAIS « modal » : ce mot ne vaut que pour l'anglais (ni « devoir », ni « pouvoir », ni « poder » ne sont des modaux). Un verbe qui sert aussi d'auxiliaire s'écrit « verbe (aussi auxiliaire) ».`}` : '';
  const holdRule = KX ? ` Pour un verbe, ou pour un adjectif ou un nom suivi de sa préposition, écris le complément par un mot d'attente, en toutes lettres et à sa vraie place : ${KX.who} pour une personne, ${KX.what} pour une chose (${KX.prep}${lang === 'en' ? ', « to turn something on »' : ''}). N'abrège jamais (ni « sb », ni « sth », ni « qqn », ni « qqch. »). L'application montre ce mot d'attente et ne l'exige jamais dans la réponse. Si la préposition n'appartient pas à l'expression, mets-la entre parenthèses avec le mot d'attente : ${KX.opt}. Dans une « expression », mets le mot d'attente entre parenthèses quand il ne fait que tenir la place d'un complément (${KX.par}) : sans parenthèses, il fait partie de l'expression et sera exigé (${KX.lex}).${lang === 'en' ? ' Verbe prépositionnel : mets le mot d\'attente entre le verbe et la particule quand le complément peut s\'y placer (« to turn something on ») ; après une préposition, il se place toujours à la fin (« to look after someone », « to put up with someone »). Ajoute "either": true à la fiche seulement si le complément se place aussi bien entre le verbe et la particule qu\'après elle (« to turn the light on », « to turn on the light ») ; ne l\'ajoute ni pour un verbe suivi d\'une préposition (« to look after someone ») ni pour un verbe dont le complément reste toujours au milieu (« to tell someone off »). En cas de doute, ne l\'ajoute pas et dis-le dans "doubt".' : ''}` : '';
  // Leçons de l'essai du 12 décembre 2026 (deux IA, dix mots) : la traduction suit le thème du paquet ; deux mots proches sont
  // séparés par un VRAI usage, jamais par une différence inventée ; l'article reste hors des crochets ; un mot piège ne reprend
  // pas un mot de la liste. Chaque règle a son exemple dans la langue du paquet.
  const trTheme = lang === 'en' ? "pour un téléphone tombé dans l'eau, « water damage » se dit « des dégâts causés par l'eau », pas « un dégât des eaux », qui se dit d'un logement"
    : "pour un paquet sur le restaurant, « una carta » se dit « une carte, un menu », pas « une lettre »";
  const trTwins = lang === 'en' ? "« une franchise (au Royaume-Uni) » et « une franchise (aux États-Unis) » ; « éteindre (un appareil qui a un interrupteur ou un bouton) » et « éteindre, couper (un appareil, mais aussi l'eau ou le gaz) »"
    : "« un ordinateur (en Espagne) » et « un ordinateur (en Amérique latine) »";
  // Réponses justes comptées fausses (24 décembre 2026) : la phrase doit être grammaticale avec le mot remis à sa place, complément
  // compris, et l'usage réel passe avant le mot isolé.
  const whole = lang === 'en' ? ` Un verbe qui exige un complément l'a toujours dans sa phrase, entre crochets quand il est au milieu : « Let's [take this offline] and talk later. », « I will [hand it over] to Maya. », jamais « Let's [take offline] » ni « I will [hand over] to Maya » si la fiche apprend « to hand something over ». Contrôle : relis chaque phrase sans les crochets ; un locuteur natif la dirait-il telle quelle ? Si un mot ne se dit que dans un pays (britannique, américain, australien, canadien, écossais, irlandais), ou change de sens d'un pays à l'autre, écris-le dans la définition entre parenthèses (« (UK) », « (US) ») ; si l'usage réel te laisse un doute, écris-le dans "doubt".` : ` Contrôle : relis chaque phrase sans les crochets ; un locuteur natif la dirait-il telle quelle ? Un verbe qui exige un complément l'a toujours dans sa phrase. Si un mot ne se dit que dans un pays ou une région, écris-le dans la définition entre parenthèses ; si l'usage réel te laisse un doute, écris-le dans "doubt".`;
  const outEx = lang === 'en' ? "« The [charger] is broken. », jamais « [The charger] is broken. » ; « to » reste dehors aussi : « I need to [back up] my photos. »"
    : lang === 'es' ? "« El [cargador] está roto. », jamais « [El cargador] está roto. »" : "« Le [chargeur] est cassé. », jamais « [Le chargeur] est cassé. » ; « J'ai payé l'[addition]. », jamais « [l'addition] »";
  const trapEcho = lang === 'en' ? "si « a deductible » est dans la liste, pas de « an accidental deductible »" : lang === 'es' ? "si « un alquiler » est dans la liste, pas de « un alquiler mensual »" : "si « un loyer » est dans la liste, pas de « un loyer mensuel »";
  const drawEx = lang === 'en' ? "pour « to drop something » : « un téléphone qui tombe d'une main ouverte »" : lang === 'es' ? "pour « un cargador » : « un chargeur de téléphone avec son câble »" : "pour « un chargeur » : « un chargeur de téléphone avec son câble »";
  const defForm = lang === 'en' ? 'par exemple, tous les verbes définis par « to + verbe », tous les noms par un groupe nominal' : 'par exemple, tous les verbes définis par un infinitif, tous les noms par un groupe nominal';
  // Faux amis et mots à ne pas confondre (décisions des 29 et 30 novembre et du 1er décembre 2026) : l'IA propose, l'enseignant
  // confirme dans l'application, et chaque étudiant ne voit que les notes des langues qu'il a dit parler. Les langues proposées
  // à l'IA sont celles des traductions du paquet quand il en a ; sinon l'anglais, que beaucoup d'étudiants d'un cours de langue
  // connaissent. Une note douteuse n'est pas écrite : elle apprendrait une chose fausse. Un mot dont un sens est commun aux deux
  // langues n'est jamais appelé « faux ami » : c'est le second cas, deux sens du mot de la fiche, chacun avec son mot.
  // « Langues de mes étudiants » (facultatif, écrit par l'enseignant) : les notes entre langues ne sont demandées que pour ces langues.
  // Le texte est réduit à des lettres, des virgules et des espaces avant d'entrer dans le prompt (80 caractères au plus).
  const spoken = String(langs || '').replace(/[^\p{L}\s,'’-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).split(/\s*,\s*/).map(x => x.trim()).filter(Boolean).slice(0, 8);
  const trapLangs = tr.filter(k => k !== lang && NAMES[k]);
  const trapList = spoken.length ? `${spoken.join(', ')} (ce sont les langues de mes étudiants : n'écris de note que pour elles, jamais pour la langue étudiée ; dans "lang", écris le code à deux lettres de la langue, par exemple "en", "es" ou "ar")`
    : trapLangs.length ? trapLangs.map(k => `"${k}" (${NAMES[k]})`).join(', ') : lang === 'en' ? '"fr" (français)' : '"en" (anglais)';
  const FFX = {
    fr: ['« actuellement »', '{"lang":"en","word":"actually","right":"en fait"}', '« une histoire »', '{"lang":"en","word":"history","partial":true,"same":"L\'Histoire","other":"Une histoire (pour enfants, par exemple)","alt":"story"}'],
    en: ['« actually »', '{"lang":"fr","word":"actuellement","right":"currently"}', '« a character »', '{"lang":"fr","word":"caractère","partial":true,"same":"A character (personality)","other":"A character (in a story)","alt":"personnage"}'],
    es: ['« embarazada »', '{"lang":"fr","word":"embarrassée","right":"avergonzada"}', '« una carta »', '{"lang":"fr","word":"carte","partial":true,"same":"Una carta (en un restaurante)","other":"Una carta (por correo)","alt":"lettre"}'],
  };
  const FX = Object.hasOwn(FFX, lang) ? FFX[lang] : FFX.fr;
  const FRIEND = `- "falseFriend" : [], sauf si le mot RESSEMBLE à un mot d'une langue que des étudiants peuvent parler, ici ${trapList}, sans avoir toujours le même sens. Écris alors une liste, avec un objet par langue concernée. Deux cas. (1) FAUX AMI sûr et connu, les deux mots n'ont jamais le même sens : "lang", le code de la langue ; "word", le mot qui ressemble, écrit dans cette langue ; "right", le mot ${target} qui dit ce que ce mot veut dire. Exemple pour ${FX[0]} : [${FX[1]}]. (2) MOTS À NE PAS CONFONDRE, les deux mots ont le même sens dans un cas seulement : "lang", "word", "partial":true, puis "same", le mot de la fiche dans le sens commun aux deux mots, avec une précision entre parenthèses si elle aide ; "other", le mot de la fiche dans son autre sens, avec une précision entre parenthèses ; "alt", le mot de l'autre langue pour cet autre sens. Exemple pour ${FX[2]} : [${FX[3]}]. Dans ce second cas, le mot n'est PAS un faux ami : ne l'écris nulle part. Un mot transparent, qui a le même sens dans les deux langues, garde []. N'écris une note que si un étudiant de niveau ${level} peut VRAIMENT confondre les deux mots : ils se ressemblent assez, à l'écrit ou à l'oral, pour qu'il donne à l'un le sens de l'autre. Une ressemblance lointaine, ou un mot rare qu'il ne connaît sans doute pas dans sa propre langue, garde []. Si le mot "right" est au-dessus du niveau ${level}, garde la note et dis-le dans "doubt" : l'enseignant décidera. Ne signale que ce qu'un dictionnaire bilingue confirme : une note inventée apprendrait une chose fausse. Dans le doute, écris [] et dis-le dans "doubt". L'enseignant confirmera chaque note dans l'application : tant qu'il ne l'a pas fait, les étudiants ne la voient pas. N'écris donc jamais de champ "checked".`;
  const shape = `{"pachynapse":1,"name":"${title}","lang":"${lang}","level":"${level}","grid":"${grid}","cards":[\n{"word":"","definition":"","translations":${trJson},"pos":""${gendered ? ',"gender":""' : ''},"examples":[${exShape}],"situation":"","distractors":["","",""],"theme":"","register":"","family":"","ipa":"","image":"","image2":"","draw":"","literal":false,"falseFriend":[],"doubt":""}\n]${scenes ? ',"scenes":["",""]' : ''}}`;
  // Demande autonome : le prompt doit donner le même travail quel que soit le compte où il est collé. Certains comptes ont une
  // mémoire, des instructions, un projet ou des « skills » personnels qui se déclenchent sur une demande de conception et font
  // consulter un référentiel que les autres enseignants n'ont pas. Le prompt les écarte.
  // Décision du 12 décembre 2026 : la Demande 1 demande les fiches seules, en texte, dans la conversation. Un fichier, un
  // panneau à part ou une question préalable perdaient l'enseignant qui n'a jamais utilisé d'IA : ils sont écartés d'emblée.
  const SOLO = `${SOLO_HEAD} Écris du texte, directement dans la conversation : un simple bloc de code JSON, comme tu écrirais une liste. Aucun outil n'est nécessaire (ni fichier, ni document, ni panneau à part, ni image). Commence tout de suite, sans question ni demande d'accord.`;
  const SOLO_AGAIN = `(Rappel : demande autonome. Aucun référentiel, cahier des charges, méthode ni skill propres à ce compte ; seulement les consignes de cette conversation.)`;
  const head = `${SOLO}

Tu es enseignant ${de}${target} langue étrangère à l'université et concepteur de tests de langue. Crée un paquet de ${n} fiches de vocabulaire pour l'application Pachynapse.

PUBLIC
${B ? B.who : "Étudiants d'université, jeunes adultes, francophones ou vivant en France."} Niveau ${level} du CECRL.
${B ? `
OBJECTIF
${B.text}
` : ''}
CONTENU
${B ? 'Titre du paquet' : 'Thème'} : ${theme}.
${list.length ? `Mots imposés, dans cet ordre :\n${list.map(w => '- ' + w).join('\n')}${more ? `\nCette liste est à COMPLÉTER : après ces mots, ajoute ${more} mots ou expressions du même type, que l'objectif rend nécessaires et qui n'y sont pas.` : ''}` : `Choisis ${n} mots ou expressions utiles pour ce thème à ce niveau : ${W.words}. ${B?.acts ? '' : `Mélange noms, verbes, adjectifs et expressions.`} Aucune fiche seule dans sa catégorie : trois ou quatre fiches au moins par catégorie employée ("pos"), sinon range l'idée sous une autre forme. L'application ne propose ensemble que des mots de même catégorie.`}
ORDRE DES FICHES : ${list.length ? `les fiches du paquet suivent exactement l'ordre de la liste ci-dessus. Ne la trie pas, ne la regroupe pas par catégorie ou par thème, ne déplace aucun mot.` : `tous les mots choisis sont utiles et fréquents dans ce domaine : écarte un mot rare ou anecdotique au lieu de le ranger à la fin. Commence par ceux dont l'étudiant a besoin en premier, sans les regrouper par catégorie.`} L'application fait découvrir les mots dans l'ordre du paquet : c'est l'ordre de priorité de l'enseignant.

CHAQUE FICHE
- "word" : le mot ou l'expression en ${target}, à la forme du dictionnaire, avec son article indéfini si c'est un nom.${holdRule}${gendered ? ` Un nom ou un adjectif qui change de forme au féminin s'écrit avec ses deux formes, masculin d'abord, séparées par une barre oblique entourée d'espaces : ${lang === 'es' ? '« un camarero / una camarera », « caro / cara »' : '« un serveur / une serveuse », « cher / chère »'}. L'application n'en demandera jamais qu'une à la fois, en disant laquelle. N'emploie cette barre pour rien d'autre : deux synonymes font deux fiches.` : ''}
- "definition" : en ${target}, écrite pour AIDER l'étudiant à comprendre un mot qu'il ne connaît pas. ${W.def[0].toUpperCase() + W.def.slice(1)}. ${defLevel(level, lang)} Elle ne contient ni le mot, ni un mot de sa famille, ni aucun autre mot de la liste (même pas le mot d'une fiche de sens proche) ; pour une expression ou un proverbe, elle n'en reprend aucun mot plein (nom, verbe, adjectif, adverbe). Elle ne convient qu'à CE mot : aucune autre fiche du paquet ne pourrait porter la même définition. Pour deux mots proches (${twinsEx}), chaque définition dit ce qui distingue le mot de son voisin : qui fait l'action, dans quelle situation, avec quel registre. Toutes les définitions d'une même catégorie ont la même forme (${defForm}), pour qu'aucune ne se repère à sa tournure.
- "translations" : ${tr.length ? 'la traduction en ' + tr.map(k => NAMES[k]).join(' et en ') + ', telle qu\'un dictionnaire la donnerait, avec l\'article si le mot en a un.' + ` Elle convient au THÈME du paquet et au sens de la fiche : parmi les traductions du dictionnaire, choisis celle que l'on emploie pour ce thème (${trTheme}). Deux fiches du paquet n'ont JAMAIS la même traduction. Pour deux mots de sens proche, ajoute entre parenthèses ce qui les sépare VRAIMENT dans l'usage, sans écrire le mot ${target} : le pays, le registre, ou ce à quoi le mot s'applique (${trTwins}). N'invente jamais une différence pour séparer deux mots : si tu n'es pas sûr de ce qui les sépare, écris la précision la plus probable et dis-le dans "doubt", en nommant les deux mots.` : 'laisse {} : ce paquet est tout en français.'}
- "pos" : OBLIGATOIRE, jamais vide. La catégorie du mot, écrite exactement comme l'un de ces noms, en français, quelle que soit la langue du paquet : ${kindList}. Une locution verbale (« avoir du travail ») est un verbe, un nom précédé de son article est un nom.${kindRules} Des mots grammaticaux que l'étudiant doit choisir l'un contre l'autre parce qu'ils occupent la même place dans la phrase reçoivent la même catégorie : ${slotEx} sont tous rangés dans « préposition ». L'application ne devine jamais la catégorie et ne propose jamais ensemble deux mots de catégories différentes : une fiche sans "pos", ou presque seule de sa catégorie, n'a aucune question à choix : l'étudiant l'écrit. ${list.length ? "Ne retire et n'ajoute aucun mot à la liste de l'enseignant pour cette raison, et ne change pas une catégorie juste pour l'atteindre : la catégorie exacte passe avant." : 'Quand tu choisis toi-même les mots, vise au moins quatre fiches par catégorie.'}
${gendered ? `- "gender" : OBLIGATOIRE pour tout nom, jamais vide : "m", "f", ou "mf" si le nom a les deux genres sans changer de forme. Donne-le aussi, et surtout, quand l'article ne le montre pas (« l' », « les », « des ») : vérifie-le, ne le déduis pas de la terminaison. Pour les autres catégories, écris "".
` : ''}- "examples" : EXACTEMENT ${numEx.toUpperCase()} phrases en ${target} par fiche, ni plus ni moins, tirées de la vie d'un étudiant. L'ORDRE COMPTE : la première phrase, toujours la même, est la seule que l'étudiant voit au début, tant qu'il n'a pas réussi le mot ; les suivantes lui sont montrées ensuite, à tour de rôle, et montrent le mot dans d'autres situations et sous d'autres formes. Elles servent aussi de modèles : quand l'étudiant écrit sa propre phrase, il la compare à celles-ci. Format : ${W.ex}. Voir les règles des phrases ci-dessous. Dans chaque phrase, entoure de crochets le mot tel qu'il apparaît, sans son article : « Je paie mon [loyer] demain. », « Elle a [déménagé] hier. » L'article reste TOUJOURS hors des crochets : ${outEx}.${whole}
- "situation" : une phrase en ${sitLang}, à la deuxième personne, qui décrit le moment où l'on dirait la PREMIÈRE phrase d'exemple. Elle ne contient pas le mot. Elle ne peut convenir à aucune autre fiche du paquet. Pour une « formule » (phrase toute faite), elle est indispensable : l'étudiant lit cette situation, puis écrit la phrase, sans voir sa définition.
- "distractors" : trois mots pièges pour la question « quel mot remplace les crochets de la première phrase d'exemple ? ». Voir les règles ci-dessous. Exception : pour une fiche "expression", "proverbe", "formule" ou "mot + préposition", écris une liste vide ([]) ; l'étudiant écrit toujours ces fiches, l'application ne leur pose aucune question à choix. Un « verbe prépositionnel » n'est PAS une exception : il a ses trois mots pièges, comme les autres verbes.
- "theme" : le sous-thème, en deux ou trois mots, en ${sitLang}.
- "register" : exactement l'un de ces sept mots, écrit ainsi, en français, quelle que soit la langue du paquet : soutenu, courant, familier, très familier, vulgaire, argotique, jargon. « argotique » : mot propre à un groupe ; « jargon » : terme technique d'un métier ou d'une spécialité. Dans le doute : courant.
- "family" : le même mot-clé pour deux fiches de sens très proche (elles ne seront pas apprises le même jour, et jamais opposées dans une question) ; sinon "". Deux mots que l'on pourrait employer l'un pour l'autre dans la première phrase d'exemple portent TOUJOURS la même "family". Avant de rendre le paquet, relis la liste entière : chaque paire de mots de sens proche (${twinsEx}) porte la même "family" sur ses DEUX fiches.${lang === 'en' ? ' Deux verbes à particule de même verbe (« to turn something on », « to turn something off ») portent TOUJOURS la même "family" : le verbe de base (« turn »).' : ''}${lang === 'fr' ? `
- "tonic" : true, seulement pour une fiche dont le complément de personne suit « à » ET garde sa préposition quand on le remplace par un pronom (« penser à quelqu'un » : « penser à lui » ; « s'intéresser à quelqu'un » : « s'intéresser à elle » ; « tenir à quelqu'un », « renoncer à quelqu'un », tous les verbes pronominaux). Ne l'écris JAMAIS pour un verbe où l'on dit « lui », « leur » (« lui téléphoner », « leur parler », « lui répondre », « lui plaire »). Dans le doute, ne l'écris pas : l'enseignant confirme chaque case, et l'application ne l'applique qu'après.` : lang === 'es' ? `
- "tonic" : true, seulement pour une fiche dont le complément de personne suit « a » ET s'emploie avec le pronom tonique seul (« acercarse a alguien » : « acercarse a él » ; « referirse a alguien » : « referirse a ella » ; « dirigirse a alguien »). Ne l'écris JAMAIS pour un verbe dont le complément est direct ou indirect, où le pronom atone est obligatoire (« llamar a alguien » : « llamarlo », jamais « llamar a él » ; « escribir a alguien » : « le escribo »). Dans le doute, ne l'écris pas : l'enseignant confirme chaque case, et l'application ne l'applique qu'après.` : ''}
- "ipa" : la transcription phonétique du mot seul, sans son article, entre barres obliques.
${FRIEND}
- "doubt" : "" quand tu es sûr de la fiche. Sinon, une phrase courte en français qui dit ce dont tu n'es PAS SÛR et qui NOMME les mots concernés : une traduction qui ne se dit peut-être pas pour ce thème, une différence entre deux mots proches que tu n'as pas pu vérifier (écris les deux mots)${gendered ? ', un genre' : ''}, une catégorie, un niveau ou un registre, une phrase dont tu n'es pas certain qu'elle se dise. Écris-la avec des mots simples, comme à un collègue qui n'a pas lu ces consignes : aucun mot technique de ce message (pas de nom de champ, pas de « distracteur », pas de « famille »), et jamais « l'autre mot » ou « cette fiche » sans dire lesquels. Une NUANCE dont tu es sûr n'est pas un doute : écris-la dans la définition, dans la traduction (entre parenthèses) ou dans les mots à ne pas confondre, et laisse "doubt" vide. L'application montrera ce doute à l'enseignant, qui vérifiera. Ne cache jamais un doute pour rendre un paquet plus propre : un doute signalé vaut toujours mieux qu'une fiche fausse livrée sans rien dire.`;
  const every = !!LIMITS[level]?.image;       // A1, A2 : une image pour chaque mot
  // Ce qu'un locuteur natif dit vraiment : le défaut le plus fréquent des paquets générés est la « phrase de manuel »,
  // correcte mot à mot mais que personne ne dit (« A rabbit eats carrots in the garden. »).
  const natural = lang === 'en' ? ` En anglais, trois façons naturelles de parler d'un être ou d'un objet : pour une scène ou une action en cours, « the » ou un possessif avec le présent continu (« The rabbit is eating a carrot. ») ; pour une vérité générale, le pluriel sans article (« Rabbits eat carrots. ») ; pour dire que quelque chose existe ou qu'on le possède, « There is a… », « I have a… », « We have a… ». N'écris JAMAIS « A/An + nom + verbe au présent simple » pour décrire une scène, ni le présent simple pour une action en cours. Phrases refusées et leur correction : « A rabbit eats carrots in the garden. » → « The rabbit is eating a carrot in the garden. » ; « A sheep lives on this farm. » → « There are sheep on this farm. » ; « A pig lives on my uncle's farm. » → « My uncle has a pig on his farm. » ; « The dog plays with my friends. » → « The dog is playing with my friends. » ; « A sheep eats next to us. » → « The sheep is eating next to us. ». Les verbes d'état (like, love, want, have, know, need) restent au présent simple.`
    : lang === 'es' ? ` En espagnol : « estar » + gérondif pour une action en cours (« El conejo está comiendo una zanahoria. »), le pluriel avec l'article défini pour une vérité générale (« Los conejos comen zanahorias. »), « hay » ou « tengo » pour dire que quelque chose existe ou qu'on le possède. N'écris pas « Un + nom + verbe au présent » pour décrire une scène (« Un conejo come zanahorias en el jardín. ») : c'est une phrase de manuel.`
      : ` En français : « le, la, mon, ma » pour un être ou un objet précis (« Le lapin mange une carotte. »), le pluriel avec « les » pour une vérité générale (« Les lapins mangent des carottes. »), « il y a » ou « j'ai » pour dire que quelque chose existe ou qu'on le possède. Évite « Un + nom + verbe » pour décrire une scène (« Un lapin mange des carottes dans le jardin. ») : c'est une phrase de manuel.`;
  const articles = lang === 'en' ? 'a ou an, puis the ou un possessif (my, our), puis le pluriel sans article (« [Cows] give milk. »)' : lang === 'es' ? 'un ou una, puis el, la ou un possessif (mi, nuestro), puis le pluriel (los, las, unos, unas)' : 'un ou une, puis le, la, l\' ou un possessif (mon, notre), puis le pluriel (les, des)';
  const mass = lang === 'en' ? 'milk, water' : lang === 'es' ? 'leche, agua' : 'du lait, de l\'eau';
  const swap = lang === 'en' ? '« The [dog] is playing with my friends. » accepte aussi cat ou horse), réécris-la avec un indice que seul ce mot permet (« The [dog] is barking at the postman. »'
    : lang === 'es' ? '« El [perro] está jugando con mis amigos. » accepte aussi gato ou caballo), réécris-la avec un indice que seul ce mot permet (« El [perro] está ladrando al cartero. »'
      : '« Le [chien] joue avec mes amis. » accepte aussi chat ou cheval), réécris-la avec un indice que seul ce mot permet (« Le [chien] aboie quand le facteur arrive. »';
  const startCue = lang === 'en' ? 'le choix entre « a » et « an »' : lang === 'es' ? 'l\'article (« el », « la », « un », « una »)' : 'l\'article ou l\'élision (« l\' », « d\' », « j\' », « qu\' »)';
  // Orthographe : l'appli exige la forme exacte dans les réponses écrites (accents, cédille, « ñ », « œ »). Une fiche mal
  // accentuée ferait donc apprendre, puis exiger, une forme fausse. En anglais, l'appli accepte les deux graphies d'un emprunt.
  const spelling = lang === 'en' ? `Écris chaque mot avec l'orthographe du dictionnaire. Pour un mot emprunté qui a deux graphies (« café » et « cafe », « naïve » et « naive »), choisis-en une seule, celle que le dictionnaire donne en premier, et garde-la dans toute la fiche : l'application accepte les deux de la part de l'étudiant.`
    : lang === 'es' ? `L'application exige de l'étudiant la forme exacte du mot : un accent oublié dans une fiche lui ferait apprendre, puis exiger, une forme fausse. Écris donc chaque mot, chaque phrase et chaque mot piège avec ses accents écrits (á, é, í, ó, ú), le tréma (« pingüino ») et la lettre « ñ », jamais « n » à sa place. Une question ou une exclamation s'ouvre par « ¿ » ou « ¡ » (« ¿Qué tal? », « ¡Hola! »). Vérifie un par un les mots que seul l'accent distingue (« sí » et « si », « qué » et « que », « él » et « el », « tú » et « tu »). Une majuscule garde son accent (« Él », « África »).
L'application exige aussi de l'étudiant l'article écrit dans "word", parce qu'il porte le genre du nom. Écris donc chaque nom avec son article indéfini (« un café », « una mesa »), jamais le nom seul ; « unos » ou « unas » seulement pour un nom qui ne s'emploie qu'au pluriel (« unas gafas »). Pour un nom féminin qui commence par un « a » tonique, écris « un » comme le veut l'usage (« un aula », « un águila ») et "f" dans "gender".`
      : `L'application exige de l'étudiant la forme exacte du mot : un accent oublié dans une fiche lui ferait apprendre, puis exiger, une forme fausse. Écris donc chaque mot, chaque phrase et chaque mot piège avec tous ses accents (é, è, ê, à, ù…), la cédille (ç), le tréma (ë, ï) et la ligature « œ » (« sœur », « cœur », « œuf », jamais « soeur »). Une majuscule garde son accent (« À bientôt », « État »). Vérifie un par un les mots que seul l'accent distingue (« a » et « à », « ou » et « où », « sur » et « sûr »).
L'application exige aussi de l'étudiant l'article écrit dans "word", parce qu'il porte le genre du nom. Écris donc chaque nom avec son article indéfini (« un café », « une addition »), jamais le nom seul, et jamais « l' », qui cache le genre ; « des » seulement pour un nom qui ne s'emploie qu'au pluriel (« des toilettes »), « du » ou « de la » seulement pour un nom que l'on ne compte pas (« du travail », « de la monnaie »).`;
  // Fuites entre fiches (règle du 29 novembre 2026) : un exemple dans la langue du paquet.
  const leakEx = lang === 'en' ? 'si « a bill » est dans la liste, écris pour « a waiter » « The [waiter] is coming. » plutôt que « The [waiter] is bringing the bill. »'
    : lang === 'es' ? 'si « una cuenta » est dans la liste, écris pour « un camarero » « El [camarero] viene enseguida. » plutôt que « El [camarero] trae la cuenta. »'
      : 'si « une addition » est dans la liste, écris pour « un serveur » « Le [serveur] arrive tout de suite. » plutôt que « Le [serveur] apporte l\'addition. »';
  // Contexte qui aide à deviner le sens, et expression montrée dans sa vraie situation (demande du 3 décembre 2026, après l'essai
  // des proverbes : des phrases correctes mais que personne ne dirait autour de ces expressions).
  const sit = lang === 'en' ? `« She saw the blood and passed out: we had to lay her down on the floor. » convient ; « She is going to pass out. » ne convient pas. Une expression, un proverbe ou une phrase toute faite est montré dans la situation où on le dit vraiment, souvent en réaction à ce qui vient d'être dit ou fait.`
    : lang === 'es' ? `« Vio la sangre y se desmayó: tuvimos que tumbarlo en el suelo. » convient ; « Se va a desmayar. » ne convient pas. Une expression, un proverbe ou une phrase toute faite est montré dans la situation où on le dit vraiment, souvent en réaction à ce qui vient d'être dit ou fait.`
    : `« Il a vu une goutte de sang et il est tombé dans les pommes : on a dû l'allonger par terre. » convient ; « Il fait chaud : elle va tomber dans les pommes. » ne convient pas. Une expression, un proverbe ou une phrase toute faite est montré dans la situation où on le dit vraiment, souvent en réaction à ce qui vient d'être dit ou fait (« Je te rends enfin ton livre, avec six mois de retard : mieux vaut tard que jamais ! »).`;
  const rules = `RÈGLES DES PHRASES D'EXEMPLE
1. Chaque phrase est celle qu'un locuteur natif dirait vraiment dans cette situation, avec le temps et le déterminant naturels.${natural} N'écris jamais une phrase artificielle pour respecter le format.
2. Chaque phrase est grammaticalement irréprochable : relis-la à voix haute.
3. La PREMIÈRE phrase contient un indice propre au mot : si l'on remplace le mot par un autre mot du paquet ou du même domaine, la phrase devient fausse ou bizarre. « The [sheep] gives us wool. » convient ; « The [sheep] is in the field. » ne convient pas, car n'importe quel animal irait. Elle laisse aussi DEVINER LE SENS : quelqu'un qui ne connaît pas le mot doit en comprendre l'idée grâce au reste de la phrase (une cause, une conséquence, un contraste). ${sit}
4. Chaque phrase contient le mot (conjugué ou accordé si besoin) une seule fois, et n'admet qu'un seul ordre des mots.
5. Une première phrase simple, puis de la variété. La PREMIÈRE phrase montre la situation la plus courante pour ce mot, les mots les plus simples du niveau ${level}, une phrase courte. C'est la seule que l'étudiant voit au début : soigne-la plus que les autres. Les phrases suivantes font varier la forme du mot et ce qui l'entoure, pour que l'étudiant le reconnaisse partout. Pour un nom : le singulier et le pluriel, et des déterminants différents : ${articles}. Pour un nom que l'on ne compte pas (${mass}), ni article indéfini ni pluriel : fais varier les déterminants possibles. Pour un verbe : des sujets différents, une phrase négative ou une question, et un autre temps si le niveau ${level} le permet. Pour un adjectif : deux noms différents, et l'accord si la langue le marque. Chaque phrase parle d'une situation différente, et ${nEx > 2 ? 'au moins deux montrent' : 'elles montrent'} une construction que l'étudiant peut réemployer telle quelle dans sa propre phrase : ne répète pas la même phrase en changeant un mot.
6. La variété ne passe jamais avant le naturel : si une forme donne une phrase que personne ne dirait, choisis-en une autre.
7. Ne donne pas la réponse d'une autre fiche. L'application demande à l'étudiant d'écrire chaque mot de tête : une phrase ou une définition qui contient un AUTRE mot de la liste lui montre ce mot juste avant qu'on le lui demande. Dans chaque fiche, au moins UNE phrase, de préférence la première, ne contient aucun autre mot de la liste (${leakEx}), et la définition n'en contient aucun, sauf si elle devenait plus difficile que le mot. Dans les autres phrases, deux mots de la liste peuvent se rencontrer quand c'est ainsi qu'on parle : cette règle ne passe jamais avant le naturel.

RÈGLES DES MOTS PIÈGES ("distractors")
Elles ne concernent pas les fiches "expression", "proverbe", "formule" et "mot + préposition", dont la liste reste vide. Pour toutes les autres fiches :
Ce sont des mots qui existent en ${target}, correctement orthographiés. Jamais de faute d'orthographe, jamais de mot inventé.
1. Même forme. Chaque mot piège s'écrit exactement comme il apparaîtrait à la place des crochets de la première phrase d'exemple : sans article si l'article est hors des crochets, à la même forme conjuguée ou accordée (un infinitif face à un infinitif, un participe face à un participe, un pluriel face à un pluriel), et avec le même nombre de mots que lui : les propositions doivent être équilibrées, jamais un mot seul à côté de groupes de mots, jamais un groupe plus long que les autres. Dans la PREMIÈRE phrase d'exemple, emploie de préférence le mot à sa forme de base (infinitif, singulier) : c'est elle qui sert aux questions à choix.
2. Même catégorie grammaticale${gendered ? ', même genre (vérifie le genre de chaque mot piège, y compris quand il commence par une voyelle)' : ''}, même nombre, même construction que le mot de la fiche : un nom face à des noms, un verbe face à des verbes. La phrase reste grammaticalement correcte avec chacun d'eux.
3. Même début. Si le mot de la fiche commence par une voyelle${lang === 'en' ? '' : ' ou un h muet'}, les trois mots pièges aussi ; s'il commence par une consonne, eux aussi. Ainsi ${startCue} ne trahit jamais la réponse. Quand le thème le permet, choisis des mots qui commencent par la même lettre.
4. Même thème. Les mots pièges appartiennent au même thème que le mot de la fiche : pour un animal de la ferme, d'autres animaux de la ferme ; pour un mot du travail, d'autres mots du travail. L'étudiant ne doit pouvoir écarter aucun mot piège par la grammaire, par l'orthographe ou par le thème : il ne lui reste que le sens.
5. Une seule bonne réponse. Les mots pièges sont proches, mais l'indice propre au mot, dans la première phrase, les exclut : avec chacun d'eux, la phrase devient fausse ou ne correspond plus à la définition. Écarte tout mot qui conviendrait aussi. Niveau ${level} : ${W.traps}.
6. Le mot piège n'est pas plus rare ni plus difficile que le mot de la fiche, et sa longueur est comparable. Il n'est ni absurde ni drôle.
7. Les trois mots pièges d'une fiche sont différents les uns des autres, et classés du plus trompeur au moins trompeur.
8. Aucun mot piège ne reprend un autre mot de la liste, ni en entier ni en partie (${trapEcho}).

ORTHOGRAPHE EXACTE
${spelling}

RÈGLES ÉLIMINATOIRES
Une fiche qui enfreint une seule de ces règles ne doit pas être livrée : corrige-la d'abord.
A. "pos" est rempli${gendered ? ', et "gender" aussi pour chaque nom' : ''}.
B. La définition, lue seule, ne désigne qu'un mot du paquet. L'application la montre seule, sans le mot ni phrase d'exemple, chaque fois que l'étudiant doit écrire le mot de tête (première question, preuve d'un mot qu'il dit déjà savoir, mot redemandé le jour même) : si elle convient à deux mots, une bonne réponse sera comptée fausse.
C. Dans la PREMIÈRE phrase d'exemple, aucun autre mot du paquet ni aucun mot piège ne peut remplacer le mot entre crochets : une seule bonne réponse. Les autres phrases aussi portent un indice : aucun autre mot du paquet n'y convient.
D. Chaque mot piège a la même catégorie${gendered ? ', le même genre' : ''}, le même nombre, le même nombre de mots et le même début (voyelle ou consonne) que le mot entre crochets : rien ne s'élimine par la grammaire, l'orthographe, la majuscule ou la longueur.
E. Chaque phrase est celle qu'une personne dirait vraiment.
F. Tout doute est écrit dans "doubt".
G. Chaque mot, chaque phrase et chaque mot piège est écrit avec son orthographe exacte${lang === 'en' ? '' : ', accents et signes compris, et chaque nom avec son article'} (voir ORTHOGRAPHE EXACTE).

MÉTHODE
Travaille par lots de dix fiches au plus. Pour chaque lot : rédige les fiches, puis fais les contrôles ci-dessous sur chacune, corrige, et seulement alors passe au lot suivant. Ne saute aucun contrôle parce que le paquet est long : mieux vaut y passer plus de temps qu'abréger.
Fais ces contrôles sans les écrire : n'écris aucun rapport.
Contrôles, fiche par fiche :
1. Catégorie${gendered ? ' et genre' : ''} : "pos" rempli${gendered ? ', "gender" rempli pour un nom' : ''} ; la catégorie est l'un des noms de la liste, écrit en français${lang === 'en' ? '' : ' ; « modal » n\'apparaît nulle part'} ; aucun mot d'attente n'est abrégé.
2. Définition : lis-la seule, sans le mot, et demande-toi quel mot du paquet elle désigne ; si deux mots sont possibles, réécris-la. Elle ne contient pas le mot et elle est plus simple que lui.
3. Substitution : dans la PREMIÈRE phrase, remplace le mot entre crochets par chacun des autres mots du paquet ; si la phrase reste possible avec l'un d'eux (${swap}).
3 bis. Réponse donnée par une autre fiche : cherche dans la définition et dans les phrases de chaque fiche les AUTRES mots de la liste. La définition n'en contient aucun, et une phrase au moins n'en contient aucun ; sinon réécris, sans rien sacrifier du naturel (règle 7 des phrases).
3 ter. Mots qui ressemblent : pour chaque objet de "falseFriend", le mot "word" existe dans la langue indiquée. Sans "partial", il n'a jamais le sens du mot de la fiche, et "right" est bien le mot ${target} qui a son sens. Avec "partial", "same" et "other" sont deux vrais sens du mot de la fiche, et "alt" est bien le mot de l'autre langue pour le second. Sinon, retire l'objet. Retire aussi une note dont les deux mots se ressemblent trop peu pour qu'un étudiant de niveau ${level} les confonde vraiment. Si "right" est au-dessus du niveau ${level}, la note reste et "doubt" le dit.${tr.length ? `
3 quater. Traduction : pour chaque fiche, demande-toi si la traduction se dit bien pour ce thème. Pour chaque paire de mots proches, demande-toi si la différence que tu as écrite est un vrai usage, que tu pourrais montrer dans un dictionnaire. Sinon, corrige, ou écris-le dans "doubt" en nommant les mots.` : ''}
4. Mots pièges : place chacun dans la phrase à la place des crochets. La phrase doit rester grammaticalement correcte (règle D) et devenir fausse pour le sens (règle C). Demande-toi ensuite si un étudiant pourrait écarter ce mot sans connaître son sens ; si oui, change-le. Aucun mot piège ne reprend un mot de la liste (règle 8).
5. Naturel : relis chaque phrase en te demandant « est-ce qu'une personne dirait cela, telle quelle, dans la vie ? » ; si elle ressemble à une phrase de manuel, réécris-la. Chaque fiche a exactement ${numEx} phrases d'exemple, et la première est la plus simple (la situation la plus courante) : vérifie-le fiche par fiche. Dans chaque phrase, l'article est hors des crochets. Le mot figure entre crochets dans ses ${numEx} exemples, sous des formes variées, au format du niveau ${level}.${every ? `
5 bis. Orthographe : relis le mot, ses phrases et ses mots pièges lettre par lettre${lang === 'en' ? ' ; une seule graphie par mot dans toute la fiche' : lang === 'es' ? ' : accents écrits (y compris sur une majuscule), « ñ », « ü », « ¿ » et « ¡ » ; chaque nom a son article indéfini' : ' : accents (y compris sur une majuscule), cédille, tréma, « œ » ; chaque nom a son article indéfini, jamais « l\' »'} (règle G).
6. Image : chaque fiche a son image.` : ''}`;
  // Une seule étape (décision du 12 décembre 2026) : l'arrêt sur un tableau de vérification demandait à l'enseignant un aller-retour
  // de plus dans son IA, sans lui donner de quoi juger. Les doutes vont dans chaque fiche, et se lisent dans le contrôle du paquet.
  const steps = `UNE SEULE ÉTAPE
Rédige directement le paquet, sans tableau préalable et sans attendre d'accord. Si tu as un doute sur une fiche, écris-le dans "doubt" et continue.`;
  // Rythme : les jours conseillés et « mots déjà vus en classe » se règlent dans l'appli, par l'enseignant. Une IA qui les
  // inventerait donnerait un plan à des étudiants sans que personne l'ait décidé.
  const json = `Règles du JSON : guillemets droits doubles pour les clés et les valeurs ; à l'intérieur d'un texte, n'utilise jamais de guillemet droit (écris « » ou une apostrophe) ; pas de commentaire ; pas de virgule après la dernière fiche. N'ajoute aucun champ qui ne figure pas dans le modèle ci-dessus${lang === 'en' ? ' (seule exception, facultative : "either": true, dans le cas décrit plus haut)' : ''} : en particulier rien sur le rythme de travail (nombre de jours, date, minutes par jour, mots déjà vus en classe). Ce rythme se règle dans l'application, par l'enseignant.`;
  // Mots de lieu : seule exception à « n'illustre pas les mots grammaticaux ». Une position se voit sur un dessin,
  // à condition que la scène ne change que par elle (même personnage, même repère d'une fiche à l'autre).
  const PLACE = {
    fr: { yes: '« sur », « sous », « entre », « à côté de », « au-dessus de »', no: '« de », « pour », « malgré », « pendant »', pair: '« sur » et « au-dessus de »' },
    en: { yes: '« on », « under », « between », « next to », « above »', no: '« of », « for », « despite », « during »', pair: '« on » et « above »' },
    es: { yes: '« sobre », « debajo de », « entre », « al lado de », « encima de »', no: '« de », « para », « a pesar de », « durante »', pair: '' },
  }[lang] || { yes: '« sur », « sous », « entre », « à côté de »', no: '« de », « pour », « malgré »', pair: '« sur » et « au-dessus de »' };
  const placeYes = ` Deux cas font exception. Un mot de lieu qui dit une position (${PLACE.yes}) a une image, une scène de position (voir "draw") ; les autres mots grammaticaux (${PLACE.no}) n'en ont pas. Une expression au sens imagé ou un proverbe peut avoir une image : une seule scène qui montre ses mots et son sens (voir "literal").`;
  const placeScene = ` Mots de lieu (${PLACE.yes}) : décris une scène de position, seule exception à « un seul dessin ». Deux éléments, pas plus : celui que l'on situe (un petit éléphant, par exemple), d'une couleur qui ressort, et son repère (une pierre, une boîte ; deux repères pour « entre »). Garde le MÊME personnage et le MÊME repère pour toutes ces fiches : seule la position change, pour que l'étudiant puisse comparer les images. La différence entre deux mots proches doit se voir sur le dessin${PLACE.pair ? ` : pour ${PLACE.pair}, le contact d'un côté, un espace net de l'autre` : ''}. Pour « devant » et « derrière », choisis un repère dont l'avant se reconnaît (une maison et sa porte). Ni flèche, ni texte. Si la position ne se montre pas sans ambiguïté dans cette langue, ne mets pas d'image.`;
  const drawable = `si le mot désigne un objet, un lieu, une personne ou une action que l'on reconnaît sur un dessin sans légende`;
  // Image par forme (décision du 29 novembre 2026) : deux dessins pour un nom de personne à deux formes, un par forme. Personnes
  // seulement : le féminin d'un adjectif est un accord, il ne désigne personne ; les animaux n'en ont pas besoin.
  const PAIR = lang === 'en' ? '« a waiter / a waitress »' : lang === 'es' ? '« un camarero / una camarera »' : '« un serveur / une serveuse »';
  const image2 = where => `- "image2" : seulement pour un NOM à deux formes qui désigne une PERSONNE (${PAIR}) et qui a une image : ${where} Dans ce cas "image" est le dessin de la PREMIÈRE forme, "image2" celui de la SECONDE. Les deux dessins montrent le même métier ou le même rôle : même tenue, mêmes couleurs, mêmes objets, même fond, même cadrage ; seule la personne change, un homme et une femme que l'on distingue à la coiffure et à la silhouette, sans caricature ni cliché. Dans tous les autres cas (adjectif, animal, nom à une seule forme, fiche sans image), "".`;
  // Au niveau débutant, l'image porte le sens : chaque fiche en a une.
  // Image d'une expression au sens imagé ou d'un proverbe : une seule scène qui montre à la fois les mots et le sens (décision du
  // 3 décembre 2026 ; elle remplace « le sens littéral seul » du 28 novembre : le dessin des mots seuls était étrange). La marque
  // "literal" garde son nom : elle dit que le dessin montre des mots de la réponse, et l'application le cache pendant l'écriture.
  const scene = lang === 'en' ? '« it\'s raining cats and dogs » : une pluie battante, des passants sous leur parapluie, et des chats et des chiens qui tombent avec la pluie' : lang === 'es' ? '« estar en las nubes » : quelqu\'un de distrait, la tête dans un nuage, qui ne voit pas ce qui se passe autour de lui' : '« tomber dans les pommes » : quelqu\'un qui s\'évanouit et tombe dans un tas de pommes';
  const LITERAL = `- "literal" : true quand le dessin de la fiche montre les MOTS d'une expression au sens imagé ou d'un proverbe : l'application le cache alors pendant que l'étudiant écrit, parce qu'il donnerait la réponse. Si une telle fiche a une image, dessine UNE SEULE scène qui montre à la fois ce que disent les mots et ce que l'expression veut dire (${scene}), et "literal" vaut true. Les mots seuls donnent un dessin étrange ; le sens seul ne relie pas l'image aux mots à retenir. Dans tous les autres cas, false.`;
  const imgSheet = every ? `NE DESSINE RIEN dans cette conversation ; indique seulement les mots à dessiner plus tard. La case de son dessin : "P1-1", "P1-2"… jusqu'à "P1-${G.n}" (planche 1, cases 1 à ${G.n}), puis "P2-1"… Au niveau ${level}, CHAQUE fiche a une image : pour un mot que l'on ne peut pas montrer directement, prévois une petite scène qui le montre sans ambiguïté.`
    : `NE DESSINE RIEN dans cette conversation ; indique seulement les mots à dessiner plus tard. ${drawable[0].toUpperCase() + drawable.slice(1)}, écris "P1-1", "P1-2"… jusqu'à "P1-${G.n}" (planche 1, cases 1 à ${G.n}), puis "P2-1"… Sinon "". Pour un mot sans objet à montrer, prévois une petite scène réaliste qui le montre sans ambiguïté, si elle existe (« partager » : deux amis qui coupent une pizza en deux) ; sinon "". N'illustre jamais un mot grammatical, et jamais par un symbole.${placeYes}`;
  const DRAW = `- "draw" : seulement si la fiche a une image : ce que l'on verra sur le dessin, en français, en une dizaine de mots, sans texte ni lettre (${drawEx}). Le dessin montre CE mot, de la façon la plus simple à reconnaître, et ne peut pas être pris pour un autre mot du paquet. Pour une fiche dont "literal" vaut true, décris la scène qui montre à la fois les mots et le sens.${placeScene} Sinon "".`;
  // Scènes (décision du 15 décembre 2026) : de courts textes suivis, lus par l'étudiant APRÈS la découverte de leurs mots.
  // Un texte n'est compris sans aide que si l'on en connaît presque tous les mots (Hu et Nation, 2000) : hors du paquet,
  // seulement des mots très courants. Les marques relient chaque mot à sa fiche (deck.js, sceneParts).
  const SM = sceneMarks(lang), SCENES = sceneRules({ lang, level, n, target }) + `
Si le paquet est livré en plusieurs blocs, écris "scenes" dans le DERNIER bloc seulement ; dans les autres, écris "scenes":[].`;
  return {
    // Demande 1 : les fiches seules, en texte, dans la conversation. L'enseignant colle la réponse dans Pachynapse.
    cards: `${head}
- "image" : ${imgSheet}
${image2(`la case du dessin de la seconde forme, celle qui suit la case de la première (par exemple "P1-4" après "P1-3").`)}
${DRAW}
${LITERAL}

${steps}

${rules}
${scenes ? `
${SCENES}
` : ''}
RÉPONSE ATTENDUE
Le paquet seul, dans UN SEUL bloc de code, en JSON valide, une fiche par ligne, exactement sous cette forme :
${shape}
${json}
N'ajoute rien d'autre : ni rapport, ni liste d'images, ni commentaire. Si ta réponse risque d'être coupée, arrête-toi à la fin d'une fiche et ferme le JSON. Quand j'écrirai « continue », donne la suite dans un nouveau bloc de même forme, en commençant à la fiche suivante.`,
    // À coller dans la même conversation quand le paquet reçu contient des erreurs.
    review: `${SOLO_AGAIN}
Relis le paquet que tu viens de produire, fiche par fiche, comme un correcteur ${de}${target} langue étrangère, puis corrige-le.
Pour chaque fiche, vérifie et corrige :
1. Chaque phrase d'exemple est celle qu'un locuteur natif dirait vraiment, avec le temps et le déterminant naturels.${natural} La première phrase de chaque fiche laisse deviner le sens du mot grâce à ce qui l'entoure, et une expression, un proverbe ou une phrase toute faite est montré dans la situation où on le dit vraiment : réécris les phrases qui ne le font pas.
2. Dans la première phrase d'exemple, aucun autre mot du paquet ne pourrait remplacer le mot entre crochets : essaie chaque autre mot du paquet à sa place, et ajoute un indice propre au mot si l'un d'eux convient.
2 bis. Chaque fiche a exactement ${numEx} phrases d'exemple. La première, toujours la même, est la seule que l'étudiant voit au début : la situation la plus courante, des mots très simples ; si une autre phrase de la fiche convient mieux, mets-la en premier, puis recontrôle les mots pièges, écrits pour la première phrase. Les suivantes montrent le mot sous des formes différentes (singulier et pluriel, déterminants différents : ${articles} ; pour un verbe, des sujets différents et une phrase négative ou une question). Complète les fiches qui en ont moins et raccourcis celles qui en ont plus, sans jamais sacrifier le naturel.
2 ter. Aucune fiche ne donne la réponse d'une autre : dans chaque fiche, une phrase au moins (de préférence la première) ne contient aucun AUTRE mot du paquet, et la définition n'en contient aucun, sauf si elle devenait plus difficile que le mot. Réécris ce qui ne convient pas, sans jamais sacrifier le naturel.
2 quater. Mots qui ressemblent : garde un objet de "falseFriend" seulement si un dictionnaire bilingue le confirme (le mot "word" existe dans la langue indiquée ; "right", ou "same", "other" et "alt", sont justes) ; sinon retire-le. N'en ajoute que de sûrs, et n'appelle jamais « faux ami » un mot dont un sens est commun aux deux langues. Retire une note dont les deux mots se ressemblent trop peu pour qu'un étudiant de niveau ${level} les confonde vraiment. Si "right" est au-dessus du niveau ${level}, garde la note et dis-le dans "doubt".${tr.length ? `
2 quinquies. Chaque traduction se dit bien pour le thème du paquet, et deux fiches n'ont jamais la même : pour deux mots proches, la précision entre parenthèses dit un vrai usage (${trTwins}), jamais une différence inventée.` : ''}
3. La définition respecte ce format : ${W.def}. ${defLevel(level, lang)} Elle ne contient ni le mot ni un mot de sa famille ; pour une expression ou un proverbe, elle n'en reprend aucun mot plein (nom, verbe, adjectif, adverbe). Lue seule, elle ne désigne qu'un mot du paquet (l'application la montre seule quand l'étudiant doit écrire le mot de tête) : si elle convient aussi à un autre (${twinsEx}), réécris-la pour dire ce qui les distingue, et donne aux deux fiches la même "family".
3 bis. Chaque fiche a son "pos", pris dans cette liste et écrit en français : ${kindList}.${lang === 'en' ? ' Deux verbes à particule de même verbe ont la même "family".' : ' Aucune fiche ne porte « modal ».'} Le complément d'un verbe ou d'une expression est écrit par un mot d'attente en toutes lettres (${KX ? KX.who + ', ' + KX.what : '« quelqu\'un », « quelque chose »'}), jamais abrégé. Des mots grammaticaux que l'on choisit l'un contre l'autre (${slotEx}) ont la même catégorie.${gendered ? `
3 ter. Chaque nom a son "gender" ("m", "f" ou "mf"), vérifié, y compris quand l'article ne le montre pas (« l' », « les », « des »).` : ''}
4. Une fiche "expression", "proverbe", "formule" ou "mot + préposition" n'a pas de mots pièges : n'en ajoute pas. Pour les autres fiches, aucun des trois mots pièges ne conviendrait dans la première phrase. Chacun est de la même catégorie grammaticale${gendered ? ', du même genre' : ''} et du même thème que le mot, compte le même nombre de mots que lui et commence comme lui (voyelle ou consonne) : un étudiant ne doit pouvoir en écarter aucun par la grammaire, par l'orthographe ou par la longueur.
4 bis. Tout doute qui reste est écrit dans le champ "doubt" de la fiche, en français, avec des mots simples, en nommant les mots concernés.
4 ter. ${spelling}
4 quater. Scènes : chaque mot du paquet est dans au moins une scène ; chaque mot entre crochets est un mot du paquet, et quand sa forme n'est pas exactement le "word" de sa fiche, il est suivi d'une barre et de ce "word" exact (${SM.b}) ; hors du paquet, seulement des mots très courants du niveau ${level} ; chaque phrase est naturelle et correcte.${every ? `
5. Chaque fiche a une image, qui montre le sens du mot sans ambiguïté.` : ''}
Ne change pas l'ordre des fiches et n'ajoute aucun champ au paquet (rien sur le rythme de travail : il se règle dans l'application).
Donne d'abord la liste des fiches corrigées, avec ce que tu as changé, en une ligne par fiche, et pour chacune le mot que tu as essayé à la place du mot entre crochets. Livre ensuite de nouveau le paquet COMPLET, sous la même forme que la première fois : un seul bloc de code JSON, dans la conversation.`,
  };
}

