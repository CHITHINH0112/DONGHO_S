import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const ServiceTicket = sequelize.define('ServiceTicket', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  ticketCode: {
    type: DataTypes.STRING(50),
    allowNull: false,
    unique: true,
    field: 'ticket_code',
  },
  customerId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'customer_id',
  },
  customerName: {
    type: DataTypes.STRING(100),
    allowNull: false,
    field: 'customer_name',
  },
  customerPhone: {
    type: DataTypes.STRING(20),
    allowNull: false,
    field: 'customer_phone',
  },
  serialNumberId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'serial_number_id',
  },
  warrantyId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'warranty_id',
  },
  isExternalWatch: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    field: 'is_external_watch',
  },
  externalBrand: {
    type: DataTypes.STRING(100),
    allowNull: true,
    field: 'external_brand',
  },
  externalModel: {
    type: DataTypes.STRING(150),
    allowNull: true,
    field: 'external_model',
  },
  externalSerial: {
    type: DataTypes.STRING(100),
    allowNull: true,
    field: 'external_serial',
  },
  visualConditionDescription: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'visual_condition_description',
  },
  visualConditionImages: {
    type: DataTypes.JSON,
    allowNull: true,
    field: 'visual_condition_images',
  },
  assignedTechnicianId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'assigned_technician_id',
  },
  status: {
    type: DataTypes.ENUM('received', 'repairing', 'ready_for_pickup', 'completed', 'cancelled'),
    allowNull: false,
    defaultValue: 'received',
  },
  totalCost: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    defaultValue: 0.00,
    field: 'total_cost',
  },
  warrantyCoverageAmount: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    defaultValue: 0.00,
    field: 'warranty_coverage_amount',
  },
  finalAmount: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    defaultValue: 0.00,
    field: 'final_amount',
  },
  paymentStatus: {
    type: DataTypes.ENUM('unpaid', 'paid'),
    allowNull: false,
    defaultValue: 'unpaid',
    field: 'payment_status',
  },
  paymentMethod: {
    type: DataTypes.ENUM('cash', 'bank', 'card'),
    allowNull: true,
    field: 'payment_method',
  },
  paidAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'paid_at',
  },
  cashierShiftId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'cashier_shift_id',
  },
  cashierAdminId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'cashier_admin_id',
  },
  receivedDate: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
    field: 'received_date',
  },
  appointmentDate: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'appointment_date',
  },
  deliveredDate: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'delivered_date',
  },
  note: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  createdAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
    field: 'created_at',
  },
  updatedAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
    field: 'updated_at',
  },
}, {
  tableName: 'service_tickets',
  timestamps: false,
});

export default ServiceTicket;
