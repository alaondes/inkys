import React, { useEffect, useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Arte, GIRO_TRIO, Lado, LADOS, TAMANHO, arteDeExemplo, desenharAlmofada, desenharAzulejo, desenharCamiseta,
  desenharCaneca, desenharEcobag, desenharMousepad, desenharQuadro, desenharTrio,
} from './mockups/desenho';

type Modelo = 'caneca' | 'trio' | 'camiseta' | 'quadro' | 'azulejo' | 'almofada' | 'mousepad' | 'ecobag';
const MODELOS: Record<Modelo, string> = {
  caneca: 'Caneca', trio: '3 Canecas', camiseta: 'Camiseta', quadro: 'Quadro', azulejo: 'Azulejo',
  almofada: 'Almofada', mousepad: 'Mousepad', ecobag: 'Ecobag',
};
const COM_COR: Modelo[] = ['camiseta', 'quadro', 'ecobag'];
const COM_LADOS: Modelo[] = ['caneca', 'azulejo'];

const botao = (ativo: boolean) =>
  `flex-1 text-xs font-black px-3 py-2.5 rounded-2xl border transition-all ${ativo
    ? 'bg-blue-600 text-white border-blue-600'
    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`;
const rotulo = 'text-[10px] uppercase tracking-wider font-black text-slate-500';

