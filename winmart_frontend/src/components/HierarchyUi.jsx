export function BreadcrumbBar({ items = [], onBack }) {
  return (
    <nav
      aria-label="Đường dẫn phân cấp"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        flexWrap: 'wrap',
        background: '#f9fafb',
        border: '1px solid #e5e7eb',
        borderRadius: '8px',
        padding: '8px 12px',
        marginBottom: '12px',
        fontSize: '13px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <span key={`${item.label}-${idx}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              {idx > 0 && <span style={{ color: '#9ca3af' }}>›</span>}
              {item.onClick && !isLast ? (
                <button
                  type="button"
                  onClick={item.onClick}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    padding: '2px 4px',
                    color: '#D32F2F',
                    fontWeight: 600,
                    cursor: 'pointer',
                    textDecoration: 'underline',
                    fontSize: '13px',
                  }}
                >
                  {item.label}
                </button>
              ) : (
                <span style={{ fontWeight: isLast ? 700 : 500, color: isLast ? '#111827' : '#4b5563' }}>
                  {item.label}
                </span>
              )}
            </span>
          );
        })}
      </div>

      {onBack && items.length > 1 && (
        <button
          type="button"
          className="btn-outline"
          style={{ padding: '4px 10px', fontSize: '12px', minHeight: 'auto' }}
          onClick={onBack}
        >
          ← Quay lại
        </button>
      )}
    </nav>
  );
}

export function DetailModal({ title, subtitle, onClose, width = '640px', children }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(17, 24, 39, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1050,
        padding: '16px',
      }}
    >
      <div
        className="card"
        style={{
          width,
          maxWidth: '100%',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: 'inset 0 6px 0 #D32F2F, 0 14px 34px rgba(0,0,0,0.22)',
          paddingTop: '22px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '12px',
            borderBottom: '1px solid #e5e7eb',
            paddingBottom: '10px',
            marginBottom: '14px',
          }}
        >
          <div>
            <h3 style={{ color: '#D32F2F', fontSize: '17px' }}>{title}</h3>
            {subtitle && (
              <div style={{ fontSize: '12.5px', color: '#6b7280', marginTop: '2px' }}>{subtitle}</div>
            )}
          </div>
          <button
            type="button"
            className="btn-outline"
            style={{ padding: '4px 10px', fontSize: '12.5px', minHeight: 'auto' }}
            onClick={onClose}
          >
            Đóng ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function TierHeader({ level, title, description }) {
  return (
    <div style={{ marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
      <span
        style={{
          background: '#fef2f2',
          color: '#D32F2F',
          border: '1px solid #fecaca',
          fontSize: '11px',
          fontWeight: 700,
          padding: '2px 8px',
          borderRadius: '999px',
        }}
      >
        {level}
      </span>
      <span style={{ fontWeight: 700, fontSize: '14.5px', color: '#111827' }}>{title}</span>
      {description && <span style={{ fontSize: '12.5px', color: '#6b7280' }}>— {description}</span>}
    </div>
  );
}
