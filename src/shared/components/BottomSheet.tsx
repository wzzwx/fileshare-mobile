import { useEffect, useRef } from 'react';
import './BottomSheet.css';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  title?: string;
}

export function BottomSheet({ open, onClose, children, title }: BottomSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  // Respond to keyboard height: shift backdrop bottom up so sheet content
  // is visible above the keyboard
  useEffect(() => {
    if (!open) return;
    const backdrop = sheetRef.current?.parentElement;
    if (!backdrop) return;

    const handler = (e: Event) => {
      const rawHeight = (e as CustomEvent).detail as number;
      const height = Math.round(rawHeight / window.devicePixelRatio);
      if (height > 0) {
        backdrop.style.bottom = `${height}px`;
        const sheet = sheetRef.current;
        if (sheet) {
          sheet.style.maxHeight = `calc(85vh - ${height}px)`;
        }
      } else {
        backdrop.style.bottom = '';
        const sheet = sheetRef.current;
        if (sheet) {
          sheet.style.maxHeight = '';
        }
      }
    };
    window.addEventListener('keyboard-height', handler);
    return () => {
      window.removeEventListener('keyboard-height', handler);
      backdrop.style.bottom = '';
      const sheet = sheetRef.current;
      if (sheet) {
        sheet.style.maxHeight = '';
      }
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="bottom-sheet-backdrop" onClick={onClose}>
      <div
        ref={sheetRef}
        className="bottom-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bottom-sheet-handle" />
        {title && <div className="bottom-sheet-title">{title}</div>}
        <div className="bottom-sheet-content">{children}</div>
      </div>
    </div>
  );
}
