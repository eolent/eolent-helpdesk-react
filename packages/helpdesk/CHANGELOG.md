# Changelog

## Unreleased

- First screen: the ticket inbox (`TicketInboxPage`, route `/helpdesk`) with the tickets of the tenant or of a chosen view, filters by status and priority, and English and Czech texts (HD3).
- The ticket page (`TicketDetail`): facts, status moves, the conversation with the answer and note forms (HD3b).
- The reports page (`ReportsPage`): volume, times, due times, satisfaction, time spent and the backlog now for a range of days (HD3c).
- The requester portal (`PortalPage`): own tickets, a new request, the conversation, an answer and Mark as solved (HD3d).
- The knowledge base (`KnowledgeBasePage`): reader with helpful rating and editor with create, edit, publish and unpublish (HD3e).
- The ticket page gained tags, time entries, links with the rating, and merge and spam with a second click (HD3f).
- Settings screens: teams with members, saved replies, and the list of rules with an on/off switch (HD3g).
- The reports page calls the report operations through the typed client: the backend now declares their query parameters (types regenerated).
- The API types are generated from the golden OpenAPI description of eolent-helpdesk-dotnet at `0.2.0-alpha.14`.
