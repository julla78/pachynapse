# Parcours du lot « Faux amis et mots à ne pas confondre » (décisions finales du 30 novembre et du 1er décembre 2026) :
#   python3 tests/fa_test.py <url de index.html> <dossier de captures>
#   1. Enseignant : un paquet reçu d'une IA porte des notes à confirmer (alerte du contrôle du paquet, avec son action) ; l'encart
#      « Faux ami et mots à ne pas confondre » de « Modifier la fiche », un bloc par langue, « Ajouter une langue » ; deux sens
#      à écrire quand les deux mots ont parfois le même sens ; enregistrer confirme ; un bloc incomplet n'est pas perdu sans message.
#   2. Étudiant : « Autres langues que je parle », demandé une fois au début du paquet, avec les langues du paquet (et, depuis le
#      3 décembre, l'anglais, l'espagnol et le français, sauf la langue étudiée) ;
#      la ligne « En anglais, « actually » se traduit par « en fait ». » à la découverte et dans le retour après une erreur,
#      jamais pendant une question, jamais les mots « faux ami » ; seulement les langues cochées ; le réglage se change.
#   3. Un autre paquet ne redemande que les langues nouvelles ; le mot qui ressemble n'est jamais une proposition.
import sys, re, os, json, tempfile, shutil, atexit
from playwright.sync_api import sync_playwright
from _controle import controle, blocs, constats, retour, editeur

