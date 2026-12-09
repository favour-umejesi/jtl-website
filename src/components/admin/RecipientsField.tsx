"use client";

import { useEffect, useState } from "react";
import { Button, useField, useFormFields } from "@payloadcms/ui";

type Recipient = { id: number | string; email: string; name?: string };
type Ref = number | string | { id?: number | string } | null;

const toId = (ref: Ref) => (ref && typeof ref === "object" ? ref.id : ref);

/**
 * "Who will receive it" box in the sidebar of Newsletters and Custom Emails
 * (a `ui` field from audienceFields in src/lib/subscriber-groups.ts). Lists
 * everyone the current "Send to" settings reach — e.g. every donor — and lets
 * you take someone off with Remove, which adds them to "Leave out" (or, for
 * "Only selected subscribers", unpicks them). The list comes from
 * POST /api/subscribers/audience, the same lookup the real send uses.
 */
export function RecipientsField() {
  const sendTo = useFormFields(([f]) => f.sendTo?.value) as string | undefined;
  const groups = useFormFields(([f]) => f.sendToGroups?.value) as unknown;
  const sentAt = useFormFields(([f]) => f.sentAt?.value);
  const leaveOut = useField<Ref[] | null>({ path: "leaveOut" });
  const selected = useField<Ref[] | null>({ path: "selectedSubscribers" });

  const [recipients, setRecipients] = useState<Recipient[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  const leaveOutIds = (leaveOut.value ?? []).map(toId).filter((id) => id != null);
  const selectedIds = (selected.value ?? []).map(toId).filter((id) => id != null);
  // A stable key so the list only reloads when the audience really changes.
  const key = JSON.stringify([sendTo ?? "all", groups ?? [], selectedIds, leaveOutIds]);

  useEffect(() => {
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const [to, grp, sel, out] = JSON.parse(key);
        const res = await fetch("/api/subscribers/audience", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sendTo: to,
            sendToGroups: grp,
            selectedSubscribers: sel,
            leaveOut: out,
          }),
          signal: ctrl.signal,
        });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { recipients: Recipient[] };
        setRecipients(data.recipients);
        setError(null);
      } catch (err) {
        if ((err as Error).name !== "AbortError")
          setError("Couldn’t load the list. Refresh the page to try again.");
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [key]);

  const locked = Boolean(sentAt);
  const remove = (id: number | string) => {
    if (sendTo === "selected") {
      selected.setValue(selectedIds.filter((s) => String(s) !== String(id)));
    } else if (!leaveOutIds.some((s) => String(s) === String(id))) {
      leaveOut.setValue([...leaveOutIds, id]);
    }
  };

  const q = filter.trim().toLowerCase();
  const shown = (recipients ?? []).filter(
    (r) => !q || r.email.toLowerCase().includes(q) || (r.name ?? "").toLowerCase().includes(q),
  );

  return (
    <div
      style={{
        border: "1px solid var(--theme-elevation-150)",
        borderRadius: 4,
        padding: "12px 14px",
        marginBottom: 20,
        background: "var(--theme-elevation-50)",
      }}
    >
      <strong style={{ display: "block", marginBottom: 4 }}>
        Who will receive it{recipients ? ` (${recipients.length})` : ""}
      </strong>
      <p style={{ margin: "0 0 10px", fontSize: 13, lineHeight: 1.5 }}>
        {locked
          ? "Everyone the “Send to” settings reach now. Already sent, so this can’t change."
          : sendTo === "selected"
            ? "Click Remove to unpick someone."
            : "Click Remove to leave someone out. They’re added to “Leave out” above, where × puts them back."}
      </p>

      {error && <p style={{ margin: 0, fontSize: 13, color: "var(--theme-error-500)" }}>{error}</p>}
      {!error && !recipients && <p style={{ margin: 0, fontSize: 13 }}>Loading…</p>}
      {!error && recipients && recipients.length === 0 && (
        <p style={{ margin: 0, fontSize: 13 }}>Nobody yet. Check the “Send to” settings above.</p>
      )}

      {!error && recipients && recipients.length > 8 && (
        <input
          type="search"
          placeholder="Search by name or email"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          style={{
            width: "100%",
            marginBottom: 8,
            padding: "6px 8px",
            fontSize: 13,
            border: "1px solid var(--theme-elevation-150)",
            borderRadius: 4,
            background: "var(--theme-input-bg)",
            color: "var(--theme-text)",
          }}
        />
      )}

      {!error && recipients && recipients.length > 0 && (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, maxHeight: 320, overflowY: "auto" }}>
          {shown.map((r) => (
            <li
              key={String(r.id)}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                padding: "6px 0",
                borderTop: "1px solid var(--theme-elevation-100)",
                fontSize: 13,
              }}
            >
              <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                {r.name ? (
                  <>
                    <span style={{ display: "block", fontWeight: 600 }}>{r.name}</span>
                    <span style={{ color: "var(--theme-elevation-600)" }}>{r.email}</span>
                  </>
                ) : (
                  r.email
                )}
              </span>
              {!locked && (
                <Button
                  buttonStyle="secondary"
                  size="small"
                  margin={false}
                  onClick={() => remove(r.id)}
                  aria-label={`Remove ${r.name || r.email}`}
                >
                  Remove
                </Button>
              )}
            </li>
          ))}
          {q && shown.length === 0 && (
            <li style={{ padding: "6px 0", fontSize: 13 }}>No one matches “{filter}”.</li>
          )}
        </ul>
      )}
    </div>
  );
}
