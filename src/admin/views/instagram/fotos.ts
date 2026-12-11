// Fotos do produto e montagem da arte.
import { formatPrice, Product } from '../../../data/products';
import { convertGoogleDriveUrl, smallImageUrl } from '../../../lib/urlUtils';
import { desenharPost, desenharStory, ALTURA, ALTURA_STORY, LARGURA, Modelo } from './arte';

export const fotosDo = (p: Product) =>
  [...new Set([p.image, ...(p.gallery || [])].filter(Boolean).map(u => convertGoogleDriveUrl(u)))];

function carregarImagem(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new window.Image();
    // sem isto o navegador não deixa salvar a arte
    img.crossOrigin = 'anonymous';
    // o Google recusa parte das fotos quando recebe o endereço da página de origem
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(url));
    img.src = smallImageUrl(url, 1200);
  });
}

export const carregarArte = (fotos: string[]) =>
  Promise.all([carregarImagem('/logo-inkys.png'), ...fotos.map(carregarImagem)]);

/** Arte vertical do Story. */
export async function storyEmJpeg(p: Product, modelo: Modelo, urls = fotosDo(p).slice(0, 1)) {
  const [logo, ...fotos] = await carregarArte(urls);
  const tela = document.createElement('canvas');
  tela.width = LARGURA;
  tela.height = ALTURA_STORY;
  desenharStory(tela.getContext('2d')!, logo, fotos, formatPrice(p.price), modelo);
  return tela.toDataURL('image/jpeg', 0.88);
}

/** Slides do carrossel: uma arte para cada foto marcada (a primeira é a capa). */
export async function slidesEmJpeg(p: Product, modelo: Modelo, urls: string[]) {
  const [logo, ...fotos] = await carregarArte(urls.slice(0, 5));
  return fotos.map(foto => {
    const tela = document.createElement('canvas');
    tela.width = LARGURA;
    tela.height = ALTURA;
    desenharPost(tela.getContext('2d')!, logo, [foto], formatPrice(p.price), modelo);
    return tela.toDataURL('image/jpeg', 0.85);
  });
}

/** Monta a arte sem mostrar na tela (usado ao agendar vários) e devolve o JPEG. */
export async function arteEmJpeg(p: Product, modelo: Modelo) {
  const [logo, ...fotos] = await carregarArte(fotosDo(p).slice(0, 1));
  const tela = document.createElement('canvas');
  tela.width = LARGURA;
  tela.height = ALTURA;
  desenharPost(tela.getContext('2d')!, logo, fotos, formatPrice(p.price), modelo);
  return tela.toDataURL('image/jpeg', 0.92);
}
