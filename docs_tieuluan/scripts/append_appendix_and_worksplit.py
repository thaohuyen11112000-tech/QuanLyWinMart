"""Append substantive Phụ lục A, Phụ lục B, and Section 3 (Phân công công việc & tỉ lệ hoàn thành)
onto the user's current docs_tieuluan_clean/TieuLuan_WinMart_27Bang_ChuanHoa.docx without rebuilding from scratch,
preserving all 33 drawings (including 27 real SSMS screenshots) and exact thesis styling.
"""

from __future__ import annotations

import datetime
import os
import re
import shutil
import docx
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Cm, Pt, RGBColor

BASE_DIR = r"C:\Users\USER\OneDrive\Desktop\Tiểu luận\QuanLyWinMart"
DOCX_PATH = os.path.join(BASE_DIR, "docs_tieuluan_clean", "TieuLuan_WinMart_27Bang_ChuanHoa.docx")
SQL_PATH = os.path.join(BASE_DIR, "docs_tieuluan_clean", "WinMart_27Tables_ChuanHoa.sql")
BACKUP_DIR = r"C:\Users\USER\.gemini\antigravity\brain\aaeda903-e94a-49ed-9a56-8f6ece5a5278\scratch"

BLACK = RGBColor(0x00, 0x00, 0x00)


def backup_docx() -> str:
    os.makedirs(BACKUP_DIR, exist_ok=True)
    ts = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
    dst = os.path.join(BACKUP_DIR, f"TieuLuan_WinMart_27Bang_ChuanHoa.bak_{ts}.docx")
    shutil.copy2(DOCX_PATH, dst)
    return dst


def extract_sql_sections(sql_path: str) -> dict[str, str]:
    with open(sql_path, encoding="utf-8") as f:
        text = f.read()

    def slice_between(start_pat: str, end_pat: str | None) -> str:
        s = text.find(start_pat)
        if s == -1:
            raise RuntimeError(f"Không tìm thấy {start_pat}")
        if end_pat is None:
            return text[s:].strip()
        e = text.find(end_pat, s)
        if e == -1:
            raise RuntimeError(f"Không tìm thấy {end_pat}")
        return text[s:e].strip()

    def clean_section_banner(raw: str) -> str:
        lines = [
            ln
            for ln in raw.splitlines()
            if not ln.strip().startswith("-- ====")
            and not ln.strip().startswith("-- PHẦN ")
        ]
        return "\n".join(lines).strip()

    part1_raw = clean_section_banner(slice_between("IF DB_ID('QuanLyWinMart') IS NULL", "-- PHẦN 2:"))
    part2_raw = clean_section_banner(slice_between("-- 16. CAUHINHKHO", "-- PHẦN 3:"))
    part3_raw = clean_section_banner(slice_between("INSERT INTO NHANVIEN VALUES", "-- PHẦN 4:"))

    triggers_raw = slice_between("CREATE TRIGGER TRG_GOM_TRU_KHO", "-- 5 VIEWS NGHIỆP VỤ")
    views_raw = slice_between("CREATE VIEW VW_CanhBaoTonKhoVaHSD", "-- 5 STORED PROCEDURES (CÓ TRANSACTION)")
    sps_raw = slice_between("CREATE PROCEDURE SP_ThemHoaDonBanHang", "-- 8 INDEXES TỐI ƯU HIỆU NĂNG")
    idx_raw = slice_between("CREATE NONCLUSTERED INDEX IDX_SANPHAM_LOAI", "-- 10 TRUY VẤN T-SQL NGHIỆP VỤ")
    queries_raw = slice_between("-- Q1:", None)

    return {
        "ddl_core": part1_raw,
        "ddl_ext": part2_raw,
        "seed": part3_raw,
        "triggers": triggers_raw,
        "views": views_raw,
        "sps": sps_raw,
        "indexes": idx_raw,
        "queries": queries_raw,
    }


def style_run(run, size_pt: float = 12.0, bold: bool | None = None, italic: bool | None = None):
    run.font.name = "Times New Roman"
    rPr = run._element.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts")
        rPr.insert(0, rFonts)
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        rFonts.set(qn(attr), "Times New Roman")
    run.font.size = Pt(size_pt)
    run.font.color.rgb = BLACK
    if bold is not None:
        run.bold = bold
    if italic is not None:
        run.italic = italic


def add_body_para(
    doc: docx.Document,
    text: str = "",
    bold: bool = False,
    italic: bool = False,
    size_pt: float = 12.0,
    align=WD_ALIGN_PARAGRAPH.JUSTIFY,
    space_before: float = 3.0,
    space_after: float = 4.0,
    line_spacing: float = 1.5,
    keep_with_next: bool = False,
    left_indent_cm: float = 0.0,
):
    p = doc.add_paragraph()
    p.style = doc.styles["Normal"]
    p.alignment = align
    pf = p.paragraph_format
    pf.space_before = Pt(space_before)
    pf.space_after = Pt(space_after)
    pf.line_spacing = line_spacing
    pf.keep_with_next = keep_with_next
    if left_indent_cm:
        pf.left_indent = Cm(left_indent_cm)
    if text:
        r = p.add_run(text)
        style_run(r, size_pt=size_pt, bold=bold, italic=italic)
    return p


