import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createMessageCatalog } from "@eolent/shell/data";
import { helpdeskMessages } from "../packages/helpdesk/src/messages.ts";

// The screens of the module use only keys of their own prefix, and every key exists in English and in Czech with the same set of keys.
const modules = [
  {
    name: "helpdesk",
    messages: helpdeskMessages,
    labels: 9,
    dynamic: [
      "menu.inbox",
      ...["new", "open", "waitingForRequester", "waitingForThirdParty", "solved", "closed"].map(
        (status) => `status.${status}`,
      ),
      ...["in", "out", "note"].map((kind) => `message.${kind}`),
      ...["related", "duplicateOf", "record", "mergedInto"].map((kind) => `links.kind.${kind}`),
      ...["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((day) => `team.day.${day}`),
      ...["created", "changed", "supportMessage", "requesterMessage"].map((event) => `rules.event.${event}`),
      ...[
        "setStatus",
        "setPriority",
        "setCategory",
        "setTeam",
        "setAssignee",
        "assignNext",
        "addTag",
        "removeTag",
        "addNote",
        "sendSavedReply",
      ].map((action) => `rules.action.${action}`),
      ...["active", "paused", "failed"].map((state) => `mailbox.status.${state}`),
      ...["draft", "published"].map((state) => `kb.state.${state}`),
      ...["internal", "signedIn", "public"].map((visibility) => `kb.visibility.${visibility}`),
      ...["low", "normal", "high", "urgent"].map((priority) => `priority.${priority}`),
    ],
  },
] as const;

describe.each(modules)(
  "the texts of the $name screens",
  ({ name, messages, dynamic, labels: expectedLabels }) => {
    it("have English and Czech under the prefix of the module for every key the screens use, and the same keys in both languages", () => {
      const catalog = createMessageCatalog();
      catalog.register(name, messages);
      const en = Object.keys(messages.en ?? {}).sort();
      const cs = Object.keys(messages.cs ?? {}).sort();
      expect(cs).toEqual(en);
      const folder = join(import.meta.dirname, "..", "packages", name, "src");
      const code = readdirSync(folder)
        .filter(
          (file) =>
            /\.tsx?$/.test(file) &&
            !file.endsWith(".test.tsx") &&
            !file.endsWith(".test.ts") &&
            file !== "messages.ts" &&
            file !== "module.ts",
        )
        .map((file) => readFileSync(join(folder, file), "utf8"))
        .join("\n");
      const used = [...code.matchAll(new RegExp(`"(${name}\\.[A-Za-z.]+)"`, "g"))].map(
        (match) => match[1] ?? "",
      );
      expect(used.length).toBeGreaterThan(10);
      expect(used.filter((key) => !en.includes(key))).toEqual([]);
      const labels = [
        ...readFileSync(join(folder, "module.ts"), "utf8").matchAll(/label: "([A-Za-z.]+)"/g),
      ].map((match) => match[1] ?? "");
      // The number of labels is the module's own: a module that loses its menu entries or its create actions must say so here.
      expect(labels.length).toBe(expectedLabels);
      expect(labels.filter((key) => !en.includes(key))).toEqual([]);
      for (const key of dynamic) {
        expect(en).toContain(`${name}.${key}`);
      }
    });
  },
);
