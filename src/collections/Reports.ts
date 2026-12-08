import type { CollectionConfig } from "payload";
import {
  publicReadExceptTrash,
  rowActionsField,
  trashForAllDeleteForAdmins,
} from "@/lib/trash";

/** Blank, or a full https:// web address. */
const httpsLink = (value: unknown) => {
  if (typeof value !== "string" || !value.trim()) return true;
  try {
    return new URL(value.trim()).protocol === "https:"
      ? true
      : "Paste the full link, starting with https://";
  } catch {
    return "Paste the full link, starting with https://";
  }
};

/** "MathLove Camp 2026" -> "mathlove-camp-2026" */
const slugify = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/**
 * Camp reports. Each one has its own page at /reports/<slug>: a short article
 * about the camp, then the report's pages in a scrollable strip with a
 * "View PDF" link. /reports lists them, newest first.
 *
 * PDF bytes are stored in Neon like media (see neon-media-storage.ts, keyed
 * "reports/<filename>"). A report whose file isn't in the database is served
 * from the git-tracked public/reports folder instead — that's how the
 * MathLove 2026 report is stored, so its 8 MB PDF comes from the CDN.
 */
export const Reports: CollectionConfig = {
  slug: "reports",
  labels: { singular: "Camp Report", plural: "Camp Reports" },
  // Soft delete with a Trash tab and Restore (see src/lib/trash.ts).
  trash: true,
  access: { read: publicReadExceptTrash, delete: trashForAllDeleteForAdmins },
  defaultSort: "-year",
  admin: {
    useAsTitle: "title",
    defaultColumns: ["title", "year", "publishedDate", "filename", "rowActions"],
    description:
      "Each camp report gets its own page on the website. Upload the report as a PDF (under 10 MB; from the live site, under 4 MB). Export from Canva or Google Docs as “PDF Standard” to keep it small.",
  },
  upload: { mimeTypes: ["application/pdf"] },
  fields: [
    {
      name: "title",
      type: "text",
      required: true,
      admin: { description: "e.g. JTL MathLove Camp 2026 Report" },
    },
    {
      name: "slug",
      label: "Web address (slug)",
      type: "text",
      // Not `required` (see Posts.ts): the hook fills a blank box from the title.
      unique: true,
      hooks: {
        beforeValidate: [
          ({ data, value }) => {
            const source =
              typeof value === "string" && value.trim() ? value : data?.title;
            return typeof source === "string" ? slugify(source) : value;
          },
        ],
      },
      admin: {
        description:
          "The end of the report’s link, e.g. mathlove-camp-2026. Leave blank to create it from the title. Do not change it after publishing or shared links will break.",
      },
    },
    {
      type: "row",
      fields: [
        {
          name: "year",
          type: "number",
          required: true,
          admin: { description: "Reports are listed newest year first." },
        },
        {
          name: "publishedDate",
          label: "Published on",
          type: "date",
          defaultValue: () => new Date().toISOString(),
          admin: {
            description: "Shown above the title.",
            date: { pickerAppearance: "dayOnly", displayFormat: "MMMM d, yyyy" },
          },
        },
      ],
    },
    {
      type: "row",
      fields: [
        { name: "dates", label: "Camp dates", type: "text", admin: { description: "e.g. August 3–28, 2026" } },
        { name: "location", type: "text", admin: { description: "e.g. Kwali, Abuja" } },
      ],
    },
    {
      name: "summary",
      type: "textarea",
      admin: { description: "Two or three sentences for the report’s card on the Camp Reports page." },
    },
    {
      name: "image",
      label: "Main image",
      type: "upload",
      relationTo: "media",
      admin: {
        description: "Wide photo at the top of the report’s page. It is shown whole, never cropped.",
      },
    },
    {
      name: "imageCaption",
      label: "Image caption",
      type: "textarea",
      admin: { description: "Under the main image. A good place for the camp’s key numbers." },
    },
    {
      name: "writer",
      label: "Written by",
      type: "relationship",
      relationTo: "team-members",
      admin: {
        description:
          "Choose from Team Members. Shown with their photo beside the main image, and as the author (with their job title) beside the article.",
      },
    },
    {
      name: "tags",
      type: "text",
      hasMany: true,
      admin: { description: "Short topic labels, e.g. Camps, Scholarships." },
    },
    {
      type: "row",
      fields: [
        {
          name: "instagramUrl",
          label: "Instagram post link",
          type: "text",
          validate: httpsLink,
          admin: { description: "Optional. Shows an Instagram icon beside the main image." },
        },
        {
          name: "linkedinUrl",
          label: "LinkedIn post link",
          type: "text",
          validate: httpsLink,
          admin: { description: "Optional. Shows a LinkedIn icon beside the main image." },
        },
      ],
    },
    {
      name: "deck",
      label: "Introduction",
      type: "textarea",
      admin: { description: "One or two sentences beside the main image." },
    },
    {
      // No longer shown: the writer now appears as the author beside the
      // article. Hidden, kept so the database column needs no migration.
      name: "founder",
      type: "relationship",
      relationTo: "team-members",
      admin: { hidden: true },
    },
    {
      name: "bodyHeading",
      label: "Article heading",
      type: "text",
      admin: { description: "e.g. Making math meaningful" },
    },
    { name: "body", label: "Article", type: "richText" },
    {
      name: "relatedPost",
      label: "Related news article",
      type: "relationship",
      relationTo: "posts",
      admin: { description: "Linked beside the article." },
    },
    {
      name: "cover",
      label: "Cover image",
      type: "upload",
      relationTo: "media",
      admin: {
        description: "A picture of the report’s first page, shown while the pages load.",
      },
    },
    {
      // Key numbers from the first version of the Reports page; the numbers
      // now go in the image caption. Hidden, kept so existing rows don't
      // need a migration.
      name: "highlights",
      type: "array",
      maxRows: 4,
      admin: { hidden: true },
      fields: [
        { name: "value", type: "text", required: true },
        { name: "label", type: "text", required: true },
      ],
    },
    rowActionsField,
  ],
};
