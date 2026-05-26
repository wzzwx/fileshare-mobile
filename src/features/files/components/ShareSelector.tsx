import { useState } from 'react';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { permissionLabel } from '@/shared/utils/permission';
import type { Share } from '@/shared/types';
import './ShareSelector.css';

interface ShareSelectorProps {
  shares: Share[];
  currentShareId: number | null;
  onSelect: (shareId: number) => void;
}

export function ShareSelector({ shares, currentShareId, onSelect }: ShareSelectorProps) {
  const [open, setOpen] = useState(false);
  const current = shares.find(s => s.share_id === currentShareId);

  if (shares.length === 0) return null;

  if (shares.length === 1) {
    return (
      <span className="share-selector-single">
        {current?.name} ({permissionLabel(current?.permission || '')})
      </span>
    );
  }

  return (
    <>
      <button className="share-selector-trigger" onClick={() => setOpen(true)}>
        <span>{current?.name || '选择共享'}</span>
        <span className="share-selector-perm">{current ? permissionLabel(current.permission) : ''}</span>
        <span className="share-selector-arrow">▾</span>
      </button>
      <BottomSheet open={open} onClose={() => setOpen(false)} title="选择共享文件夹">
        <div className="share-selector-list">
          {shares.map(share => (
            <button
              key={share.share_id}
              className={`share-selector-item ${share.share_id === currentShareId ? 'share-selector-item-active' : ''}`}
              onClick={() => { onSelect(share.share_id); setOpen(false); }}
            >
              <span className="share-selector-item-name">{share.name}</span>
              <span className="share-selector-item-perm">{permissionLabel(share.permission)}</span>
            </button>
          ))}
        </div>
      </BottomSheet>
    </>
  );
}
