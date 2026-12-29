import { useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import { Allowed } from "@eolent/core/react";
import { ProblemAlert, RecordSection, useSearchState, useT } from "@eolent/shell";
import { useChange, useResource } from "@eolent/shell/data";
import { Fields, FormActions } from "@eolent/shell/forms";
import type { FieldSpec, Values } from "@eolent/shell/forms";
import { Badge, Button, EmptyState, Inline, Page, Spinner, Stack, Text } from "@eolent/ui";
import { useClient, useCurrentUserId } from "./client.tsx";
import { ticketPriorities } from "./types.ts";
import type { SavedReplyResponse, TeamResponse, TriggerResponse } from "./types.ts";

/** The permission that manages teams. */
export const manageTeams = "Helpdesk.Teams.Manage";
/** The permission that manages saved replies. */
export const manageReplies = "Helpdesk.Replies.Manage";
/** The permission that manages triggers and time rules. */
export const manageRules = "Helpdesk.Rules.Manage";

const orNull = (value: string | undefined): string | null => {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
};

function useTeamSpecs(): readonly FieldSpec[] {
  const t = useT();
  return [
    { name: "name", label: t("helpdesk.team.name"), required: true, maxLength: 100 },
    {
      name: "defaultPriority",
      label: t("helpdesk.team.defaultPriority"),
      type: "select",
      options: ticketPriorities.map((priority) => ({
        value: priority,
        label: t(`helpdesk.priority.${priority}`),
      })),
    },
    {
      name: "calendar",
      label: t("helpdesk.team.calendar"),
      help: t("helpdesk.team.calendarHelp"),
      maxLength: 10,
    },
    {
      name: "timeZone",
      label: t("helpdesk.team.timeZone"),
      help: t("helpdesk.team.timeZoneHelp"),
      maxLength: 64,
    },
  ];
}

/** The teams (`/helpdesk/teams`): create, rename, set the default priority, calendar and time zone, deactivate, and the members with their away switch. The opening hours are edited on the team's page. */
export function TeamsPage(): ReactNode {
  const t = useT();
  const client = useClient();
  const [{ team }, setSearch] = useSearchState({ team: "" });
  const [creating, setCreating] = useState(false);
  const teams = useResource((signal) => client.get("/api/v1/helpdesk/teams", { signal }), [client]);
  const specs = useTeamSpecs();
  return (
    <Page title={t("helpdesk.team.title")} gap="xl">
      <Allowed permission={manageTeams}>
        {creating ? (
          <SimpleForm
            prefix="team-new"
            specs={specs}
            submitLabel={t("helpdesk.create")}
            onCancel={() => {
              setCreating(false);
            }}
            send={(values, key) =>
              client.post("/api/v1/helpdesk/teams", {
                body: {
                  name: (values.name ?? "").trim(),
                  defaultPriority: orNull(values.defaultPriority),
                  calendar: orNull(values.calendar),
                  timeZone: orNull(values.timeZone),
                  openingHours: null,
                },
                headers: { "Idempotency-Key": key },
              })
            }
            onDone={(created) => {
              setCreating(false);
              teams.reload();
              setSearch({ team: created.id });
            }}
          />
        ) : (
          <Button
            onClick={() => {
              setCreating(true);
            }}
          >
            {t("helpdesk.team.new")}
          </Button>
        )}
      </Allowed>
      <ListState state={teams.result} none={t("helpdesk.team.none")}>
        {(items) =>
          items.map((item) => (
            <Inline key={item.id}>
              <Button
                variant="ghost"
                onClick={() => {
                  setSearch({ team: item.id });
                }}
              >
                {item.name}
              </Button>
              {item.active ? null : <Badge>{t("helpdesk.inactive")}</Badge>}
              <Text tone="muted">{t("helpdesk.team.members", { count: item.members.length })}</Text>
            </Inline>
          ))
        }
      </ListState>
      {team === "" ? null : (
        <TeamView
          key={team}
          id={team}
          onChanged={teams.reload}
          onClose={() => {
            setSearch({ team: "" });
          }}
        />
      )}
    </Page>
  );
}

function TeamView(props: {
  readonly id: string;
  readonly onChanged: () => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const specs = useTeamSpecs();
  return (
    <RecordSection<TeamResponse>
      key={props.id}
      load={(signal) => client.get("/api/v1/helpdesk/teams/{teamId}", { path: { teamId: props.id }, signal })}
      title={(team) => team.name}
      stateField="active"
      fields={specs}
      actions={[
        {
          id: "toggle-active",
          label: t("helpdesk.toggleActive"),
          permission: manageTeams,
          success: null,
          run: (team, key) =>
            client.patch("/api/v1/helpdesk/teams/{teamId}", {
              path: { teamId: team.id },
              body: { active: !team.active },
              headers: { "If-Match": ifMatch(team), "Idempotency-Key": key },
            }),
        },
      ]}
      update={{
        permission: manageTeams,
        save: (team, changes) =>
          client.patch("/api/v1/helpdesk/teams/{teamId}", {
            path: { teamId: team.id },
            body: changes,
            headers: { "If-Match": ifMatch(team) },
          }),
      }}
      related={[
        {
          id: "members",
          title: t("helpdesk.team.membersTitle"),
          permission: "Helpdesk.Teams",
          render: (team, changed) => <TeamMembers team={team} onChanged={changed} />,
        },
        {
          id: "hours",
          title: t("helpdesk.team.hoursTitle"),
          permission: "Helpdesk.Teams",
          render: (team, changed) => <OpeningHoursEditor team={team} onChanged={changed} />,
        },
      ]}
      onChanged={props.onChanged}
      onClose={props.onClose}
    />
  );
}

function TeamMembers(props: { readonly team: TeamResponse; readonly onChanged: () => void }): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const currentUserId = useCurrentUserId();
  const [userId, setUserId] = useState("");
  return (
    <Stack>
      {props.team.members.length === 0 ? <Text tone="muted">{t("helpdesk.team.noMembers")}</Text> : null}
      {props.team.members.map((member) => (
        <Inline key={member.userId}>
          <Text>{member.userId}</Text>
          {member.away ? <Badge>{t("helpdesk.team.away")}</Badge> : null}
          {member.userId === currentUserId ? (
            <Allowed permission="Helpdesk.Tickets.Update">
              <Button
                variant="outline"
                size="sm"
                disabled={change.pending}
                onClick={() => {
                  void change
                    .run(() =>
                      client.post("/api/v1/helpdesk/teams/{teamId}/actions/set-my-away", {
                        path: { teamId: props.team.id },
                        body: { away: !member.away },
                      }),
                    )
                    .then(props.onChanged);
                }}
              >
                {member.away ? t("helpdesk.team.backMine") : t("helpdesk.team.setAwayMine")}
              </Button>
            </Allowed>
          ) : null}
          <Allowed permission={manageTeams}>
            {member.userId === currentUserId ? null : (
              <Button
                variant="outline"
                size="sm"
                disabled={change.pending}
                onClick={() => {
                  void change
                    .run(() =>
                      client.post("/api/v1/helpdesk/teams/{teamId}/members/{userId}/actions/set-away", {
                        path: { teamId: props.team.id, userId: member.userId },
                        body: { away: !member.away },
                      }),
                    )
                    .then(props.onChanged);
                }}
              >
                {member.away ? t("helpdesk.team.back") : t("helpdesk.team.setAway")}
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              disabled={change.pending}
              onClick={() => {
                void change
                  .run(() =>
                    client.delete("/api/v1/helpdesk/teams/{teamId}/members/{userId}", {
                      path: { teamId: props.team.id, userId: member.userId },
                    }),
                  )
                  .then(props.onChanged);
              }}
            >
              {t("helpdesk.team.remove")}
            </Button>
          </Allowed>
        </Inline>
      ))}
      <Allowed permission={manageTeams}>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (userId.trim() === "") {
              return;
            }
            void change
              .run(() =>
                client.post("/api/v1/helpdesk/teams/{teamId}/members", {
                  path: { teamId: props.team.id },
                  body: { userId: userId.trim() },
                }),
              )
              .then((added) => {
                if (added !== undefined) {
                  setUserId("");
                  props.onChanged();
                }
              });
          }}
        >
          <Inline>
            <Fields
              prefix="team-member"
              specs={[{ name: "userId", label: t("helpdesk.team.memberId"), format: "guid" }]}
              values={{ userId }}
              errors={change.fields}
              disabled={change.pending}
              onChange={(_name, value) => {
                setUserId(value);
              }}
            />
            <Button type="submit" disabled={change.pending}>
              {t("helpdesk.team.add")}
            </Button>
          </Inline>
        </form>
      </Allowed>
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
    </Stack>
  );
}

const weekdays = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

/** The intervals of one weekday as the person writes them: `09:00-12:00, 13:00-17:00`; an empty text is a day without hours. */
function intervalsOf(text: string): string[] {
  return text
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part !== "");
}

