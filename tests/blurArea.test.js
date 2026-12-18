import {assertEqual} from './assert.js';
import {capacity, downscale, refreshGroup, visibleArea} from '../unsiria-islands@unsiria/lib/blurArea.js';

const SCREEN = {width: 3440, height: 1440};
// Marge de redessin, puis trois flous : A et B se croisent, B et C aussi, pas A et C.
const MARGIN = 4;
const A = {x: 0, y: 0, width: 400, height: 300};
const B = {x: 300, y: 200, width: 400, height: 300};
const C = {x: 650, y: 450, width: 400, height: 300};
const FAR = {x: 2000, y: 900, width: 400, height: 300};

export const tests = {
    'zone entière à l\'écran : élargie aux pixels entiers': () => assertEqual(
        visibleArea({x: 100.4, y: 50.6, width: 400, height: 300}, SCREEN),
        {x: 100, y: 50, width: 401, height: 301}),
    'zone qui dépasse en haut à gauche : seule la partie visible': () => assertEqual(
        visibleArea({x: -8, y: -5, width: 700, height: 420}, SCREEN),
        {x: 0, y: 0, width: 692, height: 415}),
    'zone qui dépasse en bas à droite': () => assertEqual(
        visibleArea({x: 3000, y: 1000, width: 700, height: 600}, SCREEN),
        {x: 3000, y: 1000, width: 440, height: 440}),
    'zone hors de l\'écran : rien': () => assertEqual(
        visibleArea({x: 3440, y: 100, width: 700, height: 600}, SCREEN), null),
    'zone vide : rien': () => assertEqual(
        visibleArea({x: 100, y: 100, width: 0, height: 600}, SCREEN), null),

    'grande zone : floutée au quart de sa taille': () => assertEqual(downscale(800, 600), 4),
    'zone étroite : floutée à la moitié de sa taille': () => assertEqual(downscale(700, 40), 2),

    'image de travail : par paliers de 256 pixels': () => assertEqual(capacity(700, 0), 768),
    'image de travail déjà assez grande : gardée': () => assertEqual(capacity(700, 1024), 1024),
    'image de travail trop petite : agrandie': () => assertEqual(capacity(1025, 1024), 1280),

    'flou seul : refait seul': () => assertEqual(refreshGroup([1], [A, FAR], MARGIN), [1]),
    'flous qui se croisent : refaits ensemble': () => assertEqual(refreshGroup([0], [A, B, FAR], MARGIN), [0, 1]),
    'de proche en proche': () => assertEqual(refreshGroup([0], [A, B, C], MARGIN), [0, 1, 2]),
    'demandé deux fois : refait une fois': () => assertEqual(refreshGroup([0, 0], [A, FAR], MARGIN), [0]),
    'fenêtres côte à côte : le redessin déborde, refaites ensemble': () => assertEqual(
        refreshGroup([0], [A, {x: 400, y: 0, width: 400, height: 300}], MARGIN), [0, 1]),
    'flou qui n\'est pas affiché : laissé': () => assertEqual(refreshGroup([0], [A, null, B], MARGIN), [0, 2]),
};
