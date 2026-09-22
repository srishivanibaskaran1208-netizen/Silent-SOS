import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate, Link, useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import './styles.css';

/* ============================================================
   API client
   ============================================================ */
const api = axios.create({ baseURL: '/api', withCredentials: true });

/* ============================================================
   Auth context
   ============================================================ */
const AuthContext = createContext(null);
const useAuth = () => useContext(AuthContext);

function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/auth/me')
      .then((r) => setUser(r.data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    setUser(data.user);
  };
  const register = async (name, email, password) => {
    const { data } = await api.post('/auth/register', { name, email, password });
    setUser(data.user);
  };
  const logout = async () => {
    await api.post('/auth/logout');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

/* ============================================================
   Protected route
   ============================================================ */
function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: 40 }}>Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

/* ============================================================
   Auth pages (Login + Register)
   ============================================================ */
function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('demo@silent-sos.app');
  const [password, setPassword] = useState('demo123');
  const [err, setErr] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    try { await login(email, password); nav('/alert'); }
    catch (e) { setErr(e.response?.data?.error || 'Login failed'); }
  };

  return (
    <div className="auth-card">
      <div className="logo">🆘</div>
      <h1>Silent SOS</h1>
      <p className="sub">Sign in to your emergency alert system</p>
      <form onSubmit={submit}>
        <label>Email</label>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <label>Password</label>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <button className="btn" type="submit">Sign in</button>
        <div className="error">{err}</div>
      </form>
      <p className="switch">Don't have an account? <Link to="/register">Register</Link></p>
      <div className="demo-info"><strong>Demo:</strong> demo@silent-sos.app / demo123</div>
    </div>
  );
}

function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    try { await register(name, email, password); nav('/alert'); }
    catch (e) { setErr(e.response?.data?.error || 'Registration failed'); }
  };

  return (
    <div className="auth-card">
      <div className="logo">🆘</div>
      <h1>Create account</h1>
      <form onSubmit={submit}>
        <label>Full name</label>
        <input value={name} onChange={(e) => setName(e.target.value)} required />
        <label>Email</label>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <label>Password (min 6 chars)</label>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
        <button className="btn" type="submit">Create account</button>
        <div className="error">{err}</div>
      </form>
      <p className="switch">Already have an account? <Link to="/login">Sign in</Link></p>
    </div>
  );
}

/* ============================================================
   SOS button (press-and-hold)
   ============================================================ */
function SosButton({ onTrigger, duration = 1200 }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef(null);

  const start = (e) => {
    e.preventDefault();
    setHolding(true);
    timer.current = setTimeout(() => { setHolding(false); onTrigger(); }, duration);
  };
  const stop = () => { clearTimeout(timer.current); setHolding(false); };

  return (
    <button
      className={`sos ${holding ? 'holding' : ''}`}
      onPointerDown={start} onPointerUp={stop}
      onPointerLeave={stop} onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="Press and hold to send a silent alert"
    >
      Hold to send
      <svg viewBox="0 0 216 216"><circle cx="108" cy="108" r="95" /></svg>
    </button>
  );
}

/* ============================================================
   Alert page
   ============================================================ */
function AlertPage() {
  const [alerts, setAlerts] = useState([]);
  const [contacts, setContacts] = useState([]);
  const watchId = useRef(null);

  const load = async () => {
    const [a, c] = await Promise.all([api.get('/alerts'), api.get('/contacts')]);
    setAlerts(a.data.alerts);
    setContacts(c.data.contacts);
  };
  useEffect(() => { load(); }, []);
  useEffect(() => () => { if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current); }, []);

  const startWatch = (alertId) => {
    if (!navigator.geolocation) return;
    watchId.current = navigator.geolocation.watchPosition(
      (p) => api.patch(`/alerts/${alertId}/location`, {
        lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy
      }).catch(() => {}),
      () => api.patch(`/alerts/${alertId}/location`, {
        lat: 37.7749, lng: -122.4194, accuracy: 0, demo: true
      }).catch(() => {}),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const trigger = async () => {
    const { data } = await api.post('/alerts');
    setAlerts((prev) => [data.alert, ...prev]);
    startWatch(data.alert.publicId);
  };

  const activeCount = alerts.filter((a) => a.status !== 'resolved').length;

  return (
    <div className="page">
      <h2>Send a silent alert</h2>
      <p className="mute">
        Press and hold the button until the ring fills. Your contacts get your live location.
        This device stays silent.
      </p>
      <div className="center"><SosButton onTrigger={trigger} /></div>
      <p className="mute">
        {activeCount
          ? `${activeCount} active alert${activeCount > 1 ? 's' : ''}. Location is being shared.`
          : 'No active alerts.'}
        {contacts.length ? '' : ' Add a contact first so someone receives it.'}
      </p>
    </div>
  );
}

/* ============================================================
   Contacts page
   ============================================================ */
function ContactsPage() {
  const [contacts, setContacts] = useState([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [err, setErr] = useState('');

  const load = () => api.get('/contacts').then((r) => setContacts(r.data.contacts));
  useEffect(() => { load(); }, []);

  const add = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      await api.post('/contacts', { name, phone, email });
      setName(''); setPhone(''); setEmail('');
      load();
    } catch (e) { setErr(e.response?.data?.error || 'Failed to add'); }
  };

  const remove = async (id) => { await api.delete(`/contacts/${id}`); load(); };

  return (
    <div className="page">
      <h2>Trusted contacts</h2>
      <p className="mute">These people are notified by SMS and email when you send an alert.</p>
      <form className="row" onSubmit={add} style={{ margin: '12px 0' }}>
        <input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} required />
        <input placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <input placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button className="btn p" type="submit">Add contact</button>
      </form>
      <div className="error">{err}</div>
      {contacts.length === 0 && <p className="mute">No contacts yet. Add at least one person you trust.</p>}
      {contacts.map((c) => (
        <div key={c._id} className="contact">
          <div>
            {c.name}
            <div className="mute">{[c.phone, c.email].filter(Boolean).join(' / ')}</div>
          </div>
          <button className="btn" onClick={() => remove(c._id)}>Remove</button>
        </div>
      ))}
    </div>
  );
}

