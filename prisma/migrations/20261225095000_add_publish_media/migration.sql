-- CreateTable
CREATE TABLE "PublishMedia" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PublishMedia_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PublishMedia_workspaceId_expiresAt_idx" ON "PublishMedia"("workspaceId", "expiresAt");

-- CreateIndex
CREATE INDEX "PublishMedia_expiresAt_idx" ON "PublishMedia"("expiresAt");

-- AddForeignKey
ALTER TABLE "PublishMedia" ADD CONSTRAINT "PublishMedia_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
