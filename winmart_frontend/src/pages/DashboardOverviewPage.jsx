import { useEffect, useMemo, useState } from 'react';
import {
  getPromotionsApi,
  getRecentInvoicesApi,
  getReportSummaryApi,
  getRetailChartsApi,
  getWarehouseProductsApi,
} from '../api';
import { FULL_CATALOG_PRODUCTS } from '../data/fullCatalog.js';
import { getProductImageSrc, handleProductImageError } from '../data/catalogImages.js';
import { loadWinxMembers } from '../data/winxMemberStore.js';
import {
  STAFF_OPS_EVENT,
  getTodayShiftAttendance,
  loadAllSupportTickets,
  loadApprovalQueue,
  loadInternalNotices,
  loadStaffOnlineOrders,
  loadStoreTarget,
  loadStoreTasks,
  markInternalNoticeRead,
  recordEmployeeClock,
} from '../utils/staffOperationsStore.js';

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

const formatCompactVnd = (val) => {
  const num = Number(val) || 0;
  if (num >= 1000000000) return `${(num / 1000000000).toFixed(1).replace(/\.0$/, '')} tỷ đ`;
  if (num >= 1000000) return `${(num / 1000000).toFixed(1).replace(/\.0$/, '')}tr`;
  if (num >= 1000) return `${Math.round(num / 1000)}k`;
  return `${num}đ`;
};

const readLocalInvoicesSafe = () => {
  const seen = new Set();
  const out = [];
  ['winmart_local_synced_invoices_v1', 'winmart_pos_invoices_sync_v1'].forEach((k) => {
    try {
      const raw = localStorage.getItem(k);
      const parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return;
      parsed.forEach((row) => {
        const id = String(row?.MaHD || row?.mahd || '').trim();
        if (id && seen.has(id)) return;
        if (id) seen.add(id);
        out.push(row);
      });
    } catch {}
  });
  return out;
};

