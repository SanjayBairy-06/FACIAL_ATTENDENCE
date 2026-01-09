const mysql = require('mysql2/promise');

async function checkManager() {
    try {
        const conn = await mysql.createConnection({
            host: 'localhost',
            user: 'root',
            password: '',
            database: 'realtime'
        });
        
        const [rows] = await conn.execute(
            'SELECT id, name, email, department, status FROM managers WHERE email = ?',
            ['bairy618@gmail.com']
        );
        
        if (rows.length > 0) {
            console.log('✅ Manager found in database:');
            console.table(rows);
        } else {
            console.log('❌ No manager found with email bairy618@gmail.com');
        }
        
        await conn.end();
        process.exit(0);
    } catch (error) {
        console.error('Error:', error.message);
        process.exit(1);
    }
}

checkManager();
