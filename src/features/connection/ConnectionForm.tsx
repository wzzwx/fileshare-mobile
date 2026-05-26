import { useState, useEffect } from 'react';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { useConnectionStore } from './connectionStore';
import { toast } from '@/shared/components/Toast';
import type { Connection } from './types';

interface ConnectionFormProps {
  open: boolean;
  connection: Connection | null;
  onClose: () => void;
}

export function ConnectionForm({ open, connection, onClose }: ConnectionFormProps) {
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  useEffect(() => {
    if (open) {
      setName(connection?.name || '');
      setAddress(connection?.address || '');
      setUsername(connection?.username || '');
      setPassword(connection?.password || '');
    }
  }, [open, connection]);

  const handleSubmit = () => {
    if (!name.trim() || !address.trim() || !username.trim() || !password.trim()) {
      toast.error('请填写所有字段');
      return;
    }

    if (connection) {
      useConnectionStore.getState().updateConnection(connection.id, {
        name: name.trim(),
        address: address.trim(),
        username: username.trim(),
        password: password.trim(),
      });
      toast.success('已更新');
    } else {
      const newConn: Connection = {
        id: crypto.randomUUID(),
        name: name.trim(),
        address: address.trim(),
        username: username.trim(),
        password: password.trim(),
      };
      useConnectionStore.getState().addConnection(newConn);
      toast.success('已添加');
    }
    onClose();
  };

  return (
    <BottomSheet open={open} onClose={onClose} title={connection ? '编辑连接' : '新建连接'}>
      <div className="connection-form">
        <label className="form-label">名称</label>
        <input className="form-input" value={name} onChange={e => setName(e.target.value)} placeholder="如：办公室服务器" />
        <label className="form-label">地址</label>
        <input className="form-input" value={address} onChange={e => setAddress(e.target.value)} placeholder="如：10.10.100.59:8080" />
        <label className="form-label">用户名</label>
        <input className="form-input" value={username} onChange={e => setUsername(e.target.value)} placeholder="登录用户名" />
        <label className="form-label">密码</label>
        <input className="form-input" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="登录密码" />
        <button className="form-submit" onClick={handleSubmit}>
          {connection ? '保存' : '添加'}
        </button>
      </div>
    </BottomSheet>
  );
}
