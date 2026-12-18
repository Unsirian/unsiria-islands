// "_Quit" marks Q as a keyboard shortcut, "__" is a literal underscore.
export function stripMnemonic(label) {
    return label.replace(/_(_?)/g, '$1');
}

function node([id, props, children]) {
    if (props.visible === false)
        return null;
    const kids = children.map(node).filter(Boolean);
    let kind = 'item';
    if (props.type === 'separator')
        kind = 'separator';
    else if (props['children-display'] === 'submenu' || kids.length)
        kind = 'submenu';
    const toggle = {checkmark: 'check', radio: 'radio'}[props['toggle-type']] ?? null;
    return {
        id,
        kind,
        label: typeof props.label === 'string' ? stripMnemonic(props.label) : '',
        enabled: props.enabled !== false,
        toggle,
        checked: props['toggle-state'] === 1,
        children: kids,
    };
}

// `layout`: the answer of com.canonical.dbusmenu GetLayout, unpacked: [id, properties,
// children]. Returns the entries of the root, hidden ones left out.
export function menuTree([, , children]) {
    return children.map(node).filter(Boolean);
}
