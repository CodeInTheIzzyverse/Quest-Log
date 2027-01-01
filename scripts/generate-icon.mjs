/**
 * Generates a custom 32x32 32-bit RGBA pixel-art Windows .ico file
 * for QuestLog (Arcane Crystal / Shield emblem) with zero external dependencies.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const size = 32;

// Create 32x32 BGRA pixel buffer (bottom-up for BMP inside ICO)
const pixels = Buffer.alloc(size * size * 4);

function setPixel(x, y, r, g, b, a = 255) {
  if (x < 0 || x >= size || y < 0 || y >= size) return;
  const row = size - 1 - y; // BMP is bottom-up
  const idx = (row * size + x) * 4;
  pixels[idx] = b;
  pixels[idx + 1] = g;
  pixels[idx + 2] = r;
  pixels[idx + 3] = a;
}

// Draw dark rounded background + purple/cyan arcane crystal
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    const dx = Math.abs(x - 15.5);
    const dy = Math.abs(y - 15.5);
    const inBox = dx <= 14.5 && dy <= 14.5 && dx + dy <= 25;
    if (!inBox) {
      setPixel(x, y, 0, 0, 0, 0);
      continue;
    }
    const isBorder = dx >= 13 || dy >= 13 || dx + dy >= 23.5;
    if (isBorder) {
      setPixel(x, y, 168, 85, 247, 255); // Arcane Purple border
    } else {
      setPixel(x, y, 12, 12, 28, 255); // Deep dark bg
    }

    // Diamond crystal in center
    const manhattan = Math.abs(x - 15.5) * 1.15 + Math.abs(y - 15.5) * 0.85;
    if (manhattan <= 9.5) {
      if (x < 16 && y < 16) {
        setPixel(x, y, 34, 211, 238, 255); // Bright cyan facet
      } else if (x >= 16 && y < 16) {
        setPixel(x, y, 192, 132, 252, 255); // Light purple facet
      } else if (x < 16 && y >= 16) {
        setPixel(x, y, 6, 182, 212, 255); // Deep cyan facet
      } else {
        setPixel(x, y, 147, 51, 234, 255); // Deep purple facet
      }
    }
    if (manhattan <= 3.2) {
      setPixel(x, y, 255, 255, 255, 255); // Pixel sparkle core
    }
  }
}

// AND mask (32x32 1-bit padded to 4 bytes per row = 128 bytes)
const andMask = Buffer.alloc(size * 4, 0);

// BITMAPINFOHEADER (40 bytes)
const bmpHeader = Buffer.alloc(40);
bmpHeader.writeUInt32LE(40, 0); // biSize
bmpHeader.writeInt32LE(size, 4); // biWidth
bmpHeader.writeInt32LE(size * 2, 8); // biHeight (XOR + AND)
bmpHeader.writeUInt16LE(1, 12); // biPlanes
bmpHeader.writeUInt16LE(32, 14); // biBitCount
bmpHeader.writeUInt32LE(0, 16); // BI_RGB
bmpHeader.writeUInt32LE(pixels.length + andMask.length, 20);

const imageData = Buffer.concat([bmpHeader, pixels, andMask]);

// ICONDIR (6 bytes) + ICONDIRENTRY (16 bytes)
const icoHeader = Buffer.alloc(22);
icoHeader.writeUInt16LE(0, 0); // Reserved
icoHeader.writeUInt16LE(1, 2); // Type = 1 (ICO)
icoHeader.writeUInt16LE(1, 4); // Count = 1
icoHeader.writeUInt8(size, 6); // Width
icoHeader.writeUInt8(size, 7); // Height
icoHeader.writeUInt8(0, 8); // ColorCount
icoHeader.writeUInt8(0, 9); // Reserved
icoHeader.writeUInt16LE(1, 10); // Planes
icoHeader.writeUInt16LE(32, 12); // BitCount
icoHeader.writeUInt32LE(imageData.length, 14); // BytesInRes
icoHeader.writeUInt32LE(22, 18); // ImageOffset

const icoBuffer = Buffer.concat([icoHeader, imageData]);

const scriptsIcon = path.join(__dirname, 'questlog.ico');
const frontendPublic = path.resolve(__dirname, '..', 'apps', 'frontend', 'public');
fs.mkdirSync(frontendPublic, { recursive: true });
const faviconPath = path.join(frontendPublic, 'favicon.ico');

fs.writeFileSync(scriptsIcon, icoBuffer);
fs.writeFileSync(faviconPath, icoBuffer);

console.log(`Icono generado en:\n  - ${scriptsIcon}\n  - ${faviconPath}`);
