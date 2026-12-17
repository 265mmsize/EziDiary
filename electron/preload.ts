import { contextBridge, ipcRenderer } from 'electron';
import type { DiaryAPI } from '../shared/model';

const api: DiaryAPI = {
  status: () => ipcRenderer.invoke('diary:status'),
  unlock: (password) => ipcRenderer.invoke('diary:unlock', password),
  lock: () => ipcRenderer.invoke('diary:lock'),
  setPassword: (current, next) => ipcRenderer.invoke('diary:password', current, next),
  preferences: (value) => ipcRenderer.invoke('diary:preferences', value),
  list: (query) => ipcRenderer.invoke('diary:list', query),
  get: (id) => ipcRenderer.invoke('diary:get', id),
  save: (draft) => ipcRenderer.invoke('diary:save', draft),
  remove: (id) => ipcRenderer.invoke('diary:remove', id),
};

contextBridge.exposeInMainWorld('eziDiary', api);
