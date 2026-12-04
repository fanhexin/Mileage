export interface StravaAthlete {
  id: number;
  firstname: string;
  lastname: string;
  profile?: string;
}

export interface StravaConnection {
  clientId: string;
  clientSecret: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  scope?: string;
  athlete: StravaAthlete | null;
  connectedAt: number;
}

export interface StravaClientCredentials {
  clientId: string;
  clientSecret: string;
}

interface PendingAuth extends StravaClientCredentials {
  state: string;
  redirectUri: string;
  intent: 'bind' | 'upload';
  createdAt: number;
}

const CONNECTION_KEY = 'mileage:strava:v1';
const PENDING_KEY = 'mileage:strava:pending:v1';
const CLIENT_KEY = 'mileage:strava:client:v1';

const AUTHORIZE_URL = 'https://www.strava.com/oauth/authorize';
const TOKEN_URL = 'https://www.strava.com/oauth/token';
const UPLOAD_URL = 'https://www.strava.com/api/v3/uploads/';

/** Scopes mirrored from MyWhoosh: read the athlete + upload rides. */
const SCOPE = 'read,activity:write';

export function stravaRedirectUri(): string {
  return `${window.location.origin}${window.location.pathname}`;
}

export function loadStravaConnection(): StravaConnection | null {
  try {
    const raw = localStorage.getItem(CONNECTION_KEY);
    if (!raw) return null;
    const conn = JSON.parse(raw) as StravaConnection;
    if (!conn?.accessToken || !conn.refreshToken) return null;
    return conn;
  } catch {
    return null;
  }
}

function saveStravaConnection(conn: StravaConnection): StravaConnection {
  localStorage.setItem(CONNECTION_KEY, JSON.stringify(conn));
  localStorage.setItem(CLIENT_KEY, JSON.stringify({ clientId: conn.clientId, clientSecret: conn.clientSecret }));
  return conn;
}

export function clearStravaConnection(): void {
  localStorage.removeItem(CONNECTION_KEY);
}

export function loadStravaClient(): StravaClientCredentials {
  try {
    const raw = localStorage.getItem(CLIENT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StravaClientCredentials;
      if (parsed.clientId) return { clientId: parsed.clientId, clientSecret: parsed.clientSecret ?? '' };
    }
  } catch {
    // ignore malformed storage
  }
  return { clientId: '', clientSecret: '' };
}

function saveStravaClient(creds: StravaClientCredentials): void {
  localStorage.setItem(CLIENT_KEY, JSON.stringify(creds));
}

function randomState(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function buildAuthorizeUrl(clientId: string, redirectUri: string, state: string): string {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    approval_prompt: 'auto',
    scope: SCOPE,
    state
  });
  return `${AUTHORIZE_URL}?${params.toString()}`;
}

/** Exchange the authorization code for tokens (mirrors MyWhoosh's oauth/token call). */
async function exchangeCode(
  clientId: string,
  clientSecret: string,
  code: string
): Promise<{ access_token: string; refresh_token: string; expires_at: number; scope?: string; athlete?: StravaAthlete }> {
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    code,
    grant_type: 'authorization_code'
  });
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body
  });
  if (!response.ok) {
    throw new Error(`Strava 授权失败：HTTP ${response.status}`);
  }
  return response.json();
}

/** Refresh with the same query-string shape MyWhoosh uses. */
async function refreshAccessToken(conn: StravaConnection): Promise<StravaConnection> {
  const params = new URLSearchParams({
    client_id: conn.clientId,
    grant_type: 'refresh_token',
    refresh_token: conn.refreshToken,
    client_secret: conn.clientSecret
  });
  const response = await fetch(`${TOKEN_URL}?${params.toString()}`, { method: 'POST' });
  if (!response.ok) throw new Error(`Strava token 刷新失败：HTTP ${response.status}`);
  const data = (await response.json()) as { access_token: string; refresh_token: string; expires_at: number };
  return saveStravaConnection({
    ...conn,
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? conn.refreshToken,
    expiresAt: data.expires_at
  });
}

async function validToken(conn: StravaConnection): Promise<string> {
  if (conn.expiresAt > Math.floor(Date.now() / 1000) + 60) return conn.accessToken;
  const refreshed = await refreshAccessToken(conn);
  return refreshed.accessToken;
}

/**
 * Complete an OAuth redirect: validates `state`, exchanges the code and stores the
 * connection. Used by the popup window that Strava redirects back to.
 */
