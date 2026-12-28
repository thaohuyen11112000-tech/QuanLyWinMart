from __future__ import annotations

import copy
import pathlib
import shutil
from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

ROOT = pathlib.Path(r"C:\Users\USER\OneDrive\Desktop\Tiểu luận\QuanLyWinMart")
ORIG_DOCX = pathlib.Path(
    r"C:\Users\USER\.gemini\antigravity\brain\aaeda903-e94a-49ed-9a56-8f6ece5a5278\.user_uploaded\media_1798480103550_37b296ed.docx"
)
CLEAN_DIR = ROOT / "docs_tieuluan_clean"
ASSETS_DIR = CLEAN_DIR / "assets"
SQL_PATH = CLEAN_DIR / "WinMart_27Tables_ChuanHoa.sql"
OUT_DOCX = CLEAN_DIR / "TieuLuan_WinMart_27Bang_ChuanHoa.docx"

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


def set_para_style_clean(p, size_pt=12, bold=False, italic=False, align=None, line_spacing=1.5, first_indent=0):
    pf = p.paragraph_format
    if align is not None:
        p.alignment = align
    if line_spacing is not None:
        pf.line_spacing = line_spacing
    if first_indent is not None:
        pf.first_line_indent = Inches(first_indent)
    for r in p.runs:
        fmt_run(r, size_pt=size_pt, bold=bold, italic=italic)


def replace_para_text(p, new_text, bold=False, italic=False, size_pt=12):
    p.clear()
    r = p.add_run(new_text)
    fmt_run(r, size_pt=size_pt, bold=bold, italic=italic)


def add_para_after(ref_p, text="", bold=False, italic=False, size_pt=12, align=WD_ALIGN_PARAGRAPH.JUSTIFY, indent=0.0, space_after=4, space_before=0):
    new_p_el = OxmlElement("w:p")
    ref_p._element.addnext(new_p_el)
    from docx.text.paragraph import Paragraph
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


def add_mixed_para_after(ref_p, segments, align=WD_ALIGN_PARAGRAPH.LEFT, indent=0.0, space_after=3):
    """
    segments: list of (text, bold, italic, underline)
    """
    new_p_el = OxmlElement("w:p")
    ref_p._element.addnext(new_p_el)
    from docx.text.paragraph import Paragraph
    new_p = Paragraph(new_p_el, ref_p._parent)
    new_p.alignment = align
    pf = new_p.paragraph_format
    pf.line_spacing = 1.5
    pf.space_after = Pt(space_after)
    if indent:
        pf.first_line_indent = Inches(indent)
    for text, b, it, u in segments:
        r = new_p.add_run(text)
        fmt_run(r, size_pt=12, bold=b, italic=it, underline=u)
    return new_p


def add_schema_line_after(ref_p, prefix_num, table_name, cols_with_pk_flag, space_after=3):
    segs = [(f"{prefix_num}. {table_name} (", False, False, False)]
    for i, (col, is_pk) in enumerate(cols_with_pk_flag):
        if i > 0:
            segs.append((", ", False, False, False))
        segs.append((col, is_pk, False, is_pk))
    segs.append((")", False, False, False))
    return add_mixed_para_after(ref_p, segs, align=WD_ALIGN_PARAGRAPH.LEFT, indent=0.0, space_after=space_after)


def add_image_after(ref_p, img_path: pathlib.Path, caption: str, width_in=6.2):
    p_img = add_para_after(ref_p, "", align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2, space_before=6)
    run = p_img.add_run()
    run.add_picture(str(img_path), width=Inches(width_in))
    p_cap = add_para_after(p_img, caption, bold=True, italic=True, size_pt=11, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=8)
    return p_cap


def set_cell_text(cell, text, bold=False, align=WD_ALIGN_PARAGRAPH.LEFT, size_pt=11):
    cell.text = ""
    p = cell.paragraphs[0]
    p.alignment = align
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_before = Pt(2)
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run(text)
    fmt_run(r, size_pt=size_pt, bold=bold)


def clone_table_after(ref_p, template_tbl, headers, rows_data, col_widths_in=None, font_size=11):
    tbl_el = copy.deepcopy(template_tbl._tbl)
    ref_p._element.addnext(tbl_el)
    from docx.table import Table
    tbl = Table(tbl_el, ref_p._parent)
    while len(tbl.rows) > 1:
        tbl._tbl.remove(tbl.rows[-1]._tr)
    # Remove any vMerge inside row 0 just in case
    for idx, h in enumerate(headers):
        if idx < len(tbl.rows[0].cells):
            set_cell_text(tbl.rows[0].cells[idx], h, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, size_pt=font_size)
    template_row = copy.deepcopy(tbl.rows[0]._tr)
    for row_vals in rows_data:
        new_tr = copy.deepcopy(template_row)
        # Clear any header flag on cloned data rows
        trPr = new_tr.find(qn("w:trPr"))
        if trPr is not None:
            th = trPr.find(qn("w:tblHeader"))
            if th is not None:
                trPr.remove(th)
        tbl._tbl.append(new_tr)
        r = tbl.rows[-1]
        for idx, val in enumerate(row_vals):
            if idx < len(r.cells):
                al = WD_ALIGN_PARAGRAPH.CENTER if idx == 0 else WD_ALIGN_PARAGRAPH.LEFT
                set_cell_text(r.cells[idx], str(val), bold=False, align=al, size_pt=font_size)
    # Delete leftover empty template row if > 1 and ensure full width
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    if col_widths_in:
        for row in tbl.rows:
            for c_idx, w in enumerate(col_widths_in):
                if c_idx < len(row.cells):
                    row.cells[c_idx].width = Inches(w)
    # Return empty spacer paragraph right after table so cursor chaining works cleanly
    p_after = OxmlElement("w:p")
    tbl._tbl.addnext(p_after)
    from docx.text.paragraph import Paragraph
    p_obj = Paragraph(p_after, ref_p._parent)
    p_obj.paragraph_format.space_after = Pt(3)
    return p_obj


def clear_tc_xml_text(tc):
    for p_el in tc.findall(qn("w:p")):
        for child in list(p_el):
            if child.tag != qn("w:pPr"):
                p_el.remove(child)


def set_raw_tc_text(tr, col_idx, text, bold=False, align=WD_ALIGN_PARAGRAPH.LEFT, size_pt=12):
    tc = tr.findall(qn("w:tc"))[col_idx]
    p_els = tc.findall(qn("w:p"))
    if not p_els:
        p_el = OxmlElement("w:p")
        tc.append(p_el)
    else:
        p_el = p_els[0]
        for extra in p_els[1:]:
            tc.remove(extra)
    clear_tc_xml_text(tc)
    if text:
        from docx.text.paragraph import Paragraph
        p = Paragraph(p_el, None)
        p.alignment = align
        p.paragraph_format.line_spacing = 1.15
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(2)
        r = p.add_run(text)
        fmt_run(r, size_pt=size_pt, bold=bold)


def append_vmerge_entity_rows(t1, stt_num, entity_vn, desc_vn, attrs_list):
    """
    Clone row[2] XML of original T1 and edit raw <w:tc> elements directly
    so python-docx vMerge cell merging never overwrites the restart row!
    """
    base_tr = copy.deepcopy(t1.rows[2]._tr)
    for idx, (attr_name, attr_desc) in enumerate(attrs_list):
        tr = copy.deepcopy(base_tr)
        tcs = tr.findall(qn("w:tc"))
        for c_i in [0, 1, 2]:
            tcPr = tcs[c_i].find(qn("w:tcPr"))
            if tcPr is None:
                tcPr = OxmlElement("w:tcPr")
                tcs[c_i].insert(0, tcPr)
            vm = tcPr.find(qn("w:vMerge"))
            if vm is None:
                vm = OxmlElement("w:vMerge")
                tcPr.append(vm)
            if idx == 0:
                vm.set(qn("w:val"), "restart")
                txt = str(stt_num) if c_i == 0 else (entity_vn if c_i == 1 else desc_vn)
                al = WD_ALIGN_PARAGRAPH.CENTER if c_i == 0 else WD_ALIGN_PARAGRAPH.LEFT
                set_raw_tc_text(tr, c_i, txt, bold=(c_i in (0, 1)), align=al, size_pt=12)
            else:
                if qn("w:val") in vm.attrib:
                    del vm.attrib[qn("w:val")]
                clear_tc_xml_text(tcs[c_i])
        for c_i in [3, 4]:
            tcPr = tcs[c_i].find(qn("w:tcPr"))
            if tcPr is not None:
                vm = tcPr.find(qn("w:vMerge"))
                if vm is not None:
                    tcPr.remove(vm)
        set_raw_tc_text(tr, 3, attr_name, bold=False, align=WD_ALIGN_PARAGRAPH.LEFT, size_pt=12)
        set_raw_tc_text(tr, 4, attr_desc, bold=False, align=WD_ALIGN_PARAGRAPH.LEFT, size_pt=12)
        t1._tbl.append(tr)


def clear_para_images(p):
    for blip in list(p._element.xpath(".//w:drawing")):
        parent = blip.getparent()
        if parent is not None:
            parent.remove(blip)


