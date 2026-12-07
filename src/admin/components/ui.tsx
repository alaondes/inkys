import React from 'react';
import type { LucideIcon } from 'lucide-react';

// Peças visuais compartilhadas do painel (mesmo visual em celular, tablet e computador).

export type Tone = 'slate' | 'blue' | 'green' | 'amber' | 'red' | 'violet' | 'pink';

const TONES: Record<Tone, { bubble: string; text: string; pill: string }> = {
  slate: { bubble: 'bg-slate-100 text-slate-600', text: 'text-slate-900', pill: 'bg-slate-100 text-slate-600' },
  blue: { bubble: 'bg-blue-50 text-blue-600', text: 'text-slate-900', pill: 'bg-blue-50 text-blue-600' },
  green: { bubble: 'bg-emerald-50 text-emerald-600', text: 'text-emerald-600', pill: 'bg-emerald-50 text-emerald-700' },
  amber: { bubble: 'bg-amber-50 text-amber-600', text: 'text-slate-900', pill: 'bg-amber-50 text-amber-700' },
  red: { bubble: 'bg-red-50 text-red-600', text: 'text-red-600', pill: 'bg-red-50 text-red-600' },
  violet: { bubble: 'bg-violet-50 text-violet-600', text: 'text-slate-900', pill: 'bg-violet-50 text-violet-600' },
  pink: { bubble: 'bg-pink-50 text-pink-600', text: 'text-slate-900', pill: 'bg-pink-50 text-pink-600' },
};

/** Título da tela: ícone + título + subtítulo, com ações (botões) à direita. */
export function PageHeader({
  icon: Icon,
  title,
  subtitle,
  actions,
}: {
  icon?: LucideIcon;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        {Icon && (
          <span className="hidden sm:flex w-11 h-11 rounded-2xl bg-amber-100 text-amber-700 items-center justify-center shrink-0">
            <Icon size={20} />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="hidden lg:block text-2xl font-black text-slate-900 tracking-tight">{title}</h2>
          {subtitle && <p className="text-sm text-slate-500 font-medium lg:mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 sm:justify-end [&>*]:flex-1 sm:[&>*]:flex-none">{actions}</div>}
    </div>
  );
}

/** Cartão de número: ícone em bolinha colorida + rótulo + valor. */
export function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  tone = 'slate',
}: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: Tone;
}) {
  const t = TONES[tone];
  return (
    <div className="bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] p-3.5 sm:p-4 flex items-center gap-3 min-w-0">
      <span className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0 ${t.bubble}`}>
        <Icon size={18} />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold text-slate-500 truncate">{label}</p>
        <p className={`text-base min-[400px]:text-lg sm:text-xl font-black leading-tight whitespace-nowrap ${t.text}`}>{value}</p>
        {hint && <p className="text-[11px] text-slate-400 font-medium truncate">{hint}</p>}
      </div>
    </div>
  );
}

/** Grade responsiva para os cartões de número (2 colunas no celular, 4 no computador). */
export function StatGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 lg:gap-3">{children}</div>;
}

/** Cartão branco padrão para agrupar conteúdo, com título (e ícone) opcional. */
export function SectionCard({
  icon: Icon,
  title,
  action,
  children,
  className = '',
}: {
  icon?: LucideIcon;
  title?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] overflow-hidden ${className}`}>
      {title && (
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
          <h3 className="flex items-center gap-2 text-base font-black text-slate-900">
            {Icon && <Icon size={18} className="text-amber-500" />}
            {title}
          </h3>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Tela vazia amigável: ícone, frase de orientação e botão de ação opcional. */
export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: LucideIcon;
  title: string;
  text?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-3xl border border-dashed border-amber-200 px-6 py-10 sm:py-14 text-center">
      <span className="mx-auto w-14 h-14 rounded-full bg-amber-50 text-amber-500 flex items-center justify-center">
        <Icon size={26} />
      </span>
      <p className="mt-4 text-base font-black text-slate-900">{title}</p>
      {text && <p className="mt-1 text-sm text-slate-500 max-w-sm mx-auto">{text}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

/** Etiqueta colorida de estado (Ativo, Pendente, etc.). */
export function Pill({ tone = 'slate', children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold ${TONES[tone].pill}`}>{children}</span>;
}