export async function completeStravaCallback(): Promise<StravaConnection | null> {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const state = params.get('state');
  if (!code) return null;

  let pending: PendingAuth | null = null;
  try {
    pending = JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null') as PendingAuth | null;
  } catch {
    pending = null;
  }
  if (!pending || !state || pending.state !== state) {
    throw new Error('Strava 授权状态不匹配，请重新发起绑定。');
  }
  if (Date.now() - pending.createdAt > 15 * 60 * 1000) {
    throw new Error('Strava 授权已超时，请重新发起绑定。');
  }

  const data = await exchangeCode(pending.clientId, pending.clientSecret, code);
  localStorage.removeItem(PENDING_KEY);
  return saveStravaConnection({
    clientId: pending.clientId,
    clientSecret: pending.clientSecret,
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: data.expires_at,
    scope: data.scope,
    athlete: data.athlete ?? null,
    connectedAt: Date.now()
  });
}

/** Remove OAuth query params after the callback was handled. */
export function cleanStravaQuery(): void {
  const url = new URL(window.location.href);
  ['code', 'state', 'scope', 'error'].forEach((key) => url.searchParams.delete(key));
  window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
}

export function isStravaCallback(): boolean {
  return new URLSearchParams(window.location.search).has('code');
}

/**
 * Open Strava's authorize page in a popup and resolve once the popup stores the
 * connection. A popup keeps the current screen (e.g. the ride summary) intact.
 */
export async function beginStravaAuth(
  clientId: string,
  clientSecret: string,
  intent: PendingAuth['intent'] = 'bind'
): Promise<StravaConnection> {
  if (!clientId || !clientSecret) throw new Error('请先填写 Strava Client ID 和 Client Secret。');
  saveStravaClient({ clientId, clientSecret });

  const redirectUri = stravaRedirectUri();
  const pending: PendingAuth = {
    clientId,
    clientSecret,
    state: randomState(),
    redirectUri,
    intent,
    createdAt: Date.now()
  };
  localStorage.setItem(PENDING_KEY, JSON.stringify(pending));

  const popup = window.open(
    buildAuthorizeUrl(clientId, redirectUri, pending.state),
    'mileage-strava-auth',
    'width=520,height=760,menubar=no,toolbar=no'
  );
  if (!popup) {
    throw new Error('浏览器阻止了 Strava 授权弹窗，请允许弹窗后重试。');
  }

  const startedAt = Date.now();
  return new Promise<StravaConnection>((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      window.clearInterval(poll);
      window.clearTimeout(timeout);
      window.removeEventListener('storage', onStorage);
      fn();
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key !== CONNECTION_KEY || !event.newValue) return;
      const conn = loadStravaConnection();
      if (conn && conn.connectedAt >= startedAt) {
        finish(() => resolve(conn));
        try { popup.close(); } catch { /* ignore */ }
      }
    };

    const poll = window.setInterval(() => {
      if (popup.closed) {
        const conn = loadStravaConnection();
        if (conn && conn.connectedAt >= startedAt) finish(() => resolve(conn));
        else finish(() => reject(new Error('已取消 Strava 授权。')));
      }
    }, 700);

    const timeout = window.setTimeout(() => {
      finish(() => reject(new Error('Strava 授权超时，请重试。')));
    }, 5 * 60 * 1000);

    window.addEventListener('storage', onStorage);
  });
}

export interface StravaUploadResult {
  uploadId: number;
  activityId: number | null;
}

/** Upload a ride file to Strava and wait for the processing result. */
export async function uploadRideToStrava(
  conn: StravaConnection,
  tcx: string,
  meta: { name: string; description?: string; externalId: string }
): Promise<StravaUploadResult> {
  const token = await validToken(conn);

  const form = new FormData();
  // MyWhoosh posts a file part named `myActivityfile`; Strava accepts any filename.
  form.append('file', new Blob([tcx], { type: 'application/xml' }), 'myActivityfile.tcx');
  form.append('data_type', 'tcx');
  form.append('name', meta.name);
  if (meta.description) form.append('description', meta.description);
  form.append('trainer', '1');
  form.append('commute', '0');
  form.append('activity_type', 'ride');
  form.append('external_id', meta.externalId);

  const response = await fetch(UPLOAD_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form
  });
  if (!response.ok) {
    throw new Error(`Strava 上传失败：HTTP ${response.status}`);
  }
  const created = (await response.json()) as { id: number; id_str?: string; error?: string | null; activity_id?: number | null };
  if (created.error) throw new Error(created.error);

  const uploadId = created.id;
  if (created.activity_id) return { uploadId, activityId: created.activity_id };

  for (let attempt = 0; attempt < 20; attempt += 1) {
    await new Promise((r) => setTimeout(r, 2500));
    const statusResponse = await fetch(`${UPLOAD_URL}${uploadId}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!statusResponse.ok) continue;
    const status = (await statusResponse.json()) as {
      activity_id?: number | null;
      error?: string | null;
      status?: string;
    };
    if (status.activity_id) return { uploadId, activityId: status.activity_id };
    if (status.error) throw new Error(status.error);
  }
  throw new Error('Strava 仍在处理该活动，请稍后在 Strava 查看。');
}
