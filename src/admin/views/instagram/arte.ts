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

export const MODELOS = [
  { id: 'classico', nome: 'Clássico' },
  { id: 'natal', nome: '🎄 Natal' },
  { id: 'anonovo', nome: '🎆 Ano Novo' },
  { id: 'novidade', nome: '✨ Novidade' },
  { id: 'oferta', nome: '🔥 Oferta' },
  { id: 'original', nome: '🖼️ Foto original' },
] as const;
export type Modelo = typeof MODELOS[number]['id'];

// molduras: cores do fundo, título e cor dos enfeites
const MOLDURAS: Record<Exclude<Modelo, 'classico' | 'original'>, { cores: [string, string]; titulo: string; texto: string; enfeite: string }> = {
  natal: { cores: ['#b3121f', '#6d0a12'], titulo: 'PRESENTE DE NATAL', texto: '#ffffff', enfeite: '#ffffff' },
  anonovo: { cores: ['#0b1d4d', '#050b24'], titulo: 'FELIZ ANO NOVO', texto: '#ffd24a', enfeite: '#ffd24a' },
  novidade: { cores: ['#4b1fb8', '#e6157e'], titulo: 'NOVIDADE', texto: '#ffffff', enfeite: '#ffe066' },
  oferta: { cores: ['#ffd400', '#ff8a00'], titulo: 'OFERTA ESPECIAL', texto: '#1c1a1b', enfeite: '#ffffff' },
};

/** Bolinhas espalhadas (neve no Natal, brilhos nos outros), sempre nos mesmos lugares. */
function enfeitar(c: CanvasRenderingContext2D, cor: string) {
  c.fillStyle = cor;
  for (let i = 0; i < 140; i++) {
    c.globalAlpha = 0.35 + (i % 5) * 0.12;
    c.beginPath();
    c.arc((i * 397) % LARGURA, (i * 631) % ALTURA, 3 + (i % 4) * 2, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
}

export const ALTURA_STORY = 1920;

/** Story (vertical 9:16): a arte do post dentro de um fundo colorido, longe das bordas onde o Instagram põe botões. */
export function desenharStory(c: CanvasRenderingContext2D, logo: HTMLImageElement, fotos: HTMLImageElement[], preco: string, modelo: Modelo = 'classico') {
  const miolo = document.createElement('canvas');
  miolo.width = LARGURA;
  miolo.height = ALTURA;
  if (modelo === 'original') desenharOriginal(miolo.getContext('2d')!, fotos);
  else desenharClassico(miolo.getContext('2d')!, logo, fotos, preco);

  c.globalCompositeOperation = 'source-over';
  const m = modelo === 'classico' || modelo === 'original' ? null : MOLDURAS[modelo];
  const fundo = c.createLinearGradient(0, 0, 0, ALTURA_STORY);
  if (m) {
    fundo.addColorStop(0, m.cores[0]);
    fundo.addColorStop(1, m.cores[1]);
  } else {
    fundo.addColorStop(0, '#4b1fb8');
    fundo.addColorStop(0.55, '#e6157e');
    fundo.addColorStop(1, '#ff8a00');
  }
  c.fillStyle = fundo;
  c.fillRect(0, 0, LARGURA, ALTURA_STORY);
  enfeitar(c, m ? m.enfeite : '#ffffff');

  const texto = m ? m.texto : '#ffffff';
  c.fillStyle = texto;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = "900 64px 'Segoe UI', Arial, sans-serif";
  c.fillText(m ? m.titulo : 'FEITO PARA VOCÊ', LARGURA / 2, 215);

  const w = 936, h = w * ALTURA / LARGURA, x = (LARGURA - w) / 2, y = 290;
  c.save();
  c.beginPath();
  c.roundRect(x, y, w, h, 36);
  c.clip();
  c.imageSmoothingQuality = 'high';
  c.drawImage(miolo, x, y, w, h);
  c.restore();

  c.fillStyle = texto;
  c.font = "bold 44px 'Segoe UI', Arial, sans-serif";
  c.fillText('Peça em www.inkys.com.br', LARGURA / 2, y + h + 90);
}

export function desenharPost(c: CanvasRenderingContext2D, logo: HTMLImageElement, fotos: HTMLImageElement[], preco: string, modelo: Modelo = 'classico') {
  if (modelo === 'classico') { desenharClassico(c, logo, fotos, preco); return; }
  if (modelo === 'original') { desenharOriginal(c, fotos); return; }
  const m = MOLDURAS[modelo];

  // a arte clássica vai inteira dentro da moldura, assim as fotos continuam sobre fundo branco
  const miolo = document.createElement('canvas');
  miolo.width = LARGURA;
  miolo.height = ALTURA;
  desenharClassico(miolo.getContext('2d')!, logo, fotos, preco);

  c.globalCompositeOperation = 'source-over';
  const fundo = c.createLinearGradient(0, 0, 0, ALTURA);
  fundo.addColorStop(0, m.cores[0]);
  fundo.addColorStop(1, m.cores[1]);
  c.fillStyle = fundo;
  c.fillRect(0, 0, LARGURA, ALTURA);
  enfeitar(c, m.enfeite);

  c.fillStyle = m.texto;
  c.font = "900 70px 'Segoe UI', Arial, sans-serif";
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(m.titulo, LARGURA / 2, 96);

  const w = 896, h = w * ALTURA / LARGURA, x = (LARGURA - w) / 2, y = 184;
  c.save();
  c.beginPath();
  c.roundRect(x, y, w, h, 36);
  c.clip();
  c.imageSmoothingQuality = 'high';
  c.drawImage(miolo, x, y, w, h);
  c.restore();
}

/** Só a primeira foto, como ela é: sem logo, sem preço e sem as outras fotos. */
function desenharOriginal(c: CanvasRenderingContext2D, fotos: HTMLImageElement[]) {
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, LARGURA, ALTURA);
  c.imageSmoothingQuality = 'high';
  if (fotos[0]) encaixar(c, fotos[0], 0, 0, LARGURA, ALTURA);
}

function desenharClassico(c: CanvasRenderingContext2D, logo: HTMLImageElement, fotos: HTMLImageElement[], preco: string) {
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
  // o preço não aparece na arte: só o endereço da loja
  c.textAlign = 'center';
  c.fillText('www.inkys.com.br', LARGURA / 2, ALTURA - 50);
}
