import React, { useState } from 'react';
import { Building2, CreditCard, FileText, Share2, Link as LinkIcon, PlayCircle, Save, Palette, Monitor, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import { useSettings } from '../../context/SettingsContext';
import { inputCls, Field, btnPrimary } from './Modal';

const slugify = (v: string) => v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-');

/** Aba "Empresa & Orçamento": dados que saem nos orçamentos, PIX, redes sociais, link do catálogo. */
export function CompanyTab() {
  const { settings, updateSettings } = useSettings();
  const s: any = settings;
  const [f, setF] = useState({
    cnpj: s.cnpj || '', address: s.address || '', pixKey: s.pixKey || '',
    quoteDefaultMessage: s.quoteDefaultMessage || '', quoteShowPhotos: !!s.quoteShowPhotos,
    socialLinks: s.socialLinks || '', catalogSlug: s.catalogSlug || '', tutorialVideoUrl: s.tutorialVideoUrl || '',
    brandPrimaryColor: s.brandPrimaryColor || '#8B5CF6', brandSecondaryColor: s.brandSecondaryColor || '#6B7280', brandAccentColor: s.brandAccentColor || '#10B981',
    adminMenuColor: s.adminMenuColor || '', adminMenuTextColor: s.adminMenuTextColor || '', adminButtonColor: s.adminButtonColor || '',
  });
  const set = (k: string, v: any) => setF(p => ({ ...p, [k]: v }));
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({ ...f, catalogSlug: slugify(f.catalogSlug) } as any);
    toast.success('Configurações salvas!');
  };
  const Card = ({ icon: I, title, children }: any) => (
    <section className="border border-slate-200 rounded-3xl p-5 space-y-4"><h4 className="flex items-center gap-2 font-black text-slate-900"><I size={18} className="text-slate-500" />{title}</h4>{children}</section>
  );
  return (
    <form onSubmit={save} className="space-y-5 animate-in fade-in duration-500">
      <div><h3 className="text-lg font-bold text-gray-900 uppercase tracking-wider mb-1">Empresa & Orçamento</h3><p className="text-gray-500 text-sm">Dados que aparecem nos seus orçamentos e propostas.</p></div>
      <Card icon={Building2} title="Dados da Empresa">
        <Field label="CNPJ/CPF"><input className={inputCls} value={f.cnpj} onChange={e => set('cnpj', e.target.value)} /></Field>
        <Field label="Endereço"><input className={inputCls} placeholder="Endereço completo da empresa" value={f.address} onChange={e => set('address', e.target.value)} /></Field>
      </Card>
      <Card icon={CreditCard} title="Informações de Pagamento">
        <Field label="Chave PIX" hint="Chave PIX que será exibida nos orçamentos e propostas."><input className={inputCls} placeholder="Digite sua chave PIX (e-mail, telefone, CPF...)" value={f.pixKey} onChange={e => set('pixKey', e.target.value)} /></Field>
      </Card>
      <Card icon={FileText} title="Orçamento em PDF">
        <label className="flex gap-3 items-start text-sm"><input type="checkbox" className="mt-1" checked={f.quoteShowPhotos} onChange={e => set('quoteShowPhotos', e.target.checked)} /><span><b>Mostrar a foto dos produtos no orçamento</b><br /><span className="text-slate-500">Ajuda o cliente que ainda não conhece seus produtos. Deixe desligado para economizar tinta na impressão.</span></span></label>
        <Field label="Mensagem padrão do orçamento" hint="Esse texto já aparece preenchido no campo Observações de todo orçamento novo. Dá para ajustar em cada orçamento.">
          <textarea className={inputCls} rows={3} placeholder="Ex: Orçamento válido por 7 dias. Pedidos confirmados após 50% de sinal. Retirada na loja." value={f.quoteDefaultMessage} onChange={e => set('quoteDefaultMessage', e.target.value)} /></Field>
      </Card>
      <Card icon={Palette} title="Identidade Visual">
        <p className="text-sm text-slate-500">Escolha as 3 cores principais da sua empresa. Elas são aplicadas nos seus orçamentos e propostas.</p>
        {([['brandPrimaryColor', 'Cor Primária', 'Cor principal dos títulos e destaques'], ['brandSecondaryColor', 'Cor Secundária', 'Cor para textos e elementos secundários'], ['brandAccentColor', 'Cor de Destaque', 'Cor para botões e ações principais']] as const).map(([k, l, h]) => (
          <Field key={k} label={l} hint={h}><div className="flex items-center gap-3"><input type="color" className="w-12 h-12 rounded-lg border-0 p-0 cursor-pointer" value={(f as any)[k]} onChange={e => set(k, e.target.value)} /><input className={inputCls + ' font-mono'} value={(f as any)[k]} onChange={e => set(k, e.target.value)} /></div></Field>
        ))}
        <div className="rounded-2xl bg-slate-50 p-3"><p className="text-xs font-bold text-slate-600 mb-2">Preview das Cores</p><div className="flex gap-2">{['brandPrimaryColor', 'brandSecondaryColor', 'brandAccentColor'].map((k, i) => <span key={k} className="flex-1 rounded-2xl py-6 text-center text-white text-xs font-bold" style={{ backgroundColor: (f as any)[k] }}>{['Primária', 'Secundária', 'Destaque'][i]}</span>)}</div></div>
      </Card>
      <Card icon={Monitor} title="Aparência do Sistema">
        <p className="text-sm text-slate-500">Personalize as cores do painel. Elas são independentes da identidade visual da sua marca. Deixe vazio para usar a cor da loja.</p>
        {([['adminMenuColor', 'Cor do Menu / Barra superior', '#FACC15'], ['adminButtonColor', 'Cor dos Botões', '#2563EB'], ['adminMenuTextColor', 'Cor do Texto do Menu', '#111827']] as const).map(([k, l, d]) => (
          <Field key={k} label={l}><div className="flex items-center gap-3"><input type="color" className="w-12 h-12 rounded-lg border-0 p-0 cursor-pointer" value={(f as any)[k] || d} onChange={e => set(k, e.target.value)} /><input className={inputCls + ' font-mono'} placeholder={d} value={(f as any)[k]} onChange={e => set(k, e.target.value)} /></div></Field>
        ))}
        <div className="rounded-2xl bg-slate-50 p-3 flex items-center gap-3"><span className="rounded-xl px-4 py-3 text-xs font-bold" style={{ backgroundColor: f.adminMenuColor || '#FACC15', color: f.adminMenuTextColor || '#111827' }}>Dashboard</span><span className="rounded-xl px-4 py-2 text-xs font-bold text-white" style={{ backgroundColor: f.adminButtonColor || '#2563EB' }}>Salvar</span></div>
        <button type="button" className="flex items-center gap-2 text-sm font-bold border border-slate-200 rounded-xl px-4 py-2" onClick={() => setF(p => ({ ...p, adminMenuColor: '', adminMenuTextColor: '', adminButtonColor: '' }))}><RotateCcw size={16} /> Restaurar cores padrão</button>
      </Card>
      <Card icon={Share2} title="Redes Sociais">
        <Field label="Links das Redes Sociais" hint="Um por linha."><textarea className={inputCls} rows={3} placeholder={'Instagram: @suaempresa\nFacebook: facebook.com/suaempresa\nSite: www.suaempresa.com.br'} value={f.socialLinks} onChange={e => set('socialLinks', e.target.value)} /></Field>
      </Card>
      <Card icon={LinkIcon} title="Catálogo de Produtos">
        <Field label="Nome do Catálogo (URL)" hint="Use apenas letras, números e hífens."><div className="flex items-center gap-2 text-sm text-slate-500"><span className="shrink-0">{window.location.origin}/catalogo/</span><input className={inputCls} placeholder="minha-empresa" value={f.catalogSlug} onChange={e => set('catalogSlug', slugify(e.target.value))} /></div></Field>
      </Card>
      <Card icon={PlayCircle} title="Vídeo tutorial (tela Ajuda)">
        <Field label="Link do vídeo (YouTube)"><input className={inputCls} placeholder="https://www.youtube.com/watch?v=..." value={f.tutorialVideoUrl} onChange={e => set('tutorialVideoUrl', e.target.value)} /></Field>
      </Card>
      <button type="submit" className={btnPrimary}><Save size={18} /> Salvar Configurações</button>
    </form>
  );
}
