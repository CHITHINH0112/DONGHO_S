import { Op } from 'sequelize';
import {
  sequelize,
  Order,
  OrderItem,
  ProductVariant,
  Product,
  UserAddress,
  User,
  Admin,
  Shipment,
  OrderReturn,
  SerialNumber,
  Voucher,
  UserVoucher,
  OrderVoucher,
  MemberTier,
  PaymentTransaction,
  CashierShift,
  OrderItemSerial,
  Warranty,
} from '../models/index.js';
import { checkAndRankUpUser, refundOrderVouchers } from './crm.service.js';
import vnpayService from './vnpay.service.js';
import ghnService from './ghn.service.js';
import emailService from './email.service.js';
import { isValidVietnamPhone, normalizeVietnamPhone } from '../utils/phoneValidator.js';

export const createOrder = async ({
  orderCode = null,
  userId,
  userAddressId,
  receiverName: bodyReceiverName,
  receiverPhone: bodyReceiverPhone,
  shippingAddress: bodyShippingAddress,
  items, // array of { variantId, quantity, price }
  totalAmount = null, // for quick POS sale or simulation
  tongTienBanDau: tongTienBanDauParam = null,
  paymentMethod = 'cod',
  payments = null, // array of { method, amount, referenceCode, note }
  banOnlineHoacOffline = 'online',
  saleStaffId = null,
  shiftId = null,
  voucherId = null,
  orderStatus = 'pending',
  paymentStatus = null,
  shippingFee = 0,
  ipAddr = '127.0.0.1',
}) => {
  // Xác thực và chuẩn hóa số điện thoại nếu là đơn hàng trực tuyến
  let checkPhone = bodyReceiverPhone ? normalizeVietnamPhone(bodyReceiverPhone) : '';
  if (!checkPhone && userAddressId) {
    const uAddr = await UserAddress.findByPk(userAddressId);
    checkPhone = uAddr?.phone ? normalizeVietnamPhone(uAddr.phone) : '';
  }
  if (banOnlineHoacOffline === 'online') {
    if (!checkPhone) {
      const error = new Error('Quý khách vui lòng cung cấp số điện thoại liên hệ nhận hàng.');
      error.statusCode = 400;
      throw error;
    }
    if (!isValidVietnamPhone(checkPhone)) {
      const error = new Error(
        'Số điện thoại nhận hàng không hợp lệ. Quý khách vui lòng cung cấp số điện thoại thật của Việt Nam (10 chữ số, ví dụ: 0918888888).'
      );
      error.statusCode = 400;
      throw error;
    }
  } else if (checkPhone && !isValidVietnamPhone(checkPhone)) {
    const error = new Error(
      'Số điện thoại khách hàng không hợp lệ. Vui lòng nhập đúng 10 chữ số di động của Việt Nam (ví dụ: 0918888888).'
    );
    error.statusCode = 400;
    throw error;
  }

  const transaction = await sequelize.transaction();

  try {
    let tongTienBanDau = 0;
    const validatedItems = [];

    // Kiểm tra và tính giá từng sản phẩm, đồng thời kiểm tra tồn kho serial khả dụng
    if (items && Array.isArray(items) && items.length > 0) {
      for (const item of items) {
        const variant = await ProductVariant.findByPk(item.variantId, {
          include: [{ model: Product, as: 'product' }],
          transaction,
        });
        if (!variant || variant.status !== 'active') {
          const error = new Error(`Biến thể sản phẩm #${item.variantId} không hợp lệ hoặc đã ngừng bán.`);
          error.statusCode = 400;
          throw error;
        }

        const quantity = Number(item.quantity) || 1;

        // KIỂM TRA TỒN KHO SERIAL KHẢ DỤNG:
        if (banOnlineHoacOffline === 'offline' && item.serialIds && item.serialIds.length > 0) {
          // Tại quầy POS: Đã chỉ định số Seri (cho phép trạng thái 'available' hoặc 'reserved' do vừa yêu cầu kho đem ra quầy)
          const validSerials = await SerialNumber.findAll({
            where: {
              id: item.serialIds,
              variantId: variant.id,
              status: { [Op.in]: ['available', 'reserved'] },
            },
            transaction,
          });
          if (validSerials.length < item.serialIds.length) {
            const error = new Error(`Số Seri đã chọn cho mẫu "${variant.sku || variant.id}" không còn khả dụng hoặc đã được bán.`);
            error.statusCode = 400;
            throw error;
          }
        } else {
          // Đơn Online: Đếm số lượng serial 'available' thực tế trong kho
          const availableCount = await SerialNumber.count({
            where: {
              variantId: variant.id,
              status: 'available',
            },
            transaction,
          });

          if (availableCount < quantity) {
            const productName = variant.product?.name
              ? `"${variant.product.name}${variant.mauMatSo ? ' - ' + variant.mauMatSo : ''}"`
              : `Mã SKU ${variant.sku || variant.id}`;
            const error = new Error(
              availableCount <= 0
                ? `Phiên bản sản phẩm ${productName} hiện đã hết hàng trong kho. Quý khách vui lòng chọn phiên bản khác.`
                : `Phiên bản ${productName} chỉ còn ${availableCount} chiếc khả dụng trong kho (Quý khách đang yêu cầu: ${quantity} chiếc).`
            );
            error.statusCode = 400;
            throw error;
          }
        }

        const itemPrice = Number(item.price || variant.price);
        tongTienBanDau += itemPrice * quantity;

        validatedItems.push({
          variantId: variant.id,
          giaSanPhamTaiLucDo: itemPrice,
          quantity,
          serialIds: item.serialIds || (item.serialId ? [item.serialId] : []),
        });
      }
    } else if (totalAmount || tongTienBanDauParam) {
      // Đơn hàng nhanh tại quầy POS
      const defaultVariant = await ProductVariant.findOne({
        where: { status: 'active' },
        transaction,
      });
      if (!defaultVariant) {
        throw new Error('Chưa có sản phẩm nào hoạt động trong hệ thống');
      }
      tongTienBanDau = Number(totalAmount || tongTienBanDauParam || 0);
      validatedItems.push({
        variantId: defaultVariant.id,
        giaSanPhamTaiLucDo: tongTienBanDau,
        quantity: 1,
      });
    } else {
      throw new Error('Đơn hàng phải có ít nhất một sản phẩm hoặc tổng tiền hợp lệ');
    }

    let discountAmount = 0;
    let appliedVoucher = null;

    // Xử lý áp dụng Voucher nếu có
    if (voucherId) {
      appliedVoucher = await Voucher.findByPk(voucherId, {
        lock: transaction.LOCK.UPDATE,
        transaction,
      });

      if (!appliedVoucher) {
        throw new Error('Mã giảm giá không tồn tại');
      }

      if (appliedVoucher.status !== 'active') {
        throw new Error('Mã giảm giá đang tạm khóa hoặc không hoạt động');
      }

      const now = new Date();
      if (new Date(appliedVoucher.startDate) > now || new Date(appliedVoucher.endDate) < now) {
        throw new Error('Mã giảm giá đã hết hạn sử dụng');
      }

      if (appliedVoucher.applicableChannel !== 'all' && appliedVoucher.applicableChannel !== banOnlineHoacOffline) {
        throw new Error(`Mã giảm giá chỉ áp dụng cho kênh ${appliedVoucher.applicableChannel}`);
      }

      if (tongTienBanDau < Number(appliedVoucher.minOrderValue)) {
        throw new Error(`Đơn hàng tối thiểu ${Number(appliedVoucher.minOrderValue).toLocaleString('vi-VN')}₫ mới được dùng mã này`);
      }

      if (appliedVoucher.usageLimit > 0 && appliedVoucher.usedCount >= appliedVoucher.usageLimit) {
        throw new Error('Mã giảm giá đã hết lượt sử dụng chung');
      }

      // Nghiệp vụ: Chống gian lận - Mỗi khách hàng chỉ được sử dụng một mã Voucher đúng 1 lần
      if (userId) {
        // 1. Kiểm tra xem khách hàng này đã từng dùng voucher này trong đơn hàng nào trước đó chưa (loại trừ các đơn đã huỷ 'cancelled')
        const existingOrderUsage = await OrderVoucher.findOne({
          where: { voucherId: appliedVoucher.id },
          include: [
            {
              model: Order,
              as: 'order',
              where: {
                userId,
                orderStatus: { [Op.ne]: 'cancelled' },
              },
            },
          ],
          transaction,
        });

        if (existingOrderUsage) {
          throw new Error(
            `Khách hàng này đã sử dụng mã giảm giá "${appliedVoucher.code}" trong đơn hàng #${existingOrderUsage.orderId}. Mỗi khách hàng chỉ được áp dụng mã này 1 lần duy nhất.`
          );
        }

        // 2. Đối với khách hàng Online: Kiểm tra ví voucher (user_vouchers) nếu trạng thái đã là used
        const userVoucher = await UserVoucher.findOne({
          where: {
            userId,
            voucherId: appliedVoucher.id,
          },
          transaction,
        });

        if (userVoucher && userVoucher.status === 'used') {
          throw new Error(
            `Mã giảm giá "${appliedVoucher.code}" trong ví của bạn đã được sử dụng trước đó.`
          );
        }
      }

      // Kiểm tra hạng nếu có userId
      if (userId && appliedVoucher.requiredTierId) {
        const user = await User.findByPk(userId, {
          include: [{ model: MemberTier, as: 'tier' }],
          transaction,
        });
        const userTierSpending = user && user.tier ? Number(user.tier.minSpending) : 0;
        const requiredTier = await MemberTier.findByPk(appliedVoucher.requiredTierId, { transaction });
        const reqSpending = requiredTier ? Number(requiredTier.minSpending) : 0;

        if (userTierSpending < reqSpending) {
          throw new Error(`Mã giảm giá này chỉ dành riêng cho thành viên đạt hạng ${requiredTier?.name || ''}`);
        }
      }

      // Tính số tiền chiết khấu
      if (appliedVoucher.discountType === 'percent') {
        discountAmount = (tongTienBanDau * Number(appliedVoucher.discountValue)) / 100;
        if (appliedVoucher.maxDiscountAmount && Number(appliedVoucher.maxDiscountAmount) > 0) {
          discountAmount = Math.min(discountAmount, Number(appliedVoucher.maxDiscountAmount));
        }
      } else {
        discountAmount = Math.min(tongTienBanDau, Number(appliedVoucher.discountValue));
      }
      discountAmount = Math.round(discountAmount);
    }

    const finalShippingFee = Number(shippingFee) || 0;
    const tongTienDonHang = Math.max(0, tongTienBanDau - discountAmount + finalShippingFee);
    const finalOrderCode = orderCode || `ORD-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    // RÀNG BUỘC CHẶT CHẼ CA LÀM VIỆC (CASHIER SHIFT):
    // Đối với đơn hàng bán trực tiếp tại quầy Showroom (offline):
    // BẮT BUỘC phải có một ca làm việc đang mở (status: 'open').
    let resolvedShiftId = null;
    if (banOnlineHoacOffline === 'offline') {
      let openShift = null;
      if (shiftId) {
        openShift = await CashierShift.findOne({
          where: { id: Number(shiftId), status: 'open' },
          transaction,
        });
      }
      if (!openShift) {
        // Tự động tìm ca làm việc đang mở duy nhất trên hệ thống
        openShift = await CashierShift.findOne({
          where: { status: 'open' },
          transaction,
        });
      }

      if (!openShift) {
        const error = new Error(
          'Không thể lập đơn hàng tại quầy vì hiện tại không có Ca Làm Việc nào đang mở. Vui lòng mở ca trực và xác nhận quỹ két trước khi bán hàng.'
        );
        error.statusCode = 400;
        throw error;
      }

      resolvedShiftId = openShift.id;
    } else {
      // Đơn hàng online: Không bắt buộc ca showroom trực tiếp
      resolvedShiftId = shiftId ? Number(shiftId) : null;
    }

    // Xác định hình thức thanh toán (Hỗ trợ split / mixed payment)
    let finalPaymentMethod = paymentMethod;
    if (payments && Array.isArray(payments) && payments.length > 0) {
      finalPaymentMethod = payments.length > 1 ? 'mixed' : payments[0].method;
    }

    const resolvedPaymentStatus = paymentStatus || (finalPaymentMethod === 'cash' || finalPaymentMethod === 'mixed' ? 'paid' : 'unpaid');

    // Xử lý liên kết địa chỉ & tạo bản ghi UserAddress nếu khách hàng nhập địa chỉ mới
    let resolvedUserAddressId = userAddressId ? Number(userAddressId) : null;
    if (resolvedUserAddressId) {
      const existingAddr = await UserAddress.findByPk(resolvedUserAddressId, { transaction });
      if (!existingAddr) {
        resolvedUserAddressId = null;
      }
    }

    if (!resolvedUserAddressId && userId) {
      if (bodyShippingAddress || bodyReceiverName || checkPhone) {
        try {
          const newAddr = await UserAddress.create(
            {
              userId,
              receiverName: bodyReceiverName || 'Khách Hàng',
              phone: checkPhone || '0964694715',
              address: typeof bodyShippingAddress === 'string' ? bodyShippingAddress : (bodyShippingAddress?.address || 'Showroom BRU WATCH'),
              isDefault: false,
            },
            { transaction }
          );
          resolvedUserAddressId = newAddr.id;
        } catch (addrErr) {
          console.warn('[CreateOrder UserAddress Warning]', addrErr?.message);
        }
      } else {
        const defaultUserAddr = await UserAddress.findOne({
          where: { userId },
          order: [['isDefault', 'DESC'], ['id', 'DESC']],
          transaction,
        });
        if (defaultUserAddr) {
          resolvedUserAddressId = defaultUserAddr.id;
        }
      }
    }

    // Đóng băng địa chỉ giao hàng lúc đặt đơn (dưới dạng JSON object chuẩn)
    let shippingSnapshot = null;
    if (bodyShippingAddress || bodyReceiverName || checkPhone) {
      const detailedAddress = typeof bodyShippingAddress === 'object'
        ? (bodyShippingAddress.address || '')
        : (bodyShippingAddress || 'Showroom BRU WATCH');

      shippingSnapshot = {
        receiverName: bodyReceiverName || (typeof bodyShippingAddress === 'object' ? bodyShippingAddress.receiverName : '') || 'Khách Hàng',
        phone: checkPhone || (typeof bodyShippingAddress === 'object' ? bodyShippingAddress.phone : '') || '0964694715',
        address: detailedAddress,
      };
    } else if (resolvedUserAddressId) {
      const addrObj = await UserAddress.findByPk(resolvedUserAddressId, { transaction });
      if (addrObj) {
        shippingSnapshot = {
          receiverName: addrObj.receiverName,
          phone: addrObj.phone,
          address: addrObj.address,
        };
      }
    }

    const order = await Order.create(
      {
        orderCode: finalOrderCode,
        banOnlineHoacOffline,
        userId,
        userAddressId: resolvedUserAddressId,
        shippingAddressSnapshot: shippingSnapshot,
        saleStaffId,
        shiftId: resolvedShiftId,
        tongTienBanDau,
        tongTienDonHang,
        paymentMethod: finalPaymentMethod,
        paymentStatus: resolvedPaymentStatus,
        orderStatus,
      },
      { transaction }
    );

    // Tạo các chi tiết đơn hàng & gán Serial / Tạo thẻ bảo hành điện tử
    for (const item of validatedItems) {
      const createdItem = await OrderItem.create(
        {
          orderId: order.id,
          variantId: item.variantId,
          giaSanPhamTaiLucDo: item.giaSanPhamTaiLucDo,
          quantity: item.quantity,
        },
        { transaction }
      );

      // Nếu có danh sách Serial được chọn tại quầy POS:
      if (item.serialIds && Array.isArray(item.serialIds) && item.serialIds.length > 0) {
        for (const sId of item.serialIds) {
          const serial = await SerialNumber.findByPk(sId, {
            include: [
              {
                model: ProductVariant,
                as: 'variant',
                include: [{ model: Product, as: 'product' }],
              },
            ],
            transaction,
          });

          if (serial) {
            await OrderItemSerial.create(
              {
                orderItemId: createdItem.id,
                serialNumberId: serial.id,
                serialNumberSnapshot: serial.serialNumber,
                warehouseStaffId: serial.warehouseConfirmedById || null,
                handoverToSaleAt: serial.warehouseConfirmedAt || new Date(),
                saleConfirmedReceived: true,
                saleConfirmedByAdminId: saleStaffId,
                saleConfirmedAt: new Date(),
                itemStatus: 'normal',
              },
              { transaction }
            );

            serial.status = 'sold';
            serial.location = 'showroom';
            serial.note = `[ĐÃ BÁN TẠI QUẦY] Đơn hàng #${order.orderCode} - Thu ngân #${saleStaffId || 'POS'}`;
            await serial.save({ transaction });

            // Tự động tạo và kích hoạt Thẻ Bảo Hành Điện Tử cho tài khoản khách hàng ngay khi thanh toán tại quầy
            if (userId) {
              const prod = serial.variant?.product;
              const warrantyMonths = prod?.warrantyMonths || 60;
              const startDate = new Date();
              const endDate = new Date(startDate.getTime() + warrantyMonths * 30 * 24 * 60 * 60 * 1000);
              const cardCode = `WRT-${serial.serialNumber}-${Math.floor(1000 + Math.random() * 9000)}`;

              await Warranty.create(
                {
                  serialNumberId: serial.id,
                  userId,
                  orderId: order.id,
                  cardCode,
                  startDate,
                  ngayHetBaoHanh: endDate,
                  status: 'active', // Tự động active luôn ngay khi thanh toán thành công tại quầy
                  activatedAt: new Date(),
                },
                { transaction }
              );
            }
          }
        }
      }
      // Đơn hàng Online: Tự động gắp số Seri khả dụng theo cơ chế FIFO (nhập trước xuất trước) & giữ chỗ (reserved)
      else if (banOnlineHoacOffline === 'online') {
        const availableSerials = await SerialNumber.findAll({
          where: {
            variantId: item.variantId,
            status: 'available',
          },
          order: [['createdAt', 'ASC']],
          limit: item.quantity,
          transaction,
        });

        for (const serial of availableSerials) {
          await OrderItemSerial.create(
            {
              orderItemId: createdItem.id,
              serialNumberId: serial.id,
              serialNumberSnapshot: serial.serialNumber,
              warehouseStaffId: null,
              handoverToSaleAt: null,
              saleConfirmedReceived: false,
              itemStatus: 'normal',
            },
            { transaction }
          );

          serial.status = 'reserved';
          serial.note = `[GIỮ CHỖ ONLINE FIFO] Đơn #${order.orderCode} - Chờ thủ kho đối chiếu nắp lưng`;
          await serial.save({ transaction });
        }
      }
    }

    // Nếu có mã giảm giá được áp dụng: ghi order_vouchers, tăng used_count, cập nhật user_vouchers
    if (appliedVoucher && discountAmount > 0) {
      await OrderVoucher.create(
        {
          orderId: order.id,
          voucherId: appliedVoucher.id,
          discountAmount,
        },
        { transaction }
      );

      appliedVoucher.usedCount = (appliedVoucher.usedCount || 0) + 1;
      await appliedVoucher.save({ transaction });

      if (userId) {
        const userVoucher = await UserVoucher.findOne({
          where: {
            userId,
            voucherId: appliedVoucher.id,
            status: 'saved',
          },
          transaction,
        });

        if (userVoucher) {
          userVoucher.status = 'used';
          userVoucher.usedAt = new Date();
          await userVoucher.save({ transaction });
        }
      }
    }

    // Ghi nhận dòng tiền thanh toán (Hỗ trợ Thanh toán hỗn hợp: 10tr Tiền mặt + 2tr Chuyển khoản)
    if (resolvedPaymentStatus === 'paid') {
      if (payments && Array.isArray(payments) && payments.length > 0) {
        for (const p of payments) {
          await PaymentTransaction.create(
            {
              orderId: order.id,
              shiftId: resolvedShiftId,
              processedByAdminId: saleStaffId,
              transactionType: 'in',
              paymentMethod: p.method,
              amount: Number(p.amount),
              referenceCode: p.referenceCode || null,
              note: p.note || `Thanh toán ${p.method} cho đơn hàng ${order.orderCode}`,
            },
            { transaction }
          );
        }
      } else {
        // Mặc định tạo 1 bản ghi payment_transaction theo finalPaymentMethod
        const methodForRecord = finalPaymentMethod === 'mixed' ? 'cash' : finalPaymentMethod;
        await PaymentTransaction.create(
          {
            orderId: order.id,
            shiftId: resolvedShiftId,
            processedByAdminId: saleStaffId,
            transactionType: 'in',
            paymentMethod: methodForRecord,
            amount: tongTienDonHang,
            note: `Thanh toán trọn gói cho đơn hàng ${order.orderCode}`,
          },
          { transaction }
        );
      }
    }

    // Nếu đơn hàng ngay lúc tạo đã là 'completed' (như đơn POS tại quầy thanh toán xong)
    if (order.orderStatus === 'completed' && order.userId) {
      await checkAndRankUpUser(order.userId, order.tongTienDonHang, transaction);
    }

    await transaction.commit();

    const savedOrder = await getOrderById(order.id);

    // 1. Tạo link thanh toán VNPay nếu khách chọn phương thức vnpay
    let paymentUrl = null;
    if (finalPaymentMethod === 'vnpay' && resolvedPaymentStatus !== 'paid') {
      try {
        paymentUrl = vnpayService.createPaymentUrl({
          orderId: order.id,
          amount: order.tongTienDonHang,
          orderInfo: `Thanh toan don hang ${order.orderCode} tai ChronoLuxe`,
          ipAddr,
        });
      } catch (err) {
        console.warn('[VNPay Service Warning]:', err.message);
      }
    }

    // 2. Gửi email xác nhận đơn hàng không đồng bộ (an toàn tuyệt đối)
    try {
      if (savedOrder && savedOrder.user?.email) {
        emailService.sendOrderConfirmationEmail(savedOrder).catch((err) => {
          console.warn('[Email Warning]:', err.message);
        });
      }
    } catch (err) {
      console.warn('[Email Warning]:', err.message);
    }

    return {
      order: savedOrder,
      paymentUrl,
    };
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
};

