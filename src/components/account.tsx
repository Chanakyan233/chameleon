"use client";

import { useCallback, useEffect, useState } from "react";
import { api, session } from "@/client/api";
import type { Me } from "@/server/me";
import { ACHIEVEMENTS, COSMETICS, MODES, SEASON_REWARDS, SEASON_TIER, levelFromXp, xpForLevel } from "@/shared/constants";
import { useApp } from "./context";
import { PlayerMenu } from "./Lobby";
import { Screen, Tabs, clock } from "./ui";

interface Person {
  id: number;
  name: string;
  level: number;
  presence: string;
}
interface Social {
  friends: Person[];
  incoming: Person[];
  outgoing: Person[];
  blocked: Person[];
  muted: Person[];
}

export function Friends() {
  const { go, toast, net, room, refreshMuted } = useApp();
  const [data, setData] = useState<Social | null>(null);
  const [name, setName] = useState("");
  const [person, setPerson] = useState<Person | null>(null);
  const load = useCallback(() => {
    api<Social>("/api/social")
      .then(setData)
      .catch((e) => toast(e.message, "bad"));
  }, [toast]);
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);
  const act = async (action: string, body: { id?: number; username?: string }) => {
    try {
      const r = await api<{ message: string }>("/api/social", { action, ...body });
      toast(r.message, "good");
      load();
      refreshMuted();
    } catch (e) {
      toast((e as Error).message, "bad");
    }
  };
  const row = (p: Person, actions: React.ReactNode) => (
    <div key={p.id} className="card flex items-center gap-2 px-3 py-2">
      <span>{p.presence === "offline" ? "⚫" : "🟢"}</span>
      <button className="min-w-0 flex-1 cursor-pointer truncate text-left" onClick={() => setPerson(p)}>
        <b>{p.name}</b> <span className="text-xs opacity-60">Lv {p.level} · {p.presence}</span>
      </button>
      {actions}
    </div>
  );
  return (
    <Screen title="Friends" onBack={() => go("home")}>
      <form
        className="mb-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void act("request", { username: name });
          setName("");
        }}
      >
        <input className="input flex-1" placeholder="Add a friend by username" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn btn-teal" disabled={!name.trim()}>
          Send request
        </button>
      </form>
      {!!data?.incoming.length && (
        <section className="mb-4 flex flex-col gap-2">
          <h3 className="title m-0">Friend requests</h3>
          {data.incoming.map((p) =>
            row(
              p,
              <>
                <button className="btn btn-sm btn-teal" onClick={() => act("accept", { id: p.id })}>
                  Accept
                </button>
                <button className="btn btn-sm" onClick={() => act("decline", { id: p.id })}>
                  Decline
                </button>
              </>,
            ),
          )}
        </section>
      )}
      <section className="flex flex-col gap-2">
        <h3 className="title m-0">Your friends ({data?.friends.length ?? 0})</h3>
        {data && !data.friends.length && <p className="text-sm opacity-70">No friends yet. Share your username or add players you meet in a lobby.</p>}
        {data?.friends.map((p) =>
          row(
            p,
            <>
              <button
                className="btn btn-sm btn-sky"
                disabled={p.presence === "offline"}
                onClick={() => {
                  if (!room) return toast("Create a room first, then invite from the lobby.", "info");
                  net.send({ t: "invite", id: p.id });
                }}
              >
                Invite
              </button>
              <button className="btn btn-sm" onClick={() => act("remove", { id: p.id })}>
                Remove
              </button>
            </>,
          ),
        )}
      </section>
      {!!data?.outgoing.length && (
        <section className="mt-4 flex flex-col gap-2">
          <h3 className="title m-0">Sent requests</h3>
          {data.outgoing.map((p) =>
            row(
              p,
              <button className="btn btn-sm" onClick={() => act("remove", { id: p.id })}>
                Cancel
              </button>,
            ),
          )}
        </section>
      )}
      {(["blocked", "muted"] as const).map(
        (kind) =>
          !!data?.[kind].length && (
            <section key={kind} className="mt-4 flex flex-col gap-2">
              <h3 className="title m-0 capitalize">{kind}</h3>
              {data[kind].map((p) =>
                row(
                  p,
                  <button className="btn btn-sm" onClick={() => act(kind === "blocked" ? "unblock" : "unmute", { id: p.id })}>
                    Undo
                  </button>,
                ),
              )}
            </section>
          ),
      )}
      {person && <PlayerMenu id={person.id} name={person.name} onClose={() => setPerson(null)} />}
    </Screen>
  );
}

