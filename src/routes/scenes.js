import { Router } from 'express';
import { prisma } from '../db.js';
import { HttpError } from '../utils/http-error.js';
import { allowOnly, optionalBoolean, optionalText, parseId, requireText } from '../utils/validate.js';
import { markStoryAsDraft } from '../services/story-status.js';

const router = Router();

const TITLE_MAX = 120;
const BODY_MAX = 10000;

// GET /api/stories/:id/scenes -> the scenes of one story
router.get('/stories/:id/scenes', async (req, res) => {
  const storyId = parseId(req.params.id, 'story id');
  const story = await prisma.story.findUnique({
    where: { id: storyId },
    select: {
      scenes: { orderBy: { id: 'asc' }, include: { _count: { select: { choices: true } } } },
    },
  });
  if (!story) throw new HttpError(404, `story ${storyId} not found`);
  res.json(story.scenes.map(({ _count, ...scene }) => ({ ...scene, choiceCount: _count.choices })));
});

// POST /api/stories/:id/scenes { title, body?, isEnding? } -> 201 and the new scene
router.post('/stories/:id/scenes', async (req, res) => {
  const storyId = parseId(req.params.id, 'story id');
  const input = allowOnly(req.body, ['title', 'body', 'isEnding']);
  const data = {
    title: requireText(input, 'title', { max: TITLE_MAX }),
    body: optionalText(input, 'body', { max: BODY_MAX }) ?? '',
    isEnding: optionalBoolean(input, 'isEnding') ?? false,
  };

  const scene = await prisma.$transaction(async (tx) => {
    const story = await tx.story.findUnique({ where: { id: storyId }, select: { id: true } });
    if (!story) throw new HttpError(404, `story ${storyId} not found`);
    const created = await tx.scene.create({ data: { ...data, storyId } }); // storyId from the URL, never the body
    await markStoryAsDraft(tx, storyId);
    return created;
  });

  res.status(201).location(`/api/scenes/${scene.id}`).json(scene);
});

// GET /api/scenes/:id -> the scene, its story, and the choices leaving it (with their targets)
router.get('/scenes/:id', async (req, res) => {
  const id = parseId(req.params.id, 'scene id');
  const scene = await prisma.scene.findUnique({
    where: { id },
    include: {
      story: { select: { id: true, title: true, startSceneId: true, published: true } },
      choices: { orderBy: { id: 'asc' }, include: { toScene: { select: { id: true, title: true } } } },
    },
  });
  if (!scene) throw new HttpError(404, `scene ${id} not found`);
  res.json(scene);
});

// PATCH /api/scenes/:id { title?, body?, isEnding? } (a scene can never move to another story)
router.patch('/scenes/:id', async (req, res) => {
  const id = parseId(req.params.id, 'scene id');
  const input = allowOnly(req.body, ['title', 'body', 'isEnding']);

  const data = {};
  if (input.title !== undefined) data.title = requireText(input, 'title', { max: TITLE_MAX });
  const body = optionalText(input, 'body', { max: BODY_MAX });
  if (body !== undefined) data.body = body;
  const isEnding = optionalBoolean(input, 'isEnding');
  if (isEnding !== undefined) data.isEnding = isEnding;

  const scene = await prisma.$transaction(async (tx) => {
    const updated = await tx.scene.update({ where: { id }, data }); // unknown id -> P2025 -> 404
    await markStoryAsDraft(tx, updated.storyId);
    return updated;
  });

  res.json(scene);
});

// DELETE /api/scenes/:id -> 204, or 409 while choices from OTHER scenes still lead here
router.delete('/scenes/:id', async (req, res) => {
  const id = parseId(req.params.id, 'scene id');

  await prisma.$transaction(async (tx) => {
    const scene = await tx.scene.findUnique({ where: { id }, select: { storyId: true } });
    if (!scene) throw new HttpError(404, `scene ${id} not found`);

    // Decision: refuse, rather than silently deleting choices that belong to other scenes.
    const incomingChoices = await tx.choice.findMany({
      where: { toSceneId: id, fromSceneId: { not: id } }, // a choice looping on itself goes with the scene
      orderBy: { id: 'asc' },
      select: { id: true, label: true, fromScene: { select: { id: true, title: true } } },
    });
    if (incomingChoices.length > 0) {
      throw new HttpError(409, 'this scene cannot be deleted while other choices lead to it', { incomingChoices });
    }

    // Choices leaving the scene are deleted (Cascade). If it was the start scene, the story's
    // startSceneId becomes null (SetNull). Playthroughs standing on it are deleted (Cascade).
    await tx.scene.delete({ where: { id } });
    await markStoryAsDraft(tx, scene.storyId);
  });

  res.status(204).end();
});

export default router;