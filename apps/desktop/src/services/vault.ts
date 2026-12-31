// SPDX-License-Identifier: GPL-3.0-or-later
export type NotePath = `${string}.md`;
export type Revision = string;

export type Note = { path: NotePath; markdown: string; revision: Revision };

export type VaultError = {
  code:
    | "noVault"
    | "invalidPath"
    | "notFound"
    | "alreadyExists"
    | "revisionConflict"
    | "invalidNote"
    | "permissionDenied"
    | "io";
};

export type VaultChange =
  | { kind: "created" | "modified" | "deleted"; path: NotePath }
  | { kind: "renamed"; from: NotePath; to: NotePath };

export type WikiLink =
  | { status: "resolved"; source: NotePath; target: NotePath }
  | { status: "missing"; source: NotePath; title: string }
  | { status: "ambiguous"; source: NotePath; title: string; candidates: NotePath[] };

export type LinkGraph = { nodes: NotePath[]; links: WikiLink[] };

type Draft = Pick<Note, "path" | "markdown">;

export type VaultCommand =
  | { command: "select_vault" | "list_notes" | "link_graph" }
  | { command: "read_note"; args: { path: NotePath } }
  | { command: "create_note"; args: Draft }
  | { command: "save_note"; args: Draft & { expectedRevision: Revision } };

export type VaultResults = {
  select_vault: boolean;
  list_notes: NotePath[];
  read_note: Note;
  create_note: Revision;
  save_note: Revision;
  link_graph: LinkGraph;
};