/**
 * Tự động gắp số Seri khả dụng trong tủ Vault theo cơ chế FIFO (nhập trước xuất trước)
 * và giữ chỗ (reserved) cho các sản phẩm trong đơn hàng online chưa có Seri
 */
export const allocateSerialsForOrder = async (orderId) => {
  try {
    const order = await Order.findByPk(orderId, {
      include: [
        {
          model: OrderItem,
          as: 'items',
          include: [{ model: SerialNumber, as: 'serials' }],
        },
      ],
    });

    if (!order || ['cancelled', 'completed', 'delivered'].includes(order.orderStatus)) return;

    for (const item of order.items || []) {
      const currentSerialsCount = (item.serials || []).length;
      const needed = (item.quantity || 1) - currentSerialsCount;
      if (needed > 0) {
        const availableSerials = await SerialNumber.findAll({
          where: {
            variantId: item.variantId,
            status: 'available',
          },
          order: [['createdAt', 'ASC']],
          limit: needed,
        });

        for (const serial of availableSerials) {
          await OrderItemSerial.create({
            orderItemId: item.id,
            serialNumberId: serial.id,
            serialNumberSnapshot: serial.serialNumber,
            warehouseStaffId: null,
            handoverToSaleAt: null,
            saleConfirmedReceived: false,
            itemStatus: 'normal',
          });

          serial.status = 'reserved';
          serial.note = `[GIỮ CHỖ ONLINE FIFO] Đơn #${order.orderCode} - Chờ thủ kho đối chiếu nắp lưng`;
          await serial.save();
        }
      }
    }
  } catch (err) {
    console.error(`[Allocate Serials Error] Đơn #${orderId}:`, err);
  }
};

