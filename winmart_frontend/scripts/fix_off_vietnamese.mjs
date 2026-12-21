import fs from "fs";

const p = "src/data/offProducts.json";
const raw = fs.readFileSync(p, "utf8").replace(/^\uFEFF/, "");
const data = JSON.parse(raw);

const mapExact = {
  "Choco Pie": "Bánh Choco Pie Orion",
  "Banh choco pie orion hop 396g": "Bánh Choco Pie Orion hộp 396g",
  "Banh custas kem trung orion hop 276g": "Bánh Custas kem trứng Orion hộp 276g",
  "Banh dau hoang gia": "Bánh đậu Hoàng Gia",
  "Banh dau xanh hoang gia chinh dao truong tho 200g": "Bánh đậu xanh Hoàng Gia chính đạo Trường Thọ 200g",
  "Banh gao nhat ichi vi mat ong kameda goi 180g": "Bánh gạo Nhật Ichi vị mật ong Kameda gói 180g"
};

const replacePhrases = [
  [/\bBanh\b/gi, "Bánh"],
  [/\bKeo\b/gi, "Kẹo"],
  [/\bHop\b/gi, "Hộp"],
  [/\bGoi\b/gi, "Gói"],
  [/\bKem trung\b/gi, "kem trứng"],
  [/\bMat ong\b/gi, "mật ong"],
  [/\bDau xanh\b/gi, "đậu xanh"],
  [/\bChoco pie\b/gi, "Choco Pie"]
];

let changed = 0;

function walk(node) {
  if (Array.isArray(node)) {
    node.forEach(walk);
    return;
  }
  if (!node || typeof node !== "object") return;

  if (typeof node.TenSP === "string") {
    const orig = node.TenSP;
    let next = mapExact[orig] ?? orig;
    if (next === orig) {
      for (const [re, rep] of replacePhrases) {
        next = next.replace(re, rep);
      }
    }
    if (next !== orig) {
      node.TenSP = next;
      changed++;
    }
  }

  Object.values(node).forEach(walk);
}

walk(data);
fs.writeFileSync(p, JSON.stringify(data, null, 2), "utf8");
console.log("Da chuan hoa TenSP:", changed, "muc");
