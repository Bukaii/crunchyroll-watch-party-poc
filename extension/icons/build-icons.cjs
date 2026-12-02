"use strict";

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const sizes = [16, 32, 48, 128];
const points = [[18, 36], [38, 92], [59, 52], [80, 92], [101, 36]];
const strokeRadius = 8;
const dot = { x: 112, y: 92, radius: 6 };
const color = [244, 117, 33];
const samplesPerAxis = 4;

function nearSegment(x, y, a, b, radius) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSquared = dx * dx + dy * dy;
  const projection = Math.max(0, Math.min(1,
    ((x - a[0]) * dx + (y - a[1]) * dy) / lengthSquared));
  const distanceX = x - (a[0] + projection * dx);
  const distanceY = y - (a[1] + projection * dy);
  return distanceX * distanceX + distanceY * distanceY <= radius * radius;
}

function covered(x, y) {
  if ((x - dot.x) ** 2 + (y - dot.y) ** 2 <= dot.radius ** 2) return true;
  return points.slice(1).some((point, index) =>
    nearSegment(x, y, points[index], point, strokeRadius));
}

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const name = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, checksum]);
}

function createPng(size) {
  const pixels = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    pixels[row] = 0;
    for (let x = 0; x < size; x++) {
      let hits = 0;
      for (let sy = 0; sy < samplesPerAxis; sy++) {
        for (let sx = 0; sx < samplesPerAxis; sx++) {
          const logicalX = (x + (sx + 0.5) / samplesPerAxis) * 128 / size;
          const logicalY = (y + (sy + 0.5) / samplesPerAxis) * 128 / size;
          if (covered(logicalX, logicalY)) hits++;
        }
      }
      const pixel = row + 1 + x * 4;
      pixels[pixel] = color[0];
      pixels[pixel + 1] = color[1];
      pixels[pixel + 2] = color[2];
      pixels[pixel + 3] = Math.round(hits * 255 / (samplesPerAxis ** 2));
    }
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

for (const browser of ["firefox", "chrome"]) {
  const directory = path.join(__dirname, "..", browser, "icons");
  fs.mkdirSync(directory, { recursive: true });
  for (const size of sizes) {
    fs.writeFileSync(path.join(directory, `watchparty-${size}.png`), createPng(size));
  }
}
