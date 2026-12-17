import * as returnService from '../services/orderReturn.service.js';

export const getReturns = async (req, res) => {
  try {
    const { page, limit, status, returnType, search } = req.query;
    const result = await returnService.getReturnRequests({
      page,
      limit,
      status,
      returnType,
      search,
    });
    return res.status(200).json({
      success: true,
      data: result.returns,
      pagination: result.pagination,
    });
  } catch (error) {
    console.error('[getReturns Error]:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Lỗi khi tải danh sách phiếu đổi trả',
    });
  }
};

export const getReturnById = async (req, res) => {
  try {
    const { id } = req.params;
    const data = await returnService.getReturnDetail(id);
    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    console.error('[getReturnById Error]:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Lỗi khi tải chi tiết phiếu đổi trả',
    });
  }
};

export const getEligibleSerials = async (req, res) => {
  try {
    const { orderId } = req.params;
    const data = await returnService.getEligibleSerialsForOrder(orderId);
    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    console.error('[getEligibleSerials Error]:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Lỗi khi tải danh sách Serial của đơn hàng',
    });
  }
};

export const getExchangeSerials = async (req, res) => {
  try {
    const { variantId, search } = req.query;
    const data = await returnService.getAvailableSerialsForExchange(variantId, search);
    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    console.error('[getExchangeSerials Error]:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Lỗi khi tìm kiếm Serial mới để đổi',
    });
  }
};

export const createReturn = async (req, res) => {
  try {
    const {
      orderId,
      returnType,
      oldSerialNumberId,
      newSerialNumberId,
      newSerialNumberIds,
      reason,
      phanTramKhauTru,
      inspectionNote,
    } = req.body;
    const creatorId = req.user?.id;
    const creatorRole = req.user?.role;
    const creatorPosition = req.user?.position;

    const data = await returnService.createReturnRequest({
      orderId,
      returnType,
      oldSerialNumberId,
      newSerialNumberId,
      newSerialNumberIds,
      reason,
      creatorId,
      creatorRole,
      creatorPosition,
      phanTramKhauTru,
      inspectionNote,
    });

    return res.status(201).json({
      success: true,
      message: 'Khởi tạo phiếu đổi trả thành công',
      data,
    });
  } catch (error) {
    console.error('[createReturn Error]:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Lỗi khi khởi tạo phiếu đổi trả',
    });
  }
};

export const inspectReturn = async (req, res) => {
  try {
    const { id } = req.params;
    const { phanTramKhauTru, inspectionNote } = req.body;
    const technicianId = req.user?.id;
    const userRole = req.user?.role;
    const userPosition = (req.user?.position || '').toLowerCase();

    // RÀNG BUỘC PHÂN QUYỀN: Chỉ Kỹ thuật viên hoặc Quản lý mới được thẩm định
    const isTechOrManager = userRole === 'admin' || ['technician', 'manager'].includes(userPosition);
    if (!isTechOrManager) {
      return res.status(403).json({
        success: false,
        message: 'Bạn không có quyền thẩm định kỹ thuật. Quyền này chỉ dành riêng cho Kỹ thuật viên hoặc Quản lý.',
      });
    }

    const data = await returnService.inspectReturnRequest({
      returnId: id,
      technicianId,
      phanTramKhauTru,
      inspectionNote,
    });

    return res.status(200).json({
      success: true,
      message: 'Thẩm định kỹ thuật thành công, đã chuyển quản lý phê duyệt',
      data,
    });
  } catch (error) {
    console.error('[inspectReturn Error]:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Lỗi khi thẩm định kỹ thuật',
    });
  }
};

export const approveReturn = async (req, res) => {
  try {
    const user = req.user;
    const isManagerOrAdmin = user?.role === 'admin' || user?.position === 'manager';
    if (!isManagerOrAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Bạn không có quyền phê duyệt phiếu đổi trả. Quyền này chỉ dành riêng cho Quản lý / Admin.',
      });
    }

    const { id } = req.params;
    const { action = 'approve', isApproved, adjustedKhauTruPct, note, rejectReason } = req.body;
    const adminId = user.id;

    const data = await returnService.approveReturnRequest({
      returnId: id,
      adminId,
      action,
      isApproved,
      adjustedKhauTruPct,
      note,
      rejectReason,
    });

    let message = 'Phê duyệt phiếu đổi trả thành công';
    if (action === 'request_reinspect') {
      message = 'Đã chuyển trả phiếu về Kỹ thuật viên để thẩm định lại';
    } else if (action === 'reject' || isApproved === false) {
      message = 'Đã từ chối phiếu đổi trả';
    }

    return res.status(200).json({
      success: true,
      message,
      data,
    });
  } catch (error) {
    console.error('[approveReturn Error]:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Lỗi khi phê duyệt phiếu đổi trả',
    });
  }
};

