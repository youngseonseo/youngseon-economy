import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema";

/** DB 파일 위치. 기본 data/news.db (gitignore 처리됨) */
export const DB_PATH = process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "news.db");
const MIGRATIONS_DIR = path.join(process.cwd(), "drizzle");

type Db = BetterSQLite3Database<typeof schema>;

// dev 서버의 핫 리로드 때마다 새 연결이 생기지 않도록 전역에 보관
const globalForDb = globalThis as unknown as { __newsDb?: Db };

/** DB 연결을 열고, 처음이면 마이그레이션을 적용 */
export function getDb(): Db {
  if (globalForDb.__newsDb) return globalForDb.__newsDb;

  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const sqlite = new Database(DB_PATH);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("busy_timeout = 5000");

  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: MIGRATIONS_DIR });

  globalForDb.__newsDb = db;
  return db;
}

export { schema };