def add_heading3(doc: docx.Document, title: str):
    p = doc.add_paragraph()
    p.style = doc.styles["Heading 3"]
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    pf = p.paragraph_format
    pf.space_before = Pt(10)
    pf.space_after = Pt(4)
    pf.line_spacing = 1.5
    pf.keep_with_next = True
    r = p.add_run(title)
    style_run(r, size_pt=13.0, bold=True)
    return p


def add_code_block(doc: docx.Document, code_text: str):
    """Render clean pure-white T-SQL/tree listing with subtle thin left border and 10.5pt Times New Roman."""
    lines = code_text.strip().splitlines()
    for i, ln in enumerate(lines):
        p = doc.add_paragraph()
        p.style = doc.styles["Normal"]
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        pf = p.paragraph_format
        pf.left_indent = Cm(0.45)
        pf.right_indent = Cm(0.2)
        pf.space_before = Pt(2 if i == 0 else 0)
        pf.space_after = Pt(4 if i == len(lines) - 1 else 0)
        pf.line_spacing = 1.15
        pPr = p._p.get_or_add_pPr()
        pBdr = parse_xml(
            f'<w:pBdr {nsdecls("w")}>'
            f'  <w:left w:val="single" w:sz="6" w:space="6" w:color="666666"/>'
            f'</w:pBdr>'
        )
        pPr.append(pBdr)
        # Preserve leading indentation visually with non-breaking spaces so Word renders SQL structure neatly
        stripped = ln.lstrip(" ")
        leading = len(ln) - len(stripped)
        display_line = ("\u00A0" * leading) + stripped
        r = p.add_run(display_line if display_line else " ")
        style_run(r, size_pt=10.5, bold=False)


def format_table_full_width(table: docx.table.Table, col_widths_cm: list[float], thin_borders: bool = True):
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    tblPr = table._tbl.tblPr
    tblW = tblPr.find(qn("w:tblW"))
    if tblW is not None:
        tblPr.remove(tblW)
    total_dxa = int(sum(col_widths_cm) * 567)
    tblPr.append(parse_xml(f'<w:tblW {nsdecls("w")} w:w="{total_dxa}" w:type="dxa"/>'))

    tblLayout = tblPr.find(qn("w:tblLayout"))
    if tblLayout is not None:
        tblPr.remove(tblLayout)
    tblPr.append(parse_xml(f'<w:tblLayout {nsdecls("w")} w:type="fixed"/>'))

    old_bdr = tblPr.find(qn("w:tblBorders"))
    if old_bdr is not None:
        tblPr.remove(old_bdr)
    if thin_borders:
        tblPr.append(
            parse_xml(
                f'<w:tblBorders {nsdecls("w")}>'
                f'  <w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/>'
                f'  <w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/>'
                f'  <w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/>'
                f'  <w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/>'
                f'  <w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000"/>'
                f'  <w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000"/>'
                f'</w:tblBorders>'
            )
        )
    else:
        tblPr.append(
            parse_xml(
                f'<w:tblBorders {nsdecls("w")}>'
                f'  <w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/>'
                f'  <w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/>'
                f'</w:tblBorders>'
            )
        )

    for r_idx, row in enumerate(table.rows):
        trPr = row._tr.get_or_add_trPr()
        if trPr.find(qn("w:cantSplit")) is None:
            trPr.append(OxmlElement("w:cantSplit"))
        if thin_borders and r_idx == 0 and trPr.find(qn("w:tblHeader")) is None:
            trPr.append(OxmlElement("w:tblHeader"))
        for c_idx, cell in enumerate(row.cells):
            cell.width = Cm(col_widths_cm[c_idx])
            tcPr = cell._tc.get_or_add_tcPr()
            tcW = tcPr.find(qn("w:tcW"))
            if tcW is not None:
                tcPr.remove(tcW)
            dxa = int(col_widths_cm[c_idx] * 567)
            tcPr.append(parse_xml(f'<w:tcW {nsdecls("w")} w:w="{dxa}" w:type="dxa"/>'))
            # Pure white background (#FFFFFF) - no shading decoration
            shd = tcPr.find(qn("w:shd"))
            if shd is not None:
                tcPr.remove(shd)
            # Clean cell margins
            tcMar = tcPr.find(qn("w:tcMar"))
            if tcMar is not None:
                tcPr.remove(tcMar)
            tcPr.append(
                parse_xml(
                    f'<w:tcMar {nsdecls("w")}>'
                    f'  <w:top w:w="55" w:type="dxa"/>'
                    f'  <w:left w:w="85" w:type="dxa"/>'
                    f'  <w:bottom w:w="55" w:type="dxa"/>'
                    f'  <w:right w:w="85" w:type="dxa"/>'
                    f'</w:tcMar>'
                )
            )
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER


def set_cell_text(
    cell,
    text: str,
    bold: bool = False,
    italic: bool = False,
    size_pt: float = 11.0,
    align=WD_ALIGN_PARAGRAPH.LEFT,
):
    p = cell.paragraphs[0]
    p.alignment = align
    p.paragraph_format.space_before = Pt(1)
    p.paragraph_format.space_after = Pt(1)
    p.paragraph_format.line_spacing = 1.15
    for r in list(p.runs):
        r._element.getparent().remove(r._element)
    r = p.add_run(text)
    style_run(r, size_pt=size_pt, bold=bold, italic=italic)


