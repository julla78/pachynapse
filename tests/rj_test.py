# Parcours du lot « Réponses justes refusées » (5 décembre 2026) :
#   python3 tests/rj_test.py <url de index.html> <dossier de captures>
#   1. Une phrase toute faite se demande par sa situation (« Que dis-tu ? ») ; sans situation, « Écris la phrase. ».
#   2. Un trou de plusieurs mots dit « Écris ce qui manque. » ; un nom avec son article garde « Écris le mot qui manque. ».
#   3. Le bon verbe à une autre forme : second essai, message sans terme de grammaire ; la réussite suivante est comptée aidée.
#   4. Fiche de découverte sur un petit téléphone (375 × 667) : le bouton « C'est noté » est dans l'écran.
#   5. Espace enseignant : la case « Le complément se place aussi après la particule » (verbe à particule anglais seulement),
#      la case « Cette image montre les mots de l'expression », les deux conseils du contrôle du paquet.
import sys, re, os, json, base64, tempfile, shutil, atexit
from playwright.sync_api import sync_playwright

url, out = sys.argv[1], sys.argv[2]
teacher = url.replace('index.html', 'enseignant.html') + '#accueil'
S = 'window.__pachynapse.state'
TMP = tempfile.mkdtemp(); atexit.register(shutil.rmtree, TMP, True)
def until(page, expr, ms=8000):      # attente par relectures : la politique de sécurité du site interdit l'évaluation de texte dans la page
    for _ in range(ms // 100):
        if page.evaluate(expr): return
        page.wait_for_timeout(100)
    raise AssertionError('attente dépassée : ' + expr)
flat = lambda x: re.sub(r'\s+', ' ', re.sub(r'[  ]', ' ', (x or '').replace('’', "'"))).strip()
svg = lambda body: 'data:image/svg+xml;base64,' + base64.b64encode(('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">' + body + '</svg>').encode()).decode()
APPLE = lambda x, y, r, c='#e2574c': f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}"/><path d="M{x} {y - r + 2}q2 -9 9 -11" stroke="#7a5a3a" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="{x + 9}" cy="{y - r - 6}" rx="7" ry="4" fill="#7fb069" transform="rotate(-25 {x + 9} {y - r - 6})"/>'
# « Tomber dans les pommes », au pied de la lettre : deux petites bottes qui dépassent d'un tas de pommes. Formes rondes, à-plats doux.
POMMES = svg('<rect width="240" height="240" rx="28" fill="#f4ecdc"/><ellipse cx="120" cy="206" rx="96" ry="14" fill="#e3d6bd"/>'
             '<path d="M96 120q-4 -34 6 -48q10 -6 18 2q4 20 0 46z" fill="#b9a6cf"/><path d="M134 122q-2 -36 10 -50q10 -5 17 4q2 22 -3 46z" fill="#b9a6cf"/>'
             '<ellipse cx="108" cy="72" rx="15" ry="9" fill="#8f7ab0"/><ellipse cx="150" cy="72" rx="15" ry="9" fill="#8f7ab0"/>'
             + APPLE(70, 176, 26) + APPLE(120, 168, 30, '#d94f45') + APPLE(170, 176, 26) + APPLE(96, 140, 24, '#ef6f5e') + APPLE(146, 140, 24, '#e2574c') + APPLE(44, 196, 16, '#ef6f5e') + APPLE(198, 196, 16, '#d94f45'))
