import type { ComponentType } from "react";
import type { ModuleRegistration } from "@eolent/core";
import { TicketInboxPage } from "./inbox.tsx";
import { KnowledgeBasePage } from "./articles.tsx";
import { PortalPage, requesterPermission } from "./portal.tsx";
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
    ],
  };
}
