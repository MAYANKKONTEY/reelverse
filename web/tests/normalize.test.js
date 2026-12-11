import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanTitle, similarity, extractYear } from '../lib/normalize.js';

const cases = [
  ['Stranger Things', 'Stranger Things'],
  ['Watch Frieren: Beyond Journey’s End Episode 5 (Dub) - Watch on Crunchyroll', "Frieren: Beyond Journey's End"],
  ['Breaking Bad S2:E4 Down', 'Breaking Bad'],
  ['Prime Video: The Boys - Season 4', 'The Boys'],
  ['(3) Interstellar (2014) Official Trailer - YouTube', 'Interstellar'],
  ['Jujutsu Kaisen Season 2 Episode 12 English Sub', 'Jujutsu Kaisen'],
  ['Watch One Piece Episode 1100 English Sub online Free on SomeSite', 'One Piece'],
  ['Free Guy', 'Free Guy'],
  ['Oppenheimer | Netflix', 'Oppenheimer'],
];

for (const [raw, expected] of cases) {
  test(`cleanTitle: ${raw}`, () => assert.equal(cleanTitle(raw), expected));
}

test('similarity', () => {
  assert.equal(similarity('Attack on Titan', 'attack on titan!'), 1);
  assert.ok(similarity("Frieren: Beyond Journey's End", 'Frieren: Beyond Journey’s End') > 0.95);
  assert.ok(similarity('The Office', 'Office Space') < 0.8);
  assert.ok(similarity('Dune', 'Dune: Part Two') < 0.62);
});

test('extractYear', () => {
  assert.equal(extractYear('Interstellar (2014) Official Trailer'), 2014);
  assert.equal(extractYear('Up'), null);
});
