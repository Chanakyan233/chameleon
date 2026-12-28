"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, session } from "@/client/api";
import { sound } from "@/client/audio";
import { MenuScene } from "@/client/engine/preview";
import { Net, type NetStatus } from "@/client/net";
import { getSettings, onSettings, setSettings } from "@/client/settings";
import type { Me } from "@/server/me";
import type { MatchSettings, RoomView, Visibility } from "@/shared/types";
import { AppContext, GameFeed, prefs, type AppState, type ChatLine, type ScreenId } from "./context";
import { Friends, Achievements, Daily, Leaderboards, Profile } from "./account";
import Customise from "./Customise";
import { CommunityMaps, MapEditor } from "./Editor";
import GameView from "./GameView";
import Lobby from "./Lobby";
import { Credits, GameModes, MainMenu, MapSelect, PlayOnline, Tutorial } from "./Menu";
import SettingsScreen from "./SettingsScreen";

function AuthScreen({ onDone }: { onDone: (me: Me) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setU] = useState("");
  const [password, setP] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (action: string) => {
    sound.unlock();
    setBusy(true);
    setError("");
    try {
      const r = await api<{ token: string; me: Me }>("/api/auth", { action, username, password });
      session.set(r.token);
      onDone(r.me);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="absolute inset-0 flex items-end justify-center p-4 sm:items-center">
      <div className="panel pop w-full max-w-sm p-5">
        <h1 className="title wobble m-0 text-center text-3xl leading-tight">
          🦎 Chameleon
          <br />
          Hide &amp; Seek
        </h1>
        <p className="mb-4 mt-2 text-center text-sm opacity-75">Paint yourself. Blend in. Don&apos;t giggle.</p>
        <button className="btn btn-coral w-full !py-3 text-lg" disabled={busy} onClick={() => submit("guest")}>
          ▶ Play as guest
        </button>
        <div className="my-3 text-center text-xs uppercase tracking-widest opacity-50">or use an account</div>
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submit(mode);
          }}
        >
          <input className="input" placeholder="Username" autoComplete="username" value={username} onChange={(e) => setU(e.target.value)} />
          <input className="input" type="password" placeholder="Password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(e) => setP(e.target.value)} />
          <button className="btn btn-teal" disabled={busy || !username || !password}>
            {mode === "login" ? "Log in" : "Create account"}
          </button>
        </form>
        <button className="mt-3 w-full cursor-pointer text-sm underline" onClick={() => setMode(mode === "login" ? "register" : "login")}>
          {mode === "login" ? "New here? Register" : "Already have an account? Log in"}
        </button>
        {error && <p className="mb-0 mt-2 text-center text-sm font-semibold text-[var(--hunter)]">{error}</p>}
      </div>
    </div>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [screen, setScreen] = useState<ScreenId>("home");
  const [room, setRoom] = useState<RoomView | null>(null);
  const [chat, setChat] = useState<ChatLine[]>([]);
  const [muted, setMuted] = useState<Set<number>>(new Set());
  const [toasts, setToasts] = useState<{ id: number; text: string; tone: string }[]>([]);
  const [invite, setInvite] = useState<{ name: string; code: string } | null>(null);
  const [status, setStatus] = useState<NetStatus>("connecting");
  const [gameFeed] = useState(() => new GameFeed());
  const canvas = useRef<HTMLCanvasElement>(null);

  const toast = useCallback((text: string, tone: "good" | "bad" | "info" = "info") => {
    const id = Math.random();
    setToasts((t) => [...t.slice(-3), { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3800);
  }, []);

  useEffect(() => {
    const boot = async () => {
      if (session.get()) {
        try {
          const r = await api<{ me: Me }>("/api/auth");
          setMe(r.me);
        } catch (e) {
          if ((e as { status?: number }).status === 401) session.clear();
        }
      }
      setReady(true);
    };
    void boot();
    const unlock = () => sound.unlock();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  useEffect(() => {
    const apply = () => {
      const s = getSettings();
      document.documentElement.style.fontSize = `${16 * s.uiScale}px`;
      document.documentElement.classList.toggle("cb-safe", s.colorMode === "deuteranopia" || s.colorMode === "tritanopia");
    };
    apply();
    return onSettings(apply);
  }, []);

  const userId = me?.id;
  const refreshMuted = useCallback(() => {
    api<{ muted: { id: number }[]; blocked: { id: number }[] }>("/api/social")
      .then((r) => setMuted(new Set([...r.muted, ...r.blocked].map((x) => x.id))))
      .catch(() => null);
  }, []);

  // Cloud-saved settings follow the account to new devices.
  useEffect(() => {
    if (me?.data.settings && !localStorage.getItem("chameleon_settings")) setSettings(me.data.settings);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const net = useMemo(() => (userId ? new Net() : null), [userId]);
  useEffect(() => {
    const n = net;
    if (!n) return;
    n.onStatus(() => setStatus(n.status));
    n.on((msg) => {
      switch (msg.t) {
        case "welcome":
          if (!msg.inRoom) {
            setRoom(null);
            gameFeed.clear();
          }
          break;
        case "room":
          setRoom((prev) => ({ ...msg.room, customMap: msg.room.customMap ?? (prev?.activeMapId === msg.room.activeMapId ? prev.customMap : null) }));
          if (msg.room.phase === "lobby") gameFeed.clear();
          if (!msg.room.practice) prefs.set({ mode: msg.room.settings.mode });
          break;
        case "left":
          setRoom(null);
          setChat([]);
          gameFeed.clear();
          if (msg.reason) toast(msg.reason, "bad");
          api<{ me: Me }>("/api/auth")
            .then((r) => setMe(r.me))
            .catch(() => null);
          break;
        case "chat":
          setChat((c) => [...c.slice(-60), { from: msg.from, name: msg.name, text: msg.text, at: Date.now() }]);
          break;
        case "notice":
          toast(msg.text, msg.tone);
          break;
        case "error":
          toast(msg.msg, "bad");
          break;
        case "invite":
          setInvite({ name: msg.name, code: msg.code });
          sound.play("pop");
          break;
        case "results":
          gameFeed.push(msg);
          api<{ me: Me }>("/api/auth")
            .then((r) => setMe(r.me))
            .catch(() => null);
          break;
        default:
          gameFeed.push(msg);
      }
    });
    void n.connect();
    refreshMuted();
    return () => {
      n.close();
      setRoom(null);
    };
  }, [net, gameFeed, toast, refreshMuted]);

  const inGame = !!room && room.phase !== "lobby";
  const showMenu3d = !inGame;
  useEffect(() => {
    if (!showMenu3d || !canvas.current || !ready) return;
    const scene = new MenuScene(canvas.current);
    return () => scene.dispose();
  }, [showMenu3d, ready]);

  const state = useMemo<AppState | null>(() => {
    if (!me || !net) return null;
    return {
      me,
      setMe,
      net,
      feed: gameFeed,
      room,
      chat: chat.filter((c) => !muted.has(c.from)),
      muted,
      refreshMuted,
      go: setScreen,
      toast,
      createRoom: (visibility: Visibility, settings: Partial<MatchSettings> = {}, practice = false, name?: string) => {
        const p = prefs.get();
        net.send({ t: "create", visibility, settings: { ...p, ...settings }, practice, name });
        setScreen("home");
      },
      logout: () => {
        void api("/api/auth", { action: "logout" }).catch(() => null);
        session.clear();
        setMe(null);
        setScreen("home");
      },
    };
  }, [me, net, gameFeed, room, chat, muted, refreshMuted, toast]);

  const screens: Record<ScreenId, React.ReactNode> = {
    home: <MainMenu />,
    play: <PlayOnline />,
    modes: <GameModes />,
    maps: <MapSelect />,
    customise: <Customise />,
    friends: <Friends />,
    profile: <Profile />,
    leaders: <Leaderboards />,
    achievements: <Achievements />,
    daily: <Daily />,
    settings: <SettingsScreen onBack={() => setScreen("home")} />,
    tutorial: <Tutorial />,
    credits: <Credits />,
    editor: <MapEditor />,
    community: <CommunityMaps />,
  };

  return (
    <main className="fixed inset-0 overflow-hidden">
      {showMenu3d && <canvas ref={canvas} className="absolute inset-0 h-full w-full" />}
      {!ready ? (
        <div className="absolute inset-0 flex items-center justify-center text-xl font-semibold">Mixing paints…</div>
      ) : !me ? (
        <AuthScreen onDone={setMe} />
      ) : state ? (
        <AppContext.Provider value={state}>
          {inGame ? <GameView /> : room ? <Lobby /> : screens[screen]}
          {invite && (
            <div className="panel pop absolute right-3 top-3 z-50 max-w-xs p-3">
              <p className="m-0 mb-2 font-semibold">💌 {invite.name} invited you to room {invite.code}</p>
              <div className="flex gap-2">
                <button
                  className="btn btn-teal btn-sm"
                  onClick={() => {
                    net?.send({ t: "join", code: invite.code });
                    setInvite(null);
                  }}
                >
                  Join
                </button>
                <button className="btn btn-sm" onClick={() => setInvite(null)}>
                  Not now
                </button>
              </div>
            </div>
          )}
        </AppContext.Provider>
      ) : null}
      <div className="pointer-events-none absolute inset-x-0 top-20 z-50 flex flex-col items-center gap-2 px-3">
        {toasts.map((t) => (
          <div key={t.id} className={`hud pop max-w-md px-4 py-2 text-center text-sm font-semibold ${t.tone === "bad" ? "!bg-[#ffd9d2]" : t.tone === "good" ? "!bg-[#d8f5df]" : ""}`}>
            {t.text}
          </div>
        ))}
      </div>
      {me && status !== "online" && (
        <div className="hud absolute bottom-2 left-2 z-50 px-3 py-1 text-xs font-semibold">
          {status === "replaced" ? (
            <>
              Signed in from another tab.{" "}
              <button className="cursor-pointer underline" onClick={() => location.reload()}>
                Use this one
              </button>
            </>
          ) : status === "offline" ? (
            "Disconnected — please reload."
          ) : status === "reconnecting" ? (
            "Reconnecting…"
          ) : (
            "Connecting…"
          )}
        </div>
      )}
    </main>
  );
}
