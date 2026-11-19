/**
 * CẤU HÌNH TÀI KHOẢN NGÂN HÀNG VIETQR CHUẨN NAPAS 24/7 CHO BRU_WATCH
 * Khách hàng quét mã này trên mọi ứng dụng ngân hàng sẽ tự động điền:
 * - Số tài khoản
 * - Tên chủ tài khoản
 * - Số tiền đơn hàng (đã khấu trừ voucher)
 * - Nội dung chuyển khoản mã đơn hàng
 */

export interface BankConfig {
  bankId: string; // Mã BIN ngân hàng theo chuẩn Napas: 970436 (Vietcombank), 970422 (MBBank), 970407 (Techcombank),...
  bankName: string; // Tên hiển thị đầy đủ của ngân hàng
  bankShortName: string; // Tên viết tắt (VCB, MB, TCB...)
  bankBranch?: string; // Chi nhánh ngân hàng
  accountNumber: string; // Số tài khoản nhận tiền
  accountHolder: string; // Tên chủ tài khoản (In hoa không dấu)
  template: "compact" | "compact2" | "qr_only" | "print"; // Kiểu hiển thị mã QR
}

export const BOUTIQUE_BANK_CONFIG: BankConfig = {
  bankId: "970436", // Vietcombank
  bankName: "Vietcombank (Ngân hàng Ngoại Thương Việt Nam)",
  bankShortName: "Vietcombank",
  bankBranch: "Sở Giao Dịch Trung Tâm - Flagship Boutique",
  accountNumber: "090888999988",
  accountHolder: "BRU WATCH VIETNAM",
  template: "compact2",
};

/**
 * Hàm sinh URL hình ảnh VietQR động chuẩn quốc gia
 * @param amountVND Số tiền đơn hàng bằng VND
 * @param orderCode Mã đơn hàng (VD: ORD-1732009812-421)
 * @param config Cấu hình ngân hàng (mặc định lấy BOUTIQUE_BANK_CONFIG)
 */
export const generateVietQrUrl = (
  amountVND: number,
  orderCode: string,
  config: BankConfig = BOUTIQUE_BANK_CONFIG
): string => {
  const cleanAmount = Math.max(0, Math.round(amountVND));
  const encodedInfo = encodeURIComponent(orderCode);
  const encodedName = encodeURIComponent(config.accountHolder);
  return `https://img.vietqr.io/image/${config.bankId}-${config.accountNumber}-${config.template}.png?amount=${cleanAmount}&addInfo=${encodedInfo}&accountName=${encodedName}`;
};
