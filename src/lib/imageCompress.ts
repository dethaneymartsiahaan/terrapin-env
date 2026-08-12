import { MAX_IMAGE_BYTES, MAX_IMAGE_EDGE } from "./constants";
import type { CompressedImage } from "./types";

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Foto tidak dapat dibaca. Coba format JPG, PNG, atau WebP."));
    };
    img.src = url;
  });
}

async function loadBitmap(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file);
    } catch {
      /* fall back to <img> */
    }
  }
  return loadImageElement(file);
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/jpeg", quality);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Gagal menyiapkan pratinjau foto."));
    reader.readAsDataURL(blob);
  });
}

/**
 * Compress an image on the client and strip EXIF metadata via canvas re-encoding.
 */
export async function compressImage(
  file: File,
  opts?: { maxEdge?: number; maxBytes?: number; quality?: number },
): Promise<CompressedImage> {
  const maxEdge = opts?.maxEdge ?? MAX_IMAGE_EDGE;
  const maxBytes = opts?.maxBytes ?? MAX_IMAGE_BYTES;
  const quality = opts?.quality ?? 0.75;

  const type = (file.type || "").toLowerCase();
  const isHeic = /heic|heif/i.test(type) || /\.(heic|heif)$/i.test(file.name || "");
  if (!type.startsWith("image/") && !isHeic) {
    throw new Error("Format tidak didukung. Gunakan JPG, PNG, atau WebP.");
  }

  const source = await loadBitmap(file);
  const srcWidth = "naturalWidth" in source ? source.naturalWidth || source.width : source.width;
  const srcHeight =
    "naturalHeight" in source ? source.naturalHeight || source.height : source.height;

  if (!srcWidth || !srcHeight) {
    throw new Error("Foto tidak dapat diproses. Coba foto lain.");
  }

  const scale = Math.min(1, maxEdge / Math.max(srcWidth, srcHeight));
  let width = Math.round(srcWidth * scale);
  let height = Math.round(srcHeight * scale);

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Browser tidak mendukung kompresi foto.");
  }

  let q = quality;
  let blob: Blob | null = null;

  for (let attempt = 0; attempt < 8; attempt += 1) {
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, width, height);

    blob = await canvasToBlob(canvas, q);
    if (!blob) throw new Error("Gagal mengompres foto. Coba lagi.");

    if (blob.size <= maxBytes) break;

    if (q > 0.45) {
      q = Math.max(0.4, q - 0.1);
    } else {
      width = Math.max(320, Math.round(width * 0.85));
      height = Math.max(240, Math.round(height * 0.85));
    }
  }

  if ("close" in source && typeof source.close === "function") {
    source.close();
  }

  if (!blob) throw new Error("Gagal mengompres foto.");

  const dataUrl = await blobToDataUrl(blob);
  const safeName = (file.name || "foto").replace(/\.[^.]+$/, "");

  return {
    blob,
    dataUrl,
    file: new File([blob], `${safeName}.jpg`, { type: "image/jpeg" }),
    width,
    height,
    size: blob.size,
    originalSize: file.size,
  };
}