export function Mockups() {
  const telaRef = useRef<HTMLCanvasElement>(null);
  const [fotoCaneca, setFotoCaneca] = useState<HTMLImageElement | null>(null);
  const [fotoTrio, setFotoTrio] = useState<HTMLImageElement | null>(null);
  const [giroTrio, setGiroTrio] = useState(GIRO_TRIO);
  const [fotosAzulejo, setFotosAzulejo] = useState<Partial<Record<Lado, HTMLImageElement>>>({});
  const [arte, setArte] = useState<Arte>(() => arteDeExemplo());
  const [nomeArte, setNomeArte] = useState('');
  const [modelo, setModelo] = useState<Modelo>('caneca');
  const [lado, setLado] = useState<Lado>('direita');
  const [giro, setGiro] = useState(LADOS.direita.giro);
  const [tamanho, setTamanho] = useState(100);
  const [vertical, setVertical] = useState(0);
  const [cor, setCor] = useState('#ffffff');

  useEffect(() => {
    const img = new Image();
    img.onload = () => setFotoCaneca(img);
    img.onerror = () => toast.error('Não consegui carregar a foto da caneca.');
    img.src = '/mockups/caneca.webp';

    const trio = new Image();
    trio.onload = () => setFotoTrio(trio);
    trio.onerror = () => toast.error('Não consegui carregar a foto das 3 canecas.');
    trio.src = '/mockups/trio-canecas.webp';

    (Object.keys(LADOS) as Lado[]).forEach(id => {
      const foto = new Image();
      foto.onload = () => setFotosAzulejo(atual => ({ ...atual, [id]: foto }));
      foto.onerror = () => toast.error('Não consegui carregar a foto do azulejo.');
      foto.src = `/mockups/azulejo-${id}.webp`;
    });
  }, []);

  useEffect(() => {
    const c = telaRef.current?.getContext('2d');
    if (!c) return;
    const ajustes = { tamanho, vertical };
    if (modelo === 'camiseta') desenharCamiseta(c, arte, ajustes, cor);
    else if (modelo === 'quadro') desenharQuadro(c, arte, ajustes, cor);
    else if (modelo === 'trio') {
      if (fotoTrio) desenharTrio(c, fotoTrio, arte, ajustes, giroTrio);
    }
    else if (modelo === 'azulejo') {
      const foto = fotosAzulejo[lado];
      if (foto) desenharAzulejo(c, foto, arte, ajustes, lado);
    }
    else if (modelo === 'almofada') desenharAlmofada(c, arte, ajustes);
    else if (modelo === 'mousepad') desenharMousepad(c, arte, ajustes);
    else if (modelo === 'ecobag') desenharEcobag(c, arte, ajustes, cor);
    else if (fotoCaneca) desenharCaneca(c, fotoCaneca, arte, ajustes, lado, giro);
  }, [arte, modelo, lado, giro, tamanho, vertical, cor, fotoCaneca, fotoTrio, giroTrio, fotosAzulejo]);

  const carregar = (arquivo?: File | null) => {
    if (!arquivo) return;
    if (!arquivo.type.startsWith('image/')) { toast.error('Escolha um arquivo de imagem.'); return; }
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); setArte(img); setNomeArte(arquivo.name); };
    img.onerror = () => { URL.revokeObjectURL(url); toast.error('Não consegui abrir essa imagem.'); };
    img.src = url;
  };

  // colar a imagem com Ctrl+V
  useEffect(() => {
    const colar = (e: ClipboardEvent) => {
      const imagem = Array.from(e.clipboardData?.files || []).find(f => f.type.startsWith('image/'));
      if (imagem) carregar(imagem);
    };
    document.addEventListener('paste', colar);
    return () => document.removeEventListener('paste', colar);
  }, []);

  const escolherLado = (novo: Lado) => { setLado(novo); setGiro(LADOS[novo].giro); };

  // Salva o mockup que está na tela como arquivo PNG no computador
  const salvar = () => {
    telaRef.current?.toBlob(blob => {
      if (!blob) { toast.error('Não consegui gerar a imagem.'); return; }
      const base = nomeArte.replace(/\.[^.]+$/, '') || 'mockup';
      const sufixo = COM_LADOS.includes(modelo) ? `${modelo}-${lado}` : modelo;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${base}-${sufixo}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(`Salvo na pasta Downloads: ${link.download}`);
    }, 'image/png');
  };

  const controle = (texto: string, valor: number, min: number, max: number, mudar: (v: number) => void) => (
    <label className="block space-y-1.5">
      <span className={rotulo}>{texto}</span>
      <input type="range" min={min} max={max} value={valor} onChange={e => mudar(Number(e.target.value))} className="w-full" />
    </label>
  );

  return (
    <div className="space-y-6 max-w-[1400px] mx-auto pb-12">
      <div className="bg-white border border-slate-200/80 p-6 rounded-3xl shadow-2xs">
        <h2 className="text-xl font-black text-slate-900 tracking-tight mb-1">Mockups</h2>
        <p className="text-slate-500 text-xs font-medium">Envie uma arte, veja no produto e salve a imagem no computador.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 items-start">
        <div className="bg-white border border-slate-200/80 p-6 rounded-3xl shadow-2xs space-y-5">
          <div className="space-y-1.5">
            <span className={rotulo}>1. Escolha o mockup</span>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(MODELOS) as Modelo[]).map(id => (
                <button key={id} type="button" onClick={() => setModelo(id)} className={botao(modelo === id)}>{MODELOS[id]}</button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className={rotulo}>2. Envie sua arte</span>
            <label
              onDragOver={e => e.preventDefault()}
              onDrop={e => { e.preventDefault(); carregar(e.dataTransfer.files[0]); }}
              className="flex flex-col items-center gap-2 border-2 border-dashed border-slate-300 rounded-2xl px-4 py-6 text-center cursor-pointer hover:border-blue-500 hover:bg-blue-50/50"
            >
              <Upload size={20} className="text-slate-400" />
              <span className="text-xs font-bold text-slate-600 break-all">{nomeArte || 'Clique, arraste ou cole (Ctrl+V)'}</span>
              <input type="file" accept="image/*" className="sr-only" onChange={e => { carregar(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
          </div>

          {controle('Tamanho da estampa', tamanho, 40, 130, setTamanho)}
          {controle('Posição vertical', vertical, -60, 60, setVertical)}
          {modelo === 'caneca' && controle('Girar a caneca', giro, -100, 100, setGiro)}
          {modelo === 'trio' && controle('Girar as canecas dos lados', giroTrio, 20, 80, setGiroTrio)}
          {COM_COR.includes(modelo) && (
            <label className="block space-y-1.5">
              <span className={rotulo}>Cor do produto</span>
              <input type="color" value={cor} onChange={e => setCor(e.target.value)} className="block h-9 w-16" />
            </label>
          )}
        </div>

        <div className="bg-white border border-slate-200/80 p-6 rounded-3xl shadow-2xs space-y-4 w-full max-w-[640px]">
          <canvas ref={telaRef} width={TAMANHO} height={TAMANHO} className="w-full h-auto rounded-2xl" />
          {COM_LADOS.includes(modelo) && (
            <div className="flex gap-2">
              {(Object.keys(LADOS) as Lado[]).map(id => (
                <button key={id} type="button" onClick={() => escolherLado(id)} className={botao(lado === id)}>{LADOS[id].nome}</button>
              ))}
            </div>
          )}
          <button type="button" onClick={salvar} className="w-full text-sm font-black text-white bg-emerald-600 hover:bg-emerald-700 px-5 py-3 rounded-2xl flex items-center justify-center gap-2">
            <Download size={18} /> Salvar no computador
          </button>
        </div>
      </div>
    </div>
  );
}
