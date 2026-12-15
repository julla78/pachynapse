# Parcours du sous-lot C3 (« unités longues ») :
#   python3 tests/c3_test.py <url de index.html> <dossier de captures>
#   1. Un proverbe ou un dicton s'écrit toujours : aucune question à choix à l'écran, à aucune boîte.
#   2. Image du sens littéral (expression imagée, proverbe) : montrée à la découverte, sans légende (décision du 3 décembre 2026), cachée
#      dans toute question tant que l'étudiant n'a pas répondu, de retour dans la fiche du retour. Une image ordinaire, elle,
#      reste visible dans la question.
#   3. Aide graduée après un échec : les initiales au premier rattrapage, les premiers mots au second ; une réussite aidée
#      ne pose pas la question « Comment c'était ? ».
#      Lot « C3 bis » : le retour d'une réussite aidée dit « Oui, avec l'aide. » ; après une réussite avec les initiales, un
#      dernier essai sans aide est mis en fin de séance ; après une erreur, les mots manqués sont marqués dans la fiche.
#   4. Les règles du jeu le disent en une ligne ; l'éditeur dit à l'enseignant que l'image est cachée pendant l'écriture.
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
LONG = "Il ne faut pas vendre la peau de l'ours avant de l'avoir tué."
svg = lambda body: 'data:image/svg+xml;base64,' + base64.b64encode(('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">' + body + '</svg>').encode()).decode()
APPLE = lambda x, y, r, c='#e2574c': f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}"/><path d="M{x} {y - r + 2}q2 -9 9 -11" stroke="#7a5a3a" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="{x + 9}" cy="{y - r - 6}" rx="7" ry="4" fill="#7fb069" transform="rotate(-25 {x + 9} {y - r - 6})"/>'
# « Tomber dans les pommes », au pied de la lettre : deux petites bottes qui dépassent d'un tas de pommes. Formes rondes, à-plats doux.
POMMES = svg('<rect width="240" height="240" rx="28" fill="#f4ecdc"/><ellipse cx="120" cy="206" rx="96" ry="14" fill="#e3d6bd"/>'
             '<path d="M96 120q-4 -34 6 -48q10 -6 18 2q4 20 0 46z" fill="#b9a6cf"/><path d="M134 122q-2 -36 10 -50q10 -5 17 4q2 22 -3 46z" fill="#b9a6cf"/>'
             '<ellipse cx="108" cy="72" rx="15" ry="9" fill="#8f7ab0"/><ellipse cx="150" cy="72" rx="15" ry="9" fill="#8f7ab0"/>'
             + APPLE(70, 176, 26) + APPLE(120, 168, 30, '#d94f45') + APPLE(170, 176, 26) + APPLE(96, 140, 24, '#ef6f5e') + APPLE(146, 140, 24, '#e2574c') + APPLE(44, 196, 16, '#ef6f5e') + APPLE(198, 196, 16, '#d94f45'))
