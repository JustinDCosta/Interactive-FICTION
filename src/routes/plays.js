import { Router } from 'express';
import { prisma } from '../db.js';
import { HttpError } from '../utils/http-error.js';
import { allowOnly, parseId } from '../utils/validate.js';

const router = Router();

// Everything the player screen needs: where the player is, and where they can go next.
async function loadPlayState(db, playId) {
    const play = await db.playthrough.findUnique({
        where: { id: playId },
        include: {
            story: { select: { id: true, title: true } },
            currentScene: {
                select: {
                    id: true,
                    title: true,
                    body: true,
                    isEnding: true,
                    choices: { orderBy: { id: 'asc' }, select: { id: true, label: true } },
                },
            },
        },
    });
    if (!play) throw new HttpError(404, `playthrough ${playId} not found`);

    const { choices, ...scene } = play.currentScene;
    return {
        id: play.id,
        story: play.story,
        scene,
        choices, // only the choices leaving the CURRENT scene
        finished: scene.isEnding,
    };
}

// POST /api/plays { storyId } -> 201, a new playthrough standing on the start scene
router.post('/plays', async (req, res) => {
    const input = allowOnly(req.body, ['storyId']);
    const storyId = parseId(input.storyId, 'storyId');

    const story = await prisma.story.findUnique({
        where: { id: storyId },
        select: { published: true, startSceneId: true },
    });
    if (!story) throw new HttpError(404, `story ${storyId} not found`);
    if (!story.published) throw new HttpError(409, 'this story is not published yet');
    if (story.startSceneId === null) throw new HttpError(409, 'this story has no start scene');

    const play = await prisma.playthrough.create({
        data: {
            storyId,
            currentSceneId: story.startSceneId,
            steps: { create: { sceneId: story.startSceneId } }, // the trail starts on the start scene
        },
    });

    res.status(201).location(`/api/plays/${play.id}`).json(await loadPlayState(prisma, play.id));
});

// GET /api/plays/:id -> the current scene and the choices available from it
router.get('/plays/:id', async (req, res) => {
    const id = parseId(req.params.id, 'playthrough id');
    res.json(await loadPlayState(prisma, id));
});

export default router;