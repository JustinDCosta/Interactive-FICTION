// "Published" must always mean "passes rule 3 in its current state".
// So any change to a story's content (its scenes or choices) puts it back to draft,
// and the author publishes again, which runs the graph check again.
// `db` is the Prisma client or a transaction client (tx).
export function markStoryAsDraft(db, storyId) {
  return db.story.update({
    where: { id: storyId },
    data: { published: false },
  });
}