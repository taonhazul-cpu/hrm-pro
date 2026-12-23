const express = require('express');
const router = express.Router();
const portalController = require('../controllers/portalController');
const { protect } = require('../middlewares/authMiddleware');
const upload = require('../middlewares/uploadMiddleware');

// Các định tuyến Cổng Cá Nhân Dành Cho Nhân Viên
router.get('/', protect, portalController.getPortal);
router.post('/check-in', protect, portalController.quickCheckIn);
router.post('/check-out', protect, portalController.quickCheckOut);
router.post('/leave', protect, portalController.submitLeave);
router.post('/profile', protect, upload.single('avatar'), portalController.updateEmployeeProfile);

module.exports = router;
