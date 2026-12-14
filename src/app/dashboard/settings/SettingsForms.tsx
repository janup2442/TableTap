"use client";

import { useActionState, useState, type ChangeEvent, type FormEvent } from "react";
import { Badge, Button, Card, Input } from "@/components/ui";
import { AcceptingOrdersToggle } from "@/components/dashboard/AcceptingOrdersToggle";
import { resizeImageToWebP } from "@/lib/images/resize";
import { updateCafeSettingsAction, type CafeSettingsActionState } from "./actions";

export type CafeProfileData = {
  name: string;
  address: string;
  phone: string;
  logoPath: string | null;
  baseMinutes: number;
  perOrderMinutes: number;
  acceptingOrders: boolean;
};

const initialProfileState: CafeSettingsActionState = {};

export function SettingsForms({
  cafe,
  initialStaffEmail,
}: {
  cafe: CafeProfileData;
  initialStaffEmail: string | null;
}) {
  const [profileState, profileAction, profilePending] = useActionState(
    updateCafeSettingsAction,
    initialProfileState,
  );
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(
    cafe.logoPath ? `/media/${cafe.logoPath}` : null,
  );
  const [logoError, setLogoError] = useState<string | null>(null);
  const [resizing, setResizing] = useState(false);

  const [staffEmail, setStaffEmail] = useState(initialStaffEmail ?? "");
  const [configuredStaffEmail, setConfiguredStaffEmail] = useState(initialStaffEmail);
  const [staffPassword, setStaffPassword] = useState("");
  const [staffSaving, setStaffSaving] = useState(false);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [staffSuccess, setStaffSuccess] = useState<string | null>(null);

  async function handleLogoChange(event: ChangeEvent<HTMLInputElement>) {
    setLogoError(null);
    const picked = event.target.files?.[0];
    if (!picked) {
      setLogoFile(null);
      return;
    }

    setResizing(true);
    try {
      const resized = await resizeImageToWebP(picked);
      setLogoFile(resized);
      setLogoPreview((prev) => {
        if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
        return URL.createObjectURL(resized);
      });
    } catch (err) {
      setLogoFile(null);
      setLogoError(err instanceof Error ? err.message : "Could not process image.");
    } finally {
      setResizing(false);
    }
  }

  function handleProfileAction(formData: FormData) {
    formData.delete("logo");
    if (logoFile) {
      formData.set("logo", logoFile);
    }
    return profileAction(formData);
  }

  async function handleStaffSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStaffError(null);
    setStaffSuccess(null);
    setStaffSaving(true);

    try {
      const res = await fetch("/api/owner/staff-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: staffEmail, password: staffPassword }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        email?: string;
        created?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setStaffError(body.error ?? "Could not save staff login.");
        return;
      }
      setConfiguredStaffEmail(body.email ?? staffEmail);
      setStaffPassword("");
      setStaffSuccess(
        body.created
          ? `Staff login created for ${body.email}.`
          : `Staff login updated for ${body.email}.`,
      );
    } catch {
      setStaffError("Network error while saving staff login.");
    } finally {
      setStaffSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Card accent>
        <h2 className="mb-2 text-lg font-semibold text-ink">Order acceptance</h2>
        <p className="mb-3 text-sm text-muted">
          Pause new customer orders anytime while keeping the menu visible.
        </p>
        <AcceptingOrdersToggle initialValue={cafe.acceptingOrders} />
      </Card>

      <Card>
        <form action={handleProfileAction} className="flex flex-col gap-4" noValidate>
          <div>
            <h2 className="text-lg font-semibold text-ink">Café profile & wait time</h2>
            <p className="mt-1 text-sm text-muted">
              Shown to customers on the menu and used to estimate order wait times.
            </p>
          </div>

          {profileState.error ? (
            <div
              role="alert"
              className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-sm font-medium text-danger"
            >
              {profileState.error}
            </div>
          ) : null}

          {profileState.success ? (
            <div
              role="status"
              className="rounded-lg border border-success/30 bg-success-soft px-3 py-2 text-sm font-medium text-success"
            >
              {profileState.success}
            </div>
          ) : null}

          <Input
            name="name"
            type="text"
            label="Café name"
            defaultValue={cafe.name}
            maxLength={80}
            required
            error={profileState.fieldErrors?.name}
          />

          <Input
            name="phone"
            type="tel"
            label="Café phone"
            defaultValue={cafe.phone}
            maxLength={30}
            required
            error={profileState.fieldErrors?.phone}
          />

          <Input
            name="address"
            type="text"
            label="Address"
            defaultValue={cafe.address}
            maxLength={300}
            error={profileState.fieldErrors?.address}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              name="baseMinutes"
              type="number"
              label="Base wait (minutes)"
              defaultValue={cafe.baseMinutes}
              min={1}
              max={120}
              hint="1 to 120 minutes (default 8)"
              required
              error={profileState.fieldErrors?.baseMinutes}
            />
            <Input
              name="perOrderMinutes"
              type="number"
              label="Extra per order ahead (minutes)"
              defaultValue={cafe.perOrderMinutes}
              min={0}
              max={60}
              hint="0 to 60 minutes (default 3)"
              required
              error={profileState.fieldErrors?.perOrderMinutes}
            />
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="settings-logo" className="text-sm font-medium text-ink">
              Café logo
            </label>
            {logoPreview ? (
              <div className="flex items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={logoPreview}
                  alt="Café logo"
                  width={64}
                  height={64}
                  className="size-16 rounded-lg border border-line object-cover"
                />
                {cafe.logoPath ? (
                  <label className="inline-flex min-h-11 items-center gap-2 text-sm text-ink">
                    <input type="checkbox" name="removeLogo" className="size-4 accent-primary" />
                    Remove current logo
                  </label>
                ) : null}
              </div>
            ) : null}
            <input
              id="settings-logo"
              name="logo"
              type="file"
              accept="image/webp,image/png,image/jpeg"
              onChange={handleLogoChange}
              className="min-h-11 w-full rounded-lg border border-line bg-page px-3 py-2 text-sm text-ink file:mr-3 file:rounded-md file:border-0 file:bg-primary-soft file:px-3 file:py-1 file:text-xs file:font-semibold file:text-primary"
            />
            <p className="text-xs text-muted">
              Resized automatically to WebP (max 800 px wide, 2 MB).
            </p>
            {logoError || profileState.fieldErrors?.logo ? (
              <p className="text-xs font-medium text-danger">
                {logoError ?? profileState.fieldErrors?.logo}
              </p>
            ) : null}
          </div>

          <div>
            <Button type="submit" disabled={profilePending || resizing}>
              {resizing ? "Processing logo..." : profilePending ? "Saving..." : "Save settings"}
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        <form onSubmit={handleStaffSubmit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-ink">Shared staff login</h2>
              <p className="mt-1 text-sm text-muted">
                Staff can run the order queue and toggle item availability, but cannot open
                settings, tables, or reports.
              </p>
            </div>
            <Badge tone={configuredStaffEmail ? "success" : "neutral"}>
              {configuredStaffEmail ? "Active" : "Not set"}
            </Badge>
          </div>

          {configuredStaffEmail ? (
            <p className="text-sm text-ink">
              Current staff login: <span className="font-semibold">{configuredStaffEmail}</span>
            </p>
          ) : null}

          {staffError ? (
            <div
              role="alert"
              className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-sm font-medium text-danger"
            >
              {staffError}
            </div>
          ) : null}

          {staffSuccess ? (
            <div
              role="status"
              className="rounded-lg border border-success/30 bg-success-soft px-3 py-2 text-sm font-medium text-success"
            >
              {staffSuccess}
            </div>
          ) : null}

          <Input
            name="staffEmail"
            type="email"
            label="Staff email"
            placeholder="staff@yourcafe.in"
            value={staffEmail}
            onChange={(e) => setStaffEmail(e.target.value)}
            required
          />

          <Input
            name="staffPassword"
            type="password"
            label={configuredStaffEmail ? "New password" : "Password"}
            placeholder="At least 8 characters"
            autoComplete="new-password"
            value={staffPassword}
            onChange={(e) => setStaffPassword(e.target.value)}
            hint="Typed by you and never shown again after saving."
            required
          />

          <div>
            <Button type="submit" disabled={staffSaving}>
              {staffSaving
                ? "Saving..."
                : configuredStaffEmail
                  ? "Update staff login"
                  : "Create staff login"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
