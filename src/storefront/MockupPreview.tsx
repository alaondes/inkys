import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Lado, LADOS, TAMANHO, arteDeExemplo, desenharAlmofada, desenharAzulejo, desenharCamiseta, desenharCaneca,
  desenharEcobag, desenharMousepad, desenharQuadro,
} from '../admin/views/mockups/desenho';

type Modelo = 'caneca' | 'azulejo' | 'camiseta' | 'quadro' | 'almofada' | 'mousepad' | 'ecobag';

// Descobre o mockup pelo nome do produto; produtos sem mockup não mostram a prévia
function modeloDoProduto(nome: string): Modelo | null {
  const n = nome.toLowerCase();
  if (/caneca|x[íi]cara/.test(n)) return 'caneca';
  if (/azulejo/.test(n)) return 'azulejo';
  if (/camis/.test(n)) return 'camiseta';
  if (/quadro/.test(n)) return 'quadro';
  if (/almofada/.test(n)) return 'almofada';
  if (/mouse/.test(n)) return 'mousepad';
  if (/ecobag|sacola/.test(n)) return 'ecobag';
  return null;
}

function useImagem(url: string | null) {
  const [imagem, setImagem] = useState<{ url: string; img: HTMLImageElement } | null>(null);
  useEffect(() => {
    if (!url) return;
    const img = new window.Image();
    img.onload = () => setImagem({ url, img });
    img.src = url;
    return () => { img.onload = null; };
  }, [url]);
  return imagem && imagem.url === url ? imagem.img : null;
}

/** Mostra ao cliente como a arte pronta dele vai ficar no produto. Antes do envio, usa uma arte de exemplo. */
export function MockupPreview({ produto, arteUrl }: { produto: string; arteUrl: string | null }) {
  const telaRef = useRef<HTMLCanvasElement>(null);
  const [lado, setLado] = useState<Lado>('frente');
  const modelo = modeloDoProduto(produto);
  const temLados = modelo === 'caneca' || modelo === 'azulejo';

  const exemplo = useMemo(() => arteDeExemplo(), []);
  const enviada = useImagem(arteUrl);
  const arte = arteUrl ? enviada : exemplo;
  const urlFoto = modelo === 'caneca' ? '/mockups/caneca.webp' : modelo === 'azulejo' ? `/mockups/azulejo-${lado}.webp` : null;
  const foto = useImagem(urlFoto);

  useEffect(() => {
    const c = telaRef.current?.getContext('2d');
    if (!c || !arte || !modelo) return;
    const a = { tamanho: 100, vertical: 0 };
    if (modelo === 'caneca') { if (foto) desenharCaneca(c, foto, arte, a, lado, LADOS[lado].giro); }
    else if (modelo === 'azulejo') { if (foto) desenharAzulejo(c, foto, arte, a, lado); }
    else if (modelo === 'camiseta') desenharCamiseta(c, arte, a, '#ffffff');
    else if (modelo === 'quadro') desenharQuadro(c, arte, a, '#ffffff');
    else if (modelo === 'almofada') desenharAlmofada(c, arte, a);
    else if (modelo === 'mousepad') desenharMousepad(c, arte, a);
    else desenharEcobag(c, arte, a, '#ffffff');
  }, [arte, foto, lado, modelo]);

  if (!modelo) return null;

  return (
    <div className="rounded-2xl border border-gray-200 p-4 space-y-3">
      <p className="text-sm font-extrabold text-gray-900">Veja como vai ficar</p>
      {!arteUrl && <p className="text-xs text-gray-500">Envie a sua arte para ver ela no produto.</p>}
      <canvas ref={telaRef} width={TAMANHO} height={TAMANHO} className="w-full max-w-[420px] h-auto mx-auto block rounded-xl bg-gray-50" />
      {temLados && (
        <div className="flex gap-2 max-w-[420px] mx-auto">
          {(Object.keys(LADOS) as Lado[]).map(id => (
            <button key={id} type="button" onClick={() => setLado(id)} aria-pressed={lado === id}
              className={`flex-1 text-xs font-bold px-2 py-2.5 rounded-xl border-2 transition-all ${lado === id ? 'border-amber-400 bg-amber-50 text-gray-900' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}>
              {LADOS[id].nome}
            </button>
          ))}
        </div>
      )}
      <p className="text-[11px] text-gray-400 text-center">Imagem ilustrativa. As cores e o enquadramento podem variar um pouco na impressão.</p>
    </div>
  );
}
