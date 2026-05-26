import './Dialog.css';

interface DialogProps {
  open: boolean;
  title: string;
  content?: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm: () => void;
  onCancel: () => void;
  danger?: boolean;
  children?: React.ReactNode;
}

export function Dialog({ open, title, content, confirmText = '确认', cancelText = '取消', onConfirm, onCancel, danger, children }: DialogProps) {
  if (!open) return null;

  return (
    <div className="dialog-backdrop" onClick={onCancel}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-title">{title}</div>
        {content && <div className="dialog-content">{content}</div>}
        {children}
        <div className="dialog-actions">
          <button className="dialog-cancel" onClick={onCancel}>{cancelText}</button>
          <button className={`dialog-confirm ${danger ? 'dialog-confirm-danger' : ''}`} onClick={onConfirm}>{confirmText}</button>
        </div>
      </div>
    </div>
  );
}
