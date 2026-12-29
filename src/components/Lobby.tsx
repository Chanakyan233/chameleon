"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/client/api";
import { sound } from "@/client/audio";
import { Preview } from "@/client/engine/preview";
import { COSMETICS, DIFFICULTY, MODES, QUICK_CHAT, SHAPES, SIZES } from "@/shared/constants";
import { MAP_INFO } from "@/shared/maps";
import type { Appearance, Difficulty, MatchSettings, Visibility } from "@/shared/types";
import { useApp } from "./context";
import { clock, MapArt, Modal, Select, Slider, Toggle } from "./ui";

export function ChatBox({ compact, onSent }: { compact?: boolean; onSent?: () => void }) {
  const { net, chat, me } = useApp();
  const [text, setText] = useState("");
  const [quick, setQuick] = useState(false);
  const end = useRef<HTMLDivElement>(null);
 useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [chat.length]);
  const send = (t: string) => {
    if (!t.trim()) return onSent?.();
    net.send({ t: "chat", text: t });
    setText("");
    setQuick(false);
    onSent?.();
  };
  return (
    <div className="flex min-h-0 flex-col gap-1">
      <div className={`scroll rounded-xl bg-black/5 p-2 text-sm ${compact ? "max-h-28" : "h-40"}`}>
        {chat.length === 0 && <div className="opacity-50">Say hello 👋</div>}
        {chat.map((c, i) => (
          <div key={i} className="break-words">
            {c.from === 0 ? (
              <i className="opacity-60">{c.text}</i>
            ) : (
              <>
                <b className={c.from === me.id ? "text-[var(--sky)]" : ""}>{c.name}:</b> {c.text}
              </>
            )}
          </div>
        ))}
        <div ref={end} />
      </div>
      {quick && (
        <div className="flex flex-wrap gap-1">
          {QUICK_CHAT.map((q) => (
            <button key={q} className="btn btn-sm !font-normal" onClick={() => send(q)}>
              {q}
            </button>
          ))}
        </div>
      )}
      <form
        className="flex gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <button type="button" className="btn btn-sm" title="Quick chat" onClick={() => setQuick((q) => !q)}>
          ⚡
        </button>
        <input className="input !py-1 flex-1 text-sm" value={text} maxLength={180} placeholder="Message…" autoFocus={compact} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Escape" && onSent?.()} />
        <button className="btn btn-sm btn-sky">Send</button>
      </form>
    </div>
  );
}

export function InviteModal({ onClose }: { onClose: () => void }) {
  const { net, room, go, toast } = useApp();
  const [friends, setFriends] = useState<{ id: number; name: string; presence: string }[] | null>(null);
  useEffect(() => {
    api<{ friends: { id: number; name: string; presence: string }[] }>("/api/social")
      .then((r) => setFriends(r.friends))
      .catch(() => setFriends([]));
  }, []);
  return (
    <Modal title="Invite friends" onClose={onClose}>
      <div className="mb-3 flex items-center justify-between rounded-xl bg-black/5 p-3">
        <div>
          <div className="text-xs uppercase opacity-60">Room code</div>
          <div className="text-3xl font-bold tracking-[0.25em]">{room?.code}</div>
        </div>
        <button
          className="btn btn-sm"
          onClick={() => {
            void navigator.clipboard?.writeText(room?.code ?? "").then(() => toast("Code copied", "good"));
          }}
        >
          📋 Copy
        </button>
      </div>
      {friends === null && <p>Loading…</p>}
      {friends?.length === 0 && (
        <p className="text-sm">
          No friends yet. Add people from the player list, or from the{" "}
          <button className="cursor-pointer underline" onClick={() => go("friends")}>
            Friends screen
          </button>
          .
        </p>
      )}
      {friends?.map((f) => (
        <div key={f.id} className="flex items-center justify-between py-1">
          <span>
            {f.presence === "offline" ? "⚫" : "🟢"} {f.name} <span className="text-xs opacity-60">{f.presence}</span>
          </span>
          <button className="btn btn-sm btn-teal" disabled={f.presence === "offline"} onClick={() => net.send({ t: "invite", id: f.id })}>
            Invite
          </button>
        </div>
      ))}
    </Modal>
  );
}

