# Parcours du lot « Pachynapse » (décisions du 3 décembre 2026) :
#   python3 tests/pa_test.py <url de index.html> <dossier de captures>
#   1. Le nom : titre de l'onglet, en-tête, règles du jeu ; à l'accueil, la phrase d'accroche seule ; Pachy n'est nommé que dans deux rubriques des règles.
#   2. L'accueil de Pachy : une animation à la première ouverture du jour (la même la toute première fois, puis un tirage sans
#      remise) ; un toucher la passe ; l'écran peut se redessiner sans qu'elle reparte du début ; rien le même jour à la
#      réouverture ; rien si l'appareil demande moins d'animations ; rien dans l'espace enseignant.
#   3. « Autres langues que je parle » : l'anglais et l'espagnol sont toujours proposés dans un paquet de français, même si le
#      paquet n'a de note que pour l'une des deux ; consigne courte ; choisir une langue de traduction la coche aussi.
import sys, re, os, json, tempfile, shutil, atexit
from playwright.sync_api import sync_playwright

url, out = sys.argv[1], sys.argv[2]
teacher = url.replace('index.html', 'enseignant.html') + '#accueil'
S = 'window.__pachynapse.state'
TMP = tempfile.mkdtemp(); atexit.register(shutil.rmtree, TMP, True)
flat = lambda x: re.sub(r'\s+', ' ', re.sub(r'[  ]', ' ', (x or '').replace('’', "'"))).strip()
def until(page, expr, ms=8000):      # attente par relectures : la politique de sécurité du site interdit l'évaluation de texte dans la page
    for _ in range(ms // 100):
        if page.evaluate(expr): return
        page.wait_for_timeout(100)
    raise AssertionError('attente dépassée : ' + expr)
PACHY = "(async () => (await import('./js/store.js')).get('pachy'))()"
OLD = "(async () => { const st = await import('./js/store.js'), g = await st.get('pachy'); await st.set('pachy', { ...g, day: '2000-01-01' }); })()"
REST = 'M98 46C106 50 106 62 101 69C99 72 96 71 97 68'
UN = {"pachynapse": 1, "name": "Une seule langue (A2)", "lang": "fr", "level": "A2", "cards": [
  {"word": "Actuellement", "definition": "En ce moment.", "pos": "adverbe", "examples": ["Il travaille [actuellement] à Paris.", "[Actuellement], je cherche un stage."], "falseFriend": {"lang": "en", "word": "actually", "right": "en fait"}},
  {"word": "En fait", "definition": "En réalité.", "pos": "adverbe", "examples": ["[En fait], je préfère le thé.", "Il est gentil, [en fait]."]},
  {"word": "Souvent", "definition": "Beaucoup de fois.", "pos": "adverbe", "examples": ["Je cuisine [souvent].", "Il vient [souvent] ici."]},
  {"word": "Parfois", "definition": "Quelques fois.", "pos": "adverbe", "examples": ["Je sors [parfois] le soir.", "[Parfois], il pleut."]}]}

with sync_playwright() as p:
    b = p.chromium.launch()
    def fresh(**kw):
        c = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='fr-FR', **kw); c.add_init_script(__import__('_outils').AUTO_WORD); page = c.new_page()
        errs = []; page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); page.on('pageerror', lambda e: errs.append(str(e)))
        return c, page, errs
    def opened(page, where=url): page.goto('about:blank'); page.goto(where); page.wait_for_selector('header.top .pachy, .gate-card, .decklist'); page.wait_for_timeout(150)

    # ---- 1 et 2. Première visite : le nom, la phrase d'accroche seule, la première animation.
    c, page, errs = fresh(); opened(page)
    assert page.title() == 'Pachynapse VOC’', page.title()
    assert flat(page.inner_text('header.top h1')) in ("Pachynapsevoc'", "Pachynapse voc'"), page.inner_text('header.top h1')
    assert page.locator('header.top .meet').count() == 0 and 'Pachy.' not in page.inner_text('header.top'), 'accueil : pas de phrase sur Pachy'
    assert flat(page.inner_text('header.top .tagline')) == "Une mémoire d'éléphant, quelques minutes à la fois."
    assert 'léfiches' not in page.inner_text('body'), 'plus aucune trace visible de l\'ancien nom'
    ids = page.evaluate("(async () => (await import('./js/pachy.js')).ANIMS.map(a => a.id))()"); assert len(ids) == 16 and len(set(ids)) == 16
    assert page.evaluate(f"{S}.hello && {S}.hello.id") == 'oreilles', 'la toute première rencontre : toujours la même animation'
    assert 'idle' not in page.get_attribute('header.top .pachy', 'class'), 'pendant l\'accueil, les mouvements de repos sont suspendus'
    g = page.evaluate(PACHY); today = page.evaluate("(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })()")
    assert g['day'] == today and g['met'] is True and g['last'] == 'oreilles', g
    page.wait_for_timeout(500); page.screenshot(path=f'{out}/pa-1-premiere-visite.png')
    # Un toucher passe l'animation, tout de suite, et l'éléphanteau retrouve sa pose.
    page.mouse.click(195, 700); page.wait_for_timeout(60)
    assert page.evaluate(f"{S}.hello") is None and 'idle' in page.get_attribute('header.top .pachy', 'class') and page.get_attribute('header.top .p-trunk', 'd') == REST
    assert page.locator('header.top .fx > *').count() == 0, 'les étoiles et les cœurs sont retirés'
    # Le même jour, à la réouverture : rien.
    opened(page); assert page.evaluate(f"{S}.hello") is None and page.evaluate(f"{S}.helloDue") is None
    # Un autre jour : une animation tirée du sac, jamais celle de la veille ; l'écran peut se redessiner sans qu'elle reparte.
    seen = []
    for k in range(3):
        page.evaluate(OLD); opened(page)
        h = page.evaluate(f"{S}.hello && {S}.hello.id"); assert h in ids and (not seen or h != seen[-1]) and h != ('oreilles' if not seen else None), (h, seen); seen.append(h)
        if k == 0:
            t0 = page.evaluate(f"{S}.hello.t0"); page.wait_for_timeout(250); page.evaluate("window.__pachynapse.rerender()"); page.wait_for_timeout(60)
            assert page.evaluate(f"{S}.hello && {S}.hello.t0") == t0 and 'idle' not in page.get_attribute('header.top .pachy', 'class'), 'redessin : l\'animation reprend, sans repartir du début'
            started = page.evaluate("document.querySelector('header.top .pachy').getAnimations({ subtree: true }).map(a => a.currentTime)"); assert started and max(started) >= 200, started      # toutes les animations ne bougent pas le corps entier ; celles qui ont un délai partent plus tard
            dur = page.evaluate(f"(async () => (await import('./js/pachy.js')).durationOf({S}.hello.id))()"); assert 1700 <= dur <= 2200, dur
            page.wait_for_timeout(dur + 200)
            assert page.evaluate(f"{S}.hello") is None and 'idle' in page.get_attribute('header.top .pachy', 'class') and page.get_attribute('header.top .p-trunk', 'd') == REST, 'à la fin, Pachy est au repos'
        else: page.keyboard.press('Tab'); page.wait_for_timeout(60); assert page.evaluate(f"{S}.hello") is None, 'une touche passe aussi l\'animation'
    bag = page.evaluate(PACHY)['bag']; assert len(bag) == 13 and len(set(bag + seen)) == 16, 'tirage sans remise : seize animations avant qu\'une revienne'
    # Le papillon arrive par la gauche et ne passe jamais sur le bouton des règles (téléphone large et étroit), du début à la fin.
    HIT = """(() => { const svg = document.querySelector('header.top .pachy'), bf = svg.querySelector('.bf'), k = document.querySelector('header.top .rulesbtn').getBoundingClientRect(); let hit = 0, first = null; if (!bf) return null;
      for (let T = 0; T <= 2200; T += 50) { svg.getAnimations({ subtree: true }).forEach(a => { a.pause(); a.currentTime = T; }); const r = bf.getBoundingClientRect(); if (first === null) first = r.left + r.width / 2;
        const cx = k.left + k.width / 2, cy = k.top + k.height / 2, px = Math.max(r.left, Math.min(cx, r.right)), py = Math.max(r.top, Math.min(cy, r.bottom));      // le bouton est rond
        if (Math.hypot(px - cx, py - cy) < k.width / 2) hit++; }
      const m = svg.getBoundingClientRect(); return { hit, fromLeft: first < m.left + m.width / 2 }; })()"""
    for w in (390, 320):
        page.set_viewport_size({'width': w, 'height': 844}); page.evaluate("window.__pachynapse.pachy('papillon')")
        r = page.evaluate(HIT); assert r and r['hit'] == 0 and r['fromLeft'] is True, (w, r)
        page.mouse.click(5, 800); page.wait_for_timeout(60)
    page.set_viewport_size({'width': 390, 'height': 844})
    # Les règles nomment Pachy, deux fois.
    page.click('[data-action=rules]'); page.wait_for_selector('details.rj'); rules = flat(page.evaluate("document.querySelector('#app').textContent"))
    assert 'La trompe de Pachy avance à chaque réponse.' in rules and rules.count('Pachy ') + rules.count('Pachy’') == 1, rules      # texte du lot « Mode d'emploi » : Pachy nommé une fois (« Pachynapse » à part)
    page.screenshot(path=f'{out}/pa-2-regles.png', full_page=True)
    assert not errs, errs; c.close()

    # ---- 2 (suite). Moins d'animations demandé par l'appareil : rien ne bouge, et le sac n'est pas entamé.
    c, page, errs = fresh(reduced_motion='reduce'); opened(page)
    assert page.evaluate(f"{S}.hello") is None and page.evaluate(PACHY) is None and 'idle' in page.get_attribute('header.top .pachy', 'class')
    page.evaluate("window.__pachynapse.pachy('jet')"); page.wait_for_timeout(100)
    assert page.evaluate("document.querySelector('header.top .pachy').getAnimations({ subtree: true }).length") == 0 and page.evaluate(f"{S}.hello") is None, 'même demandée, l\'animation ne part pas'
    assert not errs, errs; c.close()

    # ---- 2 (fin) et 3. Espace enseignant : jamais d'accueil. Puis un paquet qui n'a de note que pour l'anglais.
    c, page, errs = fresh(); opened(page, teacher)
    assert page.evaluate(f"{S}.hello") is None and page.evaluate(f"{S}.helloDue") is None and page.evaluate(PACHY) is None, 'espace enseignant : pas d\'accueil'
    page.wait_for_selector('.deck'); page.click('[data-action=teacher]'); page.wait_for_selector('form[data-submit=import]', state='attached'); page.evaluate("document.querySelectorAll('details.tfold').forEach(d => { d.open = true; })")
    path = os.path.join(TMP, 'une.json'); open(path, 'w', encoding='utf-8').write(json.dumps(UN, ensure_ascii=False))
    page.evaluate("document.querySelectorAll('details.tfold, form[data-submit=import] details').forEach(d => { d.open = true; })")
    page.fill('form[data-submit=import] input[name=name]', UN['name']); page.set_input_files('input[name=files]', path)
    page.select_option('form[data-submit=import] select[name=lang]', 'fr'); page.select_option('form[data-submit=import] select[name=level]', 'A2')
    page.click('form[data-submit=import] button.primary'); until(page, f"{S}.decks.some(d => d.name === '{UN['name']}')")
    D = f"{S}.decks.find(d => d.name === '{UN['name']}')"
    page.evaluate(f"(async () => {{ const d = {D}; for (const c of d.cards) for (const f of c.falseFriend || []) f.checked = true; const st = await import('./js/store.js'), dk = await import('./js/deck.js'); await st.set('decks', {S}.decks.map(dk.serialize)); }})()"); page.wait_for_timeout(300)
    opened(page); page.wait_for_selector('.deck'); page.mouse.click(195, 5)
    did = page.evaluate(f"{D}.id"); page.click(f'[data-action=start][data-id="{did}"]'); page.wait_for_selector('[data-action=lang-go]')
    assert flat(page.inner_text('#app h1')) == 'Autres langues que je parle' and flat(page.inner_text('#app .banner.say')) == 'Elles aident à comparer les mots.'
    assert page.eval_on_selector_all('[data-action=lang-pick]', 'els => els.map(e => [e.textContent.trim(), e.lang, e.getAttribute("aria-pressed")])') == [['English', 'en', 'false'], ['Español', 'es', 'false']], 'l\'espagnol est proposé même sans note en espagnol ; le français, langue étudiée, ne l\'est pas'
    assert flat(page.inner_text('[data-action=lang-none]')) == 'Autre'
    page.screenshot(path=f'{out}/pa-3-langues.png')
    page.locator('[data-action=lang-pick]', has_text='English').click(); page.click('[data-action=lang-go]'); until(page, f"!!{S}.session")
    assert page.evaluate(f"[{S}.langs, {S}.langsAsked]") == [['en'], ['en', 'es']]
    # Le choix est écrit dans le stockage sans que la page attende la fin de l'écriture. Le parcours ne quitte la page qu'une fois le
    # choix lu dans le stockage : sinon le rechargement qui suit le perdait de temps en temps, et la vérification d'après échouait.
    until(page, "import('./js/store.js').then(m => m.get('settings')).then(s => JSON.stringify([s?.langs, s?.langsAsked]) === '[[\"en\"],[\"en\",\"es\"]]')")
    # Réglages reliés : choisir l'espagnol pour les traductions le coche aussi parmi les langues parlées ; « Aucune » ne décoche rien.
    opened(page); page.wait_for_selector('.deck')
    page.evaluate("document.querySelector('details.settings[data-k=set]').open = true"); page.wait_for_timeout(100)
    PICKS = 'els => els.map(e => [e.textContent.trim(), e.getAttribute("aria-pressed")])'
    assert page.eval_on_selector_all('[data-action=lang-set]', PICKS) == [['English', 'true'], ['Español', 'false']], (page.eval_on_selector_all('[data-action=lang-set]', PICKS), page.evaluate(f"[{S}.langs, {S}.langsAsked]"))
    page.click('[data-action=set][data-key=help][data-value=es]'); page.wait_for_timeout(200)
    assert page.eval_on_selector_all('[data-action=lang-set]', PICKS) == [['English', 'true'], ['Español', 'true']], 'la langue des traductions est cochée aussi'
    page.click('[data-action=set][data-key=help][data-value=none]'); page.wait_for_timeout(200)
    assert page.eval_on_selector_all('[data-action=lang-set]', PICKS) == [['English', 'true'], ['Español', 'true']] and page.evaluate(f"{S}.help") == 'none'
    page.evaluate("document.querySelector('details.settings[data-k=set]').scrollIntoView()"); page.screenshot(path=f'{out}/pa-4-reglages.png')
    saved = page.evaluate("(async () => (await import('./js/store.js')).get('settings'))()"); assert saved['langs'] == ['en', 'es'] and saved['help'] == 'none', saved
    assert not errs, errs; c.close(); b.close()
print('parcours « Pachynapse » réussi')
