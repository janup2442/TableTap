// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(),
}));

import { MAX_IMAGE_BYTES, validateImageFile } from "./upload";

describe("validateImageFile", () => {
  it("accepts valid WebP, JPEG, and PNG files within 2 MB", () => {
    const webp = new File([new Uint8Array([1, 2, 3])], "a.webp", { type: "image/webp" });
    const jpg = new File([new Uint8Array([1, 2, 3])], "b.jpg", { type: "image/jpeg" });
    const png = new File([new Uint8Array([1, 2, 3])], "c.png", { type: "image/png" });

    expect(validateImageFile(webp)).toBeNull();
    expect(validateImageFile(jpg)).toBeNull();
    expect(validateImageFile(png)).toBeNull();
  });

  it("rejects empty files, non-images, and files over 2 MB", () => {
    const empty = new File([], "empty.webp", { type: "image/webp" });
    const pdf = new File([new Uint8Array([1, 2, 3])], "doc.pdf", { type: "application/pdf" });
    const huge = new File([new Uint8Array(MAX_IMAGE_BYTES + 1)], "big.webp", {
      type: "image/webp",
    });

    expect(validateImageFile(empty)).toBe("Uploaded image is empty.");
    expect(validateImageFile(pdf)).toBe("Image must be WebP, JPEG, or PNG.");
    expect(validateImageFile(huge)).toBe("Image must be 2 MB or smaller.");
  });
});
