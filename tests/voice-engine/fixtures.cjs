// Shared fixtures for the voice engine tests. Synthetic data only.
const R = require('../../web/engine/reducer.js');

const T0 = Date.UTC(2026, 11, 20, 15, 0, 0);

/** Card in one of the golf-phrases.json contexts. */
function contextCard(context, { holes = 9, now = T0 } = {}) {
  const pars = Object.fromEntries(Array.from({ length: holes }, (_, i) => [i + 1, 4]));
  const card = R.newCard({ owner: 'synthetic-A', roundId: 'R', holes, pars, cursor: 1 });
  if (context === 'advanced' || context === 'recent triple') {
    card.holeData[1].score = context === 'recent triple' ? 7 : 5;
    card.cursor = 2; card.lastAdvance = { from: 1, to: 2, at: now - 30000 };
  }
  if (context === 'fifth') {
    for (let h = 1; h <= 4; h++) card.holeData[h].score = 4;
    card.cursor = 5; card.lastAdvance = { from: 4, to: 5, at: now - 30000 };
  }
  return card;
}

/** The QA-003 fixture: 9 holes, par 4, cursor 5, holes 1-4 scored 4, no journal (no recent advance). */
function qa003Card() {
  const card = contextCard('playing');
  for (let h = 1; h <= 4; h++) card.holeData[h].score = 4;
  card.cursor = 5;
  return card;
}

module.exports = { T0, contextCard, qa003Card };

/** Cards for phrases-extra.json contexts. */
function extraCard(context) {
  if (context === 'qa003') return qa003Card();
  if (context === 'cursor5-empty') { const c = contextCard('playing'); c.cursor = 5; return c; }
  if (context === 'fresh') return contextCard('playing');
  return contextCard(context);
}
module.exports.extraCard = extraCard;
