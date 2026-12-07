import { Product } from '../../../data/products';
import type { AppSettings } from '../../../context/SettingsContext';
import type { PricingRulesConfig } from '../../../lib/pricingUtils';

export const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?q=80&w=2070&auto=format&fit=crop';

export const fallbackOnError = (e: React.SyntheticEvent<HTMLImageElement>) => {
  e.currentTarget.src = FALLBACK_IMAGE;
};

export const productThumb = (product: Product) =>
  product.image || (product.gallery && product.gallery[0]) || FALLBACK_IMAGE;

export const formatBRL = (value: number) => value.toFixed(2).replace('.', ',');

export const maskBRLCurrency = (val: string): string => {
  const digits = val.replace(/\D/g, '');
  if (!digits) return '';

  const cents = parseInt(digits, 10);
  if (isNaN(cents)) return '';

  const integerPart = Math.floor(cents / 100);
  const decimalPart = (cents % 100).toString().padStart(2, '0');

  const formattedInteger = new Intl.NumberFormat('pt-BR').format(integerPart);
  return `${formattedInteger},${decimalPart}`;
};

export const parseBRLCurrency = (val: string): number => {
  const digits = val.replace(/\D/g, '');
  if (!digits) return 0;
  return parseInt(digits, 10) / 100;
};

/** Shows a stored price as a masked BRL string ("" when empty/zero). */
export const maskedPrice = (value: number | undefined) =>
  value !== undefined && value > 0 ? maskBRLCurrency(Math.round(value * 100).toString()) : '';

/**
 * Resizes an image file in the browser (white background, WebP 0.7) so it stays
 * well under Firestore's 1 MB document limit.
 */
export const resizeImage = (file: File, maxWidth: number, maxHeight: number): Promise<string> => {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxWidth) {
            height *= maxWidth / width;
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width *= maxHeight / height;
            height = maxHeight;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
        }
        resolve(canvas.toDataURL('image/webp', 0.7));
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  });
};

/**
 * Suggested selling price from the store's pricing rules, using the product's
 * cost, packaging and desired profit (R$) — or the default profit % when none is set.
 */
export const computeRulesBasedPrice = (item: Partial<Product>, settings: AppSettings): number => {
  const rules: any = settings.pricingRules || {};

  // Effective fixed cost pct with safeguard:
  let effectiveFixedCostPct = 0;
  if (rules.estimatedMonthlyRevenue && rules.estimatedMonthlyRevenue > 100) {
    const rent = rules.rentCostMonthly || 0;
    const utilities = rules.utilitiesCostMonthly || 0;
    const salaries = rules.salariesCostMonthly || 0;
    const marketing = rules.marketingCostMonthly || 0;
    const software = rules.softwareAccountingCostMonthly || 0;
    const other = rules.otherFixedCostsMonthly || 0;
    const totalFixed = rent + utilities + salaries + marketing + software + other;
    effectiveFixedCostPct = Math.min(80, (totalFixed / rules.estimatedMonthlyRevenue) * 100);
  }

  const taxRatePct = rules.taxRatePct || 0;
  const gatewayFeePct = rules.gatewayFeePct || 0;
  const commissionPct = rules.commissionPct || 0;
  const defaultPackagingCost = rules.defaultPackagingCost !== undefined ? rules.defaultPackagingCost : 2.00;
  const defaultProfitPct = rules.desiredProfitPct !== undefined ? rules.desiredProfitPct : 20;

  const costPrice = Number(item.costPrice) || 0;
  const ownPackaging = item.packagingCost !== undefined ? Number(item.packagingCost) : defaultPackagingCost;
  const customPackaging = item.selectedPackagingId === 'none' ? 0 : (
    item.selectedPackagingId === 'default' || !item.selectedPackagingId
      ? ownPackaging
      : (settings.packagingModels || []).find((m: any) => m.id === item.selectedPackagingId)?.cost ?? ownPackaging
  );

  const profitVal = item.desiredProfit !== undefined ? Number(item.desiredProfit) : undefined;

  let newPrice = 0;
  if (profitVal !== undefined && profitVal > 0) {
    const sumPct = Math.min(99, Math.max(0, taxRatePct + gatewayFeePct + commissionPct + effectiveFixedCostPct));
    const divisor = Math.max(0.01, 1 - (sumPct / 100));
    newPrice = (costPrice + customPackaging + profitVal) / divisor;
  } else {
    const sumPct = Math.min(99, Math.max(0, taxRatePct + gatewayFeePct + commissionPct + effectiveFixedCostPct + defaultProfitPct));
    const divisor = Math.max(0.01, 1 - (sumPct / 100));
    newPrice = (costPrice + customPackaging) / divisor;
  }

  return Math.round(newPrice * 100) / 100;
};

/** Fixed-cost % shown in the product form panels (configured %, or calculated from monthly costs). */
export const getPanelFixedCostPct = (rules: PricingRulesConfig | undefined): number => {
  let fixedCostPct = rules?.fixedCostPct || 10;
  if (rules?.useCalculatedFixedCost) {
    const rent = rules.rentCostMonthly || 0;
    const util = rules.utilitiesCostMonthly || 0;
    const sal = rules.salariesCostMonthly || 0;
    const mkt = rules.marketingCostMonthly || 0;
    const soft = rules.softwareAccountingCostMonthly || 0;
    const other = rules.otherFixedCostsMonthly || 0;
    const totalFixed = rent + util + sal + mkt + soft + other;
    const rev = Math.max(100, rules.estimatedMonthlyRevenue || 1);
    fixedCostPct = Math.min(80, (totalFixed / rev) * 100);
  }
  return fixedCostPct;
};

/** Next SKU for a category: from its SKU pattern, otherwise continuing the highest existing number. */
export const generateNextSku = (categoryName: string, settings: AppSettings, products: Product[]): string => {
  if (!categoryName) return '';

  const pattern = settings.skuPatterns?.find(p => p.category === categoryName);
  if (pattern) {
    return `${pattern.prefix}${String(pattern.nextNumber).padStart(3, '0')}`;
  }

  // Se a categoria estiver vazia, busca o maior número em todos os produtos
  // para manter a sequência global, caso o usuário use um prefixo único
  const catProds = products.filter(p => p.category === categoryName && p.sku);
  const pool = catProds.length > 0 ? catProds : products.filter(p => p.sku);

  let prefix = '';
  let maxNumber = 0;

  if (pool.length > 0) {
    const newestProduct = [...pool].sort((a, b) => b.id.localeCompare(a.id))[0];
    const matchNewest = newestProduct.sku?.match(/^(.+?)(\d+)$/);
    if (matchNewest) {
      prefix = matchNewest[1];
    }
    for (const p of pool) {
      const match = p.sku?.match(/^(.+?)(\d+)$/);
      if (match) {
        const num = parseInt(match[2], 10);
        if (num > maxNumber) maxNumber = num;
      }
    }
  }

  if (!prefix) {
    prefix = categoryName.substring(0, 3).toUpperCase() + '-';
  }

  return `${prefix}${String(maxNumber + 1).padStart(3, '0')}`;
};

/** Parses a Firestore/API error message into a readable "Detalhes: ..." suffix. */
export const withErrorDetails = (base: string, err: any): string => {
  try {
    const parsed = JSON.parse(err.message);
    if (parsed && parsed.error) return `${base} Detalhes: ${parsed.error}`;
    return base;
  } catch {
    return err?.message ? `${base} Detalhes: ${err.message}` : base;
  }
};
