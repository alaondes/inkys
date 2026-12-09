import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Download, DatabaseBackup, Loader2, CheckCircle2, AlertTriangle, UploadCloud } from 'lucide-react';
import { collection, getDocs, Timestamp, GeoPoint, DocumentReference } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useProducts } from '../../context/ProductContext';
import { syncProducts } from '../../lib/supabaseSync';

// Todas as coleções usadas pelo sistema. `pesada` = costuma ter muitos documentos (gasta mais leituras).
const COLECOES: { id: string; nome: string; pesada?: boolean }[] = [
  { id: 'products', nome: 'Produtos' },
  { id: 'orders', nome: 'Pedidos' },
  { id: 'order_tracking', nome: 'Rastreio de pedidos' },
  { id: 'customers', nome: 'Clientes' },
  { id: 'coupons', nome: 'Cupons' },
  { id: 'kits', nome: 'Kits' },
  { id: 'avulso_products', nome: 'Produtos avulsos' },
  { id: 'materials', nome: 'Materiais' },
  { id: 'suppliers', nome: 'Fornecedores' },
  { id: 'documents', nome: 'Documentos' },
  { id: 'feedbacks', nome: 'Avaliações' },
  { id: 'agenda_tasks', nome: 'Agenda' },
  { id: 'finance_pending', nome: 'Financeiro: pendências' },
  { id: 'fixed_costs', nome: 'Custos fixos' },
  { id: 'accounting_entries', nome: 'Contabilidade: lançamentos' },
  { id: 'accounting_chart_accounts', nome: 'Contabilidade: plano de contas' },
  { id: 'accounting_settings', nome: 'Contabilidade: configurações' },
  { id: 'accounting_invoices', nome: 'Contabilidade: notas' },
  { id: 'accounting_xml_vault', nome: 'Contabilidade: cofre de XML', pesada: true },
  { id: 'hr_employees', nome: 'RH: funcionários' },
  { id: 'hr_payrolls', nome: 'RH: folhas' },
  { id: 'hr_vacations', nome: 'RH: férias' },
  { id: 'admin_users', nome: 'Usuários do painel' },
  { id: 'config', nome: 'Configurações' },
  { id: 'settings', nome: 'Configurações (checkout)' },
  { id: 'counters', nome: 'Contadores' },
  { id: 'audit_logs', nome: 'Histórico de ações (auditoria)', pesada: true },
];

// Converte tipos especiais do Firestore em JSON que dá para importar em qualquer outro banco.
function paraJson(valor: any): any {
  if (valor === null || valor === undefined) return valor ?? null;
  if (valor instanceof Timestamp) return { __tipo: 'timestamp', iso: valor.toDate().toISOString() };
  if (valor instanceof GeoPoint) return { __tipo: 'geopoint', lat: valor.latitude, lng: valor.longitude };
  if (valor instanceof DocumentReference) return { __tipo: 'ref', caminho: valor.path };
  if (Array.isArray(valor)) return valor.map(paraJson);
  if (typeof valor === 'object') {
    if (typeof valor.toDate === 'function') return { __tipo: 'timestamp', iso: valor.toDate().toISOString() };
    if (typeof valor.toUint8Array === 'function') return { __tipo: 'bytes', base64: btoa(String.fromCharCode(...valor.toUint8Array())) };
    const saida: Record<string, any> = {};
    for (const k of Object.keys(valor)) saida[k] = paraJson(valor[k]);
    return saida;
  }
  return valor;
}

type Resultado = { id: string; nome: string; total: number; erro?: string };

export function EnviarCatalogo() {
  const { products } = useProducts();
  const [enviando, setEnviando] = useState(false);
  const enviar = async () => {
    if (enviando) return;
    if (!products.length) { toast.error('Nenhum produto carregado ainda.'); return; }
    setEnviando(true);
    const r = await syncProducts({ action: 'bulk', products });
    setEnviando(false);
    if (r.ok) toast.success(`Catálogo enviado ao Supabase: ${r.detalhe?.enviados ?? products.length} produtos.`);
    else toast.error(`Não foi possível enviar: ${r.detalhe || 'erro'}`);
  };
  return (
    <div className="space-y-3 max-w-xl pt-8 mt-8 border-t border-gray-100">
      <div>
        <h3 className="text-lg font-bold text-gray-900 uppercase tracking-wider mb-1 flex items-center gap-2">
          <UploadCloud size={20} /> Catálogo no Supabase
        </h3>
        <p className="text-gray-500 text-sm">
          A vitrine lê os produtos do Supabase. Cada edição de produto já é copiada para lá automaticamente.
          Use este botão para reenviar todos os produtos de uma vez, se algo parecer desatualizado.
        </p>
      </div>
      <button
        type="button"
        onClick={enviar}
        disabled={enviando}
        className="flex items-center justify-center gap-2 w-full sm:w-auto bg-white text-gray-900 border border-gray-300 px-5 py-3 rounded-lg font-bold text-sm uppercase tracking-wider hover:bg-gray-50 transition-all disabled:opacity-60"
      >
        {enviando ? <Loader2 size={18} className="animate-spin" /> : <UploadCloud size={18} />}
        {enviando ? 'Enviando…' : `Enviar catálogo (${products.length} produtos)`}
      </button>
    </div>
  );
}

