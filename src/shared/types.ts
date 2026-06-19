export type SpaceType = "management" | "smart";
export type ViewMode = "grid" | "list" | "cover";
export type LogicOperator = "AND" | "OR";

export interface Space {
  id: number;
  name: string;
  type: SpaceType;
  folderPaths: string[];
  viewMode: ViewMode;
  rule?: SmartSpaceRule;
}

export interface SmartSpaceRule {
  logic: LogicOperator;
  tagIds: number[];
}

export interface Tag {
  id: number;
  name: string;
  color: string;
  createdAt: string;
}

export interface FileItem {
  id: number;
  name: string;
  path: string;
  extension: string;
  size: number;
  modifiedAt: string;
  kind: "file" | "folder";
  notes: string;
  tags: Tag[];
  missing?: boolean;
  coverPath?: string;
}

export interface FileRelation {
  id: number;
  fileId1: number;
  fileId2: number;
  relationType: string;
  createdAt: string;
}

export interface SearchParams {
  text?: string;
  tags?: number[];
  logic?: LogicOperator;
  type?: string;
  sizeMin?: number;
  sizeMax?: number;
  dateFrom?: string;
  dateTo?: string;
}

export interface FileNestApi {
  spaces: {
    list: () => Promise<Space[]>;
    create: (payload: { name: string; type: SpaceType }) => Promise<Space>;
    addFolder: (payload: { spaceId: number; folderPath: string }) => Promise<void>;
    getFiles: (payload: { spaceId: number; folderPath?: string }) => Promise<FileItem[]>;
  };
  tags: {
    list: () => Promise<Tag[]>;
    create: (payload: { name: string }) => Promise<Tag>;
    rename: (payload: { id: number; name: string }) => Promise<Tag>;
    delete: (payload: { id: number }) => Promise<void>;
    attach: (payload: { filePaths: string[]; tagIds: number[] }) => Promise<void>;
    detach: (payload: { filePaths: string[]; tagIds: number[] }) => Promise<void>;
  };
  files: {
    open: (payload: { path: string }) => Promise<void>;
    reveal: (payload: { path: string }) => Promise<void>;
    updateNote: (payload: { path: string; notes: string }) => Promise<void>;
  };
  dialogs: {
    selectFolder: () => Promise<string[]>;
  };
}
