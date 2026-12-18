"use client";

import {
  ArrowRight,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Mail,
  Hash,
  UserRound,
} from "lucide-react";
import { useState, type ReactNode } from "react";

const fields = {
  email: [Mail, "Email address", "you@example.com", "email"],
  password: [
    LockKeyhole,
    "Password",
    "Enter your password",
    "current-password",
  ],
  repeat: [
    LockKeyhole,
    "Confirm password",
    "Repeat new password",
    "new-password",
  ],
  code: [Hash, "Email code", "Enter the code", "one-time-code"],
  display_name: [UserRound, "Display name", "Your name", "nickname"],
} as const;

export function Field({
  name,
  fresh,
  value,
}: {
  name: keyof typeof fields;
  fresh?: boolean;
  value?: string;
}) {
  const [Icon, label, placeholder, complete] = fields[name];
  const [visible, show] = useState(false);
  const secret = name === "password" || name === "repeat";
  return (
    <div>
      <label htmlFor={name} className="mb-2 block text-sm font-bold">
        {fresh ? "New password" : label}
      </label>
      <div className="flex items-center gap-3 rounded-xl border border-input px-4 focus-within:ring-2 focus-within:ring-primary">
        <Icon
          size={19}
          className="shrink-0 text-muted-foreground"
          aria-hidden
        />
        <input
          id={name}
          name={name}
          defaultValue={value}
          required
          autoComplete={fresh ? "new-password" : complete}
          type={
            secret && !visible
              ? "password"
              : name === "email"
                ? "email"
                : "text"
          }
          inputMode={name === "code" ? "numeric" : undefined}
          maxLength={
            name === "display_name"
              ? 60
              : name === "code"
                ? 10
                : name === "email"
                  ? 254
                  : 1024
          }
          minLength={fresh ? 10 : 1}
          placeholder={fresh ? "At least 10 characters" : placeholder}
          className="h-13 min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
        />
        {secret && (
          <button
            type="button"
            className="-mr-3 grid size-11 place-items-center text-muted-foreground"
            aria-label={(visible ? "Hide " : "Show ") + label.toLowerCase()}
            onClick={() => show(!visible)}
          >
            {visible ? <EyeOff size={19} /> : <Eye size={19} />}
          </button>
        )}
      </div>
    </div>
  );
}

export function Form({
  action,
  label,
  children,
  disabled,
}: {
  action: string;
  label: string;
  children: ReactNode;
  disabled?: boolean;
}) {
  const [pending, setPending] = useState(false);
  return (
    <form
      action={"/auth/" + action}
      method="post"
      className="space-y-5"
      onSubmit={() => setPending(true)}
    >
      {children}
      <button
        aria-label={label}
        aria-busy={pending}
        disabled={pending || disabled}
        className="flex min-h-13 w-full items-center justify-center gap-3 rounded-xl bg-primary px-4 font-bold text-primary-foreground transition hover:brightness-110 disabled:opacity-65"
      >
        {pending ? (
          <LoaderCircle className="motion-safe:animate-spin" size={20} />
        ) : (
          <>
            {label}
            <ArrowRight size={19} />
          </>
        )}
      </button>
    </form>
  );
}
