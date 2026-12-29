export function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatCount(n: number): string {
  return new Intl.NumberFormat('es-ES').format(n);
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
}

export const TRACK_COLORS: Record<string, string> = {
  azul: 'var(--blue)',
  verde: 'var(--green)',
  amarillo: 'var(--yellow)',
  naranja: 'var(--orange)',
};

export const SECTION_COLORS = ['var(--blue)', 'var(--green)', 'var(--yellow)', 'var(--orange)'];

export const GENRE_COLORS: Record<string, string> = {
  Techno: '#2bff88',
  Trance: '#3d9bff',
  Synthwave: '#ff4fb8',
  'Lo-Fi': '#ffd23f',
  House: '#ff7a2f',
  Ambient: '#7dd3fc',
  Progressive: '#a78bfa',
  Electro: '#ff9f43',
};

export function genreColor(genre: string): string {
  return GENRE_COLORS[genre] ?? 'var(--accent)';
}
