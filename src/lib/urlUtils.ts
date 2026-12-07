export function convertGoogleDriveUrl(url: string | undefined | null): string {
  if (!url) return url as any;
  const driveRegex1 = /https?:\/\/(?:drive|docs)\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=)([_a-zA-Z0-9-]+)/;
  const match = url.match(driveRegex1);
  if (match && match[1]) {
    const fileId = match[1];
    return `https://lh3.googleusercontent.com/d/${fileId}`;
  }
  return url;
}

/**
 * Versão leve de uma imagem do Google (Drive / googleusercontent):
 * pede ao Google uma cópia redimensionada (largura `width`) em WebP (`-rw`).
 * URLs de outros hosts são devolvidas sem alteração.
 */
export function smallImageUrl(url: string | undefined | null, width = 400): string {
  const converted = convertGoogleDriveUrl(url);
  if (!converted) return converted;
  if (!/^https?:\/\/lh\d\.googleusercontent\.com\//.test(converted)) return converted;
  // remove parâmetros de tamanho existentes (ex.: "=s1600", "=w800-h600-rw")
  const base = converted.replace(/=[a-zA-Z0-9-]+$/, '');
  return `${base}=w${width}-rw`;
}
