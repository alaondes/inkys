import { useEffect, useState } from 'react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { Download, History, DatabaseBackup } from 'lucide-react';
import toast from 'react-hot-toast';
import { db } from '../../lib/firebase';
import { PageHeader } from '../components/ui';

const BACKUP_COLLECTIONS = [
  'orders', 'products', 'customers', 'coupons', 'materials', 'suppliers', 'kits',
  'finance_pending', 'fixed_costs', 'agenda_tasks', 'settings', 'config', 'avulso_products',
  'accounting_entries', 'order_tracking', 'audit_logs'
];

export function Audit() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const snap = await getDocs(query(collection(db, 'audit_logs'), orderBy('at', 'desc'), limit(300)));
        setLogs(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      } catch (e: any) {
        console.warn('audit_logs:', e?.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const backup = async () => {
    setBusy(true);
    const t = toast.loading('Gerando backup...');
    try {
      const out: Record<string, any> = { _geradoEm: new Date().toISOString() };
      const skipped: string[] = [];
      for (const name of BACKUP_COLLECTIONS) {
        try {
          const snap = await getDocs(collection(db, name));
          out[name] = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        } catch {
          skipped.push(name);
        }
      }
      if (skipped.length) out._naoIncluidas = skipped;
      const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `backup-inkys-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      toast.success(skipped.length ? `Backup gerado (sem acesso a: ${skipped.join(', ')}).` : 'Backup gerado!', { id: t });
    } catch (e: any) {
      toast.error('Erro ao gerar o backup: ' + (e?.message || ''), { id: t });
    } finally {
      setBusy(false);
    }
  };

  const shown = logs.filter(l => !filter || `${l.user} ${l.action} ${l.target} ${l.detail}`.toLowerCase().includes(filter.toLowerCase()));

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader
        icon={History}
        title="Histórico e Backup"
        subtitle="Veja quem mudou o quê no painel e baixe uma cópia dos seus dados."
        actions={
          <button onClick={backup} disabled={busy} className="w-full lg:w-auto justify-center bg-[var(--color-primary)] text-white px-4 py-3 lg:py-2 rounded-2xl lg:rounded-lg font-bold text-sm uppercase tracking-wider hover:brightness-110 flex items-center gap-2 disabled:opacity-60">
            <Download size={18} /> Baixar backup
          </button>
        }
      />

      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-sm text-amber-900 flex gap-3">
        <DatabaseBackup size={20} className="shrink-0 mt-0.5" />
        <p>O backup é um arquivo único (.json) com pedidos, produtos, clientes, materiais, cupons, financeiro e configurações. Guarde em lugar seguro: ele contém dados dos seus clientes.</p>
      </div>

      <input
        value={filter}
        onChange={e => setFilter(e.target.value)}
        placeholder="Filtrar por usuário, ação ou pedido..."
        className="w-full bg-white border border-slate-200 rounded-2xl px-4 py-3 text-sm outline-none focus:border-[var(--color-primary)]"
      />

      <div className="bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] divide-y divide-slate-100">
        {loading && <p className="p-6 text-center text-slate-400 text-sm">Carregando...</p>}
        {!loading && shown.length === 0 && <p className="p-6 text-center text-slate-400 text-sm">Nenhum registro ainda. As próximas alterações em pedidos, cupons e produtos aparecem aqui.</p>}
        {shown.map(l => (
          <div key={l.id} className="p-4 flex flex-col lg:flex-row lg:items-center gap-1 lg:gap-4">
            <span className="text-xs text-slate-400 lg:w-40 shrink-0">{new Date(l.at).toLocaleString('pt-BR')}</span>
            <span className="text-sm font-bold text-slate-800 lg:w-56 shrink-0 truncate">{l.user}</span>
            <span className="text-sm text-slate-600"><strong>{l.action}</strong> · {l.target}{l.detail ? ` — ${l.detail}` : ''}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
