import type { Db } from './db';

export interface SeedCounts {
  profiles: number;
  songs: number;
  likes: number;
  lists: number;
  publicLists: number;
  listSongs: number;
}

export async function countRows(db: Db): Promise<SeedCounts> {
  const row = await db.one<{
    profiles: number;
    songs: number;
    likes: number;
    lists: number;
    public_lists: number;
    list_songs: number;
  }>(
    `SELECT
       (SELECT COUNT(*)::int FROM public.profiles) AS profiles,
       (SELECT COUNT(*)::int FROM public.songs) AS songs,
       (SELECT COUNT(*)::int FROM public.likes) AS likes,
       (SELECT COUNT(*)::int FROM public.lists) AS lists,
       (SELECT COUNT(*)::int FROM public.lists WHERE is_public = true) AS public_lists,
       (SELECT COUNT(*)::int FROM public.list_songs) AS list_songs`,
  );
  return {
    profiles: Number(row?.profiles ?? 0),
    songs: Number(row?.songs ?? 0),
    likes: Number(row?.likes ?? 0),
    lists: Number(row?.lists ?? 0),
    publicLists: Number(row?.public_lists ?? 0),
    listSongs: Number(row?.list_songs ?? 0),
  };
}
