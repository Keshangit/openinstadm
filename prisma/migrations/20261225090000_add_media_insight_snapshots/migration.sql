-- CreateTable
CREATE TABLE "MediaInsightSnapshot" (
    "id" TEXT NOT NULL,
    "instagramAccountId" TEXT NOT NULL,
    "mediaId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "views" INTEGER,
    "reach" INTEGER,
    "skipRate" DOUBLE PRECISION,
    "avgWatchTimeMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MediaInsightSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MediaInsightSnapshot_instagramAccountId_mediaId_date_key" ON "MediaInsightSnapshot"("instagramAccountId", "mediaId", "date");

-- CreateIndex
CREATE INDEX "MediaInsightSnapshot_instagramAccountId_mediaId_date_idx" ON "MediaInsightSnapshot"("instagramAccountId", "mediaId", "date");

-- AddForeignKey
ALTER TABLE "MediaInsightSnapshot" ADD CONSTRAINT "MediaInsightSnapshot_instagramAccountId_fkey" FOREIGN KEY ("instagramAccountId") REFERENCES "InstagramAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
