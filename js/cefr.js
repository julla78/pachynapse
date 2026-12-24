// Pachynapse — niveau des mots d'une scène (24 décembre 2026), d'après les listes CEFRLex du dossier `cefrlex/` (voir sa licence).
// Un signalement pour l'enseignant, jamais un refus. Ce fichier ne contient que des calculs.
// Une forme (« orders », « prenait », « dijeron ») est ramenée à toutes les formes de base possibles ; le niveau retenu est le plus
// BAS de celles que la liste connaît : dans le doute, on ne signale pas.
const LV = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
// Niveaux de paquet contrôlés, langue par langue. Le réglage vient de deux comparaisons.
// Anglais, 5 784 mots classés à la main (CEFR-J et Octanove) : un signalement est juste dans 84 % des cas pour un paquet A2, 59 % en B1,
// 21 % en B2. Français, 60 mots classés par la conceptrice (tirés parmi ceux que la liste met en B1 ou B2) : 37 sur 45 en A2, mais 8 sur 16
// en B1, pas mieux que le hasard. Espagnol : même règle que l'anglais, sans comparaison possible.
export const CHECKED = { en: ['A1', 'A2', 'B1'], es: ['A1', 'A2', 'B1'], fr: ['A1', 'A2'] };
export const firstUnchecked = lang => LV[CHECKED[lang].length];
export const CEFR_LANGS = ['en', 'fr', 'es'];
// Niveaux corrigés à la main : ils passent avant les listes. « réveil », « tergiverser » et 60 mots par langue viennent de la conceptrice ; les autres : mots du
// quotidien (maison, repas, corps, école, courses) que les listes classent en B1 ou au-dessus. Règle de la conceptrice : animaux communs,
// pièces de la maison et parties du corps (sauf les organes) sont A1 ; objets, aliments et lieux français très courants aussi. La forme de base suffit (« tergiverser » vaut pour « tergiverse »).
const FIXED = {
  fr: { A1: 'chat chien souris oiseau lapin cochon vache cheval mouton canard poule poisson maison pièce cuisine chambre salon toilette toilettes jardin garage couloir balcon tête visage oeil oreille nez bouche dent langue lèvre menton joue cheveu cheveux cou gorge épaule bras coude poignet main doigt pouce poitrine dos ventre hanche jambe genou cheville pied orteil casserole balai oreiller fourchette couteau cuillère verre tasse stylo crayon ciseaux lunettes valise chaussette ceinture gants miroir armoire canapé fauteuil tapis douche four poubelle couverture loyer facture colocataire trajet carrefour panier carotte citron fraise poire raisin champignon jambon miel savon dentifrice timbre coiffeur boucherie facteur clavier imprimante tablette trousse drap étagère évier robinet baignoire brosse poêle bol aspirateur shampoing rasoir bonnet portefeuille gomme classeur chargeur ail poireau guichet brouillard amphi', A2: 'réveil cuisiner raser tousser recette ticket urgent débutant contrat enseigner risque comparaison debout orthographe interview formation signer comparer magique sérieusement attente débuter maquiller repasser balayer chuchoter bâiller', B1: 'dragon insuffisant mouchoir varié admirateur prévenir cliché obéir capter commande insulte désagréable transition dommage égoïsme tolérance rapport exact trafic coïncidence principalement conquête résident ordonner', B2: 'distraire impliquer recueillir trembler nappe prestigieux contester misérable fatalité mêler envahir', C1: 'supplice frissonner stratagème insolite enfiler épanouir tourmenter', C2: 'tergiverser' },
  en: { A1: 'cat dog mouse bird rabbit pig cow horse sheep duck chicken fish house room kitchen bathroom bedroom toilet garden garage hall balcony head face eye ear nose mouth tooth tongue lip chin cheek hair neck throat shoulder arm elbow wrist hand finger thumb chest back stomach hip leg knee ankle foot toe saucepan broom pillow', A2: 'fork spoon rubber blanket oven toothbrush shampoo flatmate ruler keyboard screen bridge chemist butcher garlic mushroom pear peach lemon butter jam iron cupboard excited servant goat importance declare honesty globe nowadays category cucumber percent fraction communicate bizarre biography comfortable sink', B1: 'urgently terrace envy delicately install pretend purse kettle announce trial brightly chaos imitate affect hesitate inhabitant tool diary weapon closet', B2: 'loyalty threat cheaply shellfish fierce boundary elsewhere harmful soften distortion overcome innovative deliberately custody spoil obvious', C1: 'sewer straightforward setback unwillingly enhance curved stiff' },
  es: { A1: 'gato perro ratón pájaro conejo cerdo vaca caballo oveja pato gallina pez casa cocina baño dormitorio habitación salón jardín garaje pasillo balcón cabeza cara ojo oreja nariz boca diente lengua labio barbilla mejilla pelo cuello garganta hombro brazo codo muñeca mano dedo pulgar pecho espalda barriga cadera pierna rodilla tobillo pie cacerola escoba almohada', A2: 'cuchara goma bufanda andén champiñón melocotón' },
};
export function parseList(text, lang) {
  const out = new Map(Object.entries(FIXED[lang] || {}).flatMap(([lv, ws]) => ws.split(' ').map(w => [w, LV.indexOf(lv)])));
  for (const line of String(text).split('\n')) { const [lv, ...ws] = line.trim().split(' '), i = LV.indexOf(lv); if (i >= 0) for (const w of ws) if (!out.has(w) || (i === 0 && out.get(w) === 1)) out.set(w, i); }      // corrigé en « A2 ou moins » : un A1 de la liste reste A1
  return out;
}
const pairs = s => { const m = new Map(); for (const g of s.trim().split(/\s*;\s*/)) { const [base, forms] = g.split(':'); for (const f of (forms || '').trim().split(/\s+/)) m.set(f, [...(m.get(f) || []), base.trim()]); } return m; };
const cut = (w, end, min = 2) => (w.endsWith(end) && w.length - end.length >= min ? w.slice(0, -end.length) : null);

