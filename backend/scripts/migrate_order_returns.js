import { sequelize } from '../src/config/database.js';

async function migrate() {
  try {
    console.log('Connecting to database...');
    await sequelize.authenticate();
    console.log('Database connected successfully.');

    // Check if exchange_order_id exists
    const [cols1] = await sequelize.query(`
      SHOW COLUMNS FROM order_returns LIKE 'exchange_order_id';
    `);
    if (cols1.length === 0) {
      console.log('Adding column exchange_order_id...');
      await sequelize.query(`
        ALTER TABLE order_returns
        ADD COLUMN exchange_order_id INT NULL DEFAULT NULL
        AFTER order_id;
      `);
      console.log('Added exchange_order_id column.');
    } else {
      console.log('Column exchange_order_id already exists.');
    }

    // Check if new_serial_number_ids exists
    const [cols2] = await sequelize.query(`
      SHOW COLUMNS FROM order_returns LIKE 'new_serial_number_ids';
    `);
    if (cols2.length === 0) {
      console.log('Adding column new_serial_number_ids...');
      await sequelize.query(`
        ALTER TABLE order_returns
        ADD COLUMN new_serial_number_ids JSON NULL DEFAULT NULL
        AFTER new_serial_number_id;
      `);
      console.log('Added new_serial_number_ids column.');
    } else {
      console.log('Column new_serial_number_ids already exists.');
    }

    console.log('Migration completed successfully.');
    process.exit(0);
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
}

migrate();
