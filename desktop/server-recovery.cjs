// Si el servidor local se cierra por su cuenta, se vuelve a levantar en el mismo puerto: la
// pantalla abierta sigue ahí y el autoguardado reintenta lo que tuviera pendiente. Tras varios
// fallos seguidos se deja de insistir y decide la persona.
const MAX_RESTARTS = 3;
const WINDOW_MS = 5 * 60_000;

function createRestartBudget(now = Date.now) {
  let attempts = [];
  return {
    /** Anota un intento; `false` si ya hubo demasiados seguidos. */
    take() {
      attempts = attempts.filter(time => now() - time < WINDOW_MS);
      if (attempts.length >= MAX_RESTARTS) return false;
      attempts.push(now());
      return true;
    },
    reset() { attempts = []; },
  };
}

module.exports = { createRestartBudget, MAX_RESTARTS, WINDOW_MS };
