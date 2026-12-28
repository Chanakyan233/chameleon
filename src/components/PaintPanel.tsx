"use client";

import { useEffect, useState } from "react";
import { api } from "@/client/api";
import type { Game, Hud } from "@/client/engine/game";
import { getSettings } from "@/client/settings";
import type { Me } from "@/server/me";
import { PATTERNS } from "@/shared/constants";
import type { PaintOp } from "@/shared/types";
import { useApp } from "./context";

const BASE_PALETTE = ["#ffffff", "#2b2620", "#b4614a", "#e6d5bd", "#b98a5a", "#7fa9a2", "#d9c7a0", "#6f9e4c", "#c4553f", "#3d6fa8", "#d8c465", "#6b3e26", "#f7a8c4", "#8d8a83"];

export function colorName(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const tone = l < 0.3 ? "dark " : l > 0.72 ? "light " : "";
  if (d < 0.09) return l > 0.9 ? "white" : l < 0.12 ? "black" : tone + "grey";
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  const name = h < 15 ? "red" : h < 45 ? (l < 0.45 ? "brown" : "orange") : h < 68 ? "yellow" : h < 160 ? "green" : h < 200 ? "teal" : h < 255 ? "blue" : h < 300 ? "purple" : h < 345 ? "pink" : "red";
  return tone + name;
}

let sessionPresets: { name: string; ops: PaintOp[] }[] = [];

export default function PaintPanel({ game, hud }: { game: Game; hud: Hud }) {
  const { me, setMe, toast } = useApp();
  const [palette, setPalette] = useState<string[]>(me.data.palette ?? []);
  const [presets, setPresets] = useState(() => (sessionPresets.length ? sessionPresets : ((me.data.presets as { name: string; ops: PaintOp[] }[] | undefined) ?? [])));
  const [open, setOpen] = useState(true);
  useEffect(() => {
    sessionPresets = presets;
  }, [presets]);

  const persist = (data: object) =>
    api<{ me: Me }>("/api/profile", { action: "save", data })
      .then((r) => setMe(r.me))
      .catch(() => null);

  const tools = [
    ["brush", "🖌️", "Brush"],
    ["bucket", "🪣", "Fill"],
    ["eraser", "🧽", "Erase"],
    ["dropper", "💧", "Pick"],
  ] as const;

  return (
    <div className="hud absolute bottom-2 right-2 top-24 z-10 flex w-[15.5rem] max-w-[62vw] flex-col gap-2 overflow-y-auto p-2 text-sm max-sm:top-auto max-sm:max-h-[46vh]">
      <div className="flex items-center justify-between">
        <b>🎨 Paint studio</b>
        <div className="flex gap-1">
          <button className="btn btn-sm sm:hidden" onClick={() => setOpen((v) => !v)}>
            {open ? "▾" : "▴"}
          </button>
          <button className="btn btn-sm btn-teal" onClick={() => game.togglePaint()}>
            Done
          </button>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-1">
        {tools.map(([id, icon, label]) => (
          <button key={id} className={`btn btn-sm !flex-col !gap-0 ${hud.tool === id ? "btn-on" : ""}`} onClick={() => game.setTool(id)}>
            <span>{icon}</span>
            <span className="text-[10px]">{label}</span>
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <input type="color" aria-label="Colour picker" className="h-10 w-14 cursor-pointer rounded-lg border-2 border-[var(--ink)]" value={hud.color} onChange={(e) => game.setColor(e.target.value)} />
        <div className="min-w-0 flex-1">
          <div className="font-mono text-xs">{hud.color}</div>
          {getSettings().colorNames && <div className="text-xs">{colorName(hud.color)}</div>}
        </div>
        <button
          className="btn btn-sm"
          title="Save to palette"
          onClick={() => {
            const next = [hud.color, ...palette.filter((c) => c !== hud.color)].slice(0, 14);
            setPalette(next);
            void persist({ palette: next });
          }}
        >
          ⭐
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {[...palette, ...BASE_PALETTE].slice(0, 21).map((c, i) => (
          <button key={c + i} aria-label={colorName(c)} title={colorName(c)} className="h-6 cursor-pointer rounded-md border-2 border-[var(--ink)]" style={{ background: c }} onClick={() => game.setColor(c)} />
        ))}
      </div>
      {hud.suggestion && (
        <button className="btn btn-sm btn-sun" onClick={() => game.useSuggestion()}>
          ✨ Match {hud.suggestion.label}
        </button>
      )}
      {open && (
        <>
          <label className="flex items-center gap-2">
            <span className="text-xs font-semibold">Size</span>
            <input type="range" className="flex-1 accent-[var(--coral)]" min={0.03} max={0.32} step={0.01} value={hud.brush} onChange={(e) => game.setBrush(Number(e.target.value))} />
            <span className="inline-block rounded-full bg-[var(--ink)]" style={{ width: 4 + hud.brush * 50, height: 4 + hud.brush * 50 }} />
          </label>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold">Pattern</span>
            <select className="input !py-0.5 flex-1 text-xs" value={hud.pattern} onChange={(e) => game.setPattern(e.target.value)}>
              {PATTERNS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            {hud.pattern !== "solid" && <input type="color" aria-label="Second colour" className="h-7 w-9 cursor-pointer rounded border-2 border-[var(--ink)]" value={hud.color2} onChange={(e) => game.setColor2(e.target.value)} />}
          </div>
          <div className="grid grid-cols-2 gap-1">
            <button className="btn btn-sm" disabled={!hud.canUndo} onClick={() => game.undo()}>
              ↩ Undo
            </button>
            <button className="btn btn-sm" disabled={!hud.canRedo} onClick={() => game.redo()}>
              ↪ Redo
            </button>
            <button className={`btn btn-sm ${hud.mirror ? "btn-on" : ""}`} onClick={() => game.toggleMirror()}>
              🪞 Mirror
            </button>
            <button className="btn btn-sm btn-coral" onClick={() => game.fillAll()}>
              Fill all
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            {(["front", "back", "left", "right", "top"] as const).map((v) => (
              <button key={v} className="btn btn-sm capitalize" onClick={() => game.view(v)}>
                {v}
              </button>
            ))}
          </div>
          <div className="text-xs font-semibold">Saved outfits</div>
          <div className="flex flex-wrap gap-1">
            {presets.map((p, i) => (
              <span key={i} className="flex">
                <button className="btn btn-sm !rounded-r-none" onClick={() => game.applyPreset(p.ops)}>
                  {p.name}
                </button>
                <button
                  className="btn btn-sm !rounded-l-none"
                  aria-label="Delete preset"
                  onClick={() => {
                    const next = presets.filter((_, k) => k !== i);
                    setPresets(next);
                    void persist({ presets: next });
                  }}
                >
                  ×
                </button>
              </span>
            ))}
            {presets.length < 6 && (
              <button
                className="btn btn-sm btn-sky"
                onClick={() => {
                  const ops = game.getOps();
                  if (!ops.length) return toast("Paint something first", "info");
                  const next = [...presets, { name: `#${presets.length + 1}`, ops }];
                  setPresets(next);
                  // Very detailed paint jobs stay for this session only.
                  if (JSON.stringify(next).length < 400_000) void persist({ presets: next });
                  toast("Paint combination saved", "good");
                }}
              >
                + Save
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
