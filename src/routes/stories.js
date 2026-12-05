import { Router } from 'express';
import { prisma } from '../db.js';
import { HttpError } from '../utils/http-error.js';
import { parseIntegerParam } from '../utils/validate.js';

const router = Router();

const MAX_PER_PAGE = 50; // upper bound: one caller cannot ask for every story at once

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

export default router;