/** The opening hours of a team, one line per weekday (`HH:mm-HH:mm`, several intervals separated by commas); the backend checks them, and `Helpdesk.Teams.Manage` saves. Without hours the team's tickets are measured round the clock. */
function OpeningHoursEditor(props: {
  readonly team: TeamResponse;
  readonly onChanged: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const initial = (): Values =>
    Object.fromEntries(weekdays.map((day) => [day, (props.team.openingHours[day] ?? []).join(", ")]));
  const [values, setValues] = useState<Values>(initial);
  const specs: readonly FieldSpec[] = weekdays.map((day) => ({
    name: day,
    label: t(`helpdesk.team.day.${day}`),
    placeholder: "09:00-17:00",
  }));
  return (
    <Allowed
      permission={manageTeams}
      fallback={
        <Stack>
          {weekdays.map((day) => (
            <Text key={day}>
              {t(`helpdesk.team.day.${day}`)}: {(props.team.openingHours[day] ?? []).join(", ")}
            </Text>
          ))}
        </Stack>
      }
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const hours: Record<string, string[]> = {};
          for (const day of weekdays) {
            const list = intervalsOf(values[day] ?? "");
            if (list.length > 0) {
              hours[day] = list;
            }
          }
          void change
            .run(() =>
              client.patch("/api/v1/helpdesk/teams/{teamId}", {
                path: { teamId: props.team.id },
                body: { openingHours: Object.keys(hours).length === 0 ? null : hours },
                headers: { "If-Match": ifMatch(props.team) },
              }),
            )
            .then((saved) => {
              if (saved !== undefined) {
                props.onChanged();
              }
            });
        }}
      >
        <Stack>
          <Fields
            prefix="team-hours"
            specs={specs}
            values={values}
            errors={change.fields}
            disabled={change.pending}
            onChange={(name, value) => {
              setValues((current) => ({ ...current, [name]: value }));
            }}
          />
          <FormActions>
            <Button type="submit" disabled={change.pending}>
              {t("helpdesk.team.hoursSave")}
            </Button>
          </FormActions>
          {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
        </Stack>
      </form>
    </Allowed>
  );
}

