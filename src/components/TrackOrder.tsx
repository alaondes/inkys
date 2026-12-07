import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { Check, Package, Printer, Truck, Clock, XCircle, Home } from 'lucide-react';
import { db } from '../lib/firebase';

/** Página pública "Acompanhe seu pedido": só quem tem o link (código aleatório) consegue abrir. */
export function TrackOrder() {
  const { token } = useParams();
  const [data, setData] = useState<any>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'missing'>('loading');

  useEffect(() => {
    document.title = 'Acompanhe seu pedido | Inkys';
    let alive = true;
    (async () => {
      try {
        const snap = await getDoc(doc(db, 'order_tracking', String(token)));
        if (!alive) return;
        if (snap.exists()) { setData(snap.data()); setState('ok'); } else setState('missing');
      } catch {
        if (alive) setState('missing');
      }
    })();
    return () => { alive = false; };
  }, [token]);

  const status = data?.status as string;
  const stage = data?.stage as string;
  const cancelled = status === 'Cancelado';
  const paid = status === 'Pago' || status === 'Enviado';
  const shipped = status === 'Enviado' || stage === 'Entregue / Enviado';
  const inProduction = ['Na Impressora / Produção', 'Acabamento & Embalagem', 'Pronto p/ Retirada / Envio', 'Entregue / Enviado'].includes(stage);

  const steps = [
    { label: 'Pedido recebido', done: true, icon: Clock },
    { label: 'Pagamento confirmado', done: paid, icon: Check },
    { label: 'Em produção', done: paid && inProduction, icon: Printer },
    { label: 'Enviado / pronto para retirada', done: shipped || stage === 'Pronto p/ Retirada / Envio', icon: Truck },
  ];

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-10">
      <div className="max-w-md mx-auto space-y-5">
        <div className="text-center space-y-1">
          <Package className="mx-auto text-gray-400" size={32} />
          <h1 className="text-2xl font-extrabold text-gray-900">Acompanhe seu pedido</h1>
        </div>

        {state === 'loading' && <p className="text-center text-gray-500">Carregando...</p>}

        {state === 'missing' && (
          <div className="bg-white border border-gray-200 rounded-2xl p-6 text-center text-gray-600">
            Não encontramos este pedido. Confira o link que você recebeu.
          </div>
        )}

        {state === 'ok' && (
          <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-5">
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Pedido</span>
              <span className="font-bold text-gray-900">#{data.orderId}</span>
            </div>
            {data.firstName && (
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Cliente</span>
                <span className="font-bold text-gray-900">{data.firstName}</span>
              </div>
            )}

            {cancelled ? (
              <div className="flex items-center gap-2 bg-red-50 text-red-700 rounded-xl p-4 text-sm font-semibold">
                <XCircle size={18} /> Este pedido foi cancelado. Em caso de dúvida, fale com a loja.
              </div>
            ) : (
              <ol className="space-y-3">
                {steps.map(s => (
                  <li key={s.label} className={`flex items-center gap-3 ${s.done ? 'text-gray-900' : 'text-gray-400'}`}>
                    <span className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${s.done ? 'bg-emerald-100 text-emerald-600' : 'bg-gray-100'}`}>
                      <s.icon size={16} />
                    </span>
                    <span className="text-sm font-semibold">{s.label}</span>
                  </li>
                ))}
              </ol>
            )}

            {data.trackingCode && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
                <p className="text-xs uppercase font-bold text-emerald-700">Código de rastreio</p>
                <p className="font-mono font-bold text-emerald-900 text-lg select-all">{data.trackingCode}</p>
              </div>
            )}

            {Array.isArray(data.items) && data.items.length > 0 && (
              <div className="border-t border-gray-100 pt-4">
                <p className="text-xs uppercase font-bold text-gray-500 mb-2">Itens</p>
                <ul className="text-sm text-gray-700 space-y-1">
                  {data.items.map((i: any, idx: number) => <li key={idx}>{i.quantity}x {i.name}</li>)}
                </ul>
              </div>
            )}
          </div>
        )}

        <Link to="/" className="flex items-center justify-center gap-2 text-sm font-bold text-gray-600 hover:text-gray-900">
          <Home size={16} /> Voltar para a loja
        </Link>
      </div>
    </div>
  );
}
