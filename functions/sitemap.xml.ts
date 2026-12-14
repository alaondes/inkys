// Mapa do site para o Google: /sitemap.xml
import { runHandler } from './_lib/shim';
import catalog from '../api/catalog';

export const onRequest = (context: any) => runHandler(catalog, context.request, context.env, { sitemap: '1' });
