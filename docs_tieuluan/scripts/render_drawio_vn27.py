import math
import pathlib
import subprocess
import tempfile
from PIL import Image, ImageChops

ROOT = pathlib.Path(r"C:\Users\USER\OneDrive\Desktop\Tiểu luận\QuanLyWinMart")
ASSETS = ROOT / "docs_tieuluan" / "assets"
ASSETS.mkdir(parents=True, exist_ok=True)
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"


def esc(text: str) -> str:
    return (
        text.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )


class ChenCanvas:
    def __init__(self, width: int, height: int):
        self.w = width
        self.h = height
        self.lines = []
        self.shapes = []
        self.halos = []
        self.labels = []

    def line(self, x1, y1, x2, y2, lw=1.4, dash=False):
        d = ' stroke-dasharray="6,4"' if dash else ""
        self.lines.append(
            f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" '
            f'stroke="#000000" stroke-width="{lw}"{d}/>'
        )

    def polyline(self, pts, lw=1.4, dash=False):
        d = ' stroke-dasharray="6,4"' if dash else ""
        pstr = " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)
        self.lines.append(
            f'<polyline points="{pstr}" fill="none" stroke="#000000" stroke-width="{lw}"{d}/>'
        )

    def text(self, x, y, txt, size=13, bold=False, underline=False, anchor="middle", halo=False):
        fw = "bold" if bold else "normal"
        td = ' text-decoration="underline"' if underline else ""
        if halo:
            w = max(24, len(txt) * size * 0.56 + 6)
            h = size + 4
            self.halos.append(
                f'<rect x="{x - w/2:.1f}" y="{y - h/2:.1f}" width="{w:.1f}" height="{h:.1f}" '
                f'fill="#FFFFFF" stroke="none" rx="2"/>'
            )
        self.labels.append(
            f'<text x="{x:.1f}" y="{y:.1f}" font-family="Times New Roman, serif" '
            f'font-size="{size}" font-weight="{fw}" fill="#000000" '
            f'text-anchor="{anchor}" dominant-baseline="central"{td}>{esc(txt)}</text>'
        )

    def multiline_text(self, x, y, lines, size=13, bold=True, line_h=16):
        start_y = y - (len(lines) - 1) * line_h / 2.0
        for idx, ln in enumerate(lines):
            self.text(x, start_y + idx * line_h, ln, size=size, bold=bold)

    def entity(self, cx, cy, w, h, label, dash=False):
        lines = label.split("\n")
        d = ' stroke-dasharray="5,3"' if dash else ""
        self.shapes.append(
            f'<rect x="{cx - w/2:.1f}" y="{cy - h/2:.1f}" width="{w}" height="{h}" '
            f'fill="#FFFFFF" stroke="#000000" stroke-width="1.6"{d}/>'
        )
        self.multiline_text(cx, cy, lines, size=13.5, bold=True, line_h=16)
        return (cx, cy, w, h)

    def diamond(self, cx, cy, w, h, label, dash=False):
        pts = f"{cx:.1f},{cy-h/2:.1f} {cx+w/2:.1f},{cy:.1f} {cx:.1f},{cy+h/2:.1f} {cx-w/2:.1f},{cy:.1f}"
        d = ' stroke-dasharray="5,3"' if dash else ""
        self.shapes.append(
            f'<polygon points="{pts}" fill="#FFFFFF" stroke="#000000" stroke-width="1.4"{d}/>'
        )
        self.multiline_text(cx, cy, label.split("\n"), size=12, bold=True, line_h=13)
        return (cx, cy, w, h)

    def attr(self, ex, ey, ax, ay, name, pk=False, derived=False, rx=None, ry=18):
        if rx is None:
            rx = max(44, int(len(name) * 4.4 + 14))
        self.line(ex, ey, ax, ay, lw=1.2)
        dash = ' stroke-dasharray="5,3"' if derived else ""
        self.shapes.append(
            f'<ellipse cx="{ax:.1f}" cy="{ay:.1f}" rx="{rx}" ry="{ry}" '
            f'fill="#FFFFFF" stroke="#000000" stroke-width="1.25"{dash}/>'
        )
        self.text(ax, ay, name, size=12, bold=pk, underline=pk)

    def attr_fan(self, cx, cy, attrs_spec):
        for item in attrs_spec:
            dx, dy, name, pk, drv = item
            rx = max(44, int(len(name) * 4.3 + 14))
            self.attr(cx, cy, cx + dx, cy + dy, name, pk=pk, derived=drv, rx=rx, ry=18)

    def _edge_distance(self, box_w, box_h, ux, uy):
        tx = (box_w / 2.0) / abs(ux) if abs(ux) > 1e-6 else 1e9
        ty = (box_h / 2.0) / abs(uy) if abs(uy) > 1e-6 else 1e9
        return min(tx, ty)

    def link_pair(self, p1, dx, dy, p2, dname, c1="", c2="", box1=(145, 48), box2=(145, 48), dash=False):
        self.line(p1[0], p1[1], dx, dy, lw=1.4, dash=dash)
        self.line(dx, dy, p2[0], p2[1], lw=1.4, dash=dash)
        dw = max(92, int(max(len(x) for x in dname.split("\n")) * 8.2 + 34))
        dh = 52 if "\n" in dname else 46
        self.diamond(dx, dy, dw, dh, dname, dash=dash)

        def place_outside(px, py, bw, bh, tx, ty, txt):
            if not txt:
                return
            vx, vy = tx - px, ty - py
            dist = math.hypot(vx, vy) or 1.0
            ux, uy = vx / dist, vy / dist
            ed = self._edge_distance(bw, bh, ux, uy)
            # Đảm bảo chữ bản số nằm hoàn toàn bên ngoài hình chữ nhật (cách mép 22px)
            step = min(ed + 22.0, dist * 0.55)
            nx, ny = -uy, ux
            # Đẩy lệch vuông góc nhẹ khỏi đường nối để chữ không đè dây
            mx = px + ux * step + nx * 15.0
            my = py + uy * step + ny * 14.0
            self.text(mx, my, txt, size=11.5, halo=True)

        place_outside(p1[0], p1[1], box1[0], box1[1], dx, dy, c1)
        place_outside(p2[0], p2[1], box2[0], box2[1], dx, dy, c2)

    def svg(self):
        return (
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{self.w}" height="{self.h}" '
            f'viewBox="0 0 {self.w} {self.h}" style="background:#FFFFFF">'
            + "".join(self.lines)
            + "".join(self.shapes)
            + "".join(self.halos)
            + "".join(self.labels)
            + "</svg>"
        )


def render_svg_to_png(svg_str: str, out_path: pathlib.Path, width: int, height: int):
    with tempfile.TemporaryDirectory() as tmp:
        html_path = pathlib.Path(tmp) / "diag.html"
        raw_png = pathlib.Path(tmp) / "raw.png"
        html_path.write_text(
            f'<!DOCTYPE html><html><head><meta charset="utf-8">'
            f'<style>html,body{{margin:0;padding:0;background:#fff;overflow:hidden;}}</style>'
            f'</head><body>{svg_str}</body></html>',
            encoding="utf-8",
        )
        cmd = [
            CHROME,
            "--headless=new",
            "--disable-gpu",
            "--hide-scrollbars",
            "--default-background-color=ffffff",
            "--force-device-scale-factor=2",
            f"--window-size={width},{height}",
            f"--screenshot={raw_png}",
            html_path.as_uri(),
        ]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        img = Image.open(raw_png).convert("RGB")
        bg = Image.new("RGB", img.size, (255, 255, 255))
        diff = ImageChops.difference(img, bg)
        bbox = diff.getbbox()
        if bbox:
            pad = 28
            crop_box = (
                max(0, bbox[0] - pad),
                max(0, bbox[1] - pad),
                min(img.width, bbox[2] + pad),
                min(img.height, bbox[3] + pad),
            )
            img = img.crop(crop_box)
        img.save(out_path, format="PNG")
        print(f"Saved {out_path.name}: {img.size}")


