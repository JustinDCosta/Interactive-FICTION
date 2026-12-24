# Interactive Fiction

Write and play branching "choose your own adventure" stories in the browser.

An author builds a story out of **scenes** linked by **choices**. A player reads one scene at a time and picks a choice to move on. The server enforces the rules: a choice stays inside its story, a move must leave the scene the player is on, and a story is published only when its graph holds together.

Final project for Web Programming 2 by **Justin D'Costa** and **Krishna Bansal**.

Stack: Node.js, Express 5, SQLite through Prisma 7 (driver adapter `better-sqlite3`), plain JavaScript in the browser (ES modules, no framework), `node:test` for the tests.

---

## Run it from a clean clone

You need **Node.js 22.12 or newer** (tested on Node 26) and Git.

```bash
git clone https://github.com/JustinDCosta/Interactive-FICTION.git
cd Interactive-FICTION
npm install        # dependencies (Prisma is pinned to 7.10.1)
npm run setup      # creates prisma/dev.db, generates the Prisma client, loads the demo stories
npm start          # http://localhost:3000
```

Then open http://localhost:3000. Two demo stories are loaded: **The Lighthouse at Gull Point** (published, 11 scenes, 4 endings) and **The Clockwork Cellar** (a draft with mistakes on purpose: try to publish it).

```bash
npm test           # rebuilds prisma/test.db, then runs every unit and integration test
```

| Script | What it does |
|---|---|
| `npm start` | starts the server on port 3000 (`PORT` changes it) |
| `npm run dev` | same, restarting on every file change |
| `npm run setup` | applies the migrations, generates the Prisma client, (re)loads the demo stories; safe to run again |
| `npm test` | resets the test database, then runs `node --test` on `tests/**/*.test.js` |

No `.env` file is needed. The database is `prisma/dev.db` (ignored by Git). `DATABASE_URL` overrides it; the tests use `prisma/test.db` through `.env.test`.

**If something goes wrong:** `npm run setup` fixes "table does not exist" and "Prisma client did not initialize". Never run `npm i prisma@latest` (it installs an 8.0 release candidate) or `npm audit fix --force` (it downgrades Prisma to 6). The audit warnings come from the Prisma CLI, which is a development tool and is not part of the running app.

---

## What it does

- **Story list** (`/`): search by title or summary, filter published/drafts, pagination, create a story, import a story file.
- **Story editor** (`/story.html?id=…`): title, summary, start scene, the list of scenes, add a scene, publish (with a readable report when publishing is refused), export, delete; plus a read-only map of the story.
- **Scene editor** (`/scene.html?id=…`): text, ending flag, delete (refused with an explanation when other choices lead here), and the choices leaving the scene with their targets.
- **Player** (`/play.html?story=…`): one scene at a time, choices as buttons (or keys 1 to 9), "The End" on an ending, the trail of visited scenes and a "back one step" button. The playthrough id stays in the address bar, so a reload resumes the same playthrough.

Every screen shows the three states of a request: loading, the result, or a readable error with "Try again".

---

## Data model

```
Story 1 ──< Scene                 relation "StoryScenes"
Story 0..1 ── 0..1 Scene          relation "StoryStartScene"   (Story.startSceneId, unique)
Scene 1 ──< Choice                relation "ChoiceFrom"        (the scene a choice leaves)
Scene 1 ──< Choice                relation "ChoiceTo"          (the scene a choice leads to)
Story 1 ──< Playthrough ── currentScene ──> Scene
Playthrough 1 ──< PlayStep ──> Scene                           (the trail)
```

A story is a directed graph: scenes are the nodes, choices are the edges. A playthrough is a pointer to the node the player is on, stored in the database.

**Why named relations.** `Story` and `Scene` are linked twice (all the scenes of a story, and its start scene), and so are `Scene` and `Choice` (the choices leaving a scene, and the choices arriving at it). With two relations between the same two models, Prisma cannot tell which list goes with which foreign key and refuses the schema ("Ambiguous relation detected"). Naming both sides of each relation (`"StoryScenes"`, `"StoryStartScene"`, `"ChoiceFrom"`, `"ChoiceTo"`) removes the ambiguity.

**Why `Story.startSceneId` and not `Scene.isStart`.** With a boolean on every scene, nothing stops two scenes of the same story from both being the start. A single nullable column on `Story` (with `@unique`) lets the database guarantee "at most one start scene". It is nullable because a story exists before its first scene.

### Every `onDelete`, and why

