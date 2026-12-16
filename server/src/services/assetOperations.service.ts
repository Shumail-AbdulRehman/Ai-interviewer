import { randomBytes } from "node:crypto";
import { extname } from "node:path";
import { AssetOperationKind, AssetOperationStatus, type AssetOwnerType } from "../generated/prisma/enums.js";
import { prisma } from "../lib/prisma.js";
import { deletePrivateRawAsset, uploadPrivateRawAsset, type UploadedPrivateAsset } from "./cloudinary.service.js";

const stageLifetimeMs = 20 * 60_000;
const claimLifetimeMs = 2 * 60_000;

export function assetRetryDelayMs(retryCount: number) {
  return Math.min(2 * 60_000, 10_000 * 2 ** Math.min(8, Math.max(0, retryCount - 1)));
}

export function deletionOperation(input: { publicId: string; ownerType: AssetOwnerType; ownerId: string }) {
  const now = new Date();
  return { kind: AssetOperationKind.DELETE, cloudinaryPublicId: input.publicId, ownerType: input.ownerType, ownerId: input.ownerId, expiresAt: now, retryAt: now };
}

export async function uploadStagedPrivateAsset(input: { buffer: Buffer; filename: string; mimeType: string; folder: string; ownerType: AssetOwnerType; ownerId: string }): Promise<{ asset: UploadedPrivateAsset; operationId: string }> {
  const extension = extname(input.filename).toLowerCase() || (input.mimeType === "application/pdf" ? ".pdf" : "");
  const publicId = `${input.folder}/${randomBytes(16).toString("hex")}${extension}`;
  const expiresAt = new Date(Date.now() + stageLifetimeMs);
  const operation = await prisma.assetOperation.create({ data: {
    kind: AssetOperationKind.STAGED_UPLOAD,
    cloudinaryPublicId: publicId,
    ownerType: input.ownerType,
    ownerId: input.ownerId,
    expiresAt,
    retryAt: expiresAt,
  } });
  const asset = await uploadPrivateRawAsset({ buffer: input.buffer, filename: input.filename, mimeType: input.mimeType, folder: input.folder, publicId });
  return { asset, operationId: operation.id };
}

export async function abandonStagedUpload(operationId: string) {
  const now = new Date();
  await prisma.assetOperation.updateMany({ where: { id: operationId, kind: AssetOperationKind.STAGED_UPLOAD, status: AssetOperationStatus.PENDING }, data: { expiresAt: now, retryAt: now } });
}

export async function processAssetOperation(id: string): Promise<"done" | "skipped" | "retry"> {
  const now = new Date();
  const operation = await prisma.assetOperation.findUnique({ where: { id } });
  if (!operation || operation.status !== AssetOperationStatus.PENDING || operation.retryAt > now) return "skipped";
  const claim = await prisma.assetOperation.updateMany({
    where: { id, status: AssetOperationStatus.PENDING, retryAt: { lte: now }, retryCount: operation.retryCount },
    data: { retryAt: new Date(now.getTime() + claimLifetimeMs), retryCount: { increment: 1 } },
  });
  if (!claim.count) return "skipped";
  try {
    if (operation.kind === AssetOperationKind.STAGED_UPLOAD) {
      // A committed upload can never be removed, including after a rare status repair.
      const owned = await prisma.storedAsset.findUnique({ where: { cloudinaryPublicId: operation.cloudinaryPublicId }, select: { id: true } });
      if (owned) {
        await prisma.assetOperation.updateMany({ where: { id, status: AssetOperationStatus.PENDING }, data: { status: AssetOperationStatus.COMMITTED } });
        return "done";
      }
    }
    await deletePrivateRawAsset(operation.cloudinaryPublicId);
    await prisma.assetOperation.updateMany({ where: { id, status: AssetOperationStatus.PENDING }, data: { status: AssetOperationStatus.DONE } });
    return "done";
  } catch {
    await prisma.assetOperation.updateMany({ where: { id, status: AssetOperationStatus.PENDING }, data: { retryAt: new Date(Date.now() + assetRetryDelayMs(operation.retryCount + 1)) } });
    return "retry";
  }
}

export async function reconcileAssetDeletions(limit = 20) {
  const operations = await prisma.assetOperation.findMany({
    where: { status: AssetOperationStatus.PENDING, retryAt: { lte: new Date() } },
    orderBy: { retryAt: "asc" },
    take: Math.max(1, Math.min(limit, 100)),
    select: { id: true },
  });
  let done = 0; let retried = 0;
  for (const operation of operations) {
    const result = await processAssetOperation(operation.id);
    if (result === "done") done += 1;
    if (result === "retry") retried += 1;
  }
  return { scanned: operations.length, done, retried };
}
