// Legendas dos posts: a frase de abertura muda conforme o tema do produto.
import { Product } from '../../../data/products';
import type { Modelo } from './arte';

export const nomeDo = (p: Product) => p.name.replace(/\s+/g, ' ').trim();

// o primeiro tema que combinar com o nome do produto vale
const TEMAS: [RegExp, string[]][] = [
  [/\bpai\b|\bpais\b|papai/i, [
    'Para o herói da casa começar o dia sorrindo 💙',
    'Pai merece um presente com a cara dele 👨‍👧',
    'Todo café com ele fica mais especial ☕',
  ]],
  [/\bm[ãa]es?\b|mam[ãa]e/i, [
    'Para quem cuida de tudo com tanto amor 💐',
    'Mãe merece um carinho todos os dias 💖',
    'Um abraço em forma de presente 🥰',
  ]],
  [/marido|esposa|namorad|casal|\bamor\b/i, [
    'Diga o que você sente de um jeito que fica para sempre ❤️',
    'Para quem divide a vida (e o café) com você 💑',
    'Uma declaração de amor para ver todos os dias 💌',
  ]],
  [/anos ?[789]0|nostalgia|m[áa]quina do tempo|19[789]\d/i, [
    'Bateu saudade? Volte no tempo a cada gole ⏪',
    'Quem viveu essa época sabe 😄📼',
    'Nostalgia boa se toma quentinha ☕✨',
  ]],
  [/yeshua|jesus|deus|\bf[ée]\b|salmo|gospel/i, [
    'Comece o dia lembrando de quem cuida de você 🙏',
    'Fé para acompanhar cada manhã ✨',
    'Um presente que leva uma boa palavra 💛',
  ]],
];

const GERAIS = [
  'Um presente para lembrar todos os dias 💙',
  'Presentear com algo único faz toda a diferença 🎁',
  'Já pensou em quem ia amar receber essa? 👀',
  'Do jeitinho que você imaginou ✨',
  'Aquele detalhe que deixa a rotina mais feliz 😍',
];

// nos modelos especiais a frase acompanha a arte
const DO_MODELO: Partial<Record<Modelo, string[]>> = {
  natal: [
    'Neste Natal, dê um presente que tem história 🎄',
    'Já garantiu o presente de Natal? 🎁',
    'Natal com presente personalizado é outra emoção ✨',
  ],
  anonovo: [
    'Comece o ano com um presente que tem a sua cara 🎆',
    'Ano novo, caneca nova ☕✨',
    'Que o ano novo comece com o pé direito (e uma caneca linda) 🥂',
  ],
  novidade: ['Acabou de chegar na Inkys ✨', 'Novidade fresquinha para você 👀', 'Olha o que tem de novo por aqui 🤩'],
  oferta: ['Oferta especial na Inkys 🔥', 'Aproveite e garanta o seu 🏃‍♀️', 'Preço bom para presentear quem você ama 💛'],
};

/** Tema do produto, usado para variar a semana e evitar datas fora de época. */
export const temaDo = (nome: string) => {
  const i = TEMAS.findIndex(([r]) => r.test(nome));
  return i >= 0 ? i : /azulejo/i.test(nome) ? 'azulejo' : 'geral';
};

/** Dia dos Pais (jul–ago) e Dia das Mães (abr–mai) só entram perto da data. */
export function foraDeEpoca(nome: string, data = new Date()) {
  const mes = data.getMonth() + 1;
  if (/\bpai\b|\bpais\b|papai/i.test(nome)) return mes < 7 || mes > 8;
  if (/\bm[ãa]es?\b|mam[ãa]e/i.test(nome)) return mes < 4 || mes > 5;
  return false;
}

/** `variante` escolhe a frase de abertura; passando do fim, volta ao começo. */
export function legendaDo(p: Product, variante = 0, modelo: Modelo = 'classico') {
  const nome = nomeDo(p);
  const tema = TEMAS.find(([r]) => r.test(nome))?.[1] || [];
  const frases = DO_MODELO[modelo] || [...tema, ...GERAIS];
  const tipo = /caneca|x[íi]cara/i.test(nome) ? '#canecapersonalizada'
    : /azulejo/i.test(nome) ? '#azulejopersonalizado'
    : /camis/i.test(nome) ? '#camisetapersonalizada'
    : '#produtopersonalizado';
  return `${frases[variante % frases.length]}\n${nome}\n\n`
    + `🚚 Enviamos para todo o Brasil\n👉 Peça em www.inkys.com.br\n\n${tipo} #presentepersonalizado #presente #inkys${modelo === 'natal' ? ' #natal #presentedenatal' : modelo === 'anonovo' ? ' #anonovo #felizanonovo' : ''}`;
}
