import { createHash, randomBytes } from "node:crypto";
import { extname } from "node:path";
import { cloudinary } from "../lib/cloudinary.js";

export type UploadedPrivateAsset = {
  publicId: string;
  version?: string;
  resourceType: string;
  deliveryType: string;
  bytes: number;
  sha256: string;
};

export async function uploadPrivateRawAsset(input: {
  buffer: Buffer;
  filename: string;
  mimeType: string;
  folder: string;
  publicId?: string;
}): Promise<UploadedPrivateAsset> {
  if (
    !process.env.CLOUDINARY_CLOUD_NAME ||
    !process.env.CLOUDINARY_API_KEY ||
    !process.env.CLOUDINARY_API_SECRET
  ) {
    throw new Error("Cloud file storage is not configured.");
  }

  // Cloudinary raw assets should include the file extension
  let extension = extname(input.filename).toLowerCase();

  // Fallback for PDFs without extension in the filename
  if (!extension && input.mimeType === "application/pdf") {
    extension = ".pdf";
  }

  let publicId =
    input.publicId ??
    `${input.folder}/${randomBytes(16).toString("hex")}${extension}`;

  // If a custom publicId was provided without an extension,
  // append the original file extension.
  if (input.publicId && extension && !extname(publicId)) {
    publicId += extension;
  }

  const response = await new Promise<{
    public_id: string;
    version?: number;
    bytes: number;
  }>((resolve, reject) => {
    let settled = false;

    const stream = cloudinary.uploader.upload_stream(
      {
        resource_type: "raw",
        type: "private",
        public_id: publicId,
        filename_override: input.filename,
        overwrite: false,
      },
      (error, result) => {
        if (settled) return;

        settled = true;
        clearTimeout(timeout);

        if (error || !result) {
          reject(error ?? new Error("Cloud upload failed."));
          return;
        }

        resolve({
          public_id: result.public_id,
          version: result.version,
          bytes: result.bytes,
        });
      }
    );

    const timeout = setTimeout(() => {
      if (settled) return;

      settled = true;

      stream.destroy(new Error("Cloud upload timed out."));

      reject(new Error("Cloud upload timed out."));
    }, 120_000);

    stream.end(input.buffer);
  });

  if (response.public_id !== publicId) {
    console.error("Cloudinary public ID mismatch:", {
      expected: publicId,
      actual: response.public_id,
      filename: input.filename,
      mimeType: input.mimeType,
    });

    throw new Error(
      `Cloud upload returned an unexpected public ID. Expected "${publicId}", received "${response.public_id}".`
    );
  }

  return {
    publicId: response.public_id,
    version: response.version?.toString(),
    resourceType: "raw",
    deliveryType: "private",
    bytes: response.bytes,
    sha256: createHash("sha256")
      .update(input.buffer)
      .digest("hex"),
  };
}

export function createPrivateDownloadUrl(
  publicId: string,
  format?: string
) {
  const expiresAt = Math.floor(Date.now() / 1000) + 5 * 60;

  return cloudinary.utils.private_download_url(
    publicId,
    format ?? "",
    {
      resource_type: "raw",
      type: "private",
      expires_at: expiresAt,
    }
  );
}

export async function downloadPrivateRawAsset(publicId: string, format?: string): Promise<Buffer> {
  const response = await fetch(createPrivateDownloadUrl(publicId, format));
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error(`Private file download failed (HTTP ${response.status}).`);
  }
  return Buffer.from(await response.arrayBuffer());
}

export async function deletePrivateRawAsset(publicId: string) {
  if (
    !process.env.CLOUDINARY_CLOUD_NAME ||
    !process.env.CLOUDINARY_API_KEY ||
    !process.env.CLOUDINARY_API_SECRET
  ) {
    throw new Error("Cloud file storage is not configured.");
  }

  const response = await cloudinary.uploader.destroy(publicId, {
    resource_type: "raw",
    type: "private",
    invalidate: true,
  });

  if (
    response.result !== "ok" &&
    response.result !== "not found"
  ) {
    throw new Error("Cloud asset deletion was not confirmed.");
  }
}