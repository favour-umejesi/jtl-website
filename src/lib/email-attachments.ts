import { NotFound, type Field, type Payload } from "payload";
import { escapeHtml } from "./email-branding";
import { readStoredFile } from "./neon-media-storage";
import { SITE_URL } from "./site-url";

export type EmailAttachment = {
  filename: string;
  content: Buffer;
  contentType: string;
};

/**
 * Gmail refuses messages over 25 MB, and attachments grow by about a third
 * when emailed, so the files together must stay under ~18 MB.
 */
const MAX_TOTAL_BYTES = 18 * 1024 * 1024;

const mb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

/**
 * A problem editors can fix (missing or oversized attachments). Its message
 * is shown to them in "Sending problems"; any other error gets a generic note.
 */
export class AttachmentError extends Error {}

/**
 * Attachment fields for Newsletters and Custom Emails:
 * - "Attach a camp report": a report's PDF, the same file as on its page.
 * - "Attachments": any other files (letters, flyers, forms), uploaded right
 *   here or picked from Email Attachments.
 * Every email of the send carries all of them.
 */
export function attachmentFields(
  condition: (data: Record<string, unknown>) => boolean = () => true,
): Field[] {
  return [
    {
      name: "attachReport",
      label: "Attach a camp report",
      type: "relationship",
      relationTo: "reports",
      admin: {
        condition: (data) => condition(data ?? {}),
        description:
          "Optional. The report’s PDF is attached to every email. Large reports (the MathLove 2026 one is 8 MB) can be turned away by some work and school email servers, so also link to the report’s page in your message.",
      },
    },
    {
      name: "attachments",
      label: "Attachments",
      type: "upload",
      relationTo: "email-files",
      hasMany: true,
      admin: {
        condition: (data) => condition(data ?? {}),
        description:
          "Optional. Any other files to attach, e.g. a letter or a flyer (PDF, Word, Excel, PowerPoint, images). Upload a new file or choose one uploaded before. All attachments together must be under 18 MB.",
      },
    },
  ];
}

const idOf = (ref: unknown) =>
  ref && typeof ref === "object" ? (ref as { id?: unknown }).id : ref;
const present = (id: unknown): id is number | string =>
  id !== null && id !== undefined && id !== "";

