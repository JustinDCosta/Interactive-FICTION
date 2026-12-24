import { Router } from 'express';
import { prisma } from '../db.js';
import { HttpError } from '../utils/http-error.js';
import { allowOnly, parseId } from '../utils/validate.js';
import { findIllegalMoveReason } from '../services/moves.js';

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
            steps: { orderBy: { id: 'asc' }, select: { scene: { select: { id: true, title: true } } } },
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
        trail: play.steps.map((step) => step.scene),
        canGoBack: play.steps.length > 1,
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

// POST /api/plays/:id/choices { choiceId } -> 200 and the new state, or 409 if illegal (rule 2)
router.post('/plays/:id/choices', async (req, res) => {
    const playId = parseId(req.params.id, 'playthrough id');
    // The client only says WHICH choice it picked, never which scene it thinks it is on.
    const input = allowOnly(req.body, ['choiceId']);
    const choiceId = parseId(input.choiceId, 'choiceId');

    const state = await prisma.$transaction(async (tx) => {
        // The current scene is read from the database: the server owns the game state.
        const play = await tx.playthrough.findUnique({
            where: { id: playId },
            select: { storyId: true, currentSceneId: true },
        });
        if (!play) throw new HttpError(404, `playthrough ${playId} not found`);

        const choice = await tx.choice.findUnique({
            where: { id: choiceId },
            select: { id: true, fromSceneId: true, toSceneId: true, fromScene: { select: { storyId: true } } },
        });
        if (!choice) throw new HttpError(404, `choice ${choiceId} not found`);

        // Rule 2: the choice must leave the scene the player is on right now.
        const reason = findIllegalMoveReason(play, {
            id: choice.id,
            storyId: choice.fromScene.storyId,
            fromSceneId: choice.fromSceneId,
        });
        if (reason) throw new HttpError(409, `illegal move: ${reason}`);

        await tx.playthrough.update({
            where: { id: playId },
            data: {
                currentSceneId: choice.toSceneId,
                steps: { create: { sceneId: choice.toSceneId } },
            },
        });
        return loadPlayState(tx, playId);
    });

    res.json(state);
});

// POST /api/plays/:id/back -> 200, one step back along the recorded trail (bonus)
router.post('/plays/:id/back', async (req, res) => {
    const playId = parseId(req.params.id, 'playthrough id');

    const state = await prisma.$transaction(async (tx) => {
        const play = await tx.playthrough.findUnique({ where: { id: playId }, select: { id: true } });
        if (!play) throw new HttpError(404, `playthrough ${playId} not found`);

        // The two most recent steps: where the player is now, and where they were before.
        const [current, previous] = await tx.playStep.findMany({
            where: { playthroughId: playId },
            orderBy: { id: 'desc' },
            take: 2,
        });
        if (!previous) throw new HttpError(409, 'already at the beginning: there is no step to go back to');

        await tx.playStep.delete({ where: { id: current.id } });
        await tx.playthrough.update({ where: { id: playId }, data: { currentSceneId: previous.sceneId } });
        return loadPlayState(tx, playId);
    });

    res.json(state);
});

export default router;