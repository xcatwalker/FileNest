import { getDatabase } from "./connection";
import path from "node:path";
import type {
  FileItem,
  Space,
  SpaceType,
  Tag,
  ViewMode,
  SmartSpaceRule,
} from "../../shared/types";

// ─── Path Helpers ───────────────────────────────────────────────

export function normalizePath(input: string): string {
  return path.normalize(input).replace(/[/\\]+$/, "");
}

export function matchNormalizedPath(a: string, b: string): boolean {
  return normalizePath(a) === normalizePath(b);
}

// ─── Space Queries ───────────────────────────────────────────

function rowToSpace(db: ReturnType<typeof getDatabase>, row: any): Space {
  const folders = db
    .prepare("SELECT folder_path FROM space_folders WHERE space_id = ?")
    .all(row.id) as { folder_path: string }[];

  let rule: SmartSpaceRule | undefined;
  if (row.type === "smart") {
    rule = getSpaceRule(row.id);
  }

  return {
    id: row.id,
    name: row.name,
    type: row.type as SpaceType,
    folderPaths: folders.map((f) => f.folder_path),
    viewMode: row.view_mode as ViewMode,
    rule,
  };
}

function getSpaceRule(spaceId: number): SmartSpaceRule | undefined {
  const db = getDatabase();
  const ruleRow = db
    .prepare("SELECT id, logic_operator FROM space_rules WHERE space_id = ?")
    .get(spaceId) as { id: number; logic_operator: string } | undefined;

  if (!ruleRow) return undefined;

  const tagRows = db
    .prepare("SELECT tag_id FROM space_rule_tags WHERE rule_id = ?")
    .all(ruleRow.id) as { tag_id: number }[];

  return {
    logic: ruleRow.logic_operator as "AND" | "OR",
    tagIds: tagRows.map((r) => r.tag_id),
  };
}

export function listSpaces(): Space[] {
  const db = getDatabase();
  const rows = db.prepare("SELECT * FROM spaces ORDER BY id").all();
  return (rows as any[]).map((row) => rowToSpace(db, row));
}

export function createSpace(name: string, type: SpaceType): Space {
  const db = getDatabase();
  const trimmed = name.trim() || "未命名空间";
  const result = db
    .prepare("INSERT INTO spaces (name, type) VALUES (?, ?)")
    .run(trimmed, type);

  const space = db.prepare("SELECT * FROM spaces WHERE id = ?").get(result.lastInsertRowid) as any;
  return rowToSpace(db, space);
}

export function deleteSpace(id: number): void {
  const db = getDatabase();
  db.prepare("DELETE FROM spaces WHERE id = ?").run(id);
}

export function updateSpaceName(id: number, name: string): Space {
  const db = getDatabase();
  db
    .prepare("UPDATE spaces SET name = ?, updated_at = datetime('now') WHERE id = ?")
    .run(name.trim(), id);
  const row = db.prepare("SELECT * FROM spaces WHERE id = ?").get(id) as any;
  return rowToSpace(db, row);
}

export function addFolderToSpace(spaceId: number, folderPath: string): void {
  const db = getDatabase();
  const normalized = normalizePath(folderPath);
  db
    .prepare(
      "INSERT OR IGNORE INTO space_folders (space_id, folder_path) VALUES (?, ?)"
    )
    .run(spaceId, normalized);
}

export function removeFolderFromSpace(spaceId: number, folderPath: string): void {
  const db = getDatabase();
  const normalized = normalizePath(folderPath);
  db
    .prepare("DELETE FROM space_folders WHERE space_id = ? AND folder_path = ?")
    .run(spaceId, normalized);
}

export function setSpaceRule(spaceId: number, logic: "AND" | "OR", tagIds: number[]): void {
  const db = getDatabase();

  // Remove existing rules for this space
  const existingRules = db
    .prepare("SELECT id FROM space_rules WHERE space_id = ?")
    .all(spaceId) as { id: number }[];

  for (const rule of existingRules) {
    db.prepare("DELETE FROM space_rule_tags WHERE rule_id = ?").run(rule.id);
  }
  db.prepare("DELETE FROM space_rules WHERE space_id = ?").run(spaceId);

  if (tagIds.length === 0) return;

  const result = db
    .prepare("INSERT INTO space_rules (space_id, logic_operator) VALUES (?, ?)")
    .run(spaceId, logic);

  const ruleId = result.lastInsertRowid;
  const insertTag = db.prepare(
    "INSERT OR IGNORE INTO space_rule_tags (rule_id, tag_id) VALUES (?, ?)"
  );

  const insertMany = db.transaction((ids: number[]) => {
    for (const tagId of ids) {
      insertTag.run(ruleId, tagId);
    }
  });

  insertMany(tagIds);
}

