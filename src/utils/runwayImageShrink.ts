/**
 * Dedicated Alpha-Safe Auto-Shrinker for SAMO THE RUNWAY cutouts.
 *
 * Why separate from SAMO's general product `imageCompression.ts`?
 * - General product compression tests JPEG and fills a solid background (#EFEFEF),
 *   which erases transparent model cutouts.
 * - This utility strictly preserves full alpha transparency (NEVER encodes JPEG),
 *   proportionally fits within 560×810 (never upscales), targets ~68% reduction
 *   with a strict quality floor (q >= 0.72 — never blurs or overshrinks),
 *   and safely handles Safari/WebKit's silent `image/png` canvas fallback.
 */

export interface RunwayShrinkOptions {
  /** Max output width in px (default 560) */
  maxWidth?: number;
  /** Max output height in px (default 810) */
  maxHeight?: number;
  /** Target reduction ratio (default 0.68 => ~32% of original bytes) */
  targetReductionRatio?: number;
  /** Strict WebP quality floor to prevent blur/overshrinking (default 0.72) */
  minQuality?: number;
}

export interface RunwayShrinkResult {
  blob: Blob;
  file: File;
  dataUrl: string;
  base64Data: string;
  fileName: string;
  contentType: 'image/webp' | 'image/png';
  extension: 'webp' | 'png';
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
  reductionPercent: number;
  qualityUsed: number;
  hasTransparency: boolean;
  wasShrunk: boolean;
  usedSafariPngFallback: boolean;
}

export function formatRunwayFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 1 : 2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function calculateAlphaLimitDimensions(
  srcWidth: number,
  srcHeight: number,
  maxWidth = 560,
  maxHeight = 810
): { width: number; height: number } {
  const safeSrcW = Math.max(1, Math.round(srcWidth));
  const safeSrcH = Math.max(1, Math.round(srcHeight));
  const safeMaxW = Math.max(1, Math.round(maxWidth));
  const safeMaxH = Math.max(1, Math.round(maxHeight));

  if (safeSrcW <= safeMaxW && safeSrcH <= safeMaxH) {
    return { width: safeSrcW, height: safeSrcH };
  }

  const scale = Math.min(safeMaxW / safeSrcW, safeMaxH / safeSrcH, 1);
  return {
    width: Math.max(1, Math.round(safeSrcW * scale)),
    height: Math.max(1, Math.round(safeSrcH * scale)),
  };
}

export function sanitizeRunwayCutoutFileName(
  originalName: string,
  extension: 'webp' | 'png',
  timestamp = Date.now()
): string {
  const stem = (originalName || 'runway-look')
    .replace(/\.[^/.]+$/, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  return `runway-${timestamp}-${stem || 'look'}.${extension}`;
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode image as DataURL.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image blob.'));
    reader.readAsDataURL(blob);
  });
}

function extractBase64Payload(dataUrl: string): string {
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
}

function encodeCanvasWebpStrict(
  canvas: HTMLCanvasElement,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size === 0) {
            resolve(null);
            return;
          }
          // Critical Safari/WebKit guard: if canvas.toBlob('image/webp') is unsupported,
          // Safari silently returns 'image/png'. Never treat that PNG as WebP!
          if (blob.type !== 'image/webp') {
            resolve(null);
            return;
          }
          resolve(blob);
        },
        'image/webp',
        quality
      );
    } catch {
      resolve(null);
    }
  });
}

function encodeCanvasPng(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size === 0) {
            resolve(null);
            return;
          }
          resolve(blob);
        },
        'image/png'
      );
    } catch {
      resolve(null);
    }
  });
}

function checkCanvasHasTransparency(canvas: HTMLCanvasElement): boolean {
  try {
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx || w < 4 || h < 4) return true;

    const samplePoints: Array<[number, number]> = [
      [1, 1],
      [w - 2, 1],
      [1, h - 2],
      [w - 2, h - 2],
      [Math.floor(w / 2), 1],
      [1, Math.floor(h / 2)],
      [w - 2, Math.floor(h / 2)],
    ];

    for (const [sx, sy] of samplePoints) {
      const alpha = ctx.getImageData(sx, sy, 1, 1).data[3];
      if (alpha < 245) return true;
    }
    return false;
  } catch {
    return true;
  }
}

