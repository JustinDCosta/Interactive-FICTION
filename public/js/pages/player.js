import { api } from '../api.js';
import { el, getIdFromUrl, setMessage, showError, showLoading } from '../ui.js';

const root = document.querySelector('#player');

let current = null; // the last state the SERVER sent: never edited by the browser

function init() {
    const playId = getIdFromUrl('play');
    const storyId = getIdFromUrl('story');
    if (playId) return resume(playId);
    if (storyId) return start(storyId);
    showError(root, new Error('Nothing to play here. Pick a published story from the story list.'));
}

// A new playthrough: the server puts it on the story's start scene.
async function start(storyId) {
    showLoading(root, 'Opening the story…');
    try {
        const state = await api.post('/plays', { storyId });
        // Keep the playthrough id in the address bar: reloading resumes THIS playthrough,
        // because the current scene is stored in the database, not in the browser.
        history.replaceState(null, '', `?play=${state.id}`);
        render(state);
    } catch (error) {
        showError(root, error, () => start(storyId));
    }
}

async function resume(playId) {
    showLoading(root, 'Loading your playthrough…');
    try {
        render(await api.get(`/plays/${playId}`));
    } catch (error) {
        showError(root, error, () => resume(playId));
    }
}

// One click, one move. The browser only says which choice was clicked;
// the server checks it leaves the current scene (rule 2) and answers with the new state.
async function sendMove(path, body, button) {
    const buttons = root.querySelectorAll('button');
    for (const b of buttons) b.disabled = true; // in flight: a double click cannot send two moves
    button.classList.add('is-busy');
    button.setAttribute('aria-busy', 'true');
    try {
        render(await api.post(path, body));
    } catch (error) {
        for (const b of buttons) b.disabled = false;
        button.classList.remove('is-busy');
        button.removeAttribute('aria-busy');
        setMessage(root.querySelector('.form-message'), error.message, 'error');
    }
}

function choose(choice, button) {
    return sendMove(`/plays/${current.id}/choices`, { choiceId: choice.id }, button);
}

function render(state) {
    current = state;
    document.title = `${state.scene.title} · ${state.story.title}`;
    const heading = el('h1', { class: 'scene-title' }, state.scene.title);

    root.replaceChildren(
        el('p', { class: 'eyebrow' }, el('a', { href: '/' }, 'Stories'), ' › ', state.story.title),
        heading,
        el('div', { class: 'scene-body' }, state.scene.body || '…'),
        state.finished ? endingPanel(state) : choicesPanel(state),
        el('p', { class: 'form-message', role: 'status', 'aria-live': 'polite', hidden: true }),
    );
}

function choicesPanel(state) {
    if (state.choices.length === 0) {
        return el('p', { class: 'state state-empty' },
            'This scene has no way forward yet (the story may be being edited). ',
            el('a', { href: '/' }, 'Back to the stories'),
        );
    }
    return el('div', {},
        el('div', { class: 'choices', role: 'group', 'aria-label': 'Choices' },
            state.choices.map((choice) =>
                el('button', { type: 'button', class: 'choice-button', onclick: (event) => choose(choice, event.currentTarget) },
                    choice.label,
                ),
            ),
        ),
    );
}

function endingPanel(state) {
    return el('div', { class: 'ending-panel' },
        el('p', { class: 'the-end' }, 'The End'),
        el('div', { class: 'actions' },
            el('button', { type: 'button', class: 'btn btn-primary', onclick: () => start(state.story.id) }, 'Play again'),
            el('a', { class: 'btn', href: '/' }, 'Back to the stories'),
        ),
    );
}

init();