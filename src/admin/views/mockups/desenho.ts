// Desenho dos mockups em canvas. Todas as telas são quadradas, TAMANHO x TAMANHO.
export const TAMANHO = 800;

export type Arte = HTMLImageElement | HTMLCanvasElement;
export type Lado = 'esquerda' | 'frente' | 'direita';

export interface Ajustes {
  tamanho: number;   // 40 a 130 (%)
  vertical: number;  // -60 a 60 (px)
}

export const LADOS: Record<Lado, { nome: string; giro: number }> = {
  esquerda: { nome: 'Lado esquerdo', giro: -37 },
  frente: { nome: 'Frente', giro: 0 },
  direita: { nome: 'Lado direito', giro: 37 },
};

// Área da estampa na foto public/mockups/caneca.webp (em coordenadas de 800 x 800)
const AREA = { esq: 116, dir: 700, topo: 45, altura: 696, curvaTopo: -24, curvaBase: 43 };

function novaTela(largura: number, altura: number) {
  const tela = document.createElement('canvas');
  tela.width = largura;
  tela.height = altura;
  return tela;
}

export function arteDeExemplo(): Arte {
  const tela = novaTela(1020, 485);
  const c = tela.getContext('2d')!;
  const g = c.createLinearGradient(0, 0, 1020, 485);
  g.addColorStop(0, '#f97316');
  g.addColorStop(1, '#7c3aed');
  c.fillStyle = g;
  c.fillRect(0, 0, 1020, 485);
  c.fillStyle = '#fff';
  c.textAlign = 'center';
  c.font = 'bold 120px system-ui';
  c.fillText('SUA ARTE', 510, 250);
  c.font = '60px system-ui';
  c.fillText('aqui ★', 510, 350);
  return tela;
}

// Desenha a arte inteira dentro de uma área, sem distorcer
function encaixar(c: CanvasRenderingContext2D, arte: Arte, a: Ajustes, x: number, y: number, w: number, h: number) {
  const k = Math.min(w / arte.width, h / arte.height) * a.tamanho / 100;
  const nw = arte.width * k, nh = arte.height * k;
  c.drawImage(arte, x + (w - nw) / 2, y + (h - nh) / 2 + a.vertical, nw, nh);
}

// Na caneca a arte ocupa toda a altura; o que faltar nas laterais é preenchido com a própria arte desfocada
function preencherAltura(c: CanvasRenderingContext2D, arte: Arte, a: Ajustes, w: number, h: number) {
  const k = h / arte.height * Math.max(1, a.tamanho / 100);
  const nw = arte.width * k, nh = arte.height * k;
  const folga = (nh - h) / 2;
  const desloca = Math.max(-folga, Math.min(folga, a.vertical));
  const f = Math.max(w / arte.width, h / arte.height) * 1.15;
  c.filter = 'blur(18px)';
  c.drawImage(arte, (w - arte.width * f) / 2, (h - arte.height * f) / 2, arte.width * f, arte.height * f);
  c.filter = 'none';
  c.drawImage(arte, (w - nw) / 2, -folga + desloca, nw, nh);
}

export function desenharCaneca(
  c: CanvasRenderingContext2D, foto: HTMLImageElement, arte: Arte, a: Ajustes, lado: Lado, giro: number,
) {
  const W = TAMANHO;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, W, W);

  // na foto original a alça fica à esquerda; para a direita, a foto é espelhada
  const espelhar = lado === 'direita';
  c.save();
  if (espelhar) { c.translate(W, 0); c.scale(-1, 1); }
  c.drawImage(foto, 0, 0, W, W);
  c.restore();

  if (lado === 'frente') { // cobre a alça copiando o fundo do lado direito, espelhado
    c.save();
    c.beginPath();
    c.rect(16, 150, AREA.esq - 14, 456);
    c.clip();
    c.translate(AREA.esq + AREA.dir, 0);
    c.scale(-1, 1);
    c.drawImage(foto, 0, 0, W, W);
    c.restore();
  }

  const R = (AREA.dir - AREA.esq) / 2;
  const area = espelhar ? { ...AREA, esq: W - AREA.dir, dir: W - AREA.esq } : AREA;
  const camada = novaTela(W, W);
  enrolar(camada.getContext('2d')!, arte, a, area, giro);
  // multiply mantém o brilho e as sombras da foto
  c.globalCompositeOperation = 'multiply';
  c.drawImage(camada, 0, 0);
  c.globalCompositeOperation = 'source-over';
}