# =============================================================================
# SƠ ĐỒ 1: MÔ HÌNH E-R TỔNG QUÁT TOÀN HỆ THỐNG (ĐẦY ĐỦ LIÊN KẾT, KHÔNG ĐẢO CÔ LẬP)
# =============================================================================
def build_er_tong_the():
    c = ChenCanvas(2040, 1320)

    # Sắp xếp 23 tập thực thể thông thoáng, tuyệt đối không đè chéo lên nhau
    tk = (140, 220)
    nv = (520, 220)
    ca = (520, 65)
    bdk = (940, 75)
    lsp = (1380, 75)
    chk = (1820, 75)

    kh = (140, 500)
    hd = (520, 500)
    kmpv = (940, 275)
    pvkm = (940, 445)
    sp = (1380, 385)
    pnh = (1840, 220)
    ncc = (1840, 385)

    tkd = (140, 795)
    gdd = (520, 795)
    hddt = (940, 795)
    cthd = (1380, 795)
    phh = (1840, 520)
    lh = (1840, 725)

    ttdt = (940, 1055)
    lsg = (1220, 1055)
    km = (1515, 625)
    pbl = (1840, 945)

    # Toàn bộ mối liên kết lõi + mở rộng (tất cả khoảng cách rộng rãi, tách rõ mọi hình thoi)
    c.link_pair(nv, 520, 142, ca, "THỰC HIỆN", "(1,n)", "(1,1)")
    c.link_pair(nv, 330, 220, tk, "CÓ", "(1,n)", "(1,1)")
    c.link_pair(nv, 320, 360, kh, "PHỤC VỤ", "(1,n)", "(0,1)")
    c.link_pair(nv, 520, 365, hd, "LẬP", "(1,n)", "(1,1)")
    # Đường CA -> TRONG CA -> HÓA ĐƠN vòng bên trái CA LÀM VIỆC để tách khỏi PHỤC VỤ
    c.link_pair((ca[0] - 50, ca[1] + 22), 365, 160, (hd[0] - 55, hd[1] - 24), "TRONG CA", "(1,n)", "(0,1)")
    c.link_pair(kh, 330, 500, hd, "THUỘC", "(1,n)", "(0,1)")
    c.link_pair(kh, 140, 648, tkd, "SỞ HỮU", "(1,1)", "(1,1)")
    c.link_pair(tkd, 330, 795, gdd, "PHÁT SINH", "(1,n)", "(1,1)")

    c.link_pair(hd, 780, 555, sp, "GỒM", "(1,n)", "(1,n)")
    c.link_pair(km, 1455, 505, sp, "ÁP DỤNG", "(1,n)", "(1,n)")
    c.link_pair(kmpv, 940, 360, pvkm, "PHẠM VI", "(1,n)", "(1,1)")
    c.link_pair(pvkm, 1170, 255, lsp, "NHẮM TỚI LOẠI", "(0,1)", "(0,n)", dash=False)
    c.link_pair(pvkm, 1165, 415, sp, "NHẮM TỚI SP", "(0,1)", "(0,n)", dash=False)

    c.link_pair(lsp, 1380, 230, sp, "CHỨA", "(1,n)", "(1,1)")
    c.link_pair(lsp, 1600, 75, chk, "CẤU HÌNH", "(1,1)", "(1,1)")
    c.link_pair(sp, 1610, 385, ncc, "CUNG CẤP", "(1,1)", "(1,n)")
    c.link_pair(pnh, 1840, 302, ncc, "TẠO", "(1,1)", "(1,n)")
    c.link_pair(pnh, 1610, 255, sp, "NHẬP", "(1,n)", "(1,n)")
    c.link_pair(phh, 1620, 455, sp, "HỦY", "(1,n)", "(1,n)")
    # Đưa CHIA LÔ sang phải (1695, 650) tách hoàn toàn khỏi CT KHUYẾN MÃI (1600, 585)
    c.link_pair((sp[0] + 45, sp[1] + 24), 1720, 620, lh, "CHIA LÔ", "(1,n)", "(1,1)")

    c.link_pair(sp, 1155, 160, bdk, "BIẾN ĐỘNG", "(1,1)", "(1,n)")
    c.link_pair(nv, 730, 145, bdk, "THAO TÁC", "(1,n)", "(0,1)")

    c.link_pair(kh, 515, 650, hddt, "ĐẶT MUA", "(1,n)", "(0,1)")
    c.link_pair((nv[0] + 62, nv[1] + 8), 755, 455, hddt, "XUẤT ĐƠN ĐT", "(1,n)", "(0,1)", box1=(20, 20))
    c.link_pair(hddt, 730, 795, gdd, "GẮN ĐIỂM", "(0,1)", "(0,n)")
    c.link_pair(hddt, 1160, 795, cthd, "CHI TIẾT", "(1,n)", "(1,1)")
    c.link_pair(hddt, 940, 925, ttdt, "THANH TOÁN", "(1,n)", "(1,1)")
    c.link_pair(cthd, 1380, 595, sp, "GHI NHẬN", "(1,1)", "(1,n)")
    c.link_pair(cthd, 1610, 870, pbl, "PHÂN BỔ", "(1,n)", "(1,1)")
    c.link_pair(lh, 1840, 835, pbl, "XUẤT TỪ", "(1,n)", "(1,1)")

    # Đưa ĐỔI GIÁ đi lệch sang trái CHI TIẾT HĐĐT (x=1220) để tránh đè PHÂN BỔ/CHI TIẾT HĐĐT
    c.link_pair((sp[0] - 50, sp[1] + 24), 1235, 665, lsg, "ĐỔI GIÁ", "(1,n)", "(1,1)")
    c.link_pair((nv[0] + 25, nv[1] + 24), 740, 940, lsg, "ĐIỀU CHỈNH", "(1,n)", "(0,1)", box1=(24, 18))

    c.entity(*nv, 140, 48, "NHÂN VIÊN")
    c.entity(*tk, 140, 48, "TÀI KHOẢN")
    c.entity(*ca, 144, 46, "CA LÀM VIỆC")
    c.entity(*kh, 144, 48, "KHÁCH HÀNG")
    c.entity(*tkd, 154, 48, "TÀI KHOẢN ĐIỂM")
    c.entity(*gdd, 154, 48, "GIAO DỊCH ĐIỂM")
    c.entity(*hd, 136, 48, "HÓA ĐƠN")
    c.entity(*hddt, 144, 48, "HÓA ĐƠN ĐT")
    c.entity(*cthd, 148, 48, "CHI TIẾT HĐĐT")
    c.entity(*ttdt, 154, 48, "THANH TOÁN ĐT")
    c.entity(*pbl, 144, 48, "PHÂN BỔ LÔ")
    c.entity(*sp, 140, 48, "SẢN PHẨM")
    c.entity(*lsp, 154, 48, "LOẠI SẢN PHẨM")
    c.entity(*chk, 152, 48, "CẤU HÌNH KHO")
    c.entity(*ncc, 148, 48, "NHÀ CUNG CẤP")
    c.entity(*lh, 136, 48, "LÔ HÀNG")
    c.entity(*bdk, 154, 48, "BIẾN ĐỘNG KHO")
    c.entity(*pnh, 156, 48, "PHIẾU NHẬP HÀNG")
    c.entity(*phh, 156, 48, "PHIẾU HỦY HÀNG")
    c.entity(*km, 150, 48, "CT KHUYẾN MÃI")
    c.entity(*kmpv, 154, 48, "KHUYẾN MÃI PV")
    c.entity(*pvkm, 146, 48, "PHẠM VI KM")
    c.entity(*lsg, 144, 48, "LỊCH SỬ GIÁ")

    render_svg_to_png(c.svg(), ASSETS / "er_tong_the_27_bang.png", 2040, 1180)


