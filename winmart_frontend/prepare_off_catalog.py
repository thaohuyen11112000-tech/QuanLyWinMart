import json
import re
from pathlib import Path

INPUT_PATH = Path("off_vn_products.json")
OUTPUT_JSON = Path("src/data/offProducts.json")


def normalize_key(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").strip().lower())


def detect_interaction_type(name: str, category: str, unit: str) -> str:
    s = f"{name} {category} {unit}".lower()
    if re.search(r"\b(bột mì|bột năng|bột bắp|bột gạo|bột chiên|bột cacao|bột)\b", s):
        return "powder_pour"
    if re.search(r"\b(nước tương|nước mắm|dầu ăn|giấm|tương ớt|tương cà)\b", s):
        return "liquid_pour"
    if re.search(r"\b(bánh|snack|kẹo|quy|custas|ichi)\b", s):
        return "snack_packs"
    return "none"


def parse_pack_count(name: str, quantity: str):
    text = f"{name} {quantity}".lower()
    m = re.search(r"(\d+)\s*(packs?|gói|cái|chiếc|vỉ|thanh|túi)", text)
    if m:
        val = int(m.group(1))
        if 1 <= val <= 48:
            return val
    return None


def main():
    if not INPUT_PATH.exists():
        print("Không tìm thấy off_vn_products.json")
        return

    raw = json.loads(INPUT_PATH.read_text(encoding="utf-8"))
    seen_barcodes = set()
    seen_names = set()
    cleaned = []

    for item in raw:
        barcode = str(item.get("Barcode") or "").strip()
        name = str(item.get("TenSP") or "").strip()
        img = str(item.get("HinhAnh") or "").strip()

        if not name or not img.startswith(("http://", "https://")):
            continue

        name_key = normalize_key(name)
        if barcode and barcode in seen_barcodes:
            continue
        if name_key in seen_names:
            continue

        if barcode:
            seen_barcodes.add(barcode)
        seen_names.add(name_key)

        qty = str(item.get("QuyCach") or "").strip()
        cat = str(item.get("TenLoai") or "Khác").strip()
        unit = "CHAI" if "chai" in name.lower() else ("HỘP" if "hộp" in name.lower() else "GÓI")
        interaction = detect_interaction_type(name, cat, unit)
        pack_count = parse_pack_count(name, qty) if interaction == "snack_packs" else None

        idx = len(cleaned) + 1
        cleaned.append({
            "MaSP": f"OFF{idx:04d}",
            "Barcode": barcode or f"OFF-BC-{idx:04d}",
            "TenSP": name,
            "ThuongHieu": str(item.get("ThuongHieu") or "Đang cập nhật").strip(),
            "TenLoai": cat,
            "DonVi": unit,
            "QuyCach": qty or f"1 {unit}",
            "GiaBan": 0,
            "GiaGoc": 0,
            "DiscountPercent": 0,
            "InStock": True,
            "MaxQty": 20,
            "HinhAnh": img,
            "Source": "open_food_facts",
            "Verified": False,
            "InteractionType": interaction,
            "PackCount": pack_count,
        })

    OUTPUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_JSON.write_text(json.dumps(cleaned, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Đã lọc còn {len(cleaned)} sản phẩm -> {OUTPUT_JSON}")


if __name__ == "__main__":
    main()