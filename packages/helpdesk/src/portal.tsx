import { useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import { ProblemAlert, useSearchState, useT } from "@eolent/shell";
import { useChange, useResource } from "@eolent/shell/data";
import { Fields, FormActions } from "@eolent/shell/forms";
import type { FieldSpec, Values } from "@eolent/shell/forms";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Inline,
  Page,
  Spinner,
  Stack,
  Text,
} from "@eolent/ui";
import { useClient } from "./client.tsx";
import { useDateTime } from "./format.ts";
import type { PortalMessageResponse, PortalTicketResponse } from "./types.ts";

/** The permission of the portal screens: the requester role, held by the people who use the portal. */
export const requesterPermission = "Helpdesk.Requester";

/** The portal of a requester (`/helpdesk/portal`): their own tickets, a form to open one, and the open ticket (`?ticket=<id>`) with its public messages, an answer form and a button to mark it solved. */
export function PortalPage(): ReactNode {
  const t = useT();
  const client = useClient();
  const dateTime = useDateTime();
  const [{ ticket }, setSearch] = useSearchState({ ticket: "" });
  const [creating, setCreating] = useState(false);
  const tickets = useResource(
    (signal) => client.get("/api/v1/helpdesk/portal/tickets", { signal }),
    [client],
  );
  return (
    <Page title={t("helpdesk.portal.title")} gap="xl">
      {creating ? (
        <NewRequest
          onCancel={() => {
            setCreating(false);
          }}
          onCreated={(id) => {
            setCreating(false);
            tickets.reload();
            setSearch({ ticket: id });
          }}
        />
      ) : (
        <Button
          onClick={() => {
            setCreating(true);
          }}
        >
          {t("helpdesk.portal.new")}
        </Button>
      )}
      {tickets.result.state === "loading" ? <Spinner label={t("helpdesk.loading")} /> : null}
      {tickets.result.state === "failed" ? <ProblemAlert problem={tickets.result.problem} /> : null}
      {tickets.result.state === "done" && tickets.result.value.items.length === 0 ? (
        <EmptyState>{t("helpdesk.portal.none")}</EmptyState>
      ) : null}
      {tickets.result.state === "done"
        ? tickets.result.value.items.map((item) => (
            <Inline key={item.id}>
              <Button
                variant="ghost"
                onClick={() => {
                  setSearch({ ticket: item.id });
                }}
              >
                #{item.number} {item.subject}
              </Button>
              <Badge>{t(`helpdesk.status.${item.status}`)}</Badge>
              <Text tone="muted">{dateTime(item.lastMessageAt)}</Text>
            </Inline>
          ))
        : null}
      {ticket === "" ? null : (
        <PortalTicket
          key={ticket}
          id={ticket}
          onChanged={tickets.reload}
          onClose={() => {
            setSearch({ ticket: "" });
          }}
        />
      )}
    </Page>
  );
}

function NewRequest(props: {
  readonly onCreated: (id: string) => void;
  readonly onCancel: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const [values, setValues] = useState<Values>({});
  const specs: readonly FieldSpec[] = [
    { name: "subject", label: t("helpdesk.field.subject"), required: true, maxLength: 200 },
    {
      name: "body",
      label: t("helpdesk.portal.body"),
      type: "textarea",
      wide: true,
      required: true,
      maxLength: 50000,
    },
  ];
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const subject = (values.subject ?? "").trim();
        const body = (values.body ?? "").trim();
        if (subject === "" || body === "") {
          return;
        }
        void change
          .run(
            (key) =>
              client.post("/api/v1/helpdesk/portal/tickets", {
                body: { subject, body },
                headers: { "Idempotency-Key": key },
              }),
            { create: true },
          )
          .then((created) => {
            if (created !== undefined) {
              props.onCreated(created.id);
            }
          });
      }}
    >
      <Stack>
        <Fields
          prefix="portal-new"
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
          <Button variant="outline" disabled={change.pending} onClick={props.onCancel}>
            {t("helpdesk.cancel")}
          </Button>
          <Button type="submit" disabled={change.pending}>
            {t("helpdesk.portal.send")}
          </Button>
        </FormActions>
      </Stack>
    </form>
  );
}

function PortalTicket(props: {
  readonly id: string;
  readonly onChanged: () => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const dateTime = useDateTime();
  const change = useChange();
  const [values, setValues] = useState<Values>({});
  const detail = useResource(
    (signal) =>
      client.get("/api/v1/helpdesk/portal/tickets/{ticketId}", { path: { ticketId: props.id }, signal }),
    [client, props.id],
  );
  const messages = useResource(
    (signal) =>
      client.get("/api/v1/helpdesk/portal/tickets/{ticketId}/messages", {
        path: { ticketId: props.id },
        signal,
      }),
    [client, props.id],
  );
  const reloadAll = (): void => {
    detail.reload();
    messages.reload();
    props.onChanged();
  };
  if (detail.result.state === "loading") {
    return <Spinner label={t("helpdesk.loading")} />;
  }
  if (detail.result.state === "failed") {
    return <ProblemAlert problem={detail.result.problem} />;
  }
  const ticket: PortalTicketResponse = detail.result.value;
  const open = ticket.status !== "closed" && ticket.status !== "solved";
  const list: readonly PortalMessageResponse[] =
    messages.result.state === "done" ? messages.result.value.items : [];
  const specs: readonly FieldSpec[] = [
    {
      name: "body",
      label: t("helpdesk.portal.answer"),
      type: "textarea",
      wide: true,
      required: true,
      maxLength: 50000,
    },
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          #{ticket.number} {ticket.subject} <Badge>{t(`helpdesk.status.${ticket.status}`)}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Stack>
          {list.map((message) => (
            <Stack key={message.id}>
              <Text tone="muted">
                {dateTime(message.sentAt)}{" "}
                {t(message.direction === "in" ? "helpdesk.portal.you" : "helpdesk.portal.support")}
              </Text>
              <Text>{message.body ?? ""}</Text>
            </Stack>
          ))}
          {ticket.status === "closed" ? null : (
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
                    client.post("/api/v1/helpdesk/portal/tickets/{ticketId}/messages", {
                      path: { ticketId: ticket.id },
                      body: { body },
                      headers: { "Idempotency-Key": key },
                    }),
                  )
                  .then((sent) => {
                    if (sent !== undefined) {
                      setValues({});
                      reloadAll();
                    }
                  });
              }}
            >
              <Stack>
                <Fields
                  prefix="portal-answer"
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
                  <Button type="submit" disabled={change.pending}>
                    {t("helpdesk.portal.sendAnswer")}
                  </Button>
                  {open ? (
                    <Button
                      variant="outline"
                      disabled={change.pending}
                      onClick={() => {
                        void change
                          .run((key) =>
                            client.post("/api/v1/helpdesk/portal/tickets/{ticketId}/actions/solve", {
                              path: { ticketId: ticket.id },
                              headers: { "If-Match": ifMatch(ticket), "Idempotency-Key": key },
                            }),
                          )
                          .then(reloadAll);
                      }}
                    >
                      {t("helpdesk.portal.solve")}
                    </Button>
                  ) : null}
                </FormActions>
              </Stack>
            </form>
          )}
          <Button variant="outline" onClick={props.onClose}>
            {t("helpdesk.portal.close")}
          </Button>
        </Stack>
      </CardContent>
    </Card>
  );
}