export function getSpaceFolders(spaceId: number): string[] {
  const db = getDatabase();
  const rows = db
    .prepare("SELECT folder_path FROM space_folders WHERE space_id = ?")
    .all(spaceId) as { folder_path: string }[];
  return rows.map((r) => r.folder_path);
}

// ─── Tag Queries ──────────────────────────────────────────────

export function listTags(): Tag[] {
  const db = getDatabase();
  const rows = db.prepare("SELECT * FROM tags ORDER BY name").all();
  return (rows as any[]).map((row) => ({
    id: row.id,
    name: row.name,
    color: row.color,
    createdAt: row.created_at,
  }));
}

export function createTag(name: string): Tag {
  const db = getDatabase();
  const trimmed = name.trim();
  // Check existing
  const existing = db
    .prepare("SELECT * FROM tags WHERE name = ?")
    .get(trimmed) as any | undefined;
  if (existing) {
    return {
      id: existing.id,
      name: existing.name,
      color: existing.color,
      createdAt: existing.created_at,
    };
  }

  const colors = ["#8bd3ff", "#ffd166", "#8ce99a", "#c8a2ff", "#ff9f9f", "#fbbf24", "#60a5fa"];
  const color = colors[Math.abs(hashCode(trimmed)) % colors.length];

  const result = db
    .prepare("INSERT INTO tags (name, color) VALUES (?, ?)")
    .run(trimmed, color);

  return {
    id: result.lastInsertRowid as number,
    name: trimmed,
    color,
    createdAt: new Date().toISOString(),
  };
}

function hashCode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const chr = str.charCodeAt(i);
    hash = (hash << 5) - hash + chr;
    hash |= 0;
  }
  return hash;
}

export function renameTag(id: number, name: string): Tag {
  const db = getDatabase();
  const trimmed = name.trim();
  db
    .prepare("UPDATE tags SET name = ? WHERE id = ?")
    .run(trimmed, id);
  const row = db.prepare("SELECT * FROM tags WHERE id = ?").get(id) as any;
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    createdAt: row.created_at,
  };
}

export function deleteTag(id: number): void {
  const db = getDatabase();
  db.prepare("DELETE FROM tags WHERE id = ?").run(id);
}

export function attachTagsToFiles(
  filePaths: string[],
  tagIds: number[]
): void {
  const db = getDatabase();
  const getFileId = db.prepare("SELECT id FROM files WHERE path = ?");
  const insertFt = db.prepare(
    "INSERT OR IGNORE INTO file_tags (file_id, tag_id) VALUES (?, ?)"
  );

  const tx = db.transaction(() => {
    for (const filePath of filePaths) {
      const normalized = normalizePath(filePath);
      const fileRow = getFileId.get(normalized) as { id: number } | undefined;
      if (!fileRow) continue;
      for (const tagId of tagIds) {
        insertFt.run(fileRow.id, tagId);
      }
    }
  });

  tx();
}

export function detachTagsFromFiles(
  filePaths: string[],
  tagIds: number[]
): void {
  const db = getDatabase();
  const getFileId = db.prepare("SELECT id FROM files WHERE path = ?");
  const deleteFt = db.prepare(
    "DELETE FROM file_tags WHERE file_id = ? AND tag_id = ?"
  );

  const tx = db.transaction(() => {
    for (const filePath of filePaths) {
      const normalized = normalizePath(filePath);
      const fileRow = getFileId.get(normalized) as { id: number } | undefined;
      if (!fileRow) continue;
      for (const tagId of tagIds) {
        deleteFt.run(fileRow.id, tagId);
      }
    }
  });

  tx();
}

