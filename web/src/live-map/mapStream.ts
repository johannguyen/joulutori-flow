import { backendPath } from '../shared/backendChoice.ts';
import { decodeMapSnapshot } from './protocol.ts';
import type { MapSnapshot, SimulatorCommand } from './protocol.ts';

type MapSocket = Pick<WebSocket, 'addEventListener' | 'close' | 'readyState' | 'send'>;

export type MapStreamState =
  | { status: 'connected'; snapshot: MapSnapshot }
  | { status: 'connecting' | 'reconnecting'; snapshot: MapSnapshot | null };

interface StreamOptions {
  openSocket?: (url: string) => MapSocket;
  retryDelay?: (attempt: number) => number;
  connectTimeout?: number;
  onConnectionFailure?: () => boolean;
}

function reconnectDelay(attempt: number) {
  const cap = Math.min(1_000 * 2 ** attempt, 15_000);
  return cap / 2 + Math.random() * cap / 2;
}

export function mapSocketUrl(pageUrl: string) {
  const url = new URL(backendPath('/ws'), pageUrl);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.href;
}

export function connectMapStream(
  url: string | (() => string),
  onStateChange: (state: MapStreamState) => void,
  {
    openSocket = url => new WebSocket(url),
    retryDelay = reconnectDelay,
    connectTimeout = 8_000,
    onConnectionFailure = () => false,
  }: StreamOptions = {},
) {
  let socket: MapSocket | undefined;
  let retryTimer: ReturnType<typeof setTimeout>;
  let connectTimer: ReturnType<typeof setTimeout>;
  let disposed = false;
  let attempt = 0;
  let snapshot: MapSnapshot | null = null;
  let ready = false;

  function retry() {
    if (onConnectionFailure()) snapshot = null;
    onStateChange({ status: 'reconnecting', snapshot });
    retryTimer = setTimeout(connect, retryDelay(attempt++));
  }

  function disconnect(current: MapSocket) {
    if (socket !== current) return;
    socket = undefined;
    ready = false;
    clearTimeout(connectTimer);
    current.close();
    if (!disposed) retry();
  }

  function connect() {
    let current: MapSocket;
    try {
      current = openSocket(typeof url === 'string' ? url : url());
    } catch {
      retry();
      return;
    }
    socket = current;
    connectTimer = setTimeout(() => disconnect(current), connectTimeout);
    current.addEventListener('message', event => {
      if (socket !== current) return;
      const next = decodeMapSnapshot(event.data);
      if (!next) {
        disconnect(current);
        return;
      }
      clearTimeout(connectTimer);
      ready = true;
      attempt = 0;
      snapshot = next;
      onStateChange({ status: 'connected', snapshot });
    });
    current.addEventListener('error', () => disconnect(current));
    current.addEventListener('close', () => disconnect(current));
  }

  connect();

  return {
    sendCommand(type: SimulatorCommand) {
      if (!ready || socket?.readyState !== WebSocket.OPEN) return;
      try {
        socket.send(JSON.stringify({ type }));
      } catch {
        disconnect(socket);
      }
    },
    close() {
      disposed = true;
      clearTimeout(retryTimer);
      if (socket) disconnect(socket);
    },
  };
}
