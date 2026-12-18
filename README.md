# Unsiria Islands

Un bureau GNOME 51 en îlots de verre dépoli, aux couleurs [Catppuccin Macchiato](https://catppuccin.com) : la barre du haut et le dash deviennent deux îlots flottants, les fenêtres, les menus et les notifications floutent ce qui se trouve derrière eux, et tout partage les mêmes couleurs, les mêmes arrondis et le même flou — jusqu'au terminal et à l'écran de connexion.

![Le bureau : îlot en haut, dock en bas, fenêtres en verre dépoli](docs/captures/bureau.jpg)

Le projet réunit une extension GNOME Shell (`unsiria-islands@unsiria`) et un pack qui installe tout le reste en une commande : couleurs des applis, icônes rondes, terminal, écran de connexion. Aucun réglage à faire ; désactiver l'extension remet GNOME exactement comme avant.

## Aperçu

| | |
|---|---|
| ![Réglages rapides](docs/captures/reglages-rapides.png) | ![Calendrier et notifications](docs/captures/calendrier.png) |
| Les réglages rapides s'ouvrent sous l'îlot, en verre dépoli. | Le calendrier et les notifications, même verre, mêmes arrondis. |
| ![Bannière de notification](docs/captures/notification.png) | ![Alt+Tab](docs/captures/alt-tab.png) |
| Les bannières floutent ce qu'elles recouvrent. | Alt+Tab : icônes rondes, tuile sélectionnée en voile clair. |

![La vue d'ensemble : les fenêtres restent en verre dépoli](docs/captures/vue-ensemble.jpg)

![La grille d'applis : toutes les icônes sont rondes](docs/captures/grille-applis.jpg)

## Ce que ça change

- **Îlot du haut** : l'horloge et les icônes d'état (réseau, son, alimentation…) réunies dans une pastille centrée, y compris celles ajoutées par d'autres extensions. Les réglages rapides et le calendrier s'ouvrent juste dessous.
- **Dock flottant** : les applis favorites et ouvertes en bas de l'écran, sans bouton « Afficher les applications ». Le même dock reste dans la vue d'ensemble.
- **Masquage intelligent** : l'îlot et le dock glissent hors de l'écran dès qu'une fenêtre les touche, et reviennent quand le pointeur pousse le bord. Rien ne recouvre les applis et les jeux en plein écran.
- **Verre dépoli** : l'îlot, le dock, leurs menus, les menus des icônes et les notifications floutent ce qui se trouve derrière eux, fenêtres comprises.
- **Vrai flou derrière les applis** : les fenêtres des applis GNOME (libadwaita) sont translucides et floutent ce qui est réellement derrière elles, autres fenêtres comprises — y compris dans la vue d'ensemble.
- **Coins arrondis partout** : les fenêtres carrées ou arrondies seulement en haut (Qt, anciennes applis, jeux en fenêtre…) reçoivent les mêmes coins que les applis GNOME.
- **Icônes toutes rondes** : un thème d'icônes rond, et les applis qu'il ne connaît pas sont arrondies automatiquement dans le dock, la grille et Alt+Tab.
- **Fenêtres système assorties** : infobulles, indicateur de volume et de luminosité, Alt+Tab, changement d'espace de travail et dialogues partagent la même palette.
- **Réglages rapides allégés** : Mode nuit, Style sombre, Ne pas déranger et le bouton de capture sont retirés.
- **Boutons réduire et agrandir** sur toutes les fenêtres, et arrivée sur le bureau plutôt que sur la vue d'ensemble.
- **Terminal assorti** : Ghostty, le prompt starship et fastfetch aux mêmes couleurs.
- **Écran de connexion** : ton fond d'écran, flouté et assombri comme l'écran de verrouillage.

## Le design en bref

| Règle | Valeur |
|---|---|
| Palette | Catppuccin Macchiato, accent bleu `#8aadf4` |
| Verre | fond `#24273a` à 80 % sur un vrai flou (îlot, dock, menus, bannières) ; opaque là où rien n'est flouté (vue d'ensemble, dialogues) |
| Flou | rayon 30, légèrement assombri, le même pour le bureau et les fenêtres |
| Arrondis | 16 px pour les surfaces, 12 px pour les cartes et tuiles à l'intérieur, pastilles pour les boutons ; 15 px pour les fenêtres, comme libadwaita |
| Voiles | 12 % au survol, 20 % à l'appui ou à la sélection, 10 % pour les contours |

## Performances

Le flou est calculé une fois puis gardé en mémoire : il n'est refait que si quelque chose bouge à son endroit, et au plus 60 fois par seconde, même sur un écran plus rapide. Au repos, rien ne tourne.

Mesuré sur un écran 3440×1440 à 360 Hz (temps du fil principal de GNOME Shell) :

| Situation | Sans l'extension | Avec |
|---|---|---|
| Bureau au repos | 0 % | 0 % |
| Un terminal qui défile en continu | 8 % | 10 % |
| Une fenêtre floutée posée devant ce terminal | 7 % | 12 % |

## Prérequis

GNOME 51 (Wayland). Le script d'installation vise Arch Linux et CachyOS ; l'extension seule s'installe sur n'importe quel GNOME 51. Pas besoin du Gestionnaire d'extensions : tout passe par une commande fournie avec GNOME.

## Contenu du pack

| Élément | Rôle |
|---|---|
| `unsiria-islands@unsiria.shell-extension.zip` | L'extension : îlot, dock, menus en verre, flou, coins arrondis des fenêtres, icônes d'applis toutes rondes. |
| `gtk/` | Les couleurs Catppuccin Macchiato à l'intérieur des applis. |
| `icons/Unsiria-Rond/` | Thème d'icônes rondes : Tela Circle sombre et les icônes ajoutées (Faugus, CachyOS…). |
| `terminal/` | Le terminal Ghostty et sa config, fastfetch à la largeur de la fenêtre, prompt starship. |
| `connexion/` | Le fond d'écran flouté sur l'écran de connexion. |
| `install.sh` | Installe le tout en une fois. |

## Installer

1. Télécharge `unsiria-pack.zip` depuis la [dernière version](https://github.com/Unsirian/unsiria-islands/releases/latest), copie-le dans ton dossier personnel, décompresse-le **là** (pas sur la clé USB : elle perdrait les liens du thème d'icônes, et le script refuserait de continuer), puis ouvre un terminal dans le dossier obtenu.
2. Lance :

   ```bash
   bash install.sh
   ```

3. Ferme ta session, puis rouvre-la.

Tout est dans le pack et posé dans ton dossier personnel, sauf deux choses qui touchent au système : trois paquets, s'ils manquent (le thème `adw-gtk3` pour les couleurs des anciennes applis GTK 3, le terminal `ghostty` si tu le veux, et `starship` pour le prompt), et le fond de l'écran de connexion. Le script te demande pour cela ton mot de passe ; Internet ne sert qu'aux paquets. Il peut être relancé sans risque, par exemple pour mettre à jour.

Lance-le sans `sudo` devant : il refuse de tourner en administrateur, sinon tout irait dans le mauvais compte.

## Ce que fait le script

Avant tout, si Ghostty n'est pas installé, il te demande si tu le veux (Entrée pour oui, `n` pour non : sa config est alors sautée et ton terminal actuel reste). Il installe ensuite les paquets qui manquent (`sudo pacman -S adw-gtk-theme ghostty starship`), puis retire les applis livrées avec GNOME qui ne servent pas ici : Ptyxis (remplacé par Ghostty, et seulement si Ghostty est bien là), `malcontent` (contrôle parental), `gnome-power-manager`, `simple-scan`, `snapshot`, `gvfs-gphoto2` et `gvfs-nfs`. Une appli dont un autre paquet a besoin est laissée en place.

1. **Extension** : l'installe avec `gnome-extensions install`, puis l'active.
2. **Couleurs des applis** :
   - copie `gtk/gtk-4.0/gtk.css` et `gtk/gtk-3.0/gtk.css` dans `~/.config/` ;
   - si un fichier différent s'y trouvait déjà, il est gardé à côté sous le nom `gtk.css.avant-unsiria` ;
   - passe GNOME en style sombre ;
   - donne aux applis Flatpak le droit de lire ces deux fichiers.
3. **Icônes** : pose le thème `Unsiria-Rond` dans `~/.local/share/icons/` et le choisit comme thème d'icônes. Les applis que ce thème ne connaît pas, même installées plus tard, sont arrondies par l'extension dans le dock, la grille d'applis et Alt+Tab : une tuile carrée est découpée en rond, un logo sans fond est posé au centre d'un rond.
4. **Terminal** :
   - si Ghostty est là, pose ta config dans `~/.config/ghostty/config.ghostty` : thème Catppuccin Macchiato, police JetBrains Mono (fournie avec Ghostty), Ctrl+C/Ctrl+V pour copier-coller et Ctrl+Maj+C pour interrompre ;
   - pose `~/.config/fastfetch/config.jsonc`, `~/.config/fish/functions/fastfetch.fish` (l'encadré suit la largeur de la fenêtre), `~/.config/starship.toml` et `~/.config/fish/conf.d/unsiria-starship.fish` (lance le prompt) ;
   - comme pour les couleurs, un fichier différent déjà présent est gardé sous `….avant-unsiria`.
5. **Écran de connexion** : affiche ton fond d'écran, flouté et assombri comme l'écran de verrouillage, au lieu du fond gris. Ce thème étant commun à tout le système, le script :
   - garde une copie du thème d'origine de GNOME Shell dans `/usr/local/lib/unsiria/` ;
   - remplace dans ce thème la règle du fond de l'écran de connexion, et y ajoute les couleurs Unsiria : boutons ronds, « Absent de la liste ? » et ligne du compte transparents sur le fond flouté (lisibles sur tout écran), encart du mot de passe en voile clair ;
   - pose une règle pacman (`/etc/pacman.d/hooks/unsiria-connexion.hook`) qui refait ce remplacement après chaque mise à jour de GNOME ;
   - crée `/var/lib/unsiria-connexion/`, où l'extension dépose l'image floutée : elle la refait seule quand tu changes de fond d'écran (les diaporamas `.xml` de GNOME sont ignorés).
   Si plusieurs comptes installent le pack, c'est le fond du dernier qui s'affiche. Étape sautée hors d'Arch ou de CachyOS.

## Installer l'extension seule, à la main

```bash
gnome-extensions install --force unsiria-islands@unsiria.shell-extension.zip
```

Ferme ta session, rouvre-la, puis :

```bash
gnome-extensions enable unsiria-islands@unsiria
```

## Fenêtres opaques plutôt que translucides

Le flou derrière les applis vient du fichier `~/.config/gtk-4.0/gtk.css`. Pour des fenêtres opaques, remplace-le par sa variante :

```bash
cp ~/.config/gtk-4.0/gtk.css.opaque ~/.config/gtk-4.0/gtk.css
```

Les applis prennent le changement à leur prochain lancement.

## Tout retirer

```bash
gnome-extensions uninstall unsiria-islands@unsiria
```

```bash
rm ~/.config/gtk-4.0/gtk.css ~/.config/gtk-4.0/gtk.css.opaque ~/.config/gtk-3.0/gtk.css
```

```bash
rm -rf ~/.local/share/icons/Unsiria-Rond ~/.cache/unsiria-islands
```

```bash
sudo bash /usr/local/lib/unsiria/connexion.sh --retire
```

```bash
gsettings reset org.gnome.desktop.interface icon-theme
```

```bash
gsettings reset org.gnome.desktop.interface gtk-theme
```

```bash
gsettings reset org.gnome.desktop.interface color-scheme
```

```bash
rm ~/.config/fish/functions/fastfetch.fish ~/.config/fish/conf.d/unsiria-starship.fish ~/.config/ghostty/config.ghostty ~/.config/fastfetch/config.jsonc ~/.config/starship.toml
```

```bash
rm ~/.local/share/gtksourceview-5/styles/unsiria-macchiato.xml
```

```bash
gsettings reset org.gnome.TextEditor style-scheme
```

Un fichier que tu avais avant le pack est resté à côté, sous le nom `….avant-unsiria` : renomme-le pour le retrouver.

Désactiver l'extension remet GNOME exactement comme avant : barre du haut, dash et boutons des fenêtres.

## Le dépôt

| Dossier | Contenu |
|---|---|
| `unsiria-islands@unsiria/` | L'extension : `stylesheet.css` (couleurs et arrondis du bureau), `blur.js` (flou), `windows.js` (flou et coins des fenêtres), `panelLook.js` (îlot), `dock.js`, `glass.js` (menus et bannières), `autoHider.js` (masquage), `appIcons.js` (icônes rondes). |
| `gtk/` | Couleurs des applis GTK 4 (translucide ou opaque) et GTK 3, thème de l'Éditeur de texte. |
| `terminal/` | Config Ghostty, fastfetch, starship et fish. |
| `connexion/` | Fond flouté et couleurs de l'écran de connexion. |
| `icons/mes-icones/` | Icônes ajoutées au thème Tela Circle. |
| `install.sh` | Le script d'installation du pack. |
| `scripts/` | Outils de travail : `pack.sh` assemble le pack, `deploy.sh` copie l'extension sur le PC de test, `test.sh` lance les tests, `nested.sh` ouvre une session GNOME de test. |
| `tests/` | Tests de la logique (géométrie du flou, masquage, icônes, scripts). |

Les scripts travaillent sur un PC GNOME joint par SSH : copie `scripts/remote.conf.example` en `scripts/remote.conf` et indique-y ta machine.

```bash
scripts/test.sh
```

```bash
scripts/pack.sh
```

## Crédits et licences

Unsiria Islands est distribué sous licence [GPL-3.0](LICENSE) : chacun peut l'utiliser et le modifier, à condition de partager ses modifications sous la même licence.

Il repose sur le travail d'autres projets. Rien de ce qui suit n'est de moi, et tout le mérite en revient à leurs auteurs :

| Projet | Ce qui en vient | Licence |
|---|---|---|
| [Catppuccin](https://github.com/catppuccin/catppuccin) | La palette Macchiato, utilisée partout : bureau, applis, terminal, écran de connexion. | MIT |
| [Tela Circle](https://github.com/vinceliuice/Tela-circle-icon-theme), de Vince Liuice | Le thème d'icônes `Unsiria-Rond` du pack **est** Tela Circle sombre, tel quel, complété par les quelques icônes de `icons/mes-icones/`. `steam.svg` est une icône Tela retouchée. Les icônes Tela ne sont pas dans ce dépôt : elles sont récupérées chez leur auteur à l'assemblage du pack, et sa liste d'auteurs (`AUTHORS`) est jointe au thème. | Dérivé de [Tela](https://github.com/vinceliuice/Tela-icon-theme) (GPL-3.0), [Numix Circle](https://github.com/numixproject/numix-icon-theme-circle) (GPL-3.0), [Papirus](https://github.com/PapirusDevelopmentTeam/papirus-icon-theme) (GPL-3.0) et [Paper](https://github.com/snwh/paper-icon-theme) (CC BY-SA 4.0) |
| [GNOME Shell](https://gitlab.gnome.org/GNOME/gnome-shell) et [Mutter](https://gitlab.gnome.org/GNOME/mutter) | Le bureau que l'extension habille. Le calcul du flou reprend celui de Mutter (`clutter-blur.c`). | Licences libres du projet GNOME (GPL et LGPL) |
| [Faugus Launcher](https://github.com/Faugus/faugus-launcher) | Son logo, mis à la taille des autres icônes. | MIT |
| [CachyOS](https://cachyos.org) | Les logos de CachyOS Hello, du gestionnaire de noyaux et de l'installateur de paquets, redessinés en rond. | Logos de leur projet |
| Steam | Son logo, marque de Valve. | — |

Le pack règle aussi des logiciels qu'il ne contient pas : [Ghostty](https://github.com/ghostty-org/ghostty) (MIT), [starship](https://github.com/starship/starship) (ISC), [fastfetch](https://github.com/fastfetch-cli/fastfetch) (MIT) et le thème [adw-gtk3](https://github.com/lassekongo83/adw-gtk3) (LGPL-2.1), installés depuis les dépôts de la distribution.

Le fond d'écran visible sur les captures ne fait pas partie du projet.
