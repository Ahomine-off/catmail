const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = 3000;
const SECRET = 'chat-secret-token'; // 🔐 Stocke dans .env idéalement

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../client')));

// 📦 Connexion à la base
const db = new sqlite3.Database(path.join(__dirname, 'db.sqlite'), err => {
  if (err) console.error("❌ Erreur base :", err.message);
  else console.log("📂 Base CatMail connectée avec ronron");
});

// 🧱 Création des tables
db.run(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL
  )
`);

db.run(`
  CREATE TABLE IF NOT EXISTS mails (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender TEXT NOT NULL,
    recipient TEXT NOT NULL,
    subject TEXT,
    message TEXT NOT NULL,
    timestamp TEXT NOT NULL
  )
`);

function authenticate(req, res, next) {
  const token = req.headers['authorization'];
  if (!token)
    return res.status(401).sendFile(path.join(__dirname, '../client/logout.html'));

  jwt.verify(token, SECRET, (err, decoded) => {
    if (err)
      return res.status(403).sendFile(path.join(__dirname, '../client/logout.html'));

    const username = decoded.username;
    db.get(`SELECT * FROM users WHERE username = ?`, [username], (err, user) => {
      if (err || !user)
        return res.status(403).sendFile(path.join(__dirname, '../client/logout.html'));

      req.user = username;
      next();
    });
  });
}



// 🐱 Inscription
app.post('/register', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password)
    return res.status(400).json({ success: false, error: 'Champs requis manquants 😿' });

  const hashed = await bcrypt.hash(password, 10);
  db.run(`INSERT INTO users (username, password) VALUES (?, ?)`,
    [username, hashed],
    err => {
      if (err) {
        console.error("❌ Erreur création :", err.message);
        return res.status(400).json({ success: false, error: 'Nom déjà pris 🐾' });
      }
      res.json({ success: true, message: 'Compte créé 🎉' });
    });
});

// 🔑 Connexion
app.post('/login', (req, res) => {
  const { username, password } = req.body;
  db.get(`SELECT * FROM users WHERE username = ?`, [username], async (err, user) => {
    if (err || !user) return res.status(401).json({ success: false, error: 'Utilisateur inconnu 😿' });

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(403).json({ success: false, error: 'Mot de passe incorrect 🐾' });

    const token = jwt.sign({ username }, SECRET, { expiresIn: '2h' });
    res.json({ success: true, token });
  });
});

// ✉️ Envoi de CatMail (auth)
app.post('/send', authenticate, (req, res) => {
  const sender = req.user;
  const { recipient, subject, message } = req.body;
  const timestamp = new Date().toISOString();

  if (!recipient || !message)
    return res.status(400).json({ success: false, error: 'Champs obligatoires manquants 😿' });

  db.run(`INSERT INTO mails (sender, recipient, subject, message, timestamp)
          VALUES (?, ?, ?, ?, ?)`,
    [sender, recipient, subject || '', message, timestamp],
    err => {
      if (err) return res.status(500).json({ success: false, error: 'Erreur lors de l’envoi 😿' });
      res.json({ success: true, message: 'CatMail envoyé 🎉' });
    });
});

// 📬 Inbox protégée
app.get('/inbox/:user', authenticate, (req, res) => {
  const target = req.params.user.toLowerCase();
  const logged = req.user.toLowerCase();
  if (target !== logged)
    return res.status(403).json({ success: false, error: 'Accès interdit à cette boîte 😿' });

  db.all(`SELECT * FROM mails WHERE LOWER(recipient) = ? ORDER BY timestamp DESC`,
    [target],
    (err, rows) => {
      if (err) return res.status(500).json({ success: false, error: 'Erreur boîte 😿' });
      res.json({ success: true, inbox: rows });
    });
});

app.listen(PORT, () => {
  console.log(`🐾 Serveur CatMail sécurisé opérationnel sur http://localhost:${PORT}`);
});
