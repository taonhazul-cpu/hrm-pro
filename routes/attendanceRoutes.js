const express = require('express');
const router = express.Router();
const attendanceController = require('../controllers/attendanceController');
const { protect } = require('../middlewares/authMiddleware');

router.get('/', protect, attendanceController.getAttendance);
router.post('/checkin', protect, attendanceController.checkIn);
router.post('/checkout/:id', protect, attendanceController.checkOut);

module.exports = router;