# Une image ordinaire (le sens du mot) : un petit bateau.
BATEAU = svg('<rect width="240" height="240" rx="28" fill="#e6f0f4"/><path d="M52 150h136l-22 34h-92z" fill="#b08968"/><path d="M118 60v86" stroke="#7a5a3a" stroke-width="6" stroke-linecap="round"/><path d="M124 66l48 70h-48z" fill="#f6f1e7"/><path d="M112 78l-36 58h36z" fill="#e9c46a"/><path d="M30 196q20 -12 40 0t40 0t40 0t40 0t40 0" stroke="#8fb8c9" stroke-width="6" fill="none" stroke-linecap="round"/>')
PACK = {"pachynapse": 1, "name": "Proverbes (B1)", "lang": "fr", "level": "B1", "cards": [
  {"word": "Tomber dans les pommes", "definition": "Perdre connaissance un court moment.", "pos": "expression", "examples": ["Il fait trop chaud : elle va [tomber dans les pommes].", "Il est [tombé dans les pommes] pendant le cours."], "image": POMMES, "literal": True},
  {"word": "Mieux vaut tard que jamais.", "definition": "Il vaut mieux faire une chose en retard que ne pas la faire.", "pos": "proverbe", "examples": ["Tu arrives enfin ! [Mieux vaut tard que jamais].", "Il a rendu son dossier hier : [mieux vaut tard que jamais]."]},
  {"word": "Qui ne tente rien n'a rien.", "definition": "Il faut oser pour réussir.", "pos": "proverbe", "examples": ["Envoie ta candidature : [qui ne tente rien n'a rien].", "Elle a demandé une bourse, car [qui ne tente rien n'a rien]."]},
  {"word": "Petit à petit, l'oiseau fait son nid.", "definition": "On avance par de petits efforts répétés.", "pos": "proverbe", "examples": ["Continue tes révisions : [petit à petit, l'oiseau fait son nid].", "Dix mots par jour : [petit à petit, l'oiseau fait son nid]."]},
  {"word": "L'habit ne fait pas le moine.", "definition": "On ne juge pas une personne sur son apparence.", "pos": "proverbe", "examples": ["Il a l'air sévère, mais [l'habit ne fait pas le moine].", "Ne te fie pas à sa veste : [l'habit ne fait pas le moine]."]},
  {"word": LONG, "definition": "On ne se réjouit pas d'un succès qui n'est pas encore obtenu.", "pos": "proverbe", "examples": ["Attends les résultats : [il ne faut pas vendre la peau de l'ours avant de l'avoir tué]."]},
  {"word": "Un bateau", "definition": "Véhicule qui avance sur l'eau.", "pos": "nom", "gender": "m", "examples": ["Je vois [un bateau] sur la Seine.", "Ce [bateau] part à midi."], "image": BATEAU},
  {"word": "Un loyer", "definition": "Argent payé chaque mois pour un logement.", "pos": "nom", "gender": "m", "examples": ["Je paie [un loyer] de six cents euros.", "Mon [loyer] augmente en janvier."]},
  {"word": "Une salle de bains", "definition": "Pièce où l'on se lave.", "pos": "nom", "gender": "f", "examples": ["L'appartement a [une salle de bains].", "Cette [salle de bains] est petite."]}]}
FORCE = """async ([word, force, box, extra]) => {
  const m = await import('./js/session.js'), S = window.__pachynapse.state, d = S.session.deck, card = d.cards.find(c => c.word === word);
  const a = m.buildActivity(d, card, box, Math.random, { force, ...(extra || {}) });
  const st = window.__pachynapse.step; st.card = card; st.activity = a; st.intro = false; st.item = { id: card.id, kind: 'quiz', force, ...(extra && (extra.initials || extra.opening) ? { retry: true, tries: extra.opening ? 2 : 1, gate: true, ...extra } : {}) };
  S.local = null; S.feedback = null; S.gate = false; window.__pachynapse.rerender();
  return { type: a.type, options: a.options || null, hint: a.hint || '', aided: a.aided === true }; }"""
INTRO = """([word]) => { const S = window.__pachynapse.state, card = S.session.deck.cards.find(c => c.word === word), st = window.__pachynapse.step;
  st.card = card; st.intro = true; st.activity = null; st.ex = 0; S.local = null; S.feedback = null; window.__pachynapse.rerender(); return true; }"""

