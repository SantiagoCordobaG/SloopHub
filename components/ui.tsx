import Link from 'next/link';
import type { ReactNode } from 'react';

export function Icon({ name, size = 20, className = '' }: { name: string; size?: number; className?: string }) {
  return (
    <span
      className={`ico ${className}`.trim()}
      style={{ width: size, height: size, ['--ico' as string]: `url(/fukiai/icons/${name}.svg)` }}
      aria-hidden="true"
    />
  );
}

export function HeartIcon({ filled = false, size = 20 }: { filled?: boolean; size?: number }) {
  return (
    <svg
      className="heart"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M12 20.5 4.2 12.9a4.8 4.8 0 0 1 0-6.9 4.9 4.9 0 0 1 6.9 0l.9.9.9-.9a4.9 4.9 0 0 1 6.9 0 4.8 4.8 0 0 1 0 6.9Z" />
    </svg>
  );
}

const AVATAR_PALETTES: [string, string, string][] = [
  ['#2bff88', '#07160d', '#0e3a22'],
  ['#3d9bff', '#06111e', '#0f2a4d'],
  ['#ffd23f', '#1a1405', '#3a2e0a'],
  ['#ff7a2f', '#1c0d05', '#3d1e0c'],
  ['#ff4fb8', '#1c0714', '#3d0f2c'],
  ['#a78bfa', '#100b1f', '#261b4a'],
  ['#7dd3fc', '#06161d', '#0f3445'],
];

function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

export function Avatar({
  seed,
  username,
  size = 32,
  alt,
}: {
  seed?: string;
  username?: string;
  size?: number;
  alt?: string;
}) {
  const key = seed || username || 'sloophub';
  const hash = hashString(key);
  const palette = AVATAR_PALETTES[hash % AVATAR_PALETTES.length]!;
  const accent = palette[0];
  const bg = palette[1];
  const dim = palette[2];
  const cells: ReactNode[] = [];
  let bits = hash ^ 0x9e3779b9;
  for (let y = 0; y < 5; y++) {
    for (let x = 0; x < 3; x++) {
      bits = (Math.imul(bits, 1664525) + 1013904223) >>> 0;
      const value = (bits >>> 16) % 4;
      if (value === 0) continue;
      const fill = value === 1 ? dim : accent;
      cells.push(<rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={fill} />);
      if (x < 2) cells.push(<rect key={`${x}-${y}-m`} x={4 - x} y={y} width="1" height="1" fill={fill} />);
    }
  }
  return (
    <svg
      className="avatar"
      width={size}
      height={size}
      viewBox="0 0 5 5"
      shapeRendering="crispEdges"
      role={alt ? 'img' : undefined}
      aria-label={alt}
      aria-hidden={alt ? undefined : true}
    >
      <rect x="0" y="0" width="5" height="5" fill={bg} />
      {cells}
      <rect x="0.5" y="0.5" width="4" height="4" fill="none" stroke={accent} strokeWidth="0.35" />
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className={`logo ${compact ? 'logo--compact' : ''}`} aria-label="SloopHub, ir al inicio">
      <svg className="logo__mark" width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
        <rect x="0.5" y="0.5" width="33" height="33" fill="#0a0e0b" stroke="#263029" />
        <rect x="5" y="16" width="4" height="12" fill="#2bff88" />
        <rect x="5" y="10" width="4" height="4" fill="#ffd23f" />
        <rect x="12" y="6" width="4" height="22" fill="#ffd23f" />
        <rect x="12" y="10" width="4" height="4" fill="#ff7a2f" />
        <rect x="19" y="19" width="4" height="9" fill="#ff7a2f" />
        <rect x="19" y="13" width="4" height="4" fill="#2bff88" />
        <rect x="26" y="9" width="4" height="19" fill="#2bff88" />
        <rect x="26" y="22" width="4" height="6" fill="#ff7a2f" />
      </svg>
      <span className="logo__text">
        <span className="logo__word">
          Sloop<span className="logo__hub">Hub</span>
        </span>
        {!compact && <span className="logo__sub">SLOOP FM1 COMMUNITY LIBRARY</span>}
      </span>
    </Link>
  );
}

export function SectionTitle({
  title,
  href,
  linkLabel = 'VER TODO',
  id,
}: {
  title: string;
  href?: string;
  linkLabel?: string;
  id?: string;
}) {
  return (
    <div className="section-title">
      <h2 id={id}>{title}</h2>
      {href && (
        <Link className="section-title__more" href={href}>
          {linkLabel} <span aria-hidden="true">→</span>
        </Link>
      )}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <span className={`skeleton ${className}`.trim()} aria-hidden="true" />;
}

export function CardSkeleton() {
  return (
    <div className="card card--skeleton" aria-hidden="true">
      <Skeleton className="skeleton--cover" />
      <Skeleton className="skeleton--line" />
      <Skeleton className="skeleton--line skeleton--short" />
    </div>
  );
}

export function ErrorPanel({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="state-panel state-panel--error" role="alert">
      <Icon name="warning" size={28} />
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="btn btn--outline" onClick={onRetry}>
          Reintentar
        </button>
      )}
    </div>
  );
}

export function EmptyPanel({
  icon = 'search',
  title,
  text,
  children,
}: {
  icon?: string;
  title: string;
  text?: string;
  children?: ReactNode;
}) {
  return (
    <div className="state-panel">
      <Icon name={icon} size={32} />
      <p className="state-panel__title">{title}</p>
      {text && <p className="state-panel__text">{text}</p>}
      {children}
    </div>
  );
}
