const API = '';
let token = localStorage.getItem('pulsepilot_token') || '';

const authSection = document.getElementById('authSection');
const appSection = document.getElementById('appSection');
const authMsg = document.getElementById('authMsg');

async function request(path, method = 'GET', body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  if (!res.ok) {
    let err = 'Request failed';
    try { err = (await res.json()).error || err; } catch {}
    throw new Error(err);
  }
  if (res.status === 204) return null;
  return res.json();
}

function setAuthMode(isAuthed) {
  authSection.classList.toggle('hidden', isAuthed);
  appSection.classList.toggle('hidden', !isAuthed);
}

async function loadAnalytics() {
  const a = await request('/api/analytics');
  document.getElementById('analytics').innerHTML = `
    <div class="kpi"><div class="small">Total</div><div>${a.total}</div></div>
    <div class="kpi"><div class="small">Draft</div><div>${a.draft}</div></div>
    <div class="kpi"><div class="small">Scheduled</div><div>${a.scheduled}</div></div>
    <div class="kpi"><div class="small">Published</div><div>${a.published}</div></div>
  `;
}

async function loadPosts() {
  const posts = await request('/api/posts');
  const tbody = document.getElementById('postsTable');
  tbody.innerHTML = posts.map(p => `
    <tr>
      <td>${p.title}</td>
      <td>${p.platform}</td>
      <td>${p.scheduleDate ? new Date(p.scheduleDate).toLocaleString() : '-'}</td>
      <td>
        <select onchange="updateStatus('${p.id}', this.value)">
          ${['Draft','Scheduled','Published'].map(s => `<option ${s===p.status?'selected':''}>${s}</option>`).join('')}
        </select>
      </td>
      <td><button onclick="removePost('${p.id}')">Delete</button></td>
    </tr>
  `).join('');
}

window.updateStatus = async (id, status) => {
  await request(`/api/posts/${id}`, 'PATCH', { status });
  await Promise.all([loadPosts(), loadAnalytics()]);
};

window.removePost = async (id) => {
  await request(`/api/posts/${id}`, 'DELETE');
  await Promise.all([loadPosts(), loadAnalytics()]);
};

document.getElementById('signupBtn').onclick = async () => {
  try {
    const name = document.getElementById('name').value.trim();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const data = await request('/api/auth/signup', 'POST', { name, email, password });
    token = data.token;
    localStorage.setItem('pulsepilot_token', token);
    authMsg.textContent = 'Signup successful.';
    setAuthMode(true);
    await Promise.all([loadPosts(), loadAnalytics()]);
  } catch (e) { authMsg.textContent = e.message; }
};

document.getElementById('loginBtn').onclick = async () => {
  try {
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const data = await request('/api/auth/login', 'POST', { email, password });
    token = data.token;
    localStorage.setItem('pulsepilot_token', token);
    authMsg.textContent = 'Login successful.';
    setAuthMode(true);
    await Promise.all([loadPosts(), loadAnalytics()]);
  } catch (e) { authMsg.textContent = e.message; }
};

document.getElementById('addBtn').onclick = async () => {
  const title = document.getElementById('title').value.trim();
  const platform = document.getElementById('platform').value.trim();
  const scheduleDate = document.getElementById('scheduleDate').value || null;
  const status = document.getElementById('status').value;
  if (!title || !platform) return;
  await request('/api/posts', 'POST', { title, platform, scheduleDate, status });
  document.getElementById('title').value = '';
  document.getElementById('platform').value = '';
  await Promise.all([loadPosts(), loadAnalytics()]);
};

(async function init() {
  if (!token) return setAuthMode(false);
  try {
    setAuthMode(true);
    await Promise.all([loadPosts(), loadAnalytics()]);
  } catch {
    token = '';
    localStorage.removeItem('pulsepilot_token');
    setAuthMode(false);
  }
})();
