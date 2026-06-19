import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";
import fs from "node:fs/promises";
import path from "node:path";
import type { FileItem, Space, SpaceType, Tag } from "../shared/types";

const isDev = !app.isPackaged;

let mainWindow: BrowserWindow | null = null;
let nextSpaceId = 3;
let nextTagId = 5;
let nextFileId = 1000;

const tags: Tag[] = [
  { id: 1, name: "电影", color: "#8bd3ff", createdAt: new Date().toISOString() },
  { id: 2, name: "音乐", color: "#ffd166", createdAt: new Date().toISOString() },
  { id: 3, name: "已看", color: "#8ce99a", createdAt: new Date().toISOString() },
  { id: 4, name: "待整理", color: "#ff9f9f", createdAt: new Date().toISOString() }
];

const spaces: Space[] = [
  {
    id: 1,
    name: "个人媒体库",
    type: "management",
    folderPaths: [],
    viewMode: "list"
  },
  {
    id: 2,
    name: "已看电影",
    type: "smart",
    folderPaths: [],
    viewMode: "grid",
    rule: { logic: "AND", tagIds: [1, 3] }
  }
];

const fileNotes = new Map<string, string>();
const fileTags = new Map<string, Set<number>>();

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 820,
    minWidth: 1080,
    minHeight: 680,
    title: "FileNest",
    backgroundColor: "#101113",
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  if (isDev) {
    mainWindow.loadURL("http://127.0.0.1:5173");
  } else {
    mainWindow.loadFile(path.join(__dirname, "../renderer/index.html"));
  }
}

function toFileItem(filePath: string, stats: Awaited<ReturnType<typeof fs.stat>>): FileItem {
  const ext = path.extname(filePath).replace(".", "").toLowerCase();
  const tagIds = fileTags.get(filePath) ?? new Set<number>();

  return {
    id: nextFileId++,
    name: path.basename(filePath),
    path: filePath,
    extension: stats.isDirectory() ? "folder" : ext || "file",
    size: Number(stats.size),
    modifiedAt: stats.mtime.toISOString(),
    kind: stats.isDirectory() ? "folder" : "file",
    notes: fileNotes.get(filePath) ?? "",
    tags: tags.filter((tag) => tagIds.has(tag.id))
  };
}

async function listFolder(folderPath: string): Promise<FileItem[]> {
  const entries = await fs.readdir(folderPath, { withFileTypes: true });
  const items = await Promise.all(
    entries
      .filter((entry) => !entry.name.startsWith("."))
      .map(async (entry) => {
        const filePath = path.join(folderPath, entry.name);
        const stats = await fs.stat(filePath);
        return toFileItem(filePath, stats);
      })
  );

  return items.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "folder" ? -1 : 1;
    return a.name.localeCompare(b.name, "zh-CN");
  });
}

function createSpace(name: string, type: SpaceType): Space {
  const space: Space = {
    id: nextSpaceId++,
    name,
    type,
    folderPaths: [],
    viewMode: type === "management" ? "list" : "grid",
    rule: type === "smart" ? { logic: "OR", tagIds: [] } : undefined
  };
  spaces.push(space);
  return space;
}

function registerIpc() {
  ipcMain.handle("spaces:list", () => spaces);

  ipcMain.handle("spaces:create", (_event, payload: { name: string; type: SpaceType }) => {
    return createSpace(payload.name.trim() || "未命名空间", payload.type);
  });

  ipcMain.handle("spaces:add-folder", (_event, payload: { spaceId: number; folderPath: string }) => {
    const space = spaces.find((item) => item.id === payload.spaceId);
    if (!space || space.type !== "management") return;
    if (!space.folderPaths.includes(payload.folderPath)) {
      space.folderPaths.push(payload.folderPath);
    }
  });

  ipcMain.handle("spaces:get-files", async (_event, payload: { spaceId: number; folderPath?: string }) => {
    const space = spaces.find((item) => item.id === payload.spaceId);
    if (!space) return [];
    if (space.type === "smart") {
      return [];
    }

    const targets = payload.folderPath ? [payload.folderPath] : space.folderPaths;
    const lists = await Promise.all(targets.map((folderPath) => listFolder(folderPath).catch(() => [])));
    return lists.flat();
  });

  ipcMain.handle("tags:list", () => tags);

  ipcMain.handle("tags:create", (_event, payload: { name: string }) => {
    const existing = tags.find((tag) => tag.name === payload.name.trim());
    if (existing) return existing;

    const tag: Tag = {
      id: nextTagId++,
      name: payload.name.trim(),
      color: ["#8bd3ff", "#ffd166", "#8ce99a", "#c8a2ff", "#ff9f9f"][nextTagId % 5],
      createdAt: new Date().toISOString()
    };
    tags.push(tag);
    return tag;
  });

  ipcMain.handle("tags:attach", (_event, payload: { filePaths: string[]; tagIds: number[] }) => {
    payload.filePaths.forEach((filePath) => {
      const current = fileTags.get(filePath) ?? new Set<number>();
      payload.tagIds.forEach((tagId) => current.add(tagId));
      fileTags.set(filePath, current);
    });
  });

  ipcMain.handle("file:open", (_event, payload: { path: string }) => shell.openPath(payload.path));
  ipcMain.handle("file:reveal", (_event, payload: { path: string }) => shell.showItemInFolder(payload.path));
  ipcMain.handle("file:update-note", (_event, payload: { path: string; notes: string }) => {
    fileNotes.set(payload.path, payload.notes);
  });

  ipcMain.handle("dialog:select-folder", async () => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      title: "选择要加入 FileNest 的文件夹",
      properties: ["openDirectory", "multiSelections"]
    });
    return result.canceled ? [] : result.filePaths;
  });
}

app.whenReady().then(() => {
  registerIpc();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
