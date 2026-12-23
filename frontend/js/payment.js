// Quản lý nghiệp vụ Thanh toán & Nâng cấp VIP (Payment & VNPay)

// 1. Tạo đơn hàng thanh toán VNPay
async function createVnpayPayment(packageType, bankCode = 'NCB') {
  Swal.fire({
    title: 'Đang chuyển hướng sang VNPay...',
    text: 'Vui lòng chờ trong giây lát',
    allowOutsideClick: false,
    didOpen: () => {
      Swal.showLoading();
    },
  });

  try {
    const res = await apiRequest('/payment/create', {
      method: 'POST',
      body: JSON.stringify({ packageType, bankCode }),
    });

    if (res.success && res.paymentUrl) {
      window.location.href = res.paymentUrl;
    }
  } catch (error) {
    Swal.fire({
      icon: 'error',
      title: 'Không thể tạo đơn hàng',
      text: error.message || 'Lỗi kết nối cổng thanh toán!',
    });
  }
}

// 2. Tải lịch sử giao dịch
async function loadPaymentHistory() {
  const container = document.getElementById('paymentHistoryBody');
  if (!container) return;

  container.innerHTML = `
    <tr>
      <td colspan="6" class="text-center py-4">
        <div class="spinner-border spinner-border-sm text-primary"></div> Đang tải lịch sử...
      </td>
    </tr>
  `;

  try {
    const res = await apiRequest('/payment/history');
    if (res.success) {
      if (!res.data || res.data.length === 0) {
        container.innerHTML = `
          <tr>
            <td colspan="6" class="text-center py-4 text-muted">
              Chưa có giao dịch thanh toán nào được ghi nhận.
            </td>
          </tr>
        `;
        return;
      }

      container.innerHTML = res.data.map(p => {
        let statusBadge = '<span class="badge bg-warning text-dark">Chờ xử lý</span>';
        if (p.status === 'success') {
          statusBadge = '<span class="badge bg-success">Thành công</span>';
        } else if (p.status === 'failed') {
          statusBadge = '<span class="badge bg-danger">Thất bại</span>';
        }

        return `
          <tr>
            <td><code>${p.orderId}</code></td>
            <td class="fw-semibold">${p.orderInfo}</td>
            <td class="fw-bold text-success">${Number(p.amount).toLocaleString('vi-VN')} đ</td>
            <td>${p.bankCode || 'VNPAY'}</td>
            <td><small class="text-muted">${new Date(p.createdAt).toLocaleString('vi-VN')}</small></td>
            <td class="text-center">${statusBadge}</td>
          </tr>
        `;
      }).join('');
    }
  } catch (error) {
    container.innerHTML = `
      <tr>
        <td colspan="6" class="text-center py-4 text-danger">Lỗi: ${error.message}</td>
      </tr>
    `;
  }
}

