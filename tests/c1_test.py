# Parcours du sous-lot C1 (« Catégories : les types et leurs noms ») et du correctif des rappels :
#   python3 tests/c1_test.py <url de index.html> <dossier de captures>
#   1. Rappels : le choix du moment, dans « Ton plan », ne règle que l'heure ; les jours cochés dans « Rappels » restent, et la
#      phrase « Noté… » dit ce qui est enregistré.
#   2. Fiche de découverte : l'étiquette « Aussi auxiliaire ».
#   3. Éditeur de fiche : sélecteur en trois blocs, catégories de la langue seulement, case « aussi auxiliaire ».
#   4. « Classer les mots » : aide « Les catégories, avec un exemple », aucune catégorie choisie par défaut, suggestions.
import sys, re, os, tempfile
from playwright.sync_api import sync_playwright

url, out = sys.argv[1], sys.argv[2]
teacher = url.replace('index.html', 'enseignant.html') + '#accueil'
S = 'window.__pachynapse.state'
flat = lambda x: re.sub(r'\s+', ' ', re.sub(r'[  ]', ' ', (x or '').replace('’', "'"))).strip()

CSV = """Word;Definition;Traduction FR;Example 1;Example 2
To turn something on;To make a machine start working.;Allumer;Can you turn the light on?;Turn on the radio, please.
To turn something off;To make a machine stop working.;Éteindre;Please turn off your phone.;He turned the TV off.
To put up with someone;To accept someone unpleasant without complaining.;Supporter quelqu'un;I can't put up with him any more.;She puts up with the noise.
To look after someone;To take care of someone.;S'occuper de quelqu'un;She looks after her little brother.;Who looks after the dog?
To hand in;To give a piece of work to a teacher.;Rendre;Please hand in your report.;She handed in her essay.
A deadline;The latest date by which something must be finished.;Une date limite;The deadline is Friday.;We missed the deadline.
Better late than never.;It is better to do something late than not at all.;Mieux vaut tard que jamais.;You are here at last: better late than never.;Better late than never, she said.
"""

