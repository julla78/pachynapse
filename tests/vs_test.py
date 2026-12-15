# Parcours du lot « Verbe séparé » (décembre 2026) : un mot écrit en deux morceaux, deux variantes d'écran à comparer.
#   python3 tests/vs_test.py <url de index.html> <dossier de captures>
# La variante A (deux champs) est celle du dépôt (SPLIT_FIELDS = 2 dans js/session.js) ; la variante B (un champ) est jouée
# en servant le même fichier avec SPLIT_FIELDS = 1 : le réglage est la seule différence entre les deux passages.
# Pour chaque variante, à 375 × 667 et à 320 × 568 :
#   a. « Can you ___ the light ___? » au premier essai, puis clavier ouvert (fenêtre réduite de 250 pixels) avec les mesures
#      de ce qui reste dans l'écran ;
#   b. une lettre d'écart : second essai, message au-dessus du champ, réussite comptée aidée ;
#   c. les deux morceaux inversés : erreur, la phrase est montrée complète avec les deux morceaux surlignés ;
#   d. « Either … or » en phrase à deux trous ; e. « Either … or » écrit à partir du sens ;
#   puis l'infinitif accepté, une autre forme du verbe (second essai), un seul morceau (erreur), le verbe non séparé (un seul
#   champ, comme avant), les touches d'accents dans le champ actif (paquet en français), l'ordre de tabulation, les libellés.
# Les mesures sont écrites dans <dossier de captures>/mesures.json.
import sys, re, os, json, tempfile, shutil, atexit
from playwright.sync_api import sync_playwright

