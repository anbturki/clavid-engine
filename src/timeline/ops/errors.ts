import type { Actor, EntryKind } from "./history";

export const EDIT_ERROR_CODES = [
  "stale_revision",
  "revision_required",
  "invalid_op",
  "not_found",
  "nothing_to_undo",
  "too_large",
  "conflict",
  "locked",
] as const;
export type EditErrorCode = (typeof EDIT_ERROR_CODES)[number];
/** `EDIT_ERROR.stale_revision` rather than a bare string wherever code compares codes. */
export const EDIT_ERROR: { readonly [K in EditErrorCode]: K } = {
  stale_revision: "stale_revision",
  revision_required: "revision_required",
  invalid_op: "invalid_op",
  not_found: "not_found",
  nothing_to_undo: "nothing_to_undo",
  too_large: "too_large",
  conflict: "conflict",
  locked: "locked",
};

/** One thing to fix: `path` points at the exact field in the timeline. */
export type EditProblem = { path: string; message: string };

/** Why an edit was refused; `opIndex` points at the op in a batch that failed. */
export class EditError extends Error {
  constructor(
    readonly code: EditErrorCode,
    message: string,
    readonly opIndex?: number,
    readonly problems?: readonly EditProblem[],
  ) {
    super(message);
    this.name = "EditError";
  }
}

/** A history step the caller did not plan for. */
export type RevisionNote = { revision: number; kind: EntryKind; label: string; actor: Actor };

/** The write was planned against `expected`, but the timeline is at `currentRevision` now. */
export class StaleRevision extends EditError {
  constructor(
    readonly expected: number,
    readonly currentRevision: number,
    readonly changedSince: readonly RevisionNote[],
  ) {
    super(
      "stale_revision",
      `the timeline is at revision ${currentRevision}, not ${expected}: read it again and plan against the new state`,
    );
    this.name = "StaleRevision";
  }
}
