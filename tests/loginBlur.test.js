import {assertEqual} from './assert.js';
import {
    activeUri, blurPixels, boxSizes, darken, sourceKey, usableUri, workSize,
} from '../unsiria-islands@unsiria/lib/loginBlur.js';

const SCREEN = {width: 3440, height: 1440};

function image(width, height, channels, value) {
    return new Uint8Array(width * height * channels).fill(value);
}

export const tests = {
    'image 8K : réduite pour couvrir le sixième de l\'écran': () => assertEqual(
        workSize({width: 8000, height: 3348}, SCREEN, 1), {width: 574, height: 240, sigma: 7.5}),
    'image moins large que l\'écran : c\'est la hauteur qui décide': () => assertEqual(
        workSize({width: 1000, height: 400}, SCREEN, 1), {width: 600, height: 240, sigma: 7.5}),
    'petite image : jamais agrandie, flou réduit d\'autant': () => assertEqual(
        workSize({width: 300, height: 100}, SCREEN, 1), {width: 300, height: 100, sigma: 3.125}),
    'interface à l\'échelle 2 : flou deux fois plus large': () => assertEqual(
        workSize({width: 8000, height: 3348}, SCREEN, 2).sigma, 15),

    'boîtes pour sigma 7,5': () => assertEqual(boxSizes(7.5), [15, 15, 15]),
    'boîtes pour sigma racine de 2': () => assertEqual(boxSizes(Math.SQRT2), [3, 3, 3]),

    'image unie : le flou ne la change pas': () => {
        const data = image(20, 10, 3, 100);
        blurPixels(data, 20, 10, 60, 3, 7.5);
        assertEqual(data.every(v => v === 100), true);
    },
    'point lumineux : étalé symétriquement, sans perdre de lumière': () => {
        const data = image(9, 1, 3, 0);
        data.fill(255, 12, 15);
        blurPixels(data, 9, 1, 27, 3, Math.SQRT2);
        const red = [...Array(9).keys()].map(i => data[i * 3]);
        assertEqual(red.indexOf(Math.max(...red)), 4, 'maximum');
        for (let k = 1; k <= 4; k++)
            assertEqual(red[4 - k], red[4 + k], `symétrie ${k}`);
        const sum = red.reduce((a, b) => a + b, 0);
        assertEqual(sum >= 252 && sum <= 258, true, `somme ${sum}`);
    },
    'alpha : ni flouté ni assombri': () => {
        const data = image(4, 4, 4, 0);
        for (let i = 3; i < data.length; i += 4)
            data[i] = 255;
        data[0] = 255;
        blurPixels(data, 4, 4, 16, 4, Math.SQRT2);
        darken(data, 4, 4, 16, 4, 0.65);
        for (let i = 3; i < data.length; i += 4)
            assertEqual(data[i], 255, `alpha ${i}`);
    },
    'assombri à 65 %': () => {
        const data = new Uint8Array([200, 100, 0]);
        darken(data, 1, 1, 3, 3, 0.65);
        assertEqual([...data], [130, 65, 0]);
    },

    'mode sombre : fond sombre': () => assertEqual(activeUri('prefer-dark', 'a', 'b'), 'b'),
    'mode sombre sans fond sombre : fond clair': () => assertEqual(activeUri('prefer-dark', 'a', ''), 'a'),
    'mode clair : fond clair': () => assertEqual(activeUri('default', 'a', 'b'), 'a'),

    'image locale : utilisable': () => assertEqual(usableUri('file:///x/loups.png'), true),
    'diaporama GNOME : ignoré': () => assertEqual(
        usableUri('file:///usr/share/backgrounds/gnome/adwaita-timed.xml'), false),
    'diaporama en majuscules : ignoré': () => assertEqual(usableUri('FILE.XML'), false),
    'aucun fond : ignoré': () => assertEqual(usableUri(''), false),
    'image en ligne : ignorée': () => assertEqual(usableUri('https://x/y.png'), false),

    'repère du fond d\'origine': () => assertEqual(
        sourceKey('file:///a.png', 1700000000, SCREEN), 'file:///a.png|1700000000|3440x1440'),
};
