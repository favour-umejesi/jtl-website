import type { Field } from "payload";

/**
 * Labels that sort subscribers into groups (e.g. Donors), so a newsletter or
 * custom email can go to just one group. A subscriber can be in any number of
 * groups; edit them on the subscriber's page or filter the Subscribers list by
 * "Groups". To add a new group, add an option here.
 */
export const SUBSCRIBER_GROUPS = [{ label: "Donor", value: "donor" }];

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
 * everyone, one or more groups, or hand-picked subscribers. `show` adds an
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
        (siblingData as { sendTo?: string })?.sendTo !== "groups" ||
        (Array.isArray(value) && value.length > 0) ||
        "Pick at least one group, or choose another “Send to” option.",
      admin: {
        position: "sidebar",
        condition: (data) => show(data) && data?.sendTo === "groups",
        description: "Everyone labelled with any of these groups receives it.",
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
  ];
}
