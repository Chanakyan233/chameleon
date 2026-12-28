"use client";

import { useEffect, useState } from "react";
import { api } from "@/client/api";
import { sound } from "@/client/audio";
import { ACTIONS, DEFAULT_KEYS, DEFAULTS, QUALITY_PRESETS, getSettings, keyLabel, setSettings, type Action, type Settings } from "@/client/settings";
import { useApp } from "./context";
import { Screen, Select, Slider, Tabs, Toggle } from "./ui";

type Tab = "graphics" | "audio" | "gameplay" | "controls" | "access";

export default function SettingsScreen({ onBack }: { onBack: () => void }) {
  const { me, setMe, toast } = useApp();
  const [tab, setTab] = useState<Tab>("graphics");
  const [s, setS] = useState<Settings>(getSettings);
  const [binding, setBinding] = useState<Action | null>(null);
  const set = (patch: Partial<Settings>) => {
    setSettings(patch);
    setS(getSettings());
  };

  useEffect(() => {
    if (!binding) return;
    const k = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code !== "Escape" || binding === "pause") {
        const keys = { ...getSettings().keys };
        // Swap with whatever already used this key so nothing is left unbound.
        const other = (Object.keys(keys) as Action[]).find((a) => keys[a] === e.code);
        if (other) keys[other] = keys[binding];
        keys[binding] = e.code;
        setSettings({ keys });
        setS(getSettings());
      }
      setBinding(null);
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [binding]);

  const back = () => {
    void api<{ me: typeof me }>("/api/profile", { action: "save", data: { settings: getSettings() } })
      .then((r) => setMe(r.me))
      .catch(() => null);
    onBack();
  };
  const pct = (v: number) => `${Math.round(v * 100)}%`;

  return (
    <div className="absolute inset-0 z-50">
      <Screen title="Settings" onBack={back}>
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            ["graphics", "Graphics"],
            ["audio", "Audio"],
            ["gameplay", "Gameplay"],
            ["controls", "Controls"],
            ["access", "Accessibility"],
          ]}
        />
        {tab === "graphics" && (
          <>
            <div className="mb-2 flex flex-wrap gap-2">
              {(["low", "medium", "high", "ultra"] as const).map((q) => (
                <button key={q} className={`btn btn-sm capitalize ${s.quality === q ? "btn-on" : ""}`} onClick={() => set({ quality: q, ...QUALITY_PRESETS[q] })}>
                  {q}
                </button>
              ))}
            </div>
            <Slider label="Resolution" min={0.5} max={1.5} step={0.05} value={s.resolution} format={pct} onChange={(v) => set({ resolution: v })} />
            <Select
              label="Shadow quality"
              value={s.shadows}
              options={[
                ["off", "Off"],
                ["low", "Standard"],
                ["high", "High"],
              ]}
              onChange={(v) => set({ shadows: v })}
            />
            <Select
              label="Texture quality"
              value={s.textures}
              options={[
                ["low", "Low"],
                ["medium", "Medium"],
                ["high", "High"],
              ]}
              onChange={(v) => set({ textures: v })}
            />
            <Select
              label="Frame-rate limit"
              value={String(s.fps)}
              options={[
                ["30", "30 FPS"],
                ["60", "60 FPS"],
                ["120", "120 FPS"],
                ["0", "Unlimited"],
              ]}
              onChange={(v) => set({ fps: Number(v) })}
            />
            <button
              className="btn btn-sm mt-2"
              onClick={() => {
                void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch(() => toast("Fullscreen isn't available here", "info"));
              }}
            >
              ⛶ Toggle fullscreen
            </button>
          </>
        )}
        {tab === "audio" && (
          <>
            <Slider label="Master volume" min={0} max={1} step={0.05} value={s.master} format={pct} onChange={(v) => set({ master: v })} />
            <Slider label="Background music" min={0} max={1} step={0.05} value={s.music} format={pct} onChange={(v) => set({ music: v })} />
            <Slider label="Sound effects" min={0} max={1} step={0.05} value={s.sfx} format={pct} onChange={(v) => set({ sfx: v })} />
            <Slider label="Character sounds" min={0} max={1} step={0.05} value={s.character} format={pct} onChange={(v) => set({ character: v })} />
            <Slider label="Whistle volume" min={0} max={1} step={0.05} value={s.whistle} format={pct} onChange={(v) => set({ whistle: v })} />
            <button
              className="btn btn-sm mt-2"
              onClick={() => {
                sound.unlock();
                sound.play("whistle");
              }}
            >
              🔊 Test whistle
            </button>
          </>
        )}
        {tab === "gameplay" && (
          <>
            <Slider label="Mouse sensitivity" min={0.2} max={3} step={0.1} value={s.mouseSens} onChange={(v) => set({ mouseSens: v })} />
            <Slider label="Camera (touch) sens." min={0.2} max={3} step={0.1} value={s.camSens} onChange={(v) => set({ camSens: v })} />
            <Toggle label="Auto camera (follow behind)" value={s.autoCamera} onChange={(v) => set({ autoCamera: v })} />
            <Toggle label="Invert camera (vertical)" value={s.invertY} onChange={(v) => set({ invertY: v })} />
            <Toggle label="Vibration (supported devices)" value={s.vibration} onChange={(v) => set({ vibration: v })} />
            <Toggle label="Show name tags" value={s.nametags} onChange={(v) => set({ nametags: v })} />
            <Toggle label="Show minimap when permitted" value={s.minimap} onChange={(v) => set({ minimap: v })} />
          </>
        )}
        {tab === "controls" && (
          <>
            <p className="mt-0 text-xs opacity-70">Click a binding, then press a new key. Mouse: left = paint / catch, right = eyedropper, drag = camera, wheel = zoom.</p>
            <div className="grid gap-1 sm:grid-cols-2">
              {ACTIONS.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 text-sm">
                  <span>{a.name}</span>
                  <button className={`btn btn-sm min-w-16 ${binding === a.id ? "btn-coral" : ""}`} onClick={() => setBinding(a.id)}>
                    {binding === a.id ? "Press…" : keyLabel(s.keys[a.id])}
                  </button>
                </div>
              ))}
            </div>
            <button className="btn btn-sm mt-3" onClick={() => set({ keys: DEFAULT_KEYS })}>
              Reset key bindings
            </button>
            <h4 className="title mb-1">Touch controls</h4>
            <Select
              label="On-screen controls"
              value={s.touch}
              options={[
                ["auto", "Automatic"],
                ["on", "Always show"],
                ["off", "Hidden"],
              ]}
              onChange={(v) => set({ touch: v })}
            />
            <Slider label="Button size" min={0.7} max={1.4} step={0.05} value={s.touchSize} format={pct} onChange={(v) => set({ touchSize: v })} />
          </>
        )}
        {tab === "access" && (
          <>
            <Slider label="UI scaling" min={0.8} max={1.35} step={0.05} value={s.uiScale} format={pct} onChange={(v) => set({ uiScale: v })} />
            <Toggle label="Subtitles for sounds" value={s.subtitles} onChange={(v) => set({ subtitles: v })} />
            <Toggle label="Show colour names when painting" value={s.colorNames} onChange={(v) => set({ colorNames: v })} />
            <Select
              label="Colour accessibility"
              value={s.colorMode}
              options={[
                ["default", "Standard"],
                ["contrast", "Boost contrast in 3D view"],
                ["deuteranopia", "Red–green safe UI"],
                ["tritanopia", "Blue–yellow safe UI"],
              ]}
              onChange={(v) => set({ colorMode: v })}
            />
            <p className="text-xs opacity-70">Roles are always marked with icons and text, not colour alone. All keys can be remapped under Controls.</p>
            <button className="btn btn-sm" onClick={() => set(DEFAULTS)}>
              Restore all defaults
            </button>
          </>
        )}
      </Screen>
    </div>
  );
}
