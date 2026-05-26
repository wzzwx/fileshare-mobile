import { create } from 'zustand';
import type { FileItem } from '@/shared/types';
import type { FileState } from './types';

interface FileActions {
  setPath: (path: string) => void;
  setFiles: (files: FileItem[]) => void;
  setLoading: (loading: boolean) => void;
  toggleSelect: (name: string) => void;
  selectAll: () => void;
  clearSelection: () => void;
  enterSelectMode: (name: string) => void;
  exitSelectMode: () => void;
}

export const useFileStore = create<FileState & FileActions>((set, get) => ({
  currentPath: '',
  files: [],
  loading: false,
  selectedFiles: [],
  selectMode: false,

  setPath: (path) => set({ currentPath: path, selectedFiles: [], selectMode: false }),
  setFiles: (files) => set({ files }),
  setLoading: (loading) => set({ loading }),
  toggleSelect: (name) => {
    const { selectedFiles } = get();
    set({
      selectedFiles: selectedFiles.includes(name)
        ? selectedFiles.filter(n => n !== name)
        : [...selectedFiles, name],
    });
  },
  selectAll: () => set({ selectedFiles: get().files.map(f => f.name) }),
  clearSelection: () => set({ selectedFiles: [], selectMode: false }),
  enterSelectMode: (name) => set({ selectMode: true, selectedFiles: [name] }),
  exitSelectMode: () => set({ selectMode: false, selectedFiles: [] }),
}));
