# Interactive Fiction

Write and play branching "choose your own adventure" stories in the browser.

An author builds a story out of **scenes** linked by **choices**. A player reads one scene at a time and picks a choice to move on. The server enforces the rules: a choice stays inside its story, a move must leave the scene the player is on, and a story is published only when its graph holds together.

Final project for Web Programming 2 by **Justin D'Costa** and **Krishna Bansal**.

**Demo video:** https://drive.google.com/file/d/1zt9IrAuTZ8B1L-atejUcxv8v-6-hcdnF/view?usp=sharing

**Level reached:** 18, with the bonuses listed below.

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

## Who did what

We split the work by feature, as in the brief's example, so that each of us touched Prisma, Express, the DOM and `fetch`.

| | Justin D'Costa (Partner A) | Krishna Bansal (Partner B) |
|---|---|---|
| Database | `Story`, `Scene`, the start scene design, first migration | `Choice`, `Playthrough`, `PlayStep`, their migrations, the seed |
| API | project setup, Prisma 7 configuration, stories and scenes (CRUD, pagination, filters), scene delete policy, publish/unpublish, export/import | `HttpError`, the 404 layer, the error middleware (Prisma codes), choices, playthroughs (start, read, move, back) |
| Rules | **rule 3**: graph validation before publishing | **rule 1** (choices stay in their story) and **rule 2** (legal moves) |
| Front end | story list, story editor (publish report, export), scene editor | `api.js` (the only `fetch`), `ui.js` (the three states), stylesheet, choice editor, player, story map |
| Tests | rule 3 and validation unit tests; stories, scenes, publishing and export/import over HTTP | test database and helpers; rule 2 unit test; choices, playthroughs and trail over HTTP |
| README | part 1 (setup, data model, publishing, Prisma) | part 2 (API, errors, tests) and the final version |

Both of us reviewed every pull request of the other before it was merged.

---

## Level reached and bonuses

**Level 18.** Every item of levels 10, 13, 16 and 18 is done:

- the server owns the truth (rule 1: 400, rule 2: 409, deleting a referenced scene: 409, Prisma P2002 → 409 and P2025 → 404 mapped in one place);
- the graph is validated before publishing (rule 3, 409 with structured details);
- the story list is paginated and filtered with an upper bound on `perPage`;
- unit and HTTP integration tests cover the three rules.

Bonuses:

- **Export/import** a story as JSON (Justin).
- **Read-only map** of the story graph in the editor (Krishna).
- **Trail** of visited scenes and **back one step** in the player (Krishna).
- **Keyboard and accessibility**: real labels on every field, keys 1 to 9 in the player, focus moved to each new scene, `aria-live` messages, skip link, visible focus (both).
- **Seed story** with loops and four endings, plus a broken draft to demonstrate rule 3 (Krishna).

Not done: drag-and-drop editing and online deployment.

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

### Rule 1: a choice stays in its story (`src/routes/choices.js`)

The schema cannot express "the target scene belongs to the same story as the scene the choice leaves" (`toSceneId` may hold any scene id), so the API checks it on creation and again when a choice is retargeted. A target in another story answers **400** and nothing is written.

### Rule 2: a move must leave the current scene (`src/services/moves.js`)

`POST /api/plays/:id/choices { choiceId }` reads the playthrough from the database, then the choice. If the choice does not leave the playthrough's current scene (or belongs to another story), it answers **409** and the playthrough does not move. The client never says which scene it is on: if it did, it could lie. The read, the check and the update run in one transaction.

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

### Status codes: 400, 404 or 409

- **400**: the request itself is wrong, whatever the state of the database: malformed JSON, a missing or too long field, an id that is not a positive whole number, an unknown field, `perPage` above 50, a choice leading into another story (rule 1).
- **404**: the record named in the URL (or the `choiceId` of a move) does not exist. Prisma's P2025 (update or delete of a missing record) is mapped to 404.
- **409**: the request is well formed but conflicts with the current state: publishing a broken story (rule 3), an illegal move (rule 2), playing a draft, deleting a scene other choices lead to, a duplicate scene title or choice label (Prisma P2002), going back from the first scene.
- **201** with a `Location` header on creation, **204 with no body** on deletion.

### Validation and trust

- `req.params` and `req.query` are strings: `parseId` and `parseIntegerParam` convert them and answer 400 with a readable message before anything reaches Prisma.
- Request bodies are **whitelisted** (`allowOnly`): an unknown field answers 400. This is what stops `PATCH { "published": true }` from bypassing rule 3.
- Identities come from the server, never the client: a new scene takes its `storyId` from the URL; a move sends only a `choiceId`, and the server reads the playthrough's current scene from the database.
- The front end shows text with `textContent` only (never `innerHTML`), so story text cannot inject HTML.

### Express 5 and the error middleware

