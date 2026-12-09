import { useCollection } from '../hooks/useCollection';

// Materiais e acabamentos da calculadora de m². Ficam no banco (settings/calculator) e o administrador edita na própria calculadora.
// Enquanto nada foi salvo, valem os exemplos abaixo.

export interface MediaOption {
  id: string;
  name: string;
  category: string; // etiqueta mostrada sobre a foto (texto livre)
  pricePerM2: number; // preço por m² ou, se a unidade for 'unidade', preço de cada peça
  image: string;
  description: string;
  unit?: 'm2' | 'unidade';
  costPrice?: number; // custo do material (por m² ou por unidade, igual ao preço)
  packagingCost?: number; // custo interno da embalagem, por peça (entra no lucro)
  packagingCharge?: number; // embalagem cobrada do cliente, por peça (soma no preço)
}

export interface FinishOption { id: string; name: string; price: number; type: 'fixed' | 'm2' | 'free' }

export const DEFAULT_MEDIA: MediaOption[] = [
  {
    id: 'lona-440g',
    name: 'Lona Frontlight 440g BR',
    category: 'lona',
    pricePerM2: 65.00,
    image: 'https://images.unsplash.com/photo-1626785774573-4b799315345d?q=80&w=600&auto=format&fit=crop',
    description: 'Ideal para faixas, banners de grandes formatos e painéis externos resistentes ao sol e chuva.'
  },
  {
    id: 'vinil-adesivo-brilho',
    name: 'Vinil Adesivo Polimérico Brilho',
    category: 'vinil',
    pricePerM2: 75.00,
    image: 'https://images.unsplash.com/photo-1572375992501-4b0892d50c69?q=80&w=600&auto=format&fit=crop',
    description: 'Adesivo de alta durabilidade para vitrines, placas, veículos e comunicação visual.'
  },
  {
    id: 'vinil-adesivo-fosco',
    name: 'Vinil Adesivo Fosco Anti-Reflexo',
    category: 'vinil',
    pricePerM2: 80.00,
    image: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=600&auto=format&fit=crop',
    description: 'Excelente para interiores, decoração, paredes e fotografias sem reflexos de luz.'
  },
  {
    id: 'papel-couche-250g',
    name: 'Papel Couchê 250g / 300g (Offset/Digital)',
    category: 'papel',
    pricePerM2: 95.00,
    image: 'https://images.unsplash.com/photo-1586075010923-2dd4570fb338?q=80&w=600&auto=format&fit=crop',
    description: 'Papel premium de alta gramatura para cartazes, panfletos luxo e postais.'
  },
  {
    id: 'placa-ps-2mm',
    name: 'Placa PS (Poliestireno) 2mm + Impressão',
    category: 'rigido',
    pricePerM2: 120.00,
    image: 'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?q=80&w=600&auto=format&fit=crop',
    description: 'Chapa rígida leve e resistente para sinalização, quadros e placas de identificação.'
  },
  {
    id: 'acrilico-3mm',
    name: 'Acrílico Cristal 3mm + Impressão UV Direct',
    category: 'rigido',
    pricePerM2: 320.00,
    image: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=600&auto=format&fit=crop',
    description: 'Acabamento super sofisticado com transparência e impressão direta UV de altíssima definição.'
  },
  {
    id: 'banner-rollup',
    name: 'Banner Roll-Up Alumínio Repetível',
    category: 'lona',
    pricePerM2: 180.00,
    image: 'https://images.unsplash.com/photo-1541701494587-cb58502866ab?q=80&w=600&auto=format&fit=crop',
    description: 'Estrutura retrátil portátil completa com lona impressa e bolsa de transporte.'
  },
  {
    id: 'caneca-porcelana',
    name: 'Brinde: Caneca Porcelana Resinada 325ml',
    category: 'brinde',
    pricePerM2: 35.00, // Unit price override
    unit: 'unidade',
    image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?q=80&w=600&auto=format&fit=crop',
    description: 'Caneca cilíndrica de porcelana para sublimação total sem limites de cores.'
  }
];

export const DEFAULT_FINISHES: FinishOption[] = [
  { id: 'ilhos-4', name: 'Ilhós nos 4 cantos', price: 10.00, type: 'fixed' },
  { id: 'ilhos-50cm', name: 'Ilhós a cada 50cm no perímetro', price: 15.00, type: 'fixed' },
  { id: 'refile', name: 'Refile reto preciso', price: 0.00, type: 'free' },
  { id: 'bastao-cordao', name: 'Bastão de madeira, ponteiras e cordão', price: 18.00, type: 'fixed' },
  { id: 'verniz-uv', name: 'Verniz UV Total / Laminação Brilho', price: 25.00, type: 'm2' },
  { id: 'laminacao-fosca', name: 'Laminação Fosca Soft Touch', price: 30.00, type: 'm2' },
  { id: 'fita-dupla-face', name: 'Fita Dupla Face 3M no verso', price: 12.00, type: 'fixed' },
];

export function useCalculatorItems() {
  const { items } = useCollection<any>('settings');
  const row = items.find(i => i.id === 'calculator');
  return {
    media: (Array.isArray(row?.media) ? row.media : DEFAULT_MEDIA) as MediaOption[],
    finishes: (Array.isArray(row?.finishes) ? row.finishes : DEFAULT_FINISHES) as FinishOption[],
    minTotal: Number(row?.minTotal) || 0, // valor mínimo do orçamento (0 = sem mínimo)
    customized: !!row,
  };
}
