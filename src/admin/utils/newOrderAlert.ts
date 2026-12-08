// Aviso de nova compra dentro do painel: som, vibração e número no ícone do app / título da aba.
// Só funciona com o painel aberto (o aviso com o app fechado depende do Telegram ou push).

let audioCtx: AudioContext | null = null;

/** Navegadores só liberam som depois de um toque do usuário; chame no primeiro toque/clique. */
export function unlockAlertSound() {
  try {
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  } catch { /* sem som */ }
}

export function playNewOrderSound() {
  try {
    unlockAlertSound();
    if (!audioCtx) return;
    const ctx = audioCtx;
    [[880, 0], [1175, 0.18], [1568, 0.36]].forEach(([freq, at]) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + at);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.2);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + at);
      o.stop(ctx.currentTime + at + 0.22);
    });
  } catch { /* sem som */ }
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* sem vibração */ }
}

const BASE_TITLE_KEY = '__inkysBaseTitle';

export function showUnseenBadge(count: number) {
  try {
    const w = window as any;
    if (!w[BASE_TITLE_KEY]) w[BASE_TITLE_KEY] = document.title.replace(/^\(\d+\)\s*/, '');
    document.title = count > 0 ? `(${count}) ${w[BASE_TITLE_KEY]}` : w[BASE_TITLE_KEY];
    const nav: any = navigator;
    if (count > 0) nav.setAppBadge?.(count)?.catch?.(() => {});
    else nav.clearAppBadge?.()?.catch?.(() => {});
  } catch { /* sem selo */ }
}
