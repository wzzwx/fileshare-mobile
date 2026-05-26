export interface Share {
  share_id: number;
  name: string;
  permission: string;
}

export interface FileItem {
  name: string;
  is_dir: boolean;
  size: number;
  modified: string;
}

export type Permission = 'read' | 'write' | 'edit' | 'create' | 'delete';
