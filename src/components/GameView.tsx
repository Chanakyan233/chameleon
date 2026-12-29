"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Game, type Hud, type UiAction } from "@/client/engine/game";
import { renderPortrait } from "@/client/engine/preview";
import { getSettings, isTouch, keyLabel, type Action } from "@/client/settings";
import { COSMETICS, DIFFICULTY, MODES, POSES, SHAPES, SIZES, TAUNTS } from "@/shared/constants";
import type { GalleryItem, MatchResults, RoomView } from "@/shared/types";
import { useApp } from "./context";
import { ChatBox, InviteModal, PlayerMenu } from "./Lobby";
import PaintPanel from "./PaintPanel";
import SettingsScreen from "./SettingsScreen";
import TouchControls from "./TouchControls";
import { clock, Modal } from "./ui";

type Menu = "pose" | "shape" | "size" | "whistle" | "emote" | null;

const PHASE_LABEL: Record<string, string> = { prep: "Hide!", observe: "Study the exhibits", hunt: "Hunt!", intermission: "Reveal", results: "Results", practice: "Practice" };

const TASKS = ["Walk around", "Jump", "Change pose", "Change shape or size", "Open paint mode", "Sample a colour from the world", "Paint your body", "Fill your whole body", "Place a decoy clone", "Whistle"];

function Ability({ icon, label, k, onClick, active, disabled }: { icon: string; label: string; k?: Action; onClick: () => void; active?: boolean; disabled?: boolean }) {
  return (
    <button className={`btn !min-w-[3.6rem] !flex-col !gap-0 !px-2 !py-1 ${active ? "btn-on" : ""}`} disabled={disabled} onClick={onClick}>
      <span className="text-lg leading-tight">{icon}</span>
      <span className="text-[10px] leading-tight">{label}</span>
      {k && !isTouch() && <span className="text-[9px] leading-none opacity-55">{keyLabel(getSettings().keys[k])}</span>}
    </button>
  );
}

function Scoreboard({ room, meId, onPick }: { room: RoomView; meId: number; onPick: (p: { id: number; name: string }) => void }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs uppercase opacity-60">
          <th>Player</th>
          <th>Role</th>
          <th className="text-right">Found</th>
          <th className="text-right">Score</th>
        </tr>
      </thead>
      <tbody>
        {[...room.players]
          .sort((a, b) => b.score - a.score)
          .map((p) => (
            <tr key={p.id} className={p.connected ? "" : "opacity-40"}>
              <td>
                <button className="cursor-pointer font-semibold" onClick={() => p.id !== meId && onPick({ id: p.id, name: p.name })}>
                  {room.settings.mode === "team" && (p.team ? "🔵 " : "🟠 ")}
                  {p.name}
                </button>
              </td>
              <td>{p.caught && p.role !== "hunter" ? "👻 caught" : p.role === "hunter" ? "🔍 hunter" : p.role === "hider" ? "🦎 hider" : "👀 watching"}</td>
              <td className="text-right">{p.found}</td>
              <td className="text-right font-bold">{p.score}</td>
            </tr>
          ))}
      </tbody>
    </table>
  );
}

