import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { ARTWORK_CATALOGUE } from "../src/utils/artworkCatalogue.js";

const assets = new URL("../dist/assets/", import.meta.url);
const catalogue = await readFile(new URL("catalogue-v2/index.html", assets), "utf8");
const linked = new Set(Array.from(catalogue.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g), match => match[1]));
for (const item of ARTWORK_CATALOGUE) {
  const folder = item.kind === "food" ? "food-v2" : "attractions-v2";
  const path = folder + "/" + item.key + ".webp";
  assert(linked.has("../" + path), "Missing catalogue entry: " + path);
  assert((await stat(new URL(path, assets))).size > 0, "Empty asset: " + path);
}

for (const folder of ["food-v2", "attractions-v2"]) {
  const files = await readdir(fileURLToPath(new URL(folder + "/", assets)));
  assert(!files.some(name => /\.png$/i.test(name)), "Original PNG in build: " + folder);
}
console.log("Verified " + ARTWORK_CATALOGUE.length + " catalogue images in dist.");
