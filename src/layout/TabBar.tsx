import './TabBar.css';

type TabKey = 'files' | 'transfer' | 'connection';

interface TabBarProps {
  active: TabKey;
  onChange: (tab: TabKey) => void;
  transferCount?: number;
}

const tabs: { key: TabKey; label: string; icon: string }[] = [
  { key: 'connection', label: '连接', icon: '🔗' },
  { key: 'files', label: '文件', icon: '📁' },
  { key: 'transfer', label: '传输', icon: '⇅' },
];

export function TabBar({ active, onChange, transferCount = 0 }: TabBarProps) {
  return (
    <div className="tab-bar">
      {tabs.map(({ key, label, icon }) => (
        <button
          key={key}
          className={`tab-bar-item ${active === key ? 'tab-bar-active' : ''}`}
          onClick={() => onChange(key)}
        >
          <span className="tab-bar-icon">{icon}</span>
          <span className="tab-bar-label">{label}</span>
          {key === 'transfer' && transferCount > 0 && (
            <span className="tab-bar-badge">{transferCount > 99 ? '99+' : transferCount}</span>
          )}
        </button>
      ))}
    </div>
  );
}
