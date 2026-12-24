import { api } from '../api.js';
import { el, getIdFromUrl, setMessage, showError, showLoading, withBusy } from '../ui.js';

const root = document.querySelector('#story-editor');
const pageStatus = document.querySelector('#page-status');
const storyId = getIdFromUrl('id');

let story = null; // the story exactly as the API last returned it
let publishReport = null; // details of the last refused publication (rule 3)

async function load() {
  if (!storyId) {
    showError(root, new Error('This page needs a story id, for example story.html?id=1.'));
    return;
  }
  showLoading(root, 'Loading story…');
  try {
    story = await api.get(`/stories/${storyId}`);
    render();
  } catch (error) {
    showError(root, error, load);
  }
}

// After a successful change: read the story again, redraw, and tell other components.
async function refresh() {
  story = await api.get(`/stories/${storyId}`);
  publishReport = null;
  render();
  document.dispatchEvent(new CustomEvent('story:changed', { detail: { storyId } }));
}

// Every action shows the three states: a busy button while the request is in flight,
// the refreshed page and a message on success, a readable error on failure.
async function runAction(button, busyLabel, task) {
  setMessage(pageStatus, '');
  try {
    const successMessage = await withBusy(button, busyLabel, task);
    await refresh();
    setMessage(pageStatus, successMessage, 'success');
  } catch (error) {
    setMessage(pageStatus, error.message, 'error');
  }
}

function render() {
  document.title = `${story.title} · Story editor`;
  root.replaceChildren(
    el('nav', { class: 'breadcrumb', 'aria-label': 'Breadcrumb' }, el('a', { href: '/' }, 'Stories'), ' › ', story.title),
    el('div', { class: 'page-heading' },
      el('h1', {}, story.title),
      el('span', { class: story.published ? 'badge badge-success' : 'badge badge-muted' }, story.published ? 'Published' : 'Draft'),
    ),
    detailsCard(),
    publishCard(),
    scenesCard(),
    dangerCard(),
  );
}

// ---- Story details: title, summary, start scene ---------------------------

function detailsCard() {
  const form = el('form', { class: 'card', novalidate: true, 'aria-labelledby': 'details-heading' },
    el('h2', { id: 'details-heading' }, 'Story details'),
    el('label', { for: 'story-title' }, 'Title'),
    el('input', { id: 'story-title', name: 'title', value: story.title, required: true, maxlength: '120' }),
    el('label', { for: 'story-summary' }, 'Summary'),
    el('textarea', { id: 'story-summary', name: 'summary', rows: '3', maxlength: '1000' }, story.summary),
    el('label', { for: 'story-start' }, 'Start scene'),
    el('select', { id: 'story-start', name: 'startSceneId' },
      el('option', { value: '' }, story.scenes.length > 0 ? '— choose the first scene —' : '— add a scene first —'),
      story.scenes.map((scene) =>
        el('option', { value: String(scene.id), selected: scene.id === story.startSceneId }, scene.title),
      ),
    ),
    el('div', { class: 'actions' },
      el('button', { type: 'submit', class: 'btn btn-primary' }, 'Save details'),
      el('button', { type: 'button', class: 'btn', onclick: (event) => exportStory(event.currentTarget) }, 'Export JSON'),
    ),
  );

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const startSceneId = data.get('startSceneId');
    const wasPublished = story.published;
    await runAction(form.querySelector('button[type="submit"]'), 'Saving…', async () => {
      await api.patch(`/stories/${storyId}`, {
        title: data.get('title'),
        summary: data.get('summary'),
        startSceneId: startSceneId === '' ? null : Number(startSceneId),
      });
      return wasPublished ? 'Saved. The story is back to draft: publish it again when ready.' : 'Story details saved.';
    });
  });
  return form;
}

// ---- Publishing (rule 3) ----------------------------------------------------

function publishCard() {
  return el('section', { class: 'card', 'aria-labelledby': 'publish-heading' },
    el('h2', { id: 'publish-heading' }, 'Publishing'),
    el('p', { class: 'muted' },
      story.published
        ? 'Published: players can find and play this story. Editing it returns it to draft.'
        : 'Publishing checks the whole graph: a start scene is set, every scene can be reached from it, and every scene has a choice or is an ending.',
    ),
    el('div', { class: 'actions' },
      story.published
        ? [
            el('a', { class: 'btn btn-primary', href: `/play.html?story=${story.id}` }, 'Play it'),
            el('button', { type: 'button', class: 'btn', onclick: (event) => unpublish(event.currentTarget) }, 'Unpublish'),
          ]
        : el('button', { type: 'button', class: 'btn btn-primary', onclick: (event) => publish(event.currentTarget) }, 'Publish'),
    ),
    publishReport ? reportView(publishReport) : null,
  );
}

