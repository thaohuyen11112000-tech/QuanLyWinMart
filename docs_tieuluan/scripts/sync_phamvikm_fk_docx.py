import shutil
import zipfile
from pathlib import Path
import docx
from docx.shared import Pt, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(r"C:\Users\USER\OneDrive\Desktop\Tiểu luận\QuanLyWinMart")
DOCX_PATH = ROOT / "docs_tieuluan" / "TieuLuan_WinMart.docx"
BACKUP_PATH = Path(r"C:\Users\USER\.gemini\antigravity\brain\aaeda903-e94a-49ed-9a56-8f6ece5a5278\scratch\TieuLuan_WinMart.pre_fk.docx")
ASSETS = ROOT / "docs_tieuluan" / "assets"


def set_run_tnr(run, size_pt=12, bold=False, underline=False):
    run.font.name = "Times New Roman"
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.insert(0, rfonts)
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        rfonts.set(qn(attr), "Times New Roman")
    run.font.size = Pt(size_pt)
    run.font.color.rgb = RGBColor(0, 0, 0)
    run.bold = bold
    run.underline = underline


def replace_paragraph_runs(para, segments, size_pt=None):
    # Detect font size from existing first run if not specified
    if size_pt is None:
        for r in para.runs:
            if r.font.size is not None:
                size_pt = r.font.size.pt
                break
        if size_pt is None:
            size_pt = 13
    # Remove all existing w:r elements while keeping w:pPr
    for child in list(para._element):
        if child.tag == qn("w:r"):
            para._element.remove(child)
    for text, bold, underline in segments:
        r = para.add_run(text)
        set_run_tnr(r, size_pt=size_pt, bold=bold, underline=underline)


def clone_table_row_after(tbl, ref_row_idx):
    ref_tr = tbl.rows[ref_row_idx]._tr
    new_tr = OxmlElement("w:tr")
    for child in ref_tr:
        new_tr.append(OxmlElement.fromstring(child.xml) if hasattr(OxmlElement, "fromstring") else _deepcopy_xml(child))
    ref_tr.addnext(new_tr)
    return new_tr


def _deepcopy_xml(el):
    import copy
    return copy.deepcopy(el)


def copy_row_structure_and_set(tbl, ref_row_idx, insert_after_idx, cell_texts):
    import copy
    ref_tr = tbl.rows[ref_row_idx]._tr
    new_tr = copy.deepcopy(ref_tr)
    tbl.rows[insert_after_idx]._tr.addnext(new_tr)
    # Find inserted row object
    new_row = tbl.rows[insert_after_idx + 1]
    for c_idx, val in enumerate(cell_texts):
        cell = new_row.cells[c_idx]
        p = cell.paragraphs[0]
        # Keep existing size from ref cell if any
        sz = 12
        for r in tbl.rows[ref_row_idx].cells[c_idx].paragraphs[0].runs:
            if r.font.size is not None:
                sz = r.font.size.pt
                break
        replace_paragraph_runs(p, [(val, False, False)], size_pt=sz)
        for extra_p in cell.paragraphs[1:]:
            cell._tc.remove(extra_p._element)
    return new_row


