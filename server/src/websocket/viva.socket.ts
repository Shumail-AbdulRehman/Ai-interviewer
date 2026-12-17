import { randomUUID } from "node:crypto";
import { WebSocket, type RawData } from "ws";
import { z } from "zod";
import { liveControlFrameSchema } from "../viva/contracts/liveTurn.js";
import type { SessionFrame, VivaSession } from "../viva/live/session.js";

const HELLO_TIMEOUT_MS = 10_000;
const HEARTBEAT_MS = 5_000;
/** Without any sign of the student for this long, the connection counts as lost. */
const SILENCE_MS = 15_000;
const LEASE_RENEW_MS = 10_000;
const MAX_JSON_BYTES = 4_096;
const MAX_OUTBOUND_BYTES = 8 * 1024 * 1024;

const helloSchema = z.strictObject({
  type: z.literal("hello"),
  attemptId: z.string().min(1).max(128),
  ticket: z.string().min(1).max(128),
  sampleRate: z.number().int().min(8_000).max(192_000),
});
const clientFrameSchema = z.discriminatedUnion("type", [
  helloSchema,
  z.strictObject({ type: z.literal("speech.start") }),
  z.strictObject({ type: z.literal("answer.done") }),
  liveControlFrameSchema,
  z.strictObject({
    type: z.literal("audio.started"), audioId: z.string().min(1).max(128),
    speechToOnsetMs: z.number().nonnegative().optional(),
  }),
  z.strictObject({ type: z.literal("audio.played"), audioId: z.string().min(1).max(128) }),
  z.strictObject({ type: z.literal("leave") }),
  /** Tabs that do not know `pong` send no id and get no answer. */
  z.strictObject({ type: z.literal("ping"), id: z.number().int().nonnegative().optional() }),
]);

type ActivationInput = Omit<z.infer<typeof helloSchema>, "type"> & { socketId: string };

export type VivaSocketClaim = {
  renew(heardAt: Date): Promise<boolean>;
  /** The student was last heard at this moment. */
  release(heardAt: Date): Promise<void>;
  complete(reason: "technical_failure"): Promise<void>;
  createSession(send: (frame: SessionFrame) => void, close: () => void): Promise<VivaSession>;
};

export type VivaSocketServices = {
  activate(input: ActivationInput): Promise<VivaSocketClaim>;
  now(): Date;
  logger: Pick<Console, "error">;
};

export class VivaSocketError extends Error {
  constructor(readonly code: string, message: string, readonly retryable = false) {
    super(message);
  }
}

function asBuffer(data: RawData) {
  if (Array.isArray(data)) return Buffer.concat(data);
  return Buffer.isBuffer(data) ? data : Buffer.from(data);
}

