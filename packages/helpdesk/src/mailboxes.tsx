import { useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import { Allowed } from "@eolent/core/react";
import { ProblemAlert, RecordSection, useSearchState, useT } from "@eolent/shell";
import { useChange, useResource } from "@eolent/shell/data";
import { Fields, FormActions } from "@eolent/shell/forms";
import type { FieldSpec, Values } from "@eolent/shell/forms";
import { Badge, Button, EmptyState, Inline, Page, Spinner, Stack, Text } from "@eolent/ui";
import { useClient } from "./client.tsx";
import type { MailboxResponse } from "./types.ts";

/** The permission that manages the mailboxes. */
export const manageMailboxes = "Helpdesk.Mailboxes.Manage";

const folderNames = (text: string | undefined): string[] =>
  (text ?? "")
    .split(/\n/)
    .map((name) => name.trim())
    .filter((name) => name !== "");

// A port that is not a whole number goes as null, and the backend refuses it.
const portOf = (text: string | null | undefined): number | null => {
  const trimmed = (text ?? "").trim();
  if (trimmed === "") {
    return null;
  }
  // Only a whole number is a port; anything else goes as null, which the backend refuses as a missing port.
  return /^\d+$/.test(trimmed) ? Number(trimmed) : null;
};

type Shown = MailboxResponse & { readonly hasPassword: boolean };

/** The mailboxes support mail is read from (`/helpdesk/mailboxes`, `Helpdesk.Mailboxes.Manage`): a list with the state of each, a form to add one, and for one mailbox its server, folders and state, with change, pause or switch on, and removal. The password is only written. */
export function MailboxesPage(): ReactNode {
  const t = useT();
  const client = useClient();
  const [{ mailbox }, setSearch] = useSearchState({ mailbox: "" });
  const [creating, setCreating] = useState(false);
  const mailboxes = useResource((signal) => client.get("/api/v1/helpdesk/mailboxes", { signal }), [client]);
  const specs: readonly FieldSpec[] = [
    { name: "name", label: t("helpdesk.mailbox.name"), required: true, maxLength: 100 },
    { name: "host", label: t("helpdesk.mailbox.host"), required: true, maxLength: 255 },
    { name: "port", label: t("helpdesk.mailbox.port"), type: "integer", required: true },
    { name: "userName", label: t("helpdesk.mailbox.userName"), required: true, maxLength: 255 },
    {
      name: "password",
      label: t("helpdesk.mailbox.password"),
      secret: true,
      setField: "hasPassword",
      help: t("helpdesk.mailbox.resetNote"),
    },
    {
      name: "folders",
      label: t("helpdesk.mailbox.folders"),
      type: "textarea",
      help: t("helpdesk.mailbox.foldersHelp"),
    },
  ];
  return (
    <Page title={t("helpdesk.mailbox.title")} gap="xl">
      <Allowed permission={manageMailboxes}>
        {creating ? (
          <NewMailbox
            specs={specs}
            onCancel={() => {
              setCreating(false);
            }}
            onDone={(created) => {
              setCreating(false);
              mailboxes.reload();
              setSearch({ mailbox: created.id });
            }}
          />
        ) : (
          <Button
            onClick={() => {
              setCreating(true);
            }}
          >
            {t("helpdesk.mailbox.new")}
          </Button>
        )}
      </Allowed>
      <MailboxList
        state={mailboxes.result}
        onOpen={(id) => {
          setSearch({ mailbox: id });
        }}
      />
      {mailbox === "" ? null : (
        <RecordSection<Shown>
          key={mailbox}
          load={async (signal) => ({
            ...(await client.get("/api/v1/helpdesk/mailboxes/{mailboxId}", {
              path: { mailboxId: mailbox },
              signal,
            })),
            hasPassword: true,
          })}
          title={(item) => item.name}
          stateField="status"
          fields={[
            ...specs.filter((spec) => spec.name !== "folders"),
            { name: "status", label: t("helpdesk.mailbox.status"), readOnly: true, display: "badge" },
            {
              name: "folders",
              label: t("helpdesk.mailbox.folders"),
              type: "textarea",
              help: t("helpdesk.mailbox.foldersHelp"),
            },
            {
              name: "lastPolledAt",
              label: t("helpdesk.mailbox.lastPolled"),
              readOnly: true,
              display: "datetime",
            },
          ]}
          actions={[
            {
              id: "toggle",
              label: t("helpdesk.mailbox.toggle"),
              permission: manageMailboxes,
              success: null,
              run: (item, key) =>
                client.patch("/api/v1/helpdesk/mailboxes/{mailboxId}", {
                  path: { mailboxId: item.id },
                  body: { active: item.status !== "active" },
                  headers: { "If-Match": ifMatch(item), "Idempotency-Key": key },
                }),
            },
          ]}
          update={{
            permission: manageMailboxes,
            valuesOf: (item) => ({
              name: item.name,
              host: item.host,
              port: String(item.port),
              userName: item.userName,
              password: "",
              folders: item.folders.join("\n"),
            }),
            save: (item, changes) =>
              client.patch("/api/v1/helpdesk/mailboxes/{mailboxId}", {
                path: { mailboxId: item.id },
                body: {
                  ...changes,
                  ...("port" in changes ? { port: portOf(changes.port) } : {}),
                  ...("folders" in changes ? { folders: folderNames(changes.folders ?? undefined) } : {}),
                },
                headers: { "If-Match": ifMatch(item) },
              }),
          }}
          remove={{
            id: "remove",
            label: t("helpdesk.mailbox.remove"),
            permission: manageMailboxes,
            ask: {
              title: t("helpdesk.mailbox.removeAsk"),
              detail: t("helpdesk.mailbox.removeBody"),
              confirmLabel: t("helpdesk.mailbox.remove"),
            },
            run: (item) =>
              client.delete("/api/v1/helpdesk/mailboxes/{mailboxId}", { path: { mailboxId: item.id } }),
          }}
          onChanged={mailboxes.reload}
          onRemoved={() => {
            setSearch({ mailbox: "" });
            mailboxes.reload();
          }}
          onClose={() => {
            setSearch({ mailbox: "" });
          }}
        />
      )}
    </Page>
  );
}

function MailboxList(props: {
  readonly state: ReturnType<typeof useResource<{ readonly items: readonly MailboxResponse[] }>>["result"];
  readonly onOpen: (id: string) => void;
}): ReactNode {
  const t = useT();
  const { state } = props;
  if (state.state === "loading") {
    return <Spinner label={t("helpdesk.loading")} />;
  }
  if (state.state === "failed") {
    return <ProblemAlert problem={state.problem} />;
  }
  if (state.value.items.length === 0) {
    return <EmptyState>{t("helpdesk.mailbox.none")}</EmptyState>;
  }
  return (
    <Stack>
      {state.value.items.map((item) => (
        <Inline key={item.id}>
          <Button
            variant="ghost"
            onClick={() => {
              props.onOpen(item.id);
            }}
          >
            {item.name}
          </Button>
          <Badge>{t(`helpdesk.mailbox.status.${item.status}`)}</Badge>
          <Text tone="muted">{item.host}</Text>
        </Inline>
      ))}
    </Stack>
  );
}

function NewMailbox(props: {
  readonly specs: readonly FieldSpec[];
  readonly onDone: (created: MailboxResponse) => void;
  readonly onCancel: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const [values, setValues] = useState<Values>({ port: "993" });
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void change
          .run(
            (key) =>
              client.post("/api/v1/helpdesk/mailboxes", {
                body: {
                  name: (values.name ?? "").trim(),
                  host: (values.host ?? "").trim(),
                  port: portOf(values.port),
                  userName: (values.userName ?? "").trim(),
                  password: values.password ?? "",
                  folders: folderNames(values.folders),
                },
                headers: { "Idempotency-Key": key },
              }),
            { create: true },
          )
          .then((created) => {
            if (created !== undefined) {
              props.onDone(created);
            }
          });
      }}
    >
      <Stack>
        <Fields
          prefix="mailbox-new"
          specs={props.specs}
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
            {t("helpdesk.create")}
          </Button>
        </FormActions>
      </Stack>
    </form>
  );
}
