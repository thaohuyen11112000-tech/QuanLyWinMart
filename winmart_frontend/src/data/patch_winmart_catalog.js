const fs = require("fs");
const vm = require("vm");

const INPUT_PATH = "./winmart_catalog.generated.js";
const OUTPUT_PATH = "./winmart_catalog.cleaned.js";

let raw = fs.readFileSync(INPUT_PATH, "utf8");

// Nếu file bị cắt cụt ở cuối (vd: dừng giữa object cuối), cắt lùi về dấu `]` hoặc `}` hợp lệ gần nhất
function extractArraySafely(source) {
  const start = source.indexOf("[");
  if (start === -1) throw new Error("Không tìm thấy mảng sản phẩm.");

  const sandbox = { result: null };
  const matchAssign = source.match(/(?:const|let|var)\s+(\w+)\s*=/);
  const varName = matchAssign ? matchAssign[1] : null;

  try {
    const code = varName
      ? `${source}\nresult = ${varName};`
      : `result = ${source.slice(start)};`;
    vm.runInNewContext(code, sandbox, { timeout: 2000 });
    if (Array.isArray(sandbox.result)) {
      return { items: sandbox.result, truncated: false };
    }
  } catch (_) {
    // Fallback khi file bị cắt cụt cú pháp
  }

  let lastGoodIdx = -1;
  let searchFrom = start;
  while (true) {
    const idx = source.indexOf("},", searchFrom);
    if (idx === -1) break;
    const candidate = source.slice(start, idx + 1) + "]";
    try {
      const parsed = vm.runInNewContext(`(${candidate})`, {}, { timeout: 2000 });
      if (Array.isArray(parsed)) {
        lastGoodIdx = idx + 1;
      }
    } catch (_) {}
    searchFrom = idx + 2;
  }

  if (lastGoodIdx === -1) {
    throw new Error("Không thể khôi phục mảng do lỗi cú pháp.");
  }

  const recovered = vm.runInNewContext(
    `(${source.slice(start, lastGoodIdx)}])`,
    {},
    { timeout: 2000 }
  );
  return { items: recovered, truncated: true };
}

function parseVndToNumber(val) {
  if (typeof val === "number") return Number.isFinite(val) ? val : 0;
  if (typeof val !== "string") return 0;
  const digits = val.replace(/[^\d]/g, "");
  return digits ? Number(digits) : 0;
}

function normalizeUnit(unit, category = "") {
  if (!unit || typeof unit !== "string") return "Cái";
  const trimmed = unit.trim();

  // Trường hợp DonVi chứa giá tiền (vd: "599.000 ₫")
  if (/[₫đ]/i.test(trimmed) || /^\d[\d.,\s]*$/.test(trimmed)) {
    return /bộ/i.test(category) ? "Bộ" : "Cái";
  }

  const map = {
    "qủa": "Quả",
    "quả": "Quả",
    "vỉ": "Vỉ",
    "cái": "Cái",
    "bộ": "Bộ",
    "chai": "Chai",
    "lon": "Lon",
    "hộp": "Hộp",
    "gói": "Gói",
  };

  const lower = trimmed.toLowerCase();
  return map[lower] || trimmed;
}

const { items, truncated } = extractArraySafely(raw);
const report = {
  totalInput: items.length,
  truncatedTail: truncated,
  fixedDonViPriceShift: [],
  fixedZeroPrice: [],
  fixedPlaceholderImage: [],
};

const cleaned = items.map((item) => {
  const next = { ...item };
  const category = next.NhomHang || next.DanhMuc || "";
  const code = next.MaSP || next.id || "UNKNOWN";

  // 1. Sửa lệch cột DonVi sang GiaBan / GiaNhap
  if (typeof next.DonVi === "string" && /[₫đ]/i.test(next.DonVi)) {
    const parsedPrice = parseVndToNumber(next.DonVi);
    if (parsedPrice > 0 && (!next.GiaBan || next.GiaBan === 0)) {
      next.GiaBan = parsedPrice;
      if (!next.GiaNhap || next.GiaNhap === 0) {
        next.GiaNhap = Math.round(parsedPrice * 0.75); // ước lượng tạm, nên đối chiếu hóa đơn thật
      }
      report.fixedDonViPriceShift.push({ code, parsedPrice });
    }
  }

  // 2. Chuẩn hóa DonVi
  next.DonVi = normalizeUnit(next.DonVi, category);

  // 3. Ghi nhận các mã vẫn còn giá = 0 để rà soát thủ công
  if (!next.GiaBan || next.GiaBan === 0) {
    report.fixedZeroPrice.push(code);
  }

  // 4. Làm sạch sourceImageUrl trỏ placeholder
  if (
    typeof next.sourceImageUrl === "string" &&
    (next.sourceImageUrl.includes("placeholder") || next.sourceImageUrl.includes("/_next/static/"))
  ) {
    report.fixedPlaceholderImage.push(code);
    next.sourceImageUrl = "";
  }

  return next;
});

const outputContent =
  `// Auto-cleaned catalog\n` +
  `export const WINMART_CATALOG = ${JSON.stringify(cleaned, null, 2)};\n`;

fs.writeFileSync(OUTPUT_PATH, outputContent, "utf8");
console.log("Done:", JSON.stringify(report, null, 2));