# =============================================================================
# CỤM 1: NHÂN SỰ, CA LÀM VIỆC & KHÁCH HÀNG HỘI VIÊN (CHỈNH SẠCH TUYỆT ĐỐI)
# =============================================================================
def build_er_cum1():
    c = ChenCanvas(1700, 1140)
    cht = (850, 65)
    nv = (850, 365)
    tk = (240, 365)
    ca = (1460, 365)

    tkd = (240, 745)
    kh = (850, 745)
    gdd = (1460, 745)

    c.link_pair(cht, 850, 200, nv, "ISA", "", "", box1=(186, 48), box2=(156, 50))
    c.link_pair(tk, 545, 365, nv, "CÓ", "(1,1)", "(1,n)", box1=(150, 50), box2=(156, 50))
    c.link_pair(nv, 1155, 365, ca, "THỰC HIỆN", "(1,n)", "(1,1)", box1=(156, 50), box2=(156, 50))
    c.link_pair(nv, 850, 555, kh, "PHỤC VỤ", "(1,n)", "(0,1)", box1=(156, 50), box2=(156, 50))
    c.link_pair(kh, 545, 745, tkd, "SỞ HỮU", "(1,1)", "(1,1)", box1=(156, 50), box2=(174, 50))
    c.link_pair(tkd, 850, 965, gdd, "PHÁT SINH", "(1,n)", "(1,1)", box1=(174, 50), box2=(174, 50))

    # Không đặt bất kỳ oval nào gần trục x=850 (đường ISA và PHỤC VỤ)!
    c.attr_fan(*nv, [
        (-250, -130, "MaNV", True, False),
        (-190, -190, "HoTen", False, False),
        (-105, -225, "NgaySinh", False, False),
        (-250, -65, "SoCCCD", False, False),
        (110, -225, "SDT", False, False),
        (195, -185, "ChucVu", False, False),
        (250, -125, "SoTKNH", False, False),
        (-145, 115, "DiaChi", False, False),
        (145, 115, "NgayBatDau", False, False),
    ])
    c.attr_fan(*tk, [
        (-100, -120, "MaTK", True, False),
        (45, -125, "TenTK", False, False),
        (-110, 115, "NgayLap", False, False),
        (65, 120, "HopDongLaoDong", False, False),
    ])
    c.attr_fan(*ca, [
        (-95, -125, "MaCa", True, False),
        (35, -125, "TenCa", False, False),
        (155, -80, "NgayLamViec", False, False),
        (-85, 125, "TienKetDauCa", False, False),
        (115, 120, "DoanhThuTienMatThucTe", False, True),
    ])
    c.attr_fan(*kh, [
        (-125, -110, "MaKH", True, False),
        (125, -110, "TenKH", False, False),
        (0, 115, "DiemTichLuy", False, True),
    ])
    c.attr_fan(*tkd, [
        (-105, -125, "MaKH", True, False),
        (40, -130, "TenKH", False, False),
        (-155, 0, "SDT", False, False),
        (-125, 130, "SoDuDiem", False, False),
        (10, 165, "DiemTichLuy", False, False),
        (-110, 200, "HangTV", False, False),
    ])
    c.attr_fan(*gdd, [
        (-100, -125, "MaGD", True, False),
        (50, -130, "LoaiGD", False, False),
        (175, -75, "DiemThayDoi", False, False),
        (180, 0, "GiaTriQuyDoi", False, False),
        (165, 75, "SoDuSau", False, False),
        (60, 135, "MaChongTrung", False, False),
        (-85, 135, "NgayTao", False, False),
    ])

    c.entity(*cht, 186, 48, "CỬA HÀNG TRƯỞNG")
    c.entity(*nv, 156, 50, "NHÂN VIÊN")
    c.entity(*tk, 150, 50, "TÀI KHOẢN")
    c.entity(*ca, 156, 50, "CA LÀM VIỆC")
    c.entity(*kh, 156, 50, "KHÁCH HÀNG")
    c.entity(*tkd, 174, 50, "TÀI KHOẢN ĐIỂM")
    c.entity(*gdd, 174, 50, "GIAO DỊCH ĐIỂM")

    render_svg_to_png(c.svg(), ASSETS / "er_cum1_nhansu_khachhang.png", 1700, 1140)


# =============================================================================
# CỤM 2: SẢN PHẨM, KHO VẬN, LÔ HÀNG & NHẬP - HỦY
# =============================================================================
def build_er_cum2():
    c = ChenCanvas(1680, 1120)
    lsp = (260, 180)
    chk = (260, 500)
    sp = (820, 420)
    ncc = (1400, 220)
    pnh = (1400, 560)
    phh = (820, 880)
    lh = (260, 840)
    bdk = (1400, 880)

    c.link_pair(lsp, 540, 300, sp, "CHỨA", "(1,n)", "(1,1)")
    c.link_pair(lsp, 260, 340, chk, "CẤU HÌNH", "(1,1)", "(1,1)")
    c.link_pair(sp, 1110, 320, ncc, "CUNG CẤP", "(1,1)", "(1,n)")
    c.link_pair(ncc, 1400, 390, pnh, "TẠO", "(1,n)", "(1,1)")
    c.link_pair(sp, 1110, 490, pnh, "NHẬP", "(1,n)", "(1,n)")
    c.link_pair(sp, 820, 650, phh, "HỦY", "(1,n)", "(1,n)")
    c.link_pair(sp, 540, 630, lh, "CHIA LÔ", "(1,n)", "(1,1)")
    c.link_pair(sp, 1110, 650, bdk, "BIẾN ĐỘNG", "(1,n)", "(1,1)")

    c.attr(1110, 490, 1020, 412, "SoLuongNhap", rx=56)
    c.attr(1110, 490, 1205, 412, "DonGiaNhap", rx=56)
    c.attr(820, 650, 965, 650, "SoLuongHuy", rx=54)

    c.attr_fan(*lsp, [
        (-130, -80, "MaLoai", True, False),
        (0, -105, "TenLoai", False, False),
        (140, -75, "NhomBaoQuan", False, False),
        (-135, 65, "ApDungWinX", False, False),
    ])
    c.attr_fan(*chk, [
        (-145, -75, "MaLoai", True, False),
        (-160, 0, "NguongTonToiThieu", False, False),
        (-135, 75, "SoNgayCanDate", False, False),
        (0, 105, "HanSuDungChuan", False, False),
        (135, 65, "NgayCapNhat", False, False),
    ])
    c.attr_fan(*sp, [
        (-130, -135, "MaSP", True, False),
        (-30, -155, "TenSP", False, False),
        (75, -155, "MaVach", False, False),
        (160, -125, "HSD", False, False),
        (-45, -90, "GiaNhap", False, False),
        (55, -88, "GiaBan", False, False),
        (-155, 25, "DonVi", False, False),
        (-65, 115, "SoLuongTonKho", False, True),
        (65, 115, "TrangThai", False, False),
    ])
    c.attr_fan(*ncc, [
        (-115, -105, "MaNCC", True, False),
        (15, -120, "TenNCC", False, False),
        (145, -85, "DiaChiNCC", False, False),
        (165, -10, "SoDT", False, False),
        (135, 65, "Email", False, False),
    ])
    c.attr_fan(*pnh, [
        (135, -75, "MaPhieu", True, False),
        (155, 0, "NgayGiao", False, False),
        (115, 85, "TrangThaiKiemTra", False, False),
    ])
    c.attr_fan(*phh, [
        (-145, 75, "MaPhieuHuy", True, False),
        (-45, 115, "NgayHuy", False, False),
        (70, 115, "LyDoHuy", False, False),
        (165, 75, "HinhThucXuLy", False, False),
    ])
    c.attr_fan(*lh, [
        (-145, -80, "MaLo", True, False),
        (-155, 0, "SoLuongTon", False, False),
        (-135, 80, "SoLuongGiuCho", False, False),
        (-45, 125, "GiaNhapLo", False, False),
        (65, 125, "GiaBanLo", False, False),
        (155, 75, "NgayNhap", False, False),
        (-15, -95, "HSD", False, False),
    ])
    c.attr_fan(*bdk, [
        (145, -75, "MaBienDong", True, False),
        (165, 0, "LoaiBienDong", False, False),
        (140, 80, "SoLuongThayDoi", False, False),
        (35, 125, "TonTruoc", False, False),
        (-75, 125, "TonSau", False, False),
        (-155, 80, "LyDo", False, False),
        (25, -95, "NgayTao", False, False),
    ])

    c.entity(*lsp, 162, 50, "LOẠI SẢN PHẨM")
    c.entity(*chk, 162, 50, "CẤU HÌNH KHO")
    c.entity(*sp, 148, 50, "SẢN PHẨM")
    c.entity(*ncc, 158, 50, "NHÀ CUNG CẤP")
    c.entity(*pnh, 174, 50, "PHIẾU NHẬP HÀNG")
    c.entity(*phh, 174, 50, "PHIẾU HỦY HÀNG")
    c.entity(*lh, 142, 50, "LÔ HÀNG")
    c.entity(*bdk, 168, 50, "BIẾN ĐỘNG KHO")

    render_svg_to_png(c.svg(), ASSETS / "er_cum2_sanpham_khovan.png", 1680, 1120)


