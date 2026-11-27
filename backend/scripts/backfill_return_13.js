import { sequelize } from '../src/config/database.js';
import {
  OrderReturn,
  Order,
  OrderItem,
  OrderItemSerial,
  SerialNumber,
  ProductVariant,
  Warranty,
} from '../src/models/index.js';
import { getEligibleSerialsForOrder } from '../src/services/orderReturn.service.js';

async function backfillAndVerify() {
  try {
    console.log('Connecting to database...');
    await sequelize.authenticate();
    console.log('Database connected.');

    // 1. Check Return #13
    const return13 = await OrderReturn.findByPk(13, {
      include: [
        { model: Order, as: 'order' },
        { model: SerialNumber, as: 'newSerial', include: [{ model: ProductVariant, as: 'variant' }] },
      ],
    });

    if (!return13) {
      console.log('Return #13 not found.');
      process.exit(0);
    }

    console.log(`Found Return #13: oldSerial=${return13.oldSerialNumberId}, newSerial=${return13.newSerialNumberId}, exchangeOrderId=${return13.exchangeOrderId}`);

    // Update new_serial_number_ids if not set
    if (!return13.newSerialNumberIds && return13.newSerialNumberId) {
      return13.newSerialNumberIds = [return13.newSerialNumberId];
      await return13.save();
      console.log('Updated return13.newSerialNumberIds = [42]');
    }

    let exchangeOrder = null;
    if (return13.exchangeOrderId) {
      exchangeOrder = await Order.findByPk(return13.exchangeOrderId);
    }

    if (!exchangeOrder) {
      console.log('Creating new Order for Return #13...');
      const serial42 = return13.newSerial;
      const price = Number(serial42?.variant?.price || 6050000);

      exchangeOrder = await Order.create({
        orderCode: `ORD-EXC-13-${Date.now()}`,
        banOnlineHoacOffline: 'offline',
        userId: return13.order?.userId || 1,
        tongTienBanDau: price,
        tongTienDonHang: Number(return13.soTienBuThemNeuCan || 0) > 0 ? Number(return13.soTienBuThemNeuCan) : 0,
        paymentMethod: 'cash',
        paymentStatus: 'paid',
        orderStatus: 'completed',
        createdAt: return13.cashierHandoverAt || return13.createdAt || new Date(),
      });

      console.log(`Created Order #${exchangeOrder.id} (${exchangeOrder.orderCode})`);

      const orderItem = await OrderItem.create({
        orderId: exchangeOrder.id,
        variantId: serial42.variantId,
        giaSanPhamTaiLucDo: price,
        quantity: 1,
      });
      console.log(`Created OrderItem #${orderItem.id}`);

      const orderItemSerial = await OrderItemSerial.create({
        orderItemId: orderItem.id,
        serialNumberId: serial42.id,
        serialNumberSnapshot: serial42.serialNumber,
        saleConfirmedReceived: true,
        saleConfirmedAt: new Date(),
        itemStatus: 'normal',
      });
      console.log(`Created OrderItemSerial #${orderItemSerial.id}`);

      return13.exchangeOrderId = exchangeOrder.id;
      await return13.save();
      console.log(`Linked Return #13 exchangeOrderId = ${exchangeOrder.id}`);

      // Update warranty
      const [wUpdated] = await Warranty.update(
        { orderId: exchangeOrder.id },
        { where: { serialNumberId: serial42.id, status: 'active' } }
      );
      console.log(`Updated ${wUpdated} warranty record(s) to orderId = ${exchangeOrder.id}`);
    } else {
      console.log(`Exchange order already exists: #${exchangeOrder.id}`);
    }

    // 2. Test Smart Lookup for 'SNCAR25694-004'
    console.log('\n--- TESTING SMART LOOKUP FOR SNCAR25694-004 ---');
    const eligible = await getEligibleSerialsForOrder('SNCAR25694-004');
    console.log('Eligible serials returned:', JSON.stringify(eligible, null, 2));

    if (eligible.length > 0 && eligible[0].serialNumber === 'SNCAR25694-004') {
      console.log('\n>>> SUCCESS! Smart lookup found SNCAR25694-004 in order ' + eligible[0].orderCode);
    } else {
      console.log('\n>>> WARNING: Smart lookup returned:', eligible);
    }

    process.exit(0);
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

backfillAndVerify();
