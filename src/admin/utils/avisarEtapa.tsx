// Avisos ao cliente quando o pedido muda de etapa: mensagem pronta de WhatsApp e cobrança do restante.
import toast from 'react-hot-toast';
import { formatPrice } from '../../data/products';
import { auth } from '../../lib/banco';

/** Etapas em que vale avisar o cliente. */
export const ETAPAS_COM_AVISO = ['Em Produção', 'Acabamento', 'Pronto', 'Entregue'];

export const waNumber = (phone?: string) => {
  const d = String(phone || '').replace(/\D/g, '');
  return d ? (d.startsWith('55') || d.length > 11 ? d : '55' + d) : '';
};

const primeiroNome = (o: any) => String(o.customer || '').trim().split(/\s+/)[0] || '';
const ehRetirada = (o: any) => /retirada/i.test(String(o.shippingMode || o.shippingInfo?.mode || 'Retirada'));
export const entradaPaga = (o: any) => Number(o.entradaPaga?.valor) || 0;
export const faltaPagar = (o: any) => Math.max(0, Math.round(((Number(o.total) || 0) - entradaPaga(o)) * 100) / 100);

/** Texto pronto do WhatsApp para cada etapa. */
export function stageMessage(o: any, stage: string): string {
  const nome = primeiroNome(o);
  const oi = `Olá${nome ? ', ' + nome : ''}!`;
  const num = `#${String(o.id).slice(0, 12)}`;
  switch (stage) {
    case 'Em Produção':
      return `${oi} Seu pedido ${num} da Inkys já entrou em produção 🖨️. Avisamos assim que estiver pronto.`;
    case 'Acabamento':
      return `${oi} Seu pedido ${num} da Inkys está na fase de acabamento ✂️. Falta pouco!`;
    case 'Pronto': {
      const resto = o.status === 'Pendente' && entradaPaga(o) > 0 ? ` Falta o restante de ${formatPrice(faltaPagar(o))}.` : '';
      return `${oi} Seu pedido ${num} da Inkys está pronto 🎉 ${ehRetirada(o) ? 'Já pode retirar com a gente.' : 'Em breve enviaremos o código de rastreio.'}${resto}`;
    }
    case 'Entregue': {
      const cod = String(o.trackingCode || '').trim();
      return ehRetirada(o)
        ? `${oi} Seu pedido ${num} da Inkys foi entregue. Obrigado pela preferência! 💛`
        : `${oi} Seu pedido ${num} da Inkys foi enviado 📦${cod ? `\nCódigo de rastreio: ${cod}` : ''}\nObrigado pela preferência! 💛`;
    }
    default:
      return `${oi} Sobre o seu pedido ${num} da Inkys.`;
  }
}

export const linkWhatsEtapa = (o: any, stage: string) => `https://wa.me/${waNumber(o.phone)}?text=${encodeURIComponent(stageMessage(o, stage))}`;

/** Depois de mudar a etapa: aviso na tela com o botão que abre o WhatsApp com a mensagem pronta. */
export function toastEtapa(o: any, stage: string, titulo: string) {
  if (!ETAPAS_COM_AVISO.includes(stage) || !waNumber(o.phone)) { toast.success(titulo); return; }
  toast((t) => (
    <span className="text-sm flex items-center gap-2 flex-wrap">
      <span>{titulo}</span>
      <button
        type="button"
        onClick={() => { window.open(linkWhatsEtapa(o, stage), '_blank', 'noopener'); toast.dismiss(t.id); }}
        className="px-2 py-1 rounded-md bg-emerald-600 text-white text-xs font-bold"
      >
        Avisar no WhatsApp
      </button>
    </span>
  ), { duration: 9000, icon: '✅' });
}

/** Gera o PIX do que falta (depois da entrada) e abre o WhatsApp já com o código. Chamar direto de um clique. */
export async function cobrarRestante(o: any): Promise<void> {
  const aba = window.open('', '_blank'); // abre já, no clique, para o navegador não bloquear
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) throw new Error('Entre no painel de novo.');
    const r = await fetch('/api/orders/cobrar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ orderId: o.id, parte: 'restante' }),
    });
    const j: any = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j?.error || 'Não foi possível gerar o PIX do restante.');
    const nome = primeiroNome(o);
    const msg = `Olá${nome ? ', ' + nome : ''}! Seu pedido #${String(o.id).slice(0, 12)} da Inkys está pronto 🎉 Segue o restante: ${formatPrice(Number(j.valor) || 0)}.\n\n` +
      (j.invoiceUrl ? `Pague pelo link: ${j.invoiceUrl}\n\n` : '') +
      (j.pixCode ? `PIX copia e cola:\n${j.pixCode}\n\n` : '') +
      'Assim que o pagamento cair, avisamos você. Obrigado! 💛';
    const url = `https://wa.me/${waNumber(o.phone)}?text=${encodeURIComponent(msg)}`;
    if (aba) aba.location.href = url; else window.open(url, '_blank', 'noopener');
    toast.success('PIX do restante gerado.');
  } catch (e: any) {
    aba?.close();
    toast.error(e?.message || 'Não foi possível gerar o PIX do restante.');
  }
}

/** E-mail "pedido enviado" (com o código de rastreio) para o cliente. */
export async function emailEnviado(o: any): Promise<boolean> {
  try {
    if (!(o.email || o.shippingInfo?.email)) return false;
    const token = await auth.currentUser?.getIdToken();
    if (!token) return false;
    const r = await fetch('/api/email/status-update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ orderId: o.id, status: 'shipped', trackingCode: o.trackingCode || '' }),
    });
    const j: any = await r.json().catch(() => ({}));
    return r.ok && j?.success !== false;
  } catch { return false; }
}
