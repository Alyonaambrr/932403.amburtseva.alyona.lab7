const $ = id => document.getElementById(id);
const api = '/api/notes';
const form = $('editor');
const fields = form.elements;
let editing = null;
let requestId = 0;

async function request(url, method = 'GET', data) {
  const response = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (response.status === 204) return;
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

function element(parent, type, text, className = '') {
  const node = document.createElement(type);
  node.textContent = text;
  node.className = className;
  parent.append(node);
  return node;
}

function button(parent, text, action) {
  const node = element(parent, 'button', text, 'secondary');
  node.onclick = action;
  return node;
}

function renderList(rows, empty) {
  const list = $('list');
  list.replaceChildren();
  if (!rows.length) element(list, 'p', empty, 'empty');
  for (const row of rows) {
    const article = element(list, 'article', '', 'panel');
    element(article, 'h3', row.title);
    element(article, 'p', row.body);
    const tags = element(article, 'div', '', 'row');
    for (const tag of row.tags) {
      button(tags, '#' + tag, () => {
        $('tag').value = tag;
        load();
      }).className = 'tag';
    }
    const actions = element(article, 'div', '', 'row');
    button(actions, 'Изменить', () => openEditor(row));
    button(actions, 'Удалить', async () => {
      if (!confirm('Удалить запись «' + row.title + '»?')) return;
      try {
        await request(api + '/' + row.id, 'DELETE');
        await load();
      } catch (error) {
        $('error').textContent = error.message;
      }
    });
  }
}

function openEditor(row = {}) {
  editing = row.id;
  form.reset();
  $('warning').textContent = '';
  $('heading').textContent = editing ? 'Изменить заметку' : 'Новая заметка';
  fields.title.value = row.title || '';
  fields.body.value = row.body || '';
  fields.tags.value = row.tags?.join(', ') || '';
  $('modal').showModal();
}

$('add').onclick = () => openEditor();
$('cancel').onclick = () => $('modal').close();
form.onsubmit = async event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  data.tags = data.tags.split(',').map(tag => tag.trim()).filter(Boolean);
  const submit = event.submitter;
  submit.disabled = true;
  try {
    await request(editing ? api + '/' + editing : api, editing ? 'PUT' : 'POST', data);
    $('modal').close();
    $('tag').value = '';
    await load();
  } catch (error) {
    $('warning').textContent = error.message;
  } finally {
    submit.disabled = false;
  }
};

async function load() {
  const id = ++requestId;
  const tag = $('tag').value.trim();
  $('error').textContent = '';
  try {
    const rows = await request(api + '?tag=' + encodeURIComponent(tag));
    if (id !== requestId) return;
    $('count').textContent = (tag ? '#' + tag : 'Все заметки') + ' · ' + rows.length;
    renderList(rows, tag ? 'Заметок с этим тегом нет.' : 'Добавьте первую заметку и укажите теги через запятую.');
  } catch (error) {
    if (id === requestId) $('error').textContent = error.message;
  }
}

$('filter').onsubmit = event => { event.preventDefault(); load(); };
$('clear').onclick = () => { $('tag').value = ''; load(); };
load();
