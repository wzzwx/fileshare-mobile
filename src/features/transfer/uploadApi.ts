const CHUNK_SIZE = 4 * 1024 * 1024; // 4MB

function uploadSingle(
  baseUrl: string,
  token: string,
  shareId: number,
  path: string,
  file: File,
  onProgress: (transferred: number, total: number) => void,
  abortSignal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const url = `${baseUrl}/api/files/${shareId}/upload?path=${encodeURIComponent(path)}`;

    xhr.open('POST', url);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        onProgress(e.loaded, e.total);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`上传失败: HTTP ${xhr.status}`));
      }
    };

    xhr.onerror = () => reject(new Error('上传失败: 网络错误'));

    if (abortSignal) {
      abortSignal.addEventListener('abort', () => xhr.abort());
      xhr.onabort = () => reject(new Error('已取消'));
    }

    const formData = new FormData();
    formData.append('file', file);
    xhr.send(formData);
  });
}

function uploadChunked(
  baseUrl: string,
  token: string,
  shareId: number,
  path: string,
  file: File,
  totalChunks: number,
  onProgress: (transferred: number, total: number) => void,
  abortSignal?: AbortSignal,
): Promise<void> {
  let transferred = 0;

  const uploadChunk = (chunkIndex: number): Promise<void> => {
    return new Promise((resolve, reject) => {
      const start = chunkIndex * CHUNK_SIZE;
      const end = Math.min(start + CHUNK_SIZE, file.size);
      const chunk = file.slice(start, end);

      const xhr = new XMLHttpRequest();
      const url = `${baseUrl}/api/files/${shareId}/upload?path=${encodeURIComponent(path)}&chunk=${chunkIndex}&chunks=${totalChunks}`;

      xhr.open('POST', url);
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);

      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          onProgress(transferred + e.loaded, file.size);
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          transferred += end - start;
          onProgress(transferred, file.size);
          resolve();
        } else {
          reject(new Error(`分片 ${chunkIndex} 上传失败: HTTP ${xhr.status}`));
        }
      };

      xhr.onerror = () => reject(new Error(`分片 ${chunkIndex} 上传失败: 网络错误`));

      if (abortSignal) {
        abortSignal.addEventListener('abort', () => xhr.abort());
        xhr.onabort = () => reject(new Error('已取消'));
      }

      const formData = new FormData();
      formData.append('file', chunk, file.name);
      xhr.send(formData);
    });
  };

  return (async () => {
    for (let i = 0; i < totalChunks; i++) {
      if (abortSignal?.aborted) throw new Error('已取消');
      await uploadChunk(i);
    }
  })();
}

export function uploadFile(
  baseUrl: string,
  token: string,
  shareId: number,
  path: string,
  file: File,
  onProgress: (transferred: number, total: number) => void,
  abortSignal?: AbortSignal,
): Promise<void> {
  const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
  if (totalChunks <= 1) {
    return uploadSingle(baseUrl, token, shareId, path, file, onProgress, abortSignal);
  }
  return uploadChunked(baseUrl, token, shareId, path, file, totalChunks, onProgress, abortSignal);
}
