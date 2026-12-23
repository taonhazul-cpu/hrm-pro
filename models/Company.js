const mongoose = require('mongoose');

const companySchema = new mongoose.Schema(
  {
    companyCode: {
      type: String,
      required: [true, 'Vui lòng nhập mã định danh công ty'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    companyName: {
      type: String,
      required: [true, 'Vui lòng nhập tên công ty / tổ chức'],
      trim: true,
    },
    taxCode: {
      type: String,
      default: '',
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Vui lòng nhập email liên hệ của công ty'],
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      default: '',
      trim: true,
    },
    address: {
      type: String,
      default: '',
      trim: true,
    },
    website: {
      type: String,
      default: '',
      trim: true,
    },
    plan: {
      type: String,
      enum: ['trial', 'starter', 'professional', 'enterprise'],
      default: 'professional',
    },
    status: {
      type: String,
      enum: ['active', 'pending', 'suspended'],
      default: 'active',
    },
    employeeLimit: {
      type: Number,
      default: 50,
    },
    maxFileSizeGB: {
      type: Number,
      default: 1, // Mặc định 1GB, trung bình 5GB, lớn nhất 10GB
      min: 1,
      max: 10,
    },
    adminEmail: {
      type: String,
      required: [true, 'Email tài khoản quản trị đại diện công ty'],
      lowercase: true,
      trim: true,
    },
    managerName: {
      type: String,
      default: '',
      trim: true,
    },
    managerPhone: {
      type: String,
      default: '',
      trim: true,
    },
    adminUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false,
    },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // Mặc định 1 năm
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Company', companySchema);
