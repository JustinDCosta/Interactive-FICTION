import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../helpers/server.js';
import { createStory } from '../helpers/fixtures.js';

let api;

before(async () => {
    api = await startServer();
});

after(async () => {
    await api.close();
});

test('the trail records every visited scene and "back" rewinds one step', async () => {
    const { storyId, sceneIds, choiceIds } = await createStory({
        scenes: { Cellar: {}, Hall: {}, Door: { isEnding: true } },
        choices: [
            ['Cellar', 'Hall', 'Climb the stairs'],
            ['Hall', 'Door', 'Open the door'],
        ],
        start: 'Cellar',
        published: true,
    });
    const play = (await api.post('/plays', { storyId })).body;
    assert.equal(play.canGoBack, false);

    const moved = (await api.post(`/plays/${play.id}/choices`, { choiceId: choiceIds['Climb the stairs'] })).body;
    assert.deepEqual(moved.trail.map((scene) => scene.title), ['Cellar', 'Hall']);
    assert.equal(moved.canGoBack, true);

    const back = await api.post(`/plays/${play.id}/back`);
    assert.equal(back.status, 200);
    assert.equal(back.body.scene.id, sceneIds.Cellar);
    assert.deepEqual(back.body.trail.map((scene) => scene.title), ['Cellar']);
});

test('going back from the first scene is refused with 409', async () => {
    const { storyId } = await createStory({
        scenes: { Only: { isEnding: true } },
        start: 'Only',
        published: true,
    });
    const play = (await api.post('/plays', { storyId })).body;

    const res = await api.post(`/plays/${play.id}/back`);

    assert.equal(res.status, 409);
});