def main():
    bak = backup_docx()
    print("Backed up current docx to:", bak)
    sql_parts = extract_sql_sections(SQL_PATH)

    doc = docx.Document(DOCX_PATH)

    # 1. Clean heading '1. Danh mục tài liệu tham khảo...' (remove ' chuẩn gợi ý' template artifact if present)
    for p in doc.paragraphs:
        if p.text.strip().startswith("1. Danh mục tài liệu tham khảo"):
            for r in list(p.runs):
                r._element.getparent().remove(r._element)
            r = p.add_run("1. Danh mục tài liệu tham khảo (Trình bày theo chuẩn APA 7th)")
            style_run(r, size_pt=13.0, bold=True)
            break

    # 2. Locate '2. Phụ lục' and remove only the stub paragraphs after it
    phu_luc_idx = None
    for i, p in enumerate(doc.paragraphs):
        if p.text.strip() == "2. Phụ lục":
            phu_luc_idx = i
            break
    if phu_luc_idx is None:
        raise RuntimeError("Không tìm thấy mục '2. Phụ lục' trong tài liệu.")

    # Remove all body elements (paragraphs & tables) strictly after '2. Phụ lục' except final sectPr
    body_el = doc._body._body
    anchor_el = doc.paragraphs[phu_luc_idx]._element
    removed_count = 0
    found_anchor = False
    for child in list(body_el):
        if child is anchor_el:
            found_anchor = True
            continue
        if found_anchor and not child.tag.endswith("}sectPr"):
            body_el.remove(child)
            removed_count += 1

    print(f"Cleared {removed_count} trailing body elements after '2. Phụ lục'.")

    # ===================== PHỤ LỤC A =====================
    add_body_para(
        doc,
        "Phụ lục A. Toàn bộ tệp kịch bản SQL (.sql): Cấu trúc tạo bảng, Ràng buộc, Dữ liệu mẫu, Views, Stored Procedures và Triggers",
        bold=True,
        size_pt=12.0,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        space_before=6,
        space_after=4,
        keep_with_next=True,
    )
    add_body_para(
        doc,
        "Toàn bộ tệp kịch bản SQL chuẩn hóa cho hệ thống WinMart được lưu tại docs_tieuluan_clean/WinMart_27Tables_ChuanHoa.sql "
        "(hợp nhất và chuẩn hóa đồng bộ từ bộ script phát triển database/01_tao_bang_va_du_lieu.sql đến 06_seed_retail_core.sql). "
        "Kịch bản bao gồm đầy đủ lệnh tạo Cơ sở dữ liệu QuanLyWinMart, cấu trúc 27 bảng kèm các ràng buộc toàn vẹn "
        "(PRIMARY KEY, FOREIGN KEY, UNIQUE, CHECK, DEFAULT), bộ dữ liệu mẫu cho toàn bộ 27 bảng, cùng hệ thống Triggers, "
        "Views, Stored Procedures, Indexes và truy vấn T-SQL nghiệp vụ được liệt kê chi tiết dưới đây:",
        size_pt=12.0,
    )

    add_body_para(
        doc,
        "Bảng A.1. Tóm tắt các thành phần trong tệp kịch bản SQL nộp kèm (WinMart_27Tables_ChuanHoa.sql)",
        bold=True,
        italic=True,
        size_pt=11.5,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        space_before=2,
        space_after=4,
        keep_with_next=True,
    )
    sql_summary_rows = [
        ("STT", "Mục trong Phụ lục A", "Nội dung chi tiết trong kịch bản SQL (.sql)", "Số lượng"),
        ("1", "Mục A.1", "Khởi tạo CSDL QuanLyWinMart, tạo 15 bảng lõi cùng đầy đủ PK, FK, UNIQUE, CHECK, DEFAULT.", "15 bảng"),
        ("2", "Mục A.2", "Tạo 12 bảng mở rộng nghiệp vụ (Cấu hình kho, Lô hàng FEFO, Biến động kho, Khuyến mãi PV, Lịch sử giá, Ví điểm, HĐĐT).", "12 bảng"),
        ("3", "Mục A.3", "Các lệnh INSERT INTO nạp bộ dữ liệu mẫu thực tế cho toàn bộ 27 bảng (10–12 bản ghi/bảng).", "27 bảng"),
        ("4", "Mục A.4", "Hệ thống Triggers kiểm soát tồn kho bán hàng/nhập kho/hủy hàng và kiểm tra giá khuyến mãi.", "4 Triggers"),
        ("5", "Mục A.5", "Hệ thống Views tổng hợp cảnh báo tồn thấp/cận hạn, khuyến mãi hiệu lực, doanh thu và đối soát ca.", "5 Views"),
        ("6", "Mục A.6", "Hệ thống Stored Procedures dùng TRANSACTION đảm bảo toàn vẹn giao dịch thanh toán, đổi giá, chốt ca.", "5 Procedures"),
        ("7", "Mục A.7 & A.8", "Hệ thống Indexes tối ưu truy xuất dữ liệu và 10 truy vấn T-SQL nghiệp vụ (Q1 – Q10).", "8 Indexes + 10 Truy vấn"),
    ]
    sql_sum_widths = [1.2, 2.8, 9.32, 2.6]  # sum = 15.92 cm
    t_sql_sum = doc.add_table(rows=len(sql_summary_rows), cols=4)
    for r_i, row_data in enumerate(sql_summary_rows):
        for c_i, val in enumerate(row_data):
            is_hdr = r_i == 0
            al = WD_ALIGN_PARAGRAPH.CENTER if (is_hdr or c_i in (0, 1, 3)) else WD_ALIGN_PARAGRAPH.LEFT
            set_cell_text(t_sql_sum.rows[r_i].cells[c_i], val, bold=is_hdr or (c_i == 1), size_pt=10.5, align=al)
    format_table_full_width(t_sql_sum, sql_sum_widths, thin_borders=True)

    add_body_para(
        doc,
        "A.1. Khởi tạo Cơ sở dữ liệu và Cấu trúc 15 bảng lõi kèm ràng buộc toàn vẹn",
        bold=True,
        size_pt=12.0,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        space_before=6,
        keep_with_next=True,
    )
    add_code_block(doc, sql_parts["ddl_core"])

    add_body_para(
        doc,
        "A.2. Cấu trúc 12 bảng mở rộng nghiệp vụ thực tế kèm ràng buộc toàn vẹn",
        bold=True,
        size_pt=12.0,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        space_before=6,
        keep_with_next=True,
    )
    add_code_block(doc, sql_parts["ddl_ext"])

    add_body_para(
        doc,
        "A.3. Toàn bộ câu lệnh INSERT INTO nạp dữ liệu mẫu cho 27 bảng",
        bold=True,
        size_pt=12.0,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        space_before=6,
        keep_with_next=True,
    )
    add_code_block(doc, sql_parts["seed"])

    add_body_para(
        doc,
        "A.4. Hệ thống 4 Triggers tự động cập nhật tồn kho và kiểm soát giá khuyến mãi",
        bold=True,
        size_pt=12.0,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        space_before=6,
        keep_with_next=True,
    )
    add_code_block(doc, sql_parts["triggers"])

    add_body_para(
        doc,
        "A.5. Hệ thống 5 Views tổng hợp dữ liệu nghiệp vụ",
        bold=True,
        size_pt=12.0,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        space_before=6,
        keep_with_next=True,
    )
    add_code_block(doc, sql_parts["views"])

    add_body_para(
        doc,
        "A.6. Hệ thống 5 Stored Procedures xử lý giao dịch an toàn (Transaction)",
        bold=True,
        size_pt=12.0,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        space_before=6,
        keep_with_next=True,
    )
    add_code_block(doc, sql_parts["sps"])

    add_body_para(
        doc,
        "A.7. Hệ thống 8 Indexes tối ưu hiệu năng truy vấn",
        bold=True,
        size_pt=12.0,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        space_before=6,
        keep_with_next=True,
    )
    add_code_block(doc, sql_parts["indexes"])

    add_body_para(
        doc,
        "A.8. Bộ 10 câu truy vấn T-SQL khai thác dữ liệu nghiệp vụ (Q1 – Q10)",
        bold=True,
        size_pt=12.0,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        space_before=6,
        keep_with_next=True,
    )
    add_code_block(doc, sql_parts["queries"])

    # ===================== PHỤ LỤC B =====================
    add_body_para(
        doc,
        "Phụ lục B. Kho lưu trữ mã nguồn, Tệp README.md hướng dẫn cài đặt và Video demo minh họa",
        bold=True,
        size_pt=12.0,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        space_before=8,
        space_after=4,
        keep_with_next=True,
    )
    add_body_para(
        doc,
        "Đáp ứng yêu cầu nộp kèm mã nguồn, tài liệu hướng dẫn cài đặt (README.md) và video demo minh họa hoạt động "
        "của Website (3–5 phút), nhóm tổng hợp đầy đủ các đường dẫn tài nguyên thực tế cùng cấu trúc dự án và hướng dẫn "
        "triển khai dưới đây:",
        size_pt=12.0,
    )

    add_body_para(
        doc,
        "B.1. Đường dẫn kho lưu trữ mã nguồn, Website triển khai và Video demo",
        bold=True,
        size_pt=12.0,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        keep_with_next=True,
    )
    add_body_para(
        doc,
        "Bảng B.1. Danh mục tài nguyên mã nguồn, README.md và video demo nộp kèm tiểu luận",
        bold=True,
        italic=True,
        size_pt=11.5,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        space_before=2,
        space_after=4,
        keep_with_next=True,
    )

    deliverable_rows = [
        ("STT", "Hạng mục nộp kèm", "Đường dẫn / Tên tệp thực tế", "Ghi chú kiểm tra"),
        (
            "1",
            "Kho lưu trữ mã nguồn (GitHub)",
            "https://github.com/thaohuyen11112000-tech/QuanLyWinMart",
            "Chứa trọn vẹn database/, winmart_backend/, winmart_frontend/, docs_tieuluan_clean/ và tệp README.md.",
        ),
        (
            "2",
            "Tệp README.md hướng dẫn cài đặt",
            "README.md (tại thư mục gốc dự án QuanLyWinMart)",
            "Trình bày yêu cầu môi trường, các bước khôi phục SQL Server, chạy Backend/Frontend và tài khoản kiểm thử (xem chi tiết tại Mục B.3).",
        ),
        (
            "3",
            "Địa chỉ Website & API triển khai trực tuyến",
            "Frontend: https://quan-ly-winmart-weld.vercel.app/\nBackend & Swagger: https://quanlywinmart.onrender.com/docs",
            "Phục vụ giảng viên truy cập kiểm thử trực tiếp các phân hệ Khách hàng, POS, Kho, Nhân sự và Báo cáo.",
        ),
        (
            "4",
            "Video demo minh họa Website (3–5 phút)",
            "[CHÈN ĐƯỜNG DẪN VIDEO DEMO: Google Drive / YouTube]",
            "Thời lượng 3–5 phút; quay minh họa theo kịch bản 5 phân cảnh chuẩn tại Mục B.3 bên dưới.",
        ),
    ]
    deliv_widths = [1.2, 3.8, 5.72, 5.2]  # sum = 15.92 cm
    t_deliv = doc.add_table(rows=len(deliverable_rows), cols=4)
    for r_i, row_data in enumerate(deliverable_rows):
        for c_i, val in enumerate(row_data):
            is_hdr = r_i == 0
            al = WD_ALIGN_PARAGRAPH.CENTER if (is_hdr or c_i == 0) else WD_ALIGN_PARAGRAPH.LEFT
            set_cell_text(t_deliv.rows[r_i].cells[c_i], val, bold=is_hdr or (c_i == 1), size_pt=10.5, align=al)
    format_table_full_width(t_deliv, deliv_widths, thin_borders=True)

    add_body_para(
        doc,
        "B.2. Cây thư mục mã nguồn và Danh mục API kết nối Cơ sở dữ liệu",
        bold=True,
        size_pt=12.0,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        space_before=6,
        keep_with_next=True,
    )
    repo_tree = "\n".join(
        [
            "QuanLyWinMart/",
            "├── README.md — Tài liệu hướng dẫn cài đặt và chạy thử nghiệm hệ thống",
            "├── database/ — Kịch bản SQL thiết lập và nâng cấp CSDL",
            "│   ├── 01_tao_bang_va_du_lieu.sql — Tạo 15 bảng lõi & dữ liệu mẫu ban đầu",
            "│   ├── 02_trigger_va_view.sql — Cài đặt Trigger & View nghiệp vụ",
            "│   ├── 03_nang_cap_cau_truc_du_lieu.sql — Bổ sung ràng buộc & chuẩn hóa bảng",
            "│   ├── 04_toi_uu_nghiep_vu.sql — Stored Procedures & tối ưu truy vấn",
            "│   ├── 05_retail_core_modules.sql — 12 bảng mở rộng (FEFO, ví điểm, HĐĐT)",
            "│   └── 06_seed_retail_core.sql — Dữ liệu mẫu mở rộng cho 12 bảng",
            "├── winmart_backend/ — Backend Python + FastAPI + Uvicorn",
            "│   ├── main.py — Phiên bản API kết nối SQL Server qua pyodbc",
            "│   ├── main_online.py — Máy chủ API triển khai chính & quản trị",
            "│   ├── retail_core.py — Router /api/retail/* xử lý lô FEFO, ví điểm, HĐĐT",
            "│   └── requirements.txt — fastapi, uvicorn, sqlalchemy, pydantic, psycopg",
            "├── winmart_frontend/src/ — Frontend ReactJS (Vite)",
            "│   ├── App.jsx & api.js — Điều hướng phân quyền & tầng gọi REST API",
            "│   ├── pages/ — CustomerStoreView, Login, PosPage, WarehousePage, StaffShiftPage, PromoReportPage",
            "│   └── components/ & utils/ — RevenueCharts, EInvoiceModal, VnpayGatewayModal",
            "└── docs_tieuluan_clean/ — Tài liệu tiểu luận & script SQL chuẩn hóa 27 bảng",
            "    └── WinMart_27Tables_ChuanHoa.sql — Script SQL hợp nhất 27 bảng, Views, SP, Triggers",
        ]
    )
    add_code_block(doc, repo_tree)

    add_body_para(
        doc,
        "Bảng B.2. Danh mục các nhóm API kết nối Cơ sở dữ liệu trong hệ thống WinMart",
        bold=True,
        italic=True,
        size_pt=11.5,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        space_before=4,
        space_after=4,
        keep_with_next=True,
    )

    api_rows = [
        ("STT", "Nhóm nghiệp vụ", "Phương thức & Endpoint tiêu biểu", "Bảng CSDL tương tác", "Chức năng xử lý dữ liệu"),
        ("1", "Đăng nhập & Phân quyền", "POST /api/login", "TAIKHOAN, NHANVIEN", "Xác thực tài khoản nội bộ, trả về mã nhân viên, họ tên và chức vụ phân quyền."),
        ("2", "Bán hàng POS & Hội viên", "GET /api/pos/products; GET / POST /api/pos/customers/{sdt}", "SANPHAM, APDUNG, CTKHUYENMAI, KHACHHANG", "Tải danh mục hàng bán kèm giá khuyến mãi hiệu lực; tra cứu và đăng ký hội viên WinX."),
        ("3", "Thanh toán POS & Chốt ca", "POST /api/pos/checkout; GET /api/pos/invoices; POST /api/pos/close-shift", "HOADON, GOM, CALAMVIEC, SANPHAM, KHACHHANG", "Lưu hóa đơn trong Transaction, kích hoạt trừ kho, cộng điểm tích lũy và đối soát tiền két cuối ca."),
        ("4", "Quản lý Kho, Nhập & Hủy", "GET / POST / PUT / DELETE /api/warehouse/products; POST /import; POST /dispose", "SANPHAM, LOAISANPHAM, NHACUNGCAP, PHIEUNHAPHANG, NHAP, PHIEUHUYHANG, HUY", "Theo dõi tồn kho và hạn sử dụng; lập phiếu nhập hàng mới hoặc phiếu xuất hủy hàng quá hạn."),
        ("5", "Lô hàng FEFO & Biến động kho", "GET /api/retail/lots; GET /api/retail/category-configs; GET / POST /api/retail/movements", "LOHANG, CAUHINHKHO, BIENDONGKHO", "Quản lý tồn theo lô HSD (ưu tiên FEFO), cấu hình ngưỡng tồn thấp từng loại và ghi sổ nhật ký biến động."),
        ("6", "Khuyến mãi phạm vi & Lịch sử giá", "GET / POST /api/manager/promotions; POST /api/retail/pricing/bulk; GET /api/retail/pricing/history", "CTKHUYENMAI, APDUNG, KHUYENMAIPV, PHAMVIKM, LICHSUGIA", "Thiết lập khuyến mãi theo loại/sản phẩm, cập nhật giá hàng loạt và lưu vết giá cũ – giá mới."),
        ("7", "Hóa đơn điện tử & Ví điểm", "POST /api/retail/invoices; POST .../cancel; GET /api/retail/loyalty/{code}/ledger", "HOADONDIENTU, CHITIETHDDT, PHANBOLO, THANHTOANDT, TAIKHOANDIEM, GIAODICHDIEM", "Tạo hóa đơn điện tử đa kênh/VNPAY QR, phân bổ xuất theo lô, tiêu/hoàn điểm có khóa chống trùng lặp."),
        ("8", "Nhân sự & Phân ca làm việc", "GET / POST /api/manager/staff; POST /api/manager/shifts", "NHANVIEN, TAIKHOAN, CALAMVIEC", "Quản lý hồ sơ nhân viên, cấp tài khoản đăng nhập hệ thống và phân công ca làm việc."),
        ("9", "Báo cáo & Biểu đồ thống kê", "GET /api/reports/summary; GET /api/reports/drilldown; GET /api/retail/reports/charts", "HOADON, HOADONDIENTU, SANPHAM, CALAMVIEC, THANHTOANDT", "Tổng hợp KPI doanh thu theo ngày/ca/kênh thanh toán, top sản phẩm bán chạy và cảnh báo cận hạn."),
    ]
    api_widths = [1.2, 2.7, 4.35, 3.5, 4.17]  # sum = 15.92 cm
    t_api = doc.add_table(rows=len(api_rows), cols=5)
    for r_i, row_data in enumerate(api_rows):
        for c_i, val in enumerate(row_data):
            is_hdr = r_i == 0
            al = WD_ALIGN_PARAGRAPH.CENTER if (is_hdr or c_i == 0) else WD_ALIGN_PARAGRAPH.LEFT
            set_cell_text(t_api.rows[r_i].cells[c_i], val, bold=is_hdr or (c_i == 1), size_pt=10.5, align=al)
    format_table_full_width(t_api, api_widths, thin_borders=True)

    add_body_para(
        doc,
        "B.3. Tóm tắt nội dung tệp README.md hướng dẫn cài đặt và Kịch bản Video demo (3–5 phút)",
        bold=True,
        size_pt=12.0,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        space_before=6,
        keep_with_next=True,
    )
    add_body_para(
        doc,
        "• Yêu cầu môi trường: Microsoft SQL Server 2019/2022 + SSMS + ODBC Driver 17/18 for SQL Server; Python >= 3.10 "
        "(fastapi, uvicorn, sqlalchemy, pydantic, pyodbc); Node.js >= 18 và npm.",
        size_pt=12.0,
    )
    add_body_para(
        doc,
        "• Bước 1 (Khôi phục CSDL SQL Server): Mở SSMS kết nối localhost, mở tệp docs_tieuluan_clean/WinMart_27Tables_ChuanHoa.sql "
        "và nhấn Execute (F5) để khởi tạo cơ sở dữ liệu QuanLyWinMart gồm 27 bảng, dữ liệu mẫu, 4 Triggers, 5 Views, 5 Stored Procedures và 8 Indexes.",
        size_pt=12.0,
    )
    add_body_para(
        doc,
        "• Bước 2 (Khởi chạy Backend FastAPI): Tại winmart_backend/, cài thư viện bằng pip install -r requirements.txt "
        "(kèm pyodbc nếu kết nối SQL Server cục bộ) và chạy lệnh uvicorn main:app --reload --port 8000 (hoặc uvicorn main_online:app --reload --port 8000). "
        "Truy cập http://127.0.0.1:8000/docs để kiểm thử Swagger UI.",
        size_pt=12.0,
    )
    add_body_para(
        doc,
        "• Bước 3 (Khởi chạy Frontend ReactJS): Tại winmart_frontend/, chạy npm install và npm run dev (mở http://localhost:5173). "
        "Tạo tệp .env.local cấu hình VITE_API_BASE_URL=http://127.0.0.1:8000 khi trỏ về máy chủ cục bộ; sử dụng tài khoản an_nv01 (Cửa hàng trưởng), "
        "binh_nv02 (Thu ngân) hoặc cuong_nv03 (Nhân viên kho) để kiểm thử đầy đủ phân quyền.",
        size_pt=12.0,
    )
    add_body_para(
        doc,
        "• Nội dung minh họa trong Video Demo (3–5 phút): (1) 00:00–00:50: Giới thiệu nhanh mô hình 27 bảng trên SSMS và API Swagger; "
        "(2) 00:50–01:50: Luồng Khách hàng trực tuyến (lọc hàng còn hạn, giỏ hàng, chọn địa chỉ/giờ giao, quy đổi điểm WinX và thanh toán VNPAY QR); "
        "(3) 01:50–03:00: Đăng nhập chế độ Nhân viên (POS bán hàng, quét/thêm món, tra cứu hội viên, xuất hóa đơn và chốt ca thu ngân); "
        "(4) 03:00–04:00: Quản lý Kho & Lô FEFO (cảnh báo tồn thấp theo loại, cận date, nhập hàng và xuất hủy tự động cập nhật BIENDONGKHO); "
        "(5) 04:00–04:50: Nhân sự & Phân ca, Khuyến mãi phạm vi, Biểu đồ doanh thu và xuất báo cáo CSV.",
        size_pt=12.0,
    )

    # ===================== SECTION 3: PHÂN CÔNG CÔNG VIỆC =====================
    add_heading3(doc, "3. Phân công công việc và tỉ lệ hoàn thành của các thành viên")
    add_body_para(
        doc,
        "Đề tài “Hệ thống quản lý cửa hàng tiện lợi WinMart” được thực hiện bởi nhóm gồm hai thành viên lớp Tin 2A "
        "(Hà Nguyễn Thảo Huyền – 25S1020046 và Lê Văn Phong – 25S1020078) dưới sự hướng dẫn của giảng viên Nguyễn Thị Hương Giang. "
        "Trong suốt quá trình thực hiện, hai thành viên phân chia cụ thể từng mảng công việc theo thế mạnh, đồng thời phối hợp "
        "kiểm tra chéo để bảo đảm tính thống nhất giữa mô hình Cơ sở dữ liệu trên SQL Server, tầng dịch vụ API và toàn văn báo cáo tiểu luận.",
        size_pt=12.0,
    )

    add_body_para(
        doc,
        "Bảng C.1. Bảng phân công công việc chi tiết theo từng giai đoạn và tỉ lệ hoàn thành",
        bold=True,
        italic=True,
        size_pt=11.5,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        space_before=4,
        space_after=4,
        keep_with_next=True,
    )

    work_rows = [
        (
            "STT",
            "Giai đoạn / Hạng mục công việc chi tiết",
            "Phụ trách chính",
            "Phối hợp / Kiểm tra chéo",
            "Tỉ lệ hoàn thành",
        ),
        (
            "1",
            "Khảo sát hiện trạng cửa hàng WinMart, xây dựng 25 câu hỏi phỏng vấn, tổng hợp ưu/nhược điểm và đặc tả yêu cầu hệ thống (Phần A, Chương 3, Chương 4).",
            "Hà Nguyễn Thảo Huyền\n(25S1020046)",
            "Lê Văn Phong\n(25S1020078)",
            "100%",
        ),
        (
            "2",
            "Thiết kế mô hình Thực thể – Liên kết (E-R tổng quát & 3 cụm chi tiết), chuyển đổi Lược đồ quan hệ 27 bảng, chứng minh chuẩn hóa 1NF–2NF–3NF/BCNF và lập Từ điển dữ liệu (Mục 5.1).",
            "Lê Văn Phong\n(25S1020078)",
            "Hà Nguyễn Thảo Huyền\n(25S1020046)",
            "100%",
        ),
        (
            "3",
            "Cài đặt CSDL 27 bảng trên SQL Server (WinMart_27Tables_ChuanHoa.sql), nhập dữ liệu mẫu thực tế (≥10–15 bản ghi/bảng), chụp ảnh Database Diagram và kết quả truy vấn trên SSMS (Mục 5.2).",
            "Hà Nguyễn Thảo Huyền\n(25S1020046)",
            "Lê Văn Phong\n(25S1020078)",
            "100%",
        ),
        (
            "4",
            "Xây dựng & chạy thử nghiệm 10 truy vấn T-SQL, 4 Triggers, 5 Views, 5 Stored Procedures dùng TRANSACTION và 8 Indexes tối ưu hiệu năng truy xuất (Mục 5.3 & Phụ lục A).",
            "Lê Văn Phong\n(25S1020078)",
            "Hà Nguyễn Thảo Huyền\n(25S1020046)",
            "100%",
        ),
        (
            "5",
            "Phát triển tầng Backend Python/FastAPI kết nối CSDL (main.py, main_online.py, retail_core.py) và giao diện ReactJS (POS, Kho/FEFO, Nhân sự, Khuyến mãi & Báo cáo, Kênh mua sắm trực tuyến) (Mục 5.4 & 5.5).",
            "Lê Văn Phong (Backend)\nHà Nguyễn Thảo Huyền (Frontend)",
            "Cùng ghép nối API và kiểm thử chéo",
            "100%",
        ),
        (
            "6",
            "Thiết kế và thực thi bộ kiểm thử nghiệp vụ (Test Cases), viết Chương 6 (Kết luận & Hướng phát triển), rà soát tài liệu tham khảo APA 7th, hoàn thiện Phụ lục và định dạng Word toàn bài.",
            "Hà Nguyễn Thảo Huyền &\nLê Văn Phong",
            "Kiểm tra chéo toàn bộ báo cáo",
            "100%",
        ),
    ]
    work_widths = [1.2, 6.72, 3.25, 2.75, 2.0]  # sum = 15.92 cm
    t_work = doc.add_table(rows=len(work_rows), cols=5)
    for r_i, row_data in enumerate(work_rows):
        for c_i, val in enumerate(row_data):
            is_hdr = r_i == 0
            al = WD_ALIGN_PARAGRAPH.CENTER if (is_hdr or c_i in (0, 2, 3, 4)) else WD_ALIGN_PARAGRAPH.LEFT
            set_cell_text(
                t_work.rows[r_i].cells[c_i],
                val,
                bold=is_hdr or (c_i == 4),
                size_pt=10.5,
                align=al,
            )
    format_table_full_width(t_work, work_widths, thin_borders=True)

    add_body_para(
        doc,
        "Bảng C.2. Tổng hợp tỉ lệ hoàn thành và mức độ đóng góp của từng thành viên",
        bold=True,
        italic=True,
        size_pt=11.5,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        space_before=8,
        space_after=4,
        keep_with_next=True,
    )

    summary_rows = [
        (
            "STT",
            "Họ và tên sinh viên",
            "MSSV",
            "Nhiệm vụ trọng tâm đảm nhận",
            "Hoàn thành phần việc",
            "Tỉ lệ đóng góp chung",
        ),
        (
            "1",
            "Hà Nguyễn Thảo Huyền",
            "25S1020046",
            "Khảo sát nghiệp vụ & đặc tả (Chương 3–4); Cài đặt CSDL & dữ liệu mẫu 27 bảng trên SSMS (Mục 5.2); Giao diện Frontend ReactJS; Tổng hợp, kiểm thử giao diện và biên tập báo cáo.",
            "100%",
            "50%",
        ),
        (
            "2",
            "Lê Văn Phong",
            "25S1020078",
            "Thiết kế E-R, Lược đồ quan hệ, Chuẩn hóa 3NF/BCNF & Từ điển dữ liệu (Mục 5.1); Lập trình T-SQL (Triggers, Views, Stored Procedures, Indexes, 10 truy vấn); Backend FastAPI & kiểm thử giao dịch.",
            "100%",
            "50%",
        ),
        (
            "",
            "Tổng cộng toàn nhóm",
            "—",
            "Hoàn thành đầy đủ 27 bảng CSDL SQL Server, hệ thống Web vận hành ổn định và toàn bộ báo cáo tiểu luận theo đúng đề cương.",
            "100%",
            "100%",
        ),
    ]
    sum_widths = [1.2, 3.2, 2.55, 5.17, 1.9, 1.9]  # sum = 15.92 cm
    t_sum = doc.add_table(rows=len(summary_rows), cols=6)
    for r_i, row_data in enumerate(summary_rows):
        is_total = r_i == len(summary_rows) - 1
        for c_i, val in enumerate(row_data):
            is_hdr = r_i == 0
            al = WD_ALIGN_PARAGRAPH.CENTER if (is_hdr or c_i in (0, 2, 4, 5)) else WD_ALIGN_PARAGRAPH.LEFT
            set_cell_text(
                t_sum.rows[r_i].cells[c_i],
                val,
                bold=is_hdr or is_total or (c_i == 1),
                size_pt=10.5,
                align=al,
            )
    format_table_full_width(t_sum, sum_widths, thin_borders=True)

    add_body_para(
        doc,
        "Nhận xét chung: Cả hai thành viên đều tham gia đầy đủ các buổi thảo luận, hoàn thành đúng tiến độ từng giai đoạn "
        "và chịu trách nhiệm đồng đều (50% – 50%) đối với chất lượng mô hình Cơ sở dữ liệu, mã nguồn thực nghiệm và văn bản tiểu luận.",
        italic=True,
        size_pt=11.5,
        space_before=6,
        space_after=8,
        keep_with_next=True,
    )

    # Borderless 2-column member confirmation footer
    t_sign = doc.add_table(rows=2, cols=2)
    set_cell_text(t_sign.rows[0].cells[0], "Thành viên thực hiện 1", bold=True, size_pt=11.5, align=WD_ALIGN_PARAGRAPH.CENTER)
    set_cell_text(t_sign.rows[0].cells[1], "Thành viên thực hiện 2", bold=True, size_pt=11.5, align=WD_ALIGN_PARAGRAPH.CENTER)
    set_cell_text(
        t_sign.rows[1].cells[0],
        "\nHà Nguyễn Thảo Huyền\nMSSV: 25S1020046",
        bold=False,
        size_pt=11.5,
        align=WD_ALIGN_PARAGRAPH.CENTER,
    )
    set_cell_text(
        t_sign.rows[1].cells[1],
        "\nLê Văn Phong\nMSSV: 25S1020078",
        bold=False,
        size_pt=11.5,
        align=WD_ALIGN_PARAGRAPH.CENTER,
    )
    format_table_full_width(t_sign, [7.96, 7.96], thin_borders=False)

    doc.save(DOCX_PATH)
    print("Saved updated DOCX cleanly:", DOCX_PATH)
    print("Total tables now:", len(doc.tables))


if __name__ == "__main__":
    main()
