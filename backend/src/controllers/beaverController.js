const B = require('../lib/beaver');

// 小河狸養成:所有方案都能用(含免費基本版)
const wrap = (name, fn) => async (req, res) => {
  try {
    const out = await fn(req);
    if (out.error) return res.status(409).json(out);
    return res.json(out);
  } catch (err) {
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
  webs: wrap('webs', B.clearWebs),
};
