"""Đồng bộ logo ngân hàng & ví điện tử thật vào winmart_frontend/public/banks/.

Chạy từ thư mục winmart_frontend:
    python scripts/sync_bank_logos.py
"""
import json
import os
import urllib.parse
import urllib.request

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "banks")

VIETQR_SLUG_TO_CODE = {
    "vietcombank": "VCB",
    "vietinbank": "ICB",
    "bidv": "BIDV",
    "agribank": "VBA",
    "ocb": "OCB",
    "mb": "MB",
    "techcombank": "TCB",
    "acb": "ACB",
    "vpbank": "VPB",
    "tpbank": "TPB",
    "sacombank": "STB",
    "hdbank": "HDB",
    "bvbank": "VCCB",
    "scb": "SCB",
    "vib": "VIB",
    "shb": "SHB",
    "eximbank": "EIB",
    "msb": "MSB",
    "cake": "CAKE",
    "viettel-money": "VTLMONEY",
    "timo": "TIMO",
    "vnpt-money": "VNPTMONEY",
    "saigonbank": "SGICB",
    "bac-a-bank": "BAB",
    "pvcombank": "PVCB",
    "momo": "MOMO",
    "mbv": "MBV",
    "ncb": "NCB",
    "shinhan-bank": "SHBVN",
    "abbank": "ABB",
    "viet-a-bank": "VAB",
    "nam-a-bank": "NAB",
    "pgbank": "PGB",
    "vietbank": "VIETBANK",
    "baoviet-bank": "BVB",
    "seabank": "SEAB",
    "co-opbank": "COOPBANK",
    "lpbank": "LPB",
    "kienlongbank": "KLB",
    "mafc": "MAFC",
    "zalopay": "ZALOPAY",
    "baokim": "BAOKIM",
    "bidc": "BIDC",
    "ivb": "IVB",
    "cb": "CBB",
    "vikki": "VIKKI",
    "gpbank": "GPB",
    "public-bank": "PBVN",
    "vrb": "VRB",
    "woori-bank": "WVN",
}

WIKIMEDIA_TITLES = {
    "visa.svg": "File:Visa_Inc._logo_(2021–present).svg",
    "amex.svg": "File:American_Express_logo_(2018).svg",
    "vietqr.svg": "File:VietQR_Logo.svg",
}

DIRECT_URLS = {
    "vnpay.png": "https://vnpay.vn/s1/statics.vnpay.vn/2023/9/06ncktiwd6dc1694418196384.png",
    "mastercard.svg": "https://upload.wikimedia.org/wikipedia/commons/2/2a/Mastercard-logo.svg",
    "jcb.svg": "https://upload.wikimedia.org/wikipedia/commons/4/40/JCB_logo.svg",
}


def download_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "WinMartLogoSync/1.0"})
    return urllib.request.urlopen(req, timeout=15).read()


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    req = urllib.request.Request("https://api.vietqr.io/v2/banks", headers={"User-Agent": "WinMartLogoSync/1.0"})
    banks = json.loads(urllib.request.urlopen(req, timeout=15).read().decode())["data"]
    by_code = {b["code"].upper(): b["logo"] for b in banks}

    ok, skipped = 0, []
    for slug, code in VIETQR_SLUG_TO_CODE.items():
        url = by_code.get(code)
        if not url:
            skipped.append(slug)
            continue
        raw = download_bytes(url)
        if len(raw) > 200:
            with open(os.path.join(OUT_DIR, f"{slug}.png"), "wb") as f:
                f.write(raw)
            ok += 1

    for fname, url in DIRECT_URLS.items():
        try:
            raw = download_bytes(url)
            if len(raw) > 200:
                with open(os.path.join(OUT_DIR, fname), "wb") as f:
                    f.write(raw)
                ok += 1
        except Exception:
            skipped.append(fname)

    for fname, title in WIKIMEDIA_TITLES.items():
        api = "https://commons.wikimedia.org/w/api.php?action=query&titles=" + urllib.parse.quote(title) + "&prop=imageinfo&iiprop=url&format=json"
        try:
            d = json.loads(download_bytes(api).decode())
            pages = d.get("query", {}).get("pages", {})
            for p in pages.values():
                ii = p.get("imageinfo", [])
                if ii:
                    raw = download_bytes(ii[0]["url"])
                    if len(raw) > 200:
                        with open(os.path.join(OUT_DIR, fname), "wb") as f:
                            f.write(raw)
                        ok += 1
        except Exception:
            skipped.append(fname)

    print(f"Synced {ok} bank/wallet logos into {OUT_DIR}. Skipped: {skipped}")


if __name__ == "__main__":
    main()
