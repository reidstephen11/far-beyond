// Online test relay: passes each driver's messages to the others in the same room.
// It keeps no game state. Each game simulates its own truck and sends where it is;
// the relay only numbers the drivers (seats) and says who joined and who left.
//
// In development it rides on the Vite server (vite.config.ts), so `npm run dev -- --host`
// serves the game and the relay at one address. Run `node net/relay.mjs` to host it alone.
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';

export const RELAY_PATH = '/far-beyond/net';
const MAX_DRIVERS = 6;
const MAX_MESSAGE = 4096;

/** Answer WebSocket upgrades on RELAY_PATH; leave every other upgrade (Vite's own) alone. */
export function attachRelay(server, log = () => {}) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE });
  const rooms = new Map();
  let next = 1;

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://relay');
    if (url.pathname !== RELAY_PATH) return;
    const name = (url.searchParams.get('room') || 'lobby').slice(0, 40);
    wss.handleUpgrade(req, socket, head, (ws) => join(ws, name, url));
  });

  function send(ws, message) {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message));
  }

  function join(ws, name, url) {
    const room = rooms.get(name) ?? new Map();
    rooms.set(name, room);
    const want = url.searchParams.get('me') ?? '';
    const id = /^[a-z0-9]{6,24}$/.test(want) ? want : 'd' + next++;
    // The same driver back on a new line (a phone that dropped it): retire the old line
    // without telling the room they left, so the others keep the same truck.
    const old = room.get(id);
    if (old) {
      room.delete(id);
      old.ws.close(4000, 'Replaced');
    }
    if (room.size >= MAX_DRIVERS) {
      send(ws, { k: 'full' });
      ws.close();
      return;
    }
    const taken = new Set([...room.values()].map((d) => d.seat));
    const prefer = Number(url.searchParams.get('seat') ?? NaN);
    let seat = Number.isInteger(prefer) && prefer >= 0 && !taken.has(prefer) ? prefer : 0;
    while (taken.has(seat)) seat++;
    const me = { id, seat, ws };
    send(ws, {
      k: 'welcome',
      id,
      seat,
      peers: [...room.values()].map(({ id, seat }) => ({ id, seat })),
    });
    for (const other of room.values()) send(other.ws, { k: 'join', id, seat });
    room.set(id, me);
    log(`${name}: driver ${seat + 1} ${old ? 'back' : 'joined'} (${room.size} in room)`);

    ws.on('message', (data, binary) => {
      if (binary) return;
      const text = String(data);
      if (text === 'ping') return ws.send('pong');
      let message;
      try {
        message = JSON.parse(text);
      } catch {
        return;
      }
      if (!message || typeof message !== 'object' || room.get(id) !== me) return;
      message.from = id;
      const out = JSON.stringify(message);
      for (const other of room.values())
        if (other !== me && other.ws.readyState === ws.OPEN) other.ws.send(out);
    });
    ws.on('close', () => {
      // Replaced by a new line from the same driver: they never left.
      if (room.get(id) !== me) return;
      room.delete(id);
      for (const other of room.values()) send(other.ws, { k: 'leave', id });
      if (!room.size) rooms.delete(name);
      log(`${name}: driver ${seat + 1} left (${room.size} in room)`);
    });
  }
  return wss;
}

/** Vite plugin: the relay on the dev server and on `vite preview`. */
export function relayPlugin() {
  const log = (text) => console.log(`  online  ${text}`);
  return {
    name: 'far-beyond-online-relay',
    configureServer(server) {
      if (server.httpServer) attachRelay(server.httpServer, log);
    },
    configurePreviewServer(server) {
      attachRelay(server.httpServer, log);
    },
  };
}

// Standalone: node net/relay.mjs [port]
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.argv[2] || process.env.PORT || 8787);
  const server = createServer((_, res) => {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('Far Beyond Driven relay\n');
  });
  attachRelay(server, (text) => console.log(text));
  server.listen(port, () => console.log(`Relay on ws://localhost:${port}${RELAY_PATH}`));
}
