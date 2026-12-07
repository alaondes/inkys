import type React from 'react';
import type { Product } from '../../../../data/products';

export type ProductFormData = Partial<Product>;

export interface ProductFormTabProps {
  formData: ProductFormData;
  setFormData: React.Dispatch<React.SetStateAction<ProductFormData>>;
}

export const inputClass = 'w-full bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none';
export const labelClass = 'text-[10px] uppercase font-bold text-gray-500';