export function PlayerMenu({ id, name, onClose }: { id: number; name: string; onClose: () => void }) {
  const { toast, refreshMuted, muted, room, me, net } = useApp();
  const [reason, setReason] = useState("");
  const [stats, setStats] = useState<{ level: number; stats: { matches: number; wins: number; catches: number; survivals: number } } | null>(null);
  useEffect(() => {
    api<{ player: NonNullable<typeof stats> }>(`/api/leaderboard?player=${id}`)
      .then((r) => setStats(r.player))
      .catch(() => null);
  }, [id]);
  const act = async (action: string) => {
    try {
      const r = await api<{ message: string }>("/api/social", { action, id, reason });
      toast(r.message, "good");
      refreshMuted();
      onClose();
    } catch (e) {
      toast((e as Error).message, "bad");
    }
  };
  return (
    <Modal title={name} onClose={onClose}>
      {stats && (
        <p className="mt-0 text-sm">
          Level {stats.level} · {stats.stats.matches} matches · {stats.stats.wins} wins · {stats.stats.catches} catches · {stats.stats.survivals} survivals
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-sm btn-teal" onClick={() => act("request")}>
          ➕ Add friend
        </button>
        <button className="btn btn-sm" onClick={() => act(muted.has(id) ? "unmute" : "mute")}>
          {muted.has(id) ? "🔊 Unmute" : "🔇 Mute"}
        </button>
        <button className="btn btn-sm" onClick={() => act("block")}>
          ⛔ Block
        </button>
        {room?.hostId === me.id && (
          <button
            className="btn btn-sm btn-coral"
            onClick={() => {
              net.send({ t: "kick", id });
              onClose();
            }}
          >
            Kick
          </button>
        )}
      </div>
      <div className="mt-3 flex gap-2">
        <input className="input flex-1 text-sm" placeholder="Reason for report" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
        <button className="btn btn-sm" onClick={() => act("report")}>
          🚩 Report
        </button>
      </div>
    </Modal>
  );
}

export default function Lobby() {
  const { net, room, me } = useApp();
  const [invite, setInvite] = useState(false);
  const [menu, setMenu] = useState<{ id: number; name: string } | null>(null);
  const [panel, setPanel] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const preview = useRef<Preview | null>(null);
  const mine = room?.players.find((p) => p.id === me.id);
  const appearanceKey = JSON.stringify(mine?.appearance);

  useEffect(() => {
    if (!canvas.current) return;
    preview.current = new Preview(canvas.current);
    return () => preview.current?.dispose();
  }, []);
  useEffect(() => {
    if (appearanceKey) preview.current?.set(JSON.parse(appearanceKey) as Appearance);
  }, [appearanceKey]);

  if (!room) return null;
  const host = room.hostId === me.id;
  const s = room.settings;
  const set = (patch: Partial<MatchSettings>) => net.send({ t: "settings", s: patch });
  const look = (a: Partial<Appearance>) => {
    sound.play("click");
    net.send({ t: "appearance", a });
  };
  const mode = MODES.find((m) => m.id === s.mode)!;
  const custom = s.mapId.startsWith("custom:");
  const toggleIn = <T extends string>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const owned = (slot: string) => COSMETICS.filter((c) => c.slot === slot && ((c.price === 0 && c.level === 1 && !c.season) || me.data.unlocked?.includes(`${slot}:${c.id}`)));

  return (
    <div className="scroll absolute inset-0 p-2 sm:p-4">
      <div className="mx-auto flex max-w-6xl flex-col gap-3">
        <header className="panel pop flex flex-wrap items-center gap-3 px-4 py-2">
          <button className="btn btn-sm" onClick={() => net.send({ t: "leave" })}>
            ← Leave
          </button>
          <div className="min-w-0 flex-1">
            <div className="title truncate text-lg">{room.name}</div>
            <div className="text-xs opacity-70">
              {room.visibility} · {room.players.length}/{s.maxPlayers} players
            </div>
          </div>
          <button className="btn btn-sun" onClick={() => setInvite(true)}>
            Code <b className="tracking-[0.2em]">{room.code}</b> · Invite
          </button>
        </header>

        <div className="grid gap-3 md:grid-cols-[1fr_1fr_1.2fr]">
          <section className="panel pop flex flex-col gap-2 p-3">
            <h3 className="title m-0">Players</h3>
            <div className="flex flex-col gap-1">
              {room.players.map((p) => (
                <div key={p.id} className={`card flex items-center gap-2 px-2 py-1 ${p.connected ? "" : "opacity-40"}`}>
                  <span title={p.ready ? "Ready" : "Not ready"}>{p.id === room.hostId ? "👑" : p.ready ? "✅" : "⏳"}</span>
                  <button className="min-w-0 flex-1 cursor-pointer truncate text-left font-semibold" onClick={() => p.id !== me.id && setMenu({ id: p.id, name: p.name })}>
                    {p.name} <span className="text-xs font-normal opacity-60">Lv {p.level}</span>
                  </button>
                  {s.mode === "team" && (
                    <button className="btn btn-sm" disabled={!host && p.id !== me.id} onClick={() => net.send({ t: "team", id: p.id, team: p.team ? 0 : 1 })}>
                      {p.team ? "🔵" : "🟠"}
                    </button>
                  )}
                </div>
              ))}
            </div>
            {room.players.length < 2 && <p className="m-0 text-xs opacity-70">Waiting for friends — share the code {room.code}. A match needs at least 2 players.</p>}
            <div className="mt-auto">
              <ChatBox />
            </div>
          </section>

          <section className="panel pop flex flex-col items-center gap-2 p-3">
            <h3 className="title m-0 self-start">Your chameleon</h3>
            <canvas ref={canvas} className="h-52 w-full cursor-grab touch-none" />
            <div className="flex flex-wrap justify-center gap-1">
              {SHAPES.map((x) => (
                <button key={x.id} className={`btn btn-sm ${mine?.appearance.shape === x.id ? "btn-on" : ""}`} title={x.desc} onClick={() => look({ shape: x.id })}>
                  {x.icon} {x.name}
                </button>
              ))}
            </div>
            <div className="flex gap-1">
              {SIZES.map((x) => (
                <button key={x.id} className={`btn btn-sm ${mine?.appearance.size === x.id ? "btn-on" : ""}`} title={x.desc} onClick={() => look({ size: x.id })}>
                  {x.name}
                </button>
              ))}
            </div>
            <div className="flex w-full flex-wrap justify-center gap-1">
              {(["hat", "glasses", "outfit", "face"] as const).map((slot) => (
                <select key={slot} className="input !py-0.5 text-xs" value={mine?.appearance[slot]} onChange={(e) => look({ [slot]: e.target.value })}>
                  {owned(slot).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.icon} {c.name}
                    </option>
                  ))}
                </select>
              ))}
            </div>
            <p className="m-0 text-center text-[11px] opacity-60">Hats and outfits show for hunters; chameleons hide them for fairness.</p>
            <div className="mt-auto flex w-full flex-col gap-2">
              {room.startingIn !== null && <div className="text-center font-bold text-[var(--coral)]">Starting in {room.startingIn || "…"}</div>}
              {(!host || room.auto) && (
                <button className={`btn !py-3 text-lg ${mine?.ready ? "btn-teal" : "btn-sun"}`} onClick={() => net.send({ t: "ready", v: !mine?.ready })}>
                  {mine?.ready ? "✅ Ready!" : "Ready up"}
                </button>
              )}
              {host && (
                <button className="btn btn-coral !py-3 text-lg" disabled={room.players.length < 2} onClick={() => net.send({ t: "start" })}>
                  ▶ Start match
                </button>
              )}
            </div>
          </section>

          <section className="panel pop flex flex-col gap-2 p-3">
            <h3 className="title m-0">Game mode</h3>
            <div className="grid grid-cols-2 gap-1">
              {MODES.map((m) => (
                <button key={m.id} className={`btn btn-sm ${s.mode === m.id ? "btn-on" : ""}`} disabled={!host && s.mode !== m.id} onClick={() => host && set({ mode: m.id })}>
                  {m.icon} {m.name}
                </button>
              ))}
            </div>
            <p className="m-0 text-xs">{mode.rules.join(" ")}</p>
            <h3 className="title m-0 mt-1">
              Map {s.mapVoting ? "vote" : ""} <span className="text-xs font-normal opacity-60">· {room.mapName}</span>
            </h3>
            <div className="grid grid-cols-4 gap-1">
              {[...MAP_INFO, ...(custom ? [{ id: s.mapId, name: room.mapName }] : [])].map((m) => (
                <button
                  key={m.id}
                  title={m.name}
                  className={`card relative cursor-pointer ${room.myVote === m.id ? "!border-[var(--coral)] ring-2 ring-[var(--coral)]" : ""} ${s.mapId === m.id ? "!border-[var(--teal)]" : ""}`}
                  onClick={() => {
                    sound.play("click");
                    if (s.mapVoting) net.send({ t: "vote", map: m.id });
                    if (host) set({ mapId: m.id });
                  }}
                >
                  <MapArt id={m.id} className="h-12 w-full" />
                  <div className="truncate px-1 text-[10px] font-semibold">{m.name}</div>
                  {!!room.votes[m.id] && <span className="absolute right-1 top-1 rounded-full bg-[var(--coral)] px-1.5 text-xs font-bold text-white">{room.votes[m.id]}</span>}
                </button>
              ))}
            </div>
            <button className="btn btn-sm mt-1" onClick={() => setPanel((v) => !v)}>
              ⚙️ Match settings {host ? "(host)" : ""} {panel ? "▲" : "▼"}
            </button>
            {panel ? (
              <div className="rounded-xl bg-black/5 p-2">
                <Slider label="Hunters" min={1} max={Math.max(1, Math.min(12, s.maxPlayers - 1))} value={s.hunters} disabled={!host || s.mode !== "infection"} onChange={(v) => set({ hunters: v })} />
                <div className="pl-1 text-xs opacity-70">
                  Chameleons: {Math.max(0, room.players.length - (s.mode === "infection" ? Math.min(s.hunters, Math.max(0, room.players.length - 1)) : s.mode === "team" ? room.players.filter((p) => p.team === 1).length : 0))} (with current players)
                </div>
                <Slider label="Max players" min={2} max={24} value={s.maxPlayers} disabled={!host} onChange={(v) => set({ maxPlayers: v })} />
                <Slider label="Hunt time" min={30} max={900} step={15} value={s.huntTime} format={clock} disabled={!host} onChange={(v) => set({ huntTime: v })} />
                <Slider label="Preparation" min={10} max={300} step={5} value={s.prepTime} format={clock} disabled={!host || s.mode === "chicken"} onChange={(v) => set({ prepTime: v })} />
                <Slider label="Painting time" min={20} max={300} step={5} value={s.paintTime} format={clock} disabled={!host || s.mode !== "chicken"} onChange={(v) => set({ paintTime: v })} />
                <Slider label="Observation" min={10} max={120} step={5} value={s.observeTime} format={clock} disabled={!host || s.mode !== "chicken"} onChange={(v) => set({ observeTime: v })} />
                <Slider label="Rounds" min={1} max={10} value={s.rounds} disabled={!host} onChange={(v) => set({ rounds: v })} />
                <Select label="Difficulty" value={s.difficulty} disabled={!host} options={(Object.keys(DIFFICULTY) as Difficulty[]).map((d) => [d, `${DIFFICULTY[d].name} — ${DIFFICULTY[d].desc}`])} onChange={(v) => set({ difficulty: v })} />
                <Select
                  label="Visibility"
                  value={room.visibility}
                  disabled={!host}
                  options={[
                    ["public", "Public"],
                    ["private", "Private (code)"],
                    ["friends", "Friends only"],
                  ]}
                  onChange={(v: Visibility) => net.send({ t: "settings", s: {}, visibility: v })}
                />
                <Toggle label="Map voting" value={s.mapVoting} disabled={!host} onChange={(v) => set({ mapVoting: v })} />
                <Toggle label="Forced taunting" value={s.forcedTaunt} disabled={!host} onChange={(v) => set({ forcedTaunt: v })} />
                {s.forcedTaunt && <Slider label="Taunt every" min={10} max={120} step={5} value={s.tauntInterval} format={(v) => `${v}s`} disabled={!host} onChange={(v) => set({ tauntInterval: v })} />}
                <Slider label="Clones each" min={0} max={2} value={s.clones} disabled={!host} onChange={(v) => set({ clones: v })} />
                <div className="py-1 text-sm font-medium">Allowed shapes</div>
                <div className="flex flex-wrap gap-1">
                  {SHAPES.map((x) => (
                    <button key={x.id} disabled={!host} className={`btn btn-sm ${s.shapes.includes(x.id) ? "btn-on" : ""}`} onClick={() => set({ shapes: toggleIn(s.shapes, x.id) })}>
                      {x.name}
                    </button>
                  ))}
                </div>
                <div className="py-1 text-sm font-medium">Allowed sizes</div>
                <div className="flex gap-1">
                  {SIZES.map((x) => (
                    <button key={x.id} disabled={!host} className={`btn btn-sm ${s.sizes.includes(x.id) ? "btn-on" : ""}`} onClick={() => set({ sizes: toggleIn(s.sizes, x.id) })}>
                      {x.name}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="m-0 text-xs opacity-70">
                Hunt {clock(s.huntTime)} · Prep {clock(s.mode === "chicken" ? s.paintTime : s.prepTime)} · {s.rounds} round{s.rounds > 1 ? "s" : ""} · {DIFFICULTY[s.difficulty].name} · Clones {s.clones} · Forced taunt {s.forcedTaunt ? `${s.tauntInterval}s` : "off"}
              </p>
            )}
          </section>
        </div>
      </div>
      {invite && <InviteModal onClose={() => setInvite(false)} />}
      {menu && <PlayerMenu {...menu} onClose={() => setMenu(null)} />}
    </div>
  );
}
