# Outils communs aux parcours navigateur (browser_test.py, essai_test.py, plan_test.py).
#
# 1. Depuis le sous-lot E1, la démonstration « Au café » porte six jours conseillés : elle a donc un plan. Les trois parcours
#    historiques testent aussi une liste SANS jours conseillés (libre-service) et s'appuient pour cela sur la démonstration : pour
#    eux, le fichier js/deck.js est servi avec une démonstration sans jours. Le parcours e1_test.py, lui, joue le vrai fichier.
# 2. Après une erreur, « Continuer » ne répond qu'au bout de trois secondes. Les parcours historiques ne les attendent pas à
#    chaque erreur : l'attente est levée par l'état de test (disponible sur localhost seulement). e1_test.py vérifie l'attente réelle.
from playwright.sync_api import Browser, Page

def _deck(route):
    r = route.fetch(); body = r.text(); assert 'export const DEMO_DAYS = 6;' in body
    route.fulfill(response=r, body=body.replace('export const DEMO_DAYS = 6;', 'export const DEMO_DAYS = undefined;'))

for _name in ('new_page', 'new_context'):
    def _wrap(orig):
        def make(self, **kw):
            x = orig(self, **kw); x.route('**/js/deck.js', _deck); return x
        return make
    setattr(Browser, _name, _wrap(getattr(Browser, _name)))

_click = Page.click
def _next(self, selector, **kw):
    if 'data-action=next' in selector:
        try: self.evaluate("(() => { const f = window.__pachynapse?.state?.feedback; if (f && f.holdUntil) f.holdUntil = 0; document.querySelector('.hold[aria-disabled]')?.removeAttribute('aria-disabled'); })()")
        except Exception: pass
    return _click(self, selector, **kw)
Page.click = _next

# 3. Depuis le 14 décembre 2026, le premier choix d'un mot commence lui aussi par « cherche d'abord de tête » (bouton
#    « J'ai ma réponse en tête »). Les parcours écrits avant cette date visent ce qui suit cet écran : AUTO_REVEAL, posé
#    sur un contexte (ctx.add_init_script(AUTO_REVEAL)), touche ce bouton dès qu'il paraît. gt_test.py vérifie l'écran lui-même.
AUTO_REVEAL = """(() => { const go = () => { const b = document.querySelector('.gate [data-action=reveal]'); if (b) b.click(); };
  new MutationObserver(() => setTimeout(go, 0)).observe(document, { childList: true, subtree: true }); })();"""

# 5. Depuis le 24 décembre 2026, un paquet sans jours conseillés demande son délai à la première séance : AUTO_WORD choisit les
#    séances libres. nv_test.py vérifie cet écran.
# 4. Depuis le 15 décembre 2026, la fiche de découverte montre le sens d'abord, puis le mot au toucher de « Voir le mot ».
#    Les parcours écrits avant cette date visent la fiche entière : AUTO_WORD touche ce bouton dès qu'il paraît.
#    gt_test.py vérifie les deux temps eux-mêmes.
#    Depuis le même jour, une scène peut finir la séance (lot « Scènes ») : AUTO_WORD la passe aussi (« Continuer »).
#    sc_test.py vérifie les scènes elles-mêmes.
#    Depuis le 16 décembre 2026, une scène lue un autre jour peut revenir en tête de séance avec des trous (lot « Scène à
#    trous ») : AUTO_WORD la remet à plus tard. st_test.py vérifie la scène à trous elle-même.
AUTO_WORD = """(() => { const go = () => { const b = document.querySelector('.intro [data-action=showword]') || document.querySelector('.scene [data-action=scene-next]') || document.querySelector('.gaps [data-action=gap-later]') || document.querySelector('[data-action=delay-free]'); if (b) b.click(); };
  new MutationObserver(() => setTimeout(go, 0)).observe(document, { childList: true, subtree: true }); })();"""
