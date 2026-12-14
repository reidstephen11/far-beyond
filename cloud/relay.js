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
  async fetch() {
    const drivers = this.ctx.getWebSockets();
    const [client, server] = Object.values(new WebSocketPair());
    // Hibernation API: the room sleeps (and costs nothing) between messages.
    this.ctx.acceptWebSocket(server);
    if (drivers.length >= MAX_DRIVERS) {
      server.send(JSON.stringify({ k: 'full' }));
      server.close(1008, 'Room full');
      return new Response(null, { status: 101, webSocket: client });
    }
    const peers = drivers.map((ws) => ws.deserializeAttachment()).filter(Boolean);
    const taken = new Set(peers.map((d) => d.seat));
    let seat = 0;
    while (taken.has(seat)) seat++;
    const id = 'd' + crypto.randomUUID().slice(0, 8);
    server.serializeAttachment({ id, seat });
    server.send(JSON.stringify({ k: 'welcome', id, seat, peers }));
    this.others(server, JSON.stringify({ k: 'join', id, seat }));
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, data) {
    if (typeof data !== 'string' || data.length > MAX_MESSAGE) return;
    const me = ws.deserializeAttachment();
    let message;
    try {
      message = JSON.parse(data);
    } catch {
      return;
    }
    if (!me || !message || typeof message !== 'object') return;
    message.from = me.id;
    this.others(ws, JSON.stringify(message));
  }

  webSocketClose(ws) {
    this.leave(ws);
  }

  webSocketError(ws) {
    this.leave(ws);
  }

  leave(ws) {
    const me = ws.deserializeAttachment();
    if (!me || me.gone) return;
    ws.serializeAttachment({ ...me, gone: true });
    this.others(ws, JSON.stringify({ k: 'leave', id: me.id }));
  }

  others(ws, text) {
    for (const other of this.ctx.getWebSockets()) {
      if (other === ws || other.deserializeAttachment()?.gone) continue;
      try {
        other.send(text);
      } catch {
        // A socket closing as we send: its close handler tells the room.
      }
    }
  }
}
