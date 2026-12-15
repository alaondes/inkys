import React, { useEffect, useRef, useState } from 'react';
import { CalendarClock, Copy, Download, RefreshCw, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { useProducts } from '../../context/ProductContext';
import { formatPrice, Product } from '../../data/products';
import { smallImageUrl } from '../../lib/urlUtils';
import { desenharPost, ALTURA, LARGURA, Modelo } from './instagram/arte';
import { EscolherModelo } from './instagram/EscolherModelo';
import { useAgenda } from './instagram/agenda';
import { Conexao, ListaDePosts } from './instagram/Paineis';
import { AgendarVarios } from './instagram/Varios';
import { Calendario } from './instagram/Calendario';
import { Desempenho } from './instagram/Desempenho';
import { Datas } from './instagram/Datas';
import { Vendas } from './instagram/Vendas';
import { PostProprio } from './instagram/PostProprio';
import { Novidades } from './instagram/Novidades';
import { ComoUsar } from './instagram/ComoUsar';
import { carregarArte, fotosDo, slidesEmJpeg, storyEmJpeg } from './instagram/fotos';
import { foraDeEpoca, legendaDo, nomeDo, temaDo } from './instagram/legendas';

const rotulo = 'text-[10px] uppercase tracking-wider font-black text-slate-500';
const cartao = 'bg-white border border-slate-200/80 p-6 rounded-3xl shadow-2xs';

// sugestão: amanhã às 19h, no formato do campo de data e hora
function amanhaAsSete() {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const dois = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}T19:00`;
}

export function InstagramPosts() {
  const { products } = useProducts();
  const telaRef = useRef<HTMLCanvasElement>(null);
  const [busca, setBusca] = useState('');
  const [categoria, setCategoria] = useState('');
  const [produtoId, setProdutoId] = useState('');
  const [escolhidas, setEscolhidas] = useState<string[]>([]);
  const [legenda, setLegenda] = useState('');
  const [pronta, setPronta] = useState(false);
  const [quando, setQuando] = useState(amanhaAsSete);
  const [agendando, setAgendando] = useState(false);
  const agenda = useAgenda();
  const [variante, setVariante] = useState(0);
  const [modelo, setModelo] = useState<Modelo>('classico');
  const [inicioSugerido, setInicioSugerido] = useState('');
  const [formatoSugerido, setFormatoSugerido] = useState<{ formato: 'post' | 'carrossel' | 'story' } | undefined>();
  const [formato, setFormato] = useState<'post' | 'carrossel' | 'story'>('post');
  const [storyPrevia, setStoryPrevia] = useState('');
  const [slidesPrevia, setSlidesPrevia] = useState<string[]>([]);
  const [varios, setVarios] = useState(false);
  const [marcados, setMarcados] = useState<string[]>([]);

  const lista = (products || []).filter(p => !p.hidden && p.image);
  const categorias = [...new Set(lista.map(p => (p.category || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const filtrados = lista.filter(p => (!categoria || (p.category || '').trim() === categoria) && nomeDo(p).toLowerCase().includes(busca.trim().toLowerCase()));
  const produto = lista.find(p => String(p.id) === produtoId) || null;

  // o que já saiu (ou está para sair), pelo nome do produto
  const situacaoDo = (p: Product) => {
    const dele = agenda.posts.filter(x => x.produto === nomeDo(p).slice(0, 200));
    if (dele.some(x => x.status === 'agendado' || x.status === 'publicando')) return 'agendado';
    if (agenda.usados.includes(nomeDo(p).slice(0, 200))) return 'postado';
    // posts que saíram por fora do painel: o nome do produto aparece na legenda
    const nome = nomeDo(p).toLowerCase();
    return agenda.externos.some(x => x.legenda.toLowerCase().replace(/\s+/g, ' ').includes(nome)) ? 'postado' : '';
  };

  const escolher = (p: Product) => {
    const id = String(p.id);
    if (varios) {
      setMarcados(atual => atual.includes(id) ? atual.filter(x => x !== id) : [...atual, id]);
      return;
    }
    // começa numa frase diferente a cada post já feito, para não repetir
    const n = agenda.posts.length;
    setProdutoId(id);
    setFormato('post');
    setEscolhidas(fotosDo(p).slice(0, 1));
    setVariante(n);
    setLegenda(legendaDo(p, n, modelo));
  };

  const outraLegenda = () => {
    if (!produto) return;
    setVariante(variante + 1);
    setLegenda(legendaDo(produto, variante + 1, modelo));
  };

  const mudarModelo = (m: Modelo) => {
    setModelo(m);
    if (produto) setLegenda(legendaDo(produto, variante, m));
  };

  // 7 produtos que ainda não saíram, revezando os temas e sem datas fora de época
  const escolherSete = () => {
    const grupos = new Map<string | number, Product[]>();
    for (const p of lista) {
      if (situacaoDo(p) || foraDeEpoca(nomeDo(p))) continue;
      if (categoria && (p.category || '').trim() !== categoria) continue;
      const tema = temaDo(nomeDo(p));
      grupos.set(tema, [...(grupos.get(tema) || []), p]);
    }
    const filas = [...grupos.values()].sort((a, b) => b.length - a.length);
    const ids: string[] = [];
    const nomes = new Set<string>();
    while (ids.length < 7 && filas.some(f => f.length)) {
      for (const fila of filas) {
        const p = fila.shift();
        // dois produtos com o mesmo nome não entram na mesma semana
        if (!p || ids.length >= 7 || nomes.has(nomeDo(p))) continue;
        nomes.add(nomeDo(p));
        ids.push(String(p.id));
      }
    }
    return ids;
  };
  const sugerirSete = () => setMarcados(escolherSete());

  // um clique: 7 variados, começando no dia depois do último post agendado
  const proximaSemana = () => {
    const ultimo = Math.max(Date.now(), ...agenda.posts.filter(p => p.status === 'agendado').map(p => new Date(p.quando).getTime()));
    const d = new Date(ultimo + 24 * 60 * 60 * 1000);
    const dia = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    setVarios(true); setModelo('classico'); setMarcados(escolherSete()); setInicioSugerido(dia);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // post e story mostram uma caneca só (tocar troca a escolhida); no carrossel cada foto marcada vira um slide
  const MAX_SLIDES = 5;
  const marcar = (url: string) => setEscolhidas(atual => {
    if (formato !== 'carrossel') return [url];
    if (atual.includes(url)) return atual.length > 1 ? atual.filter(u => u !== url) : atual;
    return atual.length < MAX_SLIDES ? [...atual, url] : atual;
  });
  const mudarFormato = (v: typeof formato) => {
    setFormato(v);
    if (v !== 'carrossel') setEscolhidas(atual => atual.slice(0, 1));
  };

  const preco = produto ? formatPrice(produto.price) : '';

  useEffect(() => {
    setPronta(false);
    const c = telaRef.current?.getContext('2d');
    if (!c || !preco || escolhidas.length === 0) return;
    let cancelado = false;
    // a prévia mostra a capa: uma caneca só
    carregarArte(escolhidas.slice(0, 1))
      .then(([logo, ...fotos]) => {
        if (cancelado) return;
        desenharPost(c, logo, fotos, preco, modelo);
        setPronta(true);
      })
      .catch(() => { if (!cancelado) toast.error('Não consegui carregar uma das fotos. Marque outra.'); });
    return () => { cancelado = true; };
  }, [escolhidas, preco, varios, modelo]);

  // prévia do carrossel: todos os slides, na ordem em que vão sair
  useEffect(() => {
    setSlidesPrevia([]);
    if (formato !== 'carrossel' || !produto || escolhidas.length < 2) return;
    let cancelado = false;
    slidesEmJpeg(produto, modelo, escolhidas).then(l => { if (!cancelado) setSlidesPrevia(l); }).catch(() => {});
    return () => { cancelado = true; };
  }, [formato, produto, escolhidas, modelo]);

  // prévia do Story (formato vertical)
  useEffect(() => {
    setStoryPrevia('');
    if (formato !== 'story' || !produto || escolhidas.length === 0) return;
    let cancelado = false;
    storyEmJpeg(produto, modelo, escolhidas).then(img => { if (!cancelado) setStoryPrevia(img); }).catch(() => {});
    return () => { cancelado = true; };
  }, [formato, produto, escolhidas, modelo]);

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
      const story = formato === 'story';
      let extras: string[] | undefined;
      let imagem = story ? await storyEmJpeg(produto, modelo, escolhidas.slice(0, 1)) : tela.toDataURL('image/jpeg', 0.92);
      if (formato === 'carrossel') {
        if (escolhidas.length < 2) { toast.error('Marque pelo menos 2 fotos para o carrossel.'); setAgendando(false); return; }
        const slides = await slidesEmJpeg(produto, modelo, escolhidas);
        imagem = slides[0];
        extras = slides.slice(1);
      }
      await agenda.agendar({ extras, imagem, tipo: story ? 'story' : 'feed', legenda, quando: hora.toISOString(), produto: nomeDo(produto), preco: '', modelo });
      toast.success(formato === 'story' ? 'Story agendado!' : 'Post agendado!');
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

      <ComoUsar />

      <Conexao agenda={agenda} />

      {agenda.conta && (
        <button type="button" onClick={proximaSemana}
          className="w-full text-sm font-black text-white bg-blue-600 hover:bg-blue-700 px-5 py-4 rounded-3xl shadow-2xs">
          📆 Montar a próxima semana (7 posts variados)
        </button>
      )}

      <Novidades agenda={agenda} produtos={lista} jaPostado={p => !!situacaoDo(p)}
        montar={ids => {
          const ultimo = Math.max(Date.now(), ...agenda.posts.filter(x => x.status === 'agendado').map(x => new Date(x.quando).getTime()));
          const d = new Date(ultimo + 24 * 60 * 60 * 1000);
          setVarios(true); setModelo('novidade'); setMarcados(ids); setFormatoSugerido({ formato: 'carrossel' });
          setInicioSugerido(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }} />

      <PostProprio agenda={agenda} />

      <Datas agenda={agenda} produtos={lista} disponivel={(p, data, m) => !foraDeEpoca(nomeDo(p), data) && (m === 'natal' || m === 'oferta' || m === 'anonovo'
          // artes de Natal e de oferta são diferentes das normais: só fica de fora quem já tem post do mesmo modelo
          ? !agenda.posts.some(x => x.produto === nomeDo(p).slice(0, 200) && x.modelo === m && x.status !== 'erro')
          : !situacaoDo(p))}
        sugerir={(ids, m, inicio) => { setVarios(true); setModelo(m); setMarcados(ids); setInicioSugerido(inicio); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />

      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 items-start">
        <div className={`${cartao} space-y-3`}>
          <span className={rotulo}>1. Escolha o produto</span>
          {agenda.conta && (
            <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-2xl">
              {([[false, 'Um por vez'], [true, 'Vários de uma vez']] as const).map(([v, texto]) => (
                <button key={texto} type="button" onClick={() => setVarios(v)} aria-pressed={varios === v}
                  className={`text-xs font-black py-2 rounded-xl ${varios === v ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500'}`}>{texto}</button>
              ))}
            </div>
          )}
          {varios && (
            <button type="button" onClick={sugerirSete} className="w-full text-xs font-bold text-blue-700 underline">Sugerir 7 variados</button>
          )}
          <label className="flex items-center gap-2 border border-slate-200 rounded-2xl px-3 py-2.5">
            <Search size={16} className="text-slate-400" />
            <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Procurar produto" className="flex-1 min-w-0 text-sm outline-none bg-transparent" />
          </label>
          {categorias.length > 1 && (
            <select value={categoria} onChange={e => setCategoria(e.target.value)} aria-label="Categoria"
              className="w-full text-sm border border-slate-200 rounded-2xl px-3 py-2.5 outline-none focus:border-blue-500 bg-white">
              <option value="">Todas as categorias ({lista.length})</option>
              {categorias.map(c => <option key={c} value={c}>{c} ({lista.filter(p => (p.category || '').trim() === c).length})</option>)}
            </select>
          )}
          <div className="max-h-72 lg:max-h-[640px] overflow-y-auto space-y-1">
            {filtrados.map(p => {
              const ativo = varios ? marcados.includes(String(p.id)) : String(p.id) === produtoId;
              const situacao = situacaoDo(p);
              return (
              <button key={p.id} type="button" onClick={() => escolher(p)} aria-pressed={ativo}
                className={`w-full flex items-center gap-3 p-2 rounded-2xl border text-left transition-all ${ativo ? 'border-blue-600 bg-blue-50' : 'border-transparent hover:bg-slate-50'}`}>
                {varios && <input type="checkbox" checked={ativo} readOnly tabIndex={-1} className="pointer-events-none accent-blue-600" />}
                <img referrerPolicy="no-referrer" loading="lazy" src={smallImageUrl(p.image, 100)} alt="" className="w-11 h-11 rounded-xl object-cover bg-slate-100" />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold text-slate-800 truncate">{nomeDo(p)}</span>
                  <span className="block text-xs text-slate-500">{formatPrice(p.price)}</span>
                </span>
                {situacao && (
                  <span className={`shrink-0 text-[10px] font-black px-1.5 py-0.5 rounded-md ${situacao === 'agendado' ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'}`}>
                    {situacao === 'agendado' ? 'Agendado' : 'Já postado'}
                  </span>
                )}
              </button>
              );
            })}
            {filtrados.length === 0 && <p className="text-xs text-slate-500 p-2">Nenhum produto encontrado.</p>}
          </div>
        </div>

        {varios ? (
          <AgendarVarios agenda={agenda} modelo={modelo} mudarModelo={mudarModelo} inicioSugerido={inicioSugerido} formatoSugerido={formatoSugerido}
            escolhidos={marcados.map(id => lista.find(p => String(p.id) === id)).filter((p): p is Product => !!p)}
            tirar={id => setMarcados(atual => atual.filter(x => x !== id))} />
        ) : !produto ? (
          <div className={`${cartao} text-sm text-slate-500`}>Clique em um produto para ver a arte aqui.</div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
            <div className={`${cartao} space-y-4`}>
              <span className={rotulo}>2. Confira a arte</span>
              <EscolherModelo modelo={modelo} mudar={mudarModelo} />
              <canvas ref={telaRef} width={LARGURA} height={ALTURA} className={`w-full max-w-[420px] h-auto mx-auto rounded-2xl border border-slate-200 ${formato === 'story' ? 'hidden' : 'block'}`} />
              {formato === 'story' && (storyPrevia
                ? <img src={storyPrevia} alt="Prévia do Story" className="w-full max-w-[300px] h-auto mx-auto block rounded-2xl border border-slate-200" />
                : <p className="text-sm text-slate-500 text-center py-10">Montando o Story...</p>)}
              {formato === 'carrossel' && (
                <div className="space-y-1.5">
                  <span className="block text-xs text-slate-500">Prévia do carrossel (arraste para o lado)</span>
                  {escolhidas.length < 2 ? <p className="text-xs text-orange-700 font-bold">Marque pelo menos 2 fotos para ver o carrossel.</p>
                    : slidesPrevia.length === 0 ? <p className="text-xs text-slate-500">Montando a prévia...</p>
                    : (
                      <div className="flex gap-3 overflow-x-auto snap-x pb-2">
                        {slidesPrevia.map((img, i) => (
                          <figure key={i} className="shrink-0 snap-center w-48 space-y-1">
                            <img src={img} alt={`Slide ${i + 1}`} className="w-full h-auto rounded-xl border border-slate-200" />
                            <figcaption className="text-[11px] font-bold text-slate-500 text-center">{i === 0 ? '1 (capa)' : i + 1} de {slidesPrevia.length}</figcaption>
                          </figure>
                        ))}
                      </div>
                    )}
                </div>
              )}
              {agenda.conta && (
                <div className="space-y-1.5">
                  <span className="block text-xs text-slate-500">Formato ao agendar</span>
                  <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-2xl">
                    {([
                      ['post', 'Um post'],
                      ...(fotosDo(produto).length > 1 ? [['carrossel', formato === 'carrossel' ? `Carrossel (${escolhidas.length} fotos)` : 'Carrossel']] : []),
                      ['story', 'Story'],
                    ] as [typeof formato, string][]).map(([v, texto]) => (
                      <button key={v} type="button" onClick={() => mudarFormato(v)} aria-pressed={formato === v}
                        className={`flex-1 text-xs font-black py-2 px-2 rounded-xl ${formato === v ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500'}`}>{texto}</button>
                    ))}
                  </div>
                  {formato === 'carrossel' && <p className="text-xs text-slate-500">Toque nas fotos abaixo: cada foto marcada vira um slide do carrossel (até 5). O número é a ordem; a 1 é a capa.</p>}
                  {formato === 'story' && <p className="text-xs text-slate-500">O Story fica no ar por 24 horas e não tem legenda.</p>}
                </div>
              )}
              <p className="text-xs text-slate-500">{formato === 'carrossel' ? 'Marque 2 ou mais fotos. Toque de novo para tirar.' : 'Cada post mostra 1 caneca. Toque na foto que você quer usar.'}</p>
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
              <button type="button" onClick={outraLegenda} className="text-xs font-black text-blue-700 flex items-center gap-1.5">
                <RefreshCw size={14} /> Outra legenda
              </button>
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

      <Calendario agenda={agenda} />

      <ListaDePosts agenda={agenda} />

      <Desempenho agenda={agenda} />

      <Vendas agenda={agenda} />
    </div>
  );
}
