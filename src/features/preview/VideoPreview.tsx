import { useRef, useState, useEffect, useMemo } from 'react';
import { toast } from '@/shared/components/Toast';
import { SeekBar } from './SeekBar';
import { PlayIcon, PauseIcon, SkipBackIcon, SkipForwardIcon } from './icons';
import {
  nativeGetVolume,
  nativeSetVolume,
  nativeSetOrientation,
  nativeKeepScreenOn,
  nativeOpenExternalPlayer,
} from './nativePlayer';
import './preview.css';

interface VideoPreviewProps {
  url: string;
  fileName: string;
  onClose: () => void;
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const HIDE_DELAY = 2800;          // 控制层自动隐藏
const TAP_MAX_DELAY = 280;        // 单击/双击判定窗口
const GESTURE_MIN_PX = 12;        // 超过该位移才识别为手势
const FULL_SWIPE_SECONDS = 90;    // 满屏横滑对应的 seek 秒数
const SKIP_STEP = 10;             // 双击快进/快退步长
const SKIP_ACCUM_MS = 900;        // 连续双击累加窗口
const LONG_PRESS_MS = 350;        // 快进/快退按钮：按住超过该时长进入连续模式
const CONT_INTERVAL_MS = 200;     // 连续模式 tick 间隔
const CONT_STEP_SECONDS = 2;      // 连续模式每 tick 跳 2s（≈10 倍速）
const SCRUB_THROTTLE_MS = 150;    // 滑动中实时 seek 节流
const VOL_THROTTLE_MS = 90;       // 音量调节节流
const MIN_BRIGHTNESS = 0.15;

const MIME_MAP: Record<string, string> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
};

