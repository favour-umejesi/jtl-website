"use client";

import { useState, useTransition } from "react";
import { subscribeToMailingList } from "@/lib/actions";

/**
 * Mailing-list signup. Submits to the `subscribers` collection through a
 * server action; everyone on that list receives new blogs by email.
 *
 * "card" is the white box on the Donate page; "inline" is one row of fields
 * (stacked on phones) for a coloured band, as on the camp report pages.
 */
export function NewsletterForm({ variant = "card" }: { variant?: "card" | "inline" } = {}) {
  const inline = variant === "inline";
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const inputClass = inline
    ? "h-[50px] w-full min-w-0 border border-dust/40 bg-surface px-4 text-[15px] outline-none focus:border-purple"
    : "w-full border border-dust/40 bg-surface-soft px-4 py-3 text-[15px] outline-none focus:border-purple";

  if (done) {
    return (
      <div className={inline ? "text-center" : "rounded-none bg-surface p-8 text-center"} role="status">
        <p className="font-heading text-xl font-semibold text-purple">
          Thank you for subscribing!
        </p>
        <p className="mt-2 text-sm text-ink-soft">
          We&apos;ll keep you posted on stories from the field and ways to help.
        </p>
      </div>
    );
  }

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const name = `${data.get("firstName") ?? ""} ${data.get("lastName") ?? ""}`.trim();
    const email = String(data.get("email") ?? "");
    setError(null);
    startTransition(async () => {
      const result = await subscribeToMailingList(name, email);
      if (result.ok) setDone(true);
      else setError(result.message);
    });
  };

  if (inline) {
    return (
      <form onSubmit={onSubmit} className="space-y-3">
        <div className="flex flex-col gap-2.5 md:flex-row md:gap-3">
          <input required name="firstName" placeholder="First name" aria-label="First name" autoComplete="given-name" className={`${inputClass} md:w-[200px]`} />
          <input required name="lastName" placeholder="Last name" aria-label="Last name" autoComplete="family-name" className={`${inputClass} md:w-[200px]`} />
          <input required type="email" name="email" placeholder="Email address" aria-label="Email address" autoComplete="email" className={`${inputClass} md:w-[300px]`} />
          <button
            type="submit"
            disabled={pending}
            className="h-[50px] shrink-0 bg-purple px-7 text-xs font-bold uppercase tracking-[0.12em] text-on-purple transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {pending ? "Signing up…" : "Sign up"}
          </button>
        </div>
        {error && <p className="text-center text-sm text-red-700">{error}</p>}
      </form>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3.5 rounded-none bg-surface p-8">
      <div className="flex flex-col gap-3.5 sm:flex-row">
        <input required name="firstName" placeholder="First name" className={inputClass} />
        <input required name="lastName" placeholder="Last name" className={inputClass} />
      </div>
      <input
        required
        type="email"
        name="email"
        placeholder="Email address"
        className={inputClass}
      />
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button
        type="submit"
        disabled={pending}
        className="w-full bg-purple px-4 py-3 font-semibold text-on-purple transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {pending ? "Subscribing…" : "Subscribe"}
      </button>
    </form>
  );
}
