import type { CollectionConfig } from "payload";
import {
  renderSubscribeConfirmationEmail,
  SUBSCRIBE_EMAIL_DEFAULTS,
} from "@/lib/newsletter-email";
import { MAILING_LIST_GROUP } from "@/lib/admin-groups";
import { subscriberGroupsField } from "@/lib/subscriber-groups";
import { rowActionsField, trashForAllDeleteForAdmins } from "@/lib/trash";
import { unsubscribeUrl } from "@/lib/unsubscribe";
import { resolveRecipients, type AudienceDoc } from "@/lib/subscriber-mailer";

/**
 * Mailing-list subscribers. Newsletters (Blogs.ts) and custom emails
 * (Emails.ts) are sent to this list — everyone or a hand-picked set. Website signups land here through
 * the `subscribeToMailingList` server action; the original list was imported
 * from the previous site. No public read access — emails are personal data.
 */
export const Subscribers: CollectionConfig = {
  slug: "subscribers",
  // Soft delete with a Trash tab and Restore (see src/lib/trash.ts). A trashed
  // subscriber receives no emails; signing up again on the website restores
  // them (see subscribeToMailingList in src/lib/actions.ts).
  trash: true,
  labels: { singular: "Subscriber", plural: "Subscribers" },
  access: { delete: trashForAllDeleteForAdmins },
  admin: {
    group: MAILING_LIST_GROUP,
    useAsTitle: "email",
    defaultColumns: ["email", "name", "groups", "source", "rowActions"],
    description:
      "Everyone who receives Newsletters and Custom Emails. Website signups are added automatically. Delete a subscriber to unsubscribe them.",
  },
  endpoints: [
    {
      // POST /api/subscribers/audience: who a newsletter or custom email would
      // go to with these "Send to" settings, for the "Who will receive it"
      // list in the admin (src/components/admin/RecipientsField.tsx). Uses
      // the same lookup as the real send, so the list matches it exactly.
      path: "/audience",
      method: "post",
      handler: async (req) => {
        if (!req.user) return Response.json({ error: "Sign in first." }, { status: 401 });
        const body = ((await req.json?.().catch(() => null)) ?? {}) as AudienceDoc;
        const recipients = await resolveRecipients(
          {
            sendTo: body.sendTo,
            sendToGroups: body.sendToGroups,
            selectedSubscribers: body.selectedSubscribers,
            leaveOut: body.leaveOut,
          },
          req.payload,
        );
        return Response.json(
          { recipients },
          { headers: { "Cache-Control": "private, no-store" } },
        );
      },
    },
  ],
  hooks: {
    afterChange: [
      // Confirmation email for new website signups: affirms the subscription
      // and says what to expect. Subject and copy are editable in the admin
      // ("Subscriber Welcome Email" global). Imported rows (source
      // "site-member" / "contact") never trigger it, and a send failure only
      // logs — it must never break the signup itself.
      async ({ doc, operation, req }) => {
        if (operation !== "create" || doc.source !== "website") return;
        const { payload } = req;
        try {
          const copy = await payload
            .findGlobal({ slug: "subscribe-email" })
            .catch(() => null);
          const unsub = unsubscribeUrl(doc.id, String(doc.email));
          await payload.sendEmail({
            to: doc.email,
            subject:
              (typeof copy?.subject === "string" && copy.subject.trim()) ||
              SUBSCRIBE_EMAIL_DEFAULTS.subject,
            html: renderSubscribeConfirmationEmail({
              name: typeof doc.name === "string" ? doc.name : undefined,
              heading:
                typeof copy?.heading === "string" ? copy.heading : undefined,
              body: typeof copy?.body === "string" ? copy.body : undefined,
              unsubscribeUrl: unsub,
            }),
            headers: {
              "List-Unsubscribe": `<${unsub}>`,
              "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
            },
          });
        } catch (err) {
          payload.logger.error(
            { err },
            `subscribers: failed to send confirmation email to ${doc.email}`,
          );
        }
      },
    ],
  },
  fields: [
    { name: "name", type: "text" },
    { name: "email", type: "email", required: true, unique: true },
    {
      name: "source",
      type: "select",
      defaultValue: "website",
      options: [
        { label: "Website signup", value: "website" },
        { label: "Site Member (imported)", value: "site-member" },
        { label: "Contact (imported)", value: "contact" },
      ],
    },
    subscriberGroupsField,
    rowActionsField,
  ],
};
