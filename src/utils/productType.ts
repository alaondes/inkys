import type { Product } from '../data/products';

/** Tipos de produto reconhecidos pelo nome (singular → rótulo no plural usado nos filtros). */
const TYPES: [RegExp, string][] = [
  [/caneca|xícara|xicara/i, 'Canecas'],
  [/camiseta|camisa|baby ?look/i, 'Camisetas'],
  [/squeeze|garrafa|copo térmico|copo termico/i, 'Squeezes'],
  [/almofada/i, 'Almofadas'],
  [/mouse ?pad/i, 'Mousepads'],
  [/azulejo/i, 'Azulejos'],
  [/caderno|agenda/i, 'Cadernos'],
  [/quadro|poster|pôster/i, 'Quadros'],
  [/necessaire|bolsa|ecobag/i, 'Bolsas'],
  [/chaveiro/i, 'Chaveiros'],
];

/** Tipos que o lojista pode escolher no cadastro do produto. */
export const PRODUCT_TYPE_OPTIONS: string[] = TYPES.map(([, label]) => label);

/** Descobre o tipo do produto pelo nome (ou pela categoria, se o nome não disser). */
export function getProductType(p: Pick<Product, 'name' | 'category'> & { productType?: string }): string {
  if (p.productType) return p.productType;
  for (const [re, label] of TYPES) if (re.test(p.name)) return label;
  for (const [re, label] of TYPES) if (re.test(p.category || '')) return label;
  return 'Outros';
}

/** Rótulo no singular, para a linha pequena do cartão. */
export function singularType(type: string): string {
  const map: Record<string, string> = {
    Canecas: 'Caneca', Camisetas: 'Camiseta', Squeezes: 'Squeeze', Almofadas: 'Almofada', Mousepads: 'Mousepad',
    Azulejos: 'Azulejo', Cadernos: 'Caderno', Quadros: 'Quadro', Bolsas: 'Bolsa', Chaveiros: 'Chaveiro'
  };
  return map[type] || '';
}

/** Ícone (lucide) sugerido por tipo — nome usado em Storefront. */
export const TYPE_ICON_KEY: Record<string, string> = {
  Canecas: 'cup', Camisetas: 'shirt', Squeezes: 'bottle', Almofadas: 'pillow', Mousepads: 'mouse'
};
