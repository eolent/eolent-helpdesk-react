import { createContext, use, useCallback, useMemo } from "react";
import type { ReactNode } from "react";
import { useNamesById } from "@eolent/shell/data";
import type { HelpdeskClient } from "./api.ts";
import { shortId } from "./format.ts";

/** Reads the display name of a person by id (a directory of the host: the identity module's users, a company directory). The Helpdesk API names people by id only. */
export type PersonNameReader = (id: string, signal: AbortSignal) => Promise<string>;

/** One line of the CRM timeline of a requester: `subject` is the entry's title (for a ticket message it holds the ticket number and the direction, never the text). */
export interface TimelineEntry {
  readonly id: string;
  readonly at: string;
  readonly kind: string | null;
  readonly subject: string | null;
}

/** Reads the CRM timeline of a lead or a person, newest first (a host with the CRM answers from `GET /api/v1/crm/timeline?filter[record]=<kind>:<id>`). */
export type TimelineReader = (
  record: { readonly kind: "lead" | "person"; readonly id: string },
  signal: AbortSignal,
) => Promise<readonly TimelineEntry[]>;

interface Wiring {
  readonly client: HelpdeskClient;
  readonly timeline: TimelineReader | undefined;
  readonly personName: PersonNameReader | undefined;
  readonly currentUserId: string | undefined;
}

const ClientContext = createContext<Wiring | undefined>(undefined);

/** Thrown when a screen of the module is used without its client: a wiring mistake, never "no data". */
export class MissingClientError extends Error {
  constructor() {
    super("The Helpdesk screens need an HelpdeskClientProvider above them.");
    this.name = "MissingClientError";
  }
}

/**
 * Gives the screens of the module the client of the backend (`createHelpdeskClient`), and optionally what only the host knows:
 * `personName` reads the display name of a person by id (without it people are shown by a short id), and `currentUserId` is the id of the signed-in person in the Helpdesk module's terms
 * (the `requestedBy` of their requests), which decides who sees Withdraw. `timeline` reads the CRM timeline of a lead or person (only a host with the CRM has one); without it the ticket page has no timeline section. `personName` should be stable (made once, outside render); each id is read once for the whole provider, with a signal that is never aborted.
 */
export function HelpdeskClientProvider(props: {
  readonly client: HelpdeskClient;
  readonly personName?: PersonNameReader | undefined;
  readonly currentUserId?: string | undefined;
  readonly timeline?: TimelineReader | undefined;
  readonly children?: ReactNode;
}): ReactNode {
  const { client, personName, currentUserId, timeline } = props;
  // One read per id for every screen, not one per place the id appears. The read belongs to the provider, not to the screen that asked first, so it gets a signal of its own that is never aborted:
  // aborting it when the provider unmounts would also abort it on the mount, unmount, mount of React's StrictMode and no name would load in development. A failed read stays failed (the short id is
  // shown) instead of asking the host's directory again on every mount.
  const lifetime = useMemo(() => new AbortController(), [personName]);
  const value = useMemo<Wiring>(() => {
    const known = new Map<string, Promise<string>>();
    const cached: PersonNameReader | undefined =
      personName === undefined
        ? undefined
        : (id) => {
            let pending = known.get(id);
            if (pending === undefined) {
              pending = personName(id, lifetime.signal);
              known.set(id, pending);
            }
            return pending;
          };
    return { client, personName: cached, currentUserId, timeline };
  }, [client, personName, currentUserId, timeline, lifetime]);
  return <ClientContext value={value}>{props.children}</ClientContext>;
}

function useWiring(): Wiring {
  const wiring = use(ClientContext);
  if (wiring === undefined) {
    throw new MissingClientError();
  }
  return wiring;
}

/** The client of the nearest provider. */
export function useClient(): HelpdeskClient {
  return useWiring().client;
}

/** The host's reader of the CRM timeline, or undefined when the host has no CRM: the ticket page then shows no timeline. */
export function useTimelineReader(): TimelineReader | undefined {
  return useWiring().timeline;
}

/** The id of the signed-in person the host gave the provider, if any. */
export function useCurrentUserId(): string | undefined {
  return useWiring().currentUserId;
}

/** How a person is written: the name when the host's `personName` reader answered, the short id otherwise (`named` tells which, so a name that equals the short id is still a name). */
export function usePersonLabel(id: string): { readonly label: string; readonly named: boolean } {
  const { personName } = useWiring();
  const read = useCallback<PersonNameReader>(
    (who, signal) => (personName === undefined ? Promise.resolve(shortId(who)) : personName(who, signal)),
    [personName],
  );
  const name = useNamesById([id], read);
  if (personName === undefined) {
    return { label: shortId(id), named: false };
  }
  // `useNamesById` answers the id itself until the name arrived and when it could not be read.
  const found = name(id);
  return found === id ? { label: shortId(id), named: false } : { label: found, named: true };
}
