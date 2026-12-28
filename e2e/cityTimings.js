// The first observation warms up the browser and the database. Aggregate each
// metric independently across seeds, keeping dry and river scenarios separate.
function summarize([, ...samples]) {
  const groups = new Map();
  for (const sample of samples) {
    const key = sample.size + ' ' + sample.water;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(sample);
  }
  return [...groups].map(([scenario, rows]) => {
    const result = { scenario, runs: rows.length };
    for (const key of Object.keys(rows[0])) {
      if (['size', 'seed', 'water', 'uploads'].includes(key)) continue;
      const values = rows.map(r => r[key]).sort((a, b) => a - b);
      if (!values.every(Number.isFinite)) throw Error('Invalid measurement: ' + key);
      const mid = (values.length - 1) / 2;
      result[key] = (values[Math.floor(mid)] + values[Math.ceil(mid)]) / 2;
    }
    return result;
  });
}

module.exports = { summarize };