export const getOrders = async (query = {}, reqUser = null) => {
  const {
    page = 1,
    limit = 20,
    status,
    paymentStatus,
    banOnlineHoacOffline,
    search,
    shiftId,
  } = query;

  const where = {};

  // BẢO MẬT ĐA NGƯỜI DÙNG: Khách hàng chỉ xem được đơn hàng của chính tài khoản mình
  const isStaffOrAdmin = reqUser && (
    reqUser.userType === 'admin' ||
    reqUser.role === 'admin' ||
    reqUser.role === 'staff' ||
    Boolean(reqUser.position)
  );

  if (!isStaffOrAdmin) {
    if (reqUser && reqUser.id) {
      where.userId = reqUser.id;
    } else {
      return {
        orders: [],
        pagination: {
          total: 0,
          page: Number(page),
          limit: Number(limit),
          totalPages: 0,
        },
      };
    }
  }

  if (status) {
    where.orderStatus = status;
  }

  if (paymentStatus) {
    where.paymentStatus = paymentStatus;
  }

  if (banOnlineHoacOffline) {
    where.banOnlineHoacOffline = banOnlineHoacOffline;
  }

  if (shiftId) {
    where.shiftId = shiftId;
  }

  if (search) {
    where.orderCode = { [Op.like]: `%${search}%` };
  }

  const offset = (Number(page) - 1) * Number(limit);

  const { count, rows } = await Order.findAndCountAll({
    where,
    limit: Number(limit),
    offset: Number(offset),
    order: [['id', 'DESC']],
    include: [
      {
        model: User,
        as: 'user',
        attributes: ['id', 'name', 'email', 'phone', 'tierId', 'totalSpending'],
        include: [{ model: MemberTier, as: 'tier' }],
      },
      {
        model: UserAddress,
        as: 'address',
      },
      {
        model: OrderItem,
        as: 'items',
        include: [
          {
            model: ProductVariant,
            as: 'variant',
            include: [
              {
                model: Product,
                as: 'product',
                attributes: ['id', 'name', 'slug', 'imageUrl'],
              },
            ],
          },
          {
            model: SerialNumber,
            as: 'serials',
            attributes: ['id', 'serialNumber', 'status', 'location'],
          },
        ],
      },
      {
        model: OrderVoucher,
        as: 'orderVouchers',
        include: [
          {
            model: Voucher,
            as: 'voucher',
            attributes: ['id', 'code', 'discountType', 'discountValue', 'applicableChannel'],
          },
        ],
      },
      {
        model: PaymentTransaction,
        as: 'paymentTransactions',
      },
      {
        model: Shipment,
        as: 'shipment',
      },
      {
        model: Warranty,
        as: 'warranties',
      },
    ],
  });

  // Tự động kiểm tra và liên kết địa chỉ cho các đơn hàng chưa có userAddressId
  for (const ord of rows) {
    if (!ord.userAddressId && ord.userId) {
      const uAddr = await UserAddress.findOne({
        where: { userId: ord.userId },
        order: [['isDefault', 'DESC'], ['id', 'DESC']],
      });
      if (uAddr) {
        ord.userAddressId = uAddr.id;
        if (!ord.shippingAddressSnapshot) {
          ord.shippingAddressSnapshot = {
            receiverName: uAddr.receiverName,
            phone: uAddr.phone,
            address: uAddr.address,
          };
        }
        await ord.save();
        ord.address = uAddr;
      }
    }
  }

  return {
    orders: rows,
    pagination: {
      totalItems: count,
      totalPages: Math.ceil(count / Number(limit)),
      currentPage: Number(page),
      limit: Number(limit),
    },
  };
};

