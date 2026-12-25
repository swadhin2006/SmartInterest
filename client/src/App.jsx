import { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard, Users, Landmark, Calculator, CreditCard, Search, Bell,
  Plus, ArrowUpRight, ArrowDownRight, TrendingUp, Menu, X,
  IndianRupee, CheckCircle2, CircleDollarSign, ChevronRight, LogOut,
  LockKeyhole, Pencil, Trash2, FileDown, Download, CalendarClock,
  MessageCircle, Send, Sun, Moon, Eye, Printer, Settings, Upload
} from 'lucide-react';
import api from './api';

const TOKEN_KEY = 'smartinterestx_token';
const navItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'contacts', label: 'Contacts', icon: Users },
  { id: 'transactions', label: 'Transactions', icon: Landmark },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'calculator', label: 'Interest calculator', icon: Calculator }
];

function formatMoney(value) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value || 0);
}

function formatDate(value) {
  return value ? new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
}

function calculateInterest(amount, annualRate, start, end = new Date()) {
  const days = Math.max(0, Math.floor((new Date(end) - new Date(start)) / 86400000));
  return { days, interest: amount * annualRate * days / 36500 };
}

function exportCsv(filename, headings, rows) {
  const escape = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const csv = [headings, ...rows].map((row) => row.map(escape).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[character]));
}

function printDocument(title, body) {
  const printWindow = window.open('', '_blank');
  if (!printWindow) return false;
  printWindow.document.write(`<!doctype html><html><head><title>${escapeHtml(title)}</title><style>
    body{font:14px Arial,sans-serif;color:#172033;margin:36px}h1{color:#3955bd;margin-bottom:4px}
    p{color:#596579}table{width:100%;border-collapse:collapse;margin-top:22px}
    th,td{padding:10px;border:1px solid #dce2ed;text-align:left}th{background:#eff3ff}
    .summary{display:flex;gap:28px;margin:20px 0}.summary div{padding:14px;background:#f5f7fc;border-radius:8px}
    @media print{button{display:none}}
  </style></head><body><h1>SmartInterestX</h1><p>${escapeHtml(title)} · ${new Date().toLocaleDateString('en-IN')}</p>${body}<script>window.onload=()=>window.print()</script></body></html>`);
  printWindow.document.close();
  return true;
}

function printDataTable(title, headings, rows) {
  const head = headings.map((heading) => `<th>${escapeHtml(heading)}</th>`).join('');
  const body = rows.map((row) => `<tr>${row.map((value) => `<td>${escapeHtml(value)}</td>`).join('')}</tr>`).join('');
  return printDocument(title, `<table><thead><tr>${head}</tr></thead><tbody>${body || `<tr><td colspan="${headings.length}">No records</td></tr>`}</tbody></table>`);
}

function printTransactionStatement(transaction, payments) {
  const interest = calculateInterest(transaction.amount, transaction.interestRate, transaction.startDate).interest;
  const rows = payments.map((payment) => `<tr><td>${escapeHtml(formatDate(payment.date))}</td><td>${escapeHtml(formatMoney(payment.amount))}</td><td>${escapeHtml(payment.mode)}</td><td>${escapeHtml(payment.note || '—')}</td></tr>`).join('');
  return printDocument('Transaction statement', `<h2>${escapeHtml(transaction.contactId?.name || 'Contact')} · ${escapeHtml(transaction.type)}</h2>
    <div class="summary"><div>Principal<br><strong>${escapeHtml(formatMoney(transaction.amount))}</strong></div><div>Interest to date<br><strong>${escapeHtml(formatMoney(interest))}</strong></div><div>Paid<br><strong>${escapeHtml(formatMoney(transaction.paidAmount))}</strong></div><div>Status<br><strong>${escapeHtml(transaction.status)}</strong></div></div>
    <p>Rate: ${escapeHtml(transaction.interestRate)}% per year · Start: ${escapeHtml(formatDate(transaction.startDate))} · Due: ${escapeHtml(formatDate(transaction.dueDate))}</p>
    <table><thead><tr><th>Payment date</th><th>Amount</th><th>Mode</th><th>Note</th></tr></thead><tbody>${rows || '<tr><td colspan="4">No payments recorded</td></tr>'}</tbody></table>`);
}

function printContactStatement(contact, transactions, payments) {
  const related = transactions.filter((transaction) =>
    (transaction.contactId?._id || transaction.contactId) === contact._id
  );
  const relatedIds = new Set(related.map((transaction) => transaction._id));
  const rows = related.map((transaction) => {
    const paid = payments.filter((payment) => relatedIds.has(payment.transactionId?._id || payment.transactionId) &&
      (payment.transactionId?._id || payment.transactionId) === transaction._id)
      .reduce((sum, payment) => sum + payment.amount, 0);
    const interest = calculateInterest(transaction.amount, transaction.interestRate, transaction.startDate).interest;
    return `<tr><td>${escapeHtml(transaction.type)}</td><td>${escapeHtml(formatMoney(transaction.amount))}</td><td>${escapeHtml(`${transaction.interestRate}%`)}</td><td>${escapeHtml(formatMoney(interest))}</td><td>${escapeHtml(formatMoney(paid))}</td><td>${escapeHtml(transaction.status)}</td><td>${escapeHtml(formatDate(transaction.dueDate))}</td></tr>`;
  }).join('');
  return printDocument(`Financial statement · ${contact.name}`, `<h2>${escapeHtml(contact.name)}</h2><p>${escapeHtml(contact.mobile)} · ${escapeHtml(contact.email || 'No email')}</p>
    <table><thead><tr><th>Direction</th><th>Principal</th><th>Rate</th><th>Interest to date</th><th>Payments</th><th>Status</th><th>Due date</th></tr></thead><tbody>${rows || '<tr><td colspan="7">No transactions recorded</td></tr>'}</tbody></table>`);
}

function printPaymentReceipt(payment) {
  return printDocument('Payment receipt', `<h2>Payment received</h2><div class="summary">
    <div>Contact<br><strong>${escapeHtml(payment.transactionId?.contactId?.name || '—')}</strong></div>
    <div>Amount<br><strong>${escapeHtml(formatMoney(payment.amount))}</strong></div>
    <div>Date<br><strong>${escapeHtml(formatDate(payment.date))}</strong></div>
    <div>Mode<br><strong>${escapeHtml(payment.mode || '—')}</strong></div>
  </div><p>Transaction: ${escapeHtml(payment.transactionId?.type || '—')} · ${escapeHtml(payment.note || 'No note')}</p>`);
}

function App() {
  const [auth, setAuth] = useState({ loading: true, user: null });
  const [theme, setTheme] = useState(() => localStorage.getItem('smartinterestx_theme') || 'light');
  const [loginError, setLoginError] = useState('');
  const [loginPending, setLoginPending] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      setAuth({ loading: false, user: null });
      return;
    }
    api.get('/auth/me')
      .then(({ data }) => setAuth({ loading: false, user: data.user }))
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY);
        setAuth({ loading: false, user: null });
      });
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('smartinterestx_theme', theme);
  }, [theme]);

  useEffect(() => {
    function handleUnauthorized() {
      localStorage.removeItem(TOKEN_KEY);
      setAuth({ loading: false, user: null });
    }
    window.addEventListener('smartinterestx:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('smartinterestx:unauthorized', handleUnauthorized);
  }, []);

  async function login(credentials, registering = false) {
    setLoginPending(true);
    setLoginError('');
    try {
      const { data } = await api.post(registering ? '/auth/register' : '/auth/login', credentials);
      localStorage.setItem(TOKEN_KEY, data.token);
      setAuth({ loading: false, user: data.user });
    } catch (error) {
      setLoginError(error.response?.data?.message || 'Could not connect to the API. Check the server and MongoDB.');
    } finally {
      setLoginPending(false);
    }
  }

  function logout() {
    localStorage.removeItem(TOKEN_KEY);
    setAuth({ loading: false, user: null });
  }

  if (auth.loading) return <div className="auth-loading">Connecting to SmartInterestX...</div>;
  if (!auth.user) return <LoginPage onSubmit={login} error={loginError} pending={loginPending} />;
  return <Workspace user={auth.user} onLogout={logout} theme={theme} onToggleTheme={() => setTheme((current) => current === 'light' ? 'dark' : 'light')} onUserUpdated={(user) => setAuth((current) => ({ ...current, user }))} />;
}

