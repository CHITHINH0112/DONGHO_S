import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const ServiceTicketItem = sequelize.define('ServiceTicketItem', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  ticketId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'ticket_id',
  },
  serviceId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'service_id',
  },
  serviceName: {
    type: DataTypes.STRING(255),
    allowNull: false,
    field: 'service_name',
  },
  itemType: {
    type: DataTypes.ENUM('warranty', 'paid_service'),
    allowNull: false,
    defaultValue: 'paid_service',
    field: 'item_type',
  },
  price: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    defaultValue: 0.00,
  },
  warrantyCoverage: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    defaultValue: 0.00,
    field: 'warranty_coverage',
  },
  finalAmount: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    defaultValue: 0.00,
    field: 'final_amount',
  },
  technicianNote: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'technician_note',
  },
  createdAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
    field: 'created_at',
  },
}, {
  tableName: 'service_ticket_items',
  timestamps: false,
});

export default ServiceTicketItem;