// Enrola a arte no corpo (cilindro) de uma caneca da foto
function enrolar(cc: CanvasRenderingContext2D, arte: Arte, a: Ajustes, area: typeof AREA, giro: number) {
  const R = (area.dir - area.esq) / 2;
  const cx = area.esq + R;
  // mesma escala na largura e na altura, para a imagem não distorcer
  const pxPorRad = R * 485 / (area.altura + area.curvaBase - area.curvaTopo);
  const rot = giro / 100 * Math.PI;

  // estampa planificada com a volta inteira da caneca, depois enrolada no cilindro
  const faixa = novaTela(Math.ceil(2 * Math.PI * pxPorRad), 485);
  const f = faixa.getContext('2d')!;
  f.fillStyle = '#fff';
  f.fillRect(0, 0, faixa.width, faixa.height);
  preencherAltura(f, arte, a, faixa.width, faixa.height);

  for (let x = Math.ceil(-R); x < R - 0.5; x++) {
    const ang = Math.asin((x + 0.5) / R);
    const volta = Math.atan2(Math.sin(ang + rot), Math.cos(ang + rot));
    const u = faixa.width / 2 + volta * pxPorRad;
    const largura = Math.max(1, pxPorRad / (R * Math.cos(ang)));
    const y0 = area.topo + area.curvaTopo * Math.cos(ang);
    const y1 = area.topo + area.altura + area.curvaBase * Math.cos(ang);
    cc.drawImage(faixa, u, 0, largura, 485, cx + x, y0, 1.6, y1 - y0);
  }
}

// Corpo de cada caneca na foto public/mockups/trio-canecas.webp (em coordenadas de 800 x 800).
// A da frente vem por último, porque fica por cima das outras duas.
const TRIO: { area: typeof AREA; lado: Lado }[] = [
  { lado: 'esquerda', area: { esq: 66.5, dir: 377.5, topo: 36.8, altura: 370.5, curvaTopo: -15, curvaBase: 23.4 } },
  { lado: 'direita', area: { esq: 427, dir: 734, topo: 37.3, altura: 374.7, curvaTopo: -13, curvaBase: 23.5 } },
  { lado: 'frente', area: { esq: 243.3, dir: 553.8, topo: 378.7, altura: 377.3, curvaTopo: -15, curvaBase: 23.8 } },
];

// quanto as duas canecas de cima são viradas, para mostrar as pontas da arte
export const GIRO_TRIO = 55;

export function desenharTrio(c: CanvasRenderingContext2D, foto: HTMLImageElement, arte: Arte, a: Ajustes, giroLados = GIRO_TRIO) {
  const giros: Record<Lado, number> = { esquerda: -giroLados, frente: 0, direita: giroLados };
  c.drawImage(foto, 0, 0, TAMANHO, TAMANHO);
  const camada = novaTela(TAMANHO, TAMANHO);
  const cc = camada.getContext('2d')!;
  TRIO.forEach(({ area, lado }) => enrolar(cc, arte, a, area, giros[lado]));
  c.globalCompositeOperation = 'multiply';
  c.drawImage(camada, 0, 0);
  c.globalCompositeOperation = 'source-over';
}

function fundo(c: CanvasRenderingContext2D) {
  const g = c.createLinearGradient(0, 0, 0, TAMANHO);
  g.addColorStop(0, '#e9e7e4');
  g.addColorStop(1, '#cfcac4');
  c.fillStyle = g;
  c.fillRect(0, 0, TAMANHO, TAMANHO);
}

export function desenharCamiseta(c: CanvasRenderingContext2D, arte: Arte, a: Ajustes, cor: string) {
  fundo(c);
  const p = new Path2D('M300 110 Q400 175 500 110 L640 160 L750 320 L640 385 L595 325 L605 710 Q400 735 195 710 L205 325 L160 385 L50 320 L160 160 Z');
  c.save();
  c.shadowColor = 'rgba(0,0,0,.3)';
  c.shadowBlur = 30;
  c.shadowOffsetY = 14;
  c.fillStyle = cor;
  c.fill(p);
  c.restore();

  c.save();
  c.clip(p);
  encaixar(c, arte, a, 280, 230, 240, 300);
  const g = c.createLinearGradient(160, 0, 640, 0);
  [[0, .2], [.18, 0], [.32, .09], [.5, 0], [.72, .07], [.85, 0], [1, .22]]
    .forEach(([pos, alfa]) => g.addColorStop(pos, `rgba(0,0,0,${alfa})`));
  c.fillStyle = g;
  c.fillRect(0, 0, TAMANHO, TAMANHO);
  c.restore();

  c.strokeStyle = 'rgba(0,0,0,.18)';
  c.lineWidth = 3;
  c.stroke(p);
  c.beginPath();
  c.moveTo(300, 110);
  c.quadraticCurveTo(400, 175, 500, 110);
  c.lineWidth = 12;
  c.stroke();
}

