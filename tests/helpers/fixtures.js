// Builds small stories straight in the test database, so a test can focus on
// the one request it is about.
import { prisma } from '../../src/db.js';

let counter = 0;

/**
 * createStory({
 *   scenes:  { cellar: {}, light: { isEnding: true } },
 *   choices: [['cellar', 'light', 'Light a match']],
 *   start: 'cellar',
 *   published: true,
 * })
 * -> { storyId, sceneIds: { cellar: 1, ... }, choiceIds: { 'Light a match': 1, ... } }
 */
export async function createStory({ scenes, choices = [], start = null, published = false }) {
    counter += 1;
    const story = await prisma.story.create({ data: { title: `Test story ${counter}` } });

    const sceneIds = {};
    for (const [title, options] of Object.entries(scenes)) {
        const scene = await prisma.scene.create({
            data: { storyId: story.id, title, isEnding: options.isEnding ?? false },
        });
        sceneIds[title] = scene.id;
    }

    const choiceIds = {};
    for (const [from, to, label] of choices) {
        const choice = await prisma.choice.create({
            data: { fromSceneId: sceneIds[from], toSceneId: sceneIds[to], label },
        });
        choiceIds[label] = choice.id;
    }

    await prisma.story.update({
        where: { id: story.id },
        data: { startSceneId: start ? sceneIds[start] : null, published },
    });
    return { storyId: story.id, sceneIds, choiceIds };
}

/** The example from the brief: a dark cellar with two ways out. */
export function cellarStory({ published = true } = {}) {
    return createStory({
        scenes: { Cellar: {}, Light: { isEnding: true }, Door: { isEnding: true } },
        choices: [
            ['Cellar', 'Light', 'Light a match'],
            ['Cellar', 'Door', 'Feel the wall'],
        ],
        start: 'Cellar',
        published,
    });
}