import { useCallback } from 'react';
import { useFileStore } from './fileStore';

export function useSelection() {
  const { selectedFiles, selectMode } = useFileStore();

  const toggleSelect = useCallback((name: string) => {
    if (!selectMode) {
      useFileStore.getState().enterSelectMode(name);
    } else {
      useFileStore.getState().toggleSelect(name);
    }
  }, [selectMode]);

  const selectAll = useCallback(() => {
    useFileStore.getState().selectAll();
  }, []);

  const exitSelectMode = useCallback(() => {
    useFileStore.getState().exitSelectMode();
  }, []);

  return { selectedFiles, selectMode, toggleSelect, selectAll, exitSelectMode };
}
