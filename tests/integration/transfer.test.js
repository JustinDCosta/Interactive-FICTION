import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../helpers/server.js';
import { cellarStory } from '../helpers/fixtures.js';

let api;
before(async () => {
  api = await startServer();
});
after(async () => {
  await api.close();
});

test('a story exported as JSON can be imported back as a new draft with the same graph', async () => {
  const { storyId } = await cellarStory({ published: true });

  const exported = await api.get(`/stories/${storyId}/export`);
  assert.equal(exported.status, 200);
  assert.equal(exported.body.startScene, 0);
  assert.equal(exported.body.scenes.length, 3);

  const imported = await api.post('/stories/import', exported.body);
  assert.equal(imported.status, 201);
  assert.notEqual(imported.body.id, storyId);
  assert.equal(imported.body.published, false);

  const copy = (await api.get(`/stories/${imported.body.id}`)).body;
  assert.deepEqual(copy.scenes.map((scene) => scene.title), ['Cellar', 'Light', 'Door']);
  assert.equal(copy.startSceneId, copy.scenes[0].id);
  assert.deepEqual(copy.scenes[0].choices.map((choice) => choice.toSceneId), [copy.scenes[1].id, copy.scenes[2].id]);

  assert.equal((await api.post(`/stories/${imported.body.id}/publish`)).status, 200);
});

test('a malformed import is refused with 400 and the list of problems', async () => {
  const res = await api.post('/stories/import', {
    format: 'interactive-fiction-story',
    version: 1,
    title: 'Broken',
    startScene: 0,
    scenes: [{ title: 'A', choices: [{ label: 'Nowhere', to: 5 }] }],
  });

  assert.equal(res.status, 400);
  assert.ok(res.body.details.problems.some((problem) => problem.includes('"to"')));
});