from __future__ import annotations

import pathlib
import shutil
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor
from docx.text.paragraph import Paragraph

ROOT = pathlib.Path(r"C:\Users\USER\OneDrive\Desktop\Tiểu luận\QuanLyWinMart")
CLEAN_DIR = ROOT / "docs_tieuluan_clean"
ASSETS_DIR = CLEAN_DIR / "assets"
DOCX_PATH = CLEAN_DIR / "TieuLuan_WinMart_27Bang_ChuanHoa.docx"
BACKUP_PATH = pathlib.Path(
    r"C:\Users\USER\.gemini\antigravity\brain\aaeda903-e94a-49ed-9a56-8f6ece5a5278\scratch\TieuLuan_WinMart_27Bang_BeforePatch.docx"
)

FONT_NAME = "Times New Roman"
BLACK = RGBColor(0x00, 0x00, 0x00)


def fmt_run(run, size_pt=12, bold=False, italic=False, underline=False):
    run.font.name = FONT_NAME
    run.font.size = Pt(size_pt)
    run.font.color.rgb = BLACK
    run.bold = bold
    run.italic = italic
    run.underline = underline
    rPr = run._element.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts")
        rPr.insert(0, rFonts)
    rFonts.set(qn("w:ascii"), FONT_NAME)
    rFonts.set(qn("w:hAnsi"), FONT_NAME)
    rFonts.set(qn("w:cs"), FONT_NAME)
    rFonts.set(qn("w:eastAsia"), FONT_NAME)


def replace_para_text(p, new_text, bold=False, italic=False, size_pt=12, align=None):
    p.clear()
    if align is not None:
        p.alignment = align
    r = p.add_run(new_text)
    fmt_run(r, size_pt=size_pt, bold=bold, italic=italic)


def set_schema_para(p, prefix_or_none, table_name, cols_with_pk_flag, size_pt=12):
    p.clear()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.line_spacing = 1.5
    p.paragraph_format.first_line_indent = Inches(0)
    p.paragraph_format.space_after = Pt(3)
    prefix = f"{prefix_or_none}. {table_name} (" if prefix_or_none else f"{table_name} ("
    fmt_run(p.add_run(prefix), size_pt=size_pt, bold=False, underline=False)
    for idx, (col, is_pk) in enumerate(cols_with_pk_flag):
        if idx > 0:
            fmt_run(p.add_run(", "), size_pt=size_pt, bold=False, underline=False)
        fmt_run(p.add_run(col), size_pt=size_pt, bold=is_pk, underline=is_pk)
    fmt_run(p.add_run(")"), size_pt=size_pt, bold=False, underline=False)


def add_para_after(ref_p, text="", bold=False, italic=False, size_pt=12, align=WD_ALIGN_PARAGRAPH.JUSTIFY, indent=0.0, space_after=4, space_before=0):
    new_p_el = OxmlElement("w:p")
    ref_p._element.addnext(new_p_el)
    new_p = Paragraph(new_p_el, ref_p._parent)
    new_p.alignment = align
    pf = new_p.paragraph_format
    pf.line_spacing = 1.5
    pf.space_after = Pt(space_after)
    pf.space_before = Pt(space_before)
    if indent:
        pf.first_line_indent = Inches(indent)
    if text:
        r = new_p.add_run(text)
        fmt_run(r, size_pt=size_pt, bold=bold, italic=italic)
    return new_p


def add_schema_after(ref_p, prefix_or_none, table_name, cols_with_pk_flag):
    p = add_para_after(ref_p, "", align=WD_ALIGN_PARAGRAPH.LEFT, space_after=3)
    set_schema_para(p, prefix_or_none, table_name, cols_with_pk_flag)
    return p


def add_bold_lead_bullet_after(ref_p, bold_lead, body_text, indent=0.35):
    p = add_para_after(ref_p, "", align=WD_ALIGN_PARAGRAPH.JUSTIFY, indent=indent, space_after=4)
    fmt_run(p.add_run(bold_lead), size_pt=12, bold=True)
    fmt_run(p.add_run(body_text), size_pt=12, bold=False)
    return p