def render_ssms_phamvikm_png(out_path: Path):
    rows_data = [
        ("PV01", "KMPV01", "Loại sản phẩm", "LSP01",    "LSP01", "NULL", "20.00"),
        ("PV02", "KMPV01", "Loại sản phẩm", "LSP02",    "LSP02", "NULL", "20.00"),
        ("PV03", "KMPV02", "Thương hiệu",   "Vinamilk", "NULL",  "NULL", "15.00"),
        ("PV04", "KMPV03", "Loại sản phẩm", "LSP04",    "LSP04", "NULL", "6000.00"),
        ("PV05", "KMPV04", "Mã sản phẩm",   "SP06",     "NULL",  "SP06", "8500.00"),
        ("PV06", "KMPV05", "Thương hiệu",   "MEATDeli", "NULL",  "NULL", "25.00"),
        ("PV07", "KMPV06", "Mã sản phẩm",   "SP08",     "NULL",  "SP08", "5000.00"),
        ("PV08", "KMPV07", "Loại sản phẩm", "LSP09",    "LSP09", "NULL", "10.00"),
        ("PV09", "KMPV08", "Mã sản phẩm",   "SP09",     "NULL",  "SP09", "12.00"),
        ("PV10", "KMPV10", "Loại sản phẩm", "LSP06",    "LSP06", "NULL", "10.00"),
    ]
    headers = ["", "MaPhamVi", "MaKMPV", "LoaiPhamVi", "GiaTriPhamVi", "MaLoai", "MaSP", "MucGiamRieng"]
    col_widths = [32, 82, 76, 108, 102, 72, 68, 104]
    row_h = 24
    w = sum(col_widths) + 1
    h = (len(rows_data) + 1) * row_h + 1

    font = ImageFont.truetype(r"C:\Windows\Fonts\segoeui.ttf", 12)
    img = Image.new("RGB", (w, h), "#FFFFFF")
    draw = ImageDraw.Draw(img)

    # Header row (SSMS grid look)
    x = 0
    for c_i, title in enumerate(headers):
        cw = col_widths[c_i]
        draw.rectangle([x, 0, x + cw, row_h], fill="#F0F0F0", outline="#D0D0D0")
        if title:
            draw.text((x + 6, 4), title, font=font, fill="#111111")
        x += cw

    for r_i, tup in enumerate(rows_data, start=1):
        y = r_i * row_h
        vals = [str(r_i)] + list(tup)
        x = 0
        for c_i, val in enumerate(vals):
            cw = col_widths[c_i]
            if c_i == 0:
                bg = "#F0F0F0"
            elif val == "NULL":
                bg = "#FFFFE1"
            elif r_i == 1 and c_i == 1:
                bg = "#EAF2FB"
            else:
                bg = "#FFFFFF"
            draw.rectangle([x, y, x + cw, y + row_h], fill=bg, outline="#D4D4D4")
            draw.text((x + 6, y + 4), val, font=font, fill="#111111")
            x += cw

    img.save(out_path, format="PNG")
    print("Rendered SSMS grid:", out_path, img.size)


def insert_paragraphs_after(para, new_lines, size_pt=12):
    import copy
    cur_p = para
    for line in new_lines:
        new_p = copy.deepcopy(cur_p._element)
        # Keep pPr, rebuild single run
        for child in list(new_p):
            if child.tag != qn("w:pPr"):
                new_p.remove(child)
        r = OxmlElement("w:r")
        rpr = OxmlElement("w:rPr")
        rf = OxmlElement("w:rFonts")
        for a in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
            rf.set(qn(a), "Times New Roman")
        rpr.append(rf)
        sz = OxmlElement("w:sz")
        sz.set(qn("w:val"), str(int(size_pt * 2)))
        szcs = OxmlElement("w:szCs")
        szcs.set(qn("w:val"), str(int(size_pt * 2)))
        rpr.append(sz)
        rpr.append(szcs)
        col = OxmlElement("w:color")
        col.set(qn("w:val"), "000000")
        rpr.append(col)
        r.append(rpr)
        t = OxmlElement("w:t")
        t.set(qn("xml:space"), "preserve")
        t.text = line
        r.append(t)
        new_p.append(r)
        cur_p._element.addnext(new_p)
        cur_p = docx.text.paragraph.Paragraph(new_p, cur_p._parent)


