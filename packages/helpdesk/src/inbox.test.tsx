// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  KnowledgeBasePage,
  PortalPage,
  ReportsPage,
  MailboxesPage,
  OptionsPage,
  RulesPage,
  TeamsPage,
  TicketDetail,
  TicketInboxPage,
  helpdeskModule,
} from "./index.ts";
import { Wrapper, fakeClient } from "./test-support.tsx";

afterEach(cleanup);

const ticket = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: "11111111-1111-4111-8111-111111111111",
  number: 41,
  subject: "Printer is on fire",
  requesterKind: "user",
  requesterId: "22222222-2222-4222-8222-222222222222",
  companyId: null,
  status: "open",
  priority: "high",
  category: null,
  teamId: null,
  assigneeId: null,
  channel: "web",
  lastMessageAt: "2020-01-02T10:00:00Z",
  createdAt: "2020-01-01T09:00:00Z",
  version: 1,
  ...overrides,
});

const page = (items: Record<string, unknown>[]): Record<string, unknown> => ({
  items,
  nextCursor: null,
  totalCount: null,
});

describe("the ticket inbox", () => {
  it("lists the tickets with their status and priority in words", async () => {
    const fake = fakeClient({
      "GET /api/v1/helpdesk/views": () => ({ items: [] }),
      "GET /api/v1/helpdesk/tickets": () => page([ticket()]),
    });
    render(
      <Wrapper client={fake.client} permissions={["Helpdesk.Tickets.Read"]}>
        <TicketInboxPage />
      </Wrapper>,
    );
    expect(await screen.findByText("Printer is on fire")).toBeTruthy();
    expect(screen.getAllByText("Open").length).toBeGreaterThan(0);
    expect(screen.getAllByText("High").length).toBeGreaterThan(0);
  });

  it("lists the tickets of a view when one is chosen", async () => {
    const viewId = "33333333-3333-4333-8333-333333333333";
    const fake = fakeClient({
      "GET /api/v1/helpdesk/views": () => ({
        items: [{ id: viewId, name: "Mine", builtIn: true, filter: {}, active: true, version: 1 }],
      }),
      "GET /api/v1/helpdesk/tickets": () => page([ticket()]),
      "GET /api/v1/helpdesk/views/{viewId}/tickets": () => page([ticket({ subject: "Only mine" })]),
    });
    render(
      <Wrapper client={fake.client} permissions={["Helpdesk.Tickets.Read"]}>
        <TicketInboxPage />
      </Wrapper>,
    );
    await screen.findByText("Printer is on fire");
    fireEvent.change(screen.getByLabelText("View"), { target: { value: viewId } });
    expect(await screen.findByText("Only mine")).toBeTruthy();
    await waitFor(() => {
      expect(fake.calls.some((call) => call.path === "/api/v1/helpdesk/views/{viewId}/tickets")).toBe(true);
    });
  });
});

describe("the module", () => {
  it("registers the inbox and the reports behind the permission to read tickets", () => {
    const module = helpdeskModule();
    expect(module.routes?.map((route) => route.path)).toEqual([
      "/helpdesk",
      "/helpdesk/reports",
      "/helpdesk/portal",
      "/helpdesk/articles",
      "/helpdesk/teams",
      "/helpdesk/replies",
      "/helpdesk/rules",
      "/helpdesk/mailboxes",
      "/helpdesk/options",
    ]);
    expect(module.routes?.[0]?.permission).toBe("Helpdesk.Tickets.Read");
  });
});