// ---------- anglais
const EN = pairs(`be:am is are was were been being 'm 're; have:has had having 've; do:does did done; go:went gone goes; say:said; make:made; take:took taken; come:came; see:saw seen; know:knew known; get:got gotten; give:gave given; find:found; think:thought; tell:told; become:became; leave:left; feel:felt; bring:brought; begin:began begun; keep:kept; hold:held; write:wrote written; stand:stood; hear:heard; mean:meant; meet:met; run:ran; pay:paid; sit:sat; speak:spoke spoken; lie:lay lain lying; lay:laid; lead:led; grow:grew grown; lose:lost; fall:fell fallen; send:sent; build:built; understand:understood; draw:drew drawn; break:broke broken; spend:spent; rise:rose risen; drive:drove driven; buy:bought; wear:wore worn; choose:chose chosen; eat:ate eaten; drink:drank drunk; sleep:slept; win:won; teach:taught; catch:caught; fight:fought; seek:sought; sell:sold; throw:threw thrown; show:shown; fly:flew flown flies; forget:forgot forgotten; ring:rang rung; sing:sang sung; swim:swam swum; ride:rode ridden; hide:hid hidden; bite:bit bitten; shake:shook shaken; wake:woke woken; steal:stole stolen; freeze:froze frozen; tear:tore torn; swear:swore sworn; bear:bore born borne; beat:beaten; blow:blew blown; feed:fed; shoot:shot; shine:shone; stick:stuck; strike:struck; dig:dug; hang:hung; swing:swung; spin:spun; bend:bent; lend:lent; deal:dealt; dream:dreamt; learn:learnt; burn:burnt; smell:smelt; spell:spelt; spill:spilt; spoil:spoilt; lean:leant; light:lit; slide:slid; sweep:swept; weep:wept; creep:crept; kneel:knelt; bind:bound; wind:wound; grind:ground; forgive:forgave forgiven; sink:sank sunk; shrink:shrank shrunk; spring:sprang sprung; stink:stank; bleed:bled; breed:bred; flee:fled; arise:arose arisen; sew:sewn; sow:sown; mow:mown; prove:proven; swell:swollen; die:dying; tie:tying; dye:dyed; can:ca could; will:wo 'll would; shall:sha should; may:might; not:n't; man:men; woman:women; child:children; foot:feet; tooth:teeth; goose:geese; mouse:mice; person:people; life:lives; wife:wives; knife:knives; leaf:leaves; half:halves; shelf:shelves; wolf:wolves; thief:thieves; loaf:loaves; self:selves; good:better best; bad:worse worst; far:further farther furthest; little:less least; many:more most; much:more most; i:me my mine; he:him his; she:her hers; we:us our ours; they:them their theirs; you:your yours; a:an; this:these; that:those; medium:media; criterion:criteria; phenomenon:phenomena; penny:pence; gentleman:gentlemen; grandchild:grandchildren; seven:seventh; analysis:analyses; no:nope; yes:yeah; mother:mum mom; father:dad`);
function en(w) {
  const o = [w, ...(EN.get(w) || [])], add = (...x) => o.push(...x); let s;
  if (s = cut(w, "'s") || cut(w, "s'")) add(...en(s));
  if (s = cut(w, 'ies')) add(s + 'y', s + 'ie'); if (s = cut(w, 'es')) add(s); if (s = cut(w, 's')) add(s); if (s = cut(w, 'ves')) add(s + 'f', s + 'fe');
  for (const e of ['ed', 'ing']) if (s = cut(w, e)) { add(s, s + 'e'); if (/([a-z])\1$/.test(s)) add(s.slice(0, -1)); if (s.endsWith('i')) add(s.slice(0, -1) + 'y'); if (s.endsWith('ck')) add(s.slice(0, -1)); }
  for (const p of ['over', 'under', 're', 'out', 'mis', 'with', 'up']) if (w.startsWith(p) && EN.has(w.slice(p.length))) add(...EN.get(w.slice(p.length)).map(x => p + x));
  return o;
}
const enMore = w => { const o = []; let c;
  for (const e of ['er', 'est']) if (c = cut(w, e)) { o.push(c, c + 'e'); if (/([a-z])\1$/.test(c)) o.push(c.slice(0, -1)); if (c.endsWith('i')) o.push(c.slice(0, -1) + 'y'); }      // « hunter » ; mais « butter » est dans la liste, et n'arrive pas ici
  const v = x => { for (const [a, b] of [['ise', 'ize'], ['our', 'or'], ['yse', 'yze'], ['tre', 'ter'], ['ogue', 'og'], ['ence', 'ense']]) { if (x.endsWith(a)) o.push(x.slice(0, -a.length) + b); if (x.endsWith(b)) o.push(x.slice(0, -b.length) + a); } o.push(x.replace(/our/, 'or'), x.replace(/or/, 'our'), x.replace(/isation/, 'ization'), x.replace(/ization/, 'isation')); }; for (const x of en(w)) v(x); const s = cut(w, 'ly', 3); if (s) o.push(s, s + 'le', s + 'l', s + 'e', s.replace(/i$/, 'y')); return o; };

