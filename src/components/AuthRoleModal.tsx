import { useEffect, useState } from 'react';
import { KeyRound, ShieldCheck, UserCheck, UserPlus, Users, X } from 'lucide-react';
import type { UserProfile, UserRole } from '../types/resqlink';

interface AuthRoleModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: UserProfile | null;
  effectiveRole: UserRole;
  adminClaimed: boolean;
  envPasscodeConfigured: boolean;
  onLogin: (payload: { username?: string; password?: string; admin_passcode?: string }) => Promise<string | null>;
  onRegister: (payload: { username: string; password: string; full_name: string; phone: string }) => Promise<string | null>;
  onBootstrapAdmin: (payload: { username: string; password: string; full_name: string }) => Promise<string | null>;
  onLogout: () => Promise<void>;
  onFetchUsers: () => Promise<UserProfile[]>;
  onCreateUser: (payload: {
    username: string;
    password: string;
    role: UserRole;
    full_name: string;
    phone: string;
  }) => Promise<string | null>;
  onUpdateUserRole: (username: string, role: UserRole, isActive?: boolean) => Promise<string | null>;
}

export function AuthRoleModal({
  open,
  onClose,
  currentUser,
  effectiveRole,
  adminClaimed,
  envPasscodeConfigured,
  onLogin,
  onRegister,
  onBootstrapAdmin,
  onLogout,
  onFetchUsers,
  onCreateUser,
  onUpdateUserRole,
}: AuthRoleModalProps) {
  const [tab, setTab] = useState<'login' | 'register' | 'claim_admin' | 'manage'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [adminPasscode, setAdminPasscode] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<UserRole>('COORDINATOR');
  const [staffUsers, setStaffUsers] = useState<UserProfile[]>([]);
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrMsg(null);
    setOkMsg(null);
    if (effectiveRole === 'ADMIN') {
      setTab('manage');
      onFetchUsers().then(setStaffUsers).catch(() => {});
    } else if (!adminClaimed && !currentUser) {
      setTab('claim_admin');
    } else {
      setTab('login');
    }
  }, [open, effectiveRole, adminClaimed, currentUser, onFetchUsers]);

  if (!open) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrMsg(null);
    const err = await onLogin(
      adminPasscode.trim()
        ? { admin_passcode: adminPasscode.trim() }
        : { username: username.trim(), password },
    );
    setBusy(false);
    if (err) setErrMsg(err);
    else {
      setPassword('');
      setAdminPasscode('');
      onClose();
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrMsg(null);
    const err = await onRegister({
      username: username.trim(),
      password,
      full_name: fullName.trim(),
      phone: phone.trim(),
    });
    setBusy(false);
    if (err) setErrMsg(err);
    else {
      setPassword('');
      onClose();
    }
  };

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrMsg(null);
    const err = await onBootstrapAdmin({
      username: username.trim(),
      password,
      full_name: fullName.trim() || 'System Administrator',
    });
    setBusy(false);
    if (err) setErrMsg(err);
    else {
      setPassword('');
      setOkMsg('Administrator account initialized. You can now create Coordinator and Ambulance accounts.');
      setTab('manage');
      onFetchUsers().then(setStaffUsers).catch(() => {});
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrMsg(null);
    setOkMsg(null);
    const err = await onCreateUser({
      username: username.trim(),
      password,
      role: newStaffRole,
      full_name: fullName.trim(),
      phone: phone.trim(),
    });
    setBusy(false);
    if (err) {
      setErrMsg(err);
    } else {
      setOkMsg(`Created ${newStaffRole} account '${username.trim()}'.`);
      setUsername('');
      setPassword('');
      setFullName('');
      setPhone('');
      onFetchUsers().then(setStaffUsers).catch(() => {});
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-orange-600" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Role-Based Access &amp; Authentication
              </h2>
              <p className="text-[11px] text-slate-500">
                Active Role: <span className="font-mono font-bold text-slate-800">{effectiveRole}</span>
                {currentUser ? ` (${currentUser.username})` : ' (Guest Public Citizen)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close role dialog"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {/* Active session banner */}
          {currentUser && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-emerald-700" />
                <span>
                  Signed in as <strong>{currentUser.first_name || currentUser.username}</strong>{' '}
                  <span className="font-mono bg-slate-200 px-1.5 py-0.5 rounded text-[11px]">
                    {currentUser.role}
                  </span>
                </span>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await onLogout();
                  setTab('login');
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-semibold text-slate-800"
              >
                Sign Out
              </button>
            </div>
          )}

          {/* Mode tabs */}
          <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3">
            <button
              type="button"
              onClick={() => setTab('login')}
              className={`px-3 py-1.5 rounded-lg font-semibold ${
                tab === 'login' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setTab('register')}
              className={`px-3 py-1.5 rounded-lg font-semibold ${
                tab === 'register' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              Public Register
            </button>
            {!adminClaimed && (
              <button
                type="button"
                onClick={() => setTab('claim_admin')}
                className={`px-3 py-1.5 rounded-lg font-semibold ${
                  tab === 'claim_admin'
                    ? 'bg-orange-600 text-white'
                    : 'bg-orange-50 text-orange-800 border border-orange-200'
                }`}
              >
                First-Run: Claim Admin
              </button>
            )}
            {effectiveRole === 'ADMIN' && (
              <button
                type="button"
                onClick={() => {
                  setTab('manage');
                  onFetchUsers().then(setStaffUsers).catch(() => {});
                }}
                className={`px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1 ${
                  tab === 'manage' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Manage Role Accounts
              </button>
            )}
          </div>

          {errMsg && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-lg">{errMsg}</div>
          )}
          {okMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg">
              {okMsg}
            </div>
          )}

          {tab === 'login' && (
            <form onSubmit={handleLogin} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 block">Username</span>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter account username"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 block">Password</span>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </label>
              </div>
              {envPasscodeConfigured && (
                <label className="space-y-1 block">
                  <span className="font-medium text-slate-700 block">
                    Or Server Admin Passcode (Optional)
                  </span>
                  <input
                    type="password"
                    value={adminPasscode}
                    onChange={(e) => setAdminPasscode(e.target.value)}
                    placeholder="Server-configured admin passcode"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </label>
              )}
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg disabled:opacity-50"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {busy ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          )}

          {tab === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3">
              <p className="text-slate-600">
                Public registration creates a citizen (<span className="font-mono">PUBLIC</span>)
                account. Coordinator and Ambulance personnel accounts are provisioned by an
                Administrator.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 block">Username *</span>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 block">Password (min 6 chars) *</span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 block">Full Name</span>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 block">Phone (Optional)</span>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-lg disabled:opacity-50"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {busy ? 'Creating...' : 'Create Public Account'}
              </button>
            </form>
          )}

          {tab === 'claim_admin' && !adminClaimed && (
            <form onSubmit={handleClaimAdmin} className="space-y-3">
              <div className="p-3 bg-orange-50 border border-orange-200 rounded-lg text-orange-950">
                No Administrator account exists in SQLite yet. Claim the first Admin account now so
                you can log in, provision <strong>Coordinator</strong> and{' '}
                <strong>Ambulance Personnel</strong> users, and manage verification/dispatch workflows.
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 block">Admin Username *</span>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. admin"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 block">Admin Password *</span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 chars"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 block">Display Name</span>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="System Administrator"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white font-semibold rounded-lg disabled:opacity-50"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {busy ? 'Initializing...' : 'Claim Administrator Account'}
              </button>
            </form>
          )}

          {tab === 'manage' && effectiveRole === 'ADMIN' && (
            <div className="space-y-4">
              <form onSubmit={handleCreateStaff} className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="font-semibold text-slate-900">Create Staff / Role Account</div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Username *"
                    className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password *"
                    className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full name"
                    className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  />
                  <select
                    value={newStaffRole}
                    onChange={(e) => setNewStaffRole(e.target.value as UserRole)}
                    className="px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                  >
                    <option value="COORDINATOR">COORDINATOR</option>
                    <option value="AMBULANCE">AMBULANCE</option>
                    <option value="PUBLIC">PUBLIC</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg disabled:opacity-50"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Create Account
                </button>
              </form>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-900 text-white">
                    <tr>
                      <th className="py-2 px-3">Username</th>
                      <th className="py-2 px-3">Name</th>
                      <th className="py-2 px-3">Role</th>
                      <th className="py-2 px-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {staffUsers.map((u) => (
                      <tr key={u.username}>
                        <td className="py-2 px-3 font-mono font-semibold">{u.username}</td>
                        <td className="py-2 px-3">{u.first_name || '—'}</td>
                        <td className="py-2 px-3">
                          <select
                            aria-label={`Role for ${u.username}`}
                            value={u.role}
                            onChange={async (e) => {
                              const err = await onUpdateUserRole(
                                u.username,
                                e.target.value as UserRole,
                              );
                              if (!err) onFetchUsers().then(setStaffUsers).catch(() => {});
                            }}
                            className="px-2 py-1 border border-slate-300 rounded bg-white font-mono"
                          >
                            <option value="PUBLIC">PUBLIC</option>
                            <option value="COORDINATOR">COORDINATOR</option>
                            <option value="AMBULANCE">AMBULANCE</option>
                            <option value="ADMIN">ADMIN</option>
                          </select>
                        </td>
                        <td className="py-2 px-3 text-right">
                          <span className={u.is_active ? 'text-emerald-700 font-semibold' : 'text-slate-400'}>
                            {u.is_active ? 'Active' : 'Disabled'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Role capabilities reference */}
          <div className="border-t border-slate-200 pt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-600">
            <div className="p-2 bg-slate-50 rounded-lg">
              <div className="font-bold text-slate-900">PUBLIC</div>
              <div>Submit public report, view map &amp; hospital directory</div>
            </div>
            <div className="p-2 bg-slate-50 rounded-lg">
              <div className="font-bold text-slate-900">COORDINATOR</div>
              <div>Verify/reject, link duplicates, assign ambulance/hospital</div>
            </div>
            <div className="p-2 bg-slate-50 rounded-lg">
              <div className="font-bold text-slate-900">AMBULANCE</div>
              <div>Update fleet availability, advance En route / Arrived</div>
            </div>
            <div className="p-2 bg-slate-50 rounded-lg">
              <div className="font-bold text-slate-900">ADMIN</div>
              <div>Full system access, role accounts &amp; DB reset</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
