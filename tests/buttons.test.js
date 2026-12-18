import {assertEqual} from './assert.js';
import {withMinMax} from '../unsiria-islands@unsiria/lib/buttons.js';

export const tests = {
    'adds buttons before close on the right': () =>
        assertEqual(withMinMax('appmenu:close'), 'appmenu:minimize,maximize,close'),
    'gnome default': () => assertEqual(withMinMax(':close'), ':minimize,maximize,close'),
    'close on the left keeps its side': () =>
        assertEqual(withMinMax('close:appmenu'), 'close,minimize,maximize:appmenu'),
    'already complete is unchanged': () =>
        assertEqual(withMinMax('appmenu:minimize,maximize,close'), 'appmenu:minimize,maximize,close'),
    'only the missing one is added': () =>
        assertEqual(withMinMax(':maximize,close'), ':minimize,maximize,close'),
    'no close button adds them on the right': () => assertEqual(withMinMax('appmenu:'), 'appmenu:minimize,maximize,close'),
};
