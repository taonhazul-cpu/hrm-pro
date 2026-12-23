const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Đảm bảo thư mục lưu trữ file chat tồn tại trong public/uploads/chat
const chatUploadDir = path.join(__dirname, '../public/uploads/chat');
if (!fs.existsSync(chatUploadDir)) {
  fs.mkdirSync(chatUploadDir, { recursive: true });
}

// Cấu hình lưu trữ tệp tin đính kèm
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, chatUploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, 'chat-' + uniqueSuffix + ext);
  },
});

// Giới hạn cấp máy chủ tối đa 10GB (theo gói Enterprise lớn nhất)
const uploadChatFile = multer({
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024 * 1024, // 10 GB
  },
});

module.exports = {
  uploadChatFile,
  chatUploadDir,
};
