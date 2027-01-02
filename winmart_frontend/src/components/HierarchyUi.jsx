import { useEffect, useRef, useState } from 'react';

export function ActionOverflowMenu({ label = '⋯ Thao tác khác', items = [], compact = false }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const visibleItems = (items || []).filter((it) => it && !it.hidden);
  if (visibleItems.length === 0) return null;

  return (
    <div className="wm-overflow-wrap" ref={wrapRef}>
      <button
        type="button"
        className="wm-overflow-trigger"
        style={compact ? { padding: '4px 8px', fontSize: '12px' } : undefined}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        {label}
      </button>
      {open && (
        <div className="wm-overflow-menu" role="menu">
          {visibleItems.map((it) => (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              className={`wm-overflow-item ${it.danger ? 'danger' : ''}`}
              disabled={Boolean(it.disabled)}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                it.onClick?.();
              }}
            >
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function BreadcrumbBar({ items = [], onBack }) {
  return (
    <nav
      aria-label="Đường dẫn điều hướng"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        flexWrap: 'wrap',
        background: '#F7F8FA',
        border: '1px solid #E5E7EB',
        borderRadius: '8px',
        padding: '8px 12px',
        marginBottom: '14px',
        fontSize: '13px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <span key={`${item.label}-${idx}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              {idx > 0 && <span style={{ color: '#9CA3AF' }}>/</span>}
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
                    fontSize: '13px',
                  }}
                >
                  {item.label}
                </button>
              ) : (
                <span style={{ fontWeight: isLast ? 700 : 500, color: isLast ? '#1F2937' : '#4B5563' }}>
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
          boxShadow: 'inset 0 5px 0 #D32F2F, 0 14px 34px rgba(0,0,0,0.22)',
          paddingTop: '22px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '12px',
            borderBottom: '1px solid #E5E7EB',
            paddingBottom: '10px',
            marginBottom: '14px',
          }}
        >
          <div>
            <h3 style={{ color: '#D32F2F', fontSize: '17px' }}>{title}</h3>
            {subtitle && (
              <div style={{ fontSize: '12.5px', color: '#6B7280', marginTop: '2px' }}>{subtitle}</div>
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

export function SectionHeader({ title, description, badge }) {
  return (
    <div
      style={{
        marginBottom: '10px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        flexWrap: 'wrap',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
        <div style={{ fontWeight: 700, fontSize: '15px', color: '#1F2937' }}>{title}</div>
        {description && <span style={{ fontSize: '12px', color: '#64748B' }}>— {description}</span>}
      </div>
      {badge && (
        <span
          style={{
            background: '#FEF2F2',
            color: '#D32F2F',
            border: '1px solid #FECACA',
            fontSize: '11.5px',
            fontWeight: 700,
            padding: '2px 10px',
            borderRadius: '999px',
          }}
        >
          {badge}
        </span>
      )}
    </div>
  );
}
