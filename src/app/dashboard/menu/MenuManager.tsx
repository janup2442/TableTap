"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, Card, Input, Sheet, Toast, VegMark, cn, type ToastTone } from "@/components/ui";
import { resizeImageToWebP } from "@/lib/images/resize";
import { formatPaise } from "@/lib/money";
import {
  createCategoryAction,
  deleteCategoryAction,
  deleteMenuItemAction,
  reorderCategoryAction,
  reorderMenuItemAction,
  saveMenuItemAction,
  updateCategoryAction,
} from "./actions";

export type CategoryRow = {
  id: string;
  name: string;
  sort_order: number;
};

export type MenuItemRow = {
  id: string;
  category_id: string;
  name: string;
  description: string;
  price_paise: number;
  image_path: string | null;
  is_veg: boolean;
  available: boolean;
  sort_order: number;
};

function paiseToRupeeInput(paise: number): string {
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
}

export function MenuManager({
  isOwner,
  categories,
  items,
}: {
  isOwner: boolean;
  categories: CategoryRow[];
  items: MenuItemRow[];
}) {
  const router = useRouter();
  const [toast, setToast] = useState<{ message: string; tone: ToastTone } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Category sheet state
  const [categorySheet, setCategorySheet] = useState<{
    open: boolean;
    id: string | null;
    name: string;
    error: string | null;
    saving: boolean;
  }>({ open: false, id: null, name: "", error: null, saving: false });

  // Item sheet state
  const [itemSheet, setItemSheet] = useState<{
    open: boolean;
    id: string | null;
    categoryId: string;
    name: string;
    description: string;
    priceRupees: string;
    isVeg: boolean;
    available: boolean;
    existingImagePath: string | null;
    removePhoto: boolean;
    error: string | null;
    fieldErrors: Record<string, string>;
    saving: boolean;
  }>({
    open: false,
    id: null,
    categoryId: categories[0]?.id ?? "",
    name: "",
    description: "",
    priceRupees: "",
    isVeg: true,
    available: true,
    existingImagePath: null,
    removePhoto: false,
    error: null,
    fieldErrors: {},
    saving: false,
  });

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [resizing, setResizing] = useState(false);

  function notify(message: string, tone: ToastTone = "neutral") {
    setToast({ message, tone });
  }

  function openNewCategory() {
    setCategorySheet({ open: true, id: null, name: "", error: null, saving: false });
  }

  function openRenameCategory(cat: CategoryRow) {
    setCategorySheet({ open: true, id: cat.id, name: cat.name, error: null, saving: false });
  }

  async function submitCategory(event: FormEvent) {
    event.preventDefault();
    setCategorySheet((prev) => ({ ...prev, error: null, saving: true }));
    const res = categorySheet.id
      ? await updateCategoryAction(categorySheet.id, categorySheet.name)
      : await createCategoryAction(categorySheet.name);

    if (!res.ok) {
      setCategorySheet((prev) => ({ ...prev, error: res.error, saving: false }));
      return;
    }

    setCategorySheet({ open: false, id: null, name: "", error: null, saving: false });
    notify(res.message ?? "Category saved.", "success");
    router.refresh();
  }

  async function handleDeleteCategory(cat: CategoryRow) {
    setBusyId(cat.id);
    const res = await deleteCategoryAction(cat.id);
    setBusyId(null);
    setConfirmDeleteId(null);
    if (!res.ok) {
      notify(res.error, "danger");
      return;
    }
    notify(res.message ?? "Category deleted.", "success");
    router.refresh();
  }

  async function handleReorderCategory(id: string, direction: "up" | "down") {
    setBusyId(id);
    const res = await reorderCategoryAction(id, direction);
    setBusyId(null);
    if (!res.ok) {
      notify(res.error, "danger");
      return;
    }
    router.refresh();
  }

  function resetPhotoState(existingPath: string | null) {
    setPhotoFile(null);
    setPhotoError(null);
    setResizing(false);
    setPhotoPreview((prev) => {
      if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
      return existingPath ? `/media/${existingPath}` : null;
    });
  }

  function openNewItem(categoryId?: string) {
    const targetCatId = categoryId ?? categories[0]?.id ?? "";
    resetPhotoState(null);
    setItemSheet({
      open: true,
      id: null,
      categoryId: targetCatId,
      name: "",
      description: "",
      priceRupees: "",
      isVeg: true,
      available: true,
      existingImagePath: null,
      removePhoto: false,
      error: null,
      fieldErrors: {},
      saving: false,
    });
  }

  function openEditItem(item: MenuItemRow) {
    resetPhotoState(item.image_path);
    setItemSheet({
      open: true,
      id: item.id,
      categoryId: item.category_id,
      name: item.name,
      description: item.description,
      priceRupees: paiseToRupeeInput(item.price_paise),
      isVeg: item.is_veg,
      available: item.available,
      existingImagePath: item.image_path,
      removePhoto: false,
      error: null,
      fieldErrors: {},
      saving: false,
    });
  }

  async function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    setPhotoError(null);
    const picked = event.target.files?.[0];
    if (!picked) {
      setPhotoFile(null);
      return;
    }

    setResizing(true);
    try {
      const resized = await resizeImageToWebP(picked);
      setPhotoFile(resized);
      setItemSheet((prev) => ({ ...prev, removePhoto: false }));
      setPhotoPreview((prev) => {
        if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
        return URL.createObjectURL(resized);
      });
    } catch (err) {
      setPhotoFile(null);
      setPhotoError(err instanceof Error ? err.message : "Could not process photo.");
    } finally {
      setResizing(false);
    }
  }

  async function submitItem(event: FormEvent) {
    event.preventDefault();
    setItemSheet((prev) => ({ ...prev, error: null, fieldErrors: {}, saving: true }));

    const formData = new FormData();
    if (itemSheet.id) formData.set("id", itemSheet.id);
    formData.set("categoryId", itemSheet.categoryId);
    formData.set("name", itemSheet.name);
    formData.set("description", itemSheet.description);
    formData.set("priceRupees", itemSheet.priceRupees);
    formData.set("isVeg", String(itemSheet.isVeg));
    formData.set("available", String(itemSheet.available));
    if (itemSheet.removePhoto) formData.set("removePhoto", "on");
    if (photoFile) formData.set("photo", photoFile);

    const res = await saveMenuItemAction(formData);
    if (!res.ok) {
      setItemSheet((prev) => ({
        ...prev,
        error: res.error,
        fieldErrors: res.fieldErrors ?? {},
        saving: false,
      }));
      return;
    }

    setItemSheet((prev) => ({ ...prev, open: false, saving: false }));
    notify(res.message ?? "Item saved.", "success");
    router.refresh();
  }

  async function handleReorderItem(id: string, direction: "up" | "down") {
    setBusyId(id);
    const res = await reorderMenuItemAction(id, direction);
    setBusyId(null);
    if (!res.ok) {
      notify(res.error, "danger");
      return;
    }
    router.refresh();
  }

  async function handleDeleteItem(item: MenuItemRow) {
    setBusyId(item.id);
    const res = await deleteMenuItemAction(item.id);
    setBusyId(null);
    setConfirmDeleteId(null);
    if (!res.ok) {
      notify(res.error, "danger");
      return;
    }
    notify(res.message ?? "Item deleted.", "success");
    router.refresh();
  }

  async function handleToggleAvailability(item: MenuItemRow) {
    const next = !item.available;
    setBusyId(item.id);
    try {
      const res = await fetch(`/api/staff/menu-items/${item.id}/availability`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ available: next }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        available?: boolean;
        error?: string;
      };
      if (!res.ok) {
        notify(body.error ?? "Could not update availability.", "danger");
        return;
      }
      notify(
        `${item.name} marked ${next ? "available" : "unavailable"}.`,
        "success",
      );
      router.refresh();
    } catch {
      notify("Network error while updating availability.", "danger");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink">Menu</h1>
          <p className="text-sm text-muted">
            {isOwner
              ? "Manage categories, items, photos, and live availability."
              : "Toggle items between available and out of stock."}
          </p>
        </div>

        {isOwner ? (
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={openNewCategory}>
              + Add category
            </Button>
            {categories.length > 0 ? (
              <Button type="button" variant="primary" onClick={() => openNewItem()}>
                + Add item
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {categories.length === 0 ? (
        <Card accent className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-ink">No menu categories yet</h2>
          <p className="text-sm text-muted">
            {isOwner
              ? "Create your first category (for example Hot Drinks, Snacks, or Desserts) to start adding items."
              : "Ask the café owner to add menu categories and items."}
          </p>
          {isOwner ? (
            <div>
              <Button type="button" onClick={openNewCategory}>
                Create first category
              </Button>
            </div>
          ) : null}
        </Card>
      ) : (
        <div className="flex flex-col gap-5">
          {categories.map((cat, catIndex) => {
            const catItems = items.filter((item) => item.category_id === cat.id);
            const catBusy = busyId === cat.id;

            return (
              <Card key={cat.id} className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-ink">{cat.name}</h2>
                    <Badge tone="neutral">
                      {catItems.length} {catItems.length === 1 ? "item" : "items"}
                    </Badge>
                  </div>

                  {isOwner ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        variant="soft"
                        onClick={() => openNewItem(cat.id)}
                      >
                        + Item
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={catIndex === 0 || catBusy}
                        onClick={() => handleReorderCategory(cat.id, "up")}
                        aria-label={`Move ${cat.name} up`}
                      >
                        Up
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={catIndex === categories.length - 1 || catBusy}
                        onClick={() => handleReorderCategory(cat.id, "down")}
                        aria-label={`Move ${cat.name} down`}
                      >
                        Down
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={catBusy}
                        onClick={() => openRenameCategory(cat)}
                      >
                        Rename
                      </Button>
                      {confirmDeleteId === cat.id ? (
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="danger"
                            disabled={catBusy}
                            onClick={() => handleDeleteCategory(cat)}
                          >
                            Confirm delete
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          disabled={catBusy}
                          onClick={() => setConfirmDeleteId(cat.id)}
                          className="text-danger hover:bg-danger-soft"
                        >
                          Delete
                        </Button>
                      )}
                    </div>
                  ) : null}
                </div>

                {catItems.length === 0 ? (
                  <p className="text-sm text-muted">
                    No items in this category yet.
                  </p>
                ) : (
                  <ul className="flex flex-col divide-y divide-line">
                    {catItems.map((item, itemIndex) => {
                      const itemBusy = busyId === item.id;
                      return (
                        <li
                          key={item.id}
                          className={cn(
                            "flex flex-col gap-3 py-3 first:pt-0 last:pb-0",
                            !item.available && "opacity-75",
                          )}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <VegMark veg={item.is_veg} />
                                <span className="font-semibold text-ink">{item.name}</span>
                                <Badge tone={item.available ? "success" : "neutral"}>
                                  {item.available ? "Available" : "Unavailable"}
                                </Badge>
                              </div>
                              <p className="mt-1 text-sm font-semibold text-primary">
                                {formatPaise(item.price_paise)}
                              </p>
                              {item.description ? (
                                <p className="mt-1 text-sm text-muted">{item.description}</p>
                              ) : null}
                            </div>

                            {item.image_path ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={`/media/${item.image_path}`}
                                alt={item.name}
                                width={72}
                                height={72}
                                className="size-18 shrink-0 rounded-lg border border-line object-cover"
                              />
                            ) : null}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              type="button"
                              variant={item.available ? "outline" : "soft"}
                              disabled={itemBusy}
                              onClick={() => handleToggleAvailability(item)}
                            >
                              {itemBusy
                                ? "Updating..."
                                : item.available
                                  ? "Mark unavailable"
                                  : "Mark available"}
                            </Button>

                            {isOwner ? (
                              <>
                                <Button
                                  type="button"
                                  variant="outline"
                                  disabled={itemIndex === 0 || itemBusy}
                                  onClick={() => handleReorderItem(item.id, "up")}
                                  aria-label={`Move ${item.name} up`}
                                >
                                  Up
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  disabled={itemIndex === catItems.length - 1 || itemBusy}
                                  onClick={() => handleReorderItem(item.id, "down")}
                                  aria-label={`Move ${item.name} down`}
                                >
                                  Down
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  disabled={itemBusy}
                                  onClick={() => openEditItem(item)}
                                >
                                  Edit
                                </Button>
                                {confirmDeleteId === item.id ? (
                                  <div className="flex items-center gap-1.5">
                                    <Button
                                      type="button"
                                      variant="danger"
                                      disabled={itemBusy}
                                      onClick={() => handleDeleteItem(item)}
                                    >
                                      Confirm delete
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      onClick={() => setConfirmDeleteId(null)}
                                    >
                                      Cancel
                                    </Button>
                                  </div>
                                ) : (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    disabled={itemBusy}
                                    onClick={() => setConfirmDeleteId(item.id)}
                                    className="text-danger hover:bg-danger-soft"
                                  >
                                    Delete
                                  </Button>
                                )}
                              </>
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Category add / rename sheet */}
      <Sheet
        open={categorySheet.open}
        onClose={() => setCategorySheet((prev) => ({ ...prev, open: false }))}
        title={categorySheet.id ? "Rename category" : "New category"}
      >
        <form onSubmit={submitCategory} className="flex flex-col gap-4" noValidate>
          {categorySheet.error ? (
            <div
              role="alert"
              className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-sm font-medium text-danger"
            >
              {categorySheet.error}
            </div>
          ) : null}

          <Input
            label="Category name"
            placeholder="Hot Drinks"
            maxLength={60}
            value={categorySheet.name}
            onChange={(e) =>
              setCategorySheet((prev) => ({ ...prev, name: e.target.value }))
            }
            required
          />

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCategorySheet((prev) => ({ ...prev, open: false }))}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={categorySheet.saving}>
              {categorySheet.saving ? "Saving..." : "Save category"}
            </Button>
          </div>
        </form>
      </Sheet>

      {/* Menu item add / edit sheet */}
      <Sheet
        open={itemSheet.open}
        onClose={() => setItemSheet((prev) => ({ ...prev, open: false }))}
        title={itemSheet.id ? "Edit menu item" : "New menu item"}
      >
        <form onSubmit={submitItem} className="flex flex-col gap-4" noValidate>
          {itemSheet.error ? (
            <div
              role="alert"
              className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-sm font-medium text-danger"
            >
              {itemSheet.error}
            </div>
          ) : null}

          <div className="flex flex-col gap-1">
            <label htmlFor="item-category" className="text-sm font-medium text-ink">
              Category
            </label>
            <select
              id="item-category"
              value={itemSheet.categoryId}
              onChange={(e) =>
                setItemSheet((prev) => ({ ...prev, categoryId: e.target.value }))
              }
              className="min-h-11 rounded-lg border border-line bg-page px-3 text-base text-ink focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary-soft"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {itemSheet.fieldErrors.categoryId ? (
              <p className="text-xs font-medium text-danger">
                {itemSheet.fieldErrors.categoryId}
              </p>
            ) : null}
          </div>

          <Input
            label="Item name"
            placeholder="Masala Chai"
            maxLength={80}
            value={itemSheet.name}
            onChange={(e) =>
              setItemSheet((prev) => ({ ...prev, name: e.target.value }))
            }
            required
            error={itemSheet.fieldErrors.name}
          />

          <Input
            label="Price (₹)"
            placeholder="45.00"
            inputMode="decimal"
            value={itemSheet.priceRupees}
            onChange={(e) =>
              setItemSheet((prev) => ({ ...prev, priceRupees: e.target.value }))
            }
            required
            error={itemSheet.fieldErrors.priceRupees}
          />

          <div className="flex flex-col gap-1">
            <label htmlFor="item-description" className="text-sm font-medium text-ink">
              Description (optional)
            </label>
            <textarea
              id="item-description"
              rows={2}
              maxLength={300}
              placeholder="Freshly brewed Assam tea with cardamom and ginger"
              value={itemSheet.description}
              onChange={(e) =>
                setItemSheet((prev) => ({ ...prev, description: e.target.value }))
              }
              className="rounded-lg border border-line bg-page px-3 py-2 text-base text-ink placeholder:text-muted focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary-soft"
            />
            {itemSheet.fieldErrors.description ? (
              <p className="text-xs font-medium text-danger">
                {itemSheet.fieldErrors.description}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-ink">Dietary type</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setItemSheet((prev) => ({ ...prev, isVeg: true }))}
                className={cn(
                  "flex min-h-11 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-semibold",
                  itemSheet.isVeg
                    ? "border-primary bg-primary-soft text-primary"
                    : "border-line bg-surface text-ink",
                )}
              >
                <VegMark veg />
                Veg
              </button>
              <button
                type="button"
                onClick={() => setItemSheet((prev) => ({ ...prev, isVeg: false }))}
                className={cn(
                  "flex min-h-11 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-semibold",
                  !itemSheet.isVeg
                    ? "border-primary bg-primary-soft text-primary"
                    : "border-line bg-surface text-ink",
                )}
              >
                <VegMark veg={false} />
                Non-veg
              </button>
            </div>
          </div>

          <label className="inline-flex min-h-11 items-center gap-2.5 text-sm font-medium text-ink">
            <input
              type="checkbox"
              checked={itemSheet.available}
              onChange={(e) =>
                setItemSheet((prev) => ({ ...prev, available: e.target.checked }))
              }
              className="size-4 accent-primary"
            />
            Available to order now
          </label>

          <div className="flex flex-col gap-2">
            <label htmlFor="item-photo" className="text-sm font-medium text-ink">
              Photo (optional)
            </label>
            {photoPreview && !itemSheet.removePhoto ? (
              <div className="flex items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoPreview}
                  alt="Menu item preview"
                  width={72}
                  height={72}
                  className="size-18 rounded-lg border border-line object-cover"
                />
                {itemSheet.existingImagePath ? (
                  <label className="inline-flex min-h-11 items-center gap-2 text-sm text-ink">
                    <input
                      type="checkbox"
                      checked={itemSheet.removePhoto}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setItemSheet((prev) => ({ ...prev, removePhoto: checked }));
                        if (checked) setPhotoFile(null);
                      }}
                      className="size-4 accent-primary"
                    />
                    Remove photo
                  </label>
                ) : null}
              </div>
            ) : null}
            <input
              id="item-photo"
              type="file"
              accept="image/webp,image/png,image/jpeg"
              onChange={handlePhotoChange}
              className="min-h-11 w-full rounded-lg border border-line bg-page px-3 py-2 text-sm text-ink file:mr-3 file:rounded-md file:border-0 file:bg-primary-soft file:px-3 file:py-1 file:text-xs file:font-semibold file:text-primary"
            />
            <p className="text-xs text-muted">
              Resized automatically to WebP (max 800 px wide, 2 MB).
            </p>
            {photoError || itemSheet.fieldErrors.photo ? (
              <p className="text-xs font-medium text-danger">
                {photoError ?? itemSheet.fieldErrors.photo}
              </p>
            ) : null}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setItemSheet((prev) => ({ ...prev, open: false }))}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={itemSheet.saving || resizing}>
              {resizing
                ? "Processing photo..."
                : itemSheet.saving
                  ? "Saving..."
                  : "Save item"}
            </Button>
          </div>
        </form>
      </Sheet>

      <Toast
        message={toast?.message ?? null}
        tone={toast?.tone ?? "neutral"}
        onDismiss={() => setToast(null)}
      />
    </div>
  );
}
