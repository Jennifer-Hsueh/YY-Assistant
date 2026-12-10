const express = require('express');
const { requireAuth } = require('../middleware/auth');
const c = require('../controllers/beaverController');

const router = express.Router();
router.use(requireAuth);
router.get('/', c.get);
router.post('/feed', c.feed);
router.post('/treat', c.treat);
router.post('/scarf', c.scarf);
router.post('/outfit', c.outfit);
router.post('/webs/clear', c.webs);
module.exports = router;