export function createVivaSocketHandler(services: VivaSocketServices) {
  return (socket: WebSocket) => {
    const socketId = randomUUID();
    let claim: VivaSocketClaim | undefined;
    let session: VivaSession | undefined;
    let helloReceived = false;
    let closed = false;
    let closing = false;
    let heardAt = services.now();
    let renewing = false;

    function send(frame: SessionFrame | { type: "pong"; id: number }) {
      if (closing || closed || socket.readyState !== WebSocket.OPEN) return;
      if (socket.bufferedAmount > MAX_OUTBOUND_BYTES) {
        socket.terminate();
        return;
      }
      socket.send(Buffer.isBuffer(frame) ? frame : JSON.stringify(frame), error => {
        if (error) socket.terminate();
      });
    }

    function close(code = 1000) {
      if (closing || closed) return;
      closing = true;
      socket.close(code);
    }

    function fail(error: unknown) {
      if (closing || closed) return;
      const failure = error instanceof VivaSocketError ? error : new VivaSocketError(
        "INTERVIEW_ERROR", "The interview connection failed. Please reconnect.", true,
      );
      send({ type: "error", code: failure.code, message: failure.message, retryable: failure.retryable });
      releaseSession();
      close(failure.retryable ? 1011 : 1008);
    }

    function releaseSession() {
      const release = session?.disconnect(heardAt);
      void release?.catch(() => services.logger.error("Viva socket release failed", { socketId }));
    }

    async function connect({ attemptId, ticket, sampleRate }: z.infer<typeof helloSchema>) {
      try {
        claim = await services.activate({ attemptId, ticket, sampleRate, socketId });
        if (closed || closing) {
          await claim.release(heardAt);
          return;
        }
        session = await claim.createSession(send, close);
        if (!closed && !closing) {
          clearTimeout(helloTimeout);
          session.start();
        }
      } catch (error) {
        if (closed || closing) return;
        if (claim) {
          services.logger.error("Viva session setup failed", { attemptId });
          try {
            await claim.complete("technical_failure");
            send({ type: "error", code: "INTERVIEW_CONTEXT_UNAVAILABLE", message: "The interview could not start.", retryable: false });
            send({ type: "ended", reason: "failed" });
            close();
          } catch (completionError) {
            fail(completionError);
          }
        } else fail(error);
      }
    }

    const helloTimeout = setTimeout(() => {
      fail(new VivaSocketError("HELLO_TIMEOUT", "The interview connection timed out. Please reconnect.", true));
    }, HELLO_TIMEOUT_MS);

    const heartbeat = setInterval(() => {
      if (closing || closed || socket.readyState !== WebSocket.OPEN) return;
      if (services.now().getTime() - heardAt.getTime() >= SILENCE_MS) {
        socket.terminate();
        return;
      }
      socket.ping(undefined, false, error => { if (error) socket.terminate(); });
    }, HEARTBEAT_MS);

    const lease = setInterval(() => {
      if (!claim || closing || closed || renewing) return;
      renewing = true;
      void claim.renew(heardAt).then(owned => {
        if (!owned && !session?.finishing()) {
          fail(new VivaSocketError("SESSION_CHANGED", "The interview session changed. Please reconnect.", true));
        }
      }).catch(fail).finally(() => { renewing = false; });
    }, LEASE_RENEW_MS);

    socket.on("pong", () => { heardAt = services.now(); });
    socket.on("error", () => socket.terminate());
    socket.on("message", (data, isBinary) => {
      if (closing || closed) return;
      heardAt = services.now();
      const buffer = asBuffer(data);
      if (isBinary) {
        session?.binary(buffer);
        return;
      }

      let value: unknown;
      if (buffer.length <= MAX_JSON_BYTES) {
        try { value = JSON.parse(buffer.toString("utf8")); } catch { /* Validation below reports the error. */ }
      }
      const result = clientFrameSchema.safeParse(value);
      if (!result.success) return fail(new VivaSocketError("BAD_EVENT", "Invalid interview message."));
      const frame = result.data;
      if (frame.type === "ping") {
        if (frame.id !== undefined) send({ type: "pong", id: frame.id });
        return;
      }
      if (frame.type === "hello" && !helloReceived) {
        helloReceived = true;
        void connect(frame);
        return;
      }
      if (!session || frame.type === "hello") return fail(new VivaSocketError("BAD_EVENT", "Invalid interview message."));
      switch (frame.type) {
        case "speech.start": break; // The server listens for speech itself. Older browser tabs still send this.
        case "answer.done": session.answerDone(); break;
        case "control.repeat": session.control("repeat_request"); break;
        case "control.need_time": session.control("think_time"); break;
        case "audio.started": session.audioStarted(frame.audioId, frame.speechToOnsetMs); break;
        case "audio.played": session.audioPlayed(frame.audioId); break;
        case "leave": session.leave(); break;
      }
    });

    socket.once("close", () => {
      closed = true;
      clearTimeout(helloTimeout);
      clearInterval(heartbeat);
      clearInterval(lease);
      if (session) releaseSession();
      else void claim?.release(heardAt).catch(() => services.logger.error("Viva socket release failed", { socketId }));
    });
  };
}
