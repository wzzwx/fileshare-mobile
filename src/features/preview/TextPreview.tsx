import { useState, useEffect } from 'react';
import './preview.css';

interface TextPreviewProps {
  url: string;
  fileName: string;
  onClose: () => void;
}

const MAX_SIZE = 1024 * 1024; // 1MB

export function TextPreview({ url, fileName: _fileName, onClose: _onClose }: TextPreviewProps) {
  const [content, setContent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(url)
      .then(resp => {
        if (!resp.ok) throw new Error('加载失败');
        return resp.text();
      })
      .then(text => {
        if (text.length > MAX_SIZE) {
          setError('文件过大，请下载查看');
        } else {
          setContent(text);
        }
      })
      .catch(e => setError(e.message));
  }, [url]);

  return (
    <div className="preview-fullscreen">
      <div className="preview-body">
        {content !== null && <pre className="preview-text">{content}</pre>}
        {error && <div className="preview-error">{error}</div>}
        {content === null && error === null && <div className="preview-loading">加载中...</div>}
      </div>
    </div>
  );
}
