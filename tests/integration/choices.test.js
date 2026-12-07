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

test('a choice to a scene of the same story is created (201)', async () => {
    const { sceneIds } = await createStory({ scenes: { Hall: {}, Garden: { isEnding: true } } });

    const res = await api.post(`/scenes/${sceneIds.Hall}/choices`, { label: 'Go outside', toSceneId: sceneIds.Garden });

    assert.equal(res.status, 201);
    assert.equal(res.body.label, 'Go outside');
    assert.equal(res.body.toScene.id, sceneIds.Garden);
    assert.equal(res.headers.get('location'), `/api/choices/${res.body.id}`);
});

test('rule 1: a choice cannot lead into another story (400) and nothing is created', async () => {
    const mine = await createStory({ scenes: { Start: {} } });
    const other = await createStory({ scenes: { Elsewhere: { isEnding: true } } });

    const res = await api.post(`/scenes/${mine.sceneIds.Start}/choices`, {
        label: 'Jump into another story',
        toSceneId: other.sceneIds.Elsewhere,
    });

    assert.equal(res.status, 400);
    assert.match(res.body.error, /same story/);
    const scene = await api.get(`/scenes/${mine.sceneIds.Start}`);
    assert.equal(scene.body.choices.length, 0);
});

test('rule 1 also holds when an existing choice is retargeted (400)', async () => {
    const { choiceIds } = await cellarStory();
    const other = await createStory({ scenes: { Elsewhere: { isEnding: true } } });

    const res = await api.patch(`/choices/${choiceIds['Light a match']}`, { toSceneId: other.sceneIds.Elsewhere });

    assert.equal(res.status, 400);
});

test('invalid choices are refused with 400, a missing scene with 404', async () => {
    const { sceneIds } = await cellarStory();

    assert.equal((await api.post(`/scenes/${sceneIds.Cellar}/choices`, { label: '', toSceneId: sceneIds.Light })).status, 400);
    assert.equal((await api.post(`/scenes/${sceneIds.Cellar}/choices`, { label: 'Up', toSceneId: 'abc' })).status, 400);
    assert.equal((await api.post(`/scenes/${sceneIds.Cellar}/choices`, { label: 'Up', toSceneId: 999999 })).status, 400);
    assert.equal((await api.post('/scenes/999999/choices', { label: 'Up', toSceneId: sceneIds.Light })).status, 404);
});

test('two choices of one scene cannot share a label: P2002 is mapped to 409', async () => {
    const { sceneIds } = await cellarStory();

    const res = await api.post(`/scenes/${sceneIds.Cellar}/choices`, { label: 'Light a match', toSceneId: sceneIds.Door });

    assert.equal(res.status, 409);
});

test('deleting a choice answers 204 with no body; deleting it again is 404 (P2025)', async () => {
    const { choiceIds } = await cellarStory();

    const first = await api.delete(`/choices/${choiceIds['Feel the wall']}`);
    assert.equal(first.status, 204);
    assert.equal(first.text, '');

    const second = await api.delete(`/choices/${choiceIds['Feel the wall']}`);
    assert.equal(second.status, 404);
});