import { TEXT_UNIT, type TextUnit } from "../../../timeline";

/** A piece of the text; `unit` is its place among the animated units, absent for the spaces and line breaks between them. */
export type Segment = { text: string; unit?: number };

/** Scripts whose letters join, so a letter on its own would take the wrong shape (Unicode cursive joining scripts). */
const JOINED =
  /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Nko}\p{Script=Mongolian}\p{Script=Adlam}\p{Script=Mandaic}\p{Script=Hanifi_Rohingya}\p{Script=Manichaean}\p{Script=Psalter_Pahlavi}\p{Script=Sogdian}]/u;
const SPACE = /^\s+$/u;
const LINE_BREAK = /(\n)/u;

const words = new Intl.Segmenter(undefined, { granularity: "word" });
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

type Piece = { text: string; space: boolean };

/** Words with their punctuation attached, and the runs of spaces between them. */
const wordPieces = (text: string): Piece[] => {
  const pieces: Piece[] = [];
  for (const { segment } of words.segment(text)) {
    const space = SPACE.test(segment);
    const previous = pieces.at(-1);
    if (!space && previous && !previous.space) previous.text += segment;
    else pieces.push({ text: segment, space });
  }
  return pieces;
};

const linePieces = (text: string): Piece[] =>
  text
    .split(LINE_BREAK)
    .filter((part) => part !== "")
    .map((part) => ({ text: part, space: part === "\n" }));

const letters = (word: string): string[] => {
  if (JOINED.test(word)) return [word];
  return Array.from(graphemes.segment(word), (s) => s.segment);
};

const letterPieces = (text: string): Piece[] =>
  wordPieces(text).flatMap((piece) =>
    piece.space ? [piece] : letters(piece.text).map((letter) => ({ text: letter, space: false })),
  );

const PIECES: { readonly [K in TextUnit]: (text: string) => Piece[] } = {
  [TEXT_UNIT.word]: wordPieces,
  [TEXT_UNIT.line]: linePieces,
  [TEXT_UNIT.letter]: letterPieces,
};

/** Splits text into the units a per word, line or letter animation moves; joined scripts fall back to whole words. */
export const splitUnits = (text: string, by: TextUnit): Segment[] => {
  let unit = 0;
  return PIECES[by](text).map((piece) => {
    if (piece.space) return { text: piece.text };
    return { text: piece.text, unit: unit++ };
  });
};

export const unitCount = (segments: readonly Segment[]) =>
  segments.filter((s) => s.unit !== undefined).length;