export function desenharQuadro(c: CanvasRenderingContext2D, arte: Arte, a: Ajustes, cor: string) {
  fundo(c);
  c.save();
  c.shadowColor = 'rgba(0,0,0,.4)';
  c.shadowBlur = 40;
  c.shadowOffsetX = 14;
  c.shadowOffsetY = 20;
  c.fillStyle = '#26211d';
  c.fillRect(160, 90, 480, 620);
  c.restore();
  c.fillStyle = cor;
  c.fillRect(182, 112, 436, 576);
  c.save();
  c.beginPath();
  c.rect(182, 112, 436, 576);
  c.clip();
  encaixar(c, arte, a, 222, 152, 356, 496);
  c.restore();
}

// Cobre a área inteira com a arte, sem distorcer e sem sobrar borda (o excesso é cortado)
function cobrir(c: CanvasRenderingContext2D, arte: Arte, a: Ajustes, x: number, y: number, w: number, h: number) {
  const k = Math.max(w / arte.width, h / arte.height) * a.tamanho / 100;
  const nw = arte.width * k, nh = arte.height * k;
  c.fillStyle = '#fff';
  c.fillRect(x, y, w, h);
  c.drawImage(arte, x + (w - nw) / 2, y + (h - nh) / 2 + a.vertical, nw, nh);
}

// Preenche a forma com uma cor e projeta a sombra dela no fundo
function formaComSombra(c: CanvasRenderingContext2D, forma: Path2D, cor: string) {
  c.save();
  c.shadowColor = 'rgba(0,0,0,.35)';
  c.shadowBlur = 34;
  c.shadowOffsetX = 8;
  c.shadowOffsetY = 18;
  c.fillStyle = cor;
  c.fill(forma);
  c.restore();
}

function retanguloArredondado(x: number, y: number, w: number, h: number, r: number) {
  const p = new Path2D();
  p.moveTo(x + r, y);
  p.arcTo(x + w, y, x + w, y + h, r);
  p.arcTo(x + w, y + h, x, y + h, r);
  p.arcTo(x, y + h, x, y, r);
  p.arcTo(x, y, x + w, y, r);
  p.closePath();
  return p;
}

// Cantos da face branca em cada foto public/mockups/azulejo-*.webp (coordenadas de 800 x 800),
// na ordem: cima-esquerda, cima-direita, baixo-direita, baixo-esquerda
type Ponto = [number, number];
const FACES: Record<Lado, [Ponto, Ponto, Ponto, Ponto]> = {
  esquerda: [[96.5, 118], [621.5, 52.5], [710, 628], [193, 742.5]],
  frente: [[126.3, 108.5], [675, 109], [691, 656], [125, 658.5]],
  direita: [[174, 52.5], [699, 118], [602.5, 743], [85.7, 627.5]],
};

// Pinta uma imagem quadrada dentro de um quadrilátero, respeitando a perspectiva da foto
function emPerspectiva(origem: HTMLCanvasElement, [p0, p1, p2, p3]: [Ponto, Ponto, Ponto, Ponto]) {
  const lado = TAMANHO * 2; // o dobro da tela, para a borda não ficar serrilhada
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = [p0, p1, p2, p3].map(([x, y]) => [x * 2, y * 2]);

  // matriz que leva o quadrado (u, v de 0 a 1) até os quatro cantos
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const h = (dx1 * dy3 - dx3 * dy1) / det;
  const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3;
  const d = y1 - y0 + g * y1, e = y3 - y0 + h * y3;
  // inversa: de cada pixel da tela, descobre o ponto da arte
  const A = e - y0 * h, B = x0 * h - b, C = b * y0 - x0 * e;
  const D = y0 * g - d, E = a - x0 * g, F = x0 * d - a * y0;
  const G = d * h - e * g, H = b * g - a * h, I = a * e - b * d;

  const S = origem.width;
  const fonte = origem.getContext('2d')!.getImageData(0, 0, S, S).data;
  const camada = novaTela(lado, lado);
  const cc = camada.getContext('2d')!;
  const saida = cc.createImageData(lado, lado);
  const xMin = Math.floor(Math.min(x0, x3)), xMax = Math.ceil(Math.max(x1, x2));
  const yMin = Math.floor(Math.min(y0, y1)), yMax = Math.ceil(Math.max(y2, y3));

  for (let y = yMin; y < yMax; y++) {
    for (let x = xMin; x < xMax; x++) {
      const px = x + 0.5, py = y + 0.5;
      const w = G * px + H * py + I;
      const u = (A * px + B * py + C) / w;
      const v = (D * px + E * py + F) / w;
      if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
      const i = (Math.floor(v * S) * S + Math.floor(u * S)) * 4;
      const j = (y * lado + x) * 4;
      saida.data[j] = fonte[i];
      saida.data[j + 1] = fonte[i + 1];
      saida.data[j + 2] = fonte[i + 2];
      saida.data[j + 3] = 255;
    }
  }
  cc.putImageData(saida, 0, 0);
  return camada;
}

