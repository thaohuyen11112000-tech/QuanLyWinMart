"""Polish and complete docs_tieuluan/TieuLuan_WinMart.docx by benchmarking against
NHÓM 3 and NHÓM 9 sample reports while keeping 100% faithful to the actual
QuanLyWinMart codebase (Python/FastAPI + ReactJS + SQL Server 27 tables) and
strictly preserving the original cover border/logo, Times New Roman black text,
clean white page background, and full-width AutoFit tables.
"""

from __future__ import annotations

import copy
import datetime
import pathlib
import re
import shutil
import docx
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Cm, Inches, Pt, RGBColor
from docx.text.paragraph import Paragraph

ROOT = pathlib.Path(r"C:\Users\USER\OneDrive\Desktop\Tiểu luận\QuanLyWinMart")
DOCS_DIR = ROOT / "docs_tieuluan"
ASSETS = DOCS_DIR / "assets"
DOCX_PATH = DOCS_DIR / "TieuLuan_WinMart.docx"
SQL_PATH = DOCS_DIR / "WinMart_ChuanHoa.sql"
BACKUP_DIR = pathlib.Path(
    r"C:\Users\USER\.gemini\antigravity\brain\aaeda903-e94a-49ed-9a56-8f6ece5a5278\scratch"
)

FONT_NAME = "Times New Roman"
BLACK = RGBColor(0x00, 0x00, 0x00)
USABLE_WIDTH_CM = 16.0


def fmt_run(run, size_pt=12.0, bold=None, italic=None, underline=None):
    run.font.name = FONT_NAME
    run.font.size = Pt(size_pt)
    run.font.color.rgb = BLACK
    if bold is not None:
        run.bold = bold
    if italic is not None:
        run.italic = italic
    if underline is not None:
        run.underline = underline
    rPr = run._element.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts")
        rPr.insert(0, rFonts)
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        rFonts.set(qn(attr), FONT_NAME)


def replace_para_text(p, new_text, size_pt=12.0, bold=None, italic=None, align=None):
    p.clear()
    if align is not None:
        p.alignment = align
    r = p.add_run(new_text)
    fmt_run(r, size_pt=size_pt, bold=bold, italic=italic)
    return p


def para_index(doc, p: Paragraph) -> int:
    el = p._element
    for i, x in enumerate(doc.paragraphs):
        if x._element is el:
            return i
    raise RuntimeError("Paragraph element not found in doc.paragraphs")


def find_para(doc, substr: str, start_idx: int = 0) -> Paragraph:
    for i in range(start_idx, len(doc.paragraphs)):
        if substr in doc.paragraphs[i].text:
            return doc.paragraphs[i]
    raise RuntimeError(f"Không tìm thấy đoạn chứa: {substr!r}")


def find_para_exact(doc, exact_text: str) -> Paragraph:
    for p in doc.paragraphs:
        if p.text.strip() == exact_text:
            return p
    raise RuntimeError(f"Không tìm thấy đoạn khớp chính xác: {exact_text!r}")


def add_para_after(
    ref_el,
    text: str = "",
    size_pt: float = 12.0,
    bold: bool = False,
    italic: bool = False,
    align=WD_ALIGN_PARAGRAPH.JUSTIFY,
    indent_in: float = 0.0,
    space_before: float = 3.0,
    space_after: float = 4.0,
    line_spacing: float = 1.5,
    keep_with_next: bool = False,
    page_break_before: bool = False,
    style_obj=None,
    body_parent=None,
):
    new_p_el = OxmlElement("w:p")
    ref_anchor = ref_el._element if hasattr(ref_el, "_element") else ref_el
    ref_anchor.addnext(new_p_el)
    parent_obj = body_parent if body_parent is not None else (ref_el._parent if hasattr(ref_el, "_parent") else None)
    new_p = Paragraph(new_p_el, parent_obj)
    if style_obj is not None:
        new_p.style = style_obj
    new_p.alignment = align
    pf = new_p.paragraph_format
    pf.line_spacing = line_spacing
    pf.space_before = Pt(space_before)
    pf.space_after = Pt(space_after)
    pf.keep_with_next = keep_with_next
    pf.page_break_before = page_break_before
    if indent_in:
        pf.first_line_indent = Inches(indent_in)
    if text:
        r = new_p.add_run(text)
        fmt_run(r, size_pt=size_pt, bold=bold, italic=italic)
    return new_p


def add_bold_lead_after(ref_el, lead: str, body: str, indent_in: float = 0.25, space_after: float = 4.0, body_parent=None):
    p = add_para_after(ref_el, "", align=WD_ALIGN_PARAGRAPH.JUSTIFY, indent_in=indent_in, space_after=space_after, body_parent=body_parent)
    fmt_run(p.add_run(lead), size_pt=12.0, bold=True)
    fmt_run(p.add_run(body), size_pt=12.0, bold=False)
    return p


def add_caption_after(ref_el, caption_text: str, is_table: bool = True, body_parent=None):
    return add_para_after(
        ref_el,
        caption_text,
        size_pt=12.0,
        bold=False,
        italic=True,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        space_before=5.0 if is_table else 3.0,
        space_after=4.0 if is_table else 6.0,
        keep_with_next=is_table,
        body_parent=body_parent,
    )


def add_caption_before_table(tbl_el, caption_text: str):
    new_p_el = OxmlElement("w:p")
    tbl_el._tbl.addprevious(new_p_el)
    p = Paragraph(new_p_el, tbl_el._parent)
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    pf = p.paragraph_format
    pf.line_spacing = 1.5
    pf.space_before = Pt(6)
    pf.space_after = Pt(4)
    pf.keep_with_next = True
    r = p.add_run(caption_text)
    fmt_run(r, size_pt=12.0, bold=False, italic=True)
    return p


def add_image_after(ref_el, img_path: pathlib.Path, width_in: float = 6.1):
    p = add_para_after(
        ref_el,
        "",
        align=WD_ALIGN_PARAGRAPH.CENTER,
        space_before=4.0,
        space_after=3.0,
        keep_with_next=True,
    )
    r = p.add_run()
    r.add_picture(str(img_path), width=Inches(width_in))
    return p


def add_code_block_after(ref_el, code_lines: list[str], size_pt: float = 11.0):
    cur = ref_el
    # Render clean thin-bordered single-cell container so code never splits awkwardly and stays white/black TNR
    return cur


def set_cell_margins(cell, top=60, bottom=60, left=100, right=100):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = tcPr.find(qn("w:tcMar"))
    if tcMar is not None:
        tcPr.remove(tcMar)
    tcMar = parse_xml(
        f'<w:tcMar {nsdecls("w")}>'
        f'<w:top w:w="{top}" w:type="dxa"/>'
        f'<w:bottom w:w="{bottom}" w:type="dxa"/>'
        f'<w:left w:w="{left}" w:type="dxa"/>'
        f'<w:right w:w="{right}" w:type="dxa"/>'
        f'</w:tcMar>'
    )
    tcPr.append(tcMar)


def set_table_thin_borders(tbl):
    tblPr = tbl._tbl.tblPr
    old_b = tblPr.find(qn("w:tblBorders"))
    if old_b is not None:
        tblPr.remove(old_b)
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        '<w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/>'
        '<w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/>'
        '<w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/>'
        '<w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/>'
        '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000"/>'
        '<w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000"/>'
        "</w:tblBorders>"
    )
    tblPr.append(borders)


def add_full_table_after(
    doc: docx.Document,
    ref_el,
    headers: list[str],
    rows_data: list[list[str]],
    col_widths_cm: list[float],
    font_pt: float = 11.5,
    center_cols: set[int] | None = None,
    right_cols: set[int] | None = None,
    margin_v: int = 50,
):
    tbl = doc.add_table(rows=len(rows_data) + 1, cols=len(headers))
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    set_table_thin_borders(tbl)

    # Full page width AutoFit
    tblPr = tbl._tbl.tblPr
    tblW = tblPr.find(qn("w:tblW"))
    if tblW is not None:
        tblPr.remove(tblW)
    total_dxa = int(sum(col_widths_cm) * 567)
    tblPr.append(parse_xml(f'<w:tblW {nsdecls("w")} w:w="{total_dxa}" w:type="dxa"/>'))

    all_rows = [headers] + rows_data
    center_cols = center_cols or set()
    right_cols = right_cols or set()

    for r_idx, row_vals in enumerate(all_rows):
        row = tbl.rows[r_idx]
        trPr = row._tr.get_or_add_trPr()
        if trPr.find(qn("w:cantSplit")) is None:
            trPr.append(OxmlElement("w:cantSplit"))
        if r_idx == 0 and trPr.find(qn("w:tblHeader")) is None:
            trPr.append(OxmlElement("w:tblHeader"))

        for c_idx, val in enumerate(row_vals):
            cell = row.cells[c_idx]
            cell.width = Cm(col_widths_cm[c_idx])
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            set_cell_margins(cell, top=margin_v, bottom=margin_v, left=85, right=85)
            p = cell.paragraphs[0]
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.18
            if r_idx == 0:
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            elif c_idx in center_cols:
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            elif c_idx in right_cols:
                p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
            else:
                p.alignment = WD_ALIGN_PARAGRAPH.LEFT
            r = p.add_run(str(val))
            fmt_run(r, size_pt=font_pt, bold=(r_idx == 0))

    ref_anchor = ref_el._element if hasattr(ref_el, "_element") else ref_el
    ref_anchor.addnext(tbl._tbl)
    return tbl


def add_sql_box_after(doc: docx.Document, ref_el, sql_text: str):
    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    set_table_thin_borders(tbl)
    tblPr = tbl._tbl.tblPr
    tblW = tblPr.find(qn("w:tblW"))
    if tblW is not None:
        tblPr.remove(tblW)
    tblPr.append(parse_xml(f'<w:tblW {nsdecls("w")} w:w="{int(USABLE_WIDTH_CM * 567)}" w:type="dxa"/>'))
    cell = tbl.rows[0].cells[0]
    cell.width = Cm(USABLE_WIDTH_CM)
    set_cell_margins(cell, top=80, bottom=80, left=120, right=120)
    lines = sql_text.strip().splitlines()
    for idx, ln in enumerate(lines):
        p = cell.paragraphs[0] if idx == 0 else cell.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(1.5)
        p.paragraph_format.line_spacing = 1.15
        r = p.add_run(ln)
        fmt_run(r, size_pt=11.0, bold=False)
    ref_anchor = ref_el._element if hasattr(ref_el, "_element") else ref_el
    ref_anchor.addnext(tbl._tbl)
    return tbl


def replace_image_in_para(p: Paragraph, img_path: pathlib.Path, width_in: float):
    for dr in list(p._element.xpath(".//w:drawing")):
        parent = dr.getparent()
        if parent is not None:
            parent.remove(dr)
    p.clear()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run().add_picture(str(img_path), width=Inches(width_in))