// ---------- français
const FR = pairs(`être:suis es est sommes êtes sont étais était étions étiez étaient été fus fut furent sois soit soyons soyez soient étant fût serai seras sera serons serez seront serais serait serions seriez seraient; avoir:ai as a avons avez ont avais avait avions aviez avaient eu eue eus eut eurent aie aies ait ayons ayez aient ayant aurai auras aura aurons aurez auront aurais aurait aurions auriez auraient eût; aller:vais vas va vont irai iras ira irons irez iront irais irait irions iriez iraient aille ailles aillent; faire:fais fait faites font faisons faisais faisait faisions faisiez faisaient faisant fis fit firent fasse fasses fassent fassions ferai feras fera ferons ferez feront ferais ferait ferions feriez feraient faite faits; pouvoir:peux peut pouvons pouvez peuvent pu puis puisse puisses puissent puissions puissiez pourrai pourras pourra pourrons pourrez pourront pourrais pourrait pourrions pourriez pourraient pouvais pouvait pouvions pouviez pouvaient put purent pouvant; vouloir:veux veut voulons voulez veulent voulu voudrai voudras voudra voudrons voudrez voudront voudrais voudrait voudrions voudriez voudraient veuille veuillez veuillent voulais voulait voulions vouliez voulaient voulut voulant; devoir:dois doit devons devez doivent dû due dus dues doive doives doivent devrai devras devra devrons devrez devront devrais devrait devrions devriez devraient devais devait devaient dut devant; savoir:sais sait savons savez savent su sue sache saches sachent sachant sachez saurai sauras saura saurons saurez sauront saurais saurait sauraient savais savait savaient savions saviez sut; falloir:faut fallait fallu faudra faudrait faille fallut; valoir:vaut valent valu vaudra vaudrait vaille valait vaux; pleuvoir:pleut plu pleuvait pleuvra pleuve; mourir:meurs meurt mourons meurent mort morte morts mortes mourut mourra mourait meure; naître:né née nés nées naît naissent naquit naissait naissant; vivre:vis vit vivons vivez vivent vécu vécue vécut vivais vivait vivaient vivant; boire:bois boit buvons buvez boivent bu bue buvait buvais buvaient boive but buvant; lire:lu lue lus lues lut; plaire:plaît plait plu plaisait plaisent; taire:tais tait tu taisent taisait taisez; suivre:suis suit suivi suivie suivis; rire:ri rit rient riait; oeil:yeux; ciel:cieux; monsieur:messieurs; madame:mesdames; mademoiselle:mesdemoiselles; beau:bel belle belles beaux; nouveau:nouvel nouvelle nouvelles; vieux:vieil vieille vieilles; fou:fol folle folles; mou:molle; blanc:blanche blanches; sec:sèche sèches; frais:fraîche fraîches; doux:douce douces; roux:rousse; faux:fausse fausses; long:longue longues; public:publique publiques; grec:grecque; favori:favorite; bon:bonne bonnes meilleur; gros:grosse grosses; gentil:gentille gentilles; tout:toute toutes tous; travail:travaux; le:la les l l'; un:une; de:d des du d'; ce:cet cette ces c c' ç; mon:ma mes; ton:ta tes; son:sa ses; notre:nos; votre:vos; leur:leurs; je:j j' me m m' moi; tu:te t t' toi; il:ils elle elles lui eux se s s' soi on y en; que:qu qu' quoi dont; qui:qui; quel:quelle quels quelles; ne:n n'; à:au aux; celui:celle ceux celles; aucun:aucune; chacun:chacune; lequel:laquelle lesquels lesquelles auquel duquel; jusque:jusqu jusqu'; lorsque:lorsqu; puisque:puisqu; quelque:quelqu quelques; franc:franche franches; neuf:neuve neuves; jaloux:jalouse jalouses; mal:maux; suffire:suffit suffisent suffisait suffi; battre:bats bat battu battue battus; inclure:inclus incluse; exclure:exclu exclue; dire:dites dits; haïr:hais hait; conclure:conclut`);
// Verbes irréguliers par famille : [terminaison de la forme, terminaison de l'infinitif]. « reprenaient », « apprend », « comprise ».
const FEND = 'ais|ait|ions|iez|aient|ant', FUT = 'ai|as|a|ons|ez|ont|ais|ait|ions|iez|aient';
const FAM = [
  [`(?:iens|ient|iennent|ienne|iennes|enons|enez|enu|enue|enus|enues|int|inrent|ins|en(?:${FEND})|iendr(?:${FUT}))`, 'enir', '[vt]'],
  [`(?:ends|end|enons|enez|ennent|enne|ennes|is|ise|ises|it|irent|en(?:${FEND}))`, 'endre', 'pr'],
  [`(?:ets|et|ettons|ettez|ettent|ette|ettes|is|ise|ises|it|irent|ett(?:${FEND}))`, 'ettre', 'm'],
  [`(?:is|it|isons|isez|ites|isent|ise|ises|ites?|ites|irent|is(?:${FEND}))`, 'ire', '(?:d|l|u|cr|r)'],
  [`(?:is|it|ivons|ivez|ivent|ive|ives|ite|ites|its|iv(?:${FEND}))`, 'ire', 'cr'],
  [`(?:ois|oit|oyons|oyez|oient|oie|oies|u|ue|us|ues|ut|urent|oy(?:${FEND})|err(?:${FUT})|it|irent)`, 'oir', 'v'],
  [`(?:ois|oit|oyons|oyez|oient|oie|oies|u|ue|us|ues|ut|urent|oy(?:${FEND}))`, 'oire', 'cr'],
  [`(?:ois|oit|evons|evez|oivent|oive|oives|u|ue|us|ues|ut|urent|ev(?:${FEND})|evr(?:${FUT}))`, 'evoir', '[çc]'],
  [`(?:ais|aît|ait|aissons|aissez|aissent|aisse|aisses|u|ue|us|ues|ut|urent|aiss(?:${FEND}))`, 'aître', '(?:nn|par)'],
  [`(?:ains|aint|aignons|aignez|aignent|aigne|ainte|aintes|aints|aign(?:${FEND}))`, 'aindre', '(?:cr|pl|tr)'],
  [`(?:eins|eint|eignons|eignez|eignent|eigne|einte|eintes|eints|eign(?:${FEND}))`, 'eindre', '(?:t|p|f|r)'],
  [`(?:oins|oint|oignons|oignez|oignent|oigne|ointe|ointes|oints|oign(?:${FEND}))`, 'oindre', 'j'],
  [`(?:s|t|tons|tez|tent|te|tes|ti|tie|tis|ties|tit|tirent|t(?:${FEND}))`, 'tir', '(?:par|sor|sen|men)'],
  [`(?:rs|rt|rmons|rmez|rment|rme|rmes|rmi|rmie|rmit|rm(?:${FEND}))`, 'rmir', 'do'],
  [`(?:rs|rt|rvons|rvez|rvent|rve|rves|rvi|rvie|rvis|rvit|rv(?:${FEND}))`, 'rvir', 'se'],
  [`(?:re|res|rons|rez|rent|ert|erte|erts|ertes|rit|rirent|r(?:${FEND}))`, 'rir', '(?:ouv|off|ouff)'],
  [`(?:s|t|ons|ez|ent|e|es|u|ue|us|ues|ut|urent|r(?:${FUT})|${FEND})`, 'ir', 'cour'],
  [`(?:ille|illes|illons|illez|illent|illi|illie|illit|ill(?:${FEND})|iller(?:${FUT}))`, 'illir', 'ue'],
  [`(?:ais|ait|aites|aisons|ont|aisait|aite|aits|asse)`, 'aire', 'f'],
  [`(?:cs|c|quons|quez|quent|cu|cue|cus|cues|qu(?:${FEND}))`, 'cre', 'ain'],
  [`(?:s|t|vons|vez|vent|ve|vi|vie|vis|vies|v(?:${FEND}))`, 'vre', '(?:sui|vi)'],
  [`(?:écu|écue|écus|écut)`, 'ivre', 'v'], [`(?:uis|uit|uisons|uisez|uisent|uise|uite|uites|uits|uisit|uis(?:${FEND}))`, 'uire', '(?:d|r|tr|n|l)'],
  [`(?:iers|iert|érons|érez|ièrent|is|ise|it|érait)`, 'érir', 'qu'], [`(?:ieds|ied|eyez|is|ise|it|oit|ois|oient|eyait)`, 'eoir', 'ass'],
  [`(?:u|us|ue|ues|ut|urent|uons|uez|uent|uait|us)`, 'ure', 'cl'],
].map(([f, inf, pre]) => [new RegExp(`^(.*${pre})${f}$`), inf]);
const ER = ['e', 'es', 'ons', 'ez', 'ent', 'é', 'ée', 'és', 'ées', 'ais', 'ait', 'ions', 'iez', 'aient', 'ai', 'as', 'a', 'âmes', 'èrent', 'ant'];
const IR = ['is', 'it', 'issons', 'issez', 'issent', 'issais', 'issait', 'issaient', 'issant', 'isse', 'i', 'ie', 'ies', 'irent', 'issions'], RE = ['s', '', 'ons', 'ez', 'ent', 'u', 'ue', 'us', 'ues', 'ais', 'ait', 'aient', 'ant', 'it', 'irent', 'e', 'is', 'ions', 'iez'];
const FUTS = FUT.split('|');
const frAdj = w => { const o = []; let s; const x = [w, cut(w, 's'), cut(w, 'x')].filter(Boolean); if (s = cut(w, 'aux')) o.push(s + 'al', s + 'ail');
  for (const f of x) { o.push(f); if (s = cut(f, 'e')) { o.push(s); if (/([lntsr])\1$/.test(s)) o.push(s.slice(0, -1)); } for (const [a, b] of [['euse', 'eur'], ['euse', 'eux'], ['trice', 'teur'], ['ive', 'if'], ['ière', 'ier'], ['ère', 'er'], ['ète', 'et'], ['elle', 'eau'], ['esse', ''], ['que', 'c'], ['eresse', 'eur'], ['euve', 'euf'], ['ève', 'ef']]) if (s = cut(f, a)) o.push(s + b); } return o; };
