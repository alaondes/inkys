import React, { useState } from 'react';
import { Lock, User, AlertTriangle, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { useSettings } from '../../context/SettingsContext';

interface LoginProps {
  onLogin: () => void;
}

export function Login({ onLogin }: LoginProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { settings } = useSettings();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      onLogin();
    } catch (err: any) {
      console.error(err);
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password') {
        setError('E-mail ou senha incorretos.');
      } else {
        setError('Ocorreu um erro ao fazer login. Certifique-se de que o provedor E-mail/Senha está ativo no Firebase.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-between p-4 sm:p-6 md:p-8 font-sans"
      style={{ background: `linear-gradient(180deg, ${settings?.headerColor || '#5b2a86'} 0%, #111827 100%)` }}
    >
      {/* Floating Header Actions */}
      <div className="w-full flex justify-between items-center max-w-7xl mx-auto">
        <Link 
          to="/"
          className="flex items-center gap-2 text-xs font-semibold bg-white/30 backdrop-blur-md px-4 py-2.5 rounded-xl transition-all border border-white/20 hover:bg-white/50 shadow-sm"
          style={{ color: settings?.headerTextColor || '#ffffff' }}
        >
          <ArrowLeft size={14} /> Voltar à loja
        </Link>
      </div>

      {/* Main Login Card */}
      <div className="w-full max-w-[430px] bg-white rounded-[32px] shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-300">
        {/* Header Section */}
        <div className="text-center pt-10 pb-8 px-6 sm:px-8 relative" style={{ backgroundColor: settings?.headerColor || '#5b2a86' }}>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight" style={{ color: settings?.headerTextColor || '#ffffff' }}>
            Painel {settings?.storeName || 'Inkys'}
          </h2>
          <p className="text-[11px] sm:text-xs mt-3 max-w-[320px] mx-auto leading-relaxed font-medium opacity-80" style={{ color: settings?.headerTextColor || '#ffffff' }}>
            Área do lojista: pedidos, produtos, clientes e financeiro da loja.
          </p>
          <div className="w-14 h-1 mx-auto mt-4 rounded-full shadow-xs opacity-60" style={{ backgroundColor: settings?.headerTextColor || '#ffffff' }} />
        </div>

        {/* Form Section */}
        <div className="p-6 sm:p-8 space-y-6">
          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-100 text-red-600 text-xs font-semibold text-center leading-relaxed">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Login Field */}
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase tracking-widest text-[#5c728e] font-extrabold ml-1">
                E-MAIL
              </label>
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 text-[#154687]" size={18} />
                <input
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-[#f0f4fa] border border-[#d1def0] rounded-xl py-3.5 pl-12 pr-4 text-gray-900 placeholder-[#7a95b8] focus:outline-none focus:border-[#2058a1] transition-all text-sm font-medium"
                  placeholder="seu@email.com"
                />
              </div>
            </div>

            {/* Password Field */}
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase tracking-widest text-[#5c728e] font-extrabold ml-1">
                SENHA
              </label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-[#154687]" size={18} />
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-[#f0f4fa] border border-[#d1def0] rounded-xl py-3.5 pl-12 pr-4 text-gray-900 placeholder-[#7a95b8] focus:outline-none focus:border-[#2058a1] transition-all text-sm font-medium"
                  placeholder="......."
                />
              </div>
            </div>

            {/* Access Button */}
            <button
              type="submit"
              disabled={loading}
              className={`w-full py-4 rounded-xl text-white font-bold uppercase tracking-widest text-xs transition-all shadow-md active:scale-[0.99] ${
                loading
                  ? 'bg-gray-400 cursor-not-allowed'
                  : 'hover:brightness-110 hover:shadow-lg'
              }`}
              style={loading ? undefined : { backgroundColor: settings?.headerColor || '#5b2a86', color: settings?.headerTextColor || '#ffffff' }}
            >
              {loading ? 'Autenticando...' : 'Acessar'}
            </button>
          </form>

          {/* Alert / Notice for initial setups */}
          <div className="bg-amber-50/60 border border-amber-100 p-3 rounded-xl flex items-start gap-2.5">
            <AlertTriangle className="text-amber-600 shrink-0 mt-0.5" size={16} />
            <p className="text-[10px] text-amber-800 leading-normal font-medium">
              Acesso só para a equipe da loja. Se não conseguir entrar, peça ao administrador para liberar o seu e-mail em Usuários.
            </p>
          </div>
        </div>
      </div>

      {/* Footer Section */}
      <footer className="w-full text-center py-4 text-white/50 space-y-1.5 text-[10px] sm:text-xs leading-relaxed max-w-2xl mx-auto font-medium">
        <p className="uppercase tracking-wider font-semibold text-white/70 text-[11px]">
          {settings?.storeName || 'Inkys'} • Canecas e presentes personalizados
        </p>
        <p className="opacity-70 text-[9px] sm:text-[10px]">
          © {new Date().getFullYear()} {settings?.storeName || 'Inkys'} • inkys.com.br
        </p>
      </footer>
    </div>
  );
}

