ALTER TABLE "User" ADD COLUMN "roleConfirmedAt" TIMESTAMP(3);
UPDATE "User" SET "roleConfirmedAt" = "createdAt" WHERE "roleConfirmedAt" IS NULL;
