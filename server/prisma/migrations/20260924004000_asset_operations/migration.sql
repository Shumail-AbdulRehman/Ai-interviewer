CREATE TYPE "AssetOperationKind" AS ENUM ('STAGED_UPLOAD', 'DELETE');
CREATE TYPE "AssetOperationStatus" AS ENUM ('PENDING', 'COMMITTED', 'DONE');

ALTER TABLE "StoredAsset"
  ADD COLUMN "extractionStatus" TEXT NOT NULL DEFAULT 'READY',
  ADD COLUMN "extractionReason" TEXT;

CREATE TABLE "AssetOperation" (
  "id" TEXT NOT NULL,
  "kind" "AssetOperationKind" NOT NULL,
  "status" "AssetOperationStatus" NOT NULL DEFAULT 'PENDING',
  "cloudinaryPublicId" TEXT NOT NULL,
  "ownerType" "AssetOwnerType" NOT NULL,
  "ownerId" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "retryAt" TIMESTAMP(3) NOT NULL,
  "retryCount" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AssetOperation_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AssetOperation_status_retryAt_idx" ON "AssetOperation"("status", "retryAt");
CREATE INDEX "AssetOperation_cloudinaryPublicId_idx" ON "AssetOperation"("cloudinaryPublicId");