# =============================================================================
# CỤM 3: BÁN HÀNG, KHUYẾN MÃI, GIÁ BÁN & HÓA ĐƠN ĐIỆN TỬ (KẾT NỐI PHẠM VI KM)
# =============================================================================
def build_er_cum3():
    c = ChenCanvas(1840, 1200)
    hd = (240, 260)
    sp = (820, 260)
    km = (1540, 260)

    kmpv = (1540, 660)
    pvkm = (1540, 1000)
    lsg = (950, 675)

    hddt = (240, 660)
    cthd = (560, 890)
    pbl = (960, 1035)
    ttdt = (240, 1020)

    c.link_pair(hd, 530, 260, sp, "GỒM", "(1,n)", "(1,n)")
    c.link_pair(sp, 1180, 260, km, "ÁP DỤNG", "(1,n)", "(1,n)")
    c.link_pair(sp, 885, 465, lsg, "ĐỔI GIÁ", "(1,n)", "(1,1)")
    c.link_pair(kmpv, 1540, 830, pvkm, "PHẠM VI", "(1,n)", "(1,1)")
    # Đường NHẮM TỚI SP đi qua khe thoáng x=1265 giữa LỊCH SỬ GIÁ và KHUYẾN MÃI PV
    c.link_pair((pvkm[0] - 55, pvkm[1] - 24), 1255, 620, (sp[0] + 55, sp[1] + 24), "NHẮM TỚI SP", "(0,1)", "(0,n)", dash=False)
    c.link_pair(hddt, 400, 775, cthd, "CHI TIẾT", "(1,n)", "(1,1)")
    c.link_pair(cthd, 680, 560, sp, "GHI NHẬN", "(1,1)", "(1,n)")
    c.link_pair(cthd, 760, 960, pbl, "PHÂN BỔ", "(1,n)", "(1,1)")
    c.link_pair(hddt, 240, 840, ttdt, "THANH TOÁN", "(1,n)", "(1,1)")

    c.attr(530, 260, 470, 165, "SoLuong", rx=46)
    c.attr(530, 260, 590, 165, "DonGia", rx=46)
    c.attr(1180, 260, 1180, 165, "GiaKM", rx=46)

    c.attr_fan(*hd, [
        (-135, -100, "MaHD", True, False),
        (-20, -125, "NgayTao", False, False),
        (115, -100, "HinhThucThanhToan", False, False),
        (-145, 80, "TongTien", False, False),
        (100, 95, "SoTienGiamGia", False, False),
    ])
    c.attr_fan(*sp, [
        (-65, -120, "MaSP", True, False),
        (65, -120, "TenSP", False, False),
        (-130, -65, "GiaBan", False, False),
        (130, -65, "DonVi", False, False),
    ])
    c.attr_fan(*km, [
        (-125, -105, "MaKM", True, False),
        (0, -125, "TenCTKM", False, False),
        (130, -90, "LoaiKM", False, False),
        (145, 0, "MucGiam", False, False),
        (-110, 105, "NgayBD", False, False),
        (15, 120, "NgayKT", False, False),
        (135, 90, "ChiHoiVien", False, False),
    ])
    c.attr_fan(*kmpv, [
        (-125, -105, "MaKMPV", True, False),
        (10, -125, "TenChienDich", False, False),
        (145, -75, "LoaiGiam", False, False),
        (155, 0, "GiaTriGiam", False, False),
        (140, 80, "DoUuTien", False, False),
        (-135, 80, "TrangThai", False, False),
    ])
    c.attr_fan(*pvkm, [
        (-145, 0, "MaPhamVi", True, False),
        (-95, 90, "LoaiPhamVi", False, False),
        (35, 95, "GiaTriPhamVi", False, False),
        (145, 45, "MucGiamRieng", False, False),
    ])
    c.attr_fan(*lsg, [
        (115, -75, "MaLSGia", True, False),
        (135, -10, "GiaCu", False, False),
        (135, 55, "GiaMoi", False, False),
        (45, 105, "LyDoDoiGia", False, False),
        (-105, 80, "NgaySua", False, False),
    ])
    c.attr_fan(*hddt, [
        (-145, -95, "MaHDDT", True, False),
        (-35, -120, "KenhBan", False, False),
        (100, -110, "TrangThai", False, False),
        (-155, -20, "DiaChiGiao", False, False),
        (-155, 50, "DonViVanChuyen", False, False),
        (-135, 115, "KhungGioGiao", False, False),
        (145, -25, "TamTinh", False, False),
        (150, 55, "TongThanhToan", False, False),
    ])
    c.attr_fan(*cthd, [
        (-160, 75, "MaCTHDDT", True, False),
        (-45, 120, "TenSPLucMua", False, False),
        (85, 120, "SoLuong", False, False),
        (-165, 5, "GiaGoc", False, False),
        (145, -75, "ThanhTien", False, False),
    ])
    c.attr_fan(*pbl, [
        (-110, 95, "MaPhanBo", True, False),
        (100, 95, "SoLuongXuat", False, False),
    ])
    c.attr_fan(*ttdt, [
        (-145, -75, "MaTT", True, False),
        (-155, 0, "HinhThucTT", False, False),
        (-135, 75, "TrangThaiTT", False, False),
        (-25, 115, "SoTienTT", False, False),
        (115, 100, "NoiDungCK", False, False),
        (145, 15, "DuLieuQR", False, False),
    ])

    c.entity(*hd, 140, 50, "HÓA ĐƠN")
    c.entity(*sp, 136, 50, "SẢN PHẨM")
    c.entity(*km, 162, 50, "CT KHUYẾN MÃI")
    c.entity(*kmpv, 162, 50, "KHUYẾN MÃI PV")
    c.entity(*pvkm, 154, 50, "PHẠM VI KM")
    c.entity(*lsg, 150, 50, "LỊCH SỬ GIÁ")
    c.entity(*hddt, 152, 50, "HÓA ĐƠN ĐT")
    c.entity(*cthd, 156, 50, "CHI TIẾT HĐĐT")
    c.entity(*pbl, 148, 50, "PHÂN BỔ LÔ")
    c.entity(*ttdt, 162, 50, "THANH TOÁN ĐT")

    render_svg_to_png(c.svg(), ASSETS / "er_cum3_banhang_thanhtoan.png", 1840, 1200)


