import "dotenv/config";
import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { createApp } from "./app.js";
import { clientOrigins, config } from "./config/env.js";
import { registerInterviewSocket } from "./websocket/interview.socket.js";
import { createAssignmentSocketHandler, createDefaultAssignmentSocketServices } from "./websocket/assignment.socket.js";
import { createWebSocketAdmission } from "./middlewares/operational.middleware.js";

const server = createServer(createApp());
const assignmentWss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
const legacyWss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
assignmentWss.on("connection", createAssignmentSocketHandler(createDefaultAssignmentSocketServices()));
registerInterviewSocket(legacyWss);
const wsAdmission = createWebSocketAdmission();
let shuttingDown = false;

function refuse(socket: import("node:stream").Duplex, status: 403 | 429 | 503, retryAfterSeconds?: number) {
  const statusText = status === 429 ? "Too Many Requests" : status === 503 ? "Service Unavailable" : "Forbidden";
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
    ? assignmentWss
    : pathname === "/ws/legacy-cv" && config.ENABLE_LEGACY_CV ? legacyWss : null;
  if (!selected || !req.headers.origin || !clientOrigins.includes(req.headers.origin)) {
    refuse(socket, 403);
    return;
  }
  const ip = req.socket.remoteAddress ?? "unknown";
  const admission = wsAdmission.admit(ip);
  if (!admission.allowed) { refuse(socket, 429, admission.retryAfterSeconds); return; }
  socket.once("close", admission.release);
  try {
    selected.handleUpgrade(req, socket, head, ws => {
      ws.once("close", admission.release);
      selected.emit("connection", ws, req);
    });
  } catch {
    admission.release();
    socket.destroy();
  }
});

server.listen(config.PORT, () => {
  console.log(`AI Interviewer listening on port ${config.PORT}`);
});

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  server.close();
  server.closeIdleConnections();
  assignmentWss.clients.forEach(client => client.close(1001, "Server restart"));
  legacyWss.clients.forEach(client => client.close(1001, "Server restart"));
  assignmentWss.close();
  legacyWss.close();
  const forceClose = setTimeout(() => {
    assignmentWss.clients.forEach(client => client.terminate());
    legacyWss.clients.forEach(client => client.terminate());
    server.closeAllConnections();
  }, 10_000);
  forceClose.unref();
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
