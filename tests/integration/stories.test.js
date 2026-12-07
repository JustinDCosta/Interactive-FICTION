import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../helpers/server.js';
import { cellarStory, createStory } from '../helpers/fixtures.js';

let api;
before(async () => {
  api = await startServer();
});
after(async () => {
  await api.close();
});

test('POST /api/stories creates a story (201) that GET then returns with its scenes', async () => {
  const created = await api.post('/stories', { title: '  The Cellar  ', summary: 'It is dark.' });

  assert.equal(created.status, 201);
  assert.equal(created.body.title, 'The Cellar');
  assert.equal(created.body.published, false);
  assert.equal(created.headers.get('location'), `/api/stories/${created.body.id}`);

  const read = await api.get(`/stories/${created.body.id}`);
  assert.equal(read.status, 200);
  assert.deepEqual(read.body.scenes, []);
});

test('invalid input is refused with 400 and a readable message', async () => {
  const missing = await api.post('/stories', { summary: 'no title' });
  assert.equal(missing.status, 400);
  assert.equal(missing.body.error, 'title is required');

  assert.equal((await api.post('/stories', { title: 'x', published: true })).status, 400);
  assert.equal((await api.get('/stories/abc')).status, 400);
});

test('a story that does not exist is 404 on read, update and delete', async () => {
  assert.equal((await api.get('/stories/999999')).status, 404);
  assert.equal((await api.patch('/stories/999999', { title: 'x' })).status, 404);
  assert.equal((await api.delete('/stories/999999')).status, 404);
});

test('PATCH cannot publish a story: only POST /publish can', async () => {
  const { storyId } = await cellarStory({ published: false });

  const res = await api.patch(`/stories/${storyId}`, { published: true });

  assert.equal(res.status, 400);
  assert.equal((await api.get(`/stories/${storyId}`)).body.published, false);
});

test('the start scene must belong to the story (400)', async () => {
  const { storyId } = await cellarStory();
  const other = await createStory({ scenes: { Elsewhere: { isEnding: true } } });

  const res = await api.patch(`/stories/${storyId}`, { startSceneId: other.sceneIds.Elsewhere });

  assert.equal(res.status, 400);
});

test('DELETE answers 204 with no body, and takes the scenes with it', async () => {
  const { storyId, sceneIds } = await cellarStory();

  const res = await api.delete(`/stories/${storyId}`);

  assert.equal(res.status, 204);
  assert.equal(res.text, '');
  assert.equal((await api.get(`/stories/${storyId}`)).status, 404);
  assert.equal((await api.get(`/scenes/${sceneIds.Cellar}`)).status, 404);
});

test('the list is paginated and perPage has an upper bound of 50', async () => {
  for (let i = 0; i < 3; i++) await api.post('/stories', { title: `Paging ${i}` });

  const page = await api.get('/stories?perPage=2&page=1');
  assert.equal(page.status, 200);
  assert.equal(page.body.data.length, 2);
  assert.equal(page.body.perPage, 2);
  assert.ok(page.body.totalPages >= 2);

  assert.equal((await api.get('/stories?perPage=50')).status, 200);
  assert.equal((await api.get('/stories?perPage=51')).status, 400);
  assert.equal((await api.get('/stories?page=0')).status, 400);
  assert.equal((await api.get('/stories?published=maybe')).status, 400);
});

test('the list can be searched and filtered by published', async () => {
  await api.post('/stories', { title: 'Zebra crossing mystery' });

  const found = await api.get('/stories?q=Zebra');
  assert.ok(found.body.data.every((story) => story.title.includes('Zebra')));
  assert.ok(found.body.data.length >= 1);

  const drafts = await api.get('/stories?published=false&perPage=50');
  assert.ok(drafts.body.data.every((story) => story.published === false));
});

test('scenes: create (201), duplicate title (409 via P2002), update, and 404s', async () => {
  const story = (await api.post('/stories', { title: 'Scene CRUD' })).body;

  const created = await api.post(`/stories/${story.id}/scenes`, { title: 'Hall', body: 'Cold.' });
  assert.equal(created.status, 201);
  assert.equal(created.body.storyId, story.id);

  assert.equal((await api.post(`/stories/${story.id}/scenes`, { title: 'Hall' })).status, 409);
  assert.equal((await api.post(`/stories/${story.id}/scenes`, { title: 'X', isEnding: 'yes' })).status, 400);
  assert.equal((await api.post('/stories/999999/scenes', { title: 'X' })).status, 404);

  const updated = await api.patch(`/scenes/${created.body.id}`, { isEnding: true });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.isEnding, true);

  const list = await api.get(`/stories/${story.id}/scenes`);
  assert.deepEqual(list.body.map((scene) => scene.title), ['Hall']);
  assert.equal((await api.patch('/scenes/999999', { title: 'x' })).status, 404);
});

test('deleting a scene that other choices lead to is refused with 409 and the list', async () => {
  const { sceneIds, choiceIds } = await cellarStory();

  const refused = await api.delete(`/scenes/${sceneIds.Light}`);
  assert.equal(refused.status, 409);
  assert.deepEqual(refused.body.details.incomingChoices.map((choice) => choice.label), ['Light a match']);

  await api.delete(`/choices/${choiceIds['Light a match']}`);
  assert.equal((await api.delete(`/scenes/${sceneIds.Light}`)).status, 204);
});

test('deleting the start scene leaves the story without a start (SetNull)', async () => {
  const { storyId, sceneIds } = await createStory({ scenes: { Alone: { isEnding: true } }, start: 'Alone' });

  assert.equal((await api.delete(`/scenes/${sceneIds.Alone}`)).status, 204);

  assert.equal((await api.get(`/stories/${storyId}`)).body.startSceneId, null);
});