import Database from "better-sqlite3";
import path from "node:path";
import fs from "node:fs";
import type { Database as DatabaseType } from "better-sqlite3";

let db: DatabaseType | null = null;

const SCHEMA = `
-- 虚拟空间
CREATE TABLE IF NOT EXISTS spaces (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('management', 'smart')),
  view_mode TEXT NOT NULL DEFAULT 'list' CHECK(view_mode IN ('list', 'grid', 'cover')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 管理型空间绑定的磁盘目录
CREATE TABLE IF NOT EXISTS space_folders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  space_id INTEGER NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  folder_path TEXT NOT NULL,
  UNIQUE(space_id, folder_path)
);

-- 智能空间的标签规则
CREATE TABLE IF NOT EXISTS space_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  space_id INTEGER NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  logic_operator TEXT NOT NULL CHECK(logic_operator IN ('AND', 'OR'))
);

-- 规则与标签的关联
CREATE TABLE IF NOT EXISTS space_rule_tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rule_id INTEGER NOT NULL REFERENCES space_rules(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  UNIQUE(rule_id, tag_id)
);

-- 各空间独立收集箱
CREATE TABLE IF NOT EXISTS space_collection (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  space_id INTEGER NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  file_id INTEGER NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  added_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(space_id, file_id)
);

-- 全局扁平标签
CREATE TABLE IF NOT EXISTS tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  color TEXT NOT NULL DEFAULT '#8bd3ff',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 文件记录
CREATE TABLE IF NOT EXISTS files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  path TEXT NOT NULL UNIQUE,
  size INTEGER NOT NULL DEFAULT 0,
  modified_at TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 文件与标签的多对多关联
CREATE TABLE IF NOT EXISTS file_tags (
  file_id INTEGER NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (file_id, tag_id)
);

-- 文件间的关联
CREATE TABLE IF NOT EXISTS file_relations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  file_id_1 INTEGER NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  file_id_2 INTEGER NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  relation_type TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 自定义封面
CREATE TABLE IF NOT EXISTS file_covers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  file_id INTEGER NOT NULL UNIQUE REFERENCES files(id) ON DELETE CASCADE,
  cover_path TEXT NOT NULL
);

-- 索引
CREATE UNIQUE INDEX IF NOT EXISTS idx_files_path ON files(path);
CREATE INDEX IF NOT EXISTS idx_file_tags_tag ON file_tags(tag_id);
CREATE INDEX IF NOT EXISTS idx_file_tags_file ON file_tags(file_id);
CREATE INDEX IF NOT EXISTS idx_space_folders_space ON space_folders(space_id);
CREATE INDEX IF NOT EXISTS idx_space_rules_space ON space_rules(space_id);
CREATE INDEX IF NOT EXISTS idx_file_relations_file1 ON file_relations(file_id_1);
CREATE INDEX IF NOT EXISTS idx_file_relations_file2 ON file_relations(file_id_2);
CREATE INDEX IF NOT EXISTS idx_space_collection_space ON space_collection(space_id);
`;

export function initDatabase(userDataPath: string): DatabaseType {
  if (db) return db;

  const dbDir = path.join(userDataPath, "FileNest");
  fs.mkdirSync(dbDir, { recursive: true });

  const dbPath = path.join(dbDir, "data.db");
  db = new Database(dbPath);

  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  db.exec(SCHEMA);

  console.log(`[FileNest] Database initialized at ${dbPath}`);
  return db;
}

export function getDatabase(): DatabaseType {
  if (!db) {
    throw new Error("Database not initialized. Call initDatabase() first.");
  }
  return db;
}

export function closeDatabase(): void {
  if (db) {
    db.close();
    db = null;
  }
}
