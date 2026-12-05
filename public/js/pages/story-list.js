import { api } from '../api.js';
import { el, setMessage, showEmpty, showError, showLoading, withBusy } from '../ui.js';

const listContainer = document.querySelector('#story-list');
const pagination = document.querySelector('#pagination');
const createForm = document.querySelector('#create-form');
const createMessage = document.querySelector('#create-message');
const filterForm = document.querySelector('#filter-form');

// What the list currently shows (sent to the API as query parameters).
const view = { page: 1, perPage: 10, q: '', published: '' };

async function loadStories() {
  showLoading(listContainer, 'Loading stories…');
  pagination.replaceChildren();

  const params = new URLSearchParams({ page: view.page, perPage: view.perPage });
  if (view.q) params.set('q', view.q);
  if (view.published) params.set('published', view.published);

  try {
    const result = await api.get(`/stories?${params}`);
    renderStories(result);
  } catch (error) {
    showError(listContainer, error, loadStories);
  }
}

function renderStories({ data, page, totalPages, total }) {
  if (data.length === 0) {
    const filtered = view.q !== '' || view.published !== '';
    showEmpty(listContainer, filtered ? 'No story matches these filters.' : 'No stories yet. Create the first one above!');
    return;
  }
  listContainer.replaceChildren(el('ul', { class: 'story-list' }, data.map(storyCard)));
  renderPagination(page, totalPages, total);
}

function storyCard(story) {
  const scenes = `${story.sceneCount} scene${story.sceneCount === 1 ? '' : 's'}`;
  return el('li', { class: 'story-card' },
    el('div', {},
      el('h3', {}, story.title),
      el('p', { class: 'muted' }, story.summary || 'No summary yet.'),
      el('p', {},
        el('span', { class: story.published ? 'badge badge-success' : 'badge badge-muted' }, story.published ? 'Published' : 'Draft'),
        ` · ${scenes}`,
      ),
    ),
    el('div', { class: 'story-card-actions' },
      story.published
        ? el('a', { class: 'btn btn-primary', href: `/play.html?story=${story.id}` }, 'Play')
        : el('span', { class: 'btn btn-disabled', title: 'Publish this story to play it' }, 'Play'),
      el('a', { class: 'btn', href: `/story.html?id=${story.id}` }, 'Edit'),
    ),
  );
}

function renderPagination(page, totalPages, total) {
  if (totalPages <= 1) return;
  const goTo = (target) => {
    view.page = target;
    loadStories();
  };
  pagination.replaceChildren(
    el('button', { type: 'button', class: 'btn', disabled: page <= 1, onclick: () => goTo(page - 1) }, '← Previous'),
    el('span', {}, `Page ${page} of ${totalPages} · ${total} stories`),
    el('button', { type: 'button', class: 'btn', disabled: page >= totalPages, onclick: () => goTo(page + 1) }, 'Next →'),
  );
}

createForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = new FormData(createForm);
  setMessage(createMessage, '');
  try {
    const story = await withBusy(createForm.querySelector('button[type="submit"]'), 'Creating…', () =>
      api.post('/stories', { title: data.get('title'), summary: data.get('summary') }),
    );
    createForm.reset();
    setMessage(createMessage, `Created “${story.title}”. Open it with Edit to add scenes.`, 'success');
    view.page = 1;
    await loadStories();
  } catch (error) {
    setMessage(createMessage, error.message, 'error');
  }
});

filterForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(filterForm);
  view.q = String(data.get('q') ?? '').trim();
  view.published = String(data.get('published') ?? '');
  view.page = 1;
  loadStories();
});

loadStories();