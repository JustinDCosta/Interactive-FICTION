import { api } from '../api.js';
import { el, getIdFromUrl, setMessage, showError, showLoading, withBusy } from '../ui.js';

const root = document.querySelector('#scene-editor');
const pageStatus = document.querySelector('#page-status');
const sceneId = getIdFromUrl('id');

let scene = null; // the scene exactly as the API last returned it

async function load() {
  if (!sceneId) {
    showError(root, new Error('This page needs a scene id, for example scene.html?id=1.'));
    return;
  }
  showLoading(root, 'Loading scene…');
  try {
    scene = await api.get(`/scenes/${sceneId}`);
    render();
  } catch (error) {
    showError(root, error, load);
  }
}

function render() {
  document.title = `${scene.title} · Scene editor`;
  const isStart = scene.story.startSceneId === scene.id;

  const form = el('form', { class: 'card', novalidate: true, 'aria-labelledby': 'scene-heading' },
    el('h2', { id: 'scene-heading' }, 'Scene'),
    el('label', { for: 'scene-title' }, 'Title'),
    el('input', { id: 'scene-title', name: 'title', value: scene.title, required: true, maxlength: '120' }),
    el('label', { for: 'scene-body' }, 'Text'),
    el('textarea', { id: 'scene-body', name: 'body', rows: '10' }, scene.body),
    el('label', { class: 'checkbox' },
      el('input', { type: 'checkbox', name: 'isEnding', checked: scene.isEnding }),
      'This scene is an ending (the story may stop here)',
    ),
    el('div', { class: 'actions' },
      el('button', { type: 'submit', class: 'btn btn-primary' }, 'Save scene'),
      el('button', { type: 'button', class: 'btn btn-danger', onclick: (event) => deleteScene(event.currentTarget) }, 'Delete scene'),
    ),
  );
  form.addEventListener('submit', (event) => saveScene(event, form));

  root.replaceChildren(
    el('nav', { class: 'breadcrumb', 'aria-label': 'Breadcrumb' },
      el('a', { href: '/' }, 'Stories'), ' › ',
      el('a', { href: `/story.html?id=${scene.story.id}` }, scene.story.title), ' › ',
      scene.title,
    ),
    el('div', { class: 'page-heading' },
      el('h1', {}, scene.title),
      isStart ? el('span', { class: 'badge badge-start' }, 'Start scene') : null,
      scene.isEnding ? el('span', { class: 'badge badge-ending' }, 'Ending') : null,
    ),
    form,
  );
}

async function saveScene(event, form) {
  event.preventDefault();
  const data = new FormData(form);
  setMessage(pageStatus, '');
  try {
    await withBusy(form.querySelector('button[type="submit"]'), 'Saving…', () =>
      api.patch(`/scenes/${sceneId}`, {
        title: data.get('title'),
        body: data.get('body'),
        isEnding: data.get('isEnding') === 'on',
      }),
    );
    scene = await api.get(`/scenes/${sceneId}`);
    render();
    // Let the choice editor (a separate component on this page) know the scene changed.
    document.dispatchEvent(new CustomEvent('scene:changed', { detail: { sceneId } }));
    setMessage(pageStatus, 'Scene saved.', 'success');
  } catch (error) {
    setMessage(pageStatus, error.message, 'error');
  }
}

async function deleteScene(button) {
  if (!window.confirm(`Delete the scene “${scene.title}”? The choices leaving it are deleted too.`)) return;
  setMessage(pageStatus, '');
  try {
    await withBusy(button, 'Deleting…', () => api.delete(`/scenes/${sceneId}`));
    window.location.href = `/story.html?id=${scene.story.id}`;
  } catch (error) {
    setMessage(pageStatus, error.message, 'error');
    // 409: the server lists the choices that still lead here, so the author can fix them.
    if (error.status === 409 && error.details?.incomingChoices) {
      pageStatus.append(
        el('ul', {},
          error.details.incomingChoices.map((choice) =>
            el('li', {}, `“${choice.label}” in `, el('a', { href: `/scene.html?id=${choice.fromScene.id}` }, choice.fromScene.title)),
          ),
        ),
      );
    }
  }
}

load();