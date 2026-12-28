"use client";

import { useEffect, useState } from "react";
import { api } from "@/client/api";
import { sound } from "@/client/audio";
import { getSettings, keyLabel } from "@/client/settings";
import { DIFFICULTY, MODES, levelFromXp, xpForLevel } from "@/shared/constants";
import { MAP_INFO } from "@/shared/maps";
import type { Difficulty, Mode } from "@/shared/types";
import { prefs, useApp, type ScreenId } from "./context";
import { MapArt, Screen } from "./ui";

export function MainMenu() {
  const { me, go, net, createRoom, logout } = useApp();
  const [join, setJoin] = useState(false);
  const level = levelFromXp(me.xp);
  const progress = (me.xp - xpForLevel(level)) / (xpForLevel(level + 1) - xpForLevel(level));
  const click = (fn: () => void) => () => {
    sound.play("click");
    fn();
  };
  const open = (s: ScreenId) => click(() => go(s));
  const small: [string, () => void][] = [
    ["🎲 Game Modes", open("modes")],
    ["🧑‍🎨 Character Customisation", open("customise")],
    ["🗺️ Map Selection", open("maps")],
    ["🤝 Friends", open("friends")],
    ["🪪 Player Profile", open("profile")],
    ["🏆 Leaderboards", open("leaders")],
    ["🎖️ Achievements", open("achievements")],
    ["📅 Daily Challenges", open("daily")],
    ["🛠️ Map Creator", open("editor")],
    ["🌍 Community Maps", open("community")],
    ["⚙️ Settings", open("settings")],
    ["🎓 Tutorial", open("tutorial")],
    ["💛 Credits", open("credits")],
  ];
  return (
    <div className="scroll absolute inset-0 flex flex-col items-start gap-3 p-3 sm:p-6">
      <div className="flex w-full flex-wrap items-start justify-between gap-2">
        <h1 className="title wobble m-0 text-3xl leading-none text-white [text-shadow:0_4px_0_var(--ink)] sm:text-5xl">
          🦎 Chameleon
          <br />
          Hide &amp; Seek
        </h1>
        <button className="hud flex cursor-pointer items-center gap-3 px-3 py-2 text-left" onClick={open("profile")}>
          <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[var(--ink)] bg-[var(--sun)] font-bold">{level}</div>
          <div>
            <div className="font-bold leading-tight">{me.username}</div>
            <div className="mt-1 h-2 w-28 overflow-hidden rounded-full bg-black/15">
              <div className="h-full bg-[var(--teal)]" style={{ width: `${progress * 100}%` }} />
            </div>
            <div className="text-xs">🪙 {me.coins}</div>
          </div>
        </button>
      </div>
      <div className="menu-list flex w-full max-w-md flex-col gap-2">
        <button className="btn btn-coral !py-3 text-xl" onClick={open("play")}>
          🌐 Play Online
        </button>
        <div className="grid grid-cols-2 gap-2" style={{ animationDelay: "60ms" }}>
          <button
            className="btn btn-sun"
            onClick={click(() => {
              net.send({ t: "quick" });
            })}
          >
            ⚡ Quick Match
          </button>
          <button className="btn btn-teal" onClick={click(() => createRoom("private"))}>
            🔒 Create Private Room
          </button>
          <button className="btn btn-sky" onClick={click(() => setJoin((v) => !v))}>
            🔑 Join Room
          </button>
          <button className="btn btn-grape" onClick={open("play")}>
            📋 Public Rooms
          </button>
        </div>
        {join && <JoinByCode />}
        <div className="grid grid-cols-2 gap-2" style={{ animationDelay: "120ms" }}>
          {small.map(([label, fn]) => (
            <button key={label} className="btn btn-sm !justify-start !py-1.5 text-left" onClick={fn}>
              {label}
            </button>
          ))}
        </div>
        {me.isGuest && (
          <button className="btn btn-sm self-start" onClick={open("profile")}>
            💾 Save your guest progress with an account
          </button>
        )}
        <button className="self-start text-xs font-semibold text-white underline [text-shadow:0_1px_2px_black]" onClick={logout}>
          Log out
        </button>
      </div>
    </div>
  );
}

function JoinByCode() {
  const { net } = useApp();
  const [code, setCode] = useState("");
  return (
    <form
      className="hud pop flex gap-2 p-2"
      onSubmit={(e) => {
        e.preventDefault();
        net.send({ t: "join", code });
      }}
    >
      <input className="input flex-1 uppercase tracking-widest" placeholder="ROOM CODE" maxLength={5} value={code} autoFocus onChange={(e) => setCode(e.target.value.toUpperCase())} />
      <button className="btn btn-teal" disabled={code.length < 5}>
        Join
      </button>
    </form>
  );
}

