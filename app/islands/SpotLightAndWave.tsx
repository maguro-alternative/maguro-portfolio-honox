import { drawWave } from "../layout/WaveShape";
import { drawSpotLight } from "../layout/SpotLightShape";
import { useEffect, useRef } from "hono/jsx";

// 波は半透明の塗りを重ねて残像を作るので、静止描画でも数フレーム回さないと見た目が定常状態にならない
const STILL_WARMUP_FRAMES = 30;

export default function SpotlightAndWave({ contained = false }: { contained?: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasWaveRef = useRef<HTMLCanvasElement>(null);
  const canvasOverlayRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvasWave = canvasWaveRef.current;
    const canvasOverlay = canvasOverlayRef.current;
    const contextWave = canvasWave?.getContext("2d");
    const contextOverlay = canvasOverlay?.getContext("2d");
    if (!canvasWave || !canvasOverlay || !contextWave || !contextOverlay) return;

    const draw = () => {
      contextWave.fillStyle = "rgba(0, 0, 0, 0.2)";
      contextWave.fillRect(0, 0, canvasWave.width, canvasWave.height);
      drawWave(contextWave, canvasWave.width, canvasWave.height);

      contextOverlay.clearRect(0, 0, canvasOverlay.width, canvasOverlay.height);
      drawSpotLight(contextOverlay, canvasOverlay.width, canvasOverlay.height);
      contextOverlay.globalCompositeOperation = "lighter";
      contextOverlay.drawImage(canvasWave, 0, 0);
    };

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frameId = 0;

    const drawStill = () => {
      for (let i = 0; i < STILL_WARMUP_FRAMES; i++) draw();
    };
    const loop = () => {
      draw();
      frameId = requestAnimationFrame(loop);
    };
    const sync = () => {
      cancelAnimationFrame(frameId);
      frameId = 0;
      if (reducedMotion.matches) {
        drawStill();
      } else {
        frameId = requestAnimationFrame(loop);
      }
    };

    const container = containerRef.current;
    const resize = () => {
      const rect = contained && container ? container.getBoundingClientRect() : undefined;
      canvasWave.width = canvasOverlay.width = rect ? Math.round(rect.width) : window.innerWidth;
      canvasWave.height = canvasOverlay.height = rect ? Math.round(rect.height) : window.innerHeight;
      // canvas はサイズ変更で消えるので、止まっている間も描き直す
      if (!frameId) drawStill();
    };

    resize();
    sync();
    // contained のときは window の resize だけだと、本文の折り返しで高さが変わったのを拾えない
    const observer = contained && container ? new ResizeObserver(resize) : undefined;
    if (observer && container) observer.observe(container);
    else window.addEventListener("resize", resize);
    reducedMotion.addEventListener("change", sync);

    return () => {
      cancelAnimationFrame(frameId);
      observer?.disconnect();
      window.removeEventListener("resize", resize);
      reducedMotion.removeEventListener("change", sync);
    };
  }, [contained]);

  const canvasStyle = { position: contained ? "absolute" : "fixed", top: 0, left: 0, width: "100%", height: "100%" };
  // contained では負の z-index だと親の背景より奥に潜って見えなくなるので、自前の重ね合わせ文脈の中で 1〜3 に並べる
  const z = (n: number) => (contained ? n + 4 : n);
  const wrapperStyle = contained
    ? { position: "absolute", inset: 0, overflow: "hidden", zIndex: 0, isolation: "isolate" }
    : undefined;

  return (
    <div ref={containerRef} style={wrapperStyle} aria-hidden={contained ? "true" : undefined}>
      <div id={contained ? undefined : "bg"} style={{ ...canvasStyle, zIndex: z(-2), background: "linear-gradient(to bottom, hsl(145, 33%, 48%),hsl(152, 21%, 54%),hsl(175, 20%, 53%))", animation: "AnimationName 10s ease infinite" }}></div>
      <canvas
        id={contained ? undefined : "canvasWave"}
        ref={canvasWaveRef}
        style={{ ...canvasStyle, zIndex: z(-3) }}
      />
      <canvas
        id={contained ? undefined : "canvasOverlay"}
        ref={canvasOverlayRef}
        style={{ ...canvasStyle, zIndex: z(-1), mixBlendMode: "hard-light" }}
      />
    </div>
  );
};
