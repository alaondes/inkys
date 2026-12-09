import React, { useState, useEffect } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { onAuthStateChanged } from '../../lib/auth';
import { auth } from '../../lib/banco';
import { Login } from './Login';
import { supabase, chegouPorLinkDeSenha } from '../../lib/supabase';
import { onPasswordRecovery } from '../../lib/auth';

export function LoginRoute() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const navigate = useNavigate();
  const [definindoSenha, setDefinindoSenha] = useState(chegouPorLinkDeSenha);
  const [novaSenha, setNovaSenha] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => onPasswordRecovery(() => setDefinindoSenha(true)), []);

  const salvarSenha = async (e: React.FormEvent) => {
    e.preventDefault();
    if (novaSenha.length < 8) { setErro('A senha precisa ter pelo menos 8 caracteres.'); return; }
    setSalvando(true); setErro('');
    const { error } = await supabase.auth.updateUser({ password: novaSenha });
    setSalvando(false);
    if (error) { setErro('Não foi possível salvar: ' + error.message); return; }
    setDefinindoSenha(false);
    navigate('/admin');
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setIsAuthenticated(!!user);
    });
    return () => unsubscribe();
  }, []);

  if (isAuthenticated === null) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-[#1b5299] bg-gradient-to-b from-[#1c55a0] to-[#0f3a75] font-bold text-white/50">
        Carregando...
      </div>
    );
  }

  if (definindoSenha && isAuthenticated) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-slate-900 p-4 font-sans">
        <form onSubmit={salvarSenha} className="w-full max-w-sm bg-white rounded-3xl p-8 space-y-4 shadow-2xl">
          <h2 className="text-xl font-extrabold text-slate-900">Defina sua nova senha</h2>
          <p className="text-sm text-slate-500">Escolha uma senha com pelo menos 8 caracteres.</p>
          {erro && <div className="p-3 rounded-xl bg-red-50 text-red-600 text-xs font-semibold">{erro}</div>}
          <input type="password" autoFocus value={novaSenha} onChange={e => setNovaSenha(e.target.value)} placeholder="Nova senha" className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm" />
          <button disabled={salvando} className="w-full bg-slate-900 text-white rounded-xl py-3 font-bold text-sm disabled:opacity-60">{salvando ? 'Salvando…' : 'Salvar senha'}</button>
        </form>
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/admin" replace />;
  }

  return <Login onLogin={() => navigate('/admin')} />;
}