def main():
    doc = Document(str(ORIG_DOCX))
    paras = doc.paragraphs

    # =========================================================================
    # 1. CẬP NHẬT CHƯƠNG 2 & CHƯƠNG 3: SỐ LƯỢNG 27 BẢNG & PYTHON/FASTAPI/REACT
    # =========================================================================
    replace_para_text(
        paras[54],
        "Về góc độ học thuật trong môn học, đề tài là cơ hội để nhóm em áp dụng trọn vẹn quy trình từ khảo sát nghiệp vụ, vẽ mô hình thực thể – liên kết (E-R gồm 23 tập thực thể chính và 4 mối liên kết N–N), chuẩn hóa lược đồ quan hệ (27 bảng thực tế) và cài đặt trực tiếp trên hệ quản trị cơ sở dữ liệu Microsoft SQL Server.",
        size_pt=12,
    )
    set_para_style_clean(paras[54], size_pt=12, first_indent=0.35)

    add_para_after(
        paras[65],
        "\t- Khách hàng mua sắm trực tuyến: Hỗ trợ tra cứu danh mục sản phẩm còn hạn sử dụng (lọc bỏ hàng hết hạn), xem giá khuyến mãi, đặt hàng trực tuyến với địa chỉ/khung giờ giao, quy đổi điểm WinX và thanh toán qua mã VNPAY QR / hóa đơn điện tử.",
        size_pt=12,
        align=WD_ALIGN_PARAGRAPH.JUSTIFY,
        space_after=4,
    )

    replace_para_text(
        paras[78],
        "- Tập thực thể: Hệ thống gồm 23 tập thực thể chính (Nhân viên – kèm thực thể kế thừa Cửa hàng trưởng, Tài khoản, Ca làm việc, Nhà cung cấp, Loại sản phẩm, Cấu hình kho, Sản phẩm, Lô hàng, Biến động kho, Phiếu nhập hàng, Phiếu hủy hàng, Khách hàng, Tài khoản điểm, Giao dịch điểm, CT khuyến mãi, Khuyến mãi phạm vi, Phạm vi khuyến mãi, Lịch sử giá, Hóa đơn, Hóa đơn điện tử, Chi tiết HĐĐT, Phân bổ lô, Thanh toán điện tử) cùng 4 thực thể kết hợp nhiều – nhiều (Gồm, Nhập, Hủy, Áp dụng), hình thành 27 bảng quan hệ trong SQL Server.",
        size_pt=12,
    )
    set_para_style_clean(paras[78], size_pt=12)

    replace_para_text(
        paras[89],
        "•  Thiết kế mức logic và Chuẩn hóa: Từ mô hình E-R mức quan niệm, hệ thống được chuyển đổi sang mô hình quan hệ vật lý gồm 27 lược đồ quan hệ (15 bảng lõi và 12 bảng mở rộng nghiệp vụ thực tế). Toàn bộ 27 bảng được kiểm chứng qua các bước chuẩn hóa 1NF, 2NF, 3NF nhằm loại bỏ dư thừa dữ liệu và dị thường cập nhật.",
        size_pt=12,
    )
    replace_para_text(
        paras[91],
        "+ Chuyển đổi các tập thực thể: Mỗi tập thực thể mạnh được ánh xạ thành một bảng quan hệ với khóa chính giữ nguyên (từ 23 tập thực thể tạo thành 23 lược đồ tương ứng).",
        size_pt=12,
    )
    replace_para_text(
        paras[96],
        "+ Đạt chuẩn 1NF: Toàn bộ các thuộc tính trong 27 bảng đều lưu trữ giá trị nguyên tố (đơn trị), không chứa thuộc tính lặp hay thuộc tính đa trị.",
        size_pt=12,
    )
    replace_para_text(
        paras[97],
        "+ Đạt chuẩn 2NF: Mọi thuộc tính không khóa đều phụ thuộc hàm đầy đủ vào toàn bộ khóa chính (với các bảng khóa ghép như GOM, NHAP, HUY, APDUNG, thuộc tính định lượng đều phụ thuộc trọn bộ hai khóa ngoại).",
        size_pt=12,
    )
    replace_para_text(
        paras[103],
        "Sử dụng T-SQL (Transact-SQL) để định nghĩa cấu trúc 27 bảng, thiết lập ràng buộc toàn vẹn, viết các truy vấn thống kê doanh thu/hàng cận date và xây dựng các thành phần xử lý nâng cao (Views, Triggers, Stored Procedures, Indexes).",
        size_pt=12,
    )
    replace_para_text(
        paras[108],
        "Các ràng buộc toàn vẹn gồm: PRIMARY KEY cho toàn bộ 27 bảng; UNIQUE chống trùng SoCCCD, TenTK, MaChongTrung; DEFAULT CAST(GETDATE() AS DATE) / GETDATE() tự động ghi nhận ngày/giờ hệ thống; CHECK kiểm soát GiaBan >= GiaNhap, SoLuong >= 0, NgayKT >= NgayBD.",
        size_pt=12,
    )

    # =========================================================================
    # 2. BẢNG T1 (23 TẬP THỰC THỂ CHÍNH — TIẾNG VIỆT ĐỒNG BỘ, 0 ĐỀ XUẤT)
    # =========================================================================
    t1 = doc.tables[1]
    # Đồng bộ T1 phần lõi (ApDungWinX, MaVach, TrangThai, NgayLamViec) trước khi nối 12 thực thể mở rộng
    set_cell_text(t1.rows[28].cells[3], "ApDungWinX", bold=False, align=WD_ALIGN_PARAGRAPH.LEFT, size_pt=12)

    def insert_vmerge_cont_row_after(tbl, after_row_idx, attr_name, attr_desc):
        cont_tr = copy.deepcopy(tbl.rows[after_row_idx]._tr)
        tcs = cont_tr.findall(qn("w:tc"))
        for c_i in [0, 1, 2]:
            tcPr = tcs[c_i].find(qn("w:tcPr"))
            if tcPr is None:
                tcPr = OxmlElement("w:tcPr")
                tcs[c_i].insert(0, tcPr)
            vm = tcPr.find(qn("w:vMerge"))
            if vm is None:
                vm = OxmlElement("w:vMerge")
                tcPr.append(vm)
            if qn("w:val") in vm.attrib:
                del vm.attrib[qn("w:val")]
            clear_tc_xml_text(tcs[c_i])
        set_raw_tc_text(cont_tr, 3, attr_name, bold=False, align=WD_ALIGN_PARAGRAPH.LEFT, size_pt=12)
        set_raw_tc_text(cont_tr, 4, attr_desc, bold=False, align=WD_ALIGN_PARAGRAPH.LEFT, size_pt=12)
        tbl.rows[after_row_idx]._tr.addnext(cont_tr)

    insert_vmerge_cont_row_after(t1, 42, "NgayLamViec", "Ngày làm việc chính thức của ca thu ngân.")
    insert_vmerge_cont_row_after(t1, 24, "TrangThai", "Trạng thái kinh doanh của sản phẩm (Đang bán / Ngừng bán).")
    insert_vmerge_cont_row_after(t1, 24, "MaVach", "Mã vạch chuẩn quốc tế EAN-13 của sản phẩm.")

    # Thêm 12 tập thực thể mở rộng thực tế (12..23) ngay trong T1 cùng style vMerge
    extended_entities_t1 = [
        (
            12,
            "Cấu hình kho",
            "Lưu ngưỡng tồn kho tối thiểu và số ngày cảnh báo cận hạn riêng cho từng loại hàng.",
            [
                ("MaLoai", "Mã loại sản phẩm được cấu hình (khóa chính)."),
                ("TenLoai", "Tên loại hàng hiển thị trong cấu hình kho."),
                ("NhomBaoQuan", "Nhóm điều kiện bảo quản (Hàng mát, Đông lạnh, Nhiệt độ thường)."),
                ("NguongTonToiThieu", "Ngưỡng cảnh báo tồn thấp riêng theo từng loại hàng."),
                ("SoNgayCanDate", "Số ngày cảnh báo cận hạn sử dụng."),
                ("HanSuDungChuan", "Hạn sử dụng chuẩn mặc định của loại hàng (ngày)."),
                ("NgayCapNhat", "Thời điểm cập nhật cấu hình gần nhất."),
            ],
        ),
        (
            13,
            "Lô hàng",
            "Theo dõi tồn kho chi tiết từng lô nhập và hạn sử dụng để xuất hàng theo FEFO.",
            [
                ("MaLo", "Mã định danh lô hàng."),
                ("SoLuongTon", "Số lượng hàng còn tồn thực tế trong lô."),
                ("SoLuongGiuCho", "Số lượng đang được giữ chỗ cho đơn trực tuyến chờ xử lý."),
                ("GiaNhapLo", "Đơn giá nhập của riêng lô hàng."),
                ("GiaBanLo", "Đơn giá bán áp dụng cho lô hàng."),
                ("NgayNhap", "Ngày nhập lô hàng vào kho."),
                ("HSD", "Hạn sử dụng riêng của lô hàng."),
                ("TrangThai", "Trạng thái lô hàng (Đang bán, Cận hạn, Hết hạn)."),
                ("NgayCapNhat", "Thời điểm cập nhật tồn lô gần nhất."),
            ],
        ),
        (
            14,
            "Biến động kho",
            "Ghi nhận nhật ký toàn bộ lịch sử nhập, xuất bán, hủy hàng và điều chỉnh tồn kho.",
            [
                ("MaBienDong", "Mã định danh dòng nhật ký biến động kho."),
                ("LoaiBienDong", "Phân loại biến động (Nhập kho, Xuất bán, Xuất hủy, Điều chỉnh)."),
                ("SoLuongThayDoi", "Số lượng tăng hoặc giảm phát sinh trong lần biến động."),
                ("TonTruoc", "Số lượng tồn kho trước khi phát sinh giao dịch."),
                ("TonSau", "Số lượng tồn kho sau khi hoàn tất giao dịch."),
                ("DonVi", "Đơn vị tính áp dụng cho lần biến động."),
                ("HeSoQuyDoi", "Hệ số quy đổi về đơn vị cơ bản."),
                ("LyDo", "Lý do thực hiện nhập, xuất hoặc điều chỉnh."),
                ("MaChungTu", "Mã hóa đơn, phiếu nhập hoặc phiếu hủy đối chiếu."),
                ("NgayTao", "Thời điểm ghi nhận biến động kho."),
            ],
        ),
        (
            15,
            "Khuyến mãi PV",
            "Quản lý chiến dịch khuyến mãi áp dụng hàng loạt theo loại hàng, thương hiệu hoặc mã hàng.",
            [
                ("MaKMPV", "Mã định danh chiến dịch khuyến mãi theo phạm vi."),
                ("TenChienDich", "Tên chiến dịch ưu đãi."),
                ("LoaiGiam", "Hình thức giảm (Phần trăm, Tiền mặt, Đồng giá)."),
                ("GiaTriGiam", "Mức giảm hoặc giá đồng nhất của chiến dịch."),
                ("ChiHoiVien", "Phân biệt ưu đãi chung hay chỉ dành cho hội viên WinX."),
                ("DoUuTien", "Thứ tự ưu tiên khi nhiều chương trình trùng nhau."),
                ("NgayBD", "Thời điểm bắt đầu áp dụng chiến dịch."),
                ("NgayKT", "Thời điểm kết thúc chiến dịch."),
                ("TrangThai", "Trạng thái hiệu lực của chiến dịch."),
            ],
        ),
        (
            16,
            "Phạm vi KM",
            "Xác định nhóm đối tượng áp dụng cụ thể thuộc mỗi chiến dịch khuyến mãi phạm vi.",
            [
                ("MaPhamVi", "Mã định danh dòng phạm vi áp dụng."),
                ("LoaiPhamVi", "Cấp độ áp dụng (Loại sản phẩm, Thương hiệu, Mã sản phẩm)."),
                ("GiaTriPhamVi", "Mã loại, tên thương hiệu hoặc mã sản phẩm được chọn."),
                ("MucGiamRieng", "Mức giảm riêng ghi đè nếu có ngoại lệ theo nhóm."),
            ],
        ),
        (
            17,
            "Lịch sử giá",
            "Lưu vết lịch sử tăng hoặc giảm giá bán hàng loạt lẫn đơn lẻ để kiểm soát lợi nhuận.",
            [
                ("MaLSGia", "Mã định danh bản ghi đổi giá."),
                ("GiaCu", "Giá bán niêm yết trước khi điều chỉnh."),
                ("GiaMoi", "Giá bán niêm yết mới sau khi điều chỉnh."),
                ("LyDoDoiGia", "Lý do cập nhật bảng giá."),
                ("LoaiPhamVi", "Phạm vi thao tác (Mã sản phẩm, Loại sản phẩm, Thương hiệu)."),
                ("GiaTriPhamVi", "Giá trị nhóm được tác động hàng loạt."),
                ("NgaySua", "Thời điểm lưu thay đổi giá."),
            ],
        ),
        (
            18,
            "Tài khoản điểm",
            "Theo dõi số dư điểm, tổng điểm tích lũy và hạng thành viên của khách hàng WinX.",
            [
                ("MaKH", "Mã khách hàng sở hữu tài khoản điểm (khóa chính)."),
                ("TenKH", "Họ tên chủ tài khoản hội viên."),
                ("SDT", "Số điện thoại tra cứu hội viên tại quầy và trực tuyến."),
                ("SoDuDiem", "Số điểm khả dụng hiện tại có thể quy đổi trừ tiền."),
                ("DiemTichLuy", "Tổng điểm tích lũy xét nâng hạng thành viên."),
                ("HangTV", "Hạng thẻ thành viên (Thành viên, Bạc, Vàng, Kim cương)."),
                ("PhienBan", "Số phiên bản chống tranh chấp cập nhật đồng thời."),
                ("NgayCapNhat", "Thời điểm thay đổi số dư điểm gần nhất."),
            ],
        ),
        (
            19,
            "Giao dịch điểm",
            "Sổ cái ghi nhận chi tiết từng lần tích điểm, tiêu điểm hoặc hoàn điểm gắn khóa chống trùng.",
            [
                ("MaGD", "Mã định danh giao dịch điểm."),
                ("LoaiGD", "Loại giao dịch (Tích điểm, Tiêu điểm, Hoàn điểm)."),
                ("DiemThayDoi", "Số điểm cộng thêm hoặc trừ đi."),
                ("GiaTriQuyDoi", "Giá trị tiền Việt Nam Đồng tương ứng."),
                ("SoDuSau", "Số dư điểm ngay sau khi hoàn tất giao dịch."),
                ("MaChongTrung", "Khóa chống ghi trùng giao dịch khi mạng chập chờn."),
                ("GhiChu", "Mô tả chi tiết nguồn phát sinh điểm."),
                ("NgayTao", "Thời điểm ghi nhận giao dịch điểm."),
            ],
        ),
        (
            20,
            "Hóa đơn ĐT",
            "Lưu hóa đơn điện tử hợp nhất cho cả kênh bán tại quầy (POS) và đặt hàng trực tuyến.",
            [
                ("MaHDDT", "Mã định danh hóa đơn điện tử."),
                ("KenhBan", "Kênh bán hàng (Tại quầy hoặc Trực tuyến)."),
                ("TrangThai", "Trạng thái xử lý hóa đơn."),
                ("DiaChiGiao", "Địa chỉ nhận hàng đối với đơn trực tuyến."),
                ("DonViVanChuyen", "Đơn vị giao nhận thực hiện đơn hàng."),
                ("KhungGioGiao", "Khung thời gian giao hàng khách đã chọn."),
                ("TamTinh", "Tổng tiền hàng trước chiết khấu và trừ điểm."),
                ("TienGiamKM", "Tổng số tiền giảm từ chương trình khuyến mãi."),
                ("DiemSuDung", "Số điểm hội viên được quy đổi thanh toán."),
                ("TienGiamDiem", "Số tiền trừ trực tiếp từ điểm tích lũy."),
                ("DiemCong", "Số điểm tích lũy mới cộng cho hội viên."),
                ("TongThanhToan", "Tổng số tiền khách phải thanh toán sau cùng."),
                ("MaChongTrung", "Khóa chống lập đơn trùng lặp."),
                ("NgayTao", "Thời gian khởi tạo hóa đơn điện tử."),
            ],
        ),
        (
            21,
            "Chi tiết HĐĐT",
            "Lưu bản chụp tên hàng, đơn vị và đơn giá tại thời điểm mua cho từng dòng hóa đơn điện tử.",
            [
                ("MaCTHDDT", "Mã định danh dòng chi tiết hóa đơn điện tử."),
                ("TenSPLucMua", "Tên sản phẩm được giữ nguyên tại thời điểm thanh toán."),
                ("DonViLucMua", "Đơn vị tính tại thời điểm thanh toán."),
                ("SoLuong", "Số lượng sản phẩm khách mua."),
                ("GiaGoc", "Giá niêm yết gốc trước khuyến mãi."),
                ("GiaBanThuc", "Đơn giá bán thực tế đã áp dụng ưu đãi."),
                ("ThanhTien", "Thành tiền của dòng sản phẩm."),
            ],
        ),
        (
            22,
            "Phân bổ lô",
            "Truy vết chính xác mỗi dòng sản phẩm trong hóa đơn điện tử được trừ từ những lô hàng nào theo FEFO.",
            [
                ("MaPhanBo", "Mã định danh bản ghi phân bổ lô hàng."),
                ("SoLuongXuat", "Số lượng xuất từ lô hàng tương ứng cho dòng hóa đơn."),
            ],
        ),
        (
            23,
            "Thanh toán ĐT",
            "Lưu giao dịch thanh toán chi tiết (tiền mặt, VNPAY QR, thẻ, ví điện tử) gắn với hóa đơn điện tử.",
            [
                ("MaTT", "Mã định danh giao dịch thanh toán."),
                ("HinhThucTT", "Phương thức thanh toán (Tiền mặt, VNPAY QR, Thẻ ngân hàng, Ví điện tử)."),
                ("TrangThaiTT", "Trạng thái thanh toán (Chờ thanh toán, Đã thanh toán, Hoàn tiền)."),
                ("SoTienTT", "Số tiền thực tế của giao dịch thanh toán."),
                ("NganHang", "Tên ngân hàng hoặc ví thanh toán đối tác."),
                ("NoiDungCK", "Nội dung chuyển khoản đối soát."),
                ("DuLieuQR", "Chuỗi dữ liệu tạo mã QR thanh toán VNPAY."),
                ("NgayThanhToan", "Thời điểm xác nhận thanh toán thành công."),
            ],
        ),
    ]
    for stt_n, ent_vn, desc_vn, attrs in extended_entities_t1:
        append_vmerge_entity_rows(t1, stt_n, ent_vn, desc_vn, attrs)

    # Ghi chú làm rõ phía dưới T1 (tại p254 trở xuống)
    add_para_after(
        paras[253],
        "Ghi chú: 23 tập thực thể trên kết hợp với 4 mối liên kết nhiều – nhiều có thuộc tính riêng (GỒM, NHẬP, HỦY, ÁP DỤNG) tạo thành đầy đủ 27 bảng quan hệ thực tế trong cơ sở dữ liệu WinMart (15 bảng lõi nghiệp vụ và 12 bảng mở rộng đã triển khai trên hệ thống).",
        italic=True,
        size_pt=11,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        space_after=6,
    )

    # Bổ sung danh sách mối liên kết cho 12 bảng mở rộng ngay sau p266
    ext_rels = [
        "- Cấu hình (Loại sản phẩm – Cấu hình kho): Là mối quan hệ một – một (1–1) vì mỗi Loại sản phẩm được gán một bộ ngưỡng cảnh báo tồn tối thiểu và ngày cận hạn riêng trên Cấu hình kho.",
        "- Chia lô (Sản phẩm – Lô hàng): Là mối quan hệ nhiều – một vì một Sản phẩm có nhiều Lô hàng nhập với hạn sử dụng khác nhau để phục vụ xuất kho theo FEFO.",
        "- Biến động (Sản phẩm – Biến động kho): Là mối quan hệ nhiều – một vì mỗi Sản phẩm phát sinh nhiều dòng Biến động kho qua từng nghiệp vụ nhập, bán và hủy.",
        "- Phạm vi (Khuyến mãi PV – Phạm vi KM): Là mối quan hệ nhiều – một vì một chiến dịch Khuyến mãi phạm vi chứa nhiều bản ghi Phạm vi KM theo loại hàng, thương hiệu hoặc mã hàng.",
        "- Đổi giá (Sản phẩm – Lịch sử giá) & Điều chỉnh (Nhân viên – Lịch sử giá): Một Sản phẩm có nhiều bản ghi Lịch sử giá và một Nhân viên thực hiện nhiều lần điều chỉnh giá (quan hệ nhiều – một).",
        "- Sở hữu (Khách hàng – Tài khoản điểm): Là mối quan hệ một – một vì mỗi Khách hàng hội viên sở hữu một Tài khoản điểm duy nhất.",
        "- Phát sinh (Tài khoản điểm – Giao dịch điểm): Là mối quan hệ nhiều – một vì một Tài khoản điểm ghi nhận nhiều Giao dịch điểm tích lũy, tiêu điểm và hoàn điểm.",
        "- Đặt mua (Khách hàng – Hóa đơn ĐT), Chi tiết (Hóa đơn ĐT – Chi tiết HĐĐT), Ghi nhận (Sản phẩm – Chi tiết HĐĐT), Phân bổ (Chi tiết HĐĐT – Phân bổ lô), Xuất từ (Lô hàng – Phân bổ lô) và Thanh toán (Hóa đơn ĐT – Thanh toán ĐT): Là chuỗi liên kết một – nhiều cho phép truy vết trọn vẹn từ đơn hàng trực tuyến/tại quầy đến từng lô hàng xuất bán và chứng từ thanh toán VNPAY QR.",
    ]
    cur_rel_p = paras[266]
    for rtxt in ext_rels:
        cur_rel_p = add_para_after(cur_rel_p, rtxt, size_pt=12, align=WD_ALIGN_PARAGRAPH.JUSTIFY, space_after=4)

    # =========================================================================
    # 3. CHÈN 4 SƠ ĐỒ E-R TIẾNG VIỆT DRAW.IO TẠI MỤC 5.1.2 (THAY image2.png Ở p267)
    # =========================================================================
    clear_para_images(paras[267])
    clear_para_images(paras[268])
    replace_para_text(paras[268], "", size_pt=12)
    replace_para_text(
        paras[269],
        "Hình 1.1. Mô hình thực thể – liên kết (E-R) tổng quát hệ thống WinMart (23 tập thực thể chính và 4 liên kết N–N).",
        bold=True,
        italic=True,
        size_pt=11,
    )
    paras[269].alignment = WD_ALIGN_PARAGRAPH.CENTER
    r_er0 = paras[268].add_run()
    r_er0.add_picture(str(ASSETS_DIR / "er_tong_the_27_bang.png"), width=Inches(6.35))
    paras[268].alignment = WD_ALIGN_PARAGRAPH.CENTER

    p_er = add_image_after(
        paras[269],
        ASSETS_DIR / "er_cum1_nhansu_khachhang.png",
        "Hình 1.2. Mô hình E-R cụm Nhân sự, Ca làm việc và Khách hàng hội viên.",
        width_in=6.2,
    )
    p_er = add_image_after(
        p_er,
        ASSETS_DIR / "er_cum2_sanpham_khovan.png",
        "Hình 1.3. Mô hình E-R cụm Sản phẩm, Cấu hình kho, Lô hàng và Nhập – Hủy.",
        width_in=6.25,
    )
    add_image_after(
        p_er,
        ASSETS_DIR / "er_cum3_banhang_thanhtoan.png",
        "Hình 1.4. Mô hình E-R cụm Bán hàng POS, Khuyến mãi, Lịch sử giá và Hóa đơn điện tử.",
        width_in=6.25,
    )

    # =========================================================================
    # 4. BƯỚC 1 – BƯỚC 4 CHUYỂN ĐỔI LƯỢC ĐỒ QUAN HỆ (27 BẢNG) & SƠ ĐỒ 3NF/BCNF
    # =========================================================================
    # Đồng bộ SANPHAM & CALAMVIEC ở Bước 1, Bước 3, Bước 4
    replace_para_text(
        paras[276],
        "4. SẢN PHẨM (",
        size_pt=12,
    )
    paras[276].clear()
    for seg_t, b, u in [("4. SẢN PHẨM (", False, False), ("MaSP", True, True), (", TenSP, MaVach, HSD, GiaNhap, GiaBan, DonVi, SoLuongTonKho, TrangThai)", False, False)]:
        r = paras[276].add_run(seg_t)
        fmt_run(r, size_pt=12, bold=b, underline=u)

    paras[280].clear()
    for seg_t, b, u in [("8. CA LÀM VIỆC (", False, False), ("MaCa", True, True), (", TenCa, NgayLamViec, TienKetDauCa, DoanhThuTienMatThucTe)", False, False)]:
        r = paras[280].add_run(seg_t)
        fmt_run(r, size_pt=12, bold=b, underline=u)

    b1_ext = [
        ("12", "CẤU HÌNH KHO", [("MaLoai", True), ("TenLoai", False), ("NhomBaoQuan", False), ("NguongTonToiThieu", False), ("SoNgayCanDate", False), ("HanSuDungChuan", False), ("NgayCapNhat", False)]),
        ("13", "LÔ HÀNG", [("MaLo", True), ("SoLuongTon", False), ("SoLuongGiuCho", False), ("GiaNhapLo", False), ("GiaBanLo", False), ("NgayNhap", False), ("HSD", False), ("TrangThai", False), ("NgayCapNhat", False)]),
        ("14", "BIẾN ĐỘNG KHO", [("MaBienDong", True), ("LoaiBienDong", False), ("SoLuongThayDoi", False), ("TonTruoc", False), ("TonSau", False), ("DonVi", False), ("HeSoQuyDoi", False), ("LyDo", False), ("MaChungTu", False), ("NgayTao", False)]),
        ("15", "KHUYẾN MÃI PV", [("MaKMPV", True), ("TenChienDich", False), ("LoaiGiam", False), ("GiaTriGiam", False), ("ChiHoiVien", False), ("DoUuTien", False), ("NgayBD", False), ("NgayKT", False), ("TrangThai", False)]),
        ("16", "PHẠM VI KM", [("MaPhamVi", True), ("LoaiPhamVi", False), ("GiaTriPhamVi", False), ("MucGiamRieng", False)]),
        ("17", "LỊCH SỬ GIÁ", [("MaLSGia", True), ("GiaCu", False), ("GiaMoi", False), ("LyDoDoiGia", False), ("LoaiPhamVi", False), ("GiaTriPhamVi", False), ("NgaySua", False)]),
        ("18", "TÀI KHOẢN ĐIỂM", [("MaKH", True), ("TenKH", False), ("SDT", False), ("SoDuDiem", False), ("DiemTichLuy", False), ("HangTV", False), ("PhienBan", False), ("NgayCapNhat", False)]),
        ("19", "GIAO DỊCH ĐIỂM", [("MaGD", True), ("LoaiGD", False), ("DiemThayDoi", False), ("GiaTriQuyDoi", False), ("SoDuSau", False), ("MaChongTrung", False), ("GhiChu", False), ("NgayTao", False)]),
        ("20", "HÓA ĐƠN ĐT", [("MaHDDT", True), ("KenhBan", False), ("TrangThai", False), ("DiaChiGiao", False), ("DonViVanChuyen", False), ("KhungGioGiao", False), ("TamTinh", False), ("TienGiamKM", False), ("DiemSuDung", False), ("TienGiamDiem", False), ("DiemCong", False), ("TongThanhToan", False), ("MaChongTrung", False), ("NgayTao", False)]),
        ("21", "CHI TIẾT HĐĐT", [("MaCTHDDT", True), ("TenSPLucMua", False), ("DonViLucMua", False), ("SoLuong", False), ("GiaGoc", False), ("GiaBanThuc", False), ("ThanhTien", False)]),
        ("22", "PHÂN BỔ LÔ", [("MaPhanBo", True), ("SoLuongXuat", False)]),
        ("23", "THANH TOÁN ĐT", [("MaTT", True), ("HinhThucTT", False), ("TrangThaiTT", False), ("SoTienTT", False), ("NganHang", False), ("NoiDungCK", False), ("DuLieuQR", False), ("NgayThanhToan", False)]),
    ]
    cur_b1 = paras[283]
    for num, tname, cols in b1_ext:
        cur_b1 = add_schema_line_after(cur_b1, num, tname, cols)

    # Bước 2 mở rộng
    b2_ext = [
        ("24", "CẤU HÌNH", [("MaLoai", True)]),
        ("25", "CHIA LÔ", [("MaLo", True), ("MaSP", True)]),
        ("26", "BIẾN ĐỘNG", [("MaBienDong", True), ("MaSP", True), ("MaLo", False), ("MaNV", False)]),
        ("27", "PHẠM VI", [("MaPhamVi", True), ("MaKMPV", True)]),
        ("28", "ĐỔI GIÁ", [("MaLSGia", True), ("MaSP", True), ("MaNV", False)]),
        ("29", "SỞ HỮU", [("MaKH", True)]),
        ("30", "PHÁT SINH", [("MaGD", True), ("MaKH", True), ("MaHDDT", False)]),
        ("31", "ĐẶT MUA", [("MaHDDT", True), ("MaKH", False), ("MaNV", False)]),
        ("32", "CHI TIẾT", [("MaCTHDDT", True), ("MaHDDT", True), ("MaSP", True)]),
        ("33", "PHÂN BỔ", [("MaPhanBo", True), ("MaHDDT", False), ("MaCTHDDT", True), ("MaLo", False), ("MaSP", False)]),
        ("34", "THANH TOÁN", [("MaTT", True), ("MaHDDT", True)]),
    ]
    cur_b2 = paras[296]
    for num, tname, cols in b2_ext:
        cur_b2 = add_schema_line_after(cur_b2, num, tname, cols)

    # Bước 3 đồng bộ & mở rộng
    paras[303].clear()
    for seg_t, b, u in [("SẢN PHẨM (", False, False), ("MaSP", True, True), (", TenSP, MaVach, HSD, GiaNhap, GiaBan, DonVi, SoLuongTonKho, TrangThai, MaNCC, MaLoai)", False, False)]:
        fmt_run(paras[303].add_run(seg_t), size_pt=12, bold=b, underline=u)
    paras[305].clear()
    for seg_t, b, u in [("HÓA ĐƠN (", False, False), ("MaHD", True, True), (", NgayTao, HinhThucThanhToan, TongTien, SoTienGiamGia, MaKH, MaNV, MaCa)", False, False)]:
        fmt_run(paras[305].add_run(seg_t), size_pt=12, bold=b, underline=u)
    paras[307].clear()
    for seg_t, b, u in [("CA LÀM VIỆC (", False, False), ("MaCa", True, True), (", TenCa, NgayLamViec, TienKetDauCa, DoanhThuTienMatThucTe, MaNV)", False, False)]:
        fmt_run(paras[307].add_run(seg_t), size_pt=12, bold=b, underline=u)

    cur_b3 = add_para_after(
        paras[309],
        "- Gộp các lược đồ quan hệ mở rộng có khóa chung (MaLoai cho CẤU HÌNH KHO; MaLo cho LÔ HÀNG; MaBienDong cho BIẾN ĐỘNG KHO; MaPhamVi cho PHẠM VI KM; MaLSGia cho LỊCH SỬ GIÁ; MaKH cho TÀI KHOẢN ĐIỂM; MaGD cho GIAO DỊCH ĐIỂM; MaHDDT cho HÓA ĐƠN ĐT; MaCTHDDT cho CHI TIẾT HĐĐT; MaPhanBo cho PHÂN BỔ LÔ; MaTT cho THANH TOÁN ĐT) để gắn trực tiếp các khóa ngoại vào bảng thực thể tương ứng.",
        size_pt=12,
    )

    # Bước 4: 27 bảng hoàn chỉnh (sửa p316, p318, p319 + nối p325..27)
    paras[316].clear()
    for seg_t, b, u in [("6. SẢN PHẨM (", False, False), ("MaSP", True, True), (", TenSP, MaVach, HSD, GiaNhap, GiaBan, DonVi, SoLuongTonKho, TrangThai, MaNCC, MaLoai)", False, False)]:
        fmt_run(paras[316].add_run(seg_t), size_pt=12, bold=b, underline=u)
    paras[318].clear()
    for seg_t, b, u in [("8. HÓA ĐƠN (", False, False), ("MaHD", True, True), (", NgayTao, HinhThucThanhToan, TongTien, SoTienGiamGia, MaKH, MaNV, MaCa)", False, False)]:
        fmt_run(paras[318].add_run(seg_t), size_pt=12, bold=b, underline=u)
    paras[319].clear()
    for seg_t, b, u in [("9. CA LÀM VIỆC (", False, False), ("MaCa", True, True), (", TenCa, NgayLamViec, TienKetDauCa, DoanhThuTienMatThucTe, MaNV)", False, False)]:
        fmt_run(paras[319].add_run(seg_t), size_pt=12, bold=b, underline=u)

    b4_ext = [
        ("16", "CẤU HÌNH KHO", [("MaLoai", True), ("TenLoai", False), ("NhomBaoQuan", False), ("NguongTonToiThieu", False), ("SoNgayCanDate", False), ("HanSuDungChuan", False), ("NgayCapNhat", False)]),
        ("17", "LÔ HÀNG", [("MaLo", True), ("MaSP", False), ("SoLuongTon", False), ("SoLuongGiuCho", False), ("GiaNhapLo", False), ("GiaBanLo", False), ("NgayNhap", False), ("HSD", False), ("TrangThai", False), ("NgayCapNhat", False)]),
        ("18", "BIẾN ĐỘNG KHO", [("MaBienDong", True), ("MaSP", False), ("MaLo", False), ("LoaiBienDong", False), ("SoLuongThayDoi", False), ("TonTruoc", False), ("TonSau", False), ("DonVi", False), ("HeSoQuyDoi", False), ("LyDo", False), ("MaChungTu", False), ("MaNV", False), ("NgayTao", False)]),
        ("19", "KHUYẾN MÃI PV", [("MaKMPV", True), ("TenChienDich", False), ("LoaiGiam", False), ("GiaTriGiam", False), ("ChiHoiVien", False), ("DoUuTien", False), ("NgayBD", False), ("NgayKT", False), ("TrangThai", False)]),
        ("20", "PHẠM VI KM", [("MaPhamVi", True), ("MaKMPV", False), ("LoaiPhamVi", False), ("GiaTriPhamVi", False), ("MucGiamRieng", False)]),
        ("21", "LỊCH SỬ GIÁ", [("MaLSGia", True), ("MaSP", False), ("GiaCu", False), ("GiaMoi", False), ("LyDoDoiGia", False), ("LoaiPhamVi", False), ("GiaTriPhamVi", False), ("MaNV", False), ("NgaySua", False)]),
        ("22", "TÀI KHOẢN ĐIỂM", [("MaKH", True), ("TenKH", False), ("SDT", False), ("SoDuDiem", False), ("DiemTichLuy", False), ("HangTV", False), ("PhienBan", False), ("NgayCapNhat", False)]),
        ("23", "GIAO DỊCH ĐIỂM", [("MaGD", True), ("MaKH", False), ("MaHDDT", False), ("LoaiGD", False), ("DiemThayDoi", False), ("GiaTriQuyDoi", False), ("SoDuSau", False), ("MaChongTrung", False), ("GhiChu", False), ("NgayTao", False)]),
        ("24", "HÓA ĐƠN ĐT", [("MaHDDT", True), ("KenhBan", False), ("TrangThai", False), ("MaKH", False), ("MaNV", False), ("DiaChiGiao", False), ("DonViVanChuyen", False), ("KhungGioGiao", False), ("TamTinh", False), ("TienGiamKM", False), ("DiemSuDung", False), ("TienGiamDiem", False), ("DiemCong", False), ("TongThanhToan", False), ("MaChongTrung", False), ("NgayTao", False)]),
        ("25", "CHI TIẾT HĐĐT", [("MaCTHDDT", True), ("MaHDDT", False), ("MaSP", False), ("TenSPLucMua", False), ("DonViLucMua", False), ("SoLuong", False), ("GiaGoc", False), ("GiaBanThuc", False), ("ThanhTien", False)]),
        ("26", "PHÂN BỔ LÔ", [("MaPhanBo", True), ("MaHDDT", False), ("MaCTHDDT", False), ("MaLo", False), ("MaSP", False), ("SoLuongXuat", False)]),
        ("27", "THANH TOÁN ĐT", [("MaTT", True), ("MaHDDT", False), ("HinhThucTT", False), ("TrangThaiTT", False), ("SoTienTT", False), ("NganHang", False), ("NoiDungCK", False), ("DuLieuQR", False), ("NgayThanhToan", False)]),
    ]
    cur_b4 = paras[325]
    for num, tname, cols in b4_ext:
        cur_b4 = add_schema_line_after(cur_b4, num, tname, cols)

    cur_b4 = add_image_after(
        cur_b4,
        ASSETS_DIR / "luoc_do_quan_he_27_bang.png",
        "Hình 1.5. Sơ đồ lược đồ quan hệ hoàn chỉnh (27 bảng thực tế chuẩn 3NF/BCNF).",
        width_in=6.35,
    )

    cur_b4 = add_para_after(cur_b4, "Kiểm chứng phụ thuộc hàm và dạng chuẩn (1NF – 2NF – 3NF – BCNF):", bold=True, size_pt=12, space_before=4, space_after=3)
    norm_lines = [
        "- Nhóm danh mục & nhân sự (NHANVIEN, TAIKHOAN, CALAMVIEC, NHACUNGCAP, LOAISANPHAM, CAUHINHKHO): Mỗi bảng có khóa chính đơn duy nhất (MaNV, MaTK, MaCa, MaNCC, MaLoai); mọi thuộc tính không khóa đều đơn trị (1NF) và phụ thuộc hàm trực tiếp vào khóa chính, không có phụ thuộc bắc cầu (3NF/BCNF). Riêng MaNV, TenTK, SoCCCD là khóa dự tuyển, mọi vế trái phụ thuộc hàm đều là siêu khóa.",
        "- Nhóm sản phẩm & kho vận (SANPHAM, LOHANG, BIENDONGKHO, PHIEUNHAPHANG, NHAP, PHIEUHUYHANG, HUY): Nhờ tách bảng LOHANG và BIENDONGKHO, các thông tin thay đổi theo từng lần nhập (HSD lô, Giá nhập lô, Tồn trước/sau) không lặp lại trên bảng SANPHAM; hai bảng khóa ghép NHAP(MaPhieu, MaSP) và HUY(MaPhieuHuy, MaSP) có toàn bộ thuộc tính định lượng phụ thuộc đầy đủ vào cả hai thành phần khóa (đạt 2NF/3NF).",
        "- Nhóm bán hàng, khuyến mãi & thanh toán (CTKHUYENMAI, APDUNG, KHUYENMAIPV, PHAMVIKM, LICHSUGIA, TAIKHOANDIEM, GIAODICHDIEM, HOADON, GOM, HOADONDIENTU, CHITIETHDDT, PHANBOLO, THANHTOANDT): Việc tách riêng CHITIETHDDT và lưu giá trị tại thời điểm mua (TenSPLucMua, GiaBanThuc) giúp khi LICHSUGIA thay đổi giá trên SANPHAM thì lịch sử hóa đơn cũ không bị sai lệch và không vi phạm phụ thuộc bắc cầu trong HOADONDIENTU.",
    ]
    for nl in norm_lines:
        cur_b4 = add_para_after(cur_b4, nl, size_pt=12, align=WD_ALIGN_PARAGRAPH.JUSTIFY, space_after=4)

    # =========================================================================
    # 5. SỬA TỪ ĐIỂN DỮ LIỆU CŨ & THÊM 12 BẢNG TỪ ĐIỂN DỮ LIỆU MỞ RỘNG (q..ab)
    # =========================================================================
    replace_para_text(paras[338], "l. Bảng CTKHUYENMAI (Chương trình khuyến mãi)", bold=True, size_pt=12)
    set_cell_text(doc.tables[5].rows[3].cells[1], "NgayLap", size_pt=11)
    set_cell_text(doc.tables[5].rows[5].cells[2], "VARCHAR(10)", size_pt=11)
    set_cell_text(doc.tables[10].rows[2].cells[3], "NOT NULL, DEFAULT CAST(GETDATE() AS DATE)", size_pt=11)
    set_cell_text(doc.tables[11].rows[2].cells[3], "NOT NULL, DEFAULT CAST(GETDATE() AS DATE)", size_pt=11)
    set_cell_text(doc.tables[16].rows[2].cells[2], "VARCHAR(10)", size_pt=11)

    # Thêm các dòng cột bổ sung cho SANPHAM (T7), HOADON (T8), CALAMVIEC (T9) trong Data Dictionary
    def add_dd_rows(tbl, extra_rows):
        base = copy.deepcopy(tbl.rows[-1]._tr)
        for vals in extra_rows:
            tr = copy.deepcopy(base)
            tbl._tbl.append(tr)
            r = tbl.rows[-1]
            for ci, v in enumerate(vals):
                set_cell_text(r.cells[ci], str(v), align=WD_ALIGN_PARAGRAPH.CENTER if ci == 0 else WD_ALIGN_PARAGRAPH.LEFT, size_pt=11)

    add_dd_rows(doc.tables[7], [
        ("10", "MaVach", "VARCHAR(32)", "NULL", "Mã vạch chuẩn quốc tế EAN-13 của sản phẩm."),
        ("11", "TrangThai", "NVARCHAR(30)", "NOT NULL, DEFAULT N'Đang bán'", "Trạng thái kinh doanh (Đang bán / Ngừng bán)."),
    ])
    add_dd_rows(doc.tables[8], [
        ("8", "MaCa", "VARCHAR(10)", "FOREIGN KEY, NULL", "Mã ca làm việc phát sinh hóa đơn tại quầy."),
    ])
    add_dd_rows(doc.tables[9], [
        ("6", "NgayLamViec", "DATE", "NOT NULL, DEFAULT CAST(GETDATE() AS DATE)", "Ngày làm việc chính thức của ca thu ngân."),
    ])

    dd_template = doc.tables[2]
    ext_dds = [
        ("q. Bảng CAUHINHKHO (Cấu hình ngưỡng tồn kho và cận hạn theo loại hàng)", [
            ("1", "MaLoai", "VARCHAR(10)", "PRIMARY KEY, FOREIGN KEY", "Mã loại sản phẩm được cấu hình."),
            ("2", "TenLoai", "NVARCHAR(80)", "NOT NULL", "Tên loại sản phẩm hiển thị."),
            ("3", "NhomBaoQuan", "NVARCHAR(50)", "NOT NULL", "Nhóm bảo quản (Hàng mát, Đông lạnh, Nhiệt độ thường)."),
            ("4", "NguongTonToiThieu", "INT", "NOT NULL, DEFAULT 20, CHECK (>=0)", "Ngưỡng cảnh báo tồn kho thấp riêng theo loại."),
            ("5", "SoNgayCanDate", "INT", "NOT NULL, DEFAULT 3, CHECK (>=0)", "Số ngày báo động hàng sắp hết hạn."),
            ("6", "HanSuDungChuan", "INT", "NOT NULL, DEFAULT 30, CHECK (>=1)", "Hạn sử dụng tiêu chuẩn mặc định (ngày)."),
            ("7", "NgayCapNhat", "DATETIME", "NOT NULL, DEFAULT GETDATE()", "Thời điểm cập nhật cấu hình gần nhất."),
        ]),
        ("r. Bảng LOHANG (Quản lý tồn kho theo lô và hạn sử dụng FEFO)", [
            ("1", "MaLo", "VARCHAR(20)", "PRIMARY KEY", "Mã định danh lô hàng."),
            ("2", "MaSP", "VARCHAR(10)", "FOREIGN KEY, NOT NULL", "Mã sản phẩm thuộc lô."),
            ("3", "SoLuongTon", "INT", "NOT NULL, CHECK (>=0)", "Số lượng tồn thực tế còn lại trong lô."),
            ("4", "SoLuongGiuCho", "INT", "NOT NULL, CHECK (>=0)", "Số lượng đang giữ cho đơn trực tuyến."),
            ("5", "GiaNhapLo", "DECIMAL(18,2)", "NOT NULL, CHECK (>=0)", "Đơn giá nhập theo lô."),
            ("6", "GiaBanLo", "DECIMAL(18,2)", "NOT NULL, CHECK (>=0)", "Giá bán áp dụng cho lô."),
            ("7", "NgayNhap", "DATE", "NOT NULL, DEFAULT CAST(GETDATE() AS DATE)", "Ngày nhập kho lô hàng."),
            ("8", "HSD", "DATE", "NOT NULL", "Hạn sử dụng riêng của lô (sắp xếp xuất trước FEFO)."),
            ("9", "TrangThai", "NVARCHAR(30)", "NOT NULL", "Trạng thái lô hàng (Đang bán / Đã xuất hết / Hết hạn)."),
            ("10", "NgayCapNhat", "DATETIME", "NOT NULL, DEFAULT GETDATE()", "Thời điểm cập nhật tồn lô."),
        ]),
        ("s. Bảng BIENDONGKHO (Sổ nhật ký biến động nhập – xuất – hủy – điều chỉnh kho)", [
            ("1", "MaBienDong", "VARCHAR(20)", "PRIMARY KEY", "Mã định danh bản ghi biến động kho."),
            ("2", "MaSP", "VARCHAR(10)", "FOREIGN KEY, NOT NULL", "Mã sản phẩm phát sinh biến động."),
            ("3", "MaLo", "VARCHAR(20)", "FOREIGN KEY, NULL", "Mã lô hàng liên quan."),
            ("4", "LoaiBienDong", "NVARCHAR(30)", "NOT NULL", "Loại nghiệp vụ (Nhập kho, Xuất bán, Xuất hủy, Điều chỉnh)."),
            ("5", "SoLuongThayDoi", "INT", "NOT NULL", "Số lượng cộng hoặc trừ trong lần biến động."),
            ("6", "TonTruoc", "INT", "NOT NULL, CHECK (>=0)", "Tồn kho ngay trước khi giao dịch."),
            ("7", "TonSau", "INT", "NOT NULL, CHECK (>=0)", "Tồn kho ngay sau khi hoàn tất."),
            ("8", "DonVi", "NVARCHAR(20)", "NOT NULL", "Đơn vị tính ghi nhận biến động."),
            ("9", "HeSoQuyDoi", "DECIMAL(10,2)", "NOT NULL, DEFAULT 1", "Hệ số quy đổi đơn vị."),
            ("10", "LyDo", "NVARCHAR(250)", "NOT NULL", "Lý do thực hiện biến động."),
            ("11", "MaChungTu", "VARCHAR(30)", "NULL", "Mã chứng từ gốc (hóa đơn / phiếu nhập / phiếu hủy)."),
            ("12", "MaNV", "VARCHAR(10)", "FOREIGN KEY, NULL", "Mã nhân viên thao tác."),
            ("13", "NgayTao", "DATETIME", "NOT NULL, DEFAULT GETDATE()", "Thời điểm tạo bản ghi."),
        ]),
        ("t. Bảng KHUYENMAIPV (Chiến dịch khuyến mãi hàng loạt theo phạm vi)", [
            ("1", "MaKMPV", "VARCHAR(20)", "PRIMARY KEY", "Mã chiến dịch khuyến mãi phạm vi."),
            ("2", "TenChienDich", "NVARCHAR(150)", "NOT NULL", "Tên chiến dịch khuyến mãi."),
            ("3", "LoaiGiam", "NVARCHAR(30)", "NOT NULL", "Hình thức giảm (Phần trăm, Tiền mặt, Đồng giá)."),
            ("4", "GiaTriGiam", "DECIMAL(18,2)", "NOT NULL, CHECK (>=0)", "Giá trị mức giảm hoặc mức đồng giá."),
            ("5", "ChiHoiVien", "BIT", "NOT NULL, DEFAULT 0", "Chỉ áp dụng cho hội viên WinX (1) hoặc tất cả (0)."),
            ("6", "DoUuTien", "INT", "NOT NULL, DEFAULT 10", "Thứ tự ưu tiên khi trùng chiến dịch."),
            ("7", "NgayBD", "DATETIME", "NOT NULL", "Thời gian bắt đầu áp dụng."),
            ("8", "NgayKT", "DATETIME", "NOT NULL, CHECK (NgayKT >= NgayBD)", "Thời gian kết thúc áp dụng."),
            ("9", "TrangThai", "NVARCHAR(30)", "NOT NULL", "Trạng thái kích hoạt chiến dịch."),
        ]),
        ("u. Bảng PHAMVIKM (Phạm vi loại hàng, thương hiệu, mã sản phẩm áp dụng khuyến mãi)", [
            ("1", "MaPhamVi", "VARCHAR(20)", "PRIMARY KEY", "Mã định danh phạm vi khuyến mãi."),
            ("2", "MaKMPV", "VARCHAR(20)", "FOREIGN KEY, NOT NULL", "Mã chiến dịch khuyến mãi phạm vi."),
            ("3", "LoaiPhamVi", "NVARCHAR(30)", "NOT NULL", "Phạm vi áp dụng (Loại sản phẩm / Thương hiệu / Mã sản phẩm)."),
            ("4", "GiaTriPhamVi", "NVARCHAR(80)", "NOT NULL", "Mã loại hàng, tên thương hiệu hoặc mã sản phẩm."),
            ("5", "MucGiamRieng", "DECIMAL(18,2)", "NULL", "Mức giảm ghi đè riêng cho nhóm phạm vi nếu có."),
        ]),
        ("v. Bảng LICHSUGIA (Nhật ký điều chỉnh giá bán sản phẩm)", [
            ("1", "MaLSGia", "VARCHAR(20)", "PRIMARY KEY", "Mã định danh lịch sử đổi giá."),
            ("2", "MaSP", "VARCHAR(10)", "FOREIGN KEY, NOT NULL", "Mã sản phẩm bị thay đổi giá."),
            ("3", "GiaCu", "DECIMAL(18,2)", "NOT NULL, CHECK (>=0)", "Giá bán cũ trước khi cập nhật."),
            ("4", "GiaMoi", "DECIMAL(18,2)", "NOT NULL, CHECK (>=0)", "Giá bán mới sau khi cập nhật."),
            ("5", "LyDoDoiGia", "NVARCHAR(200)", "NOT NULL", "Lý do điều chỉnh bảng giá."),
            ("6", "LoaiPhamVi", "NVARCHAR(30)", "NOT NULL", "Cấp độ cập nhật hàng loạt hoặc đơn lẻ."),
            ("7", "GiaTriPhamVi", "NVARCHAR(80)", "NOT NULL", "Giá trị nhóm được cập nhật."),
            ("8", "MaNV", "VARCHAR(10)", "FOREIGN KEY, NULL", "Mã nhân viên thực hiện điều chỉnh."),
            ("9", "NgaySua", "DATETIME", "NOT NULL, DEFAULT GETDATE()", "Thời điểm ghi nhận thay đổi giá."),
        ]),
        ("w. Bảng TAIKHOANDIEM (Tài khoản ví điểm và hạng thành viên hội viên WinX)", [
            ("1", "MaKH", "VARCHAR(10)", "PRIMARY KEY, FOREIGN KEY", "Mã khách hàng sở hữu tài khoản điểm."),
            ("2", "TenKH", "NVARCHAR(100)", "NOT NULL", "Tên khách hàng hội viên."),
            ("3", "SDT", "VARCHAR(15)", "UNIQUE, NOT NULL", "Số điện thoại tra cứu hội viên."),
            ("4", "SoDuDiem", "INT", "NOT NULL, DEFAULT 0, CHECK (>=0)", "Số điểm khả dụng có thể tiêu trừ tiền."),
            ("5", "DiemTichLuy", "INT", "NOT NULL, DEFAULT 0, CHECK (>=0)", "Điểm tích lũy xét hạng hội viên."),
            ("6", "HangTV", "NVARCHAR(30)", "NOT NULL", "Hạng thành viên hiện tại (Thành viên, Bạc, Vàng, Kim cương)."),
            ("7", "PhienBan", "INT", "NOT NULL, DEFAULT 1", "Khóa kiểm soát phiên bản tránh trừ trùng."),
            ("8", "NgayCapNhat", "DATETIME", "NOT NULL, DEFAULT GETDATE()", "Thời điểm cập nhật ví điểm gần nhất."),
        ]),
        ("x. Bảng GIAODICHDIEM (Sổ cái lịch sử tích điểm, tiêu điểm và hoàn điểm)", [
            ("1", "MaGD", "VARCHAR(20)", "PRIMARY KEY", "Mã định danh giao dịch điểm."),
            ("2", "MaKH", "VARCHAR(10)", "FOREIGN KEY, NOT NULL", "Mã khách hàng phát sinh giao dịch."),
            ("3", "MaHDDT", "VARCHAR(20)", "FOREIGN KEY, NULL", "Mã hóa đơn điện tử liên quan."),
            ("4", "LoaiGD", "NVARCHAR(30)", "NOT NULL", "Loại biến động (Tích điểm / Tiêu điểm / Hoàn điểm)."),
            ("5", "DiemThayDoi", "INT", "NOT NULL", "Số điểm cộng (+) hoặc trừ (-)."),
            ("6", "GiaTriQuyDoi", "DECIMAL(18,2)", "NOT NULL, DEFAULT 0", "Giá trị tiền quy đổi tương ứng."),
            ("7", "SoDuSau", "INT", "NOT NULL, CHECK (>=0)", "Số dư điểm ngay sau giao dịch."),
            ("8", "MaChongTrung", "VARCHAR(60)", "UNIQUE, NOT NULL", "Khóa chống ghi trùng giao dịch."),
            ("9", "GhiChu", "NVARCHAR(200)", "NULL", "Diễn giải giao dịch điểm."),
            ("10", "NgayTao", "DATETIME", "NOT NULL, DEFAULT GETDATE()", "Thời điểm ghi nhận."),
        ]),
        ("y. Bảng HOADONDIENTU (Hóa đơn điện tử hợp nhất kênh tại quầy và trực tuyến)", [
            ("1", "MaHDDT", "VARCHAR(20)", "PRIMARY KEY", "Mã định danh hóa đơn điện tử."),
            ("2", "KenhBan", "NVARCHAR(30)", "NOT NULL", "Kênh phát sinh (Tại quầy / Trực tuyến)."),
            ("3", "TrangThai", "NVARCHAR(30)", "NOT NULL", "Trạng thái hóa đơn."),
            ("4", "MaKH", "VARCHAR(10)", "FOREIGN KEY, NULL", "Mã khách hàng mua hàng."),
            ("5", "MaNV", "VARCHAR(10)", "FOREIGN KEY, NULL", "Mã thu ngân lập hóa đơn (nếu bán tại quầy)."),
            ("6", "DiaChiGiao", "NVARCHAR(250)", "NULL", "Địa chỉ giao hàng với đơn trực tuyến."),
            ("7", "DonViVanChuyen", "NVARCHAR(80)", "NULL", "Đơn vị vận chuyển giao hàng."),
            ("8", "KhungGioGiao", "NVARCHAR(80)", "NULL", "Khung giờ giao hàng dự kiến."),
            ("9", "TamTinh", "DECIMAL(18,2)", "NOT NULL, DEFAULT 0", "Tổng giá trị hàng hóa trước giảm."),
            ("10", "TienGiamKM", "DECIMAL(18,2)", "NOT NULL, DEFAULT 0", "Tiền giảm theo khuyến mãi."),
            ("11", "DiemSuDung", "INT", "NOT NULL, DEFAULT 0", "Số điểm quy đổi trừ vào hóa đơn."),
            ("12", "TienGiamDiem", "DECIMAL(18,2)", "NOT NULL, DEFAULT 0", "Số tiền được giảm từ điểm."),
            ("13", "DiemCong", "INT", "NOT NULL, DEFAULT 0", "Điểm tích mới sau thanh toán."),
            ("14", "TongThanhToan", "DECIMAL(18,2)", "NOT NULL, CHECK (>=0)", "Tổng tiền khách thanh toán sau cùng."),
            ("15", "MaChongTrung", "VARCHAR(60)", "UNIQUE, NOT NULL", "Khóa chống tạo đơn trùng."),
            ("16", "NgayTao", "DATETIME", "NOT NULL, DEFAULT GETDATE()", "Thời điểm tạo hóa đơn."),
        ]),
        ("z. Bảng CHITIETHDDT (Chi tiết mặt hàng chụp giá cố định tại thời điểm mua)", [
            ("1", "MaCTHDDT", "VARCHAR(20)", "PRIMARY KEY", "Mã dòng chi tiết hóa đơn điện tử."),
            ("2", "MaHDDT", "VARCHAR(20)", "FOREIGN KEY, NOT NULL", "Mã hóa đơn điện tử cha."),
            ("3", "MaSP", "VARCHAR(10)", "FOREIGN KEY, NOT NULL", "Mã sản phẩm được mua."),
            ("4", "TenSPLucMua", "NVARCHAR(120)", "NOT NULL", "Bản chụp tên sản phẩm lúc xuất hóa đơn."),
            ("5", "DonViLucMua", "NVARCHAR(20)", "NOT NULL", "Đơn vị tính lúc xuất hóa đơn."),
            ("6", "SoLuong", "INT", "NOT NULL, CHECK (>0)", "Số lượng khách mua."),
            ("7", "GiaGoc", "DECIMAL(18,2)", "NOT NULL, CHECK (>=0)", "Giá gốc sản phẩm lúc mua."),
            ("8", "GiaBanThuc", "DECIMAL(18,2)", "NOT NULL, CHECK (>=0)", "Đơn giá bán thực tế đã áp ưu đãi."),
            ("9", "ThanhTien", "DECIMAL(18,2)", "NOT NULL, CHECK (>=0)", "Thành tiền của dòng hàng."),
        ]),
        ("aa. Bảng PHANBOLO (Truy vết phân bổ trừ tồn kho từng lô theo FEFO)", [
            ("1", "MaPhanBo", "VARCHAR(20)", "PRIMARY KEY", "Mã bản ghi phân bổ xuất lô."),
            ("2", "MaHDDT", "VARCHAR(20)", "FOREIGN KEY, NOT NULL", "Mã hóa đơn điện tử."),
            ("3", "MaCTHDDT", "VARCHAR(20)", "FOREIGN KEY, NOT NULL", "Mã dòng chi tiết hóa đơn."),
            ("4", "MaLo", "VARCHAR(20)", "FOREIGN KEY, NOT NULL", "Mã lô hàng bị trừ tồn."),
            ("5", "MaSP", "VARCHAR(10)", "FOREIGN KEY, NOT NULL", "Mã sản phẩm tương ứng."),
            ("6", "SoLuongXuat", "INT", "NOT NULL, CHECK (>0)", "Số lượng xuất từ lô theo FEFO."),
        ]),
        ("ab. Bảng THANHTOANDT (Thông tin giao dịch thanh toán & mã VNPAY QR)", [
            ("1", "MaTT", "VARCHAR(20)", "PRIMARY KEY", "Mã định danh chứng từ thanh toán."),
            ("2", "MaHDDT", "VARCHAR(20)", "FOREIGN KEY, NOT NULL", "Mã hóa đơn điện tử được thanh toán."),
            ("3", "HinhThucTT", "NVARCHAR(50)", "NOT NULL", "Kênh thanh toán (Tiền mặt, VNPAY QR, Thẻ ngân hàng, Ví điện tử)."),
            ("4", "TrangThaiTT", "NVARCHAR(30)", "NOT NULL", "Trạng thái (Chờ thanh toán / Đã thanh toán / Hoàn tiền)."),
            ("5", "SoTienTT", "DECIMAL(18,2)", "NOT NULL, CHECK (>=0)", "Số tiền giao dịch thanh toán."),
            ("6", "NganHang", "NVARCHAR(50)", "NULL", "Ngân hàng hoặc ví điện tử đối tác."),
            ("7", "NoiDungCK", "NVARCHAR(150)", "NULL", "Nội dung chuyển khoản định danh đơn hàng."),
            ("8", "DuLieuQR", "NVARCHAR(500)", "NULL", "Dữ liệu mã QR thanh toán VNPAY."),
            ("9", "NgayThanhToan", "DATETIME", "NULL", "Thời gian xác nhận thanh toán thành công."),
        ]),
    ]

    # Tìm đoạn trống ngay trước p343 ("5.2. Cài đặt...") bằng cách chèn sau tbl[16] qua p342
    # Lưu ý: p342 nằm TRƯỚC tbl[16], nên lấy phần tử tbl[16]._tbl để chèn ngay sau bảng APDUNG
    p_after_t16 = OxmlElement("w:p")
    doc.tables[16]._tbl.addnext(p_after_t16)
    from docx.text.paragraph import Paragraph
    cur_dd_p = Paragraph(p_after_t16, doc.tables[16]._parent)
    cur_dd_p.paragraph_format.space_after = Pt(2)
    dd_headers = ["STT", "Tên thuộc tính", "Kiểu dữ liệu", "Ràng buộc", "Diễn giải ý nghĩa"]
    for heading, rows in ext_dds:
        cur_dd_p = add_para_after(cur_dd_p, heading, bold=True, size_pt=12, align=WD_ALIGN_PARAGRAPH.LEFT, space_before=6, space_after=3)
        cur_dd_p = clone_table_after(cur_dd_p, dd_template, dd_headers, rows, col_widths_in=[0.5, 1.35, 1.25, 1.6, 1.8], font_size=11)

    # =========================================================================
    # 6. CHƯƠNG 5.2 (DDL ĐẦY ĐỦ 27 BẢNG + KHUNG DATABASE DIAGRAM SSMS + DỮ LIỆU MẪU)
    # =========================================================================
    # Cập nhật đoạn DDL cũ cho SANPHAM, HOADON, CALAMVIEC tại p422..459
    # Thêm MaVach, TrangThai vào SANPHAM DDL (sau p424 TenSP)
    add_para_after(paras[424], "    MaVach VARCHAR(32) NULL,", size_pt=11, align=WD_ALIGN_PARAGRAPH.LEFT, space_after=0)
    add_para_after(paras[429], "    TrangThai NVARCHAR(30) NOT NULL DEFAULT N'Đang bán',", size_pt=11, align=WD_ALIGN_PARAGRAPH.LEFT, space_after=0)
    add_para_after(paras[445], "    MaCa VARCHAR(10) NULL,", size_pt=11, align=WD_ALIGN_PARAGRAPH.LEFT, space_after=0)
    add_para_after(paras[447], "    CONSTRAINT FK_HoaDon_CaLamViec FOREIGN KEY (MaCa) REFERENCES CALAMVIEC(MaCa),", size_pt=11, align=WD_ALIGN_PARAGRAPH.LEFT, space_after=0)
    add_para_after(paras[453], "    NgayLamViec DATE NOT NULL DEFAULT CAST(GETDATE() AS DATE),", size_pt=11, align=WD_ALIGN_PARAGRAPH.LEFT, space_after=0)

    # Chèn phần DDL 12 bảng mở rộng q..ab trích trực tiếp từ SQL_PATH (PHẦN 2)
    sql_text = SQL_PATH.read_text(encoding="utf-8")
    part2_start = sql_text.index("-- 16. CAUHINHKHO")
    part3_start = sql_text.index("-- ============================================================================\n-- PHẦN 3:")
    ddl_ext_block = sql_text[part2_start:part3_start].strip()
    cur_ddl_p = add_para_after(
        paras[509],
        "•  Tạo cấu trúc 12 bảng mở rộng nghiệp vụ thực tế (CSDL hợp nhất 27 bảng):",
        bold=True,
        size_pt=12,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        space_before=6,
        space_after=4,
    )
    for ln in ddl_ext_block.splitlines():
        if ln.strip():
            cur_ddl_p = add_para_after(cur_ddl_p, ln, size_pt=10.5, align=WD_ALIGN_PARAGRAPH.LEFT, space_after=1)

    # Thay khung Database Diagram 15 bảng cũ (p510..p511) bằng khung SSMS 27 bảng rõ ràng
    replace_para_text(
        paras[511],
        "[CHỤP ẢNH MÀN HÌNH SSMS: Sơ đồ quan hệ (Database Diagram) đầy đủ 27 bảng thực tế sau khi chạy WinMart_27Tables_ChuanHoa.sql trong Microsoft SQL Server Management Studio]",
        bold=True,
        italic=True,
        size_pt=11,
    )
    paras[511].alignment = WD_ALIGN_PARAGRAPH.CENTER
    # Tìm ảnh cũ ở đoạn ngay trước p511 (p510 hoặc ngay cạnh đó) và giữ khung gọn hoặc thay text hướng dẫn nếu cần
    # Lưu ý: giữ p510/p511: trong orig ảnh image3.emf nằm ở đoạn p510 hoặc trước p511? Kiểm tra p510..512
    for idx_img in range(510, 513):
        if paras[idx_img]._element.xpath(".//w:drawing"):
            clear_para_images(paras[idx_img])
            replace_para_text(
                paras[idx_img],
                "[KHUNG CHÈN ẢNH CHỤP THỰC TẾ TỪ SQL SERVER MANAGEMENT STUDIO — DATABASE DIAGRAM 27 BẢNG QUAN HỆ]",
                bold=True,
                italic=True,
                size_pt=11,
            )
            paras[idx_img].alignment = WD_ALIGN_PARAGRAPH.CENTER

    # Sửa lỗi CTKUYENMAI ở p532 và bổ sung bảng dữ liệu mẫu 12 bảng mở rộng (q..ab) sau p543
    replace_para_text(paras[532], "l. Bảng CTKHUYENMAI (Chương trình khuyến mãi)", bold=True, size_pt=12)

    cur_sample_p = add_para_after(
        paras[543],
        "Bổ sung dữ liệu mẫu cho 12 bảng mở rộng nghiệp vụ thực tế (q..ab, trích xuất từ kịch bản WinMart_27Tables_ChuanHoa.sql):",
        bold=True,
        size_pt=12,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        space_before=6,
        space_after=4,
    )
    sample_tables_ext = [
        ("q. Bảng CAUHINHKHO (Mẫu 5 dòng đại diện theo nhóm bảo quản)", ["MaLoai", "TenLoai", "NhomBaoQuan", "NguongTon", "CanDate"], [
            ("LSP01", "Thịt sạch & Hải sản", "Hàng mát", "12", "2 ngày"),
            ("LSP02", "Rau củ quả tươi WinEco", "Hàng mát", "15", "2 ngày"),
            ("LSP03", "Sữa & Chế phẩm từ sữa", "Hàng mát", "20", "7 ngày"),
            ("LSP04", "Thực phẩm đông lạnh", "Đông lạnh", "15", "14 ngày"),
            ("LSP05", "Đồ uống & Giải khát", "Nhiệt độ thường", "30", "30 ngày"),
        ]),
        ("r. Bảng LOHANG (Mẫu 5 lô hàng theo thứ tự FEFO)", ["MaLo", "MaSP", "SoLuongTon", "NgayNhap", "HSD"], [
            ("LO-SP01-01", "SP01", "20", "25/03/2026", "16/04/2026"),
            ("LO-SP01-02", "SP01", "25", "01/04/2026", "20/04/2026"),
            ("LO-SP02-01", "SP02", "38", "26/03/2026", "18/04/2026"),
            ("LO-SP03-01", "SP03", "120", "27/03/2026", "15/07/2026"),
            ("LO-SP04-01", "SP04", "65", "28/03/2026", "10/05/2026"),
        ]),
        ("s. Bảng BIENDONGKHO (Mẫu 5 dòng nhật ký biến động tồn kho)", ["MaBienDong", "MaSP", "LoaiBienDong", "ThayDoi", "TonSau"], [
            ("BD01", "SP01", "Nhập kho", "+25", "25"),
            ("BD02", "SP01", "Xuất hủy", "-2", "23"),
            ("BD03", "SP01", "Xuất bán", "-3", "20"),
            ("BD04", "SP02", "Nhập kho", "+45", "45"),
            ("BD05", "SP02", "Xuất hủy", "-7", "38"),
        ]),
        ("t. Bảng KHUYENMAIPV & u. Bảng PHAMVIKM (Mẫu chiến dịch theo phạm vi)", ["MaKMPV", "TenChienDich", "LoaiGiam", "LoaiPhamVi", "GiaTriPhamVi"], [
            ("KMPV01", "Tuần lễ Hội viên WinX", "Phần trăm (20%)", "Loại sản phẩm", "LSP01"),
            ("KMPV02", "Giảm giá Sữa tươi Vinamilk", "Phần trăm (15%)", "Thương hiệu", "Vinamilk"),
            ("KMPV03", "Xả kho Thực phẩm đông lạnh", "Tiền mặt (6.000đ)", "Loại sản phẩm", "LSP04"),
            ("KMPV04", "Đồng giá đồ uống giải khát", "Đồng giá (8.500đ)", "Mã sản phẩm", "SP06"),
            ("KMPV05", "Thịt sạch cuối ngày", "Phần trăm (25%)", "Thương hiệu", "MEATDeli"),
        ]),
        ("v. Bảng LICHSUGIA (Mẫu lịch sử thay đổi giá hàng loạt & đơn lẻ)", ["MaLSGia", "MaSP", "GiaCu", "GiaMoi", "LyDoDoiGia"], [
            ("LS01", "SP01", "92.000", "89.000", "Điều chỉnh theo bảng giá tuần mới"),
            ("LS02", "SP02", "28.000", "25.000", "Khuyến khích tiêu thụ rau trong ngày"),
            ("LS03", "SP03", "38.000", "36.000", "Đồng bộ giá khuyến mãi Vinamilk"),
            ("LS04", "SP04", "31.000", "29.000", "Cập nhật giá nhập lô mới"),
            ("LS05", "SP05", "56.000", "54.000", "Kích cầu thực phẩm đông lạnh"),
        ]),
        ("w. Bảng TAIKHOANDIEM & x. Bảng GIAODICHDIEM (Mẫu ví điểm hội viên WinX)", ["MaGD", "MaKH", "LoaiGD", "DiemThayDoi", "SoDuSau"], [
            ("GD01", "KH01 (Vàng)", "Tiêu điểm", "-10", "410"),
            ("GD02", "KH01 (Vàng)", "Tích điểm", "+14", "424"),
            ("GD03", "KH02 (Bạc)", "Tích điểm", "+21", "206"),
            ("GD04", "KH03 (Kim cương)", "Tích điểm", "+18", "878"),
            ("GD05", "KH04 (Thành viên)", "Tiêu điểm", "-5", "115"),
        ]),
        ("y. Bảng HOADONDIENTU, z. CHITIETHDDT, aa. PHANBOLO & ab. THANHTOANDT", ["MaHDDT", "KenhBan", "HinhThucTT", "DiemSuDung", "TongThanhToan"], [
            ("HDDT01", "Tại quầy", "Tiền mặt", "10 (10.000đ)", "144.000 đ"),
            ("HDDT02", "Trực tuyến", "VNPAY QR", "0", "210.000 đ"),
            ("HDDT03", "Tại quầy", "Thẻ ngân hàng", "0", "188.000 đ"),
            ("HDDT04", "Trực tuyến", "VNPAY QR", "5 (5.000đ)", "107.000 đ"),
            ("HDDT05", "Tại quầy", "Tiền mặt", "10 (10.000đ)", "288.000 đ"),
        ]),
    ]
    for stitle, shdrs, srows in sample_tables_ext:
        cur_sample_p = add_para_after(cur_sample_p, stitle, bold=True, size_pt=12, align=WD_ALIGN_PARAGRAPH.LEFT, space_before=5, space_after=3)
        cur_sample_p = clone_table_after(cur_sample_p, dd_template, shdrs, srows, col_widths_in=[1.0, 1.5, 1.25, 1.15, 1.6], font_size=10.5)

    cur_sample_p = add_para_after(
        cur_sample_p,
        "[CHỤP ẢNH MÀN HÌNH SSMS: Kết quả thực thi SELECT TOP 10 cho nhóm bảng mở rộng trong Microsoft SQL Server Management Studio]",
        bold=True,
        italic=True,
        size_pt=11,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        space_before=4,
        space_after=8,
    )

    # =========================================================================
    # 7. CHƯƠNG 5.3 – 5.6, CHƯƠNG 6 & TÀI LIỆU THAM KHẢO APA 7TH + PHỤ LỤC
    # =========================================================================
    cur_53 = add_para_after(
        paras[554],
        "Ngoài 4 khung nhìn và 3 bẫy sự kiện trên nhóm bảng lõi, cơ sở dữ liệu bổ sung đầy đủ hệ thống truy vấn nghiệp vụ nâng cao trong tệp WinMart_27Tables_ChuanHoa.sql gồm: 5 Views tổng hợp (cảnh báo tồn thấp & cận hạn theo cấu hình từng loại, sản phẩm khuyến mãi hiệu lực, doanh thu theo ngày & kênh, đối soát ca làm việc, lịch sử tích/tiêu điểm); 5 Stored Procedures dùng TRANSACTION đảm bảo toàn vẹn (lập hóa đơn POS, thanh toán trực tuyến trừ lô FEFO & trừ điểm chống trùng lặp, cập nhật giá hàng loạt ghi LICHSUGIA, chốt ca thu ngân, thống kê doanh thu); 8 Indexes tối ưu truy vấn; và 10 câu truy vấn T-SQL phân tích nghiệp vụ thực tế.",
        size_pt=12,
        align=WD_ALIGN_PARAGRAPH.JUSTIFY,
        space_after=5,
    )

    add_para_after(
        paras[559],
        "- Kiến trúc mã nguồn: Tầng Backend đặt tại winmart_backend/ (FastAPI, Uvicorn, Pydantic, pyodbc kết nối SQL Server qua tham số hóa chống SQL Injection; retail_core.py xử lý giao dịch kho FEFO, khuyến mãi phạm vi, ví điểm và hóa đơn điện tử); tầng Frontend đặt tại winmart_frontend/ (ReactJS/Vite) phục vụ hai chế độ tách biệt cho Khách hàng mua trực tuyến và Nhân viên thu ngân/kho/cửa hàng trưởng.",
        size_pt=12,
        align=WD_ALIGN_PARAGRAPH.JUSTIFY,
        space_after=4,
    )
    cur_55 = add_para_after(
        paras[561],
        "Hệ thống thống kê và báo cáo lấy số liệu trực tiếp từ CSDL SQL Server thông qua VIEW và Stored Procedure theo 4 nhóm chỉ tiêu: (1) Tổng doanh thu và cơ cấu phương thức thanh toán (Tiền mặt, VNPAY QR, Thẻ, Ví điện tử); (2) Doanh thu theo ngày và theo ca làm việc của thu ngân; (3) Top sản phẩm bán chạy và tỷ trọng doanh thu theo loại sản phẩm; (4) Tổng hợp giá trị tồn kho, danh sách hàng cận hạn / hết hạn phục vụ xuất báo cáo CSV và in hóa đơn điện tử.",
        size_pt=12,
        align=WD_ALIGN_PARAGRAPH.JUSTIFY,
        space_after=5,
    )

    # Bảng 28 Test Cases gọn chuẩn mực học phần CSDL tại 5.6
    test_rows = [
        ("TC01", "Kết nối CSDL SQL Server & đăng nhập TK hợp lệ", "TAIKHOAN, NHANVIEN", "Trả về đúng HoTen, ChucVu", "Đạt"),
        ("TC02", "Chặn trùng lặp số CCCD và TenTK khi thêm nhân sự", "NHANVIEN, TAIKHOAN", "Phát sinh lỗi UNIQUE", "Đạt"),
        ("TC03", "Ràng buộc GiaBan >= GiaNhap khi thêm/sửa sản phẩm", "SANPHAM", "Chặn nếu GiaBan < GiaNhap", "Đạt"),
        ("TC04", "Chặn giá khuyến mãi >= giá niêm yết (Trigger)", "APDUNG, SANPHAM", "ROLLBACK TRANSACTION", "Đạt"),
        ("TC05", "Tự động trừ tồn kho khi ghi dòng bán POS (Trigger)", "GOM, SANPHAM", "Giảm đúng SoLuongTonKho", "Đạt"),
        ("TC06", "Chặn xuất bán vượt quá tồn kho hiện có", "GOM, SANPHAM", "Báo lỗi & rollback", "Đạt"),
        ("TC07", "Tự động cộng tồn khi lập phiếu nhập kho (Trigger)", "NHAP, SANPHAM", "Tăng đúng tồn & giá nhập", "Đạt"),
        ("TC08", "Tự động trừ tồn khi lập phiếu hủy hàng (Trigger)", "HUY, SANPHAM", "Trừ đúng SoLuongHuy", "Đạt"),
        ("TC09", "Cảnh báo tồn thấp riêng theo từng loại hàng", "CAUHINHKHO, SANPHAM", "Đếm đúng theo NguongTonToiThieu", "Đạt"),
        ("TC10", "Xuất kho theo lô hạn sử dụng gần nhất (FEFO)", "LOHANG, PHANBOLO", "Trừ lô HSD sớm nhất trước", "Đạt"),
        ("TC11", "Ghi sổ biến động kho cho mọi thao tác nhập/bán/hủy", "BIENDONGKHO", "Lưu đủ TonTruoc & TonSau", "Đạt"),
        ("TC12", "Điều chỉnh giá bán hàng loạt & lưu vết đổi giá", "LICHSUGIA, SANPHAM", "Cập nhật giá & lưu lịch sử", "Đạt"),
        ("TC13", "Áp dụng khuyến mãi phạm vi theo loại/thương hiệu", "KHUYENMAIPV, PHAMVIKM", "Tính đúng mức ưu đãi", "Đạt"),
        ("TC14", "Quy đổi tiêu điểm vào hóa đơn có khóa chống trùng", "TAIKHOANDIEM, GIAODICHDIEM", "Trừ điểm đúng 1 lần duy nhất", "Đạt"),
        ("TC15", "Chặn tiêu điểm vượt quá số dư ví hội viên", "TAIKHOANDIEM", "Rollback nếu thiếu điểm", "Đạt"),
        ("TC16", "Lập hóa đơn điện tử kèm địa chỉ/khung giờ & QR", "HOADONDIENTU, THANHTOANDT", "Lưu đầy đủ chứng từ giao & QR", "Đạt"),
        ("TC17", "Đối soát tiền mặt khi chốt ca thu ngân", "CALAMVIEC, HOADON", "Khớp TienKetDauCa & doanh thu", "Đạt"),
        ("TC18", "Xuất báo cáo thống kê doanh thu & tồn kho từ SQL", "VW_DoanhThu, SP_ThongKe", "Đúng số liệu hóa đơn & tồn", "Đạt"),
    ]
    cur_56 = add_para_after(paras[564], "Bảng kiểm thử toàn vẹn Cơ sở dữ liệu và xử lý nghiệp vụ T-SQL (18 kịch bản trọng tâm):", bold=True, size_pt=12, space_before=5, space_after=3)
    clone_table_after(cur_56, dd_template, ["Mã TC", "Nội dung kiểm thử nghiệp vụ & toàn vẹn CSDL", "Bảng tác động", "Kết quả mong đợi", "Trạng thái"], test_rows, col_widths_in=[0.6, 2.35, 1.3, 1.65, 0.6], font_size=10.5)

    # Chương 6
    add_para_after(
        paras[566],
        "Hệ thống quản lý cửa hàng tiện lợi WinMart đã hoàn thiện mô hình Cơ sở dữ liệu gồm 27 bảng chuẩn hóa 3NF/BCNF trên Microsoft SQL Server (15 bảng lõi vận hành trực tiếp và 12 bảng mở rộng quản lý lô hàng FEFO, biến động kho, cấu hình ngưỡng tồn theo loại, khuyến mãi phạm vi, lịch sử giá, ví điểm WinX và hóa đơn điện tử VNPAY QR), kết nối đồng bộ qua Backend Python/FastAPI/pyodbc và Frontend ReactJS.",
        size_pt=12,
        align=WD_ALIGN_PARAGRAPH.JUSTIFY,
        space_after=4,
    )
    add_para_after(
        paras[567],
        "Trong giai đoạn phát triển tiếp theo, hệ thống có thể mở rộng đồng bộ đa chi nhánh trên cùng cụm máy chủ SQL Server phân tán, tích hợp chữ ký số hóa đơn điện tử theo quy định thuế và bổ sung dự báo nhu cầu nhập hàng theo chu kỳ bán hàng từng tuần.",
        size_pt=12,
        align=WD_ALIGN_PARAGRAPH.JUSTIFY,
        space_after=4,
    )

    # Sửa Nhóm 2 & Nhóm 3 Tài liệu tham khảo APA 7th (xóa hoàn toàn Node.js / mssql / dòng "..")
    replace_para_text(
        paras[575],
        "•  Microsoft Learn. (2025). Database Diagrams, Views, Triggers, and Stored Procedures in SQL Server Management Studio. Truy cập tại https://learn.microsoft.com/en-us/sql/relational-databases/",
        size_pt=12,
    )
    replace_para_text(
        paras[576],
        "Nhóm 3: Tài liệu Lập trình Web Python/FastAPI, pyodbc và ReactJS kết nối SQL Server",
        bold=True,
        size_pt=12,
    )
    replace_para_text(
        paras[577],
        "•  Ramírez, S. (2025). FastAPI Documentation – Modern Python Web Framework & Pydantic Validation. Truy cập tại https://fastapi.tiangolo.com/",
        size_pt=12,
    )
    cur_ref = add_para_after(
        paras[577],
        "•  Microsoft Learn. (2025). Python SQL Driver – pyodbc Documentation & Parameterized Queries. Truy cập tại https://learn.microsoft.com/en-us/sql/connect/python/pyodbc/python-sql-driver-pyodbc",
        size_pt=12,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        space_after=4,
    )
    cur_ref = add_para_after(
        cur_ref,
        "•  Meta Platforms, Inc. (2025). React Official Documentation – Thinking in React & Component Architecture. Truy cập tại https://react.dev/",
        size_pt=12,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        space_after=8,
    )

    # Phụ lục A & B
    cur_app = add_para_after(cur_ref, "2. Phụ lục", bold=True, size_pt=13, align=WD_ALIGN_PARAGRAPH.LEFT, space_before=6, space_after=4)
    cur_app = add_para_after(cur_app, "Phụ lục A. Danh sách 27 bảng cơ sở dữ liệu thực tế WinMart (15 bảng lõi + 12 bảng mở rộng) được cài đặt đầy đủ trong tệp script: docs_tieuluan_clean/WinMart_27Tables_ChuanHoa.sql.", size_pt=12, align=WD_ALIGN_PARAGRAPH.JUSTIFY, space_after=4)
    add_para_after(cur_app, "Phụ lục B. Hệ thống 10 câu truy vấn T-SQL nghiệp vụ, 4 Triggers, 5 Views, 5 Stored Procedures dùng TRANSACTION và 8 Indexes tối ưu truy xuất dữ liệu WinMart kèm bộ dữ liệu mẫu kiểm thử.", size_pt=12, align=WD_ALIGN_PARAGRAPH.JUSTIFY, space_after=4)

    doc.save(str(OUT_DOCX))
    print(f"Saved Word document: {OUT_DOCX}")


if __name__ == "__main__":
    main()
