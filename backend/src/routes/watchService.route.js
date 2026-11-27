import express from 'express';
import {
  getServices,
  createService,
  updateService,
  deleteService,
  getRepairTickets,
  createRepairTicket,
  updateTicketStatus,
  createBooking,
  getBookings,
  updateBookingStatus,
} from '../controllers/watchService.controller.js';
import { verifyToken, optionalToken, authorizeRoles, authorizePositions } from '../middlewares/auth.middleware.js';
import { requireFields } from '../middlewares/validate.middleware.js';

const router = express.Router();

// Bảng giá dịch vụ là công khai
router.get('/', getServices);

// Quản lý đặt lịch hẹn bảo dưỡng & VIP Salon
router.post('/bookings', optionalToken, createBooking);
router.get('/bookings', verifyToken, getBookings);
router.put(
  '/bookings/:id/status',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  requireFields('status'),
  updateBookingStatus
);

// Quản lý bảng giá (Admin / Manager)
router.post(
  '/',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager', 'technician'),
  requireFields('name', 'serviceType', 'basePrice'),
  createService
);

router.put(
  '/:id',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager', 'technician'),
  updateService
);

router.delete(
  '/:id',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager'),
  deleteService
);

// Quản lý phiếu sửa chữa (Yêu cầu đăng nhập)
router.get('/repairs/tickets', verifyToken, getRepairTickets);

router.post(
  '/repairs/tickets',
  verifyToken,
  requireFields('serialNumberId', 'serviceId', 'issueDescription'),
  createRepairTicket
);

router.put(
  '/repairs/tickets/:id/status',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager', 'technician'),
  requireFields('status'),
  updateTicketStatus
);

export default router;
