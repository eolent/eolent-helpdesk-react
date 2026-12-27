import { useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import { ProblemAlert, useT } from "@eolent/shell";
import { useChange, useResource } from "@eolent/shell/data";
import { Fields, FormActions } from "@eolent/shell/forms";
import type { FieldSpec, Values } from "@eolent/shell/forms";
import { Badge, Button, Inline, Spinner, Stack, Text } from "@eolent/ui";
import { useClient, useTimelineReader } from "./client.tsx";
import { useDateTime } from "./format.ts";
import type { TicketResponse } from "./types.ts";

/** The tags of a ticket: shown, added by a form and removed one by one (`Helpdesk.Tickets.Update`; a reader without it sees them only). */
export function TicketTags(props: {
  readonly ticket: TicketResponse;
  readonly canChange: boolean;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const [label, setLabel] = useState("");
  const tags = useResource(
    (signal) =>
      client.get("/api/v1/helpdesk/tickets/{ticketId}/tags", { path: { ticketId: props.ticket.id }, signal }),
    [client, props.ticket.id],
  );
  if (tags.result.state === "loading") {
    return <Spinner label={t("helpdesk.loading")} />;
  }
  if (tags.result.state === "failed") {
    return <ProblemAlert problem={tags.result.problem} />;
  }
  const items: readonly string[] = tags.result.value.items.map(String);
  return (
    <Stack>
      <Inline>
        {items.length === 0 ? <Text tone="muted">{t("helpdesk.tags.none")}</Text> : null}
        {items.map((tag) => (
          <Badge key={tag}>
            {tag}
            {props.canChange ? (
              <Button
                variant="ghost"
                size="sm"
                aria-label={t("helpdesk.tags.remove", { tag })}
                disabled={change.pending}
                onClick={() => {
                  void change
                    .run(() =>
                      client.delete("/api/v1/helpdesk/tickets/{ticketId}/tags/{label}", {
                        path: { ticketId: props.ticket.id, label: tag },
                      }),
                    )
                    .then(tags.reload);
                }}
              >
                ×
              </Button>
            ) : null}
          </Badge>
        ))}
      </Inline>
      {props.canChange ? (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            const trimmed = label.trim();
            if (trimmed === "") {
              return;
            }
            void change
              .run(() =>
                client.post("/api/v1/helpdesk/tickets/{ticketId}/tags", {
                  path: { ticketId: props.ticket.id },
                  body: { label: trimmed },
                }),
              )
              .then((added) => {
                if (added !== undefined) {
                  setLabel("");
                  tags.reload();
                }
              });
          }}
        >
          <Inline>
            <Fields
              prefix="ticket-tag"
              specs={[{ name: "label", label: t("helpdesk.tags.add"), maxLength: 50 }]}
              values={{ label }}
              errors={change.fields}
              disabled={change.pending}
              onChange={(_name, value) => {
                setLabel(value);
              }}
            />
            <Button type="submit" disabled={change.pending}>
              {t("helpdesk.tags.addButton")}
            </Button>
          </Inline>
        </form>
      ) : null}
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
    </Stack>
  );
}

/** The time entries of a ticket and a form to log time (`Helpdesk.Tickets.Update`). */
export function TicketTime(props: {
  readonly ticket: TicketResponse;
  readonly canChange: boolean;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const [values, setValues] = useState<Values>({});
  const entries = useResource(
    (signal) =>
      client.get("/api/v1/helpdesk/tickets/{ticketId}/time-entries", {
        path: { ticketId: props.ticket.id },
        signal,
      }),
    [client, props.ticket.id],
  );
  const specs: readonly FieldSpec[] = [
    { name: "minutes", label: t("helpdesk.time.minutes"), type: "integer" },
    { name: "note", label: t("helpdesk.time.note"), maxLength: 500 },
  ];
  if (entries.result.state === "loading") {
    return <Spinner label={t("helpdesk.loading")} />;
  }
  if (entries.result.state === "failed") {
    return <ProblemAlert problem={entries.result.problem} />;
  }
  return (
    <Stack>
      {entries.result.value.items.length === 0 ? <Text tone="muted">{t("helpdesk.time.none")}</Text> : null}
      {entries.result.value.items.map((entry) => (
        <Text key={entry.id}>
          {entry.workDate}: {t("helpdesk.time.entry", { minutes: entry.minutes })}
          {entry.note === null || entry.note === "" ? "" : ` – ${entry.note}`}
        </Text>
      ))}
      {props.canChange ? (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            const minutes = Number(values.minutes);
            if (!Number.isInteger(minutes) || minutes <= 0) {
              return;
            }
            const note = (values.note ?? "").trim();
            void change
              .run((key) =>
                client.post("/api/v1/helpdesk/tickets/{ticketId}/time-entries", {
                  path: { ticketId: props.ticket.id },
                  body: {
                    minutes,
                    workDate: new Date().toISOString().slice(0, 10),
                    note: note === "" ? null : note,
                    billable: false,
                  },
                  headers: { "Idempotency-Key": key },
                }),
              )
              .then((added) => {
                if (added !== undefined) {
                  setValues({});
                  entries.reload();
                }
              });
          }}
        >
          <Stack>
            <Fields
              prefix="ticket-time"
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
                {t("helpdesk.time.add")}
              </Button>
            </FormActions>
          </Stack>
        </form>
      ) : null}
    </Stack>
  );
}

