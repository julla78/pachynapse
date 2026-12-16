# Défi du crocodile avec n'importe quel contenu (16 décembre 2026) : python3 tests/fuzz_defi_test.py <url de index.html>
#   Paquets fabriqués : anglais, espagnol, très petit, très long, mots à plusieurs mots, apostrophes, chiffres, emoji,
#   textes piégés (<img onerror>), fiches sans exemple ni définition, sans image ni scène. Chaque jeu proposé est joué
#   jusqu'au bout, seul et à deux (deux téléphones), avec des réponses justes et fausses. Aucune erreur, aucun écran de
#   secours, aucun texte piégé exécuté.
import sys, json, random
from playwright.sync_api import sync_playwright
url = sys.argv[1]
S = 'window.__pachynapse.state'
EVIL = '<img src=x onerror="window.__pwn=1">'
DECKS = {
  'en-B1': ('en', 'B1', [("to switch something off", "To stop a machine with a button.", ["Please switch the light off when you leave."]),
      ("a sweet tooth", "A love of sugary food.", ["She has a sweet tooth and eats cake every day."]), ("can't", "Is not able to.", ["I can't swim very well."]),
      ("rock'n'roll", "A kind of music from the fifties.", ["My grandad loves rock'n'roll."]), ("two hundred", "The number 200.", ["The coat costs two hundred dollars."]),
      ("to look forward to", "To be happy about something that will happen.", ["I look forward to the holidays."]), ("a bill", "A paper that says how much you must pay.", ["Can we have the bill, please?"]),
      ("a tip", "Extra money for the waiter.", ["We left a tip on the table."]), ("thirsty", "Wanting to drink.", ["I am thirsty after the run."]), ("to order", "To ask for food in a restaurant.", ["We order two coffees."]),
      ("a waiter / a waitress", "A person who brings food in a restaurant.", ["The waiter brings the menu."]), ("hungry", "Wanting to eat.", ["The kids are hungry."])]),
  'es-A2': ('es', 'A2', [("el año", "Doce meses.", ["Este año viajo a México."]), ("¿Qué tal?", "Pregunta para saludar.", ["¡Hola! ¿Qué tal?"]), ("doscientos", "El número 200.", ["El abrigo cuesta doscientos euros."]),
      ("la cuenta", "Papel con el precio de la comida.", ["La cuenta, por favor."]), ("tener sed", "Querer beber.", ["Tengo sed después del partido."]), ("el camarero / la camarera", "Persona que sirve en un bar.", ["El camarero trae el café."]),
      ("pedir", "Decir lo que quieres comer.", ["Vamos a pedir una paella."]), ("la propina", "Dinero extra para el camarero.", ["Dejamos una propina."]), ("el niño", "Persona pequeña.", ["El niño juega en el parque."]), ("pagar", "Dar dinero.", ["Pago con tarjeta."])]),
  'fr-mini': ('fr', 'A1', [("Un chat", "Petit animal qui miaule.", ["Le chat dort sur le canapé."]), ("Boire", "Avaler un liquide.", ["Je bois de l’eau."]), ("Manger", "Avaler de la nourriture.", ["On mange à midi."]),
      ("Une pomme", "Fruit rouge ou vert.", ["Je mange une pomme."]), ("Dormir", "Se reposer la nuit.", ["Il dort huit heures."])]),
  'fr-evil': ('fr', 'B2', [(EVIL, EVIL + " définition", [EVIL + " dans une phrase assez longue."]), ("Aujourd’hui", "Le jour présent.", ["Aujourd’hui il fait beau."]), ("Anticonstitutionnellement", "D’une façon contraire à la constitution, mot très long.", ["Il agit anticonstitutionnellement selon le juge."]),
      ("200 euros", "Deux cents euros.", ["Ce manteau coûte 200 euros."]), ("Un café ☕", "Boisson chaude.", ["Je prends un café ☕ le matin."]), ("S’en aller", "Partir.", ["Je m’en vais maintenant."]), ("Un \"bon\" plan", "Une idée qui fait gagner quelque chose.", ["C’est un \"bon\" plan pour voyager."]),
      ("Le week-end", "Samedi et dimanche.", []), ("Quatre-vingts", "Le nombre 80.", ["Elle a quatre-vingts ans."]), ("Avoir l’air", "Sembler.", ["Tu as l’air fatigué."]), ("Il faut que", "C’est nécessaire que.", ["Il faut que tu viennes."]), ("Ça", "", ["Ça va bien."])]),
  'fr-long': ('fr', 'A2', [(f"Le mot numéro {i}", f"Définition du mot numéro {i}, assez claire.", [f"Voici le mot numéro {i} dans une phrase."]) for i in range(1, 15)]),
}
def load(pg, key):
    lang, level, cards = DECKS[key]
    pg.evaluate("""async ([lang, level, cards, key]) => {
      const M = await import('./js/deck.js'), P = window.__pachynapse, s = P.state, d = structuredClone(M.demoDeck());
      d.id = 'fz-' + key; d.name = 'Essai ' + key + ' <b>x</b>'; d.lang = lang; d.level = level; d.demo = false; d.scenes = []; d.sceneImages = [];
      const base = d.cards[0];
      d.cards = cards.map(([w, def, ex], i) => ({ ...structuredClone(base), id: 'c' + i, word: w, bare: w, definition: def, examples: ex, image: i % 3 ? '' : base.image, distractors: [], situation: '', translations: {}, extra: {}, pos: '', gender: '' }));
      const ready = M.prepare(d) || d; s.decks = [ready, ...s.decks.filter(x => x.id !== ready.id)];
      const Pr = s.progress[ready.id] = {}, t = Date.now() - 2 * 864e5;
      for (const c of ready.cards) Pr[c.id] = { seen: true, box: 3, born: t, lastOk: true, fsrs: { state: 2, stability: 5, difficulty: 5, due: Date.now() + 864e5, last_review: t, reps: 2, lapses: 0 } };
      s.view = 'home'; s.defi = null; P.rerender(); }""", [lang, level, cards, key])