BATEAU = svg('<rect width="240" height="240" rx="28" fill="#e6f0f4"/><path d="M52 150h136l-22 34h-92z" fill="#b08968"/><path d="M118 60v86" stroke="#7a5a3a" stroke-width="6" stroke-linecap="round"/><path d="M124 66l48 70h-48z" fill="#f6f1e7"/><path d="M112 78l-36 58h36z" fill="#e9c46a"/><path d="M30 196q20 -12 40 0t40 0t40 0t40 0t40 0" stroke="#8fb8c9" stroke-width="6" fill="none" stroke-linecap="round"/>')
PACK = {"pachynapse": 1, "name": "Politesse (B1)", "lang": "fr", "level": "B1", "cards": [
  {"word": "À tes souhaits !", "definition": "Ce qu'on dit à quelqu'un qui éternue.", "pos": "formule", "situation": "Ton ami éternue.", "examples": ["« Atchoum ! — [À tes souhaits] ! »"]},
  {"word": "Bonne continuation !", "definition": "Souhait adressé à quelqu'un qui poursuit ce qu'il fait.", "pos": "formule", "examples": ["Au revoir, et [bonne continuation] !"]},
  {"word": "Responsable de quelque chose", "definition": "Qui doit répondre de quelque chose.", "pos": "mot + préposition", "examples": ["Qui est [responsable de] ce projet ?"]},
  {"word": "Embaucher", "definition": "Donner un travail à quelqu'un.", "pos": "verbe", "examples": ["Ils [embauchent] en juin.", "L'entreprise a [embauché] dix personnes."]},
  {"word": "Tomber dans les pommes", "definition": "Perdre connaissance un court moment.", "pos": "expression", "examples": ["Il fait trop chaud : elle va [tomber dans les pommes]."], "image": POMMES, "literal": True},
  {"word": "Un bateau", "definition": "Véhicule qui avance sur l'eau.", "pos": "nom", "gender": "m", "examples": ["Je vois [un bateau] sur la Seine."], "image": BATEAU},
  {"word": "Un loyer", "definition": "Argent payé chaque mois pour un logement.", "pos": "nom", "gender": "m", "examples": ["Je paie [un loyer] de six cents euros."]}]}
VERBS = {"pachynapse": 1, "name": "Phrasal verbs (B1)", "lang": "en", "level": "B1", "cards": [
  {"word": "To turn something on", "definition": "To start a machine or a light.", "pos": "verbe prépositionnel", "examples": ["She [turned on] the radio.", "Can you [turn] the light on?"]},
  {"word": "To look after someone", "definition": "To take care of someone.", "pos": "verbe prépositionnel", "examples": ["I [look after] my little brother."]},
  {"word": "A deadline", "definition": "The latest time to finish something.", "pos": "nom", "examples": ["The [deadline] is Friday."]}]}
FORCE = """async ([word, force, box, extra]) => {
  const m = await import('./js/session.js'), S = window.__pachynapse.state, d = S.session.deck, card = d.cards.find(c => c.word === word);
  const a = m.buildActivity(d, card, box, () => 0.3, { ...(force ? { force } : {}), ...(extra || {}) });
  const st = window.__pachynapse.step; st.card = card; st.activity = a; st.intro = false; st.item = { id: card.id, kind: 'quiz', force: a.type };
  S.local = null; S.feedback = null; S.gate = false; window.__pachynapse.rerender();
  return { type: a.type, answer: a.answer || '', situation: a.situation || '' }; }"""
INTRO = """([word]) => { const S = window.__pachynapse.state, card = S.session.deck.cards.find(c => c.word === word), st = window.__pachynapse.step;
  st.card = card; st.intro = true; st.activity = null; st.ex = 0; S.local = null; S.feedback = null; window.__pachynapse.rerender(); return true; }"""
Q = '.card.study .question'

