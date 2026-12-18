// Style class carried by every tray icon button: the island keeps those at its far right.
export const TRAY_CLASS = 'unsiria-islands-tray';

// Left to right: icons other extensions put on the left, Quick Settings, the clock, the other
// right-hand icons, then the tray icons.
const ZONES = ['left', 'quick', 'clock', 'right', 'tray'];

// Power, network and sound lead the Quick Settings icons.
const FIRST_INDICATORS = ['_system', '_network', '_volumeOutput'];

// `zones`: the zone of each island child, in their current order. Returns the indices in the
// wanted order; children of a same zone keep their relative order.
export function islandOrder(zones) {
    return zones
        .map((zone, index) => index)
        .sort((a, b) => ZONES.indexOf(zones[a]) - ZONES.indexOf(zones[b]) || a - b);
}

export function indicatorOrder(names) {
    return [
        ...FIRST_INDICATORS.filter(name => names.includes(name)),
        ...names.filter(name => !FIRST_INDICATORS.includes(name)),
    ];
}
