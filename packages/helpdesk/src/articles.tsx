import { useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import { Allowed } from "@eolent/core/react";
import { ProblemAlert, RecordSection, useSearchState, useT } from "@eolent/shell";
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
import { ArticleCategories, ArticleVersions } from "./kb-extras.tsx";
import { articleVisibilities } from "./types.ts";
import type { ArticleResponse } from "./types.ts";

/** The permission that edits the knowledge base. */
export const manageArticles = "Helpdesk.Articles.Manage";

/** The knowledge base (`/helpdesk/articles`): the articles the caller may read; a reader opens one (`?article=<id>`) and says whether it helped, an editor also creates, edits, publishes and unpublishes. */
export function KnowledgeBasePage(): ReactNode {
  const t = useT();
  const client = useClient();
  const [{ article }, setSearch] = useSearchState({ article: "" });
  const [creating, setCreating] = useState(false);
  const articles = useResource((signal) => client.get("/api/v1/helpdesk/articles", { signal }), [client]);
  return (
    <Page title={t("helpdesk.kb.title")} gap="xl">
      <Allowed permission={manageArticles}>
        {creating ? (
          <NewArticle
            onCancel={() => {
              setCreating(false);
            }}
            onCreated={(id) => {
              setCreating(false);
              articles.reload();
              setSearch({ article: id });
            }}
          />
        ) : (
          <Button
            onClick={() => {
              setCreating(true);
            }}
          >
            {t("helpdesk.kb.new")}
          </Button>
        )}
      </Allowed>
      {articles.result.state === "loading" ? <Spinner label={t("helpdesk.loading")} /> : null}
      {articles.result.state === "failed" ? <ProblemAlert problem={articles.result.problem} /> : null}
      {articles.result.state === "done" && articles.result.value.items.length === 0 ? (
        <EmptyState>{t("helpdesk.kb.none")}</EmptyState>
      ) : null}
      {articles.result.state === "done"
        ? articles.result.value.items.map((item) => (
            <Inline key={item.id}>
              <Button
                variant="ghost"
                onClick={() => {
                  setSearch({ article: item.id });
                }}
              >
                {item.title}
              </Button>
              <Badge>{t(`helpdesk.kb.state.${item.state}`)}</Badge>
              <Text tone="muted">{t(`helpdesk.kb.visibility.${item.visibility}`)}</Text>
            </Inline>
          ))
        : null}
      <ArticleCategories />
      {article === "" ? null : (
        <ArticleView
          key={article}
          id={article}
          onChanged={articles.reload}
          onClose={() => {
            setSearch({ article: "" });
          }}
        />
      )}
    </Page>
  );
}

function useArticleSpecs(): readonly FieldSpec[] {
  const t = useT();
  return [
    { name: "title", label: t("helpdesk.kb.field.title"), required: true, maxLength: 200 },
    { name: "language", label: t("helpdesk.kb.field.language"), required: true, maxLength: 10 },
    { name: "slug", label: t("helpdesk.kb.field.slug"), maxLength: 100 },
    {
      name: "visibility",
      label: t("helpdesk.kb.field.visibility"),
      type: "select",
      options: articleVisibilities.map((visibility) => ({
        value: visibility,
        label: t(`helpdesk.kb.visibility.${visibility}`),
      })),
    },
    { name: "body", label: t("helpdesk.kb.field.body"), type: "textarea", wide: true, required: true },
  ];
}

function NewArticle(props: {
  readonly onCreated: (id: string) => void;
  readonly onCancel: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const specs = useArticleSpecs();
  const [values, setValues] = useState<Values>({ language: "en", visibility: "internal" });
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const title = (values.title ?? "").trim();
        const body = (values.body ?? "").trim();
        if (title === "" || body === "") {
          return;
        }
        const slug = (values.slug ?? "").trim();
        void change
          .run(
            (key) =>
              client.post("/api/v1/helpdesk/articles", {
                body: {
                  categoryId: null,
                  title,
                  body,
                  language: values.language ?? "en",
                  visibility: values.visibility ?? "internal",
                  slug: slug === "" ? null : slug,
                },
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
          prefix="article-new"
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
            {t("helpdesk.kb.create")}
          </Button>
        </FormActions>
      </Stack>
    </form>
  );
}

function ArticleView(props: {
  readonly id: string;
  readonly onChanged: () => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const specs = useArticleSpecs();
  const toggle = (target: "publish" | "unpublish") => ({
    id: target,
    label: t(`helpdesk.kb.${target}`),
    permission: manageArticles,
    shown: (article: ArticleResponse) =>
      target === "publish"
        ? article.state === "draft" || article.hasDraftChanges
        : article.state === "published",
    success: null,
    run: (article: ArticleResponse, key: string) =>
      client.post(`/api/v1/helpdesk/articles/{articleId}/actions/${target}`, {
        path: { articleId: article.id },
        headers: { "If-Match": ifMatch(article), "Idempotency-Key": key },
      }),
  });
  const [current, setCurrent] = useState<ArticleResponse | undefined>(undefined);
  return (
    <Stack>
      <RecordSection<ArticleResponse>
        key={props.id}
        load={async (signal) => {
          const article = await client.get("/api/v1/helpdesk/articles/{articleId}", {
            path: { articleId: props.id },
            signal,
          });
          setCurrent(article);
          return article;
        }}
        title={(article) => article.title}
        stateField="state"
        fields={[
          ...specs,
          { name: "state", label: t("helpdesk.field.status"), readOnly: true, display: "badge" },
        ]}
        actions={[toggle("publish"), toggle("unpublish")]}
        update={{
          permission: manageArticles,
          save: (article, changes) =>
            client.patch("/api/v1/helpdesk/articles/{articleId}", {
              path: { articleId: article.id },
              body: changes,
              headers: { "If-Match": ifMatch(article) },
            }),
        }}
        onChanged={props.onChanged}
        onClose={props.onClose}
      />
      {current === undefined ? null : <Helpful article={current} />}
      <ArticleVersions key={`v-${props.id}-${current?.version ?? ""}`} articleId={props.id} />
    </Stack>
  );
}

function Helpful(props: { readonly article: ArticleResponse }): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const [answered, setAnswered] = useState(false);
  if (props.article.state !== "published") {
    return null;
  }
  const rate = (helpful: boolean): void => {
    void change
      .run((key) =>
        client.post("/api/v1/helpdesk/articles/{articleId}/actions/rate", {
          path: { articleId: props.article.id },
          body: { helpful },
          headers: { "Idempotency-Key": key },
        }),
      )
      .then(() => {
        setAnswered(true);
      });
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("helpdesk.kb.helpful")}</CardTitle>
      </CardHeader>
      <CardContent>
        {answered ? (
          <Text>{t("helpdesk.kb.thanks")}</Text>
        ) : (
          <Inline>
            <Button
              variant="outline"
              disabled={change.pending}
              onClick={() => {
                rate(true);
              }}
            >
              {t("helpdesk.kb.yes")}
            </Button>
            <Button
              variant="outline"
              disabled={change.pending}
              onClick={() => {
                rate(false);
              }}
            >
              {t("helpdesk.kb.no")}
            </Button>
          </Inline>
        )}
        {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
      </CardContent>
    </Card>
  );
}
