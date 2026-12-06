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

// PATCH /api/choices/:id { label?, toSceneId? } (a choice can never move to another scene)
router.patch('/choices/:id', async (req, res) => {
    const id = parseId(req.params.id, 'choice id');
    const input = allowOnly(req.body, ['label', 'toSceneId']);
    const data = {};
    if (input.label !== undefined) data.label = requireText(input, 'label', { max: LABEL_MAX });
    if (input.toSceneId !== undefined) data.toSceneId = parseId(input.toSceneId, 'toSceneId');

    const choice = await prisma.$transaction(async (tx) => {
        const existing = await tx.choice.findUnique({
            where: { id },
            select: { fromScene: { select: { storyId: true } } },
        });
        if (!existing) throw new HttpError(404, `choice ${id} not found`);
        const { storyId } = existing.fromScene;

        if (data.toSceneId !== undefined) {
            await assertTargetInStory(tx, data.toSceneId, storyId); // rule 1 again on a retarget
        }
        const updated = await tx.choice.update({ where: { id }, data, include: withTarget });
        await markStoryAsDraft(tx, storyId);
        return updated;
    });

    res.json(choice);
});

// DELETE /api/choices/:id -> 204
router.delete('/choices/:id', async (req, res) => {
    const id = parseId(req.params.id, 'choice id');

    await prisma.$transaction(async (tx) => {
        // delete() on an unknown id throws P2025, which the error handler turns into 404.
        const deleted = await tx.choice.delete({
            where: { id },
            select: { fromScene: { select: { storyId: true } } },
        });
        await markStoryAsDraft(tx, deleted.fromScene.storyId);
    });

    res.status(204).end();
});

export default router;