export const getOrderById = async (orderId, reqUser = null) => {
  const where = { id: orderId };

  // Nếu có truyền thông tin người dùng (kiểm tra quyền truy cập)
  if (reqUser) {
    const isStaffOrAdmin = (
      reqUser.userType === 'admin' ||
      reqUser.role === 'admin' ||
      reqUser.role === 'staff' ||
      Boolean(reqUser.position)
    );

    // Khách hàng thông thường chỉ được xem đơn hàng của chính tài khoản mình
    if (!isStaffOrAdmin) {
      if (!reqUser.id) return null;
      where.userId = reqUser.id;
    }
  }

  const order = await Order.findOne({
    where,
    include: [
      {
        model: User,
        as: 'user',
        attributes: ['id', 'name', 'email', 'phone', 'tierId', 'totalSpending'],
        include: [{ model: MemberTier, as: 'tier' }],
      },
      {
        model: UserAddress,
        as: 'address',
      },
      {
        model: Admin,
        as: 'saleStaff',
        attributes: ['id', 'staffCode', 'name', 'email'],
      },
      {
        model: OrderItem,
        as: 'items',
        include: [
          {
            model: ProductVariant,
            as: 'variant',
            include: [
              {
                model: Product,
                as: 'product',
                attributes: ['id', 'name', 'slug', 'imageUrl'],
              },
            ],
          },
          {
            model: SerialNumber,
            as: 'serials',
            attributes: ['id', 'serialNumber', 'status', 'location'],
          },
        ],
      },
      {
        model: OrderVoucher,
        as: 'orderVouchers',
        include: [
          {
            model: Voucher,
            as: 'voucher',
            attributes: ['id', 'code', 'discountType', 'discountValue', 'applicableChannel'],
          },
        ],
      },
      {
        model: PaymentTransaction,
        as: 'paymentTransactions',
      },
      {
        model: Shipment,
        as: 'shipment',
      },
      {
        model: Warranty,
        as: 'warranties',
      },
      {
        model: OrderReturn,
        as: 'returns',
      },
    ],
  });

  // Tự động liên kết địa chỉ cho các đơn hàng chưa có userAddressId nếu user có sẵn địa chỉ
  if (order && !order.userAddressId && order.userId) {
    const userAddr = await UserAddress.findOne({
      where: { userId: order.userId },
      order: [['isDefault', 'DESC'], ['id', 'DESC']],
    });
    if (userAddr) {
      order.userAddressId = userAddr.id;
      if (!order.shippingAddressSnapshot) {
        order.shippingAddressSnapshot = {
          receiverName: userAddr.receiverName,
          phone: userAddr.phone,
          address: userAddr.address,
        };
      }
      await order.save();
      order.address = userAddr;
    }
  }

  // Tự động kiểm tra và gán số Seri giữ chỗ cho các đơn hàng chưa có Seri
  if (order && ['pending', 'confirmed', 'packing'].includes(order.orderStatus)) {
    let hasMissingSerial = false;
    for (const item of order.items || []) {
      if (!item.serials || item.serials.length < (item.quantity || 1)) {
        hasMissingSerial = true;
        break;
      }
    }
    if (hasMissingSerial) {
      await allocateSerialsForOrder(order.id);
      return await Order.findOne({
        where,
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'name', 'email', 'phone', 'tierId', 'totalSpending'],
            include: [{ model: MemberTier, as: 'tier' }],
          },
          {
            model: UserAddress,
            as: 'address',
          },
          {
            model: Admin,
            as: 'saleStaff',
            attributes: ['id', 'staffCode', 'name', 'email'],
          },
          {
            model: OrderItem,
            as: 'items',
            include: [
              {
                model: ProductVariant,
                as: 'variant',
                include: [
                  {
                    model: Product,
                    as: 'product',
                    attributes: ['id', 'name', 'slug', 'imageUrl'],
                  },
                ],
              },
              {
                model: SerialNumber,
                as: 'serials',
                attributes: ['id', 'serialNumber', 'status', 'location'],
              },
            ],
          },
          {
            model: OrderVoucher,
            as: 'orderVouchers',
            include: [
              {
                model: Voucher,
                as: 'voucher',
                attributes: ['id', 'code', 'discountType', 'discountValue', 'applicableChannel'],
              },
            ],
          },
          {
            model: PaymentTransaction,
            as: 'paymentTransactions',
          },
          {
            model: Shipment,
            as: 'shipment',
          },
          {
            model: Warranty,
            as: 'warranties',
          },
          {
            model: OrderReturn,
            as: 'returns',
          },
        ],
      });
    }
  }

  return order;
};

