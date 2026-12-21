import fs from "fs";
import path from "path";
import vm from "vm";

const root = process.cwd();
const targetPath = path.join(root, "src/data/productInteractions.generated.js");
const updatesPath = path.join(root, "scripts/updates.json");

const updates = JSON.parse(fs.readFileSync(updatesPath, "utf8"));
const raw = fs.readFileSync(targetPath, "utf8");

const match = raw.match(/^(.*?)(\{[\s\S]*\})(\s*;?\s*)$/);
if (!match) throw new Error("Không tách được object ở file gốc");

const [, prefix, objCode, suffix] = match;
const data = vm.runInNewContext(`(${objCode})`);

let updated = 0;
for (const [id, patch] of Object.entries(updates)) {
  if (!data[id]) continue;
  data[id] = {
    ...data[id],
    packCount: patch.packCount ?? data[id].packCount,
    liquidColor: patch.liquidColor ?? data[id].liquidColor,
    innerVisual: patch.innerVisual ?? data[id].innerVisual,
  };
  updated++;
}

const lines = Object.entries(data).map(
  ([key, val]) => `  ${JSON.stringify(key)}: ${JSON.stringify(val)}`
);

fs.writeFileSync(targetPath, `${prefix}{\n${lines.join(",\n")}\n}${suffix}`, "utf8");
console.log(`Xong! Đã cập nhật ${updated} mã.`);
