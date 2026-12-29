// Windows program run by Wine or Proton, whose loader is the program Linux sees, or game
// installed by Steam.
const GAME_PROGRAM = /\/wine[^/]*(\/|$)|\/steamapps\/common\//;
// Steam and the launchers built on Proton name windows steam_app_…; Wine, after the .exe.
const GAME_CLASS = /^steam_app_|^gamescope|\.exe$/i;

// Is a fullscreen window a game? Nothing may come over one, so in doubt it is: an app GNOME does
// not know. `categories`: those of its .desktop file, null without one; `wmClass`: the class of the
// window; `program`: the file its process runs, null when it cannot be read.
export function isGame({categories, wmClass, program}) {
    return categories === null || categories.split(';').includes('Game') ||
        GAME_CLASS.test(wmClass ?? '') || GAME_PROGRAM.test(program ?? '');
}