function fr(w) {
  const o = [w, ...(FR.get(w) || []), ...frAdj(w)]; let s;
  const er = st => { o.push(st + 'er'); if (/è[^aeiouy]{1,2}$/.test(st)) o.push(st.replace(/è([^aeiouy]{1,2})$/, 'e$1') + 'er', st.replace(/è([^aeiouy]{1,2})$/, 'é$1') + 'er'); if (/(ll|tt)$/.test(st)) o.push(st.slice(0, -1) + 'er'); if (st.endsWith('ç')) o.push(st.slice(0, -1) + 'cer'); if (st.endsWith('ge')) o.push(st + 'r'); if (st.endsWith('i')) o.push(st.slice(0, -1) + 'yer'); };
  for (const e of ER) if (s = cut(w, e)) er(s);
  for (const e of FUTS) if ((s = cut(w, e, 3)) && s.endsWith('r')) { o.push(s, s + 'e'); if (s.endsWith('er')) er(s.slice(0, -2)); if (/(env|v)err$/.test(s)) o.push(s.replace(/err$/, s.startsWith('env') || s.includes('renv') ? 'oyer' : 'oir')); }
  for (const e of IR) if (s = cut(w, e)) o.push(s + 'ir');
  for (const e of RE) if (e ? s = cut(w, e) : s = w) if (/[drtp]$/.test(s)) o.push(s + 're');
  for (const [re, inf] of FAM) { const m = re.exec(w); if (m) o.push(m[1].replace(/ç$/, 'c') + inf); }
  return o;
}
const frMore = w => { const s = cut(w, 'ment', 3); if (!s) return []; const o = [s, ...frAdj(s)]; if (s.endsWith('am')) o.push(s.slice(0, -2) + 'ant'); if (s.endsWith('em')) o.push(s.slice(0, -2) + 'ent'); return o; };

