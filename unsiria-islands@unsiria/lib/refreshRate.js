// Variable refresh rate (VRR) of each screen, in the terms of GNOME's display settings
// (org.gnome.Mutter.DisplayConfig): a mode has an id such as "3440x1440@359.977" when its rate
// is fixed, and the same id followed by "+vrr" when it varies.
const VARIABLE = '+vrr';

// Should a screen run at a variable rate? `setting`: 'never', 'fullscreen' (only while a
// fullscreen app such as a game or a video is on it, like KDE's "Automatic") or 'always'.
export function wantsVariable(setting, inFullscreen) {
    return setting === 'always' || (setting === 'fullscreen' && inFullscreen);
}

// The fixed or variable twin of `modeId` among `modeIds`, or `modeId` itself when there is
// none (a screen without VRR).
export function twinMode(modeId, modeIds, variable) {
    const fixed = modeId.endsWith(VARIABLE) ? modeId.slice(0, -VARIABLE.length) : modeId;
    const twin = variable ? fixed + VARIABLE : fixed;
    return modeIds.includes(twin) ? twin : modeId;
}

// Screens of `state` (GetCurrentState, unpacked) with their current mode:
// [{connector, modeId, modeIds}].
export function screens(state) {
    const [, monitors] = state;
    return monitors.map(([spec, modes]) => ({
        connector: spec[0],
        modeId: modes.find(mode => mode[6]['is-current'])?.[0] ?? null,
        modeIds: modes.map(mode => mode[0]),
    })).filter(screen => screen.modeId !== null);
}

// The configuration that gives each screen of `state` the mode `wanted(screen)` returns, all
// else as it is (place, scale, rotation, color mode such as HDR, layout, screens lent to a VR
// headset): {logicalMonitors, properties}, in the order of ApplyMonitorsConfig, with plain
// values. Null when every screen already runs the mode wanted.
export function configFor(state, wanted) {
    const [, monitors, logicalMonitors, properties] = state;
    const byConnector = new Map(monitors.map(monitor => [monitor[0][0], monitor]));
    const current = new Map(screens(state).map(screen => [screen.connector, screen]));
    let changed = false;

    const logical = logicalMonitors.map(([x, y, scale, transform, primary, specs]) => [
        x, y, scale, transform, primary,
        specs.map(([connector]) => {
            const screen = current.get(connector);
            const modeId = wanted(screen);
            changed ||= modeId !== screen.modeId;
            const props = byConnector.get(connector)[2];
            const settings = {};
            if ('color-mode' in props)
                settings.colorMode = props['color-mode'];
            if ('rgb-range' in props)
                settings.rgbRange = props['rgb-range'];
            if ('is-underscanning' in props)
                settings.underscanning = props['is-underscanning'];
            return [connector, modeId, settings];
        }),
    ]);
    if (!changed)
        return null;

    const global = {};
    if (properties['supports-changing-layout-mode'])
        global.layoutMode = properties['layout-mode'];
    const forLease = monitors.filter(([, , props]) => props['is-for-lease']).map(([spec]) => spec);
    if (forLease.length > 0)
        global.forLease = forLease;
    return {logicalMonitors: logical, properties: global};
}
