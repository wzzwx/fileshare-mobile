import { useRef, useState } from 'react';

interface SeekBarProps {
  current: number;
  duration: number;
  buffered: number;
  /** 拖动中（可做节流后的实时 seek） */
  onScrub: (t: number) => void;
  /** 松手（应做最终精确 seek） */
  onScrubEnd: (t: number) => void;
}

export function SeekBar({ current, duration, buffered, onScrub, onScrubEnd }: SeekBarProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const [dragTime, setDragTime] = useState<number | null>(null);

  const timeAt = (clientX: number): number => {
    const rect = barRef.current!.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return ratio * (duration || 0);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    barRef.current?.setPointerCapture(e.pointerId);
    const t = timeAt(e.clientX);
    setDragTime(t);
    onScrub(t);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (dragTime === null) return;
    const t = timeAt(e.clientX);
    setDragTime(t);
    onScrub(t);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (dragTime === null) return;
    const t = timeAt(e.clientX);
    setDragTime(null);
    onScrubEnd(t);
  };

  const shown = dragTime ?? current;
  const playedPct = duration > 0 ? Math.min(100, (shown / duration) * 100) : 0;
  const bufferedPct = duration > 0 ? Math.min(100, (buffered / duration) * 100) : 0;

  return (
    <div
      className="seekbar"
      ref={barRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => setDragTime(null)}
    >
      <div className="seekbar-track">
        <div className="seekbar-buffered" style={{ width: `${bufferedPct}%` }} />
        <div className="seekbar-played" style={{ width: `${playedPct}%` }} />
        <div className="seekbar-thumb" style={{ left: `${playedPct}%` }} />
      </div>
    </div>
  );
}
