import { useEffect, useRef, useState } from "react";
import { createStage } from "../engine/stage/stage";
import "./app.css";

/** Tech-spike screen (plan M0-5): a 3D stage with an FPS readout. */
export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [fps, setFps] = useState<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const stage = createStage(canvas, { onFps: setFps });
    return () => stage.dispose();
  }, []);

  return (
    <main className="spike">
      <canvas ref={canvasRef} className="spike-canvas" />
      <output className="spike-fps">{fps === null ? "…" : `${fps} fps`}</output>
    </main>
  );
}
