# Parcours du correctif du 29 novembre 2026 :
#   python3 tests/f1_test.py <url de index.html> <dossier de captures>
#   1. Mot à deux formes : la consigne dit la forme demandée (« Écris le mot au féminin avec son article. ») ; l'autre forme
#      écrite d'abord donne un nouvel essai, qui n'est pas compté comme aidé ; l'autre forme deux fois : la forme n'est pas sue.
#   2. Question de rattrapage en images : chaque proposition a son image ; s'il en manque une, tout le choix est en texte.
import sys, re
from playwright.sync_api import sync_playwright

url, out = sys.argv[1], sys.argv[2]
S = 'window.__pachynapse.state'
flat = lambda x: re.sub(r'\s+', ' ', re.sub(r'[  ]', ' ', (x or '').replace('’', "'"))).strip()
FORCE = """async ([word, want]) => {
  const m = await import('./js/session.js'), S = window.__pachynapse.state, d = S.session.deck, card = d.cards.find(c => c.word === word);
  let a = null; for (let turn = 0; turn < 8 && !(a && a.ask === want); turn++) a = m.buildActivity(d, card, 3, Math.random, { force: 'type', vary: true, turn });
  const st = window.__pachynapse.step; st.card = card; st.activity = a; st.intro = false; S.local = null; S.feedback = null; window.__pachynapse.rerender(); return a.ask; }"""

with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='fr-FR'); c.add_init_script(__import__('_outils').AUTO_WORD); page = c.new_page()
    errs = []; page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(url); page.wait_for_selector('.deck')
    page.click('.deck [data-action=place]'); page.wait_for_selector('.placelist'); page.click('[data-action=place-skip]'); page.wait_for_selector('.paces')
    page.click('[data-action=pace][data-pace=mid]'); page.wait_for_selector('.intro')

    # ---- 1. La forme demandée, dans la consigne ; l'autre forme d'abord n'est pas une faute.
    assert page.evaluate(FORCE, ['Un serveur / une serveuse', 'f']) == 'f'
    page.wait_for_selector('.question .formword')
    assert flat(page.inner_text('.question')) == 'Écris le mot au féminin avec son article.', flat(page.inner_text('.question'))
    assert flat(page.inner_text('.question .formword')) == 'au féminin' and page.locator('.formtag').count() == 0
    page.screenshot(path=f'{out}/f1-1-consigne-au-feminin.png')
    page.fill('input[data-typed], .typed input, input[type=text]', 'un serveur'); page.keyboard.press('Enter')
    page.wait_for_function(f"{S}.local && {S}.local.again")
    assert 'on te le demande au féminin' in flat(page.inner_text('#app')), 'l’autre forme : un nouvel essai, avec le message'
    assert page.evaluate(f"!{S}.feedback"), 'rien n’est enregistré : ce n’est pas une faute'
    page.screenshot(path=f'{out}/f1-1-autre-forme.png')
    page.fill('input[data-typed], .typed input, input[type=text]', 'une serveuse'); page.keyboard.press('Enter')
    page.wait_for_function(f"!!{S}.feedback")
    fb = page.evaluate(f"({{ ok: {S}.feedback.ok, ask: !!{S}.feedback.ask, assisted: !!{S}.feedback.assisted }})")
    assert fb == {'ok': True, 'ask': True, 'assisted': False}, f'réussite comptée comme un premier essai : {fb}'
    # L'autre forme deux fois de suite : la forme demandée n'est pas sue.
    assert page.evaluate(FORCE, ['Un serveur / une serveuse', 'f']) == 'f'; page.wait_for_selector('.question .formword')
    for _ in range(2):
        page.fill('input[data-typed], .typed input, input[type=text]', 'un serveur'); page.keyboard.press('Enter'); page.wait_for_timeout(150)
    page.wait_for_function(f"!!{S}.feedback")
    assert page.evaluate(f"{S}.feedback.ok") is False, 'le masculin deux fois : erreur'
    # L'autre forme, puis la bonne forme avec un accent ou une lettre d'écart : second essai ordinaire, réussite aidée.
    assert page.evaluate(FORCE, ['Un serveur / une serveuse', 'f']) == 'f'; page.wait_for_selector('.question .formword')
    for typed in ('un serveur', 'une serveuze', 'une serveuse'):
        page.fill('input[data-typed], .typed input, input[type=text]', typed); page.keyboard.press('Enter'); page.wait_for_timeout(150)
    page.wait_for_function(f"!!{S}.feedback")
    fb = page.evaluate(f"({{ ok: {S}.feedback.ok, assisted: !!{S}.feedback.assisted }})")
    assert fb == {'ok': True, 'assisted': True}, f'une lettre d’écart ensuite : réussite aidée, comme partout : {fb}'
    # Au masculin aussi.
    assert page.evaluate(FORCE, ['Un serveur / une serveuse', 'm']) == 'm'; page.wait_for_selector('.question .formword')
    assert flat(page.inner_text('.question')) == 'Écris le mot au masculin avec son article.'

    # ---- 2. Rattrapage en images.
    RATT = """async ([word, wrong, drop]) => {
      const m = await import('./js/session.js'), S = window.__pachynapse.state, d = S.session.deck, card = d.cards.find(c => c.word === word), o = d.cards.find(c => c.word === wrong);
      let a = null; for (let i = 0; i < 40 && !(a && a.pics); i++) a = m.buildActivity(d, card, 1, Math.random, { force: 'qcm', contrast: { text: m.meaning(o, d.help), id: o.id } });
      if (drop) a.pics[m.meaning(o, d.help)] = '';
      const st = window.__pachynapse.step; st.card = card; st.activity = a; st.intro = false; S.local = null; S.feedback = null; window.__pachynapse.rerender(); return a.options.length; }"""
    for wrong in ('Réserver', 'Payer', 'Boire'):
        assert page.evaluate(RATT, ['Commander', wrong, False]) == 2
        page.wait_for_selector('.options .option.pic img'); page.wait_for_timeout(200)
        sizes = page.evaluate("[...document.querySelectorAll('.options .option.pic img')].map(i => i.naturalWidth)")
        assert len(sizes) == 2 and all(w > 0 for w in sizes), f'{wrong} : deux images chargées, {sizes}'
    page.screenshot(path=f'{out}/f1-2-rattrapage-images.png')
    assert page.evaluate(RATT, ['Commander', 'Réserver', True]) == 2; page.wait_for_selector('.options .option'); page.wait_for_timeout(200)
    assert page.locator('.options img').count() == 0 and page.locator('.options .option').count() == 2, 'une image manquante : tout le choix en texte'
    page.screenshot(path=f'{out}/f1-2-rattrapage-texte.png')
    assert not errs, errs
    b.close()
print('f1_test : tout est conforme')
