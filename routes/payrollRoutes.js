const express = require('express');
const router = express.Router();
const payrollController = require('../controllers/payrollController');
const { protect } = require('../middlewares/authMiddleware');

router.get('/', protect, payrollController.getPayroll);
router.post('/generate', protect, payrollController.generatePayroll);
router.get('/payslip/:id', protect, payrollController.viewPayslip);
router.post('/pay/:id', protect, payrollController.payAndSendEmail);

module.exports = router;
