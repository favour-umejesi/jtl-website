import type { Field } from "payload";

/**
 * Labels that sort subscribers into groups (e.g. Donors), so a newsletter or
 * custom email can go to just one group. A subscriber can be in any number of
 * groups; edit them on the subscriber's page or filter the Subscribers list by
 * "Groups". To add a new group, add an option here.
 */
export const SUBSCRIBER_GROUPS = [{ label: "Donor", value: "donor" }];

/** "Send to" options that use the Groups picker. */
const usesGroups = (sendTo: unknown) => sendTo === "groups" || sendTo === "allExcept";

/** The `groups` field on a subscriber. */
export const subscriberGroupsField: Field = {
  name: "groups",
  label: "Groups",
  type: "select",
  hasMany: true,
  options: SUBSCRIBER_GROUPS,
  admin: {
    description: "Labels such as Donor. Used to send an email to just one group.",
  },
};

/**
 * The "Send to" audience fields shared by Newsletters and Custom Emails:
 * everyone, one or more groups, everyone except one or more groups (e.g.
 * everyone who isn't a donor), or hand-picked subscribers. `show` adds an
 * extra condition (Newsletters hide them when "Send to subscribers" is off).
 */
export function audienceFields(
  show: (data: Record<string, unknown>) => boolean = () => true,
): Field[] {
  return [
    {
      name: "sendTo",
      label: "Send to",
      type: "radio",
      defaultValue: "all",
      options: [
        { label: "All subscribers", value: "all" },
        { label: "Subscribers in a group (e.g. Donors)", value: "groups" },
        { label: "Everyone except a group (e.g. everyone but Donors)", value: "allExcept" },
        { label: "Only selected subscribers", value: "selected" },
      ],
      admin: { position: "sidebar", condition: (data) => show(data) },
    },
    {
      name: "sendToGroups",
      label: "Groups",
      type: "select",
      hasMany: true,
      options: SUBSCRIBER_GROUPS,
      validate: (value: unknown, { siblingData }: { siblingData: unknown }) =>
        !show(siblingData as Record<string, unknown>) ||
        !usesGroups((siblingData as { sendTo?: string })?.sendTo) ||
        (Array.isArray(value) && value.length > 0) ||
        "Pick at least one group, or choose another “Send to” option.",
      admin: {
        position: "sidebar",
        condition: (data) => show(data) && usesGroups(data?.sendTo),
        description:
          "“In a group”: everyone in these groups receives it. “Everyone except”: everyone in these groups is left out, and all other subscribers receive it.",
      },
    },
    {
      name: "selectedSubscribers",
      type: "relationship",
      relationTo: "subscribers",
      hasMany: true,
      validate: (value: unknown, { siblingData }: { siblingData: unknown }) =>
        !show(siblingData as Record<string, unknown>) ||
        (siblingData as { sendTo?: string })?.sendTo !== "selected" ||
        (Array.isArray(value) && value.length > 0) ||
        "Pick at least one subscriber, or choose another “Send to” option.",
      admin: {
        position: "sidebar",
        condition: (data) => show(data) && data?.sendTo === "selected",
        description: "Choose who receives it.",
      },
    },
    {
      // Filled by the "Remove" buttons in the list below, or picked here.
      name: "leaveOut",
      label: "Leave out",
      type: "relationship",
      relationTo: "subscribers",
      hasMany: true,
      admin: {
        position: "sidebar",
        condition: (data) => show(data) && data?.sendTo !== "selected",
        description:
          "People who won’t receive it, even though they’re in the audience above. Click × to put someone back.",
      },
    },
    {
      // "Who will receive it": the full list, with a Remove button each.
      name: "recipients",
      type: "ui",
      admin: {
        position: "sidebar",
        disableListColumn: true,
        condition: (data) => show(data),
        components: {
          Field: "/components/admin/RecipientsField#RecipientsField",
        },
      },
    },
  ];
}