export const completeReturn = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      step = 'complete_all',
      paymentMethod = 'cash',
      splitCashAmount = 0,
      splitBankAmount = 0,
      newSerialNumberIds = [],
      shiftId = null,
      oldItemCondition = 'returned_to_warehouse',
      confirmNewSerial = true,
      confirmOldSerial = true,
      note = '',
    } = req.body;
    const staffId = req.user?.id;
    const userRole = req.user?.role;
    const userPosition = (req.user?.position || '').toLowerCase();
    const isManagerOrAdmin = userRole === 'admin' || userPosition === 'manager';
    const isCashier = isManagerOrAdmin || userPosition === 'cashier' || userPosition === 'sales';
    const isWarehouse = isManagerOrAdmin || userPosition === 'warehouse';

    // RÀNG BUỘC PHÂN QUYỀN CHẶT CHẼ THEO QUY CHUẨN KIỂM SOÁT NỘI BỘ (TAM QUYỀN PHÂN LẬP):
    // 1. Bước Sale chọn Serial mới và yêu cầu kho: Kỹ thuật và Kho không được bấm
    if ((step === 'sale_request_warehouse' || step === 'sale_receive_new_serials' || step === 'sale_receive_serial') && !isCashier) {
      return res.status(403).json({
        success: false,
        message: 'Bạn không có quyền thực hiện bước này. Quyền này chỉ dành riêng cho Nhân viên Bán hàng (Sale) / Thu ngân hoặc Quản lý.',
      });
    }

    // 2. Bước Thủ kho xuất / nhập Serial: Thu ngân và Kỹ thuật TUYỆT ĐỐI không được bấm duyệt thay kho
    if ((step === 'warehouse_confirm' || step === 'warehouse_bring_new_serials' || step === 'warehouse_receive_old_serial') && !isWarehouse) {
      return res.status(403).json({
        success: false,
        message: 'Bạn không có quyền duyệt xuất/nhập Serial kho. Quyền này chỉ dành riêng cho Thủ kho hoặc Quản lý.',
      });
    }

    // 3. Bước Thu ngân thanh toán / hoàn tiền: Kỹ thuật và Kho TUYỆT ĐỐI không được bấm
    if ((step === 'cashier_payment' || step === 'cashier_settle_payment' || step === 'cashier_handover' || step === 'cashier_call_warehouse_for_refund') && !isCashier) {
      return res.status(403).json({
        success: false,
        message: 'Bạn không có quyền xác nhận thanh toán/hoàn tiền. Quyền này chỉ dành riêng cho Thu ngân / Bán hàng hoặc Quản lý.',
      });
    }

    // 4. Bước Hoàn tất trọn gói gộp: CHỈ Quản lý / Admin
    if (step === 'complete_all' && !isManagerOrAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Chỉ Quản lý hoặc Admin mới có quyền duyệt hoàn tất gộp quy trình đổi trả.',
      });
    }

    const data = await returnService.completeReturnProcess({
      returnId: id,
      staffId,
      userRole,
      userPosition,
      step,
      paymentMethod,
      splitCashAmount,
      splitBankAmount,
      newSerialNumberIds,
      shiftId,
      oldItemCondition,
      confirmNewSerial,
      confirmOldSerial,
      note,
    });

    let message = 'Hoàn tất thủ tục đổi trả, kho và tài chính thành công';
    if (step === 'sale_request_warehouse') {
      message = 'Đã gửi yêu cầu thủ kho đem các cỗ máy Serial mới ra quầy';
    } else if (step === 'warehouse_bring_new_serials') {
      message = 'Thủ kho đã đối chiếu và xác nhận đem đúng Serial mới ra quầy';
    } else if (step === 'sale_receive_new_serials' || step === 'sale_receive_serial') {
      message = 'Nhân viên Sale đã đối chiếu và nhận đúng cỗ máy mới từ thủ kho';
    } else if (step === 'cashier_settle_payment' || step === 'cashier_payment') {
      message = 'Thu ngân đã xác nhận thanh toán/hoàn tiền thành công';
    } else if (step === 'cashier_call_warehouse_for_refund') {
      message = 'Đã phát thông báo gọi Thủ kho ra quầy tiếp nhận Serial thu hồi';
    } else if (step === 'warehouse_receive_old_serial') {
      message = 'Thủ kho đã đối chiếu và xác nhận nhận đúng Serial đặt vào kho';
    } else if (step === 'warehouse_confirm') {
      message = 'Thủ kho đã xác nhận Serial thành công';
    } else if (step === 'cashier_handover') {
      message = 'Thu ngân đã đối chiếu đúng Serial và trao cỗ máy cho khách hàng';
    }

    return res.status(200).json({
      success: true,
      message,
      data,
    });
  } catch (error) {
    console.error('[completeReturn Error]:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Lỗi khi xử lý bàn giao đổi trả',
    });
  }
};

export const finalizePosExchange = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      newSerialNumberIds,
      paymentMethod,
      splitCashAmount,
      splitBankAmount,
      shiftId,
      note,
      vnpayTxnRef,
    } = req.body;
    const staffId = req.user?.id;
    const userRole = req.user?.role;
    const userPosition = (req.user?.position || '').toLowerCase();

    // Ràng buộc phân quyền: Chỉ Sale / Cashier / Manager / Admin
    const isManagerOrAdmin = userRole === 'admin' || userPosition === 'manager';
    const isCashierOrSale = isManagerOrAdmin || userPosition === 'cashier' || userPosition === 'sales';
    if (!isCashierOrSale) {
      return res.status(403).json({
        success: false,
        message: 'Bạn không có quyền tạo đơn đổi POS tại quầy. Quyền này dành riêng cho Nhân viên Bán hàng / Thu ngân hoặc Quản lý.',
      });
    }

    const data = await returnService.finalizePosExchange({
      returnId: id,
      staffId,
      userPosition,
      newSerialNumberIds,
      paymentMethod,
      splitCashAmount,
      splitBankAmount,
      shiftId,
      note,
      vnpayTxnRef,
    });

    return res.status(200).json({
      success: true,
      message: 'Tạo đơn đổi sản phẩm mới tại quầy POS và bàn giao thành công',
      data,
    });
  } catch (error) {
    console.error('[finalizePosExchange Error]:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Lỗi khi tạo đơn đổi sản phẩm POS',
    });
  }
};
