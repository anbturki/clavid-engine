import { textOf } from "../settings";
import type { GeometryAdapter } from "./port";

export const path: GeometryAdapter = (_, settings) => ({ outline: textOf(settings, "d") ?? "" });
