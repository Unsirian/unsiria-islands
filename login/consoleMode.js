// Between the session and the login screen, the kernel puts its text console back on screen, in the
// monitor's default mode (often 60 Hz): the monitor goes black twice, to change mode and back. The
// kernel's `video=` option gives the console the mode of the desktop instead.

// Options for the screens of `state` (Mutter's GetCurrentState, unpacked) that are not in their
// default mode. `connectors`: the kernel's names for the screen connectors.
export function consoleModes(state, connectors) {
    const [, monitors, logicalMonitors] = state;
    const used = logicalMonitors.flatMap(([, , , , , specs]) => specs.map(([connector]) => connector));
    return monitors.flatMap(([[connector], modes]) => {
        const name = [connector, connector.replace(/^HDMI-/, 'HDMI-A-')].find(n => connectors.includes(n));
        const current = modes.find(mode => mode.at(-1)['is-current']);
        const usual = modes.find(mode => mode.at(-1)['is-preferred']);
        if (!name || !current || !used.includes(connector))
            return [];
        // The kernel compares rounded rates.
        const text = ([, width, height, rate]) => `${width}x${height}@${Math.round(rate)}`;
        return usual && text(usual) === text(current) ? [] : [`video=${name}:${text(current)}`];
    });
}