export function desenharAzulejo(c: CanvasRenderingContext2D, foto: HTMLImageElement, arte: Arte, a: Ajustes, lado: Lado) {
  c.fillStyle = '#fff';
  c.fillRect(0, 0, TAMANHO, TAMANHO);
  c.drawImage(foto, 0, 0, TAMANHO, TAMANHO);

  // o azulejo é quadrado: a arte cobre a face inteira, sem distorcer
  const face = novaTela(1080, 1080);
  const f = face.getContext('2d')!;
  f.scale(2, 2);
  cobrir(f, arte, a, 0, 0, 540, 540);

  // multiply mantém o brilho, as sombras e os pezinhos pretos da foto
  c.globalCompositeOperation = 'multiply';
  c.drawImage(emPerspectiva(face, FACES[lado]), 0, 0, TAMANHO, TAMANHO);
  c.globalCompositeOperation = 'source-over';
}

export function desenharAlmofada(c: CanvasRenderingContext2D, arte: Arte, a: Ajustes) {
  fundo(c);
  // quadrado de lados levemente curvados e pontas esticadas
  const p = new Path2D('M130 130 Q400 175 670 130 Q625 400 670 670 Q400 625 130 670 Q175 400 130 130 Z');
  formaComSombra(c, p, '#fff');
  c.save();
  c.clip(p);
  cobrir(c, arte, a, 130, 130, 540, 540);
  // volume do enchimento
  const volume = c.createRadialGradient(370, 350, 60, 400, 400, 380);
  volume.addColorStop(0, 'rgba(255,255,255,.14)');
  volume.addColorStop(.5, 'rgba(0,0,0,0)');
  volume.addColorStop(1, 'rgba(0,0,0,.38)');
  c.fillStyle = volume;
  c.fillRect(0, 0, TAMANHO, TAMANHO);
  c.restore();
}

export function desenharMousepad(c: CanvasRenderingContext2D, arte: Arte, a: Ajustes) {
  fundo(c);
  const p = retanguloArredondado(80, 200, 640, 400, 34);
  formaComSombra(c, p, '#222');
  c.save();
  c.clip(p);
  cobrir(c, arte, a, 80, 200, 640, 400);
  c.restore();
  // costura da borda
  c.strokeStyle = 'rgba(0,0,0,.45)';
  c.lineWidth = 6;
  c.stroke(p);
}

export function desenharEcobag(c: CanvasRenderingContext2D, arte: Arte, a: Ajustes, cor: string) {
  fundo(c);
  // alças
  c.lineCap = 'round';
  c.strokeStyle = cor;
  c.lineWidth = 26;
  const alcas = () => {
    c.beginPath();
    c.moveTo(290, 290);
    c.bezierCurveTo(290, 40, 510, 40, 510, 290);
    c.stroke();
  };
  alcas();
  c.strokeStyle = 'rgba(0,0,0,.14)';
  alcas();

  const bolsa = new Path2D('M200 260 L600 260 L630 720 Q400 740 170 720 Z');
  formaComSombra(c, bolsa, cor);
  c.save();
  c.clip(bolsa);
  encaixar(c, arte, a, 260, 340, 280, 300);
  const dobras = c.createLinearGradient(170, 0, 630, 0);
  [[0, .18], [.2, 0], [.38, .07], [.55, 0], [.8, .05], [1, .2]]
    .forEach(([pos, alfa]) => dobras.addColorStop(pos, `rgba(0,0,0,${alfa})`));
  c.fillStyle = dobras;
  c.fillRect(0, 0, TAMANHO, TAMANHO);
  c.restore();
}
