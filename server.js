const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname)));

const db = new sqlite3.Database('./database.sqlite', (err) => {
    if (err) return console.error('DB Error:', err.message);
    console.log('Connected to SQLite database.');

    db.serialize(() => {
        // 1. Admins Table
        db.run(`CREATE TABLE IF NOT EXISTS admins (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE,
            password TEXT
        )`);
        db.run(`INSERT OR IGNORE INTO admins (username, password) VALUES ('admin', 'password123')`);

        // 2. Students Table
        db.run(`CREATE TABLE IF NOT EXISTS students (
            id TEXT PRIMARY KEY,
            name TEXT,
            course TEXT,
            semester TEXT
        )`);

        // 3. Labs & Allocation Table
        db.run(`CREATE TABLE IF NOT EXISTS labs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            lab_number TEXT UNIQUE,
            name TEXT,
            instructor TEXT,
            capacity TEXT,
            status TEXT,
            current_allocation TEXT
        )`);
        db.run(`INSERT OR IGNORE INTO labs (lab_number, name, instructor, capacity, status, current_allocation) VALUES 
            ('Lab #01', 'Computer Lab 1', 'Prof. R. Sharma', '60 Core i7 PCs', 'Available', 'MCA Sem 1 (10:00 AM - 01:00 PM)'),
            ('Lab #02', 'Electronics & IoT Lab', 'Dr. A. Sen', '30 Workbenches, CROs', 'Available', 'BCA Sem 5 (02:00 PM - 04:30 PM)'),
            ('Lab #03', 'Networking & Linux Lab', 'Prof. S. Das', '45 Systems, Cisco Racks', 'Maintenance', 'System Upgrade')`);

        // 4. Equipment Inventory Table
        db.run(`CREATE TABLE IF NOT EXISTS equipment (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT,
            category TEXT,
            quantity INTEGER,
            available INTEGER,
            condition TEXT
        )`);
        db.get(`SELECT COUNT(*) AS count FROM equipment`, (err, row) => {
            if (row && row.count === 0) {
                db.run(`INSERT INTO equipment (name, category, quantity, available, condition) VALUES 
                    ('Arduino Uno R3', 'Electronics', 45, 45, 'Good'),
                    ('Raspberry Pi 4 Model B', 'Computer Science', 20, 20, 'Good'),
                    ('Digital Multimeter', 'Electronics', 30, 28, 'Fair'),
                    ('Cisco Router 2900', 'Networking', 10, 10, 'Good')`);
            }
        });

        // 5. Issue / Return Logs Table
        db.run(`CREATE TABLE IF NOT EXISTS issue_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_name TEXT,
            equipment_id INTEGER,
            equipment_name TEXT,
            action TEXT,
            timestamp TEXT
        )`);

        // 6. Attendance & Maintenance Tables
        db.run(`CREATE TABLE IF NOT EXISTS attendance (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id TEXT,
            lab_name TEXT,
            status TEXT,
            date TEXT
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS maintenance (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            item_name TEXT,
            issue TEXT,
            status TEXT DEFAULT 'Pending',
            reported_at TEXT
        )`);
    });
});

// --- API ROUTES ---

// Admin Auth
app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    db.get(`SELECT * FROM admins WHERE username = ? AND password = ?`, [username, password], (err, row) => {
        if (err) return res.status(500).json({ success: false, message: 'Server error' });
        if (row) res.json({ success: true, message: 'Authenticated!' });
        else res.status(401).json({ success: false, message: 'Invalid username or password' });
    });
});

// Dashboard Aggregated Stats
app.get('/api/stats', (req, res) => {
    const stats = {};
    db.get(`SELECT COUNT(*) AS total FROM students`, (err, r1) => {
        stats.students = r1 ? r1.total : 0;
        db.get(`SELECT COUNT(*) AS total FROM labs`, (err, r2) => {
            stats.labs = r2 ? r2.total : 0;
            db.get(`SELECT SUM(quantity) AS total FROM equipment`, (err, r3) => {
                stats.equipment = r3 && r3.total ? r3.total : 0;
                db.get(`SELECT COUNT(*) AS total FROM maintenance WHERE status = 'Pending'`, (err, r4) => {
                    stats.maintenance = r4 ? r4.total : 0;
                    res.json(stats);
                });
            });
        });
    });
});

