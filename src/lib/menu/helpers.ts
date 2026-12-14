/**
 * Computes sequential `sort_order` updates after moving `targetId` one step
 * up or down inside `orderedIds`. Returns null if already at the edge or not found.
 */
export function computeReorderUpdates(
  orderedIds: readonly string[],
  targetId: string,
  direction: "up" | "down",
): { id: string; sortOrder: number }[] | null {
  const index = orderedIds.indexOf(targetId);
  if (index === -1) return null;

  const swapWith = direction === "up" ? index - 1 : index + 1;
  if (swapWith < 0 || swapWith >= orderedIds.length) return null;

  const next = [...orderedIds];
  [next[index], next[swapWith]] = [next[swapWith], next[index]];
  return next.map((id, sortOrder) => ({ id, sortOrder }));
}

/**
 * Refuses deleting a category that still contains items (Requirement 3.3).
 */
export function canDeleteCategory(
  categoryName: string,
  itemCount: number,
): { allowed: true } | { allowed: false; error: string } {
  if (itemCount > 0) {
    return {
      allowed: false,
      error: `Remove or move all ${itemCount} item${itemCount === 1 ? "" : "s"} in "${categoryName}" before deleting it.`,
    };
  }
  return { allowed: true };
}
