import type { ComponentPropsWithoutRef } from "react";

type TextFieldProps = {
  id: string;
  label: string;
  /** Always-visible help text, announced with the field. */
  hint?: string;
  /** Shown below the field and announced with it. */
  error?: string;
} & Omit<ComponentPropsWithoutRef<"input">, "id" | "aria-describedby" | "aria-invalid">;

/** A labelled text input with an optional hint and error message. */
export function TextField({ id, label, hint, error, ...inputProps }: TextFieldProps) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy =
    [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") ||
    undefined;

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}
      </label>
      {hint ? (
        <p id={hintId} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      ) : null}
      <input
        id={id}
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        className={`mt-2 block min-h-12 w-full rounded-md border bg-surface px-3 text-base text-ink placeholder:text-muted ${
          error ? "border-danger border-2" : "border-field-border"
        }`}
        {...inputProps}
      />
      {error ? (
        <p
          id={errorId}
          className="mt-2 flex items-start gap-1.5 text-sm font-semibold text-danger"
        >
          <ErrorIcon />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}

function ErrorIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="currentColor"
      className="mt-0.5 size-4 shrink-0"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-4.5A.75.75 0 0 1 10 5Zm0 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
      />
    </svg>
  );
}