async function publish(button) {
  setMessage(pageStatus, '');
  try {
    await withBusy(button, 'Checking the story…', () => api.post(`/stories/${storyId}/publish`));
    await refresh();
    setMessage(pageStatus, 'Published! The story passed every check.', 'success');
  } catch (error) {
    if (error.status === 409 && error.details) {
      publishReport = error.details; // the server says exactly what is wrong: show it
      render();
    }
    setMessage(pageStatus, error.message, 'error');
  }
}

async function unpublish(button) {
  await runAction(button, 'Unpublishing…', async () => {
    await api.post(`/stories/${storyId}/unpublish`);
    return 'The story is a draft again.';
  });
}

function reportView(details) {
  const sceneItem = (scene) =>
    el('li', {}, el('a', { href: `/scene.html?id=${scene.id}` }, scene.title), ` (scene #${scene.id})`);

  return el('div', { class: 'publish-report', role: 'alert' },
    el('h3', {}, 'This story cannot be published yet'),
    details.missingStartScene
      ? el('p', {}, el('strong', {}, 'No start scene. '), 'Choose one in “Story details” above.')
      : null,
    details.unreachable?.length
      ? [
          el('p', {}, el('strong', {}, 'Unreachable scenes'), ': no path of choices leads to them from the start.'),
          el('ul', {}, details.unreachable.map(sceneItem)),
        ]
      : null,
    details.deadEnds?.length
      ? [
          el('p', {}, el('strong', {}, 'Dead ends'), ': no choices, and not marked as an ending.'),
          el('ul', {}, details.deadEnds.map(sceneItem)),
        ]
      : null,
  );
}

// ---- Scenes -----------------------------------------------------------------

function scenesCard() {
  return el('section', { class: 'card', 'aria-labelledby': 'scenes-heading' },
    el('h2', { id: 'scenes-heading' }, `Scenes (${story.scenes.length})`),
    story.scenes.length === 0
      ? el('p', { class: 'state state-empty' }, 'No scenes yet. Add the first one below.')
      : el('ul', { class: 'scene-list' }, story.scenes.map(sceneRow)),
    addSceneForm(),
  );
}

function sceneRow(scene) {
  const count = scene.choices.length;
  return el('li', {},
    el('span', {},
      el('a', { href: `/scene.html?id=${scene.id}` }, scene.title),
      scene.id === story.startSceneId ? el('span', { class: 'badge badge-start' }, 'Start') : null,
      scene.isEnding ? el('span', { class: 'badge badge-ending' }, 'Ending') : null,
    ),
    el('span', { class: 'muted' }, `${count} choice${count === 1 ? '' : 's'}`),
  );
}

function addSceneForm() {
  const form = el('form', { novalidate: true, 'aria-labelledby': 'add-scene-heading' },
    el('h3', { id: 'add-scene-heading' }, 'Add a scene'),
    el('label', { for: 'scene-title' }, 'Title'),
    el('input', { id: 'scene-title', name: 'title', required: true, maxlength: '120', autocomplete: 'off' }),
    el('label', { for: 'scene-body' }, 'Text'),
    el('textarea', { id: 'scene-body', name: 'body', rows: '4' }),
    el('label', { class: 'checkbox' }, el('input', { type: 'checkbox', name: 'isEnding' }), 'This scene is an ending'),
    el('div', { class: 'actions' }, el('button', { type: 'submit', class: 'btn btn-primary' }, 'Add scene')),
  );

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    await runAction(form.querySelector('button[type="submit"]'), 'Adding…', async () => {
      const scene = await api.post(`/stories/${storyId}/scenes`, {
        title: data.get('title'),
        body: data.get('body'),
        isEnding: data.get('isEnding') === 'on',
      });
      return `Scene “${scene.title}” added.`;
    });
  });
  return form;
}

// ---- Delete and export ------------------------------------------------------

function dangerCard() {
  return el('section', { class: 'card card-danger', 'aria-labelledby': 'danger-heading' },
    el('h2', { id: 'danger-heading' }, 'Delete this story'),
    el('p', { class: 'muted' }, 'Deletes the story with all of its scenes, choices and playthroughs. This cannot be undone.'),
    el('button', { type: 'button', class: 'btn btn-danger', onclick: (event) => deleteStory(event.currentTarget) }, 'Delete story'),
  );
}

async function deleteStory(button) {
  if (!window.confirm(`Delete “${story.title}” and everything in it?`)) return;
  setMessage(pageStatus, '');
  try {
    await withBusy(button, 'Deleting…', () => api.delete(`/stories/${storyId}`));
    window.location.href = '/'; // the story is gone: back to the list
  } catch (error) {
    setMessage(pageStatus, error.message, 'error');
  }
}

async function exportStory(button) {
  setMessage(pageStatus, '');
  try {
    const data = await withBusy(button, 'Exporting…', () => api.get(`/stories/${storyId}/export`));
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const fileName = `${story.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'story'}.json`;
    const link = el('a', { href: url, download: fileName });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage(pageStatus, `Exported as ${fileName}.`, 'success');
  } catch (error) {
    setMessage(pageStatus, error.message, 'error');
  }
}

load();