function formatTime(s: number): string {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

/** 用 canPlayType 预检格式（mkv/avi 在 WebView 基本不可播） */
function probeSupport(fileName: string): boolean {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  const mime = MIME_MAP[ext];
  if (!mime) return false;
  return document.createElement('video').canPlayType(mime) !== '';
}

type Indicator =
  | { kind: 'seek'; delta: number; target: number }
  | { kind: 'skip'; side: 'left' | 'right'; total: number }
  | { kind: 'volume'; value: number }
  | { kind: 'brightness'; value: number };

interface GestureState {
  startX: number;
  startY: number;
  rectLeft: number;
  startRatioX: number;
  mode: 'seek' | 'volume' | 'brightness' | null;
  startTime: number;
  startValue: number;
  width: number;
  height: number;
}

function VideoIndicator({ indicator, duration }: { indicator: Indicator; duration: number }) {
  if (indicator.kind === 'skip') {
    return (
      <div className={`preview-skip-indicator preview-skip-${indicator.side}`}>
        {indicator.side === 'left' ? '◀◀' : '▶▶'} {indicator.total}s
      </div>
    );
  }
  return (
    <div className="preview-seek-indicator">
      {indicator.kind === 'seek' && (
        <>
          <span className="preview-seek-direction">{indicator.delta >= 0 ? '▶▶' : '◀◀'}</span>
          <span className="preview-seek-value">
            {indicator.delta >= 0 ? '+' : ''}{Math.round(indicator.delta)}s
          </span>
          <span className="preview-seek-time">{formatTime(indicator.target)} / {formatTime(duration)}</span>
        </>
      )}
      {indicator.kind === 'volume' && (
        <>
          <span className="preview-seek-value">🔊 {Math.round(indicator.value * 100)}%</span>
          <div className="indicator-bar">
            <div className="indicator-bar-fill" style={{ width: `${indicator.value * 100}%` }} />
          </div>
        </>
      )}
      {indicator.kind === 'brightness' && (
        <>
          <span className="preview-seek-value">☀️ {Math.round(indicator.value * 100)}%</span>
          <div className="indicator-bar">
            <div className="indicator-bar-fill" style={{ width: `${indicator.value * 100}%` }} />
          </div>
        </>
      )}
    </div>
  );
}

export function VideoPreview({ url, fileName, onClose }: VideoPreviewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const gestureRef = useRef<GestureState | null>(null);
  const lastScrubRef = useRef(0);
  const volThrottleRef = useRef(0);
  const tapTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ at: number; x: number; y: number } | null>(null);
  const skipRef = useRef<{ side: 'left' | 'right'; total: number; at: number } | null>(null);
  const pressRef = useRef<{
    side: 'left' | 'right';
    total: number;
    delayTimer: number | null;
    intervalTimer: number | null;
  } | null>(null);
  const indicatorTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const lastSaveRef = useRef(0);
  const scrubbingRef = useRef(false);
  const nativeVolumeRef = useRef<boolean | null>(null);
  const fsTouchedRef = useRef(false);

  const [supported] = useState(() => probeSupport(fileName));
  const [error, setError] = useState<string | null>(
    supported ? null : '当前格式不支持在线播放，可尝试外部播放器'
  );
  const [loading, setLoading] = useState(supported);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [speed, setSpeed] = useState(() => Number(localStorage.getItem('vp-speed')) || 1);
  const [brightness, setBrightness] = useState(1);
  const [volume, setVolume] = useState(1);
  const [indicator, setIndicator] = useState<Indicator | null>(null);

  // 手势回调里需要读到最新值
  const durationRef = useRef(0);
  durationRef.current = duration;
  const playingRef = useRef(false);
  playingRef.current = playing;
  const volumeRef = useRef(1);
  volumeRef.current = volume;
  const brightnessRef = useRef(1);
  brightnessRef.current = brightness;

  // 断点续播的 key：host + 文件路径（token 变化不影响）
  const posKey = useMemo(() => {
    try {
      const u = new URL(url);
      return `vpos:${u.host}:${u.searchParams.get('path') || fileName}`;
    } catch {
      return `vpos:${fileName}`;
    }
  }, [url, fileName]);

  const savePosition = () => {
    const v = videoRef.current;
    if (!v || !Number.isFinite(v.duration) || v.duration <= 0) return;
    const t = v.currentTime;
    if (t >= v.duration - 10) {
      localStorage.removeItem(posKey);
    } else if (t > 3) {
      localStorage.setItem(posKey, String(Math.floor(t)));
    }
  };

  // 播放时保持屏幕常亮；读取系统音量
  useEffect(() => {
    nativeKeepScreenOn(true).catch(() => {});
    nativeGetVolume()
      .then(v => {
        nativeVolumeRef.current = true;
        setVolume(Math.max(0, Math.min(1, v)));
      })
      .catch(() => {
        nativeVolumeRef.current = false;
      });
    return () => {
      nativeKeepScreenOn(false).catch(() => {});
      nativeSetOrientation('portrait').catch(() => {});
    };
  }, []);

  // 全屏切换 → 请求横屏（应用本身竖屏设计，退出时恢复竖屏）
  useEffect(() => {
    if (!fullscreen && !fsTouchedRef.current) return; // 初始不打扰当前方向
    fsTouchedRef.current = true;
    nativeSetOrientation(fullscreen ? 'landscape' : 'portrait').catch(() => {});
  }, [fullscreen]);

  // 全屏时拦截返回键：先退全屏（capture 阶段，先于 App 的关闭预览逻辑）
  useEffect(() => {
    if (!fullscreen) return;
    const h = (e: Event) => {
      e.stopImmediatePropagation();
      setFullscreen(false);
    };
    window.addEventListener('android-back', h, true);
    return () => window.removeEventListener('android-back', h, true);
  }, [fullscreen]);

  // 卸载时保存进度
  useEffect(() => savePosition, [posKey]);

  const scheduleHide = () => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      if (playingRef.current) setControlsVisible(false);
    }, HIDE_DELAY);
  };

  // 播放中自动隐藏控制层；暂停时常驻
  useEffect(() => {
    if (playing) {
      scheduleHide();
    } else {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      setControlsVisible(true);
    }
  }, [playing]);

  const clearIndicatorSoon = (ms = 500) => {
    if (indicatorTimerRef.current) clearTimeout(indicatorTimerRef.current);
    indicatorTimerRef.current = window.setTimeout(() => setIndicator(null), ms);
  };

  const flashIndicator = (ind: Indicator) => {
    setIndicator(ind);
    clearIndicatorSoon(700);
  };

  const seekTo = (t: number, force = false) => {
    const v = videoRef.current;
    if (!v) return;
    const now = Date.now();
    if (!force && now - lastScrubRef.current < SCRUB_THROTTLE_MS) return;
    lastScrubRef.current = now;
    v.currentTime = Math.max(0, Math.min(durationRef.current || 0, t));
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  };

  const applyVolume = (value: number) => {
    setVolume(value);
    if (nativeVolumeRef.current === false) {
      if (videoRef.current) videoRef.current.volume = value;
      return;
    }
    const now = Date.now();
    if (now - volThrottleRef.current < VOL_THROTTLE_MS) return;
    volThrottleRef.current = now;
    nativeSetVolume(value).catch(() => {
      nativeVolumeRef.current = false;
      if (videoRef.current) videoRef.current.volume = value;
    });
  };

  const doSkip = (side: 'left' | 'right') => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(durationRef.current || 0, v.currentTime + (side === 'left' ? -SKIP_STEP : SKIP_STEP)));
    const now = Date.now();
    const prev = skipRef.current;
    const total = prev && prev.side === side && now - prev.at < SKIP_ACCUM_MS ? prev.total + SKIP_STEP : SKIP_STEP;
    skipRef.current = { side, total, at: now };
    flashIndicator({ kind: 'skip', side, total });
  };

  /** 快进/快退按钮：按下开始计时，松开时未进入长按模式则视为单击 ±10s */
  const startPress = (side: 'left' | 'right') => {
    endPress();
    scheduleHide();
    pressRef.current = {
      side,
      total: 0,
      intervalTimer: null,
      delayTimer: window.setTimeout(() => {
        const p = pressRef.current;
        if (!p) return;
        p.delayTimer = null;
        p.intervalTimer = window.setInterval(() => {
          const v = videoRef.current;
          if (!v) return;
          const dir = p.side === 'left' ? -CONT_STEP_SECONDS : CONT_STEP_SECONDS;
          v.currentTime = Math.max(0, Math.min(durationRef.current || 0, v.currentTime + dir));
          p.total += CONT_STEP_SECONDS;
          setIndicator({ kind: 'skip', side: p.side, total: p.total });
        }, CONT_INTERVAL_MS);
      }, LONG_PRESS_MS),
    };
  };

  const endPress = () => {
    const p = pressRef.current;
    pressRef.current = null;
    if (!p) return;
    if (p.delayTimer !== null) clearTimeout(p.delayTimer);
    if (p.intervalTimer !== null) {
      clearInterval(p.intervalTimer);
      savePosition();
      clearIndicatorSoon();
    } else {
      doSkip(p.side);
    }
  };

  const handleDoubleTap = (clientX: number, g: GestureState) => {
    const ratio = (clientX - g.rectLeft) / g.width;
    if (ratio < 1 / 3) doSkip('left');
    else if (ratio > 2 / 3) doSkip('right');
    else togglePlay();
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (error) return;
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    const t = e.touches[0];
    const rect = e.currentTarget.getBoundingClientRect();
    gestureRef.current = {
      startX: t.clientX,
      startY: t.clientY,
      rectLeft: rect.left,
      startRatioX: (t.clientX - rect.left) / rect.width,
      mode: null,
      startTime: videoRef.current?.currentTime || 0,
      startValue: 0,
      width: rect.width,
      height: rect.height,
    };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const g = gestureRef.current;
    if (!g || error) return;
    const t = e.touches[0];
    const dx = t.clientX - g.startX;
    const dy = t.clientY - g.startY;

    if (!g.mode) {
      if (Math.abs(dx) < GESTURE_MIN_PX && Math.abs(dy) < GESTURE_MIN_PX) return;
      if (Math.abs(dx) > Math.abs(dy)) {
        g.mode = 'seek';
      } else {
        g.mode = g.startRatioX < 0.5 ? 'brightness' : 'volume';
        g.startValue = g.mode === 'brightness' ? brightnessRef.current : volumeRef.current;
      }
    }

    if (g.mode === 'seek') {
      const span = Math.min(durationRef.current || FULL_SWIPE_SECONDS, FULL_SWIPE_SECONDS);
      const target = Math.max(0, Math.min(durationRef.current || 0, g.startTime + (dx / g.width) * span));
      setIndicator({ kind: 'seek', delta: target - g.startTime, target });
      seekTo(target);
    } else {
      const value = Math.max(0, Math.min(1, g.startValue - dy / g.height));
      if (g.mode === 'brightness') {
        const b = Math.max(MIN_BRIGHTNESS, value);
        setBrightness(b);
        setIndicator({ kind: 'brightness', value: b });
      } else {
        applyVolume(value);
        setIndicator({ kind: 'volume', value });
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const g = gestureRef.current;
    gestureRef.current = null;
    if (!g || error) return;
    if (playingRef.current) scheduleHide();

    if (g.mode) {
      if (g.mode === 'seek') {
        const t = e.changedTouches[0];
        const dx = t.clientX - g.startX;
        const span = Math.min(durationRef.current || FULL_SWIPE_SECONDS, FULL_SWIPE_SECONDS);
        seekTo(g.startTime + (dx / g.width) * span, true);
        savePosition();
      }
      clearIndicatorSoon();
      return;
    }

    // 单击/双击判定
    const t = e.changedTouches[0];
    const now = Date.now();
    const lt = lastTapRef.current;
    const isDouble =
      lt && now - lt.at < TAP_MAX_DELAY &&
      Math.abs(t.clientX - lt.x) < 48 && Math.abs(t.clientY - lt.y) < 48;

    if (isDouble) {
      if (tapTimerRef.current) {
        clearTimeout(tapTimerRef.current);
        tapTimerRef.current = null;
      }
      lastTapRef.current = null;
      handleDoubleTap(t.clientX, g);
    } else {
      lastTapRef.current = { at: now, x: t.clientX, y: t.clientY };
      tapTimerRef.current = window.setTimeout(() => {
        tapTimerRef.current = null;
        setControlsVisible(v => !v);
      }, TAP_MAX_DELAY);
    }
  };

  const cycleSpeed = () => {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    setSpeed(next);
    if (videoRef.current) videoRef.current.playbackRate = next;
    localStorage.setItem('vp-speed', String(next));
    scheduleHide();
  };

  const handleOpenExternal = () => {
    const ext = fileName.split('.').pop()?.toLowerCase() || '';
    nativeOpenExternalPlayer(url, MIME_MAP[ext] || 'video/*').catch(e =>
      toast.error(typeof e === 'string' ? e : '没有可用的外部播放器')
    );
  };

  return (
    <div className="preview-fullscreen">
      <div
        className="preview-body preview-video-stage"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onContextMenu={e => e.preventDefault()}
      >
        {supported && (
          <video
            ref={videoRef}
            src={url}
            playsInline
            autoPlay
            preload="auto"
            className="preview-video"
            onLoadedMetadata={e => {
              const v = e.currentTarget;
              v.playbackRate = speed;
              setDuration(v.duration);
              const saved = Number(localStorage.getItem(posKey) || 0);
              if (saved > 5 && Number.isFinite(v.duration) && saved < v.duration - 10) {
                v.currentTime = saved;
                toast.info(`已从 ${formatTime(saved)} 继续播放`);
              }
            }}
            onCanPlay={() => setLoading(false)}
            onWaiting={() => setLoading(true)}
            onPlaying={() => {
              setLoading(false);
              setPlaying(true);
            }}
            onPlay={() => setPlaying(true)}
            onPause={() => {
              setPlaying(false);
              savePosition();
            }}
            onTimeUpdate={e => {
              // 拖进度条期间由 SeekBar 主导显示，避免时间标签闪烁
              if (scrubbingRef.current) return;
              setCurrentTime(e.currentTarget.currentTime);
              const now = Date.now();
              if (now - lastSaveRef.current > 5000) {
                lastSaveRef.current = now;
                savePosition();
              }
            }}
            onProgress={e => {
              const v = e.currentTarget;
              if (v.buffered.length > 0) setBuffered(v.buffered.end(v.buffered.length - 1));
            }}
            onEnded={() => {
              localStorage.removeItem(posKey);
              setPlaying(false);
            }}
            onError={() => setError('播放失败，可能是格式不支持或网络异常')}
          />
        )}

        {/* 亮度遮罩 */}
        {brightness < 1 && (
          <div className="video-brightness-mask" style={{ opacity: 1 - brightness }} />
        )}

        {/* 缓冲 loading */}
        {loading && !error && <div className="video-spinner" />}

        {/* 手势指示器 */}
        {indicator && <VideoIndicator indicator={indicator} duration={duration} />}

        {/* 错误面板 */}
        {error && (
          <div className="video-error-panel">
            <div className="video-error-text">{error}</div>
            <button className="video-error-btn" onClick={handleOpenExternal}>
              外部播放器打开
            </button>
            <button className="video-error-btn video-error-btn-ghost" onClick={onClose}>
              返回
            </button>
          </div>
        )}

        {/* 控制层：容器 pointer-events:none 不挡手势，只顶/底栏和中央按钮可点 */}
        {!error && (
          <div className={`video-controls${controlsVisible ? '' : ' video-controls-hidden'}`}>
            <div
              className="video-topbar"
              onTouchStart={e => e.stopPropagation()}
              onTouchMove={e => e.stopPropagation()}
              onTouchEnd={e => e.stopPropagation()}
            >
              <button className="video-btn" onClick={onClose} aria-label="返回">
                ←
              </button>
              <div className="video-title">{fileName}</div>
            </div>
            {/* 暂停时中央播放按钮 */}
            {!playing && !loading && (
              <button
                className="video-center-play"
                onClick={togglePlay}
                onTouchStart={e => e.stopPropagation()}
                onTouchEnd={e => e.stopPropagation()}
              >
                <PlayIcon size={32} />
              </button>
            )}
            <div
              className="video-bottombar"
              onTouchStart={e => e.stopPropagation()}
              onTouchMove={e => e.stopPropagation()}
              onTouchEnd={e => e.stopPropagation()}
            >
              {/* 中下方三按钮：快退 / 播放·暂停 / 快进（点按 ±10s，长按连续走） */}
              <div className="video-center-controls">
                <button
                  className="video-btn video-skip-btn"
                  onPointerDown={e => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    startPress('left');
                  }}
                  onPointerUp={endPress}
                  onPointerLeave={endPress}
                  onPointerCancel={endPress}
                  onContextMenu={e => e.preventDefault()}
                >
                  <SkipBackIcon />
                  10s
                </button>
                <button className="video-btn video-play-btn-lg" onClick={togglePlay} aria-label={playing ? '暂停' : '播放'}>
                  {playing ? <PauseIcon size={32} /> : <PlayIcon size={32} />}
                </button>
                <button
                  className="video-btn video-skip-btn"
                  onPointerDown={e => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    startPress('right');
                  }}
                  onPointerUp={endPress}
                  onPointerLeave={endPress}
                  onPointerCancel={endPress}
                  onContextMenu={e => e.preventDefault()}
                >
                  10s
                  <SkipForwardIcon />
                </button>
              </div>
              <div className="video-progress-row">
                <span className="video-time">{formatTime(currentTime)}</span>
                <SeekBar
                  current={currentTime}
                  duration={duration}
                  buffered={buffered}
                  onScrub={t => {
                    scrubbingRef.current = true;
                    setCurrentTime(t);
                    seekTo(t);
                  }}
                  onScrubEnd={t => {
                    setCurrentTime(t);
                    seekTo(t, true);
                    savePosition();
                    scrubbingRef.current = false;
                  }}
                />
                <span className="video-time">{formatTime(duration)}</span>
              </div>
              <div className="video-actions-row">
                <button className="video-btn video-speed-btn" onClick={cycleSpeed}>
                  {speed}x
                </button>
                <div className="video-actions-spacer" />
                <button className="video-btn" onClick={() => setFullscreen(f => !f)}>
                  {fullscreen ? '退出全屏' : '全屏'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
