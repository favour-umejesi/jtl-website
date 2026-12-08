import type { CollectionConfig } from "payload";
import { MAILING_LIST_GROUP } from "@/lib/admin-groups";
import { rowActionsField, trashForAllDeleteForAdmins } from "@/lib/trash";

/**
 * Files to attach to Newsletters and Custom Emails (any file, not only camp
 * reports): letters, flyers, forms, spreadsheets. Usually uploaded straight
 * from an email's "Attachments" field.
 *
 * Private: only signed-in admin users can open them. Subscribers get them as
 * email attachments, never as public links. Bytes are stored in Neon like
 * media (see neon-media-storage.ts, keyed "email-files/<filename>").
 */
export const EmailFiles: CollectionConfig = {
  slug: "email-files",
  labels: { singular: "Email Attachment", plural: "Email Attachments" },
  // Soft delete with a Trash tab and Restore (see src/lib/trash.ts).
  trash: true,
  admin: {
    group: MAILING_LIST_GROUP,
    useAsTitle: "filename",
    defaultColumns: ["filename", "filesize", "createdAt", "rowActions"],
    description:
      "Files attached to newsletters and custom emails. Only people signed in to the admin can open them here. From the live site, each file must be under 4 MB.",
  },
  access: {
    read: ({ req }) => Boolean(req.user),
    delete: trashForAllDeleteForAdmins,
  },
  upload: {
    mimeTypes: [
      "application/pdf",
      "image/*",
      "text/plain",
      "text/csv",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.ms-powerpoint",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ],
  },
  fields: [rowActionsField],
};