function Results({ results, onClose }: { results: MatchResults; onClose: () => void }) {
  const { net, room, me } = useApp();
  const mine = results.rows.find((r) => r.id === me.id);
  const host = room?.hostId === me.id;
  return (
    <Modal wide title={mine?.won ? "🏆 Victory!" : "Match results"} onClose={onClose}>
      <p className="mt-0 text-center text-xl font-bold">{results.headline}</p>
      <p className="text-center text-sm opacity-70">
        {MODES.find((m) => m.id === results.mode)?.name} · lasted {clock(results.duration)}
        {results.mode === "team" && ` · 🟠 ${results.teamScores[0]} – ${results.teamScores[1]} 🔵`}
      </p>
      <div className="scroll">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase opacity-60">
              <th>Player</th>
              <th>Caught</th>
              <th>Survived</th>
              <th className="text-right">Score</th>
              <th className="text-right">XP</th>
              <th className="text-right">🪙</th>
            </tr>
          </thead>
          <tbody>
            {results.rows.map((r) => (
              <tr key={r.id} className={r.id === me.id ? "bg-[var(--sun)]/30 font-semibold" : ""}>
                <td>
                  {r.won ? "🏆 " : ""}
                  {r.name}
                </td>
                <td>{r.catches}</td>
                <td>{r.survived ? "✅" : "—"}</td>
                <td className="text-right font-bold">{r.score}</td>
                <td className="text-right">+{r.xp}</td>
                <td className="text-right">+{r.coins}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {mine && (mine.levelUp || mine.achievements.length > 0) && (
        <div className="mt-3 rounded-xl bg-[var(--sun)]/40 p-2 text-center text-sm font-semibold">
          {mine.levelUp && <div>⬆️ Level up! You&apos;re now level {mine.levelUp}</div>}
          {mine.achievements.map((a) => (
            <div key={a}>🎖️ Achievement unlocked: {a}</div>
          ))}
        </div>
      )}
      {mine && mine.xp === 0 && <p className="text-center text-xs opacity-60">Very short matches don&apos;t award rewards.</p>}
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {host ? (
          <>
            <button className="btn btn-coral" onClick={() => net.send({ t: "start" })}>
              🔁 Rematch
            </button>
            <button className="btn btn-teal" onClick={() => net.send({ t: "lobby" })}>
              Return to lobby
            </button>
          </>
        ) : (
          <span className="self-center text-sm">The host can start a rematch or return everyone to the lobby.</span>
        )}
        <button className="btn" onClick={() => net.send({ t: "leave" })}>
          Leave room
        </button>
      </div>
    </Modal>
  );
}

export default function GameView() {
  const { net, feed, room, me, toast } = useApp();
  const container = useRef<HTMLDivElement>(null);
  const minimap = useRef<HTMLCanvasElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [menu, setMenu] = useState<Menu>(null);
  const [pause, setPause] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [players, setPlayers] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [invite, setInvite] = useState(false);
  const [person, setPerson] = useState<{ id: number; name: string } | null>(null);
  const [results, setResults] = useState<MatchResults | null>(null);
  const [showResults, setShowResults] = useState(false);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [identify, setIdentify] = useState<string[]>([]);
  const [done, setDone] = useState<Set<number>>(new Set());
  const [tasksOpen, setTasksOpen] = useState(() => window.innerHeight > 520);
  const roomRef = useRef(room);

  const onUi = useCallback((a: UiAction, down: boolean) => {
    if (a === "players") setPlayers(down);
    if (a === "pause") setPause((v) => !v);
    if (a === "chat") setChatOpen(true);
    if (a === "emote") setMenu((m) => (m === "emote" ? null : "emote"));
  }, []);

  useEffect(() => {
    if (!container.current) return;
    const g = new Game(container.current, (m) => net.send(m), setHud, onUi);
    if (roomRef.current) g.setRoom(roomRef.current);
    const detach = feed.attach((msg) => {
      g.handle(msg);
      if (msg.t === "gallery") setGallery(msg.items);
      if (msg.t === "identify") setIdentify((q) => (q.includes(msg.e) ? q : [...q, msg.e]));
      if (msg.t === "results") {
        setResults(msg.results);
        setShowResults(true);
      }
      if (msg.t === "phase") {
        if (msg.info.phase !== "results") setShowResults(false);
        if (msg.info.phase !== "hunt") setIdentify([]);
      }
    });
    setGame(g);
    return () => {
      detach();
      g.dispose();
    };
  }, [net, feed, onUi]);

  useEffect(() => {
    roomRef.current = room;
    if (room) game?.setRoom(room);
  }, [room, game]);

  const overlay = pause || settingsOpen || chatOpen || showResults || invite || !!person || identify.length > 0;
  useEffect(() => { game?.setUiOpen(overlay); }, [overlay, game]);

  useEffect(() => {
    if (minimap.current) game?.drawMinimap(minimap.current);
  }, [hud, game]);

  // Practice checklist progress.
  const practice = !!room?.practice;
  const prev = useRef<Hud | null>(null);
  const tick = useCallback((i: number) => setDone((d) => (d.has(i) ? d : new Set(d).add(i))), []);
  useEffect(() => {
    const p = prev.current;
    prev.current = hud;
    if (!practice || !hud || !p) return;
    /* eslint-disable react-hooks/set-state-in-effect -- reacting to snapshots pushed by the 3D engine */
    if (hud.moving) tick(0);
    if (hud.airborne) tick(1);
    if (hud.pose !== p.pose) tick(2);
    if (hud.shape !== p.shape || hud.size !== p.size) tick(3);
    if (hud.mode === "paint") tick(4);
    if (hud.suggestion && hud.suggestion !== p.suggestion) tick(5);
    if (hud.canUndo && !p.canUndo) tick(6);
    if (hud.filled) tick(7);
    if (hud.clones > 0) tick(8);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [hud, practice, tick]);
  useEffect(() => {
    if (!practice) return;
    const k = (e: KeyboardEvent) => e.code === getSettings().keys.whistle && tick(9);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [practice, tick]);

  const identifying = identify.length > 0;
  const portraits = useMemo(() => new Map(identifying ? gallery.map((g) => [g.gid, renderPortrait(g.a, g.ops)]) : []), [gallery, identifying]);

  if (!room) return null;
  const info = hud?.info;
  const host = room.hostId === me.id;
  const hiders = room.players.filter((p) => p.role === "hider" && !p.caught).length;
  const caught = room.settings.mode === "double" || room.settings.mode === "chicken" ? hud?.found ?? 0 : room.players.filter((p) => p.caught).length;
  const statueMode = (room.settings.mode === "double" || room.settings.mode === "chicken") && info?.phase === "hunt";
  const hider = hud?.role === "hider";
  const playing = hud && (hud.mode === "play" || hud.mode === "freecam");
  const showMap = getSettings().minimap && DIFFICULTY[room.settings.difficulty].minimap && info?.phase !== "observe" && hud?.mode !== "blind" && hud?.mode !== "paint";
  const allowedShapes = SHAPES.filter((s) => room.practice || room.settings.shapes.includes(s.id));
  const allowedSizes = SIZES.filter((s) => room.practice || room.settings.sizes.includes(s.id));
  const emotes = COSMETICS.filter((c) => c.slot === "emote" && ((c.price === 0 && c.level === 1) || me.data.unlocked?.includes(`emote:${c.id}`)));
  const pick = (fn: () => void) => () => {
    fn();
    setMenu(null);
  };
  return (
    <div className="absolute inset-0 bg-black">
      <div ref={container} className="absolute inset-0" />

      {hud?.mode === "blind" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#2b2620] p-4 text-center text-white">
          <div className="wobble text-7xl">🙈</div>
          <h2 className="title text-3xl">No peeking!</h2>
          <p>The chameleons are painting and hiding…</p>
          <div className="text-6xl font-bold tabular-nums">{clock(hud.remaining)}</div>
        </div>
      )}

      {/* top status */}
      {hud && info && (
        <div className="pointer-events-none absolute inset-x-0 top-2 z-10 flex flex-col items-center gap-1 px-2">
          <div className="hud flex items-center gap-3 px-3 py-1">
            <span className="text-sm font-bold uppercase" style={{ color: hud.role === "hunter" ? "var(--hunter)" : "var(--hider)" }}>
              {info.phase === "observe" ? "🖼️ Gallery" : hud.role === "hunter" ? "🔍 Hunter" : hud.role === "hider" ? "🦎 Chameleon" : "👻 Spectator"}
            </span>
            {info.phase !== "practice" && <span className="text-2xl font-bold tabular-nums">{clock(hud.remaining)}</span>}
            <span className="text-sm font-semibold">
              {info.paused ? "⏸ Paused" : PHASE_LABEL[info.phase]}
              {info.rounds > 1 && ` · R${info.round}/${info.rounds}`}
            </span>
          </div>
          {!room.practice && (
            <div className="hud flex gap-3 px-3 py-0.5 text-xs font-semibold">
              {statueMode ? (
                <span>
                  ✅ You found {hud.found}/{Math.max(0, room.players.length - 1)}
                </span>
              ) : (
                <>
                  <span>🦎 Hiding: {hiders}</span>
                  <span>🔎 Caught: {caught}</span>
                </>
              )}
              {room.settings.mode === "team" && (
                <span>
                  🟠 {room.teamScores[0]} – {room.teamScores[1]} 🔵
                </span>
              )}
              <span>{room.mapName}</span>
            </div>
          )}
        </div>
      )}

      <div className="absolute right-2 top-2 z-10 flex gap-1">
        <button className="btn btn-sm" onClick={() => setPlayers((v) => !v)}>
          👥
        </button>
        <button className="btn btn-sm" onClick={() => setChatOpen((v) => !v)}>
          💬
        </button>
        <button className="btn btn-sm" aria-label="Pause" onClick={() => setPause(true)}>
          {isTouch() ? "⏸" : "☰"}
        </button>
      </div>

      {showMap && !practice && <canvas ref={minimap} width={140} height={140} className="hud pointer-events-none absolute left-2 top-24 z-10 h-28 w-28 sm:h-36 sm:w-36 max-sm:top-32 [@media(max-height:520px)]:!top-2 [@media(max-height:520px)]:!h-20 [@media(max-height:520px)]:!w-20" />}

      {practice && (
        <div className="hud scroll absolute left-2 top-24 z-10 max-w-[14rem] p-2 text-xs max-sm:top-32 [@media(max-height:520px)]:!top-2 [@media(max-height:520px)]:max-h-32">
          <button className="w-full cursor-pointer text-left font-bold" onClick={() => setTasksOpen((v) => !v)}>
            🎓 Practice {done.size}/{TASKS.length} {tasksOpen ? "▾" : "▸"}
          </button>
          {tasksOpen &&
            TASKS.map((t, i) => (
              <div key={t} className={done.has(i) ? "line-through opacity-50" : ""}>
                {done.has(i) ? "✅" : "⬜"} {t}
              </div>
            ))}
          {done.size === TASKS.length && <div className="mt-1 font-bold text-[var(--hider)]">You&apos;re ready to play online!</div>}
        </div>
      )}

      {hud?.mode === "play" && hud.role === "hunter" && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
          <div className="h-7 w-7 rounded-full border-[3px] border-white shadow-[0_0_0_2px_black]" style={{ borderColor: hud.cooldown > 0 ? "#888" : "#fff" }} />
          {hud.cooldown > 0 && (
            <div className="mx-auto mt-1 h-1.5 w-12 overflow-hidden rounded bg-black/50">
              <div className="h-full bg-[var(--coral)]" style={{ width: `${hud.cooldown * 100}%` }} />
            </div>
          )}
        </div>
      )}

      {hud && playing && !isTouch() && !hud.pointerLocked && !overlay && info?.phase !== "results" && (
        <div className="hud pointer-events-none absolute left-1/2 top-24 z-10 -translate-x-1/2 px-3 py-1 text-xs">Click the view to capture the mouse · drag also rotates</div>
      )}

      {/* subtitles */}
      <div className="pointer-events-none absolute inset-x-0 bottom-28 z-10 flex flex-col items-center gap-1">
        {hud?.subtitles.map((s) => (
          <div key={s.id} className="rounded-lg bg-black/65 px-3 py-0.5 text-sm text-white">
            {s.text}
          </div>
        ))}
      </div>

      {/* bottom controls */}
      {hud && game && (
        <div className="absolute inset-x-0 bottom-2 z-10 flex flex-col items-center gap-2 px-2">
          {menu && (
            <div className="hud pop flex max-w-lg flex-wrap justify-center gap-1 p-2">
              {menu === "pose" &&
                POSES.map((p) => (
                  <button key={p.id} className={`btn btn-sm ${hud.pose === p.id ? "btn-on" : ""}`} onClick={pick(() => game.setPose(p.id))}>
                    {p.icon} {p.name}
                  </button>
                ))}
              {menu === "shape" &&
                allowedShapes.map((s) => (
                  <button key={s.id} className={`btn btn-sm ${hud.shape === s.id ? "btn-on" : ""}`} onClick={pick(() => game.setBody({ shape: s.id }))}>
                    {s.icon} {s.name}
                  </button>
                ))}
              {menu === "size" &&
                allowedSizes.map((s) => (
                  <button key={s.id} className={`btn btn-sm ${hud.size === s.id ? "btn-on" : ""}`} onClick={pick(() => game.setBody({ size: s.id }))}>
                    {s.name}
                  </button>
                ))}
              {menu === "whistle" &&
                TAUNTS.map((t) => (
                  <button
                    key={t.id}
                    className="btn btn-sm"
                    onClick={pick(() => {
                      game.whistle(t.id);
                      tick(9);
                    })}
                  >
                    {t.icon} {t.name}
                  </button>
                ))}
              {menu === "emote" &&
                emotes.map((e) => (
                  <button key={e.id} className="btn btn-sm" onClick={pick(() => game.emote(e.id))}>
                    {e.icon} {e.name}
                  </button>
                ))}
            </div>
          )}
          {hud.mode === "gallery" && hud.exhibit && (
            <div className="hud flex items-center gap-3 px-3 py-2">
              <button className="btn" onClick={() => game.cycleSpectate(-1)}>
                ◀
              </button>
              <div className="min-w-40 text-center">
                <div className="text-xs opacity-60">
                  Exhibit {hud.exhibit.index} of {hud.exhibit.total}
                </div>
                <div className="font-bold">
                  {hud.exhibit.name}
                  {hud.exhibit.mine && " (you)"}
                </div>
              </div>
              <button className="btn" onClick={() => game.cycleSpectate(1)}>
                ▶
              </button>
            </div>
          )}
          {hud.mode === "spectate" && info?.phase !== "results" && (
            <div className="hud flex items-center gap-2 px-3 py-1 text-sm">
              <button className="btn btn-sm" onClick={() => game.cycleSpectate(-1)}>
                ◀
              </button>
              <span>👀 {hud.spectating ? `Watching ${hud.spectating}` : "Spectating"}</span>
              <button className="btn btn-sm" onClick={() => game.cycleSpectate(1)}>
                ▶
              </button>
              <button className="btn btn-sm btn-sky" onClick={() => game.toggleFreecam()}>
                🎥 Free cam
              </button>
            </div>
          )}
          {hud.mode === "freecam" && (
            <div className="hud flex items-center gap-2 px-3 py-1 text-sm">
              🎥 Free camera — {keyLabel(getSettings().keys.jump)}/{keyLabel(getSettings().keys.down)} up & down
              <button className="btn btn-sm btn-coral" onClick={() => game.toggleFreecam()}>
                Back
              </button>
            </div>
          )}
          {hud.mode === "play" && info?.phase !== "results" && (
            <div className="hud flex max-w-full gap-1 overflow-x-auto p-1.5">
              {hider ? (
                <>
                  <Ability icon="🎨" label="Paint" k="paint" onClick={() => game.togglePaint()} />
                  <Ability icon="💧" label="Sample" onClick={() => game.sample(0, 0)} />
                  <Ability icon={POSES.find((p) => p.id === hud.pose)?.icon ?? "🧍"} label="Pose" k="pose" onClick={() => setMenu(menu === "pose" ? null : "pose")} />
                  <Ability icon="🔷" label="Shape" k="shape" onClick={() => setMenu(menu === "shape" ? null : "shape")} />
                  <Ability icon="📏" label="Size" k="size" onClick={() => setMenu(menu === "size" ? null : "size")} />
                  <Ability icon={hud.locked ? "🔒" : "🔓"} label="Lock" k="interact" active={hud.locked} onClick={() => game.toggleLock()} />
                  <Ability icon="👯" label={`Clone ${hud.clones}/${room.practice ? 2 : room.settings.clones}`} k="clone" disabled={!room.practice && room.settings.clones === 0} onClick={() => game.clone()} />
                  {hud.clones > 0 && (
                    <>
                      <Ability icon="🪄" label="Pose clones" onClick={() => game.syncClonePose()} />
                      <Ability icon="💨" label="Remove" onClick={() => game.unclone()} />
                    </>
                  )}
                  <Ability icon="😗" label="Whistle" k="whistle" onClick={() => setMenu(menu === "whistle" ? null : "whistle")} />
                  <Ability icon="👋" label="Emote" k="emote" onClick={() => setMenu(menu === "emote" ? null : "emote")} />
                  <Ability icon="🎥" label="Free cam" k="freecam" onClick={() => game.toggleFreecam()} />
                </>
              ) : (
                <>
                  <Ability icon="🔍" label="Catch (click)" k="interact" onClick={() => game.tag(0, 0)} disabled={hud.cooldown > 0 || (info?.phase !== "hunt" && info?.phase !== "practice")} />
                  <Ability icon="⤒" label="Jump" k="jump" onClick={() => game.jump()} />
                  <Ability icon="👋" label="Emote" k="emote" onClick={() => setMenu(menu === "emote" ? null : "emote")} />
                </>
              )}
            </div>
          )}
          {results && !showResults && info?.phase === "results" && (
            <button className="btn btn-sun" onClick={() => setShowResults(true)}>
              📊 Show results
            </button>
          )}
        </div>
      )}

      {hud && game && hud.mode === "paint" && <PaintPanel game={game} hud={hud} />}
      {hud && game && isTouch() && <TouchControls game={game} hud={hud} />}

      {players && !pause && (
        <div className="hud absolute left-1/2 top-24 z-30 w-[min(30rem,94vw)] -translate-x-1/2 p-3">
          <Scoreboard room={room} meId={me.id} onPick={setPerson} />
        </div>
      )}

      {chatOpen && (
        <div className="hud absolute bottom-24 left-2 z-30 w-[min(22rem,94vw)] p-2">
          <ChatBox compact onSent={() => setChatOpen(false)} />
          <button className="btn btn-sm mt-1" onClick={() => setChatOpen(false)}>
            Close
          </button>
        </div>
      )}

      {identify.length > 0 && (
        <Modal wide title="🖼️ Who did you just find?">
          <p className="mt-0 text-sm">Pick the matching exhibit for +50 bonus points.</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {gallery
              .filter((g) => !g.mine)
              .map((g) => (
                <button
                  key={g.gid}
                  className="card cursor-pointer p-1 hover:!border-[var(--coral)]"
                  onClick={() => {
                    net.send({ t: "identify", e: identify[0], gid: g.gid });
                    setIdentify((q) => q.slice(1));
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={portraits.get(g.gid)} alt={g.name} className="w-full" />
                  <div className="truncate text-xs font-semibold">{g.name}</div>
                </button>
              ))}
          </div>
        </Modal>
      )}

      {showResults && results && <Results results={results} onClose={() => setShowResults(false)} />}

      {pause && !settingsOpen && (
        <Modal title={info?.paused ? "Match paused" : "Menu"} onClose={() => setPause(false)}>
          <div className="flex flex-col gap-2">
            <button className="btn btn-teal" onClick={() => setPause(false)}>
              ▶ Resume
            </button>
            <button className="btn" onClick={() => setSettingsOpen(true)}>
              ⚙️ Settings & controls
            </button>
            {!room.practice && (
              <button
                className="btn"
                onClick={() => {
                  setInvite(true);
                  setPause(false);
                }}
              >
                💌 Invite friends ({room.code})
              </button>
            )}
            <button
              className="btn"
              onClick={() => {
                void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch(() => toast("Fullscreen isn't available here", "info"));
              }}
            >
              ⛶ Fullscreen
            </button>
            {host && !room.practice && info?.phase !== "results" && (
              <div className="rounded-xl bg-black/5 p-2">
                <div className="mb-1 text-xs font-bold uppercase opacity-60">Host controls</div>
                <div className="flex gap-2">
                  <button className="btn btn-sm btn-sun" onClick={() => net.send({ t: "pause" })}>
                    {info?.paused ? "▶ Resume match" : "⏸ Pause match"}
                  </button>
                  <button
                    className="btn btn-sm btn-coral"
                    onClick={() => {
                      net.send({ t: "end" });
                      setPause(false);
                    }}
                  >
                    ⏹ End match
                  </button>
                </div>
              </div>
            )}
            <button className="btn btn-coral" onClick={() => net.send({ t: "leave" })}>
              🚪 {room.practice ? "Exit practice" : "Leave match"}
            </button>
          </div>
        </Modal>
      )}
      {settingsOpen && <SettingsScreen onBack={() => setSettingsOpen(false)} />}
      {invite && <InviteModal onClose={() => setInvite(false)} />}
      {person && <PlayerMenu {...person} onClose={() => setPerson(null)} />}
    </div>
  );
}
