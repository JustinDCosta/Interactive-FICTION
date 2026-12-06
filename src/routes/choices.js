import { Router } from 'express';
import { prisma } from '../db.js';
import { HttpError } from '../utils/http-error.js';
import { allowOnly, parseId, requireText } from '../utils/validate.js';
import { markStoryAsDraft } from '../services/story-status.js';

const router = Router();

const LABEL_MAX = 200;
const withTarget = { toScene: { select: { id: true, title: true } } };

// RULE 1: a choice may only lead to a scene of the SAME story as the scene it leaves.
// Nothing in the schema can enforce this (toSceneId may hold any scene id), so the API does.
async function assertTargetInStory(tx, toSceneId, storyId) {
    const target = await tx.scene.findUnique({ where: { id: toSceneId }, select: { storyId: true } });
    if (!target) {
        throw new HttpError(400, `toSceneId ${toSceneId} does not match any scene`);
    }
    if (target.storyId !== storyId) {
        throw new HttpError(400, 'a choice can only lead to a scene of the same story');
    }
}

// POST /api/scenes/:id/choices { label, toSceneId } -> 201 and the new choice
router.post('/scenes/:id/choices', async (req, res) => {
    const fromSceneId = parseId(req.params.id, 'scene id');
    const input = allowOnly(req.body, ['label', 'toSceneId']);
    const label = requireText(input, 'label', { max: LABEL_MAX });
    const toSceneId = parseId(input.toSceneId, 'toSceneId');

    const choice = await prisma.$transaction(async (tx) => {
        const fromScene = await tx.scene.findUnique({ where: { id: fromSceneId }, select: { storyId: true } });
        if (!fromScene) throw new HttpError(404, `scene ${fromSceneId} not found`);

        await assertTargetInStory(tx, toSceneId, fromScene.storyId); // rule 1

        const created = await tx.choice.create({
            data: { label, fromSceneId, toSceneId },
            include: withTarget,
        });
        await markStoryAsDraft(tx, fromScene.storyId);
        return created;
    });

    res.status(201).location(`/api/choices/${choice.id}`).json(choice);
});

export default router;