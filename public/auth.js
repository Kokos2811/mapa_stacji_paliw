const loginForm = document.getElementById('login-form');
const userInfo = document.getElementById('user-info');
const userEmail = document.getElementById('user-email');
const authError = document.getElementById('auth-error');
const registerBtn = document.getElementById('register-btn');
const logoutBtn = document.getElementById('logout-btn');
const adminPanelBtn = document.getElementById('admin-panel-btn');

function showLoggedIn(email, role) {
    loginForm.hidden = true;
    userInfo.hidden = false;
    userEmail.textContent = `Zalogowany jako ${email}`;
    authError.textContent = '';
    adminPanelBtn.hidden = role !== 'admin';
    document.body.classList.add('logged-in');
}

function showLoggedOut() {
    loginForm.hidden = false;
    userInfo.hidden = true;
    adminPanelBtn.hidden = true;
    document.body.classList.remove('logged-in');
}

loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;

    const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email, password: password }),
    });

    const data = await res.json();
    authError.classList.toggle('success', res.ok);

    if (res.ok) {
        showLoggedIn(data.email, data.role);
    } else {
        authError.textContent = data.error;
    }
});

registerBtn.addEventListener('click', async () => {
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;

    const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email, password: password }),
    });

    const data = await res.json();
    authError.classList.toggle('success', res.ok);

    if (res.ok) {
        authError.textContent = 'Konto utworzone, możesz się zalogować';
    } else {
        authError.textContent = data.error;
    }
});

logoutBtn.addEventListener('click', async () => {
    await fetch('/api/logout', { method: 'POST' });
    showLoggedOut();
});

const response = await fetch('/api/me');
if (response.ok) {
    const user = await response.json();
    showLoggedIn(user.email, user.role);
} else {
    showLoggedOut();
}