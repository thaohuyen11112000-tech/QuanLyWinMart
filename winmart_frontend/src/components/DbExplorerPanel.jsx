import { useMemo, useState } from 'react';
import { SectionHeader, DetailModal } from './HierarchyUi.jsx';

export default function DbExplorerPanel({
  title = 'Quản lý dữ liệu cơ sở dữ liệu',
  description = 'Chọn bảng hoặc nhóm dữ liệu bên trái để tra cứu và thao tác',
  tables = [], // [{ id, label, count, columns: [{ key, label, render? }], rows: [], filterKey?, filterOptions? }]
  defaultTableId = '',
  onCreateClick = null,
  createLabel = '+ Thêm mới',
  onEditRow = null,
  onDeleteRow = null,
}) {
  const initialId = defaultTableId || (tables[0] ? tables[0].id : '');
  const [activeTableId, setActiveTableId] = useState(initialId);
  const [keyword, setKeyword] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [sortBy, setSortBy] = useState('');
  const [sortDir, setSortDir] = useState('asc');
  const [inspectedRow, setInspectedRow] = useState(null);

  const currentTable = useMemo(() => {
    return tables.find((t) => t.id === activeTableId) || tables[0] || null;
  }, [tables, activeTableId]);

  const rows = Array.isArray(currentTable?.rows) ? currentTable.rows : [];
  const columns = Array.isArray(currentTable?.columns) ? currentTable.columns : [];

  const filterOptions = useMemo(() => {
    if (!currentTable?.filterKey) return [];
    if (Array.isArray(currentTable.filterOptions) && currentTable.filterOptions.length > 0) {
      return currentTable.filterOptions;
    }
    const setVals = new Set();
    rows.forEach((r) => {
      const v = r?.[currentTable.filterKey];
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        setVals.add(String(v));
      }
    });
    return Array.from(setVals);
  }, [currentTable, rows]);

  const filteredRows = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const list = rows.filter((row) => {
      if (groupFilter && currentTable?.filterKey) {
        if (String(row?.[currentTable.filterKey] ?? '') !== groupFilter) return false;
      }
      if (!q) return true;
      return Object.values(row || {}).some((val) =>
        String(val ?? '').toLowerCase().includes(q)
      );
    });

    if (!sortBy) return list;
    return [...list].sort((a, b) => {
      const va = a?.[sortBy] ?? '';
      const vb = b?.[sortBy] ?? '';
      const na = Number(va);
      const nb = Number(vb);
      let cmp = 0;
      if (!Number.isNaN(na) && !Number.isNaN(nb) && String(va) !== '' && String(vb) !== '') {
        cmp = na - nb;
      } else {
        cmp = String(va).localeCompare(String(vb), 'vi', { numeric: true });
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [rows, keyword, groupFilter, currentTable, sortBy, sortDir]);

  const handleSelectTable = (id) => {
    setActiveTableId(id);
    setGroupFilter('');
    setKeyword('');
    setSortBy('');
  };

  const toggleSort = (colKey) => {
    if (sortBy === colKey) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(colKey);
      setSortDir('asc');
    }
  };

  if (!currentTable) return null;

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '230px minmax(0, 1fr)',
        gap: '14px',
        alignItems: 'start',
      }}
    >
      {/* CỘT TRÁI: CHỌN BẢNG CSDL & BỘ LỌC NHÓM */}
      <aside className="card" style={{ padding: '12px' }}>
        <div
          style={{
            fontSize: '12px',
            fontWeight: 700,
            color: '#D32F2F',
            textTransform: 'uppercase',
            padding: '4px 8px 8px 8px',
            borderBottom: '1px solid #E5E7EB',
            marginBottom: '8px',
          }}
        >
          Bảng cơ sở dữ liệu
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
          {tables.map((t) => {
            const isActive = t.id === currentTable.id;
            const totalCount = t.count ?? (Array.isArray(t.rows) ? t.rows.length : 0);
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSelectTable(t.id)}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '7px 10px',
                  fontSize: '13px',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '6px',
                  background: isActive ? '#FEF2F2' : 'transparent',
                  color: isActive ? '#D32F2F' : '#1F2937',
                  fontWeight: isActive ? 700 : 500,
                }}
              >
                <span>{t.label}</span>
                <span style={{ fontSize: '11.5px', color: '#6B7280' }}>{totalCount}</span>
              </button>
            );
          })}
        </div>

        {filterOptions.length > 0 && (
          <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid #E5E7EB' }}>
            <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6B7280', padding: '0 8px 6px 8px' }}>
              Lọc theo {currentTable.filterLabel || currentTable.filterKey}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <button
                type="button"
                onClick={() => setGroupFilter('')}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  border: 'none',
                  borderRadius: '5px',
                  padding: '5px 8px',
                  fontSize: '12px',
                  cursor: 'pointer',
                  background: groupFilter === '' ? '#FEF2F2' : 'transparent',
                  color: groupFilter === '' ? '#D32F2F' : '#374151',
                  fontWeight: groupFilter === '' ? 700 : 400,
                }}
              >
                Tất cả
              </button>
              {filterOptions.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setGroupFilter(groupFilter === opt ? '' : opt)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    border: 'none',
                    borderRadius: '5px',
                    padding: '5px 8px',
                    fontSize: '12px',
                    cursor: 'pointer',
                    background: groupFilter === opt ? '#FEF2F2' : 'transparent',
                    color: groupFilter === opt ? '#D32F2F' : '#374151',
                    fontWeight: groupFilter === opt ? 700 : 400,
                  }}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>

      {/* CỘT PHẢI: DỮ LIỆU BẢNG CSDL */}
      <section className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            flexWrap: 'wrap',
            marginBottom: '10px',
          }}
        >
          <SectionHeader
            title={`${title} · ${currentTable.label}`}
            description={description}
            badge={`${filteredRows.length} bản ghi`}
          />

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm trong bảng..."
              style={{ width: '190px', fontSize: '13px', padding: '6px 9px' }}
            />
            {onCreateClick && (
              <button
                type="button"
                className="btn-red"
                style={{ padding: '7px 12px', fontSize: '12.5px' }}
                onClick={() => onCreateClick(currentTable.id)}
              >
                {createLabel}
              </button>
            )}
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    onClick={() => toggleSort(col.key)}
                    style={{ cursor: 'pointer', userSelect: 'none' }}
                    title="Bấm để sắp xếp"
                  >
                    {col.label}{' '}
                    {sortBy === col.key ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                  </th>
                ))}
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length + 1} style={{ textAlign: 'center', color: '#6B7280', padding: '20px' }}>
                    Không có bản ghi nào khớp điều kiện.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, idx) => (
                  <tr key={row.id || row.MaSP || row.MaNV || row.MaKM || row.MaHD || idx}>
                    {columns.map((col) => (
                      <td key={col.key}>
                        {col.render ? col.render(row) : (row?.[col.key] ?? '-')}
                      </td>
                    ))}
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          className="btn-outline"
                          style={{ padding: '4px 8px', fontSize: '12px' }}
                          onClick={() => setInspectedRow(row)}
                        >
                          Chi tiết
                        </button>
                        {onEditRow && (
                          <button
                            type="button"
                            className="btn-outline"
                            style={{ padding: '4px 8px', fontSize: '12px' }}
                            onClick={() => onEditRow(row, currentTable.id)}
                          >
                            Sửa
                          </button>
                        )}
                        {onDeleteRow && (
                          <button
                            type="button"
                            className="logout-btn"
                            style={{ padding: '4px 8px', fontSize: '12px' }}
                            onClick={() => onDeleteRow(row, currentTable.id)}
                          >
                            Xóa
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {inspectedRow && (
        <DetailModal
          title={`Chi tiết bản ghi · ${currentTable.label}`}
          width="480px"
          onClose={() => setInspectedRow(null)}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px' }}>
            {Object.entries(inspectedRow).map(([k, v]) => (
              <div
                key={k}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '12px',
                  padding: '6px 0',
                  borderBottom: '1px solid #F3F4F6',
                }}
              >
                <span style={{ color: '#6B7280', fontWeight: 600 }}>{k}</span>
                <span style={{ color: '#111827', textAlign: 'right', wordBreak: 'break-word' }}>
                  {v === null || v === undefined || v === '' ? '-' : String(v)}
                </span>
              </div>
            ))}
          </div>
        </DetailModal>
      )}
    </div>
  );
}