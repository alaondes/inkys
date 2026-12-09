import React, { useEffect, useRef, useState } from 'react';
import { Calculator, Plus, Trash2, ArrowUp, ArrowDown, ImagePlus, RotateCcw, Save, Image as ImageIcon } from 'lucide-react';
import toast from 'react-hot-toast';
import { doc, setDoc } from '../../lib/db';
import { db } from '../../lib/banco';
import { confirmDialog } from '../../lib/confirmDialog';
import { logAudit } from '../utils/audit';
import { PageHeader, SectionCard, EmptyState } from '../components/ui';
import { inputCls, btnPrimary, btnGhost, Field } from '../components/Modal';
import { resizeImage } from './products/utils';
import { convertGoogleDriveUrl } from '../../lib/urlUtils';
import { DEFAULT_MEDIA, DEFAULT_FINISHES, MediaOption, FinishOption, useCalculatorItems } from '../components/calculatorData';

const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export function CalculatorItems() {
  const { media, finishes, customized } = useCalculatorItems();
  const [tab, setTab] = useState<'media' | 'finish'>('media');
  const [dm, setDm] = useState<MediaOption[]>([]);
  const [df, setDf] = useState<FinishOption[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const loaded = useRef(false);

  // Carrega do banco uma vez (e de novo depois de salvar); enquanto há alteração não salva, não sobrescreve o que a pessoa digitou.
  useEffect(() => {
    if (dirty) return;
    setDm(media.map(m => ({ ...m })));
    setDf(finishes.map(f => ({ ...f })));
    loaded.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(media), JSON.stringify(finishes)]);

  const upM = (i: number, patch: Partial<MediaOption>) => { setDm(l => l.map((m, k) => (k === i ? { ...m, ...patch } : m))); setDirty(true); };
  const upF = (i: number, patch: Partial<FinishOption>) => { setDf(l => l.map((m, k) => (k === i ? { ...m, ...patch } : m))); setDirty(true); };
  const move = <T,>(list: T[], i: number, d: number) => { const j = i + d; if (j < 0 || j >= list.length) return list; const c = [...list]; [c[i], c[j]] = [c[j], c[i]]; return c; };

  const pickPhoto = async (i: number, file?: File) => {
    if (!file) return;
    try { upM(i, { image: await resizeImage(file, 600, 600) }); }
    catch { toast.error('Não foi possível ler essa foto.'); }
  };

  const save = async () => {
    for (const m of dm) {
      if (!m.name.trim()) return toast.error('Todo material precisa de um nome.');
      if (!(Number(m.pricePerM2) >= 0)) return toast.error(`Preço inválido em "${m.name}".`);
    }
    for (const f of df) {
      if (!f.name.trim()) return toast.error('Todo acabamento precisa de um nome.');
    }
    setSaving(true);
    try {
      const cleanM = dm.map(m => ({ ...m, name: m.name.trim(), description: (m.description || '').trim(), category: (m.category || '').trim(), pricePerM2: Number(m.pricePerM2) || 0, image: convertGoogleDriveUrl(m.image || ''), unit: m.unit === 'unidade' ? 'unidade' : 'm2' }));
      const cleanF = df.map(f => ({ ...f, name: f.name.trim(), price: f.type === 'free' ? 0 : Number(f.price) || 0 }));
      await setDoc(doc(db, 'settings', 'calculator'), { media: cleanM, finishes: cleanF });
      logAudit('Editou itens da calculadora', `${cleanM.length} materiais, ${cleanF.length} acabamentos`);
      setDirty(false);
      toast.success('Itens da calculadora salvos!');
    } catch (e: any) {
      toast.error('Não foi possível salvar (só o administrador pode): ' + (e.message || 'erro'));
    } finally { setSaving(false); }
  };

  const restore = async () => {
    if (!(await confirmDialog('Voltar para os exemplos originais? Os itens que você editou aqui serão trocados (só vale depois de salvar).'))) return;
    setDm(DEFAULT_MEDIA.map(m => ({ ...m }))); setDf(DEFAULT_FINISHES.map(f => ({ ...f }))); setDirty(true);
  };

  const label = 'text-[11px] font-bold text-slate-500 uppercase tracking-wide';

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader icon={Calculator} title="Calcular Impressos" subtitle="Edite aqui os materiais, fotos, preços e acabamentos usados no botão Calcular Impressos."
        actions={<button className={btnGhost} onClick={restore}><RotateCcw size={16} /> Restaurar exemplos</button>} />

      {!customized && !dirty && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-sm text-amber-800">
          Você ainda está usando a lista de <b>exemplos</b> (lona, vinil, banner...). Troque pelos seus itens e clique em <b>Salvar</b>.
        </div>
      )}

      <div className="flex gap-2">
        {([['media', `Materiais (${dm.length})`], ['finish', `Acabamentos (${df.length})`]] as const).map(([k, t]) => (
          <button key={k} onClick={() => setTab(k)} className={`px-4 py-2 rounded-full text-sm font-bold border ${tab === k ? 'bg-[var(--color-primary)] text-white border-transparent' : 'bg-white text-slate-700 border-slate-200'}`}>{t}</button>
        ))}
      </div>

      {tab === 'media' && (
        <div className="space-y-3">
          {dm.length === 0 && <EmptyState icon={Calculator} title="Nenhum material" text="Adicione o primeiro material para usar na calculadora." />}
          {dm.map((m, i) => (
            <SectionCard key={m.id}>
              <div className="p-4 flex flex-col sm:flex-row gap-4">
                <div className="sm:w-40 shrink-0 space-y-2">
                  <div className="h-32 sm:h-28 rounded-2xl bg-slate-100 overflow-hidden flex items-center justify-center">
                    {m.image ? <img src={m.image} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" /> : <ImageIcon size={32} className="text-slate-300" />}
                  </div>
                  <label className="flex items-center justify-center gap-1.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 rounded-xl py-2 cursor-pointer">
                    <ImagePlus size={14} /> {m.image ? 'Trocar foto' : 'Enviar foto'}
                    <input type="file" accept="image/*" className="hidden" onChange={e => { pickPhoto(i, e.target.files?.[0]); e.target.value = ''; }} />
                  </label>
                  <input className={inputCls + ' !text-xs'} placeholder="ou cole o link da foto" value={m.image?.startsWith('data:') ? '' : m.image || ''} onChange={e => upM(i, { image: e.target.value })} />
                </div>
                <div className="flex-1 grid grid-cols-2 gap-3 content-start">
                  <div className="col-span-2"><p className={label}>Nome</p><input className={inputCls} value={m.name} onChange={e => upM(i, { name: e.target.value })} /></div>
                  <div className="col-span-2"><p className={label}>Descrição</p><textarea rows={2} className={inputCls} value={m.description} onChange={e => upM(i, { description: e.target.value })} /></div>
                  <div><p className={label}>Etiqueta na foto</p><input className={inputCls} placeholder="Ex.: caneca" value={m.category} onChange={e => upM(i, { category: e.target.value })} /></div>
                  <div><p className={label}>Cobrar</p>
                    <select className={inputCls} value={m.unit === 'unidade' ? 'unidade' : 'm2'} onChange={e => upM(i, { unit: e.target.value as any })}>
                      <option value="m2">Por m² (largura × altura)</option><option value="unidade">Por unidade (peça pronta)</option>
                    </select></div>
                  <div><p className={label}>{m.unit === 'unidade' ? 'Preço da unidade (R$)' : 'Preço por m² (R$)'}</p>
                    <input type="number" min={0} step="0.01" className={inputCls} value={m.pricePerM2 || ''} onChange={e => upM(i, { pricePerM2: e.target.value as any })} /></div>
                  <div className="flex items-end justify-end gap-1">
                    <button title="Salvar alterações" disabled={!dirty || saving} onClick={save} className={`flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-black transition-colors ${dirty ? 'bg-emerald-500 text-white hover:bg-emerald-600' : 'bg-slate-100 text-slate-400'}`}><Save size={16} /> Salvar</button>
                    <button title="Subir" className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200" onClick={() => { setDm(l => move(l, i, -1)); setDirty(true); }}><ArrowUp size={16} /></button>
                    <button title="Descer" className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200" onClick={() => { setDm(l => move(l, i, 1)); setDirty(true); }}><ArrowDown size={16} /></button>
                    <button title="Excluir" className="p-2.5 rounded-xl bg-red-50 text-red-600 hover:bg-red-100" onClick={async () => { if (await confirmDialog(`Excluir "${m.name || 'este material'}"?`)) { setDm(l => l.filter((_, k) => k !== i)); setDirty(true); } }}><Trash2 size={16} /></button>
                  </div>
                </div>
              </div>
            </SectionCard>
          ))}
          <button className={btnGhost + ' w-full justify-center'} onClick={() => { setDm(l => [...l, { id: uid('mat'), name: '', category: '', pricePerM2: 0, image: '', description: '', unit: 'm2' }]); setDirty(true); }}><Plus size={16} /> Adicionar material</button>
        </div>
      )}

      {tab === 'finish' && (
        <div className="space-y-3">
          {df.length === 0 && <EmptyState icon={Calculator} title="Nenhum acabamento" text="Acabamentos são opcionais: ilhós, laminação, embalagem de presente..." />}
          {df.map((f, i) => (
            <SectionCard key={f.id}>
              <div className="p-4 grid grid-cols-2 sm:grid-cols-[1fr_180px_130px_auto] gap-3 items-end">
                <div className="col-span-2 sm:col-span-1"><p className={label}>Nome</p><input className={inputCls} value={f.name} onChange={e => upF(i, { name: e.target.value })} /></div>
                <div><p className={label}>Cobrança</p>
                  <select className={inputCls} value={f.type} onChange={e => upF(i, { type: e.target.value as any })}>
                    <option value="fixed">Valor fixo</option><option value="m2">Por m²</option><option value="free">Grátis / incluso</option>
                  </select></div>
                <div><p className={label}>Preço (R$)</p>
                  <input type="number" min={0} step="0.01" disabled={f.type === 'free'} className={inputCls + ' disabled:opacity-40'} value={f.type === 'free' ? 0 : f.price || ''} onChange={e => upF(i, { price: e.target.value as any })} /></div>
                <div className="col-span-2 sm:col-span-1 flex justify-end gap-1">
                  <button title="Salvar alterações" disabled={!dirty || saving} onClick={save} className={`flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-black transition-colors ${dirty ? 'bg-emerald-500 text-white hover:bg-emerald-600' : 'bg-slate-100 text-slate-400'}`}><Save size={16} /> Salvar</button>
                    <button title="Subir" className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200" onClick={() => { setDf(l => move(l, i, -1)); setDirty(true); }}><ArrowUp size={16} /></button>
                  <button title="Descer" className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200" onClick={() => { setDf(l => move(l, i, 1)); setDirty(true); }}><ArrowDown size={16} /></button>
                  <button title="Excluir" className="p-2.5 rounded-xl bg-red-50 text-red-600 hover:bg-red-100" onClick={() => { setDf(l => l.filter((_, k) => k !== i)); setDirty(true); }}><Trash2 size={16} /></button>
                </div>
              </div>
            </SectionCard>
          ))}
          <button className={btnGhost + ' w-full justify-center'} onClick={() => { setDf(l => [...l, { id: uid('acab'), name: '', price: 0, type: 'fixed' }]); setDirty(true); }}><Plus size={16} /> Adicionar acabamento</button>
        </div>
      )}

      {/* Barra de salvar: acompanha a rolagem e fica acima do menu de baixo no celular */}
      <div className={`sticky bottom-24 lg:bottom-4 z-30 rounded-2xl p-3 flex items-center justify-between gap-3 shadow-lg border ${dirty ? 'bg-amber-50 border-amber-300' : 'bg-white border-slate-200'}`}>
        <span className={`text-sm font-semibold ${dirty ? 'text-amber-800' : 'text-slate-500'}`}>{dirty ? 'Alterações não salvas' : '✓ Tudo salvo'}</span>
        <button className={btnPrimary} disabled={!dirty || saving} onClick={save}><Save size={16} /> {saving ? 'Salvando...' : 'Salvar alterações'}</button>
      </div>
    </div>
  );
}
