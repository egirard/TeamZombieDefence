// Diagnostics client. Inactive unless a diagnostics server URL is configured
// (`?diag-server=http://…` or VITE_DIAG_URL) and the build is a dev or E2E build.
// Everything is fire-and-forget: a missing server never affects the game.
import { isDebugBuild } from '$lib/game/debug';

let baseUrl: string | null = null;
let session = 'default';
let queue: Promise<unknown> = Promise.resolve();

export function configureDiagnostics(options: { session: string; search?: string }) {
  session = options.session;
  const q = new URLSearchParams(options.search ?? (typeof location === 'undefined' ? '' : location.search)).get('diag-server');
  const env = import.meta.env.VITE_DIAG_URL as string | undefined;
  baseUrl = isDebugBuild ? (q ?? (env && env.length > 0 ? env : null)) : null;
  if (baseUrl && typeof window !== 'undefined') {
    window.addEventListener('error', (e: ErrorEvent) => log('window/error', { message: e.message, source: e.filename, line: e.lineno }));
    window.addEventListener('unhandledrejection', (e: PromiseRejectionEvent) => log('window/unhandledrejection', { reason: String(e.reason) }));
  }
}

export const diagnosticsEnabled = () => baseUrl !== null;

const send = (path: string, init: RequestInit) => {
  if (!baseUrl) return;
  const url = `${baseUrl.replace(/\/$/, '')}/diag/${encodeURIComponent(session)}/${path}`;
  queue = queue.then(() => fetch(url, { ...init, keepalive: true }).catch(() => undefined));
};

/** Append one structured line to the session log. */
export function log(kind: string, data: unknown = null) {
  send('log', { method: 'POST', body: JSON.stringify({ kind, data }) });
}

/** Save a named file (JSON, text, or a Blob such as a canvas PNG) in the session. */
export function put(name: string, body: string | Blob | ArrayBuffer) {
  send(name, { method: 'PUT', body });
}

/** Save a JSON snapshot, e.g. the whole event stream when a diagnostic appears. */
export function snapshot(name: string, value: unknown) {
  put(`${name}.json`, JSON.stringify(value, null, 2));
}

/** Save what a canvas currently shows (board renders, tracking layers, AR registration). */
export async function canvas(name: string, element: HTMLCanvasElement) {
  const blob = await new Promise<Blob | null>((resolve) => element.toBlob(resolve, 'image/png'));
  if (blob) put(`${name}.png`, blob);
}
