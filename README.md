# Unsiria Islands

A GNOME 51 desktop made of frosted-glass islands, in [Catppuccin Macchiato](https://catppuccin.com) colors. The top bar and the dash become two floating islands, and windows, menus and notifications blur whatever sits behind them. Apps, terminal, login screen and lock screen follow the same look.

![The desktop: island at the top, dock at the bottom, frosted-glass windows](docs/screenshots/desktop.jpg)

It comes in two parts: a GNOME Shell extension (`unsiria-islands@unsiria`), and a pack that installs the rest with one command: app colors, round icons, terminal, login screen. There is no settings window: a few questions at install, and that is all. `uninstall.sh` removes everything.

[Preview](#preview) · [How to use it](#how-to-use-it) · [What it changes](#what-it-changes) · [Install](#install) · [Change a choice later](#change-a-choice-later) · [Remove](#remove-everything) · [Performance](#performance) · [Credits](#credits-and-licenses)

## Preview

| | |
|---|---|
| ![Quick Settings: sliders, then round buttons](docs/screenshots/quick-settings.png) | ![The list behind a Quick Settings button](docs/screenshots/quick-settings-list.png) |
| Quick Settings: the name of a button shows when the pointer stays on it. | **Right-click** a button with a small arrow to open its menu. |
| ![Calendar and notifications](docs/screenshots/calendar.png) | ![The menu of a tray icon](docs/screenshots/tray-menu.png) |
| The calendar and the notifications: same glass, same corners. | Background apps get their icon in the island, with their own menu. |

![Notification banner](docs/screenshots/notification.png)

![Alt+Tab: round icons, selected tile under a light veil](docs/screenshots/alt-tab.png)

![The overview: windows stay frosted](docs/screenshots/overview.jpg)

![The app grid: every icon is round](docs/screenshots/app-grid.jpg)

![The login screen: the island and the round buttons of the desktop, over the blurred wallpaper](docs/screenshots/login.png)

## How to use it

| To do this | Do that |
|---|---|
| **Open the menu of a Quick Settings button** (networks, Bluetooth devices, power modes…) | **Right-click it.** A small arrow under the icon marks the buttons that have a menu. A long press or the Menu key works too |
| Turn a Quick Settings button on or off | Click it |
| Keep the computer awake | Click the cup in Quick Settings. It also shows in the island while it is on |
| Bring back the island or the dock when a window hides them | Leave the pointer at the top or bottom edge of the screen, swipe in from it, or press Ctrl+Alt+Tab |
| Open the app grid | Super+A: the dock has no "Show Apps" button |
| Open the menu of a tray icon | Right-click it, or a long press, or the Menu key |

## What it changes

### The island and the dock

- **Top island**: Quick Settings on the left, the clock in the middle, every other icon on the right, including those of other extensions. Menus open right below it.
- **Round Quick Settings**: the sound and brightness sliders first, then round buttons, with Settings at the right end and Power Off below it. The install asks which of GNOME's buttons you want.
- **Caffeine**: a cup among those buttons keeps the computer awake for as long as it is on, even behind the lock screen.
- **Built-in tray icons**: apps that run in the background (chat apps, game launchers, sync tools…) get their icon in the island. Recent icons (StatusNotifierItem / AppIndicator) and old-style ones (XEmbed, e.g. Wine apps) both work, with no other extension. If the AppIndicator extension is enabled, Unsiria Islands leaves the job to it.
- **Floating dock**: your favorite and running apps, on the desktop and in the overview. A minimized window shrinks into the icon of its app, and comes back from it.
- **Smart hiding**: both slide away as soon as a window touches them, and come back when the pointer stays at the screen edge, even over a fullscreen app (a terminal, a browser…). Nothing covers a fullscreen game (Wine and Proton, Steam, or any app of the Game category) while you play; once you switch to another window over it, they come back the same way. While your screen is recorded or shared, the island stays in sight: the sign that says so and its Stop button are in it.

### Windows and apps

- **Real blur**: app windows are translucent and blur what is really behind them, other windows included, in the overview too. GNOME apps, older GTK apps and Qt apps share the same glass, and so does the title bar of Electron apps and of the bookmarks of Zen and Firefox.
- **Rounded corners everywhere**: browsers, windowed games and apps built around a web page get the same corners as GNOME apps.
- **Round icons everywhere**: a round icon theme, and apps it does not know are rounded automatically.
- **Minimize and maximize buttons** on every window.
- **Matching system popups**: tooltips, volume, Alt+Tab, workspace switcher, screenshot tool and on-screen keyboard are made of the same glass as the menus; system dialogs (password, power off) of a lighter one.
- **High Contrast**: with that GNOME setting on, everything turns opaque, with a light outline, on the login and lock screens too.

### The session

- **Login and lock screens**: your own wallpaper, blurred and dimmed, with the same island as the desktop (without the tray icons), and in Quick Settings the same round buttons: those you chose at install, or changed since. Settings keeps its place there, dimmed: GNOME does not open it before you are in. On the login screen, Do Not Disturb and Caffeine only count until you log in. On the lock screen, the calendar and the notifications stay behind the lock.
- **Smooth login and logout**: a fade through black, both ways, hides the second or two during which GNOME freezes the screen. The session starts on the desktop instead of the overview.
- **No long black screen**: with a high refresh rate or HDR, the monitor used to go black for several seconds at logout, each time its mode changed. The login screen and the boot console now use the mode of your desktop (offered by the install, from the next start of the computer).
- **Quick logout**: GNOME no longer hangs for several seconds when a Wine game or another X11 app is open.
- **Variable refresh rate for games only**: on a screen that supports it (VRR), keep the variable rate for fullscreen games and videos and a fixed one on the desktop, where some screens (OLED especially) flicker.
- **Matching terminal**: Ghostty, the starship prompt and fastfetch in the same colors.

## Requirements

GNOME 51 on Wayland. The install script targets Arch Linux and CachyOS; the extension alone installs on any GNOME 51.

## Install

1. Download `unsiria-pack.zip` from the [latest release](https://github.com/Unsirian/unsiria-islands/releases/latest) and extract it **in your home folder** (on a USB stick, it would lose the links of the icon theme, and the script would refuse to go on).
2. Open a terminal in the extracted folder and run, without `sudo`:

   ```bash
   bash install.sh
   ```

3. Log out, then log back in.

The script asks a few questions (Enter keeps the usual answer), and your password for the missing packages and the login screen. It never uninstalls anything, and keeps a copy of the files it replaces (`….before-unsiria`, or `….unsiria-old` for a file of the pack that you changed). If a step fails, the others go on, and the script says at the end what is missing.

The repository itself (`git clone`, or GitHub's "Download ZIP") cannot be installed: it has neither the icon theme nor the built extension.

**To update**, run the script of the new pack: Enter keeps all you chose before.

<details>
<summary><b>What is in the pack</b></summary>

| Item | Role |
|---|---|
| `unsiria-islands@unsiria.shell-extension.zip` | The extension: island, dock, glass menus, blur, rounded window corners, round app icons. |
| `gtk/` | Catppuccin Macchiato colors inside GTK apps. |
| `qt/` | The same colors and glass for Qt apps (Kvantum theme), and a theme for the CachyOS package installer. |
| `icons/Unsiria-Round/` | Round icon theme: Tela Circle dark plus a few added icons (Faugus, CachyOS…). |
| `terminal/` | The Ghostty terminal and its config, fastfetch fitted to the window width, starship prompt. |
| `login/` | The blurred wallpaper and the colors of the login screen, the island of the login and lock screens. |
| `session/` | Three systemd files: one keeps logging out quick when an X11 app (a Wine game…) is open, one starts each session with opaque app windows until the extension blurs behind them, the last keeps the screen on between the session and the login screen. |
| `gnome/` | A few GNOME settings (mouse, shortcuts, Files), offered by the install. |
| `wallpaper/` | The wallpaper of the screenshots, two wolves under the moon (8000×3348), offered by the install. |
| `install.sh` | Installs all of it in one go. |
| `uninstall.sh` | Removes all of it. |
| `old-packs.sha256` | Checksums of the files installed by the packs up to 1.4, so that the scripts do not take them for yours. |

</details>

<details>
<summary><b>What the script does, step by step</b></summary>

First of all, if Ghostty is not installed, it asks whether you want it (Enter for yes, `n` for no: its config is then skipped and your current terminal stays). It then installs the missing packages (`sudo pacman -S adw-gtk-theme kvantum qt6ct ghostty starship ttf-martian-mono-nerd noto-fonts-emoji evolution-data-server`). The last two are often missing from a fresh GNOME: without them, emoji are empty squares and the calendar of the island shows no event. It never uninstalls anything: your apps stay as they are.

1. **Extension**: installs it with `gnome-extensions install`, then enables it. It also puts `~/.config/systemd/user/org.gnome.Shell@.service.d/unsiria-logout.conf`: when the session ends, systemd stops GNOME Shell and its Xwayland together, and with an X11 window open (a Wine game, for example) GNOME Shell then waits for the dead Xwayland until it is killed, 5 s later. With this file, only GNOME Shell is asked to stop, and it closes Xwayland itself.
   When a screen supports a variable refresh rate (VRR), the script asks how to use it: **Automatic** (Enter: only for fullscreen games and videos, a fixed rate on the desktop), **Never** or **Always**. GNOME's own switch (Settings, Displays) can only put it on the whole desktop, so the extension handles it: it switches the rate alone, keeping the resolution and HDR, and GNOME asks nothing. While this choice is set, that switch in Settings follows it. To hand the choice back to Settings: `dconf reset /org/gnome/shell/extensions/unsiria-islands/variable-refresh-rate`.
   It then shows the buttons that Quick Settings will have, and Enter keeps them. Answer `y` to choose them one by one: network, Bluetooth, power mode, airplane mode, Do Not Disturb, Caffeine, Night Light, screenshot, lock, keyboard backlight, screen rotation. A button stays hidden when your computer has no use for it, such as Bluetooth without an adapter.
   Last, it offers to keep the screen on when you log out (Enter for yes): between the session and the login screen, nobody holds the graphics card for a moment, the system changes the screen mode, and the monitor may go black for a few seconds. Three things prevent it. `~/.config/systemd/user/unsiria-keep-screen.service` holds the card meanwhile: a tiny program, asleep the rest of the time, that stops by itself once the login screen is there. Answering `n` later removes it.
   With the same answer, the login screen gets your screen settings (resolution, refresh rate, HDR): by default it uses the monitor's own mode, often 60 Hz without HDR, and the monitor goes black to change it, at logout and at login. The script copies `~/.config/monitors.xml` to `/etc/xdg/monitors.xml`, which also serves accounts that never set their screens. A file already there that is not from the pack is left alone. After a change in Settings, Displays, run `install.sh` again to update the copy.
   The kernel's text console, on screen for a moment in between, gets the same resolution and refresh rate, through its `video=` option. With CachyOS's systemd-boot manager, the script puts it in `/etc/sdboot-manage.conf.d/90-unsiria-console-mode.conf` and updates the boot entries (`sdboot-manage gen`): it counts from the next start of the computer. With another boot loader, it shows the option to add. A `video=` option of your own is left alone.
   When you run the script again, to update, it asks a single question instead: Enter keeps all you chose before, wallpaper included; `n` asks each question again, with your last answers on Enter.
2. **App colors**:
   - puts `gtk-4.0/gtk.css` and `gtk-3.0/gtk.css` in `~/.config/`, each with two versions next to it. The first (`gtk.css.glass`) makes windows translucent like the content of Files, Macchiato mantle at 40 %, and the extension blurs what lies behind them: recent GNOME apps (libadwaita) as well as older GTK apps and GTK 4 apps without libadwaita, such as PulseAudio Volume Control (adw-gtk3 theme). The other (`gtk.css.opaque`) is for when nothing is blurred. Each session starts with the opaque one (`~/.config/systemd/user/org.gnome.Shell@.service.d/unsiria-glass.conf`) and the extension puts the translucent one in place as it starts: if it is off, or not made for a new version of GNOME, apps stay readable. The terminal and Qt apps work the same way;
   - if a different file was already there, it is kept next to it as `gtk.css.before-unsiria`;
   - switches GNOME to the dark style;
   - lets Flatpak apps read these two files;
   - for Qt apps, puts Catppuccin's Kvantum theme in `~/.config/Kvantum/`, made translucent like the GTK apps, `~/.config/qt6ct/qt6ct.conf` and `~/.config/environment.d/unsiria-qt.conf`, which hands Qt over to qt6ct from the next login. The CachyOS package installer, which draws its own content, gets an Unsiria theme of its own and its transparency switched on (`~/.config/CachyOS/`). Without Kvantum or qt6ct, older GTK apps stay opaque: Qt reads their colors, and paints translucent ones in black.
3. **Icons**: puts the `Unsiria-Round` theme in `~/.local/share/icons/` and selects it as the icon theme. Apps this theme does not know, even ones installed later, are rounded by the extension in the dock, the app grid and Alt+Tab: a square tile is cut into a circle, a logo with no background is centered on a disc.
4. **Terminal**:
   - if Ghostty is there, puts its config in `~/.config/ghostty/config.ghostty`: Catppuccin Macchiato theme, Martian Mono font (without it, the JetBrains Mono bundled with Ghostty), Ctrl+C to copy the selected text (with nothing selected, it interrupts the program as usual), Ctrl+V to paste, Ctrl+Shift+C to interrupt in any case;
   - puts `~/.config/fastfetch/config.jsonc`, `~/.config/fish/functions/fastfetch.fish` (the box follows the window width), `~/.config/starship.toml` and `~/.config/fish/conf.d/unsiria-starship.fish` (starts the prompt);
   - as with the colors, a different file already there is kept as `….before-unsiria`.
5. **Wallpaper**: offers the wallpaper of the screenshots (Enter for yes the first time, `n` for no: yours stays), copied to `~/.local/share/backgrounds/`.
   **Login and lock screens**: shows your wallpaper on the login screen, blurred and dimmed like the lock screen, instead of the gray background. Since this theme is shared by the whole system, the script:
   - keeps a copy of the original GNOME Shell theme in `/usr/local/lib/unsiria/`;
   - replaces the login screen background rule in that theme (black at first, then your wallpaper fades in), and adds the Unsiria colors: round buttons, "Not listed?" and the account row transparent over the blurred background (readable on any screen), password box under a light veil;
   - repaints the dark style of that theme (used by the login and lock screens) in Macchiato: each GNOME gray becomes the Macchiato shade of the same depth, its blue becomes Macchiato blue, its red, orange and yellow the Macchiato ones. The light and high-contrast styles are left as they are;
   - adds a pacman hook (`/etc/pacman.d/hooks/unsiria-login.hook`) that redoes this replacement after each GNOME update;
   - creates `/var/lib/unsiria-login/`, where the blurred image goes: the install makes the first one, then the extension redoes it on its own when you change your wallpaper (GNOME `.xml` slideshows are ignored).
   - installs the island of the login screen: a small extension of its own (`unsiria-islands-login@unsiria`, in `/usr/share/gnome-shell/extensions/`) that only runs there and on the lock screen, switched on in the settings of the login screen (`/etc/dconf/profile/gdm` and `/etc/dconf/db/gdm.d/90-unsiria-login`) and, for the lock screen, in your own list of enabled extensions. It gathers Quick Settings, the clock and the other icons at the top center, and opens their menus right below. On the lock screen, where GNOME shows no clock in its bar, it adds the date and time, as a label that does not open;
   - copies the symbolic icons of the pack's icon theme to `/usr/share/icons/Unsiria-Login`, a hidden theme selected in the settings of the login screen alone: that screen cannot read the themes of your home folder, and its island would show GNOME's network and sound icons instead of your desktop's.
   If several accounts install the pack, the last one's wallpaper is shown. This step is skipped outside Arch and CachyOS.
6. **GNOME settings**: offers those of the pack (Enter for yes the first time, `n` for no: yours stay), listed in `gnome/settings.txt`. The mouse without acceleration and a bit faster, Num Lock on, no hot corner, Super+F for a new window of your files, Shift+Super+S for a screenshot instead of Print Screen, a power button that asks what to do, Night Light on fixed hours, Files as a list. What each one was before is kept for `uninstall.sh`. The apps of your dock are never touched: pin those you want with a right click on their icon.

</details>

<details>
<summary><b>Install the extension alone, by hand</b></summary>

```bash
gnome-extensions install --force unsiria-islands@unsiria.shell-extension.zip
```

Log out, log back in, then:

```bash
gnome-extensions enable unsiria-islands@unsiria
```

</details>

## Change a choice later

Run `install.sh` again and answer `n` when it offers to keep what you chose last time, or use these commands.

**Buttons of Quick Settings**, among `network`, `bluetooth`, `power-mode`, `airplane-mode`, `do-not-disturb`, `caffeine`, `night-light`, `screenshot`, `lock`, `keyboard-backlight` and `auto-rotate`. The login and lock screens follow:

```bash
dconf write /org/gnome/shell/extensions/unsiria-islands/quick-settings-buttons "['network', 'power-mode', 'do-not-disturb', 'caffeine']"
```

**Variable refresh rate**: `fullscreen` (games and videos only), `never` or `always`. Until you choose, the extension leaves it to GNOME.

```bash
dconf write /org/gnome/shell/extensions/unsiria-islands/variable-refresh-rate "'fullscreen'"
```

<details>
<summary><b>Opaque windows instead of translucent ones</b></summary>

The blur behind apps comes from the files `~/.config/gtk-4.0/gtk.css` (recent GNOME apps) and `~/.config/gtk-3.0/gtk.css` (older GTK apps). The extension takes the translucent version from `gtk.css.glass`: without that file, the opaque one stays. For opaque windows:

```bash
rm ~/.config/gtk-4.0/gtk.css.glass; cp ~/.config/gtk-4.0/gtk.css.opaque ~/.config/gtk-4.0/gtk.css
```

```bash
rm ~/.config/gtk-3.0/gtk.css.glass; cp ~/.config/gtk-3.0/gtk.css.opaque ~/.config/gtk-3.0/gtk.css
```

Apps pick up the change the next time they start.

For Qt apps, remove the file that hands them over to qt6ct, then log out and back in: they get back their default look. The CachyOS package installer has its own switch: turn transparency off in its settings.

```bash
rm ~/.config/environment.d/unsiria-qt.conf
```

</details>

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
- gives back the GNOME settings you had before those of the pack, except the ones you changed since;
- removes the screen settings given to the login screen (`/etc/xdg/monitors.xml`), unless that file was changed since, and the `video=` option given to the kernel;
- leaves the packages installed (`adw-gtk-theme`, `kvantum`, `qt6ct`, `ghostty`, `starship`, `ttf-martian-mono-nerd`, `noto-fonts-emoji`, `evolution-data-server`), in case you use them.

Disabling the extension alone restores GNOME's top bar, dash and window buttons as they were. App windows turn opaque, those already open the next time they start; the pack's colors, icons and login screen stay until `uninstall.sh`. One exception: the CachyOS package installer has its own transparency switch, to turn off in its settings.

## Performance

The blur is computed once and then kept in memory: it is only redone when something moves where it sits, and at most 60 times per second, even on a faster display. When the desktop is idle, nothing runs.

Measured on 23 December 2026 on a powerful PC (Ryzen 7 9800X3D, GeForce RTX 5090) with a 3440×1440 display at 360 Hz. The figures are the share of one processor core used by GNOME Shell's main thread; a smaller machine will spend more.

| Situation | Without the extension | With it |
|---|---|---|
| Idle desktop | 0 % | 0 % |
| A terminal scrolling continuously | 5 % | 8 % |
| A blurred window in front of that terminal | 7 % | 13 % |

## The design in short

| Rule | Value |
|---|---|
| Palette | Catppuccin Macchiato, Blue accent `#8aadf4`. The only one: GNOME's accent color and light style do not change the look |
| Glass | One material everywhere: `#1e2030` at 40 % over a real blur, for app windows as for the island, the dock, menus and banners; cards in `#333b51` at 60 % (Macchiato's surface0, bluer and just as light), and system dialogs (password, power off) in that same tone over the blur; opaque where nothing is blurred (overview, login screen dialogs, menus and panels of the apps), and for apps while the extension is off |
| Blur | radius 30, slightly dimmed, light content behind toned down so the text stays readable over a white window, and gray or warm content drawn toward the accent blue; the same for the desktop and for windows |
| Corners | 16 px for surfaces, 12 px for the cards and tiles inside them, pills for buttons; 15 px for windows, like libadwaita |
| Veils | 12 % on hover, 20 % when pressed or selected, 10 % for borders |
| Cards and buttons | one shade lighter on hover, two when pressed |
| Keyboard focus | a blue ring; a light one around what is already blue |

## The repository

| Folder | Contents |
|---|---|
| `unsiria-islands@unsiria/` | The extension: `stylesheet.css` (desktop colors and corners), `blur.js` (blur), `windows.js` (window blur and corners), `panelLook.js` (island), `quickMenu.js`, `caffeine.js` and `tooltip.js` (Quick Settings), `sessionFade.js` (login and logout), `tray.js` and `trayButton.js` (tray icons), `dock.js`, `glass.js` (menus and banners), `autoHider.js` (hiding), `appIcons.js` (round icons), `highContrast.js` (High Contrast). |
| `gtk/` | App colors for GTK 4 and GTK 3 (translucent or opaque), Text Editor color scheme. |
| `qt/` | Qt app colors: Kvantum theme, qt6ct, theme of the CachyOS package installer. |
| `terminal/` | Ghostty, fastfetch, starship and fish config. |
| `login/` | Blurred background and colors of the login screen, island (`unsiria-islands-login@unsiria/`) of the login and lock screens. The files it shares with the desktop's extension are copies: run `scripts/login-copies.sh` after changing one. |
| `session/` | The systemd settings for a quick logout and for opaque apps without the extension (`org.gnome.Shell@.service.d/unsiria-logout.conf`, `unsiria-glass.conf`) and the service that keeps the screen on (`unsiria-keep-screen.service`). |
| `gnome/` | GNOME settings offered by the install. |
| `wallpaper/` | The wallpaper of the screenshots. |
| `icons/custom/` | Icons added to the Tela Circle theme. |
| `install.sh`, `uninstall.sh` | The pack's install and removal scripts. |
| `scripts/` | Working tools: `pack.sh` builds the pack, `login-copies.sh` updates the login screen's copies, `deploy.sh` copies the extension to the test PC, `test.sh` runs the tests, `nested.sh` opens a GNOME test session. |
| `tests/` | Tests of the logic (blur geometry, hiding, icons, scripts). |

The scripts work on a GNOME PC reached over SSH (on Linux, `pack.sh` does without it): copy `scripts/remote.conf.example` to `scripts/remote.conf` and fill in your machine.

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
