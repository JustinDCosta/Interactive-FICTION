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

// Cellar -> Hall -> Door, plus a choice leaving Hall that the player must not use from Cellar.
function corridorStory() {
    return createStory({
        scenes: { Cellar: {}, Hall: {}, Door: { isEnding: true } },
        choices: [
            ['Cellar', 'Hall', 'Climb the stairs'],
            ['Hall', 'Door', 'Open the door'],
        ],
        start: 'Cellar',
        published: true,
    });
}

test('a new playthrough starts on the start scene with its choices (201)', async () => {
    const { storyId, sceneIds } = await cellarStory();

    const res = await api.post('/plays', { storyId });

    assert.equal(res.status, 201);
    assert.equal(res.body.scene.id, sceneIds.Cellar);
    assert.deepEqual(res.body.choices.map((choice) => choice.label), ['Light a match', 'Feel the wall']);
    assert.equal(res.body.finished, false);
});

test('a legal choice advances the playthrough (200), and the new scene is stored', async () => {
    const { storyId, sceneIds, choiceIds } = await corridorStory();
    const play = (await api.post('/plays', { storyId })).body;

    const res = await api.post(`/plays/${play.id}/choices`, { choiceId: choiceIds['Climb the stairs'] });

    assert.equal(res.status, 200);
    assert.equal(res.body.scene.id, sceneIds.Hall);
    assert.equal((await api.get(`/plays/${play.id}`)).body.scene.id, sceneIds.Hall);
});

test('rule 2: a choice leaving ANOTHER scene is refused with 409 and the playthrough does not move', async () => {
    const { storyId, sceneIds, choiceIds } = await corridorStory();
    const play = (await api.post('/plays', { storyId })).body; // standing on Cellar

    // "Open the door" leaves Hall, not Cellar: jumping ahead must be impossible.
    const res = await api.post(`/plays/${play.id}/choices`, { choiceId: choiceIds['Open the door'] });

    assert.equal(res.status, 409);
    assert.match(res.body.error, /illegal move/);
    const after = await api.get(`/plays/${play.id}`);
    assert.equal(after.body.scene.id, sceneIds.Cellar);
});

test('rule 2: a choice from ANOTHER story is refused with 409 and the playthrough does not move', async () => {
    const { storyId, sceneIds } = await cellarStory();
    const other = await cellarStory();
    const play = (await api.post('/plays', { storyId })).body;

    const res = await api.post(`/plays/${play.id}/choices`, { choiceId: other.choiceIds['Light a match'] });

    assert.equal(res.status, 409);
    assert.match(res.body.error, /different story/);
    assert.equal((await api.get(`/plays/${play.id}`)).body.scene.id, sceneIds.Cellar);
});

test('a playthrough can be read from start to an ending', async () => {
    const { storyId, choiceIds } = await corridorStory();
    let state = (await api.post('/plays', { storyId })).body;

    state = (await api.post(`/plays/${state.id}/choices`, { choiceId: choiceIds['Climb the stairs'] })).body;
    state = (await api.post(`/plays/${state.id}/choices`, { choiceId: choiceIds['Open the door'] })).body;

    assert.equal(state.scene.title, 'Door');
    assert.equal(state.finished, true);
    assert.deepEqual(state.choices, []);
});

test('an unpublished story cannot be played (409)', async () => {
    const { storyId } = await cellarStory({ published: false });

    const res = await api.post('/plays', { storyId });

    assert.equal(res.status, 409);
});

test('bad input is 400 and unknown records are 404', async () => {
    const { storyId } = await cellarStory();
    const play = (await api.post('/plays', { storyId })).body;

    assert.equal((await api.post('/plays', { storyId: 'seven' })).status, 400);
    assert.equal((await api.post('/plays', { storyId: 999999 })).status, 404);
    assert.equal((await api.post(`/plays/${play.id}/choices`, { choiceId: 'x' })).status, 400);
    assert.equal((await api.post(`/plays/${play.id}/choices`, { choiceId: 1, currentSceneId: 1 })).status, 400);
    assert.equal((await api.post(`/plays/${play.id}/choices`, { choiceId: 999999 })).status, 404);
    assert.equal((await api.get('/plays/999999')).status, 404);
});