describe("the ticket page", () => {
  it("shows the conversation and sends an answer", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const messages: Record<string, unknown>[] = [
      {
        id: "m1",
        direction: "in",
        visibility: "public",
        authorKind: "requester",
        authorId: null,
        sentAt: "2020-01-01T09:00:00Z",
        body: "Smoke everywhere",
      },
    ];
    const fake = fakeClient({
      "GET /api/v1/helpdesk/views": () => ({ items: [] }),
      "GET /api/v1/helpdesk/tickets": () => page([ticket()]),
      "GET /api/v1/helpdesk/tickets/{ticketId}": () => ticket(),
      "GET /api/v1/helpdesk/tickets/{ticketId}/messages": () => ({ items: messages, nextCursor: null }),
      "POST /api/v1/helpdesk/tickets/{ticketId}/messages": () => ({ id: "m2" }),
    });
    render(
      <Wrapper client={fake.client} permissions={["Helpdesk.Tickets.Read", "Helpdesk.Tickets.Reply"]}>
        <TicketDetail id={id} onChanged={() => undefined} onClose={() => undefined} />
      </Wrapper>,
    );
    expect(await screen.findByText("Smoke everywhere")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Answer to the requester/), { target: { value: "On our way" } });
    fireEvent.click(screen.getByRole("button", { name: "Send answer" }));
    await waitFor(() => {
      expect(fake.calls.some((call) => call.method === "POST")).toBe(true);
    });
    const post = fake.calls.find((call) => call.method === "POST");
    expect((post?.options?.body as { body: string }).body).toBe("On our way");
    // The answer says which message the agent had read last (PRD AS5).
    expect((post?.options?.body as { seenUntil: string | null }).seenUntil).toBe(ticket().lastMessageAt);
    expect(screen.queryByRole("button", { name: "Add note" })).toBeNull();
  });
});

describe("the ticket page when an answer is refused", () => {
  it("reads the conversation again and keeps the text", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const fake = fakeClient({
      "GET /api/v1/helpdesk/views": () => ({ items: [] }),
      "GET /api/v1/helpdesk/tickets": () => page([ticket()]),
      "GET /api/v1/helpdesk/tickets/{ticketId}": () => ticket(),
      "GET /api/v1/helpdesk/tickets/{ticketId}/messages": () => ({ items: [], nextCursor: null }),
      "POST /api/v1/helpdesk/tickets/{ticketId}/messages": () => {
        throw new Error("collision");
      },
    });
    render(
      <Wrapper client={fake.client} permissions={["Helpdesk.Tickets.Read", "Helpdesk.Tickets.Reply"]}>
        <TicketDetail id={id} onChanged={() => undefined} onClose={() => undefined} />
      </Wrapper>,
    );
    const box = await screen.findByLabelText(/Answer to the requester/);
    fireEvent.change(box, { target: { value: "On our way" } });
    fireEvent.click(screen.getByRole("button", { name: "Send answer" }));
    await waitFor(() => {
      expect(
        fake.calls.filter((call) => call.method === "GET" && call.path.endsWith("/messages")).length,
      ).toBe(2);
    });
    expect(screen.getByLabelText<HTMLTextAreaElement>(/Answer to the requester/).value).toBe("On our way");
  });
});

