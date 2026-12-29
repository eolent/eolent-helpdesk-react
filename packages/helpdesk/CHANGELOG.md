# Changelog

## Unreleased

## 0.2.0-alpha.20

**Upgrade from `0.2.0-alpha.19`:** raise `@eolent/helpdesk` to `0.2.0-alpha.20`, and use it with the backend `Eolent.Helpdesk` `0.2.0-alpha.20`. The package is built and tested against the kit `0.2.0-alpha.20` (`@eolent/api-client`, `@eolent/core`, `@eolent/shell`, `@eolent/ui`), one version for all of Eolent (hub ADR 0024); the peer ranges are unchanged.

- Released with every kit release at the kit's version (hub ADR 0024). Merged to the main branch since `0.2.0-alpha.19` and so part of this release, the next two entries:
- The rules page can make a `notify` rule: pick the action, give the team id and the text of the e-mail (the notification never carries the ticket's subject). Rules that notify listed people, and the in-app notification, are not made here yet.
- Mailboxes page (`/helpdesk/mailboxes`, `Helpdesk.Mailboxes.Manage`, in the administration menu): list, add, change, pause or switch on, and remove an IMAP mailbox that support mail is read from. The password is only written. The API description is the backend's with the mailbox operations.
- The lock file follows the kit's `0.2.0-alpha.20`; no other package in it changed (pnpm wrote the peer-dependency suffix of the `@eolent/shell` entry again; it carries no new package).

## 0.2.0-alpha.19

**Upgrade from `0.2.0-alpha.18`:** raise `@eolent/helpdesk` to `0.2.0-alpha.19`, and use it with the backend `Eolent.Helpdesk` `0.2.0-alpha.19`. The package is built and tested against the kit `0.2.0-alpha.19` (`@eolent/api-client`, `@eolent/core`, `@eolent/shell`, `@eolent/ui`), one version for all of Eolent (hub ADR 0024); the peer ranges are unchanged.

- Released with every kit release at the kit's version (hub ADR 0024). What changed in the package since `0.2.0-alpha.18` is listed below.

- An answer on the ticket page sends the ticket's last-message time as the page read it (`seenUntil`); when another message arrived meanwhile the backend refuses with 409 (PRD AS5), the page shows the refusal, reads the conversation again and keeps the text. The API description is the backend's with `seenUntil`.

- A new rule can be made on the rules page (`Helpdesk.Rules.Manage`): a name, an event (created, changed, a support answer, a requester message), the conditions used most (priority, assigned or not, the subject contains, a tag) and one action with its one parameter; the backend checks the whole rule. Time-based rules and rules with several actions are not made here yet.

- The opening hours of a team are edited on the team page (one line per weekday, `HH:mm-HH:mm` intervals separated by commas; `Helpdesk.Teams.Manage` saves, others read); the backend checks them.

- A member marks themselves away or back on the team page (`POST .../teams/{teamId}/actions/set-my-away`, `Helpdesk.Tickets.Update`), without team management; the API description is the backend's with that operation.

- The CRM timeline of the requester on the ticket page (`RequesterTimeline`): a host with the CRM gives `HelpdeskClientProvider` a `timeline` reader (types `TimelineReader`, `TimelineEntry`) and a person with `Crm.Activities.Read` sees what else happened with a lead or person requester; without a reader there is no section, and the package needs no CRM client of its own.
- The lock file follows the kit's `0.2.0-alpha.19`. The published peer ranges of `@eolent/ui` and `@eolent/shell` are unchanged; only the lock's own record of the resolved peer set of `@eolent/ui` under `@eolent/shell` now includes `react-dom` (a detail of how pnpm writes the lock, as it already did for the package's own entry).

## 0.2.0-alpha.18

**Upgrade from `0.2.0-alpha.17`:** raise `@eolent/helpdesk` to `0.2.0-alpha.18`, and use it with the backend `Eolent.Helpdesk` `0.2.0-alpha.18`. The package is built and tested against the kit `0.2.0-alpha.18` (`@eolent/api-client`, `@eolent/core`, `@eolent/shell`, `@eolent/ui`), one version for all of Eolent (hub ADR 0024); the peer ranges are as listed under Changed below.

### Added

- The screens in German, Spanish, French, Italian, Brazilian Portuguese, Polish, Dutch, Slovak, Japanese and Simplified Chinese: lazy files exported as `helpdeskLanguages`, machine drafts that are unreviewed. Register `{ ...helpdeskMessages, ...helpdeskLanguages }` and the catalog loads a language when the person chooses it.

### Changed

- **Breaking:** the peer range of `@eolent/shell` is now `>=0.2.0-alpha.16 <0.3.0`: the first release with the language picker and lazy languages. **Breaking for applications on the kit `0.2.0-alpha.6` to `0.2.0-alpha.15`:** raise the kit to `0.2.0-alpha.16` or later first (this version needs it to install).

- `OptionsPage` (`/helpdesk/options`, `Helpdesk.Options.Manage`): the lists of a tenant (ticket categories, close reasons, status names): rename, deactivate and add values. Exports `OptionsPage`, `manageOptions`, `optionKinds`.

- Knowledge base: the categories (`GET`/`POST /article-categories`) and, on an open article, its published versions (`GET /articles/{articleId}/versions`). Exports `ArticleCategories` and `ArticleVersions`.

### Other changes

- Release workflow: an alpha goes to the npm dist-tag `latest` while no stable version of the package exists, as the kit's workflow does (a placeholder such as `0.0.0-reserve.0` is not stable).

## 0.2.0-alpha.17

**Upgrade from `0.2.0-alpha.14`** (the last release of this package; there were none at alpha.15 and alpha.16): raise `@eolent/helpdesk` together with the kit (`@eolent/*`) and the `Eolent.Helpdesk` backend to `0.2.0-alpha.17`. Everything below is new since `0.2.0-alpha.14`.

- Built against the kit `0.2.0-alpha.17` (it was `0.2.0-alpha.15`); released with every kit release at the kit's version (hub ADR 0024).

- First screen: the ticket inbox (`TicketInboxPage`, route `/helpdesk`) with the tickets of the tenant or of a chosen view, filters by status and priority, and English and Czech texts (HD3).
- The ticket page (`TicketDetail`): facts, status moves, the conversation with the answer and note forms (HD3b).
- The reports page (`ReportsPage`): volume, times, due times, satisfaction, time spent and the backlog now for a range of days (HD3c).
- The requester portal (`PortalPage`): own tickets, a new request, the conversation, an answer and Mark as solved (HD3d).
- The knowledge base (`KnowledgeBasePage`): reader with helpful rating and editor with create, edit, publish and unpublish (HD3e).
- The ticket page gained tags, time entries, links with the rating, and merge and spam with a second click (HD3f).
- Settings screens: teams with members, saved replies, and the list of rules with an on/off switch (HD3g).
- The reports page calls the report operations through the typed client: the backend now declares their query parameters (types regenerated).
- The API types are generated from the golden OpenAPI description of eolent-helpdesk-dotnet at `0.2.0-alpha.17`.
