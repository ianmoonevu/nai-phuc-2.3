import React, { useEffect, useState } from 'react';
import {
  Database,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  KeyRound,
  Save
} from 'lucide-react';
import { apiRequest, fetchServerHealth, ServerHealth } from '../lib/serverApi';

interface AdminSupabaseConfigSectionProps {
  onShowToast: (msg: string) => void;
}

export const AdminSupabaseConfigSection: React.FC<AdminSupabaseConfigSectionProps> = ({ onShowToast }) => {
  const [health, setHealth] = useState<ServerHealth | null>(null);
  const [checking, setChecking] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMessage, setPwMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const checkHealth = async () => {
    setChecking(true);
    try {
      const h = await fetchServerHealth();
      setHealth(h);
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    void checkHealth();
  }, []);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMessage(null);
    if (newPassword.length < 10) {
      setPwMessage({ type: 'error', text: 'Mật khẩu mới phải có ít nhất 10 ký tự.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwMessage({ type: 'error', text: 'Xác nhận mật khẩu mới không khớp.' });
      return;
    }
    setPwBusy(true);
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword })
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwMessage({ type: 'success', text: 'Đã đổi mật khẩu Admin trên server thành công.' });
      onShowToast('Admin password updated on server!');
    } catch (err) {
      setPwMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không đổi được mật khẩu. Vui lòng kiểm tra mật khẩu hiện tại.'
      });
    } finally {
      setPwBusy(false);
    }
  };

  const driverLabel =
    health?.driver === 'mysql'
      ? 'MySQL Database'
      : health?.driver === 'file'
        ? 'Persistent File Store (data/cms-store.json)'
        : 'Unknown';

  return (
    <div className="space-y-6">
      {/* Server Health Card */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-bubble border border-[#e5e9ee] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] font-bold text-[#006e21] uppercase tracking-wider bg-[#006e21]/10 px-2.5 py-0.5 rounded-full">
                Self-Hosted Server Backend
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                  health?.ok
                    ? 'bg-[#006e21]/15 text-[#006e21] border border-[#006e21]/30'
                    : 'bg-amber-100 text-amber-900 border border-amber-300'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${health?.ok ? 'bg-[#006e21] animate-pulse' : 'bg-amber-600'}`} />
                {health?.ok ? 'Connected' : 'Checking / Offline'}
              </span>
            </div>
            <h3 className="text-xl font-extrabold text-[#00356a]">
              Trạng thái Máy chủ &amp; Cơ sở dữ liệu
            </h3>
            <p className="text-xs text-[#00356a]/70 mt-1 max-w-2xl">
              Dữ liệu CMS, ảnh upload và yêu cầu tư vấn được lưu trực tiếp trên server Node.js (không phụ thuộc Supabase bên ngoài và không chỉ lưu local trên trình duyệt).
            </p>
          </div>

          <button
            type="button"
            onClick={() => void checkHealth()}
            disabled={checking}
            className="px-4 py-2.5 rounded-xl bg-[#f4f6f8] hover:bg-[#e9edf1] text-[#00356a] border border-[#dce0e6] text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shadow-bubble-sm disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
            <span>Kiểm tra kết nối</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-[#e2e6eb]">
          <div className="p-4 rounded-2xl bg-[#f4f6f8] border border-[#e2e6eb]">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#00356a]/60 flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-[#006e21]" />
              <span>Chế độ lưu trữ</span>
            </div>
            <div className="text-xs font-extrabold text-[#00356a] mt-1">{driverLabel}</div>
          </div>
          <div className="p-4 rounded-2xl bg-[#f4f6f8] border border-[#e2e6eb]">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#00356a]/60 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#006e21]" />
              <span>Xác thực Admin</span>
            </div>
            <div className="text-xs font-extrabold text-[#00356a] mt-1">HttpOnly Session Cookie (bcrypt)</div>
          </div>
          <div className="p-4 rounded-2xl bg-[#f4f6f8] border border-[#e2e6eb]">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#00356a]/60 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#006e21]" />
              <span>Lưu trữ file</span>
            </div>
            <div className="text-xs font-extrabold text-[#00356a] mt-1">uploads/ &amp; private-uploads/</div>
          </div>
        </div>
      </div>

      {/* Change Admin Password Card */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-bubble border border-[#e5e9ee] space-y-5">
        <div>
          <h3 className="text-lg font-extrabold text-[#00356a] flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-[#006e21]" />
            <span>Đổi mật khẩu Admin</span>
          </h3>
          <p className="text-xs text-[#00356a]/70 mt-1">
            Mật khẩu được mã hóa bằng bcrypt (cost 12) trực tiếp trên server. Tối thiểu 10 ký tự.
          </p>
        </div>

        <form onSubmit={handleChangePassword} className="space-y-4 max-w-md">
          <div>
            <label className="block text-xs font-bold uppercase text-[#00356a] mb-1">Mật khẩu hiện tại</label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl text-xs bg-[#f4f6f8] border border-[#dce0e6] text-[#00356a]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-[#00356a] mb-1">Mật khẩu mới (≥ 10 ký tự)</label>
            <input
              type="password"
              required
              minLength={10}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl text-xs bg-[#f4f6f8] border border-[#dce0e6] text-[#00356a]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-[#00356a] mb-1">Nhập lại mật khẩu mới</label>
            <input
              type="password"
              required
              minLength={10}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl text-xs bg-[#f4f6f8] border border-[#dce0e6] text-[#00356a]"
            />
          </div>

          {pwMessage && (
            <div
              role="alert"
              className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 ${
                pwMessage.type === 'success'
                  ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                  : 'bg-rose-50 text-rose-900 border border-rose-200'
              }`}
            >
              {pwMessage.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-[#006e21] shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{pwMessage.text}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={pwBusy}
            className="px-6 py-2.5 rounded-full bg-[#006e21] hover:bg-[#005a1b] text-white text-xs font-bold uppercase tracking-wider shadow-bubble-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{pwBusy ? 'Đang cập nhật…' : 'Cập nhật mật khẩu'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
