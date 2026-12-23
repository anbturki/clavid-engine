import { createContext, useContext } from "react";
import type { AudioEngine } from "./audio-engine";

/** The preview's sound engine; null while capturing, where the render mixes audio with ffmpeg instead. */
export const AudioEngineContext = createContext<AudioEngine | null>(null);
export const useAudioEngine = () => useContext(AudioEngineContext);
