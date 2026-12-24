# Listes CEFRLex adaptées

`en.txt`, `fr.txt` et `es.txt` sont adaptées de trois ressources du projet CEFRLex (CENTAL, UCLouvain) : https://cental.uclouvain.be/cefrlex/

Licence : Creative Commons Attribution - Pas d'utilisation commerciale - Partage dans les mêmes conditions 4.0 International (CC BY-NC-SA 4.0), https://creativecommons.org/licenses/by-nc-sa/4.0/deed.fr. Ces trois fichiers adaptés sont distribués sous cette même licence. La mention « tous droits réservés » du reste du dépôt ne s'y applique pas.

## Sources

- Anglais, EFLLex : Dürlich, L. et François, T. (2018). EFLLex: A Graded Lexical Resource for Learners of English as a Foreign Language. LREC 2018, Miyazaki.
- Français, FLELex : François, T., Gala, N., Watrin, P. et Fairon, C. (2014). FLELex: a graded lexical resource for French foreign learners. LREC 2014, Reykjavik.
- Français, niveaux de la version « Beacco » : Pintard, A. et François, T. (2020). Combining expert knowledge with frequency information to infer CEFR levels for words. READI 2020, p. 85-92.
- Espagnol, ELELex : article de référence annoncé par les auteurs, à paraître.

## Modifications (décembre 2026)

- Seuls le mot et un niveau sont gardés ; les fréquences, les catégories et les mots composés de plusieurs mots sont retirés.
- Un mot présent sous plusieurs catégories garde le niveau le plus bas.
- Français : niveau donné par la version Beacco, ramené au A2 quand le mot est déjà attesté dans les textes A1 ou A2 (fréquence normalisée d'au moins 15). Anglais et espagnol : premier niveau où la fréquence normalisée du mot dépasse 1, au plus un niveau après celui où le mot apparaît pour la première fois. Quelques niveaux sont corrigés à la main dans `js/cefr.js`. Ces niveaux sont une estimation de Pachynapse, pas des auteurs.
