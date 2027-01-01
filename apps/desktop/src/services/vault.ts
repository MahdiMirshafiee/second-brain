// SPDX-License-Identifier: GPL-3.0-or-later
import { invoke } from "@tauri-apps/api/core";

export type NotePath = `${string}.md`;
export type Revision = string;

export type Note = { path: NotePath; markdown: string; revision: Revision };

const errorCodes = [
  "noVault", "invalidPath", "notFound", "alreadyExists",
  "revisionConflict", "invalidNote", "permissionDenied", "io",
] as const;

export type VaultError = { code: (typeof errorCodes)[number] };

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

export function isNotePath(value: unknown): value is NotePath {
  if (typeof value !== "string" || !value.endsWith(".md")) return false;
  if (value.includes("\\") || value.includes(":") || value.includes("\0")) return false;
  const parts = value.split("/");
  return parts.at(-1) !== ".md" && parts.every((part) =>
    part !== "" && part !== "." && part !== ".." && part.toLowerCase() !== ".secondbrain"
  );
}

function isRevision(value: unknown): value is Revision {
  return typeof value === "string" && value.length > 0;
}

async function request<T>(message: VaultCommand, valid: (value: unknown) => value is T): Promise<T> {
  const result = await invoke<unknown>(message.command, "args" in message ? message.args : {})
    .catch((error: unknown) => {
      const code = error && typeof error === "object" && "code" in error ? error.code : null;
      throw { code: errorCodes.find((known) => known === code) ?? "io" } satisfies VaultError;
    });
  if (!valid(result)) throw { code: "io" } satisfies VaultError;
  return result;
}

export function selectVault(): Promise<boolean> {
  return request({ command: "select_vault" }, (value) => typeof value === "boolean");
}

export function listNotes(): Promise<NotePath[]> {
  return request({ command: "list_notes" }, (value): value is NotePath[] =>
    Array.isArray(value) && value.every(isNotePath));
}

export function readNote(path: NotePath): Promise<Note> {
  return request({ command: "read_note", args: { path } }, (value): value is Note =>
    typeof value === "object" && value !== null &&
    "path" in value && value.path === path && isNotePath(value.path) &&
    "markdown" in value && typeof value.markdown === "string" &&
    "revision" in value && isRevision(value.revision));
}

export function createNote({ path, markdown }: Draft): Promise<Revision> {
  return request({ command: "create_note", args: { path, markdown } }, isRevision);
}

export function saveNote({ path, markdown, revision }: Note): Promise<Revision> {
  return request({ command: "save_note", args: { path, markdown, expectedRevision: revision } }, isRevision);
}

function isLinkGraph(value: unknown): value is LinkGraph {
  if (!value || typeof value !== "object" ||
      !("nodes" in value) || !Array.isArray(value.nodes) || !value.nodes.every(isNotePath) ||
      !("links" in value) || !Array.isArray(value.links)) return false;

  const nodes = new Set<unknown>(value.nodes);
  return value.links.every((link: unknown) => {
    if (!link || typeof link !== "object" || !("status" in link) ||
        !("source" in link) || !nodes.has(link.source)) return false;
    if (link.status === "resolved") return "target" in link && nodes.has(link.target);
    if (!("title" in link) || typeof link.title !== "string" || !link.title.trim()) return false;
    if (link.status === "missing") return true;
    return link.status === "ambiguous" && "candidates" in link &&
      Array.isArray(link.candidates) && new Set(link.candidates).size >= 2 &&
      link.candidates.every((path: unknown) => nodes.has(path));
  });
}

export function linkGraph(): Promise<LinkGraph> {
  return request({ command: "link_graph" }, isLinkGraph);
}
