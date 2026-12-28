-- CreateTable
CREATE TABLE "ReelTranscript" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "instagramAccountId" TEXT NOT NULL,
    "mediaId" TEXT NOT NULL,
    "permalink" TEXT,
    "shortcode" TEXT,
    "transcript" TEXT,
    "language" TEXT,
    "srt" TEXT,
    "wordCount" INTEGER,
    "hasTranscript" BOOLEAN NOT NULL DEFAULT false,
    "truncated" BOOLEAN NOT NULL DEFAULT false,
    "segments" JSONB,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "actorRunId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReelTranscript_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ReelTranscript_instagramAccountId_mediaId_key" ON "ReelTranscript"("instagramAccountId", "mediaId");

-- CreateIndex
CREATE INDEX "ReelTranscript_workspaceId_updatedAt_idx" ON "ReelTranscript"("workspaceId", "updatedAt");

-- AddForeignKey
ALTER TABLE "ReelTranscript" ADD CONSTRAINT "ReelTranscript_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReelTranscript" ADD CONSTRAINT "ReelTranscript_instagramAccountId_fkey" FOREIGN KEY ("instagramAccountId") REFERENCES "InstagramAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
