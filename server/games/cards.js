'use strict';
// Bộ bài 52 lá. r: 3..15 (11=J,12=Q,13=K,14=A,15=2) — thứ tự kiểu Tiến lên.
// s: 0=♠ bích, 1=♣ chuồn, 2=♦ rô, 3=♥ cơ (bích nhỏ nhất, cơ lớn nhất).
const SUITS = ['s', 'c', 'd', 'h'];

function makeDeck() {
  const deck = [];
  for (let r = 3; r <= 15; r++) for (let s = 0; s < 4; s++) deck.push({ r, s });
  return deck;
}

function shuffle(arr, rnd = Math.random) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const cardId = (c) => `${c.r}${SUITS[c.s]}`;
function parseCard(id) {
  const m = /^(\d+)([scdh])$/.exec(id);
  if (!m) return null;
  const r = Number(m[1]);
  if (r < 3 || r > 15) return null;
  return { r, s: SUITS.indexOf(m[2]) };
}
const cardValue = (c) => c.r * 4 + c.s;
const sortCards = (cards) => cards.slice().sort((a, b) => cardValue(a) - cardValue(b));

module.exports = { makeDeck, shuffle, cardId, parseCard, cardValue, sortCards, SUITS };
