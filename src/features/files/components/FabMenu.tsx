import { useState } from 'react';
import { hasPermission } from '../permission';
import type { Share } from '@/shared/types';
import './FabMenu.css';

interface FabMenuProps {
  share: Share | null;
  onUploadFile: () => void;
  onUploadPhoto: () => void;
  onUploadFolder: () => void;
  onCreateFolder: () => void;
}

export function FabMenu({ share, onUploadFile, onUploadPhoto, onUploadFolder, onCreateFolder }: FabMenuProps) {
  const [open, setOpen] = useState(false);
  const canCreate = hasPermission(share, 'create');

  if (!canCreate) return null;

  return (
    <>
      {open && <div className="fab-backdrop" onClick={() => setOpen(false)} />}
      <div className="fab-container">
        <button className={`fab-button ${open ? 'fab-button-open' : ''}`} onClick={() => setOpen(!open)}>
          +
        </button>
        {open && (
          <div className="fab-menu">
            <button className="fab-menu-item" onClick={() => { setOpen(false); onUploadFile(); }}>
              <span className="fab-menu-icon">📄</span>
              <span className="fab-menu-label">上传文件</span>
            </button>
            <button className="fab-menu-item" onClick={() => { setOpen(false); onUploadPhoto(); }}>
              <span className="fab-menu-icon">🖼️</span>
              <span className="fab-menu-label">上传照片</span>
            </button>
            <button className="fab-menu-item" onClick={() => { setOpen(false); onUploadFolder(); }}>
              <span className="fab-menu-icon">📂</span>
              <span className="fab-menu-label">上传文件夹</span>
            </button>
            <button className="fab-menu-item" onClick={() => { setOpen(false); onCreateFolder(); }}>
              <span className="fab-menu-icon">📁</span>
              <span className="fab-menu-label">新建文件夹</span>
            </button>
          </div>
        )}
      </div>
    </>
  );
}
