# Parcours du lot « Fuites entre fiches » (règle du 29 novembre 2026 : une question ne donne jamais la réponse d'une autre) :
#   python3 tests/fu_test.py <url de index.html> <dossier de captures>
#   1. Découverte de « Boire » alors que « Avoir soif » attend sa question : la phrase montrée n'est pas « J'ai soif : je voudrais
#      boire quelque chose. » mais la seconde phrase de la fiche ; le retour après une erreur montre la même phrase.
#   2. Le sens de « Avoir soif » contient « boire » : tant que « Boire » attend une question, celle de « Avoir soif » passe après.
#   3. Sans fiche attendue, rien ne change : la première phrase.
#   4. Espace enseignant : le contrôle du paquet conseille d'écrire une phrase sans autre mot du paquet quand une fiche n'en a aucune.
import sys, re, os, tempfile, atexit, shutil
from playwright.sync_api import sync_playwright

url, out = sys.argv[1], sys.argv[2]
teacher = url.replace('index.html', 'enseignant.html') + '#accueil'
S = 'window.__pachynapse.state'
TMP = tempfile.mkdtemp(); atexit.register(shutil.rmtree, TMP, True)
flat = lambda x: re.sub(r'\s+', ' ', re.sub(r'[  ]', ' ', (x or '').replace('’', "'"))).strip()
def until(page, expr, ms=8000):      # attente par relectures : la politique de sécurité du site interdit l'évaluation de texte dans la page
    for _ in range(ms // 100):
        if page.evaluate(expr): return
        page.wait_for_timeout(100)
    raise AssertionError('attente dépassée : ' + expr)
# Remplace la file de la séance : liste de [mot, sorte].
QUEUE = """(items) => { const S = window.__pachynapse.state, d = S.session.deck, id = w => d.cards.find(c => c.word === w).id;
  for (const [w] of items) delete S.session.progress[id(w)];
  S.session.queue = items.map(([w, kind]) => (kind === 'intro' ? { id: id(w), kind } : { id: id(w), kind: 'quiz', first: true })); S.session.lead = Object.create(null); return S.session.queue.length; }"""
WORD = "window.__pachynapse.step && window.__pachynapse.step.card ? window.__pachynapse.step.card.word : ''"
ANY = "(() => { const b = document.querySelector('.options button, [data-action=choose], .choices button'); if (b) { b.click(); return 'choix'; } return ''; })()"
CSV = """Mot;Définition;Exemple 1;Exemple 2;Catégorie grammaticale
Un serveur;Personne qui sert les clients.;Le serveur apporte l'addition.;Le serveur prend la commande.;nom
Une addition;Papier avec le prix.;Je demande l'addition.;L'addition arrive vite.;nom
Une commande;Ce que le client demande.;Ma commande est prête.;Votre commande arrive.;nom
"""

with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='fr-FR'); page = c.new_page()
    errs = []; page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(url); page.wait_for_selector('.deck')
    page.click('.deck [data-action=place]'); page.wait_for_selector('.placelist'); page.click('[data-action=place-skip]'); page.wait_for_selector('.paces')
    page.click('[data-action=pace][data-pace=mid]'); page.wait_for_selector('.intro')

    # ---- 1. Découverte de « Boire » pendant que « Avoir soif » attend sa question.
    assert page.evaluate(QUEUE, [['Boire', 'intro'], ['Boire', 'quiz'], ['Avoir soif', 'quiz']]) == 3
    page.click('[data-action=next]'); until(page, f"{WORD} === 'Boire'"); page.wait_for_selector('.intro')
    seen = flat(page.inner_text('.intro .example'))
    assert seen == "Qu'est-ce que vous voulez boire ?", seen
    assert 'soif' not in flat(page.inner_text('#app')), 'la découverte de « Boire » ne montre pas « soif »'
    assert page.evaluate("window.__pachynapse.step.ex") == 1
    page.screenshot(path=f'{out}/fu-1-decouverte-sans-fuite.png')
    # Sa première question, puis une erreur volontaire : la fiche du retour montre la même phrase, pas la première.
    page.click('[data-action=next]'); until(page, f"{WORD} === 'Boire' && !window.__pachynapse.step.intro")
    assert 'soif' not in flat(page.inner_text('#app')), 'la question de « Boire » ne montre pas « soif »'
    page.evaluate(f"(() => {{ const a = window.__pachynapse.step.activity; const wrong = (a.options || []).find(o => o !== a.answer); if (!wrong) throw new Error('pas de choix : ' + a.type); [...document.querySelectorAll('button')].find(x => x.textContent.trim() === wrong || x.getAttribute('aria-label') === wrong || x.dataset.v === wrong || x.dataset.option === wrong)?.click(); }})()")
    page.wait_for_timeout(200)
    if not page.evaluate(f"!!{S}.feedback"):      # choix parmi des images : on touche la première mauvaise case par son rang
        page.evaluate(f"(() => {{ const a = window.__pachynapse.step.activity, i = a.options.findIndex(o => o !== a.answer); document.querySelectorAll('[data-action=answer], .options button, .options [role=button]')[i].click(); }})()")
    until(page, f"!!{S}.feedback"); assert page.evaluate(f"{S}.feedback.ok") is False
    page.wait_for_selector('.feedback.miss .fiche')
    fiche = flat(page.inner_text('.feedback.miss .fiche'))
    assert "Qu'est-ce que vous voulez boire ?" in fiche and 'soif' not in fiche, fiche
    page.screenshot(path=f'{out}/fu-2-retour-sans-fuite.png', full_page=True)

    # ---- 2. « Avoir soif » : son sens contient « boire », et « Boire » revient plus loin. Sa question passe après celle de « Boire ».
    order = page.evaluate(f"{S}.session.queue.map(i => {S}.session.deck.byId[i.id].word)")
    assert order == ['Avoir soif', 'Boire'], order
    page.click('[data-action=next]'); until(page, f"!{S}.feedback && {WORD} === 'Boire'")
    assert page.evaluate(f"{S}.session.queue.map(i => [{S}.session.deck.byId[i.id].word, i.moved || 0])") == [['Avoir soif', 1]], 'la question de « Avoir soif » a été déplacée une fois'
    assert 'soif' not in flat(page.inner_text('#app'))

    # ---- 3. Sans fiche attendue : la première phrase, comme avant.
    assert page.evaluate(QUEUE, [['Boire', 'intro']]) == 1
    page.evaluate(f"{S}.feedback = null; {S}.local = null"); page.evaluate("document.querySelector('[data-action=skip]') && 0")
    step = page.evaluate(f"(() => {{ const s = {S}.session, st = s.next(); return [st.card.word, st.ex, st.card.examples[st.ex]]; }})()")
    assert step == ['Boire', 0, "J'ai soif : je voudrais boire quelque chose."], step

    # ---- 4. Espace enseignant : le conseil du contrôle du paquet, avec son action.
    page2 = c.new_page(); page2.on('pageerror', lambda e: errs.append(str(e)))
    path = os.path.join(TMP, 'cafe.csv'); open(path, 'w', encoding='utf-8').write(CSV)
    page2.goto(teacher); page2.wait_for_selector('.deck'); page2.click('[data-action=teacher]'); page2.wait_for_selector('form[data-submit=import]', state='attached'); page2.evaluate("document.querySelectorAll('details.tfold').forEach(d => { d.open = true; })")
    page2.evaluate("document.querySelectorAll('details.tfold, form[data-submit=import] details').forEach(d => { d.open = true; })")
    page2.fill('form[data-submit=import] input[name=name]', 'Service'); page2.set_input_files('input[name=files]', path)
    page2.select_option('form[data-submit=import] select[name=lang]', 'fr'); page2.select_option('form[data-submit=import] select[name=level]', 'A2')
    page2.click('form[data-submit=import] button.primary'); until(page2, f"{S}.decks.some(d => d.name === 'Service')")
    echo = page2.evaluate(f"{S}.decks.find(d => d.name === 'Service').cards.map(c => c.echoes.ex.map(x => x.length))")
    assert echo == [[1, 1], [0, 0], [0, 0]], echo
    page2.goto(teacher); page2.wait_for_selector('.deck'); page2.click('[data-action=teacher]'); page2.wait_for_selector('.decklist .audit')
    page2.evaluate("document.querySelectorAll('details.audit').forEach(d => { d.open = true; })"); page2.wait_for_timeout(200)
    audits = [flat(x) for x in page2.locator('details.audit .aulist li').all_inner_texts()]
    mine = [x for x in audits if 'chaque phrase contient un autre mot du paquet' in x]
    assert len(mine) >= 1 and 'Un serveur (Une addition, Une commande)' in mine[0] and "Ajoute une phrase sans ce mot : sinon la phrase donne la réponse d'une autre question." in mine[0], audits
    box = page2.locator('details.audit .aulist li', has_text='chaque phrase contient').first; box.scroll_into_view_if_needed(); box.screenshot(path=f'{out}/fu-4-conseil-controle-du-paquet.png')

    assert not errs, errs
    b.close()
print('Parcours « Fuites entre fiches » : réussi.')
