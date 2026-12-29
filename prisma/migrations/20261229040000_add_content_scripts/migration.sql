-- CreateTable
CREATE TABLE "ContentScript" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "instagramAccountId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "script" TEXT NOT NULL DEFAULT '',
    "caption" TEXT,
    "mediaId" TEXT,
    "permalink" TEXT,
    "plannedDate" TEXT,
    "plannedTime" TEXT,
    "hostedMediaId" TEXT,
    "hostedCoverId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContentScript_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ContentScript_instagramAccountId_mediaId_key" ON "ContentScript"("instagramAccountId", "mediaId");

-- CreateIndex
CREATE INDEX "ContentScript_workspaceId_updatedAt_idx" ON "ContentScript"("workspaceId", "updatedAt");

-- AddForeignKey
ALTER TABLE "ContentScript" ADD CONSTRAINT "ContentScript_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentScript" ADD CONSTRAINT "ContentScript_instagramAccountId_fkey" FOREIGN KEY ("instagramAccountId") REFERENCES "InstagramAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
