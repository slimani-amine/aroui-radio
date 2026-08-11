// presence-server.js — real online count for خرافات العروي
// npm i ws && node presence-server.js
//
// Broadcasts {type:'count', n} to every client whenever someone joins or leaves.
// Behind Caddy: reverse_proxy /presence localhost:8080

import { WebSocketServer } from 'ws';

const PORT = process.env.PORT || 8080;
const wss = new WebSocketServer({ port: PORT });

const alive = new WeakSet();

function broadcast() {
  const n = [...wss.clients].filter(c => c.readyState === 1).length;
  const msg = JSON.stringify({ type: 'count', n });
  for (const c of wss.clients) if (c.readyState === 1) c.send(msg);
}

wss.on('connection', (ws) => {
  alive.add(ws);
  broadcast();

  ws.on('message', () => { alive.add(ws); });   // client pings every 25s
  ws.on('pong', () => { alive.add(ws); });
  ws.on('close', broadcast);
  ws.on('error', () => ws.terminate());
});

// drop clients that stopped responding (closed laptops, dead mobile connections)
setInterval(() => {
  let changed = false;
  for (const ws of wss.clients) {
    if (!alive.has(ws)) { ws.terminate(); changed = true; continue; }
    alive.delete(ws);
    ws.ping();
  }
  if (changed) broadcast();
}, 30000);

console.log(`presence listening on :${PORT}`);