/** The saved replies (`/helpdesk/replies`): the named CRM templates agents answer with; create, rename, link another template and deactivate (`Helpdesk.Replies.Manage`). */
export function SavedRepliesPage(): ReactNode {
  const t = useT();
  const client = useClient();
  const [{ reply }, setSearch] = useSearchState({ reply: "" });
  const [creating, setCreating] = useState(false);
  const replies = useResource((signal) => client.get("/api/v1/helpdesk/saved-replies", { signal }), [client]);
  const specs: readonly FieldSpec[] = [
    { name: "name", label: t("helpdesk.reply.name"), required: true, maxLength: 100 },
    { name: "crmTemplateId", label: t("helpdesk.reply.template"), format: "guid", required: true },
  ];
  return (
    <Page title={t("helpdesk.reply.title")} gap="xl">
      <Allowed permission={manageReplies}>
        {creating ? (
          <SimpleForm
            prefix="reply-new"
            specs={specs}
            submitLabel={t("helpdesk.create")}
            onCancel={() => {
              setCreating(false);
            }}
            send={(values, key) =>
              client.post("/api/v1/helpdesk/saved-replies", {
                body: {
                  name: (values.name ?? "").trim(),
                  crmTemplateId: (values.crmTemplateId ?? "").trim(),
                  teamId: null,
                },
                headers: { "Idempotency-Key": key },
              })
            }
            onDone={(created) => {
              setCreating(false);
              replies.reload();
              setSearch({ reply: created.id });
            }}
          />
        ) : (
          <Button
            onClick={() => {
              setCreating(true);
            }}
          >
            {t("helpdesk.reply.new")}
          </Button>
        )}
      </Allowed>
      <ListState state={replies.result} none={t("helpdesk.reply.none")}>
        {(items) =>
          items.map((item) => (
            <Inline key={item.id}>
              <Button
                variant="ghost"
                onClick={() => {
                  setSearch({ reply: item.id });
                }}
              >
                {item.name}
              </Button>
              {item.active ? null : <Badge>{t("helpdesk.inactive")}</Badge>}
            </Inline>
          ))
        }
      </ListState>
      {reply === "" ? null : (
        <RecordSection<SavedReplyResponse>
          key={reply}
          load={(signal) =>
            client.get("/api/v1/helpdesk/saved-replies/{replyId}", { path: { replyId: reply }, signal })
          }
          title={(item) => item.name}
          stateField="active"
          fields={specs}
          actions={[
            {
              id: "toggle-active",
              label: t("helpdesk.toggleActive"),
              permission: manageReplies,
              success: null,
              run: (item, key) =>
                client.patch("/api/v1/helpdesk/saved-replies/{replyId}", {
                  path: { replyId: item.id },
                  body: { active: !item.active },
                  headers: { "If-Match": ifMatch(item), "Idempotency-Key": key },
                }),
            },
          ]}
          update={{
            permission: manageReplies,
            save: (item, changes) =>
              client.patch("/api/v1/helpdesk/saved-replies/{replyId}", {
                path: { replyId: item.id },
                body: changes,
                headers: { "If-Match": ifMatch(item) },
              }),
          }}
          onChanged={replies.reload}
          onClose={() => {
            setSearch({ reply: "" });
          }}
        />
      )}
    </Page>
  );
}

