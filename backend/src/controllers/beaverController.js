const B = require('../lib/beaver');

// 小河狸養成:所有方案都能用(含免費基本版)
const wrap = (name, fn) => async (req, res) => {
  try {
    const out = await fn(req);
    if (out.error) return res.status(409).json(out);
    return res.json(out);
  } catch (err) {
    if (err.code === 'BUSY') return res.status(409).json({ error: 'busy' });
    console.error(`[beaverController.${name}]`, err);
    return res.status(500).json({ error: 'Failed' });
  }
};

module.exports = {
  get: wrap('get', async (req) => ({ beaver: await B.visit(req) })),
  feed: wrap('feed', B.feed),
  treat: wrap('treat', B.eatTreat),
  scarf: wrap('scarf', B.setScarf),
  outfit: wrap('outfit', B.setOutfit),
  exchange: wrap('exchange', B.exchange), // batch189:棉花糖換棒棒糖
  place: wrap('place', B.place), // batch189:放樹枝進工地
  log: wrap('log', B.history), // batch189:小帳本
};
