const mongoose = require('mongoose');

const packageSchema = new mongoose.Schema(
  {
    packageKey: {
      type: String,
      required: [true, 'Vui lòng cung cấp mã định danh gói'],
      unique: true,
      trim: true,
    },
    name: {
      type: String,
      required: [true, 'Vui lòng nhập tên gói bản quyền'],
      trim: true,
    },
    amount: {
      type: Number,
      required: [true, 'Vui lòng nhập giá tiền gói dịch vụ'],
      min: [0, 'Giá tiền không được nhỏ hơn 0'],
    },
    durationDays: {
      type: Number,
      required: [true, 'Vui lòng nhập thời hạn bản quyền (số ngày)'],
      min: [1, 'Thời hạn tối thiểu là 1 ngày'],
      default: 30,
    },
    employeeLimit: {
      type: Number,
      default: 50,
      min: [1, 'Hạn mức nhân sự tối thiểu là 1'],
    },
    maxFileSizeGB: {
      type: Number,
      default: 1,
      min: [1, 'Hạn mức gửi file tối thiểu là 1 GB'],
      max: [10, 'Hạn mức gửi file tối đa là 10 GB'],
    },
    badge: {
      type: String,
      default: '',
      trim: true,
    },
    badgeClass: {
      type: String,
      default: 'bg-primary text-white',
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    features: {
      type: [String],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    order: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Package', packageSchema);