// ---------- espagnol
const ES = pairs(`ser:soy eres es somos sois son era eras éramos eran fui fuiste fue fuimos fueron sea seas seamos sean siendo sido fuera fueran sé; estar:estoy estás está estáis están estuve estuvo estuvimos estuvieron esté estén estés; ir:voy vas va vamos vais van iba ibas íbamos iban fui fuiste fue fuimos fueron vaya vayas vayan vayamos yendo ido ve; haber:he has ha hemos habéis han había habías habíamos habían hubo hay haya hayan hayas habrá habrán habría habrían hubiera hubieran habido; tener:tengo; hacer:hago hace haces hizo hice hiciste hicimos hicieron hecho hecha hechos hechas haga hagas hagan hagamos haz haciendo haré hará harás haremos harán haría harían; decir:digo dices dice dicen dije dijo dijiste dijimos dijeron dicho dicha diga digas digan diciendo diré dirá dirán diría di; poder:puedo puedes puede pueden pude pudo pudiste pudimos pudieron pueda puedas puedan pudiendo podré podrá podrán podrás podremos podría podrías podrían podríamos pudiera; querer:quiero quieres quiere quieren quise quiso quisieron quiera quieran querré querrá querría quisiera; saber:sé supe supo supieron sepa sepan sepas sabré sabrá sabría; venir:vengo vienes viene vienen vine vino vinieron venga vengan viniendo vendré vendrá vendrán vendría ven; poner:pongo puse puso pusieron puesto puesta puestos puestas ponga pongan pondré pondrá pondría pon; salir:salgo salga salgan saldré saldrá saldría sal; dar:doy da das dan damos di dio dimos dieron dé den dando dado; ver:veo ve ves ven vemos vi vio vimos vieron visto vista vistos veía veían veíamos vea vean viendo; traer:traigo traje trajo trajeron traiga trayendo; oír:oigo oye oyes oyen oyó oyeron oiga oyendo; caer:caigo cayó cayeron caiga cayendo; leer:leyó leyeron leyendo leído; creer:creyó creyeron creyendo creído; volver:vuelto; abrir:abierto abierta abiertos abiertas; escribir:escrito escrita escritos escritas; morir:muerto muerta muertos muertas; romper:roto rota rotos rotas; cubrir:cubierto; caber:quepo cupo; valer:valgo valdrá valga; jugar:juego juegas juega juegan juegue jueguen; oler:huele huelen; reír:río ríe ríen rió rieron riendo; sonreír:sonríe sonríen sonrió sonriendo sonreía; seguir:sigo siga sigan; andar:anduvo anduve; bueno:buen buena buenas buenos mejor mejores; malo:mal mala malas malos peor; grande:gran grandes; primero:primer primera; tercero:tercer tercera; alguno:algún alguna algunos algunas; ninguno:ningún ninguna; cualquiera:cualquier; santo:san; mucho:muchas muchos mucha más muy; el:la los las lo del al; uno:un una unos unas; este:esta estos estas esto; ese:esa esos esas eso; aquel:aquella aquellos aquellas aquello; yo:me mí conmigo; tú:te ti contigo; él:ella ellos ellas le les lo la los las se sí; nosotros:nos nosotras; vosotros:os; usted:ustedes; mi:mis; tu:tus; su:sus; mío:mía míos; tuyo:tuya; suyo:suya suyos; nuestro:nuestra nuestros nuestras; cuanto:cuánto cuánta cuántos cuántas; cual:cuál cuáles cuales; quien:quién quiénes quienes; y:e; o:u; ciento:cien; artículo:art; actuar:actúa actúan; dar:daba daban diera dieran dada dadas dados; hacer:hiciera hicieran harías haríamos; estar:estuviera estuvieran; decir:digamos dijera; ver:veamos prevé; haber:hayamos hubieras hubiese; querer:quisieran; saber:sabrás; carácter:caracteres; régimen:regímenes; ambos:ambas ambos; jefe:jefa; señor:don doña; poner:pusiste`);
const EA = ['o', 'as', 'a', 'amos', 'áis', 'an', 'é', 'aste', 'ó', 'asteis', 'aron', 'aba', 'abas', 'ábamos', 'abais', 'aban', 'ando', 'ado', 'ada', 'ados', 'adas', 'e', 'es', 'emos', 'éis', 'en', 'ara', 'aran', 'áramos', 'ase', 'ad', 'aras'];
const EE = ['o', 'es', 'e', 'emos', 'éis', 'en', 'imos', 'ís', 'í', 'iste', 'ió', 'ieron', 'isteis', 'ía', 'ías', 'íamos', 'íais', 'ían', 'iendo', 'ido', 'ida', 'idos', 'idas', 'a', 'as', 'amos', 'áis', 'an', 'iera', 'ieran', 'iese', 'ieras', 'ed', 'id', 'yendo', 'yó', 'yeron', 'ya', 'yo', 'ye', 'yen', 'yes', 'jo', 'je', 'jeron', 'ído'];
const EF = ['é', 'ás', 'á', 'emos', 'éis', 'án', 'ía', 'ías', 'íamos', 'íais', 'ían'];
const flat = s => s.replace(/á/g, 'a').replace(/é/g, 'e').replace(/í/g, 'i').replace(/ó/g, 'o').replace(/ú/g, 'u');
const esStem = st => { const v = new Set([st, flat(st)]); for (const x of [...v]) { for (const [a, b] of [[/ie(?=[^aeiou]{1,3}$)/, 'e'], [/ue(?=[^aeiou]{1,3}$)/, 'o'], [/i(?=[^aeiou]{1,3}$)/, 'e'], [/u(?=[^aeiou]{1,3}$)/, 'o'], [/^hue/, 'o'], [/igu$/, 'egu'], [/^ye/, 'he']]) if (a.test(x)) v.add(x.replace(a, b)); } for (const x of [...v]) { for (const [a, b] of [[/qu$/, 'c'], [/gu$/, 'g'], [/c$/, 'z'], [/j$/, 'g'], [/zc$/, 'c'], [/z$/, 'c'], [/g$/, 'gu'], [/ng$/, 'n'], [/lg$/, 'l'], [/uv$/, 'en']]) if (a.test(x)) v.add(x.replace(a, b)); } return v; };
function es(w, deep = true) {
  const o = [w, ...(ES.get(w) || [])]; let s;
  for (const f of [w, cut(w, 's'), cut(w, 'es')].filter(Boolean)) { o.push(f, f.replace(/c$/, 'z')); if (/[aeo]$/.test(f)) o.push(f.slice(0, -1) + 'o', f.slice(0, -1)); if (/(on|an|en|in|es|as|us)a?$/.test(f)) { const g = f.replace(/a$/, ''); o.push(g.replace(/on$/, 'ón').replace(/an$/, 'án').replace(/en$/, 'én').replace(/in$/, 'ín').replace(/es$/, 'és').replace(/us$/, 'ús')); } if (/[aeo]n$/.test(f)) o.push(f.replace(/([áéíóú])([^áéíóú]*)$/, (m, a, b) => flat(a) + b)); }
  for (const e of EA) if (s = cut(w, e)) for (const x of esStem(s)) o.push(x + 'ar');
  for (const e of EE) if ((s = cut(w, e, 1)) !== null) for (const x of esStem(s)) o.push(x + 'er', x + 'ir', x + 'ír');
  for (const e of EF) if ((s = cut(w, e)) && /r$/.test(s)) o.push(s, s.replace(/dr$/, 'er'), s.replace(/dr$/, 'ir'), s.replace(/ir$/, 'ír'));
  // « poner », « tener » et leurs composés : detuvo, propuesto, mantiene.
  for (const [re, inf] of [[/^(.*)(?:tengo|tienes|tiene|tienen|tuve|tuvo|tuviste|tuvimos|tuvieron|tenga|tengan|tengas|tendr\S+|ten|tuviera|tuvieran)$/, 'tener'], [/^(.+)(?:pongo|puse|puso|pusieron|puest[oa]s?|ponga|pongan|pondr\S+)$/, 'poner'], [/^(.+)(?:digo|dice|dicen|dijo|dije|dijeron|diga)$/, 'decir'], [/^(.+)(?:vengo|viene|vienen|vino|vinieron|venga)$/, 'venir'], [/^(.+)(?:duzco|duje|dujo|dujeron|duzca)$/, 'ducir'], [/^(.*)(?:vuelt[oa]s?|suelt[oa]s?)$/, 'volver'], [/^(.+)(?:crit[oa]s?)$/, 'cribir'], [/^(.+)(?:cubiert[oa]s?)$/, 'cubrir'], [/^(.+)(?:traigo|trajo|trajeron|traiga)$/, 'traer']]) { const m = re.exec(w); if (m) o.push(m[1] + inf); }
  // Pronoms accrochés : decirme, levantándose, dímelo.
  if (deep) { const m = /^(.{2,}?(?:[aeiíá]r|ndo|[aeiou]))(?:me|te|se|nos|os)?(?:l[aoe]s?|me|te|se|nos|os)$/.exec(w); if (m && m[1] !== w) o.push(...es(flat(m[1]), false), ...(/r$/.test(m[1]) ? [m[1]] : [])); if (/r$/.test(w)) o.push(w + 'se'); }
  return o;
}
const esMore = w => { const s = cut(w, 'mente', 3), o = [flat(w)]; if (s) o.push(...es(s, false)); const d = /^(.{2,})(?:c?it[oa]s?|ísim[oa]s?)$/.exec(w); if (d) for (const x of [d[1], d[1] + 'o', d[1] + 'a', d[1] + 'e', d[1].replace(/qu$/, 'c') + 'o', d[1].replace(/qu$/, 'c') + 'a']) o.push(x); return o; };

