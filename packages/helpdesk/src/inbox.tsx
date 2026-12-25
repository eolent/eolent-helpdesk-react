import { useCallback, useMemo } from "react";
import type { ReactNode } from "react";
import { ListPage, RecordLink, pageParameters, useSearchState, useT } from "@eolent/shell";
import { useResource } from "@eolent/shell/data";
import { Badge, Select } from "@eolent/ui";
import type { GridColumn } from "@eolent/ui";
import type { HelpdeskSortableProperties } from "./api.ts";
import { useClient } from "./client.tsx";
import { useDateTime } from "./format.ts";
import { TicketDetail } from "./ticket.tsx";
import { ticketStatuses } from "./types.ts";
import type { TicketResponse } from "./types.ts";

type TicketsPath = "/api/v1/helpdesk/tickets";
const sortable: readonly HelpdeskSortableProperties[TicketsPath][] = ["createdAt"];
const filterable = ["status", "priority"] as const;
const allViews = "all";

/** The ticket inbox (`/helpdesk`): the tickets of a view as a filtered, searchable list. The view is chosen in the address (`?view=<id>`); without one every ticket is listed. */
export function TicketInboxPage(): ReactNode {
  const t = useT();
  const dateTime = useDateTime();
  const client = useClient();
  const [{ view }, setSearch] = useSearchState({ view: allViews });
  const views = useResource((signal) => client.get("/api/v1/helpdesk/views", { signal }), [client]);
  const viewList = views.result.state === "done" ? views.result.value.items : [];
  const columns = useCallback(
    (open: (id: string) => void): readonly GridColumn<TicketResponse>[] => [
      { id: "number", header: t("helpdesk.field.number"), hideable: false, cell: (ticket) => ticket.number },
      {
        id: "subject",
        header: t("helpdesk.field.subject"),
        hideable: false,
        cell: (ticket) => (
          <RecordLink
            base="/helpdesk"
            id={ticket.id}
            variant="ghost"
            size="sm"
            onSelect={() => {
              open(ticket.id);
            }}
          >
            {ticket.subject}
          </RecordLink>
        ),
        value: (ticket) => ticket.subject,
      },
      {
        id: "status",
        header: t("helpdesk.field.status"),
        filter: {
          kind: "select",
          options: ticketStatuses.map((status) => ({ value: status, label: t(`helpdesk.status.${status}`) })),
        },
        cell: (ticket) => <Badge>{t(`helpdesk.status.${ticket.status}`)}</Badge>,
        value: (ticket) => ticket.status,
      },
      {
        id: "priority",
        header: t("helpdesk.field.priority"),
        cell: (ticket) => t(`helpdesk.priority.${ticket.priority}`),
        value: (ticket) => ticket.priority,
      },
      {
        id: "lastMessageAt",
        header: t("helpdesk.field.lastMessageAt"),
        cell: (ticket) => dateTime(ticket.lastMessageAt),
        value: (ticket) => ticket.lastMessageAt,
      },
      {
        id: "createdAt",
        header: t("helpdesk.field.createdAt"),
        sortable: true,
        cell: (ticket) => dateTime(ticket.createdAt),
        value: (ticket) => ticket.createdAt,
      },
    ],
    [t, dateTime],
  );
  const choices = useMemo(
    () => [
      { id: allViews, name: t("helpdesk.view.builtIn.all") },
      ...viewList.map((item) => ({ id: item.id, name: item.name })),
    ],
    [t, viewList],
  );
  return (
    <ListPage<TicketResponse, HelpdeskSortableProperties[TicketsPath], (typeof filterable)[number]>
      title={t("helpdesk.inbox.title")}
      description={t("helpdesk.inbox.description")}
      sortable={sortable}
      filterable={filterable}
      base="/helpdesk"
      deps={[client, view]}
      load={(query, signal) =>
        view === allViews
          ? client.get("/api/v1/helpdesk/tickets", {
              query: pageParameters(query, 25),
              sort: query.sort,
              filter: query.filter,
              signal,
            })
          : client.get("/api/v1/helpdesk/views/{viewId}/tickets", {
              path: { viewId: view },
              signal,
            })
      }
      columns={columns}
      getRowId={(ticket) => ticket.id}
      empty={{ none: t("helpdesk.inbox.none") }}
      toolbar={
        <Select
          aria-label={t("helpdesk.inbox.view")}
          value={view}
          onChange={(event) => {
            setSearch({ view: event.target.value });
          }}
        >
          {choices.map((choice) => (
            <option key={choice.id} value={choice.id}>
              {choice.name}
            </option>
          ))}
        </Select>
      }
      detail={(id, close, page) => <TicketDetail id={id} onChanged={page.reload} onClose={close} />}
    />
  );
}
