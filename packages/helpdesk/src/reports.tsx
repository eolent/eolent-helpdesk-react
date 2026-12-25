import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { ProblemAlert, useT } from "@eolent/shell";
import { useResource } from "@eolent/shell/data";
import type { Loaded } from "@eolent/shell/data";
import {
  Alert,
  AlertDescription,
  Page,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Spinner,
  Stack,
  Text,
} from "@eolent/ui";
import { useClient } from "./client.tsx";
import type {
  BacklogReport,
  DueReport,
  SatisfactionReport,
  TimeReport,
  TimesReport,
  VolumeReport,
} from "./types.ts";

/** The permission of the report pages. */
export const readReports = "Helpdesk.Reports.Read";

interface ReportOf {
  readonly volume: VolumeReport;
  readonly times: TimesReport;
  readonly due: DueReport;
  readonly satisfaction: SatisfactionReport;
  readonly time: TimeReport;
  readonly backlog: BacklogReport;
}

// The report operations read `from`, `to` and the optional filters from the query but the description does not declare them (the generated option type has no `query`), so the call goes through this narrow shape.
type QueryGet = (
  path: string,
  options: { readonly query: Readonly<Record<string, string>>; readonly signal: AbortSignal },
) => Promise<unknown>;

const day = (offset: number): string => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

function useReport<K extends keyof ReportOf>(
  name: K,
  from: string,
  to: string,
): { readonly result: Loaded<ReportOf[K]> } {
  const client = useClient();
  return useResource(
    async (signal) => {
      const get = client.get as unknown as QueryGet;
      return (await get(`/api/v1/helpdesk/reports/${name}`, { query: { from, to }, signal })) as ReportOf[K];
    },
    [client, name, from, to],
  );
}

const minutesOf = (seconds: number | null): string =>
  seconds === null ? "–" : String(Math.round(seconds / 60));

function Section<K extends keyof ReportOf>(props: {
  readonly name: K;
  readonly title: string;
  readonly from: string;
  readonly to: string;
  readonly children: (report: ReportOf[K]) => ReactNode;
}): ReactNode {
  const t = useT();
  const { result } = useReport(props.name, props.from, props.to);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{props.title}</CardTitle>
      </CardHeader>
      <CardContent>
        {result.state === "loading" ? <Spinner label={t("helpdesk.loading")} /> : null}
        {result.state === "failed" ? <ProblemAlert problem={result.problem} /> : null}
        {result.state === "done" ? (
          <Stack>
            {props.children(result.value)}
            {result.value.truncated ? (
              <Alert>
                <AlertDescription>{t("helpdesk.reports.truncated")}</AlertDescription>
              </Alert>
            ) : null}
          </Stack>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** The reports (`/helpdesk/reports`): one range of days for volume, response and resolution times, due times, satisfaction, time spent and the backlog now. */
export function ReportsPage(): ReactNode {
  const t = useT();
  const [from, setFrom] = useState(() => day(-30));
  const [to, setTo] = useState(() => day(0));
  const valid = useMemo(() => from <= to, [from, to]);
  return (
    <Page title={t("helpdesk.reports.title")} gap="xl">
      <Stack>
        <Label htmlFor="report-from">{t("helpdesk.reports.from")}</Label>
        <Input
          id="report-from"
          type="date"
          value={from}
          onChange={(event) => {
            setFrom(event.target.value);
          }}
        />
        <Label htmlFor="report-to">{t("helpdesk.reports.to")}</Label>
        <Input
          id="report-to"
          type="date"
          value={to}
          onChange={(event) => {
            setTo(event.target.value);
          }}
        />
        {valid ? (
          <>
            <Section name="volume" title={t("helpdesk.reports.volume")} from={from} to={to}>
              {(report) => (
                <Text>
                  {t("helpdesk.reports.volumeTotals", { created: report.created, solved: report.solved })}
                </Text>
              )}
            </Section>
            <Section name="times" title={t("helpdesk.reports.times")} from={from} to={to}>
              {(report) => (
                <>
                  <Text>
                    {t("helpdesk.reports.firstResponse", {
                      median: minutesOf(report.firstResponse.median),
                      p90: minutesOf(report.firstResponse.p90),
                    })}
                  </Text>
                  <Text>
                    {t("helpdesk.reports.resolution", {
                      median: minutesOf(report.resolution.median),
                      p90: minutesOf(report.resolution.p90),
                    })}
                  </Text>
                </>
              )}
            </Section>
            <Section name="due" title={t("helpdesk.reports.due")} from={from} to={to}>
              {(report) => (
                <Text>
                  {t("helpdesk.reports.dueTotals", {
                    met: report.resolution.met,
                    missed: report.resolution.missed,
                    overdue: report.overdueResolution,
                  })}
                </Text>
              )}
            </Section>
            <Section name="satisfaction" title={t("helpdesk.reports.satisfaction")} from={from} to={to}>
              {(report) => (
                <Text>{t("helpdesk.reports.ratings", { good: report.good, bad: report.bad })}</Text>
              )}
            </Section>
            <Section name="time" title={t("helpdesk.reports.time")} from={from} to={to}>
              {(report) => (
                <Text>
                  {t("helpdesk.reports.minutes", {
                    minutes: report.minutes,
                    billable: report.billableMinutes,
                  })}
                </Text>
              )}
            </Section>
            <Section name="backlog" title={t("helpdesk.reports.backlog")} from={from} to={to}>
              {(report) => <Text>{t("helpdesk.reports.backlogNow", { open: report.now.open })}</Text>}
            </Section>
          </>
        ) : (
          <Text tone="muted">{t("helpdesk.reports.rangeInvalid")}</Text>
        )}
      </Stack>
    </Page>
  );
}
