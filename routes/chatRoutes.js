const express = require('express');
const router = express.Router();
const chatController = require('../controllers/chatController');
const { protect } = require('../middlewares/authMiddleware');
const { authorize } = require('../middlewares/roleMiddleware');
const { uploadChatFile } = require('../middlewares/chatUploadMiddleware');

// Cho phép admin, hr, manager và employee tham gia chat nội bộ
router.use(protect);
router.use(authorize('admin', 'hr', 'manager', 'employee'));

// Trang giao diện Chat
router.get('/', chatController.getChatPage);

// API lấy thông tin hạn mức gửi file của tài khoản hiện tại
router.get('/api/file-quota', chatController.getFileQuota);

// API tin nhắn (hỗ trợ gửi text & đính kèm file)
router.get('/api/messages/:partnerId', chatController.getMessages);
router.post('/api/send', uploadChatFile.single('file'), chatController.sendMessage);
router.get('/api/unread', chatController.getUnreadCount);

module.exports = router;