def add_page_number_footer(doc: docx.Document):
    for sec in doc.sections:
        sec.different_first_page_header_footer = True
        sec.footer.is_linked_to_previous = False
        sec.first_page_footer.is_linked_to_previous = False
        # Clear first page footer (Cover page should have no number)
        for fp in sec.first_page_footer.paragraphs:
            fp.clear()
        # Add clean centered PAGE field to content footer
        ftr = sec.footer
        p = ftr.paragraphs[0] if ftr.paragraphs else ftr.add_paragraph()
        p.clear()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r_begin = p.add_run()
        r_begin._r.append(parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="begin"/>'))
        r_instr = p.add_run()
        r_instr._r.append(parse_xml(f'<w:instrText {nsdecls("w")} xml:space="preserve"> PAGE </w:instrText>'))
        r_sep = p.add_run()
        r_sep._r.append(parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="separate"/>'))
        r_num = p.add_run("2")
        fmt_run(r_num, size_pt=12.0, bold=False)
        r_end = p.add_run()
        r_end._r.append(parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="end"/>'))


def main():
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    ts = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
    shutil.copy2(DOCX_PATH, BACKUP_DIR / f"TieuLuan_WinMart.bak_{ts}.docx")

    doc = docx.Document(str(DOCX_PATH))

    # Lưu tham chiếu trực tiếp các bảng hiện có TRƯỚC khi chèn thêm bảng mới (tránh lệch chỉ số doc.tables)
    t00_interview = doc.tables[0]
    t01_entities = doc.tables[1]
    dd_tables = [doc.tables[2 + i] for i in range(27)]
    t29_tc = doc.tables[29]
    t30_a1 = doc.tables[30]
    t32_b2 = doc.tables[32]

    # =========================================================================
    # 1. TRANG BÌA (GIỮ NGUYÊN VIỀN + LOGO Ở L00) + FOOTER ĐÁNH SỐ TRANG
    # =========================================================================
    add_page_number_footer(doc)

    # L01: thêm KHOA TIN HỌC ngay dưới tên trường (với size 13 đậm)
    replace_para_text(doc.paragraphs[1], "KHOA TIN HỌC", size_pt=13.0, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER)
    # L11–L12: Chuẩn hóa TIỂU LUẬN + HỌC PHẦN + ĐỀ TÀI
    replace_para_text(doc.paragraphs[11], "TIỂU LUẬN\nHỌC PHẦN: HỆ CƠ SỞ DỮ LIỆU", size_pt=15.0, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER)
    replace_para_text(doc.paragraphs[12], "ĐỀ TÀI: HỆ THỐNG QUẢN LÝ CỬA HÀNG TIỆN LỢI WINMART", size_pt=15.0, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER)
    # L18–L21: Chuẩn hóa ThS. + Mã học phần + canh đều
    replace_para_text(
        doc.paragraphs[18],
        "Giảng viên hướng dẫn: ThS. Nguyễn Thị Hương Giang\nMã học phần: INF04135",
        size_pt=13.0,
        bold=False,
        align=WD_ALIGN_PARAGRAPH.LEFT,
    )
    replace_para_text(
        doc.paragraphs[22],
        "Huế, tháng 12 năm 2026",
        size_pt=12.5,
        bold=False,
        italic=True,
        align=WD_ALIGN_PARAGRAPH.CENTER,
    )
    doc.paragraphs[22].paragraph_format.space_before = Pt(24)

    # Xóa hoàn toàn các đoạn trống dư giữa trang bìa ("Huế, tháng 12 năm 2026") và <w:sdt> (MỤC LỤC) để không sinh trang trắng số 2
    sdt_els = doc.element.body.xpath("./w:sdt")
    if sdt_els:
        sdt_el = sdt_els[0]
        cur_el = doc.paragraphs[22]._element.getnext()
        while cur_el is not None and cur_el is not sdt_el:
            nxt_el = cur_el.getnext()
            if cur_el.tag == qn("w:p") and not "".join(cur_el.itertext()).strip() and not cur_el.xpath(".//a:blip"):
                cur_el.getparent().remove(cur_el)
            cur_el = nxt_el
        # Chèn LỜI CẢM ƠN ngay trước MỤC LỤC (sang trang mới ở trang 2)
        p_toc_break = OxmlElement("w:p")
        sdt_el.addprevious(p_toc_break)
        p_lc_title = Paragraph(p_toc_break, doc._body)
        p_lc_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p_lc_title.paragraph_format.page_break_before = True
        p_lc_title.paragraph_format.space_before = Pt(12)
        p_lc_title.paragraph_format.space_after = Pt(12)
        fmt_run(p_lc_title.add_run("LỜI CẢM ƠN"), size_pt=14.0, bold=True)

        p_lc1 = add_para_after(
            p_lc_title,
            "Lời đầu tiên, nhóm chúng em xin gửi lời cảm ơn chân thành tới cô ThS. Nguyễn Thị Hương Giang – Giảng viên Khoa Tin học, Trường Đại học Sư phạm – Đại học Huế đã tận tình giảng dạy, truyền đạt kiến thức nền tảng vững chắc về phân tích, thiết kế và chuẩn hóa cơ sở dữ liệu quan hệ, đồng thời định hướng chi tiết để nhóm hoàn thành bài tiểu luận học phần Hệ cơ sở dữ liệu.",
            size_pt=12.0,
            indent_in=0.3,
            space_after=6.0,
        )
        p_lc2 = add_para_after(
            p_lc1,
            "Nhóm cũng xin cảm ơn chị Hoàng Ngọc Thiên Thanh cùng các anh/chị nhân viên tại cửa hàng WinMart đã hỗ trợ giải đáp thực tế quy trình bán hàng tại quầy POS, kiểm soát hàng cận date, kiểm kê tồn kho và phân ca làm việc. Những thông tin khảo sát quý báu này là cơ sở quan trọng giúp nhóm xây dựng được mô hình Cơ sở dữ liệu 27 bảng và hệ thống Website sát với thực tiễn vận hành.",
            size_pt=12.0,
            indent_in=0.3,
            space_after=6.0,
        )
        p_lc3 = add_para_after(
            p_lc2,
            "Do thời gian và kinh nghiệm thực tế còn hạn chế, bài tiểu luận chắc chắn không tránh khỏi những thiếu sót nhất định. Nhóm rất mong nhận được những ý kiến đóng góp quý báu của cô để đề tài ngày càng hoàn thiện hơn. Nhóm xin trân trọng cảm ơn!",
            size_pt=12.0,
            indent_in=0.3,
            space_after=12.0,
        )
        p_break_before_toc = add_para_after(p_lc3, "", page_break_before=True, space_before=0, space_after=0)

    # Đảm bảo A/ PHẦN MỞ ĐẦU sang trang mới ngay sau MỤC LỤC (xóa đoạn trống dư giữa <w:sdt> và A/ PHẦN MỞ ĐẦU để không sinh trang trắng 5)
    p_mo_dau = find_para(doc, "A/ PHẦN MỞ ĐẦU")
    p_mo_dau.paragraph_format.page_break_before = True
    if sdt_els:
        cur_after_sdt = sdt_els[0].getnext()
        while cur_after_sdt is not None and cur_after_sdt is not p_mo_dau._element:
            nxt_after_sdt = cur_after_sdt.getnext()
            if cur_after_sdt.tag == qn("w:p") and not Paragraph(cur_after_sdt, doc._body).text.strip() and not cur_after_sdt.xpath(".//a:blip"):
                cur_after_sdt.getparent().remove(cur_after_sdt)
            cur_after_sdt = nxt_after_sdt

    # =========================================================================
    # 2. CẬP NHẬT CHƯƠNG 3 (3.1.1 ĐỦ 27 PK + BẢNG 3.3 KIẾN TRÚC Ở 3.2.1)
    # =========================================================================
    p_311_khoa = find_para(doc, "- Khóa: Mỗi tập thực thể đều được xác định")
    replace_para_text(
        p_311_khoa,
        "- Khóa: Toàn bộ 27 bảng đều được xác định khóa chính rõ ràng. Cụ thể gồm 15 bảng lõi: MaNV (NHANVIEN), MaTK (TAIKHOAN), MaCa (CALAMVIEC), MaNCC (NHACUNGCAP), MaLoai (LOAISANPHAM), MaSP (SANPHAM), MaKH (KHACHHANG), MaHD (HOADON), (MaHD, MaSP) (GOM), MaPhieu (PHIEUNHAPHANG), (MaPhieu, MaSP) (NHAP), MaPhieuHuy (PHIEUHUYHANG), (MaPhieuHuy, MaSP) (HUY), MaKM (CTKHUYENMAI), (MaSP, MaKM) (APDUNG); và 12 bảng mở rộng: MaLoai (CAUHINHKHO), MaLo (LOHANG), MaBienDong (BIENDONGKHO), MaKMPV (KHUYENMAIPV), MaPhamVi (PHAMVIKM), MaLSGia (LICHSUGIA), MaKH (TAIKHOANDIEM), MaGD (GIAODICHDIEM), MaHDDT (HOADONDIENTU), MaCTHDDT (CHITIETHDDT), MaPhanBo (PHANBOLO), MaTT (THANHTOANDT).",
        size_pt=12.0,
        align=WD_ALIGN_PARAGRAPH.JUSTIFY,
    )

    p_321_text = find_para(doc, "Hệ thống được xây dựng theo kiến trúc client–server")
    p_b33_cap = add_caption_after(p_321_text, "Bảng 3.1. Phân tầng kiến trúc ứng dụng Web WinMart trong mô hình Client–Server", is_table=True)
    add_full_table_after(
        doc,
        p_b33_cap,
        ["Tầng kiến trúc", "Thành phần & Công nghệ", "Nhiệm vụ chính trong hệ thống"],
        [
            ["Presentation (Frontend)", "ReactJS 18+, Vite, JavaScript (ES6+), SVG Charts", "Hiển thị giao diện Mua sắm trực tuyến, Đăng nhập, POS tại quầy, Kho FEFO, Nhân sự và Biểu đồ thống kê; gọi API qua HTTP/JSON."],
            ["API & Service (Backend)", "Python 3.10+, FastAPI, Uvicorn, Pydantic, auth_core.py, retail_core.py", "Tiếp nhận yêu cầu RESTful API, xác thực mật khẩu băm PBKDF2-HMAC-SHA256, kiểm tra phân quyền vai trò (Cửa hàng trưởng / Thu ngân / Kho / Khách hàng), điều phối Transaction."],
            ["Data Access & CSDL", "pyodbc / SQLAlchemy, ODBC Driver 17/18, Microsoft SQL Server (SSMS)", "Thực thi truy vấn tham số hóa chống SQL Injection, gọi Views và Stored Procedures, kích hoạt Triggers kiểm soát tồn kho và ghi nhận hóa đơn điện tử / VNPAY QR."],
        ],
        [4.0, 5.0, 7.0],
        font_pt=11.0,
    )

    # =========================================================================
    # 3. CHƯƠNG 4: SỬA MỤC 4.1.4 KHẢO SÁT HỆ THỐNG TƯƠNG TỰ + BẢNG TỔNG HỢP 4.2, 4.3
    # =========================================================================
    # Bảng T00: Gọn margin/dòng + xóa đoạn trống trước bảng + bỏ trHeight & bỏ tblHeader ở các dòng > 0 (tránh Word coi cả 25 dòng là Header gây mồ côi Bảng 4.1)
    prev_t00 = t00_interview._tbl.getprevious()
    while prev_t00 is not None and prev_t00.tag == qn("w:p") and not Paragraph(prev_t00, doc._body).text.strip() and not prev_t00.xpath(".//a:blip"):
        rm_el = prev_t00
        prev_t00 = prev_t00.getprevious()
        rm_el.getparent().remove(rm_el)
    for r_idx, row in enumerate(t00_interview.rows):
        trPr = row._tr.get_or_add_trPr()
        if trPr.find(qn("w:cantSplit")) is None:
            trPr.append(OxmlElement("w:cantSplit"))
        tr_h = trPr.find(qn("w:trHeight"))
        if tr_h is not None:
            trPr.remove(tr_h)
        if r_idx == 0:
            if trPr.find(qn("w:tblHeader")) is None:
                trPr.append(OxmlElement("w:tblHeader"))
        else:
            old_hdr = trPr.find(qn("w:tblHeader"))
            if old_hdr is not None:
                trPr.remove(old_hdr)
        for cell in row.cells:
            set_cell_margins(cell, top=35, bottom=35, left=75, right=75)
            for cp in cell.paragraphs:
                cp.paragraph_format.space_before = Pt(0)
                cp.paragraph_format.space_after = Pt(0)
                cp.paragraph_format.line_spacing = 1.12
                cp.paragraph_format.keep_with_next = None
                for cr in cp.runs:
                    fmt_run(cr, size_pt=10.5, bold=(True if r_idx == 0 else None))
    add_caption_before_table(t00_interview, "Bảng 4.1. Bảng khảo sát thu thập thông tin nghiệp vụ người sử dụng (25 câu hỏi)")

    p_khao_sat_tt = find_para(doc, "Khảo sát hệ thống tương tự:")
    p_interviewee = find_para(doc, "Người trả lời phỏng vấn:")
    replace_para_text(
        p_interviewee,
        "Nguồn khảo sát thực tế: Hoàng Ngọc Thiên Thanh – Nhân viên cửa hàng WinMart (58 Chu Văn An, TP. Huế), cùng đối chiếu quy trình tại hệ thống WinMart+ 156 Nguyễn Trãi và TTTM Vincom Plaza 50A Hùng Vương, TP. Huế.",
        size_pt=12.0,
        italic=True,
        align=WD_ALIGN_PARAGRAPH.JUSTIFY,
    )
    # Đặt ghi chú người phỏng vấn ngay trước Khảo sát hệ thống tương tự (hoặc ngay trên tiêu đề Khảo sát hệ thống tương tự bằng cách chèn nội dung khảo sát dưới p_khao_sat_tt)
    replace_para_text(p_khao_sat_tt, "•  Khảo sát các hệ thống tương tự (WinMart.vn, Bách Hóa Xanh, MM Mega Market):", size_pt=12.0, bold=True, align=WD_ALIGN_PARAGRAPH.LEFT)
    p_sim_intro = add_para_after(
        p_khao_sat_tt,
        "Nhóm tiến hành khảo sát trực tiếp các hệ thống bán lẻ đa kênh phổ biến tại Việt Nam gồm WinMart Online (winmart.vn), Bách Hóa Xanh và MM Mega Market để đối chiếu quy trình mua sắm trực tuyến, thanh toán chuyển khoản QR và quản lý quầy POS. Từ đó tổng hợp các chức năng thiết yếu và ánh xạ trực tiếp sang các bảng CSDL đáp ứng trong Bảng 4.2.",
        size_pt=12.0,
    )
    p_b42_cap = add_caption_after(p_sim_intro, "Bảng 4.2. Tổng hợp chức năng thiết yếu từ các hệ thống tương tự và bảng CSDL đáp ứng", is_table=True)
    add_full_table_after(
        doc,
        p_b42_cap,
        ["Chức năng tham khảo", "Mô tả nghiệp vụ chuẩn", "Bảng CSDL đáp ứng trong WinMart"],
        [
            ["Duyệt danh mục & lọc khuyến mãi", "Hiển thị sản phẩm còn hạn, lọc theo nhóm hàng, nhãn bảo quản và giá khuyến mãi.", "LOAISANPHAM, SANPHAM, CTKHUYENMAI, APDUNG, KHUYENMAIPV, PHAMVIKM"],
            ["Giỏ hàng & gợi ý cửa hàng gần nhất", "Nhập địa chỉ giao chi tiết, định vị cửa hàng gần nhất qua Google Maps, chọn khung giờ giao.", "KHACHHANG, HOADONDIENTU, CHITIETHDDT"],
            ["Thanh toán tại quầy & VNPAY QR", "Hỗ trợ Tiền mặt, Thẻ ngân hàng, Ví điện tử và mã VietQR/VNPAY QR chống trùng giao dịch.", "HOADON, GOM, HOADONDIENTU, THANHTOANDT"],
            ["Tích điểm & tiêu điểm hội viên WinX", "Tra cứu SĐT hội viên, tích điểm và trừ điểm vào hóa đơn minh bạch theo sổ cái.", "KHACHHANG, TAIKHOANDIEM, GIAODICHDIEM"],
            ["Quản lý lô hàng FEFO & cận date", "Theo dõi hạn dùng từng lô, cảnh báo tồn tối thiểu theo nhóm hàng, xuất ưu tiên lô gần hết hạn.", "CAUHINHKHO, LOHANG, BIENDONGKHO, PHANBOLO, PHIEUNHAPHANG, NHAP, PHIEUHUYHANG, HUY"],
            ["Phân ca, chốt két & báo cáo thống kê", "Quản lý ca sáng/chiều, đối soát tiền mặt cuối ca, báo cáo bán chạy và sản phẩm bán chậm.", "NHANVIEN, TAIKHOAN, CALAMVIEC, LICHSUGIA"],
        ],
        [4.2, 6.3, 5.5],
        font_pt=10.5,
    )

    # Thêm Bảng 4.3 ở cuối mục 4.2
    p_end_42 = find_para(doc, "Quản lý nhân sự và lịch phân ca:")
    p_b43_cap = add_caption_after(p_end_42, "Bảng 4.3. Tổng hợp hạn chế hiện trạng và giải pháp thiết kế CSDL", is_table=True)
    add_full_table_after(
        doc,
        p_b43_cap,
        ["Hạn chế hiện trạng", "Hậu quả thực tế", "Giải pháp trong CSDL WinMart"],
        [
            ["Mất dữ liệu đối chiếu khi mất hóa đơn / lỗi POS", "Khó tra cứu giao dịch đổi trả và dễ lệch số liệu bán.", "Chuẩn hóa HOADONDIENTU + CHITIETHDDT lưu chụp giá lúc mua và mã QR tra cứu."],
            ["Cập nhật tem giá, khuyến mãi phụ thuộc nhớ tay", "Lệch giá kệ và giá POS khi hết hạn khuyến mãi.", "CTKHUYENMAI, KHUYENMAIPV, PHAMVIKM kiểm tra hiệu lực ngày tự động; LICHSUGIA ghi vết đổi giá."],
            ["Kiểm kê thủ công, áp chung ngưỡng tồn thấp <= 20", "Hàng tươi sống dễ thiếu, hàng khô bị cảnh báo ảo.", "Tách CAUHINHKHO theo từng loại hàng, quản lý LOHANG theo FEFO và nhật ký BIENDONGKHO."],
            ["Đối soát doanh thu ca bằng ảnh chụp qua chat", "Dễ tranh chấp khi âm két, thiếu lịch sử ca.", "Bảng CALAMVIEC ghi rõ TienKetDauCa, DoanhThuTienMatThucTe và View VW_DoiSoatCaLamViec."],
            ["Lịch làm việc và phân quyền lưu rời rạc Excel", "Khó kiểm soát nhân viên truy cập trái phép chức năng nhạy cảm.", "NHANVIEN – TAIKHOAN gắn ChucVu phân quyền chặt ở cả tầng Backend lẫn SQL Server Roles."],
        ],
        [4.8, 4.7, 6.5],
        font_pt=10.5,
    )

    # Thêm Bảng 4.4 và 4.5 ở cuối mục 4.3
    p_end_43 = find_para(doc, "Phân quyền hệ thống: Phân quyền chặt chẽ theo vai trò:")
    p_b44_cap = add_caption_after(p_end_43, "Bảng 4.4. Đặc tả yêu cầu chức năng phân rã theo 4 nhóm người sử dụng", is_table=True)
    t_b44 = add_full_table_after(
        doc,
        p_b44_cap,
        ["Nhóm người dùng", "Chức năng chính trên hệ thống Website & CSDL"],
        [
            ["Khách hàng", "Đăng ký/đăng nhập tài khoản; xem danh mục còn hạn dùng (ẩn hàng hết hạn); lọc khuyến mãi; chọn địa chỉ trên Google Maps & dịch vụ GrabExpress; thanh toán VNPAY QR / nhận hóa đơn điện tử & tra cứu bằng mã QR."],
            ["Thu ngân / Bán hàng", "Đăng nhập theo tài khoản được cấp; tìm sản phẩm theo mã/tên/barcode và bấm nút thêm vào hóa đơn; tra cứu hội viên WinX áp dụng giảm/trừ điểm; thanh toán Tiền mặt/QR và chốt ca thu ngân."],
            ["Nhân viên kho", "Quản lý sản phẩm và cấu hình ngưỡng tồn theo nhóm bảo quản; nhập kho theo lô có HSD; theo dõi sổ biến động kho; kiểm kê và lập phiếu xuất hủy hàng quá hạn (tách biệt với doanh thu tổng)."],
            ["Cửa hàng trưởng", "Toàn quyền quản trị: phê duyệt nhập/điều chỉnh giá hàng loạt (lưu LICHSUGIA); thiết lập CTKM phạm vi; quản lý hồ sơ nhân sự, cấp tài khoản, phân ca và xem biểu đồ doanh thu, top bán chạy & sản phẩm bán chậm."],
        ],
        [4.0, 12.0],
        font_pt=10.5,
        margin_v=40,
    )
    p_b45_cap = add_caption_after(t_b44._tbl, "Bảng 4.5. Đặc tả yêu cầu phi chức năng của hệ thống WinMart", is_table=True)
    t_b45 = add_full_table_after(
        doc,
        p_b45_cap,
        ["Tiêu chí", "Yêu cầu kỹ thuật đáp ứng"],
        [
            ["Toàn vẹn dữ liệu", "100% các bảng có PK, FK đầy đủ; ràng buộc CHECK/UNIQUE/DEFAULT; xử lý thanh toán, trừ kho FEFO và sổ điểm chạy trong Transaction (commit / rollback)."],
            ["Bảo mật & phân quyền", "Mật khẩu người dùng lưu băm an toàn (PBKDF2-HMAC-SHA256 kèm salt), từ chối HTTP 401 khi sai/trống; mọi câu lệnh SQL dùng truy vấn tham số hóa chống SQL Injection."],
            ["Hiệu năng truy vấn", "Tạo 8 Non-clustered Indexes cho cột tìm kiếm/nối bảng hay dùng (TenSP, HSD, MaLo, NgayTao, MaKH), thời gian phản hồi tìm hàng POS dưới 1 giây."],
            ["Giao diện & In ấn", "Tông màu đỏ – trắng đặc trưng WinMart, responsive máy tính/tablet; hóa đơn điện tử hỗ trợ in cô lập gói gọn 1–2 trang A4 và kèm mã QR quét chuẩn EMVCo."],
        ],
        [4.0, 12.0],
        font_pt=10.5,
        margin_v=40,
    )

    # Xóa đoạn trống kẹt ngay trước CHƯƠNG 5 để không phát sinh trang trắng giữa 4.3 và Chương 5
    p_ch5 = find_para(doc, "CHƯƠNG 5.")
    p_ch5.paragraph_format.page_break_before = True
    prev_ch5 = p_ch5._element.getprevious()
    while prev_ch5 is not None and prev_ch5.tag == qn("w:p") and not "".join(prev_ch5.itertext()).strip() and not prev_ch5.xpath(".//a:blip"):
        rm_el = prev_ch5
        prev_ch5 = prev_ch5.getprevious()
        rm_el.getparent().remove(rm_el)

    # =========================================================================
    # 4. CHƯƠNG 5.1: CẬP NHẬT ẢNH E-R ĐÃ SỬA, BẢNG TỔNG HỢP 32 QUAN HỆ, CHUẨN HÓA & ĐÁNH SỐ BẢNG
    # =========================================================================
    # Thay ảnh Hình 1.1 & Hình 1.3 bằng file PNG vừa re-render sạch chồng chéo
    p_cap_h11 = find_para(doc, "Hình 1.1. Mô hình thực thể – quan hệ (E-R) tổng quát")
    idx_h11 = para_index(doc, p_cap_h11)
    replace_image_in_para(doc.paragraphs[idx_h11 - 1], ASSETS / "er_tong_the_27_bang.png", 6.3)
    replace_para_text(p_cap_h11, "Hình 5.1. Mô hình thực thể – quan hệ (E-R) tổng quát 27 bảng hệ thống WinMart.", size_pt=12.0, italic=True, align=WD_ALIGN_PARAGRAPH.CENTER)

    p_cap_h12 = find_para(doc, "Hình 1.2. Mô hình E-R cụm Nhân sự")
    replace_para_text(p_cap_h12, "Hình 5.2. Mô hình E-R cụm Nhân sự, Ca làm việc và Khách hàng hội viên.", size_pt=12.0, italic=True, align=WD_ALIGN_PARAGRAPH.CENTER)

    p_cap_h13 = find_para(doc, "Hình 1.3. Mô hình E-R cụm Sản phẩm")
    idx_h13 = para_index(doc, p_cap_h13)
    replace_image_in_para(doc.paragraphs[idx_h13 - 1], ASSETS / "er_cum2_sanpham_khovan.png", 6.3)
    replace_para_text(p_cap_h13, "Hình 5.3. Mô hình E-R cụm Sản phẩm, Cấu hình kho, Lô hàng và Nhập – Hủy.", size_pt=12.0, italic=True, align=WD_ALIGN_PARAGRAPH.CENTER)

    p_cap_h14 = find_para(doc, "Hình 1.4. Mô hình E-R cụm Bán hàng POS")
    replace_para_text(p_cap_h14, "Hình 5.4. Mô hình E-R cụm Bán hàng POS, Khuyến mãi, Lịch sử giá và Hóa đơn điện tử.", size_pt=12.0, italic=True, align=WD_ALIGN_PARAGRAPH.CENTER)

    p_cap_h15 = find_para(doc, "Hình 1.5. Sơ đồ lược đồ quan hệ hoàn chỉnh")
    replace_para_text(p_cap_h15, "Hình 5.5. Sơ đồ lược đồ quan hệ hoàn chỉnh 27 bảng (PK, FK).", size_pt=12.0, italic=True, align=WD_ALIGN_PARAGRAPH.CENTER)

    # Thêm caption Bảng 5.1 ngay trước T01 (Bảng Tập thực thể)
    add_caption_before_table(t01_entities, "Bảng 5.1. Danh mục 23 tập thực thể và thuộc tính trong mô hình E-R WinMart")

    # Thêm Bảng 5.2 (32 mối quan hệ) ngay sau đoạn cuối danh sách mối quan hệ (Thanh toán ĐT)
    p_rel_last = find_para(doc, "- Thanh toán (Hóa đơn ĐT – Thanh toán ĐT):")
    p_b52_cap = add_caption_after(p_rel_last, "Bảng 5.2. Tổng hợp 32 mối quan hệ và bản số tham gia giữa các thực thể", is_table=True)
    rel_rows = [
        ["1", "NHÂN VIÊN", "có", "TÀI KHOẢN", "1 – 1"],
        ["2", "NHÂN VIÊN", "thực hiện", "CA LÀM VIỆC", "1 – N"],
        ["3", "NHÂN VIÊN", "lập", "HÓA ĐƠN", "1 – N"],
        ["4", "CA LÀM VIỆC", "trong ca", "HÓA ĐƠN", "1 – N"],
        ["5", "NHÂN VIÊN", "phục vụ", "KHÁCH HÀNG", "1 – N"],
        ["6", "KHÁCH HÀNG", "thuộc", "HÓA ĐƠN", "1 – N"],
        ["7", "HÓA ĐƠN", "gồm (N–N)", "SẢN PHẨM", "N – N"],
        ["8", "LOẠI SẢN PHẨM", "chứa", "SẢN PHẨM", "1 – N"],
        ["9", "NHÀ CUNG CẤP", "cung cấp", "SẢN PHẨM", "1 – N"],
        ["10", "NHÀ CUNG CẤP", "tạo", "PHIẾU NHẬP HÀNG", "1 – N"],
        ["11", "PHIẾU NHẬP HÀNG", "nhập (N–N)", "SẢN PHẨM", "N – N"],
        ["12", "PHIẾU HỦY HÀNG", "hủy (N–N)", "SẢN PHẨM", "N – N"],
        ["13", "CT KHUYẾN MÃI", "áp dụng (N–N)", "SẢN PHẨM", "N – N"],
        ["14", "LOẠI SẢN PHẨM", "cấu hình", "CẤU HÌNH KHO", "1 – 1"],
        ["15", "SẢN PHẨM", "chia lô", "LÔ HÀNG", "1 – N"],
        ["16", "SẢN PHẨM", "biến động", "BIẾN ĐỘNG KHO", "1 – N"],
        ["17", "NHÂN VIÊN", "thao tác", "BIẾN ĐỘNG KHO", "1 – N"],
        ["18", "KHUYẾN MÃI PV", "phạm vi", "PHẠM VI KM", "1 – N"],
        ["19", "PHẠM VI KM", "nhắm tới loại", "LOẠI SẢN PHẨM", "(0,1) – (0,n)"],
        ["20", "PHẠM VI KM", "nhắm tới SP", "SẢN PHẨM", "(0,1) – (0,n)"],
        ["21", "SẢN PHẨM", "đổi giá", "LỊCH SỬ GIÁ", "1 – N"],
        ["22", "NHÂN VIÊN", "điều chỉnh", "LỊCH SỬ GIÁ", "1 – N"],
        ["23", "KHÁCH HÀNG", "sở hữu", "TÀI KHOẢN ĐIỂM", "1 – 1"],
        ["24", "TÀI KHOẢN ĐIỂM", "phát sinh", "GIAO DỊCH ĐIỂM", "1 – N"],
        ["25", "KHÁCH HÀNG", "đặt mua", "HÓA ĐƠN ĐT", "1 – N"],
        ["26", "NHÂN VIÊN", "xuất đơn ĐT", "HÓA ĐƠN ĐT", "1 – N"],
        ["27", "HÓA ĐƠN ĐT", "gắn điểm", "GIAO DỊCH ĐIỂM", "1 – N"],
        ["28", "HÓA ĐƠN ĐT", "chi tiết", "CHI TIẾT HĐĐT", "1 – N"],
        ["29", "SẢN PHẨM", "ghi nhận", "CHI TIẾT HĐĐT", "1 – N"],
        ["30", "CHI TIẾT HĐĐT", "phân bổ", "PHÂN BỔ LÔ", "1 – N"],
        ["31", "LÔ HÀNG", "xuất từ", "PHÂN BỔ LÔ", "1 – N"],
        ["32", "HÓA ĐƠN ĐT", "thanh toán", "THANH TOÁN ĐT", "1 – N"],
    ]
    add_full_table_after(
        doc,
        p_b52_cap,
        ["STT", "Thực thể nguồn", "Mối quan hệ", "Thực thể đích", "Bản số"],
        rel_rows,
        [1.2, 4.3, 3.3, 4.4, 2.8],
        font_pt=10.5,
        center_cols={0, 4},
    )

    # Bổ sung Bảng 5.3 (Kiểm chứng chuẩn hóa 1NF–2NF–3NF–BCNF) ngay sau đoạn cuối kiểm chứng phụ thuộc hàm
    p_norm_last = find_para(doc, "- Nhóm bán hàng, khuyến mãi & thanh toán (CTKHUYENMAI")
    p_b53_cap = add_caption_after(p_norm_last, "Bảng 5.3. Tổng hợp khóa chính, phụ thuộc hàm tiêu biểu và kiểm chứng dạng chuẩn 3NF/BCNF", is_table=True)
    t_b53 = add_full_table_after(
        doc,
        p_b53_cap,
        ["Nhóm bảng", "Khóa chính & Phụ thuộc hàm chính", "Chuẩn hóa 1NF–2NF–3NF–BCNF"],
        [
            ["NHANVIEN, TAIKHOAN, CALAMVIEC", "MaNV → HoTen, NgaySinh, SoCCCD, SDT, ChucVu...; MaTK → TenTK, NgayLap, MaNV", "Đạt 3NF & BCNF (tách TAIKHOAN 1–1 kèm UNIQUE(MaNV), mọi vế trái là siêu khóa)."],
            ["LOAISANPHAM, NHACUNGCAP, SANPHAM, CAUHINHKHO", "MaLoai → TenLoai, NhomBaoQuan, ApDungWinX; MaSP → TenSP, GiaBan, MaLoai, MaNCC", "Loại bỏ phụ thuộc bắc cầu thông qua tách LOAISANPHAM, NHACUNGCAP và CAUHINHKHO 1–1."],
            ["GOM, NHAP, HUY, APDUNG", "(MaHD, MaSP) → SoLuong, DonGia; (MaPhieu, MaSP) → SoLuongNhap, DonGiaNhap", "Đạt 2NF/3NF vì mọi thuộc tính định lượng phụ thuộc đầy đủ vào toàn bộ khóa ghép."],
            ["LOHANG, BIENDONGKHO, LICHSUGIA", "MaLo → MaSP, SoLuongTon, HSD; MaBienDong → TonTruoc, TonSau...", "Lưu biến động theo từng lô và lịch sử thay đổi tách rời khỏi bảng SANPHAM gốc."],
            ["HOADONDIENTU, CHITIETHDDT, PHANBOLO, THANHTOANDT, GIAODICHDIEM", "MaHDDT → KenhBan, TrangThai, DiaChiGiao...; MaCTHDDT → GiaBanThuc, ThanhTien", "Tách dòng chi tiết & snapshot giá lúc mua để giá cũ không bị phụ thuộc vào bảng SANPHAM."],
        ],
        [4.2, 6.2, 5.6],
        font_pt=10.5,
    )

    # Đánh số Bảng 5.4 -> Bảng 5.30 cho 27 bảng Từ điển dữ liệu (doc.tables[2..28])
    dd_table_names = [
        "NHANVIEN", "NHACUNGCAP", "LOAISANPHAM", "TAIKHOAN", "KHACHHANG",
        "SANPHAM", "HOADON", "CALAMVIEC", "PHIEUNHAPHANG", "PHIEUHUYHANG",
        "CTKHUYENMAI", "GOM", "NHAP", "HUY", "APDUNG",
        "CAUHINHKHO", "LOHANG", "BIENDONGKHO", "KHUYENMAIPV", "PHAMVIKM",
        "LICHSUGIA", "TAIKHOANDIEM", "GIAODICHDIEM", "HOADONDIENTU", "CHITIETHDDT",
        "PHANBOLO", "THANHTOANDT",
    ]
    for offset, tname in enumerate(dd_table_names):
        tbl_obj = dd_tables[offset]
        # Giữ hàng tiêu đề lặp lại khi tràn trang & ngăn cắt giữa dòng (không đặt keepNext ở row 0 để tránh xung đột kéo caption)
        for r_idx, row in enumerate(tbl_obj.rows):
            trPr = row._tr.get_or_add_trPr()
            if trPr.find(qn("w:cantSplit")) is None:
                trPr.append(OxmlElement("w:cantSplit"))
            if r_idx == 0 and trPr.find(qn("w:tblHeader")) is None:
                trPr.append(OxmlElement("w:tblHeader"))
            for cell in row.cells:
                for cp in cell.paragraphs:
                    cp.paragraph_format.keep_with_next = None
        add_caption_before_table(tbl_obj, f"Bảng 5.{4 + offset}. Cấu trúc từ điển dữ liệu bảng {tname}")

    # =========================================================================
    # 5. CHƯƠNG 5.2: THAY PLACEHOLDER DATABASE DIAGRAM + BẢNG TỔNG HỢP 27 BẢNG + SỬA LỖI 2 ẢNH DỮ LIỆU MẪU
    # =========================================================================
    # Sửa lỗi ảnh NHANVIEN dính vào tiêu đề 2. NHACUNGCAP và ảnh SANPHAM dính vào tiêu đề 7. HOADON
    idx_52 = para_index(doc, find_para(doc, "5.2. Cài đặt Cơ sở dữ liệu"))
    p_s1 = find_para(doc, "1. Bảng NHANVIEN (Nhân viên)", start_idx=idx_52)
    p_s2 = find_para(doc, "2. Bảng NHACUNGCAP (Nhà cung cấp)", start_idx=idx_52)
    for dr in list(p_s2._element.xpath(".//w:drawing")):
        # Di chuyển drawing của NHANVIEN sang một đoạn mới ngay dưới p_s1!
        new_img_p = add_para_after(p_s1, "", align=WD_ALIGN_PARAGRAPH.CENTER, space_before=2.0, space_after=4.0, body_parent=doc._body)
        new_r = new_img_p.add_run()
        dr.getparent().remove(dr)
        new_r._r.append(dr)
    replace_para_text(p_s2, "2. Bảng NHACUNGCAP (Nhà cung cấp)", size_pt=12.0, bold=True, align=WD_ALIGN_PARAGRAPH.LEFT)

    p_s6 = find_para(doc, "6. Bảng SANPHAM (Sản phẩm)", start_idx=idx_52)
    p_s7 = find_para(doc, "7. Bảng HOADON (Hóa đơn)", start_idx=idx_52)
    for dr in list(p_s7._element.xpath(".//w:drawing")):
        new_img_p = add_para_after(p_s6, "", align=WD_ALIGN_PARAGRAPH.CENTER, space_before=2.0, space_after=4.0, body_parent=doc._body)
        new_r = new_img_p.add_run()
        dr.getparent().remove(dr)
        new_r._r.append(dr)
    replace_para_text(p_s7, "7. Bảng HOADON (Hóa đơn)", size_pt=12.0, bold=True, align=WD_ALIGN_PARAGRAPH.LEFT)

    # Giữ mọi tiêu đề "1. Bảng ..." .. "27. Bảng ..." ở cả 5.1.3 và 5.2 dính liền với bảng/caption/ảnh phía dưới
    for p_item in doc.paragraphs:
        if re.match(r"^\d+\.\s+Bảng\s+", p_item.text.strip()):
            p_item.paragraph_format.keep_with_next = True
            nxt_p = p_item._element.getnext()
            while nxt_p is not None and nxt_p.tag == qn("w:p") and not "".join(nxt_p.itertext()).strip() and not nxt_p.xpath(".//a:blip"):
                rm_p = nxt_p
                nxt_p = nxt_p.getnext()
                rm_p.getparent().remove(rm_p)

    # Thêm Bảng 5.31 Danh mục 27 bảng vật lý (6 cột rộng thoáng, không xuống dòng vỡ chữ)
    p_diag_ph = find_para(doc, "[CHỤP ẢNH MÀN HÌNH SSMS:")
    p_sodo_title = find_para(doc, "Sơ đồ quan hệ (Database Diagram):", start_idx=idx_52)
    b31_cap_el = OxmlElement("w:p")
    p_sodo_title._element.addprevious(b31_cap_el)
    p_b31_cap = Paragraph(b31_cap_el, doc._body)
    p_b31_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_b31_cap.paragraph_format.space_before = Pt(6)
    p_b31_cap.paragraph_format.space_after = Pt(4)
    p_b31_cap.paragraph_format.keep_with_next = True
    fmt_run(p_b31_cap.add_run("Bảng 5.31. Danh mục 27 bảng vật lý và số lượng bản ghi mẫu đã cài đặt trên SQL Server"), size_pt=12.0, italic=True)
    rows_27_summary = [
        ["1", "NHANVIEN", "9", "MaNV", "0", "10"],
        ["2", "TAIKHOAN", "5", "MaTK", "1", "10"],
        ["3", "CALAMVIEC", "6", "MaCa", "1", "10"],
        ["4", "NHACUNGCAP", "5", "MaNCC", "0", "10"],
        ["5", "LOAISANPHAM", "4", "MaLoai", "0", "10"],
        ["6", "SANPHAM", "11", "MaSP", "2", "12"],
        ["7", "KHACHHANG", "4", "MaKH", "1", "10"],
        ["8", "HOADON", "8", "MaHD", "3", "10"],
        ["9", "GOM", "4", "(MaHD, MaSP)", "2", "10"],
        ["10", "PHIEUNHAPHANG", "4", "MaPhieu", "1", "10"],
        ["11", "NHAP", "4", "(MaPhieu, MaSP)", "2", "10"],
        ["12", "PHIEUHUYHANG", "4", "MaPhieuHuy", "0", "10"],
        ["13", "HUY", "3", "(MaPhieuHuy, MaSP)", "2", "10"],
        ["14", "CTKHUYENMAI", "7", "MaKM", "0", "10"],
        ["15", "APDUNG", "3", "(MaSP, MaKM)", "2", "10"],
        ["16", "CAUHINHKHO", "7", "MaLoai", "1", "10"],
        ["17", "LOHANG", "10", "MaLo", "1", "11"],
        ["18", "BIENDONGKHO", "13", "MaBienDong", "3", "10"],
        ["19", "KHUYENMAIPV", "9", "MaKMPV", "0", "10"],
        ["20", "PHAMVIKM", "7", "MaPhamVi", "3", "10"],
        ["21", "LICHSUGIA", "9", "MaLSGia", "2", "10"],
        ["22", "TAIKHOANDIEM", "8", "MaKH", "1", "10"],
        ["23", "GIAODICHDIEM", "10", "MaGD", "2", "10"],
        ["24", "HOADONDIENTU", "16", "MaHDDT", "2", "10"],
        ["25", "CHITIETHDDT", "9", "MaCTHDDT", "2", "10"],
        ["26", "PHANBOLO", "6", "MaPhanBo", "4", "10"],
        ["27", "THANHTOANDT", "9", "MaTT", "1", "10"],
        ["Tổng", "27 bảng chuẩn 3NF", "—", "27 PK (23 đơn + 4 ghép)", "38", "273"],
    ]
    add_full_table_after(
        doc,
        p_b31_cap,
        ["STT", "Tên bảng vật lý", "Số cột", "Khóa chính (PK)", "Số FK", "Số bản ghi mẫu"],
        rows_27_summary,
        [1.2, 4.4, 1.8, 4.4, 1.8, 2.4],
        font_pt=10.0,
        center_cols={0, 2, 4, 5},
        margin_v=35,
    )

    # Thay thế placeholder [CHỤP ẢNH MÀN HÌNH SSMS...] bằng sơ đồ lược đồ quan hệ 27 bảng (PK/FK) sắc nét
    replace_image_in_para(p_diag_ph, ASSETS / "luoc_do_quan_he_27_bang.png", 6.3)
    add_caption_after(
        p_diag_ph,
        "Hình 5.6. Sơ đồ quan hệ (Database Diagram) 27 bảng chuẩn 3NF với đầy đủ khóa chính (PK) và khóa ngoại (FK) của QuanLyWinMart.",
        is_table=False,
    )

    # =========================================================================
    # 6. CHƯƠNG 5.3: TRÌNH BÀY ĐẦY ĐỦ TRUY VẤN T-SQL + KẾT QUẢ THẬT + VIEW/SP/TRIGGER/INDEX + ROLE
    # =========================================================================
    p_53_head = find_para(doc, "5.3. Xây dựng các truy vấn và xử lý nghiệp vụ dữ liệu (T-SQL)")
    p_53_end_old = find_para(doc, "Ngoài 4 khung nhìn và 3 bẫy sự kiện trên nhóm bảng lõi")
    if "10 câu truy vấn" in p_53_end_old.text:
        replace_para_text(p_53_end_old, p_53_end_old.text.replace("10 câu truy vấn", "11 câu truy vấn"), size_pt=12.0)

    cur = add_para_after(p_53_end_old, "5.3.1. Nhóm câu lệnh truy vấn khai thác dữ liệu kèm kết quả thực thi trên SQL Server", size_pt=12.5, bold=True, align=WD_ALIGN_PARAGRAPH.LEFT, space_before=6, space_after=4, keep_with_next=True, style_obj=doc.styles["Heading 4"], body_parent=doc._body)
    cur = add_para_after(cur, "Dưới đây là các truy vấn T-SQL trọng yếu chạy trực tiếp trên cơ sở dữ liệu QuanLyWinMart (273 bản ghi mẫu kiểm chứng) giải quyết bài toán tìm hàng bán chạy, sản phẩm bán chậm, cơ cấu thanh toán VNPAY QR và nhập kho theo nhà cung cấp:", size_pt=12.0)

    # Truy vấn 1 (Q2: Top bán chạy)
    cur = add_para_after(cur, "Truy vấn 1 (JOIN + GROUP BY + ORDER BY): Top 5 sản phẩm bán chạy theo doanh thu trên hóa đơn điện tử.", size_pt=12.0, bold=True, space_after=3, keep_with_next=True)
    cur = add_sql_box_after(
        doc,
        cur,
        """SELECT TOP 5 sp.MaSP, sp.TenSP,
       SUM(ct.SoLuong) AS TongSoLuongBan,
       SUM(ct.ThanhTien) AS TongDoanhThu
FROM CHITIETHDDT ct
JOIN SANPHAM sp ON ct.MaSP = sp.MaSP
GROUP BY sp.MaSP, sp.TenSP
ORDER BY TongDoanhThu DESC;""",
    )
    cur = add_caption_after(cur._tbl, "Bảng 5.32. Kết quả thực thi Truy vấn 1 trên SQL Server", is_table=True)
    cur = add_full_table_after(
        doc,
        cur,
        ["MaSP", "TenSP", "TongSoLuongBan", "TongDoanhThu (VNĐ)"],
        [
            ["SP01", "Thịt ba rọi heo MEATDeli 400g", "4", "349.000"],
            ["SP10", "Nước rửa chén Sunlight 750g", "5", "155.000"],
            ["SP05", "Há cảo thịt CJ Cầu Tre 500g", "3", "147.000"],
            ["SP12", "Nạc vai heo xay MEATDeli 300g", "2", "130.000"],
            ["SP09", "Bánh quy bơ Hải Hà 200g", "4", "116.000"],
        ],
        [2.0, 7.2, 3.2, 3.6],
        font_pt=10.5,
        center_cols={0, 2},
        right_cols={3},
    )

    # Truy vấn 2 (Q11: Sản phẩm bán chậm - tính năng mới đồng bộ Web!)
    cur = add_para_after(cur._tbl, "Truy vấn 2 (LEFT JOIN + HAVING): Thống kê sản phẩm bán chậm (số lượng bán <= 1) và giá trị tồn vốn bị ứ đọng.", size_pt=12.0, bold=True, space_after=3, keep_with_next=True)
    cur = add_sql_box_after(
        doc,
        cur,
        """SELECT sp.MaSP, sp.TenSP, sp.SoLuongTonKho,
       ISNULL(SUM(g.SoLuong), 0) AS DaBan,
       CAST(sp.SoLuongTonKho * sp.GiaNhap AS DECIMAL(18, 0)) AS GiaTriTonVon
FROM SANPHAM sp
LEFT JOIN GOM g ON sp.MaSP = g.MaSP
GROUP BY sp.MaSP, sp.TenSP, sp.SoLuongTonKho, sp.GiaNhap
HAVING ISNULL(SUM(g.SoLuong), 0) <= 1
ORDER BY DaBan ASC, sp.SoLuongTonKho DESC;""",
    )
    cur = add_caption_after(cur._tbl, "Bảng 5.33. Kết quả thực thi Truy vấn 2 (Sản phẩm bán chậm)", is_table=True)
    cur = add_full_table_after(
        doc,
        cur,
        ["MaSP", "TenSP", "Tồn kho", "Đã bán", "Giá trị tồn vốn (VNĐ)"],
        [
            ["SP07", "Mì Omachi sườn hầm ngũ quả", "210", "0", "1.365.000"],
            ["SP11", "Pate gan Hạ Long hộp 170g", "52", "0", "1.248.000"],
            ["SP02", "Cà chua bi WinEco 300g", "38", "0", "684.000"],
            ["SP08", "Nước mắm Nam Ngư 750ml", "95", "1", "3.325.000"],
        ],
        [1.8, 6.2, 2.2, 2.0, 3.8],
        font_pt=10.5,
        center_cols={0, 2, 3},
        right_cols={4},
    )

    # Truy vấn 3 (Q6: Cơ cấu thanh toán VNPAY QR)
    cur = add_para_after(cur._tbl, "Truy vấn 3 (Thống kê đa kênh): Cơ cấu doanh thu theo phương thức thanh toán trên THANHTOANDT.", size_pt=12.0, bold=True, space_after=3, keep_with_next=True)
    cur = add_sql_box_after(
        doc,
        cur,
        """SELECT HinhThucTT, COUNT(*) AS SoGiaoDich, SUM(SoTienTT) AS TongTien
FROM THANHTOANDT
WHERE TrangThaiTT = N'Đã thanh toán'
GROUP BY HinhThucTT
ORDER BY TongTien DESC;""",
    )
    cur = add_caption_after(cur._tbl, "Bảng 5.34. Kết quả thực thi Truy vấn 3 (Cơ cấu phương thức thanh toán)", is_table=True)
    cur = add_full_table_after(
        doc,
        cur,
        ["Hình thức thanh toán", "Số giao dịch", "Tổng tiền đã thu (VNĐ)"],
        [
            ["Tiền mặt", "3", "696.000"],
            ["VNPAY QR", "3", "592.000"],
            ["Thẻ ngân hàng", "1", "188.000"],
            ["Mã QR", "1", "158.000"],
            ["Ví điện tử", "1", "135.000"],
        ],
        [6.5, 4.0, 5.5],
        font_pt=10.5,
        center_cols={1},
        right_cols={2},
    )

    # Truy vấn 4 (Q4: Subquery điểm hội viên)
    cur = add_para_after(cur._tbl, "Truy vấn 4 (Truy vấn lồng Subquery): Hội viên WinX có số dư điểm cao hơn mức trung bình toàn hệ thống.", size_pt=12.0, bold=True, space_after=3, keep_with_next=True)
    cur = add_sql_box_after(
        doc,
        cur,
        """SELECT tk.MaKH, tk.TenKH, tk.HangTV, tk.SoDuDiem
FROM TAIKHOANDIEM tk
WHERE tk.SoDuDiem > (SELECT AVG(CAST(SoDuDiem AS FLOAT)) FROM TAIKHOANDIEM)
ORDER BY tk.SoDuDiem DESC;""",
    )
    cur = add_caption_after(cur._tbl, "Bảng 5.35. Kết quả thực thi Truy vấn 4 (Hội viên điểm vượt trung bình)", is_table=True)
    cur = add_full_table_after(
        doc,
        cur,
        ["MaKH", "Họ tên hội viên", "Hạng thành viên", "Số dư điểm"],
        [
            ["KH03", "Trần Quốc Bảo", "Kim cương", "860"],
            ["KH08", "Bùi Anh Khoa", "Kim cương", "715"],
            ["KH05", "Hoàng Văn Thành", "Vàng", "540"],
            ["KH01", "Lê Thị Hồng Nhung", "Vàng", "420"],
        ],
        [2.2, 6.2, 4.4, 3.2],
        font_pt=10.5,
        center_cols={0, 2, 3},
    )

    # 5.3.2 Views & Phân quyền Roles
    cur = add_para_after(cur._tbl, "5.3.2. Khung nhìn (Views) và phân quyền truy cập Database Roles", size_pt=12.5, bold=True, align=WD_ALIGN_PARAGRAPH.LEFT, space_before=6, space_after=4, keep_with_next=True, style_obj=doc.styles["Heading 4"], body_parent=doc._body)
    cur = add_sql_box_after(
        doc,
        cur,
        """CREATE VIEW VW_CanhBaoTonKhoVaHSD AS
SELECT sp.MaSP, sp.TenSP, lsp.MaLoai, lsp.TenLoai, ch.NhomBaoQuan,
       sp.SoLuongTonKho, ch.NguongTonToiThieu, sp.HSD,
       DATEDIFF(DAY, CAST(GETDATE() AS DATE), sp.HSD) AS SoNgayConLai
FROM SANPHAM sp
JOIN LOAISANPHAM lsp ON sp.MaLoai = lsp.MaLoai
JOIN CAUHINHKHO ch ON lsp.MaLoai = ch.MaLoai;
GO
-- Phân quyền truy xuất ở tầng SQL Server cho 3 vai trò nội bộ
CREATE ROLE rl_CuaHangTruong; CREATE ROLE rl_ThuNgan; CREATE ROLE rl_NhanVienKho;
GRANT SELECT ON VW_CanhBaoTonKhoVaHSD TO rl_CuaHangTruong, rl_ThuNgan, rl_NhanVienKho;
GRANT EXECUTE ON SP_ThemHoaDonBanHang TO rl_ThuNgan, rl_CuaHangTruong;
DENY SELECT ON NHANVIEN(SoCCCD, SoTKNH) TO rl_ThuNgan, rl_NhanVienKho;""",
    )

    # 5.3.3 Stored Procedures (Transaction) + kết quả thật SP_ThongKeDoanhThuTheoKhoangNgay
    cur = add_para_after(cur._tbl, "5.3.3. Thủ tục lưu trữ (Stored Procedures với Transaction) và kết quả thống kê doanh thu", size_pt=12.5, bold=True, align=WD_ALIGN_PARAGRAPH.LEFT, space_before=6, space_after=4, keep_with_next=True, style_obj=doc.styles["Heading 4"], body_parent=doc._body)
    cur = add_sql_box_after(
        doc,
        cur,
        """CREATE PROCEDURE SP_ThongKeDoanhThuTheoKhoangNgay @TuNgay DATE, @DenNgay DATE AS
BEGIN
    SELECT CAST(NgayTao AS DATE) AS NgayBan, COUNT(*) AS SoHoaDon,
           SUM(TongThanhToan) AS TongDoanhThu, AVG(TongThanhToan) AS GiaTriTrungBinh
    FROM HOADONDIENTU
    WHERE TrangThai IN (N'Hoàn tất', N'Đã thanh toán')
      AND CAST(NgayTao AS DATE) BETWEEN @TuNgay AND @DenNgay
    GROUP BY CAST(NgayTao AS DATE) ORDER BY NgayBan ASC;
END;
GO
EXEC SP_ThongKeDoanhThuTheoKhoangNgay '2026-04-01', '2026-04-30';""",
    )
    cur = add_caption_after(cur._tbl, "Bảng 5.36. Kết quả thực thi EXEC SP_ThongKeDoanhThuTheoKhoangNgay trên SQL Server", is_table=True)
    cur = add_full_table_after(
        doc,
        cur,
        ["Ngày bán", "Số hóa đơn", "Tổng doanh thu (VNĐ)", "Giá trị TB/đơn (VNĐ)"],
        [
            ["2026-04-01", "3", "542.000", "180.667"],
            ["2026-04-02", "2", "395.000", "197.500"],
            ["2026-04-03", "2", "399.000", "199.500"],
            ["2026-04-04", "2", "348.000", "174.000"],
            ["2026-04-05", "1", "275.000", "275.000"],
        ],
        [3.5, 3.0, 4.7, 4.8],
        font_pt=10.5,
        center_cols={0, 1},
        right_cols={2, 3},
    )

    # 5.3.4 Triggers & Indexes
    cur = add_para_after(cur._tbl, "5.3.4. Bẫy sự kiện (Triggers) kiểm soát tồn kho & Chỉ mục (Indexes)", size_pt=12.5, bold=True, align=WD_ALIGN_PARAGRAPH.LEFT, space_before=6, space_after=4, keep_with_next=True, style_obj=doc.styles["Heading 4"], body_parent=doc._body)
    cur = add_sql_box_after(
        doc,
        cur,
        """CREATE TRIGGER TRG_GOM_TRU_KHO ON GOM AFTER INSERT AS
BEGIN
    IF EXISTS (SELECT 1 FROM inserted i JOIN SANPHAM sp ON i.MaSP = sp.MaSP
               WHERE sp.SoLuongTonKho < i.SoLuong)
    BEGIN
        RAISERROR(N'Lỗi nghiệp vụ: Số lượng bán vượt quá tồn kho hiện tại!', 16, 1);
        ROLLBACK TRANSACTION; RETURN;
    END;
    UPDATE sp SET sp.SoLuongTonKho = sp.SoLuongTonKho - i.SoLuong
    FROM SANPHAM sp JOIN inserted i ON sp.MaSP = i.MaSP;
END;""",
    )
    cur = add_caption_after(cur._tbl, "Bảng 5.37. Danh mục 8 Chỉ mục (Indexes) tối ưu truy xuất dữ liệu WinMart", is_table=True)
    add_full_table_after(
        doc,
        cur,
        ["Tên chỉ mục", "Bảng", "Cột khóa & Bao phủ", "Mục đích tối ưu"],
        [
            ["IDX_SANPHAM_LOAI", "SANPHAM", "MaLoai", "Lọc sản phẩm theo danh mục tại quầy & web."],
            ["IDX_SANPHAM_HSD", "SANPHAM", "HSD", "Truy vấn hàng cận date / hết hạn mỗi ngày."],
            ["IDX_LOHANG_FEFO", "LOHANG", "MaSP, HSD INCLUDE (SoLuongTon)", "Sắp xếp lô ưu tiên xuất theo FEFO."],
            ["IDX_HOADON_NGAY", "HOADON", "NgayTao DESC", "Thống kê doanh thu POS theo ngày/ca."],
            ["IDX_HDDT_KH_NGAY", "HOADONDIENTU", "MaKH, NgayTao DESC", "Tra cứu lịch sử mua hàng điện tử theo SĐT."],
            ["IDX_BIENDONG_SP", "BIENDONGKHO", "MaSP, NgayTao DESC", "Xem nhật ký nhập – xuất – hủy từng mặt hàng."],
            ["IDX_GIAODICH_KH", "GIAODICHDIEM", "MaKH, NgayTao DESC", "Kiểm tra sao kê tích/tiêu điểm ví WinX."],
            ["IDX_CTHDDT_SP", "CHITIETHDDT", "MaSP", "Tổng hợp top sản phẩm bán chạy & bán chậm."],
        ],
        [4.2, 3.3, 4.0, 4.5],
        font_pt=10.0,
    )

    # =========================================================================
    # 7. CHƯƠNG 5.4 & 5.5: ĐỒNG BỘ LOGIC MỚI NHẤT + NHÚNG 9 ẢNH WEBSITE THỰC TẾ
    # =========================================================================
    p_54_login = find_para(doc, "- Đăng nhập (POST /api/login):")
    replace_para_text(
        p_54_login,
        "- Đăng nhập & Tài khoản cá nhân (POST /api/login, POST /api/customer/register, /api/auth/change-password, /api/auth/preferences): Tiếp nhận tên tài khoản và mật khẩu, đối chiếu mật khẩu băm PBKDF2-HMAC-SHA256 kèm salt an toàn (từ chối HTTP 401 nếu sai hoặc bỏ trống mật khẩu, không phân biệt tồn tại tài khoản để chống dò tên). Hỗ trợ đồng thời 3 vai trò nội bộ (Cửa hàng trưởng, Thu ngân, Nhân viên kho) và Khách hàng hội viên đăng ký/đăng nhập trực tuyến.",
        size_pt=12.0,
    )
    p_54_pos = find_para(doc, "- Bán hàng tại quầy POS:")
    replace_para_text(
        p_54_pos,
        "- Bán hàng tại quầy POS & Kênh mua sắm Trực tuyến: Kênh POS cho phép chọn sản phẩm xem trước thông số rồi bấm nút thêm vào hóa đơn, quét mã vạch, gắn hội viên WinX (áp dụng giảm giá & tích/trừ điểm chống trùng lặp), hỗ trợ Tiền mặt và VNPAY QR / VietQR, chốt ca đối soát tiền mặt cuối buổi tách biệt doanh thu chuyển khoản. Kênh Khách hàng trực tuyến tự động lọc bỏ hàng hết hạn (SoNgayConLai < 0), lọc 88+ sản phẩm khuyến mãi, định vị đúng địa chỉ nhập qua Google Maps & giao hàng GrabExpress, và in hóa đơn điện tử PDF (1 trang A4) kèm mã QR tra cứu (?invoiceLookup=...).",
        size_pt=12.0,
    )
    p_54_end = find_para(doc, "- Kiến trúc mã nguồn:")
    # Chèn các ảnh minh họa giao diện website thực tế tại 5.4
    web_figs_54 = [
        ("web_login_winmart.png", "Hình 5.7. Giao diện Đăng nhập tài khoản WinMart+ (xác thực mật khẩu băm PBKDF2, hỗ trợ Khách hàng và Nhân viên)."),
        ("web_customer_home.png", "Hình 5.8. Trang mua sắm Khách hàng WinMart+ (lọc bỏ hàng hết hạn, bộ lọc Khuyến mãi và kệ hàng 5 cột)."),
        ("web_customer_checkout_gmaps.png", "Hình 5.9. Đặt hàng trực tuyến với Google Maps theo đúng địa chỉ khách nhập và dịch vụ GrabExpress."),
        ("web_customer_einvoice_qr.png", "Hình 5.10. Hóa đơn điện tử tích hợp mã QR thanh toán VietQR chuẩn EMVCo, mã QR tra cứu và in A4 1 trang."),
        ("web_dashboard_overview.png", "Hình 5.11. Giao diện Tổng quan dành riêng cho Cửa hàng trưởng sau khi đăng nhập."),
        ("web_pos_page.png", "Hình 5.12. Giao diện Bán hàng tại quầy POS (chọn sản phẩm xem trước và bấm '+ Thêm HĐ' vào hóa đơn thanh toán)."),
        ("web_warehouse_fefo.png", "Hình 5.13. Quản lý Kho, ngưỡng tồn thấp cấu hình riêng theo nhóm bảo quản và lô hàng FEFO."),
        ("web_staff_shifts.png", "Hình 5.14. Giao diện Quản lý nhân sự, phân công ca làm việc theo tuần và bộ lọc khối bộ phận."),
    ]
    cur_54 = p_54_end
    for fname, cap in web_figs_54:
        cur_54 = add_image_after(cur_54, ASSETS / fname, 5.85)
        cur_54 = add_caption_after(cur_54, cap, is_table=False, body_parent=doc._body)

    # Cập nhật Mục 5.5 + nhúng Hình 5.15 Báo cáo biểu đồ thống kê & Sản phẩm bán chậm
    p_55_desc = find_para(doc, "Hệ thống thống kê và báo cáo lấy số liệu trực tiếp")
    replace_para_text(
        p_55_desc,
        "Hệ thống thống kê và báo cáo lấy số liệu trực tiếp từ CSDL thông qua VIEW và Stored Procedure theo 5 nhóm chỉ tiêu trực quan (bỏ nhãn Ox/Oy rườm rà, chỉ giữ tên trục Doanh thu, Ngày bán, Sản phẩm): (1) Biểu đồ cột và đoạn thẳng doanh thu theo ngày kèm đường trung bình; (2) Biểu đồ tròn cơ cấu phương thức thanh toán (Tiền mặt, VNPAY QR, Thẻ ngân hàng, Ví điện tử); (3) Top sản phẩm bán chạy kèm ảnh minh họa thực tế và tỷ trọng theo loại hàng; (4) Danh sách & biểu đồ Sản phẩm bán chậm giúp Cửa hàng trưởng kịp thời xả tồn; (5) Tổng hợp tồn kho và xuất báo cáo CSV.",
        size_pt=12.0,
    )
    img_rep = add_image_after(p_55_desc, ASSETS / "web_reports_charts.png", 5.85)
    add_caption_after(img_rep, "Hình 5.15. Màn hình Báo cáo thống kê (Biểu đồ cột/tròn, Sản phẩm bán chạy/bán chậm và Xuất CSV).", is_table=False)

    # =========================================================================
    # 8. CHƯƠNG 5.6: MỞ RỘNG BẢNG TEST CASE LÊN 24 TC + BỔ SUNG 5.6.2 HƯỚNG DẪN CÀI ĐẶT
    # =========================================================================
    p_t29_cap = find_para(doc, "Bảng kiểm thử toàn vẹn Cơ sở dữ liệu và xử lý nghiệp vụ T-SQL:")
    replace_para_text(p_t29_cap, "Bảng 5.38. Kịch bản và kết quả kiểm thử toàn vẹn CSDL, phân quyền và Website (24 Test Cases)", size_pt=12.0, italic=True, align=WD_ALIGN_PARAGRAPH.CENTER)
    t29 = t29_tc
    extra_tcs = [
        ["TC19", "Đăng nhập sai mật khẩu hoặc bỏ trống mật khẩu", "TAIKHOAN, auth_core", "Backend trả HTTP 401 chung, không lộ tài khoản tồn tại", "Đạt"],
        ["TC20", "Phân quyền Thu ngân / Kho bị chặn sửa giá & báo cáo tổng", "TAIKHOAN, SANPHAM", "Ẩn/từ chối sửa giá bán niêm yết và ẩn cột GiaNhap nhạy cảm", "Đạt"],
        ["TC21", "Khách hàng đăng ký/đăng nhập & lọc khuyến mãi trực tuyến", "KHACHHANG, CTKHUYENMAI", "Ẩn SP hết hạn (SoNgayConLai < 0), lọc đúng 88 SP đang KM", "Đạt"],
        ["TC22", "Đặt hàng định vị Google Maps theo địa chỉ nhập & QR VietQR", "HOADONDIENTU, THANHTOANDT", "Hiển thị lộ trình từ cửa hàng gần nhất, sinh QR EMVCo hợp lệ", "Đạt"],
        ["TC23", "In hóa đơn điện tử PDF A4 cô lập & tra cứu mã QR công khai", "HOADONDIENTU, CHITIETHDDT", "Xuất PDF gọn 1 trang (không dính nền), quét QR mở đúng HĐ", "Đạt"],
        ["TC24", "Thống kê Sản phẩm bán chậm & lọc nhân sự theo khối phòng ban", "SANPHAM, GOM, NHANVIEN", "Hiển thị SP bán chậm trên Dashboard/Báo cáo, lọc ca tuần chuẩn", "Đạt"],
    ]
    for tc_row in extra_tcs:
        row = t29.add_row()
        trPr = row._tr.get_or_add_trPr()
        if trPr.find(qn("w:cantSplit")) is None:
            trPr.append(OxmlElement("w:cantSplit"))
        for ci, val in enumerate(tc_row):
            cell = row.cells[ci]
            set_cell_margins(cell, top=50, bottom=50, left=75, right=75)
            p = cell.paragraphs[0]
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.2
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER if ci in (0, 4) else WD_ALIGN_PARAGRAPH.LEFT
            fmt_run(p.add_run(val), size_pt=10.5)

    p_562 = add_para_after(t29._tbl, "5.6.2. Hướng dẫn cài đặt và chạy thử nghiệm", size_pt=12.5, bold=True, align=WD_ALIGN_PARAGRAPH.LEFT, space_before=6, space_after=4, keep_with_next=True, style_obj=doc.styles["Heading 4"], body_parent=doc._body)
    p_562 = add_para_after(p_562, "Môi trường triển khai yêu cầu: Microsoft SQL Server 2019 trở lên (kèm SSMS và ODBC Driver 17/18), Python >= 3.10 và Node.js >= 18. Quy trình chạy thử nghiệm gồm 3 bước:", size_pt=12.0)
    p_562 = add_bold_lead_after(p_562, "• Bước 1 (Khởi tạo CSDL SQL Server): ", "Mở SSMS, nạp tệp docs_tieuluan/WinMart_ChuanHoa.sql và nhấn Execute (F5) để tạo hoàn chỉnh 27 bảng, 273 bản ghi mẫu, 4 Triggers, 5 Views, 5 Stored Procedures và 8 Indexes.")
    p_562 = add_bold_lead_after(p_562, "• Bước 2 (Khởi chạy Backend FastAPI): ", "Tại winmart_backend/, cài gói thư viện (pip install -r requirements.txt) và chạy uvicorn main:app --reload --port 8000 (hoặc main_online:app), kiểm thử API tại /docs.")
    p_562 = add_bold_lead_after(p_562, "• Bước 3 (Khởi chạy Frontend & Đăng nhập kiểm thử): ", "Tại winmart_frontend/, chạy npm install && npm run dev, truy cập http://localhost:5173. Đăng nhập với tài khoản mẫu: an_nv01 (Cửa hàng trưởng), binh_nv02 (Thu ngân) hoặc cuong_nv03 (Nhân viên kho), mật khẩu mặc định trong dữ liệu mẫu: WinMart@123.")

    # =========================================================================
    # 9. CHƯƠNG 6, TÀI LIỆU THAM KHẢO APA 7TH, SỬA BẢNG A.1 & PHỤ LỤC B
    # =========================================================================
    p_61_body = find_para(doc, "Hệ thống quản lý cửa hàng tiện lợi WinMart đã hoàn thiện mô hình Cơ sở dữ liệu gồm 27 bảng")
    replace_para_text(
        p_61_body,
        "6.1.1. Kết quả đạt được: Hệ thống đã hoàn thành đầy đủ quy trình thiết kế và cài đặt CSDL gồm 27 bảng đạt chuẩn 3NF/BCNF trên Microsoft SQL Server (15 bảng lõi vận hành và 12 bảng mở rộng quản lý lô FEFO, sổ biến động kho, cấu hình ngưỡng tồn theo loại, khuyến mãi phạm vi, lịch sử giá, ví điểm WinX và hóa đơn điện tử VNPAY QR) với 273 bản ghi mẫu nhất quán, 4 Triggers, 5 Views, 5 Stored Procedures (dùng Transaction) và 8 Indexes. Ở tầng ứng dụng, Backend Python/FastAPI xác thực mật khẩu băm PBKDF2, phân quyền chặt theo 4 vai trò (Khách hàng, Thu ngân, Kho, Cửa hàng trưởng) và đồng bộ trực tiếp với giao diện ReactJS (tích hợp Google Maps, GrabExpress, VietQR chuẩn EMVCo, in A4 1 trang, biểu đồ doanh thu và báo cáo sản phẩm bán chậm).",
        size_pt=12.0,
    )
    add_para_after(
        p_61_body,
        "6.1.2. Hạn chế còn tồn tại: Hiện hệ thống duy trì song song lớp bảng tương thích cũ (HOADON, GOM) và lớp mở rộng (HOADONDIENTU, CHITIETHDDT) nhằm giữ tương thích ngược API; việc thanh toán VNPAY QR và điều phối GrabExpress đang dừng ở mức mô phỏng đối soát nội bộ chưa đấu nối cổng thanh toán thương mại trực tiếp; chưa xây dựng phân hệ tính lương chi tiết từ chấm công ca làm việc.",
        size_pt=12.0,
    )

    p_62_body = find_para(doc, "Trong giai đoạn phát triển tiếp theo, hệ thống có thể mở rộng")
    replace_para_text(
        p_62_body,
        "Trong giai đoạn tiếp theo, nhóm định hướng hợp nhất hoàn toàn các nghiệp vụ POS/Online về kiến trúc hóa đơn điện tử chuẩn duy nhất, đấu nối API cổng VNPAY và đơn vị vận chuyển thực tế (webhook tự động gạch nợ), tích hợp chữ ký số hóa đơn điện tử theo quy định cơ quan thuế, đồng thời mở rộng mô hình chuỗi đa chi nhánh trên cơ sở dữ liệu phân tán có bảng CHINHANH.",
        size_pt=12.0,
    )

    # Sửa Danh mục Tài liệu tham khảo chuẩn APA 7th (bỏ dấu bullet "•" và bổ sung giáo trình thực hành CSDL Khoa Tin học)
    p_ref_elmasri = find_para(doc, "Elmasri, R., & Navathe")
    replace_para_text(p_ref_elmasri, "Elmasri, R., & Navathe, S. B. (2016). Fundamentals of Database Systems (7th ed.). Pearson Education.", size_pt=12.0)
    p_ref_ltv = find_para(doc, "Lê Tiến Vương.")
    replace_para_text(p_ref_ltv, "Lê Tiến Vương. (2008). Nhập môn Cơ sở dữ liệu quan hệ. Nhà xuất bản Khoa học và Kỹ thuật.", size_pt=12.0)
    add_para_after(
        p_ref_elmasri,
        "Lê Anh Phương, Nguyễn Thị Hương Giang, Lê Phước Nam Hà, Nguyễn Văn Khang, & Hồ Thị Kim Thoa. (2022). Giáo trình Thực hành Cơ sở dữ liệu. Nhà xuất bản Đại học Huế.",
        size_pt=12.0,
    )
    for prefix in [
        "Microsoft Learn. (2024). SQL Server Technical Documentation",
        "Microsoft Learn. (2025). Database Diagrams, Views",
        "Ramírez, S. (2025). FastAPI Documentation",
        "Microsoft Learn. (2025). Python SQL Driver",
        "Meta Platforms, Inc. (2025). React Official Documentation",
    ]:
        pr = find_para(doc, prefix)
        replace_para_text(pr, pr.text.replace("•", "").strip(), size_pt=12.0)

    # Sửa Bảng A.1: Mục A.1 -> "27 bảng", Mục A.6 -> "11 truy vấn (Q1 - Q11)"
    t30 = t30_a1
    for r in t30.rows:
        if "Mục A.1" in r.cells[1].text:
            replace_para_text(r.cells[2].paragraphs[0], "Khởi tạo CSDL QuanLyWinMart với đầy đủ 27 bảng (15 bảng lõi + 12 bảng mở rộng), PK, FK, UNIQUE, CHECK, DEFAULT", size_pt=11.0)
            replace_para_text(r.cells[3].paragraphs[0], "27 bảng", size_pt=11.0, align=WD_ALIGN_PARAGRAPH.CENTER)
        elif "Mục A.6" in r.cells[1].text:
            replace_para_text(r.cells[2].paragraphs[0], "Hệ thống Indexes tối ưu truy xuất dữ liệu và 11 truy vấn T-SQL nghiệp vụ (Q1 – Q11).", size_pt=11.0)
            replace_para_text(r.cells[3].paragraphs[0], "8 Indexes + 11 Truy vấn", size_pt=11.0, align=WD_ALIGN_PARAGRAPH.CENTER)

    # Đồng bộ Q11 (Sản phẩm bán chậm) vào cuối Phần A.7 trong Word (căn trái chuẩn, giữ viền dọc trái đồng bộ Q1–Q10, đúng 1 GO sau Q10 & Q11)
    p_q10_order = find_para(doc, "ORDER BY km.DoUuTien ASC;")
    p_q10_order.alignment = WD_ALIGN_PARAGRAPH.LEFT
    src_bdr = p_q10_order._p.pPr.find(qn("w:pBdr")) if p_q10_order._p.pPr is not None else None
    src_ind = p_q10_order._p.pPr.find(qn("w:ind")) if p_q10_order._p.pPr is not None else None
    p_b_title = find_para(doc, "Phụ lục B.")
    cur_rm = p_q10_order._element.getnext()
    while cur_rm is not None and cur_rm is not p_b_title._element:
        nxt_rm = cur_rm.getnext()
        if cur_rm.tag == qn("w:p"):
            txt_rm = Paragraph(cur_rm, doc._body).text.strip()
            if not txt_rm or txt_rm == "GO" or txt_rm.startswith("-- Q11:") or "GiaTriTonVon" in txt_rm:
                cur_rm.getparent().remove(cur_rm)
        cur_rm = nxt_rm

    def style_sql_line_like_a7(para_obj):
        pPr = para_obj._p.get_or_add_pPr()
        if src_bdr is not None and pPr.find(qn("w:pBdr")) is None:
            pPr.append(copy.deepcopy(src_bdr))
        if src_ind is not None and pPr.find(qn("w:ind")) is None:
            pPr.append(copy.deepcopy(src_ind))

    p_go10 = add_para_after(p_q10_order, "GO", size_pt=11.0, align=WD_ALIGN_PARAGRAPH.LEFT, space_before=0.0, space_after=4.0, line_spacing=1.15)
    style_sql_line_like_a7(p_go10)
    p_q11_c = add_para_after(p_go10, "-- Q11: Thống kê sản phẩm bán chậm (số lượng bán <= 1) và giá trị tồn vốn", size_pt=11.0, align=WD_ALIGN_PARAGRAPH.LEFT, space_before=2.0, space_after=1.0, line_spacing=1.15)
    style_sql_line_like_a7(p_q11_c)
    p_q11_sql = add_para_after(
        p_q11_c,
        "SELECT sp.MaSP, sp.TenSP, sp.SoLuongTonKho, ISNULL(SUM(g.SoLuong), 0) AS DaBan, CAST(sp.SoLuongTonKho * sp.GiaNhap AS DECIMAL(18,0)) AS GiaTriTonVon\nFROM SANPHAM sp LEFT JOIN GOM g ON sp.MaSP = g.MaSP\nGROUP BY sp.MaSP, sp.TenSP, sp.SoLuongTonKho, sp.GiaNhap\nHAVING ISNULL(SUM(g.SoLuong), 0) <= 1\nORDER BY DaBan ASC, sp.SoLuongTonKho DESC;",
        size_pt=11.0,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        space_before=0.0,
        space_after=1.0,
        line_spacing=1.15,
    )
    style_sql_line_like_a7(p_q11_sql)
    p_go11 = add_para_after(p_q11_sql, "GO", size_pt=11.0, align=WD_ALIGN_PARAGRAPH.LEFT, space_before=0.0, space_after=6.0, line_spacing=1.15)
    style_sql_line_like_a7(p_go11)

    # Gán Heading 4 cho Phụ lục A, Phụ lục B và Phân công công việc để MỤC LỤC (TOC \o "1-4") tự động cập nhật đủ
    for p_toc_sub in [
        find_para(doc, "Phụ lục A. Toàn bộ tệp kịch bản SQL"),
        p_b_title,
        find_para(doc, "Phân công công việc và tỉ lệ hoàn thành"),
    ]:
        p_toc_sub.style = doc.styles["Heading 4"]
        p_toc_sub.alignment = WD_ALIGN_PARAGRAPH.LEFT
        for r_sub in p_toc_sub.runs:
            fmt_run(r_sub, size_pt=12.5, bold=True)

    # Cập nhật Bảng B.2 mục Đăng nhập & Báo cáo cho khớp thực tế
    t32 = t32_b2
    for r in t32.rows:
        if "Đăng nhập" in r.cells[1].text:
            replace_para_text(r.cells[2].paragraphs[0], "POST /api/login; POST /api/customer/register; POST /api/auth/change-password; GET/PUT /api/auth/preferences", size_pt=9.5)
            replace_para_text(r.cells[4].paragraphs[0], "Xác thực mật khẩu băm PBKDF2 (HTTP 401 khi sai/rỗng) cho 3 vai trò nội bộ & Khách hàng, đổi mật khẩu và lưu tùy chọn cá nhân.", size_pt=9.5)
        elif "Báo cáo" in r.cells[1].text:
            replace_para_text(r.cells[4].paragraphs[0], "Tổng hợp KPI doanh thu theo ngày/ca/kênh thanh toán, biểu đồ Top sản phẩm bán chạy, Sản phẩm bán chậm và xuất CSV.", size_pt=9.5)

    # Nới rộng cột 4 (Bảng CSDL tương tác) & dùng cỡ chữ 9.5pt để không ngắt giữa từ tên bảng dài
    b2_widths_cm = [0.95, 2.45, 4.05, 4.45, 4.02]
    t32.autofit = False
    b2_tblPr = t32._tbl.tblPr
    b2_layout = b2_tblPr.find(qn("w:tblLayout"))
    if b2_layout is not None:
        b2_tblPr.remove(b2_layout)
    b2_tblPr.append(parse_xml(f'<w:tblLayout {nsdecls("w")} w:type="fixed"/>'))
    b2_gridCols = t32._tbl.tblGrid.findall(qn("w:gridCol"))
    for c_i, w_cm in enumerate(b2_widths_cm):
        if c_i < len(b2_gridCols):
            b2_gridCols[c_i].set(qn("w:w"), str(int(w_cm * 567)))
    for r_i, row in enumerate(t32.rows):
        for c_i, cell in enumerate(row.cells):
            w_dxa = int(b2_widths_cm[c_i] * 567)
            cell.width = Cm(b2_widths_cm[c_i])
            tcPr = cell._tc.get_or_add_tcPr()
            tcW = tcPr.find(qn("w:tcW"))
            if tcW is None:
                tcW = OxmlElement("w:tcW")
                tcPr.append(tcW)
            tcW.set(qn("w:w"), str(w_dxa))
            tcW.set(qn("w:type"), "dxa")
            for p_cell in cell.paragraphs:
                p_cell.paragraph_format.line_spacing = 1.15
                for r_cell in p_cell.runs:
                    r_cell.font.size = Pt(9.5 if r_i > 0 else 10.0)

    # Giữ 3 tiểu mục hình/bước không bị tách rời sang trang trước (tr. 47, 49, 90)
    for sub_key, bind_next_img in [
        ("Sơ đồ mô hình thực thể – quan hệ (E-R)", True),
        ("Lược đồ quan hệ và Chuẩn hóa (3NF):", False),
        ("Sơ đồ quan hệ (Database Diagram):", True),
    ]:
        p_sub = find_para(doc, sub_key)
        p_sub.paragraph_format.keep_with_next = True
        nxt_el = p_sub._element.getnext()
        while (
            nxt_el is not None
            and nxt_el.tag == qn("w:p")
            and not "".join(nxt_el.itertext()).strip()
            and not nxt_el.xpath(".//a:blip")
        ):
            rm_empty = nxt_el
            nxt_el = nxt_el.getnext()
            rm_empty.getparent().remove(rm_empty)
        if bind_next_img and nxt_el is not None and nxt_el.tag == qn("w:p") and nxt_el.xpath(".//a:blip"):
            Paragraph(nxt_el, doc._body).paragraph_format.keep_with_next = True

    p_b3_s3 = find_para(doc, "Bước 3 (Khởi chạy Frontend ReactJS):")
    replace_para_text(
        p_b3_s3,
        "Bước 3 (Khởi chạy Frontend ReactJS): Tại winmart_frontend/, chạy npm install và npm run dev (mở http://localhost:5173). Tạo tệp .env.local cấu hình VITE_API_BASE_URL=http://127.0.0.1:8000 khi trỏ về máy chủ cục bộ; sử dụng tài khoản nội bộ an_nv01 (Cửa hàng trưởng), binh_nv02 (Thu ngân), cuong_nv03 (Nhân viên kho) cùng mật khẩu kiểm thử WinMart@123 hoặc đăng ký mới tài khoản Khách hàng hội viên.",
        size_pt=12.0,
    )

    # =========================================================================
    # 10. ĐẢM BẢO 100% PHÔNG TIMES NEW ROMAN & CHỮ ĐEN TOÀN VĂN BẢN (LOẠI COURIER NEW)
    # =========================================================================
    for p in doc.paragraphs:
        for r in p.runs:
            if not r._element.xpath(".//a:blip"):
                r.font.name = FONT_NAME
                r.font.color.rgb = BLACK
                rPr = r._element.get_or_add_rPr()
                rFonts = rPr.find(qn("w:rFonts"))
                if rFonts is None:
                    rFonts = OxmlElement("w:rFonts")
                    rPr.insert(0, rFonts)
                for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
                    rFonts.set(qn(attr), FONT_NAME)
    for tbl in doc.tables:
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        for row in tbl.rows:
            for cell in row.cells:
                for p in cell.paragraphs:
                    for r in p.runs:
                        r.font.name = FONT_NAME
                        r.font.color.rgb = BLACK
                        rPr = r._element.get_or_add_rPr()
                        rFonts = rPr.find(qn("w:rFonts"))
                        if rFonts is None:
                            rFonts = OxmlElement("w:rFonts")
                            rPr.insert(0, rFonts)
                        for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
                            rFonts.set(qn(attr), FONT_NAME)

    # Bổ sung Q11 vào WinMart_ChuanHoa.sql nếu chưa có
    sql_cur = SQL_PATH.read_text(encoding="utf-8")
    if "-- Q11:" not in sql_cur:
        sql_cur = sql_cur.rstrip() + """

-- Q11: Thống kê sản phẩm bán chậm (số lượng bán <= 1) và giá trị tồn vốn
SELECT sp.MaSP, sp.TenSP, sp.SoLuongTonKho,
       ISNULL(SUM(g.SoLuong), 0) AS DaBan,
       CAST(sp.SoLuongTonKho * sp.GiaNhap AS DECIMAL(18, 0)) AS GiaTriTonVon
FROM SANPHAM sp
LEFT JOIN GOM g ON sp.MaSP = g.MaSP
GROUP BY sp.MaSP, sp.TenSP, sp.SoLuongTonKho, sp.GiaNhap
HAVING ISNULL(SUM(g.SoLuong), 0) <= 1
ORDER BY DaBan ASC, sp.SoLuongTonKho DESC;
GO
"""
        SQL_PATH.write_text(sql_cur, encoding="utf-8")

    doc.save(str(DOCX_PATH))
    print("SAVED UPDATED DOCX:", DOCX_PATH)
    print("Total paragraphs:", len(doc.paragraphs), "| tables:", len(doc.tables), "| shapes:", len(doc.inline_shapes))


if __name__ == "__main__":
    main()