// Mots de base que les listes ignorent ou classent mal, parce qu'elles rangent les nombres et les dates à part : jamais signalés.
const BASE = Object.fromEntries(Object.entries({
  en: 'mr mrs ms dr ok okay hi hello bye gonna wanna gotta zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million first second third fourth fifth sixth seventh eighth ninth tenth january february march april may june july august september october november december monday tuesday wednesday thursday friday saturday sunday can cannot whether am pm',
  fr: 'ça ok zéro deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize vingt vingts trente quarante cinquante soixante cent cents mille million millions premier première deuxième troisième quatrième cinquième sixième septième huitième neuvième dixième janvier février mars avril mai juin juillet août septembre octobre novembre décembre lundi mardi mercredi jeudi vendredi samedi dimanche fois ci terme merci etc afin malgré parent parents truc trucs gars vidéo vidéos',
  es: 'ok cero dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco treinta cuarenta cincuenta sesenta setenta ochenta noventa cien ciento doscientos trescientos quinientos mil millón millones segundo segunda cuarto cuarta quinto quinta enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre lunes martes miércoles jueves viernes sábado domingo mas cual cuales través etc sr sra',
}).map(([l, w]) => [l, new Set(w.split(' '))]));
const RULES = { en: [en, enMore], fr: [fr, frMore], es: [es, esMore] };
// Rang du niveau (0 = A1) d'une forme, ou -1 quand la liste ne la connaît sous aucune de ses formes de base.
export function rankOf(form, list, lang) {
  const w = String(form).toLowerCase().replace(/œ/g, 'oe'), [near, far] = RULES[lang]; if (BASE[lang].has(w)) return 0;
  for (const f of [near, far]) { let best = 9; for (const x of f(w)) { const r = list.get(x); if (r !== undefined && r < best) best = r; } if (best < 9) return best; }
  return -1;
}

