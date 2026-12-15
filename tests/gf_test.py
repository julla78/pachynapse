# Parcours du lot « Garde-fou du déjà su » (5 décembre 2026) :
#   python3 tests/gf_test.py <url de index.html> <dossier de captures>
#   1. Le mot de la fiche écrit sans sa préposition (« responsable » pour « Responsable de quelque chose ») : second essai,
#      message sans terme de grammaire, préposition non montrée ; la réussite suivante est comptée aidée.
#   2. Second essai d'une phrase à trous sur un petit écran : le bloc « Sens » se replie, la phrase reste dans l'écran.
#   3. Positionnement : la preuve écrite s'arrête d'elle-même après trois échecs de suite ; un mot prouvé n'est pas encore
#      dans le troupeau (« Prouvé ! », « Mots prouvés »).
#   4. Mode essai, un jour plus tard : le mot prouvé est redemandé à l'écrit, sans aide ; réussi, il rejoint le troupeau.
#   5. Espace enseignant : le conseil des gros paquets dans le contrôle du paquet, et le nombre de jours dans « Modifier ».
import sys, re, os, json, tempfile, shutil, atexit
from playwright.sync_api import sync_playwright
from _controle import controle, blocs, constats, retour, pastilles

url, out = sys.argv[1], sys.argv[2]
teacher = url.replace('index.html', 'enseignant.html') + '#accueil'
S = 'window.__pachynapse.state'
TMP = tempfile.mkdtemp(); atexit.register(shutil.rmtree, TMP, True)
def until(page, expr, ms=8000):      # attente par relectures : la politique de sécurité du site interdit l'évaluation de texte dans la page
    for _ in range(ms // 100):
        if page.evaluate(expr): return
        page.wait_for_timeout(100)
    raise AssertionError('attente dépassée : ' + expr)
flat = lambda x: re.sub(r'\s+', ' ', re.sub(r'[  ]', ' ', (x or '').replace('’', "'"))).strip()
NOUNS = [('Un loyer', 'Argent payé chaque mois pour un logement.', 'Je paie [un loyer] de six cents euros.'), ('Un bateau', "Véhicule qui avance sur l'eau.", 'Je vois [un bateau] sur la Seine.'),
         ('Une clé', 'Petit objet qui ouvre une porte.', "J'ai perdu [une clé] dans le métro."), ('Un voisin', "Personne qui habite à côté de chez soi.", "[Un voisin] m'a prêté son échelle."),
         ('Une facture', "Papier qui dit combien il faut payer.", "J'ai reçu [une facture] d'électricité."), ('Un colis', 'Paquet envoyé par la poste.', "Le facteur apporte [un colis] ce matin."),
         ('Une étagère', 'Planche fixée au mur pour poser des livres.', "Je range mes livres sur [une étagère]."), ('Un escalier', "Suite de marches pour monter ou descendre.", "Prends [un escalier] : l'ascenseur est en panne.")]
card = lambda w, d, e, **k: {"word": w, "definition": d, "pos": "nom", "gender": 'f' if w.startswith('Une') else 'm', "examples": [e, e.replace('.', ' aussi.')], **k}
PACK = {"pachynapse": 1, "name": "Prépositions (B1)", "lang": "fr", "level": "B1", "cards": [
  {"word": "Responsable de quelque chose", "definition": "Qui doit répondre de quelque chose.", "pos": "mot + préposition", "examples": ["Qui est [responsable de] ce projet ?", "Je suis [responsable de] la salle ce soir."]},
  {"word": "Se souvenir de quelque chose", "definition": "Garder quelque chose en mémoire.", "pos": "verbe prépositionnel", "examples": ["Je [me souviens de] mon premier jour ici.", "Tu [te souviens de] son nom ?"]},
  {"word": "Embaucher", "definition": "Donner un travail à quelqu'un.", "pos": "verbe", "examples": ["Ils [embauchent] en juin.", "L'entreprise a [embauché] dix personnes."]},
  *[card(*n) for n in NOUNS[:3]]]}
PLAN = {"pachynapse": 1, "name": "Le logement (B1)", "lang": "fr", "level": "B1", "days": 6, "cards": [card(*n) for n in NOUNS]}
BIG = {"pachynapse": 1, "name": "Grande liste (B1)", "lang": "fr", "level": "B1", "days": 6, "cards": [card(f'Un mot{i}', f'Sens numéro {i} de la liste.', f'Voici [un mot{i}] dans une phrase.') for i in range(100)]}
FREE = {**BIG, "name": "Grande liste libre (B1)", "days": None}
FORCE = """async ([word, force, box, extra]) => {
  const m = await import('./js/session.js'), S = window.__pachynapse.state, d = S.session.deck, card = d.cards.find(c => c.word === word);
  const a = m.buildActivity(d, card, box, () => 0.3, { ...(force ? { force } : {}), ...(extra || {}) });
  const st = window.__pachynapse.step; st.card = card; st.activity = a; st.intro = false; st.item = { id: card.id, kind: 'quiz', force: a.type };
  S.local = null; S.feedback = null; S.gate = false; window.__pachynapse.rerender();
  return { type: a.type, answer: a.answer || '' }; }"""
MSG = "C'est le bon mot. Il manque un petit mot."

with sync_playwright() as p:
    b = p.chromium.launch(); all_errs = []
    def ctx(width, height):
        c = b.new_context(viewport={'width': width, 'height': height}, device_scale_factor=2, locale='fr-FR', reduced_motion='reduce'); c.add_init_script(__import__('_outils').AUTO_WORD); page = c.new_page()
        page.on('console', lambda m: all_errs.append(m.text) if m.type == 'error' else None); page.on('pageerror', lambda e: all_errs.append(str(e)))
        return c, page
    def give(page, pack, file):
        path = os.path.join(TMP, file); open(path, 'w', encoding='utf-8').write(json.dumps({k: v for k, v in pack.items() if v is not None}))
        page.set_input_files('[data-file=packet]', path); until(page, f"!!{S}.decks.find(d => d.name === {json.dumps(pack['name'])})")

    def student(width, height, tag):
        c, page = ctx(width, height)
        page.goto(url); page.wait_for_selector('.deck'); give(page, PACK, 'prep.json')
        page.locator('.deck', has_text='Prépositions (B1)').locator('button.primary').first.click(); until(page, f"!!{S}.session && !!window.__pachynapse.step")

        # ---- 1. Le mot sans sa préposition, à partir du sens.
        got = page.evaluate(FORCE, ['Responsable de quelque chose', 'type', 5, None]); assert got['type'] == 'type', got
        page.fill('form.typed input', 'responsable'); page.click('form.typed button.primary'); page.wait_for_selector('.card.study .again')
        assert flat(page.inner_text('.card.study .again')) == MSG, page.inner_text('.card.study .again')
        assert not page.evaluate(f"!!{S}.feedback"), 'pas de correction : la préposition reste à trouver'
        assert 'responsable de' not in flat(page.inner_text('.card.study')).lower(), 'la préposition n’est pas montrée avant le second essai'
        again = page.locator('.card.study .again').bounding_box(); field = page.locator('form.typed input').bounding_box(); assert again['y'] + again['height'] <= field['y'] + 1, 'le message est au-dessus du champ'
        page.screenshot(path=f'{out}/gf-1-sans-preposition-{tag}.png')
        page.fill('form.typed input', 'responsable de'); page.click('form.typed button.primary'); until(page, f"!!{S}.feedback")
        fb = page.evaluate(f"({{ ok: {S}.feedback.ok, ask: !!{S}.feedback.ask, assisted: !!{S}.feedback.assisted }})"); assert fb['ok'] and not fb['ask'], ('réussite au second essai, comptée aidée : pas de « Comment c’était ? »', fb)
        # La même réponse deux fois : une erreur. Un autre mot : une erreur tout de suite.
        page.evaluate(FORCE, ['Se souvenir de quelque chose', 'type', 5, None]); page.fill('form.typed input', 'se souvenir'); page.click('form.typed button.primary'); page.wait_for_selector('.card.study .again')
        assert flat(page.inner_text('.card.study .again')) == MSG
        page.click('form.typed button.primary'); until(page, f"!!{S}.feedback"); assert page.evaluate(f"{S}.feedback.ok") is False
        page.evaluate(FORCE, ['Se souvenir de quelque chose', 'type', 5, None]); page.fill('form.typed input', 'oublier'); page.click('form.typed button.primary'); until(page, f"!!{S}.feedback")
        assert page.evaluate(f"{S}.feedback.ok") is False and page.locator('.card.study .again').count() == 0
        # Avec le mot d'attente ou sans lui, la fiche complète reste juste du premier coup.
        page.evaluate(FORCE, ['Se souvenir de quelque chose', 'type', 5, None]); page.fill('form.typed input', 'se souvenir de quelque chose'); page.click('form.typed button.primary'); until(page, f"!!{S}.feedback || !!{S}.local")
        assert page.locator('.card.study .again').count() == 0

        # ---- 2. Phrase à trous : même second essai ; sur un petit écran, le bloc « Sens » se replie.
        got = page.evaluate(FORCE, ['Responsable de quelque chose', 'cloze-type', 3, None]); assert got['type'] == 'cloze-type' and got['answer'].endswith(' de'), got
        assert page.locator('.card.study .hint').is_visible(), 'premier essai : le sens est affiché'
        page.screenshot(path=f'{out}/gf-2a-trou-premier-essai-{tag}.png')
        page.fill('form.typed input', got['answer'][:-3]); page.click('form.typed button.primary'); page.wait_for_selector('.card.study.second .again')
        assert flat(page.inner_text('.card.study .again')) == MSG
        vh = page.evaluate('innerHeight'); page.wait_for_timeout(250)
        if vh < 700:
            assert not page.locator('.card.study .hint').is_visible(), 'petit écran, second essai : le sens est replié'
            page.screenshot(path=f'{out}/gf-2b-trou-second-essai-{tag}.png')
            top = page.evaluate("document.querySelector('.card.study .question').getBoundingClientRect().top"); btn = page.locator('form.typed button.primary').bounding_box()
            assert top >= -1 and btn['y'] + btn['height'] <= vh, ('la consigne, la phrase et « Valider » tiennent dans l’écran', top, btn, vh)
            field = page.locator('form.typed input').bounding_box(); assert field['y'] + field['height'] <= vh - 250 or vh >= 600, ('sur le plus petit écran, le champ reste au-dessus d’un clavier de 250 px', field, vh)
        else: assert page.locator('.card.study .hint').is_visible(), 'grand écran : rien ne change'
        page.screenshot(path=f'{out}/gf-2b-trou-second-essai-{tag}.png')
        page.fill('form.typed input', got['answer']); page.click('form.typed button.primary'); until(page, f"!!{S}.feedback"); assert page.evaluate(f"{S}.feedback.ok") is True
        assert page.locator('.card.study.second').count() == 0, 'après la réponse, la carte reprend sa forme'
        c.close()
    student(390, 844, '390'); student(375, 667, '375'); student(320, 568, '320')

    # ---- 3 et 4. Positionnement en mode essai (espace enseignant sans code sur la copie de test), puis un jour plus tard.
    c, page = ctx(390, 844)
    page.goto(teacher); page.wait_for_selector('.deck'); give(page, PLAN, 'plan.json')      # la page enseignant de la copie de test s'ouvre sur l'accueil (#accueil)
    page.click('[data-action=teacher]'); page.wait_for_selector('.sbcard'); page.evaluate("document.querySelectorAll('details.tfold').forEach(d => { d.open = true; })"); page.evaluate("document.querySelectorAll('details.tfold').forEach(d => { d.open = true; })"); page.click('[data-action=sb-on]'); page.wait_for_selector('section.sandbox')
    did = page.evaluate(f"{S}.decks.find(d => d.name === 'Le logement (B1)').id"); prog = lambda: page.evaluate(f"{S}.progress[{json.dumps(did)}]")
    def to_place():
        page.click(f'.deck [data-action=place][data-id="{did}"]'); page.wait_for_timeout(300)
        if page.locator('[data-action=lang-ok]').count(): page.click('[data-action=lang-ok]')
        page.wait_for_selector('.placelist')
    def answer(text):
        page.wait_for_selector('form.typed'); page.fill('form.typed input[name=answer]', text); page.click('form.typed button.primary'); page.wait_for_selector('.feedback')
    def cont(): page.wait_for_selector('.feedback [data-action=next]:not([disabled])', timeout=8000); page.click('.feedback [data-action=next]')
    to_place()
    for k in range(7): page.locator('.placelist .pick').nth(k).click()
    assert 'Écrire ces 7 mots' in flat(page.inner_text('.placego'))
    page.click('[data-action=place-go]'); page.wait_for_selector('.study')
    # Premier mot : prouvé.
    good = page.evaluate("window.__pachynapse.step.activity.accepted[0]"); first = page.evaluate("window.__pachynapse.step.card.id"); answer(good)
    assert 'Prouvé !' in flat(page.inner_text('.feedback h3')) and 'encore une fois un autre jour' in flat(page.inner_text('.feedback')), page.inner_text('.feedback')
    page.screenshot(path=f'{out}/gf-3a-prouve.png'); cont()
    # Réussite au second essai seulement (une lettre d'écart, puis la bonne réponse) : ce n'est pas une preuve, et l'écran ne dit pas « Prouvé ! ».
    good2 = page.evaluate("window.__pachynapse.step.activity.accepted[0]"); second = page.evaluate("window.__pachynapse.step.card.id")
    page.wait_for_selector('form.typed'); page.fill('form.typed input[name=answer]', good2[:-1] + ('x' if good2[-1] != 'x' else 'y')); page.click('form.typed button.primary'); page.wait_for_selector('.card.study .again')
    answer(good2); fbt = flat(page.inner_text('.feedback')); assert "En cours d'acquisition" in flat(page.inner_text('.feedback h3')) and 'Prouvé' not in fbt and 'autre jour' not in fbt and "tu l'apprendras avec les autres mots" in fbt, fbt
    assert second not in prog(), 'rien n’est enregistré pour ce mot'
    page.screenshot(path=f'{out}/gf-3a2-second-essai-pas-une-preuve.png'); cont()
    # Trois échecs de suite : la preuve s'arrête, il restait deux mots.
    for k in range(3):
        answer('zzzzzz'); assert "En cours d'acquisition" in flat(page.inner_text('.feedback h3'))
        if k < 2: cont()
    assert page.evaluate(f"{S}.session.stopped") is True and page.evaluate(f"{S}.session.remaining") == 0
    cont(); page.wait_for_selector('.done')
    done = flat(page.inner_text('.done')); assert 'Mots prouvés : 1' in done and 'Mots à apprendre : 7' in done, done
    page.screenshot(path=f'{out}/gf-3b-point-de-depart.png')
    P = prog(); assert P[first]['recheck'] is True and 'known' not in P[first] and P[first]['box'] == 3, P[first]
    assert len([k for k in P if not k.startswith('_')]) == 1, 'aucune trace des mots ratés ni des deux mots non demandés'
    page.click('.done [data-action=plan]'); page.wait_for_selector('.paces'); page.click('[data-action=pace][data-pace=mid]'); page.wait_for_timeout(400)
    until(page, f"!!{S}.session && !{S}.session.placement")      # le choix du pas lance la première séance
    assert all(i['id'] != first for i in page.evaluate(f"{S}.session.queue")), 'le jour même, le mot prouvé n’est pas au programme'
    page.reload(); page.wait_for_selector('section.sandbox'); page.wait_for_selector('.deck')
    herd0 = page.evaluate(f"import('./js/scheduler.js').then(m => m.summary({S}.decks.find(d => d.id === {json.dumps(did)}), {S}.progress[{json.dumps(did)}]).herd)"); assert herd0 == 0, 'prouvé une fois : pas encore dans le troupeau'
    # Un jour plus tard : le mot prouvé est au programme, à l'écrit, sans aide.
    page.click('[data-action=sb-skip][data-days="1"]'); page.wait_for_timeout(400)
    page.locator(f'.deck:has([data-id="{did}"]) button.primary').first.click(); until(page, f"!!{S}.session && !!window.__pachynapse.step")
    seen = False
    STEP = "(() => { const s = window.__pachynapse.step; if (!s) return null; const a = s.activity || {}; return { id: s.card.id, intro: !!s.intro, proof: !!(s.item && s.item.proof), type: a.type || '', hint: a.hint ?? null, accepted: a.accepted || null, options: a.options || null, answer: a.answer ?? null, left: a.left ? a.left.map(x => x.id) : null }; })()"
    for _ in range(80):      # la séance du lendemain : les autres étapes sont jouées juste, jusqu'à la confirmation
        if page.locator('.done').count(): break
        if page.locator('.intro').count(): page.click('.card.study.intro [data-action=next]'); continue
        if page.locator('.feedback').count():
            if page.locator('[data-action=felt]').count(): page.click('[data-action=felt][data-v=easy]')
            else: cont()
            continue
        st = page.evaluate(STEP)
        if st['proof']:
            assert st['id'] == first and st['type'] == 'type' and st['hint'] == '', st
            assert page.locator('.typed .helpline').count() == 0 and page.locator('#app .options').count() == 0, 'ni aide ni choix'
            page.screenshot(path=f'{out}/gf-4a-confirmation.png')
            answer(st['accepted'][0]); page.wait_for_timeout(200)
            if page.locator('[data-action=felt]').count(): page.click('[data-action=felt][data-v=easy]'); page.wait_for_selector('.feedback [data-action=next]')
            assert 'Un éléphant de ton troupeau devient adulte' in flat(page.inner_text('.feedback')) and 'dans 35 j' in flat(page.inner_text('.feedback')), page.inner_text('.feedback')
            page.screenshot(path=f'{out}/gf-4b-confirme.png'); seen = True; break
        if st['left']:
            for i in st['left']: page.click(f'.tile[data-side=l][data-id="{i}"]'); page.click(f'.tile[data-side=r][data-id="{i}"]')
        elif st['accepted']: page.fill('form.typed input[name=answer]', st['accepted'][0]); page.click('form.typed button.primary')
        elif st['options']:
            if page.locator('[data-action=reveal]').count(): page.click('[data-action=reveal]')
            page.click(f'.option[data-i="{st["options"].index(st["answer"])}"]')
        elif page.locator('[data-action=reveal-self]').count(): page.click('[data-action=reveal-self]'); page.click('[data-action=self][data-v=good]')
        else: page.click('[data-action=skip]')
        page.wait_for_timeout(120)
    assert seen, 'le mot prouvé est redemandé le lendemain'
    P = prog(); assert P[first].get('known') is True and 'recheck' not in P[first] and P[first]['box'] == 4, P[first]
    c.close()

    # ---- 5. Espace enseignant : conseil des gros paquets.
    c, page = ctx(390, 844)
    def load(pack, file):      # import par l'espace enseignant, avec les jours conseillés du formulaire
        path = os.path.join(TMP, file); open(path, 'w', encoding='utf-8').write(json.dumps({k: v for k, v in pack.items() if k != 'days'}))
        page.goto('about:blank'); page.goto(teacher); page.wait_for_selector('.deck'); page.click('[data-action=teacher]'); page.wait_for_selector('form[data-submit=import]', state='attached'); page.evaluate("document.querySelectorAll('details.tfold').forEach(d => { d.open = true; })")
        page.evaluate("document.querySelectorAll('details.tfold, form[data-submit=import] details').forEach(d => { d.open = true; })")
        page.fill('form[data-submit=import] input[name=name]', pack['name']); page.set_input_files('input[name=files]', path)
        page.select_option('form[data-submit=import] select[name=lang]', 'fr'); page.select_option('form[data-submit=import] select[name=level]', 'B1')
        if pack.get('days'): page.fill('form[data-submit=import] input[name=days]', str(pack['days']))
        page.click('form[data-submit=import] button.primary'); until(page, f"{S}.decks.some(d => d.name === {json.dumps(pack['name'])})")
    load(BIG, 'big.json'); load(FREE, 'free.json'); load(PLAN, 'plan.json')
    deck = lambda n: f"{S}.decks.find(d => d.name === {json.dumps(n)})"
    assert page.evaluate(f"{deck('Grande liste (B1)')}.days") == 6 and not page.evaluate(f"{deck('Grande liste libre (B1)')}.days")
    page.goto('about:blank'); page.goto(teacher); page.wait_for_selector('.deck'); page.click('[data-action=teacher]'); page.wait_for_selector('.tdeck')
    # Le contrôle est une page à part : on lit celle de CHAQUE paquet (le petit paquet et la démonstration compris), puis on revient.
    def sweep():
        got = {}
        for name in page.evaluate(f"{S}.decks.map(d => d.name)"): got[name] = (controle(page, name), constats(page)); retour(page)
        return got
    seen = sweep(); tips = [x for n, xs in seen.values() for x in xs]
    assert [k for k, (n, xs) in seen.items() if any('min par jour' in x for x in xs)] == ['Grande liste (B1)', 'Grande liste libre (B1)'], 'chaque conseil de charge est sur la page de son paquet'
    big = [x for x in tips if x.startswith('100 mots en 6 jours')]; assert len(big) == 1, tips
    m = re.search(r"100 mots en 6 jours : environ (\d+) min par jour, et jusqu'à (\d+) min les jours les plus chargés\.", big[0]); assert m and int(m.group(1)) > 15 and int(m.group(2)) >= int(m.group(1)), big
    m2 = re.search(r"Pour rester autour de 15 min par jour : conseille (\d+) jours, ou partage la liste en paquets de (\d+) mots environ\. C'est une estimation\.", big[0]); assert m2 and 6 < int(m2.group(1)) <= 60 and int(m2.group(2)) < 100, big
    free = [x for x in tips if x.startswith('100 mots, sans jours conseillés')]; assert len(free) == 1, tips
    assert re.search(r'en 4 jours, ce serait environ \d+ min par jour\.', free[0]) and re.search(r'Pour environ 15 min par jour, conseille \d+ jours : chaque étudiant reçoit alors son plan\.', free[0]), free
    assert sum('min par jour' in x for x in tips) == 2, 'le petit paquet n’a aucun conseil de charge'
    controle(page, 'Grande liste libre (B1)'); lf = blocs(page, 'tip').filter(has_text='sans jours conseillés'); lf.scroll_into_view_if_needed(); page.screenshot(path=f'{out}/gf-5c-conseil-sans-jours.png'); retour(page)
    controle(page, 'Grande liste (B1)'); li = blocs(page, 'tip').filter(has_text='100 mots en 6 jours'); assert li.count() == 1, 'le conseil de charge est un conseil'
    li.scroll_into_view_if_needed(); page.screenshot(path=f'{out}/gf-5a-conseil-gros-paquet.png')
    li.locator('[data-action=edit-days]').click(); page.wait_for_selector('input[name=days]'); assert page.evaluate("document.activeElement && document.activeElement.name") == 'days', 'le champ des jours conseillés a le focus'
    banner = flat(page.inner_text('fieldset.rhythm ~ .banner')); assert f'Pour environ 15 min par jour : {m2.group(1)} jours.' in banner, banner
    page.wait_for_timeout(200); page.screenshot(path=f'{out}/gf-5b-modifier-jours.png')
    # « J'ai compris » : le conseil se replie pour ce paquet seulement, reste replié après rechargement (le retour du conseil quand le paquet change est contrôlé dans les tests du moteur).
    page.goto('about:blank'); page.goto(teacher); page.wait_for_selector('.deck'); page.click('[data-action=teacher]'); before = controle(page, 'Grande liste (B1)')
    li = blocs(page, 'tip').filter(has_text='100 mots en 6 jours'); assert flat(li.locator('[data-action=ack-load]').inner_text()) == "J'ai compris"
    li.locator('[data-action=ack-load]').click(); page.wait_for_timeout(300)
    assert page.evaluate(f"{S}.view") == 'audit' and not any(x.startswith('100 mots en 6 jours') for x in constats(page)), 'le conseil quitte la page du contrôle, sans la fermer'
    page.screenshot(path=f'{out}/gf-5d-conseil-replie.png', full_page=True); retour(page)
    assert pastilles(page, 'Grande liste (B1)')['tip'] == before['tip'] - 1, 'la pastille de « Mes paquets » compte un conseil de moins'
    seen = sweep(); tips = [x for n, xs in seen.values() for x in xs]
    assert not any(x.startswith('100 mots en 6 jours') for x in tips) and sum(x.startswith('100 mots, sans jours conseillés') for x in tips) == 1, tips
    page.goto('about:blank'); page.goto(teacher); page.wait_for_selector('.deck'); page.click('[data-action=teacher]'); page.wait_for_selector('.tdeck'); page.wait_for_timeout(200)
    assert pastilles(page, 'Grande liste (B1)')['tip'] == before['tip'] - 1 and controle(page, 'Grande liste (B1)')['tip'] == before['tip'] - 1
    assert not any(x.startswith('100 mots en 6 jours') for x in constats(page)), 'replié : gardé après rechargement'
    c.close(); b.close()

errs = [e for e in all_errs if 'favicon' not in e]
print('ERREURS CONSOLE:', errs or 'aucune'); assert not errs
print('parcours du lot « Garde-fou du déjà su » réussi')