export const updateOrderStatus = async (orderId, { orderStatus, paymentStatus }, reqUser = null) => {
  const order = await Order.findByPk(orderId);
  if (!order) return null;

  // PHÂN QUYỀN DUYỆT ĐƠN: Thủ kho KHÔNG được duyệt đơn tiếp nhận (confirmed)
  if (orderStatus === 'confirmed' && reqUser?.position === 'warehouse') {
    const error = new Error('Nhân viên kho không có thẩm quyền duyệt đơn. Vui lòng để Quản lý hoặc Thu ngân/Sales duyệt tiếp nhận.');
    error.statusCode = 403;
    throw error;
  }

  const previousStatus = order.orderStatus;

  if (orderStatus) {
    order.orderStatus = orderStatus;
    // Ghi lại ID của nhân viên duyệt đơn (Quản lý hoặc Thu ngân/Sales)
    if (orderStatus === 'confirmed' && reqUser?.id) {
      if (!order.saleStaffId) order.saleStaffId = reqUser.id;
    }
  }
  if (paymentStatus) order.paymentStatus = paymentStatus;

  await order.save();

  // Luồng 5: Kích hoạt thăng hạng khi trạng thái chuyển sang 'completed'
  if (orderStatus === 'completed' && previousStatus !== 'completed' && order.userId) {
    try {
      await checkAndRankUpUser(order.userId, order.tongTienDonHang);
    } catch (crmErr) {
      console.error('[CRM Rank-up Error]', crmErr);
    }
  }

  // Luồng 6: Tự động kích hoạt thẻ bảo hành điện tử chính hãng khi đơn hàng bàn giao hoàn tất (completed)
  if (orderStatus === 'completed' && previousStatus !== 'completed') {
    try {
      await autoActivateOrderWarranties(order.id);
    } catch (wrtErr) {
      console.error('[Warranty Auto-Activation Error]', wrtErr);
    }
  }

  // Luồng 4: Kích hoạt hoàn mã khi trạng thái chuyển sang 'cancelled'
  if (orderStatus === 'cancelled' && previousStatus !== 'cancelled') {
    try {
      await refundOrderVouchers(order.id);
    } catch (refundErr) {
      console.error('[Voucher Refund Error]', refundErr);
    }
  }

  return await getOrderById(order.id, reqUser);
};

