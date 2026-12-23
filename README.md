# Unsiria Islands

A GNOME 51 desktop made of frosted-glass islands, in [Catppuccin Macchiato](https://catppuccin.com) colors: the top bar and the dash become two floating islands, windows, menus and notifications blur whatever sits behind them, and everything shares the same colors, the same rounded corners and the same blur — down to the terminal, the login screen and the lock screen.

![The desktop: island at the top, dock at the bottom, frosted-glass windows](docs/screenshots/desktop.jpg)

The project is made of a GNOME Shell extension (`unsiria-islands@unsiria`) and a pack that installs everything else with one command: app colors, round icons, terminal, login screen. There are no settings to tweak, and disabling the extension restores GNOME exactly as it was.

## Preview

| | |
|---|---|
| ![Quick Settings](docs/screenshots/quick-settings.png) | ![Calendar and notifications](docs/screenshots/calendar.png) |
| Quick Settings open right below the island, in frosted glass. | The calendar and notifications: same glass, same corners. |
| ![The menu of a tray icon](docs/screenshots/tray-menu.png) | ![Notification banner](docs/screenshots/notification.png) |
| Background apps get their icon at the right end of the island, and their menu in frosted glass. | Banners blur what they cover. |

![Alt+Tab: round icons, selected tile under a light veil](docs/screenshots/alt-tab.png)

![The overview: windows stay frosted](docs/screenshots/overview.jpg)

![The app grid: every icon is round](docs/screenshots/app-grid.jpg)

## What it changes

- **Top island**: one centered pill with Quick Settings on the left (power, network, sound), the clock in the middle, and every other icon on the right, including those added by other extensions. Quick Settings and the calendar open right below it.
- **Built-in tray icons**: apps that run in the background (chat apps, game launchers, sync tools…) get their icon at the right end of the island, with their own menu in frosted glass. No other extension and no extra package needed: both modern icons (StatusNotifierItem / AppIndicator) and old-style ones (XEmbed, e.g. Wine apps) are handled, and work without a mouse too: a tap or Enter does what a click does, a long press or the Menu key opens the menu. If the AppIndicator extension is enabled, Unsiria Islands leaves the job to it.
- **Floating dock**: your favorite and running apps at the bottom of the screen, with no "Show Apps" button: Super+A opens the app grid. The same dock stays in the overview. A minimized window shrinks into the icon of its app, and comes back from it, instead of going to the top left corner of the screen.
- **Smart hiding**: the island and the dock slide away as soon as a window touches them, and come back when you push the pointer to the screen edge, swipe in from it on a touch screen, or press Ctrl+Alt+Tab to reach them from the keyboard. Nothing covers fullscreen apps and games. While your screen is recorded or shared, the island stays in sight over other windows: the sign that says so and its Stop button are in it. (At the bottom, the swipe belongs to GNOME's on-screen keyboard whenever that keyboard is in use.)
- **Frosted glass**: the island, the dock, their menus, app icon menus and notifications blur whatever sits behind them, windows included.
- **Real blur behind apps**: app windows are translucent and blur what is really behind them, other windows included — in the overview too. GNOME apps, older GTK apps and Qt apps (CachyOS tools, package installer included…) share the same glass as Files.
- **Rounded corners everywhere**: windows that are square or only rounded at the top (browsers, windowed games, apps built around a web page…) get the same corners as GNOME apps.
- **Round icons everywhere**: a round icon theme, and apps it does not know are rounded automatically in the dock, the app grid and Alt+Tab.
- **High Contrast**: with GNOME's High Contrast setting on, the island, the dock, menus, notifications, tooltips and system popups turn opaque with a light outline, and no app window stays translucent: GNOME apps, recent (libadwaita) and older (GTK 3), switch to their own High Contrast look, Qt apps and the terminal get a plain Macchiato background instead of the blur.
- **Variable refresh rate for games only**: with a screen that supports it (VRR), the install offers to keep the variable rate for fullscreen games and videos, like KDE's "Automatic" mode, and a fixed rate on the desktop, where some screens (OLED especially) flicker when the rate changes.
- **Matching system popups**: tooltips, the volume and brightness popup, Alt+Tab, the workspace switcher and system dialogs share the same palette.
- **Round Quick Settings**: the sound and brightness sliders first, then round buttons, with Settings at the right end and Power Off below it. The install asks which of GNOME's buttons you want. A click does what it always did; a right click, a long press or the Menu key opens the list behind a button (networks, Bluetooth devices, power modes…). Leave the pointer on a button for a moment and its name shows.
- **Caffeine**: a cup among those buttons keeps the computer awake for as long as it is on: it does not go to sleep by itself, even behind the lock screen. The same cup shows in the island meanwhile. Nothing else to install.
- **Minimize and maximize buttons** on every window, and the session starts on the desktop instead of the overview.
- **Smooth login and logout**: once your password is accepted, the login screen fades to a picture of your desktop, island and dock included, and the real desktop takes over from there; logging out fades to a picture of the login screen in the same way. GNOME freezes the screen for about a second in between: the frozen picture is already the one you are going to. The install also offers to keep the screen on in between, where the monitor may otherwise go black.
- **Quick logout**: GNOME no longer hangs for several seconds when you log out with a Wine game or another X11 app open.
- **Matching terminal**: Ghostty, the starship prompt and fastfetch in the same colors.
- **Login and lock screens**: the login screen shows your own wallpaper, blurred and dimmed like the lock screen. Both screens get the same island as the desktop (same place, same buttons, same icons, date and time), without its background, and their menus, dialogs and on-screen keyboard are in Macchiato colors too. On the lock screen the clock only shows the date and time: the calendar and the notifications stay behind the lock.

## The design in short

| Rule | Value |
|---|---|
| Palette | Catppuccin Macchiato, Blue accent `#8aadf4` |
| Glass | One material everywhere: `#1e2030` at 40 % over a real blur, for app windows as for the island, the dock, menus and banners; cards in `#363a4f` at 60 %; opaque where nothing is blurred (overview, dialogs) |
| Blur | radius 30, slightly dimmed, light content behind toned down so the text stays readable over a white window; the same for the desktop and for windows |
| Corners | 16 px for surfaces, 12 px for the cards and tiles inside them, pills for buttons; 15 px for windows, like libadwaita |
| Veils | 12 % on hover, 20 % when pressed or selected, 10 % for borders |
| Cards and buttons | one shade lighter on hover, two when pressed |
| Keyboard focus | a blue ring; a light one around what is already blue |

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
| `gtk/` | Catppuccin Macchiato colors inside GTK apps. |
| `qt/` | The same colors and glass for Qt apps (Kvantum theme), and a theme for the CachyOS package installer. |
| `icons/Unsiria-Round/` | Round icon theme: Tela Circle dark plus a few added icons (Faugus, CachyOS…). |
| `terminal/` | The Ghostty terminal and its config, fastfetch fitted to the window width, starship prompt. |
| `login/` | The blurred wallpaper and the colors of the login screen, the island of the login and lock screens. |
| `session/` | Two systemd files: one keeps logging out quick when an X11 app (a Wine game…) is open, the other keeps the screen on between the session and the login screen. |
| `wallpaper/` | The wallpaper of the screenshots, two wolves under the moon (8000×3348), offered by the install. |
| `install.sh` | Installs all of it in one go. |
| `uninstall.sh` | Removes all of it. |

## Install

1. Download `unsiria-pack.zip` from the [latest release](https://github.com/Unsirian/unsiria-islands/releases/latest), copy it to your home folder and extract it **there** (not on a USB stick: it would lose the links of the icon theme, and the script would refuse to go on), then open a terminal in the extracted folder.
2. Run:

   ```bash
   bash install.sh
   ```

3. Log out, then log back in.

Everything is in the pack and goes into your home folder, except two things that touch the system: a few packages, if they are missing (the `adw-gtk3` theme for the colors of older GTK 3 apps, `kvantum` and `qt6ct` for those of Qt apps, the `ghostty` terminal if you want it, and `starship` for the prompt), and the login screen (its background, its colors, its island and its icons). The script asks for your password for those; Internet is only needed for the packages. It can safely be run again, for example to update. If a step fails, the others go on, and the script says at the end what is missing.

Run it without `sudo`: it refuses to run as administrator, otherwise everything would land in the wrong account.

## What the script does

First of all, if Ghostty is not installed, it asks whether you want it (Enter for yes, `n` for no: its config is then skipped and your current terminal stays). It then installs the missing packages (`sudo pacman -S adw-gtk-theme kvantum qt6ct ghostty starship`). It never uninstalls anything: your apps stay as they are.

1. **Extension**: installs it with `gnome-extensions install`, then enables it. It also puts `~/.config/systemd/user/org.gnome.Shell@.service.d/unsiria-logout.conf`: when the session ends, systemd stops GNOME Shell and its Xwayland together, and with an X11 window open (a Wine game, for example) GNOME Shell then waits for the dead Xwayland until it is killed, 5 s later. With this file, only GNOME Shell is asked to stop, and it closes Xwayland itself.
   When a screen supports a variable refresh rate (VRR), the script asks how to use it: **Automatic** (Enter: only for fullscreen games and videos, a fixed rate on the desktop), **Never** or **Always**. GNOME's own switch (Settings, Displays) can only put it on the whole desktop, so the extension handles it: it switches the rate alone, keeping the resolution and HDR, and GNOME asks nothing. While this choice is set, that switch in Settings follows it. To hand the choice back to Settings: `dconf reset /org/gnome/shell/extensions/unsiria-islands/variable-refresh-rate`.
   It then asks, for each button of GNOME's Quick Settings, whether you want it: network, Bluetooth, power mode, airplane mode, Do Not Disturb, Caffeine, Night Light, Dark Style, screenshot, lock, keyboard backlight, screen rotation. Enter keeps the answer in capitals: the usual choice the first time, yours when you run the script again. A button stays hidden when your computer has no use for it, such as Bluetooth without an adapter.
   Last, it offers to keep the screen on when you log out (Enter for yes): between the session and the login screen, nobody holds the graphics card for a moment, the system changes the screen mode, and the monitor may go black for a few seconds. `~/.config/systemd/user/unsiria-keep-screen.service` holds the card meanwhile. It is a tiny program, asleep the rest of the time, that stops by itself once the login screen is there. Answering `n` later removes it.
2. **App colors**:
   - copies `gtk/gtk-4.0/gtk.css` and `gtk/gtk-3.0/gtk.css` to `~/.config/`, with their opaque variants (`gtk.css.opaque`). Both make windows translucent like the content of Files, Macchiato mantle at 40 %, and the extension blurs what lies behind them: recent GNOME apps (libadwaita) as well as older GTK apps (adw-gtk3 theme);
   - if a different file was already there, it is kept next to it as `gtk.css.before-unsiria`;
   - switches GNOME to the dark style;
   - lets Flatpak apps read these two files;
   - for Qt apps, puts Catppuccin's Kvantum theme in `~/.config/Kvantum/`, made translucent like the GTK apps, `~/.config/qt6ct/qt6ct.conf` and `~/.config/environment.d/unsiria-qt.conf`, which hands Qt over to qt6ct from the next login. The CachyOS package installer, which draws its own content, gets an Unsiria theme of its own and its transparency switched on (`~/.config/CachyOS/`). Without Kvantum or qt6ct, older GTK apps stay opaque: Qt reads their colors, and paints translucent ones in black.
3. **Icons**: puts the `Unsiria-Round` theme in `~/.local/share/icons/` and selects it as the icon theme. Apps this theme does not know, even ones installed later, are rounded by the extension in the dock, the app grid and Alt+Tab: a square tile is cut into a circle, a logo with no background is centered on a disc.
4. **Terminal**:
   - if Ghostty is there, puts its config in `~/.config/ghostty/config.ghostty`: Catppuccin Macchiato theme, JetBrains Mono font (bundled with Ghostty), Ctrl+C/Ctrl+V to copy and paste and Ctrl+Shift+C to interrupt;
   - puts `~/.config/fastfetch/config.jsonc`, `~/.config/fish/functions/fastfetch.fish` (the box follows the window width), `~/.config/starship.toml` and `~/.config/fish/conf.d/unsiria-starship.fish` (starts the prompt);
   - as with the colors, a different file already there is kept as `….before-unsiria`.
5. **Wallpaper**: offers the wallpaper of the screenshots (Enter for yes, `n` for no: yours stays), copied to `~/.local/share/backgrounds/`.
   **Login and lock screens**: shows your wallpaper on the login screen, blurred and dimmed like the lock screen, instead of the gray background. Since this theme is shared by the whole system, the script:
   - keeps a copy of the original GNOME Shell theme in `/usr/local/lib/unsiria/`;
   - replaces the login screen background rule in that theme, and adds the Unsiria colors: round buttons, "Not listed?" and the account row transparent over the blurred background (readable on any screen), password box under a light veil;
   - repaints the dark style of that theme (used by the login and lock screens) in Macchiato: each GNOME gray becomes the Macchiato shade of the same depth, its blue becomes Macchiato blue, its red, orange and yellow the Macchiato ones. The light and high-contrast styles are left as they are;
   - adds a pacman hook (`/etc/pacman.d/hooks/unsiria-login.hook`) that redoes this replacement after each GNOME update;
   - creates `/var/lib/unsiria-login/`, where the blurred image goes: the install makes the first one, then the extension redoes it on its own when you change your wallpaper (GNOME `.xml` slideshows are ignored). The extension also keeps there the pictures used at login and logout: the sharp wallpaper, your dock without any window, and the list of accounts. Like the blurred image, every account of the computer can read them;
   - installs the island of the login screen: a small extension of its own (`unsiria-islands-login@unsiria`, in `/usr/share/gnome-shell/extensions/`) that only runs there and on the lock screen, switched on in the settings of the login screen (`/etc/dconf/profile/gdm` and `/etc/dconf/db/gdm.d/90-unsiria-login`) and, for the lock screen, in your own list of enabled extensions. It gathers Quick Settings, the clock and the other icons at the top center, and opens their menus right below. On the lock screen, where GNOME shows no clock in its bar, it adds the date and time, as a label that does not open;
   - copies the symbolic icons of the pack's icon theme to `/usr/share/icons/Unsiria-Login`, a hidden theme selected in the settings of the login screen alone: that screen cannot read the themes of your home folder, and its island would show GNOME's network and sound icons instead of your desktop's.
   If several accounts install the pack, the last one's wallpaper is shown. This step is skipped outside Arch and CachyOS.

## Install the extension alone, by hand

```bash
gnome-extensions install --force unsiria-islands@unsiria.shell-extension.zip
```

Log out, log back in, then:

```bash
gnome-extensions enable unsiria-islands@unsiria
```

To change the buttons of Quick Settings without running `install.sh` again, list those you want among `network`, `bluetooth`, `power-mode`, `airplane-mode`, `do-not-disturb`, `caffeine`, `night-light`, `dark-style`, `screenshot`, `lock`, `keyboard-backlight` and `auto-rotate`:

```bash
dconf write /org/gnome/shell/extensions/unsiria-islands/quick-settings-buttons "['network', 'power-mode', 'do-not-disturb', 'caffeine']"
```

On its own, the extension leaves the refresh rate to GNOME. To keep a variable rate (VRR) for fullscreen games and videos only (or `never`, `always`):

```bash
dconf write /org/gnome/shell/extensions/unsiria-islands/variable-refresh-rate "'fullscreen'"
```

## Opaque windows instead of translucent ones

The blur behind apps comes from the files `~/.config/gtk-4.0/gtk.css` (recent GNOME apps) and `~/.config/gtk-3.0/gtk.css` (older GTK apps). For opaque windows, replace them with their variants:

```bash
cp ~/.config/gtk-4.0/gtk.css.opaque ~/.config/gtk-4.0/gtk.css
```

```bash
cp ~/.config/gtk-3.0/gtk.css.opaque ~/.config/gtk-3.0/gtk.css
```

Apps pick up the change the next time they start.

For Qt apps, remove the file that hands them over to qt6ct, then log out and back in: they get back their default look. The CachyOS package installer has its own switch: turn transparency off in its settings.

```bash
rm ~/.config/environment.d/unsiria-qt.conf
```

## Remove everything

From the extracted pack (download it again if you no longer have it):

```bash
bash uninstall.sh
```

Then log out and back in. The script asks before it starts, and for your password to restore the original login screen. It:

- removes the extension, the colors, the icons, the wallpaper and the config files that `install.sh` put in place;
- gives back the files you had before (kept as `….before-unsiria`);
- keeps next to its place, as `….unsiria-old`, any file you changed since the install;
- puts the settings that still have the pack's value back to GNOME's defaults. For the wallpaper, that is GNOME's own: pick yours again in Settings, Appearance;
- leaves the packages installed (`adw-gtk-theme`, `kvantum`, `qt6ct`, `ghostty`, `starship`), in case you use them.

Disabling the extension alone restores GNOME's top bar, dash and window buttons exactly as they were.

## The repository

| Folder | Contents |
|---|---|
| `unsiria-islands@unsiria/` | The extension: `stylesheet.css` (desktop colors and corners), `blur.js` (blur), `windows.js` (window blur and corners), `panelLook.js` (island), `quickMenu.js`, `caffeine.js` and `tooltip.js` (Quick Settings), `sessionFade.js` (login and logout), `tray.js` and `trayButton.js` (tray icons), `dock.js`, `glass.js` (menus and banners), `autoHider.js` (hiding), `appIcons.js` (round icons). |
| `gtk/` | App colors for GTK 4 and GTK 3 (translucent or opaque), Text Editor color scheme. |
| `qt/` | Qt app colors: Kvantum theme, qt6ct, theme of the CachyOS package installer. |
| `terminal/` | Ghostty, fastfetch, starship and fish config. |
| `login/` | Blurred background and colors of the login screen, island (`unsiria-islands-login@unsiria/`) of the login and lock screens. |
| `session/` | The systemd setting for a quick logout (`org.gnome.Shell@.service.d/unsiria-logout.conf`) and the service that keeps the screen on (`unsiria-keep-screen.service`). |
| `wallpaper/` | The wallpaper of the screenshots. |
| `icons/custom/` | Icons added to the Tela Circle theme. |
| `install.sh`, `uninstall.sh` | The pack's install and removal scripts. |
| `scripts/` | Working tools: `pack.sh` builds the pack, `deploy.sh` copies the extension to the test PC, `test.sh` runs the tests, `nested.sh` opens a GNOME test session. |
| `tests/` | Tests of the logic (blur geometry, hiding, icons, scripts). |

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
| [Tela Circle](https://github.com/vinceliuice/Tela-circle-icon-theme), by Vince Liuice | The pack's `Unsiria-Round` icon theme **is** Tela Circle dark, as is, plus the few icons in `icons/custom/`. `steam.svg` is a retouched Tela icon. The Tela icons are not in this repository: they are fetched from their author when the pack is built, and its list of authors (`AUTHORS`) is shipped with the theme, as with the copy of its symbolic icons made for the login screen. | Derived from [Tela](https://github.com/vinceliuice/Tela-icon-theme) (GPL-3.0), [Numix Circle](https://github.com/numixproject/numix-icon-theme-circle) (GPL-3.0), [Papirus](https://github.com/PapirusDevelopmentTeam/papirus-icon-theme) (GPL-3.0) and [Paper](https://github.com/snwh/paper-icon-theme) (CC BY-SA 4.0) |
| [GNOME Shell](https://gitlab.gnome.org/GNOME/gnome-shell) and [Mutter](https://gitlab.gnome.org/GNOME/mutter) | The desktop this extension dresses up. The blur math follows Mutter's (`clutter-blur.c`). | Free licenses of the GNOME project (GPL and LGPL) |
| [AppIndicator and KStatusNotifierItem Support](https://github.com/ubuntu/gnome-shell-extension-appindicator), by Ubuntu and its contributors | The reference for the built-in tray icons: how it deals with GNOME 51 clicks, raw app images and old-style (XEmbed) icons. The button for old-style icons is adapted from its `IndicatorStatusTrayIcon`. | GPL-2.0-or-later |
| [Caffeine](https://github.com/eonpatapon/gnome-shell-extension-caffeine), by Jean-Philippe Braun and its contributors | The two cups of the Caffeine button (`unsiria-islands@unsiria/icons/`), as they are. | GPL-2.0-or-later |
| [Catppuccin for Kvantum](https://github.com/catppuccin/kvantum), by the Catppuccin team | The Qt theme in `qt/Kvantum/`, Macchiato Blue, made translucent (see `qt/README.md`). | MIT |
| [Faugus Launcher](https://github.com/Faugus/faugus-launcher) | Its logo, resized to match the other icons. | MIT |
| [CachyOS](https://cachyos.org) | The logos of CachyOS Hello, the kernel manager and the package installer, redrawn as round icons. The theme in `qt/CachyOS/` builds on the Catppuccin Macchiato theme shipped with the [package installer](https://github.com/cachyos/packageinstaller), and relies on the app's own transparency. | Logos of their project; package installer under GPL-3.0 |
| Steam | Its logo, a trademark of Valve. | — |

The pack also configures software it does not contain: [Ghostty](https://github.com/ghostty-org/ghostty) (MIT), [starship](https://github.com/starship/starship) (ISC), [fastfetch](https://github.com/fastfetch-cli/fastfetch) (MIT), the [adw-gtk3](https://github.com/lassekongo83/adw-gtk3) theme (LGPL-2.1), [Kvantum](https://github.com/tsujan/Kvantum) (GPL-3.0) and [qt6ct](https://www.opencode.net/trialuser/qt6ct) (BSD-2-Clause), installed from the distribution's repositories.

The wallpaper (`wallpaper/unsiria-moonlit-wolves.jpg`) was made for this project with an AI image generator, then upscaled.
