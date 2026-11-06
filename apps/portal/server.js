import express from 'express';
import session from 'express-session';
import flash from 'connect-flash';
import argon2 from 'argon2';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool } from './db.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, maxAge: 1000 * 60 * 60 * 8 },
  })
);
app.use(flash());

app.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  res.locals.success = req.flash('success');
  res.locals.error = req.flash('error');
  next();
});

function requireAuth(req, res, next) {
  if (!req.session.user) return res.redirect('/login');
  next();
}

// --- Login ---
app.get('/login', (req, res) => {
  if (req.session.user) return res.redirect('/');
  res.render('login');
});

app.post('/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
    if (!rows.length) {
      req.flash('error', 'Invalid email or password.');
      return res.redirect('/login');
    }
    const valid = await argon2.verify(rows[0].password_hash, password);
    if (!valid) {
      req.flash('error', 'Invalid email or password.');
      return res.redirect('/login');
    }
    req.session.user = { id: rows[0].id, email: rows[0].email };
    res.redirect('/');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Server error.');
    res.redirect('/login');
  }
});

app.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/login'));
});

// --- Dashboard ---
app.get('/', requireAuth, async (req, res) => {
  try {
    const [[{ total }]] = await pool.query('SELECT COUNT(*) AS total FROM leads');
    const [[{ newLeads }]] = await pool.query(
      "SELECT COUNT(*) AS newLeads FROM leads WHERE status = 'new'"
    );
    const [recent] = await pool.query(
      'SELECT id, name, email, service_interest, status, created_at FROM leads ORDER BY created_at DESC LIMIT 5'
    );
    res.render('dashboard', { total, newLeads, recent });
  } catch (err) {
    console.error(err);
    res.status(500).send('Database error');
  }
});

// --- Leads list ---
app.get('/leads', requireAuth, async (req, res) => {
  const status = req.query.status || 'all';
  try {
    let rows;
    if (status === 'all') {
      [rows] = await pool.query('SELECT * FROM leads ORDER BY created_at DESC');
    } else {
      [rows] = await pool.query(
        'SELECT * FROM leads WHERE status = ? ORDER BY created_at DESC',
        [status]
      );
    }
    res.render('leads', { leads: rows, currentStatus: status });
  } catch (err) {
    console.error(err);
    res.status(500).send('Database error');
  }
});

// --- Update lead status ---
app.post('/leads/:id/status', requireAuth, async (req, res) => {
  const { status } = req.body;
  const valid = ['new', 'contacted', 'quoted', 'won', 'lost'];
  if (!valid.includes(status)) {
    req.flash('error', 'Invalid status');
    return res.redirect('/leads');
  }
  try {
    await pool.query('UPDATE leads SET status = ? WHERE id = ?', [status, req.params.id]);
    req.flash('success', 'Lead status updated.');
    res.redirect('/leads');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Update failed.');
    res.redirect('/leads');
  }
});

// --- Delete lead ---
app.post('/leads/:id/delete', requireAuth, async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM leads WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) {
      req.flash('error', 'Lead not found.');
    } else {
      req.flash('success', 'Lead deleted.');
    }
    res.redirect('/leads');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Delete failed.');
    res.redirect('/leads');
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Portal running on http://localhost:${port}`));