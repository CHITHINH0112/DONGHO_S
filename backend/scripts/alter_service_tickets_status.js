import { sequelize } from '../src/config/database.js';

async function alterTable() {
  await sequelize.query("ALTER TABLE service_tickets MODIFY COLUMN status ENUM('received', 'repairing', 'completed', 'cancelled') NOT NULL DEFAULT 'received'");
  console.log('ALTER status SUCCESS');
}

alterTable().then(() => process.exit(0)).catch(err => {
  console.error(err);
  process.exit(1);
});
