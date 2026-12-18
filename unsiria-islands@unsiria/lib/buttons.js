// Ajoute « réduire » et « agrandir » à la disposition des boutons de fenêtre
// (format GNOME « gauche:droite »), à côté du bouton fermer.
export function withMinMax(layout) {
    const [left = '', right = ''] = layout.split(':');
    const split = side => side.split(',').filter(Boolean);
    let leftButtons = split(left);
    let rightButtons = split(right);
    const all = [...leftButtons, ...rightButtons];
    if (all.includes('minimize') && all.includes('maximize'))
        return layout;

    const withoutMinMax = buttons => buttons.filter(b => b !== 'minimize' && b !== 'maximize');
    leftButtons = withoutMinMax(leftButtons);
    rightButtons = withoutMinMax(rightButtons);

    if (leftButtons.includes('close'))
        leftButtons.splice(leftButtons.indexOf('close') + 1, 0, 'minimize', 'maximize');
    else if (rightButtons.includes('close'))
        rightButtons.splice(rightButtons.indexOf('close'), 0, 'minimize', 'maximize');
    else
        rightButtons.push('minimize', 'maximize', 'close');

    return `${leftButtons.join(',')}:${rightButtons.join(',')}`;
}