export function BackupPanel() {
  const [incluirPesadas, setIncluirPesadas] = useState(false);
  const [rodando, setRodando] = useState(false);
  const [atual, setAtual] = useState('');
  const [resultados, setResultados] = useState<Resultado[]>([]);

  const baixar = async () => {
    if (rodando) return;
    setRodando(true);
    setResultados([]);
    const dados: Record<string, any[]> = {};
    const lista: Resultado[] = [];
    const alvo = COLECOES.filter(c => incluirPesadas || !c.pesada);

    for (const c of alvo) {
      setAtual(c.nome);
      try {
        const snap = await getDocs(collection(db, c.id));
        dados[c.id] = snap.docs.map(d => ({ __id: d.id, ...paraJson(d.data()) }));
        lista.push({ id: c.id, nome: c.nome, total: snap.size });
      } catch (e: any) {
        lista.push({ id: c.id, nome: c.nome, total: 0, erro: e?.code || e?.message || 'erro' });
        // Cota esgotada: não adianta insistir nas próximas coleções.
        if (e?.code === 'resource-exhausted') break;
      }
      setResultados([...lista]);
    }

    setAtual('');
    setRodando(false);

    const comErro = lista.filter(r => r.erro);
    const totalDocs = lista.reduce((s, r) => s + r.total, 0);
    if (Object.keys(dados).length === 0) {
      toast.error('Não foi possível ler os dados (provável limite diário do Firestore). Tente de novo mais tarde.');
      return;
    }

    const arquivo = {
      formato: 'inkys-backup-v1',
      geradoEm: new Date().toISOString(),
      incluiColecoesPesadas: incluirPesadas,
      colecoes: dados,
      erros: comErro.map(r => ({ colecao: r.id, erro: r.erro })),
    };
    const blob = new Blob([JSON.stringify(arquivo)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inkys-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);

    if (comErro.length) toast(`Backup baixado com ${comErro.length} coleção(ões) com erro. Veja a lista abaixo.`, { icon: '⚠️' });
    else toast.success(`Backup baixado: ${totalDocs} registros.`);
  };

  return (
    <div className="space-y-4 max-w-xl pt-8 mt-8 border-t border-gray-100">
      <div>
        <h3 className="text-lg font-bold text-gray-900 uppercase tracking-wider mb-1 flex items-center gap-2">
          <DatabaseBackup size={20} /> Backup dos dados
        </h3>
        <p className="text-gray-500 text-sm">
          Baixa uma cópia de todos os dados da loja (produtos, pedidos, clientes, caixa etc.) em um único arquivo.
          Serve de segurança e para levar os dados a outro banco no futuro. Não altera nada no sistema.
        </p>
      </div>

      <label className="flex items-start gap-2 text-sm text-gray-600 cursor-pointer">
        <input type="checkbox" checked={incluirPesadas} onChange={e => setIncluirPesadas(e.target.checked)} className="mt-1" disabled={rodando} />
        <span>
          Incluir itens pesados (histórico de ações e cofre de XML).
          <span className="block text-xs text-gray-400">Gasta mais leituras da cota diária do Firestore. Deixe desmarcado se o painel já está no limite.</span>
        </span>
      </label>

      <button
        type="button"
        onClick={baixar}
        disabled={rodando}
        className="flex items-center justify-center gap-2 w-full sm:w-auto bg-gray-900 text-white px-5 py-3 rounded-lg font-bold text-sm uppercase tracking-wider hover:brightness-110 transition-all disabled:opacity-60"
      >
        {rodando ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />}
        {rodando ? `Lendo: ${atual}…` : 'Baixar backup (JSON)'}
      </button>

      {resultados.length > 0 && (
        <ul className="text-xs text-gray-600 divide-y divide-gray-100 border border-gray-100 rounded-lg overflow-hidden">
          {resultados.map(r => (
            <li key={r.id} className="flex items-center justify-between px-3 py-2">
              <span className="flex items-center gap-2">
                {r.erro ? <AlertTriangle size={14} className="text-amber-500" /> : <CheckCircle2 size={14} className="text-green-600" />}
                {r.nome}
              </span>
              <span className={r.erro ? 'text-amber-600' : 'text-gray-400'}>{r.erro ? r.erro : `${r.total} registro(s)`}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
