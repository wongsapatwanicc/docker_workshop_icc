const express = require('express');
const { Pool } = require('pg');

// ค่าทั้งหมดมาจาก .env
// รันบนเครื่องเรา (npm start) → ต่อ localhost:DB_PORT
// รันใน Docker (ขั้นเสริม)    → compose ตั้ง DB_HOST=db, DB_PORT=5432 ให้
const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 5432,
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DB,
});
// ถ้า db ถูกปิด/รีสตาร์ต (เช่นตอนลอง compose down) ไม่ให้ api ล่มทั้งตัว
pool.on('error', (err) => console.error('DB connection lost:', err.message));

const app = express();
app.use(express.json());

// เช็กว่า backend คุยกับฐานข้อมูลได้
app.get('/', async (req, res) => {
  const { rows } = await pool.query('SELECT now() AS db_time');
  res.json({ status: 'ok', db_time: rows[0].db_time });
});

app.get('/todos', async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM todos ORDER BY id');
  res.json(rows);
});

app.post('/todos', async (req, res) => {
  const title = req.body?.title;
  if (typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'ต้องส่ง title เป็นข้อความ' });
  }
  const { rows } = await pool.query(
    'INSERT INTO todos (title) VALUES ($1) RETURNING *',
    [title.trim()],
  );
  res.status(201).json(rows[0]);
});

// Express 5 ส่ง error จาก async มาที่นี่ให้เอง
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: err.message });
});

app.listen(3000, () => console.log('API พร้อมที่ http://localhost:3000'));
