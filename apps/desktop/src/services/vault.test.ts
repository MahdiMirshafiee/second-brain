// SPDX-License-Identifier: GPL-3.0-or-later
import { expect, it } from "vitest";

import examples from "../../../../crates/sb-vault/tests/contracts.json";
import type { NotePath, VaultChange, VaultCommand, VaultError, VaultResults } from "./vault";

it("matches the JSON used by the Rust vault contract tests", () => {
  const path = "کار/ایده.md";
  const draft = { path, markdown: "سلام" } as const;
  const nodes: NotePath[] = [path, "Rust.md", "a/X.md", "b/X.md"];
  const commands: VaultCommand[] = [
    { command: "select_vault" },
    { command: "list_notes" },
    { command: "read_note", args: { path } },
    { command: "create_note", args: draft },
    { command: "save_note", args: { path, markdown: "سلام [[Rust]]", expectedRevision: "r1" } },
    { command: "link_graph" },
  ];
  const results: VaultResults = {
    select_vault: true,
    list_notes: nodes,
    read_note: { ...draft, revision: "r1" },
    create_note: "r1",
    save_note: "r2",
    link_graph: {
      nodes,
      links: [
        { status: "resolved", source: path, target: "Rust.md" },
        { status: "missing", source: "Rust.md", title: "کتاب" },
        { status: "ambiguous", source: "Rust.md", title: "X", candidates: ["a/X.md", "b/X.md"] },
      ],
    },
  };
  const changes: VaultChange[] = [
    { kind: "created", path },
    { kind: "modified", path },
    { kind: "renamed", from: path, to: "کار/طرح.md" },
    { kind: "deleted", path: "کار/طرح.md" },
  ];
  const codes: VaultError["code"][] = [
    "noVault", "invalidPath", "notFound", "alreadyExists",
    "revisionConflict", "invalidNote", "permissionDenied", "io",
  ];
  const errors = codes.map((code) => ({ code }));
  expect(JSON.parse(JSON.stringify({ commands, results, errors, changes }))).toEqual(examples);
});
