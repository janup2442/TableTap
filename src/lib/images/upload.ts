import "server-only";
import crypto from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export const MENU_IMAGES_BUCKET = "menu-images";
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = new Set(["image/webp", "image/jpeg", "image/png"]);

const EXT_BY_MIME: Record<string, string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
};

/** Validates an uploaded image before sending it to Supabase Storage. */
export function validateImageFile(file: File): string | null {
  if (file.size <= 0) {
    return "Uploaded image is empty.";
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return "Image must be 2 MB or smaller.";
  }
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return "Image must be WebP, JPEG, or PNG.";
  }
  return null;
}

/**
 * Uploads an image to the `menu-images` bucket using the service role and deletes
 * `oldPath` (best effort) so replaced logos/photos don't orphan storage.
 */
export async function uploadMenuImage(
  file: File,
  prefix: string,
  oldPath?: string | null,
): Promise<string> {
  const err = validateImageFile(file);
  if (err) {
    throw new Error(err);
  }

  const ext = EXT_BY_MIME[file.type] ?? "webp";
  const path = `${prefix}-${crypto.randomUUID()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const admin = createAdminClient();
  const { error } = await admin.storage.from(MENU_IMAGES_BUCKET).upload(path, buffer, {
    contentType: file.type,
    upsert: false,
  });

  if (error) {
    throw new Error("Could not upload image. Please try again.");
  }

  if (oldPath) {
    await removeMenuImage(oldPath);
  }

  return path;
}

/** Best-effort removal of an image from the `menu-images` bucket. */
export async function removeMenuImage(path: string): Promise<void> {
  if (!path) return;
  await createAdminClient().storage.from(MENU_IMAGES_BUCKET).remove([path]);
}
