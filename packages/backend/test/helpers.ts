import type { AddressInfo } from "node:net";
import { type Socket as ClientSocket, io as ioClient } from "socket.io-client";
import { createApp, type AppHandles } from "../src/server.ts";
import { createNullRepository } from "../src/persistence/sqlite.ts";

export interface TestEnv extends AppHandles {
  port: number;
  url: string;
}

export async function startTestServer(opts: { disconnectGraceMs?: number } = {}): Promise<TestEnv> {
  const handles = createApp({
    sessionSecret: "test-secret",
    repository: createNullRepository(),
    disconnectGraceMs: opts.disconnectGraceMs ?? 200,
  });
  await new Promise<void>((resolve) => handles.http.listen(0, () => resolve()));
  const addr = handles.http.address() as AddressInfo;
  const port = addr.port;
  return {
    ...handles,
    port,
    url: `http://127.0.0.1:${port}`,
  };
}

export function makeClient(url: string): ClientSocket {
  return ioClient(url, {
    transports: ["websocket"],
    forceNew: true,
    reconnection: false,
  });
}

export function whenConnected(socket: ClientSocket): Promise<void> {
  if (socket.connected) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    socket.once("connect", () => resolve());
    socket.once("connect_error", (err) => reject(err));
  });
}

export function emit<TPayload, TAck>(
  socket: ClientSocket,
  event: string,
  payload: TPayload,
): Promise<TAck> {
  return new Promise((resolve) => {
    socket.emit(event, payload as unknown, (resp: TAck) => resolve(resp));
  });
}

export function once<T>(socket: ClientSocket, event: string): Promise<T> {
  return new Promise<T>((resolve) => {
    socket.once(event, (payload: T) => resolve(payload));
  });
}

export function waitFor<T>(
  socket: ClientSocket,
  event: string,
  pred: (payload: T) => boolean,
  timeoutMs = 5000,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const onPayload = (payload: T): void => {
      if (pred(payload)) {
        socket.off(event, onPayload);
        clearTimeout(timer);
        resolve(payload);
      }
    };
    const timer = setTimeout(() => {
      socket.off(event, onPayload);
      reject(new Error(`waitFor ${event} timed out`));
    }, timeoutMs);
    socket.on(event, onPayload);
  });
}

export async function disconnectAll(...sockets: ClientSocket[]): Promise<void> {
  for (const s of sockets) {
    try {
      s.disconnect();
    } catch {
      /* noop */
    }
  }
}
