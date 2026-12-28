import { expect, test } from "vitest";
import {
  DEFAULT_SETTINGS,
  MUSIC_IDS,
  nextMusic,
  parseSettings,
  serializeSettings,
} from "./settings";

test("the music button steps through every tune and then off", () => {
  const seen = [];
  let music = DEFAULT_SETTINGS.music;
  for (let k = 0; k <= MUSIC_IDS.length; k++) {
    music = nextMusic(music);
    seen.push(music);
  }
  expect(seen).toEqual([...MUSIC_IDS, null]);
});

test("settings round-trip, and damaged ones fall back to the default", () => {
  expect(parseSettings(serializeSettings({ music: "dreamy" }))).toEqual({
    music: "dreamy",
  });
  expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
  expect(parseSettings("{")).toEqual(DEFAULT_SETTINGS);
  expect(parseSettings('{"version":1,"music":"loud"}')).toEqual({
    music: null,
  });
  expect(parseSettings('{"version":2,"music":"calm"}')).toEqual(
    DEFAULT_SETTINGS,
  );
});
