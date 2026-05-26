import './Breadcrumb.css';

interface BreadcrumbProps {
  path: string;
  onNavigate: (path: string) => void;
}

export function Breadcrumb({ path, onNavigate }: BreadcrumbProps) {
  const segments = path ? path.split('/') : [];

  return (
    <div className="breadcrumb">
      <button className="breadcrumb-segment" onClick={() => onNavigate('')}>
        根目录
      </button>
      {segments.map((seg, i) => {
        const segPath = segments.slice(0, i + 1).join('/');
        const isLast = i === segments.length - 1;
        return (
          <span key={segPath} className="breadcrumb-item">
            <span className="breadcrumb-separator">/</span>
            <button
              className={`breadcrumb-segment ${isLast ? 'breadcrumb-current' : ''}`}
              onClick={() => onNavigate(segPath)}
            >
              {seg}
            </button>
          </span>
        );
      })}
    </div>
  );
}
