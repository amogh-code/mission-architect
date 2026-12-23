// What really flew. Sources are listed on the Check page.
import { fromUTC, solve, tune, where } from './engine.js';
export const CASSINI = {
  times: ['1997-10-15T09:26:00', '1998-04-26T13:44:00', '1999-06-24T20:30:00', '1999-08-18T03:28:00', '2000-12-30T10:04:51', '2004-07-01T02:39:00'],
  burn: '1998-12-04T06:06:00', c3: 16.6, dsm: 0.45, soi: 0.626, days: 116,
  fly: [{ alt: 284, turn: 71.3, push: 7.0 }, { alt: 603, turn: 41.6, push: 6.7 }, { alt: 1175, turn: 19.7, push: 5.5 }, { alt: 9722965, turn: 12.2, push: 2.2 }],
};
export const OTHERS = [
  { name: 'Voyager 1', times: ['1977-09-05T12:56:01', '1979-03-05T12:04:47', '1980-11-12T23:45:28'], rj: 348861 },
  { name: 'Voyager 2', times: ['1977-08-20T14:29:00', '1979-07-09T22:28:53', '1981-08-26T03:23:50'], rj: 721547 },
  { name: 'Pioneer 11', times: ['1973-04-06T02:11:00', '1974-12-03T05:22:00', '1979-09-01T16:31:00'], rj: 113000 },
];
/** Cassini rebuilt from its dates alone: we give the engine no speeds, heights or angles. */
export function cassini() {
  const T = CASSINI.times.map(fromUTC), tb = fromUTC(CASSINI.burn), rough = solve('EVVEJS', T, {}, { fine: 3 });
  return tune(solve('EVVEJS', T, { 1: { t: tb, r: where(rough, tb)[0] } }), { free: T.map(() => false), goal: 'fuel', holdBurn: true, fine: 4, risk: 1 });
}
