const express = require('express');
const router = express.Router();
const customerController = require('../controllers/customerController');
const { protect } = require('../middlewares/authMiddleware');
const { canViewCustomers, canManageCustomers } = require('../middlewares/roleMiddleware');
const upload = require('../middlewares/uploadMiddleware');

// Dashboard chuyển hướng thông minh theo vai trò
router.get('/', (req, res) => {
  if (req.user && (req.user.role === 'employee' || req.user.role === 'hr' || req.user.role === 'manager')) {
    return res.redirect('/portal');
  }
  return res.redirect('/dashboard');
});

// ==========================================
// 1. CÁC ROUTE XEM (DÀNH CHO ADMIN VÀ TÀI KHOẢN VIP)
// ==========================================
// Danh sách khách hàng
router.get('/customers', protect, canViewCustomers, customerController.getCustomers);

// Xem chi tiết khách hàng
router.get('/customers/view/:id', protect, canViewCustomers, customerController.viewCustomer);

// Tìm kiếm khách hàng (Hỗ trợ cả GET và POST)
router.get('/customers/search', protect, canViewCustomers, customerController.searchCustomers);
router.post('/customers/search', protect, canViewCustomers, customerController.searchCustomers);

// ==========================================
// 2. CÁC ROUTE THÊM / SỬA / XÓA / PHÂN QUYỀN (CHỈ DÀNH CHO ADMIN)
// ==========================================
// Thêm mới khách hàng
router.get('/customers/add', protect, canManageCustomers, customerController.getAddCustomer);
router.post('/customers/add', protect, canManageCustomers, upload.single('avatar'), customerController.createCustomer);

// Chỉnh sửa khách hàng & phân quyền
router.get('/customers/edit/:id', protect, canManageCustomers, customerController.getEditCustomer);
router.post('/customers/edit/:id', protect, canManageCustomers, upload.single('avatar'), customerController.updateCustomer);

// Đổi nhanh phân quyền
router.post('/customers/role/:id', protect, canManageCustomers, customerController.changeUserRole);

// Xóa khách hàng
router.post('/customers/delete/:id', protect, canManageCustomers, customerController.deleteCustomer);

module.exports = router;
