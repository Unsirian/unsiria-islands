// The AppIndicator extension, under its two names: while it runs, it shows the tray icons.
export const APPINDICATOR_UUIDS = ['appindicatorsupport@rgcjonas.gmail.com', 'ubuntu-appindicators@ubuntu.com'];

const DEFAULT_PATH = '/StatusNotifierItem';

// An app registers with its object path (its bus name is then the sender's), with a bus name,
// or with a bus name followed by a path.
export function parseItemId(service, sender) {
    const slash = service.indexOf('/');
    if (slash === 0)
        return {busName: sender, path: service};
    if (slash > 0)
        return {busName: service.slice(0, slash), path: service.slice(slash)};
    return {busName: service, path: DEFAULT_PATH};
}

export function itemKey({busName, path}) {
    return busName + path;
}

// `pixmaps`: [width, height, bytes] images sent by an app, 4 bytes per pixel. Returns the
// smallest one that covers `size`, else the largest, or null when none is usable. Anything
// else an app may send instead is ignored.
export function choosePixmap(pixmaps, size) {
    const valid = (Array.isArray(pixmaps) ? pixmaps : [])
        .filter(pixmap => Array.isArray(pixmap))
        .filter(([width, height, bytes]) => width > 0 && height > 0 && bytes?.length === width * height * 4)
        .sort(([a], [b]) => a - b);
    return valid.find(([width, height]) => Math.min(width, height) >= size) ?? valid.at(-1) ?? null;
}

// The name a screen reader says for an app's icon, from the properties the app sent: its title,
// else the title of its tooltip ([icon, images, title, text]), else its id; '' when none is text.
export function itemName(props) {
    const text = value => typeof value === 'string' ? value.trim() : '';
    return text(props?.Title) || text(props?.ToolTip?.[2]) || text(props?.Id);
}

// `extensions`: {uuid, busy} of every installed extension, busy while enabled or changing state.
export function appIndicatorPresent(extensions) {
    return extensions.some(({uuid, busy}) => busy && APPINDICATOR_UUIDS.includes(uuid));
}
