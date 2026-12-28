import { useState } from "react";
import { DrawScreen } from "../features/draw/DrawScreen";
import { GalleryScreen } from "../features/gallery/GalleryScreen";
import { PlayScreen } from "../features/play/PlayScreen";
import { SculptScreen } from "../features/sculpt/SculptScreen";

type ScreenName = "draw" | "sculpt" | "play" | "gallery";

/** Screen switching follows the flow chart in docs/functional-design.md. */
export function App() {
  const [screen, setScreen] = useState<ScreenName>("draw");

  return (
    <>
      {/* The draw screen stays mounted so the paper survives a trip to another screen. */}
      <div hidden={screen !== "draw"}>
        <DrawScreen
          onOpenGallery={() => setScreen("gallery")}
          onSculpt={() => setScreen("sculpt")}
        />
      </div>
      {screen === "sculpt" ? (
        <SculptScreen
          onBack={() => setScreen("draw")}
          onOpenGallery={() => setScreen("gallery")}
        />
      ) : null}
      {screen === "gallery" ? (
        <GalleryScreen
          onDraw={() => setScreen("draw")}
          onOpenPlay={() => setScreen("play")}
        />
      ) : null}
      {screen === "play" ? (
        <PlayScreen onBack={() => setScreen("gallery")} />
      ) : null}
    </>
  );
}
