import http, { type IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import type { S2C } from "@/shared/types";
import { userFromToken } from "./auth";
import { getHub } from "./hub";
import type { Conn } from "./room";

function connection(ws: WebSocket) {
  let conn: Conn | null = null;
  let userId = 0;
  let authing = false;
  const authTimer = setTimeout(() => !conn && ws.close(), 8000);
  let alive = true;
  const beat = setInterval(() => {
    if (!alive) return ws.terminate();
    alive = false;
    ws.ping();
  }, 10000);
  ws.on("pong", () => (alive = true));
  ws.on("error", () => ws.terminate());
  ws.on("message", async (raw) => {
    alive = true;
    let msg;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (conn) return void getHub().receive(userId, msg);
    if (authing || msg?.t !== "auth") return;
    authing = true;
    const user = await userFromToken(msg.token).catch(() => null);
    if (!user) return ws.close(4001, "auth");
    userId = user.id;
    conn = {
      send(m: S2C) {
        if (ws.readyState !== ws.OPEN) return;
        if (m.t === "snap" && ws.bufferedAmount > 512_000) return;
        ws.send(JSON.stringify(m));
      },
      close() {
        ws.close(4000, "replaced");
      },
    };
    getHub().attach(user.id, user.username, conn);
  });
  ws.on("close", () => {
    clearInterval(beat);
    clearTimeout(authTimer);
    if (conn) getHub().detach(userId, conn);
  });
}

/** Serves WebSockets from the same port as Next.js by intercepting upgrade requests for /api/ws. */
export function installWs() {
  const g = globalThis as typeof globalThis & { __chameleonWs?: boolean };
  if (g.__chameleonWs) return;
  g.__chameleonWs = true;
  const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
  const proto = http.Server.prototype as unknown as { emit: (this: unknown, event: string, ...args: unknown[]) => boolean };
  const original = proto.emit;
  proto.emit = function (this: unknown, event: string, ...args: unknown[]) {
    if (event === "upgrade") {
      const req = args[0] as IncomingMessage;
      if (req.url?.startsWith("/api/ws")) {
        wss.handleUpgrade(req, args[1] as Duplex, args[2] as Buffer, connection);
        return true;
      }
    }
    return original.call(this, event, ...args);
  };
}