def update_docx():
    BACKUP_PATH.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(DOCX_PATH, BACKUP_PATH)
    print("Backup saved:", BACKUP_PATH)

    doc = docx.Document(str(DOCX_PATH))

    # 1. Mục 3.1.1 / 5.1.1 relationship descriptions (P[274], P[275])
    for idx, p in enumerate(doc.paragraphs):
        txt = p.text.strip()
        if txt.startswith("- Nhắm tới loại (Phạm vi KM – Loại sản phẩm):"):
            replace_paragraph_runs(p, [
                ("- Nhắm tới loại (Phạm vi KM – Loại sản phẩm): ", True, False),
                (
                    "Là mối quan hệ nhiều – một không bắt buộc (0,n) – (0,1) thông qua khóa ngoại MaLoai (cho phép NULL) trên bảng PHAMVIKM tham chiếu tới LOAISANPHAM(MaLoai), giúp giảm giá đồng loạt cả nhóm ngành hàng.",
                    False, False,
                ),
            ], size_pt=13)
            print("Updated P[274]:", idx)
        elif txt.startswith("- Nhắm tới sản phẩm (Phạm vi KM – Sản phẩm):"):
            replace_paragraph_runs(p, [
                ("- Nhắm tới sản phẩm (Phạm vi KM – Sản phẩm): ", True, False),
                (
                    "Là mối quan hệ nhiều – một không bắt buộc (0,n) – (0,1) thông qua khóa ngoại MaSP (cho phép NULL) trên bảng PHAMVIKM tham chiếu tới SANPHAM(MaSP), giúp gắn chiến dịch Khuyến mãi PV với từng Sản phẩm cụ thể.",
                    False, False,
                ),
            ], size_pt=13)
            print("Updated P[275]:", idx)

        # Bước 3 gộp lược đồ (P[375], P[376])
        elif txt.startswith("- Gộp lược đồ PHẠM VI KM với PHẠM VI"):
            replace_paragraph_runs(p, [
                ("- Gộp lược đồ ", False, False),
                ("PHẠM VI KM", True, False),
                (" với ", False, False),
                ("PHẠM VI", True, False),
                (", ", False, False),
                ("NHẮM TỚI LOẠI", True, False),
                (" và ", False, False),
                ("NHẮM TỚI SP", True, False),
                (" có khóa chung là MaPhamVi (gồm cặp thuộc tính phân loại LoaiPhamVi, GiaTriPhamVi và hai khóa ngoại tùy chọn MaLoai, MaSP cho phép NULL khi áp dụng theo Thương hiệu) thành:", False, False),
            ], size_pt=13)
            print("Updated P[375]:", idx)
        elif txt.startswith("PHẠM VI KM (MaPhamVi, MaKMPV, LoaiPhamVi, GiaTriPhamVi, MucGiamRieng)"):
            replace_paragraph_runs(p, [
                ("PHẠM VI KM (", False, False),
                ("MaPhamVi", False, True),
                (", MaKMPV, LoaiPhamVi, GiaTriPhamVi, MaLoai, MaSP, MucGiamRieng)", False, False),
            ], size_pt=13)
            print("Updated P[376]:", idx)

        # Bước 4 danh sách 27 lược đồ (P[411])
        elif txt.startswith("20. PHẠM VI KM (MaPhamVi, MaKMPV, LoaiPhamVi, GiaTriPhamVi, MucGiamRieng)"):
            replace_paragraph_runs(p, [
                ("20. PHẠM VI KM (", False, False),
                ("MaPhamVi", False, True),
                (", MaKMPV, LoaiPhamVi, GiaTriPhamVi, MaLoai, MaSP, MucGiamRieng)", False, False),
            ], size_pt=13)
            print("Updated P[411]:", idx)

    # 2. Từ điển dữ liệu Bảng 20 (PHAMVIKM) - Table 21
    tbl_pv = doc.tables[21]
    assert "MaPhamVi" in tbl_pv.rows[1].cells[1].text
    if not any("MaLoai" in r.cells[1].text for r in tbl_pv.rows):
        # Change STT of MucGiamRieng (row 5) to '7'
        replace_paragraph_runs(tbl_pv.rows[5].cells[0].paragraphs[0], [("7", False, False)], size_pt=12)
        # Insert MaLoai after row 4 (GiaTriPhamVi)
        copy_row_structure_and_set(
            tbl_pv, 2, 4,
            ["5", "MaLoai", "VARCHAR(10)", "FOREIGN KEY, NULL", "Mã loại sản phẩm áp dụng khuyến mãi (tham chiếu LOAISANPHAM)."]
        )
        # Insert MaSP after row 5 (MaLoai)
        copy_row_structure_and_set(
            tbl_pv, 2, 5,
            ["6", "MaSP", "VARCHAR(10)", "FOREIGN KEY, NULL", "Mã sản phẩm áp dụng khuyến mãi (tham chiếu SANPHAM)."]
        )
        print("Updated TBL[21] PHAMVIKM data dictionary (+2 FK rows)")

    # 3. Cập nhật DDL CREATE TABLE PHAMVIKM ở cả Mục 5.2 và Phụ lục A.1
    # Tìm mọi đoạn "CREATE TABLE PHAMVIKM (" và thay phần giữa cho đồng bộ
    doc_paras = list(doc.paragraphs)
    for i, p in enumerate(doc_paras):
        if p.text.strip() == "CREATE TABLE PHAMVIKM (" and i + 6 < len(doc_paras):
            # Locate line with CONSTRAINT FK_PHAMVIKM_KHUYENMAIPV or REFERENCES KHUYENMAIPV
            end_j = None
            for j in range(i + 1, min(i + 12, len(doc_paras))):
                if doc_paras[j].text.strip() == ");":
                    end_j = j
                    break
            if end_j is not None:
                block_txt = "\n".join(doc_paras[k].text for k in range(i, end_j + 1))
                if "FK_PHAMVIKM_LOAISANPHAM" not in block_txt:
                    indent = "\xa0\xa0\xa0\xa0" if doc_paras[i + 1].text.startswith("\xa0") else "    "
                    p_giatri = None
                    p_fk = None
                    for k in range(i + 1, end_j):
                        if "GiaTriPhamVi" in doc_paras[k].text:
                            p_giatri = doc_paras[k]
                        elif "FK_PHAMVIKM_KHUYENMAIPV" in doc_paras[k].text:
                            p_fk = doc_paras[k]
                    if p_giatri is not None:
                        insert_paragraphs_after(p_giatri, [
                            f"{indent}MaLoai       VARCHAR(10)   NULL,",
                            f"{indent}MaSP         VARCHAR(10)   NULL,",
                        ], size_pt=12)
                    if p_fk is not None:
                        replace_paragraph_runs(
                            p_fk,
                            [(p_fk.text.rstrip(",") + ",", False, False)],
                            size_pt=12,
                        )
                        insert_paragraphs_after(p_fk, [
                            f"{indent}CONSTRAINT FK_PHAMVIKM_LOAISANPHAM FOREIGN KEY (MaLoai) REFERENCES LOAISANPHAM(MaLoai),",
                            f"{indent}CONSTRAINT FK_PHAMVIKM_SANPHAM     FOREIGN KEY (MaSP)   REFERENCES SANPHAM(MaSP)",
                        ], size_pt=12)
                    print(f"Updated DDL CREATE TABLE PHAMVIKM starting P[{i}]")

    # 4. Cập nhật INSERT INTO PHAMVIKM ở Phụ lục A.2
    doc_paras = list(doc.paragraphs)
    for i, p in enumerate(doc_paras):
        if p.text.strip().startswith("INSERT INTO PHAMVIKM"):
            replace_paragraph_runs(
                p,
                [("INSERT INTO PHAMVIKM (MaPhamVi, MaKMPV, LoaiPhamVi, GiaTriPhamVi, MaLoai, MaSP, MucGiamRieng) VALUES", False, False)],
                size_pt=12,
            )
            new_inserts = [
                ("('PV01', 'KMPV01', N'Loại sản phẩm', N'LSP01',    'LSP01', NULL,   20),", False, False),
                ("('PV02', 'KMPV01', N'Loại sản phẩm', N'LSP02',    'LSP02', NULL,   20),", False, False),
                ("('PV03', 'KMPV02', N'Thương hiệu',   N'Vinamilk', NULL,    NULL,   15),", False, False),
                ("('PV04', 'KMPV03', N'Loại sản phẩm', N'LSP04',    'LSP04', NULL,   6000),", False, False),
                ("('PV05', 'KMPV04', N'Mã sản phẩm',   N'SP06',     NULL,    'SP06', 8500),", False, False),
                ("('PV06', 'KMPV05', N'Thương hiệu',   N'MEATDeli', NULL,    NULL,   25),", False, False),
                ("('PV07', 'KMPV06', N'Mã sản phẩm',   N'SP08',     NULL,    'SP08', 5000),", False, False),
                ("('PV08', 'KMPV07', N'Loại sản phẩm', N'LSP09',    'LSP09', NULL,   10),", False, False),
                ("('PV09', 'KMPV08', N'Mã sản phẩm',   N'SP09',     NULL,    'SP09', 12),", False, False),
                ("('PV10', 'KMPV10', N'Loại sản phẩm', N'LSP06',    'LSP06', NULL,   10);", False, False),
            ]
            for offset, seg in enumerate(new_inserts, start=1):
                replace_paragraph_runs(doc_paras[i + offset], [seg], size_pt=12)
            print(f"Updated INSERT INTO PHAMVIKM starting P[{i}]")
            break

    # 5. Cập nhật cây thư mục database/ ở Phụ lục B.2 nếu có mô tả cũ
    for p in doc.paragraphs:
        if "03_nang_cap_cau_truc_du_lieu.sql —" in p.text:
            replace_paragraph_runs(p, [("│   ├── 03_nang_cap_cau_truc_du_lieu.sql — 12 bảng mở rộng (đủ 27 bảng) + SP + Indexes", False, False)], size_pt=12)
        elif "04_toi_uu_nghiep_vu.sql —" in p.text:
            replace_paragraph_runs(p, [("│   ├── 04_toi_uu_nghiep_vu.sql — PostgreSQL: mở rộng bảng lõi tương thích Web API", False, False)], size_pt=12)
        elif "05_retail_core_modules.sql —" in p.text:
            replace_paragraph_runs(p, [("│   ├── 05_retail_core_modules.sql — PostgreSQL: 12 bảng retail_core + 5 bảng auth_core", False, False)], size_pt=12)

    doc.save(str(DOCX_PATH))

    # 6. Thay các ảnh sơ đồ (image2, image5, image6) & ảnh bảng dữ liệu mẫu 20 (image26) trong zip DOCX
    ssms_img_path = Path(r"C:\Users\USER\.gemini\antigravity\brain\aaeda903-e94a-49ed-9a56-8f6ece5a5278\scratch\ssms_phamvikm_updated.png")
    render_ssms_phamvikm_png(ssms_img_path)

    media_replacements = {
        "word/media/image2.png": (ASSETS / "er_tong_the_27_bang.png").read_bytes(),
        "word/media/image3.png": (ASSETS / "er_cum1_nhansu_khachhang.png").read_bytes(),
        "word/media/image4.png": (ASSETS / "er_cum2_sanpham_khovan.png").read_bytes(),
        "word/media/image5.png": (ASSETS / "er_cum3_banhang_thanhtoan.png").read_bytes(),
        "word/media/image6.png": (ASSETS / "luoc_do_quan_he_27_bang.png").read_bytes(),
        "word/media/image26.png": ssms_img_path.read_bytes(),
    }

    tmp_docx = DOCX_PATH.with_suffix(".tmp.docx")
    with zipfile.ZipFile(DOCX_PATH, "r") as zin, zipfile.ZipFile(tmp_docx, "w", compression=zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            data = media_replacements.get(item.filename, zin.read(item.filename))
            zout.writestr(item, data)
    shutil.move(str(tmp_docx), str(DOCX_PATH))
    print("Replaced diagram & PHAMVIKM table images inside:", DOCX_PATH)


if __name__ == "__main__":
    update_docx()
