import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** Sube desde el módulo actual hasta la raíz del repo (contiene package.json y public/). */
export function findRepoRoot(start: string = HERE): string {
  let dir = path.resolve(start);
  for (let i = 0; i < 8; i++) {
    if (fs.existsSync(path.join(dir, 'package.json')) && fs.existsSync(path.join(dir, 'public'))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

export interface AppConfig {
  port: number;
  dataDir: string;
  publicDir: string;
  clientDir: string;
  uploadDir: string;
  dbPath: string;
  appOrigin: string | null;
  cookieSecure: boolean;
}

export interface ConfigOverrides {
  port?: number;
  dataDir?: string;
  publicDir?: string;
  clientDir?: string;
  appOrigin?: string | null;
  cookieSecure?: boolean;
}

function parseBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback;
  return value === '1' || value.toLowerCase() === 'true';
}

export function buildConfig(overrides: ConfigOverrides = {}): AppConfig {
  const root = findRepoRoot();
  const dataDir = path.resolve(overrides.dataDir ?? process.env.DATA_DIR ?? path.join(root, 'data'));
  const publicDir = path.resolve(overrides.publicDir ?? process.env.PUBLIC_DIR ?? path.join(root, 'public'));
  const clientDir = path.resolve(overrides.clientDir ?? process.env.CLIENT_DIR ?? path.join(root, 'dist', 'client'));
  const portRaw = overrides.port ?? Number(process.env.PORT ?? 3001);
  const port = Number.isInteger(portRaw) && portRaw > 0 && portRaw < 65536 ? portRaw : 3001;
  const envOrigin = process.env.APP_ORIGIN?.trim();
  const appOrigin =
    overrides.appOrigin !== undefined ? overrides.appOrigin : envOrigin ? envOrigin.replace(/\/+$/, '') : null;
  const cookieSecure = overrides.cookieSecure ?? parseBool(process.env.COOKIE_SECURE, false);
  return {
    port,
    dataDir,
    publicDir,
    clientDir,
    uploadDir: path.join(dataDir, 'uploads'),
    dbPath: path.join(dataDir, 'sloophub.db'),
    appOrigin: appOrigin || null,
    cookieSecure,
  };
}
