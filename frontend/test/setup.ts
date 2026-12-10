import '@testing-library/jest-dom/vitest';

/**
 * Inert WebSocket stub (TODO_V6 #V6-2).
 *
 * The store starts the real-time event stream on `bootstrap`, and several
 * specs call `bootstrap` with a token. jsdom ships a real `WebSocket`, so
 * without this stub those tests would open sockets against the dev URL and
 * depend on whatever answers there. This stub never opens, never errors and
 * — critically — never fires `close`, so graphql-ws stays in its connecting
 * state without scheduling retry timers. Tests stay hermetic and fast.
 *
 * Specs that test the stream itself mock `graphql-ws` (transport) or
 * `../../src/api/realtime` (store wiring) and never reach this stub.
 */
class InertWebSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;

  readonly CONNECTING = 0;
  readonly OPEN = 1;
  readonly CLOSING = 2;
  readonly CLOSED = 3;

  url: string;
  readyState = 0; // CONNECTING — never advances
  onopen: (() => void) | null = null;
  onerror: ((err: unknown) => void) | null = null;
  onclose: ((event: unknown) => void) | null = null;
  onmessage: ((event: unknown) => void) | null = null;

  constructor(url: string | URL, _protocols?: string | string[]) {
    this.url = String(url);
  }

  addEventListener(): void {}
  removeEventListener(): void {}
  send(): void {}
  // Deliberately does NOT fire onclose: firing it would make graphql-ws
  // treat the socket as abnormally closed and schedule retry backoff.
  close(): void {
    this.readyState = 3;
  }
}

Object.defineProperty(globalThis, 'WebSocket', {
  value: InertWebSocket,
  writable: true,
  configurable: true,
});
