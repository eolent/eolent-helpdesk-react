import { useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import { Allowed, useAccess } from "@eolent/core/react";
import { ProblemAlert, RecordSection, useT } from "@eolent/shell";
import { useChange, useResource } from "@eolent/shell/data";
import { Fields, FormActions } from "@eolent/shell/forms";
import type { FieldSpec, Values } from "@eolent/shell/forms";
import { Badge, Button, Spinner, Stack, Text } from "@eolent/ui";
import { useClient, useTimelineReader } from "./client.tsx";
import { RequesterTimeline, TicketLinks, TicketModeration, TicketTags, TicketTime } from "./ticket-parts.tsx";
import { useDateTime } from "./format.ts";
import { ticketPriorities } from "./types.ts";
import type { MessageResponse, TicketResponse, ticketStatuses } from "./types.ts";

/** The open ticket (`/helpdesk/<id>`): its facts (subject and priority editable), the moves between statuses and the conversation with the reply and note forms. The CRM timeline of a lead or person requester is shown when the host gave a `timeline` reader to the provider. */
export function TicketDetail(props: {
  readonly id: string;
  readonly onChanged: () => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const timeline = useTimelineReader();
  const move = (target: (typeof ticketStatuses)[number]) => ({
    id: `status-${target}`,
    label: t("helpdesk.action.moveTo", { status: t(`helpdesk.status.${target}`) }),
    permission: "Helpdesk.Tickets.Update",
    shown: (ticket: TicketResponse) =>
      ticket.status !== "closed" && ticket.status !== target && target !== "new" && target !== "closed",
    success: null,
    run: (ticket: TicketResponse, key: string) =>
      client.post("/api/v1/helpdesk/tickets/{ticketId}/actions/set-status", {
        path: { ticketId: ticket.id },
        body: { status: target },
        headers: { "If-Match": ifMatch(ticket), "Idempotency-Key": key },
      }),
  });
  return (
    <RecordSection<TicketResponse>
      key={props.id}
      load={(signal) =>
        client.get("/api/v1/helpdesk/tickets/{ticketId}", { path: { ticketId: props.id }, signal })
      }
      title={(ticket) => `#${String(ticket.number)} ${ticket.subject}`}
      stateField="status"
      fields={[
        { name: "subject", label: t("helpdesk.field.subject"), maxLength: 200 },
        {
          name: "priority",
          label: t("helpdesk.field.priority"),
          type: "select",
          options: ticketPriorities.map((priority) => ({
            value: priority,
            label: t(`helpdesk.priority.${priority}`),
          })),
        },
        { name: "status", label: t("helpdesk.field.status"), readOnly: true, display: "badge" },
      ]}
      actions={[move("open"), move("waitingForRequester"), move("waitingForThirdParty"), move("solved")]}
      update={{
        permission: "Helpdesk.Tickets.Update",
        shown: (ticket) => ticket.status !== "closed",
        save: (ticket, changes) =>
          client.patch("/api/v1/helpdesk/tickets/{ticketId}", {
            path: { ticketId: ticket.id },
            body: changes,
            headers: { "If-Match": ifMatch(ticket) },
          }),
      }}
      related={[
        {
          id: "conversation",
          title: t("helpdesk.conversation.title"),
          permission: "Helpdesk.Tickets.Read",
          render: (ticket, changed) => <Conversation ticket={ticket} onChanged={changed} />,
        },
        {
          id: "tags",
          title: t("helpdesk.tags.title"),
          permission: "Helpdesk.Tickets.Read",
          render: (ticket) => <AllowedTags ticket={ticket} />,
        },
        {
          id: "time",
          title: t("helpdesk.time.title"),
          permission: "Helpdesk.Tickets.Read",
          render: (ticket) => <AllowedTime ticket={ticket} />,
        },
        {
          id: "links",
          title: t("helpdesk.links.title"),
          permission: "Helpdesk.Tickets.Read",
          render: (ticket) => <TicketLinks ticket={ticket} />,
        },
        ...(timeline === undefined
          ? []
          : [
              {
                id: "timeline",
                title: t("helpdesk.timeline.title"),
                permission: "Crm.Activities.Read",
                render: (ticket: TicketResponse) => <RequesterTimeline ticket={ticket} />,
              },
            ]),
        {
          id: "moderation",
          title: t("helpdesk.moderation.title"),
          permission: "Helpdesk.Tickets.Update",
          render: (ticket, changed) => <ModerationPart ticket={ticket} onChanged={changed} />,
        },
      ]}
      onChanged={props.onChanged}
      onClose={props.onClose}
    />
  );
}

function Conversation(props: { readonly ticket: TicketResponse; readonly onChanged: () => void }): ReactNode {
  const t = useT();
  const client = useClient();
  const dateTime = useDateTime();
  const { ticket } = props;
  const messages = useResource(
    (signal) =>
      client.get("/api/v1/helpdesk/tickets/{ticketId}/messages", { path: { ticketId: ticket.id }, signal }),
    [client, ticket.id, ticket.version],
  );
  if (messages.result.state === "loading") {
    return <Spinner label={t("helpdesk.loading")} />;
  }
  if (messages.result.state === "failed") {
    return <ProblemAlert problem={messages.result.problem} />;
  }
  const items: readonly MessageResponse[] = messages.result.value.items;
  const closed = ticket.status === "closed";
  // The ticket's last-message time as this page read it: an answer written after a newer message arrived is refused (PRD AS5), and the list is read again.
  const seenUntil = ticket.lastMessageAt;
  return (
    <Stack>
      {items.length === 0 ? <Text tone="muted">{t("helpdesk.conversation.empty")}</Text> : null}
      {items.map((message) => (
        <Stack key={message.id}>
          <Text tone="muted">
            {dateTime(message.sentAt)}{" "}
            <Badge>
              {t(
                message.visibility === "internal"
                  ? "helpdesk.message.note"
                  : `helpdesk.message.${message.direction}`,
              )}
            </Badge>
          </Text>
          <Text>{message.body}</Text>
        </Stack>
      ))}
      {closed ? null : (
        <>
          <Composer
            ticket={ticket}
            kind="reply"
            permission="Helpdesk.Tickets.Reply"
            seenUntil={seenUntil}
            onRefused={() => {
              // The ticket is read again too, so that the next try carries the new last-message time.
              messages.reload();
              props.onChanged();
            }}
            onSent={() => {
              messages.reload();
              props.onChanged();
            }}
          />
          <Composer
            ticket={ticket}
            kind="note"
            permission="Helpdesk.Tickets.Update"
            onSent={() => {
              messages.reload();
              props.onChanged();
            }}
          />
        </>
      )}
    </Stack>
  );
}

function Composer(props: {
  readonly ticket: TicketResponse;
  readonly kind: "reply" | "note";
  readonly permission: string;
  readonly seenUntil?: string | null;
  readonly onRefused?: () => void;
  readonly onSent: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const [values, setValues] = useState<Values>({});
  const specs: readonly FieldSpec[] = [
    {
      name: "body",
      label: t(`helpdesk.composer.${props.kind}`),
      type: "textarea",
      wide: true,
      required: true,
      maxLength: 50000,
    },
  ];
  const { ticket } = props;
  return (
    <Allowed permission={props.permission}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const body = (values.body ?? "").trim();
          if (body === "") {
            return;
          }
          void change
            .run((key) =>
              props.kind === "reply"
                ? client.post("/api/v1/helpdesk/tickets/{ticketId}/messages", {
                    path: { ticketId: ticket.id },
                    body: { body, status: null, cc: null, seenUntil: props.seenUntil ?? null },
                    headers: { "Idempotency-Key": key },
                  })
                : client.post("/api/v1/helpdesk/tickets/{ticketId}/notes", {
                    path: { ticketId: ticket.id },
                    body: { body },
                    headers: { "Idempotency-Key": key },
                  }),
            )
            .then((sent) => {
              if (sent !== undefined) {
                setValues({});
                props.onSent();
              } else {
                props.onRefused?.();
              }
            });
        }}
      >
        <Stack>
          <Fields
            prefix={`ticket-${props.kind}`}
            specs={specs}
            values={values}
            errors={change.fields}
            disabled={change.pending}
            onChange={(name, value) => {
              setValues({ ...values, [name]: value });
            }}
          />
          {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
          <FormActions>
            <Button
              type="submit"
              variant={props.kind === "reply" ? "default" : "outline"}
              disabled={change.pending}
            >
              {t(`helpdesk.composer.send.${props.kind}`)}
            </Button>
          </FormActions>
        </Stack>
      </form>
    </Allowed>
  );
}

function useCan(permission: string): boolean {
  return useAccess()?.has(permission) ?? false;
}

function AllowedTags(props: { readonly ticket: TicketResponse }): ReactNode {
  return (
    <TicketTags
      ticket={props.ticket}
      canChange={useCan("Helpdesk.Tickets.Update") && props.ticket.status !== "closed"}
    />
  );
}

function AllowedTime(props: { readonly ticket: TicketResponse }): ReactNode {
  return (
    <TicketTime
      ticket={props.ticket}
      canChange={useCan("Helpdesk.Tickets.Update") && props.ticket.status !== "closed"}
    />
  );
}

function ModerationPart(props: {
  readonly ticket: TicketResponse;
  readonly onChanged: () => void;
}): ReactNode {
  const canMerge = useCan("Helpdesk.Tickets.Merge");
  return props.ticket.status === "closed" ? null : (
    <TicketModeration ticket={props.ticket} canMerge={canMerge} canMarkSpam onChanged={props.onChanged} />
  );
}
