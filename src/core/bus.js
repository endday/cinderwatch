/**
 * Lightweight synchronous event bus decoupling gameplay, UI, and audio layers.
 */
export const BUS = (() => {
  const map = Object.create(null);
  return {
    on(evt, fn) {
      if (!map[evt]) map[evt] = [];
      map[evt].push(fn);
      return () => BUS.off(evt, fn);
    },
    off(evt, fn) {
      const a = map[evt];
      if (!a) return;
      const i = a.indexOf(fn);
      if (i >= 0) a.splice(i, 1);
    },
    emit(evt, payload) {
      const a = map[evt];
      if (!a || !a.length) return;
      const snapshot = a.slice();
      for (let i = 0; i < snapshot.length; i++) {
        snapshot[i](payload);
      }
    },
    clear(evt) {
      if (evt !== undefined) {
        delete map[evt];
      } else {
        for (const k of Object.keys(map)) delete map[k];
      }
    },
  };
})();
