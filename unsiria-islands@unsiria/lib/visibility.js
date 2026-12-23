// Should the actor (island or dock) be shown? Always in the overview, otherwise only if
// it is not covered, unless hovered, with a menu open, or pinned (it holds something that must
// stay in sight).
export function shouldShow({covered, hovered, menuOpen, inOverview, pinned = false}) {
    return inOverview || menuOpen || hovered || pinned || !covered;
}
