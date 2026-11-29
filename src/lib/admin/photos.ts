const maxInputBytes = 12 * 1024 * 1024;
const qualities = [0.82, 0.74, 0.66, 0.58, 0.50];

export type ImageDraft = {
  id: string;
  detail_width: number;
  detail_height: number;
  detail_bytes: number;
  thumb_width: number;
  thumb_height: number;
  thumb_bytes: number;
};

export async function validatePhoto(file: File) {
  if (file.size > maxInputBytes) throw new Error('Cada fotografía puede pesar como máximo 12 MiB.');
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const jpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => header[index] === byte);
  const webp = String.fromCharCode(...header.slice(0, 4)) === 'RIFF' && String.fromCharCode(...header.slice(8)) === 'WEBP';
  if (!jpeg && !png && !webp) throw new Error('Guarda o exporta la fotografía como JPEG, PNG o WebP e inténtalo de nuevo.');
}

async function compress(bitmap: ImageBitmap, maxSide: number, maxBytes: number) {
  const longest = Math.max(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No pudimos preparar la fotografía en este navegador.');
  const minimum = Math.min(320, longest);
  let side = Math.min(maxSide, longest);
  try {
    while (true) {
      canvas.width = Math.max(1, Math.round(bitmap.width * side / longest));
      canvas.height = Math.max(1, Math.round(bitmap.height * side / longest));
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of qualities) {
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
        if (!blob || blob.type !== 'image/webp') throw new Error('Este navegador no pudo exportar la fotografía como WebP.');
        if (blob.size <= maxBytes) return { blob, width: canvas.width, height: canvas.height };
      }
      if (side <= minimum) throw new Error('La fotografía no se pudo reducir al tamaño permitido. Prueba con otra imagen.');
      side = Math.max(minimum, Math.floor(side * 0.8));
    }
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export async function optimizePhoto(file: File) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new Error('No pudimos abrir la fotografía. Comprueba que el archivo esté completo.');
  });
  try {
    if (bitmap.width * bitmap.height > 40_000_000) throw new Error('Cada fotografía puede tener como máximo 40 megapíxeles.');
    const detail = await compress(bitmap, 1280, 300 * 1024);
    const thumb = await compress(bitmap, 480, 64 * 1024);
    return { detail, thumb };
  } finally {
    bitmap.close();
  }
}
