const express = require('express');
const router = express.Router();
const leaveController = require('../controllers/leaveController');
const { protect } = require('../middlewares/authMiddleware');

router.get('/', protect, leaveController.getLeaves);
router.post('/create', protect, leaveController.createLeave);
router.post('/status/:id', protect, leaveController.updateLeaveStatus);

module.exports = router;
