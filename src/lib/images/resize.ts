export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const MAX_IMAGE_WIDTH = 800;
export const WEBP_QUALITY = 0.8;

/**
 * Resizes an image in the browser to at most 800 px wide and encodes it as WebP
 * (quality 0.8), rejecting non-images and files still over 2 MB.
 */
export async function resizeImageToWebP(
  file: File,
  maxWidth = MAX_IMAGE_WIDTH,
  quality = WEBP_QUALITY,
): Promise<File> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select an image file (WebP, PNG, or JPEG).");
  }

  const bitmap = await createImageBitmap(file);
  try {
    const targetWidth = Math.min(bitmap.width, maxWidth);
    const targetHeight = Math.max(1, Math.round((bitmap.height * targetWidth) / bitmap.width));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Could not process the image in this browser.");
    }
    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/webp", quality);
    });
    if (!blob) {
      throw new Error("Could not encode the image.");
    }
    if (blob.size > MAX_IMAGE_BYTES) {
      throw new Error("Image is still larger than 2 MB after resizing. Choose a smaller photo.");
    }

    const ext = blob.type === "image/png" ? "png" : "webp";
    return new File([blob], `upload.${ext}`, { type: blob.type });
  } finally {
    bitmap.close();
  }
}
