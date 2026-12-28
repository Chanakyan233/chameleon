import type { C2S, S2C } from "@/shared/types";
import { session } from "./api";

export type NetStatus = "connecting" | "online" | "reconnecting" | "replaced" | "offline";

/** WebSocket transport with automatic reconnection and an HTTP polling fallback. */
export class Net {
  status: NetStatus = "connecting";
  transport: "ws" | "poll" = "ws";
  ping = 0;
  private ws: WebSocket | null = null;
  private listeners = new Set<(m: S2C) => void>();
  private statusListeners = new Set<() => void>();
  private queue: C2S[] = [];
  private closed = false;
  private retries = 0;
  private wsWorked = false;
  private sid = Math.random().toString(36).slice(2) + Date.now().toString(36);
  private pinger: ReturnType<typeof setInterval> | null = null;

  async connect() {
    await fetch("/api/net").catch(() => null);
    if (this.closed) return;
    this.open();
    this.pinger = setInterval(() => this.send({ t: "ping", ts: Date.now() }), 4000);
  }

  on(fn: (m: S2C) => void) {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }
  onStatus(fn: () => void) {
    this.statusListeners.add(fn);
    return () => void this.statusListeners.delete(fn);
  }

  private setStatus(s: NetStatus) {
    this.status = s;
    this.statusListeners.forEach((f) => f());
  }

  private emit(msg: S2C) {
    if (msg.t === "pong") {
      this.ping = Date.now() - msg.ts;
      return;
    }
    if (msg.t === "welcome") {
      this.retries = 0;
      this.setStatus("online");
    }
    this.listeners.forEach((f) => f(msg));
  }

  private open() {
    if (this.closed) return;
    const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/ws`);
    this.ws = ws;
    let welcomed = false;
    const timeout = setTimeout(() => !welcomed && ws.close(), 4500);
    ws.onopen = () => ws.send(JSON.stringify({ t: "auth", token: session.get() }));
    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data) as S2C;
      if (msg.t === "welcome") {
        welcomed = true;
        this.wsWorked = true;
        clearTimeout(timeout);
        this.emit(msg);
        this.queue.splice(0).forEach((m) => this.send(m));
      } else this.emit(msg);
    };
    ws.onclose = (e) => {
      clearTimeout(timeout);
      if (this.closed || this.ws !== ws) return;
      this.ws = null;
      if (e.code === 4000) return this.setStatus("replaced");
      if (e.code === 4001) return this.setStatus("offline");
      if (!this.wsWorked) {
        this.transport = "poll";
        void this.poll();
        return;
      }
      this.setStatus("reconnecting");
      setTimeout(() => this.open(), Math.min(8000, 600 * 2 ** this.retries++));
    };
  }

  private async poll() {
    while (!this.closed) {
      const msgs = this.queue.splice(0, 100);
      try {
        const res = await fetch("/api/net/poll", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${session.get()}` },
          body: JSON.stringify({ sid: this.sid, msgs }),
        });
        if (res.status === 401) return this.setStatus("offline");
        if (!res.ok) throw new Error("poll");
        const data = (await res.json()) as { msgs: S2C[]; replaced?: boolean };
        if (data.replaced) return this.setStatus("replaced");
        if (this.closed) return;
        data.msgs.forEach((m) => this.emit(m));
        await new Promise((r) => setTimeout(r, 80));
      } catch {
        this.setStatus("reconnecting");
        await new Promise((r) => setTimeout(r, 1200));
      }
    }
  }

  send(msg: C2S) {
    if (this.transport === "ws" && this.ws?.readyState === WebSocket.OPEN && this.status === "online") {
      this.ws.send(JSON.stringify(msg));
      return;
    }
    if (msg.t === "move") {
      const i = this.queue.findIndex((q) => q.t === "move");
      if (i >= 0) this.queue.splice(i, 1);
    } else if (msg.t === "ping" && this.transport === "ws") return;
    this.queue.push(msg);
    if (this.queue.length > 200) this.queue.shift();
  }

  close() {
    this.closed = true;
    if (this.pinger) clearInterval(this.pinger);
    this.ws?.close();
  }
}
