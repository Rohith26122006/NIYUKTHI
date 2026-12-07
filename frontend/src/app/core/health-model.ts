/**
 * Pure (framework-free) logic that turns the API's /api/health response, or the
 * failure to get one, into what the UI shows. Kept free of Angular imports so it can be
 * unit tested with plain Node.
 */

export type ConnectivityKind = 'checking' | 'online' | 'database-down' | 'server-down';

export interface Connectivity {
  kind: ConnectivityKind;
  /** Headline shown in the status banner. */
  message: string;
  /** Secondary line; may be empty. */
  detail: string;
  /** Seconds until the server's next reconnection attempt, if known. */
  retryInSeconds: number | null;
}

export const INITIAL_CONNECTIVITY: Connectivity = {
  kind: 'checking',
  message: 'Checking server status…',
  detail: '',
  retryInSeconds: null,
};

const ONLINE: Connectivity = {
  kind: 'online',
  message: 'Connected',
  detail: '',
  retryInSeconds: null,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Interprets a response body from GET /api/health.
 * Anything that does not look like a genuine health response is treated as "server down"
 * rather than guessed at, so the UI never claims a healthy state it has not verified.
 */
export function fromHealthResponse(body: unknown): Connectivity {
  if (!isRecord(body) || body['service'] !== 'niyukthi-api' || !isRecord(body['database'])) {
    return serverDown('The server returned an unexpected response.');
  }
  const database = body['database'];
  if (typeof database['available'] !== 'boolean') {
    return serverDown('The server returned an unexpected response.');
  }
  if (database['available']) return ONLINE;

  const nextRetryInMs = database['nextRetryInMs'];
  const retryInSeconds =
    typeof nextRetryInMs === 'number' && nextRetryInMs >= 0 ? Math.max(1, Math.ceil(nextRetryInMs / 1000)) : null;
  const state = database['state'];

  return {
    kind: 'database-down',
    message: 'The database is currently unavailable.',
    detail:
      state === 'connecting'
        ? 'The server is trying to reconnect. Sign-in and registration are paused until it succeeds.'
        : retryInSeconds !== null
          ? `Sign-in and registration are paused. The server will retry in about ${retryInSeconds} second${retryInSeconds === 1 ? '' : 's'}.`
          : 'Sign-in and registration are paused. The server keeps retrying automatically.',
    retryInSeconds,
  };
}

function serverDown(detail: string): Connectivity {
  return { kind: 'server-down', message: 'Cannot reach the NIYUKTHI server.', detail, retryInSeconds: null };
}

/** Interprets a failed health request. status 0 means the request never got a response. */
export function fromHealthError(status: number): Connectivity {
  if (status === 0) {
    return serverDown('Check your connection. This page will reconnect automatically.');
  }
  if (status === 429) {
    return serverDown('Too many status checks. Retrying shortly.');
  }
  return serverDown(`The server responded with an error (HTTP ${status}). Retrying automatically.`);
}

/** Sign-in/registration are only attempted when we do not know them to be impossible. */
export function canAttemptAuth(kind: ConnectivityKind): boolean {
  return kind !== 'database-down' && kind !== 'server-down';
}

/** Seconds between status checks: relaxed while healthy, quicker while recovering. */
export function pollIntervalMs(kind: ConnectivityKind): number {
  return kind === 'online' ? 15000 : 5000;
}
