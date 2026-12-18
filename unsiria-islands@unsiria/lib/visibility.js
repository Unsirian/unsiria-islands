// Doit-on afficher l'élément (îlot ou dock) ? Toujours dans la vue d'ensemble,
// sinon seulement s'il n'est pas recouvert, sauf survol ou menu ouvert.
export function shouldShow({covered, hovered, menuOpen, inOverview}) {
    return inOverview || menuOpen || hovered || !covered;
}
