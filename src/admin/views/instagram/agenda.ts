// Conversa com /api/instagram: conta conectada e posts agendados.
import { useCallback, useEffect, useState } from 'react';
import { auth } from '../../../lib/banco';

export type PostAgendado = {
  id: string; produto: string; image_url: string; legenda: string; quando: string;
  status: 'agendado' | 'publicando' | 'publicado' | 'erro'; erro: string | null;
  preco?: string; modelo?: string; slides?: number; tipo?: 'feed' | 'story';
};

/** Post que já está no Instagram mas não saiu pelo painel. */
export type PostDeFora = { id: string; quando: string; image_url: string; legenda: string };

/** Post publicado no Instagram, com o desempenho. */
export type PostRecente = PostDeFora & { curtidas: number; comentarios: number; link: string };

async function chamar(corpo?: any) {
  const token = await auth.currentUser?.getIdToken();
  const r = await fetch('/api/instagram', {
    method: corpo ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j) throw new Error(j?.error || 'O servidor não respondeu. Tente de novo.');
  return j;
}

export function useAgenda() {
  const [conta, setConta] = useState<{ usuario: string } | null>(null);
  const [posts, setPosts] = useState<PostAgendado[]>([]);
  const [usados, setUsados] = useState<string[]>([]);
  const [externos, setExternos] = useState<PostDeFora[]>([]);
  const [recentes, setRecentes] = useState<PostRecente[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [falha, setFalha] = useState('');

  const recarregar = useCallback(async () => {
    try {
      const j = await chamar();
      setConta(j.conta);
      setPosts(j.posts);
      setUsados(j.usados || []);
      setExternos(j.externos || []);
      setRecentes(j.recentes || []);
      setFalha('');
    } catch (e: any) {
      setFalha(e.message);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => { recarregar(); }, [recarregar]);

  const fazer = async (corpo: any) => {
    await chamar(corpo);
    await recarregar();
  };

  return {
    conta, posts, usados, externos, recentes, carregando, falha,
    salvarChave: (chave: string) => fazer({ action: 'chave', chave }),
    agendar: (dados: { imagem: string; legenda: string; quando: string; produto: string; preco: string; modelo: string; extras?: string[]; tipo?: 'feed' | 'story' }) => fazer({ action: 'agendar', ...dados }),
    editar: (id: string, quando: string, legenda: string, arte?: { imagem: string; preco: string }) =>
      fazer({ action: 'editar', id, quando, legenda, ...arte }),
    apagar: (id: string) => fazer({ action: 'apagar', id }),
  };
}
