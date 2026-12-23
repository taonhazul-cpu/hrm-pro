const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema(
  {
    firstName: {
      type: String,
      required: [true, 'Vui lòng nhập Tên'],
      trim: true,
    },
    lastName: {
      type: String,
      required: [true, 'Vui lòng nhập Họ'],
      trim: true,
    },
    tel: {
      type: String,
      required: [true, 'Vui lòng nhập Số điện thoại'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Vui lòng nhập Địa chỉ email'],
      lowercase: true,
      trim: true,
      match: [
        /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
        'Địa chỉ email không đúng định dạng',
      ],
    },
    details: {
      type: String,
      default: '',
      trim: true,
    },
    avatar: {
      type: String,
      default: '',
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Virtual cho họ và tên đầy đủ
customerSchema.virtual('fullName').get(function () {
  return `${this.lastName} ${this.firstName}`;
});

module.exports = mongoose.model('Customer', customerSchema);
