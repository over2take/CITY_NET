// Lines in the log only some may read (`dice_rolls.seen_by`): a player's own and the GM's, or ('') the GM's alone. The sockets, which
// know who is connected as whom, set how one is said (sockets/index.js); anything that has one to say calls this.

let sayer = null;
let saying = Promise.resolve();
/** How one is said: a function of { line, seenBy, account?, userName?, results?, total? }, done when what it gives back is. */
const setPrivateSayer = (fn) => { sayer = typeof fn === 'function' ? fn : null; };

/** Say them, in order, after any already being said. With nobody to say them to yet (a script, a test of the rule alone), nothing. */
const sayPrivately = (lines) => {
  for (const line of lines) saying = saying.then(() => sayer && sayer(line)).catch((e) => console.error('[private lines]', e.message));
  return saying;
};

module.exports = { setPrivateSayer, sayPrivately };