with sync_playwright() as p:
    b = p.chromium.launch()
    def run(width, height, tag):
        c = b.new_context(viewport={'width': width, 'height': height}, device_scale_factor=2, locale='fr-FR', reduced_motion='reduce'); c.add_init_script(__import__('_outils').AUTO_WORD); page = c.new_page()
        errs = []; page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); page.on('pageerror', lambda e: errs.append(str(e)))
        path = os.path.join(TMP, 'proverbes.json'); open(path, 'w', encoding='utf-8').write(json.dumps(PACK))
        page.goto(url); page.wait_for_selector('.deck'); page.set_input_files('[data-file=packet]', path); until(page, f"!!{S}.decks.find(d => d.name === 'Proverbes (B1)')")
        cards = page.evaluate(f"{S}.decks.find(d => d.name === 'Proverbes (B1)').cards.map(c => [c.word, c.literal === true, /^data:image\\/(webp|png);base64/.test(c.image || '')])")
        assert cards[0] == ['Tomber dans les pommes', True, True] and cards[6] == ['Un bateau', False, True], cards      # la marque « sens littéral » et les images redessinées sont gardées
        page.locator('.deck', has_text='Proverbes (B1)').locator('button.primary').first.click(); until(page, f"!!{S}.session && !!window.__pachynapse.step")

        # ---- 1. Un proverbe s'écrit toujours.
        for word in ('Mieux vaut tard que jamais.', "Qui ne tente rien n'a rien.", "Petit à petit, l'oiseau fait son nid.", "L'habit ne fait pas le moine."):
            for force in ('qcm', 'qcm-rev', 'cloze-choice'):
                for box in (1, 2, 3):
                    got = page.evaluate(FORCE, [word, force, box, None])
                    assert got['options'] is None and page.locator('#app .options').count() == 0 and page.locator('#app form.typed').count() == 1, (word, force, box, got)
        got = page.evaluate(FORCE, ['Mieux vaut tard que jamais.', 'cloze-type', 3, None]); assert got['type'] == 'cloze-type' and not got['aided'], got
        assert flat(page.inner_text('.card.study .question')) == 'Écris ce qui manque.', page.inner_text('.card.study .question')
        page.screenshot(path=f'{out}/c3-1-proverbe-ecrit-{tag}.png')
        page.evaluate(FORCE, ['Mieux vaut tard que jamais.', 'type', 3, None]); assert flat(page.inner_text('.card.study .question')) == 'Écris le proverbe.'
        page.evaluate(FORCE, ['Tomber dans les pommes', 'type', 3, None]); assert flat(page.inner_text('.card.study .question')) == "Écris l'expression."
        page.evaluate(FORCE, ['Un loyer', 'type', 3, None]); assert flat(page.inner_text('.card.study .question')) == 'Écris le mot avec son article.'

        # ---- 2. Image du sens littéral.
        page.evaluate(INTRO, ['Tomber dans les pommes']); page.wait_for_selector('.card.study.intro img.illus')
        assert page.locator('.intro .literal').count() == 0, 'plus de légende sous l’image : le dessin montre les mots et le sens (décision du 3 décembre 2026)'
        assert 'Mot à mot' not in flat(page.inner_text('.card.study.intro'))
        page.screenshot(path=f'{out}/c3-2-decouverte-litterale-{tag}.png')
        page.evaluate(INTRO, ['Un bateau']); page.wait_for_selector('.card.study.intro img.illus'); assert page.locator('.intro .literal').count() == 0
        # Dans une question, quelle qu'en soit la forme : aucune image pour la fiche à image littérale.
        for force, box in (('type', 3), ('cloze-type', 3), ('order', 4), ('type', 5)):
            got = page.evaluate(FORCE, ['Tomber dans les pommes', force, box, None])
            assert page.locator('.card.study img').count() == 0, (force, box, got, 'image littérale visible dans une question')
        got = page.evaluate(FORCE, ['Tomber dans les pommes', 'type', 3, None]); assert got['type'] == 'type', got
        assert page.locator('.card.study .def').count() >= 1, 'le sens reste affiché'
        page.screenshot(path=f'{out}/c3-3-question-sans-image-{tag}.png')
        # Depuis le 16 décembre 2026, aucune image dans une question où il faut retrouver le mot (ni_test.py) : une image ordinaire non plus.
        page.evaluate(FORCE, ['Un bateau', 'type', 3, None]); assert page.locator('.card.study img.illus').count() == 0, 'pas d’image pendant la recherche du mot'
        # Après une réponse fausse, la fiche du retour remontre l'image littérale.
        page.evaluate(FORCE, ['Tomber dans les pommes', 'type', 3, None])
        page.fill('form.typed input[name=answer]', 'tomber dans les poires'); page.click('form.typed button.primary'); until(page, f"!!{S}.feedback")
        assert page.evaluate(f"{S}.feedback.ok") is False and page.locator('.card.feedback img.recapimg').count() == 1, 'l’image revient dans le retour'
        assert page.locator('.card.study:not(.feedback) img').count() == 0, 'elle ne revient pas dans le corps de la question (pas de saut d’écran)'
        assert [flat(m) for m in page.locator('.card.feedback .recap mark').all_inner_texts()] == ['pommes'], 'le mot manqué est marqué dans la fiche, et lui seul'
        page.locator('.card.feedback').scroll_into_view_if_needed(); page.screenshot(path=f'{out}/c3-4-retour-avec-image-{tag}.png')

        # ---- 3. Aide graduée : premier essai sans elle, puis les initiales, puis les premiers mots ; réussite comptée comme aidée.
        LATE = 'Mieux vaut tard que jamais.'
        retry = lambda: page.evaluate(f"(() => {{ const s = {S}.session, c = s.deck.cards.find(c => c.word === {LATE!r}); const i = s.queue.filter(i => i.id === c.id && i.retry).pop(); return i ? {{ tries: i.tries, initials: i.initials === true, opening: i.opening === true }} : null; }})()")
        def answer(text): page.fill('form.typed input[name=answer]', text); page.click('form.typed button.primary'); until(page, f"!!{S}.feedback")
        got = page.evaluate(FORCE, [LATE, 'type', 3, None]); assert got['type'] == 'type' and not got['aided'] and got['hint'] == '', got      # B1 : aucun indice au premier essai
        answer('Mieux vaut tôt que jamais'); assert page.evaluate(f"{S}.feedback.ok") is False
        assert retry() == {'tries': 1, 'initials': True, 'opening': False}, retry()
        got = page.evaluate(FORCE, [LATE, 'type', 3, {'gate': True, 'initials': True}])
        assert got['type'] == 'type' and got['hint'] == 'M… v… t… q… j…' and got['aided'], got
        assert page.get_attribute('form.typed input[name=answer]', 'aria-describedby') == 'helpline' and flat(page.locator('#helpline .vh').text_content()) == 'Initiales de 5 mots.'
        assert flat(page.inner_text('.helpline .letters')) == 'M… v… t… q… j…'; page.screenshot(path=f'{out}/c3-5-rattrapage-initiales-{tag}.png')
        answer('Mieux vaut tard que rien'); assert page.evaluate(f"{S}.feedback.ok") is False
        assert retry() == {'tries': 2, 'initials': False, 'opening': True}, retry()
        got = page.evaluate(FORCE, [LATE, 'type', 3, {'gate': True, 'opening': True}])
        assert got['hint'] == 'Mieux vaut t… q… j…' and got['aided'], got
        assert flat(page.locator('#helpline .vh').text_content()) == 'Premiers mots, puis initiales : 5 mots.'
        assert flat(page.inner_text('.helpline .letters')) == 'Mieux vaut t… q… j…'; page.screenshot(path=f'{out}/c3-6-rattrapage-premiers-mots-{tag}.png')
        answer('Mieux vaut tard que jamais.')
        fb = page.evaluate(f"({{ ok: {S}.feedback.ok, ask: !!{S}.feedback.ask, assisted: !!{S}.feedback.assisted }})")
        assert fb == {'ok': True, 'ask': False, 'assisted': True}, fb      # pas de « Comment c'était ? » : la réussite est aidée
        assert flat(page.inner_text('.card.feedback h3')) == "Oui, avec l'aide.", page.inner_text('.card.feedback h3')
        page.locator('.card.feedback').scroll_into_view_if_needed(); page.screenshot(path=f'{out}/c3-10-reussite-aidee-{tag}.png')
        assert retry() == {'tries': 2, 'initials': False, 'opening': True}, 'réussie avec les premiers mots : aucun dernier essai (trois questions au plus)'
        # Réussie avec les INITIALES : un dernier essai sans aide est mis en fin de séance.
        W = "Qui ne tente rien n'a rien."
        page.evaluate(FORCE, [W, 'type', 3, None]); answer('Qui ne dit rien'); assert page.evaluate(f"{S}.feedback.ok") is False
        assert [flat(m) for m in page.locator('.card.feedback .recap mark').all_inner_texts()] == ['tente', "n'a", 'rien.'], page.locator('.card.feedback .recap').inner_html()
        page.locator('.card.feedback').scroll_into_view_if_needed(); page.screenshot(path=f'{out}/c3-11-mots-manques-{tag}.png')
        page.evaluate(FORCE, [W, 'type', 3, {'gate': True, 'initials': True}]); answer("Qui ne tente rien n'a rien")
        assert flat(page.inner_text('.card.feedback h3')) == "Oui, avec l'aide."
        last = page.evaluate(f"(() => {{ const s = {S}.session, c = s.deck.cards.find(c => c.word === {W!r}), q = s.queue, i = q[q.length - 1]; return i && i.id === c.id ? {{ final: i.final === true, tries: i.tries, aid: !!(i.initials || i.opening) }} : null; }})()")
        assert last == {'final': True, 'tries': 2, 'aid': False}, last
        # Ce dernier essai, raté : « On le reprend demain. », seulement quand la séance suit un plan (le mot est alors dû avant
        # la fin du lendemain) ; réussi : « Comment c'était ? » n'est pas posé, sa réponse ne changerait pas la note du jour.
        FINAL = f"(() => {{ const st = window.__pachynapse.step; st.item = {{ id: st.card.id, kind: 'quiz', retry: true, tries: 2, final: true, gate: true }}; return true; }})()"
        todo = lambda: [flat(x) for x in page.locator('.card.feedback .verdict .todo').all_inner_texts()]
        got = page.evaluate(FORCE, [W, 'type', 3, None]); assert not got['aided'] and got['hint'] == '', got
        page.evaluate(FINAL); answer('Qui ne dit rien'); assert page.evaluate(f"{S}.feedback.ok") is False
        assert todo() == ['Regarde bien cette fiche.'], todo()      # paquet sans plan : aucune promesse sur demain
        assert retry() == {'tries': 2, 'initials': False, 'opening': True}, 'un dernier essai raté n’ajoute aucune question'
        page.evaluate(FORCE, [W, 'type', 3, None]); page.evaluate(FINAL); page.evaluate(f"{S}.session.planned = true")
        answer('Qui ne dit rien'); assert todo() == ['Regarde bien cette fiche.', 'On le reprend demain.'], todo()
        page.locator('.card.feedback').scroll_into_view_if_needed(); page.screenshot(path=f'{out}/c3-12-dernier-essai-rate-{tag}.png')
        page.evaluate(f"{S}.session.planned = false")
        page.evaluate(FORCE, [W, 'type', 3, None]); page.evaluate(FINAL); answer("Qui ne tente rien n'a rien.")
        fb = page.evaluate(f"({{ ok: {S}.feedback.ok, ask: !!{S}.feedback.ask }})"); assert fb == {'ok': True, 'ask': False}, fb
        assert flat(page.inner_text('.card.feedback h3')) in ('Oui !', 'Bien vu !', "C'est ça !"), page.inner_text('.card.feedback h3')
        assert page.locator('.card.feedback .askline').count() == 0 and page.locator('.card.feedback [data-action=next]').count() == 1
        page.locator('.card.feedback').scroll_into_view_if_needed(); page.screenshot(path=f'{out}/c3-13-dernier-essai-reussi-{tag}.png')
        got = page.evaluate(FORCE, ['Tomber dans les pommes', 'type', 3, {'gate': True, 'opening': True}]); assert got['hint'] == 'tomber dans l… p…', got
        # Un nom ne reçoit jamais cette aide : l'échelle est décidée par la catégorie.
        assert page.evaluate("import('./js/session.js').then(m => [m.aidFor('nom', 1), m.aidFor('nom', 2), m.aidFor('proverbe', 1), m.aidFor('expression', 2)])") == [None, None, 'initials', 'opening']
        assert page.evaluate("document.documentElement.scrollWidth") <= width, 'pas de débordement horizontal'
        if tag == 'telephone':
            page.set_viewport_size({'width': 320, 'height': 700})
            got = page.evaluate(FORCE, [LONG, 'type', 3, {'gate': True, 'initials': True}]); assert got['hint'] == 'I… n… f… p… v… l… p… d… l… a… d… l… t…', got
            r = page.evaluate("(() => { const t = document.querySelector('#helpline .tag').getBoundingClientRect(), l = document.querySelector('#helpline .letters'), rs = [...l.getClientRects()]; const rows = {}; for (const r of rs) { const k = Math.round(r.top); rows[k] = Math.min(rows[k] ?? 1e9, Math.round(r.left)); } return { tag: t.right, lefts: Object.values(rows), sw: document.documentElement.scrollWidth }; })()")
            assert r['sw'] <= 320 and len(r['lefts']) >= 2 and all(x >= r['tag'] for x in r['lefts']) and len(set(r['lefts'])) == 1, r      # deux lignes, toutes deux à droite du mot « Aide »
            page.screenshot(path=f'{out}/c3-9-aide-longue-320.png'); page.set_viewport_size({'width': width, 'height': height})

        # ---- 4. Règles du jeu et éditeur.
        page.goto('about:blank'); page.goto(url); page.wait_for_selector('.deck'); page.click('[data-action=rules]'); page.wait_for_selector('details.rj')
        rules = flat(page.evaluate("document.querySelector('#app').textContent")); assert 'Pour une expression, une aide donne les initiales.' in rules, rules[-400:]      # texte du lot « Mode d'emploi »
        page.locator('details.rj', has_text='Tes réponses').locator('summary').click(); page.screenshot(path=f'{out}/c3-7-regles-{tag}.png')
        did = page.evaluate(f"{S}.decks.find(d => d.name === 'Proverbes (B1)').id")
        page.goto('about:blank'); page.goto(teacher); page.wait_for_selector('.deck'); page.click('[data-action=teacher]'); page.wait_for_selector('.decklist [data-action=edit]')
        page.locator(f'.decklist [data-action=edit][data-id="{did}"]').click(); page.wait_for_selector('.cardlist')
        cid = page.evaluate(f"{S}.decks.find(d => d.id === {did!r}).cards.find(c => c.word === 'Tomber dans les pommes').id")
        page.locator(f'.cardrow[data-action=card][data-id="{cid}"]').click(); page.wait_for_selector('form[data-submit=card] select[name=pos]')
        lit = page.locator('[data-literal]'); assert lit.is_visible() and page.locator('[data-literal] input').is_checked()
        assert "L'étudiant ne la voit pas pendant qu'il écrit." in flat(lit.inner_text()), lit.inner_text()
        assert 'L\'étudiant écrit toujours.' in flat(page.inner_text('form[data-submit=card]')), 'la ligne sous le champ « Catégorie » le dit pour une expression'
        lit.scroll_into_view_if_needed(); page.screenshot(path=f'{out}/c3-8-case-enseignant-{tag}.png')
        assert not errs, errs; c.close()
    run(390, 844, 'telephone')
    run(1280, 800, 'ordinateur')
    b.close()
print('ok')