export const createOrderReturn = async ({
  orderId,
  oldSerialNumberId,
  newSerialNumberId,
  reason,
  phanTramKhauTru = 20.0,
  returnType = 'exchange',
}) => {
  const order = await Order.findByPk(orderId);
  if (!order) {
    const error = new Error('Đơn hàng không tồn tại');
    error.statusCode = 404;
    throw error;
  }

  const orderReturn = await OrderReturn.create({
    orderId,
    oldSerialNumberId,
    newSerialNumberId,
    reason,
    phanTramKhauTru,
    returnType,
    status: 'pending',
  });

  return orderReturn;
};

export const createOrUpdateShipment = async (orderId, shipmentData) => {
  const [shipment] = await Shipment.upsert({
    ...shipmentData,
    orderId,
  });
  return shipment;
};

export const retryOrderPayment = async (orderId, { paymentMethod, ipAddr = '127.0.0.1' }, reqUser = null) => {
  const order = await getOrderById(orderId, reqUser);
  if (!order) {
    const error = new Error(`Không tìm thấy đơn hàng ID '${orderId}'`);
    error.statusCode = 404;
    throw error;
  }
  if (order.paymentStatus === 'paid') {
    const error = new Error('Đơn hàng đã được thanh toán thành công, không thể thanh toán lại');
    error.statusCode = 400;
    throw error;
  }

  const chosenMethod = paymentMethod || order.paymentMethod;
  if (chosenMethod !== order.paymentMethod) {
    order.paymentMethod = chosenMethod;
    await order.save();
  }

  let paymentUrl = null;
  if (chosenMethod === 'vnpay') {
    paymentUrl = vnpayService.createPaymentUrl({
      orderId: order.id,
      amount: order.tongTienDonHang,
      orderInfo: `Thanh toan lai don hang luxury ${order.orderCode}`,
      ipAddr,
    });
  }

  return {
    order,
    paymentMethod: chosenMethod,
    paymentUrl,
  };
};

export const cancelOrder = async (orderId, { reason = '' } = {}, reqUser = null) => {
  const where = { id: orderId };
  const isStaffOrAdmin = reqUser && (
    reqUser.userType === 'admin' ||
    reqUser.role === 'admin' ||
    reqUser.role === 'staff' ||
    Boolean(reqUser.position)
  );

  if (!isStaffOrAdmin) {
    if (!reqUser || !reqUser.id) {
      const error = new Error('Không tìm thấy đơn hàng hoặc Quý khách không có quyền hủy đơn này');
      error.statusCode = 404;
      throw error;
    }
    where.userId = reqUser.id;
  }

  const order = await Order.findOne({ where });
  if (!order) {
    const error = new Error('Không tìm thấy đơn hàng hoặc Quý khách không có quyền hủy đơn này');
    error.statusCode = 404;
    throw error;
  }

  if (order.orderStatus !== 'pending') {
    const error = new Error(
      `Không thể hủy đơn hàng này vì đơn đã được chuyển sang trạng thái '${order.orderStatus}'. Vui lòng liên hệ Hotline Concierge để được hỗ trợ.`
    );
    error.statusCode = 400;
    throw error;
  }

  order.orderStatus = 'cancelled';
  await order.save();

  // Cập nhật shipment status sang cancelled nếu có
  await Shipment.update({ status: 'cancelled' }, { where: { orderId: order.id } });

  // Giải phóng số Seri đang giữ chỗ (reserved) nếu đơn hàng bị hủy
  const cancelledItems = await OrderItem.findAll({
    where: { orderId: order.id },
    include: [{ model: SerialNumber, as: 'serials' }],
  });
  for (const itm of cancelledItems) {
    for (const s of itm.serials || []) {
      if (s.status === 'reserved') {
        s.status = 'available';
        s.note = `[GIẢI PHÓNG HÀNG] Đơn #${order.orderCode} bị hủy`;
        await s.save();
      }
    }
  }

  return order;
};

