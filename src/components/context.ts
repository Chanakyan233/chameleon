"use client";

import { createContext, useContext } from "react";
import type { Net } from "@/client/net";
import type { Me } from "@/server/me";
import type { MatchSettings, RoomView, S2C, Visibility } from "@/shared/types";

export type ScreenId = "home" | "play" | "modes" | "maps" | "customise" | "friends" | "profile" | "leaders" | "achievements" | "daily" | "settings" | "tutorial" | "credits" | "editor" | "community";

export interface ChatLine {
  from: number;
  name: string;
  text: string;
  at: number;
}

/** Buffers in-match messages so the game view can replay them when it mounts. */
export class GameFeed {
  private backlog: S2C[] = [];
  private listener: ((m: S2C) => void) | null = null;
  push(m: S2C) {
    if (m.t === "phase" && m.info.reset) this.backlog = [];
    if (m.t !== "snap" && m.t !== "sound" && m.t !== "shot" && m.t !== "emote" && m.t !== "correct") this.backlog.push(m);
    if (this.backlog.length > 3000) this.backlog.splice(0, 1000);
    this.listener?.(m);
  }
  attach(fn: (m: S2C) => void) {
    this.listener = fn;
    this.backlog.forEach(fn);
    return () => {
      if (this.listener === fn) this.listener = null;
    };
  }
  clear() {
    this.backlog = [];
  }
}

export interface AppState {
  me: Me;
  setMe: (me: Me) => void;
  net: Net;
  feed: GameFeed;
  room: RoomView | null;
  chat: ChatLine[];
  muted: Set<number>;
  refreshMuted: () => void;
  go: (s: ScreenId) => void;
  toast: (text: string, tone?: "good" | "bad" | "info") => void;
  createRoom: (visibility: Visibility, settings?: Partial<MatchSettings>, practice?: boolean, name?: string) => void;
  logout: () => void;
}

export const AppContext = createContext<AppState | null>(null);
export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("App context missing");
  return ctx;
}

export const prefs = {
  get(): Partial<MatchSettings> {
    try {
      return JSON.parse(localStorage.getItem("chameleon_prefs") ?? "{}");
    } catch {
      return {};
    }
  },
  set(p: Partial<MatchSettings>) {
    localStorage.setItem("chameleon_prefs", JSON.stringify({ ...this.get(), ...p }));
  },
};
