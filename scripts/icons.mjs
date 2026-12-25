import sharp from "sharp";
import { readFileSync } from "node:fs";
const mark = readFileSync("public/leque.svg", "utf8");
for (const n of [180, 192, 512]) {
  const svg = mark
    .replace("0 0 64 64", "-12 -12 88 88")
    .replace(
      "<rect",
      '<rect x="-12" y="-12" width="88" height="88" fill="#0b0d15"/><rect',
    );
  await sharp(Buffer.from(svg))
    .resize(n, n)
    .png()
    .toFile("public/icon-" + n + ".png");
}