with sync_playwright() as p:
    b = p.chromium.launch(); all_errs = []
    def student(width, height, tag):
        c = b.new_context(viewport={'width': width, 'height': height}, device_scale_factor=2, locale='fr-FR', reduced_motion='reduce'); page = c.new_page()
        page.on('console', lambda m: all_errs.append(m.text) if m.type == 'error' else None); page.on('pageerror', lambda e: all_errs.append(str(e)))
        path = os.path.join(TMP, 'politesse.json'); open(path, 'w', encoding='utf-8').write(json.dumps(PACK))
        page.goto(url); page.wait_for_selector('.deck'); page.set_input_files('[data-file=packet]', path); until(page, f"!!{S}.decks.find(d => d.name === 'Politesse (B1)')")
        page.locator('.deck', has_text='Politesse (B1)').locator('button.primary').first.click(); until(page, f"!!{S}.session && !!window.__pachynapse.step")

        # ---- 1. Phrase toute faite : la situation d'abord.
        got = page.evaluate(FORCE, ['À tes souhaits !', None, 3, None]); assert got['type'] == 'situation-type' and got['situation'] == 'Ton ami éternue.', got
        assert flat(page.inner_text(Q)) == 'Que dis-tu ?', page.inner_text(Q)
        assert flat(page.inner_text('.card.study .situation')) == 'Ton ami éternue.' and page.locator('#app form.typed').count() == 1 and page.locator('#app .options').count() == 0
        page.screenshot(path=f'{out}/rj-1-situation-{tag}.png')
        got = page.evaluate(FORCE, ['À tes souhaits !', 'type', 5, None]); assert got['type'] == 'type' and got['situation'], got
        assert flat(page.inner_text(Q)) == 'Que dis-tu ?' and flat(page.inner_text('.card.study .situation')) == 'Ton ami éternue.'
        assert page.locator('.card.study .def.big').count() == 0, 'la situation tient lieu de sens : pas de définition en double'
        page.fill('form.typed input', 'à tes souhaits'); page.click('form.typed button.primary'); until(page, f"!!{S}.feedback || !!{S}.local")
        assert page.evaluate(f"!!{S}.feedback || ({S}.local && !{S}.local.again)"), 'la réponse juste est acceptée, ponctuation à part'
        got = page.evaluate(FORCE, ['Bonne continuation !', 'type', 5, None]); assert got['type'] == 'type' and not got['situation'], got
        assert flat(page.inner_text(Q)) == 'Écris la phrase.' and page.locator('.card.study .def.big').count() == 1
        page.screenshot(path=f'{out}/rj-1b-sans-situation-{tag}.png')

        # ---- 2. Consigne d'un trou de plusieurs mots.
        got = page.evaluate(FORCE, ['Responsable de quelque chose', 'cloze-type', 3, None]); assert got['type'] == 'cloze-type' and got['answer'] == 'responsable de', got
        assert flat(page.inner_text(Q)) == 'Écris ce qui manque.'; page.screenshot(path=f'{out}/rj-2-ce-qui-manque-{tag}.png')
        got = page.evaluate(FORCE, ['Un loyer', 'cloze-type', 3, None]); assert got['type'] == 'cloze-type', got
        assert flat(page.inner_text(Q)) == 'Écris le mot qui manque.', 'un nom et son article gardent leur consigne'

        # ---- 3. Le bon verbe, une autre forme : second essai.
        got = page.evaluate(FORCE, ['Embaucher', 'cloze-type', 3, {'vary': True, 'turn': 0}]); assert got['type'] == 'cloze-type', got
        want = got['answer']; other = 'embauché' if want == 'embauchent' else 'embauchent'
        page.fill('form.typed input', other); page.click('form.typed button.primary'); page.wait_for_selector('.card.study .again')
        msg = flat(page.inner_text('.card.study .again')); assert msg == "C'est le bon mot. Quelle forme va dans cette phrase ?", msg
        assert not page.evaluate(f"!!{S}.feedback"), 'pas encore de correction : la forme reste à trouver'
        assert want not in flat(page.inner_text('.card.study')).replace(other, ''), 'la forme attendue n’est pas montrée avant le second essai'
        page.screenshot(path=f'{out}/rj-3-autre-forme-{tag}.png')
        page.fill('form.typed input', want); page.click('form.typed button.primary'); until(page, f"!!{S}.feedback")
        fb = page.evaluate(f"({{ ok: {S}.feedback.ok, ask: !!{S}.feedback.ask }})"); assert fb['ok'] and not fb['ask'], ('réussite au second essai, comptée aidée : pas de « Comment c’était ? »', fb)
        page.screenshot(path=f'{out}/rj-3b-second-essai-reussi-{tag}.png')
        # L'infinitif reste accepté, avec la forme de la phrase.
        page.evaluate(FORCE, ['Embaucher', 'cloze-type', 3, {'vary': True, 'turn': 0}]); page.fill('form.typed input', 'embaucher'); page.click('form.typed button.primary'); until(page, f"!!{S}.feedback || !!{S}.local")
        assert page.locator('.card.study .again').count() == 0, 'l’infinitif n’ouvre pas de second essai'
        # Un autre verbe reste une erreur.
        page.evaluate(FORCE, ['Embaucher', 'cloze-type', 3, {'vary': True, 'turn': 0}]); page.fill('form.typed input', 'licencient'); page.click('form.typed button.primary'); until(page, f"!!{S}.feedback")
        assert page.evaluate(f"{S}.feedback.ok") is False

        # ---- 4. Fiche de découverte : le bouton reste dans l'écran d'un petit téléphone.
        page.evaluate(INTRO, ['Un bateau']); page.wait_for_selector('.card.study.intro img.illus')
        box = page.locator('.card.study.intro [data-action=next]').bounding_box(); img = page.locator('.card.study.intro img.illus').bounding_box()
        vh = page.evaluate('innerHeight')      # la hauteur réelle de la fenêtre : un outil de contrôle peut en imposer une autre
        if vh < 700: assert img['height'] <= 141 and box['y'] + box['height'] <= vh, ('petit écran : dessin de 140 px, bouton visible', img, box, vh)
        else: assert img['height'] > 141, ('grand écran : le dessin garde sa taille', img)
        page.screenshot(path=f'{out}/rj-4-decouverte-{tag}.png')
        c.close()
    student(390, 844, '390'); student(375, 667, '375'); student(320, 568, '320')

    # ---- 5. Espace enseignant.
    c = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='fr-FR', reduced_motion='reduce'); page = c.new_page()
    page.on('console', lambda m: all_errs.append(m.text) if m.type == 'error' else None); page.on('pageerror', lambda e: all_errs.append(str(e)))
    F = 'form[data-submit=card]'
    def load(path, name, lang, level):
        page.goto('about:blank'); page.goto(teacher); page.wait_for_selector('.deck'); page.click('[data-action=teacher]'); page.wait_for_selector('form[data-submit=import]', state='attached'); page.evaluate("document.querySelectorAll('details.tfold').forEach(d => { d.open = true; })")
        page.evaluate("document.querySelectorAll('details.tfold, form[data-submit=import] details').forEach(d => { d.open = true; })")
        page.fill('form[data-submit=import] input[name=name]', name); page.set_input_files('input[name=files]', path)
        page.select_option('form[data-submit=import] select[name=lang]', lang); page.select_option('form[data-submit=import] select[name=level]', level)
        page.click('form[data-submit=import] button.primary'); until(page, f"{S}.decks.some(d => d.name === '{name}')")
    MORE = {**PACK, "cards": PACK["cards"] + [
        {"word": "Mieux vaut tard que jamais.", "definition": "Il vaut mieux faire une chose en retard que ne pas la faire.", "pos": "proverbe", "examples": ["Tu arrives enfin ! [Mieux vaut tard que jamais]."]},
        {"word": "Qui ne tente rien n'a rien.", "definition": "Il faut oser pour réussir.", "pos": "proverbe", "examples": ["Envoie ta candidature : [qui ne tente rien n'a rien]."]},
        {"word": "Avoir le cafard", "definition": "Être triste.", "pos": "expression", "examples": ["Le dimanche soir, il [a le cafard]."]},
        {"word": "Poser un lapin", "definition": "Ne pas venir à un rendez-vous.", "pos": "expression", "examples": ["Elle m'a [posé un lapin] hier."]}]}
    for fname, pack, lang in (('verbs.json', VERBS, 'en'), ('politesse.json', MORE, 'fr')):
        path = os.path.join(TMP, fname); open(path, 'w', encoding='utf-8').write(json.dumps(pack)); load(path, pack['name'], lang, 'B1')
    deck = lambda n: f"{S}.decks.find(d => d.name === '{n}')"
    page.goto('about:blank'); page.goto(teacher); page.wait_for_selector('.deck'); page.click('[data-action=teacher]'); page.wait_for_selector('.decklist')
    # Verbe à particule anglais : la case existe, se coche, se garde.
    did = page.evaluate(f"{deck('Phrasal verbs (B1)')}.id"); page.click(f'.decklist [data-action=edit][data-id="{did}"]'); page.wait_for_selector('.cardlist')
    page.locator('.cardrow[data-action=card]', has_text='turn').click(); page.wait_for_selector(F)
    assert page.is_visible(f'{F} [data-either]') and not page.is_checked(f'{F} [name=either]')
    assert flat(page.inner_text(f'{F} [data-either] .pick')) == 'Le complément se place aussi après la particule'
    page.check(f'{F} [name=either]'); page.locator(f'{F} [data-either]').scroll_into_view_if_needed(); page.screenshot(path=f'{out}/rj-5-case-particule.png')
    page.click(f'{F} button.primary'); page.wait_for_selector('.cardlist')
    assert page.evaluate(f"{deck('Phrasal verbs (B1)')}.cards.find(c => /turn/.test(c.word)).either") is True
    page.locator('.cardrow[data-action=card]', has_text='deadline').click(); page.wait_for_selector(F); assert not page.is_visible(f'{F} [data-either]'), 'un nom n’a pas la case'
    page.select_option(f'{F} [name=pos]', 'verbe prépositionnel'); assert page.is_visible(f'{F} [data-either]'); page.select_option(f'{F} [name=pos]', 'nom'); assert not page.is_visible(f'{F} [data-either]')
    # Paquet de français : jamais la case ; la case de l'image dit « les mots de l'expression ».
    page.goto('about:blank'); page.goto(teacher); page.wait_for_selector('.deck'); page.click('[data-action=teacher]'); page.wait_for_selector('.decklist')
    did = page.evaluate(f"{deck('Politesse (B1)')}.id"); page.click(f'.decklist [data-action=edit][data-id="{did}"]'); page.wait_for_selector('.cardlist')
    page.locator('.cardrow[data-action=card]', has_text='Embaucher').click(); page.wait_for_selector(F); assert not page.is_visible(f'{F} [data-either]')
    page.goto('about:blank'); page.goto(teacher); page.wait_for_selector('.deck'); page.click('[data-action=teacher]'); page.wait_for_selector('.decklist')
    page.click(f'.decklist [data-action=edit][data-id="{did}"]'); page.wait_for_selector('.cardlist')
    page.locator('.cardrow[data-action=card]', has_text='pommes').click(); page.wait_for_selector(f'{F} [data-literal]')
    assert flat(page.inner_text(f'{F} [data-literal] .pick')) == "Cette image montre les mots de l'expression"
    page.locator(f'{F} [data-literal]').scroll_into_view_if_needed(); page.screenshot(path=f'{out}/rj-5b-case-image.png')
    # Contrôle du paquet : les deux conseils, chacun avec son action.
    page.goto('about:blank'); page.goto(teacher); page.wait_for_selector('.deck'); page.click('[data-action=teacher]'); page.wait_for_selector('.decklist .audit')
    page.evaluate("document.querySelectorAll('details.audit').forEach(d => { d.open = true; })"); page.wait_for_timeout(150)
    tips = [flat(x) for x in page.locator('details.audit .aulist li').all_inner_texts()]
    line = [x for x in tips if x.startswith('Phrases toutes faites sans situation : 1.')]; many = [x for x in tips if 'plus d\'une fiche sur cinq' in x]
    assert len(line) == 1 and 'Bonne continuation' in line[0] and 'décris en une phrase quand on la dit' in line[0], tips
    assert len(many) == 1 and many[0].startswith('5 expressions ou proverbes') and 'Répartis-les' in many[0], tips
    box = page.locator('details.audit .aulist li', has_text='sur cinq').first; box.scroll_into_view_if_needed(); box.screenshot(path=f'{out}/rj-6-conseil-expressions.png')
    box = page.locator('details.audit .aulist li', has_text='toutes faites').first; box.scroll_into_view_if_needed(); box.screenshot(path=f'{out}/rj-6b-conseil-situation.png')
    c.close(); b.close()
assert not all_errs, all_errs
print('rj_test : tout est conforme')