/** The links of a ticket (other tickets and records of other modules), read only, and its rating when the requester gave one. */
export function TicketLinks(props: { readonly ticket: TicketResponse }): ReactNode {
  const t = useT();
  const client = useClient();
  const dateTime = useDateTime();
  const links = useResource(
    (signal) =>
      client.get("/api/v1/helpdesk/tickets/{ticketId}/links", {
        path: { ticketId: props.ticket.id },
        signal,
      }),
    [client, props.ticket.id],
  );
  const rating = useResource(
    (signal) =>
      client.get("/api/v1/helpdesk/tickets/{ticketId}/rating", {
        path: { ticketId: props.ticket.id },
        signal,
      }),
    [client, props.ticket.id],
  );
  return (
    <Stack>
      {links.result.state === "done" && links.result.value.items.length === 0 ? (
        <Text tone="muted">{t("helpdesk.links.none")}</Text>
      ) : null}
      {links.result.state === "done"
        ? links.result.value.items.map((link) => (
            <Text key={link.id}>
              {t(`helpdesk.links.kind.${link.kind}`)}{" "}
              {link.ticketId ?? `${link.module ?? ""} ${link.entityType ?? ""} ${link.entityId ?? ""}`}
            </Text>
          ))
        : null}
      {links.result.state === "failed" ? <ProblemAlert problem={links.result.problem} /> : null}
      {rating.result.state === "done" && rating.result.value.score !== null ? (
        <Text>
          {t("helpdesk.rating.given", {
            score: rating.result.value.score,
            at: dateTime(rating.result.value.ratedAt),
          })}
        </Text>
      ) : null}
    </Stack>
  );
}

/** Merge into another ticket (`Helpdesk.Tickets.Merge`, by the id of the target) and mark as spam (`Helpdesk.Tickets.Update`). Both change the ticket for good, so each asks for a second click. */
export function TicketModeration(props: {
  readonly ticket: TicketResponse;
  readonly canMerge: boolean;
  readonly canMarkSpam: boolean;
  readonly onChanged: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const [target, setTarget] = useState("");
  const [armed, setArmed] = useState<"merge" | "spam" | undefined>(undefined);
  const run = (kind: "merge" | "spam"): void => {
    if (armed !== kind) {
      setArmed(kind);
      return;
    }
    setArmed(undefined);
    void change
      .run(async (key) => {
        await (kind === "merge"
          ? client.post("/api/v1/helpdesk/tickets/{ticketId}/actions/merge", {
              path: { ticketId: props.ticket.id },
              body: { targetId: target.trim() },
              headers: { "If-Match": ifMatch(props.ticket), "Idempotency-Key": key },
            })
          : client.post("/api/v1/helpdesk/tickets/{ticketId}/actions/mark-spam", {
              path: { ticketId: props.ticket.id },
              body: { blockSender: false },
              headers: { "If-Match": ifMatch(props.ticket), "Idempotency-Key": key },
            }));
      })
      .then(props.onChanged);
  };
  return (
    <Stack>
      {props.canMerge ? (
        <Inline>
          <Fields
            prefix="ticket-merge"
            specs={[{ name: "target", label: t("helpdesk.merge.target"), format: "guid" }]}
            values={{ target }}
            errors={change.fields}
            disabled={change.pending}
            onChange={(_name, value) => {
              setTarget(value);
              setArmed(undefined);
            }}
          />
          <Button
            variant="outline"
            disabled={change.pending || target.trim() === ""}
            onClick={() => {
              run("merge");
            }}
          >
            {armed === "merge" ? t("helpdesk.confirm") : t("helpdesk.merge.button")}
          </Button>
        </Inline>
      ) : null}
      {props.canMarkSpam ? (
        <Button
          variant="outline"
          disabled={change.pending}
          onClick={() => {
            run("spam");
          }}
        >
          {armed === "spam" ? t("helpdesk.confirm") : t("helpdesk.spam.button")}
        </Button>
      ) : null}
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
    </Stack>
  );
}

/** The CRM timeline of the ticket's requester when the requester is a lead or a person and the host gave a reader: what else happened with this contact, newest first. */
export function RequesterTimeline(props: { readonly ticket: TicketResponse }): ReactNode {
  const t = useT();
  const read = useTimelineReader();
  const dateTime = useDateTime();
  const { requesterKind, requesterId } = props.ticket;
  const entries = useResource(
    (signal) =>
      read === undefined || (requesterKind !== "lead" && requesterKind !== "person")
        ? Promise.resolve([])
        : read({ kind: requesterKind, id: requesterId }, signal),
    [read, requesterKind, requesterId],
  );
  if (entries.result.state === "loading") {
    return <Spinner label={t("helpdesk.loading")} />;
  }
  if (entries.result.state === "failed") {
    return <ProblemAlert problem={entries.result.problem} />;
  }
  return (
    <Stack>
      {entries.result.value.length === 0 ? <Text tone="muted">{t("helpdesk.timeline.none")}</Text> : null}
      {entries.result.value.map((entry) => (
        <Text key={entry.id}>
          {dateTime(entry.at)} {entry.subject ?? entry.kind ?? ""}
        </Text>
      ))}
    </Stack>
  );
}
