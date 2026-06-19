import {
  Archive,
  ArrowUp,
  Boxes,
  ChevronRight,
  Columns3,
  File,
  Folder,
  FolderOpen,
  FolderPlus,
  Grid2X2,
  HardDrive,
  Info,
  List,
  Loader2,
  MoreHorizontal,
  PanelRightClose,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Tags,
  Trash2,
  X
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FileItem, Space, SpaceType, Tag, ViewMode } from "../shared/types";
import { buildApi } from "./mockApi";

function getApi() {
  return buildApi();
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
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [activeSpaceId, setActiveSpaceId] = useState(1);
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [currentFolder, setCurrentFolder] = useState<string | undefined>();
  const [tagSearchQuery, setTagSearchQuery] = useState("");
  const [showTagSelector, setShowTagSelector] = useState(false);
  const [batchTagMode, setBatchTagMode] = useState<"add" | "remove" | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const activeSpace = spaces.find((space) => space.id === activeSpaceId) ?? spaces[0];
  const selectedFile = files.find((file) => file.path === selectedPaths[0]);

  useEffect(() => {
    const api = getApi();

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

  const filteredTags = useMemo(() => {
    if (!tagSearchQuery.trim()) return tags;
    const q = tagSearchQuery.toLowerCase();
    return tags.filter((t) => t.name.toLowerCase().includes(q));
  }, [tags, tagSearchQuery]);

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
    if (!space || !api) return;

    setIsLoading(true);
    try {
      const nextFiles = await api.spaces.getFiles({ spaceId, folderPath });
      setFiles(nextFiles);
      setSelectedPaths(nextFiles.length > 0 ? [nextFiles[0].path] : []);
    } catch (err) {
      console.error("Failed to refresh files:", err);
    }
    setIsLoading(false);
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

  async function handleCreateTag() {
    const name = prompt("输入新标签名称：");
    if (!name?.trim()) return;
    await getApi()?.tags.create({ name: name.trim() });
    setTags(await getApi()!.tags.list());
  }

  async function handleRenameTag(tag: Tag) {
    const name = prompt("重命名标签：", tag.name);
    if (!name?.trim() || name.trim() === tag.name) return;
    await getApi()?.tags.rename({ id: tag.id, name: name.trim() });
    setTags(await getApi()!.tags.list());
  }

  async function handleDeleteTag(tag: Tag) {
    if (!confirm(`确定要删除标签「${tag.name}」？\n该操作会同时移除所有文件上的此标签。`)) return;
    await getApi()?.tags.delete({ id: tag.id });
    setTags(await getApi()!.tags.list());
    await refreshFiles();
  }

  async function handleToggleTag(tag: Tag) {
    if (selectedPaths.length === 0) return;

    const allHaveTag = selectedPaths.every((p) => {
      const f = files.find((file) => file.path === p);
      return f?.tags.some((t) => t.id === tag.id);
    });

    if (allHaveTag) {
      await getApi()?.tags.detach({ filePaths: selectedPaths, tagIds: [tag.id] });
    } else {
      await getApi()?.tags.attach({ filePaths: selectedPaths, tagIds: [tag.id] });
    }
    await refreshFiles();
  }

  async function handleInspectorAddTag(tagId: number) {
    if (!selectedFile) return;
    await getApi()?.tags.attach({ filePaths: [selectedFile.path], tagIds: [tagId] });
    setShowTagSelector(false);
    await refreshFiles();
  }

  async function handleInspectorRemoveTag(tagId: number) {
    if (!selectedFile) return;
    await getApi()?.tags.detach({ filePaths: [selectedFile.path], tagIds: [tagId] });
    await refreshFiles();
  }

  async function handleBatchTag(tagId: number) {
    if (selectedPaths.length === 0 || !batchTagMode) return;

    if (batchTagMode === "add") {
      await getApi()?.tags.attach({ filePaths: selectedPaths, tagIds: [tagId] });
    } else {
      await getApi()?.tags.detach({ filePaths: selectedPaths, tagIds: [tagId] });
    }
    setBatchTagMode(null);
    await refreshFiles();
  }

  function handleFileSelect(file: FileItem, additive: boolean) {
    setSelectedPaths((current) => {
      const next = additive
        ? current.includes(file.path)
          ? current.filter((pathName) => pathName !== file.path)
          : [...current, file.path]
        : [file.path];
      return next;
    });
    setBatchTagMode(null);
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
            <button title="新建标签" onClick={handleCreateTag}>
              <Plus size={14} />
            </button>
          </div>
          <div className="tag-search">
            <Search size={14} />
            <input
              placeholder="搜索标签"
              value={tagSearchQuery}
              onChange={(e) => setTagSearchQuery(e.target.value)}
            />
          </div>
          <div className="tag-list">
            {filteredTags.map((tag) => (
              <button
                key={tag.id}
                className={`tag-pill ${selectedPaths.length > 0 ? "interactive" : ""}`}
                onClick={() => {
                  if (batchTagMode) {
                    handleBatchTag(tag.id);
                  } else {
                    handleToggleTag(tag);
                  }
                }}
              >
                <span style={{ background: tag.color }} />
                <span className="tag-pill-name">{tag.name}</span>
                <span className="tag-pill-actions">
                  <span
                    className="tag-action"
                    title="重命名"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRenameTag(tag);
                    }}
                  >
                    <Pencil size={11} />
                  </span>
                  <span
                    className="tag-action delete"
                    title="删除"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteTag(tag);
                    }}
                  >
                    <X size={11} />
                  </span>
                </span>
              </button>
            ))}
          </div>
          {batchTagMode ? (
            <div className="sidebar-batch-hint">
              <Tags size={12} />
              <span>点击标签{batchTagMode === "add" ? "添加" : "移除"}</span>
              <button onClick={() => setBatchTagMode(null)}>取消</button>
            </div>
          ) : null}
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
            <button
              className="breadcrumb-root"
              onClick={() => {
                setCurrentFolder(undefined);
                refreshFiles(activeSpaceId);
              }}
            >
              {activeSpace?.name ?? "FileNest"}
            </button>
            {currentFolder
              ? (() => {
                  const segments = currentFolder.split("/").filter(Boolean);
                  let accumulated = "";
                  return (
                    <>
                      {segments.map((seg, index) => {
                        accumulated += (index === 0 ? "" : "/") + seg;
                        const isLast = index === segments.length - 1;
                        return (
                          <span key={accumulated} className="breadcrumb-segment">
                            <ChevronRight size={14} />
                            {isLast ? (
                              <span className="breadcrumb-current">{seg}</span>
                            ) : (
                              <button
                                onClick={() => {
                                  setCurrentFolder(accumulated);
                                  refreshFiles(activeSpaceId, accumulated);
                                }}
                              >
                                {seg}
                              </button>
                            )}
                          </span>
                        );
                      })}
                    </>
                  );
                })()
              : null}
            {currentFolder ? (
              <button
                className="breadcrumb-up"
                title="返回上级目录"
                onClick={() => {
                  const parent = currentFolder.split("/").slice(0, -1).join("/");
                  if (parent) {
                    setCurrentFolder(parent);
                    refreshFiles(activeSpaceId, parent);
                  } else {
                    setCurrentFolder(undefined);
                    refreshFiles(activeSpaceId);
                  }
                }}
              >
                <ArrowUp size={14} />
              </button>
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

        {selectedPaths.length > 1 ? (
          <div className="batch-bar">
            <span className="batch-count">已选 {selectedPaths.length} 个文件</span>
            <div className="batch-actions">
              <button
                className={batchTagMode === "add" ? "batch-active" : ""}
                onClick={() => setBatchTagMode(batchTagMode === "add" ? null : "add")}
              >
                <Plus size={14} />
                添加标签
              </button>
              <button
                className={batchTagMode === "remove" ? "batch-active" : ""}
                onClick={() => setBatchTagMode(batchTagMode === "remove" ? null : "remove")}
              >
                <X size={14} />
                移除标签
              </button>
              <button onClick={() => { setSelectedPaths([]); setBatchTagMode(null); }}>
                取消选择
              </button>
            </div>
          </div>
        ) : null}

        <div className="content-area">
          <section className={`file-area ${rightPanelOpen ? "" : "wide"}`}>
            {activeSpace?.type === "smart" ? <SmartSpaceBanner space={activeSpace} tags={tags} /> : null}
            {isLoading ? (
              <div className="loading-overlay">
                <Loader2 size={24} className="spin" />
                <span>扫描文件中...</span>
              </div>
            ) : null}
            {activeSpace?.type === "management" && activeSpace.folderPaths.length === 0 && getApi() ? (
              <EmptyState onAddFolder={addFolderToSpace} />
            ) : (
              <FileBrowser
                files={filteredFiles}
                selectedPaths={selectedPaths}
                viewMode={viewMode}
                onSelect={handleFileSelect}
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
                <FileInspector
                  file={selectedFile}
                  noteDraft={noteDraft}
                  setNoteDraft={setNoteDraft}
                  onSaveNote={saveNote}
                  tags={tags}
                  showTagSelector={showTagSelector}
                  setShowTagSelector={setShowTagSelector}
                  onAddTag={handleInspectorAddTag}
                  onRemoveTag={handleInspectorRemoveTag}
                  onReveal={() => getApi()?.files.reveal({ path: selectedFile.path })}
                />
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
  onSaveNote,
  tags,
  showTagSelector,
  setShowTagSelector,
  onAddTag,
  onRemoveTag,
  onReveal
}: {
  file: FileItem;
  noteDraft: string;
  setNoteDraft: (value: string) => void;
  onSaveNote: () => void;
  tags: Tag[];
  showTagSelector: boolean;
  setShowTagSelector: (value: boolean) => void;
  onAddTag: (tagId: number) => Promise<void>;
  onRemoveTag: (tagId: number) => Promise<void>;
  onReveal: () => void;
}) {
  const attachedTagIds = useMemo(() => new Set(file.tags.map((t) => t.id)), [file.tags]);
  const availableTags = useMemo(
    () => tags.filter((t) => !attachedTagIds.has(t.id)),
    [tags, attachedTagIds]
  );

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
          <button className="reveal-button" onClick={onReveal}>
            <FolderOpen size={13} />
            在文件夹中显示
          </button>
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
          <span className="tag-count">{file.tags.length}</span>
        </div>
        <div className="inspector-tags">
          {file.tags.length ? (
            file.tags.map((tag) => (
              <span key={tag.id} className="inspector-tag">
                <span style={{ background: tag.color }} />
                <span>{tag.name}</span>
                <button
                  className="inspector-tag-remove"
                  title="移除标签"
                  onClick={() => onRemoveTag(tag.id)}
                >
                  <X size={10} />
                </button>
              </span>
            ))
          ) : null}
          <div className="inspector-tag-add-area">
            <button
              className="tag-add-button"
              onClick={() => setShowTagSelector(!showTagSelector)}
            >
              <Plus size={12} />
              添加标签
            </button>
            {showTagSelector && availableTags.length > 0 ? (
              <TagSelectorPopover
                tags={availableTags}
                onSelect={onAddTag}
                onClose={() => setShowTagSelector(false)}
              />
            ) : null}
            {showTagSelector && availableTags.length === 0 ? (
              <div className="tag-selector-empty">暂无可用标签</div>
            ) : null}
          </div>
          {file.tags.length === 0 && !showTagSelector ? (
            <small className="inspector-tag-hint">尚未添加标签</small>
          ) : null}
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

function TagSelectorPopover({
  tags,
  onSelect,
  onClose
}: {
  tags: Tag[];
  onSelect: (tagId: number) => Promise<void>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [onClose]);

  return (
    <div className="tag-selector-popover" ref={ref}>
      {tags.map((tag) => (
        <button key={tag.id} className="tag-selector-item" onClick={() => onSelect(tag.id)}>
          <span style={{ background: tag.color }} />
          {tag.name}
        </button>
      ))}
    </div>
  );
}
