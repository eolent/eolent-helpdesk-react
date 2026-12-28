# @eolent/helpdesk

The screens of the Helpdesk module: the ticket inbox with its views. The ticket page, reports, the requester portal and the knowledge base follow. It is a frontend module for the Eolent shell: routes, menu entries, the permissions of the backend manifest, and texts in English and Czech.

An add-on module of [Eolent](https://github.com/eolent/eolent), the open-source modular framework for multi-tenant business applications (hub ADR 0013). It is released from its own repository, together with the .NET module of the same name ([eolent-helpdesk-dotnet](https://github.com/eolent/eolent-helpdesk-dotnet)) and with the same version. It is built on the kit (`@eolent/api-client`, `@eolent/core`, `@eolent/shell`, `@eolent/ui`), which it takes as peer dependencies at the same minor version: `0.2.x` of this package works with a `0.2` kit and a `0.2` backend.

```bash
npm install @eolent/helpdesk
```

The backend needs the Helpdesk module (`Eolent.Helpdesk` on nuget.org).

```tsx
import {
  createHelpdeskClient,
  HelpdeskClientProvider,
  helpdeskMessages,
  helpdeskModule,
} from "@eolent/helpdesk";

const helpdeskClient = createHelpdeskClient({
  baseUrl: "https://api.example.com",
  getToken: () => session.getToken(),
}); // the options of createClient of @eolent/api-client
registry.register(helpdeskModule());
catalog.register("helpdesk", { ...helpdeskMessages, ...helpdeskLanguages });
// <HelpdeskClientProvider client={helpdeskClient}> around the shell
```

## How it appears in an application

The module does not render a page of its own. An Eolent application's web project draws one shell, `Shell` of `@eolent/shell`: the header, the menu, and the page of the current address. A frontend module hands the shell a description of its screens.

1. **The backend has the module.** The application's host references `Eolent.Helpdesk` and adds the module, so the API serves its operations and its permissions exist.
2. **Install the package** in the web project: `npm install @eolent/helpdesk` (the kit is already there).
3. **Register it** in `src/modules/index.ts`: `registry.register(helpdeskModule())` and `catalog.register("helpdesk", { ...helpdeskMessages, ...helpdeskLanguages })`.
4. **Give it its client** in `src/App.tsx`: wrap the `<Shell>` in `<HelpdeskClientProvider client={createHelpdeskClient(options)}>`, with the same options (`baseUrl`, `getToken`) as the application's own client.

## API

### `@eolent/helpdesk`

- `createHelpdeskClient` (function): Creates the client of a backend with the Helpdesk module; the options are those of `createClient` of `@eolent/api-client`.
- `HelpdeskClient` (type): The typed client, generated from `openapi/helpdesk.v1.json`.
- `HelpdeskComponents` (type): The schemas of the OpenAPI description.
- `HelpdeskFilterableProperties` (type): The properties each list can be filtered by (`x-eolent-filterable`).
- `HelpdeskSortableProperties` (type): The properties each list can be sorted by (`x-eolent-sortable`).
- `HelpdeskOperations` (type): The operations of the OpenAPI description.
- `HelpdeskPaths` (type): The paths of the OpenAPI description.
- `HelpdeskClientProvider` (function): Gives the screens of the module the client of the backend, and optionally `personName` (reads a person's display name by id; without it people are shown by a short id) and `currentUserId` (the signed-in person in the module's terms).
- `TimelineReader` (type): The function a host gives as `timeline` to `HelpdeskClientProvider`: `(record: { kind: "lead" | "person"; id }, signal) => Promise<readonly TimelineEntry[]>`, newest first; a host with the CRM answers it from `GET /api/v1/crm/timeline?filter[record]=<kind>:<id>`. Without it the ticket page has no timeline.
- `TimelineEntry` (type): One line of that timeline: `id`, `at`, `kind` and `subject` (for a ticket message the ticket number and the direction, never the text).
- `PersonNameReader` (type): The function a host gives as `personName`: `(id, signal) => Promise<string>`; each id is read once.
- `MissingClientError` (class): Thrown when a screen is used without its `HelpdeskClientProvider`.
- `useClient` (function): The client of the nearest provider.
- `TicketInboxPage` (function): The ticket inbox: a filtered list of tickets (`GET /api/v1/helpdesk/tickets`, filters by status and priority, sorted by creation) or, when a view is chosen in the address (`?view=<id>`), the tickets of that view (`GET /api/v1/helpdesk/views/{viewId}/tickets`, the first page). Route `/helpdesk`, permission `Helpdesk.Tickets.Read`.
- `TicketDetail` (function): The open ticket (`/helpdesk/<id>`, opened from the inbox): subject and priority editable (`PATCH` with `If-Match`), moves to open, waiting and solved (`set-status`), and the conversation: the messages (`GET .../messages`) with an answer form (`Helpdesk.Tickets.Reply`) and a note form (`Helpdesk.Tickets.Update`). A closed ticket takes no change. Props: `id`, `onChanged`, `onClose`.
- `ReportsPage` (function): The reports (`GET /api/v1/helpdesk/reports/{volume,times,due,satisfaction,time,backlog}`) for one range of days (default the last 30 days): volume, response and resolution times in minutes, due times, ratings, time spent and the tickets open now; a report that hit its row limit says so. Route `/helpdesk/reports`, permission `Helpdesk.Reports.Read`.
- `readReports` (value): The permission `Helpdesk.Reports.Read` of the reports page.
- `VolumeReport` (type): The volume report.
- `TimesReport` (type): The response and resolution times report.
- `DueReport` (type): The due times report.
- `SatisfactionReport` (type): The ratings report.
- `TimeReport` (type): The time spent report.
- `BacklogReport` (type): The backlog report.
- `PortalPage` (function): The requester's portal: the caller's own tickets (`GET /api/v1/helpdesk/portal/tickets`), a form to open one, and the open ticket (`?ticket=<id>`) with its public messages, an answer form and Mark as solved (`If-Match`). It uses only the `Portal*` shapes. Route `/helpdesk/portal`, permission `Helpdesk.Requester`.
- `requesterPermission` (value): The permission `Helpdesk.Requester` of the portal.
- `PortalTicketResponse` (type): A ticket as its requester sees it.
- `PortalMessageResponse` (type): A public message of a portal ticket.
- `KnowledgeBasePage` (function): The knowledge base (`GET /api/v1/helpdesk/articles`): the articles the caller may read; opening one (`?article=<id>`) shows it, with Was this helpful? for a published article (`actions/rate`). With `Helpdesk.Articles.Manage` it also creates articles and edits, publishes and unpublishes them (`If-Match`). Route `/helpdesk/articles`, no permission: the backend decides what each caller sees.
- `ArticleCategories` (function): The categories of the knowledge base (`GET /api/v1/helpdesk/article-categories`); with `Helpdesk.Articles.Manage` it adds one with its name in one language (`POST`). Shown on the knowledge base page.
- `ArticleVersions` (function): The published versions of an article, newest first (`GET /api/v1/helpdesk/articles/{articleId}/versions`), for those with `Helpdesk.Articles.Manage`. Shown under an open article.
- `manageArticles` (value): The permission `Helpdesk.Articles.Manage` of the editor.
- `articleVisibilities` (value): The visibility codes of an article.
- `ArticleResponse` (type): An article as the API shows it.
- `TicketTags` (function): The tags of a ticket (`GET`, `POST` and `DELETE .../tags`): shown, added by a form, removed one by one; `canChange` says whether the caller may change them.
- `TicketTime` (function): The time entries of a ticket (`GET` and `POST .../time-entries`) with a form that logs minutes for today; `canChange` as above.
- `RequesterTimeline` (function): The CRM timeline of a lead or person requester on the ticket page (`Crm.Activities.Read`), read through the host's `timeline` reader.
- `TicketLinks` (function): The links of a ticket (`GET .../links`, read only) and its rating when the requester gave one (`GET .../rating`).
- `TicketModeration` (function): Merge into another ticket by id (`Helpdesk.Tickets.Merge`) and mark as spam, each with a second click to confirm; `canMerge`, `canMarkSpam` and `onChanged` are its props.
- `TeamsPage` (function): The teams (`/helpdesk/teams`, `Helpdesk.Teams`): create, edit name, default priority, calendar (country code) and time zone, switch active, and the members with add, remove and the away switch (`Helpdesk.Teams.Manage`). Opening hours are not edited yet.
- `SavedRepliesPage` (function): The saved replies (`/helpdesk/replies`): create, rename, link another CRM template, switch active (`Helpdesk.Replies.Manage`).
- `RulesPage` (function): The triggers and time rules (`/helpdesk/rules`, `Helpdesk.Rules.Manage`): event, state, the reason a rule was switched off, and switching one on or off. Conditions and actions of an existing rule are edited through the API; a new rule (name, event, the common conditions, one action) is made on the page.
- `MailboxesPage` (function): The IMAP mailboxes that support mail is read from (`/helpdesk/mailboxes`, `Helpdesk.Mailboxes.Manage`): a list with each one's state (active, paused, failed), a form to add one, and for one mailbox its server, folders and last read, with change, pause or switch on, and removal. The password is only written, never shown; a new server, user name or password starts reading again from the end of each folder, and the page says so.
- `manageMailboxes` (constant): The permission that manages the mailboxes.
- `OptionsPage` (function): The lists of a tenant (`/helpdesk/options`, `Helpdesk.Options.Manage`, `?kind=`): ticket categories, close reasons and the names of the six statuses (`GET /options/{kind}`); renames a value, deactivates one (not a status) and adds one (`PATCH /option-values/{optionId}` with `If-Match`, `POST /options/{kind}`). Only the active values are listed.
- `manageOptions` (const): the permission `Helpdesk.Options.Manage`.
- `optionKinds` (const): the list kinds the page edits.
- `manageTeams` (value): The permission `Helpdesk.Teams.Manage`.
- `manageReplies` (value): The permission `Helpdesk.Replies.Manage`.
- `manageRules` (value): The permission `Helpdesk.Rules.Manage`.
- `TeamResponse` (type): A team as the API shows it.
- `SavedReplyResponse` (type): A saved reply.
- `TriggerResponse` (type): A trigger or time rule.
- `readTickets` (value): The permission `Helpdesk.Tickets.Read` of the inbox.
- `ticketStatuses` (value): The six fixed status codes of a ticket.
- `ticketPriorities` (value): The priority codes of a ticket.
- `TicketResponse` (type): A ticket as the API shows it.
- `MessageResponse` (type): A message of a ticket: an answer or an internal note.
- `ViewResponse` (type): A view (a saved ticket filter) as the API shows it.
- `helpdeskLanguages` (value): The other languages of the Helpdesk screens, one lazy file each (German, Spanish, French, Italian, Brazilian Portuguese, Polish, Dutch, Slovak, Japanese, Simplified Chinese; machine drafts, unreviewed): register with `catalog.register("helpdesk", { ...helpdeskMessages, ...helpdeskLanguages })` and the catalog loads a language when the person chooses it. Needs `@eolent/shell` 0.2.0-alpha.16 or later.
- `helpdeskMessages` (value): The texts of the screens, English and Czech; every key starts with `helpdesk.`.
- `helpdeskModule` (function): The frontend module for the registry of the shell: routes, menu entries and permissions.

Licence: Apache-2.0.
