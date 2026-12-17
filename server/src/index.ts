import "dotenv/config";
import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { createApp } from "./app.js";
import { clientOrigins, config } from "./config/env.js";
import { logSpeechSetup } from "./viva/audio/speechSetup.js";
import { registerInterviewSocket } from "./websocket/interview.socket.js";
import { createVivaSocketHandler } from "./websocket/viva.socket.js";
import { vivaSocketServices } from "./viva/live/session.default.js";
import { createWebSocketAdmission } from "./middlewares/operational.middleware.js";

const server = createServer(createApp());
const vivaWss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
const legacyWss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
vivaWss.on("connection", createVivaSocketHandler(vivaSocketServices));
registerInterviewSocket(legacyWss);
const wsAdmission = createWebSocketAdmission();
let shuttingDown = false;

function refuse(socket: import("node:stream").Duplex, status: 403 | 503, retryAfterSeconds?: number) {
  const statusText = status === 503 ? "Service Unavailable" : "Forbidden";
  try {
    socket.write(`HTTP/1.1 ${status} ${statusText}\r\nConnection: close\r\n${retryAfterSeconds ? `Retry-After: ${retryAfterSeconds}\r\n` : ""}\r\n`);
  } finally { socket.destroy(); }
}

server.on("upgrade", (req, socket, head) => {
  if (shuttingDown) { refuse(socket, 503, 10); return; }
  let pathname: string;
  try { pathname = new URL(req.url ?? "", "http://localhost").pathname; }
  catch { refuse(socket, 403); return; }
  const selected = pathname === "/ws/interview"
    ? vivaWss
    : pathname === "/ws/legacy-cv" && config.ENABLE_LEGACY_CV ? legacyWss : null;
  if (!selected || !req.headers.origin || !clientOrigins.includes(req.headers.origin)) {
    refuse(socket, 403);
    return;
  }
  const release = wsAdmission.admit();
  if (!release) { refuse(socket, 503, 10); return; }
  socket.once("close", release);
  try {
    selected.handleUpgrade(req, socket, head, ws => {
      ws.once("close", release);
      selected.emit("connection", ws, req);
    });
  } catch {
    release();
    socket.destroy();
  }
});

server.listen(config.PORT, () => {
  console.log(`AI Interviewer listening on port ${config.PORT}`);
  logSpeechSetup(config, process.env, console);
});

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  server.close();
  server.closeIdleConnections();
  vivaWss.clients.forEach(client => client.close(1001, "Server restart"));
  legacyWss.clients.forEach(client => client.close(1001, "Server restart"));
  vivaWss.close();
  legacyWss.close();
  const forceClose = setTimeout(() => {
    vivaWss.clients.forEach(client => client.terminate());
    legacyWss.clients.forEach(client => client.terminate());
    server.closeAllConnections();
  }, 10_000);
  forceClose.unref();
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
