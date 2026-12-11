// Agenda uma arte que já está pronta no computador (feita fora do painel).
import React, { useRef, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import toast from 'react-hot-toast';
import type { useAgenda } from './agenda';

const MAX_FOTOS = 5;
const MAX_BYTES = 2_800_000;

type Foto = { nome: string; previa: string; img: HTMLImageElement };
type Formato = 'post' | 'story';

const doisDigitos = (n: number) => String(n).padStart(2, '0');
const amanha19 = () => {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}T19:00`;
};

function carregar(arquivo: File): Promise<HTMLImageElement> {
  return new Promise((ok, erro) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); erro(new Error(`Não consegui abrir "${arquivo.name}". Use JPG ou PNG.`)); };
    img.src = url;
  });
}

/** JPEG com a proporção que o Instagram aceita: sobra vira faixa branca, a arte não é cortada. */
function paraJpeg(img: HTMLImageElement, minimo: number, maximo: number, ladoMaior: number) {
  const r = img.naturalWidth / img.naturalHeight;
  const alvo = Math.min(maximo, Math.max(minimo, r));
  let w = img.naturalWidth, h = img.naturalHeight;
  if (r < alvo) w = Math.round(h * alvo); else if (r > alvo) h = Math.round(w / alvo);
  const escala = Math.min(1, ladoMaior / Math.max(w, h));
  const tela = document.createElement('canvas');
  tela.width = Math.round(w * escala);
  tela.height = Math.round(h * escala);
  const c = tela.getContext('2d')!;
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, tela.width, tela.height);
  const f = Math.min(tela.width / img.naturalWidth, tela.height / img.naturalHeight);
  const dw = img.naturalWidth * f, dh = img.naturalHeight * f;
  c.drawImage(img, (tela.width - dw) / 2, (tela.height - dh) / 2, dw, dh);
  for (let q = 0.92; q >= 0.5; q -= 0.1) {
    const jpeg = tela.toDataURL('image/jpeg', q);
    if (jpeg.length * 0.75 <= MAX_BYTES) return jpeg;
  }
  throw new Error('A imagem ficou grande demais. Tente uma menor.');
}

export function PostProprio({ agenda }: { agenda: ReturnType<typeof useAgenda> }) {
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [formato, setFormato] = useState<Formato>('post');
  const [legenda, setLegenda] = useState('');
  const [quando, setQuando] = useState(amanha19);
  const [salvando, setSalvando] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);

  if (!agenda.conta) return null;
  const story = formato === 'story';
  const carrossel = !story && fotos.length > 1;

  const adicionar = async (lista: FileList | null) => {
    if (!lista) return;
    const novos: Foto[] = [];
    try {
      for (const arquivo of Array.from(lista).slice(0, MAX_FOTOS - fotos.length)) {
        const img = await carregar(arquivo);
        // a prévia é só para olhar; o arquivo final é gerado ao agendar
        const previa = paraJpeg(img, 0.1, 10, 300);
        novos.push({ nome: arquivo.name, previa, img });
      }
    } catch (e: any) {
      toast.error(e.message);
    }
    setFotos(f => [...f, ...novos].slice(0, MAX_FOTOS));
    if (entrada.current) entrada.current.value = '';
  };

  const agendar = async () => {
    const hora = new Date(quando);
    if (fotos.length === 0) { toast.error('Escolha a imagem primeiro.'); return; }
    if (!story && !legenda.trim()) { toast.error('Escreva a legenda do post.'); return; }
    if (!(hora.getTime() > Date.now())) { toast.error('Escolha um dia e hora no futuro.'); return; }
    setSalvando(true);
    try {
      const imgs = fotos.map(f => f.img);
      const jpegs = story ? [paraJpeg(imgs[0], 0.5625, 0.5625, 1920)]
        : carrossel ? imgs.map(i => paraJpeg(i, 0.8, 0.8, 1350))
        : [paraJpeg(imgs[0], 0.8, 1.91, 1350)];
      await agenda.agendar({
        imagem: jpegs[0], extras: jpegs.length > 1 ? jpegs.slice(1) : undefined, tipo: story ? 'story' : 'feed',
        legenda: story ? 'Story' : legenda.trim(), quando: hora.toISOString(), produto: `Arte própria: ${fotos[0].nome}`.slice(0, 200), preco: '', modelo: 'classico',
      });
      toast.success(story ? 'Story agendado!' : 'Post agendado!');
      setFotos([]); setLegenda(''); setQuando(amanha19());
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSalvando(false);
    }
  };

  const campo = 'w-full text-sm border border-slate-200 rounded-2xl px-3 py-2.5 outline-none focus:border-blue-500';
  return (
    <details className="bg-white border border-slate-200/80 rounded-3xl shadow-2xs group">
      <summary className="flex items-center gap-2 cursor-pointer select-none p-5 text-sm font-black text-slate-700 list-none">
        <ImagePlus size={18} className="text-blue-600" /> Postar uma arte minha (do computador)
        <span className="ml-auto text-xs font-bold text-slate-400 group-open:hidden">abrir</span>
        <span className="ml-auto text-xs font-bold text-slate-400 hidden group-open:inline">fechar</span>
      </summary>
      <div className="px-6 pb-6 space-y-4">
        <p className="text-xs text-slate-500">Use quando a arte já está pronta fora do painel. Escolha até {MAX_FOTOS} imagens (JPG ou PNG). Com mais de uma, vira carrossel.</p>

        <div className="flex flex-wrap gap-2">
          {fotos.map((f, i) => (
            <div key={i} className="relative">
              <img src={f.previa} alt={f.nome} className="w-20 h-24 object-cover rounded-xl border border-slate-200 bg-slate-100" />
              <button type="button" aria-label="Tirar imagem" onClick={() => setFotos(fotos.filter((_, j) => j !== i))}
                className="absolute -top-2 -right-2 bg-white border border-slate-200 rounded-full p-1 text-slate-500 hover:text-red-600"><X size={12} /></button>
            </div>
          ))}
          {fotos.length < MAX_FOTOS && !(story && fotos.length >= 1) && (
            <button type="button" onClick={() => entrada.current?.click()}
              className="w-20 h-24 rounded-xl border-2 border-dashed border-slate-300 text-slate-400 hover:text-blue-600 hover:border-blue-400 flex flex-col items-center justify-center gap-1 text-[11px] font-bold">
              <ImagePlus size={20} /> Escolher
            </button>
          )}
          <input ref={entrada} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={e => adicionar(e.target.files)} />
        </div>

        <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-2xl">
          {([['post', carrossel ? `Carrossel (${fotos.length} fotos)` : 'Post'], ['story', 'Story']] as [Formato, string][]).map(([v, texto]) => (
            <button key={v} type="button" onClick={() => { setFormato(v); if (v === 'story') setFotos(f => f.slice(0, 1)); }} aria-pressed={formato === v}
              className={`text-xs font-black py-2 rounded-xl ${formato === v ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500'}`}>{texto}</button>
          ))}
        </div>
        <p className="text-xs text-slate-500">
          {story ? 'Story: a imagem vira tela cheia (9:16) e some em 24 horas. Não tem legenda.'
            : 'Se a imagem tiver uma proporção que o Instagram não aceita, entram faixas brancas; a arte não é cortada.'}
        </p>

        {!story && (
          <label className="block space-y-1">
            <span className="text-[10px] uppercase tracking-wider font-black text-slate-500">Legenda</span>
            <textarea value={legenda} onChange={e => setLegenda(e.target.value)} rows={6} placeholder="Escreva a legenda e as hashtags" className={campo} />
          </label>
        )}

        <label className="block space-y-1">
          <span className="text-[10px] uppercase tracking-wider font-black text-slate-500">Quando publicar</span>
          <input type="datetime-local" value={quando} onChange={e => setQuando(e.target.value)} className={campo} />
        </label>

        <button type="button" onClick={agendar} disabled={salvando || fotos.length === 0}
          className="w-full text-sm font-black text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-3 rounded-2xl">
          {salvando ? 'Agendando...' : story ? 'Agendar Story' : carrossel ? 'Agendar carrossel' : 'Agendar post'}
        </button>
      </div>
    </details>
  );
}
