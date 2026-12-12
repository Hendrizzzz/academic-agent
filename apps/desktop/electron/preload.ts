import { contextBridge, ipcRenderer } from 'electron';
import type { AcademicApi } from './ipc.ts';

// Narrow, fixed surface. Every call is an invoke on a named channel; nothing generic is exposed.
const api: AcademicApi = {
  importAssignment: (input) => ipcRenderer.invoke('assignment:import', input),
  openInbox: () => ipcRenderer.invoke('inbox:open'),
  checkInbox: () => ipcRenderer.invoke('inbox:check'),
  inboxStatus: () => ipcRenderer.invoke('inbox:status'),
  checkProvider: (service) => ipcRenderer.invoke('provider:check', service),
  settingsGet: () => ipcRenderer.invoke('settings:get', {}),
  settingsSave: (input, version) => ipcRenderer.invoke('settings:save', { input, version }),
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
};
contextBridge.exposeInMainWorld('academic', Object.freeze(api));