// 3. Mở Modal chọn phương thức thanh toán mô phỏng (Payment Methods Simulator)
function openPaymentSimulatorModal(packageType) {
  const pkgNames = {
    vip_1_month: 'Gói VIP 1 Tháng (50.000 VNĐ / 30 ngày)',
    vip_6_months: 'Gói VIP 6 Tháng (250.000 VNĐ / 180 ngày)',
    vip_1_year: 'Gói VIP 1 Năm (450.000 VNĐ / 365 ngày)',
  };
  const pkgName = pkgNames[packageType] || 'Gói VIP';

  Swal.fire({
    title: `<i class="bi bi-wallet2 text-primary me-2"></i>Chọn Phương Thức Thanh Toán`,
    html: `
      <div class="text-start">
        <p class="text-muted small mb-3">Đơn hàng: <strong>${pkgName}</strong></p>
        <div class="list-group">
          <button type="button" class="list-group-item list-group-item-action d-flex align-items-center py-2" onclick="simulatePayment('${packageType}', 'card_credit', 'VISA_MASTERCARD')">
            <i class="bi bi-credit-card-fill text-primary fs-4 me-3"></i>
            <div>
              <div class="fw-bold">Thẻ Quốc Tế (Visa / Mastercard / JCB / AMEX)</div>
              <small class="text-muted">Mô phỏng xác thực thẻ tín dụng/ghi nợ 3D-Secure</small>
            </div>
          </button>
          <button type="button" class="list-group-item list-group-item-action d-flex align-items-center py-2" onclick="simulatePayment('${packageType}', 'card_atm', 'NAPAS_NCB')">
            <i class="bi bi-bank text-info fs-4 me-3"></i>
            <div>
              <div class="fw-bold">Thẻ ATM Nội Địa (Napas / Internet Banking)</div>
              <small class="text-muted">Mô phỏng thẻ ATM nội địa kèm mã OTP</small>
            </div>
          </button>
          <button type="button" class="list-group-item list-group-item-action d-flex align-items-center py-2" onclick="simulatePayment('${packageType}', 'wallet_momo', 'MOMO')">
            <i class="bi bi-wallet-fill text-danger fs-4 me-3"></i>
            <div>
              <div class="fw-bold">Ví Điện Tử (MoMo / ZaloPay / ShopeePay)</div>
              <small class="text-muted">Mô phỏng quét mã thanh toán tức thì qua App Ví</small>
            </div>
          </button>
          <button type="button" class="list-group-item list-group-item-action d-flex align-items-center py-2" onclick="simulatePayment('${packageType}', 'bank_transfer', 'VIETQR')">
            <i class="bi bi-qr-code-scan text-success fs-4 me-3"></i>
            <div>
              <div class="fw-bold">Chuyển Khoản Trực Tiếp & Mã VietQR 24/7</div>
              <small class="text-muted">Mô phỏng ngân hàng báo có tự động (Webhook API)</small>
            </div>
          </button>

          <button type="button" class="list-group-item list-group-item-action d-flex align-items-center py-2 bg-light" onclick="createVnpayPayment('${packageType}', 'NCB')">
            <i class="bi bi-box-arrow-up-right text-primary fs-4 me-3"></i>
            <div>
              <div class="fw-bold text-primary">Cổng VNPay Sandbox (Chính Thức)</div>
              <small class="text-muted">Chuyển tiếp sang trang sandbox.vnpayment.vn</small>
            </div>
          </button>
        </div>
      </div>
    `,
    showConfirmButton: false,
    showCloseButton: true,
    width: 580,
  });
}

// 4. Gửi yêu cầu mô phỏng thanh toán
async function simulatePayment(packageType, method, provider = '') {
  Swal.fire({
    title: 'Đang xử lý giao dịch...',
    text: 'Hệ thống thanh toán đang xác thực giao dịch mô phỏng...',
    allowOutsideClick: false,
    didOpen: () => {
      Swal.showLoading();
    },
  });

  try {
    const res = await apiRequest('/payment/simulate', {
      method: 'POST',
      body: JSON.stringify({
        packageType,
        method,
        provider,
      }),
    });

    if (res.success) {
      Swal.fire({
        icon: 'success',
        title: 'Thanh Toán Thành Công!',
        html: `
          <div class="text-start p-3 bg-light rounded mt-2">
            <p class="mb-1"><strong>Mã đơn hàng:</strong> <code>${res.orderId}</code></p>
            <p class="mb-1"><strong>Phương thức:</strong> ${res.paymentMethod}</p>
            <p class="mb-1"><strong>Số tiền:</strong> <span class="text-success fw-bold">${Number(res.amount).toLocaleString('vi-VN')} đ</span></p>
            ${res.vipExpiresAt ? `<p class="mb-0"><strong>Hạn VIP mới:</strong> <span class="text-primary fw-bold">${new Date(res.vipExpiresAt).toLocaleDateString('vi-VN')}</span></p>` : ''}
          </div>
          <p class="small text-muted mt-2 mb-0"><i class="bi bi-envelope-check text-success me-1"></i>Hóa đơn xác nhận đã được gửi vào email của bạn.</p>
        `,
        confirmButtonText: 'Tuyệt vời',
        confirmButtonColor: '#4361ee',
      }).then(() => {
        // Cập nhật lại thông tin user trong local session
        checkAuthStatus();
        switchTab('customers');
      });
    }
  } catch (error) {
    Swal.fire({
      icon: 'error',
      title: 'Lỗi thanh toán',
      text: error.message || 'Không thể hoàn tất giao dịch mô phỏng.',
    });
  }
}

