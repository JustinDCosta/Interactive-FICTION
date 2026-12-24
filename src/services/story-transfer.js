import { HttpError } from '../utils/http-error.js';

// Export / import format (bonus). Database ids mean nothing in another database,
// so scenes are referred to by their POSITION in the `scenes` array instead.
//
//   { format, version, title, summary, startScene: 0,
//     scenes: [{ title, body, isEnding, choices: [{ label, to: 1 }] }] }

export const EXPORT_FORMAT = 'interactive-fiction-story';
export const EXPORT_VERSION = 1;

const LIMITS = { title: 120, summary: 1000, body: 10000, label: 200, scenes: 500, choices: 50 };

/** A story read with its scenes and their choices -> portable JSON. */
export function toExportFormat(story) {
  const positionById = new Map(story.scenes.map((scene, index) => [scene.id, index]));
  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    title: story.title,
    summary: story.summary,
    startScene: positionById.get(story.startSceneId) ?? null,
    scenes: story.scenes.map((scene) => ({
      title: scene.title,
      body: scene.body,
      isEnding: scene.isEnding,
      choices: scene.choices.map((choice) => ({ label: choice.label, to: positionById.get(choice.toSceneId) })),
    })),
  };
}

const isText = (value, max, { required = false } = {}) =>
  typeof value === 'string' && value.trim().length <= max && (!required || value.trim() !== '');

const isPosition = (value, count) => Number.isInteger(value) && value >= 0 && value < count;

/** Check an uploaded export before anything touches the database. Lists every problem (400). */
export function fromExportFormat(input) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw new HttpError(400, 'the import must be a JSON object');
  }
  const problems = [];
  if (input.format !== EXPORT_FORMAT || input.version !== EXPORT_VERSION) {
    problems.push(`format must be "${EXPORT_FORMAT}", version ${EXPORT_VERSION}`);
  }
  if (!isText(input.title, LIMITS.title, { required: true })) problems.push(`title is required (max ${LIMITS.title} characters)`);
  if (input.summary !== undefined && !isText(input.summary, LIMITS.summary)) problems.push(`summary must be text (max ${LIMITS.summary} characters)`);

  const scenes = Array.isArray(input.scenes) ? input.scenes : [];
  if (scenes.length === 0 || scenes.length > LIMITS.scenes) problems.push(`scenes must be a list of 1 to ${LIMITS.scenes} scenes`);
  if (input.startScene !== null && input.startScene !== undefined && !isPosition(input.startScene, scenes.length)) {
    problems.push('startScene must be the position of a scene, or null');
  }

  const titles = new Set();
  scenes.forEach((scene, index) => {
    const where = `scene ${index}`;
    if (scene === null || typeof scene !== 'object') {
      problems.push(`${where} must be an object`);
      return;
    }
    if (!isText(scene.title, LIMITS.title, { required: true })) problems.push(`${where}: title is required (max ${LIMITS.title} characters)`);
    else if (titles.has(scene.title.trim())) problems.push(`${where}: title "${scene.title.trim()}" is used twice`);
    else titles.add(scene.title.trim());
    if (scene.body !== undefined && !isText(scene.body, LIMITS.body)) problems.push(`${where}: body must be text (max ${LIMITS.body} characters)`);
    if (scene.isEnding !== undefined && typeof scene.isEnding !== 'boolean') problems.push(`${where}: isEnding must be true or false`);

    const choices = scene.choices ?? [];
    if (!Array.isArray(choices) || choices.length > LIMITS.choices) {
      problems.push(`${where}: choices must be a list (max ${LIMITS.choices})`);
      return;
    }
    const labels = new Set();
    choices.forEach((choice, choiceIndex) => {
      const at = `${where}, choice ${choiceIndex}`;
      if (!isText(choice?.label, LIMITS.label, { required: true })) problems.push(`${at}: label is required (max ${LIMITS.label} characters)`);
      else if (labels.has(choice.label.trim())) problems.push(`${at}: label "${choice.label.trim()}" is used twice`);
      else labels.add(choice.label.trim());
      if (!isPosition(choice?.to, scenes.length)) problems.push(`${at}: "to" must be the position of a scene in this file`);
    });
  });

  if (problems.length > 0) {
    throw new HttpError(400, 'this file cannot be imported', { problems: problems.slice(0, 20) });
  }

  return {
    title: input.title.trim(),
    summary: (input.summary ?? '').trim(),
    startScene: input.startScene ?? null,
    scenes: scenes.map((scene) => ({
      title: scene.title.trim(),
      body: (scene.body ?? '').trim(),
      isEnding: scene.isEnding ?? false,
      choices: (scene.choices ?? []).map((choice) => ({ label: choice.label.trim(), to: choice.to })),
    })),
  };
}