# =============================================================================
# SƠ ĐỒ 5: LƯỢC ĐỒ QUAN HỆ HOÀN CHỈNH 27 BẢNG — SẮP XẾP GỌN GÀNG THEO MẪU SSMS
# =============================================================================
def build_rel_27():
    # Sắp xếp 27 bảng theo cụm nghiệp vụ & chuỗi SSMS (BIENDONGKHO - LOHANG - PHANBOLO - CHITIETHDDT - HOADONDIENTU)
    # giúp các bảng liên kết nằm kề nhau, tối thiểu hóa đường nối chéo và độ dài dây.
    tables = [
        # Hàng 0: Khuyến mãi, Nhà cung cấp - Nhập hàng, Hóa đơn POS - Ca - Tài khoản
        (0, 0, "CTKHUYENMAI", [("MaKM", "PK"), ("TenCTKM", ""), ("LoaiKM", ""), ("MucGiam", ""), ("NgayBD", ""), ("NgayKT", ""), ("ChiHoiVien", "")]),
        (1, 0, "NHACUNGCAP", [("MaNCC", "PK"), ("TenNCC", ""), ("DiaChiNCC", ""), ("SoDT", ""), ("Email", "")]),
        (2, 0, "PHIEUNHAPHANG", [("MaPhieu", "PK"), ("NgayGiao", ""), ("TrangThaiKiemTra", ""), ("MaNCC", "FK")]),
        (3, 0, "HOADON", [("MaHD", "PK"), ("NgayTao", ""), ("HinhThucThanhToan", ""), ("TongTien", ""), ("SoTienGiamGia", ""), ("MaKH", "FK"), ("MaNV", "FK"), ("MaCa", "FK")]),
        (4, 0, "CALAMVIEC", [("MaCa", "PK"), ("TenCa", ""), ("NgayLamViec", ""), ("TienKetDauCa", ""), ("DoanhThuTienMatThucTe", ""), ("MaNV", "FK")]),
        (5, 0, "TAIKHOAN", [("MaTK", "PK"), ("TenTK", ""), ("NgayLap", ""), ("HopDongLaoDong", ""), ("MaNV", "FK")]),

        # Hàng 1: Áp dụng KM, Nhập, Gồm, Lịch sử giá, Nhân viên (tâm nhân sự), Khách hàng
        (0, 1, "APDUNG", [("MaSP", "PK,FK"), ("MaKM", "PK,FK"), ("GiaKM", "")]),
        (1, 1, "NHAP", [("MaPhieu", "PK,FK"), ("MaSP", "PK,FK"), ("SoLuongNhap", ""), ("DonGiaNhap", "")]),
        (2, 1, "GOM", [("MaHD", "PK,FK"), ("MaSP", "PK,FK"), ("SoLuong", ""), ("DonGia", "")]),
        (3, 1, "LICHSUGIA", [("MaLSGia", "PK"), ("MaSP", "FK"), ("GiaCu", ""), ("GiaMoi", ""), ("LyDoDoiGia", ""), ("LoaiPhamVi", ""), ("MaNV", "FK")]),
        (4, 1, "NHANVIEN", [("MaNV", "PK"), ("HoTen", ""), ("NgaySinh", ""), ("SoCCCD", ""), ("SDT", ""), ("DiaChi", ""), ("ChucVu", ""), ("SoTKNH", ""), ("NgayBatDau", "")]),
        (5, 1, "KHACHHANG", [("MaKH", "PK"), ("TenKH", ""), ("DiemTichLuy", ""), ("MaNV", "FK")]),

        # Hàng 2: Hủy hàng, Sản phẩm (tâm hàng hóa), Loại SP, Cấu hình kho, Tài khoản điểm
        (0, 2, "PHIEUHUYHANG", [("MaPhieuHuy", "PK"), ("NgayHuy", ""), ("LyDoHuy", ""), ("HinhThucXuLy", "")]),
        (1, 2, "HUY", [("MaPhieuHuy", "PK,FK"), ("MaSP", "PK,FK"), ("SoLuongHuy", "")]),
        (2, 2, "SANPHAM", [("MaSP", "PK"), ("TenSP", ""), ("MaVach", ""), ("HSD", ""), ("GiaNhap", ""), ("GiaBan", ""), ("DonVi", ""), ("SoLuongTonKho", ""), ("TrangThai", ""), ("MaNCC", "FK"), ("MaLoai", "FK")]),
        (3, 2, "LOAISANPHAM", [("MaLoai", "PK"), ("TenLoai", ""), ("NhomBaoQuan", ""), ("ApDungWinX", "")]),
        (4, 2, "CAUHINHKHO", [("MaLoai", "PK,FK"), ("TenLoai", ""), ("NhomBaoQuan", ""), ("NguongTonToiThieu", ""), ("SoNgayCanDate", ""), ("HanSuDungChuan", "")]),
        (5, 2, "TAIKHOANDIEM", [("MaKH", "PK,FK"), ("TenKH", ""), ("SDT", ""), ("SoDuDiem", ""), ("DiemTichLuy", ""), ("HangTV", ""), ("PhienBan", "")]),

        # Hàng 3: Chuỗi luân chuyển kho - FEFO - Hóa đơn điện tử theo bố cục SSMS
        (0, 3, "BIENDONGKHO", [("MaBienDong", "PK"), ("MaSP", "FK"), ("MaLo", "FK"), ("LoaiBienDong", ""), ("SoLuongThayDoi", ""), ("TonTruoc", ""), ("TonSau", ""), ("LyDo", ""), ("MaNV", "FK")]),
        (1, 3, "LOHANG", [("MaLo", "PK"), ("MaSP", "FK"), ("SoLuongTon", ""), ("SoLuongGiuCho", ""), ("GiaNhapLo", ""), ("GiaBanLo", ""), ("NgayNhap", ""), ("HSD", ""), ("TrangThai", "")]),
        (2, 3, "PHANBOLO", [("MaPhanBo", "PK"), ("MaHDDT", "FK"), ("MaCTHDDT", "FK"), ("MaLo", "FK"), ("MaSP", "FK"), ("SoLuongXuat", "")]),
        (3, 3, "CHITIETHDDT", [("MaCTHDDT", "PK"), ("MaHDDT", "FK"), ("MaSP", "FK"), ("TenSPLucMua", ""), ("SoLuong", ""), ("GiaGoc", ""), ("GiaBanThuc", ""), ("ThanhTien", "")]),
        (4, 3, "HOADONDIENTU", [("MaHDDT", "PK"), ("KenhBan", ""), ("TrangThai", ""), ("MaKH", "FK"), ("MaNV", "FK"), ("DiaChiGiao", ""), ("DonViVanChuyen", ""), ("TongThanhToan", "")]),
        (5, 3, "GIAODICHDIEM", [("MaGD", "PK"), ("MaKH", "FK"), ("MaHDDT", "FK"), ("LoaiGD", ""), ("DiemThayDoi", ""), ("SoDuSau", ""), ("MaChongTrung", "")]),

        # Hàng 4: Khuyến mãi theo phạm vi & Thanh toán điện tử
        (1, 4, "KHUYENMAIPV", [("MaKMPV", "PK"), ("TenChienDich", ""), ("LoaiGiam", ""), ("GiaTriGiam", ""), ("ChiHoiVien", ""), ("DoUuTien", ""), ("TrangThai", "")]),
        (2, 4, "PHAMVIKM", [("MaPhamVi", "PK"), ("MaKMPV", "FK"), ("LoaiPhamVi", ""), ("GiaTriPhamVi", ""), ("MaLoai", "FK"), ("MaSP", "FK"), ("MucGiamRieng", "")]),
        (4, 4, "THANHTOANDT", [("MaTT", "PK"), ("MaHDDT", "FK"), ("HinhThucTT", ""), ("TrangThaiTT", ""), ("SoTienTT", ""), ("NoiDungCK", ""), ("DuLieuQR", "")]),
    ]

    col_w = 248
    gap_x = 66
    gap_y = 66
    x0 = 40
    y0 = 36
    row_h = 18
    hdr_h = 24

    # Tính chiều cao thực từng bảng và tọa độ Y từng hàng gọn theo chiều cao lớn nhất của hàng trước
    table_heights = {}
    row_max_h = {r: 0 for r in range(5)}
    for cx, cy, tname, cols in tables:
        bh = hdr_h + len(cols) * row_h + 6
        table_heights[tname] = bh
        row_max_h[cy] = max(row_max_h[cy], bh)

    y_rows = [y0]
    for r in range(4):
        y_rows.append(y_rows[-1] + row_max_h[r] + gap_y)

    W = x0 * 2 + 6 * col_w + 5 * gap_x
    H = y_rows[4] + row_max_h[4] + 44

    boxes = {}
    grid_pos = {}
    for cx, cy, tname, cols in tables:
        x = x0 + cx * (col_w + gap_x)
        y = y_rows[cy]
        bh = table_heights[tname]
        boxes[tname] = (x, y, col_w, bh)
        grid_pos[tname] = (cx, cy)

    def x_gutter(col_idx, lane=0):
        # col_idx = -1 -> lề trái; 0..4 -> khe giữa cột; 5 -> lề phải
        if col_idx < 0:
            return x0 - 20 + lane * 6.0
        if col_idx >= 5:
            return x0 + 5 * (col_w + gap_x) + col_w + 20 + lane * 6.0
        base = x0 + col_idx * (col_w + gap_x) + col_w + gap_x / 2
        return base + lane * 6.5

    def y_gutter(row_idx, lane=0):
        # row_idx = -1 -> lề trên; 0..3 -> khe giữa hàng; 4 -> lề dưới
        if row_idx < 0:
            return y0 - 18 + lane * 6.0
        if row_idx >= 4:
            return y_rows[4] + row_max_h[4] + 22 + lane * 6.0
        bottom_r = y_rows[row_idx] + row_max_h[row_idx]
        mid = (bottom_r + y_rows[row_idx + 1]) / 2.0
        return mid + lane * 6.5

    def port_xy(tname, side, offset_ratio=0.5, dy_px=0.0):
        bx, by, bw, bh = boxes[tname]
        # Giữ điểm bám nằm gọn trong thân bảng (dưới thanh tiêu đề) với L/R
        if side == "L":
            return (bx, by + hdr_h + (bh - hdr_h) * offset_ratio + dy_px)
        if side == "R":
            return (bx + bw, by + hdr_h + (bh - hdr_h) * offset_ratio + dy_px)
        if side == "T":
            return (bx + bw * offset_ratio, by)
        if side == "B":
            return (bx + bw * offset_ratio, by + bh)
        raise ValueError(side)

    def draw_ssms_key(x, y, side_dir, parts_out):
        # side_dir = hướng đi ra ngoài hộp từ mép: (-1,0), (1,0), (0,-1), (0,1)
        # Đặt biểu tượng chìa khóa vàng SSMS gọn sát mép bảng
        dx, dy = side_dir
        kx = x + dx * 10.5
        ky = y + dy * 10.5
        if abs(dx) > 0:
            # Chìa khóa nằm ngang
            hx = kx + dx * 3.0
            sx1 = kx - dx * 5.0
            sx2 = kx + dx * 0.5
            parts_out.append(
                f'<line x1="{sx1:.1f}" y1="{ky:.1f}" x2="{sx2:.1f}" y2="{ky:.1f}" stroke="#8C6D00" stroke-width="2.1"/>'
            )
            parts_out.append(
                f'<line x1="{sx1 + dx*1.5:.1f}" y1="{ky:.1f}" x2="{sx1 + dx*1.5:.1f}" y2="{ky + 3.2:.1f}" stroke="#8C6D00" stroke-width="1.6"/>'
            )
            parts_out.append(
                f'<circle cx="{hx:.1f}" cy="{ky:.1f}" r="3.4" fill="#F8D23C" stroke="#8C6D00" stroke-width="1.2"/>'
            )
        else:
            # Chìa khóa nằm dọc
            hy = ky + dy * 3.0
            sy1 = ky - dy * 5.0
            sy2 = ky + dy * 0.5
            parts_out.append(
                f'<line x1="{kx:.1f}" y1="{sy1:.1f}" x2="{kx:.1f}" y2="{sy2:.1f}" stroke="#8C6D00" stroke-width="2.1"/>'
            )
            parts_out.append(
                f'<line x1="{kx:.1f}" y1="{sy1 + dy*1.5:.1f}" x2="{kx + 3.2:.1f}" y2="{sy1 + dy*1.5:.1f}" stroke="#8C6D00" stroke-width="1.6"/>'
            )
            parts_out.append(
                f'<circle cx="{kx:.1f}" cy="{hy:.1f}" r="3.4" fill="#F8D23C" stroke="#8C6D00" stroke-width="1.2"/>'
            )

    def draw_ssms_inf(x, y, side_dir, parts_out):
        # Biểu tượng vô cực ∞ kiểu SSMS (hai vòng tròn nhỏ ghép nối sát mép bảng bên FK)
        dx, dy = side_dir
        cx = x + dx * 9.5
        cy = y + dy * 9.5
        if abs(dx) > 0:
            parts_out.append(f'<circle cx="{cx - 2.6:.1f}" cy="{cy:.1f}" r="2.6" fill="#FFFFFF" stroke="#444444" stroke-width="1.25"/>')
            parts_out.append(f'<circle cx="{cx + 2.6:.1f}" cy="{cy:.1f}" r="2.6" fill="#FFFFFF" stroke="#444444" stroke-width="1.25"/>')
        else:
            parts_out.append(f'<circle cx="{cx:.1f}" cy="{cy - 2.6:.1f}" r="2.6" fill="#FFFFFF" stroke="#444444" stroke-width="1.25"/>')
            parts_out.append(f'<circle cx="{cx:.1f}" cy="{cy + 2.6:.1f}" r="2.6" fill="#FFFFFF" stroke="#444444" stroke-width="1.25"/>')

    def side_normal(side):
        return {"L": (-1, 0), "R": (1, 0), "T": (0, -1), "B": (0, 1)}[side]

    conn_parts = []
    marker_parts = []

    def add_link(fk_tbl, side_fk, off_fk, pk_tbl, side_pk, off_pk, waypoints, one_to_one=False, dash=False):
        p_start = port_xy(fk_tbl, side_fk, off_fk)
        p_end = port_xy(pk_tbl, side_pk, off_pk)
        pts = [p_start] + list(waypoints) + [p_end]

        # Rút gọn các điểm trùng nhau hoặc thẳng hàng
        clean_pts = [pts[0]]
        for p in pts[1:]:
            if abs(p[0] - clean_pts[-1][0]) > 0.2 or abs(p[1] - clean_pts[-1][1]) > 0.2:
                clean_pts.append(p)
        pts = clean_pts

        # Kiểm tra tự động: tất cả các đoạn phải vuông góc và KHÔNG CẮT NGANG BẤT KỲ HỘP BẢNG NÀO
        for i in range(len(pts) - 1):
            x1, y1 = pts[i]
            x2, y2 = pts[i + 1]
            assert abs(x1 - x2) < 0.5 or abs(y1 - y2) < 0.5, f"Non-ortho {fk_tbl}->{pk_tbl}: {pts[i]}->{pts[i+1]}"
            if i == 0 or i == len(pts) - 2:
                # Cho phép đoạn đầu/cuối chạm mép đúng bảng nguồn/đích, nhưng không cắt xuyên bảng khác
                pass
            for tname, (bx, by, bw, bh) in boxes.items():
                if i == 0 and tname == fk_tbl:
                    continue
                if i == len(pts) - 2 and tname == pk_tbl:
                    continue
                if abs(x1 - x2) < 0.5:  # đoạn đứng
                    ymin, ymax = min(y1, y2), max(y1, y2)
                    if bx < x1 < bx + bw and not (ymax <= by + 0.5 or ymin >= by + bh - 0.5):
                        raise AssertionError(f"Vertical cross {fk_tbl}->{pk_tbl} at x={x1:.1f} hits {tname} ({bx}..{bx+bw}, {by}..{by+bh})")
                elif abs(y1 - y2) < 0.5:  # đoạn ngang
                    xmin, xmax = min(x1, x2), max(x1, x2)
                    if by < y1 < by + bh and not (xmax <= bx + 0.5 or xmin >= bx + bw - 0.5):
                        raise AssertionError(f"Horizontal cross {fk_tbl}->{pk_tbl} at y={y1:.1f} hits {tname} ({bx}..{bx+bw}, {by}..{by+bh})")

        stroke = "#666666" if dash else "#4A4A4A"
        d_attr = ' stroke-dasharray="5,4"' if dash else ""
        pstr = " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)
        conn_parts.append(
            f'<polyline points="{pstr}" fill="none" stroke="{stroke}" stroke-width="1.3"{d_attr}/>'
        )
        if dash:
            d1 = side_normal(side_fk)
            d2 = side_normal(side_pk)
            marker_parts.append(f'<circle cx="{p_start[0] + d1[0]*6:.1f}" cy="{p_start[1] + d1[1]*6:.1f}" r="3.0" fill="#FFFFFF" stroke="#666666" stroke-width="1.2"/>')
            marker_parts.append(f'<circle cx="{p_end[0] + d2[0]*6:.1f}" cy="{p_end[1] + d2[1]*6:.1f}" r="3.0" fill="#FFFFFF" stroke="#666666" stroke-width="1.2"/>')
        else:
            if one_to_one:
                draw_ssms_key(*p_start, side_normal(side_fk), marker_parts)
            else:
                draw_ssms_inf(*p_start, side_normal(side_fk), marker_parts)
            draw_ssms_key(*p_end, side_normal(side_pk), marker_parts)

    # Tiện ích tạo điểm nối 2 khúc (L-shape) hoặc 3 khúc (Z-shape theo kênh hành lang)
    def link_lr(fk_tbl, side_fk, off_fk, pk_tbl, side_pk, off_pk, gx, one_to_one=False, dash=False):
        _, fy = port_xy(fk_tbl, side_fk, off_fk)
        _, py = port_xy(pk_tbl, side_pk, off_pk)
        add_link(fk_tbl, side_fk, off_fk, pk_tbl, side_pk, off_pk, [(gx, fy), (gx, py)], one_to_one=one_to_one, dash=dash)

    def link_tb(fk_tbl, side_fk, off_fk, pk_tbl, side_pk, off_pk, gy, one_to_one=False, dash=False):
        fx, _ = port_xy(fk_tbl, side_fk, off_fk)
        px, _ = port_xy(pk_tbl, side_pk, off_pk)
        add_link(fk_tbl, side_fk, off_fk, pk_tbl, side_pk, off_pk, [(fx, gy), (px, gy)], one_to_one=one_to_one, dash=dash)

    def link_via(fk_tbl, side_fk, off_fk, pk_tbl, side_pk, off_pk, gx_fk, gy, gx_pk, one_to_one=False, dash=False):
        _, fy = port_xy(fk_tbl, side_fk, off_fk)
        _, py = port_xy(pk_tbl, side_pk, off_pk)
        add_link(fk_tbl, side_fk, off_fk, pk_tbl, side_pk, off_pk, [(gx_fk, fy), (gx_fk, gy), (gx_pk, gy), (gx_pk, py)], one_to_one=one_to_one, dash=dash)

    def link_t_to_side(t1, s1, o1, t2, s2, o2, one_to_one=False, dash=False):
        x1, y1 = port_xy(t1, s1, o1)
        x2, y2 = port_xy(t2, s2, o2)
        if s1 in ("T", "B") and s2 in ("L", "R"):
            wp = [(x1, y2)]
        else:
            wp = [(x2, y1)]
        add_link(t1, s1, o1, t2, s2, o2, wp, one_to_one=one_to_one, dash=dash)

    # -------------------------------------------------------------------------
    # 1. CỤM NHÂN SỰ, CA LÀM VIỆC & KHÁCH HÀNG – VÍ ĐIỂM
    # -------------------------------------------------------------------------
    # TAIKHOAN(5,0) -> NHANVIEN(4,1) [1-1] đi qua y_gutter(0) rồi vào khe x_gutter(4)
    add_link(
        "TAIKHOAN", "B", 0.32, "NHANVIEN", "R", 0.18,
        [
            (port_xy("TAIKHOAN", "B", 0.32)[0], y_gutter(0, 0)),
            (x_gutter(4, -1), y_gutter(0, 0)),
            (x_gutter(4, -1), port_xy("NHANVIEN", "R", 0.18)[1]),
        ],
        one_to_one=True,
    )
    # CALAMVIEC(4,0) -> NHANVIEN(4,1)
    link_tb("CALAMVIEC", "B", 0.52, "NHANVIEN", "T", 0.52, y_gutter(0, 0))
    # KHACHHANG(5,1) -> NHANVIEN(4,1)
    link_lr("KHACHHANG", "L", 0.48, "NHANVIEN", "R", 0.52, x_gutter(4, 0))
    # TAIKHOANDIEM(5,2) -> KHACHHANG(5,1) [1-1]
    link_tb("TAIKHOANDIEM", "T", 0.55, "KHACHHANG", "B", 0.55, y_gutter(1, 0), one_to_one=True)
    # GIAODICHDIEM(5,3) -> TAIKHOANDIEM(5,2)
    link_tb("GIAODICHDIEM", "T", 0.52, "TAIKHOANDIEM", "B", 0.52, y_gutter(2, 0))

    # -------------------------------------------------------------------------
    # 2. CỤM BÁN HÀNG TẠI QUẦY (HOADON, GOM)
    # -------------------------------------------------------------------------
    # HOADON(3,0) -> CALAMVIEC(4,0)
    link_lr("HOADON", "R", 0.45, "CALAMVIEC", "L", 0.45, x_gutter(3, 0))
    # HOADON(3,0) -> NHANVIEN(4,1) đi qua y_gutter(0) và x_gutter(3) tránh LICHSUGIA(3,1)
    add_link(
        "HOADON", "B", 0.72, "NHANVIEN", "L", 0.22,
        [
            (port_xy("HOADON", "B", 0.72)[0], y_gutter(0, 1)),
            (x_gutter(3, -1), y_gutter(0, 1)),
            (x_gutter(3, -1), port_xy("NHANVIEN", "L", 0.22)[1]),
        ],
    )
    # HOADON(3,0) -> KHACHHANG(5,1) đi qua y_gutter(-1) và x_gutter(5) vòng ngoài TAIKHOAN
    add_link(
        "HOADON", "T", 0.50, "KHACHHANG", "R", 0.28,
        [
            (port_xy("HOADON", "T", 0.50)[0], y_gutter(-1, 0)),
            (x_gutter(5, 0), y_gutter(-1, 0)),
            (x_gutter(5, 0), port_xy("KHACHHANG", "R", 0.28)[1]),
        ],
    )
    # GOM(2,1) -> HOADON(3,0) đi qua khe x_gutter(2) lên y_gutter(0) vào HOADON
    add_link(
        "GOM", "T", 0.58, "HOADON", "B", 0.28,
        [
            (port_xy("GOM", "T", 0.58)[0], y_gutter(0, 1)),
            (port_xy("HOADON", "B", 0.28)[0], y_gutter(0, 1)),
        ],
    )
    # GOM(2,1) -> SANPHAM(2,2)
    link_tb("GOM", "B", 0.35, "SANPHAM", "T", 0.35, y_gutter(1, -1))

    # -------------------------------------------------------------------------
    # 3. CỤM HÓA ĐƠN ĐIỆN TỬ & CHUỖI SSMS (BIENDONGKHO - LOHANG - PHANBOLO - CHITIETHDDT - HOADONDIENTU)
    # -------------------------------------------------------------------------
    # BIENDONGKHO(0,3) -> LOHANG(1,3)
    link_lr("BIENDONGKHO", "R", 0.50, "LOHANG", "L", 0.50, x_gutter(0, 0))
    # LOHANG(1,3) <- PHANBOLO(2,3)
    link_lr("PHANBOLO", "L", 0.55, "LOHANG", "R", 0.55, x_gutter(1, 0))
    # PHANBOLO(2,3) -> CHITIETHDDT(3,3)
    link_lr("PHANBOLO", "R", 0.42, "CHITIETHDDT", "L", 0.42, x_gutter(2, 0))
    # CHITIETHDDT(3,3) -> HOADONDIENTU(4,3)
    link_lr("CHITIETHDDT", "R", 0.50, "HOADONDIENTU", "L", 0.50, x_gutter(3, 0))
    # GIAODICHDIEM(5,3) -> HOADONDIENTU(4,3)
    link_lr("GIAODICHDIEM", "L", 0.50, "HOADONDIENTU", "R", 0.50, x_gutter(4, 0))
    # THANHTOANDT(4,4) -> HOADONDIENTU(4,3)
    link_tb("THANHTOANDT", "T", 0.50, "HOADONDIENTU", "B", 0.50, y_gutter(3, 0))
    # PHANBOLO(2,3) -> HOADONDIENTU(4,3) (vòng sát dưới hành lang y_gutter(3, 1) đi vòng dưới CHITIETHDDT)
    link_tb("PHANBOLO", "B", 0.72, "HOADONDIENTU", "B", 0.25, y_gutter(3, 1))

    # Các đường dọc từ chuỗi SSMS nối lên SANPHAM(2,2) ở phía trên (giống mẫu SSMS!)
    link_tb("BIENDONGKHO", "T", 0.55, "SANPHAM", "B", 0.16, y_gutter(2, -2))
    link_tb("LOHANG", "T", 0.50, "SANPHAM", "B", 0.34, y_gutter(2, -1))
    link_tb("PHANBOLO", "T", 0.50, "SANPHAM", "B", 0.52, y_gutter(2, 0))
    link_tb("CHITIETHDDT", "T", 0.45, "SANPHAM", "B", 0.70, y_gutter(2, 1))

    # Các kết nối lên NHANVIEN(4,1) và KHACHHANG(5,1) của HOADONDIENTU & BIENDONGKHO
    add_link(
        "HOADONDIENTU", "T", 0.32, "NHANVIEN", "B", 0.38,
        [
            (port_xy("HOADONDIENTU", "T", 0.32)[0], y_gutter(2, 2)),
            (x_gutter(3, 2), y_gutter(2, 2)),
            (x_gutter(3, 2), y_gutter(1, 2)),
            (port_xy("NHANVIEN", "B", 0.38)[0], y_gutter(1, 2)),
        ],
    )
    add_link(
        "HOADONDIENTU", "T", 0.72, "KHACHHANG", "B", 0.24,
        [
            (port_xy("HOADONDIENTU", "T", 0.72)[0], y_gutter(2, -1)),
            (x_gutter(4, -1), y_gutter(2, -1)),
            (x_gutter(4, -1), y_gutter(1, 1)),
            (port_xy("KHACHHANG", "B", 0.24)[0], y_gutter(1, 1)),
        ],
    )
    add_link(
        "BIENDONGKHO", "T", 0.28, "NHANVIEN", "B", 0.68,
        [
            (port_xy("BIENDONGKHO", "T", 0.28)[0], y_gutter(2, 3)),
            (x_gutter(3, 3), y_gutter(2, 3)),
            (x_gutter(3, 3), y_gutter(1, 3)),
            (port_xy("NHANVIEN", "B", 0.68)[0], y_gutter(1, 3)),
        ],
    )

    # -------------------------------------------------------------------------
    # 4. CỤM DANH MỤC, CẤU HÌNH KHO, GIÁ & NHÀ CUNG CẤP – NHẬP – HỦY
    # -------------------------------------------------------------------------
    # LOAISANPHAM(3,2) <-> SANPHAM(2,2)
    link_lr("SANPHAM", "R", 0.48, "LOAISANPHAM", "L", 0.48, x_gutter(2, 0))
    # CAUHINHKHO(4,2) <-> LOAISANPHAM(3,2) [1-1]
    link_lr("CAUHINHKHO", "L", 0.50, "LOAISANPHAM", "R", 0.50, x_gutter(3, 0), one_to_one=True)
    # LICHSUGIA(3,1) -> SANPHAM(2,2) & NHANVIEN(4,1)
    link_tb("LICHSUGIA", "B", 0.35, "SANPHAM", "T", 0.76, y_gutter(1, 0))
    link_lr("LICHSUGIA", "R", 0.52, "NHANVIEN", "L", 0.52, x_gutter(3, 0))
    # NHACUNGCAP(1,0) -> PHIEUNHAPHANG(2,0) & SANPHAM(2,2)
    link_lr("PHIEUNHAPHANG", "L", 0.45, "NHACUNGCAP", "R", 0.45, x_gutter(1, 0))
    add_link(
        "SANPHAM", "T", 0.14, "NHACUNGCAP", "B", 0.74,
        [
            (port_xy("SANPHAM", "T", 0.14)[0], y_gutter(1, 1)),
            (x_gutter(1, 1), y_gutter(1, 1)),
            (x_gutter(1, 1), y_gutter(0, 1)),
            (port_xy("NHACUNGCAP", "B", 0.74)[0], y_gutter(0, 1)),
        ],
    )
    # NHAP(1,1) -> PHIEUNHAPHANG(2,0) & SANPHAM(2,2)
    link_tb("NHAP", "T", 0.65, "PHIEUNHAPHANG", "B", 0.50, y_gutter(0, -1))
    link_tb("NHAP", "B", 0.65, "SANPHAM", "T", 0.52, y_gutter(1, -2))

    # HUY(1,2) -> PHIEUHUYHANG(0,2) & SANPHAM(2,2)
    link_lr("HUY", "L", 0.48, "PHIEUHUYHANG", "R", 0.48, x_gutter(0, 0))
    link_lr("HUY", "R", 0.52, "SANPHAM", "L", 0.52, x_gutter(1, 0))

    # -------------------------------------------------------------------------
    # 5. CỤM KHUYẾN MÃI & PHẠM VI KHUYẾN MÃI (ĐƯỜNG NÉT ĐỨT LOGIC)
    # -------------------------------------------------------------------------
    # APDUNG(0,1) -> CTKHUYENMAI(0,0) & SANPHAM(2,2)
    link_tb("APDUNG", "T", 0.50, "CTKHUYENMAI", "B", 0.50, y_gutter(0, 0))
    link_via("APDUNG", "R", 0.55, "SANPHAM", "L", 0.78, x_gutter(0, 0), y_gutter(1, 2), x_gutter(1, -1))
    # PHAMVIKM(2,4) -> KHUYENMAIPV(1,4)
    link_lr("PHAMVIKM", "L", 0.50, "KHUYENMAIPV", "R", 0.50, x_gutter(1, 0))
    # PHAMVIKM(2,4) -> SANPHAM(2,2) [MaSP FK] & LOAISANPHAM(3,2) [MaLoai FK]
    add_link(
        "PHAMVIKM", "T", 0.35, "SANPHAM", "B", 0.88,
        [
            (port_xy("PHAMVIKM", "T", 0.35)[0], y_gutter(3, -1)),
            (x_gutter(2, -1), y_gutter(3, -1)),
            (x_gutter(2, -1), y_gutter(2, 2)),
            (port_xy("SANPHAM", "B", 0.88)[0], y_gutter(2, 2)),
        ],
        dash=False,
    )
    add_link(
        "PHAMVIKM", "T", 0.70, "LOAISANPHAM", "B", 0.50,
        [
            (port_xy("PHAMVIKM", "T", 0.70)[0], y_gutter(3, -2)),
            (x_gutter(2, 1), y_gutter(3, -2)),
            (x_gutter(2, 1), y_gutter(2, 0)),
            (port_xy("LOAISANPHAM", "B", 0.50)[0], y_gutter(2, 0)),
        ],
        dash=False,
    )

    parts = list(conn_parts) + list(marker_parts)
    for cx, cy, tname, cols in tables:
        x, y, w, bh = boxes[tname]
        # Khung bảng phong cách SSMS: viền xám đậm gọn, tiêu đề xám nhạt, lề trái khóa vàng
        parts.append(
            f'<rect x="{x}" y="{y}" width="{col_w}" height="{bh}" '
            f'fill="#FFFFFF" stroke="#6E6E6E" stroke-width="1.3"/>'
        )
        parts.append(
            f'<rect x="{x}" y="{y}" width="{col_w}" height="{hdr_h}" '
            f'fill="#EAEAEA" stroke="#6E6E6E" stroke-width="1.3"/>'
        )
        parts.append(
            f'<rect x="{x + 0.8}" y="{y + hdr_h}" width="21" height="{bh - hdr_h - 0.8}" '
            f'fill="#F6F6F6" stroke="none"/>'
        )
        parts.append(
            f'<line x1="{x + 21.8}" y1="{y + hdr_h}" x2="{x + 21.8}" y2="{y + bh}" '
            f'stroke="#E2E2E2" stroke-width="1"/>'
        )
        parts.append(
            f'<text x="{x + col_w/2}" y="{y + hdr_h/2}" font-family="Times New Roman, serif" '
            f'font-size="12.5" font-weight="bold" fill="#111111" text-anchor="middle" dominant-baseline="central">{esc(tname)}</text>'
        )
        for idx, (cname, tag) in enumerate(cols):
            ry_top = y + hdr_h + 2 + idx * row_h
            ry = ry_top + row_h / 2
            if idx > 0:
                parts.append(
                    f'<line x1="{x + 22}" y1="{ry_top:.1f}" x2="{x + col_w - 1}" y2="{ry_top:.1f}" '
                    f'stroke="#EFEFEF" stroke-width="0.9"/>'
                )
            is_pk = "PK" in tag
            if is_pk:
                # Biểu tượng chìa khóa vàng SSMS ở cột lề trái
                parts.append(
                    f'<line x1="{x + 9.5}" y1="{ry}" x2="{x + 16.5}" y2="{ry}" stroke="#8A6D00" stroke-width="1.6"/>'
                )
                parts.append(
                    f'<line x1="{x + 14.5}" y1="{ry}" x2="{x + 14.5}" y2="{ry + 2.6}" stroke="#8A6D00" stroke-width="1.3"/>'
                )
                parts.append(
                    f'<circle cx="{x + 8.5}" cy="{ry}" r="2.7" fill="#F8D23C" stroke="#8A6D00" stroke-width="1"/>'
                )
            td = ' text-decoration="underline"' if is_pk else ""
            fw = "bold" if is_pk else "normal"
            parts.append(
                f'<text x="{x + 27}" y="{ry}" font-family="Times New Roman, serif" '
                f'font-size="11.2" font-weight="{fw}" fill="#111111" dominant-baseline="central"{td}>{esc(cname)}</text>'
            )
            if tag:
                parts.append(
                    f'<text x="{x + col_w - 7}" y="{ry}" font-family="Times New Roman, serif" '
                    f'font-size="9.5" font-weight="bold" fill="#555555" text-anchor="end" dominant-baseline="central">{esc(tag)}</text>'
                )

    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" '
        f'viewBox="0 0 {W} {H}" style="background:#FFFFFF">'
        + "".join(parts)
        + "</svg>"
    )
    render_svg_to_png(svg, ASSETS / "luoc_do_quan_he_27_bang.png", W, H)


if __name__ == "__main__":
    if "--rel-only" in __import__("sys").argv:
        build_rel_27()
    else:
        build_er_tong_the()
        build_er_cum1()
        build_er_cum2()
        build_er_cum3()
        build_rel_27()
