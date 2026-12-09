// Camada de banco compatível com o Firestore, em cima do Supabase.
//
// As telas do sistema foram escritas com as funções do Firestore (collection, doc, getDocs, setDoc,
// onSnapshot…). Em vez de reescrever cada tela, esta camada oferece as MESMAS funções e guarda os dados
// no Supabase: cada coleção é uma tabela (id text, data jsonb). Para trocar uma tela, basta mudar a linha
// de importação de 'firebase/firestore' para este arquivo.
//
// Limites conhecidos (suficientes para o uso atual do sistema):
//  - filtros `==` e `in` rodam no banco; os demais (<, >, !=, array-contains…) rodam no navegador;
//  - orderBy/limit com filtro rodam no navegador (as coleções são pequenas);
//  - `merge` é raso (campos de primeiro nível); transações não são atômicas entre usuários.

import { supabase } from './supabase';

/* ───────────── Datas e marcadores ───────────── */

export class Timestamp {
  constructor(public seconds: number, public nanoseconds: number = 0) {}
  static fromMillis(ms: number) { return new Timestamp(Math.floor(ms / 1000), (ms % 1000) * 1e6); }
  static fromDate(d: Date) { return Timestamp.fromMillis(d.getTime()); }
  static now() { return Timestamp.fromMillis(Date.now()); }
  toMillis() { return this.seconds * 1000 + Math.floor(this.nanoseconds / 1e6); }
  toDate() { return new Date(this.toMillis()); }
  valueOf() { return String(this.toMillis()); }
  isEqual(o: Timestamp) { return !!o && o.toMillis() === this.toMillis(); }
  toJSON() { return { seconds: this.seconds, nanoseconds: this.nanoseconds }; }
}

export class GeoPoint { constructor(public latitude: number, public longitude: number) {} }

class FieldOp { constructor(public op: 'serverTimestamp' | 'increment' | 'delete', public n?: number) {} }
export const serverTimestamp = () => new FieldOp('serverTimestamp');
export const increment = (n: number) => new FieldOp('increment', n);
export const deleteField = () => new FieldOp('delete');

/** Converte o que a tela entrega (Timestamp, Date, marcadores) para JSON do banco. */
export function serialize(v: any): any {
  if (v === undefined) return undefined;
  if (v === null) return null;
  if (v instanceof FieldOp) {
    if (v.op === 'serverTimestamp') return { __tipo: 'timestamp', iso: new Date().toISOString() };
    if (v.op === 'increment') return { __op: 'increment', n: v.n };
    return { __op: 'delete' };
  }
  if (v instanceof Timestamp) return { __tipo: 'timestamp', iso: v.toDate().toISOString() };
  if (v instanceof Date) return { __tipo: 'timestamp', iso: v.toISOString() };
  if (Array.isArray(v)) return v.map(x => { const s = serialize(x); return s === undefined ? null : s; });
  if (typeof v === 'object') {
    const out: Record<string, any> = {};
    for (const k of Object.keys(v)) { const s = serialize(v[k]); if (s !== undefined) out[k] = s; }
    return out;
  }
  return v;
}

/** Converte o JSON do banco de volta para o que as telas esperam (datas viram Timestamp). */
export function revive(v: any): any {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(revive);
  if (v.__tipo === 'timestamp' && typeof v.iso === 'string') return Timestamp.fromDate(new Date(v.iso));
  const out: Record<string, any> = {};
  for (const k of Object.keys(v)) out[k] = revive(v[k]);
  return out;
}

/* ───────────── Referências ───────────── */

export const db = { __supabase: true } as const;

export class CollectionReference { constructor(public id: string) {} get path() { return this.id; } }
export class DocumentReference {
  constructor(public coll: string, public id: string) {}
  get path() { return `${this.coll}/${this.id}`; }
  get parent() { return new CollectionReference(this.coll); }
}
class Query { constructor(public coll: string, public constraints: Constraint[]) {} }
type Constraint =
  | { type: 'where'; field: string; op: string; value: any }
  | { type: 'orderBy'; field: string; dir: 'asc' | 'desc' }
  | { type: 'limit'; n: number };

export const collection = (_db: any, name: string) => new CollectionReference(name);

