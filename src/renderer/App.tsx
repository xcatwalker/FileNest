import {
  Archive,
  Boxes,
  ChevronRight,
  Columns3,
  File,
  Folder,
  FolderPlus,
  Grid2X2,
  HardDrive,
  Info,
  List,
  MoreHorizontal,
  PanelRightClose,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Tags,
  Trash2
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { FileItem, Space, SpaceType, Tag, ViewMode } from "../shared/types";

const demoTags: Tag[] = [
  { id: 1, name: "电影", color: "#8bd3ff", createdAt: new Date().toISOString() },
  { id: 2, name: "音乐", color: "#ffd166", createdAt: new Date().toISOString() },
  { id: 3, name: "已看", color: "#8ce99a", createdAt: new Date().toISOString() },
  { id: 4, name: "待整理", color: "#ff9f9f", createdAt: new Date().toISOString() }
];

const demoSpaces: Space[] = [
  { id: 1, name: "个人媒体库", type: "management", folderPaths: [], viewMode: "list" },
  { id: 2, name: "已看电影", type: "smart", folderPaths: [], viewMode: "grid", rule: { logic: "AND", tagIds: [1, 3] } }
];

const demoFiles: FileItem[] = [
  {
    id: 1,
    name: "Blade Runner 2049.mkv",
    path: "D:\\Media\\Movies\\Blade Runner 2049.mkv",
    extension: "mkv",
    size: 18_900_000_000,
    modifiedAt: "2026-05-18T09:30:00.000Z",
    kind: "file",
    notes: "待补导演剪辑版字幕。",
    tags: [demoTags[0], demoTags[3]]
  },
  {
    id: 2,
    name: "Soundtracks",
    path: "D:\\Media\\Music\\Soundtracks",
    extension: "folder",
    size: 0,
    modifiedAt: "2026-05-20T11:00:00.000Z",
    kind: "folder",
    notes: "",
    tags: [demoTags[1]]
  },
  {
    id: 3,
    name: "Arrival.zh.ass",
    path: "D:\\Media\\Movies\\Arrival.zh.ass",
    extension: "ass",
    size: 210_000,
    modifiedAt: "2026-05-22T14:12:00.000Z",
    kind: "file",
    notes: "与 Arrival 原片关联。",
    tags: [demoTags[0]]
  }
];

function getApi() {
  return window.fileNest;
}

function formatSize(bytes: number) {
  if (bytes === 0) return "-";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** index).toFixed(index < 2 ? 0 : 1)} ${units[index]}`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function fileTypeLabel(item: FileItem) {
  if (item.kind === "folder") return "文件夹";
  return item.extension ? item.extension.toUpperCase() : "文件";
}

export function App() {
  const [spaces, setSpaces] = useState<Space[]>(demoSpaces);
  const [tags, setTags] = useState<Tag[]>(demoTags);
  const [files, setFiles] = useState<FileItem[]>(demoFiles);
  const [activeSpaceId, setActiveSpaceId] = useState(1);
  const [selectedPaths, setSelectedPaths] = useState<string[]>([demoFiles[0].path]);
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [currentFolder, setCurrentFolder] = useState<string | undefined>();
  const [noteDraft, setNoteDraft] = useState("");

  const activeSpace = spaces.find((space) => space.id === activeSpaceId) ?? spaces[0];
  const selectedFile = files.find((file) => file.path === selectedPaths[0]);

  useEffect(() => {
    const api = getApi();
    if (!api) return;

    Promise.all([api.spaces.list(), api.tags.list()])
      .then(([nextSpaces, nextTags]) => {
        setSpaces(nextSpaces);
        setTags(nextTags);
        if (nextSpaces[0]) {
          setActiveSpaceId(nextSpaces[0].id);
          setViewMode(nextSpaces[0].viewMode);
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!activeSpace) return;
    setViewMode(activeSpace.viewMode);
    setCurrentFolder(undefined);
    refreshFiles(activeSpace.id);
  }, [activeSpaceId]);

  useEffect(() => {
    setNoteDraft(selectedFile?.notes ?? "");
  }, [selectedFile?.path]);

  const filteredFiles = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return files;

    const tagQueries = normalized
      .split(/\s+/)
      .filter((part) => part.startsWith("#"))
      .map((part) => part.slice(1));
    const textQuery = normalized
      .split(/\s+/)
      .filter((part) => !part.startsWith("#"))
      .join(" ");

    return files.filter((file) => {
      const textMatch =
        !textQuery ||
        file.name.toLowerCase().includes(textQuery) ||
        file.notes.toLowerCase().includes(textQuery);
      const tagMatch =
        tagQueries.length === 0 ||
        tagQueries.some((tagName) => file.tags.some((tag) => tag.name.toLowerCase() === tagName));
      return textMatch && tagMatch;
    });
  }, [files, query]);

  async function refreshFiles(spaceId = activeSpaceId, folderPath = currentFolder) {
    const api = getApi();
    const space = spaces.find((item) => item.id === spaceId);
    if (!space) return;
    if (!api || space.folderPaths.length === 0) {
      if (space.type === "management" && space.folderPaths.length === 0) setFiles(demoFiles);
      return;
    }

    const nextFiles = await api.spaces.getFiles({ spaceId, folderPath });
    setFiles(nextFiles.length ? nextFiles : []);
    setSelectedPaths(nextFiles[0] ? [nextFiles[0].path] : []);
  }

  async function addFolderToSpace() {
    const api = getApi();
    if (!api || !activeSpace || activeSpace.type !== "management") return;

    const folderPaths = await api.dialogs.selectFolder();
    if (folderPaths.length === 0) return;

    for (const folderPath of folderPaths) {
      await api.spaces.addFolder({ spaceId: activeSpace.id, folderPath });
    }
    const nextSpaces = await api.spaces.list();
    setSpaces(nextSpaces);
    await refreshFiles(activeSpace.id);
  }

  async function createSpace(type: SpaceType) {
    const api = getApi();
    const name = type === "management" ? "新管理空间" : "新智能空间";
    if (!api) {
      const space: Space = {
        id: Date.now(),
        name,
        type,
        folderPaths: [],
        viewMode: type === "management" ? "list" : "grid",
        rule: type === "smart" ? { logic: "OR", tagIds: [] } : undefined
      };
      setSpaces((current) => [...current, space]);
      setActiveSpaceId(space.id);
      return;
    }

    const space = await api.spaces.create({ name, type });
    setSpaces(await api.spaces.list());
    setActiveSpaceId(space.id);
  }

  async function openFile(file: FileItem) {
    if (file.kind === "folder") {
      setCurrentFolder(file.path);
      await refreshFiles(activeSpaceId, file.path);
      return;
    }
    await getApi()?.files.open({ path: file.path });
  }

  async function saveNote() {
    if (!selectedFile) return;
    await getApi()?.files.updateNote({ path: selectedFile.path, notes: noteDraft });
    setFiles((current) =>
      current.map((file) => (file.path === selectedFile.path ? { ...file, notes: noteDraft } : file))
    );
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <Boxes size={18} />
          </div>
          <div>
            <strong>FileNest</strong>
            <span>local library</span>
          </div>
        </div>

        <section className="sidebar-section">
          <div className="section-title">
            <span>虚拟空间</span>
            <div className="mini-actions">
              <button title="新建管理空间" onClick={() => createSpace("management")}>
                <Plus size={14} />
              </button>
              <button title="新建智能空间" onClick={() => createSpace("smart")}>
                <Sparkles size={14} />
              </button>
            </div>
          </div>
          <div className="space-list">
            {spaces.map((space) => (
              <button
                key={space.id}
                className={`space-item ${space.id === activeSpaceId ? "active" : ""}`}
                onClick={() => setActiveSpaceId(space.id)}
              >
                {space.type === "management" ? <HardDrive size={16} /> : <Sparkles size={16} />}
                <span>{space.name}</span>
                <small>{space.type === "management" ? "管理" : "智能"}</small>
              </button>
            ))}
          </div>
        </section>

        <section className="sidebar-section grow">
          <div className="section-title">
            <span>标签</span>
            <button title="新建标签">
              <Plus size={14} />
            </button>
          </div>
          <div className="tag-search">
            <Search size={14} />
            <input placeholder="搜索标签" />
          </div>
          <div className="tag-list">
            {tags.map((tag) => (
              <button key={tag.id} className="tag-pill">
                <span style={{ background: tag.color }} />
                {tag.name}
              </button>
            ))}
          </div>
        </section>

        <section className="collection-box">
          <div>
            <Archive size={16} />
            <span>当前空间收集箱</span>
          </div>
          <strong>{selectedPaths.length}</strong>
        </section>
      </aside>

      <section className="workspace">
        <header className="toolbar">
          <div className="breadcrumbs">
            <span>{activeSpace?.name}</span>
            {currentFolder ? (
              <>
                <ChevronRight size={14} />
                <button onClick={() => refreshFiles(activeSpaceId)}>{currentFolder}</button>
              </>
            ) : null}
          </div>

          <div className="toolbar-center">
            <div className="view-switcher">
              <button className={viewMode === "grid" ? "active" : ""} onClick={() => setViewMode("grid")} title="图标网格">
                <Grid2X2 size={16} />
              </button>
              <button className={viewMode === "list" ? "active" : ""} onClick={() => setViewMode("list")} title="详细列表">
                <List size={16} />
              </button>
              <button className={viewMode === "cover" ? "active" : ""} onClick={() => setViewMode("cover")} title="封面流">
                <Columns3 size={16} />
              </button>
            </div>
            <label className="search-box">
              <Search size={16} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索文件、备注或 #标签" />
            </label>
          </div>

          <div className="toolbar-actions">
            <button onClick={addFolderToSpace} title="添加文件夹">
              <FolderPlus size={16} />
            </button>
            <button onClick={() => refreshFiles()} title="刷新">
              <RefreshCw size={16} />
            </button>
            <button onClick={() => setRightPanelOpen((value) => !value)} title="属性面板">
              <PanelRightClose size={16} />
            </button>
          </div>
        </header>

        <div className="content-area">
          <section className={`file-area ${rightPanelOpen ? "" : "wide"}`}>
            {activeSpace?.type === "smart" ? <SmartSpaceBanner space={activeSpace} tags={tags} /> : null}
            {activeSpace?.type === "management" && activeSpace.folderPaths.length === 0 && getApi() ? (
              <EmptyState onAddFolder={addFolderToSpace} />
            ) : (
              <FileBrowser
                files={filteredFiles}
                selectedPaths={selectedPaths}
                viewMode={viewMode}
                onSelect={(file, additive) => {
                  setSelectedPaths((current) =>
                    additive
                      ? current.includes(file.path)
                        ? current.filter((pathName) => pathName !== file.path)
                        : [...current, file.path]
                      : [file.path]
                  );
                }}
                onOpen={openFile}
              />
            )}
          </section>

          {rightPanelOpen ? (
            <aside className="inspector">
              <div className="inspector-title">
                <Info size={16} />
                <span>属性</span>
                <button title="更多操作">
                  <MoreHorizontal size={16} />
                </button>
              </div>
              {selectedFile ? (
                <FileInspector file={selectedFile} noteDraft={noteDraft} setNoteDraft={setNoteDraft} onSaveNote={saveNote} />
              ) : (
                <div className="empty-inspector">选择一个文件查看详情</div>
              )}
            </aside>
          ) : null}
        </div>

        <footer className="statusbar">
          <span>{filteredFiles.length} 个条目</span>
          <span>已选 {selectedPaths.length}</span>
          <span>{activeSpace?.folderPaths.join("  |  ") || "尚未绑定文件夹"}</span>
        </footer>
      </section>
    </main>
  );
}

function EmptyState({ onAddFolder }: { onAddFolder: () => void }) {
  return (
    <div className="empty-state">
      <FolderPlus size={34} />
      <h2>添加第一个文件夹</h2>
      <p>管理型空间会聚合你选择的磁盘目录，并保留原始文件位置。</p>
      <button onClick={onAddFolder}>
        <FolderPlus size={16} />
        添加文件夹
      </button>
    </div>
  );
}

function SmartSpaceBanner({ space, tags }: { space: Space; tags: Tag[] }) {
  const names = space.rule?.tagIds
    .map((id) => tags.find((tag) => tag.id === id)?.name)
    .filter(Boolean)
    .join(space.rule?.logic === "AND" ? " 且 " : " 或 ");

  return (
    <div className="smart-banner">
      <Sparkles size={16} />
      <span>{names ? `规则：${names}` : "尚未配置规则"}</span>
      <button>编辑规则</button>
    </div>
  );
}

function FileBrowser({
  files,
  selectedPaths,
  viewMode,
  onSelect,
  onOpen
}: {
  files: FileItem[];
  selectedPaths: string[];
  viewMode: ViewMode;
  onSelect: (file: FileItem, additive: boolean) => void;
  onOpen: (file: FileItem) => void;
}) {
  if (viewMode === "list") {
    return (
      <div className="file-table">
        <div className="table-head">
          <span>名称</span>
          <span>标签</span>
          <span>大小</span>
          <span>修改日期</span>
          <span>备注</span>
        </div>
        <div className="table-body">
          {files.map((file) => (
            <button
              key={file.path}
              className={`table-row ${selectedPaths.includes(file.path) ? "selected" : ""}`}
              onClick={(event) => onSelect(file, event.metaKey || event.ctrlKey)}
              onDoubleClick={() => onOpen(file)}
            >
              <span className="name-cell">
                {file.kind === "folder" ? <Folder size={16} /> : <File size={16} />}
                <strong>{file.name}</strong>
              </span>
              <span className="tag-cell">
                {file.tags.slice(0, 3).map((tag) => (
                  <i key={tag.id} style={{ borderColor: tag.color }}>
                    {tag.name}
                  </i>
                ))}
              </span>
              <span>{formatSize(file.size)}</span>
              <span>{formatDate(file.modifiedAt)}</span>
              <span className="muted">{file.notes || "-"}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={viewMode === "cover" ? "cover-flow" : "file-grid"}>
      {files.map((file) => (
        <button
          key={file.path}
          className={`file-card ${selectedPaths.includes(file.path) ? "selected" : ""}`}
          onClick={(event) => onSelect(file, event.metaKey || event.ctrlKey)}
          onDoubleClick={() => onOpen(file)}
        >
          <div className="file-thumb">
            {file.kind === "folder" ? <Folder size={34} /> : <File size={34} />}
            <span>{fileTypeLabel(file)}</span>
          </div>
          <strong>{file.name}</strong>
          <small>{formatSize(file.size)} · {formatDate(file.modifiedAt)}</small>
        </button>
      ))}
    </div>
  );
}

function FileInspector({
  file,
  noteDraft,
  setNoteDraft,
  onSaveNote
}: {
  file: FileItem;
  noteDraft: string;
  setNoteDraft: (value: string) => void;
  onSaveNote: () => void;
}) {
  return (
    <div className="inspector-body">
      <div className="preview-tile">
        {file.kind === "folder" ? <Folder size={44} /> : <File size={44} />}
        <span>{fileTypeLabel(file)}</span>
      </div>
      <div className="detail-stack">
        <label>
          <span>文件名</span>
          <strong>{file.name}</strong>
        </label>
        <label>
          <span>路径</span>
          <p>{file.path}</p>
        </label>
        <div className="split-details">
          <label>
            <span>大小</span>
            <strong>{formatSize(file.size)}</strong>
          </label>
          <label>
            <span>修改日期</span>
            <strong>{formatDate(file.modifiedAt)}</strong>
          </label>
        </div>
      </div>

      <section className="inspector-section">
        <div className="inspector-subtitle">
          <Tags size={15} />
          <span>标签</span>
        </div>
        <div className="tag-list inline">
          {file.tags.length ? (
            file.tags.map((tag) => (
              <button key={tag.id} className="tag-pill">
                <span style={{ background: tag.color }} />
                {tag.name}
              </button>
            ))
          ) : (
            <small>尚未添加标签</small>
          )}
        </div>
      </section>

      <section className="inspector-section">
        <div className="inspector-subtitle">
          <List size={15} />
          <span>备注</span>
        </div>
        <textarea value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)} />
        <button className="primary-button" onClick={onSaveNote}>保存备注</button>
      </section>

      <section className="inspector-section relation-list">
        <div className="inspector-subtitle">
          <Archive size={15} />
          <span>关联文件</span>
        </div>
        <button>
          <Plus size={14} />
          建立关联
        </button>
      </section>

      <section className="danger-zone">
        <button>
          <Trash2 size={15} />
          删除到回收站
        </button>
      </section>
    </div>
  );
}
