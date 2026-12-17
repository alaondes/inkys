import { HelpTooltip } from './HelpTooltip';
import { termo } from '../helpCatalog';

/** Pontinho "?" ao lado de um termo técnico, com o significado em palavras simples. */
export function TermHelp({ nome, className }: { nome: string; className?: string }) {
  const t = termo(nome);
  if (!t.significado) return null;
  return <HelpTooltip title={t.termo} description={t.significado} example={t.exemplo} className={className} />;
}
