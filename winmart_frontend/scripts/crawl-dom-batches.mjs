import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BATCH_DIR = path.join("data", "batches");
const CONCURRENCY = 3;
const DELAY_MS = 350;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();

function isComplete(row) {
  return Boolean(
    row &&
      row.ThuongHieu &&
      row.ChieuDai &&
      row.ChieuRong &&
      row.ChieuCao &&
      row.XuatXu
  );
}

async function parseProductPage(page, url) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForTimeout(1800);

  const infoTab = page.getByText(/^Thông tin$/i).first();
  if (await infoTab.count()) {
    await infoTab.click().catch(() => {});
    await page.waitForTimeout(500);
  }

  return await page.evaluate(() => {
    const normalize = (t) => (t || "").replace(/\s+/g, " ").trim();
    const map = {};

    for (const tr of document.querySelectorAll("tr")) {
      const cells = [...tr.querySelectorAll("th, td")].map((el) => normalize(el.innerText));
      if (cells.length >= 2) map[cells[0].toLowerCase()] = cells[1];
    }

    const rows = document.querySelectorAll("table tr, [class*='info'] tr, dl > div");
    for (const r of rows) {
      const txt = normalize(r.innerText);
      const parts = txt.split(/\n|\t/).map((x) => x.trim()).filter(Boolean);
      if (parts.length >= 2) map[parts[0].toLowerCase()] = parts[1];
    }

    const pick = (...keys) => {
      for (const k of keys) {
        const found = Object.entries(map).find(([key]) => key.includes(k));
        if (found && found[1]) return found[1];
      }
      return "";
    };

    return {
      ThuongHieu: pick("thương hiệu"),
      QuyCach: pick("quy cách đóng gói", "quy cách"),
      ChieuDai: pick("chiều dài"),
      ChieuRong: pick("chiều rộng"),
      ChieuCao: pick("chiều cao"),
      XuatXu: pick("xuất xứ"),
    };
  });
}

async function runBatch(batchFile) {
  const inPath = path.join(BATCH_DIR, batchFile);
  const outPath = path.join(BATCH_DIR, batchFile.replace(/\.json$/, ".result.json"));

  const items = JSON.parse(fs.readFileSync(inPath, "utf8"));
  const existing = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, "utf8")) : [];
  const resultMap = new Map(existing.map((r) => [r.MaSP, r]));

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    locale: "vi-VN",
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  });

  let idx = 0;
  let done = 0;

  async function worker() {
    const page = await context.newPage();
    while (idx < items.length) {
      const i = idx++;
      const item = items[i];
      const prev = resultMap.get(item.MaSP);
      if (isComplete(prev)) {
        done++;
        continue;
      }

      try {
        const parsed = await parseProductPage(page, item.sourceUrl);
        const row = {
          MaSP: item.MaSP,
          Barcode: prev?.Barcode || item.Barcode || "",
          ThuongHieu: clean(parsed.ThuongHieu) || prev?.ThuongHieu || "",
          QuyCach: clean(parsed.QuyCach) || prev?.QuyCach || "",
          ChieuDai: clean(parsed.ChieuDai) || prev?.ChieuDai || "",
          ChieuRong: clean(parsed.ChieuRong) || prev?.ChieuRong || "",
          ChieuCao: clean(parsed.ChieuCao) || prev?.ChieuCao || "",
          XuatXu: clean(parsed.XuatXu) || prev?.XuatXu || "",
          _status: parsed.ChieuDai || parsed.ThuongHieu ? "DOM_OK" : "DOM_EMPTY",
        };
        resultMap.set(item.MaSP, row);
      } catch (err) {
        resultMap.set(item.MaSP, {
          ...(prev || { MaSP: item.MaSP }),
          _status: `ERR_${err?.name || "DOM"}`,
        });
      }

      done++;
      if (done % 10 === 0 || done === items.length) {
        fs.writeFileSync(outPath, JSON.stringify([...resultMap.values()], null, 2), "utf8");
        console.log(`[${batchFile}] ${done}/${items.length} (checkpoint saved)`);
      }
      await sleep(DELAY_MS);
    }
    await page.close();
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  fs.writeFileSync(outPath, JSON.stringify([...resultMap.values()], null, 2), "utf8");
  await browser.close();
  console.log(`Done ${outPath}`);
}

const target = process.argv[2];
if (!target) {
  console.error("Usage: node scripts/crawl-dom-batches.mjs batch-001.json");
  process.exit(1);
}
await runBatch(target);