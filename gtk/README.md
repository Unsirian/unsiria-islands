# Thème Catppuccin Macchiato pour les applis GTK

Fichiers à poser dans `~/.config/gtk-4.0/` et `~/.config/gtk-3.0/` (le script `install.sh` le fait).

- GTK 4 : fonds translucides ; l'extension floute ce qui se trouve derrière les fenêtres (fond d'écran et autres fenêtres).
  Les barres de titre que GNOME dessine pour les anciennes applis restent opaques.
  `gtk.css.opaque` est la même palette, sans transparence.
- GTK 3 : opaque, avec le thème `adw-gtk3-dark`.
- Éditeur de texte : `gtksourceview-5/styles/unsiria-macchiato.xml` dans `~/.local/share/gtksourceview-5/styles/`,
  choisi avec `gsettings set org.gnome.TextEditor style-scheme unsiria-macchiato`. Ce thème de coloration
  n'a pas de fond : la zone d'écriture garde celui du thème des applis.
- Applis Flatpak : `flatpak override --user --filesystem=xdg-config/gtk-4.0:ro --filesystem=xdg-config/gtk-3.0:ro`.

Pour revenir au thème GNOME : supprimer ces fichiers, remettre le thème `Adwaita` et, dans l'Éditeur de texte, le style « Adwaita ».
