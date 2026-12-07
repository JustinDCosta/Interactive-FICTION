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

test('rule 3: a broken story is refused with 409 and the offending scenes are named', async () => {
  const { storyId, sceneIds } = await createStory({
    scenes: { Cellar: {}, Stairs: {}, Attic: { isEnding: true } },
    choices: [['Cellar', 'Stairs', 'Go up']],
    start: 'Cellar',
  });

  const res = await api.post(`/stories/${storyId}/publish`);

  assert.equal(res.status, 409);
  assert.equal(res.body.error, 'this story cannot be published');
  assert.deepEqual(res.body.details.unreachable, [{ id: sceneIds.Attic, title: 'Attic' }]);
  assert.deepEqual(res.body.details.deadEnds, [{ id: sceneIds.Stairs, title: 'Stairs' }]);
  assert.equal((await api.get(`/stories/${storyId}`)).body.published, false);
});

test('rule 3: a story without a start scene is refused, and says so', async () => {
  const { storyId } = await createStory({ scenes: { Only: { isEnding: true } } });

  const res = await api.post(`/stories/${storyId}/publish`);

  assert.equal(res.status, 409);
  assert.equal(res.body.details.missingStartScene, true);
});

test('the same story publishes once it is fixed (200)', async () => {
  const { storyId, sceneIds } = await createStory({
    scenes: { Cellar: {}, Attic: { isEnding: true } },
    start: 'Cellar',
  });
  assert.equal((await api.post(`/stories/${storyId}/publish`)).status, 409);

  await api.post(`/scenes/${sceneIds.Cellar}/choices`, { label: 'Climb', toSceneId: sceneIds.Attic });
  const res = await api.post(`/stories/${storyId}/publish`);

  assert.equal(res.status, 200);
  assert.equal(res.body.published, true);
});

test('editing a published story returns it to draft', async () => {
  const { storyId, sceneIds } = await cellarStory({ published: true });

  await api.patch(`/scenes/${sceneIds.Light}`, { body: 'A tiny flame.' });

  assert.equal((await api.get(`/stories/${storyId}`)).body.published, false);
});

test('unpublish returns a story to draft; unknown stories are 404', async () => {
  const { storyId } = await cellarStory({ published: true });

  const res = await api.post(`/stories/${storyId}/unpublish`);

  assert.equal(res.status, 200);
  assert.equal(res.body.published, false);
  assert.equal((await api.post('/stories/999999/publish')).status, 404);
});