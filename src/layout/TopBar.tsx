import './TopBar.css';

interface TopBarProps {
  title?: string;
  subtitle?: React.ReactNode;
  left?: React.ReactNode;
  right?: React.ReactNode;
}

export function TopBar({ title, subtitle, left, right }: TopBarProps) {
  return (
    <div className="top-bar">
      {left && <div className="top-bar-left">{left}</div>}
      <div className="top-bar-center">
        {title && <div className="top-bar-title">{title}</div>}
        {subtitle && <div className="top-bar-subtitle">{subtitle}</div>}
      </div>
      {right && <div className="top-bar-right">{right}</div>}
    </div>
  );
}