// Students CRUD
app.get('/api/students', (req, res) => {
    db.all(`SELECT * FROM students`, [], (err, rows) => res.json(rows || []));
});

app.post('/api/students', (req, res) => {
    const { id, name, course, semester } = req.body;
    db.run(`INSERT INTO students (id, name, course, semester) VALUES (?, ?, ?, ?)`, [id, name, course, semester], function(err) {
        if (err) return res.status(400).json({ success: false, error: 'Student ID already exists.' });
        res.json({ success: true, message: 'Student added!' });
    });
});

app.delete('/api/students/:id', (req, res) => {
    db.run(`DELETE FROM students WHERE id = ?`, [req.params.id], function(err) {
        res.json({ success: !err });
    });
});

// Labs & Allocation
app.get('/api/labs', (req, res) => {
    db.all(`SELECT * FROM labs`, [], (err, rows) => res.json(rows || []));
});

app.put('/api/labs/:id', (req, res) => {
    const { current_allocation, status } = req.body;
    db.run(`UPDATE labs SET current_allocation = ?, status = ? WHERE id = ?`, [current_allocation, status, req.params.id], (err) => {
        res.json({ success: !err });
    });
});

// Equipment & Issue/Return
app.get('/api/equipment', (req, res) => {
    db.all(`SELECT * FROM equipment`, [], (err, rows) => res.json(rows || []));
});

app.post('/api/equipment', (req, res) => {
    const { name, category, quantity, condition } = req.body;
    db.run(`INSERT INTO equipment (name, category, quantity, available, condition) VALUES (?, ?, ?, ?, ?)`, 
        [name, category, quantity, quantity, condition], (err) => {
            res.json({ success: !err });
    });
});

app.get('/api/issue-logs', (req, res) => {
    db.all(`SELECT * FROM issue_logs ORDER BY id DESC LIMIT 15`, [], (err, rows) => res.json(rows || []));
});

app.post('/api/issue-return', (req, res) => {
    const { user_name, equipment_id, equipment_name, action } = req.body;
    const delta = action === 'Issue' ? -1 : 1;
    const timestamp = new Date().toLocaleString();

    db.get(`SELECT available, quantity FROM equipment WHERE id = ?`, [equipment_id], (err, item) => {
        if (!item) return res.status(404).json({ success: false, message: 'Item not found' });
        if (action === 'Issue' && item.available <= 0) return res.status(400).json({ success: false, message: 'Out of stock!' });
        if (action === 'Return' && item.available >= item.quantity) return res.status(400).json({ success: false, message: 'All units already returned!' });

        db.run(`UPDATE equipment SET available = available + ? WHERE id = ?`, [delta, equipment_id], () => {
            db.run(`INSERT INTO issue_logs (user_name, equipment_id, equipment_name, action, timestamp) VALUES (?, ?, ?, ?, ?)`,
                [user_name, equipment_id, equipment_name, action, timestamp], () => {
                    res.json({ success: true, message: `${action} recorded for ${equipment_name}` });
            });
        });
    });
});

// Attendance
app.get('/api/attendance', (req, res) => {
    db.all(`SELECT * FROM attendance ORDER BY id DESC LIMIT 20`, [], (err, rows) => res.json(rows || []));
});

app.post('/api/attendance', (req, res) => {
    const { student_id, lab_name, status } = req.body;
    const date = new Date().toLocaleString();
    db.run(`INSERT INTO attendance (student_id, lab_name, status, date) VALUES (?, ?, ?, ?)`, [student_id, lab_name, status, date], (err) => {
        res.json({ success: !err });
    });
});

// Maintenance
app.get('/api/maintenance', (req, res) => {
    db.all(`SELECT * FROM maintenance ORDER BY id DESC`, [], (err, rows) => res.json(rows || []));
});

app.post('/api/maintenance', (req, res) => {
    const { item_name, issue } = req.body;
    const reported_at = new Date().toLocaleDateString();
    db.run(`INSERT INTO maintenance (item_name, issue, status, reported_at) VALUES (?, ?, 'Pending', ?)`, [item_name, issue, reported_at], (err) => {
        res.json({ success: !err });
    });
});

app.put('/api/maintenance/:id', (req, res) => {
    db.run(`UPDATE maintenance SET status = 'Resolved' WHERE id = ?`, [req.params.id], (err) => {
        res.json({ success: !err });
    });
});

app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));