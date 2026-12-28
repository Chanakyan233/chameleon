"use client";

import { useRef, useState } from "react";
import type { Game, Hud } from "@/client/engine/game";
import { getSettings } from "@/client/settings";

function Joystick({ game }: { game: Game }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const id = useRef<number | null>(null);
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width / 2);
    let y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
    const m = Math.hypot(x, y);
    if (m > 1) {
      x /= m;
      y /= m;
    }
    setKnob({ x, y });
    game.setJoystick(x, y);
  };
  const end = () => {
    id.current = null;
    setKnob({ x: 0, y: 0 });
    game.setJoystick(0, 0);
  };
  return (
    <div
      className="relative h-28 w-28 touch-none rounded-full border-[3px] border-[var(--ink)] bg-white/45"
      onPointerDown={(e) => {
        id.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={(e) => id.current === e.pointerId && move(e)}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div className="absolute left-1/2 top-1/2 h-12 w-12 rounded-full border-[3px] border-[var(--ink)] bg-[var(--sun)]" style={{ transform: `translate(calc(-50% + ${knob.x * 34}px), calc(-50% + ${knob.y * 34}px))` }} />
    </div>
  );
}

export default function TouchControls({ game, hud }: { game: Game; hud: Hud }) {
  const scale = getSettings().touchSize;
  const round = "btn !h-14 !w-14 !rounded-full !p-0 text-xl";
  const movable = hud.mode === "play" || hud.mode === "freecam";
  return (
    <>
      {movable && (
        <div className="absolute bottom-24 left-3 z-10 origin-bottom-left" style={{ transform: `scale(${scale})` }}>
          <Joystick game={game} />
        </div>
      )}
      <div className="absolute bottom-24 right-3 z-10 flex origin-bottom-right flex-col items-end gap-2" style={{ transform: `scale(${scale})` }}>
        {hud.mode === "play" && hud.role === "hunter" && (
          <button className={`${round} btn-coral !h-20 !w-20 text-3xl`} onClick={() => game.tag(0, 0)}>
            🔍
          </button>
        )}
        {hud.mode === "play" && (
          <div className="flex gap-2">
            {hud.role === "hider" && (
              <button className={`${round} ${hud.locked ? "btn-on" : ""}`} onClick={() => game.interact()}>
                {hud.locked ? "🔒" : "✋"}
              </button>
            )}
            <button className={round} onClick={() => game.jump()}>
              ⤒
            </button>
          </div>
        )}
        {hud.mode === "freecam" && (
          <button className={round} onClick={() => game.toggleFreecam()}>
            ✕
          </button>
        )}
      </div>
    </>
  );
}
