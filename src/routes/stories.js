import { Router } from 'express';
import { prisma } from '../db.js';

const router = Router();

// GET /api/stories -> every story, the most recently updated first
router.get('/stories', async (req, res) => {
  const stories = await prisma.story.findMany({
    orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
  });
  res.json(stories);
});

export default router;