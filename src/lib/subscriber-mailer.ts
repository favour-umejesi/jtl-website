import type { Payload } from "payload";
import type { EmailAttachment } from "./email-attachments";
import { unsubscribeUrl } from "./unsubscribe";

/**
 * Bulk sending to the mailing list, shared by Newsletters (Blogs.ts) and
 * Custom Emails (Emails.ts). Both collections carry the same audience fields
 * — `sendTo` ("all" | "groups" | "allExcept" | "selected"), `sendToGroups` and
 * `selectedSubscribers` (see subscriber-groups.ts) — so picking the
 * recipients and looping over them lives here once.
 */

/** How many individual emails to hand to SMTP at once. */
const SEND_CONCURRENCY = 8;
const ATTACHMENT_CONCURRENCY = 3;

export type Recipient = { id: number | string; email: string; name?: string };

/** The audience fields a sendable document carries. */
export type AudienceDoc = {
  sendTo?: unknown;
  sendToGroups?: unknown;
  selectedSubscribers?: SubscriberRefs;
  /** People removed from a group audience, who must not receive it. */
  leaveOut?: SubscriberRefs;
};

type SubscriberRefs = ({ id?: number | string } | number | string)[] | null;

const refIds = (refs: SubscriberRefs | undefined) =>
  (refs ?? [])
    .map((s) => (typeof s === "object" ? s?.id : s))
    .filter((id): id is number | string => id != null);

/**
 * Everyone on the list, everyone in the chosen groups, everyone except the
 * chosen groups, or only the hand-picked subscribers.
 */
export async function resolveRecipients(
  doc: AudienceDoc,
  payload: Payload,
): Promise<Recipient[]> {
  const chosenGroups = Array.isArray(doc.sendToGroups)
    ? doc.sendToGroups.filter((g): g is string => typeof g === "string")
    : [];
  // Left out of "Everyone except": anyone in a chosen group. Found by a
  // separate query and subtracted, because "not in" on a multi-value field
  // would also drop subscribers who have no groups at all.
  let excluded = new Set<string>();
  const excludedEmails = new Set<string>();
  let where = undefined;
  // "Leave out": people removed by hand from the chosen audience. Not used
  // with "Only selected subscribers", where you just unpick them instead.
  const leftOut =
    doc.sendTo === "selected"
      ? []
      : refIds(doc.leaveOut).map(String);
  if (doc.sendTo === "allExcept") {
    if (!chosenGroups.length) return [];
    const { docs } = await payload.find({
      collection: "subscribers",
      where: { groups: { in: chosenGroups } },
      pagination: false,
      depth: 0,
    });
    excluded = new Set(docs.map((s) => String(s.id)));
    // Two records can share an address: leave the address out too.
    for (const s of docs) excludedEmails.add(String(s.email ?? "").trim().toLowerCase());
  } else if (doc.sendTo === "selected") {
    const ids = refIds(doc.selectedSubscribers);
    if (!ids.length) return [];
    where = { id: { in: ids } };
  } else if (doc.sendTo === "groups") {
    if (!chosenGroups.length) return [];
    where = { groups: { in: chosenGroups } };
  }
  const { docs } = await payload.find({
    collection: "subscribers",
    where,
    pagination: false,
    depth: 0,
  });
  if (leftOut.length) {
    const { docs: removed } = await payload.find({
      collection: "subscribers",
      where: { id: { in: leftOut } },
      pagination: false,
      depth: 0,
    });
    for (const s of removed) {
      excluded.add(String(s.id));
      excludedEmails.add(String(s.email ?? "").trim().toLowerCase());
    }
    for (const id of leftOut) excluded.add(id);
  }
  // One email per address, even if a query join returns a subscriber twice
  // (e.g. one who is in two of the chosen groups).
  const seen = new Set<string>();
  return docs
    .filter((s) => !excluded.has(String(s.id)))
    .map((s) => ({
      id: s.id,
      email: String(s.email ?? "").trim(),
      name: typeof s.name === "string" ? s.name : undefined,
    }))
    .filter((s) => {
      const key = s.email.toLowerCase();
      if (!key || seen.has(key) || excludedEmails.has(key)) return false;
      seen.add(key);
      return true;
    });
}