function LoginPage({ onSubmit, error, pending }) {
  const [registering, setRegistering] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  return (
    <main className="login-page">
      <section className="login-panel">
        <Brand className="login-brand" />
        <p className="eyebrow">LOAN MANAGEMENT</p>
        <h1>{registering ? 'Create your account' : 'Welcome back'}</h1>
        <p className="login-description">{registering ? 'Create a workspace account to start managing records.' : 'Sign in to manage your contacts, transactions, and repayments.'}</p>
        <form onSubmit={(event) => { event.preventDefault(); onSubmit({ ...(registering ? { name } : {}), email, password }, registering); }}>
          {registering && <Field label="Full name"><input required maxLength="120" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" /></Field>}
          <Field label="Email address"><input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" /></Field>
          <Field label="Password"><input type="password" autoComplete={registering ? 'new-password' : 'current-password'} minLength={registering ? 8 : undefined} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder={registering ? 'At least 8 characters' : 'Enter your password'} /></Field>
          {error && <p className="login-error" role="alert">{error}</p>}
          <button className="primary-button full login-submit" type="submit" disabled={pending}>
            <LockKeyhole size={16} />{pending ? 'Please wait...' : registering ? 'Create account' : 'Sign in'}
          </button>
        </form>
        <div className="login-hint">
          <span>{registering ? 'New accounts join this shared workspace as staff.' : 'Need access? Create a staff account or ask your workspace administrator.'}</span>
          <button className="text-button" type="button" onClick={() => setRegistering((current) => !current)}>{registering ? 'Back to sign in' : 'Create an account'}</button>
        </div>
      </section>
      <aside className="login-aside">
        <div className="login-aside-content">
          <div className="login-aside-icon"><Landmark size={24} /></div>
          <p>YOUR PORTFOLIO, IN CONTROL</p>
          <h2>Clarity for every transaction, from first payment to final settlement.</h2>
          <span>Keep borrower and lender contacts, simple-interest transactions, and payments organized in one workspace.</span>
        </div>
        <div className="login-aside-foot">SmartInterestX · MERN application</div>
      </aside>
    </main>
  );
}

function Brand({ className = '' }) {
  return <div className={`brand ${className}`}><div className="brand-mark"><Landmark size={21} /></div><span>SmartInterest<span>X</span></span></div>;
}

function Workspace({ user, onLogout, theme, onToggleTheme, onUserUpdated }) {
  const [active, setActive] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [contacts, setContacts] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [payments, setPayments] = useState([]);
  const [summary, setSummary] = useState(null);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(null);
  const [editing, setEditing] = useState(null);
  const [toast, setToast] = useState('');
  const [toastError, setToastError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [detailsTransaction, setDetailsTransaction] = useState(null);
  const [chatOpen, setChatOpen] = useState(false);
  const searchRef = useRef(null);

  async function reloadData() {
    setLoadError('');
    try {
      const [contactResult, transactionResult, paymentResult, dashboardResult] = await Promise.all([
        api.get('/contacts'), api.get('/transactions'), api.get('/payments'), api.get('/dashboard')
      ]);
      setContacts(contactResult.data.data || []);
      setTransactions(transactionResult.data.data || []);
      setPayments(paymentResult.data.data || []);
      setSummary(dashboardResult.data.data);
    } catch (error) {
      setLoadError(error.response?.data?.message || 'Could not load data. Check the API and MongoDB connection.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { reloadData(); }, []);
  useEffect(() => {
    function focusSearch(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, []);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(''), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  function notify(message, isError = false) {
    setToast(message);
    setToastError(isError);
  }

  const filteredContacts = useMemo(() => contacts.filter((contact) =>
    `${contact.name} ${contact.email} ${contact.mobile} ${contact.type} ${contact.notes}`.toLowerCase().includes(search.toLowerCase())
  ), [contacts, search]);
  const filteredTransactions = useMemo(() => transactions.filter((transaction) =>
    `${transaction.contactId?.name || ''} ${transaction.type} ${transaction.status} ${transaction.notes} ${transaction.amount} ${transaction.interestRate} ${transaction.startDate || ''} ${transaction.dueDate || ''}`.toLowerCase().includes(search.toLowerCase())
  ), [transactions, search]);

  async function submitContact(form) {
    try {
      const response = editing
        ? await api.put(`/contacts/${editing._id}`, form)
        : await api.post('/contacts', form);
      setContacts((current) => editing
        ? current.map((item) => item._id === editing._id ? response.data.data : item)
        : [response.data.data, ...current]);
      setModal(null);
      setEditing(null);
      notify(editing ? 'Contact updated in MongoDB' : 'Contact saved to MongoDB');
      reloadData();
    } catch (error) {
      notify(error.response?.data?.message || 'Contact could not be saved. Check the API connection.', true);
    }
  }

  async function deleteContact(contact) {
    if (!window.confirm(`Delete ${contact.name}?`)) return;
    try {
      await api.delete(`/contacts/${contact._id}`);
      setContacts((current) => current.filter((item) => item._id !== contact._id));
      notify('Contact deleted');
      reloadData();
    } catch (error) {
      notify(error.response?.data?.message || 'Contact could not be deleted.', true);
    }
  }

  async function submitTransaction(form) {
    try {
      const response = editing
        ? await api.put(`/transactions/${editing._id}`, form)
        : await api.post('/transactions', form);
      setTransactions((current) => editing
        ? current.map((item) => item._id === editing._id ? response.data.data : item)
        : [response.data.data, ...current]);
      setModal(null);
      setEditing(null);
      notify(editing ? 'Transaction updated' : 'Transaction saved to MongoDB');
      reloadData();
    } catch (error) {
      notify(error.response?.data?.message || 'Transaction could not be saved.', true);
    }
  }

  async function deleteTransaction(transaction) {
    if (!window.confirm('Delete this transaction? Transactions with payments cannot be deleted.')) return;
    try {
      await api.delete(`/transactions/${transaction._id}`);
      setTransactions((current) => current.filter((item) => item._id !== transaction._id));
      notify('Transaction deleted');
      reloadData();
    } catch (error) {
      notify(error.response?.data?.message || 'Transaction could not be deleted.', true);
    }
  }

  async function submitPayment(form) {
    try {
      const response = await api.post('/payments', form);
      setPayments((current) => [response.data.data, ...current]);
      setModal(null);
      notify('Payment saved to MongoDB');
      if ('Notification' in window && Notification.permission === 'granted') {
        const payment = response.data.data;
        new Notification('SmartInterestX: repayment recorded', {
          body: `${formatMoney(payment.amount)} recorded for ${payment.transactionId?.contactId?.name || 'your contact'}.`
        });
      }
      reloadData();
    } catch (error) {
      notify(error.response?.data?.message || 'Payment could not be saved.', true);
    }
  }

  async function downloadBackup() {
    try {
      const { data } = await api.get('/backup');
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `smartinterestx-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      notify('MongoDB backup downloaded');
    } catch (error) {
      notify(error.response?.data?.message || 'Could not download database backup.', true);
    }
  }

  async function restoreBackup(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      notify('Backup file must be 10 MB or smaller.', true);
      return;
    }
    if (!window.confirm('Merge this backup into the current workspace? Records with matching IDs will be replaced; unrelated records will remain.')) return;
    try {
      const backup = JSON.parse(await file.text());
      const { data } = await api.post('/restore', backup);
      await reloadData();
      notify(data.message || 'Backup restored');
    } catch (error) {
      notify(error.response?.data?.message || 'Could not restore this backup. Check its format and your admin access.', true);
    }
  }

  async function openProof(payment) {
    try {
      const endpoint = payment.proofUrl.replace(/^\/api/, '');
      const { data } = await api.get(endpoint, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      window.open(url, '_blank', 'noopener,noreferrer');
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      notify(error.response?.data?.message || 'Could not open the payment proof.', true);
    }
  }

  async function enableReminders() {
    if (!('Notification' in window)) {
      notify('Browser notifications are not supported by this browser.', true);
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      notify('Due-date reminders enabled while this app is open');
      const nextDue = summary?.dueSoon?.[0];
      if (nextDue) new Notification('SmartInterestX: upcoming payment', {
        body: `${nextDue.contactId?.name || 'Contact'} is due ${formatDate(nextDue.dueDate)}`
      });
    }
  }

  useEffect(() => {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const dueItems = [...(summary?.dueSoon || []), ...(summary?.overdue || [])];
    const today = new Date().toISOString().slice(0, 10);
    const alreadyNotified = localStorage.getItem('smartinterestx_reminder_date') === today;
    if (dueItems.length && !alreadyNotified) {
      new Notification('SmartInterestX payment reminder', {
        body: `${dueItems.length} transaction${dueItems.length === 1 ? '' : 's'} need attention.`
      });
      localStorage.setItem('smartinterestx_reminder_date', today);
    }
  }, [summary]);

  const pageTitle = navItems.find((item) => item.id === active)?.label || 'Dashboard';

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <Brand />
        <nav className="nav-list">
          <p className="nav-heading">Workspace</p>
          {navItems.map((item) => {
            const Icon = item.icon;
            return <button key={item.id} className={active === item.id ? 'nav-item active' : 'nav-item'} onClick={() => { setActive(item.id); setSidebarOpen(false); }}>
              <Icon size={19} /><span>{item.label}</span>
            </button>;
          })}
        </nav>
        <div className="sidebar-footer">
          <button className="support-card" onClick={() => setModal('help')}>
            <div className="support-icon"><CircleDollarSign size={20} /></div>
            <div><strong>Need help?</strong><span>View documentation</span></div><ChevronRight size={17} />
          </button>
          <button className="profile" onClick={onLogout} title="Sign out">
            <div className="avatar">{user.name.split(' ').map((part) => part[0]).join('').slice(0, 2)}</div>
            <div><strong>{user.name}</strong><span>{user.role} · Sign out</span></div><LogOut size={17} />
          </button>
        </div>
      </aside>
      {sidebarOpen && <button className="overlay" aria-label="Close menu" onClick={() => setSidebarOpen(false)} />}

      <main className="main">
        <header className="topbar">
          <button className="icon-button menu-button" onClick={() => setSidebarOpen(true)}><Menu size={20} /></button>
          <div className="search-box"><Search size={18} /><input ref={searchRef} value={search} onChange={(event) => setSearch(event.target.value)} placeholder={active === 'dashboard' ? 'Search dashboard...' : `Search ${pageTitle.toLowerCase()}...`} /><kbd>⌘ K</kbd></div>
          <div className="top-actions">
            <button className="icon-button" type="button" onClick={onToggleTheme} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}>{theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}</button>
            <div className="notification-holder">
              <button className="icon-button notification" onClick={() => setRemindersOpen((open) => !open)} aria-label="Payment reminders"><Bell size={19} />
                {(summary?.dueSoon?.length || summary?.overdue?.length) ? <span /> : null}
              </button>
              {remindersOpen && <div className="reminder-popover">
                <strong>Payment reminders</strong>
                {!(summary?.dueSoon?.length || summary?.overdue?.length) && <p>No upcoming or overdue transactions.</p>}
                {[...(summary?.overdue || []), ...(summary?.dueSoon || [])].slice(0, 5).map((item) => <div className="reminder-item" key={item._id}>
                  <span>{item.contactId?.name || 'Contact'} · {formatMoney(item.amount)}</span><small>{item.dueDate && new Date(item.dueDate) < new Date() ? 'Overdue' : `Due ${formatDate(item.dueDate)}`}</small>
                </div>)}
                <button className="text-button" onClick={enableReminders}>Enable browser reminders</button>
              </div>}
            </div>
            <button className="top-profile" onClick={() => setModal('profile')} title="Account settings"><div className="avatar small">{initials(user.name)}</div><span>{user.name}</span><Settings size={15} /></button>
          </div>
        </header>
        <div className="content">
          {loadError && <div className="connection-error" role="alert"><strong>API / database unavailable</strong><span>{loadError}</span><button className="secondary-button" onClick={reloadData}>Retry</button></div>}
          {loading ? <div className="loading-card">Loading records from MongoDB...</div> : <>
            {active === 'dashboard' && <Dashboard summary={summary} search={search} contacts={filteredContacts} transactions={filteredTransactions} setActive={setActive} setModal={setModal} downloadBackup={downloadBackup} restoreBackup={restoreBackup} canRestore={user.role === 'admin'} onViewTransaction={setDetailsTransaction} />}
            {active === 'contacts' && <Contacts contacts={filteredContacts} setModal={setModal} setEditing={setEditing} onDelete={deleteContact} onStatement={(contact) => printContactStatement(contact, transactions, payments)} onExport={() => exportCsv('smartinterestx-contacts.csv', ['Name', 'Mobile', 'Email', 'Type', 'Notes'], filteredContacts.map((item) => [item.name, item.mobile, item.email, item.type, item.notes]))} onPrint={() => printDataTable('Contacts', ['Name', 'Mobile', 'Email', 'Type', 'Notes'], filteredContacts.map((item) => [item.name, item.mobile, item.email, item.type, item.notes]))} />}
            {active === 'transactions' && <Transactions transactions={filteredTransactions} contacts={contacts} setModal={setModal} setEditing={setEditing} onDelete={deleteTransaction} onView={setDetailsTransaction} onExport={() => exportCsv('smartinterestx-transactions.csv', ['Contact', 'Type', 'Principal', 'Annual rate %', 'Interest to date', 'Start date', 'Due date', 'Status', 'Paid'], filteredTransactions.map((item) => [item.contactId?.name, item.type, item.amount, item.interestRate, calculateInterest(item.amount, item.interestRate, item.startDate).interest.toFixed(2), formatDate(item.startDate), formatDate(item.dueDate), item.status, item.paidAmount]))} />}
            {active === 'payments' && <Payments payments={payments} transactions={transactions} setModal={setModal} onViewProof={openProof} onExport={() => exportCsv('smartinterestx-payments.csv', ['Date', 'Contact', 'Transaction type', 'Amount', 'Mode', 'Note', 'Proof'], payments.map((item) => [formatDate(item.date), item.transactionId?.contactId?.name, item.transactionId?.type, item.amount, item.mode, item.note, item.proofUrl]))} onPrint={() => printDataTable('Payments', ['Date', 'Contact', 'Transaction type', 'Amount', 'Mode', 'Note'], payments.map((item) => [formatDate(item.date), item.transactionId?.contactId?.name, item.transactionId?.type, formatMoney(item.amount), item.mode, item.note]))} />}
            {active === 'calculator' && <InterestCalculator />}
          </>}
        </div>
      </main>

      {(modal === 'contact' || modal === 'edit-contact') && <ContactDialog contact={editing} onClose={() => { setModal(null); setEditing(null); }} onSubmit={submitContact} />}
      {(modal === 'transaction' || modal === 'edit-transaction') && <TransactionDialog transaction={editing} contacts={contacts} onClose={() => { setModal(null); setEditing(null); }} onSubmit={submitTransaction} />}
      {modal === 'payment' && <PaymentDialog transactions={transactions.filter((item) => item.status !== 'settled')} onClose={() => setModal(null)} onSubmit={submitPayment} />}
      {modal === 'help' && <HelpDialog onClose={() => setModal(null)} />}
      {modal === 'profile' && <ProfileDialog user={user} onClose={() => setModal(null)} onSaved={(updatedUser) => { onUserUpdated(updatedUser); setModal(null); notify('Account settings saved'); }} onError={(message) => notify(message, true)} />}
      {detailsTransaction && <TransactionDetails transaction={detailsTransaction} payments={payments.filter((payment) => payment.transactionId?._id === detailsTransaction._id || payment.transactionId === detailsTransaction._id)} onClose={() => setDetailsTransaction(null)} onPrint={() => printTransactionStatement(detailsTransaction, payments.filter((payment) => payment.transactionId?._id === detailsTransaction._id || payment.transactionId === detailsTransaction._id))} />}
      <ChatAssistant open={chatOpen} onToggle={() => setChatOpen((open) => !open)} />
      {toast && <div className={`toast ${toastError ? 'error' : ''}`}><CheckCircle2 size={18} />{toast}</div>}
    </div>
  );
}

function PageHeader({ eyebrow, title, action, onAction, extra }) {
  return <div className="page-header"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1></div><div className="header-actions">{extra}{action && <button className="primary-button" onClick={onAction}><Plus size={18} />{action}</button>}</div></div>;
}

function Dashboard({ summary, search, contacts, transactions, setActive, setModal, downloadBackup, restoreBackup, canRestore, onViewTransaction }) {
  const data = summary || {};
  const dueCount = (data.dueSoon?.length || 0) + (data.overdue?.length || 0);
  return <>
    <PageHeader eyebrow="PERSONAL FINANCE OVERVIEW" title="Your money, in view" action="Add transaction" onAction={() => setModal('transaction')} extra={<><button className="secondary-button" onClick={downloadBackup}><Download size={15} /> Backup</button>{canRestore && <label className="secondary-button restore-button"><Upload size={15} /> Restore<input type="file" accept="application/json,.json" onChange={restoreBackup} /></label>}</>} />
    {search.trim() && <section className="card dashboard-search-results">
      <div className="card-head"><div><p>Search results for “{search.trim()}”</p><span className="table-hint">{contacts.length} contact{contacts.length === 1 ? '' : 's'} · {transactions.length} transaction{transactions.length === 1 ? '' : 's'}</span></div></div>
      {!contacts.length && !transactions.length ? <EmptyState text="No matching contacts or transactions. Try a name, amount, status, or date." /> : <div className="dashboard-search-list">
        {contacts.slice(0, 5).map((contact) => <button type="button" className="dashboard-search-item" key={`contact-${contact._id}`} onClick={() => setActive('contacts')}>
          <span className="search-result-type">Contact</span><strong>{contact.name}</strong><span>{contact.mobile} · {contact.type}</span><ChevronRight size={16} />
        </button>)}
        {transactions.slice(0, 5).map((transaction) => <button type="button" className="dashboard-search-item" key={`transaction-${transaction._id}`} onClick={() => onViewTransaction(transaction)}>
          <span className="search-result-type">Transaction</span><strong>{transaction.contactId?.name || 'Unknown contact'} · {formatMoney(transaction.amount)}</strong><span>{transaction.type} · {transaction.status} · {formatDate(transaction.dueDate)}</span><ChevronRight size={16} />
        </button>)}
      </div>}
    </section>}
    <div className="stat-grid">
      <StatCard title="Interest to collect" value={formatMoney(data.interestEarned)} icon={ArrowUpRight} tone="blue" />
      <StatCard title="Interest to pay" value={formatMoney(data.interestOwed)} icon={ArrowDownRight} tone="purple" />
      <StatCard title="Receivables" value={formatMoney(data.receivables)} icon={TrendingUp} tone="green" />
      <StatCard title="Payables" value={formatMoney(data.payables)} icon={IndianRupee} tone="orange" />
    </div>
    {dueCount > 0 && <div className="due-banner"><CalendarClock size={19} /><div><strong>{dueCount} payment reminder{dueCount === 1 ? '' : 's'}</strong><span>{data.overdue?.length || 0} overdue · {data.dueSoon?.length || 0} due within 7 days</span></div><button className="text-button" onClick={() => setActive('transactions')}>Review</button></div>}
    <div className="dashboard-grid">
      <section className="card chart-card">
        <div className="card-head"><div><p>Monthly interest flow</p><h3>{formatMoney(data.interestEarned || 0)} earned</h3></div><button className="text-button" onClick={() => setActive('transactions')}>Transactions <ArrowUpRight size={14} /></button></div>
        <MonthlyInterestChart months={data.monthlyInterest || []} />
      </section>
      <section className="card status-card">
        <div className="card-head"><div><p>Portfolio summary</p></div><span className="active-count">{data.activeTransactions || 0} active</span></div>
        <PortfolioDonut given={data.given || 0} taken={data.taken || 0} />
      </section>
    </div>
    <section className="card repayment-trend-card">
      <div className="card-head"><div><p>Repayment trend · last 6 months</p><h3>{formatMoney(data.collected || 0)} collected overall</h3></div></div>
      <RepaymentTrendChart months={data.monthlyRepayments || []} />
    </section>
    <section className="card table-card">
      <div className="card-head"><div><p>Recent transactions</p></div><button className="text-button" onClick={() => setActive('transactions')}>View all <ArrowUpRight size={14} /></button></div>
      <TransactionTable transactions={data.recentTransactions || []} compact onView={onViewTransaction} />
    </section>
  </>;
}

function StatCard({ title, value, icon: Icon, tone }) {
  return <div className="stat-card card"><div className={`stat-icon ${tone}`}><Icon size={20} /></div><div className="stat-main"><p>{title}</p><h2>{value}</h2></div></div>;
}

function MonthlyInterestChart({ months }) {
  const max = Math.max(0, ...months.flatMap((item) => [item.earned, item.owed]));
  return <div className="monthly-chart">
    <div className="monthly-chart-y"><span>{formatMoney(max)}</span><span>{formatMoney(max / 2)}</span><span>₹0</span></div>
    <div className="monthly-chart-bars">{months.map((month) => <div className="monthly-group" key={`${month.month}-${month.earned}`}>
      <div className="monthly-pair">
        <i className="bar disbursed" title={`Earned ${formatMoney(month.earned)}`} style={{ height: `${max ? month.earned / max * 100 : 0}%` }} />
        <i className="bar collected" title={`Owed ${formatMoney(month.owed)}`} style={{ height: `${max ? month.owed / max * 100 : 0}%` }} />
      </div>
      <span>{month.month}</span>
    </div>)}</div>
  </div>;
}

function RepaymentTrendChart({ months }) {
  const max = Math.max(0, ...months.map((item) => item.total));
  return <div className="repayment-chart">
    {months.map((month) => <div className="repayment-month" key={month.month}>
      <span>{month.month}</span>
      <div className="repayment-track"><i style={{ width: `${max ? month.total / max * 100 : 0}%` }} /></div>
      <strong>{formatMoney(month.total)}</strong>
    </div>)}
    {!months.length && <p className="chart-caption">No repayment data yet.</p>}
  </div>;
}

function PortfolioDonut({ given, taken }) {
  const total = given + taken;
  const givenPercent = total ? given / total * 100 : 0;
  return <div className="donut-wrap">
    <div className="donut" style={{ background: total ? `conic-gradient(#677be4 0 ${givenPercent}%, #65c2a5 ${givenPercent}% 100%)` : '#edf0f5' }}><div><strong>{formatMoney(total)}</strong><span>Principal total</span></div></div>
    <div className="status-list"><StatusLine label="Given" value={formatMoney(given)} color="blue" /><StatusLine label="Taken" value={formatMoney(taken)} color="green" /></div>
  </div>;
}

function StatusLine({ label, value, color }) {
  return <div className="status-line"><i className={color} /><div><span>{label}</span><strong>{value}</strong></div></div>;
}

function Contacts({ contacts, setModal, setEditing, onDelete, onStatement, onExport, onPrint }) {
  return <>
    <PageHeader eyebrow="PEOPLE YOU WORK WITH" title="Contacts" action="Add contact" onAction={() => { setEditing(null); setModal('contact'); }} extra={<><button className="secondary-button" onClick={onExport}><FileDown size={15} /> Export CSV</button><button className="secondary-button" onClick={onPrint}><Printer size={15} /> Export PDF</button></>} />
    <section className="card table-card">
      <div className="table-toolbar"><span>{contacts.length} contacts</span><span className="table-hint">Add borrowers and lenders before recording transactions.</span></div>
      <div className="table-wrap"><table><thead><tr><th>Contact</th><th>Mobile / email</th><th>Type</th><th>Added</th><th>Actions</th></tr></thead>
        <tbody>{contacts.map((contact) => <tr key={contact._id}>
          <td><div className="person"><div className="person-avatar">{initials(contact.name)}</div><div><strong>{contact.name}</strong><span>{contact.notes || 'No notes'}</span></div></div></td>
          <td><div className="contact"><span>{contact.mobile}</span><small>{contact.email || 'No email'}</small></div></td>
          <td><StatusBadge status={contact.type} /></td><td>{formatDate(contact.createdAt)}</td>
          <td><div className="row-actions"><button className="more-button" type="button" aria-label={`Print ${contact.name}'s statement`} title="Statement / Save as PDF" onClick={() => onStatement(contact)}><Printer size={15} /></button><RowActions onEdit={() => { setEditing(contact); setModal('edit-contact'); }} onDelete={() => onDelete(contact)} /></div></td>
        </tr>)}</tbody>
      </table>{!contacts.length && <EmptyState text="No contacts yet. Add a borrower or lender to get started." />}
      </div>
    </section>
  </>;
}

function Transactions({ transactions, contacts, setModal, setEditing, onDelete, onView, onExport }) {
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 8;
  const filtered = transactions.filter((item) =>
    (typeFilter === 'all' || item.type === typeFilter) &&
    (statusFilter === 'all' || item.status === statusFilter) &&
    (!dateFrom || String(item.startDate).slice(0, 10) >= dateFrom) &&
    (!dateTo || String(item.startDate).slice(0, 10) <= dateTo)
  );
  const sorted = [...filtered].sort((left, right) => {
    if (sortBy === 'amount') return right.amount - left.amount;
    if (sortBy === 'dueDate') return new Date(left.dueDate || '9999-12-31') - new Date(right.dueDate || '9999-12-31');
    return new Date(right.createdAt || right.startDate) - new Date(left.createdAt || left.startDate);
  });
  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const visiblePage = Math.min(page, pageCount);
  const pageItems = sorted.slice((visiblePage - 1) * pageSize, visiblePage * pageSize);
  return <>
    <PageHeader eyebrow="MONEY GIVEN OR BORROWED" title="Transactions" action="Add transaction" onAction={() => { setEditing(null); setModal('transaction'); }} extra={<><button className="secondary-button" onClick={onExport}><FileDown size={15} /> Export CSV</button><button className="secondary-button" onClick={() => printDataTable('Transactions', ['Contact', 'Direction', 'Principal', 'Rate', 'Interest to date', 'Start date', 'Due date', 'Status', 'Paid'], filtered.map((item) => [item.contactId?.name, item.type, formatMoney(item.amount), `${item.interestRate}%`, formatMoney(calculateInterest(item.amount, item.interestRate, item.startDate).interest), formatDate(item.startDate), formatDate(item.dueDate), item.status, formatMoney(item.paidAmount)]))}><Printer size={15} /> Export PDF</button></>} />
    <section className="card table-card">
      <div className="table-toolbar transaction-toolbar"><span>{filtered.length} of {transactions.length} transactions · {contacts.length} contacts</span><div className="table-filters">
        <label><span>Type</span><select value={typeFilter} onChange={(event) => { setTypeFilter(event.target.value); setPage(1); }}><option value="all">All types</option><option value="given">Given</option><option value="taken">Taken</option></select></label>
        <label><span>Status</span><select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}><option value="all">All statuses</option><option value="active">Active</option><option value="partial">Partial</option><option value="settled">Settled</option></select></label>
        <label><span>From</span><input aria-label="Start date from" type="date" value={dateFrom} onChange={(event) => { setDateFrom(event.target.value); setPage(1); }} /></label>
        <label><span>To</span><input aria-label="Start date to" type="date" value={dateTo} onChange={(event) => { setDateTo(event.target.value); setPage(1); }} /></label>
        <label><span>Sort</span><select value={sortBy} onChange={(event) => { setSortBy(event.target.value); setPage(1); }}><option value="newest">Newest</option><option value="amount">Largest amount</option><option value="dueDate">Due date</option></select></label>
      </div></div>
      <TransactionTable transactions={pageItems} onEdit={(item) => { setEditing(item); setModal('edit-transaction'); }} onDelete={onDelete} onView={onView} />
      {sorted.length > pageSize && <div className="pagination"><span>Page {visiblePage} of {pageCount}</span><button className="secondary-button" disabled={visiblePage === 1} onClick={() => setPage((current) => current - 1)}>Previous</button><button className="secondary-button" disabled={visiblePage === pageCount} onClick={() => setPage((current) => current + 1)}>Next</button></div>}
    </section>
  </>;
}

function TransactionTable({ transactions, compact = false, onEdit, onDelete, onView }) {
  return <div className="table-wrap"><table><thead><tr><th>Contact</th><th>Direction</th><th>Principal</th><th>Rate</th><th>Interest to date</th><th>Status</th>{!compact && <th>Due date</th>}<th>Actions</th></tr></thead>
    <tbody>{transactions.map((item) => {
      const interest = calculateInterest(item.amount, item.interestRate, item.startDate).interest;
      return <tr key={item._id}>
        <td><div className="customer-cell"><div className="mini-avatar">{initials(item.contactId?.name || '?')}</div><strong>{item.contactId?.name || 'Unknown'}</strong></div></td>
        <td><StatusBadge status={item.type} /></td><td><strong>{formatMoney(item.amount)}</strong></td><td>{item.interestRate}% / year</td>
        <td><strong>{formatMoney(interest)}</strong></td><td><StatusBadge status={item.status} /></td>
        {!compact && <td>{formatDate(item.dueDate)}</td>}
        <td><div className="row-actions">{onView && <button className="more-button" type="button" aria-label="View transaction details" title="Transaction details" onClick={() => onView(item)}><Eye size={15} /></button>}{!compact && onEdit && <RowActions onEdit={() => onEdit(item)} onDelete={() => onDelete(item)} />}</div></td>
      </tr>;
    })}</tbody></table>{!transactions.length && <EmptyState text="No transactions yet. Add a contact, then record money given or taken." />}</div>;
}

function Payments({ payments, transactions, setModal, onViewProof, onExport, onPrint }) {
  return <>
    <PageHeader eyebrow="REPAYMENT HISTORY" title="Payments" action="Record payment" onAction={() => setModal('payment')} extra={<><button className="secondary-button" onClick={onExport}><FileDown size={15} /> Export CSV</button><button className="secondary-button" onClick={onPrint}><Printer size={15} /> Export PDF</button></>} />
    <section className="card table-card">
      <div className="table-toolbar"><span>{payments.length} recorded payments</span><span className="table-hint">{transactions.length} transactions</span></div>
      <div className="table-wrap"><table><thead><tr><th>Date</th><th>Contact</th><th>Transaction</th><th>Amount</th><th>Mode</th><th>Proof</th></tr></thead>
        <tbody>{payments.map((payment) => <tr key={payment._id}>
          <td>{formatDate(payment.date)}</td><td><strong>{payment.transactionId?.contactId?.name || 'Unknown'}</strong></td>
          <td><StatusBadge status={payment.transactionId?.type || 'unknown'} /></td><td><strong className="positive-money">{formatMoney(payment.amount)}</strong></td>
          <td><StatusBadge status={payment.mode} /></td>
          <td><div className="row-actions">{payment.proofUrl && <button className="proof-link" type="button" onClick={() => onViewProof(payment)}>Proof</button>}<button className="more-button" type="button" aria-label="Print payment receipt" title="Print / Save receipt as PDF" onClick={() => printPaymentReceipt(payment)}><Printer size={15} /></button></div></td>
        </tr>)}</tbody></table>{!payments.length && <EmptyState text="No payments yet. Record a repayment against an active transaction." />}</div>
    </section>
  </>;
}

function InterestCalculator() {
  const today = new Date().toISOString().slice(0, 10);
  const [values, setValues] = useState({ principal: '100000', annualRate: '12', startDate: today, endDate: today });
  const [calculationType, setCalculationType] = useState('simple');
  const [frequency, setFrequency] = useState('monthly');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function calculate(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/calculator', {
        principal: Number(values.principal),
        annualRate: Number(values.annualRate),
        startDate: values.startDate,
        endDate: values.endDate,
        calculationType,
        frequency
      });
      setResult(data.data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not calculate. Check your API connection.');
    } finally {
      setBusy(false);
    }
  }

  return <>
    <PageHeader eyebrow="SIMPLE & COMPOUND INTEREST" title="Interest calculator" />
    <div className="calculator-grid">
      <form className="card calculator-form" onSubmit={calculate}>
        <h3>Transaction details</h3>
        <div className="field-row">
          <label className="field"><span>Interest method</span><select value={calculationType} onChange={(event) => setCalculationType(event.target.value)}><option value="simple">Simple interest</option><option value="compound">Compound interest</option></select></label>
          {calculationType === 'compound' && <label className="field"><span>Compounding</span><select value={frequency} onChange={(event) => setFrequency(event.target.value)}><option value="daily">Daily</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></label>}
        </div>
        <Field label="Principal amount" prefix="₹"><input type="number" min="1" required value={values.principal} onChange={(e) => setValues({ ...values, principal: e.target.value })} /></Field>
        <Field label="Annual interest rate" suffix="%"><input type="number" min="0" step="0.01" required value={values.annualRate} onChange={(e) => setValues({ ...values, annualRate: e.target.value })} /></Field>
        <div className="field-row"><Field label="Start date"><input type="date" required value={values.startDate} onChange={(e) => setValues({ ...values, startDate: e.target.value })} /></Field><Field label="Calculate until"><input type="date" required value={values.endDate} onChange={(e) => setValues({ ...values, endDate: e.target.value })} /></Field></div>
        {error && <p className="login-error" role="alert">{error}</p>}
        <button className="primary-button full" disabled={busy}>{busy ? 'Calculating...' : 'Calculate simple interest'}</button>
      </form>
      <section className="card emi-result">
        <p>{calculationType === 'compound' ? `Compound interest · ${frequency}` : 'Simple interest'}</p><h2>{formatMoney(result?.interest || 0)}</h2>
        {result ? <div className="calculator-result">
          <div><span>Principal</span><strong>{formatMoney(Number(values.principal))}</strong></div>
          <div><span>Elapsed time</span><strong>{result.days} days</strong></div>
          <div><span>Total payable</span><strong>{formatMoney(result.totalPayable)}</strong></div>
        </div> : <p className="result-hint">{calculationType === 'compound' ? 'Compound interest reinvests accrued interest at each compounding interval.' : 'Enter an amount and date range, then calculate. Formula: principal × annual rate × days ÷ 36,500.'}</p>}
      </section>
    </div>
  </>;
}

function ContactDialog({ contact, onClose, onSubmit }) {
  const [form, setForm] = useState({
    name: contact?.name || '', mobile: contact?.mobile || '', email: contact?.email || '',
    type: contact?.type || 'borrower', notes: contact?.notes || ''
  });
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  return <Modal title={contact ? 'Edit contact' : 'Add contact'} subtitle="Save a borrower or lender in your contact list" onClose={onClose}>
    <form onSubmit={(event) => { event.preventDefault(); onSubmit(form); }}>
      <Field label="Full name"><input required maxLength="120" value={form.name} onChange={(e) => update('name', e.target.value)} placeholder="Contact name" /></Field>
      <Field label="Mobile number"><input required maxLength="24" value={form.mobile} onChange={(e) => update('mobile', e.target.value)} placeholder="+91 98765 43210" /></Field>
      <Field label="Email (optional)"><input type="email" value={form.email} onChange={(e) => update('email', e.target.value)} placeholder="name@example.com" /></Field>
      <label className="field"><span>Contact type</span><select value={form.type} onChange={(e) => update('type', e.target.value)}><option value="borrower">Borrower</option><option value="lender">Lender</option></select></label>
      <Field label="Notes (optional)"><textarea value={form.notes} maxLength="1000" onChange={(e) => update('notes', e.target.value)} placeholder="Additional details" /></Field>
      <ModalActions onClose={onClose} label={contact ? 'Save contact' : 'Add contact'} />
    </form>
  </Modal>;
}

function TransactionDialog({ transaction, contacts, onClose, onSubmit }) {
  const [form, setForm] = useState({
    contactId: transaction?.contactId?._id || transaction?.contactId || contacts[0]?._id || '',
    type: transaction?.type || 'given', amount: transaction?.amount || '',
    interestRate: transaction?.interestRate ?? '12',
    startDate: transaction?.startDate ? new Date(transaction.startDate).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
    dueDate: transaction?.dueDate ? new Date(transaction.dueDate).toISOString().slice(0, 10) : '',
    notes: transaction?.notes || ''
  });
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const preview = form.amount && form.startDate
    ? calculateInterest(Number(form.amount), Number(form.interestRate), form.startDate)
    : null;
  return <Modal title={transaction ? 'Edit transaction' : 'New transaction'} subtitle="Record money given or borrowed with simple interest" onClose={onClose}>
    {!contacts.length ? <div className="empty-hint">Add a borrower or lender contact first.<div className="modal-actions"><button className="primary-button" type="button" onClick={onClose}>Close</button></div></div> : <form onSubmit={(event) => { event.preventDefault(); onSubmit({ ...form, amount: Number(form.amount), interestRate: Number(form.interestRate), dueDate: form.dueDate || null }); }}>
      <label className="field"><span>Contact</span><select required value={form.contactId} onChange={(e) => update('contactId', e.target.value)}>{contacts.map((contact) => <option value={contact._id} key={contact._id}>{contact.name} · {contact.type}</option>)}</select></label>
      <label className="field"><span>Direction</span><select value={form.type} onChange={(e) => update('type', e.target.value)}><option value="given">Given — I lent money</option><option value="taken">Taken — I borrowed money</option></select></label>
      <Field label="Principal amount" prefix="₹"><input required min="1" type="number" value={form.amount} onChange={(e) => update('amount', e.target.value)} placeholder="100000" /></Field>
      <Field label="Annual simple-interest rate" suffix="%"><input required min="0" max="100" step="0.01" type="number" value={form.interestRate} onChange={(e) => update('interestRate', e.target.value)} /></Field>
      <div className="field-row"><Field label="Start date"><input required type="date" value={form.startDate} onChange={(e) => update('startDate', e.target.value)} /></Field><Field label="Due date (optional)"><input type="date" value={form.dueDate} onChange={(e) => update('dueDate', e.target.value)} /></Field></div>
      {preview && <div className="interest-preview"><span>Interest accrued so far ({preview.days} days)</span><strong>{formatMoney(preview.interest)}</strong><small>Calculated using simple interest, not compound interest.</small></div>}
      <Field label="Notes (optional)"><textarea maxLength="1000" value={form.notes} onChange={(e) => update('notes', e.target.value)} placeholder="Transaction notes" /></Field>
      <ModalActions onClose={onClose} label={transaction ? 'Save changes' : 'Save transaction'} />
    </form>}
  </Modal>;
}

function PaymentDialog({ transactions, onClose, onSubmit }) {
  const [transactionId, setTransactionId] = useState(transactions[0]?._id || '');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [mode, setMode] = useState('upi');
  const [note, setNote] = useState('');
  const [proof, setProof] = useState(null);
  return <Modal title="Record payment" subtitle="Save a repayment and optionally attach its receipt" onClose={onClose}>
    {!transactions.length ? <div className="empty-hint">There are no unsettled transactions to pay.<div className="modal-actions"><button className="primary-button" type="button" onClick={onClose}>Close</button></div></div> : <form onSubmit={(event) => {
      event.preventDefault();
      const form = new FormData();
      form.append('transactionId', transactionId);
      form.append('amount', amount);
      form.append('date', date);
      form.append('mode', mode);
      form.append('note', note);
      if (proof) form.append('proof', proof);
      onSubmit(form);
    }}>
      <label className="field"><span>Transaction</span><select required value={transactionId} onChange={(e) => setTransactionId(e.target.value)}>{transactions.map((item) => <option key={item._id} value={item._id}>{item.contactId?.name} · {item.type} · {formatMoney(item.amount)}</option>)}</select></label>
      <Field label="Payment amount" prefix="₹"><input required min="0.01" step="0.01" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="5000" /></Field>
      <div className="field-row"><Field label="Payment date"><input required type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field><label className="field"><span>Payment mode</span><select value={mode} onChange={(e) => setMode(e.target.value)}><option value="upi">UPI</option><option value="bank">Bank transfer</option><option value="cash">Cash</option><option value="other">Other</option></select></label></div>
      <Field label="Receipt / proof (optional)"><input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setProof(e.target.files?.[0] || null)} /><small className="field-help">JPG, PNG, WEBP or PDF, up to 5 MB.</small></Field>
      <Field label="Note (optional)"><textarea maxLength="500" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Payment note" /></Field>
      <ModalActions onClose={onClose} label="Save payment" />
    </form>}
  </Modal>;
}

function TransactionDetails({ transaction, payments, onClose, onPrint }) {
  const interest = calculateInterest(transaction.amount, transaction.interestRate, transaction.startDate).interest;
  const paid = payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
  const outstanding = Math.max(0, transaction.amount + interest - paid);
  return <Modal title="Transaction details" subtitle={`${transaction.contactId?.name || 'Contact'} · ${transaction.type}`} onClose={onClose}>
    <div className="detail-grid">
      <div><span>Principal</span><strong>{formatMoney(transaction.amount)}</strong></div>
      <div><span>Interest rate</span><strong>{transaction.interestRate}% / year</strong></div>
      <div><span>Accrued simple interest</span><strong>{formatMoney(interest)}</strong></div>
      <div><span>Payments received</span><strong>{formatMoney(paid)}</strong></div>
      <div><span>Estimated outstanding</span><strong>{formatMoney(outstanding)}</strong></div>
      <div><span>Status</span><StatusBadge status={transaction.status} /></div>
      <div><span>Start date</span><strong>{formatDate(transaction.startDate)}</strong></div>
      <div><span>Due date</span><strong>{formatDate(transaction.dueDate)}</strong></div>
    </div>
    {transaction.notes && <p className="detail-notes">{transaction.notes}</p>}
    <div className="detail-payments"><strong>Repayment history</strong>{payments.length ? payments.map((payment) =>
      <div key={payment._id}><span>{formatDate(payment.date)} · {payment.mode}</span><strong>{formatMoney(payment.amount)}</strong></div>
    ) : <p>No payments recorded for this transaction.</p>}</div>
    <div className="modal-actions"><button className="secondary-button" type="button" onClick={onClose}>Close</button><button className="primary-button" type="button" onClick={onPrint}><Printer size={15} /> Print / Save PDF</button></div>
  </Modal>;
}

function ProfileDialog({ user, onClose, onSaved, onError }) {
  const [form, setForm] = useState({ name: user.name, email: user.email, currentPassword: '', newPassword: '' });
  const [pending, setPending] = useState(false);
  async function save(event) {
    event.preventDefault();
    setPending(true);
    try {
      const { data } = await api.put('/auth/profile', form);
      onSaved(data.user);
    } catch (error) {
      onError(error.response?.data?.message || 'Could not update account settings.');
    } finally {
      setPending(false);
    }
  }
  return <Modal title="Account settings" subtitle="Update your profile and password" onClose={onClose}>
    <form onSubmit={save}>
      <Field label="Name"><input required maxLength="120" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
      <Field label="Email"><input required type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></Field>
      <div className="settings-divider">Change password (optional)</div>
      <Field label="Current password"><input type="password" autoComplete="current-password" value={form.currentPassword} onChange={(event) => setForm({ ...form, currentPassword: event.target.value })} /></Field>
      <Field label="New password"><input type="password" minLength="8" autoComplete="new-password" value={form.newPassword} onChange={(event) => setForm({ ...form, newPassword: event.target.value })} /></Field>
      <ModalActions onClose={onClose} label={pending ? 'Saving...' : 'Save settings'} />
    </form>
  </Modal>;
}

function ChatAssistant({ open, onToggle }) {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([{ from: 'assistant', text: 'Hi! I can help you find your way around SmartInterestX. Ask about transactions, payments, interest, exports, or reminders.' }]);
  function answer(question) {
    const text = question.toLowerCase();
    if (/^(guide|help|start|features|what can you do)\b/.test(text.trim()) || /show me (a )?guide|getting started/.test(text)) {
      return 'Quick start guide:\n1. Contacts: add the borrower or lender first.\n2. Transactions: record money given or borrowed, rate, dates, and notes. Use the eye icon for details and repayment history.\n3. Payments: choose Record payment, select a transaction, enter the amount, and optionally attach proof. Print a receipt from the printer icon.\n4. Interest: open Interest calculator for simple or daily/monthly/yearly compound interest.\n5. Reports: use the printer icon on a contact for a financial statement, or export tables as CSV. Dashboard Backup downloads JSON; admins can restore a backup.\n6. Reminders and appearance: use the bell for due items and the moon/sun button for dark mode.\nAsk me about any step for more detail.';
    }
    if (/compound|interest|calculator|rate/.test(text)) return 'Open Interest calculator from the left menu. Choose simple or compound interest; compound interest supports daily, monthly, or yearly intervals.';
    if (/payment|repay|receipt/.test(text)) return 'Open Payments and choose Record payment. Select an unsettled transaction, enter the amount and date, and optionally attach proof. Use the receipt icon to print or save a payment receipt as PDF.';
    if (/transaction|loan|borrow|lend|detail/.test(text)) return 'Open Transactions to add, edit, filter by direction/status, sort, and page through records. Select the eye icon for balances, dates, and repayment history.';
    if (/contact|borrower|lender|statement/.test(text)) return 'Add a borrower or lender from Contacts. Use the printer icon on a contact row to prepare a financial statement; choose Save as PDF in your browser print dialog.';
    if (/backup|export|csv|pdf/.test(text)) return 'Use the export buttons on Contacts, Transactions, or Payments to download CSV. The Dashboard Backup button downloads a JSON backup. Print icons open PDF-ready statements/receipts.';
    if (/remind|overdue|notification|due/.test(text)) return 'Use the bell in the top bar to review overdue and upcoming payments. Enable browser reminders there; notifications appear while the app is open.';
    if (/dark|theme|color/.test(text)) return 'Use the moon/sun button in the top bar to switch appearance. Your preference is saved in this browser.';
    if (/profile|password|account|email/.test(text)) return 'Click your name in the top bar to open Account settings. Change your password by entering your current password and a new password of at least eight characters.';
    return 'I can give step-by-step help with contacts, transactions, payments, interest calculations, reminders, exports, account settings, and backups. Try “guide”, “How do I record a payment?”, or “How do I print a statement?”';
  }
  function sendQuestion(question) {
    const cleaned = question.trim();
    if (!cleaned) return;
    setMessages((current) => [...current, { from: 'user', text: cleaned }, { from: 'assistant', text: answer(cleaned) }]);
    setInput('');
  }
  function send(event) {
    event.preventDefault();
    sendQuestion(input);
  }
  return <div className="chat-assistant">
    {open && <section className="chat-panel" aria-label="SmartInterestX help chatbot">
      <header><div><strong>SmartInterestX assistant</strong><span>Guidance for your workspace</span></div><button type="button" onClick={onToggle} aria-label="Close assistant"><X size={17} /></button></header>
      <div className="chat-messages" aria-live="polite">{messages.map((message, index) => <p key={`${index}-${message.from}`} className={`chat-message ${message.from}`}>{message.text}</p>)}</div>
      <div className="chat-suggestions">{['Show me a guide', 'How do I record a payment?', 'How do I print a statement?'].map((question) => <button type="button" key={question} onClick={() => sendQuestion(question)}>{question}</button>)}</div>
      <form className="chat-input" onSubmit={send}><input value={input} onChange={(event) => setInput(event.target.value)} aria-label="Ask the assistant" placeholder="Ask a question..." /><button className="primary-button" aria-label="Send message"><Send size={16} /></button></form>
      <small className="chat-disclaimer">Help assistant · answers are built into the app; no external AI service.</small>
    </section>}
    <button className="chat-launcher" type="button" onClick={onToggle} aria-label={open ? 'Close help assistant' : 'Open help assistant'}>{open ? <X size={22} /> : <MessageCircle size={22} />}<span>{open ? 'Close' : 'Help'}</span></button>
  </div>;
}

function HelpDialog({ onClose }) {
  return <Modal title="SmartInterestX guide" subtitle="The roadmap workflows, implemented for the web" onClose={onClose}>
    <div className="help-content">
      <section><h3>1. Contacts</h3><p>Add each person as a borrower or lender before recording a transaction. Use the contact list to edit or remove contacts.</p></section>
      <section><h3>2. Given / taken transactions</h3><p>Record money you lent (given) or borrowed (taken), annual simple-interest rate, start date, optional due date, and notes. The preview uses principal × annual rate × elapsed days ÷ 36,500.</p></section>
      <section><h3>3. Payments and proof</h3><p>Record repayments against unsettled transactions. Add an optional receipt image or PDF. Uploaded proof files are stored in this server's local uploads folder, not a cloud service.</p></section>
      <section><h3>4. Dashboard and reminders</h3><p>The dashboard summarizes MongoDB records. The bell lists due and overdue transactions. Browser reminders require permission and appear while this app is open.</p></section>
      <section><h3>5. Export and backup</h3><p>Export contact, transaction, and payment tables as CSV. Use Backup on the dashboard to download a JSON copy of the MongoDB records.</p></section>
      <div className="help-note"><strong>MERN only</strong><p>React calls the Express API; Mongoose stores records in MongoDB. No Flutter, Firebase, or Hive. Check <code>http://localhost:5000/api/health</code> for database status.</p></div>
    </div>
    <ModalActions onClose={onClose} label="Got it" />
  </Modal>;
}

function Field({ label, prefix, suffix, children }) {
  return <label className="field"><span>{label}</span><div className={prefix || suffix ? 'input-wrap' : ''}>{prefix && <i>{prefix}</i>}{children}{suffix && <i>{suffix}</i>}</div></label>;
}

function Modal({ title, subtitle, onClose, children }) {
  return <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <div className="modal"><div className="modal-head"><div><h2>{title}</h2><p>{subtitle}</p></div><button type="button" onClick={onClose} aria-label="Close"><X size={19} /></button></div>{children}</div>
  </div>;
}

function ModalActions({ onClose, label }) {
  return <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button" type="submit">{label}</button></div>;
}

function StatusBadge({ status }) {
  return <span className={`status-badge ${status || 'unknown'}`}>{status || 'Unknown'}</span>;
}

function RowActions({ onEdit, onDelete }) {
  return <div className="row-actions"><button className="more-button" type="button" aria-label="Edit" onClick={onEdit}><Pencil size={15} /></button><button className="more-button delete-action" type="button" aria-label="Delete" onClick={onDelete}><Trash2 size={15} /></button></div>;
}

function EmptyState({ text }) {
  return <div className="empty-state"><CircleDollarSign size={28} /><span>{text}</span></div>;
}

function initials(name) {
  return String(name).split(/\s+/).filter(Boolean).map((part) => part[0]).join('').slice(0, 2).toUpperCase();
}

export default App;
