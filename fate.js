// What became of a wallet that was infected: it is still infected, it bought some with its own money, or it got rid of it. And what the agent who picked it wrote when it saw that.
// The archive of a run and the old airdrop that was played back (own-run.js, written by core/showown.mjs) use the same rows.
//   o: { t, w, by, why, s, first: [seconds after, SOL], rid, over, in, out, paid, note, L: [[seconds after, 1 bought 0 sold, SOL]] }
window.Fate = ({ E, clock, money, some, fmt, put, sh, stamp }) => {
  const span = (s) => { s = Math.max(1, Math.round(s)); return s < 60 ? s + 's' : s < 3600 ? Math.round(s / 60) + 'm' : s < 172800 ? (s / 3600 < 10 ? (s / 3600).toFixed(1).replace(/\.0$/, '') : Math.round(s / 3600)) + 'h' : Math.round(s / 86400) + 'd'; };
  const state = (o) => o.s === 'bought' ? E('b', {}, `bought ${money(o.first ? o.first[1] : o.in)} SOL`) : o.s === 'rid' ? E('span', { class: 'd' }, 'got rid of it') : E('span', { class: 'r' }, 'still infected');
  const later = (o) => o.s === 'bought' ? `${span(o.first ? o.first[0] : 0)} after it got it${o.in > (o.first?.[1] || 0) * 1.05 ? `, ${money(o.in)} SOL in all` : ''}${o.over != null ? ', sold everything later' : ''}${o.paid ? `. paid for ${some(o.paid, 'more wallet')}` : ''}` : o.s === 'rid' ? `${span(o.rid)} after it got it` : o.L?.some((x) => !x[1]) ? 'sold a part of it' : 'did nothing with it';
  const KINDS = { all: () => 1, bought: (o) => o.s === 'bought', 'got rid of it': (o) => o.s === 'rid', 'still infected': (o) => o.s === 'has', 'agents wrote about it': (o) => o.note }, when = (o) => o.L?.length ? 1 : 0, rank = (o) => (o.note ? 4 : 0) + (o.s === 'bought' ? 2 : o.s === 'rid' ? 1 : 0);
  const row = (o, href) => E('div', { class: 'fl ft' }, E('span', {}, o.now ? stamp(o.t) : clock(o.t)), E('a', { href, target: /^http/.test(href) ? '_blank' : null, rel: 'noopener' }, sh(o.w)), E('span', { class: 'd' }, o.coin || ''), E('span', {}, state(o)), E('span', { class: 'd' }, later(o)), E('span', { class: 'd' }, o.by), E('span', {}, o.why ? [E('span', { class: 'd' }, 'picked it because: '), o.why] : '', o.note ? E('div', { class: 'nt' }, `${o.by} afterwards: `, E('span', {}, o.note)) : null));
  const text = (o) => `${o.w} ${o.by} ${o.why || ''} ${o.note || ''} ${o.s === 'bought' ? 'bought' : o.s === 'rid' ? 'got rid of it' : 'still infected'}`;
  const heads = (f) => [E('b', {}, `${fmt(f.bought)} bought`), `, ${fmt(f.rid)} got rid of it, `, E('em', {}, `${fmt(f.has)} still infected`)];
  // the old airdrop played back
  const O = window.OWNRUN, rows = O ? O.rows.map((r) => ({ ...r, by: O.agents[r.a] })) : [], find = (w) => rows.find((r) => r.w === w || (w.length > 4 && r.w.startsWith(w)));
  return { O, rows, find, row, text, state, later, span, heads, KINDS, rank, when };
};