| Relation | onDelete | Why |
|---|---|---|
| `Scene.story` | **Cascade** | a scene cannot exist without its story |
| `Story.startScene` | **SetNull** | deleting the start scene keeps the story; it simply has no start until one is chosen (and cannot be published until then) |
| `Choice.fromScene` | **Cascade** | a choice belongs to the scene it leaves |
| `Choice.toScene` | **NoAction** | deleting a scene that other choices lead to is refused; the API checks first and answers 409 with the list of those choices (see below) |
| `Playthrough.story` | **Cascade** | a playthrough of a deleted story is meaningless |
| `Playthrough.currentScene` | **Cascade** | a player cannot stand on a scene that no longer exists |
| `PlayStep.playthrough` | **Cascade** | the trail belongs to its playthrough |
| `PlayStep.scene` | **Cascade** | a visited scene that is deleted disappears from the trail |

---

## Rules the server enforces

The browser is never trusted with a rule: it only says what the user asked for, and the server decides.

### Rule 3: publish only a story that holds together (`src/services/graph.js`)

`POST /api/stories/:id/publish` runs a breadth-first search from the start scene, then refuses with **409** and structured details if:

- there is no start scene (`missingStartScene: true`);
- a scene cannot be reached from the start (`unreachable: [{ id, title }]`);
- a scene has no choices and is not marked as an ending (`deadEnds: [{ id, title }]`).

```json
{
  "error": "this story cannot be published",
  "details": {
    "unreachable": [{ "id": 12, "title": "The attic" }],
    "deadEnds": [{ "id": 9, "title": "The cellar stairs" }]
  }
}
```

The check is a pure function (easy to unit test), costs O(scenes + choices), and visits each scene once, so loops in a story are fine. The read and the update run in one transaction.

---

## Decisions

### Publishing, drafts and playing

- **Any edit puts a published story back to draft** (its fields, a scene, a choice). "Published" therefore always means "passed rule 3 as it is now". Publishing again re-runs the check.
- **Only published stories can be played**: starting a playthrough of a draft answers 409. Publishing is the gate that guarantees a player never meets a dead end or an unreachable scene.
- **`published` cannot be set by `PATCH`** (400): the only way to publish is `POST /api/stories/:id/publish`, which runs rule 3.

### Deleting a scene other choices lead to

`DELETE /api/scenes/:id` answers **409** with `details.incomingChoices` (each choice and the scene it leaves) when choices from other scenes still lead to it. We refuse rather than silently delete edges that belong to other scenes: the author decides. The database backs this up with `onDelete: NoAction`. Choices leaving the deleted scene are deleted with it, and a choice that loops back to its own scene does not block the deletion.

### Pagination

`GET /api/stories?page=&perPage=&published=&q=` answers `{ data, page, perPage, total, totalPages }`. `perPage` defaults to 10 and is bounded: above **50** the request is refused with 400 instead of being silently clamped, so a client cannot ask for every row at once and learns why. `page`, `perPage` and `published` are validated; `q` searches the title and the summary.

### Prisma 7: three files that must agree

Prisma 7 no longer accepts the database URL in `schema.prisma` (error P1012). The address is needed in two places, the CLI and the running app, so we keep it in one module:

- `src/config.js`: `DATABASE_URL` (default `file:./prisma/dev.db`) and `PORT`;
- `prisma.config.mjs`: the CLI configuration (schema, migrations, URL), imports `DATABASE_URL`;
- `src/db.js`: the single `PrismaClient`, built with the `better-sqlite3` driver adapter from the same `DATABASE_URL`.

`schema.prisma` only describes the models. We use the `prisma-client-js` generator and pin `prisma`, `@prisma/client` and `@prisma/adapter-better-sqlite3` to exactly 7.10.1, because mixed versions fail at runtime. With Prisma 7, `prisma migrate dev` no longer runs `prisma generate`, so `npm run setup` runs both.

---

## Project structure

```
prisma/          schema.prisma, migrations/, seed.js (demo stories)
prisma.config.mjs  Prisma 7 CLI configuration
scripts/         reset-test-db.js
src/
  app.js         the Express app (middleware order matters)
  server.js      starts the HTTP server
  config.js      DATABASE_URL and PORT, in one place
  db.js          the PrismaClient (better-sqlite3 adapter)
  routes/        stories, scenes, choices, plays
  services/      graph.js (rule 3), moves.js (rule 2), story-status.js, story-transfer.js
  middleware/    not-found.js, error-handler.js
  utils/         http-error.js, validate.js
public/
  index.html, story.html, scene.html, play.html
  css/styles.css
  js/api.js      the only fetch()
  js/ui.js       DOM helpers and the three states
  js/pages/      one module per page
  js/components/ choice editor, story map
tests/
  unit/, integration/, helpers/
```