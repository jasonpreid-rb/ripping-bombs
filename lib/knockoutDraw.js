// lib/knockoutDraw.js
// Pure functions, no DB or React. Takes a player list, returns pools + knockout bracket.
//
// generateDraw(players, opts) ->
//   {
//     players:        [{ id, name, handle, group }],
//     groups:         [{ label, playerIds }],
//     poolMatches:    [{ key, stage:'pool', group, round, player_a, player_b }],
//     knockoutMatches:[{ key, stage:'knockout', round, slot, roundName,
//                        source_a, source_b, next_key, next_slot, status }],
//     meta:           { groups, advance, qualifiers, bracketSize, byes }
//   }
//
// source_a / source_b are one of:
//   { type:'group',  group:'A', pos:1 }   -> filled once pools finish (1 = group winner)
//   { type:'winner', key:'K-1-3' }        -> winner of an earlier knockout match
//   null                                  -> bye (the other side advances automatically)

function mulberry32(seed) {
  let a = seed | 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rand) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const groupLabel = (i) => String.fromCharCode(65 + i);

// Circle method. Returns an array of rounds, each an array of [idA, idB].
function roundRobin(ids) {
  const list = ids.slice();
  if (list.length % 2) list.push(null);
  const n = list.length;
  const rounds = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs = [];
    for (let i = 0; i < n / 2; i++) {
      const a = list[i];
      const b = list[n - 1 - i];
      if (a !== null && b !== null) pairs.push([a, b]);
    }
    rounds.push(pairs);
    list.splice(1, 0, list.pop());
  }
  return rounds;
}

// Standard bracket order: 8 -> [1,8,4,5,2,7,3,6]. Consecutive pairs meet in round 1.
function seedOrder(size) {
  let order = [1, 2];
  while (order.length < size) {
    const s = order.length * 2;
    order = order.flatMap((x) => [x, s + 1 - x]);
  }
  return order;
}

// Seed list: all group winners, then all runners-up, and so on.
function buildSeeds(labels, advance, reverseEven) {
  const seeds = [];
  for (let p = 1; p <= advance; p++) {
    const order = labels.slice();
    if (reverseEven && p % 2 === 0) order.reverse();
    order.forEach((g) => seeds.push({ group: g, pos: p }));
  }
  return seeds;
}

function countClashes(order, seeds, qualifiers) {
  let clashes = 0;
  for (let i = 0; i < order.length; i += 2) {
    const a = order[i];
    const b = order[i + 1];
    if (a <= qualifiers && b <= qualifiers && seeds[a - 1].group === seeds[b - 1].group) clashes++;
  }
  return clashes;
}

function roundName(playersLeft) {
  if (playersLeft === 2) return 'Final';
  if (playersLeft === 4) return 'Semi-finals';
  if (playersLeft === 8) return 'Quarter-finals';
  return `Round of ${playersLeft}`;
}

export function generateDraw(inputPlayers, opts = {}) {
  const { groupSize = 4, advance: advanceWanted = 2, shuffle: doShuffle = true, seed = Date.now() } = opts;

  if (!Array.isArray(inputPlayers) || inputPlayers.length < 3) {
    throw new Error('Need at least 3 players');
  }

  const rand = mulberry32(seed);
  const withIds = inputPlayers.map((p, i) => ({ ...p, id: p.id ?? `p${i + 1}` }));
  const ordered = doShuffle ? shuffle(withIds, rand) : withIds;

  // ---- Pools ----
  const n = ordered.length;
  const G = Math.max(1, Math.round(n / groupSize));
  const labels = Array.from({ length: G }, (_, i) => groupLabel(i));
  const buckets = labels.map(() => []);

  // Snake distribution so seeded input spreads evenly across groups
  ordered.forEach((p, i) => {
    const row = Math.floor(i / G);
    let col = i % G;
    if (row % 2 === 1) col = G - 1 - col;
    buckets[col].push(p);
  });

  const minGroup = Math.min(...buckets.map((b) => b.length));
  let advance = Math.min(advanceWanted, minGroup);
  if (G * advance < 2) advance = 2;

  const groups = labels.map((label, i) => ({ label, playerIds: buckets[i].map((p) => p.id) }));
  const playersOut = [];
  buckets.forEach((b, i) => b.forEach((p) => playersOut.push({ ...p, group: labels[i] })));

  const poolMatches = [];
  groups.forEach((g) => {
    roundRobin(g.playerIds).forEach((pairs, r) => {
      pairs.forEach(([a, b], m) => {
        poolMatches.push({
          key: `P-${g.label}-${r + 1}-${m + 1}`,
          stage: 'pool',
          group: g.label,
          round: r + 1,
          player_a: a,
          player_b: b,
        });
      });
    });
  });

  // ---- Knockout ----
  const qualifiers = G * advance;
  let bracketSize = 2;
  while (bracketSize < qualifiers) bracketSize *= 2;
  const byes = bracketSize - qualifiers;
  const order = seedOrder(bracketSize);

  // Try both runner-up orderings and keep whichever avoids rematches from the same group
  const seedsA = buildSeeds(labels, advance, false);
  const seedsB = buildSeeds(labels, advance, true);
  const seeds = countClashes(order, seedsB, qualifiers) < countClashes(order, seedsA, qualifiers) ? seedsB : seedsA;

  const totalRounds = Math.log2(bracketSize);
  const knockoutMatches = [];

  for (let r = 1; r <= totalRounds; r++) {
    const count = bracketSize / 2 ** r;
    for (let i = 1; i <= count; i++) {
      let source_a;
      let source_b;
      let status = 'pending';

      if (r === 1) {
        const sa = order[(i - 1) * 2];
        const sb = order[(i - 1) * 2 + 1];
        source_a = sa <= qualifiers ? { type: 'group', group: seeds[sa - 1].group, pos: seeds[sa - 1].pos } : null;
        source_b = sb <= qualifiers ? { type: 'group', group: seeds[sb - 1].group, pos: seeds[sb - 1].pos } : null;
        if (!source_a || !source_b) status = 'bye';
      } else {
        source_a = { type: 'winner', key: `K-${r - 1}-${i * 2 - 1}` };
        source_b = { type: 'winner', key: `K-${r - 1}-${i * 2}` };
      }

      knockoutMatches.push({
        key: `K-${r}-${i}`,
        stage: 'knockout',
        round: r,
        slot: i,
        roundName: roundName(bracketSize / 2 ** (r - 1)),
        source_a,
        source_b,
        next_key: r < totalRounds ? `K-${r + 1}-${Math.ceil(i / 2)}` : null,
        next_slot: r < totalRounds ? (i % 2 === 1 ? 'a' : 'b') : null,
        status,
      });
    }
  }

  return {
    players: playersOut,
    groups,
    poolMatches,
    knockoutMatches,
    meta: { groups: G, advance, qualifiers, bracketSize, byes },
  };
}
