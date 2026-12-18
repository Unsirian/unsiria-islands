# Icônes

Le pack installe un seul thème d'icônes, `Unsiria-Rond` : [Tela Circle](https://github.com/vinceliuice/Tela-circle-icon-theme) sombre, pris sur sa branche master au moment du pack, avec les icônes de `mes-icones/` copiées par-dessus. Elles complètent les applis que Tela ne connaît pas, ou remplacent une de ses icônes.

Tela Circle est l'œuvre de Vince Liuice, à partir de Tela, Numix Circle, Papirus et Paper : sa liste d'auteurs (`AUTHORS`) est copiée dans le thème du pack.

Les applis qui n'ont d'icône ni dans Tela ni ici (Serein, WowUp, Tinker…) sont arrondies automatiquement par l'extension (`appIcons.js`) : rien à ajouter à la main pour une nouvelle appli.

## Icônes ajoutées

Dans `mes-icones/scalable/apps/`, au style Tela Circle : rond plein, dessin blanc.

| Fichier | Appli |
|---|---|
| `io.github.Faugus.faugus-launcher.svg` | Faugus Launcher : son logo d'origine (déjà rond), mis à la taille des ronds Tela |
| `cachyos-pi.svg` | Installateur de paquets CachyOS |
| `org.cachyos.hello.svg` | CachyOS Hello |
| `org.cachyos.KernelManager.svg` | Gestionnaire de noyaux CachyOS |
| `steam.svg` | Steam : l'icône Tela, avec un seul bleu nuit sur tout le rond au lieu de deux anneaux, et le logo agrandi pour garder le même poids que les autres |

Les applis COSMIC (terminal, fichiers, éditeur, moniteur, capture, lecteur, visionneuse) et les lecteurs audio et vidéo de GNOME (Decibels, Showtime) reprennent l'icône Tela de l'appli équivalente. Ce sont de simples raccourcis vers ces icônes : ils suivent Tela si elle change.

## Ajouter ou remplacer une icône

1. Nomme-la comme la ligne `Icon=` du fichier `.desktop` de l'appli.
2. Pose-la dans `mes-icones/scalable/apps/`.
3. Refais le pack.

`scripts/pack.sh` télécharge Tela Circle, en fait un dossier autonome et y copie `mes-icones/`. Une mise à jour de Tela garde donc toujours tes icônes.