def replace_image_in_para(p, img_path: pathlib.Path, width_in: float):
    for dr in list(p._element.xpath(".//w:drawing")):
        parent = dr.getparent()
        if parent is not None:
            parent.remove(dr)
    p.clear()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run().add_picture(str(img_path), width=Inches(width_in))


def set_row_cant_split(row):
    trPr = row._tr.get_or_add_trPr()
    if trPr.find(qn("w:cantSplit")) is None:
        trPr.append(OxmlElement("w:cantSplit"))


def set_row_tbl_header(row):
    trPr = row._tr.get_or_add_trPr()
    if trPr.find(qn("w:tblHeader")) is None:
        trPr.append(OxmlElement("w:tblHeader"))


def main():
    BACKUP_PATH.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(DOCX_PATH, BACKUP_PATH)
    doc = Document(str(DOCX_PATH))
    paras = doc.paragraphs

    # Kiểm tra các mốc an toàn trước khi sửa để bảo đảm đúng vị trí
    assert "Các mối quan hệ giữa các thực thể" in paras[255].text
    assert "Hình 1.1." in paras[278].text
    assert "Bước 2:" in paras[311].text
    assert "Bước 3:" in paras[335].text
    assert "Bước 4:" in paras[349].text
    assert "Hình 1.5." in paras[378].text
    assert "Bộ dữ liệu mẫu" in paras[778].text

    # =========================================================================
    # A. ĐỒNG BỘ CHƯƠNG 3 (3.1.1 & 3.1.3) CHO ĐỦ 27 BẢNG
    # =========================================================================
    replace_para_text(
        paras[87],
        "+ Bản số 1–1: NHÂN VIÊN – CÓ – TÀI KHOẢN; LOẠI SẢN PHẨM – CẤU HÌNH – CẤU HÌNH KHO; và KHÁCH HÀNG – SỞ HỮU – TÀI KHOẢN ĐIỂM.",
        size_pt=12,
        align=WD_ALIGN_PARAGRAPH.JUSTIFY,
    )
    replace_para_text(
        paras[88],
        "+ Bản số 1–N: NHÂN VIÊN – THỰC HIỆN – CA LÀM VIỆC; NHÂN VIÊN – LẬP – HÓA ĐƠN; CA LÀM VIỆC – TRONG CA – HÓA ĐƠN; NHÂN VIÊN – PHỤC VỤ – KHÁCH HÀNG; KHÁCH HÀNG – THUỘC – HÓA ĐƠN; LOẠI SẢN PHẨM – CHỨA – SẢN PHẨM; NHÀ CUNG CẤP – CUNG CẤP – SẢN PHẨM; NHÀ CUNG CẤP – TẠO – PHIẾU NHẬP HÀNG; cùng các quan hệ mở rộng của LÔ HÀNG, BIẾN ĐỘNG KHO, PHẠM VI KM, LỊCH SỬ GIÁ, GIAO DỊCH ĐIỂM, HÓA ĐƠN ĐT, CHI TIẾT HĐĐT, PHÂN BỔ LÔ và THANH TOÁN ĐT.",
        size_pt=12,
        align=WD_ALIGN_PARAGRAPH.JUSTIFY,
    )
    replace_para_text(
        paras[89],
        "+ Bản số N–N: 4 mối liên kết vật lý HÓA ĐƠN – GỒM – SẢN PHẨM, PHIẾU NHẬP HÀNG – NHẬP – SẢN PHẨM, PHIẾU HỦY HÀNG – HỦY – SẢN PHẨM, CT KHUYẾN MÃI – ÁP DỤNG – SẢN PHẨM; kết hợp 2 liên kết phạm vi logic PHẠM VI KM – NHẮM TỚI LOẠI – LOẠI SẢN PHẨM và PHẠM VI KM – NHẮM TỚI SP – SẢN PHẨM.",
        size_pt=12,
        align=WD_ALIGN_PARAGRAPH.JUSTIFY,
    )
    replace_para_text(
        paras[107],
        "Hệ thống gồm 27 bảng chia thành 2 lớp kiến trúc rõ ràng: (1) Lớp 15 bảng lõi vận hành trực tiếp (NHANVIEN, TAIKHOAN, CALAMVIEC, NHACUNGCAP, LOAISANPHAM, SANPHAM, KHACHHANG, HOADON, GOM, PHIEUNHAPHANG, NHAP, PHIEUHUYHANG, HUY, CTKHUYENMAI, APDUNG); và (2) Lớp 12 bảng mở rộng nghiệp vụ thực tế (CAUHINHKHO, LOHANG, BIENDONGKHO, KHUYENMAIPV, PHAMVIKM, LICHSUGIA, TAIKHOANDIEM, GIAODICHDIEM, HOADONDIENTU, CHITIETHDDT, PHANBOLO, THANHTOANDT).",
        size_pt=12,
        align=WD_ALIGN_PARAGRAPH.JUSTIFY,
    )

    # =========================================================================
    # B. VẤN ĐỀ 4 & 5: PHÂN BIỆT 2 CƠ CHẾ KHUYẾN MÃI + VIẾT TÁCH RÕ MỌI MỐI QUAN HỆ
    # =========================================================================
    # Thêm giải thích phân biệt CTKHUYENMAI (APDUNG) vs KHUYENMAIPV (PHAMVIKM) ngay trước "Các mối quan hệ giữa các thực thể"
    p_dist = add_para_after(
        paras[254],
        "Phân biệt hai nhóm bảng khuyến mãi trong hệ thống (CT KHUYẾN MÃI – ÁP DỤNG và KHUYẾN MÃI PV – PHẠM VI KM): Nhóm CTKHUYENMAI và APDUNG lưu mức giá khuyến mãi cố định gắn đích danh cho từng cặp sản phẩm – chương trình (MaSP, MaKM, GiaKM) tại quầy POS; trong khi nhóm KHUYENMAIPV và PHAMVIKM nâng cấp khả năng thiết lập chiến dịch ưu đãi hàng loạt theo phạm vi động (LoaiPhamVi gồm: Loại sản phẩm, Thương hiệu hoặc Mã sản phẩm kèm thứ tự ưu tiên DoUuTien), liên kết logic trực tiếp tới LOAISANPHAM và SANPHAM mà không phải nhập lại hàng trăm bản ghi đơn lẻ.",
        size_pt=12,
        align=WD_ALIGN_PARAGRAPH.JUSTIFY,
        indent=0.35,
        space_after=5,
        space_before=4,
    )

    # Cập nhật danh sách mối quan hệ (p256..p275): tách 1 mối quan hệ = 1 gạch đầu dòng chuẩn mẫu
    # Giữ nguyên p256..p267 (12 quan hệ lõi), thêm "Trong ca" vào sau p258, và thay p268..p275 bằng từng dòng riêng
    add_bold_lead_bullet_after(
        paras[258],
        "- Trong ca (Ca làm việc – Hóa đơn): ",
        "Là mối quan hệ nhiều – một vì một Ca làm việc ghi nhận nhiều Hóa đơn phát sinh trong ca đó, nhưng mỗi Hóa đơn chỉ thuộc về tối đa một Ca làm việc thu ngân.",
        indent=0.35,
    )

    all_ext_rels = [
        ("- Cấu hình (Loại sản phẩm – Cấu hình kho): ", "Là mối quan hệ một – một (1–1) vì mỗi Loại sản phẩm được gán một bộ ngưỡng cảnh báo tồn tối thiểu và số ngày cận hạn riêng trong Cấu hình kho."),
        ("- Chia lô (Sản phẩm – Lô hàng): ", "Là mối quan hệ nhiều – một vì một Sản phẩm được nhập nhiều Lô hàng có hạn sử dụng khác nhau để xuất kho theo thứ tự FEFO, còn mỗi Lô hàng chỉ thuộc một Sản phẩm."),
        ("- Biến động (Sản phẩm – Biến động kho): ", "Là mối quan hệ nhiều – một vì một Sản phẩm phát sinh nhiều dòng nhật ký Biến động kho qua từng nghiệp vụ nhập, xuất bán và xuất hủy."),
        ("- Thao tác (Nhân viên – Biến động kho): ", "Là mối quan hệ nhiều – một vì một Nhân viên có thể thực hiện nhiều thao tác điều chỉnh hoặc kiểm kê Biến động kho, còn mỗi dòng biến động gắn với tối đa một Nhân viên thao tác."),
        ("- Phạm vi (Khuyến mãi PV – Phạm vi KM): ", "Là mối quan hệ nhiều – một vì một chiến dịch Khuyến mãi PV có thể áp dụng trên nhiều Phạm vi KM khác nhau, còn mỗi dòng Phạm vi KM chỉ thuộc về một chiến dịch duy nhất."),
        ("- Nhắm tới loại (Phạm vi KM – Loại sản phẩm): ", "Là mối liên kết nhiều – nhiều về mặt logic (khi LoaiPhamVi = N'Loại sản phẩm', GiaTriPhamVi đối chiếu tới MaLoai của Loại sản phẩm) giúp giảm giá đồng loạt cả nhóm ngành hàng."),
        ("- Nhắm tới sản phẩm (Phạm vi KM – Sản phẩm): ", "Là mối liên kết nhiều – nhiều về mặt logic (khi LoaiPhamVi = N'Mã sản phẩm' hoặc theo thương hiệu) giúp kết nối chiến dịch Khuyến mãi PV với từng Sản phẩm cụ thể."),
        ("- Đổi giá (Sản phẩm – Lịch sử giá): ", "Là mối quan hệ nhiều – một vì một Sản phẩm có thể có nhiều lần thay đổi giá trong Lịch sử giá, còn mỗi bản ghi Lịch sử giá chỉ ghi nhận cho một Sản phẩm."),
        ("- Điều chỉnh (Nhân viên – Lịch sử giá): ", "Là mối quan hệ nhiều – một vì một Nhân viên quản lý có thể thực hiện nhiều lần điều chỉnh giá bán, nhưng mỗi bản ghi Lịch sử giá do một Nhân viên xác nhận."),
        ("- Sở hữu (Khách hàng – Tài khoản điểm): ", "Là mối quan hệ một – một vì mỗi Khách hàng hội viên chỉ sở hữu duy nhất một Tài khoản điểm WinX và mỗi Tài khoản điểm thuộc về một Khách hàng."),
        ("- Phát sinh (Tài khoản điểm – Giao dịch điểm): ", "Là mối quan hệ nhiều – một vì một Tài khoản điểm phát sinh nhiều Giao dịch điểm (tích điểm, tiêu điểm, hoàn điểm), nhưng mỗi giao dịch chỉ thuộc một Tài khoản điểm."),
        ("- Đặt mua (Khách hàng – Hóa đơn ĐT): ", "Là mối quan hệ nhiều – một vì một Khách hàng có thể đặt nhiều Hóa đơn ĐT (tại quầy hoặc trực tuyến), còn mỗi Hóa đơn ĐT gắn với tối đa một Khách hàng."),
        ("- Xuất đơn ĐT (Nhân viên – Hóa đơn ĐT): ", "Là mối quan hệ nhiều – một vì một Nhân viên thu ngân có thể lập nhiều Hóa đơn ĐT tại quầy, còn mỗi Hóa đơn ĐT do một Nhân viên xử lý (hoặc để trống nếu khách đặt trực tuyến)."),
        ("- Gắn điểm (Hóa đơn ĐT – Giao dịch điểm): ", "Là mối quan hệ nhiều – một vì một Hóa đơn ĐT có thể phát sinh đồng thời Giao dịch điểm tiêu điểm và Giao dịch điểm tích lũy, còn mỗi dòng Giao dịch điểm tham chiếu tới tối đa một Hóa đơn ĐT."),
        ("- Chi tiết (Hóa đơn ĐT – Chi tiết HĐĐT): ", "Là mối quan hệ nhiều – một vì một Hóa đơn ĐT bao gồm nhiều dòng Chi tiết HĐĐT, còn mỗi dòng Chi tiết HĐĐT chỉ thuộc về một Hóa đơn ĐT."),
        ("- Ghi nhận (Sản phẩm – Chi tiết HĐĐT): ", "Là mối quan hệ nhiều – một vì một Sản phẩm xuất hiện trong nhiều Chi tiết HĐĐT qua các đơn hàng, nhưng mỗi dòng Chi tiết HĐĐT chỉ chụp lại thông tin một Sản phẩm."),
        ("- Phân bổ (Chi tiết HĐĐT – Phân bổ lô): ", "Là mối quan hệ nhiều – một vì một dòng Chi tiết HĐĐT có thể phải lấy hàng từ nhiều lô liên tiếp theo FEFO (tạo nhiều bản ghi Phân bổ lô), còn mỗi dòng Phân bổ lô chỉ thuộc một Chi tiết HĐĐT."),
        ("- Xuất từ (Lô hàng – Phân bổ lô): ", "Là mối quan hệ nhiều – một vì một Lô hàng có thể được xuất cho nhiều đơn hàng thông qua Phân bổ lô, còn mỗi bản ghi Phân bổ lô chỉ trừ tồn từ đúng một Lô hàng."),
        ("- Thanh toán (Hóa đơn ĐT – Thanh toán ĐT): ", "Là mối quan hệ nhiều – một vì một Hóa đơn ĐT có thể có một hoặc nhiều giao dịch Thanh toán ĐT (chờ thanh toán, hoàn tất, hoàn tiền), còn mỗi chứng từ Thanh toán ĐT chỉ ứng với một Hóa đơn ĐT."),
    ]
    # Ghi đè p268..p275 bằng 8 dòng đầu và chèn tiếp các dòng còn lại ngay sau p275
    for k in range(8):
        lead, body = all_ext_rels[k]
        p = paras[268 + k]
        p.clear()
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        p.paragraph_format.first_line_indent = Inches(0.35)
        p.paragraph_format.line_spacing = 1.5
        p.paragraph_format.space_after = Pt(4)
        fmt_run(p.add_run(lead), size_pt=12, bold=True)
        fmt_run(p.add_run(body), size_pt=12, bold=False)
    cur_rel_p = paras[275]
    for lead, body in all_ext_rels[8:]:
        cur_rel_p = add_bold_lead_bullet_after(cur_rel_p, lead, body, indent=0.35)

    # =========================================================================
    # C. VẤN ĐỀ 2, 3, 4: CẬP NHẬT 4 ẢNH SƠ ĐỒ MỚI & SỬA LỖI CHÍNH TẢ HÌNH 1.1
    # =========================================================================
    replace_image_in_para(paras[277], ASSETS_DIR / "er_tong_the_27_bang.png", 6.4)
    replace_para_text(
        paras[278],
        "Hình 1.1. Mô hình thực thể – quan hệ (E-R) tổng quát hệ thống WinMart (23 tập thực thể chính và 4 liên kết N–N).",
        bold=True,
        italic=True,
        size_pt=11,
        align=WD_ALIGN_PARAGRAPH.CENTER,
    )
    replace_image_in_para(paras[279], ASSETS_DIR / "er_cum1_nhansu_khachhang.png", 6.3)
    replace_image_in_para(paras[283], ASSETS_DIR / "er_cum3_banhang_thanhtoan.png", 6.35)
    replace_image_in_para(paras[377], ASSETS_DIR / "luoc_do_quan_he_27_bang.png", 6.4)

    # =========================================================================
    # D. VẤN ĐỀ 1: ĐỒNG BỘ BƯỚC 2 (SỐ THỨ TỰ 24..55) & BƯỚC 3 (TRÌNH BÀY GIỐNG MẪU)
    # =========================================================================
    # Bước 2 đang ở p312..p334 (23 dòng: p312..p334 -> cập nhật nối tiếp từ 24..55)
    b2_relations = [
        ("24", "THỰC HIỆN", [("MaCa", True), ("MaNV", False)]),
        ("25", "CÓ", [("MaTK", True), ("MaNV", False)]),
        ("26", "LẬP", [("MaHD", True), ("MaNV", False)]),
        ("27", "TRONG CA", [("MaHD", True), ("MaCa", False)]),
        ("28", "GỒM", [("MaHD", True), ("MaSP", True), ("SoLuong", False), ("DonGia", False)]),
        ("29", "THUỘC", [("MaHD", True), ("MaKH", False)]),
        ("30", "PHỤC VỤ", [("MaKH", True), ("MaNV", False)]),
        ("31", "CUNG CẤP", [("MaSP", True), ("MaNCC", False)]),
        ("32", "TẠO", [("MaPhieu", True), ("MaNCC", False)]),
        ("33", "CHỨA", [("MaSP", True), ("MaLoai", False)]),
        ("34", "NHẬP", [("MaPhieu", True), ("MaSP", True), ("SoLuongNhap", False), ("DonGiaNhap", False)]),
        ("35", "HỦY", [("MaPhieuHuy", True), ("MaSP", True), ("SoLuongHuy", False)]),
        ("36", "ÁP DỤNG", [("MaSP", True), ("MaKM", True), ("GiaKM", False)]),
        ("37", "CẤU HÌNH", [("MaLoai", True)]),
        ("38", "CHIA LÔ", [("MaLo", True), ("MaSP", False)]),
        ("39", "BIẾN ĐỘNG", [("MaBienDong", True), ("MaSP", False), ("MaLo", False)]),
        ("40", "THAO TÁC", [("MaBienDong", True), ("MaNV", False)]),
        ("41", "PHẠM VI", [("MaPhamVi", True), ("MaKMPV", False)]),
        ("42", "NHẮM TỚI LOẠI", [("MaPhamVi", True), ("MaLoai", True)]),
        ("43", "NHẮM TỚI SP", [("MaPhamVi", True), ("MaSP", True)]),
        ("44", "ĐỔI GIÁ", [("MaLSGia", True), ("MaSP", False)]),
        ("45", "ĐIỀU CHỈNH", [("MaLSGia", True), ("MaNV", False)]),
        ("46", "SỞ HỮU", [("MaKH", True)]),
        ("47", "PHÁT SINH", [("MaGD", True), ("MaKH", False)]),
        ("48", "ĐẶT MUA", [("MaHDDT", True), ("MaKH", False)]),
        ("49", "XUẤT ĐƠN ĐT", [("MaHDDT", True), ("MaNV", False)]),
        ("50", "GẮN ĐIỂM", [("MaGD", True), ("MaHDDT", False)]),
        ("51", "CHI TIẾT", [("MaCTHDDT", True), ("MaHDDT", False)]),
        ("52", "GHI NHẬN", [("MaCTHDDT", True), ("MaSP", False)]),
        ("53", "PHÂN BỔ", [("MaPhanBo", True), ("MaCTHDDT", False), ("MaHDDT", False)]),
        ("54", "XUẤT TỪ", [("MaPhanBo", True), ("MaLo", False), ("MaSP", False)]),
        ("55", "THANH TOÁN", [("MaTT", True), ("MaHDDT", False)]),
    ]
    # p312..p334 có 23 đoạn văn; cập nhật 23 mục đầu (24..46) tại chỗ và chèn 9 mục cuối (47..55) ngay sau p334
    for idx in range(23):
        num, tname, cols = b2_relations[idx]
        set_schema_para(paras[312 + idx], num, tname, cols)
    cur_b2 = paras[334]
    for num, tname, cols in b2_relations[23:]:
        cur_b2 = add_schema_after(cur_b2, num, tname, cols)

    # Bước 3: đồng bộ HÓA ĐƠN (gộp với THUỘC, TRONG CA, LẬP) & thay p348 bằng từng bước gộp chuẩn mẫu!
    replace_para_text(
        paras[342],
        "- Gộp lược đồ HÓA ĐƠN, THUỘC, TRONG CA với LẬP có khóa chung là MaHD thành:",
        size_pt=12,
        align=WD_ALIGN_PARAGRAPH.LEFT,
    )
    paras[342].paragraph_format.first_line_indent = Inches(0)

    ext_merges = [
        (
            "- Gộp lược đồ CẤU HÌNH KHO với CẤU HÌNH có khóa chung là MaLoai (tham chiếu 1–1 tới LOAISANPHAM) thành:",
            "CẤU HÌNH KHO",
            [("MaLoai", True), ("TenLoai", False), ("NhomBaoQuan", False), ("NguongTonToiThieu", False), ("SoNgayCanDate", False), ("HanSuDungChuan", False), ("NgayCapNhat", False)],
        ),
        (
            "- Gộp lược đồ LÔ HÀNG với CHIA LÔ có khóa chung là MaLo thành:",
            "LÔ HÀNG",
            [("MaLo", True), ("MaSP", False), ("SoLuongTon", False), ("SoLuongGiuCho", False), ("GiaNhapLo", False), ("GiaBanLo", False), ("NgayNhap", False), ("HSD", False), ("TrangThai", False), ("NgayCapNhat", False)],
        ),
        (
            "- Gộp lược đồ BIẾN ĐỘNG KHO, BIẾN ĐỘNG với THAO TÁC có khóa chung là MaBienDong thành:",
            "BIẾN ĐỘNG KHO",
            [("MaBienDong", True), ("MaSP", False), ("MaLo", False), ("LoaiBienDong", False), ("SoLuongThayDoi", False), ("TonTruoc", False), ("TonSau", False), ("DonVi", False), ("HeSoQuyDoi", False), ("LyDo", False), ("MaChungTu", False), ("MaNV", False), ("NgayTao", False)],
        ),
        (
            "- Gộp lược đồ PHẠM VI KM với PHẠM VI có khóa chung là MaPhamVi (đồng thời thay hai liên kết logic NHẮM TỚI LOẠI và NHẮM TỚI SP bằng cặp thuộc tính đa hình LoaiPhamVi, GiaTriPhamVi để áp dụng chung cho Loại sản phẩm, Thương hiệu hoặc Mã sản phẩm) thành:",
            "PHẠM VI KM",
            [("MaPhamVi", True), ("MaKMPV", False), ("LoaiPhamVi", False), ("GiaTriPhamVi", False), ("MucGiamRieng", False)],
        ),
        (
            "- Gộp lược đồ LỊCH SỬ GIÁ, ĐỔI GIÁ với ĐIỀU CHỈNH có khóa chung là MaLSGia thành:",
            "LỊCH SỬ GIÁ",
            [("MaLSGia", True), ("MaSP", False), ("GiaCu", False), ("GiaMoi", False), ("LyDoDoiGia", False), ("LoaiPhamVi", False), ("GiaTriPhamVi", False), ("MaNV", False), ("NgaySua", False)],
        ),
        (
            "- Gộp lược đồ TÀI KHOẢN ĐIỂM với SỞ HỮU có khóa chung là MaKH (tham chiếu 1–1 tới KHACHHANG) thành:",
            "TÀI KHOẢN ĐIỂM",
            [("MaKH", True), ("TenKH", False), ("SDT", False), ("SoDuDiem", False), ("DiemTichLuy", False), ("HangTV", False), ("PhienBan", False), ("NgayCapNhat", False)],
        ),
        (
            "- Gộp lược đồ GIAO DỊCH ĐIỂM, PHÁT SINH với GẮN ĐIỂM có khóa chung là MaGD thành:",
            "GIAO DỊCH ĐIỂM",
            [("MaGD", True), ("MaKH", False), ("MaHDDT", False), ("LoaiGD", False), ("DiemThayDoi", False), ("GiaTriQuyDoi", False), ("SoDuSau", False), ("MaChongTrung", False), ("GhiChu", False), ("NgayTao", False)],
        ),
        (
            "- Gộp lược đồ HÓA ĐƠN ĐT, ĐẶT MUA với XUẤT ĐƠN ĐT có khóa chung là MaHDDT thành:",
            "HÓA ĐƠN ĐT",
            [("MaHDDT", True), ("KenhBan", False), ("TrangThai", False), ("MaKH", False), ("MaNV", False), ("DiaChiGiao", False), ("DonViVanChuyen", False), ("KhungGioGiao", False), ("TamTinh", False), ("TienGiamKM", False), ("DiemSuDung", False), ("TienGiamDiem", False), ("DiemCong", False), ("TongThanhToan", False), ("MaChongTrung", False), ("NgayTao", False)],
        ),
        (
            "- Gộp lược đồ CHI TIẾT HĐĐT, CHI TIẾT với GHI NHẬN có khóa chung là MaCTHDDT thành:",
            "CHI TIẾT HĐĐT",
            [("MaCTHDDT", True), ("MaHDDT", False), ("MaSP", False), ("TenSPLucMua", False), ("DonViLucMua", False), ("SoLuong", False), ("GiaGoc", False), ("GiaBanThuc", False), ("ThanhTien", False)],
        ),
        (
            "- Gộp lược đồ PHÂN BỔ LÔ, PHÂN BỔ với XUẤT TỪ có khóa chung là MaPhanBo thành:",
            "PHÂN BỔ LÔ",
            [("MaPhanBo", True), ("MaHDDT", False), ("MaCTHDDT", False), ("MaLo", False), ("MaSP", False), ("SoLuongXuat", False)],
        ),
        (
            "- Gộp lược đồ THANH TOÁN ĐT với THANH TOÁN có khóa chung là MaTT thành:",
            "THANH TOÁN ĐT",
            [("MaTT", True), ("MaHDDT", False), ("HinhThucTT", False), ("TrangThaiTT", False), ("SoTienTT", False), ("NganHang", False), ("NoiDungCK", False), ("DuLieuQR", False), ("NgayThanhToan", False)],
        ),
    ]

    # Thay p348 bằng tiêu đề gộp thứ nhất, rồi nối lần lượt từng cặp (câu dẫn + lược đồ)
    replace_para_text(paras[348], ext_merges[0][0], size_pt=12, align=WD_ALIGN_PARAGRAPH.LEFT)
    paras[348].paragraph_format.first_line_indent = Inches(0)
    cur_b3 = add_schema_after(paras[348], None, ext_merges[0][1], ext_merges[0][2])
    for desc_txt, tbl_name, cols in ext_merges[1:]:
        cur_b3 = add_para_after(cur_b3, desc_txt, size_pt=12, align=WD_ALIGN_PARAGRAPH.LEFT, space_after=2)
        cur_b3 = add_schema_after(cur_b3, None, tbl_name, cols)

    # Ghi chú rõ quy ước đường nối trên Hình 1.5
    replace_para_text(
        paras[378],
        "Hình 1.5. Sơ đồ lược đồ quan hệ hoàn chỉnh (27 bảng thực tế chuẩn 3NF/BCNF; nét liền biểu diễn khóa ngoại PK–FK, nét đứt biểu diễn liên kết phạm vi động của PHAMVIKM).",
        bold=True,
        italic=True,
        size_pt=11,
        align=WD_ALIGN_PARAGRAPH.CENTER,
    )

    # =========================================================================
    # E. CHỈNH MỤC 5.2 (KHUNG DATABASE DIAGRAM SSMS & NHÃN BẢNG 20, 25, 26, 27)
    # =========================================================================
    p_diag = add_para_after(
        paras[777],
        "•  Sơ đồ quan hệ (Database Diagram):",
        bold=True,
        size_pt=12,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        space_before=6,
        space_after=4,
    )
    add_para_after(
        p_diag,
        "[CHỤP ẢNH MÀN HÌNH SSMS: Sơ đồ cơ sở dữ liệu (Database Diagram) 27 bảng trong SQL Server Management Studio]",
        bold=True,
        italic=True,
        size_pt=11,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        space_after=8,
    )

    replace_para_text(paras[815], "20. Bảng PHAMVIKM (Phạm vi khuyến mãi)", bold=True, size_pt=12, align=WD_ALIGN_PARAGRAPH.LEFT)
    replace_para_text(paras[825], "25. Bảng CHITIETHDDT (Chi tiết hóa đơn điện tử)", bold=True, size_pt=12, align=WD_ALIGN_PARAGRAPH.LEFT)
    replace_para_text(paras[827], "26. Bảng PHANBOLO (Phân bổ lô)", bold=True, size_pt=12, align=WD_ALIGN_PARAGRAPH.LEFT)
    replace_para_text(paras[829], "27. Bảng THANHTOANDT (Thanh toán điện tử)", bold=True, size_pt=12, align=WD_ALIGN_PARAGRAPH.LEFT)

    # =========================================================================
    # F. NGĂN CẮT DÒNG BẢNG GIỮA TRANG (cantSplit) & LẶP TIÊU ĐỀ BẢNG (tblHeader)
    # =========================================================================
    for t_idx, tbl in enumerate(doc.tables):
        if not tbl.rows:
            continue
        if t_idx == 1 and len(tbl.rows) >= 2:
            set_row_tbl_header(tbl.rows[0])
            set_row_tbl_header(tbl.rows[1])
        else:
            set_row_tbl_header(tbl.rows[0])
        for row in tbl.rows:
            set_row_cant_split(row)

    doc.save(str(DOCX_PATH))
    print(f"Patched successfully: {DOCX_PATH}")


if __name__ == "__main__":
    main()