def D(pg, e): return pg.evaluate(f"(() => {{ const D = {S}.defi; return {e}; }})()")
def word(pg, id): return pg.evaluate(f"{S}.defi.deck.byId[{json.dumps(id)}].word")
def submit(pg, sel, v): pg.fill(sel, v); pg.locator(sel).press('Enter'); pg.wait_for_timeout(60)
def open_defi(pg, key):
    pg.locator(f'[data-action=challenge][data-id="fz-{key}"]').first.click(); pg.wait_for_selector('[data-action=defi-mode]')
def check(pg, errs, where):
    assert not errs, (where, errs)
    assert not pg.evaluate("!!window.__pwn"), ('texte piégé exécuté', where)
    assert 'Un problème empêche' not in pg.inner_text('body'), ('écran de secours', where)
def write_left(pg, wrong):
    n = 0
    while D(pg, 'D.phase') == 'write':
        if pg.locator('[data-action=defi-next]').count(): pg.click('[data-action=defi-next]'); continue
        id = D(pg, 'D.left[D.wstep.k]'); submit(pg, '.defi input[name=answer]', 'zz' if wrong and n < 2 else word(pg, id)); n += 1
        if pg.locator('.defi .pair').count():
            parts = pg.evaluate(f"{S}.defi.acts[{json.dumps(id)}]?.pair || null")
def play_solo(pg, game, wrong):
    if game == 'cross':
        k = 0
        for _ in range(200):
            if D(pg, 'D.phase') != 'play': break
            if pg.locator('[data-action=cw-next]').count(): pg.click('[data-action=cw-next]'); continue
            submit(pg, '.defi input[name=answer]', 'zz' if wrong and k < 3 else word(pg, D(pg, 'D.cur'))); k += 1
    elif game == 'pass':
        while D(pg, 'D.phase') == 'play':
            R = D(pg, '({ grid: D.rounds[D.ri].grid, answer: D.rounds[D.ri].answer })')
            pick = [x for x in R['grid'] if x not in R['answer']][:len(R['answer'])] if wrong else R['answer']
            for x in pick: pg.click(f'.grid3 [data-v="{x}"]')
            pg.click('[data-action=ps-go]'); pg.wait_for_selector('[data-action=ps-next]'); pg.click('[data-action=ps-next]'); pg.wait_for_timeout(60)
    elif game == 'phrase':
        for _ in range(100):
            if D(pg, 'D.phase') != 'play': break
            if pg.locator('[data-action=ph-next]').count(): pg.click('[data-action=ph-next]'); continue
            text = D(pg, 'D.items[D.pi].text')
            pg.fill('textarea[name=mine]', 'n’importe quoi 12 <b>' if wrong else text); pg.click('form[data-submit=ph] button.primary'); pg.wait_for_timeout(60)
    write_left(pg, wrong)
    pg.wait_for_selector('.done')
