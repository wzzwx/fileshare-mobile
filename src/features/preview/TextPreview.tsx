import { useState, useEffect } from 'react';
import './preview.css';

interface TextPreviewProps {
  url: string;
  fileName: string;
  onClose: () => void;
}

const MAX_SIZE = 1024 * 1024; // 1MB

/** 按 BOM / UTF-8 / GBK 顺序探测编码，避免中文 Windows 文本乱码 */
function decodeText(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes);
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes);
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('gbk').decode(bytes);
  }
}

export function TextPreview({ url, fileName, onClose }: TextPreviewProps) {
  const [content, setContent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(url)
      .then(resp => {
        if (!resp.ok) throw new Error('加载失败');
        return resp.arrayBuffer();
      })
      .then(buf => {
        if (buf.byteLength > MAX_SIZE) {
          setError('文件过大，请下载查看');
        } else {
          setContent(decodeText(buf));
        }
      })
      .catch(e => setError(e.message));
  }, [url]);

  return (
    <div className="preview-fullscreen">
      <div className="preview-header">
        <button className="preview-close" onClick={onClose} aria-label="返回">
          ←
        </button>
        <div className="preview-title">{fileName}</div>
      </div>
      <div className="preview-body">
        {content !== null && <pre className="preview-text">{content}</pre>}
        {error && <div className="preview-error">{error}</div>}
        {content === null && error === null && <div className="preview-loading">加载中...</div>}
      </div>
    </div>
  );
}
