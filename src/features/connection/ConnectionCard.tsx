import type { Connection } from './types';

interface ConnectionCardProps {
  connection: Connection;
  isActive: boolean;
  isOnline: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function ConnectionCard({ connection, isActive, isOnline, onConnect, onDisconnect, onEdit, onDelete }: ConnectionCardProps) {
  return (
    <div className={`connection-card ${isActive ? 'connection-card-active' : ''}`}>
      <div className="connection-card-header">
        <div className={`connection-card-dot ${isOnline ? 'connection-card-dot-online' : ''}`} />
        <span className="connection-card-name">{connection.name}</span>
        {isActive && <span className="connection-card-badge">已连接</span>}
      </div>
      <div className="connection-card-info">
        {connection.username} @ {connection.address}
      </div>
      <div className="connection-card-actions">
        {isActive ? (
          <button className="btn-disconnect" onClick={onDisconnect}>断开</button>
        ) : (
          <>
            <button className="btn-connect" onClick={onConnect}>连接</button>
            <button className="btn-edit" onClick={onEdit}>编辑</button>
            <button className="btn-delete" onClick={onDelete}>删除</button>
          </>
        )}
      </div>
    </div>
  );
}
