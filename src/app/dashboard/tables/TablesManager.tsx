"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, Card, Input, Sheet, Toast, cn, type ToastTone } from "@/components/ui";
import { buildPrintableQrSheetHtml } from "@/lib/tables/qr";
import {
  createTableAction,
  deleteOrDeactivateTableAction,
  renameTableAction,
  setTableActiveAction,
} from "./actions";

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export type TableItem = {
  id: string;
  number: number;
  label: string | null;
  active: boolean;
  qrUrl: string;
  qrSvg: string;
};

export function TablesManager({
  cafeName,
  siteUrlConfigured,
  tables,
}: {
  cafeName: string;
  siteUrlConfigured: boolean;
  tables: TableItem[];
}) {
  const router = useRouter();
  const [toast, setToast] = useState<{ message: string; tone: ToastTone } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [newNumber, setNewNumber] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [addFieldErrors, setAddFieldErrors] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState(false);

  const [renameTarget, setRenameTarget] = useState<{
    id: string;
    number: number;
    label: string;
    error: string | null;
    saving: boolean;
  } | null>(null);

  const activeTables = tables.filter((t) => t.active);

  function notify(message: string, tone: ToastTone = "neutral") {
    setToast({ message, tone });
  }

  function openAddSheet() {
    const nextNumber =
      tables.length > 0 ? Math.max(...tables.map((t) => t.number)) + 1 : 1;
    setNewNumber(String(nextNumber));
    setNewLabel("");
    setAddError(null);
    setAddFieldErrors({});
    setAddOpen(true);
  }

  async function handleCreateTable(event: FormEvent) {
    event.preventDefault();
    setAddError(null);
    setAddFieldErrors({});
    setAdding(true);

    const res = await createTableAction({ number: newNumber, label: newLabel });
    if (!res.ok) {
      setAddError(res.error);
      setAddFieldErrors(res.fieldErrors ?? {});
      setAdding(false);
      return;
    }

    setAddOpen(false);
    setAdding(false);
    notify(res.message ?? "Table created.", "success");
    router.refresh();
  }

  async function handleRenameSubmit(event: FormEvent) {
    event.preventDefault();
    if (!renameTarget) return;
    setRenameTarget((prev) => (prev ? { ...prev, error: null, saving: true } : null));

    const res = await renameTableAction(renameTarget.id, renameTarget.label);
    if (!res.ok) {
      setRenameTarget((prev) =>
        prev ? { ...prev, error: res.error, saving: false } : null,
      );
      return;
    }

    setRenameTarget(null);
    notify(res.message ?? "Table updated.", "success");
    router.refresh();
  }

  async function handleToggleActive(table: TableItem) {
    setBusyId(table.id);
    const res = await setTableActiveAction(table.id, !table.active);
    setBusyId(null);
    if (!res.ok) {
      notify(res.error, "danger");
      return;
    }
    notify(res.message ?? "Table updated.", "success");
    router.refresh();
  }

  async function handleDelete(table: TableItem) {
    setBusyId(table.id);
    const res = await deleteOrDeactivateTableAction(table.id);
    setBusyId(null);
    setConfirmDeleteId(null);
    if (!res.ok) {
      notify(res.error, "danger");
      return;
    }
    notify(res.message ?? "Table removed.", res.action === "deactivated" ? "neutral" : "success");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Screen controls (hidden in print) */}
      <div className="flex flex-col gap-5 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-ink">Tables & QR codes</h1>
            <p className="text-sm text-muted">
              Manage dining tables and print QR sheets pointing to each table&apos;s menu.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {activeTables.length > 0 ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    downloadTextFile(
                      "tabletap-qr-sheet.html",
                      buildPrintableQrSheetHtml(cafeName, activeTables),
                      "text/html;charset=utf-8",
                    )
                  }
                >
                  Save QR sheet
                </Button>
                <Button type="button" variant="outline" onClick={() => window.print()}>
                  Print QR sheet
                </Button>
              </>
            ) : null}
            <Button type="button" variant="primary" onClick={openAddSheet}>
              + Add table
            </Button>
          </div>
        </div>

        {!siteUrlConfigured ? (
          <Card accent className="bg-warning-soft/50">
            <p className="text-sm text-ink">
              <span className="font-semibold">NEXT_PUBLIC_SITE_URL</span> is not set in this
              environment. QR codes currently point to{" "}
              <span className="font-mono text-xs">https://tabletap-psi.vercel.app/t/&lt;n&gt;</span>.
            </p>
          </Card>
        ) : null}

        {tables.length === 0 ? (
          <Card accent className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold text-ink">No tables yet</h2>
            <p className="text-sm text-muted">
              Add your café tables (for example Tables 1 to 10) to generate printable QR codes.
            </p>
            <div>
              <Button type="button" onClick={openAddSheet}>
                Add first table
              </Button>
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {tables.map((table) => {
              const busy = busyId === table.id;
              return (
                <Card
                  key={table.id}
                  className={cn("flex flex-col gap-3", !table.active && "opacity-75")}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold text-ink">Table {table.number}</h2>
                        <Badge tone={table.active ? "success" : "neutral"}>
                          {table.active ? "Active" : "Inactive"}
                        </Badge>
                      </div>
                      {table.label ? (
                        <p className="mt-0.5 text-sm text-muted">{table.label}</p>
                      ) : null}
                      <p className="mt-1 break-all font-mono text-xs text-muted">
                        {table.qrUrl}
                      </p>
                    </div>

                    {table.active ? (
                      <div
                        className="size-20 shrink-0 overflow-hidden rounded-lg border border-line bg-surface p-1 [&>svg]:h-full [&>svg]:w-full"
                        dangerouslySetInnerHTML={{ __html: table.qrSvg }}
                        aria-label={`QR code for Table ${table.number}`}
                      />
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {table.active ? (
                      <Button
                        type="button"
                        variant="soft"
                        disabled={busy}
                        onClick={() =>
                          downloadTextFile(
                            `table-${table.number}-qr.svg`,
                            table.qrSvg,
                            "image/svg+xml;charset=utf-8",
                          )
                        }
                      >
                        Download QR
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        setRenameTarget({
                          id: table.id,
                          number: table.number,
                          label: table.label ?? "",
                          error: null,
                          saving: false,
                        })
                      }
                    >
                      Rename
                    </Button>
                    <Button
                      type="button"
                      variant={table.active ? "outline" : "soft"}
                      disabled={busy}
                      onClick={() => handleToggleActive(table)}
                    >
                      {busy
                        ? "Updating..."
                        : table.active
                          ? "Deactivate"
                          : "Activate"}
                    </Button>
                    {confirmDeleteId === table.id ? (
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="danger"
                          disabled={busy}
                          onClick={() => handleDelete(table)}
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
                        disabled={busy}
                        onClick={() => setConfirmDeleteId(table.id)}
                        className="text-danger hover:bg-danger-soft"
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Printable QR Sheet (previewed below on screen and formatted cleanly on print) */}
      {activeTables.length > 0 ? (
        <section aria-label="Printable QR sheet" className="flex flex-col gap-4">
          <div className="flex items-center justify-between border-t border-line pt-4 print:border-0 print:pt-0">
            <div>
              <h2 className="text-lg font-bold text-ink">{cafeName} — Table QR Sheet</h2>
              <p className="text-xs text-muted print:hidden">
                Preview of the printed cards (one card per active table).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-2 print:gap-6">
            {activeTables.map((table) => (
              <div
                key={`print-${table.id}`}
                className="flex break-inside-avoid flex-col items-center rounded-xl border border-line bg-surface p-5 text-center"
              >
                <p className="text-xs font-semibold tracking-wide text-primary uppercase">
                  {cafeName}
                </p>
                <div
                  className="my-3 size-44 [&>svg]:h-full [&>svg]:w-full"
                  dangerouslySetInnerHTML={{ __html: table.qrSvg }}
                />
                <p className="text-xl font-bold text-ink">Table {table.number}</p>
                {table.label ? (
                  <p className="text-sm text-muted">{table.label}</p>
                ) : null}
                <p className="mt-1 text-xs text-muted">Scan to view menu &amp; order</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Add table sheet */}
      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title="Add table">
        <form onSubmit={handleCreateTable} className="flex flex-col gap-4" noValidate>
          {addError ? (
            <div
              role="alert"
              className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-sm font-medium text-danger"
            >
              {addError}
            </div>
          ) : null}

          <Input
            label="Table number"
            type="number"
            min={1}
            max={999}
            value={newNumber}
            onChange={(e) => setNewNumber(e.target.value)}
            required
            error={addFieldErrors.number}
          />

          <Input
            label="Label (optional)"
            placeholder="Window corner"
            maxLength={40}
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            error={addFieldErrors.label}
          />

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={adding}>
              {adding ? "Adding..." : "Add table"}
            </Button>
          </div>
        </form>
      </Sheet>

      {/* Rename table sheet */}
      <Sheet
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title={renameTarget ? `Rename Table ${renameTarget.number}` : "Rename table"}
      >
        <form onSubmit={handleRenameSubmit} className="flex flex-col gap-4" noValidate>
          {renameTarget?.error ? (
            <div
              role="alert"
              className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-sm font-medium text-danger"
            >
              {renameTarget.error}
            </div>
          ) : null}

          <Input
            label="Label (optional)"
            placeholder="Window corner"
            maxLength={40}
            value={renameTarget?.label ?? ""}
            onChange={(e) =>
              setRenameTarget((prev) => (prev ? { ...prev, label: e.target.value } : null))
            }
          />

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={Boolean(renameTarget?.saving)}>
              {renameTarget?.saving ? "Saving..." : "Save label"}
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
