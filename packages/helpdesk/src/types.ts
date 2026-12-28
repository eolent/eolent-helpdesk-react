import type { HelpdeskPaths } from "./api.ts";

type JsonBody<Op> = Op extends { responses: { 200: { content: { "application/json": infer B } } } }
  ? B
  : never;

/** A ticket as the API shows it in a list and on its page. */
export type TicketResponse = JsonBody<HelpdeskPaths["/api/v1/helpdesk/tickets"]["get"]>["items"][number];
/** A view: a saved ticket filter, built in or defined by the tenant. */
export type ViewResponse = JsonBody<HelpdeskPaths["/api/v1/helpdesk/views"]["get"]>["items"][number];

/** The six fixed status codes of a ticket, in the order of its life. */
export const ticketStatuses = [
  "new",
  "open",
  "waitingForRequester",
  "waitingForThirdParty",
  "solved",
  "closed",
] as const;
/** The priorities a ticket can have. */
export const ticketPriorities = ["low", "normal", "high", "urgent"] as const;

/** A message of a ticket's conversation: a public answer or an internal note. */
export type MessageResponse = JsonBody<
  HelpdeskPaths["/api/v1/helpdesk/tickets/{ticketId}/messages"]["get"]
>["items"][number];

/** The reports of `GET /api/v1/helpdesk/reports/<name>`, as their operations answer. */
export type VolumeReport = JsonBody<HelpdeskPaths["/api/v1/helpdesk/reports/volume"]["get"]>;
export type TimesReport = JsonBody<HelpdeskPaths["/api/v1/helpdesk/reports/times"]["get"]>;
export type DueReport = JsonBody<HelpdeskPaths["/api/v1/helpdesk/reports/due"]["get"]>;
export type SatisfactionReport = JsonBody<HelpdeskPaths["/api/v1/helpdesk/reports/satisfaction"]["get"]>;
export type TimeReport = JsonBody<HelpdeskPaths["/api/v1/helpdesk/reports/time"]["get"]>;
export type BacklogReport = JsonBody<HelpdeskPaths["/api/v1/helpdesk/reports/backlog"]["get"]>;

/** A ticket as its requester sees it in the portal: no assignee, team, priority or times. */
export type PortalTicketResponse = JsonBody<
  HelpdeskPaths["/api/v1/helpdesk/portal/tickets/{ticketId}"]["get"]
>;
/** A message of a portal ticket: public messages only. */
export type PortalMessageResponse = JsonBody<
  HelpdeskPaths["/api/v1/helpdesk/portal/tickets/{ticketId}/messages"]["get"]
>["items"][number];

/** An article of the knowledge base as the API shows it (the working copy for an editor, the published text for a reader). */
export type ArticleResponse = JsonBody<HelpdeskPaths["/api/v1/helpdesk/articles"]["get"]>["items"][number];
/** Who may read an article. */
export const articleVisibilities = ["internal", "signedIn", "public"] as const;

/** A team: its default priority, business-hours calendar and members. */
export type TeamResponse = JsonBody<HelpdeskPaths["/api/v1/helpdesk/teams"]["get"]>["items"][number];
/** A saved reply: a named template of the CRM that agents insert into an answer. */
export type SavedReplyResponse = JsonBody<
  HelpdeskPaths["/api/v1/helpdesk/saved-replies"]["get"]
>["items"][number];
/** A trigger or time rule as the API shows it. */
export type TriggerResponse = JsonBody<HelpdeskPaths["/api/v1/helpdesk/triggers"]["get"]>["items"][number];
/** An IMAP mailbox that support mail is read from; the password is never part of it. */
export type MailboxResponse = JsonBody<HelpdeskPaths["/api/v1/helpdesk/mailboxes"]["get"]>["items"][number];
