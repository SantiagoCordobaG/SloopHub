import type { SloopSection, SloopTrack } from './sloopsong';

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

export type Genre = (typeof GENRES)[number];

export interface Creator {
  username: string;
  displayName: string;
  avatarSeed: string;
}

export interface SongSummary {
  id: string;
  slug: string;
  title: string;
  genre: string;
  bpm: number;
  key: string;
  durationSec: number;
  firmware: string;
  coverUrl: string | null;
  audioUrl: string | null;
  hasAudio: boolean;
  likes: number;
  createdAt: string;
  tags: string[];
  creator: Creator;
}

export interface SongDetail extends SongSummary {
  description: string;
  sections: SloopSection[];
  tracks: SloopTrack[];
  patternLength: number;
  formatVersion: number;
  downloadUrl: string;
  creatorTotalLikes: number;
  creatorSongCount: number;
  publicLists: { id: string; name: string }[];
}

export interface ListInfo {
  id: string;
  name: string;
  description: string;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
  username: string;
  displayName: string;
  avatarSeed: string;
  songCount: number;
  covers: string[];
}

export interface ListDetail {
  list: ListInfo;
  songs: SongSummary[];
}

export interface ProfileInfo {
  username: string;
  displayName: string;
  avatarSeed: string;
  bio: string;
  createdAt: string;
  totalLikes: number;
  songCount: number;
}

export interface ProfileDetail {
  user: ProfileInfo;
  songs: SongSummary[];
  lists: ListInfo[];
}

export interface SongFilters {
  q?: string;
  genre?: string;
  bpmMin?: number;
  bpmMax?: number;
  firmware?: string;
  hasAudio?: boolean;
  sort?: 'popular' | 'newest';
  limit?: number;
  offset?: number;
}

export interface SongListResult {
  items: SongSummary[];
  total: number;
  genres: string[];
  firmwares: string[];
}

export interface ExploreCreator extends Creator {
  totalLikes: number;
  songCount: number;
}

export interface ExploreData {
  trending: SongSummary[];
  newest: SongSummary[];
  genres: { name: string; count: number }[];
  creators: ExploreCreator[];
}

export interface LibraryFacets {
  genres: string[];
  firmwares: string[];
  bpmMin: number;
  bpmMax: number;
}
