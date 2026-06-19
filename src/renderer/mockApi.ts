/**
 * Mock API for development without Electron.
 * Activated when window.fileNest is undefined (plain browser).
 * Stores data in localStorage so state survives page refreshes.
 */
import type { FileItem, FileNestApi, Space, SpaceType, Tag } from "../shared/types";

type Store = {
  spaces: Space[];
  tags: Tag[];
  fileNotes: Record<string, string>;
  fileTags: Record<string, number[]>;
};

let nextTagId = 3;

// ─── File tree for mock navigation ───────────────────────────
// Each entry: [name, path, isFolder, size?, modifiedDaysAgo?]

type MockEntry = [string, string, true, null, number] | [string, string, false, number, number];

const FILE_TREE: Record<string, MockEntry[]> = {
  "/Users/demo/Documents": [
    ["报告.docx", "/Users/demo/Documents/报告.docx", false, 245760, 2],
    ["照片集", "/Users/demo/Documents/照片集", true, null, 7],
    ["预算表.xlsx", "/Users/demo/Documents/预算表.xlsx", false, 102400, 14],
    ["项目计划", "/Users/demo/Documents/项目计划", true, null, 3],
    ["会议记录.md", "/Users/demo/Documents/会议记录.md", false, 4096, 1],
    ["合同", "/Users/demo/Documents/合同", true, null, 30],
    ["截图.png", "/Users/demo/Documents/截图.png", false, 1572864, 5]
  ],
  "/Users/demo/Documents/照片集": [
    ["2024旅行", "/Users/demo/Documents/照片集/2024旅行", true, null, 60],
    ["全家福.jpg", "/Users/demo/Documents/照片集/全家福.jpg", false, 3145728, 10],
    ["风景.png", "/Users/demo/Documents/照片集/风景.png", false, 2097152, 15],
    ["自拍.jpg", "/Users/demo/Documents/照片集/自拍.jpg", false, 1048576, 3]
  ],
  "/Users/demo/Documents/照片集/2024旅行": [
    ["北海道.jpg", "/Users/demo/Documents/照片集/2024旅行/北海道.jpg", false, 4194304, 90],
    ["东京.jpg", "/Users/demo/Documents/照片集/2024旅行/东京.jpg", false, 3670016, 85],
    ["京都.jpg", "/Users/demo/Documents/照片集/2024旅行/京都.jpg", false, 2831155, 80]
  ],
  "/Users/demo/Documents/项目计划": [
    ["架构设计.md", "/Users/demo/Documents/项目计划/架构设计.md", false, 8192, 5],
    ["需求文档.docx", "/Users/demo/Documents/项目计划/需求文档.docx", false, 512000, 12],
    ["时间线.xlsx", "/Users/demo/Documents/项目计划/时间线.xlsx", false, 65536, 6],
    ["原型", "/Users/demo/Documents/项目计划/原型", true, null, 8]
  ],
  "/Users/demo/Documents/项目计划/原型": [
    ["首页设计.fig", "/Users/demo/Documents/项目计划/原型/首页设计.fig", false, 1048576, 7],
    ["用户流程.png", "/Users/demo/Documents/项目计划/原型/用户流程.png", false, 524288, 9]
  ],
  "/Users/demo/Documents/合同": [
    ["保密协议.pdf", "/Users/demo/Documents/合同/保密协议.pdf", false, 204800, 45],
    ["劳务合同.pdf", "/Users/demo/Documents/合同/劳务合同.pdf", false, 307200, 60]
  ]
};

const DEFAULT_NOTES: Record<string, string> = {
  "/Users/demo/Documents/报告.docx": "2025 年度总结报告，需要在下周五前提交终版。",
  "/Users/demo/Documents/会议记录.md": "2025-06-17 周会记录\n- PC 端方案已敲定\n- 移动端预计 Q3 启动",
  "/Users/demo/Documents/项目计划/架构设计.md": "采用微服务架构，前端使用 React + Electron"
};

const DEFAULT_TAGS: Record<string, number[]> = {
  "/Users/demo/Documents/报告.docx": [1, 2],
  "/Users/demo/Documents/照片集": [3],
  "/Users/demo/Documents/项目计划/需求文档.docx": [1, 2],
  "/Users/demo/Documents/会议记录.md": [2]
};

function delay(ms: number = 0): Promise<void> {
  const t = ms || 80 + Math.random() * 120; // 80-200ms
  return new Promise((r) => setTimeout(r, t));
}

