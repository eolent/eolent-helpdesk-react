import { createClientFor } from "@eolent/api-client";
import type { ClientOf, ClientOptions } from "@eolent/api-client";
import type { FilterableProperties } from "./generated/filterable.ts";
import type { SortableProperties } from "./generated/sortable.ts";
import type { components, operations, paths } from "./generated/schema.ts";

/** The client of a backend with the Helpdesk module: typed from `openapi/helpdesk.v1.json`, the golden description of eolent-helpdesk-dotnet at the same version (the file holds Parties too, which the screens do not call). */
export type HelpdeskClient = ClientOf<paths, FilterableProperties, SortableProperties>;

/** Creates the client of a backend with the Helpdesk module; the options are those of `createClient` of `@eolent/api-client`. */
export function createHelpdeskClient(options: ClientOptions): HelpdeskClient {
  return createClientFor<paths, FilterableProperties, SortableProperties>(options);
}

export type {
  components as HelpdeskComponents,
  FilterableProperties as HelpdeskFilterableProperties,
  SortableProperties as HelpdeskSortableProperties,
  operations as HelpdeskOperations,
  paths as HelpdeskPaths,
};
