// RULE 3: a story can only be published if its graph holds together.
//
// A pure function: no database, no Express. It receives plain data and returns a
// report, which makes it easy to unit-test.
//
//   story = {
//     startSceneId: 1,
//     scenes: [{ id, title, isEnding, choices: [{ toSceneId }] }, ...]
//   }
//
// Cost: every scene is queued at most once and every choice is followed at most once,
// so the walk is O(scenes + choices). For 200 scenes that is a few hundred steps.
export function validateStoryGraph(story) {
  const scenesById = new Map(story.scenes.map((scene) => [scene.id, scene]));
  const hasStart = story.startSceneId != null && scenesById.has(story.startSceneId);

  // 1. Breadth-first search from the start scene, following choices.
  const reachable = new Set();
  if (hasStart) {
    const queue = [story.startSceneId];
    reachable.add(story.startSceneId);
    for (let i = 0; i < queue.length; i++) {
      const scene = scenesById.get(queue[i]);
      for (const choice of scene.choices) {
        const nextId = choice.toSceneId;
        if (scenesById.has(nextId) && !reachable.has(nextId)) {
          reachable.add(nextId); // mark when queued, so a loop cannot queue it twice
          queue.push(nextId);
        }
      }
    }
  }

  const summary = (scene) => ({ id: scene.id, title: scene.title });

  // 2. Scenes the walk never reached. Without a start scene nothing can be walked,
  //    so that problem is reported on its own instead.
  const unreachable = hasStart ? story.scenes.filter((scene) => !reachable.has(scene.id)).map(summary) : [];

  // 3. Every scene needs a way forward, unless it is an ending.
  const deadEnds = story.scenes.filter((scene) => !scene.isEnding && scene.choices.length === 0).map(summary);

  const details = { unreachable, deadEnds };
  if (!hasStart) details.missingStartScene = true;

  return {
    ok: hasStart && unreachable.length === 0 && deadEnds.length === 0,
    details,
  };
}