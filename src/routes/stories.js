import { Router } from 'express';
import { prisma } from '../db.js';
import { HttpError } from '../utils/http-error.js';
import {
  allowOnly,
  optionalNullableId,
  optionalText,
  parseId,
  parseIntegerParam,
  requireText,
} from '../utils/validate.js';
import { validateStoryGraph } from '../services/graph.js';
import { fromExportFormat, toExportFormat } from '../services/story-transfer.js';

const router = Router();

const MAX_PER_PAGE = 50; // upper bound: one caller cannot ask for every story at once
const TITLE_MAX = 120;
const SUMMARY_MAX = 1000;

// GET /api/stories?q=&published=&page=&perPage=
router.get('/stories', async (req, res) => {
  const page = parseIntegerParam(req.query.page, 'page', { min: 1, max: 100000, fallback: 1 });
  const perPage = parseIntegerParam(req.query.perPage, 'perPage', { min: 1, max: MAX_PER_PAGE, fallback: 10 });

  const where = {};
  if (req.query.published !== undefined) {
    if (req.query.published !== 'true' && req.query.published !== 'false') {
      throw new HttpError(400, 'published must be "true" or "false"');
    }
    where.published = req.query.published === 'true';
  }
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q !== '') {
    where.OR = [{ title: { contains: q } }, { summary: { contains: q } }];
  }

  const [total, stories] = await prisma.$transaction([
    prisma.story.count({ where }),
    prisma.story.findMany({
      where,
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * perPage,
      take: perPage,
      include: { _count: { select: { scenes: true } } },
    }),
  ]);

  res.json({
    data: stories.map(({ _count, ...story }) => ({ ...story, sceneCount: _count.scenes })),
    page,
    perPage,
    total,
    totalPages: Math.max(1, Math.ceil(total / perPage)),
  });
});

// POST /api/stories { title, summary? } -> 201 and the new story
router.post('/stories', async (req, res) => {
  const input = allowOnly(req.body, ['title', 'summary']);
  const story = await prisma.story.create({
    data: {
      title: requireText(input, 'title', { max: TITLE_MAX }),
      summary: optionalText(input, 'summary', { max: SUMMARY_MAX }) ?? '',
    },
  });
  res.status(201).location(`/api/stories/${story.id}`).json(story);
});

// POST /api/stories/import { exported story } -> 201 and the new story, as a draft
router.post('/stories/import', async (req, res) => {
  const data = fromExportFormat(req.body);

  const story = await prisma.$transaction(async (tx) => {
    const created = await tx.story.create({ data: { title: data.title, summary: data.summary } });

    const sceneIds = [];
    for (const scene of data.scenes) {
      const row = await tx.scene.create({
        data: { storyId: created.id, title: scene.title, body: scene.body, isEnding: scene.isEnding },
      });
      sceneIds.push(row.id);
    }
    // Every target is a scene of the story we just created, so rule 1 holds by construction.
    for (const [index, scene] of data.scenes.entries()) {
      for (const choice of scene.choices) {
        await tx.choice.create({
          data: { label: choice.label, fromSceneId: sceneIds[index], toSceneId: sceneIds[choice.to] },
        });
      }
    }
    return tx.story.update({
      where: { id: created.id },
      data: { startSceneId: data.startScene === null ? null : sceneIds[data.startScene] },
    });
  });

  res.status(201).location(`/api/stories/${story.id}`).json(story);
});

// GET /api/stories/:id -> the story with its scenes (and the choices leaving each scene)
router.get('/stories/:id', async (req, res) => {
  const id = parseId(req.params.id, 'story id');
  const story = await prisma.story.findUnique({
    where: { id },
    include: {
      scenes: {
        orderBy: { id: 'asc' },
        select: {
          id: true,
          title: true,
          isEnding: true,
          choices: { orderBy: { id: 'asc' }, select: { id: true, label: true, toSceneId: true } },
        },
      },
    },
  });
  if (!story) throw new HttpError(404, `story ${id} not found`);
  res.json(story);
});

// PATCH /api/stories/:id { title?, summary?, startSceneId? }
router.patch('/stories/:id', async (req, res) => {
  const id = parseId(req.params.id, 'story id');
  if (req.body && typeof req.body === 'object' && 'published' in req.body) {
    throw new HttpError(400, 'published cannot be edited directly: use POST /api/stories/:id/publish');
  }
  const input = allowOnly(req.body, ['title', 'summary', 'startSceneId']);

  const existing = await prisma.story.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw new HttpError(404, `story ${id} not found`);

  const data = { published: false }; // any edit returns the story to draft
  if (input.title !== undefined) data.title = requireText(input, 'title', { max: TITLE_MAX });
  const summary = optionalText(input, 'summary', { max: SUMMARY_MAX });
  if (summary !== undefined) data.summary = summary;

  const startSceneId = optionalNullableId(input, 'startSceneId');
  if (startSceneId !== undefined) {
    if (startSceneId !== null) {
      // The start scene must be one of THIS story's scenes (the same idea as rule 1).
      const scene = await prisma.scene.findUnique({ where: { id: startSceneId }, select: { storyId: true } });
      if (!scene || scene.storyId !== id) {
        throw new HttpError(400, `scene ${startSceneId} is not a scene of story ${id}`);
      }
    }
    data.startSceneId = startSceneId;
  }

  const story = await prisma.story.update({ where: { id }, data });
  res.json(story);
});

// DELETE /api/stories/:id -> 204; its scenes, choices and playthroughs go too (onDelete: Cascade)
router.delete('/stories/:id', async (req, res) => {
  const id = parseId(req.params.id, 'story id');
  await prisma.story.delete({ where: { id } }); // unknown id -> P2025 -> 404 in the error handler
  res.status(204).end();
});

// POST /api/stories/:id/publish -> 200, or 409 with details when the graph is broken (rule 3)
router.post('/stories/:id/publish', async (req, res) => {
  const id = parseId(req.params.id, 'story id');

  const published = await prisma.$transaction(async (tx) => {
    const story = await tx.story.findUnique({
      where: { id },
      select: {
        startSceneId: true,
        scenes: {
          orderBy: { id: 'asc' },
          select: { id: true, title: true, isEnding: true, choices: { select: { toSceneId: true } } },
        },
      },
    });
    if (!story) throw new HttpError(404, `story ${id} not found`);

    const report = validateStoryGraph(story);
    if (!report.ok) {
      throw new HttpError(409, 'this story cannot be published', report.details);
    }
    return tx.story.update({ where: { id }, data: { published: true } });
  });

  res.json(published);
});

// POST /api/stories/:id/unpublish -> 200, back to draft
router.post('/stories/:id/unpublish', async (req, res) => {
  const id = parseId(req.params.id, 'story id');
  const story = await prisma.story.update({ where: { id }, data: { published: false } });
  res.json(story);
});

// GET /api/stories/:id/export -> the story as portable JSON (bonus)
router.get('/stories/:id/export', async (req, res) => {
  const id = parseId(req.params.id, 'story id');
  const story = await prisma.story.findUnique({
    where: { id },
    include: {
      scenes: { orderBy: { id: 'asc' }, include: { choices: { orderBy: { id: 'asc' } } } },
    },
  });
  if (!story) throw new HttpError(404, `story ${id} not found`);
  res.json(toExportFormat(story));
});

export default router;