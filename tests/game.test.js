import {assertEqual} from './assert.js';
import {isGame, usedOverFullscreen} from '../unsiria-islands@unsiria/lib/game.js';

const terminal = {categories: 'System;TerminalEmulator;', wmClass: 'com.mitchellh.ghostty', program: '/usr/bin/ghostty'};
const proton = '/home/me/.local/share/Steam/compatibilitytools.d/Proton/files/lib/wine/x86_64-unix/wine-preloader';

export const tests = {
    'a terminal is not a game': () => assertEqual(isGame(terminal), false),
    'nor is a browser whose program cannot be read': () => assertEqual(
        isGame({categories: 'Network;WebBrowser;', wmClass: 'zen', program: null}), false),
    'nor is an app without categories': () => assertEqual(isGame({...terminal, categories: ''}), false),
    'an app of the Game category is': () => assertEqual(isGame({...terminal, categories: 'Game;'}), true),
    'the category is a whole word': () => assertEqual(isGame({...terminal, categories: 'GameTools;'}), false),
    'a window of Proton is': () => assertEqual(isGame({...terminal, wmClass: 'steam_app_faugus5dd8f7d6'}), true),
    'a window named after its .exe is': () => assertEqual(isGame({...terminal, wmClass: 'Wow.exe'}), true),
    'a program run by Wine is': () => assertEqual(isGame({...terminal, program: proton}), true),
    'a game installed by Steam is': () => assertEqual(
        isGame({...terminal, program: '/home/me/.local/share/Steam/steamapps/common/Hades/Hades'}), true),
    'an app GNOME does not know is, in doubt': () => assertEqual(isGame({...terminal, categories: null}), true),
    'a window used after the game is over it': () => assertEqual(
        usedOverFullscreen([{fullscreen: false}, {fullscreen: true}]), true),
    'back in the game, nothing is over it': () => assertEqual(
        usedOverFullscreen([{fullscreen: true}, {fullscreen: false}]), false),
    'a game that covers the screen on its own is not listed: nothing is over it': () => assertEqual(
        usedOverFullscreen([{fullscreen: false}]), false),
    'nor without any window': () => assertEqual(usedOverFullscreen([]), false),
};
