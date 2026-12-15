"use client";

import { useActionState, useState, type ChangeEvent } from "react";
import { Button, Input } from "@/components/ui";
import { resizeImageToWebP } from "@/lib/images/resize";
import { setupOwnerAction, type SetupActionState } from "./actions";

const initialState: SetupActionState = {};

export function SetupForm() {
  const [state, formAction, isPending] = useActionState(setupOwnerAction, initialState);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [resizing, setResizing] = useState(false);

  async function handleLogoChange(event: ChangeEvent<HTMLInputElement>) {
    setLogoError(null);
    const picked = event.target.files?.[0];
    if (!picked) {
      setLogoFile(null);
      setLogoPreview(null);
      return;
    }

    setResizing(true);
    try {
      const resized = await resizeImageToWebP(picked);
      setLogoFile(resized);
      setLogoPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(resized);
      });
    } catch (err) {
      setLogoFile(null);
      setLogoPreview(null);
      setLogoError(err instanceof Error ? err.message : "Could not process image.");
    } finally {
      setResizing(false);
    }
  }

  function handleAction(formData: FormData) {
    formData.delete("logo");
    if (logoFile) {
      formData.set("logo", logoFile);
    }
    return formAction(formData);
  }

  return (
    <form action={handleAction} className="flex flex-col gap-4" noValidate>
      <div>
        <h2 className="text-xl font-bold text-ink">Register your café</h2>
        <p className="mt-1 text-sm text-muted">
          One-time setup for the owner account and café profile.
        </p>
      </div>

      {state.error ? (
        <div
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-sm font-medium text-danger"
        >
          {state.error}
        </div>
      ) : null}

      <Input
        name="email"
        type="email"
        label="Owner email"
        placeholder="owner@yourcafe.in"
        autoComplete="email"
        required
        error={state.fieldErrors?.email}
      />

      <Input
        name="password"
        type="password"
        label="Password"
        placeholder="At least 8 characters"
        autoComplete="new-password"
        hint="Used to sign in to the owner dashboard."
        required
        error={state.fieldErrors?.password}
      />

      <hr className="border-line" />

      <Input
        name="cafeName"
        type="text"
        label="Café name"
        placeholder="Brew & Bite"
        maxLength={80}
        required
        error={state.fieldErrors?.cafeName}
      />

      <Input
        name="phone"
        type="tel"
        label="Café phone"
        placeholder="9876543210"
        maxLength={30}
        required
        error={state.fieldErrors?.phone}
      />

      <Input
        name="address"
        type="text"
        label="Address"
        placeholder="12 MG Road, Bengaluru"
        maxLength={300}
        error={state.fieldErrors?.address}
      />

      <div className="flex flex-col gap-1.5">
        <label htmlFor="setup-logo" className="text-sm font-medium text-ink">
          Café logo (optional)
        </label>
        <input
          id="setup-logo"
          name="logo"
          type="file"
          accept="image/webp,image/png,image/jpeg"
          onChange={handleLogoChange}
          className="min-h-11 w-full rounded-lg border border-line bg-page px-3 py-2 text-sm text-ink file:mr-3 file:rounded-md file:border-0 file:bg-primary-soft file:px-3 file:py-1 file:text-xs file:font-semibold file:text-primary"
        />
        <p className="text-xs text-muted">Resized automatically to WebP (max 800 px wide, 2 MB).</p>
        {logoError || state.fieldErrors?.logo ? (
          <p className="text-xs font-medium text-danger">
            {logoError ?? state.fieldErrors?.logo}
          </p>
        ) : null}
        {logoPreview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoPreview}
            alt="Café logo preview"
            width={64}
            height={64}
            className="mt-1 size-16 rounded-lg border border-line object-cover"
          />
        ) : null}
      </div>

      <Button
        type="submit"
        size="lg"
        disabled={isPending || resizing}
        className="mt-2 w-full"
      >
        {resizing ? "Processing logo..." : isPending ? "Creating café..." : "Complete setup"}
      </Button>
    </form>
  );
}
