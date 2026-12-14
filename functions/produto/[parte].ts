// Página de cada produto (para o Google): /produto/<nome>-<id>
import { runHandler } from '../_lib/shim';
import catalog from '../../api/catalog';

export const onRequest = (context: any) =>
  runHandler(catalog, context.request, context.env, { pagina: String(context.params?.parte || '') });
