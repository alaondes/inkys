import React, { useEffect, useState } from 'react';
import { addDoc, collection, onSnapshot, query, where } from 'firebase/firestore';
import { Lightbulb, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { auth, db } from '../../lib/firebase';
import { PageHeader, SectionCard, Pill } from '../components/ui';
import { inputCls, btnPrimary } from '../components/Modal';

export function Feedback() {
  const email = (auth.currentUser?.email || '').toLowerCase();
  const [items, setItems] = useState<any[]>([]);
  useEffect(() => {
    if (!email) return;
    return onSnapshot(query(collection(db, 'feedbacks'), where('authorEmail', '==', email)),
      s => setItems(s.docs.map(d => ({ id: d.id, ...d.data() }))),
      e => console.warn('feedbacks:', e.message));
  }, [email]);
  const mine = items.filter(f => f.authorEmail === email).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const [type, setType] = useState('Sugestão');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (text.trim().length < 5) return toast.error('Escreva um pouco mais para eu entender.');
    setBusy(true);
    try {
      await addDoc(collection(db, 'feedbacks'), { type, text: text.trim(), authorEmail: email, status: 'Enviada', createdAt: new Date().toISOString() });
      toast.success('Obrigado! Sua mensagem foi enviada.'); setText('');
    } catch (e: any) { toast.error('Erro ao enviar: ' + e.message); }
    setBusy(false);
  };

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader icon={Lightbulb} title="Sugestões e Feedback" subtitle="Conte o que podemos melhorar ou o que não está funcionando." />
      <SectionCard title="Nova mensagem">
        <div className="px-5 pb-5 space-y-3">
          <select className={inputCls} value={type} onChange={e => setType(e.target.value)}>{['Sugestão', 'Problema', 'Elogio'].map(t => <option key={t}>{t}</option>)}</select>
          <textarea className={inputCls} rows={4} placeholder="Escreva aqui..." value={text} onChange={e => setText(e.target.value)} />
          <button className={btnPrimary} disabled={busy} onClick={send}><Send size={16} /> Enviar</button>
        </div>
      </SectionCard>
      <SectionCard icon={Lightbulb} title="Minhas Sugestões">
        <div className="px-5 pb-5 space-y-2">
          {mine.length === 0 && <p className="text-sm text-slate-500">Você ainda não enviou nenhuma sugestão. Use o formulário acima!</p>}
          {mine.map(f => (
            <div key={f.id} className="border border-slate-200 rounded-2xl p-3"><div className="flex justify-between mb-1"><Pill tone="violet">{f.type}</Pill><span className="text-[11px] text-slate-400">{(f.createdAt || '').slice(0, 10).split('-').reverse().join('/')}</span></div><p className="text-sm text-slate-700">{f.text}</p></div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}