def two(b, key, game, errs):
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='fr-FR')
    A, B = ctx.new_page(), ctx.new_page()
    for pg in (A, B): pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(url); pg.wait_for_selector('.deck'); load(pg, key); open_defi(pg, key); pg.click('[data-action=defi-mode][data-v=duo]')
    games = A.evaluate("[...document.querySelectorAll('[data-action=tw-pickgame]')].map(b => b.dataset.v)")
    if game not in games: ctx.close(); return False
    for pg in (A, B): pg.click(f'[data-action=tw-pickgame][data-v={game}]')
    A.click('[data-action=tw-launch]'); code = A.inner_text('p.twcode').strip(); A.click('[data-action=tw-begin]')
    B.click('[data-action=tw-join]'); submit(B, 'input[name=code]', code)
    assert D(A, 'D.cards.map(c => c.id).join()') == D(B, 'D.cards.map(c => c.id).join()')
    for pg in (A, B): pg.click('[data-action=du-rules]')
    if game == 'who':
        for pg in (A, B):
            for _ in range(D(pg, 'D.theirs.length')):
                pg.click('[data-action=tw-peek]'); pg.click('[data-action=tw-who-go]')
                t, mine = D(pg, 'D.theirs[D.wi]'), D(pg, 'D.secrets[D.wi]')
                for x in D(pg, 'D.grid'):
                    if x not in (t, mine): pg.click(f'[data-action=who-flip][data-v="{x}"]')
                pg.click('[data-action=who-guess]'); pg.click('[data-action=who-next]')
            pg.wait_for_selector('.done')
    elif game == 'slip':
        for pg in (A, B):
            pg.click('[data-action=who-peek]'); pg.click('[data-action=sl-seen]'); pg.click('[data-action=sl-stop]')
            for x in D(pg, 'D.sets.flat()'): pg.click(f'[data-action=sl-tick][data-v="{x}"]')
            pg.click('[data-action=sl-done]'); pg.wait_for_selector('.done')
    else:
        for _ in range(D(A, 'D.list.length')): A.click('[data-action=du-found]')
        if D(B, 'D.turn') == 'you' and not D(B, 'D.mineDone'): B.click('[data-action=tw-turn]')
        for _ in range(D(B, 'D.list.length') - D(B, 'D.li')): B.click('[data-action=du-found]')
        fa, fb = D(A, 'D.found'), D(B, 'D.found')
        A.click('[data-action=tw-pdone]'); A.click(f'[data-action=tw-count][data-v="{fb}"]')
        B.click('[data-action=tw-pdone]'); B.click(f'[data-action=tw-count][data-v="{fa}"]')
        assert D(A, 'D.found') == D(B, 'D.found') == fa + fb
        for pg in (A, B): pg.wait_for_selector('.done')
    for pg in (A, B): check(pg, errs, f'{key} {game} à deux')
    ctx.close(); return True
with sync_playwright() as p:
    b = p.chromium.launch(); played = []
    for key in DECKS:
        errs = []
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='fr-FR'); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(url); pg.wait_for_selector('.deck'); load(pg, key); check(pg, errs, key + ' accueil')
        open_defi(pg, key); pg.click('[data-action=defi-mode][data-v=solo]')
        offered = pg.evaluate("[...document.querySelectorAll('[data-action=defi-game]:not([disabled])')].map(b => b.dataset.v)")
        check(pg, errs, key + ' choix')
        for game in offered:
            for wrong in (False, True):
                load(pg, key); open_defi(pg, key); pg.click('[data-action=defi-mode][data-v=solo]'); pg.click(f'[data-action=defi-game][data-v={game}]')
                play_solo(pg, game, wrong); check(pg, errs, f'{key} {game} {"faux" if wrong else "juste"}')
                assert pg.evaluate(f"{S}.defi.won") == (not wrong) or game == 'pass', (key, game, wrong, pg.evaluate(f"{S}.defi.errors.size"))
                played.append(f'{key}:{game}:{"faux" if wrong else "juste"}')
        # un seul téléphone
        for game in ('taboo', 'mime'):
            load(pg, key); open_defi(pg, key); pg.click('[data-action=defi-mode][data-v=duo]')
            if not pg.locator(f'[data-action=tw-pickgame][data-v={game}]').count(): continue
            pg.click(f'[data-action=tw-pickgame][data-v={game}]'); pg.click(f'[data-action=defi-game][data-v={game}]'); pg.click('[data-action=du-rules]')
            while D(pg, 'D.phase') == 'play': pg.click('[data-action=du-found]')
            pg.wait_for_selector('.done'); check(pg, errs, f'{key} {game} un téléphone'); played.append(f'{key}:{game}:1tél')
        ctx.close()
        for game in ('taboo', 'mime', 'who', 'slip'):
            if two(b, key, game, errs): played.append(f'{key}:{game}:2tél')
    b.close()
print(len(played), 'parties jouées sans erreur :', ' '.join(played))