const EMAIL_RE = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

/** "a@x.org, b@y.com" (commas, semicolons or new lines) -> lower-cased, de-duplicated list. */
export function parseEmailList(value: unknown): string[] {
  if (typeof value !== "string") return [];
  return [
    ...new Set(
      value
        .split(/[\s,;]+/)
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
}

/** Field validator for a CC / BCC box. */
export function validateEmailList(value: unknown): true | string {
  const bad = parseEmailList(value).filter((e) => !EMAIL_RE.test(e));
  return bad.length
    ? `Not a valid email address: ${bad.join(", ")}. Separate addresses with commas.`
    : true;
}

/**
 * One email per subscriber (not BCC) so each footer carries that person's own
 * unsubscribe link and one-click headers. `render` builds the HTML for one
 * recipient. Returns the addresses whose send failed; failures are logged,
 * not thrown. `loginRefused` is set when the mail server rejected the
 * site's email login (e.g. a revoked Gmail app password), so the cause can
 * be shown to editors.
 */
export async function sendToSubscribers({
  payload,
  recipients,
  subject,
  render,
  logLabel,
  cc = [],
  bcc = [],
  attachments = [],
}: {
  payload: Payload;
  /** Copied on every email (CC / BCC). The recipient themself is never copied. */
  cc?: string[];
  bcc?: string[];
  /** Files attached to every email, loaded once by the caller. */
  attachments?: EmailAttachment[];
  recipients: Recipient[];
  subject: string;
  render: (recipient: Recipient, unsubscribeUrl: string) => string;
  /** Prefix for log lines, e.g. `blogs: "Title"` */
  logLabel: string;
}): Promise<string[] & { loginRefused: boolean }> {
  const failed: string[] = [];
  let loginRefused = false;
  // Each email with a report attached is ~11 MB: send fewer at once so Gmail
  // doesn't turn away a burst of large uploads ("try again later").
  const batch = attachments.length ? ATTACHMENT_CONCURRENCY : SEND_CONCURRENCY;
  for (let i = 0; i < recipients.length; i += batch) {
    await Promise.all(
      recipients.slice(i, i + batch).map(async (sub) => {
        const unsub = unsubscribeUrl(sub.id, sub.email);
        const copies = copiesFor(sub.email, cc, bcc);
        try {
          await payload.sendEmail({
            to: sub.email,
            subject,
            html: render(sub, unsub),
            ...copies,
            ...(attachments.length ? { attachments } : {}),
            // The one-click unsubscribe headers act for the recipient. Leave
            // them off an email that is copied to others, so a CC'd person's
            // mail app can't offer to unsubscribe the recipient. The footer
            // link still lets the recipient unsubscribe.
            ...(copies.cc || copies.bcc
              ? {}
              : {
                  headers: {
                    "List-Unsubscribe": `<${unsub}>`,
                    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
                  },
                }),
          });
        } catch (err) {
          failed.push(sub.email);
          if ((err as { code?: string })?.code === "EAUTH") loginRefused = true;
          payload.logger.error({ err }, `${logLabel} failed to send to ${sub.email}`);
        }
      }),
    );
  }
  return Object.assign(failed, { loginRefused });
}

function copiesFor(to: string, cc: string[], bcc: string[]) {
  const self = to.toLowerCase();
  const ccs = cc.filter((e) => e !== self);
  const bccs = bcc.filter((e) => e !== self && !ccs.includes(e));
  return {
    ...(ccs.length ? { cc: ccs } : {}),
    ...(bccs.length ? { bcc: bccs } : {}),
  };
}
