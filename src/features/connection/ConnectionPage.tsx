import { useState } from 'react';
import { useConnectionStore } from './connectionStore';
import { useConnection } from './useConnection';
import { useServerOnline } from './useServerOnline';
import { TopBar } from '@/layout/TopBar';
import { ConnectionCard } from './ConnectionCard';
import { ConnectionForm } from './ConnectionForm';
import { Dialog } from '@/shared/components/Dialog';
import { toast } from '@/shared/components/Toast';
import './connection.css';
import type { Connection } from './types';

export function ConnectionPage() {
  const { connections, activeId, connected, onlineMap } = useConnectionStore();
  const { connect, disconnect } = useConnection();
  useServerOnline();
  const [formOpen, setFormOpen] = useState(false);
  const [editingConn, setEditingConn] = useState<Connection | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Connection | null>(null);

  const handleConnect = async (conn: Connection) => {
    if (!conn.password) {
      toast.error('请先编辑连接并设置密码');
      return;
    }
    try {
      await connect(conn, conn.password);
    } catch {}
  };

  const handleEdit = (conn: Connection) => {
    setEditingConn(conn);
    setFormOpen(true);
  };

  const handleDelete = (conn: Connection) => {
    setDeleteTarget(conn);
  };

  const confirmDelete = () => {
    if (deleteTarget) {
      useConnectionStore.getState().removeConnection(deleteTarget.id);
      toast.success('已删除');
      setDeleteTarget(null);
    }
  };

  return (
    <div className="connection-page">
      <TopBar title="连接管理" />
      <div className="connection-list">
        {connections.map(conn => (
          <ConnectionCard
            key={conn.id}
            connection={conn}
            isActive={conn.id === activeId && connected}
            isOnline={onlineMap[conn.id] === true}
            onConnect={() => handleConnect(conn)}
            onDisconnect={disconnect}
            onEdit={() => handleEdit(conn)}
            onDelete={() => handleDelete(conn)}
          />
        ))}
        <button className="connection-add" onClick={() => { setEditingConn(null); setFormOpen(true); }}>
          <span className="connection-add-icon">+</span>
          <span>新建连接</span>
        </button>
      </div>

      <ConnectionForm open={formOpen} connection={editingConn} onClose={() => setFormOpen(false)} />

      <Dialog
        open={!!deleteTarget}
        title="删除连接"
        content={`确定删除「${deleteTarget?.name}」？`}
        confirmText="删除"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
        danger
      />
    </div>
  );
}