function autoId() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  const arr = new Uint8Array(20);
  (globalThis.crypto || ({} as any)).getRandomValues?.(arr);
  for (let i = 0; i < 20; i++) s += chars[(arr[i] || Math.floor(Math.random() * 256)) % chars.length];
  return s;
}

export function doc(a: any, b?: string, c?: string): DocumentReference {
  if (a instanceof CollectionReference) return new DocumentReference(a.id, b ?? autoId());
  return new DocumentReference(String(b), c ?? autoId()); // doc(db, 'colecao', 'id')
}

export const where = (field: string, op: string, value: any): Constraint => ({ type: 'where', field, op, value });
export const orderBy = (field: string, dir: 'asc' | 'desc' = 'asc'): Constraint => ({ type: 'orderBy', field, dir });
export const limit = (n: number): Constraint => ({ type: 'limit', n });
export function query(ref: CollectionReference | Query, ...constraints: Constraint[]) {
  const coll = ref instanceof Query ? ref.coll : ref.id;
  const prev = ref instanceof Query ? ref.constraints : [];
  return new Query(coll, [...prev, ...constraints]);
}

/* ───────────── Erros ───────────── */

export class DbError extends Error {
  constructor(message: string, public code: string) { super(message); this.name = 'FirebaseError'; }
}
function toError(e: any): Error {
  const msg = String(e?.message || e || 'erro');
  const status = e?.code || e?.status;
  if (msg.includes('NOT_FOUND')) return new DbError('Documento não encontrado', 'not-found');
  if (status === '42501' || status === 401 || status === 403 || /permission denied|row-level security|JWT/i.test(msg))
    return new DbError('Sem permissão: ' + msg, 'permission-denied');
  if (/Failed to fetch|NetworkError/i.test(msg)) return new DbError(msg, 'unavailable');
  return new DbError(msg, 'unknown');
}

/* ───────────── Snapshots ───────────── */

export class DocumentSnapshot {
  constructor(public ref: DocumentReference, private _d: any) {}
  get id() { return this.ref.id; }
  exists() { return this._d !== undefined; }
  data() { return this._d; }
  get(field: string) { return getPath(this._d, field); }
  get metadata() { return { fromCache: false, hasPendingWrites: false }; }
}
export type DocumentData = Record<string, any>;

export class QuerySnapshot<_T = DocumentData> {
  docs: DocumentSnapshot[];
  constructor(docs: DocumentSnapshot[], private _prev?: QuerySnapshot) { this.docs = docs; }
  get size() { return this.docs.length; }
  get empty() { return this.docs.length === 0; }
  forEach(cb: (d: DocumentSnapshot) => void) { this.docs.forEach(cb); }
  get metadata() { return { fromCache: false, hasPendingWrites: false }; }
  docChanges() {
    const prev = new Map((this._prev?.docs || []).map(d => [d.id, JSON.stringify(d.data())]));
    const now = new Map(this.docs.map(d => [d.id, d]));
    const out: { type: 'added' | 'modified' | 'removed'; doc: DocumentSnapshot }[] = [];
    for (const d of this.docs) {
      if (!prev.has(d.id)) out.push({ type: 'added', doc: d });
      else if (prev.get(d.id) !== JSON.stringify(d.data())) out.push({ type: 'modified', doc: d });
    }
    for (const d of this._prev?.docs || []) if (!now.has(d.id)) out.push({ type: 'removed', doc: d });
    return out;
  }
}

/* ───────────── Filtros e ordenação (também usados nos testes) ───────────── */

export function getPath(obj: any, path: string): any {
  if (path === '__name__') return undefined;
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}
const cmpVal = (v: any) => (v instanceof Timestamp ? v.toMillis() : v);

export function matches(row: { id: string; data: any }, c: { field: string; op: string; value: any }): boolean {
  const v = c.field === '__name__' ? row.id : cmpVal(getPath(row.data, c.field));
  const t = cmpVal(c.value);
  switch (c.op) {
    case '==': return v === t || (v != null && t != null && String(v) === String(t) && typeof v !== 'object');
    case '!=': return !(v === t);
    case '<': return v < t;
    case '<=': return v <= t;
    case '>': return v > t;
    case '>=': return v >= t;
    case 'in': return Array.isArray(t) && t.some((x: any) => cmpVal(x) === v);
    case 'not-in': return Array.isArray(t) && !t.some((x: any) => cmpVal(x) === v);
    case 'array-contains': return Array.isArray(v) && v.some(x => cmpVal(x) === t);
    case 'array-contains-any': return Array.isArray(v) && Array.isArray(t) && v.some(x => t.includes(cmpVal(x)));
    default: return true;
  }
}