With Express 5, an error thrown in an `async` route handler reaches the error middleware by itself (no `try/catch` and no `next(err)` in every route). `app.js` registers, in this order: the routers, a final 404 layer for anything no route matched, then the error middleware (always last). The middleware turns an `HttpError` into `{ error, details? }` with its status, maps Prisma P2002 → 409, P2003 → 409 and P2025 → 404, turns malformed JSON into 400, and logs anything unexpected before answering a generic 500 (the stack trace never reaches the client).

### Front end

Four HTML pages with one ES module each, plus two shared modules: `api.js` holds the **only** `fetch` of the front end (it checks `res.ok`, never parses a 204, and turns a failed request into an error carrying the server's message), and `ui.js` builds elements and shows the three states. The forms use `novalidate`: the server validates, and its message is displayed. The editor, the choice editor and the story map are separate components that talk through two events (`story:changed`, `scene:changed`).

---

## API

All responses are JSON. Errors always have the same shape: `{ "error": "message", "details": { … } }` (`details` is optional).

| Method | Path | Success | Errors |
|---|---|---|---|
| GET | `/api/stories?q=&published=&page=&perPage=` | 200 `{ data, page, perPage, total, totalPages }` | 400 |
| POST | `/api/stories` `{ title, summary? }` | 201 + `Location` | 400 |
| GET | `/api/stories/:id` | 200, the story with its scenes and their choices | 400, 404 |
| PATCH | `/api/stories/:id` `{ title?, summary?, startSceneId? }` | 200 (back to draft) | 400, 404 |
| DELETE | `/api/stories/:id` | 204 | 400, 404 |
| POST | `/api/stories/:id/publish` | 200 | 404, **409 rule 3** |
| POST | `/api/stories/:id/unpublish` | 200 | 404 |
| GET | `/api/stories/:id/export` | 200, portable JSON | 404 |
| POST | `/api/stories/import` | 201, a new draft | 400 with `details.problems` |
| GET | `/api/stories/:id/scenes` | 200 | 404 |
| POST | `/api/stories/:id/scenes` `{ title, body?, isEnding? }` | 201 | 400, 404, 409 duplicate title |
| GET | `/api/scenes/:id` | 200, with its story and its choices | 400, 404 |
| PATCH | `/api/scenes/:id` `{ title?, body?, isEnding? }` | 200 | 400, 404, 409 |
| DELETE | `/api/scenes/:id` | 204 | 404, **409 other choices lead here** |
| POST | `/api/scenes/:id/choices` `{ label, toSceneId }` | 201 | **400 rule 1**, 404, 409 duplicate label |
| PATCH | `/api/choices/:id` `{ label?, toSceneId? }` | 200 | **400 rule 1**, 404, 409 |
| DELETE | `/api/choices/:id` | 204 | 404 |
| POST | `/api/plays` `{ storyId }` | 201, the state on the start scene | 400, 404, **409 not published** |
| GET | `/api/plays/:id` | 200 `{ id, story, scene, choices, finished, trail, canGoBack }` | 400, 404 |
| POST | `/api/plays/:id/choices` `{ choiceId }` | 200, the new state | 400, 404, **409 rule 2** |
| POST | `/api/plays/:id/back` | 200, the previous state | 404, 409 at the first scene |

---

## Tests

```bash
npm test
```

`npm test` first runs `scripts/reset-test-db.js`, which deletes `prisma/test.db` and rebuilds it from the migrations (`prisma migrate deploy`), so the tests never touch `dev.db` and always start from the same schema. Then `node --test` runs every `tests/**/*.test.js` file, one file at a time (they share the test database).

- **Unit tests** (`tests/unit/`): rule 3 (`graph.test.js`: valid graph, unreachable scenes, dead ends, missing start, loops), rule 2 (`moves.test.js`), the validation helpers.
- **Integration tests over HTTP** (`tests/integration/`): each file starts the real Express app on a random port and calls it with `fetch`, against the real SQLite test database: stories and scenes (status codes, pagination bound, delete policy, SetNull), publishing (rule 3 refused then accepted), choices (rule 1), playthroughs (rule 2: the playthrough does not move), trail and back, export/import round trip.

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

---

## Known issues and limits

- There are no user accounts: anyone who can open the app can edit or delete any story (out of the brief's scope).
- A player who is in the middle of a story keeps playing if the author edits it: the story goes back to draft, but existing playthroughs are not stopped. If the author deletes the scene the player stands on, that playthrough is deleted too (Cascade) and the player page shows "not found".
- Old playthroughs are never cleaned up.
- The story map places scenes in columns by their distance from the start; on large stories with many loops, arrows can cross.
- The search (`q`) ignores case for English letters only (SQLite `LIKE`).
- An exported file contains the story, its scenes and its choices, not its playthroughs.