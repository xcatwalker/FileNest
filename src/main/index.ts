import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";
import fs from "node:fs/promises";
import path from "node:path";
import type { FileItem, SpaceType } from "../shared/types";
import { initDatabase } from "./db/connection";
import * as repo from "./db/repository";

const isDev = !app.isPackaged;
let mainWindow: BrowserWindow | null = null;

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

/**
 * Scan a single directory from the filesystem, upsert to DB,
 * and return FileItem[] enriched with tags and notes.
 */
async function scanAndEnrich(folderPath: string): Promise<FileItem[]> {
  const entries = await fs.readdir(folderPath, { withFileTypes: true });

  const items = await Promise.all(
    entries
      .filter((entry) => !entry.name.startsWith("."))
      .map(async (entry) => {
        const absPath = path.join(folderPath, entry.name);
        const stats = await fs.stat(absPath);
        const isDir = stats.isDirectory();
        const ext = isDir ? "folder" : path.extname(absPath).replace(".", "").toLowerCase() || "file";

        // Upsert to DB so tags/notes persist across restarts
        repo.upsertFile(absPath, Number(stats.size), stats.mtime.toISOString());

        // Enrich with DB data (tags, notes)
        const dbRecord = repo.getFileByPath(absPath);

        return {
          id: dbRecord?.id ?? 0,
          name: path.basename(absPath),
          path: absPath,
          extension: ext,
          size: Number(stats.size),
          modifiedAt: stats.mtime.toISOString(),
          kind: isDir ? "folder" : "file",
          notes: dbRecord?.notes ?? "",
          tags: dbRecord?.tags ?? []
        } satisfies FileItem;
      })
  );

  // Folders first, then sort by name
  return items.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "folder" ? -1 : 1;
    return a.name.localeCompare(b.name, "zh-CN");
  });
}

function registerIpc() {
  ipcMain.handle("spaces:list", () => repo.listSpaces());

  ipcMain.handle(
    "spaces:create",
    (_event, payload: { name: string; type: SpaceType }) => {
      return repo.createSpace(payload.name, payload.type);
    }
  );

  ipcMain.handle(
    "spaces:add-folder",
    (_event, payload: { spaceId: number; folderPath: string }) => {
      repo.addFolderToSpace(payload.spaceId, payload.folderPath);
    }
  );

  ipcMain.handle(
    "spaces:get-files",
    async (_event, payload: { spaceId: number; folderPath?: string }) => {
      const allSpaces = repo.listSpaces();
      const space = allSpaces.find((s) => s.id === payload.spaceId);
      if (!space) return [];

      if (space.type === "smart") {
        return repo.getSmartSpaceFiles(payload.spaceId);
      }

      const targets = payload.folderPath
        ? [payload.folderPath]
        : space.folderPaths;

      const lists = await Promise.all(
        targets.map((folderPath) =>
          scanAndEnrich(folderPath).catch((err: unknown) => {
            console.error(`[FileNest] Scan failed: ${folderPath}`, err);
            return [];
          })
        )
      );
      return lists.flat();
    }
  );

  ipcMain.handle("tags:list", () => repo.listTags());

  ipcMain.handle("tags:create", (_event, payload: { name: string }) => {
    return repo.createTag(payload.name);
  });

  ipcMain.handle(
    "tags:rename",
    (_event, payload: { id: number; name: string }) => {
      return repo.renameTag(payload.id, payload.name);
    }
  );

  ipcMain.handle("tags:delete", (_event, payload: { id: number }) => {
    repo.deleteTag(payload.id);
  });

  ipcMain.handle(
    "tags:attach",
    (_event, payload: { filePaths: string[]; tagIds: number[] }) => {
      repo.attachTagsToFiles(payload.filePaths, payload.tagIds);
    }
  );

  ipcMain.handle(
    "tags:detach",
    (_event, payload: { filePaths: string[]; tagIds: number[] }) => {
      repo.detachTagsFromFiles(payload.filePaths, payload.tagIds);
    }
  );

  ipcMain.handle("file:open", (_event, payload: { path: string }) =>
    shell.openPath(payload.path)
  );

  ipcMain.handle("file:reveal", (_event, payload: { path: string }) =>
    shell.showItemInFolder(payload.path)
  );

  ipcMain.handle(
    "file:update-note",
    (_event, payload: { path: string; notes: string }) => {
      repo.updateFileNote(payload.path, payload.notes);
    }
  );

  ipcMain.handle("dialog:select-folder", async () => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      title: "选择要加入 FileNest 的文件夹",
      properties: ["openDirectory", "multiSelections"]
    });
    return result.canceled ? [] : result.filePaths;
  });
}

app.whenReady().then(() => {
  try {
    const userDataPath = app.getPath("userData");
    initDatabase(userDataPath);
  } catch (err) {
    console.error("[FileNest] Database initialization failed:", err);
  }

  registerIpc();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