export async function shrinkRunwayCutoutAlphaSafe(
  file: File,
  options?: RunwayShrinkOptions
): Promise<RunwayShrinkResult> {
  const isImage =
    Boolean(file) &&
    ((file.type && file.type.startsWith('image/')) ||
      /\.(png|webp|jpe?g|avif|gif)$/i.test(file.name || ''));

  if (!isImage) {
    throw new Error('Please upload a valid transparent PNG or WebP cutout image.');
  }

  const maxWidth = options?.maxWidth ?? 560;
  const maxHeight = options?.maxHeight ?? 810;
  const targetReductionRatio = Math.min(0.85, Math.max(0.3, options?.targetReductionRatio ?? 0.68));
  const minQuality = Math.min(0.92, Math.max(0.72, options?.minQuality ?? 0.72));

  const originalBytes = Math.max(1, file.size);
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode this cutout image in the browser.'));
      el.src = objectUrl;
    });

    const naturalW = img.naturalWidth || img.width || maxWidth;
    const naturalH = img.naturalHeight || img.height || maxHeight;
    const { width, height } = calculateAlphaLimitDimensions(
      naturalW,
      naturalH,
      maxWidth,
      maxHeight
    );

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Browser 2D canvas context is unavailable.');
    }

    // Strictly keep transparent canvas (NO background fill!)
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    const hasTransparency = checkCanvasHasTransparency(canvas);

    // Fast path: if already an optimized WebP within 560×810 and <= 95 KB, avoid generational loss!
    const isAlreadyCompactWebp =
      (file.type === 'image/webp' || /\.webp$/i.test(file.name)) &&
      naturalW <= maxWidth &&
      naturalH <= maxHeight &&
      originalBytes <= 95 * 1024;

    if (isAlreadyCompactWebp) {
      canvas.width = 0;
      canvas.height = 0;
      const dataUrl = await blobToDataUrl(file);
      const fileName = sanitizeRunwayCutoutFileName(file.name, 'webp');
      const wrappedFile = new File([file], fileName, { type: 'image/webp' });
      return {
        blob: file,
        file: wrappedFile,
        dataUrl,
        base64Data: extractBase64Payload(dataUrl),
        fileName,
        contentType: 'image/webp',
        extension: 'webp',
        width,
        height,
        originalBytes,
        compressedBytes: file.size,
        reductionPercent: 0,
        qualityUsed: 1,
        hasTransparency,
        wasShrunk: false,
        usedSafariPngFallback: false,
      };
    }

    // Target ~68% reduction (~32% of original bytes), capped around ~115 KB ideal for huge multi-MB PNGs
    // so crisp studio detail stays intact while keeping every Runway cutout lightweight (~45-100 KB).
    const retainedRatio = 1 - targetReductionRatio; // 0.32
    const idealTargetBytes = Math.min(
      115 * 1024,
      Math.max(36 * 1024, Math.round(originalBytes * retainedRatio))
    );
    const minTargetBytes = Math.max(28 * 1024, Math.round(idealTargetBytes * 0.78));
    const maxTargetBytes = Math.max(58 * 1024, Math.round(idealTargetBytes * 1.25));

    const qualityLadder = [0.92, 0.88, 0.84, 0.80, 0.76, 0.72].filter(
      (q) => q >= minQuality - 0.001
    );
    if (qualityLadder.length === 0) qualityLadder.push(minQuality);

    // Probe WebP encoding support once at highest quality first
    const firstWebp = await encodeCanvasWebpStrict(canvas, qualityLadder[0]);

    let finalBlob: Blob | null = null;
    let finalType: 'image/webp' | 'image/png' = 'image/webp';
    let finalExt: 'webp' | 'png' = 'webp';
    let qualityUsed = qualityLadder[0];
    let usedSafariPngFallback = false;

    if (firstWebp) {
      type Candidate = { blob: Blob; q: number; diff: number };
      const firstDiff = Math.abs(firstWebp.size - idealTargetBytes);
      let bestInWindow: Candidate | null =
        firstWebp.size >= minTargetBytes && firstWebp.size <= maxTargetBytes
          ? { blob: firstWebp, q: qualityLadder[0], diff: firstDiff }
          : null;
      let bestOverall: Candidate = {
        blob: firstWebp,
        q: qualityLadder[0],
        diff: firstDiff,
      };

      // If highest quality is already <= ideal target (common for 2-5 MB PNGs resized to 560×810),
      // keep the crispest high-quality WebP without unnecessary extra loss!
      if (firstWebp.size > idealTargetBytes) {
        for (let i = 1; i < qualityLadder.length; i += 1) {
          const q = qualityLadder[i];
          const candidate = await encodeCanvasWebpStrict(canvas, q);
          if (!candidate) continue;
          const sz = candidate.size;
          const diff = Math.abs(sz - idealTargetBytes);
          if (sz >= minTargetBytes && sz <= maxTargetBytes) {
            if (!bestInWindow || diff < bestInWindow.diff) {
              bestInWindow = { blob: candidate, q, diff };
            }
          }
          if (diff < bestOverall.diff) {
            bestOverall = { blob: candidate, q, diff };
          }
          if (bestInWindow && bestInWindow.diff <= idealTargetBytes * 0.1) {
            break;
          }
          if (sz < minTargetBytes) {
            break;
          }
        }
      }

      const winner = bestInWindow ?? bestOverall;
      finalBlob = winner.blob;
      qualityUsed = winner.q;
      finalType = 'image/webp';
      finalExt = 'webp';
    } else {
      // Safari/WebKit fallback: preserve 100% alpha as resized 560×810 PNG (NEVER JPEG!)
      usedSafariPngFallback = true;
      finalType = 'image/png';
      finalExt = 'png';
      qualityUsed = 1;
      const resizedPng = await encodeCanvasPng(canvas);
      // If original PNG was already within bounds and smaller, keep original PNG
      if (
        resizedPng &&
        file.type === 'image/png' &&
        naturalW <= maxWidth &&
        naturalH <= maxHeight &&
        file.size < resizedPng.size
      ) {
        finalBlob = file;
      } else {
        finalBlob = resizedPng || file;
      }
    }

    canvas.width = 0;
    canvas.height = 0;

    if (!finalBlob) {
      throw new Error('Browser could not encode the resized cutout image.');
    }

    const fileName = sanitizeRunwayCutoutFileName(file.name, finalExt);
    const outFile = new File([finalBlob], fileName, { type: finalType });
    const dataUrl = await blobToDataUrl(finalBlob);
    const reductionPercent =
      originalBytes > 0
        ? Math.max(0, Math.round((1 - finalBlob.size / originalBytes) * 100))
        : 0;

    return {
      blob: finalBlob,
      file: outFile,
      dataUrl,
      base64Data: extractBase64Payload(dataUrl),
      fileName,
      contentType: finalType,
      extension: finalExt,
      width,
      height,
      originalBytes,
      compressedBytes: finalBlob.size,
      reductionPercent,
      qualityUsed,
      hasTransparency,
      wasShrunk: finalBlob.size < originalBytes || naturalW > maxWidth || naturalH > maxHeight,
      usedSafariPngFallback,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}


/**
 * Uploads an alpha-safe shrunk Runway cutout to Cloudflare R2 under banners/ via /api/r2-upload.
 */
export async function uploadRunwayCutoutToR2(
  shrunk: RunwayShrinkResult
): Promise<string> {
  const { getAdminAuthHeaders } = await import('../lib/firebase');
  const authHeaders = await getAdminAuthHeaders({
    'Content-Type': 'application/json',
  });
  const response = await fetch('/api/r2-upload', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      fileName: shrunk.fileName,
      folder: 'banners',
      contentType: shrunk.contentType,
      base64Data: shrunk.base64Data,
    }),
  });
  let payload: { url?: string; error?: string } = {};
  try {
    payload = await response.json();
  } catch {
    throw new Error(`Cutout upload failed with HTTP ${response.status}.`);
  }
  if (!response.ok || !payload.url) {
    throw new Error(payload.error || `Cutout upload failed (${response.status}).`);
  }
  return payload.url;
}
