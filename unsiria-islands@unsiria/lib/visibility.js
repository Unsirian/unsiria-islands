// Should the actor (island or dock) be shown? Always in the overview, otherwise only if
// it is not covered, unless hovered or with a menu open.
export function shouldShow({covered, hovered, menuOpen, inOverview}) {
    return inOverview || menuOpen || hovered || !covered;
}
