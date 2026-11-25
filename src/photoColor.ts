export interface PhotoStats {
  meanR: number;
  meanG: number;
  meanB: number;
  warmFraction: number;
  rMinusB: number;
}

export interface RegionPixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

const MIN_BRIGHTNESS = 30;
const MAX_BRIGHTNESS = 235;

export function computePhotoStats(pixels: RegionPixels): PhotoStats | null {
  let count = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let warm = 0;

  for (let i = 0; i < pixels.data.length; i += 4) {
    const r = pixels.data[i];
    const g = pixels.data[i + 1];
    const b = pixels.data[i + 2];
    const a = pixels.data[i + 3];
    if (a === 0) continue;
    const brightness = 0.299 * r + 0.587 * g + 0.114 * b;
    if (brightness < MIN_BRIGHTNESS || brightness > MAX_BRIGHTNESS) continue;
    count += 1;
    sumR += r;
    sumG += g;
    sumB += b;
    if (r > g && g > b) warm += 1;
  }

  if (count === 0) return null;
  const meanR = sumR / count;
  const meanG = sumG / count;
  const meanB = sumB / count;
  return {
    meanR: Math.round(meanR * 100) / 100,
    meanG: Math.round(meanG * 100) / 100,
    meanB: Math.round(meanB * 100) / 100,
    warmFraction: Math.round((warm / count) * 10000) / 10000,
    rMinusB: Math.round((meanR - meanB) * 100) / 100,
  };
}

export function getImageDataForRect(
  canvas: HTMLCanvasElement,
  rect: { x: number; y: number; width: number; height: number },
): RegionPixels | null {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  const clampedX = Math.max(0, Math.floor(rect.x));
  const clampedY = Math.max(0, Math.floor(rect.y));
  const clampedWidth = Math.min(Math.floor(rect.width), canvas.width - clampedX);
  const clampedHeight = Math.min(Math.floor(rect.height), canvas.height - clampedY);
  if (clampedWidth < 4 || clampedHeight < 4) return null;
  const imageData = context.getImageData(clampedX, clampedY, clampedWidth, clampedHeight);
  return { data: imageData.data, width: clampedWidth, height: clampedHeight };
}

export async function fileToCanvas(file: File, maxDimension = 1600): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  if (file.type === "application/pdf") {
    const pdfjs = await import("pdfjs-dist");
    const buffer = await file.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
    const page = await pdf.getPage(1);
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = Math.min(maxDimension / Math.max(baseViewport.width, baseViewport.height), 3);
    const viewport = page.getViewport({ scale });
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The browser could not prepare the image canvas.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: context, viewport }).promise;
  } else {
    const url = URL.createObjectURL(file);
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error("That file could not be read as an image."));
        element.src = url;
      });
      const scale = Math.min(maxDimension / Math.max(image.width, image.height), 1);
      canvas.width = Math.max(1, Math.floor(image.width * scale));
      canvas.height = Math.max(1, Math.floor(image.height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("The browser could not prepare the image canvas.");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return canvas;
}
