import { useRef, useState } from 'react';
import { SeekBar } from './SeekBar';
import { PlayIcon, PauseIcon } from './icons';
import './preview.css';

interface AudioPreviewProps {
  url: string;
  fileName: string;
  onClose: () => void;
}

function formatTime(s: number): string {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

export function AudioPreview({ url, fileName, onClose }: AudioPreviewProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const scrubbingRef = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const togglePlay = () => {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) a.play().catch(() => {});
    else a.pause();
  };

  return (
    <div className="preview-fullscreen">
      <div className="preview-header">
        <button className="preview-close" onClick={onClose} aria-label="返回">
          ←
        </button>
        <div className="preview-title">{fileName}</div>
      </div>
      <div className="preview-body preview-audio-body">
        <div className="audio-icon">🎵</div>
        {error ? (
          <div className="preview-error">{error}</div>
        ) : (
          <>
            <button className="audio-play-btn" onClick={togglePlay}>
              {playing ? <PauseIcon size={26} /> : <PlayIcon size={26} />}
            </button>
            <div className="audio-controls-row">
              <span className="video-time">{formatTime(currentTime)}</span>
              <SeekBar
                current={currentTime}
                duration={duration}
                buffered={buffered}
                onScrub={t => {
                  scrubbingRef.current = true;
                  setCurrentTime(t);
                }}
                onScrubEnd={t => {
                  if (audioRef.current) audioRef.current.currentTime = t;
                  setCurrentTime(t);
                  scrubbingRef.current = false;
                }}
              />
              <span className="video-time">{formatTime(duration)}</span>
            </div>
          </>
        )}
        <audio
          ref={audioRef}
          src={url}
          autoPlay
          preload="auto"
          onLoadedMetadata={e => setDuration(e.currentTarget.duration)}
          onTimeUpdate={e => {
            // 拖动进度条期间由 SeekBar 主导显示
            if (scrubbingRef.current) return;
            setCurrentTime(e.currentTarget.currentTime);
          }}
          onProgress={e => {
            const a = e.currentTarget;
            if (a.buffered.length > 0) setBuffered(a.buffered.end(a.buffered.length - 1));
          }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onError={() => setError('无法播放该音频格式')}
        />
      </div>
    </div>
  );
}
