import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateStoryGraph } from '../../src/services/graph.js';

// Small helper: scene(id, title, [targets], isEnding)
const scene = (id, title, targets = [], isEnding = false) => ({
  id,
  title,
  isEnding,
  choices: targets.map((toSceneId) => ({ toSceneId })),
});

test('a story whose graph holds together can be published', () => {
  const report = validateStoryGraph({
    startSceneId: 1,
    scenes: [scene(1, 'Cellar', [2, 3]), scene(2, 'Light', [], true), scene(3, 'Door', [], true)],
  });
  assert.equal(report.ok, true);
  assert.deepEqual(report.details, { unreachable: [], deadEnds: [] });
});

test('a scene no choice leads to is reported as unreachable', () => {
  const report = validateStoryGraph({
    startSceneId: 1,
    scenes: [scene(1, 'Cellar', [2]), scene(2, 'Light', [], true), scene(9, 'The attic', [], true)],
  });
  assert.equal(report.ok, false);
  assert.deepEqual(report.details.unreachable, [{ id: 9, title: 'The attic' }]);
});

test('a scene that is only reachable from an unreachable scene is unreachable too', () => {
  const report = validateStoryGraph({
    startSceneId: 1,
    scenes: [scene(1, 'Start', [], true), scene(2, 'Island', [3]), scene(3, 'Beach', [], true)],
  });
  assert.deepEqual(report.details.unreachable.map((s) => s.id), [2, 3]);
});

test('a scene with no choices that is not an ending is a dead end', () => {
  const report = validateStoryGraph({
    startSceneId: 1,
    scenes: [scene(1, 'Cellar', [4]), scene(4, 'The cellar stairs')],
  });
  assert.equal(report.ok, false);
  assert.deepEqual(report.details.deadEnds, [{ id: 4, title: 'The cellar stairs' }]);
});

test('a missing start scene is reported on its own', () => {
  const report = validateStoryGraph({ startSceneId: null, scenes: [scene(1, 'Lonely', [], true)] });
  assert.equal(report.ok, false);
  assert.equal(report.details.missingStartScene, true);
});

test('an empty story cannot be published', () => {
  assert.equal(validateStoryGraph({ startSceneId: null, scenes: [] }).ok, false);
});

test('loops do not make the walk run forever', () => {
  const report = validateStoryGraph({
    startSceneId: 1,
    scenes: [scene(1, 'A', [2]), scene(2, 'B', [1, 3, 2]), scene(3, 'End', [], true)],
  });
  assert.equal(report.ok, true);
});

test('both problems are reported together', () => {
  const report = validateStoryGraph({
    startSceneId: 1,
    scenes: [scene(1, 'Start', [2]), scene(2, 'Stuck'), scene(3, 'Hidden', [], true)],
  });
  assert.deepEqual(report.details, {
    unreachable: [{ id: 3, title: 'Hidden' }],
    deadEnds: [{ id: 2, title: 'Stuck' }],
  });
});