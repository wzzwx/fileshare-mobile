/** 播放器用 SVG 图标（不用 emoji，避免 Android 上渲染成彩色且大小不可控） */

export function PlayIcon({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M8 5.5v13l11-6.5z" />
    </svg>
  );
}

export function PauseIcon({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M6.5 5h3.5v14H6.5zM14 5h3.5v14H14z" />
    </svg>
  );
}

export function RotateIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 5V1.8L6.8 6 12 10.2V7c2.8 0 5 2.2 5 5s-2.2 5-5 5-5-2.2-5-5H4.8c0 4 3.2 7.2 7.2 7.2s7.2-3.2 7.2-7.2S16 4.8 12 4.8V5z" />
    </svg>
  );
}

/** 双三角快退/快进（不用 ◀◀ emoji，避免 Android 渲染成彩色按钮） */
export function SkipBackIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M11.5 12l8-5.5v11zM11 6.5l-8 5.5 8 5.5z" />
    </svg>
  );
}

export function SkipForwardIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12.5 12l-8 5.5v-11zM13 17.5l8-5.5-8-5.5z" />
    </svg>
  );
}
