import { contextBridge, ipcRenderer } from 'electron';
import type { AcademicApi } from './ipc.ts';

// Narrow, fixed surface. Every call is an invoke on a named channel; nothing generic is exposed.
const api: AcademicApi = {
  todayList: () => ipcRenderer.invoke('today:list', {}),
  folioGet: (workId) => ipcRenderer.invoke('folio:get', { workId }),
  preview: (artifactId, page) => ipcRenderer.invoke('artifact:preview', { artifactId, page }),
  openArtifact: (artifactId) => ipcRenderer.invoke('artifact:open', { artifactId }),
  modelAccess: () => ipcRenderer.invoke('model:access', {}),
  pause: (workId, expectedRecordVersion) => ipcRenderer.invoke('work:pause', { workId, expectedRecordVersion }),
  resume: (workId, expectedRecordVersion) => ipcRenderer.invoke('work:resume', { workId, expectedRecordVersion }),
  abort: (workId, expectedRecordVersion) => ipcRenderer.invoke('work:abort', { workId, expectedRecordVersion }),
  requestRevision: (workId, expectedRecordVersion, notes) =>
    ipcRenderer.invoke('work:requestRevision', { workId, expectedRecordVersion, notes }),
  providers: () => ipcRenderer.invoke('providers:list', {}),
  testProvider: (providerId) => ipcRenderer.invoke('providers:test', { providerId }),
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', { settings }),
  saveKey: (key) => ipcRenderer.invoke('providers:saveKey', { key }),
  addAssignment: (input) => ipcRenderer.invoke('assignment:add', input),
  imports: () => ipcRenderer.invoke('assignment:imports', {}),
  sources: () => ipcRenderer.invoke('sources:get', {}),
  addFolder: (includeExisting) => ipcRenderer.invoke('sources:addFolder', { includeExisting }),
  updateSources: (change) => ipcRenderer.invoke('sources:update', change),
  checkNow: () => ipcRenderer.invoke('sources:checkNow', {}),
  student: () => ipcRenderer.invoke('student:get', {}),
  saveStudent: (student) => ipcRenderer.invoke('student:save', { student }),
};
contextBridge.exposeInMainWorld('academic', Object.freeze(api));