describe("the reports page", () => {
  it("reads every report for the range and shows the totals", async () => {
    const empty = { truncated: false };
    const fake = fakeClient({
      "GET /api/v1/helpdesk/reports/volume": () => ({ items: [], created: 7, solved: 5, ...empty }),
      "GET /api/v1/helpdesk/reports/times": () => ({
        firstResponse: { count: 1, median: 600, p90: 1200 },
        firstResponseBusiness: { count: 0, median: null, p90: null },
        resolution: { count: 1, median: 3600, p90: null },
        resolutionBusiness: { count: 0, median: null, p90: null },
        ...empty,
      }),
      "GET /api/v1/helpdesk/reports/due": () => ({
        firstResponse: { met: 0, missed: 0, pending: 0 },
        resolution: { met: 3, missed: 1, pending: 0 },
        overdueFirstResponse: 0,
        overdueResolution: 2,
        ...empty,
      }),
      "GET /api/v1/helpdesk/reports/satisfaction": () => ({
        good: 4,
        bad: 1,
        goodShare: 0.8,
        comments: [],
        ...empty,
      }),
      "GET /api/v1/helpdesk/reports/time": () => ({
        minutes: 90,
        billableMinutes: 30,
        byUser: [],
        byTeam: [],
        byCompany: [],
        ...empty,
      }),
      "GET /api/v1/helpdesk/reports/backlog": () => ({
        days: [],
        now: { at: "x", open: 12, byStatus: [], byTeam: [], byAge: [] },
        ...empty,
      }),
    });
    render(
      <Wrapper client={fake.client} permissions={["Helpdesk.Reports.Read"]}>
        <ReportsPage />
      </Wrapper>,
    );
    expect(await screen.findByText("7 tickets created, 5 solved.")).toBeTruthy();
    expect(await screen.findByText("First response: median 10 min, 90th percentile 20 min.")).toBeTruthy();
    expect(await screen.findByText("12 tickets are open now.")).toBeTruthy();
    expect(fake.calls).toHaveLength(6);
    expect((fake.calls[0]?.options?.query as { from: string }).from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("the portal", () => {
  it("lists the requester's tickets, opens one and sends an answer", async () => {
    const id = "44444444-4444-4444-8444-444444444444";
    const own = {
      id,
      number: 9,
      subject: "Cannot sign in",
      status: "open",
      category: null,
      createdAt: "2020-01-01T09:00:00Z",
      lastMessageAt: "2020-01-02T09:00:00Z",
      solvedAt: null,
      closedAt: null,
      version: "1",
    };
    const fake = fakeClient({
      "GET /api/v1/helpdesk/portal/tickets": () => ({ items: [own] }),
      "GET /api/v1/helpdesk/portal/tickets/{ticketId}": () => own,
      "GET /api/v1/helpdesk/portal/tickets/{ticketId}/messages": () => ({
        items: [
          {
            id: "m1",
            direction: "out",
            authorKind: "agent",
            sentAt: "2020-01-02T09:00:00Z",
            body: "Try again now",
          },
        ],
        nextCursor: null,
      }),
      "POST /api/v1/helpdesk/portal/tickets/{ticketId}/messages": () => ({ id: "m2" }),
    });
    render(
      <Wrapper client={fake.client} permissions={["Helpdesk.Requester"]}>
        <PortalPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: /Cannot sign in/ }));
    expect(await screen.findByText("Try again now")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Your answer/), { target: { value: "Still failing" } });
    fireEvent.click(screen.getByRole("button", { name: "Send answer" }));
    await waitFor(() => {
      expect(fake.calls.some((call) => call.method === "POST")).toBe(true);
    });
    expect((fake.calls.find((call) => call.method === "POST")?.options?.body as { body: string }).body).toBe(
      "Still failing",
    );
    expect(screen.getByRole("button", { name: "Mark as solved" })).toBeTruthy();
  });
});

describe("the knowledge base", () => {
  it("lists articles and lets a reader say a published one helped", async () => {
    const id = "55555555-5555-4555-8555-555555555555";
    const article = {
      id,
      categoryId: null,
      slug: "reset-password",
      language: "en",
      visibility: "public",
      state: "published",
      title: "Reset your password",
      body: "Use the link on the sign-in page.",
      publishedAt: "2020-01-01T09:00:00Z",
      publishedBy: null,
      hasDraftChanges: false,
      views: 3,
      helpfulYes: 1,
      helpfulNo: 0,
      version: "1",
      createdAt: "2020-01-01T09:00:00Z",
    };
    const fake = fakeClient({
      "GET /api/v1/helpdesk/articles": () => ({ items: [article] }),
      "GET /api/v1/helpdesk/articles/{articleId}": () => article,
      "POST /api/v1/helpdesk/articles/{articleId}/actions/rate": () => ({}),
      "GET /api/v1/helpdesk/article-categories": () => ({ items: [] }),
      "GET /api/v1/helpdesk/articles/{articleId}/versions": () => ({ items: [] }),
    });
    render(
      <Wrapper client={fake.client} permissions={[]}>
        <KnowledgeBasePage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Reset your password" }));
    fireEvent.click(await screen.findByRole("button", { name: "Yes" }));
    expect(await screen.findByText("Thank you for your answer.")).toBeTruthy();
    expect(
      (fake.calls.find((call) => call.method === "POST")?.options?.body as { helpful: boolean }).helpful,
    ).toBe(true);
    expect(screen.queryByRole("button", { name: "New article" })).toBeNull();
  });
});

describe("the knowledge base extras", () => {
  it("lists the versions of an article and adds a category", async () => {
    const id = "55555555-5555-4555-8555-555555555555";
    const article = {
      id,
      categoryId: null,
      slug: "a",
      language: "en",
      visibility: "public",
      state: "published",
      title: "Reset your password",
      body: "Text",
      publishedAt: "2020-01-01T09:00:00Z",
      publishedBy: null,
      hasDraftChanges: false,
      views: 0,
      helpfulYes: 0,
      helpfulNo: 0,
      version: "1",
      createdAt: "2020-01-01T09:00:00Z",
    };
    const fake = fakeClient({
      "GET /api/v1/helpdesk/articles": () => ({ items: [article] }),
      "GET /api/v1/helpdesk/articles/{articleId}": () => article,
      "GET /api/v1/helpdesk/articles/{articleId}/versions": () => ({
        items: [
          { id: "v1", title: "First text", body: null, publishedAt: "2020-01-01T09:00:00Z", publishedBy: id },
        ],
      }),
      "GET /api/v1/helpdesk/article-categories": () => ({ items: [] }),
      "POST /api/v1/helpdesk/article-categories": () => ({ id: "c1" }),
    });
    render(
      <Wrapper client={fake.client} permissions={["Helpdesk.Articles.Manage"]}>
        <KnowledgeBasePage />
      </Wrapper>,
    );
    fireEvent.change(await screen.findByLabelText(/^Name/), { target: { value: "Billing" } });
    fireEvent.click(screen.getByRole("button", { name: "Add category" }));
    await waitFor(() => {
      expect(fake.calls.some((call) => call.method === "POST")).toBe(true);
    });
    const body = fake.calls.find((call) => call.method === "POST")?.options?.body as {
      names: Record<string, string>;
    };
    expect(body.names.en).toBe("Billing");
    fireEvent.click(await screen.findByRole("button", { name: "Reset your password" }));
    expect(await screen.findByText("First text")).toBeTruthy();
  });
});

describe("the ticket page extras", () => {
  it("adds a tag and logs time", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const fake = fakeClient({
      "GET /api/v1/helpdesk/tickets/{ticketId}": () => ticket(),
      "GET /api/v1/helpdesk/tickets/{ticketId}/messages": () => ({ items: [], nextCursor: null }),
      "GET /api/v1/helpdesk/tickets/{ticketId}/tags": () => ({ items: ["vip"] }),
      "POST /api/v1/helpdesk/tickets/{ticketId}/tags": () => ({ items: ["vip", "billing"] }),
      "GET /api/v1/helpdesk/tickets/{ticketId}/time-entries": () => ({ items: [] }),
      "POST /api/v1/helpdesk/tickets/{ticketId}/time-entries": () => ({ id: "e1" }),
      "GET /api/v1/helpdesk/tickets/{ticketId}/links": () => ({ items: [] }),
      "GET /api/v1/helpdesk/tickets/{ticketId}/rating": () => ({
        ticketId: id,
        score: "good",
        comment: null,
        ratedAt: "2020-01-03T09:00:00Z",
        requestSentAt: null,
      }),
    });
    render(
      <Wrapper client={fake.client} permissions={["Helpdesk.Tickets.Read", "Helpdesk.Tickets.Update"]}>
        <TicketDetail id={id} onChanged={() => undefined} onClose={() => undefined} />
      </Wrapper>,
    );
    expect(await screen.findByText("vip")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/New tag/), { target: { value: "billing" } });
    fireEvent.click(screen.getByRole("button", { name: "Add tag" }));
    await waitFor(() => {
      expect(fake.calls.some((call) => call.method === "POST" && call.path.endsWith("/tags"))).toBe(true);
    });
    fireEvent.change(screen.getByLabelText(/Minutes/), { target: { value: "15" } });
    fireEvent.click(screen.getByRole("button", { name: "Log time" }));
    await waitFor(() => {
      expect(fake.calls.some((call) => call.method === "POST" && call.path.endsWith("/time-entries"))).toBe(
        true,
      );
    });
    const time = fake.calls.find((call) => call.path.endsWith("/time-entries") && call.method === "POST");
    expect((time?.options?.body as { minutes: number }).minutes).toBe(15);
    expect(await screen.findByText(/Rated good/)).toBeTruthy();
  });
});

describe("the settings screens", () => {
  it("lists teams with their members and creates one", async () => {
    const team = {
      id: "66666666-6666-4666-8666-666666666666",
      name: "Support",
      defaultPriority: null,
      calendar: null,
      timeZone: null,
      openingHours: {},
      active: true,
      version: "1",
      createdAt: "2020-01-01T09:00:00Z",
      members: [
        { userId: "77777777-7777-4777-8777-777777777777", away: false, addedAt: "2020-01-01T09:00:00Z" },
      ],
    };
    const fake = fakeClient({
      "GET /api/v1/helpdesk/teams": () => ({ items: [team] }),
      "POST /api/v1/helpdesk/teams": () => ({ ...team, id: "88888888-8888-4888-8888-888888888888" }),
      "GET /api/v1/helpdesk/teams/{teamId}": () => team,
    });
    render(
      <Wrapper client={fake.client} permissions={["Helpdesk.Teams", "Helpdesk.Teams.Manage"]}>
        <TeamsPage />
      </Wrapper>,
    );
    expect(await screen.findByText("Support")).toBeTruthy();
    expect(screen.getByText("1 member")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "New team" }));
    fireEvent.change(await screen.findByLabelText(/Name/), { target: { value: "Billing" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(fake.calls.some((call) => call.method === "POST")).toBe(true);
    });
    expect((fake.calls.find((call) => call.method === "POST")?.options?.body as { name: string }).name).toBe(
      "Billing",
    );
  });

  it("shows a rule switched off by the engine with its reason", async () => {
    const fake = fakeClient({
      "GET /api/v1/helpdesk/triggers": () => ({
        items: [
          {
            id: "99999999-9999-4999-8999-999999999999",
            name: "Escalate",
            event: "time",
            sortOrder: 1,
            enabled: false,
            disabledReason: "Helpdesk.Rules.Failed",
            condition: {},
            actions: [],
            version: "1",
            createdAt: "2020-01-01T09:00:00Z",
          },
        ],
      }),
    });
    render(
      <Wrapper client={fake.client} permissions={["Helpdesk.Rules.Manage"]}>
        <RulesPage />
      </Wrapper>,
    );
    expect(await screen.findByText("Switched off: Helpdesk.Rules.Failed")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Switch on" })).toBeTruthy();
  });
});

describe("the mailboxes page", () => {
  it("lists a mailbox with its state and adds one with the port the form starts with", async () => {
    const mailbox = {
      id: "88888888-8888-4888-8888-888888888888",
      name: "Support",
      host: "imap.example.test",
      port: 993,
      userName: "support@example.test",
      folders: ["INBOX"],
      status: "failed",
      passwordSetAt: "2020-01-01T09:00:00Z",
      failureCount: 5,
      failedAt: null,
      lastPolledAt: null,
      version: "1",
      createdAt: "2020-01-01T09:00:00Z",
      updatedAt: "2020-01-01T09:00:00Z",
    };
    const fake = fakeClient({
      "GET /api/v1/helpdesk/mailboxes": () => ({ items: [mailbox] }),
      "POST /api/v1/helpdesk/mailboxes": () => mailbox,
    });
    render(
      <Wrapper client={fake.client} permissions={["Helpdesk.Mailboxes.Manage"]}>
        <MailboxesPage />
      </Wrapper>,
    );
    expect(await screen.findByText("Support")).toBeTruthy();
    expect(screen.getByText("Failed")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add a mailbox" }));
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: "Billing" } });
    fireEvent.change(screen.getByLabelText(/^IMAP server/), { target: { value: "imap.example.test" } });
    fireEvent.change(screen.getByLabelText(/^User name/), { target: { value: "billing@example.test" } });
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: "pw" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(fake.calls.some((call) => call.method === "POST")).toBe(true);
    });
    const post = fake.calls.find((call) => call.method === "POST");
    expect(post?.options?.body).toEqual({
      name: "Billing",
      host: "imap.example.test",
      port: 993,
      userName: "billing@example.test",
      password: "pw",
      folders: [],
    });
  });

  it("changes only what was edited, leaves the password out, and pauses with the version", async () => {
    const mailbox = {
      id: "88888888-8888-4888-8888-888888888888",
      name: "Support",
      host: "imap.example.test",
      port: 993,
      userName: "support@example.test",
      folders: ["INBOX"],
      status: "active",
      passwordSetAt: "2020-01-01T09:00:00Z",
      failureCount: 0,
      failedAt: null,
      lastPolledAt: null,
      version: "1",
      createdAt: "2020-01-01T09:00:00Z",
      updatedAt: "2020-01-01T09:00:00Z",
    };
    const fake = fakeClient({
      "GET /api/v1/helpdesk/mailboxes": () => ({ items: [mailbox] }),
      "GET /api/v1/helpdesk/mailboxes/{mailboxId}": () => mailbox,
      "PATCH /api/v1/helpdesk/mailboxes/{mailboxId}": () => mailbox,
    });
    render(
      <Wrapper client={fake.client} permissions={["Helpdesk.Mailboxes.Manage"]}>
        <MailboxesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Support" }));
    fireEvent.click(await screen.findByRole("button", { name: "Pause or switch on" }));
    await waitFor(() => {
      expect(fake.calls.some((call) => call.method === "PATCH")).toBe(true);
    });
    const toggle = fake.calls.find((call) => call.method === "PATCH");
    expect(toggle?.options?.body).toEqual({ active: false });
    expect(JSON.stringify(toggle?.options?.headers)).toContain("If-Match");
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: "Support EU" } });
    fireEvent.change(screen.getByLabelText(/^Port/), { target: { value: "143" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(fake.calls.filter((call) => call.method === "PATCH").length).toBe(2);
    });
    expect(fake.calls.filter((call) => call.method === "PATCH")[1]?.options?.body).toEqual({
      name: "Support EU",
      port: 143,
    });
  });
});

