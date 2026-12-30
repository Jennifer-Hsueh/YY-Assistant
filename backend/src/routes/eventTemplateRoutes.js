const express = require('express');
const { requireAuth } = require('../middleware/auth');
const c = require('../controllers/eventTemplateController');

// batch187:常用行程範本(不受方案限制)
const router = express.Router();
router.use(requireAuth);
router.get('/', c.list);
router.post('/', c.create);
router.delete('/:id', c.remove);
module.exports = router;
