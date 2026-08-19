import { useState, useEffect, useCallback, useRef } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { TabBar } from './layout/TabBar';
import { FilesPage } from './features/files/FilesPage';
import { TransferPage } from './features/transfer/TransferPage';
import { ConnectionPage } from './features/connection/ConnectionPage';
import { ToastContainer } from './shared/components/Toast';
import { useConnectionStore } from './features/connection/connectionStore';
import { useHeartbeat } from './features/connection/useHeartbeat';
import { useConnection } from './features/connection/useConnection';
import { useTransferStore } from './features/transfer/transferStore';
import { useTransferEvents } from './features/transfer/useTransferEvents';
import { useFileStore } from './features/files/fileStore';
import { buildBaseUrl } from './features/connection/connectionApi';
import './layout/layout.css';

type TabKey = 'files' | 'transfer' | 'connection';

export function App() {
  const [tab, setTab] = useState<TabKey>('connection');
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const { connected, token, activeId, connections } = useConnectionStore();
  const { tryReconnect, disconnect } = useConnection();
  const activeConn = connections.find(c => c.id === activeId);
  const baseUrl = activeConn ? buildBaseUrl(activeConn.address) : null;

  const activeTransferCount = useTransferStore().tasks.filter(
    t => (t.status === 'active' || t.status === 'pending')
  ).length;

  // Track preview state for back button
  const previewOpenRef = useRef(false);
  const closePreviewRef = useRef<(() => void) | null>(null);

  // Expose preview control for FilesPage
  const registerPreview = useCallback((open: boolean, close: (() => void) | null) => {
    previewOpenRef.current = open;
    closePreviewRef.current = close;
  }, []);

  // Auto-reconnect on mount
  useEffect(() => {
    if (token && activeId && !connected) {
      tryReconnect();
    }
  }, []);

  // Heartbeat
  useHeartbeat(
    connected ? baseUrl : null,
    connected ? token : null,
    () => {
      disconnect();
      setTab('connection');
    }
  );

  // 上传进度事件（Rust → store）
  useTransferEvents();

  // Android keyboard height event (raw pixels → CSS pixels)
  useEffect(() => {
    const handler = (e: Event) => {
      const rawHeight = (e as CustomEvent).detail as number;
      setKeyboardHeight(Math.round(rawHeight / window.devicePixelRatio));
    };
    window.addEventListener('keyboard-height', handler);
    return () => window.removeEventListener('keyboard-height', handler);
  }, []);

  // Android back button / swipe back — driven by Kotlin via 'android-back' event
  useEffect(() => {
    const handleBack = () => {
      // Priority 1: close preview
      if (previewOpenRef.current && closePreviewRef.current) {
        closePreviewRef.current();
        return;
      }

      // Priority 2: exit select mode
      if (tab === 'files') {
        const state = useFileStore.getState();
        if (state.selectMode) {
          state.exitSelectMode();
          return;
        }
        // Priority 3: navigate up directory
        if (state.currentPath) {
          const parts = state.currentPath.split('/');
          parts.pop();
          state.setPath(parts.join('/'));
          return;
        }
      }

      // Priority 4: switch to connection tab if not already
      if (tab !== 'connection') {
        setTab('connection');
        return;
      }

      // At root — exit app
      invoke('exit_app').catch(() => {});
    };

    window.addEventListener('android-back', handleBack);
    return () => window.removeEventListener('android-back', handleBack);
  }, [tab]);

  return (
    <div className="app" style={{ paddingBottom: keyboardHeight > 0 ? `${keyboardHeight}px` : undefined }}>
      <div className="app-content">
        {tab === 'files' && <FilesPage onRegisterPreview={registerPreview} />}
        {tab === 'transfer' && <TransferPage />}
        {tab === 'connection' && <ConnectionPage />}
      </div>
      <TabBar active={tab} onChange={setTab} transferCount={activeTransferCount} />
      <ToastContainer />
    </div>
  );
}
