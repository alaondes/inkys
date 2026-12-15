// Frete dos Correios pelo CEP. Devolve null se o serviço não responder (quem chama usa a tabela fixa).
export type OpcaoFrete = { id: string; name: string; price: number; days: number };

export async function cotarFrete(cep: string, itens: { id: string; quantity: number }[]): Promise<OpcaoFrete[] | null> {
  try {
    const r = await fetch('/api/frete/cotar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cep: cep.replace(/\D/g, ''), itens: itens.map(i => ({ id: i.id, quantity: i.quantity })) }),
    });
    const j: any = await r.json().catch(() => null);
    return j?.ok && Array.isArray(j.opcoes) && j.opcoes.length ? j.opcoes : null;
  } catch {
    return null;
  }
}
