-- CreateTable
CREATE TABLE "Choice" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "label" TEXT NOT NULL,
    "fromSceneId" INTEGER NOT NULL,
    "toSceneId" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Choice_fromSceneId_fkey" FOREIGN KEY ("fromSceneId") REFERENCES "Scene" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Choice_toSceneId_fkey" FOREIGN KEY ("toSceneId") REFERENCES "Scene" ("id") ON DELETE NO ACTION ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Playthrough" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "storyId" INTEGER NOT NULL,
    "currentSceneId" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Playthrough_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Playthrough_currentSceneId_fkey" FOREIGN KEY ("currentSceneId") REFERENCES "Scene" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PlayStep" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "playthroughId" INTEGER NOT NULL,
    "sceneId" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PlayStep_playthroughId_fkey" FOREIGN KEY ("playthroughId") REFERENCES "Playthrough" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PlayStep_sceneId_fkey" FOREIGN KEY ("sceneId") REFERENCES "Scene" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Choice_toSceneId_idx" ON "Choice"("toSceneId");

-- CreateIndex
CREATE UNIQUE INDEX "Choice_fromSceneId_label_key" ON "Choice"("fromSceneId", "label");

-- CreateIndex
CREATE INDEX "PlayStep_playthroughId_idx" ON "PlayStep"("playthroughId");
