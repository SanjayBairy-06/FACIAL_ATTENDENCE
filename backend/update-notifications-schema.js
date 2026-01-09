const { db } = require('./database');
const config = require('./config');

async function updateNotificationsTable() {
  try {
    console.log('🔄 Updating notifications table schema...');
    
    const dbName = config.DB_CONFIG.database;
    
    // Check existing columns
    const columns = await db.query(
      `SELECT column_name FROM information_schema.columns 
       WHERE table_schema = ? AND table_name = 'notifications'`,
      [dbName]
    );
    
    const existingColumns = columns.map(col => col.column_name || col.COLUMN_NAME);
    console.log('📋 Existing columns:', existingColumns);
    
    // Add image_urls column if it doesn't exist
    if (!existingColumns.includes('image_urls')) {
      await db.query(
        `ALTER TABLE notifications ADD COLUMN image_urls TEXT NULL COMMENT 'JSON array of image URLs'`
      );
      console.log('✅ Added image_urls column');
    }
    
    // Add video_url column if it doesn't exist
    if (!existingColumns.includes('video_url')) {
      await db.query(
        `ALTER TABLE notifications ADD COLUMN video_url VARCHAR(255) NULL COMMENT 'Video file URL'`
      );
      console.log('✅ Added video_url column');
    }
    
    // Add audio_url column if it doesn't exist
    if (!existingColumns.includes('audio_url')) {
      await db.query(
        `ALTER TABLE notifications ADD COLUMN audio_url VARCHAR(255) NULL COMMENT 'Audio file URL'`
      );
      console.log('✅ Added audio_url column');
    }
    
    // Add document_url column if it doesn't exist
    if (!existingColumns.includes('document_url')) {
      await db.query(
        `ALTER TABLE notifications ADD COLUMN document_url VARCHAR(255) NULL COMMENT 'Document file URL'`
      );
      console.log('✅ Added document_url column');
    }
    
    console.log('✅ Notifications table schema updated successfully!');
    process.exit(0);
    
  } catch (error) {
    console.error('❌ Error updating notifications table:', error);
    process.exit(1);
  }
}

updateNotificationsTable();
