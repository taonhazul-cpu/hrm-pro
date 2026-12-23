const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { protect } = require('../middlewares/authMiddleware');
const upload = require('../middlewares/uploadMiddleware');

// Giao diện và xử lý Đăng ký
router.get('/register', (req, res) => {
  if (req.cookies?.token) return res.redirect('/');
  res.render('auth/register', { title: 'Đăng Ký Tài Khoản' });
});
router.post('/register', authController.register);

// Giao diện hướng dẫn và link xác thực email
router.get('/check-email', authController.getCheckEmailPage);

// Giao diện và xử lý Đăng nhập
router.get('/login', (req, res) => {
  if (req.cookies?.token) return res.redirect('/');
  res.render('auth/login', { title: 'Đăng Nhập Hệ Thống' });
});
router.post('/login', authController.login);

// Kích hoạt tài khoản qua Token Email
router.get('/verify-email/:token', authController.verifyEmail);

// Đăng xuất
router.get('/logout', authController.logout);

// Quên mật khẩu
router.get('/forgot-password', (req, res) => {
  res.render('auth/forgot-password', { title: 'Quên Mật Khẩu' });
});
router.post('/forgot-password', authController.forgotPassword);

// Đặt lại mật khẩu mới
router.get('/reset-password/:token', (req, res) => {
  res.render('auth/reset-password', {
    token: req.params.token,
    title: 'Đặt Lại Mật Khẩu',
  });
});
router.post('/reset-password/:token', authController.resetPassword);

// Hồ sơ cá nhân
router.get('/profile', protect, authController.getProfile);
router.post('/profile', protect, upload.single('avatar'), authController.updateProfile);

module.exports = router;
