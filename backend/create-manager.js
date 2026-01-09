const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

async function createManager() {
    try {
        const conn = await mysql.createConnection({
            host: 'localhost',
            user: 'root',
            password: '',
            database: 'realtime'
        });

        const hashedPassword = await bcrypt.hash('manager123', 10);
        
        await conn.execute(
            'INSERT INTO managers (name, email, password, department, status) VALUES (?, ?, ?, ?, ?)',
            ['Vamshi', 'bairy618@gmail.com', hashedPassword, 'Information Technology', 'active']
        );

        console.log('✅ Manager created successfully!');
        console.log('Email: bairy618@gmail.com');
        console.log('Password: manager123');
        
        const [rows] = await conn.execute(
            'SELECT id, name, email, department, status FROM managers WHERE email = ?',
            ['bairy618@gmail.com']
        );
        
        console.log('\nManager details:');
        console.table(rows);
        
        await conn.end();
        process.exit(0);
    } catch (error) {
        console.error('Error:', error.message);
        process.exit(1);
    }
}

createManager();
