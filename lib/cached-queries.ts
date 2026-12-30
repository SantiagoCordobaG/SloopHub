/**
 * Consultas públicas cacheadas con `unstable_cache` (300 s, tag `catalog`).
 * La conexión se abre dentro de la función cacheada y solo se devuelven
 * datos serializables. Tras subir una canción, `POST /api/songs` llama a
 * `revalidateTag('catalog', { expire: 0 })`.
 */
import { unstable_cache } from 'next/cache';
import { getDb } from './db';
import {
  getExplore as queryExplore,
  getLibraryFacets as queryLibraryFacets,
  getProfile as queryProfile,
  getPublicListById as queryPublicListById,
  getPublicLists as queryPublicLists,
  getSongBySlug as querySongBySlug,
  listSongs as queryListSongs,
} from './queries';
import type {
  ExploreData,
  LibraryFacets,
  ListDetail,
  ListInfo,
  ProfileDetail,
  SongDetail,
  SongFilters,
  SongListResult,
  SongSummary,
} from './types';

export const CATALOG_TAG = 'catalog';
const REVALIDATE_SECONDS = 300;
const CACHE_OPTIONS: { revalidate: number; tags: string[] } = {
  revalidate: REVALIDATE_SECONDS,
  tags: [CATALOG_TAG],
};

export const getCachedExplore = unstable_cache(
  async (): Promise<ExploreData> => queryExplore(await getDb()),
  ['catalog:explore'],
  CACHE_OPTIONS,
);

export const getCachedListSongs = unstable_cache(
  async (filters: SongFilters = {}): Promise<SongListResult> =>
    queryListSongs(await getDb(), filters),
  ['catalog:list-songs'],
  CACHE_OPTIONS,
);

export const getCachedSongBySlug = unstable_cache(
  async (
    slug: string,
  ): Promise<{ song: SongDetail; related: SongSummary[] } | null> =>
    querySongBySlug(await getDb(), slug),
  ['catalog:song-by-slug'],
  CACHE_OPTIONS,
);

export const getCachedPublicLists = unstable_cache(
  async (): Promise<ListInfo[]> => queryPublicLists(await getDb()),
  ['catalog:public-lists'],
  CACHE_OPTIONS,
);

export const getCachedPublicListById = unstable_cache(
  async (id: string): Promise<ListDetail | null> => queryPublicListById(await getDb(), id),
  ['catalog:public-list-by-id'],
  CACHE_OPTIONS,
);

export const getCachedProfile = unstable_cache(
  async (username: string): Promise<ProfileDetail | null> => queryProfile(await getDb(), username),
  ['catalog:profile'],
  CACHE_OPTIONS,
);

export const getCachedLibraryFacets = unstable_cache(
  async (): Promise<LibraryFacets> => queryLibraryFacets(await getDb()),
  ['catalog:library-facets'],
  CACHE_OPTIONS,
);
