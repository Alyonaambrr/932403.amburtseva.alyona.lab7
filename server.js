const express = require('express');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const db = new DatabaseSync(path.join(__dirname, 'notes.db'));
db.exec(`CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  tags TEXT NOT NULL CHECK(json_valid(tags) AND json_type(tags) = 'array')
)`);

function unpack(row) {
  return { ...row, tags: JSON.parse(row.tags) };
}

function getNotes(tag) {
  if (!tag) return db.prepare('SELECT * FROM notes ORDER BY id DESC').all().map(unpack);
  return db.prepare(`SELECT * FROM notes
    WHERE EXISTS (SELECT 1 FROM json_each(notes.tags) WHERE value = ?)
    ORDER BY id DESC`).all(tag).map(unpack);
}

function addNote({ title, body, tags }) {
  return db.prepare('INSERT INTO notes (title, body, tags) VALUES (?, ?, ?) RETURNING *')
    .get(title, body, JSON.stringify(tags));
}

function updateNote(id, { title, body, tags }) {
  return db.prepare('UPDATE notes SET title=?, body=?, tags=? WHERE id=? RETURNING *')
    .get(title, body, JSON.stringify(tags), id);
}

function deleteNote(id) {
  return db.prepare('DELETE FROM notes WHERE id=?').run(id).changes;
}

function validate(req, res, next) {
  const { title, body = '', tags = [] } = req.body || {};
  if (typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'Введите заголовок' });
  }
  if (typeof body !== 'string' || !Array.isArray(tags) ||
      tags.some(tag => typeof tag !== 'string' || !tag.trim())) {
    return res.status(400).json({ error: 'Нужны текст заметки и массив непустых тегов' });
  }
  req.note = { title: title.trim(), body, tags: [...new Set(tags.map(tag => tag.trim()))] };
  next();
}

app.get('/api/notes', (req, res) => {
  const tag = req.query.tag;
  if (tag !== undefined && typeof tag !== 'string') {
    return res.status(400).json({ error: 'Укажите один тег' });
  }
  res.json(getNotes(tag?.trim()));
});

app.post('/api/notes', validate, (req, res) => {
  res.status(201).json(unpack(addNote(req.note)));
});

app.put('/api/notes/:id', validate, (req, res) => {
  const row = updateNote(req.params.id, req.note);
  if (!row) return res.status(404).json({ error: 'Заметка не найдена' });
  res.json(unpack(row));
});

app.delete('/api/notes/:id', (req, res) => {
  if (!deleteNote(req.params.id)) return res.status(404).json({ error: 'Заметка не найдена' });
  res.sendStatus(204);
});

app.use((error, req, res, next) => {
  if (error.status === 400) return res.status(400).json({ error: 'Проверьте формат JSON' });
  console.error(error);
  res.status(500).json({ error: 'Ошибка сервера' });
});

const port = Number(process.env.PORT || 3017);
app.listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port));
