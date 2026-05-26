import './ProgressBar.css';

interface ProgressBarProps {
  percent: number;
  status: 'active' | 'success' | 'paused' | 'error';
}

export function ProgressBar({ percent, status }: ProgressBarProps) {
  const clampedPercent = Math.min(100, Math.max(0, percent));

  return (
    <div className={`progress-bar progress-bar-${status}`}>
      <div className="progress-bar-fill" style={{ width: `${clampedPercent}%` }} />
    </div>
  );
}
