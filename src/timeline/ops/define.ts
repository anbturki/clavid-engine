import { z } from "zod";
import type { EasingLibrary, StyleAsset } from "../elements";
import type { Timeline } from "../schema";
import type { TemplateSnapshot } from "../templates/schema";

export type OpResult = { timeline: Timeline; warnings: string[] };

/** Stored data an op reads, loaded by the caller before the edit runs, so ops stay pure. `easings`: named easings. */
export type OpContext = {
  templates: ReadonlyMap<string, TemplateSnapshot>;
  styleAssets?: ReadonlyMap<string, StyleAsset>;
  easings?: EasingLibrary;
};
export const NO_CONTEXT: OpContext = { templates: new Map() };

/** `apply` uses method syntax on purpose: method parameters are bivariant, so each op's narrow input still fits `EditOp<z.ZodType>`. */
export type EditOp<I extends z.ZodType> = {
  title: string;
  input: I;
  apply(timeline: Timeline, input: z.infer<I>, context: OpContext): OpResult;
};

export const defineOp = <I extends z.ZodType>(op: EditOp<I>) => op;

export const id = z.string().min(1);
export const frame = z.number().int().min(0);