interface HistoryRow {
  id: number;
  mode: string;
  mapName: string;
  duration: number;
  players: number;
  score: number;
  catches: number;
  survived: boolean;
  won: boolean;
  xp: number;
  coins: number;
  createdAt: string;
}

export function Profile() {
  const { me, setMe, go, toast } = useApp();
  const [tab, setTab] = useState<"stats" | "history" | "account">(me.isGuest ? "account" : "stats");
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [username, setU] = useState("");
  const [password, setP] = useState("");
  const [current, setCurrent] = useState("");
  useEffect(() => {
    api<{ me: Me; history: HistoryRow[] }>("/api/profile")
      .then((r) => {
        setMe(r.me);
        setHistory(r.history);
      })
      .catch((e) => toast(e.message, "bad"));
  }, [setMe, toast]);
  const level = levelFromXp(me.xp);
  const s = me.stats;
  const auth = async (action: "register" | "login") => {
    try {
      const r = await api<{ token: string; me: Me }>("/api/auth", { action, username, password });
      session.set(r.token);
      setMe(r.me);
      toast(action === "register" ? "Account created — progress saved!" : `Welcome back, ${r.me.username}!`, "good");
      if (action === "login") location.reload();
    } catch (e) {
      toast((e as Error).message, "bad");
    }
  };
  return (
    <Screen title="Player Profile" onBack={() => go("home")}>
      <div className="mb-3 flex items-center gap-4">
        <div className="flex h-16 w-16 items-center justify-center rounded-full border-[3px] border-[var(--ink)] bg-[var(--sun)] text-2xl font-bold">{level}</div>
        <div className="flex-1">
          <div className="text-2xl font-bold">
            {me.username} {me.isGuest && <span className="text-sm font-normal opacity-60">(guest)</span>}
          </div>
          <div className="h-3 overflow-hidden rounded-full border-2 border-[var(--ink)] bg-white">
            <div className="h-full bg-[var(--teal)]" style={{ width: `${((me.xp - xpForLevel(level)) / (xpForLevel(level + 1) - xpForLevel(level))) * 100}%` }} />
          </div>
          <div className="text-xs opacity-70">
            {me.xp} XP · next level at {xpForLevel(level + 1)} · 🪙 {me.coins}
          </div>
        </div>
      </div>
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          ["stats", "Statistics"],
          ["history", "Match history"],
          ["account", "Account"],
        ]}
      />
      {tab === "stats" && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {(
            [
              ["Matches", s.matches],
              ["Wins", s.wins],
              ["Win streak", s.streak],
              ["Best streak", s.bestStreak],
              ["Catches", s.catches],
              ["Survivals", s.survivals],
              ["Times caught", s.timesCaught],
              ["Hunters fooled", s.fooled],
              ["Identifications", s.identifies],
              ["Clones placed", s.clones],
              ["Whistles", s.whistles],
              ["Brush strokes", s.strokes],
              ...MODES.map((m) => [m.name, s.modes[m.id] ?? 0] as [string, number]),
            ] as [string, number][]
          ).map(([label, v]) => (
            <div key={label} className="card p-2 text-center">
              <div className="text-2xl font-bold">{v}</div>
              <div className="text-xs opacity-60">{label}</div>
            </div>
          ))}
        </div>
      )}
      {tab === "history" && (
        <div className="flex flex-col gap-2">
          {!history.length && <p className="text-sm opacity-70">No matches yet.</p>}
          {history.map((h) => (
            <div key={h.id} className="card flex items-center gap-3 px-3 py-2 text-sm">
              <span className="text-xl">{h.won ? "🏆" : "🎨"}</span>
              <div className="flex-1">
                <b>{MODES.find((m) => m.id === h.mode)?.name}</b> on {h.mapName}
                <div className="text-xs opacity-60">
                  {new Date(h.createdAt).toLocaleString()} · {h.players} players · {clock(h.duration)} · {h.catches} catches{h.survived ? " · survived" : ""}
                </div>
              </div>
              <div className="text-right">
                <b>{h.score}</b>
                <div className="text-xs opacity-60">
                  +{h.xp} XP · +{h.coins}🪙
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {tab === "account" && (
        <div className="max-w-sm">
          <p className="text-sm">
            {me.isGuest
              ? "Guest progress is saved on this device. Register to keep it safe and sign in from anywhere (your guest progress carries over), or log into an existing account."
              : "Your profile, cosmetics, maps, friends and progress are saved in the cloud. You can sign in on any device."}
          </p>
          {!me.isGuest && (
            <form
              className="flex flex-col gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await api("/api/auth", { action: "password", current, password });
                  setCurrent("");
                  setP("");
                  toast("Password changed. Other devices were signed out.", "good");
                } catch (err) {
                  toast((err as Error).message, "bad");
                }
              }}
            >
              <b>Change password</b>
              <input className="input" type="password" autoComplete="current-password" placeholder="Current password" value={current} onChange={(e) => setCurrent(e.target.value)} />
              <input className="input" type="password" autoComplete="new-password" placeholder="New password (6+)" value={password} onChange={(e) => setP(e.target.value)} />
              <button className="btn btn-teal" disabled={!current || password.length < 6}>
                Update password
              </button>
            </form>
          )}
          {me.isGuest && (
            <div className="flex flex-col gap-2">
              <input className="input" placeholder="Username (3–16)" value={username} onChange={(e) => setU(e.target.value)} />
              <input className="input" type="password" placeholder="Password (6+)" value={password} onChange={(e) => setP(e.target.value)} />
              <div className="flex gap-2">
                <button className="btn btn-teal" onClick={() => auth("register")}>
                  Register
                </button>
                <button className="btn" onClick={() => auth("login")}>
                  Log in instead
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </Screen>
  );
}

interface Leader {
  id: number;
  name: string;
  level: number;
  xp: number;
  wins: number;
  catches: number;
  survivals: number;
}

export function Leaderboards() {
  const { me, go } = useApp();
  const [scope, setScope] = useState<"global" | "friends">("global");
  const [by, setBy] = useState<"xp" | "wins" | "catches" | "survivals">("xp");
  const [rows, setRows] = useState<Leader[] | null>(null);
  useEffect(() => {
    api<{ rows: Leader[] }>(`/api/leaderboard?scope=${scope}&by=${by}`)
      .then((r) => setRows(r.rows))
      .catch(() => setRows([]));
  }, [scope, by]);
  return (
    <Screen title="Leaderboards" onBack={() => go("home")}>
      <Tabs
        value={scope}
        onChange={setScope}
        options={[
          ["global", "🌍 Global"],
          ["friends", "🤝 Friends"],
        ]}
      />
      <Tabs
        value={by}
        onChange={setBy}
        options={[
          ["xp", "Experience"],
          ["wins", "Wins"],
          ["catches", "Catches"],
          ["survivals", "Survivals"],
        ]}
      />
      {!rows && <p>Loading…</p>}
      <ol className="m-0 flex list-none flex-col gap-1 p-0">
        {rows?.map((r, i) => (
          <li key={r.id} className={`card flex items-center gap-3 px-3 py-1.5 ${r.id === me.id ? "!bg-[#ffefc2]" : ""}`}>
            <span className="w-8 text-center text-lg font-bold">{["🥇", "🥈", "🥉"][i] ?? i + 1}</span>
            <span className="flex-1 truncate font-semibold">
              {r.name} <span className="text-xs font-normal opacity-60">Lv {r.level}</span>
            </span>
            <span className="font-bold tabular-nums">{r[by]}</span>
          </li>
        ))}
      </ol>
    </Screen>
  );
}

export function Achievements() {
  const { me, go } = useApp();
  const have = me.achievements;
  return (
    <Screen title={`Achievements ${Object.keys(have).length}/${ACHIEVEMENTS.length}`} onBack={() => go("home")}>
      <div className="grid gap-2 sm:grid-cols-2">
        {ACHIEVEMENTS.map((a) => {
          const value = a.stat === "level" ? me.level : a.stat === "allModes" ? Object.keys(me.stats.modes).length : me.stats[a.stat];
          return (
            <div key={a.id} className={`card flex items-center gap-3 p-3 ${have[a.id] ? "!bg-[#e3f8e8]" : ""}`}>
              <span className={`text-3xl ${have[a.id] ? "" : "opacity-40 grayscale"}`}>{a.icon}</span>
              <div className="min-w-0 flex-1">
                <b>{a.name}</b>
                <div className="text-xs opacity-70">{a.desc}</div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-black/10">
                  <div className="h-full bg-[var(--teal)]" style={{ width: `${have[a.id] ? 100 : Math.min(100, (value / a.goal) * 100)}%` }} />
                </div>
              </div>
              <span className="text-xs font-bold">🪙{a.coins}</span>
            </div>
          );
        })}
      </div>
    </Screen>
  );
}

export function Daily() {
  const { me, setMe, go, toast } = useApp();
  useEffect(() => {
    api<{ me: Me }>("/api/profile")
      .then((r) => setMe(r.me))
      .catch(() => null);
  }, [setMe]);
  const claim = async (body: object) => {
    try {
      const r = await api<{ me: Me }>("/api/profile", body);
      setMe(r.me);
      toast("Reward claimed! 🎉", "good");
    } catch (e) {
      toast((e as Error).message, "bad");
    }
  };
  const list = (period: "daily" | "weekly") => (
    <section className="mb-4">
      <h3 className="title m-0 mb-2">{period === "daily" ? "Daily missions" : "Weekly missions"}</h3>
      <div className="flex flex-col gap-2">
        {me[period].map((m) => (
          <div key={m.id} className="card flex items-center gap-3 p-3">
            <div className="flex-1">
              <b>{m.text}</b>
              <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-black/10">
                <div className="h-full bg-[var(--coral)]" style={{ width: `${(m.progress / m.goal) * 100}%` }} />
              </div>
              <div className="text-xs opacity-60">
                {m.progress}/{m.goal} · 🪙{m.coins} · {m.xp} XP
              </div>
            </div>
            <button className="btn btn-sm btn-teal" disabled={m.claimed || m.progress < m.goal} onClick={() => claim({ action: "claim", period, id: m.id })}>
              {m.claimed ? "Claimed ✓" : "Claim"}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
  return (
    <Screen title="Daily Challenges" onBack={() => go("home")}>
      <p className="mt-0 text-sm">
        🔥 Current winning streak: <b>{me.stats.streak}</b> (streaks add bonus coins)
      </p>
      {list("daily")}
      {list("weekly")}
      <h3 className="title m-0 mb-1">Season {me.season.id}</h3>
      <p className="mt-0 text-sm">
        {me.season.points} season points — earn XP to climb tiers ({SEASON_TIER} points each).
      </p>
      <div className="flex gap-2 overflow-x-auto pb-2">
        {SEASON_REWARDS.map((r) => {
          const item = COSMETICS.find((c) => c.id === r.item && c.season);
          const unlocked = me.season.points >= r.tier * SEASON_TIER;
          const claimed = me.season.claimed.includes(r.tier);
          return (
            <div key={r.tier} className={`card flex w-24 shrink-0 flex-col items-center p-2 ${unlocked ? "" : "opacity-55"}`}>
              <div className="text-xs font-bold">Tier {r.tier}</div>
              <div className="text-2xl">{item ? item.icon : "🪙"}</div>
              <div className="h-8 text-center text-xs leading-tight">{item ? item.name : `${r.coins} coins`}</div>
              <button className="btn btn-sm btn-sun" disabled={!unlocked || claimed} onClick={() => claim({ action: "claimSeason", tier: r.tier })}>
                {claimed ? "✓" : "Claim"}
              </button>
            </div>
          );
        })}
      </div>
    </Screen>
  );
}