export function getFileTags(fileId: number): Tag[] {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT t.* FROM tags t
       JOIN file_tags ft ON t.id = ft.tag_id
       WHERE ft.file_id = ?
       ORDER BY t.name`
    )
    .all(fileId) as any[];
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    color: row.color,
    createdAt: row.created_at,
  }));
}

// ─── File Queries ─────────────────────────────────────────────

function rowToFileItem(row: any, db: ReturnType<typeof getDatabase>): FileItem {
  const ext = row.is_dir
    ? "folder"
    : path.extname(row.path).replace(".", "").toLowerCase() || "file";

  const tags = getFileTags(row.id);

  return {
    id: row.id,
    name: path.basename(row.path),
    path: row.path,
    extension: ext,
    size: row.size,
    modifiedAt: row.modified_at || new Date().toISOString(),
    kind: row.is_dir ? "folder" : "file",
    notes: row.notes || "",
    tags,
  };
}

export function upsertFile(
  filePath: string,
  size: number,
  modifiedAt: string
): number {
  const db = getDatabase();
  const normalized = normalizePath(filePath);

  const existing = db
    .prepare("SELECT id FROM files WHERE path = ?")
    .get(normalized) as { id: number } | undefined;

  if (existing) {
    db
      .prepare(
        "UPDATE files SET size = ?, modified_at = ?, updated_at = datetime('now') WHERE id = ?"
      )
      .run(size, modifiedAt, existing.id);
    return existing.id;
  }

  // Insert with is_dir marker stored as notes prefix? No - let's use a dedicated column.
  // Actually the schema doesn't have is_dir. Let me handle this differently.
  // We don't need is_dir in the DB - when we refresh files, we just scan the directory.
  // The is_dir info comes from the actual filesystem stat, not from the DB.
  // For files that exist in DB but not on disk, we'll mark them as missing during refresh.
  // For the upsert, we just store path, size, modified_at.
  const result = db
    .prepare("INSERT INTO files (path, size, modified_at) VALUES (?, ?, ?)")
    .run(normalized, size, modifiedAt);

  return result.lastInsertRowid as number;
}

export function getFileByPath(filePath: string): FileItem | null {
  const db = getDatabase();
  const normalized = normalizePath(filePath);
  const row = db
    .prepare("SELECT * FROM files WHERE path = ?")
    .get(normalized) as any | undefined;
  if (!row) return null;
  return rowToFileItem(row, db);
}

export function updateFileNote(filePath: string, notes: string): void {
  const db = getDatabase();
  const normalized = normalizePath(filePath);
  db
    .prepare("UPDATE files SET notes = ?, updated_at = datetime('now') WHERE path = ?")
    .run(notes, normalized);
}

export function getFilesByPaths(
  filePaths: string[]
): Map<string, FileItem> {
  const db = getDatabase();
  const map = new Map<string, FileItem>();

  const stmt = db.prepare("SELECT * FROM files WHERE path = ?");
  for (const fp of filePaths) {
    const normalized = normalizePath(fp);
    const row = stmt.get(normalized) as any | undefined;
    if (row) {
      map.set(normalized, rowToFileItem(row, db));
    }
  }

  return map;
}

// ─── Smart Space ──────────────────────────────────────────────

export function getSmartSpaceFiles(spaceId: number): FileItem[] {
  const db = getDatabase();
  const rule = getSpaceRule(spaceId);
  if (!rule || rule.tagIds.length === 0) return [];

  if (rule.logic === "AND") {
    // Must have ALL tags
    const rows = db
      .prepare(
        `SELECT f.* FROM files f
         JOIN file_tags ft ON f.id = ft.file_id
         WHERE ft.tag_id IN (${rule.tagIds.map(() => "?").join(",")})
         GROUP BY f.id
         HAVING COUNT(DISTINCT ft.tag_id) = ?`
      )
      .all(...rule.tagIds, rule.tagIds.length) as any[];

    return rows.map((row) => rowToFileItem(row, db));
  }

  // OR - have ANY of the tags
  const rows = db
    .prepare(
      `SELECT DISTINCT f.* FROM files f
       JOIN file_tags ft ON f.id = ft.file_id
       WHERE ft.tag_id IN (${rule.tagIds.map(() => "?").join(",")})`
    )
    .all(...rule.tagIds) as any[];

  return rows.map((row) => rowToFileItem(row, db));
}