function defaultStore(): Store {
  return {
    spaces: [
      {
        id: 1,
        name: "我的资料库",
        type: "management" as const,
        folderPaths: ["/Users/demo/Documents"],
        viewMode: "list" as const
      },
      {
        id: 2,
        name: "按标签筛选",
        type: "smart" as const,
        folderPaths: [],
        viewMode: "list" as const,
        rule: { logic: "AND" as const, tagIds: [1] }
      }
    ],
    tags: [
      { id: 1, name: "重要", color: "#ffd166", createdAt: new Date().toISOString() },
      { id: 2, name: "工作", color: "#8bd3ff", createdAt: new Date().toISOString() },
      { id: 3, name: "个人", color: "#8ce99a", createdAt: new Date().toISOString() }
    ],
    fileNotes: { ...DEFAULT_NOTES },
    fileTags: { ...DEFAULT_TAGS }
  };
}

function loadStore(): Store {
  try {
    const raw = localStorage.getItem("filenest_mock");
    if (raw) {
      const parsed = JSON.parse(raw);
      // Ensure spaces have viewMode
      if (parsed.spaces) {
        parsed.spaces.forEach((sp: any) => { if (!sp.viewMode) sp.viewMode = "list"; });
      }
      return parsed;
    }
  } catch {
    /* ignore */
  }
  return defaultStore();
}

function saveStore(store: Store) {
  try {
    localStorage.setItem("filenest_mock", JSON.stringify(store));
  } catch {
    /* ignore */
  }
}

function getTagById(store: Store, id: number): Tag | undefined {
  return store.tags.find((t) => t.id === id);
}

function mapEntryToFileItem(store: Store, entry: MockEntry): FileItem {
  const [name, path, isFolder, size, daysAgo] = entry;
  const ext = isFolder ? "folder" : path.split(".").pop()?.toLowerCase() || "file";

  return {
    id: Math.abs(hashCode(path)),
    name,
    path,
    extension: ext,
    size: isFolder ? 0 : size,
    modifiedAt: new Date(Date.now() - daysAgo * 86400000).toISOString(),
    kind: isFolder ? "folder" : "file",
    notes: store.fileNotes[path] ?? "",
    tags: (store.fileTags[path] ?? []).map(
      (tid) => getTagById(store, tid)
    ).filter(Boolean) as Tag[]
  };
}

function hashCode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}

function getFilesForPath(store: Store, folderPath: string): FileItem[] {
  const entries = FILE_TREE[folderPath];
  if (!entries) return [];

  const items = entries.map((entry) => mapEntryToFileItem(store, entry));
  // Folders first, then sort by name
  return items.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "folder" ? -1 : 1;
    return a.name.localeCompare(b.name, "zh-CN");
  });
}

function getSmartSpaceFiles(store: Store, space: Space): FileItem[] {
  if (!space.rule || space.rule.tagIds.length === 0) return [];

  const allPaths = Object.keys(FILE_TREE).reduce<string[]>((paths, dir) => {
    FILE_TREE[dir].forEach((entry) => {
      if (!entry[2]) paths.push(entry[1] as string); // non-folder
    });
    return paths;
  }, []);

  return allPaths
    .filter((filePath) => {
      const fileTagIds = store.fileTags[filePath] ?? [];
      if (space.rule!.logic === "AND") {
        return space.rule!.tagIds.every((tid) => fileTagIds.includes(tid));
      }
      return space.rule!.tagIds.some((tid) => fileTagIds.includes(tid));
    })
    .map((path) => {
      for (const dir of Object.keys(FILE_TREE)) {
        const found = FILE_TREE[dir].find(
          (e) => e[1] === path
        );
        if (found) return mapEntryToFileItem(store, found);
      }
      return null;
    })
    .filter(Boolean) as FileItem[];
}

