import type { Field, Payload } from "payload";
import { SITE_URL } from "./site-url";

export type EmailAttachment = {
  filename: string;
  content: Buffer;
  contentType: string;
};

/**
 * "Attach a camp report" on Newsletters and Custom Emails: the report's PDF,
 * the same file as on its page, goes out attached to every email. To link
 * words in the message (e.g. "attached") to the report, select them in the
 * editor and add a link to the report's page.
 */
export const reportAttachmentField = (
  condition?: (data: Record<string, unknown>) => boolean,
): Field => ({
  name: "attachReport",
  label: "Attach a camp report",
  type: "relationship",
  relationTo: "reports",
  admin: {
    ...(condition ? { condition: (data) => condition(data ?? {}) } : {}),
    description:
      "Optional. The report’s PDF is attached to every email. Large reports (the MathLove 2026 one is 8 MB) can be turned away by some work and school email servers, so also link to the report’s page in your message.",
  },
});

/** "JTL MathLove Camp 2026 Report" -> "JTL MathLove Camp 2026 Report.pdf" */
const attachmentName = (title: string, fallback: string) => {
  const clean = title.replace(/[\\/:*?"<>|]+/g, "").trim();
  return clean ? `${clean}.pdf` : fallback;
};

/**
 * Loads the chosen report's PDF once, to attach to every email of a send.
 * Throws if it can't be loaded, so the send stops instead of going out
 * without the attachment the message refers to.
 *
 * The PDF is fetched from the site itself, the same way readers get it: that
 * covers both reports stored in the database and those served from
 * public/reports (which isn't on the server's disk on Vercel).
 */
export async function loadReportAttachment(
  doc: Record<string, unknown>,
  payload: Payload,
): Promise<EmailAttachment[]> {
  const ref = doc.attachReport;
  const id = ref && typeof ref === "object" ? (ref as { id?: unknown }).id : ref;
  if (id === null || id === undefined || id === "") return [];

  const report = (await payload.findByID({
    collection: "reports",
    id: id as number,
    depth: 0,
  })) as unknown as { title?: string; url?: string; filename?: string };
  if (!report?.url) throw new Error("The attached camp report has no PDF.");

  const res = await fetch(new URL(report.url, SITE_URL), {
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`The camp report PDF could not be loaded (${res.status}).`);
  const content = Buffer.from(await res.arrayBuffer());
  if (!content.length) throw new Error("The camp report PDF is empty.");

  return [
    {
      filename: attachmentName(String(report.title ?? ""), report.filename ?? "report.pdf"),
      content,
      contentType: "application/pdf",
    },
  ];
}
