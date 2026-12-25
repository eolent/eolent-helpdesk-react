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
import type { HelpdeskClient } from "./api.ts";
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

const day = (offset: number): string => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

interface Range {
  readonly from: string;
  readonly to: string;
}
type Loader<R> = (client: HelpdeskClient, range: Range, signal: AbortSignal) => Promise<R>;

// One loader per report, each with its literal path, so the call is typed by the description.
const loaders: { readonly [K in keyof ReportOf]: Loader<ReportOf[K]> } = {
  volume: (client, range, signal) => client.get("/api/v1/helpdesk/reports/volume", { query: range, signal }),
  times: (client, range, signal) => client.get("/api/v1/helpdesk/reports/times", { query: range, signal }),
  due: (client, range, signal) => client.get("/api/v1/helpdesk/reports/due", { query: range, signal }),
  satisfaction: (client, range, signal) =>
    client.get("/api/v1/helpdesk/reports/satisfaction", { query: range, signal }),
  time: (client, range, signal) => client.get("/api/v1/helpdesk/reports/time", { query: range, signal }),
  backlog: (client, range, signal) =>
    client.get("/api/v1/helpdesk/reports/backlog", { query: range, signal }),
};

function useReport<K extends keyof ReportOf>(
  name: K,
  from: string,
  to: string,
): { readonly result: Loaded<ReportOf[K]> } {
  const client = useClient();
  return useResource((signal) => loaders[name](client, { from, to }, signal), [client, name, from, to]);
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
