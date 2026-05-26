import { useState, useEffect, useRef } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { useConnectionStore } from './connectionStore';
import { toast } from '@/shared/components/Toast';
import type { Connection } from './types';

interface DiscoverResult {
  name: string;
  address: string;
  os: string;
}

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
  const [scanning, setScanning] = useState(false);
  const [discovered, setDiscovered] = useState<DiscoverResult[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setName(connection?.name || '');
      setAddress(connection?.address || '');
      setUsername(connection?.username || '');
      setPassword(connection?.password || '');
      setDiscovered([]);
      setDropdownOpen(false);
    }
  }, [open, connection]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    if (dropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [dropdownOpen]);

  const handleScan = async () => {
    if (scanning) return;
    setScanning(true);
    setDropdownOpen(false);
    try {
      const results = await invoke<DiscoverResult[]>('discover_servers');
      if (results.length === 0) {
        toast.info('未发现局域网服务');
      } else {
        setDiscovered(results);
        setDropdownOpen(true);
      }
    } catch (e) {
      toast.error(`扫描失败: ${e}`);
    } finally {
      setScanning(false);
    }
  };

  const handleSelect = (item: DiscoverResult) => {
    setAddress(item.address);
    setDropdownOpen(false);
  };

  const handleAddressChange = (value: string) => {
    setAddress(value);
    if (dropdownOpen) setDropdownOpen(false);
  };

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

  const osIcon = (os: string) => {
    if (os === 'windows') return '🪟';
    if (os === 'macos') return '🍎';
    if (os === 'linux') return '🐧';
    return '💻';
  };

  return (
    <BottomSheet open={open} onClose={onClose} title={connection ? '编辑连接' : '新建连接'}>
      <div className="connection-form">
        <label className="form-label">名称</label>
        <input className="form-input" value={name} onChange={e => setName(e.target.value)} placeholder="如：办公室服务器" />
        <label className="form-label">地址</label>
        <div className="address-field" ref={dropdownRef}>
          <input
            className="form-input address-input"
            value={address}
            onChange={e => handleAddressChange(e.target.value)}
            placeholder="如：10.10.100.59:8080"
          />
          <button
            className={`scan-btn ${scanning ? 'scan-btn-loading' : ''}`}
            onClick={handleScan}
            disabled={scanning}
            type="button"
          >
            {scanning ? (
              <span className="scan-spinner" />
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="2" />
                <path d="M16.24 7.76a6 6 0 010 8.49" />
                <path d="M19.07 4.93a10 10 0 010 14.14" />
                <path d="M7.76 16.24a6 6 0 010-8.49" />
                <path d="M4.93 19.07a10 10 0 010-14.14" />
              </svg>
            )}
          </button>
          {dropdownOpen && discovered.length > 0 && (
            <div className="discovery-dropdown">
              {discovered.map(item => (
                <button
                  key={item.address}
                  className="discovery-item"
                  onClick={() => handleSelect(item)}
                  type="button"
                >
                  <span className="discovery-item-icon">{osIcon(item.os)}</span>
                  <span className="discovery-item-info">
                    <span className="discovery-item-name">{item.name}</span>
                    <span className="discovery-item-addr">{item.address}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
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
