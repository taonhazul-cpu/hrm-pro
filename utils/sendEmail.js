const nodemailer = require('nodemailer');

/**
 * Khởi tạo bộ vận chuyển Email (Transporter)
 * Tự động chuyển đổi thông minh giữa Gmail SMTP thật và Ethereal Sandbox Test
 */
const getTransporter = async () => {
  if (process.env.SMTP_USER && process.env.SMTP_PASS) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: Number(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }

  // Chế độ Sandbox Test: Sử dụng Ethereal Email để test cục bộ không cần tài khoản thật
  console.log('[Email] Đang khởi tạo tài khoản test Ethereal Email...');
  const testAccount = await nodemailer.createTestAccount();
  return nodemailer.createTransport({
    host: 'smtp.ethereal.email',
    port: 587,
    secure: false,
    auth: {
      user: testAccount.user,
      pass: testAccount.pass,
    },
  });
};

/**
 * Gửi email với giao diện HTML chuẩn đẹp
 */
const sendEmail = async ({ to, subject, html, text }) => {
  try {
    const transporter = await getTransporter();

    const info = await transporter.sendMail({
      from: process.env.EMAIL_FROM || '"Hệ Thống Quản Lý Người Dùng" <no-reply@usermanagement.com>',
      to,
      subject,
      text: text || '',
      html,
    });

    console.log(`[Email] Thư điện tử đã được gửi tới: ${to} (Message ID: ${info.messageId})`);
    
    // Nếu dùng Ethereal, in URL xem trước email ra Terminal
    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      console.log(`\n======================================================`);
      console.log(`[EMAIL TEST PREVIEW URL] Vui lòng click hoặc copy link bên dưới để xem email vừa gửi:`);
      console.log(`${previewUrl}`);
      console.log(`======================================================\n`);
    }

    return { success: true, messageId: info.messageId, previewUrl };
  } catch (error) {
    console.error(`[Email Error] Không thể gửi email tới ${to}:`, error.message);
    throw error;
  }
};

/**
 * Mẫu email xác thực kích hoạt tài khoản
 */
const sendVerificationEmail = async (email, username, verificationToken, req) => {
  const host = `${req.protocol}://${req.get('host')}`;
  const verifyUrl = `${host}/verify-email/${verificationToken}`;

  const html = `
    <div style="max-width: 600px; margin: 0 auto; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #ffffff; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.05);">
      <div style="background: linear-gradient(135deg, #0d6efd, #0b5ed7); padding: 30px; text-align: center; color: #ffffff;">
        <h1 style="margin: 0; font-size: 24px; font-weight: 600;">Xác Thực Tài Khoản Của Bạn</h1>
        <p style="margin-top: 8px; opacity: 0.9; font-size: 14px;">Hệ Thống Quản Lý Người Dùng (Back-End Project)</p>
      </div>
      <div style="padding: 30px; color: #333333; line-height: 1.6;">
        <p>Xin chào <strong>${username}</strong>,</p>
        <p>Cảm ơn bạn đã đăng ký tài khoản trên hệ thống của chúng tôi. Để hoàn tất quy trình và bắt đầu sử dụng đầy đủ các tính năng quản lý, vui lòng nhấn vào nút xác nhận bên dưới:</p>
        <div style="text-align: center; margin: 30px 0;">
          <a href="${verifyUrl}" style="background-color: #0d6efd; color: #ffffff; padding: 12px 30px; text-decoration: none; font-weight: 600; border-radius: 5px; display: inline-block; box-shadow: 0 2px 4px rgba(13,110,253,0.3);">
            Kích Hoạt Tài Khoản Ngay
          </a>
        </div>
        <p style="font-size: 13px; color: #666666;">Nếu nút bấm trên không hoạt động, bạn có thể sao chép và dán liên kết sau vào trình duyệt:</p>
        <p style="word-break: break-all; font-size: 12px; background: #f8f9fa; padding: 10px; border-radius: 4px; color: #0d6efd;">${verifyUrl}</p>
        <hr style="border: none; border-top: 1px solid #eeeeee; margin: 25px 0;">
        <p style="font-size: 12px; color: #999999; margin: 0;">Nếu bạn không thực hiện yêu cầu đăng ký này, xin vui lòng bỏ qua thư này.</p>
      </div>
      <div style="background-color: #f8f9fa; padding: 15px; text-align: center; font-size: 12px; color: #777777; border-top: 1px solid #e9ecef;">
        &copy; 2026 User Management System. All rights reserved.
      </div>
    </div>
  `;

  return await sendEmail({
    to: email,
    subject: '[Xác Thực Tài Khoản] Kích hoạt tài khoản người dùng của bạn',
    html,
    text: `Xin chào ${username}, vui lòng truy cập đường dẫn sau để kích hoạt tài khoản: ${verifyUrl}`,
  });
};

/**
 * Mẫu email khôi phục mật khẩu (Reset Password)
 */