export default function DashboardOverviewPage({
  quickData = {},
  user = null,
  storeRole = 'manager',
  canUsePos = true,
  isManager = false,
  onNavigateTab,
  onOpenShelf,
}) {
  const [opsTick, setOpsTick] = useState(0);
  useEffect(() => {
    const onOps = () => setOpsTick((t) => t + 1);
    window.addEventListener(STAFF_OPS_EVENT, onOps);
    window.addEventListener('storage', onOps);
    return () => {
      window.removeEventListener(STAFF_OPS_EVENT, onOps);
      window.removeEventListener('storage', onOps);
    };
  }, []);
  const [report, setReport] = useState(null);
  const [retailCharts, setRetailCharts] = useState(null);
  const [invoices, setInvoices] = useState(() =>
    Array.isArray(quickData?.quickInvoices) && quickData.quickInvoices.length > 0
      ? quickData.quickInvoices
      : readLocalInvoicesSafe()
  );
  const [products, setProducts] = useState(() =>
    Array.isArray(quickData?.quickProducts) && quickData.quickProducts.length > 0
      ? quickData.quickProducts
      : FULL_CATALOG_PRODUCTS
  );
  const [promotions, setPromotions] = useState(() =>
    Array.isArray(quickData?.quickPromos) ? quickData.quickPromos : []
  );
  const [rangeDays, setRangeDays] = useState(7);
  const [hoveredIdx, setHoveredIdx] = useState(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getReportSummaryApi().catch(() => null),
      getRetailChartsApi().catch(() => null),
      getRecentInvoicesApi().catch(() => null),
      getWarehouseProductsApi().catch(() => null),
      getPromotionsApi().catch(() => null),
    ]).then(([rep, charts, invs, prods, promos]) => {
      if (cancelled) return;
      if (rep) setReport(rep);
      if (charts) setRetailCharts(charts);
      if (Array.isArray(invs) && invs.length > 0) {
        const local = readLocalInvoicesSafe();
        const seen = new Set();
        const merged = [];
        [...local, ...invs].forEach((row) => {
          const id = String(pick(row, 'MaHD', 'mahd') || '').trim();
          if (id && seen.has(id)) return;
          if (id) seen.add(id);
          merged.push(row);
        });
        setInvoices(merged);
      }
      if (Array.isArray(prods) && prods.length > 0) {
        setProducts(prods);
      }
      if (Array.isArray(promos)) {
        setPromotions(promos);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const winxMembers = useMemo(() => loadWinxMembers(), []);
  const onlineOrders = useMemo(() => loadStaffOnlineOrders(invoices), [invoices, opsTick]);
  const pendingOnlineOrders = useMemo(
    () => onlineOrders.filter((o) => o.OrderStatus === 'Chờ xác nhận' || o.OrderStatus === 'Đã xác nhận'),
    [onlineOrders]
  );
  const supportTickets = useMemo(() => loadAllSupportTickets(), [opsTick]);
  const openSupportTickets = useMemo(
    () => supportTickets.filter((t) => t.status !== 'Đã giải quyết'),
    [supportTickets]
  );
  const internalNotices = useMemo(() => loadInternalNotices(), [opsTick]);
  const todayAttendance = useMemo(
    () => getTodayShiftAttendance(user?.MaNV || user?.TenTK),
    [user, opsTick]
  );
  const storeTarget = useMemo(() => loadStoreTarget(), [opsTick]);
  const pendingApprovalsCount = useMemo(
    () => loadApprovalQueue().filter((a) => a.status === 'Chờ duyệt').length,
    [opsTick]
  );
  const openStoreTasksCount = useMemo(
    () => loadStoreTasks().filter((t) => t.status !== 'Hoàn thành').length,
    [opsTick]
  );
  const roleDisplay =
    storeRole === 'manager'
      ? 'Cửa hàng trưởng'
      : storeRole === 'warehouse'
      ? 'Nhân viên kho'
      : 'Thu ngân & Bán hàng';

  const handleClockAction = () => {
    const action = todayAttendance?.status === 'Đang trong ca' ? 'CLOCK_OUT' : 'CLOCK_IN';
    recordEmployeeClock({ user, action, shiftName: 'Ca làm việc hiện tại' });
    setOpsTick((t) => t + 1);
  };

  const totalRevenue = useMemo(() => {
    const repRev = Number(report?.TongDoanhThu ?? 0);
    if (repRev > 0) return repRev;
    return invoices.reduce((s, hd) => s + Number(pick(hd, 'TongTien', 'tongtien') ?? 0), 0);
  }, [report, invoices]);

  const totalOrders = useMemo(() => {
    const repCnt = Number(report?.TongSoHoaDon ?? 0);
    return Math.max(repCnt, invoices.length);
  }, [report, invoices]);

  const totalInventoryValue = useMemo(() => {
    return products.reduce((s, p) => {
      const qty = Number(pick(p, 'SoLuongTonKho', 'soluongtonkho', 'SoLuongTon') ?? 0);
      const cost = Number(pick(p, 'GiaNhap', 'gianhap') ?? 0) || Number(pick(p, 'GiaBan', 'giaban') ?? 0) * 0.72;
      return s + qty * cost;
    }, 0);
  }, [products]);

  const nearOrExpiredCount = useMemo(() => {
    return products.filter((p) => {
      const d = pick(p, 'SoNgayConLai', 'songayconlai');
      return d !== undefined && d !== null && Number(d) <= 3;
    }).length;
  }, [products]);

  const chartSeries = useMemo(() => {
    const retailDaily = Array.isArray(retailCharts?.daily) ? retailCharts.daily : [];
    const repDaily = Array.isArray(report?.DoanhThuTheoNgay) ? report.DoanhThuTheoNgay : [];
    const src = retailDaily.length > 0 ? retailDaily : repDaily;
    let items = [];
    if (src.length > 0) {
      items = [...src]
        .slice(0, rangeDays)
        .reverse()
        .map((d) => {
          const dayStr = String(pick(d, 'day', 'Ngay', 'ngay') ?? '').slice(0, 10);
          const rev = Number(pick(d, 'revenue', 'DoanhThu', 'doanhthu', 'DoanhThuNgay', 'doanhthungay') ?? 0);
          const orders = Number(pick(d, 'completed_orders', 'SoHoaDon', 'sohoadon') ?? 0);
          return {
            label: dayStr.length >= 10 ? `${dayStr.slice(8, 10)}/${dayStr.slice(5, 7)}` : dayStr || '-',
            fullDay: dayStr,
            value: rev,
            orders,
          };
        });
    } else if (invoices.length > 0) {
      const byDay = {};
      invoices.forEach((hd) => {
        const dt = String(pick(hd, 'NgayTao', 'ngaytao') ?? '').slice(0, 10) || 'Hôm nay';
        if (!byDay[dt]) byDay[dt] = { value: 0, orders: 0 };
        byDay[dt].value += Number(pick(hd, 'TongTien', 'tongtien') ?? 0);
        byDay[dt].orders += 1;
      });
      items = Object.entries(byDay)
        .slice(-rangeDays)
        .map(([dt, v]) => ({
          label: dt.length >= 10 ? `${dt.slice(8, 10)}/${dt.slice(5, 7)}` : dt,
          fullDay: dt,
          value: v.value,
          orders: v.orders,
        }));
    }
    return items;
  }, [retailCharts, report, invoices, rangeDays]);

  const peakPoint = useMemo(() => {
    if (chartSeries.length === 0) return null;
    let bestIdx = 0;
    chartSeries.forEach((pt, idx) => {
      if (pt.value >= chartSeries[bestIdx].value) bestIdx = idx;
    });
    return { idx: bestIdx, ...chartSeries[bestIdx] };
  }, [chartSeries]);

  const findBestCatalogMatch = useMemo(() => {
    const foldWords = (raw) =>
      String(raw || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .split(/\s+/)
        .filter((w) => w.length >= 2);

    const hasRealImg = (obj) => {
      const candidate = String(obj?.localImage || obj?.HinhAnh || obj?.sourceImageUrl || '').trim();
      return Boolean(candidate) && !candidate.startsWith('data:image/svg+xml');
    };

    const semanticFallbacks = [
      { test: /(rau|cai|wineco)/i, img: '/images/products/cai-bo-xoi-wineco-goi-300g.jpg' },
      { test: /(sua|vinamilk|yoko|th true)/i, img: '/images/products/loc-4-hop-sua-tuoi-tiet-trung-co-duong-vinamilk-green-farm-180ml-wm0737.jpg' },
      { test: /(pepsi|nuoc ngot|coca|soda|tra)/i, img: '/images/products/pepsi-ngk-c-gaz-v-chanh-k-calo-chai390ml-wm0347.png' },
      { test: /(thit|meatdeli|ba roi|suon|nac|heo)/i, img: '/images/products/meatdeli-pre-thit-suon-than-suon-non-s-wm0790.jpg' },
      { test: /(nuoc mam|nam ngu|chin su|chinsu|gia vi)/i, img: '/images/products/chin-su-n-mam-ca-com-bien-dong-mb-720ml-wm0427.jpg' },
      { test: /(mi |hao hao|omachi)/i, img: '/images/products/chao-thit-bam-vifon-goi-70g-wm0589.jpg' },
      { test: /(banh|chocopie|orion)/i, img: '/images/products/banh-choco-pie-orion-hop-396g.jpg' },
      { test: /(omo|giat|tay|sunlight)/i, img: '/images/products/bot-giat-omo-he-bot-thong-minh-tui-3kg.jpg' },
    ];

    const prodByCode = new Map(
      [...FULL_CATALOG_PRODUCTS, ...products].map((p) => [
        String(pick(p, 'MaSP', 'masp') || '').trim().toUpperCase(),
        p,
      ])
    );
    const visualPool = FULL_CATALOG_PRODUCTS.filter(hasRealImg);

    return (name, code) => {
      if (code && prodByCode.has(code) && hasRealImg(prodByCode.get(code))) {
        return prodByCode.get(code);
      }
      const qWords = foldWords(name);
      let best = null;
      let bestScore = 0;
      for (const catItem of visualPool) {
        const tWords = new Set(foldWords(catItem.TenSP));
        let score = 0;
        for (const qw of qWords) {
          if (tWords.has(qw)) score += 1;
        }
        if (score > bestScore && score >= 2) {
          bestScore = score;
          best = catItem;
        }
      }
      if (best) return best;
      const sem = semanticFallbacks.find((s) => s.test.test(String(name || '')));
      if (sem) return { MaSP: code, TenSP: name, localImage: sem.img, HinhAnh: sem.img };
      return prodByCode.get(code) || visualPool[0] || null;
    };
  }, [products]);

  const topSellingItems = useMemo(() => {
    const rawTop = Array.isArray(report?.TopSanPham)
      ? report.TopSanPham
      : Array.isArray(report?.SanPhamBanChay)
      ? report.SanPhamBanChay
      : [];

    let list = rawTop.slice(0, 5).map((sp) => {
      const code = String(pick(sp, 'MaSP', 'masp') || '').trim().toUpperCase();
      const rawName = String(pick(sp, 'TenSP', 'tensp') || 'Sản phẩm WinMart');
      const matched = findBestCatalogMatch(rawName, code) || sp;
      const qty = Number(pick(sp, 'SoLuongBan', 'soluongban', 'TongSoLuongBan', 'tongsoluongban') ?? 0);
      const rev = Number(pick(sp, 'DoanhThu', 'doanhthu', 'DoanhThuSP', 'doanhthusp') ?? 0);
      return {
        MaSP: code || String(pick(matched, 'MaSP', 'masp') || ''),
        TenSP: rawName || String(pick(matched, 'TenSP', 'tensp') || 'Sản phẩm WinMart'),
        qty,
        rev,
        productObj: matched,
      };
    });

    if (list.length === 0) {
      list = (products.length > 0 ? products : FULL_CATALOG_PRODUCTS).slice(0, 5).map((p, i) => ({
        MaSP: String(pick(p, 'MaSP', 'masp') || `SP${i + 1}`),
        TenSP: String(pick(p, 'TenSP', 'tensp') || 'Sản phẩm WinMart'),
        qty: Math.max(12, 85 - i * 14),
        rev: Number(pick(p, 'GiaBan', 'giaban') ?? 35000) * Math.max(12, 85 - i * 14),
        productObj: findBestCatalogMatch(pick(p, 'TenSP', 'tensp'), pick(p, 'MaSP', 'masp')) || p,
      }));
    }
    const maxQty = Math.max(1, ...list.map((it) => it.qty));
    return list.map((it, idx) => ({
      ...it,
      pct: Math.max(20, Math.round((it.qty / maxQty) * 100)),
      barColor: ['#F87171', '#FBBF24', '#38BDF8', '#F472B6', '#34D399'][idx % 5],
      rankBg: ['#F59E0B', '#9CA3AF', '#D97706', '#E5E7EB', '#E5E7EB'][idx % 5],
      rankColor: idx < 3 ? '#FFFFFF' : '#4B5563',
    }));
  }, [report, products, findBestCatalogMatch]);

  const slowMovingItems = useMemo(() => {
    const backendSlow = Array.isArray(report?.SanPhamBanCham) ? report.SanPhamBanCham : [];
    const soldMap = new Map();
    invoices.forEach((hd) => {
      const st = String(pick(hd, 'TrangThaiThanhToan', 'trangthaithanhtoan') || '').toLowerCase();
      if (st.includes('hủy')) return;
      (Array.isArray(hd.items) ? hd.items : []).forEach((it) => {
        const c = String(pick(it, 'MaSP', 'masp') || '').trim().toUpperCase();
        if (c) soldMap.set(c, (soldMap.get(c) || 0) + Number(pick(it, 'SoLuong', 'soluong') ?? 0));
      });
    });
    const topCodes = new Set(topSellingItems.map((t) => String(t.MaSP || '').trim().toUpperCase()));

    if (backendSlow.length > 0) {
      return backendSlow.slice(0, 5).map((sp) => {
        const code = String(pick(sp, 'MaSP', 'masp') || '').trim().toUpperCase();
        const rawName = String(pick(sp, 'TenSP', 'tensp') || code);
        const qtySold = Number(pick(sp, 'SoLuongBan', 'soluongban', 'TongSoLuongBan', 'tongsoluongban') ?? 0);
        const stock = Number(pick(sp, 'SoLuongTonKho', 'soluongtonkho') ?? 0);
        return {
          MaSP: code,
          TenSP: rawName,
          qtySold,
          stock,
          productObj: findBestCatalogMatch(rawName, code) || sp,
        };
      });
    }

    const pool = (products.length > 0 ? products : FULL_CATALOG_PRODUCTS)
      .map((p) => {
        const code = String(pick(p, 'MaSP', 'masp') || '').trim().toUpperCase();
        const name = String(pick(p, 'TenSP', 'tensp') || code);
        const stock = Number(pick(p, 'SoLuongTonKho', 'soluongtonkho', 'SoLuongTon') ?? 0);
        const qtySold = soldMap.get(code) || 0;
        return { MaSP: code, TenSP: name, qtySold, stock, productObj: findBestCatalogMatch(name, code) || p };
      })
      .filter((x) => x.stock > 0 && !topCodes.has(x.MaSP))
      .sort((a, b) => a.qtySold - b.qtySold || b.stock - a.stock);

    return pool.slice(0, 5);
  }, [report, invoices, products, topSellingItems, findBestCatalogMatch]);

  const recentOrders = useMemo(() => {
    return invoices.slice(0, 4).map((hd) => {
      const id = String(pick(hd, 'MaHD', 'mahd') || 'HD0001');
      const total = Number(pick(hd, 'TongTien', 'tongtien') ?? 0);
      const rawDate = String(pick(hd, 'NgayTao', 'ngaytao') ?? '');
      const statusRaw = String(pick(hd, 'TrangThaiThanhToan', 'trangthaithanhtoan') || 'Đã thanh toán');
      const isPending = /chờ|pending/i.test(statusRaw);
      const isCancel = /hủy|cancel/i.test(statusRaw);
      const isOnline = String(pick(hd, 'KenhBanHang', 'kenhbanhang') || '').toLowerCase() === 'online';
      const formattedDate = rawDate
        ? rawDate.replace('T', ' ').slice(0, 16)
        : 'Hôm nay';
      return {
        id,
        total,
        date: formattedDate,
        statusLabel: isCancel ? 'Đã hủy' : isPending ? 'Chờ xác nhận' : isOnline ? 'Đã giao' : 'Đã thanh toán',
        statusBg: isCancel ? '#FEE2E2' : isPending ? '#FEF3C7' : '#DCFCE7',
        statusColor: isCancel ? '#B91C1C' : isPending ? '#B45309' : '#15803D',
        dotColor: isCancel ? '#DC2626' : isPending ? '#F59E0B' : '#16A34A',
      };
    });
  }, [invoices]);

  const todayStats = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const todayInvoices = invoices.filter((hd) => String(pick(hd, 'NgayTao', 'ngaytao') || '').startsWith(todayIso));
    const todayRev = todayInvoices.reduce((s, hd) => s + Number(pick(hd, 'TongTien', 'tongtien') ?? 0), 0);
    const safeProducts = Math.max(0, products.length - nearOrExpiredCount);
    const safePct = products.length > 0 ? Math.round((safeProducts / products.length) * 100) : 100;
    return {
      todayOrdersCount: todayInvoices.length || recentOrders.length,
      activeProductsCount: products.length,
      todayRevenue: todayRev > 0 ? todayRev : totalRevenue,
      safeRatioText: `${safePct}%`,
    };
  }, [invoices, products, nearOrExpiredCount, recentOrders.length, totalRevenue]);

  const topPromoDiscount = useMemo(() => {
    let maxPct = 50;
    promotions.forEach((km) => {
      const hinhThuc = String(pick(km, 'HinhThucKM', 'hinhthuckm', 'LoaiKM') || '').toLowerCase();
      const muc = Number(pick(km, 'MucGiamGia', 'mucgiamgia', 'MucGiam') ?? 0);
      if ((hinhThuc.includes('%') || hinhThuc.includes('phần trăm')) && muc > 0 && muc <= 90) {
        maxPct = Math.max(maxPct, muc);
      }
    });
    return maxPct;
  }, [promotions]);

  // Chart geometry for SVG Smooth Area Chart with Ox & Oy axes
  const chartGeom = useMemo(() => {
    const w = 520;
    const h = 224;
    const padL = 54;
    const padR = 20;
    const padT = 46;
    const padB = 38;
    const innerW = w - padL - padR;
    const innerH = h - padT - padB;
    const maxVal = Math.max(1000, ...chartSeries.map((c) => Number(c.value || 0)));
    const pts = chartSeries.map((d, idx) => {
      const x =
        chartSeries.length === 1
          ? padL + innerW / 2
          : padL + (idx / (chartSeries.length - 1)) * innerW;
      const y = padT + innerH - (Number(d.value || 0) / maxVal) * innerH;
      return { x, y, d, idx };
    });

    let linePath = '';
    pts.forEach((p, idx) => {
      if (idx === 0) {
        linePath = `M ${p.x} ${p.y}`;
      } else {
        const prev = pts[idx - 1];
        const cpX = (prev.x + p.x) / 2;
        linePath += ` C ${cpX} ${prev.y}, ${cpX} ${p.y}, ${p.x} ${p.y}`;
      }
    });
    const areaPath =
      pts.length > 0
        ? `${linePath} L ${pts[pts.length - 1].x} ${padT + innerH} L ${pts[0].x} ${padT + innerH} Z`
        : '';

    return { w, h, padL, padR, padT, padB, innerW, innerH, maxVal, pts, linePath, areaPath };
  }, [chartSeries]);

  return (
    <div className="wm-dash-root">
      <style>{`
        .wm-dash-root { display: flex; flex-direction: column; gap: 16px; }
        .wm-dash-hero {
          position: relative;
          border-radius: 18px;
          min-height: 158px;
          padding: 22px 28px;
          overflow: hidden;
          background-image: linear-gradient(90deg, rgba(255,255,255,0.95) 0%, rgba(255,255,255,0.86) 38%, rgba(255,255,255,0.12) 66%, rgba(255,255,255,0) 100%), url('/images/ui/dashboard-hero-mascot.jpg');
          background-size: cover;
          background-position: right center;
          border: 1px solid #E5E7EB;
          box-shadow: 0 4px 16px rgba(15, 23, 42, 0.05);
          display: flex;
          flex-direction: column;
          justify-content: center;
        }
        .wm-dash-kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 14px;
        }
        .wm-dash-kpi-card {
          background: #FFFFFF;
          border: 1px solid #ECEEF2;
          border-radius: 16px;
          padding: 16px 18px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          box-shadow: 0 2px 10px rgba(15, 23, 42, 0.03);
        }
        .wm-dash-kpi-icon {
          width: 44px;
          height: 44px;
          border-radius: 999px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .wm-dash-bento-mid {
          display: grid;
          grid-template-columns: minmax(0, 1.35fr) minmax(0, 1.12fr) minmax(0, 0.85fr);
          gap: 14px;
          align-items: stretch;
        }
        .wm-dash-bento-bot {
          display: grid;
          grid-template-columns: minmax(0, 1.08fr) minmax(0, 1.24fr) minmax(0, 0.92fr);
          gap: 14px;
          align-items: stretch;
        }
        .wm-dash-card {
          background: #FFFFFF;
          border: 1px solid #ECEEF2;
          border-radius: 18px;
          padding: 16px 18px;
          display: flex;
          flex-direction: column;
          box-shadow: 0 2px 10px rgba(15, 23, 42, 0.03);
        }
        .wm-dash-card-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          margin-bottom: 12px;
        }
        .wm-dash-promo-card {
          border-radius: 18px;
          padding: 18px 16px;
          background: linear-gradient(155deg, #FFFBEB 0%, #FDE68A 55%, #FCD34D 100%);
          border: 1px solid #FDE047;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          position: relative;
          overflow: hidden;
        }
        .wm-dash-health-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
          margin-top: 4px;
        }
        .wm-dash-health-tile {
          border-radius: 14px;
          padding: 12px 10px;
          text-align: center;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 6px;
        }
        .wm-dash-motto-card {
          border-radius: 18px;
          padding: 16px 18px;
          background-image: linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.4) 36%, rgba(255,255,255,0.88) 54%), url('/images/ui/staff-assistant-art.jpg');
          background-size: cover;
          background-position: left center;
          border: 1px solid #E5E7EB;
          display: flex;
          align-items: center;
          justify-content: flex-end;
          min-height: 160px;
        }
        @media (max-width: 1180px) {
          .wm-dash-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .wm-dash-bento-mid, .wm-dash-bento-bot { grid-template-columns: 1fr; }
        }
        @media (max-width: 640px) {
          .wm-dash-kpi-grid { grid-template-columns: 1fr; }
          .wm-dash-health-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
      `}</style>

      {/* Hero Banner */}
      <section className="wm-dash-hero">
        <div style={{ maxWidth: '470px', position: 'relative', zIndex: 2 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '34px', fontWeight: 900, color: '#E3181F', letterSpacing: '-0.8px', lineHeight: 1 }}>
              WinMart<sup style={{ fontSize: '20px', fontWeight: 900, color: '#E3181F' }}>+</sup>
            </span>
          </div>
          <div style={{ fontSize: '21px', fontWeight: 800, fontStyle: 'italic', color: '#D5141D', marginTop: '2px' }}>
            Tươi ngon mỗi ngày
          </div>
          <p style={{ margin: '6px 0 12px', fontSize: '14.5px', fontWeight: 700, color: '#1E293B' }}>
            Kinh doanh hiệu quả · <span style={{ color: '#B91C1C' }}>Cùng WinMart phát triển!</span> ♥
          </p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {canUsePos && (
              <button
                type="button"
                className="btn-red"
                style={{ padding: '7px 14px', fontSize: '12.5px', minHeight: 'auto', borderRadius: '999px' }}
                onClick={() => onNavigateTab && onNavigateTab('pos')}
              >
                + Lập hóa đơn POS
              </button>
            )}
            <button
              type="button"
              className="btn-outline"
              style={{ padding: '7px 14px', fontSize: '12.5px', minHeight: 'auto', borderRadius: '999px', background: '#FFFFFF' }}
              onClick={() => onNavigateTab && onNavigateTab('warehouse')}
            >
              Kiểm tra kho &amp; HSD
            </button>
            <button
              type="button"
              className="btn-outline"
              style={{ padding: '7px 14px', fontSize: '12.5px', minHeight: 'auto', borderRadius: '999px', background: '#FFFFFF' }}
              onClick={handleClockAction}
            >
              {todayAttendance?.status === 'Đang trong ca' ? 'Tan ca (Chấm công ra)' : 'Chấm công vào ca'}
            </button>
            <button
              type="button"
              className="btn-outline"
              style={{ padding: '7px 14px', fontSize: '12.5px', minHeight: 'auto', borderRadius: '999px', background: '#FFFFFF' }}
              onClick={() => typeof onOpenShelf === 'function' && onOpenShelf()}
            >
              Xem kệ hàng trực tuyến
            </button>
          </div>
          {user && (
            <div style={{ marginTop: '10px', display: 'flex', flexWrap: 'wrap', gap: '8px', fontSize: '12px', color: '#374151', background: 'rgba(255,255,255,0.88)', padding: '7px 11px', borderRadius: '10px', border: '1px solid #FECACA' }}>
              <span><b>Nhân viên:</b> {user.HoTen || user.TenTK} ({user.MaNV || '-'})</span>
              <span>·</span>
              <span><b>Vai trò:</b> {roleDisplay}</span>
              <span>·</span>
              <span style={{ color: todayAttendance?.status === 'Đang trong ca' ? '#15803D' : '#B91C1C', fontWeight: 700 }}>
                {todayAttendance?.status === 'Đang trong ca'
                  ? `Đang trong ca (${new Date(todayAttendance.clockInAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })})`
                  : todayAttendance?.status || 'Chưa chấm công vào ca hôm nay'}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Khối việc cần xử lý theo ca & vai trò (Đồng bộ View Khách hàng <-> Nhân viên) */}
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }} aria-label="Việc cần xử lý trong ca">
        <div className="wm-dash-card" style={{ padding: '14px 16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <b style={{ fontSize: '13.5px', color: '#D32F2F' }}>Đơn Online cần xử lý ({pendingOnlineOrders.length})</b>
            {canUsePos && (
              <button type="button" className="btn-outline" style={{ padding: '3px 10px', fontSize: '11.5px', minHeight: 'auto' }} onClick={() => onNavigateTab && onNavigateTab('pos')}>
                Mở đơn hàng
              </button>
            )}
          </div>
          {pendingOnlineOrders.length === 0 ? (
            <div style={{ fontSize: '12px', color: '#6B7280' }}>Không có đơn Online mới đang chờ xác nhận.</div>
          ) : (
            pendingOnlineOrders.slice(0, 3).map((ord) => (
              <div key={ord.MaHD} style={{ fontSize: '12px', padding: '5px 0', borderTop: '1px solid #F3F4F6', display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><b>#{ord.MaHD}</b> · {ord.NguoiNhan || ord.DiaChiGiaoHang || 'Khách Online'}</span>
                <span style={{ color: '#B45309', fontWeight: 700, whiteSpace: 'nowrap' }}>{ord.OrderStatus}</span>
              </div>
            ))
          )}
        </div>

        <div className="wm-dash-card" style={{ padding: '14px 16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <b style={{ fontSize: '13.5px', color: '#D32F2F' }}>Hỗ trợ &amp; Khiếu nại KH ({openSupportTickets.length})</b>
            <button type="button" className="btn-outline" style={{ padding: '3px 10px', fontSize: '11.5px', minHeight: 'auto' }} onClick={() => onNavigateTab && onNavigateTab('customers')}>
              Tiếp nhận KH
            </button>
          </div>
          {openSupportTickets.length === 0 ? (
            <div style={{ fontSize: '12px', color: '#6B7280' }}>Tất cả yêu cầu hỗ trợ của khách đã được giải quyết.</div>
          ) : (
            openSupportTickets.slice(0, 3).map((tk) => (
              <div key={tk.id} style={{ fontSize: '12px', padding: '5px 0', borderTop: '1px solid #F3F4F6', display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><b>#{tk.id}</b> · {tk.category}</span>
                <span style={{ color: '#B91C1C', fontWeight: 700, whiteSpace: 'nowrap' }}>{tk.status}</span>
              </div>
            ))
          )}
        </div>

        <div className="wm-dash-card" style={{ padding: '14px 16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <b style={{ fontSize: '13.5px', color: '#D32F2F' }}>Thông báo nội bộ ({internalNotices.length})</b>
            <button type="button" className="btn-outline" style={{ padding: '3px 10px', fontSize: '11.5px', minHeight: 'auto' }} onClick={() => onNavigateTab && onNavigateTab('staff')}>
              Ca &amp; Nội bộ
            </button>
          </div>
          {internalNotices.slice(0, 2).map((n) => {
            const read = Array.isArray(n.readBy) && user?.MaNV && n.readBy.includes(String(user.MaNV));
            return (
              <div key={n.id} style={{ fontSize: '12px', padding: '5px 0', borderTop: '1px solid #F3F4F6', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: read ? 500 : 700 }}>
                  [{n.category}] {n.title}
                </span>
                {!read && user?.MaNV && (
                  <button
                    type="button"
                    onClick={() => {
                      markInternalNoticeRead(n.id, user.MaNV);
                      setOpsTick((t) => t + 1);
                    }}
                    style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#D32F2F', fontSize: '11px', borderRadius: '6px', padding: '2px 7px', cursor: 'pointer', whiteSpace: 'nowrap' }}
                  >
                    Đã xem
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {isManager && (
        <section
          style={{
            background: '#FFF5F5',
            border: '1px solid #FECACA',
            borderRadius: '14px',
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
          }}
          aria-label="Điều hành Cửa hàng trưởng"
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: '240px', flex: 1 }}>
            <div style={{ fontSize: '13px', fontWeight: 800, color: '#B71C1C' }}>
              Điều hành Cửa hàng trưởng · Hoàn thành chỉ tiêu tháng:{' '}
              {storeTarget.monthlyTarget > 0
                ? `${Math.round((totalRevenue / storeTarget.monthlyTarget) * 1000) / 10}%`
                : '0%'}
            </div>
            <div style={{ height: '7px', background: '#FEE2E2', borderRadius: '999px', overflow: 'hidden', maxWidth: '420px' }}>
              <div
                style={{
                  width: `${Math.min(100, storeTarget.monthlyTarget > 0 ? Math.round((totalRevenue / storeTarget.monthlyTarget) * 1000) / 10 : 0)}%`,
                  height: '100%',
                  background: '#D32F2F',
                }}
              />
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', fontSize: '12.5px' }}>
            <span>Chờ duyệt nghiệp vụ: <b style={{ color: '#D32F2F' }}>{pendingApprovalsCount}</b></span>
            <span>·</span>
            <span>Nhiệm vụ cửa hàng mở: <b>{openStoreTasksCount}</b></span>
            <button
              type="button"
              className="btn-red"
              style={{ padding: '6px 12px', fontSize: '12px', minHeight: 'auto', borderRadius: '999px' }}
              onClick={() => onNavigateTab && onNavigateTab('manager_ops')}
            >
              Mở Điều hành &amp; Phê duyệt ({pendingApprovalsCount})
            </button>
          </div>
        </section>
      )}

      {/* 4 KPI Summary Cards */}
      <section className="wm-dash-kpi-grid" aria-label="Chỉ số kinh doanh tổng quan">
        <div className="wm-dash-kpi-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            <span className="wm-dash-kpi-icon" style={{ background: '#FFE4E6', color: '#E11D48' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="9" cy="20" r="1.4" fill="currentColor" stroke="none" />
                <circle cx="18" cy="20" r="1.4" fill="currentColor" stroke="none" />
                <path d="M3 4h2l2.2 10.2a1 1 0 0 0 1 .8h9.7a1 1 0 0 0 1-.8L20.5 7H6.2" />
              </svg>
            </span>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 600, color: '#6B7280' }}>Tổng doanh thu</div>
              <div style={{ fontSize: '19px', fontWeight: 800, color: '#E3181F', lineHeight: 1.2 }}>
                {totalRevenue.toLocaleString()}đ
              </div>
              <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#16A34A', marginTop: '2px' }}>
                ↑ {totalOrders} hóa đơn
              </div>
            </div>
          </div>
          <svg width="56" height="32" viewBox="0 0 56 32" aria-hidden="true">
            <path d="M2 28 C12 20, 18 26, 28 16 C36 9, 44 18, 54 6" fill="none" stroke="#FB7185" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </div>

        <div className="wm-dash-kpi-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            <span className="wm-dash-kpi-icon" style={{ background: '#DCFCE7', color: '#16A34A' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 8l-9-5-9 5v8l9 5 9-5V8Z" />
                <path d="M3.3 7.3L12 12l8.7-4.7" />
                <line x1="12" y1="22" x2="12" y2="12" />
              </svg>
            </span>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 600, color: '#6B7280' }}>Tổng đơn hàng</div>
              <div style={{ fontSize: '19px', fontWeight: 800, color: '#111827', lineHeight: 1.2 }}>
                {totalOrders.toLocaleString()}
              </div>
              <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#16A34A', marginTop: '2px' }}>
                ↑ Đồng bộ POS &amp; Online
              </div>
            </div>
          </div>
          <svg width="56" height="32" viewBox="0 0 56 32" aria-hidden="true">
            <path d="M2 26 C14 25, 22 14, 32 18 C40 20, 48 8, 54 5" fill="none" stroke="#4ADE80" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </div>

        <div className="wm-dash-kpi-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            <span className="wm-dash-kpi-icon" style={{ background: '#FEF3C7', color: '#D97706' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="9" cy="8" r="3.5" />
                <path d="M2 19a7 7 0 0 1 14 0" />
                <circle cx="17.5" cy="9.5" r="2.5" />
                <path d="M16 19a5.5 5.5 0 0 1 6 0" />
              </svg>
            </span>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 600, color: '#6B7280' }}>Khách hàng hội viên</div>
              <div style={{ fontSize: '19px', fontWeight: 800, color: '#EA580C', lineHeight: 1.2 }}>
                {winxMembers.length.toLocaleString()}
              </div>
              <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#16A34A', marginTop: '2px' }}>
                ↑ Thẻ WinX tích điểm
              </div>
            </div>
          </div>
          <svg width="56" height="32" viewBox="0 0 56 32" aria-hidden="true">
            <path d="M2 27 C16 24, 22 15, 32 19 C42 22, 48 11, 54 6" fill="none" stroke="#FBBF24" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </div>

        <div className="wm-dash-kpi-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            <span className="wm-dash-kpi-icon" style={{ background: '#EDE9FE', color: '#7C3AED' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="12 3 15 9 21 9.8 16.5 14 17.6 20 12 17 6.4 20 7.5 14 3 9.8 9 9 12 3" />
              </svg>
            </span>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 600, color: '#6B7280' }}>Giá trị tồn kho</div>
              <div style={{ fontSize: '19px', fontWeight: 800, color: '#111827', lineHeight: 1.2 }}>
                {formatCompactVnd(totalInventoryValue)}
              </div>
              <div style={{ fontSize: '11.5px', fontWeight: 600, color: nearOrExpiredCount > 0 ? '#D97706' : '#16A34A', marginTop: '2px' }}>
                {products.length} mặt hàng kho
              </div>
            </div>
          </div>
          <svg width="54" height="32" viewBox="0 0 54 32" aria-hidden="true">
            <rect x="4" y="18" width="7" height="12" rx="2" fill="#DDD6FE" />
            <rect x="15" y="14" width="7" height="16" rx="2" fill="#C4B5FD" />
            <rect x="26" y="10" width="7" height="20" rx="2" fill="#A78BFA" />
            <rect x="37" y="6" width="7" height="24" rx="2" fill="#8B5CF6" />
          </svg>
        </div>
      </section>

      {/* Middle Bento Grid */}
      <section className="wm-dash-bento-mid">
        {/* Biểu đồ doanh thu */}
        <div className="wm-dash-card">
          <div className="wm-dash-card-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ color: '#D32F2F', display: 'inline-flex' }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="20" x2="18" y2="10" />
                  <line x1="12" y1="20" x2="12" y2="4" />
                  <line x1="6" y1="20" x2="6" y2="14" />
                </svg>
              </span>
              <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 800, color: '#111827' }}>Biểu đồ doanh thu</h3>
            </div>
            <div style={{ display: 'flex', gap: '4px' }}>
              {[7, 14].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setRangeDays(d)}
                  style={{
                    border: '1px solid #E5E7EB',
                    borderRadius: '999px',
                    padding: '4px 10px',
                    fontSize: '11.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: rangeDays === d ? '#FEF2F2' : '#FFFFFF',
                    color: rangeDays === d ? '#D32F2F' : '#4B5563',
                  }}
                >
                  {d} ngày gần đây
                </button>
              ))}
            </div>
          </div>

          {chartGeom.pts.length === 0 ? (
            <div style={{ padding: '44px 12px', textAlign: 'center', color: '#6B7280', fontSize: '13px' }}>
              Chưa có dữ liệu doanh thu để hiển thị biểu đồ.
            </div>
          ) : (
            <div style={{ position: 'relative' }}>
              {hoveredIdx !== null && chartGeom.pts[hoveredIdx] && (
                <div style={{ fontSize: '12px', background: '#FFF5F5', border: '1px solid #FECACA', color: '#991B1B', borderRadius: '8px', padding: '5px 10px', marginBottom: '6px', display: 'inline-block' }}>
                  Ngày <b>{chartGeom.pts[hoveredIdx].d.fullDay || chartGeom.pts[hoveredIdx].d.label}</b> · Doanh thu:{' '}
                  <b>{Number(chartGeom.pts[hoveredIdx].d.value || 0).toLocaleString()}đ</b> ({chartGeom.pts[hoveredIdx].d.orders} đơn)
                </div>
              )}
              <svg viewBox={`0 0 ${chartGeom.w} ${chartGeom.h}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label="Biểu đồ doanh thu 7 ngày gần đây">
                <defs>
                  <linearGradient id="dash-rev-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#EF4444" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#EF4444" stopOpacity="0.02" />
                  </linearGradient>
                  <marker id="dash-axis-arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                    <path d="M 0 0 L 6 3 L 0 6 Z" fill="#64748B" />
                  </marker>
                </defs>

                {[0, 0.25, 0.5, 0.75, 1].map((r) => {
                  const y = chartGeom.padT + chartGeom.innerH - r * chartGeom.innerH;
                  return (
                    <g key={r}>
                      {r > 0 && (
                        <line x1={chartGeom.padL} y1={y} x2={chartGeom.w - chartGeom.padR} y2={y} stroke="#F1F5F9" strokeWidth="1" />
                      )}
                      <text x={chartGeom.padL - 7} y={y + 3.5} textAnchor="end" fontSize="9.5" fontWeight="600" fill="#64748B">
                        {formatCompactVnd(Math.round(chartGeom.maxVal * r))}
                      </text>
                    </g>
                  );
                })}

                {/* Trục dọc và Trục ngang */}
                <line x1={chartGeom.padL} y1={chartGeom.padT + chartGeom.innerH} x2={chartGeom.padL} y2={chartGeom.padT - 12} stroke="#64748B" strokeWidth="1.4" markerEnd="url(#dash-axis-arrow)" />
                <line x1={chartGeom.padL} y1={chartGeom.padT + chartGeom.innerH} x2={chartGeom.w - chartGeom.padR + 10} y2={chartGeom.padT + chartGeom.innerH} stroke="#64748B" strokeWidth="1.4" markerEnd="url(#dash-axis-arrow)" />
                <text x={chartGeom.padL + 5} y={13} fontSize="9.5" fontWeight="700" fill="#475569">Doanh thu (VNĐ)</text>
                <text x={chartGeom.padL + chartGeom.innerW / 2} y={chartGeom.h - 4} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#475569">Ngày bán</text>

                {chartGeom.areaPath && <path d={chartGeom.areaPath} fill="url(#dash-rev-fill)" />}
                {chartGeom.linePath && <path d={chartGeom.linePath} fill="none" stroke="#E3181F" strokeWidth="2.5" strokeLinecap="round" />}

                {chartGeom.pts.map((p) => {
                  const isPeak = peakPoint && peakPoint.idx === p.idx && p.d.value > 0;
                  const active = hoveredIdx === p.idx;
                  return (
                    <g
                      key={p.idx}
                      style={{ cursor: 'pointer' }}
                      onMouseEnter={() => setHoveredIdx(p.idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    >
                      <line x1={p.x} y1={chartGeom.padT + chartGeom.innerH} x2={p.x} y2={chartGeom.padT + chartGeom.innerH + 4} stroke="#64748B" strokeWidth="1" />
                      <circle cx={p.x} cy={p.y} r={active || isPeak ? 5 : 3.6} fill="#FFFFFF" stroke="#E3181F" strokeWidth="2.2" />
                      {isPeak && (
                        <g
                          transform={`translate(${
                            p.x < chartGeom.padL + 42
                              ? p.x + 8
                              : Math.min(chartGeom.w - 76, p.x - 32)
                          }, ${Math.max(22, p.y - 24)})`}
                        >
                          <rect width="64" height="18" rx="9" fill="#E3181F" />
                          <text x="32" y="12.5" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#FFFFFF">
                            {formatCompactVnd(p.d.value)}
                          </text>
                        </g>
                      )}
                      <text x={p.x} y={chartGeom.padT + chartGeom.innerH + 16} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#475569">
                        {p.d.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>

        {/* Top sản phẩm bán chạy */}
        <div className="wm-dash-card">
          <div className="wm-dash-card-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ color: '#F59E0B', display: 'inline-flex' }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M5 4h14v4a5 5 0 0 1-5 5h-4a5 5 0 0 1-5-5V4Z" />
                  <path d="M9 17h6v3H9z" />
                </svg>
              </span>
              <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 800, color: '#111827' }}>Top sản phẩm bán chạy</h3>
            </div>
            {isManager && (
              <button
                type="button"
                onClick={() => onNavigateTab && onNavigateTab('report')}
                style={{ background: 'transparent', border: 'none', color: '#4B5563', fontSize: '12px', fontWeight: 700, cursor: 'pointer', padding: 0 }}
              >
                Xem thêm →
              </button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {topSellingItems.map((it, idx) => (
              <div key={`${it.MaSP}-${idx}`} style={{ display: 'grid', gridTemplateColumns: '22px 34px 1fr auto', gap: '9px', alignItems: 'center' }}>
                <span
                  style={{
                    width: '20px',
                    height: '20px',
                    borderRadius: '999px',
                    background: it.rankBg,
                    color: it.rankColor,
                    fontSize: '11px',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {idx + 1}
                </span>
                <img
                  src={getProductImageSrc(it.productObj)}
                  alt={it.TenSP}
                  onError={(e) => handleProductImageError(e, it.productObj)}
                  style={{ width: '34px', height: '34px', objectFit: 'contain', borderRadius: '8px', border: '1px solid #F1F5F9', background: '#FFFFFF' }}
                />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#111827', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {it.TenSP}
                  </div>
                  <div style={{ height: '6px', background: '#F3F4F6', borderRadius: '999px', marginTop: '4px', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${it.pct}%`, background: it.barColor, borderRadius: '999px' }} />
                  </div>
                </div>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#374151', whiteSpace: 'nowrap' }}>
                  {it.qty.toLocaleString()} sp
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Khuyến mãi Hot nhất tuần */}
        <div className="wm-dash-promo-card">
          <div>
            <div style={{ fontSize: '17px', fontWeight: 900, color: '#DC2626', lineHeight: 1.2 }}>
              Khuyến mãi Hot nhất tuần!
            </div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#92400E', marginTop: '4px' }}>
              {promotions.length} chương trình ưu đãi đang hoạt động
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', margin: '10px 0' }}>
            <div
              style={{
                width: '86px',
                height: '86px',
                borderRadius: '999px',
                background: 'linear-gradient(135deg, #EF4444 0%, #B91C1C 100%)',
                color: '#FFFFFF',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 8px 16px rgba(185, 28, 28, 0.3)',
                flexShrink: 0,
              }}
            >
              <span style={{ fontSize: '10.5px', fontWeight: 700 }}>Giảm đến</span>
              <span style={{ fontSize: '24px', fontWeight: 900, lineHeight: 1 }}>{topPromoDiscount}%</span>
            </div>
            <img
              src="/images/ui/promo-cart-art.jpg"
              alt="Khuyến mãi WinMart"
              style={{ width: '116px', height: '116px', objectFit: 'contain', mixBlendMode: 'multiply' }}
            />
          </div>

          <button
            type="button"
            onClick={() => (isManager ? onNavigateTab?.('promo') : onOpenShelf?.())}
            style={{
              alignSelf: 'flex-start',
              background: '#D32F2F',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '999px',
              padding: '8px 16px',
              fontSize: '12.5px',
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: '0 4px 10px rgba(211, 47, 47, 0.25)',
            }}
          >
            {isManager ? 'Quản lý ưu đãi →' : 'Mua ngay →'}
          </button>
        </div>
      </section>

      {/* Bottom Bento Grid */}
      <section className="wm-dash-bento-bot">
        {/* Đơn hàng gần đây */}
        <div className="wm-dash-card">
          <div className="wm-dash-card-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ color: '#D32F2F', display: 'inline-flex' }}>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                </svg>
              </span>
              <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 800, color: '#111827' }}>Đơn hàng gần đây</h3>
            </div>
            {canUsePos && (
              <button
                type="button"
                onClick={() => onNavigateTab && onNavigateTab('pos')}
                style={{ background: 'transparent', border: 'none', color: '#4B5563', fontSize: '12px', fontWeight: 700, cursor: 'pointer', padding: 0 }}
              >
                Xem tất cả →
              </button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {recentOrders.length === 0 ? (
              <div style={{ padding: '16px', textAlign: 'center', color: '#6B7280', fontSize: '12.5px' }}>
                Chưa có đơn hàng gần đây.
              </div>
            ) : (
              recentOrders.map((o) => (
                <div
                  key={o.id}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'auto 1fr auto auto',
                    gap: '8px',
                    alignItems: 'center',
                    padding: '7px 0',
                    borderBottom: '1px solid #F3F4F6',
                    fontSize: '12.5px',
                  }}
                >
                  <b style={{ color: '#111827' }}>#{o.id}</b>
                  <span style={{ color: '#6B7280', fontSize: '11.5px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{o.date}</span>
                  <span
                    style={{
                      background: o.statusBg,
                      color: o.statusColor,
                      borderRadius: '999px',
                      padding: '2px 8px',
                      fontSize: '11px',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <span style={{ width: '6px', height: '6px', borderRadius: '999px', background: o.dotColor }} />
                    {o.statusLabel}
                  </span>
                  <b style={{ color: '#111827', whiteSpace: 'nowrap' }}>{o.total.toLocaleString()}đ</b>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Tình hình cửa hàng */}
        <div className="wm-dash-card">
          <div className="wm-dash-card-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ color: '#D32F2F', display: 'inline-flex' }}>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 9l2-5h14l2 5" />
                  <path d="M4 9v11h16V9" />
                  <path d="M9 20v-6h6v6" />
                </svg>
              </span>
              <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 800, color: '#111827' }}>Tình hình cửa hàng</h3>
            </div>
            <span
              style={{
                background: '#DCFCE7',
                color: '#15803D',
                borderRadius: '999px',
                padding: '3px 10px',
                fontSize: '11.5px',
                fontWeight: 700,
              }}
            >
              ● Hoạt động tốt
            </span>
          </div>

          <div className="wm-dash-health-grid">
            <div className="wm-dash-health-tile" style={{ background: '#EFF6FF' }}>
              <span style={{ width: '32px', height: '32px', borderRadius: '999px', background: '#DBEAFE', color: '#2563EB', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1"><circle cx="12" cy="8" r="4" /><path d="M4.5 20a7.5 7.5 0 0 1 15 0" /></svg>
              </span>
              <b style={{ fontSize: '16px', color: '#111827' }}>{todayStats.todayOrdersCount}</b>
              <span style={{ fontSize: '11px', color: '#64748B' }}>Đơn hôm nay</span>
            </div>

            <div className="wm-dash-health-tile" style={{ background: '#ECFDF5' }}>
              <span style={{ width: '32px', height: '32px', borderRadius: '999px', background: '#D1FAE5', color: '#059669', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M8 10h8M8 14h5" /></svg>
              </span>
              <b style={{ fontSize: '16px', color: '#111827' }}>{todayStats.activeProductsCount}</b>
              <span style={{ fontSize: '11px', color: '#64748B' }}>Mặt hàng kho</span>
            </div>

            <div className="wm-dash-health-tile" style={{ background: '#FFF7ED' }}>
              <span style={{ width: '32px', height: '32px', borderRadius: '999px', background: '#FFEDD5', color: '#EA580C', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1"><circle cx="9" cy="20" r="1.4" fill="currentColor" stroke="none" /><circle cx="18" cy="20" r="1.4" fill="currentColor" stroke="none" /><path d="M3 4h2l2.2 10.2h10.8L20 7H6" /></svg>
              </span>
              <b style={{ fontSize: '16px', color: '#111827' }}>{formatCompactVnd(todayStats.todayRevenue)}</b>
              <span style={{ fontSize: '11px', color: '#64748B' }}>Doanh thu</span>
            </div>

            <div className="wm-dash-health-tile" style={{ background: '#F5F3FF' }}>
              <span style={{ width: '32px', height: '32px', borderRadius: '999px', background: '#EDE9FE', color: '#7C3AED', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1"><polyline points="20 6 9 17 4 12" /></svg>
              </span>
              <b style={{ fontSize: '16px', color: '#16A34A' }}>{todayStats.safeRatioText}</b>
              <span style={{ fontSize: '11px', color: '#64748B' }}>HSD an toàn</span>
            </div>
          </div>
        </div>

        {/* Thẻ nhân viên / thông điệp WinMart + Sản phẩm bán chậm */}
        <div className="wm-dash-card">
          <div className="wm-dash-card-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ color: '#B45309', display: 'inline-flex' }}>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="9" />
                  <polyline points="12 7 12 12 15.5 14" />
                </svg>
              </span>
              <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 800, color: '#111827' }}>Sản phẩm bán chậm</h3>
            </div>
            {isManager && (
              <button
                type="button"
                onClick={() => onNavigateTab && onNavigateTab('report')}
                style={{ background: 'transparent', border: 'none', color: '#D32F2F', fontSize: '12px', fontWeight: 700, cursor: 'pointer', padding: 0 }}
              >
                Chi tiết →
              </button>
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {slowMovingItems.length === 0 ? (
              <div style={{ padding: '16px', textAlign: 'center', color: '#6B7280', fontSize: '12.5px' }}>
                Chưa có sản phẩm bán chậm tồn cao.
              </div>
            ) : (
              slowMovingItems.map((it, idx) => (
                <div key={`${it.MaSP}-${idx}`} style={{ display: 'grid', gridTemplateColumns: '34px 1fr auto', gap: '9px', alignItems: 'center', paddingBottom: '6px', borderBottom: '1px solid #F3F4F6' }}>
                  <img
                    src={getProductImageSrc(it.productObj)}
                    alt={it.TenSP}
                    onError={(e) => handleProductImageError(e, it.productObj)}
                    style={{ width: '34px', height: '34px', objectFit: 'contain', borderRadius: '8px', border: '1px solid #F1F5F9', background: '#FFFFFF' }}
                  />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#111827', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {it.TenSP}
                    </div>
                    <div style={{ fontSize: '11px', color: '#6B7280' }}>
                      Tồn: <b>{it.stock.toLocaleString()}</b> · Đã bán: <b style={{ color: '#B91C1C' }}>{it.qtySold}</b>
                    </div>
                  </div>
                  <span style={{ background: '#FEF3C7', color: '#92400E', borderRadius: '999px', padding: '2px 8px', fontSize: '10.5px', fontWeight: 700, whiteSpace: 'nowrap' }}>
                    Cần đẩy bán
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