export function sortRows<T extends { id: string; data: any }>(rows: T[], orders: { field: string; dir: 'asc' | 'desc' }[]): T[] {
  if (!orders.length) return rows;
  return [...rows].sort((a, b) => {
    for (const o of orders) {
      const x = o.field === '__name__' ? a.id : cmpVal(getPath(a.data, o.field));
      const y = o.field === '__name__' ? b.id : cmpVal(getPath(b.data, o.field));
      if (x === y) continue;
      if (x === undefined || x === null) return 1;
      if (y === undefined || y === null) return -1;
      const r = x < y ? -1 : 1;
      return o.dir === 'desc' ? -r : r;
    }
    return 0;
  });
}

/* ───────────── Leitura ───────────── */

type Row = { id: string; data: any };
const PAGE = 1000;

const jsonPath = (field: string) => {
  const parts = field.split('.');
  return 'data' + parts.slice(0, -1).map(p => `->${p}`).join('') + `->>${parts[parts.length - 1]}`;
};
const simple = (v: any) => ['string', 'number', 'boolean'].includes(typeof v);

async function fetchRows(coll: string, constraints: Constraint[]): Promise<Row[]> {
  const wheres = constraints.filter((c): c is Extract<Constraint, { type: 'where' }> => c.type === 'where');
  const orders = constraints.filter((c): c is Extract<Constraint, { type: 'orderBy' }> => c.type === 'orderBy');
  const lim = constraints.find((c): c is Extract<Constraint, { type: 'limit' }> => c.type === 'limit')?.n;

  const server: typeof wheres = [];
  const client: typeof wheres = [];
  for (const w of wheres) {
    if (w.field === '__name__' && w.op === '==') server.push(w);
    else if (w.op === '==' && simple(w.value)) server.push(w);
    else if (w.op === 'in' && Array.isArray(w.value) && w.value.length && w.value.every(simple)) server.push(w);
    else client.push(w);
  }
  const serverLimit = !orders.length && !client.length ? lim : undefined;

  const apply = (q: any) => {
    for (const w of server) {
      const col = w.field === '__name__' ? 'id' : jsonPath(w.field);
      q = w.op === '==' ? q.eq(col, w.value) : q.in(col, w.value);
    }
    return q;
  };

  let rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    let q: any = apply(supabase.from(coll).select('id,data'));
    q = serverLimit !== undefined ? q.limit(serverLimit) : q.range(from, from + PAGE - 1);
    const { data, error } = await q;
    if (error) throw toError(error);
    rows = rows.concat((data || []) as Row[]);
    if (serverLimit !== undefined || !data || data.length < PAGE) break;
  }
  for (const w of client) rows = rows.filter(r => matches(r, w));
  rows = sortRows(rows, orders);
  if (lim !== undefined && serverLimit === undefined) rows = rows.slice(0, lim);
  return rows;
}

const asDocSnap = (coll: string, r: Row) => new DocumentSnapshot(new DocumentReference(coll, r.id), revive(r.data));

export async function getDocs(ref: CollectionReference | Query): Promise<QuerySnapshot> {
  const coll = ref instanceof Query ? ref.coll : ref.id;
  const rows = await fetchRows(coll, ref instanceof Query ? ref.constraints : []);
  return new QuerySnapshot(rows.map(r => asDocSnap(coll, r)));
}

export async function getDoc(ref: DocumentReference): Promise<DocumentSnapshot> {
  const { data, error } = await supabase.from(ref.coll).select('id,data').eq('id', ref.id).maybeSingle();
  if (error) throw toError(error);
  return new DocumentSnapshot(ref, data ? revive(data.data) : undefined);
}

/* ───────────── Escrita (tudo passa por uma função do banco: db_apply) ───────────── */

type Op = { op: 'set' | 'update' | 'delete'; t: string; id: string; data?: any; merge?: boolean };

