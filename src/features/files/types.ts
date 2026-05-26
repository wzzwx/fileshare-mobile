export interface FileState {
  currentPath: string;
  files: import('@/shared/types').FileItem[];
  loading: boolean;
  selectedFiles: string[];
  selectMode: boolean;
}
