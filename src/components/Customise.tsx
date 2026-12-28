"use client";

/* eslint-disable react-hooks/refs -- preview.current is only read inside click handlers */

import { useEffect, useRef, useState } from "react";
import { api } from "@/client/api";
import { sound } from "@/client/audio";
import { Preview } from "@/client/engine/preview";
import type { Me } from "@/server/me";
import { COSMETICS, DEFAULT_APPEARANCE, PATTERNS, POSES, SHAPES, SIZES, type Cosmetic, type Slot } from "@/shared/constants";
import type { Appearance, PaintOp, Pose } from "@/shared/types";
import { useApp } from "./context";
import { Screen, Tabs } from "./ui";

type Tab = "body" | "paint" | "hat" | "glasses" | "outfit" | "face" | "victory" | "emote" | "pose";

export default function Customise() {
  const { me, setMe, go, toast } = useApp();
  const canvas = useRef<HTMLCanvasElement>(null);
  const preview = useRef<Preview | null>(null);
  const [tab, setTab] = useState<Tab>("body");
  const [look, setLook] = useState<Appearance>(() => ({ ...DEFAULT_APPEARANCE, ...(me.data.appearance as Partial<Appearance>) }));
  const [color, setColor] = useState("#2bb3a3");
  const [color2, setColor2] = useState("#fff8ec");
  const [pattern, setPattern] = useState("solid");
  const [ops, setOps] = useState<PaintOp[]>([]);
  const owned = (c: Cosmetic) => (c.price === 0 && c.level === 1 && !c.season) || !!me.data.unlocked?.includes(`${c.slot}:${c.id}`);

  useEffect(() => {
    if (!canvas.current) return;
    preview.current = new Preview(canvas.current);
    return () => preview.current?.dispose();
  }, []);
  useEffect(() => {
    preview.current?.set(look, ops);
  }, [look, ops]);

  const save = async (next: Appearance) => {
    setLook(next);
    try {
      const r = await api<{ me: Me }>("/api/profile", { action: "save", data: { appearance: next } });
      setMe(r.me);
    } catch (e) {
      toast((e as Error).message, "bad");
    }
  };
  const buy = async (c: Cosmetic) => {
    try {
      const r = await api<{ me: Me }>("/api/profile", { action: "buy", key: `${c.slot}:${c.id}` });
      setMe(r.me);
      sound.play("win");
      toast(`Unlocked ${c.name}!`, "good");
      if (c.slot !== "emote") void save({ ...look, [c.slot]: c.id });
    } catch (e) {
      toast((e as Error).message, "bad");
    }
  };

  const items = (slot: Slot) => (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {COSMETICS.filter((c) => c.slot === slot).map((c) => {
        const have = owned(c);
        const selected = slot !== "emote" && look[slot] === c.id;
        return (
          <div key={c.id} className={`card flex flex-col items-center p-2 text-center ${selected ? "!border-[var(--coral)] ring-4 ring-[var(--coral)]" : ""}`}>
            <div className="text-3xl">{c.icon}</div>
            <div className="text-sm font-semibold">{c.name}</div>
            {have ? (
              <button
                className="btn btn-sm mt-1"
                onClick={() => {
                  if (slot === "emote") preview.current?.play(c.id);
                  else {
                    void save({ ...look, [slot]: c.id });
                    if (slot === "victory") setTimeout(() => preview.current?.play(c.id), 120);
                  }
                }}
              >
                {slot === "emote" ? "▶ Play" : selected ? "Equipped" : "Equip"}
              </button>
            ) : c.season ? (
              <span className="mt-1 text-xs opacity-60">Season reward</span>
            ) : (
              <button className="btn btn-sm btn-sun mt-1" disabled={me.level < c.level || me.coins < c.price} onClick={() => buy(c)}>
                {me.level < c.level ? `🔒 Lv ${c.level}` : `🪙 ${c.price}`}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <Screen title="Character Customisation" onBack={() => go("home")} wide actions={<span className="font-bold">🪙 {me.coins}</span>}>
      <div className="grid gap-4 md:grid-cols-[18rem_1fr]">
        <div>
          <canvas ref={canvas} className="h-64 w-full cursor-grab touch-none rounded-2xl border-[2.5px] border-[var(--ink)] bg-gradient-to-b from-[#cde8ec] to-[#f4e4c4] md:h-[22rem]" />
          <p className="text-center text-xs opacity-60">Drag to rotate</p>
        </div>
        <div>
          <Tabs
            value={tab}
            onChange={setTab}
            options={[
              ["body", "Body"],
              ["paint", "Paint"],
              ["pose", "Poses"],
              ["face", "Faces"],
              ["hat", "Hats"],
              ["glasses", "Glasses"],
              ["outfit", "Outfits"],
              ["victory", "Victory"],
              ["emote", "Emotes"],
            ]}
          />
          {tab === "body" && (
            <>
              <div className="grid gap-2 sm:grid-cols-2">
                {SHAPES.map((s) => (
                  <button key={s.id} className={`card cursor-pointer p-2 text-left ${look.shape === s.id ? "!border-[var(--coral)] ring-4 ring-[var(--coral)]" : ""}`} onClick={() => save({ ...look, shape: s.id })}>
                    <b>
                      {s.icon} {s.name}
                    </b>
                    <div className="text-xs opacity-70">{s.desc}</div>
                  </button>
                ))}
              </div>
              <h4 className="title mb-1">Size</h4>
              <div className="flex flex-wrap gap-2">
                {SIZES.map((s) => (
                  <button key={s.id} title={s.desc} className={`btn ${look.size === s.id ? "btn-on" : ""}`} onClick={() => save({ ...look, size: s.id })}>
                    {s.name}
                  </button>
                ))}
              </div>
            </>
          )}
          {tab === "paint" && (
            <div className="space-y-3 text-sm">
              <p>Try out colours and patterns here. In a match you paint freely with brush, bucket and eyedropper — chameleons always start white.</p>
              <div className="flex flex-wrap items-center gap-3">
                <label>
                  Colour <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
                </label>
                <label>
                  Second <input type="color" value={color2} onChange={(e) => setColor2(e.target.value)} />
                </label>
              </div>
              <div className="flex flex-wrap gap-1">
                {PATTERNS.map((p) => (
                  <button key={p.id} className={`btn btn-sm ${pattern === p.id ? "btn-on" : ""}`} onClick={() => setPattern(p.id)}>
                    {p.name}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                {["Whole body", "Torso", "Head"].map((label, i) => (
                  <button key={label} className="btn btn-sm btn-teal" onClick={() => setOps((o) => [...o, { k: "f", s: o.length, part: i - 1, c: color, c2: color2, p: pattern }])}>
                    Paint {label.toLowerCase()}
                  </button>
                ))}
                <button className="btn btn-sm" onClick={() => setOps((o) => o.slice(0, -1))}>
                  Undo
                </button>
                <button className="btn btn-sm" onClick={() => setOps([])}>
                  Reset
                </button>
              </div>
              <button
                className="btn btn-sm btn-sun"
                onClick={async () => {
                  const palette = [color, color2, ...(me.data.palette ?? [])].filter((c, i, a) => a.indexOf(c) === i).slice(0, 14);
                  const r = await api<{ me: Me }>("/api/profile", { action: "save", data: { palette } });
                  setMe(r.me);
                  toast("Added to your in-game palette", "good");
                }}
              >
                ⭐ Add colours to my palette
              </button>
            </div>
          )}
          {tab === "pose" && (
            <div className="flex flex-wrap gap-2">
              {POSES.map((p) => (
                <button key={p.id} className="btn" onClick={() => preview.current?.setPose(p.id as Pose)}>
                  {p.icon} {p.name}
                </button>
              ))}
            </div>
          )}
          {(tab === "hat" || tab === "glasses" || tab === "outfit" || tab === "face" || tab === "victory" || tab === "emote") && items(tab)}
          {(tab === "hat" || tab === "glasses" || tab === "outfit") && <p className="text-xs opacity-60">Cosmetics never give an advantage: chameleons hide without accessories.</p>}
        </div>
      </div>
    </Screen>
  );
}
