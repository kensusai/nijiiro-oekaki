import { SAVE_FORMAT_VERSION } from "./version";

/** The background tunes, in the order the music button steps through them. */
export const MUSIC_IDS = ["calm", "bouncy", "dreamy"] as const;

export type MusicId = (typeof MUSIC_IDS)[number];

/** What the app remembers between launches besides the works. `music` is null when it is off. */
export type Settings = { music: MusicId | null };

/** Music is off until someone turns it on. */
export const DEFAULT_SETTINGS: Settings = { music: null };

/** The choice that follows `music`: each tune in turn, then off, then the first tune again. */
export function nextMusic(music: MusicId | null): MusicId | null {
  if (music === null) return MUSIC_IDS[0];
  return MUSIC_IDS[MUSIC_IDS.indexOf(music) + 1] ?? null;
}

export function serializeSettings(settings: Settings): string {
  return JSON.stringify({ version: SAVE_FORMAT_VERSION, ...settings });
}

/** Reads stored settings defensively: anything unexpected falls back to the default. */
export function parseSettings(text: string | null): Settings {
  if (text === null) return DEFAULT_SETTINGS;
  try {
    const data: unknown = JSON.parse(text);
    if (typeof data !== "object" || data === null) return DEFAULT_SETTINGS;
    const { version, music } = data as Record<string, unknown>;
    if (version !== SAVE_FORMAT_VERSION) return DEFAULT_SETTINGS;
    return { music: MUSIC_IDS.find((id) => id === music) ?? null };
  } catch {
    return DEFAULT_SETTINGS;
  }
}