/**
 * Tự động kích hoạt thẻ bảo hành điện tử chính hãng khi đơn hàng bàn giao hoàn tất (completed)
 */
export const autoActivateOrderWarranties = async (orderId) => {
  const order = await Order.findByPk(orderId, {
    include: [
      {
        model: OrderItem,
        as: 'items',
        include: [
          {
            model: ProductVariant,
            as: 'variant',
            include: [{ model: Product, as: 'product' }],
          },
          {
            model: SerialNumber,
            as: 'serials',
            through: { attributes: [] },
          },
        ],
      },
      { model: User, as: 'user' },
    ],
  });

  if (!order) return [];

  const activatedWarranties = [];

  for (const item of order.items || []) {
    const prod = item.variant?.product;
    const warrantyMonths = prod?.warrantyMonths || 60; // 5 năm bảo hành chính hãng BRU_WATCH
    const startDate = new Date();
    const endDate = new Date(startDate.getTime() + warrantyMonths * 30 * 24 * 60 * 60 * 1000);

    for (const serial of item.serials || []) {
      let warranty = await Warranty.findOne({
        where: {
          serialNumberId: serial.id,
          orderId: order.id,
        },
      });

      if (!warranty) {
        warranty = await Warranty.create({
          serialNumberId: serial.id,
          userId: order.userId || null,
          orderId: order.id,
          cardCode: `WRT-${serial.serialNumber}-${Math.floor(1000 + Math.random() * 9000)}`,
          startDate,
          ngayHetBaoHanh: endDate,
          status: 'active',
          activatedAt: new Date(),
        });
      } else {
        warranty.status = 'active';
        warranty.startDate = startDate;
        warranty.ngayHetBaoHanh = endDate;
        warranty.activatedAt = new Date();
        await warranty.save();
      }

      activatedWarranties.push(warranty);
    }
  }

  return activatedWarranties;
};

/**
 * Kho đóng gói đơn hàng & gán số Seri thực tế kiểm định niêm phong
 */
export const warehousePackOrder = async (orderId, { itemSerials }, warehouseStaffId = null) => {
  const order = await Order.findByPk(orderId, {
    include: [
      {
        model: OrderItem,
        as: 'items',
        include: [{ model: ProductVariant, as: 'variant', include: [{ model: Product, as: 'product' }] }],
      },
    ],
  });

  if (!order) {
    const error = new Error(`Không tìm thấy đơn hàng ID '${orderId}'`);
    error.statusCode = 404;
    throw error;
  }

  if (!Array.isArray(itemSerials) || itemSerials.length === 0) {
    const error = new Error('Vui lòng chọn mã số Serial đồng hồ để đóng gói');
    error.statusCode = 400;
    throw error;
  }

  for (const { orderItemId, serialId } of itemSerials) {
    const orderItem = order.items?.find((i) => i.id === Number(orderItemId));
    if (!orderItem) continue;

    const serial = await SerialNumber.findByPk(serialId);
    if (!serial) {
      const error = new Error(`Không tìm thấy số Serial ID '${serialId}'`);
      error.statusCode = 404;
      throw error;
    }

    if (serial.status !== 'available' && serial.status !== 'sold' && serial.status !== 'reserved') {
      const error = new Error(`Số Serial ${serial.serialNumber} không ở trạng thái sẵn sàng để xuất kho`);
      error.statusCode = 400;
      throw error;
    }

    // Nếu trước đó món hàng này đang được gán giữ chỗ (reserved) cho số Seri khác, giải phóng số Seri cũ
    const existingSerials = await OrderItemSerial.findAll({
      where: { orderItemId: orderItem.id },
    });
    for (const es of existingSerials) {
      if (es.serialNumberId !== serial.id) {
        const oldSerial = await SerialNumber.findByPk(es.serialNumberId);
        if (oldSerial && oldSerial.status === 'reserved') {
          oldSerial.status = 'available';
          oldSerial.note = `[HỦY GIỮ CHỖ] Đổi sang Seri #${serial.serialNumber} cho đơn #${order.orderCode}`;
          await oldSerial.save();
        }
        await es.destroy();
      }
    }

    // Gắn vào OrderItemSerial hoặc cập nhật
    const [itemSerial] = await OrderItemSerial.findOrCreate({
      where: {
        orderItemId: orderItem.id,
        serialNumberId: serial.id,
      },
      defaults: {
        orderItemId: orderItem.id,
        serialNumberId: serial.id,
        serialNumberSnapshot: serial.serialNumber,
        warehouseStaffId,
        handoverToSaleAt: new Date(),
        saleConfirmedReceived: true,
        itemStatus: 'normal',
      },
    });

    itemSerial.warehouseStaffId = warehouseStaffId;
    itemSerial.handoverToSaleAt = new Date();
    itemSerial.saleConfirmedReceived = true;
    await itemSerial.save();

    // Cập nhật trạng thái Serial
    serial.status = 'sold';
    serial.location = 'warehouse';
    serial.warehouseConfirmedById = warehouseStaffId;
    serial.warehouseConfirmedAt = new Date();
    serial.note = `[ĐÃ ĐÓNG GÓI NIÊM PHONG XUẤT KHO] Đơn #${order.orderCode} - Thủ kho #${warehouseStaffId || 'Vault'}`;
    await serial.save();

    // Tạo sẵn thẻ bảo hành ở trạng thái pending_activation (sẽ tự active khi giao hàng thành công)
    if (order.userId) {
      const prod = orderItem.variant?.product;
      const warrantyMonths = prod?.warrantyMonths || 60;
      const startDate = new Date();
      const endDate = new Date(startDate.getTime() + warrantyMonths * 30 * 24 * 60 * 60 * 1000);
      const cardCode = `WRT-${serial.serialNumber}-${Math.floor(1000 + Math.random() * 9000)}`;

      await Warranty.findOrCreate({
        where: {
          serialNumberId: serial.id,
          orderId: order.id,
        },
        defaults: {
          serialNumberId: serial.id,
          userId: order.userId,
          orderId: order.id,
          cardCode,
          startDate,
          ngayHetBaoHanh: endDate,
          status: 'pending_activation',
        },
      });
    }
  }

  // Cập nhật trạng thái đơn hàng là packing
  order.orderStatus = 'packing';
  await order.save();

  return await getOrderById(order.id);
};

