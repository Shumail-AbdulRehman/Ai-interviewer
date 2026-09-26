-- CreateEnum
CREATE TYPE "AccountRole" AS ENUM ('TEACHER', 'STUDENT');

-- AddColumn
ALTER TABLE "User" ADD COLUMN "accountRole" "AccountRole" NOT NULL DEFAULT 'STUDENT';
