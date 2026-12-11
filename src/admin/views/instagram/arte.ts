// Desenha a arte do post: formato retrato (4:5), para a grade do Instagram não cortar o produto.
export const LARGURA = 1080;
export const ALTURA = 1350;

/** Encaixa a imagem inteira dentro da área, sem distorcer. */
function encaixar(c: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const escala = Math.min(w / img.naturalWidth, h / img.naturalHeight);
  const lw = img.naturalWidth * escala;
  const lh = img.naturalHeight * escala;
  c.drawImage(img, x + (w - lw) / 2, y + (h - lh) / 2, lw, lh);
}

// posições [x, y, lado] conforme a quantidade de fotos
const POSICOES: [number, number, number][][] = [
  [[80, 215, 920]],
  [[60, 170, 600], [420, 630, 600]],
  [[180, 165, 720], [100, 825, 420], [560, 825, 420]],
];

export function desenharPost(c: CanvasRenderingContext2D, logo: HTMLImageElement, fotos: HTMLImageElement[], preco: string) {
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, LARGURA, ALTURA);
  c.imageSmoothingQuality = 'high';

  // "multiply" faz o fundo branco de uma foto não tampar a outra
  c.globalCompositeOperation = 'multiply';
  const usadas = fotos.slice(0, 3);
  usadas.forEach((foto, i) => {
    const [x, y, lado] = POSICOES[usadas.length - 1][i];
    encaixar(c, foto, x, y, lado, lado);
  });
  c.globalCompositeOperation = 'source-over';
  encaixar(c, logo, 370, 35, 340, 126);

  const faixa = c.createLinearGradient(0, 0, LARGURA, 0);
  faixa.addColorStop(0, '#4b1fb8');
  faixa.addColorStop(0.5, '#e6157e');
  faixa.addColorStop(1, '#ff8a00');
  c.fillStyle = faixa;
  c.fillRect(0, ALTURA - 108, LARGURA, 8);
  c.fillStyle = '#1c1a1b';
  c.fillRect(0, ALTURA - 100, LARGURA, 100);

  c.fillStyle = '#ffffff';
  c.font = "bold 40px 'Segoe UI', Arial, sans-serif";
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  c.fillText(preco, 75, ALTURA - 50);
  c.textAlign = 'right';
  c.fillText('www.inkys.com.br', LARGURA - 75, ALTURA - 50);
}
