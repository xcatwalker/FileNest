import { contextBridge, ipcRenderer } from "electron";
import type { FileNestApi } from "../shared/types";

const api: FileNestApi = {
  spaces: {
    list: () => ipcRenderer.invoke("spaces:list"),
    create: (payload) => ipcRenderer.invoke("spaces:create", payload),
    addFolder: (payload) => ipcRenderer.invoke("spaces:add-folder", payload),
    getFiles: (payload) => ipcRenderer.invoke("spaces:get-files", payload)
  },
 tags: {
   list: () => ipcRenderer.invoke("tags:list"),
   create: (payload) => ipcRenderer.invoke("tags:create", payload),
    attach: (payload) => ipcRenderer.invoke("tags:attach", payload),
    rename: (payload) => ipcRenderer.invoke("tags:rename", payload),
    delete: (payload) => ipcRenderer.invoke("tags:delete", payload),
    detach: (payload) => ipcRenderer.invoke("tags:detach", payload)
 },
  files: {
    open: (payload) => ipcRenderer.invoke("file:open", payload),
    reveal: (payload) => ipcRenderer.invoke("file:reveal", payload),
    updateNote: (payload) => ipcRenderer.invoke("file:update-note", payload)
  },
  dialogs: {
    selectFolder: () => ipcRenderer.invoke("dialog:select-folder")
  }
};

contextBridge.exposeInMainWorld("fileNest", api);