async function apply(ops: Op[]) {
  if (!ops.length) return;
  const CHUNK = 100;
  for (let i = 0; i < ops.length; i += CHUNK) {
    const { error } = await supabase.rpc('db_apply', { ops: ops.slice(i, i + CHUNK) });
    if (error) throw toError(error);
  }
}

export async function setDoc(ref: DocumentReference, data: any, opts?: { merge?: boolean }) {
  await apply([{ op: 'set', t: ref.coll, id: ref.id, data: serialize(data), merge: !!opts?.merge }]);
}
export async function updateDoc(ref: DocumentReference, data: any) {
  await apply([{ op: 'update', t: ref.coll, id: ref.id, data: serialize(data) }]);
}
export async function deleteDoc(ref: DocumentReference) {
  await apply([{ op: 'delete', t: ref.coll, id: ref.id }]);
}
export async function addDoc(ref: CollectionReference, data: any) {
  const d = new DocumentReference(ref.id, autoId());
  await setDoc(d, data);
  return d;
}

export function writeBatch(_db?: any) {
  const ops: Op[] = [];
  const api = {
    set(ref: DocumentReference, data: any, opts?: { merge?: boolean }) { ops.push({ op: 'set', t: ref.coll, id: ref.id, data: serialize(data), merge: !!opts?.merge }); return api; },
    update(ref: DocumentReference, data: any) { ops.push({ op: 'update', t: ref.coll, id: ref.id, data: serialize(data) }); return api; },
    delete(ref: DocumentReference) { ops.push({ op: 'delete', t: ref.coll, id: ref.id }); return api; },
    commit: () => apply(ops),
  };
  return api;
}

/** Transação simples: lê, executa e grava no fim. (Não é atômica entre usuários: para contadores, use RPC.) */
export async function runTransaction<T>(_db: any, fn: (tx: any) => Promise<T>): Promise<T> {
  const ops: Op[] = [];
  const tx = {
    get: (ref: DocumentReference) => getDoc(ref),
    set(ref: DocumentReference, data: any, opts?: { merge?: boolean }) { ops.push({ op: 'set', t: ref.coll, id: ref.id, data: serialize(data), merge: !!opts?.merge }); return tx; },
    update(ref: DocumentReference, data: any) { ops.push({ op: 'update', t: ref.coll, id: ref.id, data: serialize(data) }); return tx; },
    delete(ref: DocumentReference) { ops.push({ op: 'delete', t: ref.coll, id: ref.id }); return tx; },
  };
  const result = await fn(tx);
  await apply(ops);
  return result;
}

/* ───────────── Tempo real ───────────── */

type Next<T> = (s: T) => void;
type Err = (e: Error) => void;

function listen(coll: string, filter: string | undefined, load: () => Promise<void>): () => void {
  let stopped = false;
  let timer: any = null;
  const refresh = () => {
    if (stopped) return;
    clearTimeout(timer);
    timer = setTimeout(() => { if (!stopped) load(); }, 200);
  };
  const channel = supabase
    .channel(`db:${coll}:${autoId()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: coll, ...(filter ? { filter } : {}) }, refresh)
    .subscribe();
  // Reserva: se o tempo real falhar ou ficar indisponível, recarrega de vez em quando.
  const poll = setInterval(() => { if (!stopped && document.visibilityState !== 'hidden') load(); }, 60000);
  return () => { stopped = true; clearTimeout(timer); clearInterval(poll); supabase.removeChannel(channel); };
}

export function onSnapshot(ref: any, onNext: any, onError?: Err): () => void {
  const next: Next<any> = typeof onNext === 'function' ? onNext : onNext?.next;
  const error: Err | undefined = typeof onNext === 'function' ? onError : onNext?.error;

  if (ref instanceof DocumentReference) {
    const load = async () => { try { next(await getDoc(ref)); } catch (e) { error?.(toError(e)); } };
    load();
    return listen(ref.coll, `id=eq.${ref.id}`, load);
  }
  const coll = ref instanceof Query ? ref.coll : ref.id;
  let prev: QuerySnapshot | undefined;
  const load = async () => {
    try {
      const snap = new QuerySnapshot((await getDocs(ref)).docs, prev);
      prev = snap;
      next(snap);
    } catch (e) { error?.(toError(e)); }
  };
  load();
  return listen(coll, undefined, load);
}
