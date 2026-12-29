export interface Creator {
  username: string;
  displayName: string;
  avatarSeed: string;
}

export interface SongSummary {
  id: number;
  title: string;
  genre: string;
  bpm: number;
  key: string;
  durationSec: number;
  firmware: string;
  coverUrl: string;
  hasAudio: boolean;
  likes: number;
  liked: boolean;
  createdAt: string;
  tags: string[];
  creator: Creator;
}

export interface SloopSection {
  name: string;
  bars: number;
}

export interface SloopTrack {
  name: string;
  engine: string;
  color: string;
  length: number;
  steps: number[];
}

export interface SongDetail extends SongSummary {
  description: string;
  sections: SloopSection[];
  tracks: SloopTrack[];
  patternLength: number;
  formatVersion: number;
  isOwner: boolean;
  downloadUrl: string;
  audioUrl: string | null;
}

export interface SongDetailResponse {
  song: SongDetail;
  related: SongSummary[];
}

export interface AuthUser extends Creator {
  bio: string;
  createdAt: string;
}

export interface UserInfo extends Creator {
  bio: string;
  createdAt: string;
  isSelf?: boolean;
  totalLikes?: number;
  songCount?: number;
}

export interface UserProfileResponse {
  user: AuthUser & { totalLikes: number; songCount: number; isSelf: boolean };
  songs: SongSummary[];
  lists: ListInfo[];
}

export interface ListInfo {
  id: number;
  name: string;
  description: string;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
  username: string;
  displayName: string;
  avatarSeed: string;
  isOwner: boolean;
  songCount: number;
  covers: string[];
  containsSong?: boolean;
}

export interface SongListResponse {
  items: SongSummary[];
  total: number;
  genres: string[];
  firmwares: string[];
}

export interface ExploreResponse {
  trending: SongSummary[];
  newest: SongSummary[];
  genres: { name: string; count: number }[];
  creators: (Creator & { totalLikes: number; songCount: number })[];
}

export interface ListDetailResponse {
  list: ListInfo;
  songs: SongSummary[];
}

export interface ListResponse {
  list: ListInfo;
}

export interface LikeResponse {
  liked: boolean;
  likes: number;
}

export const GENRES = [
  'Techno',
  'Trance',
  'Synthwave',
  'Lo-Fi',
  'House',
  'Ambient',
  'Progressive',
  'Electro',
] as const;

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, message: string, code: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  let res: Response;
  try {
    res = await fetch(path, { credentials: 'same-origin', ...init, headers });
  } catch {
    throw new ApiError(0, 'No se pudo conectar con el servidor.', 'NETWORK_ERROR');
  }
  let data: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    const body = (data ?? {}) as { error?: string; code?: string };
    throw new ApiError(res.status, body.error ?? `Error ${res.status}`, body.code ?? 'HTTP_ERROR');
  }
  return data as T;
}

export function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '' || value === false) continue;
    search.set(key, String(value));
  }
  const s = search.toString();
  return s ? `?${s}` : '';
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return 'Ha ocurrido un error inesperado.';
}

export const authApi = {
  me: () => api<{ user: AuthUser }>('/api/auth/me'),
  login: (username: string, password: string) =>
    api<{ user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  register: (username: string, displayName: string, password: string) =>
    api<{ user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, displayName, password }),
    }),
  logout: () => api<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
};

export const songsApi = {
  list: (params: Record<string, string | number | undefined | null>) =>
    api<SongListResponse>(`/api/songs${qs(params)}`),
  get: (id: number | string) => api<SongDetailResponse>(`/api/songs/${id}`),
  like: (id: number) => api<LikeResponse>(`/api/songs/${id}/like`, { method: 'POST' }),
  unlike: (id: number) => api<LikeResponse>(`/api/songs/${id}/like`, { method: 'DELETE' }),
  remove: (id: number) => api<{ ok: boolean }>(`/api/songs/${id}`, { method: 'DELETE' }),
};

export const listsApi = {
  mine: (songId?: number) =>
    api<{ lists: ListInfo[] }>(`/api/lists${qs({ songId })}`),
  get: (id: number | string) => api<ListDetailResponse>(`/api/lists/${id}`),
  create: (input: { name: string; description?: string; isPublic?: boolean }) =>
    api<ListResponse>('/api/lists', { method: 'POST', body: JSON.stringify(input) }),
  update: (id: number, input: { name?: string; description?: string; isPublic?: boolean }) =>
    api<ListResponse>(`/api/lists/${id}`, { method: 'PATCH', body: JSON.stringify(input) }),
  remove: (id: number) => api<{ ok: boolean }>(`/api/lists/${id}`, { method: 'DELETE' }),
  addSong: (id: number, songId: number) =>
    api<{ ok: boolean; added: boolean; songCount: number }>(`/api/lists/${id}/songs`, {
      method: 'POST',
      body: JSON.stringify({ songId }),
    }),
  removeSong: (id: number, songId: number) =>
    api<{ ok: boolean; removed: boolean; songCount: number }>(`/api/lists/${id}/songs/${songId}`, {
      method: 'DELETE',
    }),
};

export const usersApi = {
  get: (username: string) => api<UserProfileResponse>(`/api/users/${encodeURIComponent(username)}`),
};

export const exploreApi = {
  get: () => api<ExploreResponse>('/api/explore'),
};

export const meApi = {
  likes: () => api<{ items: SongSummary[] }>('/api/me/likes'),
};
