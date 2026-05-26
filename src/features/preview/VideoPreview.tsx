import { useRef, useState, useCallback } from 'react';
import './preview.css';

interface VideoPreviewProps {
  url: string;
  fileName: string;
  onClose: () => void;
}

const SEEK_THRESHOLD = 8; // px: swipe beyond this = seek, below = tap (play/pause)
const PX_PER_SECOND = 8;  // 8px swipe = 1 second seek

export function VideoPreview({ url, fileName: _fileName, onClose: _onClose }: VideoPreviewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const seekingRef = useRef(false);
  const [seekDelta, setSeekDelta] = useState<number | null>(null);
  const [seekTime, setSeekTime] = useState('');

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, '0')}`;
  };

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      time: Date.now(),
    };
    seekingRef.current = false;
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (!touchStartRef.current || !videoRef.current) return;
    const dx = e.touches[0].clientX - touchStartRef.current.x;
    if (!seekingRef.current && Math.abs(dx) > SEEK_THRESHOLD) {
      seekingRef.current = true;
    }
    if (seekingRef.current) {
      e.preventDefault();
      const deltaSec = Math.round(dx / PX_PER_SECOND);
      const video = videoRef.current;
      const newTime = Math.max(0, Math.min(video.duration || 0, video.currentTime + deltaSec));
      setSeekDelta(deltaSec);
      setSeekTime(formatTime(newTime));
    }
  }, []);

  const handleTouchEnd = useCallback(() => {
    if (!touchStartRef.current || !videoRef.current) return;
    const video = videoRef.current;

    if (seekingRef.current && seekDelta !== null) {
      const newTime = Math.max(0, Math.min(video.duration || 0, video.currentTime + seekDelta));
      video.currentTime = newTime;
      setSeekDelta(null);
      setSeekTime('');
    } else {
      // Short tap = toggle play/pause
      if (video.paused) {
        video.play();
      } else {
        video.pause();
      }
    }
    touchStartRef.current = null;
    seekingRef.current = false;
  }, [seekDelta]);

  return (
    <div className="preview-fullscreen">
      <div
        className="preview-body preview-video-touch"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <video
          ref={videoRef}
          src={url}
          controls
          controlsList="nodownload nofullscreen noremoteplayback"
          autoPlay
          playsInline
          className="preview-video"
        />
        {seekDelta !== null && (
          <div className="preview-seek-indicator">
            <span className="preview-seek-direction">{seekDelta > 0 ? '▶▶' : '◀◀'}</span>
            <span className="preview-seek-value">{seekDelta > 0 ? '+' : ''}{seekDelta}s</span>
            <span className="preview-seek-time">{seekTime}</span>
          </div>
        )}
      </div>
    </div>
  );
}
