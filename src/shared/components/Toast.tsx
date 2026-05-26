import { useState, useEffect, useRef } from 'react';
import './Toast.css';

type ToastType = 'success' | 'error' | 'info';
interface ToastItem { type: ToastType; message: string; }

let toastListeners: Array<(item: ToastItem) => void> = [];

export const toast = {
  success: (msg: string) => toastListeners.forEach(f => f({ type: 'success', message: msg })),
  error: (msg: string) => toastListeners.forEach(f => f({ type: 'error', message: msg })),
  info: (msg: string) => toastListeners.forEach(f => f({ type: 'info', message: msg })),
};

export function ToastContainer() {
  const [item, setItem] = useState<ToastItem | null>(null);
  const timerRef = useRef<number>(undefined as unknown as number);

  useEffect(() => {
    const handler = (newItem: ToastItem) => {
      setItem(newItem);
      clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setItem(null), 3000);
    };
    toastListeners.push(handler);
    return () => {
      toastListeners = toastListeners.filter(f => f !== handler);
      clearTimeout(timerRef.current);
    };
  }, []);

  if (!item) return null;

  return (
    <div className={`toast toast-${item.type}`}>
      {item.message}
    </div>
  );
}