url, out = sys.argv[1], sys.argv[2]
S = 'window.__pachynapse.state'
TMP = tempfile.mkdtemp(); atexit.register(shutil.rmtree, TMP, True)
def until(page, expr, ms=8000):      # attente par relectures : la politique de sécurité du site interdit l'évaluation de texte dans la page
    for _ in range(ms // 100):
        if page.evaluate(expr): return
        page.wait_for_timeout(100)
    raise AssertionError('attente dépassée : ' + expr)
flat = lambda x: re.sub(r'\s+', ' ', re.sub(r'[  ]', ' ', (x or '').replace('’', "'"))).strip()
noun = lambda w, d, e: {"word": w, "definition": d, "pos": "nom", "examples": [e]}
PACK = {"pachynapse": 1, "name": "Verbes séparés (A2)", "lang": "en", "level": "A2", "cards": [
  {"word": "To turn something on", "definition": "To make a light or a machine start working.", "pos": "verbe prépositionnel", "examples": ["Can you turn the light on?", "Turn it on, please."]},
  {"word": "To turn something off", "definition": "To make a light or a machine stop working.", "pos": "verbe prépositionnel", "examples": ["She turned the radio off.", "Turn the TV off, please."]},
  {"word": "To switch something on", "definition": "To start a machine with a button.", "pos": "verbe prépositionnel", "examples": ["She switched on the radio.", "He switched on the computer."]},
  {"word": "Either … or", "definition": "One of two things, not both.", "pos": "conjonction", "examples": ["Either you come with us or you stay here.", "You can have either tea or coffee."]},
  {"word": "Neither … nor", "definition": "Not one and not the other.", "pos": "conjonction", "examples": ["Neither my brother nor my sister can swim.", "She is neither rich nor famous."]},
  {"word": "Both … and", "definition": "The two things together.", "pos": "conjonction", "examples": ["Both my mother and my father work here.", "He is both kind and funny."]},
  noun('A boat', 'A thing that moves on water.', 'I see [a boat] on the river.'), noun('A key', 'A small thing that opens a door.', 'I lost [a key] in the street.'), noun('A shop', 'A place where you buy things.', 'There is [a shop] near my house.')]}
PACK_FR = {"pachynapse": 1, "name": "Deux morceaux (A2)", "lang": "fr", "level": "A2", "cards": [
  {"word": "Tantôt… tantôt", "definition": "Parfois une chose, parfois une autre.", "pos": "conjonction", "examples": ["Tantôt il rit, tantôt il pleure.", "Il est tantôt gai, tantôt triste."]},
  {"word": "Ne… pas", "definition": "Les deux mots de la négation.", "pos": "adverbe", "examples": ["Je ne sais pas.", "Il ne vient pas ce soir."]},
  {"word": "Soit… soit", "definition": "Une chose ou l'autre.", "pos": "conjonction", "examples": ["Soit tu viens, soit tu restes.", "On prend soit le bus, soit le métro."]},
  {"word": "Ni… ni", "definition": "Pas l'un et pas l'autre.", "pos": "conjonction", "examples": ["Je ne bois ni thé ni café.", "Il n'a ni frère ni sœur."]},
  {"word": "Un loyer", "definition": "Argent payé chaque mois pour un logement.", "pos": "nom", "gender": "m", "examples": ["Je paie [un loyer] de six cents euros."]},
  {"word": "Une clé", "definition": "Petit objet qui ouvre une porte.", "pos": "nom", "gender": "f", "examples": ["J'ai perdu [une clé] dans le métro."]}]}
# Impose une forme d'exercice à la fiche voulue (boîte 1 : la première phrase de la fiche), puis redessine l'écran.
FORCE = """async ([word, force, box]) => {
  const m = await import('./js/session.js'), S = window.__pachynapse.state, d = S.session.deck, card = d.cards.find(c => c.word === word);
  const a = m.buildActivity(d, card, box, () => 0.3, { force });
  const st = window.__pachynapse.step; st.card = card; st.activity = a; st.intro = false; st.item = { id: card.id, kind: 'quiz', force: a.type };
  S.local = null; S.feedback = null; S.gate = false; window.scrollTo(0, 0); window.__pachynapse.rerender();
  return { type: a.type, answer: a.answer || '', parts: (a.parts || []).map(p => p.answer), sentence: a.cloze ? a.cloze.text : '', fields: m.SPLIT_FIELDS }; }"""
# Place de chaque élément utile dans la fenêtre : haut, bas, et s'il est entièrement visible.
BOXES = """() => {
  const vh = innerHeight, one = (name, el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { name, top: Math.round(r.top), bottom: Math.round(r.bottom), height: Math.round(r.height), width: Math.round(r.width), seen: r.top >= -1 && r.bottom <= vh + 1 }; };
  const q = s => document.querySelector(s), out = [one('consigne', q('.card.study .question')), one('phrase', q('.card.study .sentence') || q('.card.study .def')), one('aide', q('.typed .helpline')), one('message', q('.typed .again'))];
  document.querySelectorAll('form.typed input').forEach((el, i) => out.push(one('champ ' + (i + 1), el)));
  out.push(one('touches', q('.typed .keys'))); out.push(one('valider', q('form.typed button.primary')));
  const list = out.filter(Boolean), top = Math.min(...list.map(b => b.top)), bottom = Math.max(...list.map(b => b.bottom));
  return { vh, bloc: bottom - top, boxes: list, hidden: list.filter(b => !b.seen).map(b => b.name), wide: document.documentElement.scrollWidth > innerWidth + 1 }; }"""
MSG_LETTER = "Presque : une lettre à corriger. Essaie encore."
MSG_SHAPE = "C'est le bon mot. Quelle forme va dans cette phrase ?"
MSG_ACCENT = "Presque : attention à l'accent. Essaie encore."
measures = {}

with sync_playwright() as p:
    b = p.chromium.launch(); all_errs = []
    def ctx(width, height, fields):
        c = b.new_context(viewport={'width': width, 'height': height}, device_scale_factor=2, locale='fr-FR', reduced_motion='reduce', has_touch=True); c.add_init_script(__import__('_outils').AUTO_WORD)
        if fields == 1:      # variante B : le même fichier, servi avec le réglage à 1
            def one_field(route):
                r = route.fetch(); body = r.text(); assert 'export const SPLIT_FIELDS = 2;' in body, 'le réglage a changé de forme'
                route.fulfill(response=r, body=body.replace('export const SPLIT_FIELDS = 2;', 'export const SPLIT_FIELDS = 1;'))
            c.route('**/js/session.js', one_field)
        page = c.new_page()
        page.on('console', lambda m: all_errs.append(m.text) if m.type == 'error' else None); page.on('pageerror', lambda e: all_errs.append(str(e)))
        return c, page
    def give(page, pack, file):
        path = os.path.join(TMP, file); open(path, 'w', encoding='utf-8').write(json.dumps(pack))
        page.set_input_files('[data-file=packet]', path); until(page, f"!!{S}.decks.find(d => d.name === {json.dumps(pack['name'])})")
    def start(page, pack, file):
        page.goto(url); page.wait_for_selector('.deck'); give(page, pack, file)
        page.locator('.deck', has_text=pack['name']).locator('button.primary').first.click(); until(page, f"!!{S}.session && !!window.__pachynapse.step")

    def run(V, fields, width, height):
        tag = f'{V}-{width}'; c, page = ctx(width, height, fields); start(page, PACK, 'verbes.json')
        shot = lambda name, **kw: page.screenshot(path=f'{out}/{V}-{name}-{width}x{page.viewport_size["height"]}.png', **kw)
        inputs = lambda: page.locator('form.typed input')
        def write(first, second, enter=True):      # écrit les deux morceaux comme un étudiant : un champ après l'autre, ou à la suite
            if fields == 2:
                assert page.evaluate("document.activeElement?.name") == 'answer', 'le premier champ a le focus'
                page.keyboard.type(first); page.keyboard.press('Enter')
                assert page.evaluate("document.activeElement?.name") == 'answer2', '« Entrée » dans le premier champ passe au second'
                assert page.evaluate(f"!{S}.feedback && !({S}.local && {S}.local.again && false)"), 'rien n’est validé par cette touche'
                page.keyboard.type(second)
            else:
                assert page.evaluate("document.activeElement?.name") == 'answer'
                page.keyboard.type((first + ' ' + second).strip())
            if enter: page.keyboard.press('Enter')
        def force(word, kind, box=1):
            got = page.evaluate(FORCE, [word, kind, box]); assert got['fields'] == fields, got; page.wait_for_selector('form.typed'); page.wait_for_timeout(120); return got

        # ---- a. Le verbe séparé dans sa phrase : deux trous.
        got = force('To turn something on', 'cloze-type'); assert got['type'] == 'cloze-type' and got['parts'] == ['turn', 'on'] and got['sentence'] == 'Can you turn the light on?', got
        assert flat(page.inner_text('.card.study .question')) == 'Écris ce qui manque.'
        assert page.locator('.card.study .sentence .gap').count() == 2, 'les deux trous sont dans la phrase'
        assert flat(page.inner_text('.card.study .sentence')).replace(' ', '') == 'Canyouthelight?', page.inner_text('.card.study .sentence')
        assert inputs().count() == fields and page.locator('form.typed button.primary').count() == 1, 'un champ par trou (A) ou un seul (B), un seul « Valider »'
        labels = [flat(x) for x in page.locator('form.typed label').all_inner_texts()]
        assert labels == (['Premier mot', 'Second mot'] if fields == 2 else ['Ta réponse']), labels      # chaque champ a son libellé
        for i in range(fields): assert page.evaluate(f"document.querySelectorAll('form.typed input')[{i}].labels.length") == 1
        sizes = page.evaluate(BOXES); assert not sizes['wide'], 'rien ne dépasse en largeur'
        for bx in sizes['boxes']:
            if bx['name'].startswith('champ') or bx['name'] == 'valider': assert bx['height'] >= 44, ('cible tactile', bx)
        if fields == 2:      # ordre de tabulation : premier champ, second champ, « Valider »
            page.keyboard.press('Tab'); assert page.evaluate("document.activeElement?.name") == 'answer2'
            page.keyboard.press('Tab'); assert page.evaluate("document.activeElement?.matches('form.typed button.primary')")
            page.keyboard.press('Shift+Tab'); page.keyboard.press('Shift+Tab'); assert page.evaluate("document.activeElement?.name") == 'answer'
        measures[f'{tag}-a'] = sizes; shot('a-premier-essai')
        # Clavier ouvert : la fenêtre perd 250 pixels, et le navigateur amène le champ actif dans la fenêtre.
        page.set_viewport_size({'width': width, 'height': height - 250}); force('To turn something on', 'cloze-type')
        page.evaluate("document.activeElement.scrollIntoView({ block: 'nearest' })"); page.wait_for_timeout(120)
        measures[f'{tag}-a-clavier'] = page.evaluate(BOXES); shot('a-clavier-ouvert')
        if fields == 2:      # le second champ actif : ce que l'étudiant voit en écrivant le second morceau
            page.keyboard.type('turn'); page.keyboard.press('Enter'); page.evaluate("document.activeElement.scrollIntoView({ block: 'nearest' })"); page.wait_for_timeout(120)
            measures[f'{tag}-a-clavier-second-champ'] = page.evaluate(BOXES); shot('a-clavier-ouvert-second-champ')
        page.set_viewport_size({'width': width, 'height': height})

        # ---- b. Une lettre d'écart : second essai, puis réussite comptée aidée.
        force('To turn something on', 'cloze-type'); write('turm', 'on'); page.wait_for_selector('.card.study.second .again')
        assert flat(page.inner_text('.card.study .again')) == MSG_LETTER
        again, field = page.locator('.typed .again').bounding_box(), inputs().first.bounding_box(); assert again['y'] + again['height'] <= field['y'] + 1, 'le message est au-dessus du champ'
        assert [x.input_value() for x in inputs().all()] == (['turm', 'on'] if fields == 2 else ['turm on']), 'ce qui a été écrit reste dans les champs'
        if fields == 2:      # le champ à corriger est désigné (teinte du message, aria-invalid) et reçoit le curseur ; aucun signe entre les deux champs
            assert page.locator('form.typed .pair .dots').count() == 0 and flat(page.inner_text('form.typed .pair')) == 'Premier mot Second mot'
            assert page.evaluate("[...document.querySelectorAll('form.typed input.fix')].map(x => [x.name, x.getAttribute('aria-invalid'), x.getAttribute('aria-describedby'), x.closest('label').className, getComputedStyle(x).borderTopWidth, getComputedStyle(x.closest('label')).fontWeight])") == [['answer', 'true', 'againline helpline', 'fixlab', '3px', '700']], 'désigné autrement que par la couleur, et relié au message'
            assert page.locator('#againline').count() == 1 and page.evaluate("[...document.querySelectorAll('form.typed .pair input')].every(x => x.getAttribute('aria-required') === 'true')")
            page.wait_for_timeout(150); assert page.evaluate("document.activeElement?.name") == 'answer', 'le curseur est dans le champ à corriger'
        assert page.locator('.card.study .sentence .gap').count() == 2 and page.locator('.card.study mark').count() == 0, 'rien n’est montré avant la fin'
        page.wait_for_timeout(250); measures[f'{tag}-b'] = page.evaluate(BOXES); shot('b-second-essai')
        inputs().first.fill('turn' if fields == 2 else 'turn on'); page.click('form.typed button.primary'); until(page, f"!!{S}.feedback")
        assert page.evaluate(f"[{S}.feedback.ok, {S}.feedback.assisted]") == [True, True], 'réussite au second essai : comptée aidée'
        # Au second essai, le même écart est une erreur.
        force('To turn something on', 'cloze-type'); write('turm', 'on'); page.wait_for_selector('.card.study.second .again'); page.click('form.typed button.primary'); until(page, f"!!{S}.feedback")
        assert page.evaluate(f"{S}.feedback.ok") is False

        # ---- c. Les deux morceaux inversés : erreur ; la phrase complète, les deux morceaux surlignés.
        force('To turn something on', 'cloze-type'); write('on', 'turn'); until(page, f"!!{S}.feedback")
        assert page.evaluate(f"{S}.feedback.ok") is False and page.locator('.card.study.second').count() == 0, 'inversés : une erreur, pas de second essai'
        assert [flat(x) for x in page.locator('.card.study .sentence mark').all_inner_texts()] == ['turn', 'on']
        assert flat(page.inner_text('.card.study .sentence')) == 'Can you turn the light on?'
        assert all(x.is_disabled() for x in inputs().all()) and [x.input_value() for x in inputs().all()] == (['on', 'turn'] if fields == 2 else ['on turn'])
        assert [flat(x) for x in page.locator('.feedback .example b.target').all_inner_texts()][:2] == ['turn', 'on'], 'la fiche du retour met les deux morceaux en gras'
        page.wait_for_timeout(400); page.evaluate("window.scrollTo(0, 0)"); shot('c-retour-apres-erreur-page-entiere', full_page=True)
        # Un seul morceau juste, l'autre vide ou faux : erreur ordinaire.
        # Avec deux champs, un champ laissé vide n'est JAMAIS une erreur : rien n'est jugé, le curseur va dans le champ vide.
        for first, second in (('turn', ''), ('turn', 'in'), ('', 'on')):
            force('To turn something on', 'cloze-type')
            if fields == 2: inputs().nth(0).fill(first); inputs().nth(1).fill(second)
            else: inputs().first.fill((first + ' ' + second).strip())
            page.click('form.typed button.primary')
            if fields == 2 and not (first and second):
                page.wait_for_timeout(150); assert page.evaluate(f"!{S}.feedback && !{S}.local"), ('champ vide : rien n’est jugé', first, second)
                assert page.evaluate("document.activeElement?.name") == ('answer2' if first else 'answer'), ('le curseur va dans le champ vide', first, second)
                assert [x.input_value() for x in inputs().all()] == [first, second], 'ce qui est écrit reste'
                # aucun mot visible ; la zone lue par les lecteurs d'écran dit quel champ est vide
                assert flat(page.evaluate("document.querySelector('#pairstatus').textContent")) == ('Il manque : Second mot.' if first else 'Il manque : Premier mot.')
                assert page.evaluate("(e => { const r = e.getBoundingClientRect(); return r.width <= 1 && r.height <= 1 && e.getAttribute('role') === 'status'; })(document.querySelector('#pairstatus'))")
                continue
            until(page, f"!!{S}.feedback"); assert page.evaluate(f"{S}.feedback.ok") is False, (first, second)
        # Rien d'écrit : rien ne se passe.
        force('To turn something on', 'cloze-type'); page.click('form.typed button.primary'); page.wait_for_timeout(150); assert page.evaluate(f"!{S}.feedback && !{S}.local")
        # Le pronom entre les deux morceaux (seconde phrase de la fiche, boîte 3, deuxième révision).
        ok = False
        for turn in range(4):
            sen = page.evaluate("""async ([turn]) => { const m = await import('./js/session.js'), S = window.__pachynapse.state, d = S.session.deck, c = d.cards[0];
              const a = m.buildActivity(d, c, 3, () => 0.3, { force: 'cloze-type', vary: true, turn }); return [a.cloze.text, (a.parts || []).map(p => p.answer)]; }""", [turn])
            ok = ok or sen == ['Turn it on, please.', ['Turn', 'on']]
        assert ok, 'la phrase au pronom a deux trous elle aussi'

        # ---- Forme conjuguée : l'infinitif est accepté, une autre forme donne un second essai.
        got = force('To turn something off', 'cloze-type'); assert got['parts'] == ['turned', 'off'] and got['sentence'] == 'She turned the radio off.', got
        write('turn', 'off'); until(page, f"!!{S}.feedback"); assert page.evaluate(f"[{S}.feedback.ok, {S}.feedback.note]") == [True, 'form']
        assert 'turned … off' in flat(page.inner_text('.feedback')), page.inner_text('.feedback')
        force('To turn something off', 'cloze-type'); write('turns', 'off'); page.wait_for_selector('.card.study.second .again'); assert flat(page.inner_text('.card.study .again')) == MSG_SHAPE
        if width == 375: shot('f-autre-forme-second-essai')
        inputs().first.fill('turned' if fields == 2 else 'turned off'); page.click('form.typed button.primary'); until(page, f"!!{S}.feedback"); assert page.evaluate(f"[{S}.feedback.ok, {S}.feedback.assisted]") == [True, True]
        force('To turn something off', 'cloze-type'); write('turned', 'off'); until(page, f"!!{S}.feedback"); assert page.evaluate(f"[{S}.feedback.ok, !!{S}.feedback.assisted]") == [True, False], 'forme exacte, premier essai'

        # ---- Le verbe non séparé garde son trou unique et son champ unique, dans les deux variantes.
        got = force('To switch something on', 'cloze-type'); assert got['parts'] == [] and got['answer'] == 'switched on', got
        assert inputs().count() == 1 and page.locator('.card.study .sentence .gap').count() == 1 and flat(page.inner_text('form.typed label')) == 'Ta réponse'
        assert not page.get_attribute('form.typed input', 'placeholder')
        page.keyboard.type('switched on'); page.keyboard.press('Enter'); until(page, f"!!{S}.feedback"); assert page.evaluate(f"{S}.feedback.ok") is True
        got = force('A boat', 'cloze-type'); assert got['parts'] == [] and inputs().count() == 1, 'une fiche ordinaire ne change pas'

        # ---- d. « Either … or » en phrase à deux trous.
        got = force('Either … or', 'cloze-type'); assert got['type'] == 'cloze-type' and got['parts'] == ['Either', 'or'], got
        assert page.locator('.card.study .sentence .gap').count() == 2 and inputs().count() == fields
        assert flat(page.inner_text('.card.study .sentence')).replace(' ', '') == 'youcomewithusyoustayhere.'
        measures[f'{tag}-d'] = page.evaluate(BOXES); shot('d-either-or-phrase')
        write('either', 'or'); until(page, f"!!{S}.feedback"); assert page.evaluate(f"{S}.feedback.ok") is True
        force('Either … or', 'cloze-type'); write('or', 'either'); until(page, f"!!{S}.feedback"); assert page.evaluate(f"{S}.feedback.ok") is False
        assert [flat(x) for x in page.locator('.card.study .sentence mark').all_inner_texts()] == ['Either', 'or']

        # ---- e. « Either … or » écrit à partir du sens.
        got = force('Either … or', 'type', 5); assert got['type'] == 'type' and got['parts'] == ['either', 'or'], got
        assert flat(page.inner_text('.card.study .question')) == 'Écris le mot.' and 'One of two things' in page.inner_text('.card.study')
        assert inputs().count() == fields and 'Either' not in page.inner_text('.card.study') and 'either' not in page.inner_text('.card.study')
        measures[f'{tag}-e'] = page.evaluate(BOXES); shot('e-either-or-sens')
        if fields == 2: write('either', 'or')
        else: page.keyboard.type('either … or'); page.keyboard.press('Enter')      # avec les points de suspension, comme sur la fiche
        until(page, f"!!{S}.feedback"); assert page.evaluate(f"{S}.feedback.ok") is True
        if fields == 1:
            for typed, good in (('either ... or', True), ('either or', True), ('Either  or.', True), ('or either', False), ('either', False), ('eithor or', None)):
                force('Either … or', 'type', 5); page.keyboard.type(typed); page.keyboard.press('Enter')
                if good is None: page.wait_for_selector('.card.study.second .again'); assert flat(page.inner_text('.card.study .again')) == MSG_LETTER
                else: until(page, f"!!{S}.feedback"); assert page.evaluate(f"{S}.feedback.ok") is good, typed
        # La fiche garde ses questions à choix et sa phrase à ordonner.
        kinds = page.evaluate("""async () => { const m = await import('./js/session.js'), S = window.__pachynapse.state, d = S.session.deck, c = d.cards.find(x => x.word === 'Either … or');
          return [1, 2, 3, 4, 5].map(box => m.buildActivity(d, c, box, () => 0.3, {}).type); }""")
        assert kinds[:2] == ['qcm', 'qcm-rev'] and kinds[2] == 'cloze-type' and kinds[3] == 'order' and kinds[4] == 'type', kinds
        c.close()

    def french(V, fields):      # touches d'accents : la lettre va dans le champ où l'on écrit ; un accent oublié donne un second essai
        c, page = ctx(375, 667, fields); start(page, PACK_FR, 'deux.json')
        got = page.evaluate(FORCE, ['Tantôt… tantôt', 'cloze-type', 1]); assert got['parts'] == ['Tantôt', 'tantôt'], got
        page.wait_for_selector('form.typed .keys'); key = page.locator('.keys .key[data-low="ô"]')
        if fields == 2:
            page.keyboard.type('Tant'); key.tap(); page.keyboard.type('t'); page.keyboard.press('Enter'); assert page.evaluate("document.activeElement?.name") == 'answer2'
            page.keyboard.type('tant'); key.tap(); page.keyboard.type('t')
            assert [x.input_value() for x in page.locator('form.typed input').all()] == ['Tantôt', 'tantôt'], 'chaque touche écrit dans le champ actif'
        else:
            page.keyboard.type('tant'); key.tap(); page.keyboard.type('t tant'); key.tap(); page.keyboard.type('t'); assert page.input_value('form.typed input') == 'tantôt tantôt'
        measures[f'{V}-375-fr'] = page.evaluate(BOXES); page.screenshot(path=f'{out}/{V}-g-tantot-touches-accents-375x667.png')
        page.keyboard.press('Enter'); until(page, f"!!{S}.feedback"); assert page.evaluate(f"{S}.feedback.ok") is True
        page.evaluate(FORCE, ['Tantôt… tantôt', 'cloze-type', 1]); page.wait_for_selector('form.typed')
        if fields == 2: page.locator('form.typed input').nth(0).fill('tantôt'); page.locator('form.typed input').nth(1).fill('tantot')
        else: page.fill('form.typed input', 'tantôt tantot')
        page.click('form.typed button.primary'); page.wait_for_selector('.card.study.second .again'); assert flat(page.inner_text('.card.study .again')) == MSG_ACCENT
        for word, parts, sentence in (('Ne… pas', ['ne', 'pas'], 'Je sais .'), ('Soit… soit', ['Soit', 'soit'], 'tu viens, tu restes.'), ('Ni… ni', ['ni', 'ni'], 'Je ne bois thé café.')):
            got = page.evaluate(FORCE, [word, 'cloze-type', 1]); assert got['parts'] == parts, got; page.wait_for_selector('form.typed')
            assert flat(page.inner_text('.card.study .sentence')) == sentence, page.inner_text('.card.study .sentence')
            if fields == 2: page.locator('form.typed input').nth(0).fill(parts[0]); page.locator('form.typed input').nth(1).fill(parts[1])
            else: page.fill('form.typed input', ' '.join(parts))
            page.click('form.typed button.primary'); until(page, f"!!{S}.feedback"); assert page.evaluate(f"{S}.feedback.ok") is True, word
            got = page.evaluate(FORCE, [word, 'type', 5]); assert got['type'] == 'type' and len(got['parts']) == 2, got
        c.close()

    for V, fields in (('A', 2), ('B', 1)):
        run(V, fields, 375, 667); run(V, fields, 320, 568); french(V, fields)
    b.close()

open(f'{out}/mesures.json', 'w', encoding='utf-8').write(json.dumps(measures, ensure_ascii=False, indent=1))
errs = [e for e in all_errs if 'favicon' not in e]
print('ERREURS CONSOLE:', errs or 'aucune'); assert not errs
print('parcours du lot « Verbe séparé » réussi (variantes A et B)')
