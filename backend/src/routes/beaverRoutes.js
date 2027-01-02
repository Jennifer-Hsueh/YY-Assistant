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
// batch189:拿掉「點蜘蛛網清掉」,改成完成待辦清蜘蛛網
router.post('/exchange', c.exchange);
router.post('/place', c.place);
router.get('/log', c.log);
module.exports = router;