const sendResetPasswordEmail = async (email, username, resetToken, req) => {
  const host = `${req.protocol}://${req.get('host')}`;
  const resetUrl = `${host}/reset-password/${resetToken}`;

  const html = `
    <div style="max-width: 600px; margin: 0 auto; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #ffffff; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.05);">
      <div style="background: linear-gradient(135deg, #dc3545, #bb2d3b); padding: 30px; text-align: center; color: #ffffff;">
        <h1 style="margin: 0; font-size: 24px; font-weight: 600;">Yêu Cầu Đặt Lại Mật Khẩu</h1>
        <p style="margin-top: 8px; opacity: 0.9; font-size: 14px;">Bảo Mật Tài Khoản Người Dùng</p>
      </div>
      <div style="padding: 30px; color: #333333; line-height: 1.6;">
        <p>Xin chào <strong>${username}</strong>,</p>
        <p>Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản liên kết với địa chỉ email này. Liên kết bảo mật này chỉ có hiệu lực trong vòng <strong>1 giờ</strong>:</p>
        <div style="text-align: center; margin: 30px 0;">
          <a href="${resetUrl}" style="background-color: #dc3545; color: #ffffff; padding: 12px 30px; text-decoration: none; font-weight: 600; border-radius: 5px; display: inline-block; box-shadow: 0 2px 4px rgba(220,53,69,0.3);">
            Đặt Lại Mật Khẩu
          </a>
        </div>
        <p style="font-size: 13px; color: #666666;">Đường dẫn khôi phục trực tiếp:</p>
        <p style="word-break: break-all; font-size: 12px; background: #f8f9fa; padding: 10px; border-radius: 4px; color: #dc3545;">${resetUrl}</p>
        <hr style="border: none; border-top: 1px solid #eeeeee; margin: 25px 0;">
        <p style="font-size: 12px; color: #999999; margin: 0;">Nếu bạn không gửi yêu cầu đặt lại mật khẩu, xin hãy bỏ qua email này. Mật khẩu của bạn vẫn được giữ an toàn tuyệt đối.</p>
      </div>
      <div style="background-color: #f8f9fa; padding: 15px; text-align: center; font-size: 12px; color: #777777; border-top: 1px solid #e9ecef;">
        &copy; 2026 User Management System. All rights reserved.
      </div>
    </div>
  `;

  return await sendEmail({
    to: email,
    subject: '[Khôi Phục Mật Khẩu] Hướng dẫn đặt lại mật khẩu tài khoản',
    html,
    text: `Xin chào ${username}, vui lòng truy cập đường dẫn sau để đặt lại mật khẩu (hiệu lực 1 giờ): ${resetUrl}`,
  });
};

/**
 * Mẫu email xác nhận thanh toán thành công
 */
const sendPaymentSuccessEmail = async (email, username, paymentData) => {
  const html = `
    <div style="max-width: 600px; margin: 0 auto; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #ffffff; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.05);">
      <div style="background: linear-gradient(135deg, #198754, #157347); padding: 30px; text-align: center; color: #ffffff;">
        <h1 style="margin: 0; font-size: 24px; font-weight: 600;">Thanh Toán Thành Công!</h1>
        <p style="margin-top: 8px; opacity: 0.9; font-size: 14px;">Hóa Đơn Dịch Vụ Nâng Cấp Tài Khoản VIP</p>
      </div>
      <div style="padding: 30px; color: #333333; line-height: 1.6;">
        <p>Xin chào <strong>${username}</strong>,</p>
        <p>Giao dịch thanh toán nâng cấp tài khoản của bạn đã được hệ thống ghi nhận và xử lý thành công qua cổng thanh toán <strong>VNPay</strong>.</p>
        <table style="width: 100%; border-collapse: collapse; margin: 20px 0; font-size: 14px;">
          <tr style="border-bottom: 1px solid #eee;">
            <td style="padding: 10px 0; color: #666;">Mã đơn hàng:</td>
            <td style="padding: 10px 0; text-align: right; font-weight: bold;">${paymentData.orderId}</td>
          </tr>
          <tr style="border-bottom: 1px solid #eee;">
            <td style="padding: 10px 0; color: #666;">Số tiền:</td>
            <td style="padding: 10px 0; text-align: right; font-weight: bold; color: #198754;">${paymentData.amount.toLocaleString('vi-VN')} VND</td>
          </tr>
          <tr style="border-bottom: 1px solid #eee;">
            <td style="padding: 10px 0; color: #666;">Nội dung:</td>
            <td style="padding: 10px 0; text-align: right;">${paymentData.orderInfo}</td>
          </tr>
          <tr style="border-bottom: 1px solid #eee;">
            <td style="padding: 10px 0; color: #666;">Mã giao dịch ngân hàng:</td>
            <td style="padding: 10px 0; text-align: right;">${paymentData.bankCode || 'VNPAY'} - ${paymentData.transactionNo || 'N/A'}</td>
          </tr>
          <tr>
            <td style="padding: 10px 0; color: #666;">Thời hạn VIP mới:</td>
            <td style="padding: 10px 0; text-align: right; font-weight: bold; color: #0d6efd;">${new Date(paymentData.vipExpiresAt).toLocaleDateString('vi-VN')}</td>
          </tr>
        </table>
        <p>Bạn hiện đã có thể truy cập không giới hạn mọi tính năng cao cấp của hệ thống!</p>
        <hr style="border: none; border-top: 1px solid #eeeeee; margin: 25px 0;">
        <p style="font-size: 12px; color: #999999; margin: 0;">Cảm ơn bạn đã tin tưởng và đồng hành cùng dịch vụ của chúng tôi.</p>
      </div>
      <div style="background-color: #f8f9fa; padding: 15px; text-align: center; font-size: 12px; color: #777777; border-top: 1px solid #e9ecef;">
        &copy; 2026 User Management System. All rights reserved.
      </div>
    </div>
  `;

  return await sendEmail({
    to: email,
    subject: '[Hóa Đơn Điện Tử] Nâng cấp tài khoản VIP thành công',
    html,
    text: `Chúc mừng ${username}, bạn đã nâng cấp VIP thành công với mã đơn ${paymentData.orderId}, số tiền ${paymentData.amount} VND.`,
  });
};

module.exports = {
  sendEmail,
  sendVerificationEmail,
  sendResetPasswordEmail,
  sendPaymentSuccessEmail,
};
