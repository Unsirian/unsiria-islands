# Qt app colors

Files to put in `~/.config/` (the `install.sh` script does it), for Qt apps such as the CachyOS
tools (kernel manager, sched-ext manager).

- `Kvantum/catppuccin-macchiato-blue/`: the [Catppuccin Kvantum theme](https://github.com/catppuccin/kvantum)
  (MIT, see its `LICENSE`), Macchiato Blue. Changed to match the GTK apps: translucent windows,
  the window background in mantle at 40 % (`reduce_window_opacity=60`, `window-normal` in the SVG),
  the title bar Qt draws itself in mantle at 40 % (`window.color`), views see-through (`base.color`).
  The extension blurs what lies behind these windows and rounds their corners.
- `Kvantum/kvantum.kvconfig`: selects this theme.
- `qt6ct/qt6ct.conf`: Qt apps use the Kvantum style, its colors, the Unsiria-Round icons and
  GNOME's fonts and file dialogs.
- `environment.d/unsiria-qt.conf`: hands Qt over to qt6ct, from the next login.

Apps written in Qt Quick (the CachyOS package installer) draw their own design: they keep it.
