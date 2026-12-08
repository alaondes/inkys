import React, { useEffect, useState } from 'react';
import { BellRing, BellOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { auth } from '../../lib/firebase';

// Botão do topo: ativa (ou desativa) o aviso de nova compra neste aparelho, mesmo com o app fechado.
type State = 'checking' | 'unsupported' | 'disabled' | 'off' | 'on' | 'denied';

function urlBase64ToUint8Array(b64: string) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}

async function authHeaders() {
  const token = await auth.currentUser?.getIdToken();
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
}

async function getPublicKey(): Promise<string | null> {
  try {
    const j = await (await fetch('/api/push/subscribe', { cache: 'no-store' })).json();
    // Remove o nome da variável/aspas/espaços caso tenham sido colados junto com a chave.
    return j?.enabled ? String(j.publicKey || '').trim().replace(/^[A-Z_]+s*=s*/, '').replace(/^["']|["']$/g, '').trim() : null;
  } catch { return null; }
}

export function PushSetup() {
  const [state, setState] = useState<State>('checking');

  useEffect(() => {
    (async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return setState('unsupported');
      if (!(await getPublicKey())) return setState('disabled');
      if (Notification.permission === 'denied') return setState('denied');
      try {
        const reg = await navigator.serviceWorker.register('/sw.js');
        const sub = await reg.pushManager.getSubscription();
        if (sub && Notification.permission === 'granted') {
          // Reenvia ao servidor para manter a inscrição em dia (ignora falha silenciosamente).
          fetch('/api/push/subscribe', { method: 'POST', headers: await authHeaders(), body: JSON.stringify({ subscription: sub.toJSON() }) }).catch(() => {});
          return setState('on');
        }
        setState('off');
      } catch { setState('unsupported'); }
    })();
  }, []);

  const enable = async () => {
    try {
      const key = await getPublicKey();
      if (!key) return toast.error('Avisos ainda não estão configurados no servidor.');
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { setState(perm === 'denied' ? 'denied' : 'off'); return toast.error('Permissão negada. Libere as notificações nas configurações do navegador.'); }
      const reg = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) });
      const r = await fetch('/api/push/subscribe', { method: 'POST', headers: await authHeaders(), body: JSON.stringify({ subscription: sub.toJSON() }) });
      if (!r.ok) throw new Error(r.status === 401 ? 'Este e-mail não está autorizado a receber avisos.' : 'Servidor recusou a inscrição.');
      setState('on');
      toast.success('Avisos de nova compra ativados neste aparelho!');
    } catch (e: any) {
      toast.error(e?.message || 'Não foi possível ativar os avisos.');
    }
  };

  const disable = async () => {
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch('/api/push/subscribe', { method: 'DELETE', headers: await authHeaders(), body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
        await sub.unsubscribe();
      }
      setState('off');
      toast('Avisos desativados neste aparelho.');
    } catch { toast.error('Não foi possível desativar.'); }
  };

  if (state === 'checking' || state === 'unsupported' || state === 'disabled') return null;
  if (state === 'denied') {
    return <span title="Notificações bloqueadas no navegador" className="p-2 rounded-xl opacity-50"><BellOff size={20} /></span>;
  }
  if (state === 'on') {
    return (
      <button onClick={disable} className="p-2 rounded-xl hover:bg-black/10 text-emerald-900" title="Avisos de nova compra ativos neste aparelho (toque para desativar)" aria-label="Desativar avisos de nova compra">
        <BellRing size={20} />
      </button>
    );
  }
  return (
    <button onClick={enable} className="flex items-center gap-1.5 bg-black text-white text-xs font-bold px-3 py-2 rounded-xl hover:bg-black/85" title="Receber aviso quando entrar uma compra, mesmo com o app fechado">
      <BellRing size={15} /> <span className="hidden sm:inline">Ativar avisos</span>
    </button>
  );
}