/**
 * Kho bấm "Xuất Sang GHN Express" (Tự động lấy thông tin địa chỉ & tiền COD đẩy sang GHN API)
 */
export const dispatchOrderToGHN = async (orderId, warehouseStaffId = null, approvedByAdminId = null) => {
  const order = await Order.findByPk(orderId, {
    include: [
      {
        model: OrderItem,
        as: 'items',
        include: [
          {
            model: SerialNumber,
            as: 'serials',
            through: { attributes: [] },
          },
        ],
      },
      { model: UserAddress, as: 'address' },
      { model: User, as: 'user' },
      { model: Shipment, as: 'shipment' },
    ],
  });

  if (!order) {
    const error = new Error(`Không tìm thấy đơn hàng ID '${orderId}'`);
    error.statusCode = 404;
    throw error;
  }

  // Kiểm tra số serial đã được gắn đủ cho các món hàng và ĐÃ ĐƯỢC THỦ KHO XÁC NHẬN CHƯA (status === 'sold')
  let totalRequiredQty = 0;
  let totalConfirmedSerials = 0;
  for (const item of order.items || []) {
    totalRequiredQty += item.quantity || 1;
    const confirmedList = (item.serials || []).filter(
      (s) => s.status === 'sold'
    );
    totalConfirmedSerials += confirmedList.length;
  }

  if (totalConfirmedSerials < totalRequiredQty) {
    const error = new Error(
      `Đơn hàng chưa được thủ kho kiểm tra & xác nhận đúng số Seri máy (${totalConfirmedSerials}/${totalRequiredQty}). Vui lòng bấm "Xác Nhận Đúng Seri" trước khi xuất sang bưu cục GHN.`
    );
    error.statusCode = 400;
    throw error;
  }

  // Lấy thông tin người nhận (Ưu tiên: UserAddress -> shippingAddressSnapshot -> Địa chỉ user gần nhất -> Showroom)
  let receiverName = order.address?.receiverName;
  let phone = order.address?.phone;
  let address = order.address?.address;

  if (order.shippingAddressSnapshot) {
    let snap = order.shippingAddressSnapshot;
    if (typeof snap === 'string') {
      try {
        snap = JSON.parse(snap);
      } catch {}
    }
    if (typeof snap === 'object' && snap !== null) {
      if (!receiverName) receiverName = snap.receiverName;
      if (!phone) phone = snap.phone;
      if (!address) address = snap.address;
    } else if (typeof snap === 'string') {
      if (!address) address = snap;
    }
  }

  if ((!address || !receiverName || !phone) && order.userId) {
    const userDefaultAddr = await UserAddress.findOne({
      where: { userId: order.userId },
      order: [['isDefault', 'DESC'], ['id', 'DESC']],
    });
    if (userDefaultAddr) {
      if (!receiverName) receiverName = userDefaultAddr.receiverName;
      if (!phone) phone = userDefaultAddr.phone;
      if (!address) address = userDefaultAddr.address;
      if (!order.userAddressId) {
        order.userAddressId = userDefaultAddr.id;
        order.shippingAddressSnapshot = {
          receiverName: userDefaultAddr.receiverName,
          phone: userDefaultAddr.phone,
          address: userDefaultAddr.address,
        };
        await order.save();
      }
    }
  }

  receiverName = receiverName || order.user?.name || 'Khách Hàng Luxury';
  phone = phone || order.user?.phone || '0964694715';
  address = address || 'Showroom Tràng Tiền Plaza, Hà Nội';

  // Tính tiền thu hộ COD
  const isCod = order.paymentMethod === 'cod' && order.paymentStatus !== 'paid';
  const codAmount = isCod ? Number(order.tongTienDonHang) : 0;

  // Xác định nhân viên kho đóng gói & admin duyệt lệnh xuất
  let resolvedWarehouseStaffId = warehouseStaffId;
  if (!resolvedWarehouseStaffId) {
    for (const item of order.items || []) {
      for (const s of item.serials || []) {
        if (s.OrderItemSerial?.warehouseStaffId) {
          resolvedWarehouseStaffId = s.OrderItemSerial.warehouseStaffId;
          break;
        }
      }
    }
  }
  if (!resolvedWarehouseStaffId) {
    const warehouseAdmin = await Admin.findOne({ where: { position: 'warehouse' } });
    resolvedWarehouseStaffId = warehouseAdmin?.id || 15;
  }

  const resolvedApprovedByAdminId = approvedByAdminId || order.saleStaffId || 1;

  // Gọi ghnService.createGHNOrder để tự động chuẩn hóa địa chỉ và đẩy sang GHN
  const ghnResult = await ghnService.createGHNOrder({
    orderId: order.id,
    orderCode: order.orderCode,
    address,
    receiverName,
    phone,
    codAmount,
    shippingFee: 32000,
    note: `[BRU_WATCH KẸP CHÌ NIÊM PHONG] Đồng hồ Thụy Sĩ bảo hiểm 100% - Đơn #${order.orderCode}`,
    warehouseStaffId: resolvedWarehouseStaffId,
    approvedByAdminId: resolvedApprovedByAdminId,
  });

  // Cập nhật trạng thái đơn sang shipping
  order.orderStatus = 'shipping';
  await order.save();

  return {
    order: await getOrderById(order.id),
    shipment: ghnResult.shipment,
    trackingCode: ghnResult.trackingCode,
  };
};

export default {
  createOrder,
  getOrders,
  getOrderById,
  updateOrderStatus,
  createOrderReturn,
  createOrUpdateShipment,
  retryOrderPayment,
  cancelOrder,
  autoActivateOrderWarranties,
  warehousePackOrder,
  dispatchOrderToGHN,
};