/** The triggers and time rules (`/helpdesk/rules`, `Helpdesk.Rules.Manage`): each with its event, order and state; a rule the engine switched off shows its reason, and a rule can be switched on or off. Conditions and actions are edited through the API for now. */
export function RulesPage(): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const [creating, setCreating] = useState(false);
  const rules = useResource((signal) => client.get("/api/v1/helpdesk/triggers", { signal }), [client]);
  return (
    <Page title={t("helpdesk.rules.title")} gap="xl">
      <Allowed permission={manageRules}>
        {creating ? (
          <NewRuleForm
            onDone={() => {
              setCreating(false);
              rules.reload();
            }}
            onCancel={() => {
              setCreating(false);
            }}
          />
        ) : (
          <Button
            onClick={() => {
              setCreating(true);
            }}
          >
            {t("helpdesk.rules.new")}
          </Button>
        )}
      </Allowed>
      <ListState state={rules.result} none={t("helpdesk.rules.none")}>
        {(items: readonly TriggerResponse[]) =>
          items.map((rule) => (
            <Inline key={rule.id}>
              <Text>{rule.name}</Text>
              <Badge>{rule.event}</Badge>
              <Badge>{rule.enabled ? t("helpdesk.rules.on") : t("helpdesk.rules.off")}</Badge>
              {rule.disabledReason === null ? null : (
                <Text tone="muted">{t("helpdesk.rules.reason", { reason: rule.disabledReason })}</Text>
              )}
              <Button
                variant="outline"
                size="sm"
                disabled={change.pending}
                onClick={() => {
                  void change
                    .run((key) =>
                      client.patch("/api/v1/helpdesk/triggers/{triggerId}", {
                        path: { triggerId: rule.id },
                        body: { enabled: !rule.enabled },
                        headers: { "If-Match": ifMatch(rule), "Idempotency-Key": key },
                      }),
                    )
                    .then(rules.reload);
                }}
              >
                {rule.enabled ? t("helpdesk.rules.switchOff") : t("helpdesk.rules.switchOn")}
              </Button>
            </Inline>
          ))
        }
      </ListState>
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
    </Page>
  );
}

/** The events a rule made on this page can run on; the time-based rules need a time condition and are not made here. */
export const ruleEvents = ["created", "changed", "supportMessage", "requesterMessage"] as const;

/** What a rule can do, and the parameter each takes in this form: the status, priority or category code, a team, a person, a tag, a note text or a saved reply; `notify` also takes a second one, the text of the mail. */
export const ruleActionTypes = [
  { type: "setStatus", parameter: "value" },
  { type: "setPriority", parameter: "value" },
  { type: "setCategory", parameter: "value" },
  { type: "setTeam", parameter: "teamId" },
  { type: "setAssignee", parameter: "userId" },
  { type: "assignNext", parameter: "teamId" },
  { type: "addTag", parameter: "label" },
  { type: "removeTag", parameter: "label" },
  { type: "addNote", parameter: "text" },
  { type: "sendSavedReply", parameter: "savedReplyId" },
  { type: "notify", parameter: "teamId", second: "text" },
] as const satisfies readonly {
  readonly type: string;
  readonly parameter: string;
  readonly second?: string;
}[];

