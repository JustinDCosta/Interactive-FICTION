// Small DOM helpers shared by every page.
// Text is always inserted as text (append / textContent), never as HTML,
// so a scene titled "<script>" is displayed, not executed.

/**
 * Create an element: el('a', { href: '/', class: 'btn' }, 'Home')
 * Attributes: `class`, event handlers (`onclick: fn`), booleans (`disabled: true`),
 * and plain attributes. Children: strings, nodes, arrays, or null (skipped).
 */
export function el(tag, attributes = {}, ...children) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) {
        if (value === false || value === null || value === undefined) continue;
        if (name === 'class') node.className = value;
        else if (name.startsWith('on') && typeof value === 'function') node.addEventListener(name.slice(2), value);
        else if (value === true) node.setAttribute(name, '');
        else node.setAttribute(name, value);
    }
    node.append(...children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false));
    return node;
}

// ---- The three states every screen must show -------------------------------

/** State 1: a request is in flight. */
export function showLoading(container, message = 'Loading…') {
    container.replaceChildren(
        el('p', { class: 'state state-loading', role: 'status' }, message),
    );
}

/** State 3: the request failed. Say what went wrong and offer to try again. */
export function showError(container, error, onRetry) {
    container.replaceChildren(
        el('div', { class: 'state state-error', role: 'alert' },
            el('p', {}, el('strong', {}, 'Something went wrong: '), error.message),
            onRetry ? el('button', { type: 'button', class: 'btn', onclick: onRetry }, 'Try again') : null,
        ),
    );
}

/** A successful answer with nothing in it. */
export function showEmpty(container, message) {
    container.replaceChildren(el('p', { class: 'state state-empty' }, message));
}

/** Short feedback in a message element (empty text hides it). */
export function setMessage(target, text, kind = 'info') {
    if (!target) return;
    target.textContent = text;
    target.classList.remove('info', 'success', 'error');
    if (text) target.classList.add(kind);
    target.hidden = !text;
}

/** Disable a button while its request is in flight, so a double click sends one request. */
export async function withBusy(button, busyLabel, task) {
    const label = button.textContent;
    button.disabled = true;
    button.textContent = busyLabel;
    button.setAttribute('aria-busy', 'true');
    try {
        return await task();
    } finally {
        button.disabled = false;
        button.textContent = label;
        button.removeAttribute('aria-busy');
    }
}

/** Read a positive whole number from the page address (?id=3), or null. */
export function getIdFromUrl(name) {
    const value = new URLSearchParams(window.location.search).get(name);
    return value !== null && /^\d+$/.test(value) && Number(value) > 0 ? Number(value) : null;
}