interface PublicRoom {
  code: string;
  name: string;
  mode: Mode;
  map: string;
  players: number;
  max: number;
  phase: string;
}

export function PlayOnline() {
  const { net, go, createRoom } = useApp();
  const [rooms, setRooms] = useState<PublicRoom[]>([]);
  const [online, setOnline] = useState(0);
  const [name, setName] = useState("");
  const [mode, setMode] = useState<Mode>(() => prefs.get().mode ?? "infection");
  const [difficulty, setDifficulty] = useState<Difficulty>(() => prefs.get().difficulty ?? "normal");
  useEffect(() => {
    const load = () =>
      api<{ rooms: PublicRoom[]; online: number }>("/api/rooms")
        .then((r) => {
          setRooms(r.rooms);
          setOnline(r.online);
        })
        .catch(() => null);
    void load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, []);
  const settings = { mode, difficulty };
  return (
    <Screen title="Play Online" onBack={() => go("home")} wide>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="flex flex-col gap-3">
          <button className="btn btn-sun !py-3 text-lg" onClick={() => net.send({ t: "quick" })}>
            ⚡ Quick Match (any mode)
          </button>
          <button className="btn" onClick={() => net.send({ t: "quick", mode })}>
            Quick match: {MODES.find((m) => m.id === mode)?.name}
          </button>
          <div className="card p-3">
            <h3 className="title m-0 mb-2">Create a room</h3>
            <input className="input mb-2 w-full" placeholder="Room name (optional)" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
            <div className="mb-2 flex flex-wrap gap-1">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  className={`btn btn-sm ${mode === m.id ? "btn-on" : ""}`}
                  onClick={() => {
                    setMode(m.id);
                    prefs.set({ mode: m.id });
                  }}
                >
                  {m.icon} {m.name}
                </button>
              ))}
            </div>
            <div className="mb-3 flex gap-1">
              {(Object.keys(DIFFICULTY) as Difficulty[]).map((d) => (
                <button
                  key={d}
                  className={`btn btn-sm ${difficulty === d ? "btn-on" : ""}`}
                  onClick={() => {
                    setDifficulty(d);
                    prefs.set({ difficulty: d });
                  }}
                >
                  {DIFFICULTY[d].name}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button className="btn btn-coral btn-sm" onClick={() => createRoom("public", settings, false, name)}>
                🌐 Public
              </button>
              <button className="btn btn-teal btn-sm" onClick={() => createRoom("private", settings, false, name)}>
                🔒 Private
              </button>
              <button className="btn btn-grape btn-sm" onClick={() => createRoom("friends", settings, false, name)}>
                🤝 Friends only
              </button>
            </div>
          </div>
          <div className="card p-3">
            <h3 className="title m-0 mb-2">Join with a code</h3>
            <JoinByCode />
          </div>
        </section>
        <section>
          <h3 className="title m-0 mb-2">
            Public rooms <span className="text-sm font-normal opacity-60">· {online} online</span>
          </h3>
          {rooms.length === 0 && <p className="text-sm opacity-70">No public rooms right now. Create one and your friends can join from any computer.</p>}
          <div className="flex flex-col gap-2">
            {rooms.map((r) => (
              <div key={r.code} className="card flex items-center gap-3 p-2">
                <div className="text-2xl">{MODES.find((m) => m.id === r.mode)?.icon}</div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{r.name}</div>
                  <div className="truncate text-xs opacity-70">
                    {r.map} · {r.players}/{r.max} · {r.phase === "lobby" ? "in lobby" : "playing (join as spectator)"}
                  </div>
                </div>
                <button className="btn btn-teal btn-sm" disabled={r.players >= r.max} onClick={() => net.send({ t: "join", code: r.code })}>
                  Join
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </Screen>
  );
}

export function GameModes() {
  const { go, createRoom } = useApp();
  return (
    <Screen title="Game Modes" onBack={() => go("home")} wide>
      <div className="grid gap-3 sm:grid-cols-2">
        {MODES.map((m) => (
          <div key={m.id} className="card flex flex-col p-4">
            <h3 className="title m-0 text-xl">
              {m.icon} {m.name}
            </h3>
            <p className="my-1 text-sm font-semibold text-[var(--coral)]">{m.tagline}</p>
            <ul className="mb-3 list-disc pl-5 text-sm">
              {m.rules.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
            <div className="mt-auto flex gap-2">
              <button className="btn btn-coral btn-sm" onClick={() => createRoom("public", { mode: m.id })}>
                Host public
              </button>
              <button className="btn btn-teal btn-sm" onClick={() => createRoom("private", { mode: m.id })}>
                Host private
              </button>
            </div>
          </div>
        ))}
      </div>
    </Screen>
  );
}

export function MapSelect() {
  const { go, createRoom, toast } = useApp();
  const [picked, setPicked] = useState(() => prefs.get().mapId ?? "mansion");
  return (
    <Screen title="Map Selection" onBack={() => go("home")} wide>
      <p className="mt-0 text-sm">Pick your favourite map — it becomes the default for rooms you host. Inside a lobby, players can also vote.</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {MAP_INFO.map((m) => (
          <div key={m.id} className={`card ${picked === m.id ? "!border-[var(--coral)] ring-4 ring-[var(--coral)]" : ""}`}>
            <MapArt id={m.id} className="aspect-video w-full" />
            <div className="p-3">
              <div className="font-bold">
                {m.icon} {m.name}
              </div>
              <div className="mb-2 text-xs opacity-70">{m.tags}</div>
              <div className="flex flex-wrap gap-2">
                <button
                  className="btn btn-sm btn-sun"
                  onClick={() => {
                    setPicked(m.id);
                    prefs.set({ mapId: m.id });
                    toast(`${m.name} selected`, "good");
                  }}
                >
                  Select
                </button>
                <button className="btn btn-sm btn-teal" onClick={() => createRoom("private", { mapId: m.id })}>
                  Host here
                </button>
                <button className="btn btn-sm" onClick={() => createRoom("private", { mapId: m.id }, true)}>
                  Explore solo
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </Screen>
  );
}

function Key({ a }: { a: keyof ReturnType<typeof getSettings>["keys"] }) {
  return <kbd className="rounded border-2 border-[var(--ink)] bg-white px-1.5 text-xs font-bold">{keyLabel(getSettings().keys[a])}</kbd>;
}

export function Tutorial() {
  const { go, createRoom } = useApp();
  return (
    <Screen title="How to play" onBack={() => go("home")}>
      <button className="btn btn-coral mb-4 w-full !py-3 text-lg" onClick={() => createRoom("private", { mapId: "mansion" }, true)}>
        🎓 Start the interactive practice
      </button>
      <ol className="space-y-3 pl-5 text-sm">
        <li>
          <b>Two sides.</b> Chameleons paint themselves and hide. Hunters (red headband) search and catch before the countdown ends.
        </li>
        <li>
          <b>Move</b> with <Key a="forward" />
          <Key a="left" />
          <Key a="back" />
          <Key a="right" />, jump with <Key a="jump" />. Click the view to capture the mouse; scroll to zoom. On phones use the joystick and swipe to look.
        </li>
        <li>
          <b>Sample colours.</b> Right-click any wall or object (or use the 💧 eyedropper) to copy its exact colour. The “match pattern” button copies bricks, stripes and more.
        </li>
        <li>
          <b>Paint mode</b> <Key a="paint" />: drag on your body to brush, use the bucket to fill a limb, mirror to paint both sides, and undo with <Key a="undo" />. Drag beside your character (or right-drag) to rotate around it — don&apos;t forget your back!
        </li>
        <li>
          <b>Shape up.</b> <Key a="pose" /> pose, <Key a="shape" /> shape, <Key a="size" /> size. Petite fits under tables; plump imitates big furniture.
        </li>
        <li>
          <b>Stay still.</b> <Key a="interact" /> locks you in place (A/D then rotate you). Hunters notice movement!
        </li>
        <li>
          <b>Tricks.</b> <Key a="clone" /> drops a decoy (max two). <Key a="whistle" /> taunts for bonus points. <Key a="freecam" /> flies a free camera so you can check your disguise.
        </li>
        <li>
          <b>Hunting.</b> Aim the crosshair and click to catch. Misses and decoys cost you a cooldown. Listen for whistles.
        </li>
      </ol>
    </Screen>
  );
}

export function Credits() {
  const { go } = useApp();
  return (
    <Screen title="Credits" onBack={() => go("home")}>
      <div className="space-y-3 text-center">
        <div className="text-5xl">🦎🎨</div>
        <h3 className="title m-0 text-2xl">Chameleon Hide &amp; Seek</h3>
        <p>An original party game inspired by the paint-and-hide genre. All characters, maps, textures and sounds are original and generated for this game.</p>
        <p className="text-sm">
          Built with Three.js, Next.js, WebSockets and PostgreSQL.
          <br />
          Map preview illustrations are AI-generated artwork. Font: Fredoka (Google Fonts).
        </p>
        <p className="text-sm opacity-70">Thank you for hiding with us. No chameleons were harmed — only painted.</p>
      </div>
    </Screen>
  );
}