/* ============================================================
   Dashboard page
   ============================================================ */
const fmtDur = (ms) => {
  if (ms == null) return 'n/a';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)} s`;
  return `${Math.floor(ms / 60000)} min ${Math.round((ms % 60000) / 1000)} s`;
};

function DashboardPage() {
  const [alerts, setAlerts] = useState([]);
  const load = () => api.get('/alerts').then((r) => setAlerts(r.data.alerts));

  useEffect(() => {
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, []);

  const ack = async (id) => { await api.patch(`/alerts/${id}/ack`); load(); };
  const resolve = async (id) => { await api.patch(`/alerts/${id}/resolve`); load(); };
  const clearAll = async () => { await api.delete('/alerts'); load(); };

  const acked = alerts.filter((a) => a.acknowledgedAt);
  const avg = (arr) => (arr.length ? arr.reduce((x, y) => x + y, 0) / arr.length : null);
  const avgDelivery = avg(alerts.map((a) => a.deliveryMs).filter((x) => x != null));
  const avgAck = avg(acked.map((a) => new Date(a.acknowledgedAt) - new Date(a.createdAt)));

  const kpi = (v, l) => <div className="kpi"><b>{v}</b><span className="mute">{l}</span></div>;

  return (
    <div className="page">
      <div className="grid">
        {kpi(alerts.length, 'Alerts sent')}
        {kpi(fmtDur(avgDelivery), 'Avg delivery')}
        {kpi(alerts.length ? `${Math.round((acked.length / alerts.length) * 100)}%` : 'n/a', 'Acknowledged')}
        {kpi(fmtDur(avgAck), 'Avg time to ack')}
      </div>

      {alerts.length === 0 && <p className="mute">No alerts yet. Send one from the Alert tab.</p>}

      {alerts.map((a) => (
        <div key={a._id} className="card">
          <div className="top">
            <h2>Alert {a.publicId}</h2>
            <span className={`badge ${a.status}`}>{a.status}</span>
          </div>
          <div className="mute">
            Triggered {new Date(a.createdAt).toLocaleTimeString()} · accepted in {fmtDur(a.deliveryMs)}
            {a.escalated ? ' · Escalated' : ''}
          </div>
          <div className="mute">
            Location: {a.location
              ? `${a.location.lat.toFixed(5)}, ${a.location.lng.toFixed(5)}${a.location.demo ? ' (demo)' : ''}`
              : 'Waiting for location'}
          </div>
          {a.status !== 'resolved' && (
            <div className="row" style={{ marginTop: 10 }}>
              {a.status === 'sent' && (
                <button className="btn" onClick={() => ack(a.publicId)}>Simulate contact acknowledging</button>
              )}
              <button className="btn p" onClick={() => resolve(a.publicId)}>Mark resolved</button>
            </div>
          )}
          <ul className="log">
            {a.log.map((e, i) => (
              <li key={i}><time>{new Date(e.at).toLocaleTimeString()}</time>{e.message}</li>
            ))}
          </ul>
        </div>
      ))}

      {alerts.length > 0 && <button className="lnk" onClick={clearAll}>Clear all alerts</button>}
    </div>
  );
}

/* ============================================================
   Shell + Router + Entry
   ============================================================ */
function Shell() {
  const { user, logout } = useAuth();
  const loc = useLocation();

  return (
    <div className="wrap">
      <header>
        <h1>Silent SOS</h1>
        {user && (
          <nav>
            <Link className={loc.pathname === '/alert' ? 'active' : ''} to="/alert">Alert</Link>
            <Link className={loc.pathname === '/contacts' ? 'active' : ''} to="/contacts">Contacts</Link>
            <Link className={loc.pathname === '/dashboard' ? 'active' : ''} to="/dashboard">Dashboard</Link>
            <button className="lnk" onClick={logout}>Sign out</button>
          </nav>
        )}
      </header>

      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/alert" element={<Protected><AlertPage /></Protected>} />
        <Route path="/contacts" element={<Protected><ContactsPage /></Protected>} />
        <Route path="/dashboard" element={<Protected><DashboardPage /></Protected>} />
        <Route path="*" element={<Navigate to={user ? '/alert' : '/login'} replace />} />
      </Routes>

      <p className="mute foot">
        Prototype — SMS/email delivery is simulated unless Twilio/SMTP are configured.
      </p>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <AuthProvider>
      <Shell />
    </AuthProvider>
  </BrowserRouter>
);