describe("the lists", () => {
  it("renames a value and adds one", async () => {
    const option = {
      id: "99999999-9999-4999-8999-999999999999",
      kind: "category",
      code: "billing",
      names: { en: "Billing", cs: "Fakturace" },
      position: 1,
      active: true,
      version: "1",
    };
    const fake = fakeClient({
      "GET /api/v1/helpdesk/options/{kind}": () => ({ items: [option] }),
      "PATCH /api/v1/helpdesk/option-values/{optionId}": () => option,
      "POST /api/v1/helpdesk/options/{kind}": () => option,
    });
    render(
      <Wrapper client={fake.client} permissions={["Helpdesk.Options.Manage"]}>
        <OptionsPage />
      </Wrapper>,
    );
    const field = await screen.findByLabelText("billing");
    fireEvent.change(field, { target: { value: "Invoices" } });
    fireEvent.click(screen.getByRole("button", { name: "Save name" }));
    await waitFor(() => {
      expect(fake.calls.some((call) => call.method === "PATCH")).toBe(true);
    });
    const patch = fake.calls.find((call) => call.method === "PATCH")?.options?.body as {
      names: Record<string, string>;
    };
    expect(patch.names).toEqual({ en: "Invoices", cs: "Fakturace" });
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Shipping" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    await waitFor(() => {
      expect(fake.calls.some((call) => call.method === "POST")).toBe(true);
    });
  });
});

