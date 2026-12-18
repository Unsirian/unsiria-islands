# Unsiria Islands

A GNOME 51 desktop made of frosted-glass islands, in [Catppuccin Macchiato](https://catppuccin.com) colors: the top bar and the dash become two floating islands, windows, menus and notifications blur whatever sits behind them, and everything shares the same colors, the same rounded corners and the same blur — down to the terminal and the login screen.

![The desktop: island at the top, dock at the bottom, frosted-glass windows](docs/captures/bureau.jpg)

The project is made of a GNOME Shell extension (`unsiria-islands@unsiria`) and a pack that installs everything else with one command: app colors, round icons, terminal, login screen. There are no settings to tweak, and disabling the extension restores GNOME exactly as it was.

## Preview

| | |
|---|---|
| ![Quick Settings](docs/captures/reglages-rapides.png) | ![Calendar and notifications](docs/captures/calendrier.png) |
| Quick Settings open right below the island, in frosted glass. | The calendar and notifications: same glass, same corners. |
| ![Notification banner](docs/captures/notification.png) | ![Alt+Tab](docs/captures/alt-tab.png) |
| Banners blur what they cover. | Alt+Tab: round icons, selected tile under a light veil. |

![The overview: windows stay frosted](docs/captures/vue-ensemble.jpg)

![The app grid: every icon is round](docs/captures/grille-applis.jpg)

## What it changes

- **Top island**: the clock and your status icons (network, sound, power…) gathered in one centered pill, including icons added by other extensions. Quick Settings and the calendar open right below it.
- **Floating dock**: your favorite and running apps at the bottom of the screen, with no "Show Apps" button. The same dock stays in the overview.
- **Smart hiding**: the island and the dock slide away as soon as a window touches them, and come back when you push the pointer to the screen edge. Nothing covers fullscreen apps and games.
- **Frosted glass**: the island, the dock, their menus, app icon menus and notifications blur whatever sits behind them, windows included.
- **Real blur behind apps**: GNOME (libadwaita) app windows are translucent and blur what is really behind them, other windows included — in the overview too.
- **Rounded corners everywhere**: windows that are square or only rounded at the top (Qt, older apps, windowed games…) get the same corners as GNOME apps.
- **Round icons everywhere**: a round icon theme, and apps it does not know are rounded automatically in the dock, the app grid and Alt+Tab.
- **Matching system popups**: tooltips, the volume and brightness popup, Alt+Tab, the workspace switcher and system dialogs share the same palette.
- **Tidy Quick Settings**: Night Light, Dark Style, Do Not Disturb and the screenshot button are removed.
- **Minimize and maximize buttons** on every window, and the session starts on the desktop instead of the overview.
- **Matching terminal**: Ghostty, the starship prompt and fastfetch in the same colors.
- **Login screen**: your own wallpaper, blurred and dimmed like the lock screen.

## The design in short

| Rule | Value |
|---|---|
| Palette | Catppuccin Macchiato, Blue accent `#8aadf4` |
| Glass | `#24273a` at 80 % over a real blur (island, dock, menus, banners); opaque where nothing is blurred (overview, dialogs) |
| Blur | radius 30, slightly dimmed, the same for the desktop and for windows |
| Corners | 16 px for surfaces, 12 px for the cards and tiles inside them, pills for buttons; 15 px for windows, like libadwaita |
| Veils | 12 % on hover, 20 % when pressed or selected, 10 % for borders |

## Performance

The blur is computed once and then kept in memory: it is only redone when something moves where it sits, and at most 60 times per second, even on a faster display. When the desktop is idle, nothing runs.

Measured on a 3440×1440 display at 360 Hz (time spent by the GNOME Shell main thread):

| Situation | Without the extension | With it |
|---|---|---|
| Idle desktop | 0 % | 0 % |
| A terminal scrolling continuously | 8 % | 10 % |
| A blurred window in front of that terminal | 7 % | 12 % |

## Requirements

GNOME 51 (Wayland). The install script targets Arch Linux and CachyOS; the extension alone installs on any GNOME 51. You do not need the Extension Manager app: everything goes through a command that ships with GNOME.

## What is in the pack

| Item | Role |
|---|---|
| `unsiria-islands@unsiria.shell-extension.zip` | The extension: island, dock, glass menus, blur, rounded window corners, round app icons. |
| `gtk/` | Catppuccin Macchiato colors inside apps. |
| `icons/Unsiria-Rond/` | Round icon theme: Tela Circle dark plus a few added icons (Faugus, CachyOS…). |
| `terminal/` | The Ghostty terminal and its config, fastfetch fitted to the window width, starship prompt. |
| `connexion/` | The blurred wallpaper on the login screen. |
| `install.sh` | Installs all of it in one go. |

## Install

1. Download `unsiria-pack.zip` from the [latest release](https://github.com/Unsirian/unsiria-islands/releases/latest), copy it to your home folder and extract it **there** (not on a USB stick: it would lose the links of the icon theme, and the script would refuse to go on), then open a terminal in the extracted folder.
2. Run:

   ```bash
   bash install.sh
   ```

3. Log out, then log back in.

Everything is in the pack and goes into your home folder, except two things that touch the system: three packages, if they are missing (the `adw-gtk3` theme for the colors of older GTK 3 apps, the `ghostty` terminal if you want it, and `starship` for the prompt), and the login screen background. The script asks for your password for those; Internet is only needed for the packages. It can safely be run again, for example to update.

Run it without `sudo`: it refuses to run as administrator, otherwise everything would land in the wrong account. The script's messages are in French.

## What the script does

First of all, if Ghostty is not installed, it asks whether you want it (Enter for yes, `n` for no: its config is then skipped and your current terminal stays). It then installs the missing packages (`sudo pacman -S adw-gtk-theme ghostty starship`), and removes the apps shipped with GNOME that are not needed here: Ptyxis (replaced by Ghostty, and only if Ghostty is really there), `malcontent` (parental controls), `gnome-power-manager`, `simple-scan`, `snapshot`, `gvfs-gphoto2` and `gvfs-nfs`. An app that another package needs is left in place.

1. **Extension**: installs it with `gnome-extensions install`, then enables it.
2. **App colors**:
   - copies `gtk/gtk-4.0/gtk.css` and `gtk/gtk-3.0/gtk.css` to `~/.config/`;
   - if a different file was already there, it is kept next to it as `gtk.css.avant-unsiria`;
   - switches GNOME to the dark style;
   - lets Flatpak apps read these two files.
3. **Icons**: puts the `Unsiria-Rond` theme in `~/.local/share/icons/` and selects it as the icon theme. Apps this theme does not know, even ones installed later, are rounded by the extension in the dock, the app grid and Alt+Tab: a square tile is cut into a circle, a logo with no background is centered on a disc.
4. **Terminal**:
   - if Ghostty is there, puts its config in `~/.config/ghostty/config.ghostty`: Catppuccin Macchiato theme, JetBrains Mono font (bundled with Ghostty), Ctrl+C/Ctrl+V to copy and paste and Ctrl+Shift+C to interrupt;
   - puts `~/.config/fastfetch/config.jsonc`, `~/.config/fish/functions/fastfetch.fish` (the box follows the window width), `~/.config/starship.toml` and `~/.config/fish/conf.d/unsiria-starship.fish` (starts the prompt);
   - as with the colors, a different file already there is kept as `….avant-unsiria`.
5. **Login screen**: shows your wallpaper, blurred and dimmed like the lock screen, instead of the gray background. Since this theme is shared by the whole system, the script:
   - keeps a copy of the original GNOME Shell theme in `/usr/local/lib/unsiria/`;
   - replaces the login screen background rule in that theme, and adds the Unsiria colors: round buttons, "Not listed?" and the account row transparent over the blurred background (readable on any screen), password box under a light veil;
   - adds a pacman hook (`/etc/pacman.d/hooks/unsiria-connexion.hook`) that redoes this replacement after each GNOME update;
   - creates `/var/lib/unsiria-connexion/`, where the extension drops the blurred image: it redoes it on its own when you change your wallpaper (GNOME `.xml` slideshows are ignored).
   If several accounts install the pack, the last one's wallpaper is shown. This step is skipped outside Arch and CachyOS.

## Install the extension alone, by hand

```bash
gnome-extensions install --force unsiria-islands@unsiria.shell-extension.zip
```

Log out, log back in, then:

```bash
gnome-extensions enable unsiria-islands@unsiria
```

## Opaque windows instead of translucent ones

The blur behind apps comes from the file `~/.config/gtk-4.0/gtk.css`. For opaque windows, replace it with its variant:

```bash
cp ~/.config/gtk-4.0/gtk.css.opaque ~/.config/gtk-4.0/gtk.css
```

Apps pick up the change the next time they start.

## Remove everything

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

A file you had before the pack is still next to the new one, as `….avant-unsiria`: rename it to get it back.

Disabling the extension restores GNOME exactly as it was: top bar, dash and window buttons.

## The repository

| Folder | Contents |
|---|---|
| `unsiria-islands@unsiria/` | The extension: `stylesheet.css` (desktop colors and corners), `blur.js` (blur), `windows.js` (window blur and corners), `panelLook.js` (island), `dock.js`, `glass.js` (menus and banners), `autoHider.js` (hiding), `appIcons.js` (round icons). |
| `gtk/` | App colors for GTK 4 (translucent or opaque) and GTK 3, Text Editor color scheme. |
| `terminal/` | Ghostty, fastfetch, starship and fish config. |
| `connexion/` | Blurred background and colors of the login screen. |
| `icons/mes-icones/` | Icons added to the Tela Circle theme. |
| `install.sh` | The pack's install script. |
| `scripts/` | Working tools: `pack.sh` builds the pack, `deploy.sh` copies the extension to the test PC, `test.sh` runs the tests, `nested.sh` opens a GNOME test session. |
| `tests/` | Tests of the logic (blur geometry, hiding, icons, scripts). |

The extension's code is commented in English; the tests, the scripts and the documents inside the other folders are in French.

The scripts work on a GNOME PC reached over SSH: copy `scripts/remote.conf.example` to `scripts/remote.conf` and fill in your machine.

```bash
scripts/test.sh
```

```bash
scripts/pack.sh
```

## Credits and licenses

Unsiria Islands is released under the [GPL-3.0](LICENSE) license: anyone may use and modify it, provided they share their changes under the same license.

It builds on the work of other projects. None of what follows is mine, and all credit for it goes to their authors:

| Project | What comes from it | License |
|---|---|---|
| [Catppuccin](https://github.com/catppuccin/catppuccin) | The Macchiato palette, used everywhere: desktop, apps, terminal, login screen. | MIT |
| [Tela Circle](https://github.com/vinceliuice/Tela-circle-icon-theme), by Vince Liuice | The pack's `Unsiria-Rond` icon theme **is** Tela Circle dark, as is, plus the few icons in `icons/mes-icones/`. `steam.svg` is a retouched Tela icon. The Tela icons are not in this repository: they are fetched from their author when the pack is built, and its list of authors (`AUTHORS`) is shipped with the theme. | Derived from [Tela](https://github.com/vinceliuice/Tela-icon-theme) (GPL-3.0), [Numix Circle](https://github.com/numixproject/numix-icon-theme-circle) (GPL-3.0), [Papirus](https://github.com/PapirusDevelopmentTeam/papirus-icon-theme) (GPL-3.0) and [Paper](https://github.com/snwh/paper-icon-theme) (CC BY-SA 4.0) |
| [GNOME Shell](https://gitlab.gnome.org/GNOME/gnome-shell) and [Mutter](https://gitlab.gnome.org/GNOME/mutter) | The desktop this extension dresses up. The blur math follows Mutter's (`clutter-blur.c`). | Free licenses of the GNOME project (GPL and LGPL) |
| [Faugus Launcher](https://github.com/Faugus/faugus-launcher) | Its logo, resized to match the other icons. | MIT |
| [CachyOS](https://cachyos.org) | The logos of CachyOS Hello, the kernel manager and the package installer, redrawn as round icons. | Logos of their project |
| Steam | Its logo, a trademark of Valve. | — |

The pack also configures software it does not contain: [Ghostty](https://github.com/ghostty-org/ghostty) (MIT), [starship](https://github.com/starship/starship) (ISC), [fastfetch](https://github.com/fastfetch-cli/fastfetch) (MIT) and the [adw-gtk3](https://github.com/lassekongo83/adw-gtk3) theme (LGPL-2.1), installed from the distribution's repositories.

The wallpaper visible in the screenshots is not part of the project.
