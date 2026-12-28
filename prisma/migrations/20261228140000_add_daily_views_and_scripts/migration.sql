-- AlterTable
ALTER TABLE "ReelTranscript" ADD COLUMN "script" TEXT;

-- CreateTable
CREATE TABLE "AccountViewSnapshot" (
    "id" TEXT NOT NULL,
    "instagramAccountId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "views" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccountViewSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AccountViewSnapshot_instagramAccountId_date_key" ON "AccountViewSnapshot"("instagramAccountId", "date");

-- CreateIndex
CREATE INDEX "AccountViewSnapshot_instagramAccountId_date_idx" ON "AccountViewSnapshot"("instagramAccountId", "date");

-- AddForeignKey
ALTER TABLE "AccountViewSnapshot" ADD CONSTRAINT "AccountViewSnapshot_instagramAccountId_fkey" FOREIGN KEY ("instagramAccountId") REFERENCES "InstagramAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
