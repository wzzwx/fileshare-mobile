import { useState, useRef } from 'react';
import { RotateIcon } from './icons';
import './preview.css';

interface ImagePreviewProps {
  url: string;
  fileName: string;
  onClose: () => void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 5;
const DOUBLE_TAP_SCALE = 2.5;
const TAP_MAX_DELAY = 280;
const TAP_MAX_MOVE = 10;

interface SingleTouch {
  x: number;   // 上一次位置（平移增量用）
  y: number;
  ox: number;  // 起始位置（点按判定用）
  oy: number;
  at: number;
  moved: boolean;
}

interface PinchTouch {
  startDist: number;
  startScale: number;
  startMidX: number; // 双指中点（相对容器中心）
  startMidY: number;
  startOffset: { x: number; y: number };
}

function touchDist(a: { clientX: number; clientY: number }, b: { clientX: number; clientY: number }): number {
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

const clampNum = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export function ImagePreview({ url, fileName, onClose }: ImagePreviewProps) {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState(0); // 0/90/180/270，顺时针
  const [uiVisible, setUiVisible] = useState(true);
  const [touching, setTouching] = useState(false); // 触摸期间禁用 transform 过渡，避免拖影
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const singleRef = useRef<SingleTouch | null>(null);
  const pinchRef = useRef<PinchTouch | null>(null);
  const lastTapRef = useRef<{ at: number; x: number; y: number } | null>(null);
  const tapTimerRef = useRef<number | null>(null);

  /** 屏幕坐标 → 相对容器中心（图像中心与容器中心重合） */
  const relCenter = (clientX: number, clientY: number) => {
    const r = containerRef.current!.getBoundingClientRect();
    return { x: clientX - (r.left + r.width / 2), y: clientY - (r.top + r.height / 2) };
  };

  /** 图片未缩放时的显示尺寸（contain 适配；旋转 90/270 后视觉宽高互换） */
  const displaySize = () => {
    const r = containerRef.current!.getBoundingClientRect();
    const img = imgRef.current;
    if (!img || !img.naturalWidth || !img.naturalHeight) return { w: r.width, h: r.height };
    const aspect = img.naturalWidth / img.naturalHeight;
    let w = Math.min(r.width, r.height * aspect);
    let h = w / aspect;
    if (h > r.height) {
      h = r.height;
      w = h * aspect;
    }
    if (rotation % 180 !== 0) {
      const t = w;
      w = h;
      h = t;
    }
    return { w, h };
  };

  /** 按图片实际显示尺寸精确限制平移边界 */
  const clampOffsetTo = (o: { x: number; y: number }, s: number) => {
    const r = containerRef.current?.getBoundingClientRect();
    const cw = r?.width ?? window.innerWidth;
    const ch = r?.height ?? window.innerHeight;
    const { w, h } = displaySize();
    const maxX = Math.max(0, (w * s - cw) / 2);
    const maxY = Math.max(0, (h * s - ch) / 2);
    return { x: clampNum(o.x, -maxX, maxX), y: clampNum(o.y, -maxY, maxY) };
  };

  /** 以焦点 (fx, fy)（相对容器中心）为锚缩放到 nextScale：保持焦点下的图像点不动 */
  const zoomAt = (fx: number, fy: number, nextScale: number) => {
    const ratio = nextScale / scale;
    setScale(nextScale);
    setOffset(
      clampOffsetTo(
        { x: fx - ratio * (fx - offset.x), y: fy - ratio * (fy - offset.y) },
        nextScale
      )
    );
  };

  const resetZoom = () => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  };

  // 桌面滚轮缩放（以光标为锚）
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const next = clampNum(scale + (e.deltaY > 0 ? -0.25 : 0.25), MIN_SCALE, MAX_SCALE);
    if (next <= MIN_SCALE) {
      resetZoom();
      return;
    }
    const f = relCenter(e.clientX, e.clientY);
    zoomAt(f.x, f.y, next);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouching(true);
    if (e.touches.length === 2) {
      const [a, b] = [e.touches[0], e.touches[1]];
      const mid = relCenter((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
      pinchRef.current = {
        startDist: touchDist(a, b),
        startScale: scale,
        startMidX: mid.x,
        startMidY: mid.y,
        startOffset: offset,
      };
      singleRef.current = null;
    } else if (e.touches.length === 1) {
      singleRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        ox: e.touches[0].clientX,
        oy: e.touches[0].clientY,
        at: Date.now(),
        moved: false,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchRef.current) {
      // 双指捏合：缩放 + 以双指中点为锚（中点移动即平移）
      const p = pinchRef.current;
      const [a, b] = [e.touches[0], e.touches[1]];
      const next = clampNum((p.startScale * touchDist(a, b)) / p.startDist, MIN_SCALE, MAX_SCALE);
      const mid = relCenter((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
      const ratio = next / p.startScale;
      setScale(next);
      setOffset(
        clampOffsetTo(
          {
            x: mid.x - ratio * (p.startMidX - p.startOffset.x),
            y: mid.y - ratio * (p.startMidY - p.startOffset.y),
          },
          next
        )
      );
    } else if (e.touches.length === 1 && singleRef.current) {
      const s = singleRef.current;
      const cx = e.touches[0].clientX;
      const cy = e.touches[0].clientY;
      // 点按判定看相对起点的总位移，未放大时的滑动也不算点按
      if (Math.abs(cx - s.ox) > TAP_MAX_MOVE || Math.abs(cy - s.oy) > TAP_MAX_MOVE) s.moved = true;
      if (scale > 1) {
        const dx = cx - s.x;
        const dy = cy - s.y;
        s.x = cx;
        s.y = cy;
        setOffset(o => clampOffsetTo({ x: o.x + dx, y: o.y + dy }, scale));
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    setTouching(e.touches.length > 0);

    // 双指抬起一根：以剩余手指重新开始单指跟踪，避免跳变
    if (e.touches.length === 1) {
      pinchRef.current = null;
      singleRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        ox: e.touches[0].clientX,
        oy: e.touches[0].clientY,
        at: Date.now(),
        moved: true, // 捏合后不触发点按
      };
      return;
    }
    if (e.touches.length > 0) return;

    const wasPinch = pinchRef.current !== null;
    pinchRef.current = null;
    if (wasPinch) {
      if (scale <= 1.05) resetZoom();
      return;
    }

    const s = singleRef.current;
    singleRef.current = null;
    if (!s || s.moved || Date.now() - s.at > TAP_MAX_DELAY) return;

    // 点按：区分单击（显隐头部）与双击（以点击点为锚缩放）
    const now = Date.now();
    const lt = lastTapRef.current;
    const isDouble =
      lt && now - lt.at < TAP_MAX_DELAY &&
      Math.abs(e.changedTouches[0].clientX - lt.x) < 48 &&
      Math.abs(e.changedTouches[0].clientY - lt.y) < 48;

    if (isDouble) {
      if (tapTimerRef.current) {
        clearTimeout(tapTimerRef.current);
        tapTimerRef.current = null;
      }
      lastTapRef.current = null;
      if (scale > 1) {
        resetZoom();
      } else {
        const f = relCenter(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
        zoomAt(f.x, f.y, DOUBLE_TAP_SCALE);
      }
    } else {
      lastTapRef.current = { at: now, x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
      tapTimerRef.current = window.setTimeout(() => {
        tapTimerRef.current = null;
        setUiVisible(v => !v);
      }, TAP_MAX_DELAY);
    }
  };

  return (
    <div className="preview-fullscreen" onWheel={handleWheel}>
      {uiVisible && (
        <div className="preview-header">
          <button className="preview-close" onClick={onClose} aria-label="返回">
            ←
          </button>
          <div className="preview-title">{fileName}</div>
          <button
            className="preview-close"
            onClick={() => setRotation(r => (r + 90) % 360)}
            aria-label="旋转"
          >
            <RotateIcon />
          </button>
        </div>
      )}
      <div
        ref={containerRef}
        className="preview-body preview-image-body"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <img
          ref={imgRef}
          src={url}
          alt={fileName}
          className={`preview-image${rotation % 180 !== 0 ? ' preview-image-rotated' : ''}${touching ? ' panning' : ''}`}
          draggable={false}
          style={{
            transform: `scale(${scale}) translate(${offset.x / scale}px, ${offset.y / scale}px) rotate(${rotation}deg)`,
          }}
        />
      </div>
    </div>
  );
}