with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='fr-FR'); c.add_init_script(__import__('_outils').AUTO_WORD); page = c.new_page()
    errs = []; page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); page.on('pageerror', lambda e: errs.append(str(e)))

    # ---- 1. Rappels : une seule vérité, et un seul endroit dès qu'une liste a un plan (lot « Accueil et plan »).
    page.goto(url); page.wait_for_selector('.deck')
    assert page.locator('details[data-k=rem]').count() == 0, 'avec un plan, le volet de l’accueil disparaît'
    page.click('.deck [data-action=place]'); page.wait_for_selector('.placelist'); page.click('[data-action=place-skip]'); page.wait_for_selector('.paces')
    assert page.locator('.moment .days [data-action=rem-day]').count() == 7, 'sept pastilles de jours dans « Ton plan »'
    assert page.locator('.moment .days [data-action=rem-day][aria-pressed=true]').count() == 7, 'avec un plan : les sept jours cochés'
    assert 'Conseillé avec ton plan' not in page.inner_text('.moment'), 'sept jours cochés : aucun conseil à l’écran'
    assert page.input_value('.moment #remtime') == '18:00' and page.locator('.moment [data-action=remind]').count() == 1 and not page.locator('[data-action=moment]').count()
    page.fill('.moment #remtime', '21:15'); page.dispatch_event('.moment #remtime', 'change')
    assert page.evaluate(f"{S}.remind.time") == '21:15', 'toute heure se règle, comme dans l’ancien volet'
    page.locator('.moment').screenshot(path=f'{out}/c1-1-moment-chaque-jour.png')
    page.click('.moment .days [data-v=SA]'); page.click('.moment .days [data-v=SU]')
    assert page.evaluate(f"{S}.remind.days") == ['MO', 'TU', 'WE', 'TH', 'FR'] and page.input_value('.moment #remtime') == '21:15', 'cocher un jour ne touche pas à l’heure'
    assert page.evaluate("document.activeElement?.dataset.v") == 'SU', 'la touche active reste sur le jour touché'
    assert 'Conseillé avec ton plan : chaque jour.' in flat(page.inner_text('.moment')) and 'Noté' not in page.inner_text('.moment') and 'Rappels' not in page.inner_text('.moment')
    page.locator('.moment').screenshot(path=f'{out}/c1-1-moment-jours-coches.png')
    with page.expect_download() as dl: page.click('.moment [data-action=remind]')
    ics = open(dl.value.path(), encoding='utf-8').read(); assert 'T211500' in ics and 'BYDAY=MO,TU,WE,TH,FR' in ics, ics[:400]
    page.goto('about:blank'); page.goto(url); page.wait_for_selector('.deck')
    page.click('.deck [data-action=place]'); page.wait_for_selector('.placelist'); page.click('[data-action=place-skip]'); page.wait_for_selector('.paces')
    assert page.input_value('.moment #remtime') == '21:15' and page.locator('.moment .days [aria-pressed=true]').count() == 5, 'heure et jours retrouvés au rechargement'

    # ---- 2. Fiche de découverte : « Aussi auxiliaire ».
    page.click('[data-action=pace][data-pace=mid]'); page.wait_for_selector('.intro')
    assert page.locator('.intro .chips .chip', has_text='Aussi').count() == 0
    page.evaluate("(() => { window.__pachynapse.step.card.pos = 'verbe (aussi auxiliaire)'; window.__pachynapse.rerender(); })()")
    assert flat(page.locator('.intro .chips .chip:not(.theme)').first.inner_text()) == 'Aussi auxiliaire'
    page.screenshot(path=f'{out}/c1-2-aussi-auxiliaire.png')
    page.evaluate("(() => { window.__pachynapse.step.card.pos = 'auxiliaire (aussi verbe)'; window.__pachynapse.rerender(); })()")
    assert flat(page.locator('.intro .chips .chip:not(.theme)').first.inner_text()) == 'Aussi verbe'

    # ---- 3. Éditeur de fiche (paquet de français).
    page.goto(teacher); page.wait_for_selector('.deck'); page.click('[data-action=teacher]'); page.wait_for_selector('.decklist [data-action=edit]')
    page.locator('.decklist [data-action=edit]').first.click(); page.wait_for_selector('.cardlist')
    page.locator('.cardrow[data-action=card]').first.click(); page.wait_for_selector('form[data-submit=card] select[name=pos]')
    sel = page.locator('select[name=pos]')
    assert [flat(x) for x in sel.locator('optgroup').evaluate_all("els => els.map(e => e.label)")] == ['Un mot', 'Verbes et auxiliaires', 'Plusieurs mots']
    values = sel.locator('option').evaluate_all("els => els.map(e => e.value)")
    assert 'verbe pronominal' in values and 'auxiliaire' in values and 'proverbe' in values and 'verbe prépositionnel' in values and 'modal' not in values and 'verbe à particule' not in values and 'collocation' not in values and len([v for v in values if v]) == 17, values
    labels = [flat(x) for x in sel.locator('optgroup option').all_inner_texts()]
    assert all(x[0] == x[0].upper() for x in labels) and 'Adjectif ou nom + préposition (fier de quelque chose)' in labels and 'Proverbe ou dicton (Mieux vaut tard que jamais.)' in labels and 'Phrase toute faite (À tes souhaits !)' in labels and 'Verbe prépositionnel (penser à quelqu\'un)' in labels and 'Collocations / idioms / expressions (poser une question, tomber dans les pommes)' in labels, labels
    assert all('(' in x and x.endswith(')') for x in labels), ('chaque catégorie porte son exemple entre parenthèses', labels)
    also = page.locator('label[data-also]')
    sel.select_option('nom'); assert not also.is_visible(), 'un nom : pas de case « aussi… »'
    sel.select_option('auxiliaire'); assert also.is_visible() and flat(also.inner_text()) == 'Ce mot est aussi un verbe'
    sel.select_option('verbe'); assert also.is_visible() and flat(also.inner_text()) == 'Ce verbe est aussi un auxiliaire'
    assert not also.locator('input').is_checked(); also.locator('input').check()
    page.locator('form[data-submit=card]').screenshot(path=f'{out}/c1-3-editeur.png')
    cid = page.evaluate(f"{S}.cardId")
    page.click('form[data-submit=card] button.primary'); page.wait_for_selector('.cardlist')
    assert page.evaluate(f"{S}.decks[0].byId[{cid!r}].pos") == 'verbe (aussi auxiliaire)'
    page.locator(f'.cardrow[data-action=card][data-id="{cid}"]').click(); page.wait_for_selector('select[name=pos]')
    assert page.input_value('select[name=pos]') == 'verbe' and page.locator('label[data-also] input').is_checked(), 'la fiche rouverte garde sa double nature'

    # ---- 4. « Classer les mots » (paquet d'anglais sans catégories).
    path = os.path.join(tempfile.mkdtemp(), 'verbs.csv'); open(path, 'w', encoding='utf-8').write(CSV)
    page.goto('about:blank'); page.goto(teacher); page.wait_for_selector('.deck'); page.click('[data-action=teacher]'); page.wait_for_selector('form[data-submit=import]', state='attached'); page.evaluate("document.querySelectorAll('details.tfold').forEach(d => { d.open = true; })")      # même adresse : sans ce détour, la page ne serait pas rechargée
    page.evaluate("document.querySelectorAll('details.tfold, form[data-submit=import] details').forEach(d => { d.open = true; })")
    page.fill('form[data-submit=import] input[name=name]', 'Phrasal verbs'); page.set_input_files('input[name=files]', path)
    page.select_option('form[data-submit=import] select[name=lang]', 'en'); page.select_option('form[data-submit=import] select[name=level]', 'B1')
    page.click('form[data-submit=import] button.primary'); page.wait_for_selector('.banner.warn [data-action=sort]')
    page.locator('.banner.warn [data-action=sort]').first.click(); page.wait_for_selector('.sortgroup')
    groups = [flat(x) for x in page.locator('section[data-sort=kind] > fieldset.sortgroup legend').all_inner_texts()]
    assert any(g.startswith('Suggestion : prepositional & phrasal verbs · 4') for g in groups), groups
    help_ = page.locator('details.kindhelp'); assert flat(help_.locator('summary').inner_text()) == 'Les catégories, avec un exemple' and not help_.evaluate('e => e.open')
    help_.locator('summary').click()
    names = [flat(x) for x in help_.locator('dt').all_inner_texts()]
    assert len(names) == 17 and 'Prepositional & phrasal verbs' in names and 'Collocations / idioms / expressions' in names and 'Phrase toute faite' in names and 'Auxiliaire modal' in names and 'Verbe pronominal' not in names and 'Verbe à particule' not in names, names
    assert [flat(x) for x in help_.locator('h3').all_inner_texts()] == ['Un mot', 'Verbes et auxiliaires', 'Plusieurs mots']
    exs = [flat(x) for x in help_.locator('dd.ex').all_inner_texts()]
    assert 'to look after someone, to turn something on' in exs and 'Better late than never.' in exs and 'a boat, a deadline, left luggage' in exs and len(exs) == 17, exs
    assert help_.locator('dd.ex').first.get_attribute('lang') == 'en'
    page.screenshot(path=f'{out}/c1-4-classer-aide.png', full_page=True)
    assert page.input_value('select[data-sortkind]') == '', 'aucune catégorie choisie par défaut'
    page.locator('section[data-sort=kind] input[name=pick]').first.check(); page.click('[data-action=sort-move]'); page.wait_for_selector('.toast')
    assert flat(page.inner_text('.toast')) == 'Choisis d\'abord une catégorie.', page.inner_text('.toast')
    assert page.evaluate(f"{S}.decks.find(d => d.name.startsWith('Phrasal')).cards.every(c => !c.pos)"), 'rien n’est rangé sans choix'
    page.locator('fieldset.sortgroup', has_text='Suggestion : prepositional & phrasal verbs').locator('[data-action=sort-confirm]').click(); page.wait_for_timeout(120)
    got = page.evaluate(f"{S}.decks.find(d => d.name.startsWith('Phrasal')).cards.filter(c => c.pos === 'verbe prépositionnel').map(c => [c.word, c.clozes[0] && c.clozes[0].answer])")
    assert ['To put up with someone', 'put up with'] in got and ['To look after someone', 'looks after'] in got and len(got) == 4, got
    box = page.locator('section[data-sort=kind]').bounding_box(); wide = page.evaluate("document.documentElement.scrollWidth")
    assert wide <= 390, ('pas de débordement horizontal à 390 pixels', wide)
    page.screenshot(path=f'{out}/c1-4-classer-apres.png', full_page=True)

    assert not errs, errs
    b.close()
print('c1_test : ok')
