import json
import time
import urllib.request

PRODUCTS = []
TARGET = 1000
PAGE_SIZE = 50
page = 1

print("Đang tải dữ liệu sản phẩm Việt Nam từ Open Food Facts...")

while len(PRODUCTS) < TARGET and page <= 30:
    url = (
        f"https://world.openfoodfacts.org/api/v2/search"
        f"?countries_tags_en=vietnam&page_size={PAGE_SIZE}&page={page}"
        f"&fields=code,product_name,brands,quantity,categories,image_front_url,image_url"
    )
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "WinMartStudentProject/1.0 (student-demo@example.com)",
            "Accept": "application/json",
        },
    )

    data = None
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=25) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            break
        except Exception as e:
            print(f"Trang {page} lần {attempt + 1} lỗi: {e}")
            time.sleep(3)

    if not data:
        print(f"Bỏ qua trang {page} sau 3 lần thử.")
        page += 1
        continue

    items = data.get("products", [])
    if not items:
        break

    for it in items:
        name = (it.get("product_name") or "").strip()
        img = (it.get("image_front_url") or it.get("image_url") or "").strip()
        if not name or not img:
            continue

        PRODUCTS.append({
            "Barcode": it.get("code", ""),
            "TenSP": name,
            "ThuongHieu": (it.get("brands") or "").split(",")[0].strip() or "Đang cập nhật",
            "QuyCach": (it.get("quantity") or "").strip(),
            "TenLoai": (it.get("categories") or "").split(",")[0].strip() or "Khác",
            "HinhAnh": img,
        })

        if len(PRODUCTS) >= TARGET:
            break

    print(f"Trang {page}: đã gom được {len(PRODUCTS)} sản phẩm có ảnh.")
    page += 1
    time.sleep(1)

out_file = "off_vn_products.json"
with open(out_file, "w", encoding="utf-8") as f:
    json.dump(PRODUCTS, f, ensure_ascii=False, indent=2)

print(f"Hoàn tất! Đã lưu {len(PRODUCTS)} sản phẩm vào {out_file}")