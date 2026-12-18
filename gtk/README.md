# Catppuccin Macchiato theme for GTK apps

Files to put in `~/.config/gtk-4.0/` and `~/.config/gtk-3.0/` (the `install.sh` script does it).

- GTK 4: translucent backgrounds; the extension blurs what lies behind the windows (wallpaper and other windows).
  Title bars that GNOME draws for older apps stay opaque.
  `gtk.css.opaque` is the same palette, without transparency.
- GTK 3: opaque, with the `adw-gtk3-dark` theme.
- Text Editor: `gtksourceview-5/styles/unsiria-macchiato.xml` goes in `~/.local/share/gtksourceview-5/styles/`,
  selected with `gsettings set org.gnome.TextEditor style-scheme unsiria-macchiato`. This color scheme
  has no background: the editing area keeps the one of the app theme.
- Flatpak apps: `flatpak override --user --filesystem=xdg-config/gtk-4.0:ro --filesystem=xdg-config/gtk-3.0:ro`.

To go back to the GNOME theme: delete these files, set the `Adwaita` theme again and, in Text Editor, the "Adwaita" style.
