import type { ComponentType } from "react";
import type { ModuleRegistration } from "@eolent/core";
import { TicketInboxPage } from "./inbox.tsx";
import { KnowledgeBasePage } from "./articles.tsx";
import { PortalPage, requesterPermission } from "./portal.tsx";
import { MailboxesPage, manageMailboxes } from "./mailboxes.tsx";
import { RulesPage, SavedRepliesPage, TeamsPage, manageRules } from "./settings.tsx";
import { OptionsPage, manageOptions } from "./options.tsx";
import { ReportsPage, readReports } from "./reports.tsx";

/** The permission that opens the inbox. */
export const readTickets = "Helpdesk.Tickets.Read";

/**
 * The frontend module of Helpdesk: a route and a menu entry per screen, with the permissions of the backend manifest (`Helpdesk.*`). Register it with `registry.register(helpdeskModule())`, give the shell a `HelpdeskClientProvider`,
 * and register `helpdeskMessages` in the message catalog. The first screen is the ticket inbox; the ticket page, reports, portal and knowledge base follow.
 */
export function helpdeskModule(): ModuleRegistration<ComponentType> {
  return {
    name: "Helpdesk",
    routes: [
      { id: "helpdesk.inbox", path: "/helpdesk", component: TicketInboxPage, permission: readTickets },
      { id: "helpdesk.reports", path: "/helpdesk/reports", component: ReportsPage, permission: readReports },
      {
        id: "helpdesk.portal",
        path: "/helpdesk/portal",
        component: PortalPage,
        permission: requesterPermission,
      },
      { id: "helpdesk.kb", path: "/helpdesk/articles", component: KnowledgeBasePage },
      { id: "helpdesk.teams", path: "/helpdesk/teams", component: TeamsPage, permission: "Helpdesk.Teams" },
      {
        id: "helpdesk.replies",
        path: "/helpdesk/replies",
        component: SavedRepliesPage,
        permission: readTickets,
      },
      { id: "helpdesk.rules", path: "/helpdesk/rules", component: RulesPage, permission: manageRules },
      {
        id: "helpdesk.mailboxes",
        path: "/helpdesk/mailboxes",
        component: MailboxesPage,
        permission: manageMailboxes,
      },
      {
        id: "helpdesk.options",
        path: "/helpdesk/options",
        component: OptionsPage,
        permission: manageOptions,
      },
    ],
    menu: [
      {
        id: "helpdesk.menu.inbox",
        label: "helpdesk.menu.inbox",
        route: "helpdesk.inbox",
        order: 20,
        permission: readTickets,
      },
      {
        id: "helpdesk.menu.reports",
        label: "helpdesk.menu.reports",
        route: "helpdesk.reports",
        order: 21,
        permission: readReports,
      },
      {
        id: "helpdesk.menu.portal",
        label: "helpdesk.menu.portal",
        route: "helpdesk.portal",
        order: 19,
        permission: requesterPermission,
      },
      { id: "helpdesk.menu.kb", label: "helpdesk.menu.kb", route: "helpdesk.kb", order: 22 },
      {
        id: "helpdesk.menu.teams",
        label: "helpdesk.menu.teams",
        route: "helpdesk.teams",
        order: 60,
        group: "administration",
        permission: "Helpdesk.Teams",
      },
      {
        id: "helpdesk.menu.replies",
        label: "helpdesk.menu.replies",
        route: "helpdesk.replies",
        order: 61,
        group: "administration",
        permission: readTickets,
      },
      {
        id: "helpdesk.menu.rules",
        label: "helpdesk.menu.rules",
        route: "helpdesk.rules",
        order: 62,
        group: "administration",
        permission: manageRules,
      },
      {
        id: "helpdesk.menu.mailboxes",
        label: "helpdesk.menu.mailboxes",
        route: "helpdesk.mailboxes",
        order: 63,
        group: "administration",
        permission: manageMailboxes,
      },
      {
        id: "helpdesk.menu.options",
        label: "helpdesk.menu.options",
        route: "helpdesk.options",
        order: 64,
        group: "administration",
        permission: manageOptions,
      },
    ],
  };
}
