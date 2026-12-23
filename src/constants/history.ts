export const ACTOR_KINDS = ["user", "agent", "system", "file"] as const;
export type ActorKind = (typeof ACTOR_KINDS)[number];
export const ACTOR_KIND: { readonly [K in ActorKind]: K } = {
  user: "user",
  agent: "agent",
  system: "system",
  file: "file",
};

export const ENTRY_KINDS = ["create", "edit", "replace", "undo", "redo", "external"] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];
