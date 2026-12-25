// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TicketDetail, TicketInboxPage, helpdeskModule } from "./index.ts";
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
  it("registers the inbox behind the permission to read tickets", () => {
    const module = helpdeskModule();
    expect(module.routes?.map((route) => route.path)).toEqual(["/helpdesk"]);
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
    expect(screen.queryByRole("button", { name: "Add note" })).toBeNull();
  });
});
