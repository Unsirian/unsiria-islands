# Icons

The pack installs a single icon theme, `Unsiria-Round`: [Tela Circle](https://github.com/vinceliuice/Tela-circle-icon-theme) dark, taken from its master branch when the pack is built, with the icons of `custom/` copied on top. They cover apps Tela does not know, or replace one of its icons.

Tela Circle is the work of Vince Liuice, based on Tela, Numix Circle, Papirus and Paper: its list of authors (`AUTHORS`) is copied into the pack's theme.

Apps that have an icon neither in Tela nor here (Serein, WowUp, Tinker…) are rounded automatically by the extension (`appIcons.js`): nothing to add by hand for a new app.

## Added icons

In `custom/scalable/apps/`, in the Tela Circle style: solid disc, white artwork.

| File | App |
|---|---|
| `io.github.Faugus.faugus-launcher.svg` | Faugus Launcher: its original logo (already round), resized to match the Tela discs |
| `cachyos-pi.svg` | CachyOS package installer |
| `org.cachyos.hello.svg` | CachyOS Hello |
| `org.cachyos.KernelManager.svg` | CachyOS kernel manager |
| `steam.svg` | Steam: the Tela icon, with a single midnight blue over the whole disc instead of two rings, and the logo enlarged to keep the same weight as the others |

COSMIC apps (terminal, files, editor, monitor, screenshot, player, viewer) and GNOME's audio and video players (Decibels, Showtime) reuse the Tela icon of the equivalent app. They are plain links to those icons: they follow Tela if it changes.

## Adding or replacing an icon

1. Name it like the `Icon=` line of the app's `.desktop` file.
2. Put it in `custom/scalable/apps/`.
3. Rebuild the pack.

`scripts/pack.sh` downloads Tela Circle, turns it into a standalone folder and copies `custom/` into it. An update of Tela therefore always keeps your icons.