/** "JTL MathLove Camp 2026 Report" -> "JTL MathLove Camp 2026 Report.pdf" */
const reportFilename = (title: string, fallback: string) => {
  const clean = title.replace(/[\\/:*?"<>|]+/g, "").trim();
  return clean ? `${clean}.pdf` : fallback;
};

type ReportDoc = { title?: string; url?: string; filename?: string; filesize?: number };
type FileDoc = { id: number | string; filename?: string; filesize?: number; mimeType?: string };

async function findReport(doc: Record<string, unknown>, payload: Payload) {
  const id = idOf(doc.attachReport);
  if (!present(id)) return null;
  try {
    return (await payload.findByID({
      collection: "reports",
      id,
      depth: 0,
    })) as unknown as ReportDoc;
  } catch (err) {
    if (err instanceof NotFound) return undefined; // chosen, but deleted since
    throw err; // e.g. the database is briefly unreachable: not the editor's doing
  }
}

async function findFiles(doc: Record<string, unknown>, payload: Payload) {
  const ids = (Array.isArray(doc.attachments) ? doc.attachments : [])
    .map(idOf)
    .filter(present);
  if (!ids.length) return { files: [] as FileDoc[], missing: 0, trashed: 0 };
  const { docs } = await payload.find({
    collection: "email-files",
    where: { id: { in: ids } },
    pagination: false,
    depth: 0,
    overrideAccess: true,
    trash: true, // so a file in the Trash is reported as trashed, not missing
  });
  // Keep the order the editor chose.
  const byId = new Map(
    docs.map((d) => [String(d.id), d as unknown as FileDoc & { deletedAt?: string | null }]),
  );
  const chosen = ids.map((id) => byId.get(String(id)));
  const files = chosen.filter((f): f is FileDoc => !!f && !f.deletedAt);
  const trashed = chosen.filter((f) => f?.deletedAt).length;
  return { files, missing: ids.length - files.length - trashed, trashed };
}

/**
 * Loads every attachment once, to attach to every email of a send. Throws
 * (with a message for editors) if any can't be loaded or they're too big
 * together, so the send stops instead of going out without them.
 */
export async function loadAttachments(
  doc: Record<string, unknown>,
  payload: Payload,
): Promise<EmailAttachment[]> {
  const out: EmailAttachment[] = [];

  const report = await findReport(doc, payload);
  if (report === undefined) throw new AttachmentError("The attached camp report no longer exists.");
  if (report) {
    if (!report.url) throw new AttachmentError("The attached camp report has no PDF.");
    // Fetched from the site itself, the way readers get it: covers reports
    // stored in the database and those in public/reports (which isn't on
    // the server's disk on Vercel).
    const res = await fetch(new URL(report.url, SITE_URL), {
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new Error(`The camp report PDF could not be loaded (${res.status}).`);
    const content = Buffer.from(await res.arrayBuffer());
    if (!content.length) throw new Error("The camp report PDF is empty.");
    out.push({
      filename: reportFilename(String(report.title ?? ""), report.filename ?? "report.pdf"),
      content,
      contentType: "application/pdf",
    });
  }

  const { files, missing, trashed } = await findFiles(doc, payload);
  if (trashed) {
    throw new AttachmentError(
      `${trashed} of the attachments ${trashed === 1 ? "is" : "are"} in the Trash. Restore ${trashed === 1 ? "it" : "them"} in Email Attachments, or remove ${trashed === 1 ? "it" : "them"} from this email.`,
    );
  }
  if (missing) throw new AttachmentError(`${missing} of the attachments no longer exist.`);
  for (const f of files) {
    const stored = f.filename ? await readStoredFile(payload, "email-files", f.filename) : null;
    if (!stored?.bytes.length) throw new AttachmentError(`The attachment “${f.filename ?? f.id}” could not be loaded.`);
    out.push({
      filename: f.filename!,
      content: stored.bytes,
      contentType: stored.mimeType || f.mimeType || "application/octet-stream",
    });
  }

  const total = out.reduce((sum, a) => sum + a.content.length, 0);
  if (total > MAX_TOTAL_BYTES) {
    throw new AttachmentError(
      `The attachments are too large to email (${mb(total)} together; the limit is ${mb(MAX_TOTAL_BYTES)}).`,
    );
  }
  return out;
}

/**
 * For the admin previews (not the email itself): a box under the email
 * listing the attachments as a mail app would. Empty when there are none.
 */
export async function attachmentPreviewHtml(
  doc: Record<string, unknown>,
  payload: Payload,
): Promise<string> {
  let report: ReportDoc | null | undefined;
  let found: Awaited<ReturnType<typeof findFiles>>;
  try {
    report = await findReport(doc, payload);
    found = await findFiles(doc, payload);
  } catch {
    return "";
  }
  const { files, missing, trashed } = found;

  type Row = { name: string; size?: number; href: string; type: string };
  const rows: Row[] = [];
  if (report?.url) {
    rows.push({
      name: reportFilename(String(report.title ?? ""), report.filename ?? "report.pdf"),
      size: report.filesize,
      href: new URL(report.url, SITE_URL).toString(),
      type: "PDF",
    });
  }
  for (const f of files) {
    if (!f.filename) continue;
    rows.push({
      name: f.filename,
      size: f.filesize,
      // Relative: opens on the host the admin is signed in to (local, preview
      // or live), so the private file's access check sees their session.
      href: `/api/email-files/file/${encodeURIComponent(f.filename)}`,
      type: (f.filename.split(".").pop() ?? "FILE").toUpperCase().slice(0, 4),
    });
  }
  const problems: string[] = [];
  if (report === undefined) problems.push("The attached camp report no longer exists. Choose it again.");
  if (trashed) problems.push(`${trashed} of the attachments ${trashed === 1 ? "is" : "are"} in the Trash. Restore ${trashed === 1 ? "it" : "them"} in Email Attachments, or remove ${trashed === 1 ? "it" : "them"} from this email.`);
  if (missing) problems.push(`${missing} of the attachments no longer exist. Remove them or upload them again.`);
  const total = rows.reduce((sum, r) => sum + (r.size ?? 0), 0);
  if (total > MAX_TOTAL_BYTES) {
    problems.push(`Together the attachments are ${mb(total)}, over the ${mb(MAX_TOTAL_BYTES)} limit. The email won’t send until some are removed.`);
  }
  if (!rows.length && !problems.length) return "";

  const box =
    "max-width:600px;margin:24px auto 40px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#1e1726;";
  const warn = problems
    .map(
      (p) =>
        `<div style="margin:0 0 10px;padding:12px 14px;border:1px solid #d7ad0d;background:#fff8e1;">${escapeHtml(p)}</div>`,
    )
    .join("");
  const items = rows
    .map(
      (r) => `
    <a href="${escapeHtml(r.href)}" target="_blank" rel="noopener" style="display:flex;align-items:center;gap:12px;margin:0 0 8px;padding:12px 14px;border:1px solid #cfcfd4;background:#ffffff;color:#1e1726;text-decoration:none;">
      <span style="display:inline-block;min-width:34px;text-align:center;padding:6px 6px;background:${r.type === "PDF" ? "#c62828" : "#310061"};color:#ffffff;font-size:11px;font-weight:bold;">${escapeHtml(r.type)}</span>
      <span><strong>${escapeHtml(r.name)}</strong>${r.size ? `<br><span style="color:#5c5566;font-size:13px;">${mb(r.size)} | click to open</span>` : ""}</span>
    </a>`,
    )
    .join("");
  const label = rows.length
    ? `<p style="margin:0 0 8px;font-size:12px;font-weight:bold;letter-spacing:0.08em;text-transform:uppercase;color:#5c5566;">${rows.length === 1 ? "Attachment" : `${rows.length} attachments`} (sent with every email)</p>`
    : "";
  return `<div style="${box}">${warn}${label}${items}</div>`;
}

/** Puts the attachment box just before </body> (or at the end). */
export function withAttachmentPreview(html: string, box: string): string {
  if (!box) return html;
  return html.includes("</body>") ? html.replace("</body>", `${box}</body>`) : html + box;
}
