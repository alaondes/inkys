// Lista de produtos para o Google Merchant Center (Google Shopping): /google-feed.xml
import { runHandler } from './_lib/shim';
import catalog from '../api/catalog';

export const onRequest = (context: any) => runHandler(catalog, context.request, context.env, { feed: '1' });
