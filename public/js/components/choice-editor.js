// Choice editor: the list of choices leaving one scene, with their targets.
// A component of its own on scene.html, with its own three states.
import { api } from '../api.js';
import { el, getIdFromUrl, setMessage, showError, showLoading, withBusy } from '../ui.js';

const container = document.querySelector('#choice-editor');
const sceneId = getIdFromUrl('id');

let scene = null; // this scene, with the choices leaving it (and their target scenes)
let targets = []; // every scene of the same story: the only targets the server accepts (rule 1)
let editingId = null; // the choice being edited inline, if any

async function fetchData() {
    scene = await api.get(`/scenes/${sceneId}`);
    targets = await api.get(`/stories/${scene.story.id}/scenes`);
}

async function load() {
    if (!container) return;
    // No scene, no choices: the scene editor above already explains what is wrong.
    if (!sceneId) {
        container.hidden = true;
        return;
    }
    showLoading(container, 'Loading choices…');
    try {
        await fetchData();
        container.hidden = false;
        render();
    } catch (error) {
        if (error.status === 404) {
            container.hidden = true; // "scene not found" is already shown once, above
            return;
        }
        showError(container, error, load);
    }
}

function render() {
    container.replaceChildren(
        el('h2', { id: 'choices-heading' }, 'Choices leaving this scene'),
        scene.choices.length === 0
            ? el('p', { class: 'state state-empty' },
                scene.isEnding
                    ? 'This scene is an ending, so it does not need any choices.'
                    : 'No choices yet: a player reaching this scene would be stuck. Add one below.',
            )
            : el('ul', { class: 'choice-list' }, scene.choices.map((choice) => (choice.id === editingId ? editRow(choice) : choiceRow(choice)))),
        addForm(),
        el('p', { class: 'form-message', role: 'status', 'aria-live': 'polite', hidden: true }),
    );
}

function messageElement() {
    return container.querySelector('.form-message');
}

// One mutation (add / edit / delete): busy button, then reload + success message, or the error.
async function runChoiceAction(button, busyLabel, task) {
    setMessage(messageElement(), '');
    try {
        const successMessage = await withBusy(button, busyLabel, task);
        await fetchData();
        editingId = null;
        render();
        setMessage(messageElement(), successMessage, 'success');
    } catch (error) {
        setMessage(messageElement(), error.message, 'error');
    }
}

// A <select> gives "" or "12". Send null for "nothing chosen": the SERVER answers 400.
function toId(value) {
    return value === '' || value === null ? null : Number(value);
}

function targetSelect(id, selectedId) {
    return el('select', { id, name: 'toSceneId', required: true },
        el('option', { value: '' }, '— leads to… —'),
        targets.map((target) =>
            el('option', { value: String(target.id), selected: target.id === selectedId },
                target.id === scene.id ? `${target.title} (this scene)` : target.title,
            ),
        ),
    );
}

function choiceRow(choice) {
    return el('li', {},
        el('span', {}, el('strong', {}, choice.label), ' → ', el('a', { href: `/scene.html?id=${choice.toScene.id}` }, choice.toScene.title)),
        el('span', { class: 'row-actions' },
            el('button', { type: 'button', class: 'btn btn-small', onclick: () => { editingId = choice.id; render(); } }, 'Edit'),
            el('button', { type: 'button', class: 'btn btn-small btn-danger', onclick: (event) => deleteChoice(choice, event.currentTarget) }, 'Delete'),
        ),
    );
}

function editRow(choice) {
    const form = el('form', { class: 'inline-form', novalidate: true },
        el('label', { for: `edit-label-${choice.id}`, class: 'visually-hidden' }, 'Choice label'),
        el('input', { id: `edit-label-${choice.id}`, name: 'label', value: choice.label, required: true, maxlength: '200' }),
        el('label', { for: `edit-target-${choice.id}`, class: 'visually-hidden' }, 'Leads to'),
        targetSelect(`edit-target-${choice.id}`, choice.toScene.id),
        el('button', { type: 'submit', class: 'btn btn-small btn-primary' }, 'Save'),
        el('button', { type: 'button', class: 'btn btn-small', onclick: () => { editingId = null; render(); } }, 'Cancel'),
    );
    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const data = new FormData(form);
        await runChoiceAction(form.querySelector('button[type="submit"]'), 'Saving…', async () => {
            await api.patch(`/choices/${choice.id}`, { label: data.get('label'), toSceneId: toId(data.get('toSceneId')) });
            return 'Choice updated.';
        });
    });
    return el('li', {}, form);
}

function addForm() {
    const form = el('form', { novalidate: true, 'aria-labelledby': 'add-choice-heading' },
        el('h3', { id: 'add-choice-heading' }, 'Add a choice'),
        el('label', { for: 'choice-label' }, 'Label (what the player clicks)'),
        el('input', { id: 'choice-label', name: 'label', required: true, maxlength: '200', placeholder: 'e.g. Light a match', autocomplete: 'off' }),
        el('label', { for: 'choice-target' }, 'Leads to'),
        targetSelect('choice-target', null),
        el('div', { class: 'actions' }, el('button', { type: 'submit', class: 'btn btn-primary' }, 'Add choice')),
    );
    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const data = new FormData(form);
        await runChoiceAction(form.querySelector('button[type="submit"]'), 'Adding…', async () => {
            const choice = await api.post(`/scenes/${sceneId}/choices`, {
                label: data.get('label'),
                toSceneId: toId(data.get('toSceneId')),
            });
            return `Choice “${choice.label}” added.`;
        });
    });
    return form;
}

async function deleteChoice(choice, button) {
    if (!window.confirm(`Delete the choice “${choice.label}”?`)) return;
    await runChoiceAction(button, 'Deleting…', async () => {
        await api.delete(`/choices/${choice.id}`);
        return 'Choice deleted.';
    });
}

// The scene editor fires this after saving (new title, ending flag...): reload our view.
document.addEventListener('scene:changed', load);

load();