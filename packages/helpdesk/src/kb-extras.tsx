import { useState } from "react";
import type { ReactNode } from "react";
import { Allowed } from "@eolent/core/react";
import { ProblemAlert, useT } from "@eolent/shell";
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
  Inline,
  Spinner,
  Stack,
  Text,
} from "@eolent/ui";
import { useClient } from "./client.tsx";
import { useDateTime } from "./format.ts";
import { articleVisibilities } from "./types.ts";

const manageArticles = "Helpdesk.Articles.Manage";

/** The published versions of an article, newest first, for those who edit the knowledge base. */
export function ArticleVersions(props: { readonly articleId: string }): ReactNode {
  const t = useT();
  const client = useClient();
  const dateTime = useDateTime();
  const versions = useResource(
    (signal) =>
      client.get("/api/v1/helpdesk/articles/{articleId}/versions", {
        path: { articleId: props.articleId },
        signal,
      }),
    [client, props.articleId],
  );
  return (
    <Allowed permission={manageArticles}>
      <Card>
        <CardHeader>
          <CardTitle>{t("helpdesk.kb.versions")}</CardTitle>
        </CardHeader>
        <CardContent>
          {versions.result.state === "loading" ? <Spinner label={t("helpdesk.loading")} /> : null}
          {versions.result.state === "failed" ? <ProblemAlert problem={versions.result.problem} /> : null}
          {versions.result.state === "done" && versions.result.value.items.length === 0 ? (
            <Text tone="muted">{t("helpdesk.kb.noVersions")}</Text>
          ) : null}
          {versions.result.state === "done"
            ? versions.result.value.items.map((version) => (
                <Inline key={version.id}>
                  <Text>{version.title}</Text>
                  <Text tone="muted">{dateTime(version.publishedAt)}</Text>
                </Inline>
              ))
            : null}
        </CardContent>
      </Card>
    </Allowed>
  );
}

/** The categories of the knowledge base; an editor adds one with its name in one language. */
export function ArticleCategories(): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const categories = useResource(
    (signal) => client.get("/api/v1/helpdesk/article-categories", { signal }),
    [client],
  );
  const [values, setValues] = useState<Values>({ language: "en", visibility: "internal" });
  const specs: readonly FieldSpec[] = [
    { name: "name", label: t("helpdesk.kb.cat.name"), required: true, maxLength: 100 },
    { name: "language", label: t("helpdesk.kb.field.language"), required: true, maxLength: 10 },
    {
      name: "visibility",
      label: t("helpdesk.kb.field.visibility"),
      type: "select",
      options: articleVisibilities.map((visibility) => ({
        value: visibility,
        label: t(`helpdesk.kb.visibility.${visibility}`),
      })),
    },
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("helpdesk.kb.categories")}</CardTitle>
      </CardHeader>
      <CardContent>
        <Stack>
          {categories.result.state === "loading" ? <Spinner label={t("helpdesk.loading")} /> : null}
          {categories.result.state === "failed" ? <ProblemAlert problem={categories.result.problem} /> : null}
          {categories.result.state === "done" && categories.result.value.items.length === 0 ? (
            <Text tone="muted">{t("helpdesk.kb.cat.none")}</Text>
          ) : null}
          {categories.result.state === "done"
            ? categories.result.value.items.map((category) => (
                <Inline key={category.id}>
                  <Text>{Object.values(category.names).join(" / ")}</Text>
                  <Badge>{t(`helpdesk.kb.visibility.${category.visibility}`)}</Badge>
                </Inline>
              ))
            : null}
          <Allowed permission={manageArticles}>
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                const name = (values.name ?? "").trim();
                if (name === "") {
                  return;
                }
                void change
                  .run(
                    (key) =>
                      client.post("/api/v1/helpdesk/article-categories", {
                        body: {
                          names: { [values.language ?? "en"]: name },
                          sortOrder: null,
                          visibility: values.visibility ?? "internal",
                        },
                        headers: { "Idempotency-Key": key },
                      }),
                    { create: true },
                  )
                  .then((created) => {
                    if (created !== undefined) {
                      setValues({ ...values, name: "" });
                      categories.reload();
                    }
                  });
              }}
            >
              <Stack>
                <Fields
                  prefix="category-new"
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
                    {t("helpdesk.kb.cat.add")}
                  </Button>
                </FormActions>
              </Stack>
            </form>
          </Allowed>
        </Stack>
      </CardContent>
    </Card>
  );
}
