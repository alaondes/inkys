import React, { useEffect, useRef, useState } from 'react';
import { CalendarClock, Copy, Download, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { useProducts } from '../../context/ProductContext';
import { formatPrice, Product } from '../../data/products';
import { convertGoogleDriveUrl, smallImageUrl } from '../../lib/urlUtils';
import { desenharPost, ALTURA, LARGURA } from './instagram/arte';
import { useAgenda } from './instagram/agenda';
import { Conexao, ListaDePosts } from './instagram/Paineis';

const rotulo = 'text-[10px] uppercase tracking-wider font-black text-slate-500';
const cartao = 'bg-white border border-slate-200/80 p-6 rounded-3xl shadow-2xs';

const fotosDo = (p: Product) =>
  [...new Set([p.image, ...(p.gallery || [])].filter(Boolean).map(u => convertGoogleDriveUrl(u)))];
const nomeDo = (p: Product) => p.name.replace(/\s+/g, ' ').trim();

function legendaDo(p: Product) {
  const nome = nomeDo(p);
  const tipo = /caneca|x[íi]cara/i.test(nome) ? '#canecapersonalizada'
    : /azulejo/i.test(nome) ? '#azulejopersonalizado'
    : /camis/i.test(nome) ? '#camisetapersonalizada'
    : '#produtopersonalizado';
  return `Um presente para lembrar todos os dias 💙\n${nome} – ${formatPrice(p.price)}\n\n`
    + `🚚 Enviamos para todo o Brasil\n👉 Peça em www.inkys.com.br\n\n${tipo} #presentepersonalizado #presente #inkys`;
}

// sugestão: amanhã às 19h, no formato do campo de data e hora
function amanhaAsSete() {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const dois = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}T19:00`;
}

function carregarImagem(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new window.Image();
    // sem isto o navegador não deixa salvar a arte
    img.crossOrigin = 'anonymous';
    // o Google recusa parte das fotos quando recebe o endereço da página de origem
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(url));
    img.src = smallImageUrl(url, 1200);
  });
}

export function InstagramPosts() {
  const { products } = useProducts();
  const telaRef = useRef<HTMLCanvasElement>(null);
  const [busca, setBusca] = useState('');
  const [produtoId, setProdutoId] = useState('');
  const [escolhidas, setEscolhidas] = useState<string[]>([]);
  const [legenda, setLegenda] = useState('');
  const [pronta, setPronta] = useState(false);
  const [quando, setQuando] = useState(amanhaAsSete);
  const [agendando, setAgendando] = useState(false);
  const agenda = useAgenda();

  const lista = (products || []).filter(p => !p.hidden && p.image);
  const filtrados = lista.filter(p => nomeDo(p).toLowerCase().includes(busca.trim().toLowerCase()));
  const produto = lista.find(p => String(p.id) === produtoId) || null;

  const escolher = (p: Product) => {
    setProdutoId(String(p.id));
    setEscolhidas(fotosDo(p).slice(0, 3));
    setLegenda(legendaDo(p));
  };

  // A primeira foto marcada é a grande; no máximo 3 por arte
  const marcar = (url: string) => setEscolhidas(atual =>
    atual.includes(url) ? atual.filter(u => u !== url)
      : atual.length < 3 ? [...atual, url]
      : [...atual.slice(0, 2), url]);

  const preco = produto ? formatPrice(produto.price) : '';

  useEffect(() => {
    setPronta(false);
    const c = telaRef.current?.getContext('2d');
    if (!c || !preco || escolhidas.length === 0) return;
    let cancelado = false;
    Promise.all([carregarImagem('/logo-inkys.png'), ...escolhidas.map(carregarImagem)])
      .then(([logo, ...fotos]) => {
        if (cancelado) return;
        desenharPost(c, logo, fotos, preco);
        setPronta(true);
      })
      .catch(() => { if (!cancelado) toast.error('Não consegui carregar uma das fotos. Marque outra.'); });
    return () => { cancelado = true; };
  }, [escolhidas, preco]);

  const baixar = () => {
    telaRef.current?.toBlob(blob => {
      if (!blob || !produto) { toast.error('Não consegui gerar a imagem.'); return; }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `post-${nomeDo(produto).replace(/[\\/:*?"<>|]/g, '')}.jpg`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success('Arte salva na pasta Downloads.');
    }, 'image/jpeg', 0.95);
  };

  const agendar = async () => {
    const tela = telaRef.current;
    const hora = new Date(quando);
    if (!tela || !produto) return;
    if (!(hora.getTime() > Date.now())) { toast.error('Escolha um dia e hora no futuro.'); return; }
    setAgendando(true);
    try {
      await agenda.agendar({ imagem: tela.toDataURL('image/jpeg', 0.92), legenda, quando: hora.toISOString(), produto: nomeDo(produto) });
      toast.success('Post agendado!');
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setAgendando(false);
    }
  };

  const copiar = () => {
    navigator.clipboard.writeText(legenda)
      .then(() => toast.success('Legenda copiada.'))
      .catch(() => toast.error('Não consegui copiar. Selecione o texto e copie.'));
  };

  return (
    <div className="space-y-6 max-w-[1400px] mx-auto pb-12">
      <div className={cartao}>
        <h2 className="text-xl font-black text-slate-900 tracking-tight mb-1">Posts do Instagram</h2>
        <p className="text-slate-500 text-xs font-medium">Escolha um produto. A arte e a legenda ficam prontas para postar.</p>
      </div>

      <Conexao agenda={agenda} />

      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 items-start">
        <div className={`${cartao} space-y-3`}>
          <span className={rotulo}>1. Escolha o produto</span>
          <label className="flex items-center gap-2 border border-slate-200 rounded-2xl px-3 py-2.5">
            <Search size={16} className="text-slate-400" />
            <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Procurar produto" className="flex-1 min-w-0 text-sm outline-none bg-transparent" />
          </label>
          <div className="max-h-72 lg:max-h-[640px] overflow-y-auto space-y-1">
            {filtrados.map(p => (
              <button key={p.id} type="button" onClick={() => escolher(p)} aria-pressed={String(p.id) === produtoId}
                className={`w-full flex items-center gap-3 p-2 rounded-2xl border text-left transition-all ${String(p.id) === produtoId ? 'border-blue-600 bg-blue-50' : 'border-transparent hover:bg-slate-50'}`}>
                <img referrerPolicy="no-referrer" loading="lazy" src={smallImageUrl(p.image, 100)} alt="" className="w-11 h-11 rounded-xl object-cover bg-slate-100" />
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-slate-800 truncate">{nomeDo(p)}</span>
                  <span className="block text-xs text-slate-500">{formatPrice(p.price)}</span>
                </span>
              </button>
            ))}
            {filtrados.length === 0 && <p className="text-xs text-slate-500 p-2">Nenhum produto encontrado.</p>}
          </div>
        </div>

        {!produto ? (
          <div className={`${cartao} text-sm text-slate-500`}>Clique em um produto para ver a arte aqui.</div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
            <div className={`${cartao} space-y-4`}>
              <span className={rotulo}>2. Confira a arte</span>
              <canvas ref={telaRef} width={LARGURA} height={ALTURA} className="w-full max-w-[420px] h-auto mx-auto block rounded-2xl border border-slate-200" />
              <p className="text-xs text-slate-500">Toque numa foto para tirar ou colocar (até 3). A de número 1 é a grande.</p>
              <div className="flex flex-wrap gap-2">
                {fotosDo(produto).map(url => {
                  const ordem = escolhidas.indexOf(url) + 1;
                  return (
                    <button key={url} type="button" onClick={() => marcar(url)} aria-pressed={ordem > 0}
                      className={`relative rounded-xl border-2 overflow-hidden ${ordem ? 'border-blue-600' : 'border-slate-200'}`}>
                      <img referrerPolicy="no-referrer" src={smallImageUrl(url, 120)} alt="" className="w-14 h-14 object-cover" />
                      {ordem > 0 && <span className="absolute top-0 left-0 bg-blue-600 text-white text-[10px] font-black px-1.5 rounded-br-lg">{ordem}</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={`${cartao} space-y-4`}>
              <label className="block space-y-1.5">
                <span className={rotulo}>3. Legenda (pode mudar)</span>
                <textarea value={legenda} onChange={e => setLegenda(e.target.value)} rows={11} className="w-full text-sm border border-slate-200 rounded-2xl p-3 outline-none focus:border-blue-500" />
              </label>
              {agenda.conta && (
                <div className="space-y-2 border-b border-slate-100 pb-4">
                  <label className="block space-y-1.5">
                    <span className={rotulo}>4. Quando publicar</span>
                    <input type="datetime-local" value={quando} onChange={e => setQuando(e.target.value)} className="w-full text-sm border border-slate-200 rounded-2xl px-3 py-2.5 outline-none focus:border-blue-500" />
                  </label>
                  <button type="button" onClick={agendar} disabled={!pronta || agendando || !legenda.trim()} className="w-full text-sm font-black text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-3 rounded-2xl flex items-center justify-center gap-2">
                    <CalendarClock size={18} /> {agendando ? 'Agendando...' : 'Agendar'}
                  </button>
                </div>
              )}
              <button type="button" onClick={baixar} disabled={!pronta} className="w-full text-sm font-black text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-5 py-3 rounded-2xl flex items-center justify-center gap-2">
                <Download size={18} /> {pronta ? 'Baixar a arte' : 'Montando a arte...'}
              </button>
              <button type="button" onClick={copiar} className="w-full text-sm font-black text-slate-700 border border-slate-200 hover:bg-slate-50 px-5 py-3 rounded-2xl flex items-center justify-center gap-2">
                <Copy size={18} /> Copiar a legenda
              </button>
            </div>
          </div>
        )}
      </div>

      <ListaDePosts agenda={agenda} />
    </div>
  );
}