url, out = sys.argv[1], sys.argv[2]
teacher = url.replace('index.html', 'enseignant.html') + '#accueil'
S = 'window.__pachynapse.state'
TMP = tempfile.mkdtemp(); atexit.register(shutil.rmtree, TMP, True)
flat = lambda x: re.sub(r'\s+', ' ', re.sub(r'[\u00a0\u202f]', ' ', (x or '').replace('’', "'"))).strip()
def until(page, expr, ms=8000):      # attente par relectures : la politique de sécurité du site interdit l'évaluation de texte dans la page
    for _ in range(ms // 100):
        if page.evaluate(expr): return
        page.wait_for_timeout(100)
    raise AssertionError('attente dépassée : ' + expr)

HIST = {"lang": "en", "word": "history", "partial": True, "same": "L'Histoire", "other": "Une histoire (pour enfants, par exemple)", "alt": "story"}
FLE = {"pachynapse": 1, "name": "Mots qui ressemblent (A2)", "lang": "fr", "level": "A2", "cards": [
  {"word": "Actuellement", "definition": "En ce moment.", "pos": "adverbe", "examples": ["Il travaille [actuellement] à Paris.", "[Actuellement], je cherche un stage."], "falseFriend": {"lang": "en", "word": "actually", "right": "en fait", "checked": True}},
  {"word": "En fait", "definition": "En réalité.", "pos": "adverbe", "examples": ["[En fait], je préfère le thé.", "Il est gentil, [en fait]."]},
  {"word": "Attendre", "definition": "Rester jusqu'à l'arrivée de quelqu'un.", "pos": "verbe", "examples": ["Je vais [attendre] le bus.", "Tu peux m'[attendre] ici ?"], "falseFriend": [{"lang": "anglais", "word": "attend", "right": "assister à"}, {"lang": "es", "word": "atender", "right": "s'occuper de"}]},
  {"word": "Une histoire", "definition": "Récit que l'on raconte.", "pos": "nom", "gender": "f", "examples": ["Elle raconte une [histoire] aux enfants.", "J'aime cette [histoire]."], "fauxAmis": [HIST]},
  {"word": "Un café", "definition": "Boisson chaude et noire.", "pos": "nom", "gender": "m", "examples": ["Un [café], merci.", "Je bois un [café] le matin."]}]}
EN = """Word;Translation FR;Example 1;Example 2;Nature;False friend;False friend: language;False friend: right word
actually;en fait;Actually, I am tired.;I actually like it.;adverbe;actuellement;French;currently
quickly;rapidement;He runs quickly.;Come quickly.;adverbe;;;
slowly;lentement;She walks slowly.;Speak slowly, please.;adverbe;;;
often;souvent;I often cook.;We often meet.;adverbe;;;
"""
INTRO = """word => { const S = window.__pachynapse.state, st = window.__pachynapse.step; st.card = S.session.deck.cards.find(c => c.word === word); st.activity = null; st.intro = true; S.local = null; S.feedback = null; window.__pachynapse.rerender(); }"""
FORCE = """async ([word, type]) => { const m = await import('./js/session.js'), S = window.__pachynapse.state, d = S.session.deck, card = d.cards.find(c => c.word === word);
  const a = m.buildActivity(d, card, 1, Math.random, { force: type }); const st = window.__pachynapse.step; st.card = card; st.activity = a; st.intro = false; S.local = null; S.feedback = null; S.gate = true; window.__pachynapse.rerender(); return a.type; }"""
# File de la séance : liste de mots qui attendent encore une question.
QUEUE = """words => { const S = window.__pachynapse.state, d = S.session.deck; S.session.queue = words.map(w => ({ id: d.cards.find(c => c.word === w).id, kind: 'quiz', first: true })); return S.session.queue.length; }"""
def deck(page, name): return f"{S}.decks.find(d => d.name === '{name}')"
def unfold(page): page.wait_for_selector('.intro details.ffnote'); page.click('.intro details.ffnote > summary'); page.wait_for_selector('.intro details.ffnote[open] p')      # à la découverte, les lignes s'ouvrent au toucher
def card(page, name, word): return page.evaluate(f"{S}.decks.find(d => d.name === '{name}').cards.find(c => c.word === '{word}').falseFriend || null")
def load(page, path, name, lang, level):
    page.goto('about:blank'); page.goto(teacher); page.wait_for_selector('.deck'); page.click('[data-action=teacher]'); page.wait_for_selector('form[data-submit=import]', state='attached'); page.evaluate("document.querySelectorAll('details.tfold').forEach(d => { d.open = true; })")
    page.evaluate("document.querySelectorAll('details.tfold, form[data-submit=import] details').forEach(d => { d.open = true; })")
    page.fill('form[data-submit=import] input[name=name]', name); page.set_input_files('input[name=files]', path)
    page.select_option('form[data-submit=import] select[name=lang]', lang); page.select_option('form[data-submit=import] select[name=level]', level)
    page.click('form[data-submit=import] button.primary'); until(page, f"{S}.decks.some(d => d.name === '{name}')")
# Confirme toutes les notes d'un paquet, comme le fait l'enseignant en enregistrant chaque fiche, et l'écrit dans le stockage.
def confirm(page, name):
    page.evaluate(f"(async () => {{ const d = {deck(page, name)}; for (const c of d.cards) for (const f of c.falseFriend || []) f.checked = true; const st = await import('./js/store.js'), dk = await import('./js/deck.js'); await st.set('decks', {S}.decks.map(dk.serialize)); }})()")
    page.wait_for_timeout(300)
# Le contrôle est une page à part : on ouvre celle du paquet, depuis « Mes paquets ».
def home(page, name):
    page.goto('about:blank'); page.goto(teacher); page.wait_for_selector('.deck'); page.click('[data-action=teacher]'); return controle(page, name)
def friends(page): return [x for x in constats(page) if 'à confirmer' in x]

with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='fr-FR'); c.add_init_script(__import__('_outils').AUTO_WORD); page = c.new_page()
    errs = []; page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); page.on('pageerror', lambda e: errs.append(str(e)))
    N = 'Mots qui ressemblent (A2)'; F = 'form[data-submit=card]'
    val = lambda name: page.input_value(f'{F} [name={name}]')
    said = lambda: flat(page.inner_text('#app') + ' ' + ' '.join(page.locator('.toast').all_inner_texts()))

    # ---- 1. Enseignant : un paquet reçu porte des notes sur trois fiches ; aucune n'est déjà confirmée, même si le fichier le prétend.
    path = os.path.join(TMP, 'mots.json'); open(path, 'w', encoding='utf-8').write(json.dumps(FLE, ensure_ascii=False))
    load(page, path, N, 'fr', 'A2')
    assert card(page, N, 'Actuellement') == [{'lang': 'en', 'word': 'actually', 'right': 'en fait'}]
    assert card(page, N, 'Attendre') == [{'lang': 'en', 'word': 'attend', 'right': 'assister à'}, {'lang': 'es', 'word': 'atender', 'right': "s'occuper de"}]
    assert card(page, N, 'Une histoire') == [HIST]
    n = home(page, N); tips = friends(page)
    assert len(tips) == 1 and '3 fiche(s) avec un faux ami ou des mots à ne pas confondre, à confirmer.' in tips[0] and "Ouvre chaque fiche, vérifie l'encart dans un dictionnaire, puis enregistre : sans cela, les étudiants ne voient pas la note." in tips[0], tips
    assert 'Actuellement : actually → en fait (anglais)' in tips[0] and 'Attendre : atender → s\'occuper de (espagnol)' in tips[0] and 'Une histoire : history / story (anglais)' in tips[0], tips
    assert n['check'] >= 1 and [x for x in constats(page, 'check') if 'à confirmer' in x] == tips and not any('à confirmer' in x for x in constats(page, 'tip')), 'une note à confirmer est « à vérifier », ce n\'est pas un conseil facultatif'
    box = blocs(page, 'check').filter(has_text='à confirmer').first; box.scroll_into_view_if_needed(); box.screenshot(path=f'{out}/fa-1-controle-du-paquet.png')
    assert [flat(x) for x in box.locator('.ctrow b').all_inner_texts()] == ['Actuellement', 'Attendre', 'Une histoire'], 'une ligne par fiche à confirmer'

    # Un bloc, prérempli ; enregistrer confirme.
    box.locator('.ctrow', has_text='Actuellement').locator('[data-action=ct-open]').click(); page.wait_for_selector(f'{F} [data-friend]')
    assert flat(page.inner_text(f'{F} [data-friend] legend')) == 'Faux ami et mots à ne pas confondre'
    assert val('ff_lang_0') == 'en' and val('ff_word_0') == 'actually' and val('ff_right_0') == 'en fait'
    assert not page.is_checked(f'{F} [name=ff_partial_0]') and not page.is_visible(f'{F} [name=ff_other_0]') and not page.is_visible(f'{F} [name=ff_same_0]')
    assert [flat(x) for x in page.locator(f'{F} [name=ff_lang_0] option').all_inner_texts()] == ['Aucune', 'Anglais', 'Espagnol', 'Autre langue'], 'la langue du paquet n\'est pas proposée'
    assert page.locator(f'{F} [data-ffblock]').count() == 4 and page.locator(f'{F} [data-ffblock]:visible').count() == 1 and page.is_visible(f'{F} [data-action=ff-add]')
    assert 'Par exemple, pour « actuellement » : anglais, « actually », « en fait ».' in flat(page.inner_text(f'{F} [data-friend]'))
    assert page.evaluate("document.documentElement.scrollWidth") <= 390
    # Fiche ouverte depuis le contrôle : l'enregistrement y ramène, avec « Fiche enregistrée. », et la ligne réglée reste affichée.
    page.click(f'{F} button.primary'); page.wait_for_selector('.ctmsg')
    assert page.evaluate(f"{S}.view") == 'audit' and 'Fiche enregistrée.' in flat(page.inner_text('.ctmsg'))
    assert card(page, N, 'Actuellement') == [{'lang': 'en', 'word': 'actually', 'right': 'en fait', 'checked': True}]
    box = blocs(page, 'check').filter(has_text='à confirmer').first
    assert 'Réglé à l\'instant' in flat(box.locator('.ctrow.solved', has_text='Actuellement').inner_text()) and box.locator('.ctrow:not(.solved)').count() == 2
    home(page, N); tips = friends(page); assert len(tips) == 1 and '2 fiche(s)' in tips[0] and 'Actuellement :' not in tips[0], tips

    # Deux langues : deux blocs ; « Ajouter une langue » en ouvre un troisième ; un bloc incomplet reçoit un message.
    box = blocs(page, 'check').filter(has_text='à confirmer').first
    box.locator('.ctrow', has_text='Attendre').locator('[data-action=ct-open]').click(); page.wait_for_selector(f'{F} [data-friend]')
    assert page.locator(f'{F} [data-ffblock]:visible').count() == 2 and val('ff_lang_1') == 'es' and val('ff_word_1') == 'atender'
    fs = page.locator(f'{F} [data-friend]'); fs.scroll_into_view_if_needed(); fs.screenshot(path=f'{out}/fa-2-editeur-deux-langues-telephone.png')
    page.click(f'{F} [data-action=ff-add]'); page.wait_for_timeout(100); assert page.locator(f'{F} [data-ffblock]:visible').count() == 3
    page.select_option(f'{F} [name=ff_lang_2]', '+'); page.wait_for_timeout(100); assert page.is_visible(f'{F} [name=ff_other_2]')
    page.fill(f'{F} [name=ff_other_2]', 'Italien'); page.fill(f'{F} [name=ff_word_2]', 'attendere'); page.click(f'{F} button.primary'); page.wait_for_timeout(200)
    assert page.locator(F).count() == 1 and 'il manque la langue, le mot qui ressemble, ou le mot juste' in said(), 'message quand le mot juste manque'
    page.fill(f'{F} [name=ff_right_2]', 'x'); page.select_option(f'{F} [name=ff_lang_2]', 'es'); page.click(f'{F} button.primary'); page.wait_for_timeout(200)
    assert page.locator(F).count() == 1 and 'Une seule note par langue' in said(), 'message pour une langue donnée deux fois'
    page.select_option(f'{F} [name=ff_lang_2]', ''); page.fill(f'{F} [name=ff_word_2]', ''); page.fill(f'{F} [name=ff_right_2]', ''); page.click(f'{F} button.primary'); page.wait_for_selector('.ctmsg')
    assert card(page, N, 'Attendre') == [{'lang': 'en', 'word': 'attend', 'right': 'assister à', 'checked': True}, {'lang': 'es', 'word': 'atender', 'right': "s'occuper de", 'checked': True}]
    tips = friends(page); assert len(tips) == 1 and '1 fiche(s)' in tips[0] and 'Attendre :' not in tips[0] and 'Une histoire :' in tips[0], tips
    retour(page); editeur(page, N)      # la suite se joue depuis la liste des fiches

    # Deux mots qui ont parfois le même sens : la case montre les deux sens et cache le mot juste.
    page.locator('.cardrow[data-action=card]', has_text='histoire').click(); page.wait_for_selector(f'{F} [data-friend]')
    assert page.is_checked(f'{F} [name=ff_partial_0]') and not page.is_visible(f'{F} [name=ff_right_0]')
    assert val('ff_same_0') == "L'Histoire" and val('ff_sense_0') == 'Une histoire (pour enfants, par exemple)' and val('ff_alt_0') == 'story'
    assert 'Par exemple, pour « une histoire »' in flat(page.inner_text(f'{F} [data-ffparts]'))
    assert page.evaluate("document.documentElement.scrollWidth") <= 390
    assert 'pour « actuellement »' not in flat(page.inner_text(f'{F} [data-friend]')), 'un seul exemple à la fois'
    page.wait_for_selector('.toast', state='detached', timeout=8000)      # le message de la fiche précédente ne doit pas couvrir la capture
    fs = page.locator(f'{F} [data-friend]'); fs.scroll_into_view_if_needed(); fs.screenshot(path=f'{out}/fa-2-editeur-deux-sens-telephone.png')
    page.uncheck(f'{F} [name=ff_partial_0]'); page.wait_for_timeout(100); assert page.is_visible(f'{F} [name=ff_right_0]') and not page.is_visible(f'{F} [name=ff_same_0]')
    page.click(f'{F} button.primary'); page.wait_for_timeout(200); assert page.locator(F).count() == 1 and 'il manque' in said(), 'sans la case, le mot juste est exigé'
    page.check(f'{F} [name=ff_partial_0]'); page.fill(f'{F} [name=ff_alt_0]', ''); page.click(f'{F} button.primary'); page.wait_for_timeout(200)
    assert page.locator(F).count() == 1 and 'il manque' in said(), 'avec la case, l\'autre mot est exigé'
    page.fill(f'{F} [name=ff_alt_0]', 'story'); page.click(f'{F} button.primary'); page.wait_for_selector('.cardlist')
    assert card(page, N, 'Une histoire') == [{**HIST, 'checked': True}]
    page.locator('.cardrow[data-action=card]', has_text='café').click(); page.wait_for_selector(f'{F} [data-friend]')
    assert val('ff_lang_0') == '' and val('ff_word_0') == ''
    page.click(f'{F} button.primary'); page.wait_for_selector('.cardlist'); assert card(page, N, 'Un café') is None
    n = home(page, N); assert friends(page) == [], 'tout est confirmé : plus d\'alerte'
    # Le fichier donné aux étudiants garde les notes, en liste.
    exported = page.evaluate(f"import('./js/deck.js').then(m => JSON.parse(m.deckToJSON({deck(page, N)})).cards.map(c => c.falseFriend || null))")
    assert exported[0] == [{'lang': 'en', 'word': 'actually', 'right': 'en fait', 'checked': True}] and len(exported[2]) == 2 and exported[4] is None, exported

    # L'éditeur sur un grand écran (capture).
    w = c.new_page(); w.set_viewport_size({'width': 1280, 'height': 900})      # même contexte : les paquets sont dans le stockage du navigateur
    w.goto(teacher); w.wait_for_selector('.deck'); w.click('[data-action=teacher]'); w.wait_for_selector('.decklist')
    did = w.evaluate(f"{deck(w, N)}.id"); w.click(f'.decklist [data-action=edit][data-id="{did}"]'); w.wait_for_selector('.cardlist')
    w.locator('.cardrow[data-action=card]', has_text='Attendre').click(); w.wait_for_selector(f'{F} [data-friend]')
    fs = w.locator(f'{F} [data-friend]'); fs.scroll_into_view_if_needed(); w.screenshot(path=f'{out}/fa-2-editeur-ordinateur.png'); w.close()

    # ---- 2. Étudiant : « Autres langues que je parle », une fois, avec les seules langues du paquet.
    page.goto('about:blank'); page.goto(url); page.wait_for_selector('.deck')
    assert page.evaluate(f"{S}.langs.length + {S}.langsAsked.length") == 0
    did = page.evaluate(f"{deck(page, N)}.id"); page.click(f'[data-action=start][data-id="{did}"]'); page.wait_for_selector('[data-action=lang-go]')
    assert flat(page.inner_text('#app h1')) == 'Autres langues que je parle' and flat(page.inner_text('#app .banner.say')) == 'Elles aident à comparer les mots.'
    assert [flat(x) for x in page.locator('[data-action=lang-pick]').all_inner_texts()] == ['English', 'Español'], 'chaque langue dans la langue elle-même (décision du 3 décembre)'
    assert page.eval_on_selector_all('[data-action=lang-pick]', 'els => els.map(e => e.lang)') == ['en', 'es']
    assert flat(page.inner_text('[data-action=lang-none]')) == 'Autre' and page.get_attribute('[data-action=lang-none]', 'aria-pressed') == 'false'
    assert page.eval_on_selector_all('[data-action=lang-pick]', 'els => els.map(e => e.getAttribute("aria-pressed"))') == ['false', 'false']
    words = len(flat(page.inner_text('#app')).split()); assert words <= 25, f'écran des langues : {words} mots'
    assert not re.search(r'faux ami', flat(page.inner_text('#app')), re.I)
    left = page.evaluate("['h1', '.banner.say', '.placelist', '[data-action=lang-go]'].map(q => Math.round(document.querySelector('#app ' + q).getBoundingClientRect().left))")
    assert len(set(left)) == 1, f'règle B : un seul bord pour le titre, l\'encart, les langues et le bouton ({left})'
    assert page.evaluate("(() => { const b = document.querySelector('[data-action=lang-go]').getBoundingClientRect(), a = document.querySelector('#app .banner.say').getBoundingClientRect(); return Math.abs(b.width - a.width) < 2; })()"), 'bouton principal en pleine largeur'
    assert page.evaluate("document.documentElement.scrollWidth") <= 390
    # Revenir à l'accueil ne vaut pas réponse : la question revient.
    page.click('[data-action=home]'); page.wait_for_selector('.deck'); assert page.evaluate(f"{S}.langsAsked.length") == 0
    page.click(f'[data-action=start][data-id="{did}"]'); page.wait_for_selector('[data-action=lang-go]')
    page.locator('[data-action=lang-pick]', has_text='English').click(); page.wait_for_timeout(100)
    assert page.eval_on_selector_all('[data-action=lang-pick]', 'els => els.map(e => e.getAttribute("aria-pressed"))') == ['true', 'false']
    page.screenshot(path=f'{out}/fa-3-autres-langues.png')
    page.locator('[data-action=lang-pick]', has_text='Español').click(); page.click('[data-action=lang-none]'); page.wait_for_timeout(100)
    assert page.eval_on_selector_all('#app .placelist button', 'els => els.map(e => e.getAttribute("aria-pressed"))') == ['true', 'true', 'true']
    page.screenshot(path=f'{out}/fa-3b-autre.png')
    page.locator('[data-action=lang-pick]', has_text='Español').click(); page.wait_for_timeout(100)
    page.click('[data-action=lang-go]'); until(page, f"!!{S}.session && !!window.__pachynapse.step")
    assert page.evaluate(f"[{S}.langs, {S}.langsAsked, {S}.langsOther]") == [['en'], ['en', 'es'], True], '« Autre » gardé, sans langue ajoutée'

    # « En fait » attend encore une question : la ligne, qui le contient, n'est pas montrée.
    assert page.evaluate(QUEUE, ['En fait']) == 1
    page.evaluate(INTRO, 'Actuellement'); page.wait_for_selector('.intro'); assert page.locator('.ffnote').count() == 0
    assert page.evaluate(QUEUE, ['Un café']) == 1
    page.evaluate(INTRO, 'Actuellement'); page.wait_for_selector('.intro details.ffnote')
    # Le signe seul : la fiche reste courte, le mot qui ressemble n'est pas encore écrit.
    assert not page.is_visible('.intro .ffnote p') and 'actually' not in flat(page.inner_text('.intro'))
    assert page.get_attribute('.intro .ffnote svg', 'aria-label') == 'Attention' and page.get_attribute('.intro .ffnote svg', 'role') == 'img'
    box = page.eval_on_selector('.intro details.ffnote > summary', 'e => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }'); assert box[0] >= 44 and box[1] >= 44, f'le signe se touche : {box}'
    assert flat(page.inner_text('.intro details.ffnote > summary')) == "Compare avec l'anglais", 'trois mots disent ce que le signe ouvre (décision du 2 décembre)'
    words = len(flat(page.inner_text('.intro')).split()); print('fiche de découverte, signe et trois mots :', words, 'mots'); assert words <= 28, f'fiche de découverte, signe replié : {words} mots'
    left = page.evaluate("['.def', 'details.ffnote > summary'].map(q => Math.round(document.querySelector('.intro ' + q).getBoundingClientRect().left))"); assert left[0] == left[1], f'règle B : le signe sur le même bord que le sens ({left})'
    page.screenshot(path=f'{out}/fa-4-decouverte-signe.png')
    page.focus('.intro details.ffnote > summary'); page.keyboard.press('Enter'); page.wait_for_selector('.intro details.ffnote[open] p')      # au clavier aussi
    note = flat(page.inner_text('.intro .ffnote p')); assert note == 'En anglais, « actually » se traduit par « en fait ».', note
    assert page.get_attribute('.intro .ffnote span[lang]', 'lang') == 'en' and page.get_attribute('.intro .ffnote b', 'lang') == 'fr'
    assert not re.search(r'faux ami', flat(page.inner_text('#app')), re.I), 'l\'étudiant ne lit jamais « faux ami »'
    left = page.evaluate("[...document.querySelectorAll('.intro .def, .intro .ffnote p')].map(e => Math.round(e.getBoundingClientRect().left))")
    assert left[0] == left[1], f'règle B : la ligne sur le même bord que le sens ({left})'
    assert page.evaluate("document.documentElement.scrollWidth") <= 390
    page.screenshot(path=f'{out}/fa-4-decouverte.png')
    # Deux langues sur la fiche, une seule cochée : une seule ligne.
    page.evaluate(INTRO, 'Attendre'); unfold(page)
    assert [flat(x) for x in page.locator('.intro .ffnote p').all_inner_texts()] == ['En anglais, « attend » se traduit par « assister à ».']
    # Deux mots qui ont parfois le même sens : deux lignes, une par sens du mot de la fiche.
    page.evaluate(INTRO, 'Une histoire'); unfold(page)
    note = flat(page.inner_text('.intro .ffnote p')); assert note == "« L'Histoire » se dit « history » en anglais. « Une histoire » (pour enfants, par exemple) se dit « story ».", note
    assert page.locator('.intro .ffnote br').count() == 1 and page.locator('.intro .ffnote svg').count() == 1
    assert page.evaluate("document.documentElement.scrollWidth") <= 390
    page.screenshot(path=f'{out}/fa-4-decouverte-deux-sens.png')
    page.evaluate(INTRO, 'Un café'); page.wait_for_selector('.intro'); assert page.locator('.ffnote').count() == 0
    # Pendant une question : rien. Après une erreur : la ligne, dans la fiche.
    assert page.evaluate(FORCE, ['Actuellement', 'type']) == 'type'; page.wait_for_selector('input[name=answer], .typed input')
    assert page.locator('.ffnote').count() == 0 and 'actually' not in flat(page.inner_text('#app')), 'la question ne montre pas le mot qui ressemble'
    page.fill('.typed input', 'zzzz'); page.keyboard.press('Enter'); page.wait_for_timeout(200)
    if not page.evaluate(f"!!{S}.feedback"): page.fill('.typed input', 'zzzz'); page.keyboard.press('Enter')
    page.wait_for_selector('.feedback.miss .fiche details.ffnote')
    assert page.locator('.feedback.miss p.ffnote').count() == 0 and not page.is_visible('.feedback.miss details.ffnote p'), 'erreur sans rapport : le signe replié, pas la ligne'
    assert flat(page.inner_text('.feedback.miss details.ffnote > summary')) == "Compare avec l'anglais"
    page.screenshot(path=f'{out}/fa-5-retour-sans-confusion.png', full_page=True)
    def wrong(word, typed):
        assert page.evaluate(FORCE, [word, 'type']) == 'type'; page.wait_for_selector('.typed input')
        page.fill('.typed input', typed); page.keyboard.press('Enter'); page.wait_for_timeout(200)
        if not page.evaluate(f"!!{S}.feedback"): page.fill('.typed input', typed); page.keyboard.press('Enter')
        page.wait_for_selector('.feedback.miss .fiche')
    # Le mot qui ressemble, écrit sur la fiche qui porte la note : la ligne entière.
    wrong('Actuellement', 'Actually'); page.wait_for_selector('.feedback.miss p.ffnote')
    assert flat(page.inner_text('.feedback.miss p.ffnote')) == 'En anglais, « actually » se traduit par « en fait ».'
    # On demande « en fait », l'étudiant écrit « actuellement » : la note de « Actuellement », en entier, sur la fiche du mot juste.
    wrong('En fait', 'actuellement'); page.wait_for_selector('.feedback.miss p.ffnote')
    assert flat(page.inner_text('.feedback.miss p.ffnote')) == 'En anglais, « actually » se traduit par « en fait ».' and page.locator('.feedback.miss details.ffnote').count() == 0
    left = page.evaluate("[...document.querySelectorAll('.feedback.miss .fichedef, .feedback.miss p.ffnote')].map(e => Math.round(e.getBoundingClientRect().left))"); assert left[0] == left[1], f'règle B ({left})'
    page.screenshot(path=f'{out}/fa-5-retour-apres-confusion.png', full_page=True)
    # Une autre erreur sur « En fait » : rien (cette fiche ne porte pas de note).
    wrong('En fait', 'zzzz'); assert page.locator('.feedback.miss .ffnote').count() == 0
    wrong('En fait', 'ctuellement'); assert page.locator('.feedback.miss .ffnote').count() == 0, 'un début de mot n\'est pas un article : « ctuellement » n\'est pas « actuellement »'
    wrong('En fait', "l'actuellement"); page.wait_for_selector('.feedback.miss p.ffnote')      # un article devant le mot ne cache pas la confusion

    # Le réglage : les langues déjà demandées, à cocher ou décocher ; gardé sur l'appareil.
    page.goto('about:blank'); page.goto(url); page.wait_for_selector('.deck')
    assert page.evaluate(f"[{S}.langs, {S}.langsAsked]") == [['en'], ['en', 'es']], 'la réponse est gardée sur l\'appareil'
    page.evaluate("document.querySelector('details.settings[data-k=set]').open = true"); page.wait_for_timeout(100)
    assert 'Autres langues que je parle' in flat(page.inner_text('details.settings[data-k=set]'))
    assert page.eval_on_selector_all('[data-action=lang-set]', 'els => els.map(e => [e.textContent.trim(), e.getAttribute("aria-pressed")])') == [['English', 'true'], ['Español', 'false']]
    assert page.get_attribute('[data-action=lang-other]', 'aria-pressed') == 'true', '« Autre » retrouvé dans les réglages'
    page.locator('[data-action=lang-set]', has_text='Español').click(); page.wait_for_timeout(200)
    assert page.evaluate(f"{S}.langs") == ['en', 'es']
    page.click('[data-action=lang-other]'); page.wait_for_timeout(200); assert page.evaluate(f"{S}.langsOther") is False
    page.click('[data-action=lang-other]'); page.wait_for_timeout(200); assert page.evaluate(f"{S}.langsOther") is True
    row = page.locator('details.settings[data-k=set]'); row.scroll_into_view_if_needed(); row.screenshot(path=f'{out}/fa-6-reglages.png')
    assert page.evaluate("document.documentElement.scrollWidth") <= 390
    # Le paquet ne redemande rien ; les deux langues donnent deux lignes.
    page.click(f'[data-action=start][data-id="{did}"]'); until(page, f"!!{S}.session && !!window.__pachynapse.step")
    assert page.evaluate(QUEUE, ['Un café']) == 1
    page.evaluate(INTRO, 'Attendre'); unfold(page)
    assert [flat(x) for x in page.locator('.intro .ffnote p').all_inner_texts()] == ['En anglais, « attend » se traduit par « assister à ».', "En espagnol, « atender » se traduit par « s'occuper de »."] and page.locator('.intro .ffnote svg').count() == 1
    page.screenshot(path=f'{out}/fa-4-decouverte-deux-langues.png')

    # ---- 3. Un autre paquet ne demande que sa langue nouvelle ; le mot qui ressemble n'est jamais une proposition.
    path = os.path.join(TMP, 'adverbs.csv'); open(path, 'w', encoding='utf-8').write(EN)
    load(page, path, 'Adverbs (A2)', 'en', 'A2')
    assert card(page, 'Adverbs (A2)', 'actually') == [{'lang': 'fr', 'word': 'actuellement', 'right': 'currently'}]
    # Tant que l'enseignant n'a pas confirmé la note, l'étudiant ne voit ni la question des langues, ni la note (décision du 2 décembre).
    page.goto('about:blank'); page.goto(url); page.wait_for_selector('.deck'); page.evaluate(f"{S}.help = 'fr'")
    did = page.evaluate(f"{deck(page, 'Adverbs (A2)')}.id"); page.click(f'[data-action=start][data-id="{did}"]'); until(page, f"!!{S}.session && !!window.__pachynapse.step")
    assert page.locator('[data-action=lang-go]').count() == 0, 'note non confirmée : la langue n\'est pas demandée'
    page.evaluate(INTRO, 'actually'); page.wait_for_selector('.intro'); assert page.locator('.ffnote').count() == 0, 'note non confirmée : pas montrée'
    confirm(page, 'Adverbs (A2)')
    page.goto('about:blank'); page.goto(url); page.wait_for_selector('.deck'); page.evaluate(f"{S}.help = 'fr'")
    did = page.evaluate(f"{deck(page, 'Adverbs (A2)')}.id"); page.click(f'[data-action=start][data-id="{did}"]'); page.wait_for_selector('[data-action=lang-go]')
    assert page.eval_on_selector_all('[data-action=lang-pick]', 'els => els.map(e => [e.textContent.trim(), e.getAttribute("aria-pressed")])') == [['Français', 'true']], 'seule la langue nouvelle ; la langue des traductions est cochée d\'avance'
    # « Autre » (2 décembre) : se coche avec les langues, sans rien décocher, et n'ajoute aucune langue.
    PRESSED = "[...document.querySelectorAll('#app .placelist button')].map(e => [e.textContent.trim(), e.getAttribute('aria-pressed')])"
    assert page.evaluate(PRESSED) == [['Français', 'true'], ['Autre', 'true']], '« Autre » déjà répondu : coché d\'avance'
    page.click('[data-action=lang-none]'); page.wait_for_timeout(100)
    assert page.evaluate(PRESSED) == [['Français', 'true'], ['Autre', 'false']]
    page.click('[data-action=lang-none]'); page.wait_for_timeout(100)
    assert page.evaluate(PRESSED) == [['Français', 'true'], ['Autre', 'true']]
    page.click('[data-action=lang-go]'); until(page, f"!!{S}.session && !!window.__pachynapse.step")
    assert page.evaluate(f"[{S}.langs, {S}.langsAsked]") == [['en', 'es', 'fr'], ['en', 'es', 'fr']]
    assert page.evaluate(QUEUE, ['often']) == 1
    for _ in range(6):
        assert page.evaluate(FORCE, ['actually', 'qcm']) == 'qcm'; page.wait_for_selector('.options .option')
        opts = [re.sub(r'^\d+\s*', '', flat(x)) for x in page.locator('.options .option').all_inner_texts()]
        assert 'actuellement' not in opts and len(opts) == len(set(opts)), opts
        assert page.locator('.ffnote').count() == 0
    page.evaluate(INTRO, 'actually'); unfold(page)
    assert flat(page.inner_text('.intro .ffnote p')) == 'En français, « actuellement » se traduit par « currently ».'

    # ---- 4. Paquet à jours conseillés : la question vient avant le positionnement ; une langue écrite par l'enseignant garde son nom.
    PLAN = {"pachynapse": 1, "name": "Avec un plan (A2)", "lang": "fr", "level": "A2", "days": 6, "cards": [
      {"word": "Une caméra", "definition": "Appareil qui filme.", "pos": "nom", "gender": "f", "examples": ["Elle filme avec une [caméra].", "La [caméra] est neuve."], "falseFriend": [{"lang": "Italien", "word": "camera", "right": "une chambre"}]},
      {"word": "Un stylo", "definition": "Objet pour écrire.", "pos": "nom", "gender": "m", "examples": ["J'écris avec un [stylo].", "Ce [stylo] est bleu."]},
      {"word": "Un cahier", "definition": "Feuilles reliées pour écrire.", "pos": "nom", "gender": "m", "examples": ["J'ouvre mon [cahier].", "Ce [cahier] est plein."]}]}
    path = os.path.join(TMP, 'plan.json'); open(path, 'w', encoding='utf-8').write(json.dumps(PLAN, ensure_ascii=False))
    load(page, path, 'Avec un plan (A2)', 'fr', 'A2'); confirm(page, 'Avec un plan (A2)')
    page.goto('about:blank'); page.goto(url); page.wait_for_selector('.deck')
    did = page.evaluate(f"{deck(page, 'Avec un plan (A2)')}.id"); page.click(f'[data-action=place][data-id="{did}"]'); page.wait_for_selector('[data-action=lang-go]')
    assert page.eval_on_selector_all('[data-action=lang-pick]', 'els => els.map(e => [e.textContent.trim(), e.getAttribute("aria-pressed")])') == [['Italien', 'false']]
    assert page.get_attribute('[data-action=lang-none]', 'aria-pressed') == 'true', '« Autre » déjà répondu : coché d\'avance'
    page.click('[data-action=lang-go]'); until(page, f"{S}.view === 'place'"); page.wait_for_selector('.placelist [data-action=place-pick]')
    assert page.evaluate(f"[{S}.langs, {S}.langsAsked]") == [['en', 'es', 'fr'], ['en', 'es', 'fr', 'italien']], 'non cochée : demandée une fois, jamais parlée'
    page.wait_for_timeout(500)      # l'écriture des réglages dans le stockage du navigateur n'est pas instantanée : on la laisse finir avant de recharger
    page.goto('about:blank'); page.goto(url); page.wait_for_selector('.deck'); page.click(f'[data-action=place][data-id="{did}"]'); until(page, f"{S}.view === 'place'")
    assert page.locator('[data-action=lang-go]').count() == 0, 'la question ne revient pas'

    # ---- 5. Relecture de cybersécurité (2 décembre) : la question ne tourne jamais en rond, même avec trop de langues.
    L25 = ['langue ' + x for x in 'abcdefghijklmnopqrstuvwxy']
    MANY = {"pachynapse": 1, "name": "Trop de langues (A2)", "lang": "fr", "level": "A2", "cards": [
      {"word": "mot" + 'abcdefghijklmnopqrstuvwxy'[i], "definition": "Sens numéro " + 'abcdefghijklmnopqrstuvwxy'[i] + ".", "pos": "nom", "gender": "m", "examples": ["Voici [mot" + 'abcdefghijklmnopqrstuvwxy'[i] + "]."], "falseFriend": [{"lang": l, "word": "x", "right": "y"}]} for i, l in enumerate(L25)]}
    path = os.path.join(TMP, 'many.json'); open(path, 'w', encoding='utf-8').write(json.dumps(MANY, ensure_ascii=False))
    load(page, path, 'Trop de langues (A2)', 'fr', 'A2'); confirm(page, 'Trop de langues (A2)')
    page.goto('about:blank'); page.goto(url); page.wait_for_selector('.deck')
    page.evaluate(f"{S}.langsAsked = Array.from({{ length: 20 }}, (_, i) => 'vue ' + 'abcdefghijklmnopqrst'[i])")      # la liste des langues déjà vues est pleine
    did = page.evaluate(f"{deck(page, 'Trop de langues (A2)')}.id"); page.click(f'[data-action=start][data-id="{did}"]'); page.wait_for_selector('[data-action=lang-go]')
    assert page.locator('[data-action=lang-pick]').count() == 10 and page.locator('[data-action=lang-pick]').all_inner_texts()[:2] == ['English', 'Español'], 'huit langues du paquet au plus, après l\'anglais et l\'espagnol, toujours proposés (3 décembre)'
    assert page.evaluate("document.activeElement && document.activeElement.tagName") == 'H1', 'le titre reçoit le focus'
    page.click('[data-action=lang-go]'); until(page, f"!!{S}.session && !!window.__pachynapse.step")
    assert page.locator('[data-action=lang-go]').count() == 0, 'la séance s\'ouvre : la question n\'est pas reposée'
    asked = page.evaluate(f"{S}.langsAsked"); assert len(asked) == 30 and asked[-10:] == ['en', 'es'] + L25[:8], asked
    assert len(page.evaluate(f"{deck(page, 'Trop de langues (A2)')}.cards.filter(c => c.falseFriend)")) == 25, 'rien n\'est retiré du paquet'
    page.wait_for_timeout(500); page.goto('about:blank'); page.goto(url); page.wait_for_selector('.deck')
    page.click(f'[data-action=start][data-id="{did}"]'); until(page, f"!!{S}.session && !!window.__pachynapse.step")
    assert page.locator('[data-action=lang-go]').count() == 0, 'ni au rechargement'

    # ---- 6. Un fichier reçu par l'enseignant ne se confirme pas lui-même ; une note déjà confirmée ici le reste, sauf si le mot de la fiche a changé.
    page.goto('about:blank'); page.goto(teacher); page.wait_for_selector('.deck')
    again = page.evaluate(f"import('./js/deck.js').then(m => JSON.parse(m.deckToJSON({deck(page, N)})))")
    assert all('id' in c for c in again['cards']), 'le fichier exporté porte les identifiants des fiches'
    for c in again['cards']:
        if c['word'] == 'Une histoire': c['word'] = 'La géographie'; c['examples'] = ['J\'aime la [géographie].', 'La [géographie] est au programme.']
    path = os.path.join(TMP, 'encore.json'); open(path, 'w', encoding='utf-8').write(json.dumps(again, ensure_ascii=False))
    load(page, path, N, 'fr', 'A2'); until(page, f"{deck(page, N)}.cards.some(c => c.word === 'La géographie')")
    assert card(page, N, 'Actuellement') == [{'lang': 'en', 'word': 'actually', 'right': 'en fait', 'checked': True}], 'même fiche, même note : la confirmation est gardée'
    assert card(page, N, 'La géographie') == [HIST], 'le mot a changé : la note est à confirmer de nouveau'

    assert not errs, errs
    b.close()
print('Parcours « Faux amis et mots à ne pas confondre » : réussi.')
