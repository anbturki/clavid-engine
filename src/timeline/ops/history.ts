import { type ActorKind, ENTRY_KINDS } from "../../constants";

export {
  ACTOR_KIND,
  ACTOR_KINDS,
  type ActorKind,
  ENTRY_KINDS,
  type EntryKind,
} from "../../constants";

/** Who made an edit: `subject` is the authenticated identity, `client` the app it came through, `name` the agent's display name when known. */
export type Actor = { kind: ActorKind; subject: string; client: string; name?: string };

export const [CREATE, EDIT, REPLACE, UNDO, REDO, EXTERNAL] = ENTRY_KINDS;
