// Consistent hashing ring (class notes 9.5 / 2.7).
//
// Picture a clock face numbered 0..2^32. We place every cache node at many points
// on the ring (VIRTUAL NODES, ~150 each, so load spreads evenly). A key is owned by
// the FIRST node clockwise from where the key hashes. Adding/removing a node only
// moves ~1/N of keys (not everything, unlike `hash % N`).

const crypto = require('crypto');

function hash(value) {
  // MD5 of the string -> first 8 hex digits -> a 32-bit position on the ring.
  const hex = crypto.createHash('md5').update(value).digest('hex').slice(0, 8);
  return parseInt(hex, 16);
}

class ConsistentHashRing {
  constructor(nodeIds, vnodes = 150) {
    this.vnodes = vnodes;
    this.ring = []; // sorted array of { pos, nodeId }
    nodeIds.forEach((id) => this.addNode(id));
  }

  addNode(nodeId) {
    for (let i = 0; i < this.vnodes; i++) {
      this.ring.push({ pos: hash(`${nodeId}#${i}`), nodeId });
    }
    this.ring.sort((a, b) => a.pos - b.pos);
  }

  // Which node owns this key? Walk clockwise to the first point >= hash(key); wrap around.
  nodeFor(key) {
    if (this.ring.length === 0) return null;
    const h = hash(key);
    if (h > this.ring[this.ring.length - 1].pos) return this.ring[0].nodeId; // wrapped past the top

    let lo = 0;
    let hi = this.ring.length - 1;
    let idx = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (this.ring[mid].pos >= h) { idx = mid; hi = mid - 1; }
      else { lo = mid + 1; }
    }
    return this.ring[idx].nodeId;
  }

  // How many ring points each node has (for /cache/stats).
  distribution() {
    const counts = {};
    for (const entry of this.ring) counts[entry.nodeId] = (counts[entry.nodeId] || 0) + 1;
    return counts;
  }
}

module.exports = ConsistentHashRing;
