import fs from 'node:fs';
import path from 'node:path';

const BATCH_DIR = path.join('data', 'batches');
const DELAY_MS = 450;
const TIMEOUT_MS = 15000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cleanText = (v) => String(v || '').replace(/\s+/g, ' ').trim();

function extractFromHtml(html) {
  const result = {
    Barcode: '',
    ThuongHieu: '',
    QuyCach: '',
    ChieuDai: '',
    ChieuRong: '',
    ChieuCao: '',
    XuatXu: '',
    MoTa: '',
  };

  const nextMatch = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i);
  if (nextMatch) {
    try {
      const rawStr = JSON.stringify(JSON.parse(nextMatch[1]));
      const barcodeMatch = rawStr.match(/"(?:barcode|ean|gtin|upc|sku)"\s*:\s*"(\d{8,14})"/i);
      if (barcodeMatch) result.Barcode = barcodeMatch[1];
    } catch {}
  }

  const barcodeText = html.match(/(?:Barcode|Mã vạch|EAN)[^0-9]{0,25}(\d{8,14})/i);
  if (!result.Barcode && barcodeText) result.Barcode = barcodeText[1];

  const brandMatch = html.match(/Thương hiệu[^<]{0,40}<[^>]*>([^<]+)</i);
  if (brandMatch) result.ThuongHieu = cleanText(brandMatch[1]);

  const originMatch = html.match(/Xuất\s*[xX]ứ[^<]{0,40}<[^>]*>([^<]+)</i);
  if (originMatch) result.XuatXu = cleanText(originMatch[1]);

  const dims = [...html.matchAll(/(\d+(?:[.,]\d+)?\s*cm)/gi)].map((m) => cleanText(m[1]));
  if (dims.length >= 3) {
    [result.ChieuDai, result.ChieuRong, result.ChieuCao] = dims;
  }

  const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
  if (descMatch) result.MoTa = cleanText(descMatch[1]);

  return result;
}

async function fetchOne(item) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(item.sourceUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
      },
    });
    if (!res.ok) return { MaSP: item.MaSP, _status: `HTTP_${res.status}` };
    const html = await res.text();
    const parsed = extractFromHtml(html);
    return {
      MaSP: item.MaSP,
      ...parsed,
      _status: parsed.Barcode || parsed.ThuongHieu || parsed.ChieuDai ? 'OK' : 'EMPTY_PARSE',
    };
  } catch (err) {
    return { MaSP: item.MaSP, _status: `ERR_${err?.name || 'FETCH'}` };
  } finally {
    clearTimeout(timer);
  }
}

async function runBatch(batchFile) {
  const inPath = path.join(BATCH_DIR, batchFile);
  const outPath = path.join(BATCH_DIR, batchFile.replace(/\.json$/, '.result.json'));

  const items = JSON.parse(fs.readFileSync(inPath, 'utf8'));
  const existing = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, 'utf8')) : [];
  const existingMap = new Map(existing.map((r) => [r.MaSP, r]));

  const results = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const prev = existingMap.get(item.MaSP);
    if (prev && prev._status === 'OK') {
      results.push(prev);
      continue;
    }
    const row = await fetchOne(item);
    results.push(row);
    if ((i + 1) % 10 === 0 || i === items.length - 1) {
      console.log(`[${batchFile}] ${i + 1}/${items.length} -> ${row._status}`);
    }
    await sleep(DELAY_MS);
  }

  fs.writeFileSync(outPath, JSON.stringify(results, null, 2), 'utf8');
  console.log(`Saved ${outPath}`);
}

const target = process.argv[2];
if (!target) {
  console.error('Usage: node scripts/crawl-batches.mjs batch-001.json');
  process.exit(1);
}
await runBatch(target);
