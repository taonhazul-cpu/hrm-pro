const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log(`[MongoDB] Đã kết nối thành công: ${conn.connection.host}/${conn.connection.name}`);
  } catch (error) {
    console.error(`[MongoDB] Lỗi kết nối CSDL: ${error.message}`);
    console.warn(`[MongoDB Warning] Lưu ý: Hãy đảm bảo dịch vụ MongoDB (mongod / MongoDB Compass / Docker MongoDB) đang chạy hoặc kiểm tra chuỗi MONGODB_URI trong file .env!`);
  }
};

module.exports = connectDB;