/** A rule with a name, an event, the conditions people use most (priority, assigned or not, the subject contains, a tag) and one action; the backend checks the whole rule. */
function NewRuleForm(props: { readonly onDone: () => void; readonly onCancel: () => void }): ReactNode {
  const t = useT();
  const client = useClient();
  const base: readonly FieldSpec[] = [
    { name: "name", label: t("helpdesk.rules.name"), required: true, maxLength: 100 },
    {
      name: "event",
      label: t("helpdesk.rules.event"),
      type: "select",
      required: true,
      options: ruleEvents.map((event) => ({ value: event, label: t(`helpdesk.rules.event.${event}`) })),
    },
    {
      name: "priority",
      label: t("helpdesk.rules.ifPriority"),
      type: "select",
      options: ticketPriorities.map((priority) => ({
        value: priority,
        label: t(`helpdesk.priority.${priority}`),
      })),
    },
    {
      name: "assigned",
      label: t("helpdesk.rules.ifAssigned"),
      type: "select",
      options: [
        { value: "yes", label: t("helpdesk.rules.assigned.yes") },
        { value: "no", label: t("helpdesk.rules.assigned.no") },
      ],
    },
    { name: "subjectContains", label: t("helpdesk.rules.ifSubject"), maxLength: 100 },
    { name: "tag", label: t("helpdesk.rules.ifTag"), maxLength: 50 },
    {
      name: "action",
      label: t("helpdesk.rules.action"),
      type: "select",
      required: true,
      options: ruleActionTypes.map((action) => ({
        value: action.type,
        label: t(`helpdesk.rules.action.${action.type}`),
      })),
    },
    {
      name: "parameter",
      label: t("helpdesk.rules.parameter"),
      help: t("helpdesk.rules.parameterHelp"),
      required: true,
    },
  ];
  // The text of a notification is asked for only when the chosen action takes one.
  const specs = (values: Values): readonly FieldSpec[] =>
    ruleActionTypes.some((action) => action.type === values.action && "second" in action)
      ? [
          ...base,
          {
            name: "parameter2",
            label: t("helpdesk.rules.parameter2"),
            help: t("helpdesk.rules.parameter2Help"),
            required: true,
            maxLength: 1000,
          },
        ]
      : base;
  return (
    <SimpleForm
      prefix="rule-new"
      specs={specs}
      submitLabel={t("helpdesk.create")}
      onCancel={props.onCancel}
      send={(values, key) => {
        const action = ruleActionTypes.find((candidate) => candidate.type === values.action);
        const condition = {
          priority: orNull(values.priority) === null ? null : [(values.priority ?? "").trim()],
          assigned: values.assigned === "yes" ? true : values.assigned === "no" ? false : null,
          subjectContains: orNull(values.subjectContains),
          tag: orNull(values.tag) === null ? null : [(values.tag ?? "").trim()],
        };
        return client.post("/api/v1/helpdesk/triggers", {
          body: {
            name: (values.name ?? "").trim(),
            event: values.event ?? "",
            condition,
            actions: [
              {
                type: action?.type ?? "",
                [action?.parameter ?? "value"]: (values.parameter ?? "").trim(),
                ...(action !== undefined && "second" in action
                  ? { [action.second]: (values.parameter2 ?? "").trim() }
                  : {}),
              },
            ],
          },
          headers: { "Idempotency-Key": key },
        });
      }}
      onDone={props.onDone}
    />
  );
}

function ListState<T>(props: {
  readonly state:
    | { readonly state: "loading" }
    | { readonly state: "failed"; readonly problem: Parameters<typeof ProblemAlert>[0]["problem"] }
    | { readonly state: "done"; readonly value: { readonly items: readonly T[] } };
  readonly none: string;
  readonly children: (items: readonly T[]) => ReactNode;
}): ReactNode {
  const t = useT();
  const { state } = props;
  if (state.state === "loading") {
    return <Spinner label={t("helpdesk.loading")} />;
  }
  if (state.state === "failed") {
    return <ProblemAlert problem={state.problem} />;
  }
  return state.value.items.length === 0 ? (
    <EmptyState>{props.none}</EmptyState>
  ) : (
    <>{props.children(state.value.items)}</>
  );
}

function SimpleForm<R extends { readonly id: string }>(props: {
  readonly prefix: string;
  readonly specs: readonly FieldSpec[] | ((values: Values) => readonly FieldSpec[]);
  readonly submitLabel: string;
  readonly send: (values: Values, key: string) => Promise<R>;
  readonly onDone: (created: R) => void;
  readonly onCancel: () => void;
}): ReactNode {
  const t = useT();
  const change = useChange();
  const [values, setValues] = useState<Values>({});
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void change
          .run((key) => props.send(values, key), { create: true })
          .then((created) => {
            if (created !== undefined) {
              props.onDone(created);
            }
          });
      }}
    >
      <Stack>
        <Fields
          prefix={props.prefix}
          specs={typeof props.specs === "function" ? props.specs(values) : props.specs}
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
            {props.submitLabel}
          </Button>
        </FormActions>
      </Stack>
    </form>
  );
}
