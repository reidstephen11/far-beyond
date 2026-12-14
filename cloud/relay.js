// Online relay on Cloudflare: the same job as net/relay.mjs, for drivers on different networks.
// Each room is one Durable Object, so everyone who opens the same ?room= meets in one place.
// It passes each driver's messages to the others and keeps no game state.
//
// Deploy: cd cloud && npm ci && npx wrangler deploy
import { DurableObject } from 'cloudflare:workers';

const PATH = '/far-beyond/net';
const MAX_DRIVERS = 6;
const MAX_MESSAGE = 4096;
// Only these pages can open a connection (the published game and local testing).
const ORIGINS = [/^https:\/\/reidstephen11\.github\.io$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== PATH) return new Response('Far Beyond Driven relay\n');
    if (request.headers.get('Upgrade') !== 'websocket')
      return new Response('WebSocket only\n', { status: 426 });
    const origin = request.headers.get('Origin') ?? '';
    if (!ORIGINS.some((o) => o.test(origin))) return new Response('Not from the game\n', { status: 403 });
    const room = (url.searchParams.get('room') || 'lobby').slice(0, 40);
    return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(request);
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    // Keep-alive pings are answered without waking the room.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  /** The drivers still connected (but `except`), with who they are. */
  drivers(except) {
    return this.ctx.getWebSockets().flatMap((ws) => {
      if (ws === except || ws.readyState !== 1) return [];
      const d = ws.deserializeAttachment();
      return d && !d.gone ? [{ ws, ...d }] : [];
    });
  }

  async fetch(request) {
    const url = new URL(request.url);
    const want = url.searchParams.get('me') ?? '';
    const id = /^[a-z0-9]{6,24}$/.test(want) ? want : crypto.randomUUID().replace(/-/g, '').slice(0, 10);
    const [client, server] = Object.values(new WebSocketPair());
    // Hibernation API: the room sleeps (and costs nothing) between messages.
    this.ctx.acceptWebSocket(server);
    // The same driver back on a new line (a phone that dropped it): retire the old line
    // without telling the room they left, so the others keep the same truck.
    for (const d of this.drivers(server)) if (d.id === id) this.retire(d.ws);
    const others = this.drivers(server);
    if (others.length >= MAX_DRIVERS) {
      server.send(JSON.stringify({ k: 'full' }));
      server.close(1008, 'Room full');
      return new Response(null, { status: 101, webSocket: client });
    }
    const taken = new Set(others.map((d) => d.seat));
    const prefer = Number(url.searchParams.get('seat') ?? NaN);
    let seat = Number.isInteger(prefer) && prefer >= 0 && !taken.has(prefer) ? prefer : 0;
    while (taken.has(seat)) seat++;
    server.serializeAttachment({ id, seat });
    server.send(
      JSON.stringify({ k: 'welcome', id, seat, peers: others.map((d) => ({ id: d.id, seat: d.seat })) }),
    );
    this.broadcast(server, JSON.stringify({ k: 'join', id, seat }));
    return new Response(null, { status: 101, webSocket: client });
  }

  retire(ws) {
    try {
      ws.serializeAttachment({ ...ws.deserializeAttachment(), gone: true });
      ws.close(4000, 'Replaced');
    } catch {
      // Already closing.
    }
  }

  webSocketMessage(ws, data) {
    if (typeof data !== 'string' || data.length > MAX_MESSAGE) return;
    try {
      const me = ws.deserializeAttachment();
      const message = JSON.parse(data);
      if (!me || me.gone || !message || typeof message !== 'object') return;
      message.from = me.id;
      this.broadcast(ws, JSON.stringify(message));
    } catch {
      // Not JSON: ignore it.
    }
  }

  webSocketClose(ws, code, reason) {
    this.leave(ws);
    // Finish the closing handshake, or the driver's game waits on it before reconnecting.
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, reason);
    } catch {
      // Already closed.
    }
  }

  webSocketError(ws) {
    this.leave(ws);
  }

  leave(ws) {
    try {
      const me = ws.deserializeAttachment();
      if (!me || me.gone) return;
      ws.serializeAttachment({ ...me, gone: true });
      // Already back on another line: nothing to tell.
      if (this.drivers(ws).some((d) => d.id === me.id)) return;
      this.broadcast(ws, JSON.stringify({ k: 'leave', id: me.id }));
    } catch {
      // The line is gone either way.
    }
  }

  broadcast(ws, text) {
    for (const d of this.drivers(ws)) {
      try {
        d.ws.send(text);
      } catch {
        // A line closing as we send: its close handler tells the room.
      }
    }
  }
}
