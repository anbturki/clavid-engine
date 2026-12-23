import type { AnimationPreset } from "../style-assets";

const OWN = { offset: 0 };
const OWN_POINT = { offset: { x: 0, y: 0 } };

/** The animation presets the platform starts with; times run 0 to 1 across the preset's duration. */
export const PLATFORM_PRESETS: Readonly<Record<string, AnimationPreset>> = {
  fadeIn: {
    unit: "element",
    phase: "in",
    duration: 15,
    keyframes: {
      opacity: [
        { at: 0, value: 0, easing: "easeOutCubic" },
        { at: 1, value: OWN },
      ],
    },
  },
  fadeOut: {
    unit: "element",
    phase: "out",
    duration: 15,
    keyframes: {
      opacity: [
        { at: 0, value: OWN, easing: "easeInCubic" },
        { at: 1, value: 0 },
      ],
    },
  },
  rise: {
    unit: "element",
    phase: "in",
    duration: 18,
    keyframes: {
      y: [
        { at: 0, value: { offset: 40 }, easing: "easeOutCubic" },
        { at: 1, value: OWN },
      ],
      opacity: [
        { at: 0, value: 0, easing: "easeOutCubic" },
        { at: 1, value: OWN },
      ],
    },
  },
  slideIn: {
    unit: "element",
    phase: "in",
    duration: 18,
    keyframes: {
      x: [
        { at: 0, value: { offset: -80 }, easing: "easeOutQuart" },
        { at: 1, value: OWN },
      ],
      opacity: [
        { at: 0, value: 0, easing: "easeOutQuart" },
        { at: 1, value: OWN },
      ],
    },
  },
  pop: {
    unit: "element",
    phase: "in",
    duration: 15,
    keyframes: {
      scale: [
        { at: 0, value: { x: 0, y: 0 }, easing: "easeOutBack" },
        { at: 1, value: OWN_POINT },
      ],
    },
  },
  scaleIn: {
    unit: "element",
    phase: "in",
    duration: 15,
    keyframes: {
      scale: [
        { at: 0, value: { offset: { x: -0.4, y: -0.4 } }, easing: "easeOutCubic" },
        { at: 1, value: OWN_POINT },
      ],
      opacity: [
        { at: 0, value: 0, easing: "easeOutCubic" },
        { at: 1, value: OWN },
      ],
    },
  },
  blurIn: {
    unit: "element",
    phase: "in",
    duration: 18,
    keyframes: {
      blur: [
        { at: 0, value: 20, easing: "easeOutCubic" },
        { at: 1, value: OWN },
      ],
      opacity: [
        { at: 0, value: 0, easing: "easeOutCubic" },
        { at: 1, value: OWN },
      ],
    },
  },
  staggerChildren: {
    unit: "children",
    phase: "in",
    duration: 15,
    stagger: 5,
    keyframes: {
      y: [
        { at: 0, value: { offset: 30 }, easing: "easeOutCubic" },
        { at: 1, value: OWN },
      ],
      opacity: [
        { at: 0, value: 0, easing: "easeOutCubic" },
        { at: 1, value: OWN },
      ],
    },
  },
  typewriter: {
    unit: "letter",
    phase: "in",
    duration: 1,
    stagger: 2,
    keyframes: {
      opacity: [
        { at: 0, value: 0, easing: "stepStart" },
        { at: 1, value: 1 },
      ],
    },
  },
  wordReveal: {
    unit: "word",
    phase: "in",
    duration: 12,
    stagger: 4,
    keyframes: {
      y: [
        { at: 0, value: 24, easing: "easeOutCubic" },
        { at: 1, value: 0 },
      ],
      opacity: [
        { at: 0, value: 0, easing: "easeOutCubic" },
        { at: 1, value: 1 },
      ],
      blur: [
        { at: 0, value: 6, easing: "easeOutCubic" },
        { at: 1, value: 0 },
      ],
    },
  },
  lineReveal: {
    unit: "line",
    phase: "in",
    duration: 16,
    stagger: 8,
    keyframes: {
      y: [
        { at: 0, value: 40, easing: "easeOutQuart" },
        { at: 1, value: 0 },
      ],
      opacity: [
        { at: 0, value: 0, easing: "easeOutQuart" },
        { at: 1, value: 1 },
      ],
    },
  },
  pulse: {
    unit: "element",
    phase: "loop",
    duration: 20,
    keyframes: {
      scale: [
        { at: 0, value: OWN_POINT, easing: "easeInOutSine" },
        { at: 1, value: { offset: { x: 0.08, y: 0.08 } } },
      ],
    },
    loops: { scale: "ping-pong" },
  },
};
