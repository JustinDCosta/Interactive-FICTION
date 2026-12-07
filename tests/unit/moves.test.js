import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findIllegalMoveReason } from '../../src/services/moves.js';

const play = { storyId: 1, currentSceneId: 10 };

test('a choice leaving the current scene is a legal move', () => {
    assert.equal(findIllegalMoveReason(play, { id: 5, storyId: 1, fromSceneId: 10 }), null);
});

test('a choice leaving another scene of the same story is illegal', () => {
    const reason = findIllegalMoveReason(play, { id: 6, storyId: 1, fromSceneId: 11 });
    assert.match(reason, /does not leave the scene you are on/);
});

test('a choice from another story is illegal, even if the scene ids look alike', () => {
    const reason = findIllegalMoveReason(play, { id: 7, storyId: 2, fromSceneId: 10 });
    assert.match(reason, /different story/);
});