export function buildApi(): FileNestApi {
  if (window.fileNest) {
    return window.fileNest;
  }

  console.info("[MockApi] Electron API unavailable — using localStorage mock");

  const store = loadStore();

  return {
    spaces: {
      list: async () => {
        await delay();
        return loadStore().spaces;
      },
      create: async (payload: { name: string; type: SpaceType }) => {
        await delay();
        const s = loadStore();
        const space: Space = {
          id: Date.now(),
          name: payload.name || "未命名空间",
          type: payload.type,
          folderPaths: [],
          viewMode: "list"
        };
        if (payload.type === "smart") {
          space.rule = { logic: "AND", tagIds: [] };
        }
        s.spaces.push(space);
        saveStore(s);
        return space;
      },
      addFolder: async (payload: { spaceId: number; folderPath: string }) => {
        await delay();
        const s = loadStore();
        const sp = s.spaces.find((x) => x.id === payload.spaceId);
        if (sp && !sp.folderPaths.includes(payload.folderPath)) {
          sp.folderPaths.push(payload.folderPath);
        }
        saveStore(s);
      },
      getFiles: async (payload: { spaceId: number; folderPath?: string }) => {
        await delay();
        const s = loadStore();
        const space = s.spaces.find((sp) => sp.id === payload.spaceId);
        if (!space) return [];

        if (space.type === "smart") {
          return getSmartSpaceFiles(s, space);
        }

        const targetPath = payload.folderPath || space.folderPaths[0];
        if (!targetPath) return [];

        const files = getFilesForPath(s, targetPath);

        // Also scan subdirectories that exist in FILE_TREE but aren't at root level
        const subdirs = Object.keys(FILE_TREE).filter(
          (dir) => dir.startsWith(targetPath + "/") && dir !== targetPath
        );

        // If we're in a subdirectory not directly in FILE_TREE keys, check parent keys
        if (files.length === 0 && targetPath !== space.folderPaths[0]) {
          // Walk up to find the nearest parent
          let parent = targetPath;
          while (parent && parent !== space.folderPaths[0]) {
            parent = parent.substring(0, parent.lastIndexOf("/"));
            if (FILE_TREE[parent]) {
              return getFilesForPath(s, parent);
            }
          }
        }

        return files;
      }
    },
    tags: {
      list: async () => {
        await delay();
        return loadStore().tags;
      },
      create: async (payload: { name: string }) => {
        await delay();
        const s = loadStore();
        const existing = s.tags.find(
          (t) => t.name.toLowerCase() === payload.name.trim().toLowerCase()
        );
        if (existing) return existing;

        nextTagId++;
        const colors = [
          "#8bd3ff", "#ffd166", "#8ce99a", "#c8a2ff", "#ff9f9f", "#fbbf24", "#60a5fa"
        ];
        const tag: Tag = {
          id: nextTagId,
          name: payload.name.trim(),
          color: colors[nextTagId % colors.length],
          createdAt: new Date().toISOString()
        };
        s.tags.push(tag);
        saveStore(s);
        return tag;
      },
      rename: async (payload: { id: number; name: string }) => {
        await delay();
        const s = loadStore();
        const tag = s.tags.find((t) => t.id === payload.id);
        if (tag) tag.name = payload.name.trim();
        saveStore(s);
        return tag!;
      },
      delete: async (payload: { id: number }) => {
        await delay();
        const s = loadStore();
        s.tags = s.tags.filter((t) => t.id !== payload.id);
        for (const path of Object.keys(s.fileTags)) {
          s.fileTags[path] = s.fileTags[path].filter((id) => id !== payload.id);
        }
        saveStore(s);
      },
      attach: async (payload: { filePaths: string[]; tagIds: number[] }) => {
        await delay(50);
        const s = loadStore();
        for (const fp of payload.filePaths) {
          if (!s.fileTags[fp]) s.fileTags[fp] = [];
          for (const tid of payload.tagIds) {
            if (!s.fileTags[fp].includes(tid)) {
              s.fileTags[fp].push(tid);
            }
          }
        }
        saveStore(s);
      },
      detach: async (payload: { filePaths: string[]; tagIds: number[] }) => {
        await delay(50);
        const s = loadStore();
        for (const fp of payload.filePaths) {
          if (s.fileTags[fp]) {
            s.fileTags[fp] = s.fileTags[fp].filter(
              (id) => !payload.tagIds.includes(id)
            );
          }
        }
        saveStore(s);
      }
    },
    files: {
      open: async (payload: { path: string }) => {
        const ext = payload.path.split(".").pop()?.toLowerCase();
        const imageExts = ["jpg", "jpeg", "png", "gif", "webp", "svg"];
        if (ext && imageExts.includes(ext)) {
          window.open(payload.path, "_blank");
        } else {
          console.info("[Mock] 打开文件:", payload.path);
        }
      },
      reveal: async (payload: { path: string }) => {
        const dir = payload.path.substring(0, payload.path.lastIndexOf("/"));
        console.info("[Mock] 在文件夹中显示:", payload.path);
      },
      updateNote: async (payload: { path: string; notes: string }) => {
        await delay(50);
        const s = loadStore();
        s.fileNotes[payload.path] = payload.notes;
        saveStore(s);
      }
    },
    dialogs: {
      selectFolder: async () => {
        const input = prompt(
          "输入一个文件夹路径以添加到空间：\n（或留空使用默认路径）",
          "/Users/demo/Documents"
        );
        if (input === null) return [];
        return [input.trim() || "/Users/demo/Documents"];
      }
    }
  };
}
