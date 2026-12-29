import type { SongFilters } from './types';

export type SearchParamsRecord = Record<string, string | string[] | undefined>;

export interface LibraryViewParams {
  q: string;
  genre: string;
  bpmMin: string;
  bpmMax: string;
  firmware: string;
  preview: boolean;
  sort: 'popular' | 'newest';
  browse: 'all' | 'trending' | 'newest';
  view: 'grid' | 'list';
}

export const DEFAULT_LIBRARY_PARAMS: LibraryViewParams = {
  q: '',
  genre: '',
  bpmMin: '',
  bpmMax: '',
  firmware: '',
  preview: false,
  sort: 'popular',
  browse: 'all',
  view: 'grid',
};

function read(sp: SearchParamsRecord, key: string): string {
  const v = sp[key];
  if (Array.isArray(v)) return v[0] ?? '';
  return v ?? '';
}

export function isValidBpm(raw: string): number | undefined {
  if (!/^\d+$/.test(raw)) return undefined;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 400) return undefined;
  return n;
}

export function parseLibraryParams(sp: SearchParamsRecord): LibraryViewParams {
  const sortRaw = read(sp, 'sort');
  const browseRaw = read(sp, 'browse');
  return {
    q: read(sp, 'q'),
    genre: read(sp, 'genre'),
    bpmMin: read(sp, 'bpmMin'),
    bpmMax: read(sp, 'bpmMax'),
    firmware: read(sp, 'firmware'),
    preview: read(sp, 'preview') === '1',
    sort: sortRaw === 'newest' ? 'newest' : 'popular',
    browse: browseRaw === 'trending' ? 'trending' : browseRaw === 'newest' ? 'newest' : 'all',
    view: read(sp, 'view') === 'list' ? 'list' : 'grid',
  };
}

export function filtersFromParams(p: LibraryViewParams, limit = 24): SongFilters {
  return {
    q: p.q.trim() || undefined,
    genre: p.genre || undefined,
    bpmMin: isValidBpm(p.bpmMin),
    bpmMax: isValidBpm(p.bpmMax),
    firmware: p.firmware || undefined,
    hasAudio: p.preview ? true : undefined,
    sort: p.sort,
    limit,
    offset: 0,
  };
}

export function buildLibraryQuery(p: LibraryViewParams): string {
  const qs = new URLSearchParams();
  if (p.q.trim()) qs.set('q', p.q);
  if (p.genre) qs.set('genre', p.genre);
  if (p.bpmMin) qs.set('bpmMin', p.bpmMin);
  if (p.bpmMax) qs.set('bpmMax', p.bpmMax);
  if (p.firmware) qs.set('firmware', p.firmware);
  if (p.preview) qs.set('preview', '1');
  if (p.sort === 'newest') qs.set('sort', 'newest');
  if (p.browse !== 'all') qs.set('browse', p.browse);
  if (p.view === 'list') qs.set('view', 'list');
  return qs.toString();
}
