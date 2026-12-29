# Qt app colors

Files to put in `~/.config/` (the `install.sh` script does it), for Qt apps such as the CachyOS
tools (kernel manager, sched-ext manager).

- `Kvantum/catppuccin-macchiato-blue/`: the [Catppuccin Kvantum theme](https://github.com/catppuccin/kvantum)
  (MIT, see its `LICENSE`), Macchiato Blue. Changed to match the GTK apps: translucent windows,
  the window background in mantle at 40 % (`reduce_window_opacity=60`, `window-normal` in the SVG),
  the title bar Qt draws itself in mantle at 40 % (`window.color`), views see-through (`base.color`), buttons
  and other surfaces in the bluer tones of the extension.
  The extension blurs what lies behind these windows and rounds their corners. The `.opaque` variant of
  the `.kvconfig` is there while the extension is off: same theme, without transparency.
- `Kvantum/kvantum.kvconfig`: selects this theme.
- `qt6ct/qt6ct.conf`: Qt apps use the Kvantum style, its colors, the Unsiria-Round icons and
  GNOME's fonts and file dialogs.
- `environment.d/unsiria-qt.conf`: hands Qt over to qt6ct, from the next login. Without it, Qt reads
  the colors of older GTK apps and paints translucent ones in black: use `gtk-3.0/gtk.css.opaque` then.

The CachyOS package installer is written in Qt Quick: it draws its own content, with its own
themes and its own transparency setting, and only its title bar follows Kvantum. When it is
installed, it gets:

- `CachyOS/cachyos-pi/unsiria/theme.json`: an Unsiria theme, built on the Catppuccin Macchiato one
  the app ships: window and sidebar in mantle, bluer cards, Blue accent.
- `CachyOS/cachyos-pi.conf`: selects this theme and switches the app's transparency on at 40 %,
  the opacity of Files. Only the `[appearance]` section of that file changes: the app keeps its other
  settings there. The former file is kept as `cachyos-pi.conf.before-unsiria`.

Other Qt Quick apps keep the content they draw: only their title bar gets the glass.