describe("the requester timeline", () => {
  const routes = {
    "GET /api/v1/helpdesk/tickets/{ticketId}": () => ticket({ requesterKind: "person" }),
    "GET /api/v1/helpdesk/tickets/{ticketId}/messages": () => ({ items: [], nextCursor: null }),
    "GET /api/v1/helpdesk/tickets/{ticketId}/tags": () => ({ items: [] }),
    "GET /api/v1/helpdesk/tickets/{ticketId}/time-entries": () => ({ items: [] }),
    "GET /api/v1/helpdesk/tickets/{ticketId}/links": () => ({ items: [] }),
    "GET /api/v1/helpdesk/tickets/{ticketId}/rating": () => {
      throw new Error("no rating");
    },
  };

  it("shows what the host's reader returns for a person requester, and nothing without a reader", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const asked: string[] = [];
    const timeline = (record: { kind: string; id: string }): Promise<never[] | object[]> => {
      asked.push(`${record.kind}:${record.id}`);
      return Promise.resolve([
        {
          id: "a",
          at: "2020-01-02T10:00:00Z",
          kind: "ticket.message-out",
          subject: "Ticket #41: answer sent",
        },
      ]);
    };
    const withReader = fakeClient(routes);
    render(
      <Wrapper
        client={withReader.client}
        permissions={["Helpdesk.Tickets.Read", "Crm.Activities.Read"]}
        timeline={timeline as never}
      >
        <TicketDetail id={id} onChanged={() => undefined} onClose={() => undefined} />
      </Wrapper>,
    );
    expect(await screen.findByText(/Ticket #41: answer sent/)).toBeTruthy();
    expect(asked).toEqual(["person:22222222-2222-4222-8222-222222222222"]);
    cleanup();

    const without = fakeClient(routes);
    render(
      <Wrapper client={without.client} permissions={["Helpdesk.Tickets.Read", "Crm.Activities.Read"]}>
        <TicketDetail id={id} onChanged={() => undefined} onClose={() => undefined} />
      </Wrapper>,
    );
    expect(await screen.findByText(/#41 Printer is on fire/)).toBeTruthy();
    expect(screen.queryByText("Requester timeline")).toBeNull();
  });
});

describe("the own away switch", () => {
  it("lets a member without team management mark themselves away through the own endpoint", async () => {
    const me = "77777777-7777-4777-8777-777777777777";
    const team = {
      id: "66666666-6666-4666-8666-666666666666",
      name: "Support",
      defaultPriority: null,
      calendar: null,
      timeZone: null,
      openingHours: {},
      active: true,
      version: "1",
      createdAt: "2020-01-01T09:00:00Z",
      members: [
        { userId: me, away: false, addedAt: "2020-01-01T09:00:00Z" },
        { userId: "99999999-9999-4999-8999-999999999999", away: false, addedAt: "2020-01-01T09:00:00Z" },
      ],
    };
    const fake = fakeClient({
      "GET /api/v1/helpdesk/teams": () => ({ items: [team] }),
      "GET /api/v1/helpdesk/teams/{teamId}": () => team,
      "POST /api/v1/helpdesk/teams/{teamId}/actions/set-my-away": () => ({ ...team.members[0], away: true }),
    });
    render(
      <Wrapper
        client={fake.client}
        permissions={["Helpdesk.Teams", "Helpdesk.Tickets.Update"]}
        currentUserId={me}
      >
        <TeamsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByText("Support"));
    fireEvent.click(await screen.findByRole("button", { name: "I am away" }));
    await waitFor(() => {
      expect(fake.calls.some((call) => call.path.endsWith("/actions/set-my-away"))).toBe(true);
    });
    const call = fake.calls.find((c) => c.path.endsWith("/actions/set-my-away"));
    expect((call?.options?.body as { away: boolean }).away).toBe(true);
    expect(screen.queryByRole("button", { name: "Set away" })).toBeNull();
  });
});

describe("the opening hours", () => {
  it("saves the hours a manager typed per weekday as intervals", async () => {
    const team = {
      id: "66666666-6666-4666-8666-666666666666",
      name: "Support",
      defaultPriority: null,
      calendar: null,
      timeZone: null,
      openingHours: { mon: ["09:00-17:00"] },
      active: true,
      version: "1",
      createdAt: "2020-01-01T09:00:00Z",
      members: [],
    };
    const fake = fakeClient({
      "GET /api/v1/helpdesk/teams": () => ({ items: [team] }),
      "GET /api/v1/helpdesk/teams/{teamId}": () => team,
      "PATCH /api/v1/helpdesk/teams/{teamId}": () => team,
    });
    render(
      <Wrapper client={fake.client} permissions={["Helpdesk.Teams", "Helpdesk.Teams.Manage"]}>
        <TeamsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByText("Support"));
    const tuesday = await screen.findByLabelText(/Tuesday/);
    expect(screen.getByLabelText<HTMLInputElement>(/Monday/).value).toBe("09:00-17:00");
    fireEvent.change(tuesday, { target: { value: "09:00-12:00, 13:00-17:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Save opening hours" }));
    await waitFor(() => {
      expect(fake.calls.some((call) => call.method === "PATCH")).toBe(true);
    });
    const body = fake.calls.find((call) => call.method === "PATCH")?.options?.body as {
      openingHours: Record<string, string[]>;
    };
    expect(body.openingHours).toEqual({ mon: ["09:00-17:00"], tue: ["09:00-12:00", "13:00-17:00"] });
  });
});

describe("a new rule", () => {
  it("sends the name, event, the conditions that were filled in and one action with its parameter", async () => {
    const fake = fakeClient({
      "GET /api/v1/helpdesk/triggers": () => ({ items: [] }),
      "POST /api/v1/helpdesk/triggers": () => ({ id: "99999999-9999-4999-8999-999999999999" }),
    });
    render(
      <Wrapper client={fake.client} permissions={["Helpdesk.Rules.Manage"]}>
        <RulesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "New rule" }));
    fireEvent.change(await screen.findByLabelText(/Name/), { target: { value: "Tag invoices" } });
    fireEvent.change(screen.getByLabelText(/Runs when/), { target: { value: "created" } });
    fireEvent.change(screen.getByLabelText(/If the subject contains/), { target: { value: "invoice" } });
    fireEvent.change(screen.getByLabelText(/Then/), { target: { value: "addTag" } });
    expect(screen.queryByLabelText(/Text of the notification/)).toBeNull();
    fireEvent.change(screen.getByLabelText(/Value/), { target: { value: "billing" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(fake.calls.some((call) => call.method === "POST")).toBe(true);
    });
    const body = fake.calls.find((call) => call.method === "POST")?.options?.body as Record<string, unknown>;
    expect(body.name).toBe("Tag invoices");
    expect(body.event).toBe("created");
    expect(body.condition).toEqual({ priority: null, assigned: null, subjectContains: "invoice", tag: null });
    expect(body.actions).toEqual([{ type: "addTag", label: "billing" }]);
  });

  it("asks for and sends the team and the text of a notify action", async () => {
    const fake = fakeClient({
      "GET /api/v1/helpdesk/triggers": () => ({ items: [] }),
      "POST /api/v1/helpdesk/triggers": () => ({ id: "99999999-9999-4999-8999-999999999999" }),
    });
    render(
      <Wrapper client={fake.client} permissions={["Helpdesk.Rules.Manage"]}>
        <RulesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "New rule" }));
    fireEvent.change(await screen.findByLabelText(/Name/), { target: { value: "Tell billing" } });
    fireEvent.change(screen.getByLabelText(/Runs when/), { target: { value: "created" } });
    expect(screen.queryByLabelText(/Text of the notification/)).toBeNull();
    fireEvent.change(screen.getByLabelText(/Then/), { target: { value: "notify" } });
    expect(await screen.findByLabelText(/Text of the notification/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Value/), {
      target: { value: "11111111-1111-4111-8111-111111111111" },
    });
    fireEvent.change(screen.getByLabelText(/Text of the notification/), {
      target: { value: "New invoice ticket" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(fake.calls.some((call) => call.method === "POST")).toBe(true);
    });
    const body = fake.calls.find((call) => call.method === "POST")?.options?.body as Record<string, unknown>;
    expect(body.actions).toEqual([
      { type: "notify", teamId: "11111111-1111-4111-8111-111111111111", text: "New invoice ticket" },
    ]);
  });
});