// ---------- une scène
// Découpe un texte en mots et en restes. Les élisions françaises et les contractions anglaises sont séparées : « l'amphi », « don't ».
const WORD = /[\p{L}]+(?:['’-][\p{L}]+)*/gu;
const ELISION = /^(?:[cdjlmnst]|qu|jusqu|lorsqu|puisqu|quoiqu)['’](?=.)/i, WHOLE = /^(?:aujourd['’]hui|quelqu['’]une?|entr['’].*|o['’]clock|presqu['’]île|rendez-vous|c['’]est-à-dire|peut-être)$/i;
const TAIL = { fr: /-(?:je|tu|ils?|elles?|on|nous|vous|ce|moi|toi|lui|leur|les?|la|y|en|ci|là|t-(?:il|elle|on)s?)$/i, en: /(?:n['’]t|['’](?:s|re|ve|ll|d|m))$/i };
const known = (w, list, lang) => {
  if (WHOLE.test(w)) return 0;
  if (lang === 'fr') { const r = list.get(w.toLowerCase().replace(/’/g, "'")); if (r !== undefined) return r;      // « d'abord », « d'accord » : une entrée entière
    while (ELISION.test(w)) w = w.replace(ELISION, ''); w = w.replace(TAIL.fr, ''); }
  if (lang === 'en') { if (/^(?:won|can|shan|ain)['’]t$/i.test(w)) return 0; w = w.replace(TAIL.en, ''); }
  if (w.length < 2) return 0;
  const r = rankOf(w.replace(/’/g, "'"), list, lang); if (r >= 0 || !w.includes('-')) return r;
  return w.split('-').reduce((m, x) => { const k = x.length < 2 ? 0 : rankOf(x, list, lang); return m < 0 || k < 0 ? -1 : Math.max(m, k); }, 0);      // mot composé : son élément le plus difficile
};
// Mots d'une scène au-dessus du niveau, hors mots du paquet. « parts » vient de buildScenes. Un prénom ou un nom de lieu (majuscule
// ailleurs qu'au début d'une phrase) n'est jamais signalé, ni ses autres apparitions dans la scène.
// « own » : les mots des fiches du paquet, que l'enseignant a choisis ; ils ne sont pas signalés, même hors des crochets.
export function checkScene(parts, list, lang, level, own = new Set()) {
  const max = LV.indexOf(level), text = parts.map(p => p.text ?? '').join(''), names = new Set();
  for (const m of text.matchAll(WORD)) { const before = text.slice(0, m.index).trimEnd(); if (/^\p{Lu}/u.test(m[0]) && before && !/[.!?…:"“”«»(¿¡—–\n]$|[\s(]['‘]$/u.test(before)) names.add(m[0].replace(/['’]s$/, '').toLowerCase()); }
  let total = 0; const above = new Map(), unknown = new Set(), marks = [];
  for (const p of parts) {
    if (p.id || p.text === undefined) { marks.push({ text: p.text ?? '', id: p.id }); continue; }
    let at = 0;
    for (const m of p.text.matchAll(WORD)) {
      total++; const bare = m[0].replace(ELISION, ''); if (names.has(m[0].replace(/['’]s$/, '').toLowerCase()) || names.has(bare.toLowerCase()) || /^\p{Lu}/u.test(bare) && bare !== m[0]) continue;
      const k = (lang === 'fr' ? bare : m[0]).toLowerCase(), r = known(m[0], list, lang); if ((r >= 0 && r <= max) || own.has(k) || (r < 0 && /^\p{Lu}/u.test(m[0]))) continue;      // en tête de phrase, un mot inconnu est presque toujours un prénom
      if (r < 0) unknown.add(k); else above.set(k, LV[r]);
      const i = m.index + m[0].length - (lang === 'fr' ? bare : m[0]).length; marks.push({ text: p.text.slice(at, i) }, { text: p.text.slice(i, m.index + m[0].length), level: r < 0 ? '?' : LV[r] }); at = m.index + m[0].length;
    }
    marks.push({ text: p.text.slice(at) });
  }
  return { total, above: [...above].map(([word, lv]) => ({ word, level: lv })), unknown: [...unknown], marks };
}
export const ownWords = deck => new Set(deck.cards.flatMap(c => [c.word, ...(c.clozes || []).map(x => x.answer)]).flatMap(x => (String(x).toLowerCase().match(WORD) || [])));
