require('dotenv').config();
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/hrm_employee_db';
const OUTPUT_FILE = path.join(__dirname, 'database_export.json');

async function exportDatabase() {
  try {
    console.log('Đang kết nối tới MongoDB:', MONGODB_URI);
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Đã kết nối MongoDB thành công!');

    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();

    console.log(`Tìm thấy ${collections.length} collections.`);

    const exportData = {
      exportedAt: new Date().toISOString(),
      databaseName: db.databaseName,
      collections: {}
    };

    let totalDocs = 0;

    for (const col of collections) {
      const colName = col.name;
      // Skip system collections if any
      if (colName.startsWith('system.')) continue;

      const docs = await db.collection(colName).find({}).toArray();
      exportData.collections[colName] = docs;
      totalDocs += docs.length;
      console.log(`- Collection [${colName}]: ${docs.length} bản ghi`);
    }

    fs.writeFileSync(OUTPUT_FILE, JSON.stringify(exportData, null, 2), 'utf-8');
    console.log(`\n🎉 Đã xuất dữ liệu thành công ra file: ${OUTPUT_FILE}`);
    console.log(`📊 Tổng cộng: ${totalDocs} bản ghi qua ${Object.keys(exportData.collections).length} collections.`);
  } catch (err) {
    console.error('❌ Lỗi khi xuất database:', err.message);
  } finally {
    await mongoose.disconnect();
    console.log('Đã đóng kết nối MongoDB.');
  }
}

exportDatabase();
