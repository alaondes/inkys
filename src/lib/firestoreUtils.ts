import { supabase } from './supabase';

export const withTimeout = <T>(promise: Promise<T>, ms: number = 3000): Promise<T> => {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('A operação demorou muito. Verifique sua conexão ou a disponibilidade do banco de dados.'));
    }, ms);
    promise
      .then(value => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch(reason => {
        clearTimeout(timer);
        reject(reason);
      });
  });
};

// Número do pedido/orçamento gerado pelo banco (atômico: dois pedidos ao mesmo tempo nunca repetem o número).
// Só para a equipe logada (painel/PDV). A loja pública usa /api/store.
export const generateSequentialId = async (_db: any, status: string, storeName?: string): Promise<string> => {
  const { data, error } = await supabase.rpc('next_order_id_equipe', { p_status: status, p_store: storeName || 'Inkys' });
  if (error) throw new Error(error.message);
  return String(data);
};
