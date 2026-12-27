import { useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import { useAccess } from "@eolent/core/react";
import { ProblemAlert, useSearchState, useT } from "@eolent/shell";
import { useChange, useResource } from "@eolent/shell/data";
import { Badge, Button, EmptyState, Inline, Input, Page, Spinner, Stack, Text } from "@eolent/ui";
import { useClient } from "./client.tsx";

/** The permission that edits the lists of a tenant. */
export const manageOptions = "Helpdesk.Options.Manage";

/** The lists a tenant keeps; the six statuses are fixed, so that list only renames. */
export const optionKinds = ["category", "closeReason", "statusName"] as const;

/** The lists of a tenant (`/helpdesk/options`, `?kind=`): the ticket categories, the close reasons and the names of the six statuses; names are in the language of the person who edits, other languages stay. */
export function OptionsPage(): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const [{ kind }, setSearch] = useSearchState({ kind: "category" });
  const current = optionKinds.find((item) => item === kind) ?? "category";
  const language = "en";
  const options = useResource(
    (signal) => client.get("/api/v1/helpdesk/options/{kind}", { path: { kind: current }, signal }),
    [client, current],
  );
  const canManage = useAccess()?.has(manageOptions) ?? false;
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  return (
    <Page title={t("helpdesk.options.title")} gap="xl">
      <Inline>
        {optionKinds.map((item) => (
          <Button
            key={item}
            variant={item === current ? "default" : "outline"}
            onClick={() => {
              setSearch({ kind: item });
            }}
          >
            {t(`helpdesk.options.kind.${item}`)}
          </Button>
        ))}
      </Inline>
      {options.result.state === "loading" ? <Spinner label={t("helpdesk.loading")} /> : null}
      {options.result.state === "failed" ? <ProblemAlert problem={options.result.problem} /> : null}
      {options.result.state === "done" && options.result.value.items.length === 0 ? (
        <EmptyState>{t("helpdesk.options.none")}</EmptyState>
      ) : null}
      {options.result.state === "done"
        ? options.result.value.items.map((option) => (
            <OptionRow
              key={`${option.id}-${option.version}`}
              option={option}
              language={language}
              canManage={canManage}
              canDeactivate={current !== "statusName"}
              pending={change.pending}
              save={(body) =>
                change
                  .run((key) =>
                    client.patch("/api/v1/helpdesk/option-values/{optionId}", {
                      path: { optionId: option.id },
                      body,
                      headers: { "If-Match": ifMatch(option), "Idempotency-Key": key },
                    }),
                  )
                  .then(options.reload)
              }
            />
          ))
        : null}
      {canManage && current !== "statusName" ? (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            const trimmed = name.trim();
            if (trimmed === "") {
              return;
            }
            void change
              .run(
                (key) =>
                  client.post("/api/v1/helpdesk/options/{kind}", {
                    path: { kind: current },
                    body: {
                      code: code.trim() === "" ? null : code.trim(),
                      names: { [language]: trimmed },
                      position: null,
                    },
                    headers: { "Idempotency-Key": key },
                  }),
                { create: true },
              )
              .then((created) => {
                if (created !== undefined) {
                  setCode("");
                  setName("");
                  options.reload();
                }
              });
          }}
        >
          <Inline>
            <Input
              aria-label={t("helpdesk.options.name")}
              placeholder={t("helpdesk.options.name")}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
              }}
            />
            <Input
              aria-label={t("helpdesk.options.code")}
              placeholder={t("helpdesk.options.code")}
              value={code}
              onChange={(event) => {
                setCode(event.target.value);
              }}
            />
            <Button type="submit" disabled={change.pending}>
              {t("helpdesk.options.add")}
            </Button>
          </Inline>
        </form>
      ) : null}
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
    </Page>
  );
}

function OptionRow(props: {
  readonly option: {
    readonly code: string;
    readonly names: Readonly<Record<string, string>>;
    readonly active: boolean;
  };
  readonly language: string;
  readonly canManage: boolean;
  readonly canDeactivate: boolean;
  readonly pending: boolean;
  readonly save: (body: { names?: Record<string, string>; active?: boolean }) => Promise<unknown>;
}): ReactNode {
  const t = useT();
  const [name, setName] = useState(props.option.names[props.language] ?? "");
  const changed = name.trim() !== (props.option.names[props.language] ?? "") && name.trim() !== "";
  return (
    <Stack>
      <Inline>
        {props.canManage ? (
          <Input
            aria-label={props.option.code}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
        ) : (
          <Text>{name}</Text>
        )}
        <Badge>{props.option.code}</Badge>
        {props.canManage ? (
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={props.pending || !changed}
              onClick={() => {
                void props.save({ names: { ...props.option.names, [props.language]: name.trim() } });
              }}
            >
              {t("helpdesk.options.rename")}
            </Button>
            {props.canDeactivate ? (
              <Button
                variant="outline"
                size="sm"
                disabled={props.pending}
                onClick={() => {
                  void props.save({ active: false });
                }}
              >
                {t("helpdesk.options.deactivate")}
              </Button>
            ) : null}
          </>
        ) : null}
      </Inline>
    </Stack>
  );
}
