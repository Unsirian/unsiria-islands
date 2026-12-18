import {assertEqual} from './assert.js';
import {menuTree, stripMnemonic} from '../unsiria-islands@unsiria/lib/dbusMenu.js';

export const tests = {
    'mnemonics': () => assertEqual(
        [stripMnemonic('_Quit'), stripMnemonic('A__B'), stripMnemonic('Sa_ve')], ['Quit', 'A_B', 'Save']),
    'plain item': () => assertEqual(menuTree([0, {}, [[1, {label: '_Open'}, []]]]),
        [{id: 1, kind: 'item', label: 'Open', enabled: true, toggle: null, checked: false, children: []}]),
    'separator': () => assertEqual(menuTree([0, {}, [[2, {type: 'separator'}, []]]])[0].kind, 'separator'),
    'check and radio': () => assertEqual(
        menuTree([0, {}, [
            [3, {'toggle-type': 'checkmark', 'toggle-state': 1}, []],
            [4, {'toggle-type': 'radio', 'toggle-state': 0}, []],
        ]]).map(n => [n.toggle, n.checked]), [['check', true], ['radio', false]]),
    'disabled': () => assertEqual(menuTree([0, {}, [[5, {label: 'x', enabled: false}, []]]])[0].enabled, false),
    'hidden dropped': () => assertEqual(
        menuTree([0, {}, [[6, {visible: false}, []], [7, {label: 'y'}, []]]]).map(n => n.id), [7]),
    'submenu, nested': () => {
        const [node] = menuTree([0, {}, [
            [8, {label: 'More', 'children-display': 'submenu'}, [[9, {label: 'a'}, [[10, {label: 'b'}, []]]]]],
        ]]);
        assertEqual([node.kind, node.children[0].kind, node.children[0].children[0].id], ['submenu', 'submenu', 10]);
    },
    'missing or odd properties': () => assertEqual(menuTree([0, {}, [[11, {label: 42}, []]]])[0],
        {id: 11, kind: 'item', label: '', enabled: true, toggle: null, checked: false, children: []}),
    'all hidden: empty': () => assertEqual(menuTree([0, {}, [[12, {visible: false}, []]]]), []),
    'no children': () => assertEqual(menuTree([0, {}, []]), []),
};
