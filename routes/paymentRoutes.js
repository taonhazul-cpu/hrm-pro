const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const { protect } = require('../middlewares/authMiddleware');
const { authorize } = require('../middlewares/roleMiddleware');

// Xem các gói dịch vụ nâng cấp (Chỉ Admin và Quản lý HR mới có quyền xem & mua gói)
router.get('/payment/packages', protect, authorize('admin', 'hr', 'manager'), paymentController.getPackages);

// Quản trị viên Web: Thống kê thu nhập & Doanh thu của Web
router.get('/payment/revenue', protect, authorize('admin'), paymentController.getRevenueStats);

// Quản trị viên Web: Thêm, Sửa, Bật/Tắt, Xóa gói bản quyền SaaS
router.post('/payment/packages/add', protect, authorize('admin'), paymentController.createPackage);
router.post('/payment/packages/edit/:id', protect, authorize('admin'), paymentController.updatePackage);
router.post('/payment/packages/toggle/:id', protect, authorize('admin'), paymentController.togglePackageStatus);
router.post('/payment/packages/delete/:id', protect, authorize('admin'), paymentController.deletePackage);

// Cổng thanh toán giả lập đa phương thức (Chỉ Admin và Quản lý HR)
router.get('/payment/checkout', protect, authorize('admin', 'hr', 'manager'), paymentController.getCheckout);
router.post('/payment/simulate', protect, authorize('admin', 'hr', 'manager'), paymentController.simulatePayment);

// Khởi tạo thanh toán VNPay (Chỉ Admin và Quản lý HR)
router.post('/payment/create', protect, authorize('admin', 'hr', 'manager'), paymentController.createPayment);

// Tiếp nhận kết quả thanh toán VNPay trả về
router.get('/payment/vnpay_return', paymentController.vnpayReturn);

// Lịch sử thanh toán mua gói (Chỉ Admin và Quản lý HR)
router.get('/payment/history', protect, authorize('admin', 'hr', 'manager'), paymentController.getHistory);

module.exports = router;
