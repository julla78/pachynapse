# Corrections du 24 décembre 2026 : python3 tests/corr_test.py <url de index.html> <dossier de captures>
#   Un paquet d'expressions, sans mots seuls ni scène : trois jeux seul, tous jouables ; « take this offline » et « I am done »
#   acceptés ; paquet ouvert en dernier en tête ; nom changé par l'étudiant, gardé quand le même fichier est rouvert, jamais exécuté.
import sys, json
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]; S = 'window.__pachynapse.state'
W = [("I didn't catch that.", 'you did not hear', 'formule', "Sorry, [I didn't catch that]. Could you repeat?"), ('Bear with me.', 'please wait a moment', 'formule', '[Bear with me] while I share my screen with everyone.'),
     ("You're on mute.", 'we cannot hear you', 'formule', "[You're on mute], Tom, so nobody can hear you."), ("I'm done presenting.", 'my talk is over', 'formule', "[I'm done presenting]. Does anyone have questions?"),
     ('to take something offline', 'to talk about it later, in private', 'expression', "Since we are running out of time this morning, let's [take this offline] and discuss the details privately later."),
     ('to touch base', 'to talk briefly', 'expression', "Let's [touch base] on Friday about the budget."), ('to be on the same page', 'to agree', 'expression', 'I want to make sure we [are on the same page].'),
     ('to keep someone in the loop', 'to keep informed', 'expression', 'Please [keep me in the loop] about the project.'), ('to call it a day', 'to stop working', 'expression', "It's six already, so let's [call it a day]."), ('to get the ball rolling', 'to start', 'expression', 'Let me [get the ball rolling] with a few numbers.')]
deck = {'pachynapse': 1, 'name': 'Meetings (B2)', 'lang': 'en', 'level': 'B2', 'cards': [{'word': w, 'definition': d, 'pos': k, 'examples': [e]} for w, d, k, e in W]}
with sync_playwright() as p:
    b = p.chromium.launch(); page = b.new_context(viewport={'width': 390, 'height': 844}, locale='fr-FR', has_touch=True, is_mobile=True).new_page(); errs = []
    page.on('pageerror', lambda e: errs.append(str(e))); page.goto(url); page.wait_for_selector('.deck')
    def give(): page.set_input_files('input[data-file=packet]', {'name': 'm.json', 'mimeType': 'application/json', 'buffer': json.dumps(deck).encode()}); page.wait_for_timeout(700)
    first = lambda: page.locator('.deck h2').first.inner_text()
    give(); assert first() == 'Meetings (B2)', 'le paquet importé passe en tête'
    page.evaluate(f"(() => {{ const s = {S}, d = s.decks.find(x => x.name.startsWith('Meet')), P = s.progress[d.id], t = Date.now() - 2 * 864e5; for (const c of d.cards) P[c.id] = {{ seen: true, box: 3, born: t, lastOk: true, fsrs: {{ state: 2, stability: 5, difficulty: 5, due: Date.now() + 864e5, last_review: t, reps: 2, lapses: 0 }} }}; window.__pachynapse.rerender(); }})()")
    def solo(again=False): (page.click('[data-action=defi-again]') if again else page.locator('[data-action=challenge]').first.click()); page.click('[data-action=defi-mode][data-v=solo]'); page.wait_for_selector('[data-action=defi-game]')
    D = lambda x: page.evaluate(f"(() => {{ const D = {S}.defi; return {x}; }})()")
    def left():
        while D('D.phase') == 'write': page.fill('input[name=answer]', D('D.deck.byId[D.left[D.wstep.k]].word').replace('something', 'this').replace("I'm", 'I am').replace('someone', 'someone')); page.locator('input[name=answer]').press('Enter'); page.wait_for_timeout(50)
    solo(); G = page.evaluate("[...document.querySelectorAll('[data-action=defi-game]')].map(b => b.dataset.v + (b.disabled ? '!' : ''))"); assert G == ['pass', 'phrase', 'stolen'], G
    page.click('[data-v=stolen]'); left(); page.wait_for_selector('.done'); assert D('D.errors.size') == 0 and D('D.won'), D('[...D.errors]'); page.screenshot(path=f'{out}/corr-gagne.png', full_page=True)
    won = page.evaluate(f"JSON.stringify(Object.values({S}.progress).map(P => P._stages))")
    solo(True); page.click('[data-v=pass]'); page.screenshot(path=f'{out}/corr-passe.png', full_page=True)
    while D('D.phase') == 'play':
        for x in D('D.rounds[D.ri].answer'): page.click(f'.grid3 [data-v="{x}"]')
        page.click('[data-action=ps-go]'); page.click('[data-action=ps-next]')
    left(); page.wait_for_selector('.done'); assert 'déjà ces défenses' in page.inner_text('.done').replace('\u00a0', ' '); assert page.evaluate(f"JSON.stringify(Object.values({S}.progress).map(P => P._stages))") == won, 'pas de nouvelle paire'
    solo(True); page.click('[data-v=phrase]'); page.wait_for_selector('textarea[name=mine]'); k = 0
    for _ in range(60):
        if D('D.phase') != 'play': break
        if page.locator('[data-action=ph-next]').count(): page.click('[data-action=ph-next]'); continue
        if D('!!D.items[D.pi].before'):
            page.fill('textarea[name=mine]', 'let'); n = 0
            while page.locator('[data-action=ph-hint]').count(): page.click('[data-action=ph-hint]'); n += 1
            assert n >= 1 and page.input_value('textarea[name=mine]') == 'let', 'l’indice garde ce qui est écrit'
            shown = page.locator('.phgap b').all_inner_texts(); keep = D('D.items[D.pi].keep.map(i => D.items[D.pi].text.split(" ")[i])'); assert not set(shown) & set(keep), (shown, keep); page.screenshot(path=f'{out}/corr-phrase.png', full_page=True); k += 1
        page.fill('textarea[name=mine]', D('D.items[D.pi].text')); page.click('form[data-submit=ph] button.primary'); page.wait_for_timeout(40)
    assert k >= 1; left(); page.wait_for_selector('.done'); page.click('.done [data-action=home]')
    page.locator('.morebtn').first.click(); assert page.locator('.moremenu [data-action=defi-again]').count() == 1; page.click('[data-action=name-ask]')
    f = 'form[data-submit=deck-name] input'; assert page.input_value(f) == 'Meetings (B2)'; page.fill(f, '<img id=pwn src=x> Réunions'); page.locator(f).press('Enter'); page.wait_for_timeout(150)
    assert first() == '<img id=pwn src=x> Réunions' and page.locator('#pwn').count() == 0
    page.wait_for_timeout(300); page.reload(); page.wait_for_selector('.deck'); assert first().endswith('Réunions'); give(); assert first().endswith('Réunions') and page.locator('.deck').count() == 1 + page.locator('.deck', has_text='Au café').count(), 'même fichier rouvert : le nom reste'
    page.locator('.deck', has_text='Au café').locator('[data-action=place], [data-action=start]').first.click(); page.wait_for_timeout(200)
    page.evaluate(f"(() => {{ const s = {S}, d = s.decks.find(x => x.demo); s.progress[d.id]._open = {{ at: Date.now() + 1 }}; s.view = 'home'; window.__pachynapse.rerender(); }})()"); assert first().startswith('Au café'), 'le dernier ouvert passe en tête'
    assert not errs, errs; b.close()
print('corrections du 24 décembre : ok')
