import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAppTranslation } from '../../hooks/useAppTranslation';
import { useAppStore } from '../../context/AppStore';
import { useToastStore } from '../../store/useToastStore';
import { useRemoteConfig } from '../../hooks/useRemoteConfig';
import { DEFAULT_REMOTE_CONFIG, type RemoteConfig } from '../../lib/adminConfig';
import { collection, doc, getDocs, addDoc, orderBy, query, where, limit, updateDoc, deleteDoc, setDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../../firebase';
import { SEED_POLLS, generateMorePolls, dedupePollsByQuestion } from '../../data/polls';
import { cn } from '../../lib/utils';
import { isBootstrapAdminEmail } from '../../lib/adminConfig';
import { Shield, Users, Flag, Settings, RefreshCw, Check, Inbox, Ghost, History } from 'lucide-react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { useModalStore } from '../../store/useModalStore';
import {
  fetchConfessionModerationQueue,
  moderateConfessionNote,
  type ConfessionModerationAction,
} from '../../lib/confessionsApi';
import type { ConfessionModerationRow, ConfessionStatus } from '../../data/confessions';

type Tab = 'flags' | 'users' | 'reports' | 'confessions' | 'data' | 'audit';

interface FirestoreUserDoc extends Record<string, unknown> {
  id: string;
  name?: string;
  handle?: string;
  photoURL?: string | null;
  role?: string;
  banUntil?: number;
  banReason?: string;
}

interface ReportRow {
  id: string;
  targetPath?: string;
  targetLabel?: string;
  reason?: string;
  note?: string;
  status?: string;
  createdAt?: any;
}

interface DataRequestRow {
  id: string;
  userId?: string;
  userName?: string;
  contact?: string;
  type?: 'export' | 'delete';
  status?: 'pending' | 'done';
  createdAt?: any;
}

interface AdminAuditRow {
  id: string;
  action?: string;
  target?: string;
  details?: Record<string, unknown>;
  actorUid?: string;
  actorEmail?: string | null;
  createdAt?: any;
}

export const AdminPage: React.FC = () => {
  const { t, currentLang } = useAppTranslation();
  const [tab, setTab] = useState<Tab>('flags');
  const { config, loaded } = useRemoteConfig();
  const [draft, setDraft] = useState<RemoteConfig>(config);
  const [busy, setBusy] = useState(false);
  const [users, setUsers] = useState<FirestoreUserDoc[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [confessionQueue, setConfessionQueue] = useState<ConfessionModerationRow[]>([]);
  const [dataRequests, setDataRequests] = useState<DataRequestRow[]>([]);
  const [auditRows, setAuditRows] = useState<AdminAuditRow[]>([]);
  const [seedingPolls, setSeedingPolls] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{ run: () => Promise<void> } | null>(null);
  const confirmPanelRef = useRef<HTMLDivElement>(null);
  const confirmOpen = pendingConfirm !== null;
  useDialogA11y(confirmPanelRef, { active: confirmOpen, onClose: () => setPendingConfirm(null) });

  // Merkezi modal kaydına kendini yazdır (DailyPollModal self-registration deseni).
  useEffect(() => {
    if (!confirmOpen) return;
    useModalStore.getState().open('adminConfirm');
    return () => {
      useModalStore.getState().close('adminConfirm');
    };
  }, [confirmOpen]);
  const [loading, setLoading] = useState(false);
  const { addToast } = useToastStore();
  const { currentUser, userProfile } = useAppStore();
  const canManageRoles = isBootstrapAdminEmail(currentUser?.email, currentUser?.emailVerified) || userProfile.role === 'admin';

  // Taslağı yalnız ilk yüklemede config ile kur; sonraki uzak güncellemeler
  // kayıtsız düzenlemeyi ezmesin.
  const draftInitializedRef = useRef(false);
  useEffect(() => {
    if (loaded && !draftInitializedRef.current) {
      setDraft(config);
      draftInitializedRef.current = true;
    }
  }, [config, loaded]);

  /**
   * Denetim izi: kim, ne zaman, hangi hedefe ne yaptı. `adminActions` yalnız
   * admin/moderatör tarafından ve kendi adına yazılabilir (firestore.rules).
   */
  const logAdminAction = async (action: string, target: string, details: Record<string, unknown> = {}): Promise<boolean> => {
    if (!currentUser) return false;
    try {
      await addDoc(collection(db, 'adminActions'), {
        action,
        target,
        details,
        actorUid: currentUser.uid,
        actorEmail: currentUser.email ?? null,
        createdAt: serverTimestamp(),
      });
      return true;
    } catch (err) {
      // Denetim kaydı başarısız olsa da asıl işlem geri alınmaz; konsola düş.
      console.warn('Admin audit log failed:', err);
      return false;
    }
  };

  const auditOrWarn = async (action: string, target: string, details: Record<string, unknown> = {}) => {
    const ok = await logAdminAction(action, target, details);
    if (!ok) addToast(t('admin_audit_failed', { defaultValue: 'Denetim kaydı yazılamadı' }), 'error');
  };

  // Yıkıcı admin işlemleri (ban/rol/içerik silme) tek tıklamayla uygulanmaz.
  const askConfirm = (run: () => Promise<void>) => setPendingConfirm({ run });
  const executeConfirmed = () => {
    const pending = pendingConfirm;
    setPendingConfirm(null);
    if (pending) void pending.run();
  };

  // `createdAt` alanı olmayan eski dokümanlar orderBy sorgusuna girmez;
  // sıralı sonuç boşsa düz listeye düşüp istemci tarafında sırala (kullanıcı
  // listesindeki desenin aynısı).
  const createdAtMs = (value: unknown): number => {
    if (typeof value === 'number') return value;
    if (typeof value === 'string') {
      const parsed = Date.parse(value);
      return Number.isNaN(parsed) ? 0 : parsed;
    }
    const maybe = value as { toMillis?: unknown } | null;
    return maybe && typeof maybe.toMillis === 'function' ? (maybe.toMillis as () => number)() : 0;
  };

  const fetchRecentDocs = async (collectionName: string, onlyStatus?: string) => {
    const base = collection(db, collectionName);
    try {
      const snap = await getDocs(
        onlyStatus
          ? query(base, where('status', '==', onlyStatus), orderBy('createdAt', 'desc'), limit(50))
          : query(base, orderBy('createdAt', 'desc'), limit(50)),
      );
      const rows = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
      if (rows.length > 0) return rows;
    } catch {
      // Aşağıdaki düz liste fallback'ine düş.
    }
    const snap = onlyStatus
      ? await getDocs(query(base, where('status', '==', onlyStatus), limit(200)))
      : await getDocs(query(base, limit(50)));
    const rows = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
    rows.sort((a: any, b: any) => createdAtMs(b.createdAt) - createdAtMs(a.createdAt));
    return rows.slice(0, 50);
  };

  const loadUsers = async () => {
    setLoading(true);
    try {
      // `joinedAt` alanı olmayan eski kayıtlar `orderBy` sorgusundan düşer
      // (Firestore sıralama alanı bulunmayan dokümanları atlar). Bu yüzden
      // sıralı sorgu boş dönerse düz listeye düşüp istemci tarafında sıralarız.
      let rows: FirestoreUserDoc[] = [];
      try {
        const snap = await getDocs(query(collection(db, 'users'), orderBy('joinedAt', 'desc'), limit(50)));
        rows = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
      } catch {
        rows = [];
      }
      if (rows.length === 0) {
        const snap = await getDocs(query(collection(db, 'users'), limit(50)));
        rows = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
        rows.sort((a, b) => {
          const at = typeof a.joinedAt === 'number' ? a.joinedAt : 0;
          const bt = typeof b.joinedAt === 'number' ? b.joinedAt : 0;
          return bt - at;
        });
      }
      setUsers(rows);
    } catch {
      addToast(t('admin_users_load_failed', { defaultValue: 'Kullanıcılar yüklenemedi' }), 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadReports = async () => {
    setLoading(true);
    try {
      // Yalnız açık şikayetler kuyrukta görünür; arşivlenenler `resolved` olur (G-10).
      setReports(await fetchRecentDocs('reports', 'open'));
    } catch {
      addToast(t('admin_reports_load_failed', { defaultValue: 'Şikayetler yüklenemedi' }), 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadAuditLog = async () => {
    setLoading(true);
    try {
      setAuditRows(await fetchRecentDocs('adminActions'));
    } catch {
      addToast(t('admin_audit_load_failed'), 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadDataRequests = async () => {
    setLoading(true);
    try {
      setDataRequests(await fetchRecentDocs('dataRequests'));
    } catch {
      addToast(t('admin_data_load_failed', { defaultValue: 'Veri talepleri yüklenemedi' }), 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadConfessionQueue = async () => {
    setLoading(true);
    try {
      setConfessionQueue(await fetchConfessionModerationQueue());
    } catch (err) {
      console.warn('Confession queue load failed:', err);
      addToast(t('admin_confessions_load_failed'), 'error');
    } finally {
      setLoading(false);
    }
  };

  const runConfessionModeration = async (
    row: ConfessionModerationRow,
    action: ConfessionModerationAction,
  ) => {
    setBusy(true);
    try {
      await moderateConfessionNote(row.id, action);
      await auditOrWarn(`confession_${action}`, `confessions/${row.id}`, {
        reportCount: row.reportCount,
        topic: row.topic,
      });
      const nextStatus: ConfessionStatus | null =
        action === 'hide' ? 'hidden' : action === 'remove' ? 'removed' : action === 'restore' ? 'visible' : null;
      setConfessionQueue((prev) => {
        if (action === 'dismiss') return prev.filter((item) => item.id !== row.id);
        return prev.map((item) =>
          item.id === row.id
            ? { ...item, status: nextStatus ?? item.status }
            : item,
        );
      });
      addToast(t('admin_confession_action_done'), 'success');
    } catch (err) {
      console.warn('Confession moderation failed:', err);
      addToast(t('admin_action_failed'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const markDataRequestDone = async (row: DataRequestRow) => {
    try {
      await updateDoc(doc(db, 'dataRequests', row.id), { status: 'done' });
      setDataRequests(prev => prev.map(x => (x.id === row.id ? { ...x, status: 'done' } : x)));
      await auditOrWarn('data_request_done', `dataRequests/${row.id}`, { type: row.type ?? null });
      addToast(t('admin_data_done', { defaultValue: 'Talep tamamlandı olarak işaretlendi' }), 'success');
    } catch {
      addToast(t('admin_action_failed', { defaultValue: 'İşlem başarısız' }), 'error');
    }
  };

  // Seed havuzu soru metnine göre tekildir; etiket/toast sayısı bu gerçek
  // uzunluktan gelir (sabit bir toplam iddiası yok).
  const seedPollPool = dedupePollsByQuestion([...SEED_POLLS, ...generateMorePolls(35)]);
  const seedPollCount = seedPollPool.length;
  // Admin çevirileri (i18nAdmin) hâlâ sabit "50" içeriyor; sayı gerçek toplamdan
  // gelsin diye metindeki 50 token'ı gerçek uzunlukla değiştirilir. Çeviriler
  // {{count}} interpolasyonuna geçerse replace etkisiz kalır, metin doğru üretilir.
  const withSeedPollCount = (text: string, count: number = seedPollCount) =>
    text.replace('50', String(count));

  const seedPolls = async () => {
    setSeedingPolls(true);
    try {
      const allPolls = seedPollPool;
      // Kural, oy yazımında `votes` anahtarlarının birebir korunmasını ister.
      // Votes alanı olmayan (yeni/eski) dokümana sıfır haritası ekle; alanı
      // zaten olan dokümanda mevcut oylara dokunma.
      const existingSnap = await getDocs(collection(db, 'polls'));
      const existingHasVotes = new Map<string, boolean>(
        existingSnap.docs.map((d) => {
          const votes = (d.data() as { votes?: unknown }).votes;
          return [d.id, votes != null && typeof votes === 'object'];
        })
      );
      const batch = writeBatch(db);
      allPolls.forEach((pollItem, index) => {
        const docId = `poll_${index}`;
        const ref = doc(collection(db, 'polls'), docId);
        const base = { pollIndex: index, createdAt: new Date().toISOString() };
        if (existingHasVotes.get(docId)) {
          batch.set(ref, { ...pollItem, ...base }, { merge: true });
        } else {
          const votes = Object.fromEntries(pollItem.options.map((o) => [o.id, 0]));
          batch.set(ref, { ...pollItem, votes, ...base }, { merge: true });
        }
      });
      await batch.commit();
      addToast(withSeedPollCount(t('admin_polls_seeded', { count: allPolls.length, defaultValue: '{{count}} anket yüklendi ✓' }), allPolls.length), 'success');
    } catch (e) {
      console.error('Poll seed failed:', e);
      addToast(t('admin_polls_seed_failed', 'Anketler yüklenemedi (admin yetkisi gerekebilir)'), 'error');
    } finally {
      setSeedingPolls(false);
    }
  };

  useEffect(() => {
    if (tab === 'users') loadUsers();
    if (tab === 'reports') loadReports();
    if (tab === 'confessions') loadConfessionQueue();
    if (tab === 'data') loadDataRequests();
    if (tab === 'audit') loadAuditLog();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const saveConfig = async () => {
    setBusy(true);
    try {
      await setDoc(doc(db, 'config', 'app'), draft, { merge: true });
      addToast(t('admin_config_saved', { defaultValue: 'Ayarlar kaydedildi' }), 'success');
    } catch (err) {
      console.warn('Admin save failed:', err);
      addToast(t('admin_config_failed', { defaultValue: 'Kaydedilemedi' }), 'error');
    } finally { setBusy(false); }
  };

  const toggleBan = async (u: FirestoreUserDoc) => {
    const target = { ...u };
    const banning = !target.banUntil || target.banUntil < Date.now();
    try {
      await updateDoc(doc(db, 'users', u.id), {
        banUntil: banning ? Date.now() + 1000 * 60 * 60 * 24 * 7 : 0, // 7 gün
        banReason: banning ? t('admin_ban_reason_default', { defaultValue: 'Yönetici işlemi' }) : '',
      });
      await auditOrWarn(banning ? 'ban_user' : 'unban_user', `users/${u.id}`, {
        days: banning ? 7 : 0,
        name: u.name ?? null,
      });
      addToast(banning ? t('admin_user_banned', { defaultValue: 'Kullanıcı banlandı (7 gün)' }) : t('admin_user_unbanned', { defaultValue: 'Ban kaldırıldı' }), 'success');
      loadUsers();
    } catch (err) {
      console.warn('Ban failed:', err);
      addToast(t('admin_action_failed', { defaultValue: 'İşlem başarısız' }), 'error');
    }
  };

  const changeRole = async (u: FirestoreUserDoc, nextRole: 'user' | 'moderator' | 'admin') => {
    if (!canManageRoles || busy) return;
    if (u.id === currentUser?.uid && nextRole !== 'admin') {
      addToast(t('admin_role_self_blocked', { defaultValue: 'Kendi admin rolünü kaldıramazsın' }), 'error');
      return;
    }
    setBusy(true);
    try {
      await updateDoc(doc(db, 'users', u.id), { role: nextRole });
      await auditOrWarn('change_role', `users/${u.id}`, {
        from: u.role ?? 'user',
        to: nextRole,
        name: u.name ?? null,
      });
      setUsers(prev => prev.map(x => (x.id === u.id ? { ...x, role: nextRole } : x)));
      addToast(t('admin_role_changed', { defaultValue: 'Rol güncellendi' }), 'success');
    } catch (err) {
      console.warn('Role change failed:', err);
      addToast(t('admin_action_failed', { defaultValue: 'İşlem başarısız' }), 'error');
    } finally {
      setBusy(false);
    }
  };

  const resolveReport = async (row: ReportRow) => {
    setBusy(true);
    try {
      // Silmek yerine çözüldü olarak işaretle; kayıt denetim için durur.
      await updateDoc(doc(db, 'reports', row.id), { status: 'resolved' });
      await auditOrWarn('resolve_report', `reports/${row.id}`, { targetPath: row.targetPath ?? null, reason: row.reason ?? null });
      addToast(t('admin_report_resolved', { defaultValue: 'Şikayet çözüldü' }), 'success');
      setReports(prev => prev.filter(x => x.id !== row.id));
    } catch { addToast(t('admin_action_failed', { defaultValue: 'İşlem başarısız' }), 'error'); } finally { setBusy(false); }
  };

  // `users` kasıtlı olarak yok: rapor üzerinden kullanıcı dokümanı silinmez.
  const ALLOWED_REPORT_TARGETS = new Set([
    'socialFeed', 'globalChat', 'animeComments', 'forumPosts', 'recentActivities',
    'sharedLives', 'customLists', 'animeReviews', 'chatRooms', 'roomRequests',
    'watchPartyRooms', 'polls', 'confessions', 'confessionReactions',
  ]);

  const deleteTarget = async (row: ReportRow) => {
    if (!row.targetPath) return;
    // Raporu gönderen keyfi bir doküman yolu işaretleyemez (ör. users/... engellenir)
    const col = row.targetPath.split('/')[0];
    if (!ALLOWED_REPORT_TARGETS.has(col)) {
      addToast(t('admin_target_invalid', { defaultValue: 'Geçersiz hedef yolu' }), 'error');
      return;
    }
    setBusy(true);
    try {
      await deleteDoc(doc(db, row.targetPath));
      await deleteDoc(doc(db, 'reports', row.id));
      await auditOrWarn('delete_reported_content', row.targetPath, { reportId: row.id, reason: row.reason ?? null });
      addToast(t('admin_content_deleted', { defaultValue: 'İçerik silindi' }), 'success');
      setReports(prev => prev.filter(x => x.id !== row.id));
    } catch (err) {
      console.warn('Delete failed:', err);
      addToast(t('admin_delete_failed', { defaultValue: 'İçerik silinemedi' }), 'error');
    } finally { setBusy(false); }
  };

  const flagKeys = Object.keys(draft.featureFlags ?? DEFAULT_REMOTE_CONFIG.featureFlags);

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-16">
      <div className="flex flex-wrap items-center gap-3 justify-between border-b-4 border-white/20 pb-4">
        <div>
          <h1 className="text-3xl font-black uppercase text-white tracking-tight flex items-center gap-3">
            <Shield className="text-amber-400" size={28} />
            {t('admin_panel_title', 'Admin Panel')}
          </h1>
          <p className="text-xs text-neutral-400 font-bold uppercase tracking-wider">{t('admin_panel_desc', 'Ayarlar, kullanıcılar ve şikayetler')}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {([
          { id: 'flags', icon: Settings, label: t('admin_tab_flags', 'Ayarlar') },
          { id: 'users', icon: Users, label: t('admin_tab_users', 'Kullanıcılar') },
          { id: 'reports', icon: Flag, label: t('admin_tab_reports', 'Şikayetler') },
          { id: 'confessions', icon: Ghost, label: t('admin_tab_confessions') },
          { id: 'data', icon: Inbox, label: t('admin_tab_data', 'Veri Talepleri') },
          { id: 'audit', icon: History, label: t('admin_tab_audit') },
        ] as const).map((tabItem) => {
          const Icon = tabItem.icon;
          const active = tab === tabItem.id;
          return (
            <button
              key={tabItem.id}
              onClick={() => setTab(tabItem.id)}
              className={cn(
                'px-4 py-2 border-2 font-black uppercase text-xs flex items-center gap-2 transition-colors cursor-pointer',
                active ? 'bg-white text-black border-white' : 'bg-black text-neutral-400 border-white/20 hover:border-white hover:text-white'
              )}
            >
              <Icon size={14} />
              {tabItem.label}
            </button>
          );
        })}
      </div>

      {tab === 'flags' && (
        <section className="bg-neutral-900 border-2 border-white/20 p-4 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-black uppercase text-white">{t('admin_section_config', 'Genel Ayarlar')}</h2>
            <button onClick={saveConfig} disabled={busy} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black uppercase text-xs border-2 border-white flex items-center gap-2 cursor-pointer disabled:opacity-50">
              {busy ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />}
              {t('admin_save', 'Kaydet')}
            </button>
          </div>
          <label className="flex items-center gap-3 border-2 border-white/20 p-4 cursor-pointer hover:border-amber-400">
            <input type="checkbox" className="w-5 h-5" checked={!!draft.maintenanceMode} onChange={(e) => setDraft(d => ({ ...d, maintenanceMode: e.target.checked }))} />
            <span className="text-sm font-black uppercase text-white">{t('admin_maintenance_mode', 'Bakım modu')}</span>
            <span className="text-[10px] text-neutral-500 ml-auto">{t('admin_maintenance_hint', 'Açıkken salt-okuma, yazma kapalı')}</span>
          </label>
          <div className="border-2 border-white/20 p-4 space-y-2">
            <h3 className="text-xs font-black uppercase text-white">{t('admin_announcement_title', 'Duyuru Banner')}</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase">TR
                <textarea rows={2} value={draft.announcement?.tr || ''} onChange={(e) => setDraft(d => ({ ...d, announcement: { ...(d.announcement || { tr: '', en: '', type: 'info' }), tr: e.target.value } }))} className="w-full mt-1 bg-black border-2 border-white/20 text-white text-xs p-2" />
              </label>
              <label className="text-[10px] font-black text-neutral-400 uppercase">EN
                <textarea rows={2} value={draft.announcement?.en || ''} onChange={(e) => setDraft(d => ({ ...d, announcement: { ...(d.announcement || { tr: '', en: '', type: 'info' }), en: e.target.value } }))} className="w-full mt-1 bg-black border-2 border-white/20 text-white text-xs p-2" />
              </label>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <select value={draft.announcement?.type || 'info'} onChange={(e) => setDraft(d => ({ ...d, announcement: { ...(d.announcement || { tr: '', en: '', type: 'info' }), type: e.target.value as any } }))} className="bg-black text-white border-2 border-white/20 px-2 py-1 text-xs font-black uppercase">
                <option value="info">{t('admin_ann_info', 'Bilgi')}</option>
                <option value="warning">{t('admin_ann_warning', 'Uyarı')}</option>
                <option value="success">{t('admin_ann_success', 'Başarı')}</option>
                <option value="critical">{t('admin_ann_critical', 'Kritik')}</option>
              </select>
              <label className="text-[10px] font-black text-neutral-400 uppercase flex items-center gap-2">{t('admin_ann_starts', 'Başlangıç')}
                <input type="datetime-local" value={draft.announcement?.startsAt?.slice(0,16) || ''} onChange={(e) => setDraft(d => ({ ...d, announcement: { ...(d.announcement || { tr: '', en: '', type: 'info' }), startsAt: e.target.value ? new Date(e.target.value).toISOString() : undefined } }))} className="bg-black text-white border-2 border-white/20 px-2 py-1 text-xs" />
              </label>
              <label className="text-[10px] font-black text-neutral-400 uppercase flex items-center gap-2">{t('admin_ann_ends', 'Bitiş')}
                <input type="datetime-local" value={draft.announcement?.endsAt?.slice(0,16) || ''} onChange={(e) => setDraft(d => ({ ...d, announcement: { ...(d.announcement || { tr: '', en: '', type: 'info' }), endsAt: e.target.value ? new Date(e.target.value).toISOString() : undefined } }))} className="bg-black text-white border-2 border-white/20 px-2 py-1 text-xs" />
              </label>
              {(draft.announcement?.tr || draft.announcement?.en) && (
                <button onClick={() => setDraft(d => ({ ...d, announcement: null }))} className="px-3 py-1 bg-rose-700 hover:bg-rose-600 text-white text-xs font-black uppercase border border-white/30 cursor-pointer">{t('admin_announcement_clear', 'Kaldır')}</button>
              )}
            </div>
          </div>
          <div className="border-2 border-white/20 p-4 space-y-2">
            <h3 className="text-xs font-black uppercase text-white">{t('admin_chat_event_title', 'Canlı Sohbet Etkinliği')}</h3>
            <p className="text-[10px] text-neutral-500">{t('admin_chat_event_hint', 'Sohbete özel etkinlik bandını ve RSVP sayacını açar. Boş bırakılırsa bant tamamen gizlenir.')}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase">TR
                <textarea rows={2} value={draft.chatEvent?.tr || ''} onChange={(e) => setDraft(d => ({ ...d, chatEvent: { ...(d.chatEvent || { tr: '', en: '' }), tr: e.target.value } }))} className="w-full mt-1 bg-black border-2 border-white/20 text-white text-xs p-2" placeholder="Ör: Cuma 21:00 — 1. Sezon Finali İzleme Gecesi!" />
              </label>
              <label className="text-[10px] font-black text-neutral-400 uppercase">EN
                <textarea rows={2} value={draft.chatEvent?.en || ''} onChange={(e) => setDraft(d => ({ ...d, chatEvent: { ...(d.chatEvent || { tr: '', en: '' }), en: e.target.value } }))} className="w-full mt-1 bg-black border-2 border-white/20 text-white text-xs p-2" placeholder="e.g. Friday 9pm — Season 1 finale watch night!" />
              </label>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <label className="text-[10px] font-black text-neutral-400 uppercase flex items-center gap-2">{t('admin_chat_event_date', 'Tarih/Saat')}
                <input type="text" value={draft.chatEvent?.date || ''} onChange={(e) => setDraft(d => ({ ...d, chatEvent: { ...(d.chatEvent || { tr: '', en: '' }), date: e.target.value || undefined } }))} className="bg-black text-white border-2 border-white/20 px-2 py-1 text-xs" placeholder={t('admin_event_date_placeholder', 'Ör: Cuma 21:00')} />
              </label>
              {(draft.chatEvent?.tr || draft.chatEvent?.en) && (
                <button onClick={() => setDraft(d => ({ ...d, chatEvent: null }))} className="px-3 py-1 bg-rose-700 hover:bg-rose-600 text-white text-xs font-black uppercase border border-white/30 cursor-pointer">{t('admin_chat_event_clear', 'Kaldır')}</button>
              )}
            </div>
          </div>
          <div className="border-2 border-white/20 p-4 flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h3 className="text-xs font-black uppercase text-white">{t('admin_polls_title', 'Günün Anketi')}</h3>
              <p className="text-[10px] text-neutral-500">{withSeedPollCount(t('admin_polls_hint', { count: seedPollCount, defaultValue: '{{count}} anketlik havuzu bir kez yükler (idempotent)' }))}</p>
            </div>
            <button onClick={seedPolls} disabled={seedingPolls} className="px-4 py-2 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-black text-xs font-black uppercase tracking-wider border-2 border-black cursor-pointer">
              {seedingPolls ? '...' : withSeedPollCount(t('admin_polls_seed', { count: seedPollCount, defaultValue: "Anketleri Seed'le ({{count}})" }))}
            </button>
          </div>
          <div className="space-y-2">
            {flagKeys.map((key) => {
              const raw = (draft.featureFlags as any)[key];
              const pct = featureFlagValue(raw);
              return (
                <label key={key} className="flex items-center justify-between gap-3 border-2 border-white/10 p-3">
                  <span className="text-xs font-black uppercase text-neutral-300">{key}</span>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={pct}
                      onChange={(e) => setDraft(d => ({ ...d, featureFlags: { ...d.featureFlags, [key]: Number(e.target.value) } }))}
                      className="accent-amber-400"
                    />
                    <span className="text-[10px] font-mono text-white w-10 text-right">{pct}%</span>
                  </div>
                </label>
              );
            })}
          </div>
        </section>
      )}

      {tab === 'users' && (
        <section className="bg-neutral-900 border-2 border-white/20 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-black uppercase text-white">{t('admin_section_users', 'Kullanıcılar')}</h2>
            <button onClick={loadUsers} className="p-2 text-neutral-400 hover:text-white" title={t('refresh')}><RefreshCw size={16} /></button>
          </div>
          {loading && <p className="text-xs text-neutral-500 font-bold uppercase">{t('loading')}</p>}
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-neutral-500 font-black uppercase border-b-2 border-white/20">
                  <th className="py-2 pr-4">{t('admin_col_name', 'Ad')}</th>
                  <th className="py-2 pr-4">{t('admin_col_handle', 'Handle')}</th>
                  <th className="py-2 pr-4">UID</th>
                  <th className="py-2 pr-4">{t('admin_col_role', 'Rol')}</th>
                  <th className="py-2 pr-4">{t('admin_col_ban', 'Ban')}</th>
                  <th className="py-2 pr-4 text-right" />
                </tr>
              </thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id} className="border-b border-white/10">
                    <td className="py-2 pr-4 text-white font-bold truncate max-w-[140px]">{u.name ?? '—'}</td>
                    <td className="py-2 pr-4 text-neutral-400 truncate max-w-[140px]">@{u.handle ?? '—'}</td>
                    <td className="py-2 pr-4 font-mono text-[10px] text-neutral-500">{u.id.slice(0, 10)}…</td>
                    <td className="py-2 pr-4">
                      {canManageRoles ? (
                        <select
                          value={u.role === 'admin' || u.role === 'moderator' ? u.role : 'user'}
                          onChange={(e) => {
                            const nextRole = e.target.value as 'user' | 'moderator' | 'admin';
                            askConfirm(() => changeRole(u, nextRole));
                          }}
                          disabled={busy || u.id === currentUser?.uid}
                          className="bg-black border border-white/30 text-neutral-200 text-[10px] font-black uppercase px-1 py-1 disabled:opacity-40 cursor-pointer"
                          aria-label={t('admin_role_label', { defaultValue: 'Rol' })}
                        >
                          <option value="user">{t('admin_role_user', { defaultValue: 'Üye' })}</option>
                          <option value="moderator">{t('admin_role_moderator', { defaultValue: 'Moderatör' })}</option>
                          <option value="admin">{t('admin_role_admin', { defaultValue: 'Admin' })}</option>
                        </select>
                      ) : (
                        <span className="text-neutral-300">{u.role ?? 'user'}</span>
                      )}
                    </td>
                    <td className="py-2 pr-4 text-neutral-400">{u.banUntil && u.banUntil > Date.now() ? '✓' : '—'}</td>
                    <td className="py-2 pr-4 text-right">
                      <button onClick={() => askConfirm(() => toggleBan(u))} className="px-3 py-1 bg-rose-600/80 hover:bg-rose-500 text-white font-black uppercase text-[10px] border border-white/30 cursor-pointer">
                        {u.banUntil && u.banUntil > Date.now() ? t('admin_unban', 'Ban Kaldır') : t('admin_ban_7d', '7g Ban')}
                      </button>
                    </td>
                  </tr>
                ))}
                {users.length === 0 && !loading && <tr><td colSpan={6} className="py-6 text-neutral-600 font-bold uppercase text-center">{t('admin_no_users', 'Kayıt yok')}</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'reports' && (
        <section className="bg-neutral-900 border-2 border-white/20 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-black uppercase text-white">{t('admin_section_reports', 'Şikayetler')}</h2>
            <button onClick={loadReports} className="p-2 text-neutral-400 hover:text-white" title={t('refresh')}><RefreshCw size={16} /></button>
          </div>
          {loading && <p className="text-xs text-neutral-500 font-bold uppercase">{t('loading')}</p>}
          <div className="space-y-2">
            {reports.map(r => (
              <div key={r.id} className="border-2 border-white/10 p-3 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-black uppercase text-neutral-500">{r.reason ?? 'other'}</div>
                  <div className="text-xs text-white font-mono break-all">{r.targetLabel ?? r.targetPath ?? r.id}</div>
                  {r.note && <div className="text-[10px] text-neutral-400 mt-1">{r.note}</div>}
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  {r.targetPath && (
                    <button onClick={() => askConfirm(() => deleteTarget(r))} disabled={busy} className="px-3 py-2 bg-rose-700 hover:bg-rose-600 text-white font-black uppercase text-[10px] border border-white/30 cursor-pointer disabled:opacity-50">
                      {t('admin_delete_target', 'İçeriği Sil')}
                    </button>
                  )}
                  <button onClick={() => resolveReport(r)} disabled={busy} className="px-3 py-2 bg-emerald-700 hover:bg-emerald-600 text-white font-black uppercase text-[10px] border border-white/30 cursor-pointer disabled:opacity-50">
                    {t('admin_dismiss', 'Arşivle')}
                  </button>
                </div>
              </div>
            ))}
            {reports.length === 0 && !loading && <p className="text-xs text-neutral-600 font-bold uppercase text-center py-6">{t('admin_no_reports', 'Şikayet yok')}</p>}
          </div>
        </section>
      )}

      {tab === 'confessions' && (
        <section className="bg-neutral-900 border-2 border-white/20 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-black uppercase text-white">{t('admin_section_confessions')}</h2>
            <button onClick={loadConfessionQueue} className="p-2 text-neutral-400 hover:text-white" title={t('refresh')}><RefreshCw size={16} /></button>
          </div>
          <p className="text-[10px] text-neutral-500 uppercase font-bold">{t('admin_confessions_hint')}</p>
          {loading && <p className="text-xs text-neutral-500 font-bold uppercase">{t('loading')}</p>}
          <div className="space-y-2">
            {confessionQueue.map((row) => (
              <div key={row.id} className="border-2 border-white/10 p-3 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 border border-rose-500 text-rose-400">
                      {row.reportCount} {t('admin_confession_reports_label')}
                    </span>
                    <span className={cn(
                      'text-[10px] font-black uppercase px-2 py-0.5 border',
                      row.status === 'visible' ? 'border-emerald-500 text-emerald-400' : 'border-amber-400 text-amber-400',
                    )}>
                      {t(`admin_confession_status_${row.status}`)}
                    </span>
                    <span className="text-[10px] font-black uppercase text-neutral-500">{row.topic}</span>
                  </div>
                  <p className="text-xs text-white font-bold mt-1 break-words">{row.text}</p>
                  <div className="text-[10px] text-neutral-500 font-mono break-all mt-0.5">
                    @{row.authorAlias} · id: {row.id} · {createdAtMs(row.createdAt) ? new Date(row.createdAt).toLocaleString(currentLang) : row.createdAt}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  {row.status !== 'hidden' && (
                    <button onClick={() => askConfirm(() => runConfessionModeration(row, 'hide'))} disabled={busy} className="px-3 py-2 bg-amber-700 hover:bg-amber-600 text-white font-black uppercase text-[10px] border border-white/30 cursor-pointer disabled:opacity-50">
                      {t('admin_confession_hide')}
                    </button>
                  )}
                  {row.status !== 'removed' && (
                    <button onClick={() => askConfirm(() => runConfessionModeration(row, 'remove'))} disabled={busy} className="px-3 py-2 bg-rose-700 hover:bg-rose-600 text-white font-black uppercase text-[10px] border border-white/30 cursor-pointer disabled:opacity-50">
                      {t('admin_confession_remove')}
                    </button>
                  )}
                  {row.status !== 'visible' && (
                    <button onClick={() => runConfessionModeration(row, 'restore')} disabled={busy} className="px-3 py-2 bg-emerald-700 hover:bg-emerald-600 text-white font-black uppercase text-[10px] border border-white/30 cursor-pointer disabled:opacity-50">
                      {t('admin_confession_restore')}
                    </button>
                  )}
                  <button onClick={() => runConfessionModeration(row, 'dismiss')} disabled={busy} className="px-3 py-2 bg-black hover:bg-neutral-800 text-neutral-300 font-black uppercase text-[10px] border border-white/30 cursor-pointer disabled:opacity-50">
                    {t('admin_confession_dismiss')}
                  </button>
                </div>
              </div>
            ))}
            {confessionQueue.length === 0 && !loading && <p className="text-xs text-neutral-600 font-bold uppercase text-center py-6">{t('admin_confessions_empty')}</p>}
          </div>
        </section>
      )}

      {tab === 'data' && (
        <section className="bg-neutral-900 border-2 border-white/20 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-black uppercase text-white">{t('admin_section_data', 'KVKK/GDPR Veri Talepleri')}</h2>
            <button onClick={loadDataRequests} className="p-2 text-neutral-400 hover:text-white" title={t('refresh')}><RefreshCw size={16} /></button>
          </div>
          <p className="text-[10px] text-neutral-500 uppercase font-bold">{t('admin_data_hint', 'Kullanıcılar profil sayfasından gönderir; 30 gün içinde işleyip "Tamamlandı" ile işaretleyin. Silme talebinde kullanıcı dokümanlarını + kimlik bilgisini elle kaldırın.')}</p>
          {loading && <p className="text-xs text-neutral-500 font-bold uppercase">{t('loading')}</p>}
          <div className="space-y-2">
            {dataRequests.map(r => (
              <div key={r.id} className="border-2 border-white/10 p-3 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className={cn('text-[10px] font-black uppercase px-2 py-0.5 border', r.type === 'delete' ? 'border-rose-500 text-rose-400' : 'border-emerald-500 text-emerald-400')}>{r.type ?? '?'}</span>
                    <span className={cn('text-[10px] font-black uppercase px-2 py-0.5 border', r.status === 'done' ? 'border-white/30 text-neutral-400' : 'border-amber-400 text-amber-400')}>{r.status ?? 'pending'}</span>
                  </div>
                  <div className="text-xs text-white font-bold mt-1">{r.userName || '—'} {r.contact && <span className="text-neutral-400 font-mono">· {r.contact}</span>}</div>
                  <div className="text-[10px] text-neutral-500 font-mono break-all mt-0.5">uid: {r.userId}</div>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button onClick={() => navigator.clipboard?.writeText(r.contact ?? '')} className="px-3 py-2 bg-black hover:bg-neutral-800 text-neutral-300 font-black uppercase text-[10px] border border-white/30 cursor-pointer">
                    {t('admin_copy_contact', 'E-postayı Kopyala')}
                  </button>
                  {r.status !== 'done' && (
                    <button onClick={() => markDataRequestDone(r)} className="px-3 py-2 bg-emerald-700 hover:bg-emerald-600 text-white font-black uppercase text-[10px] border border-white/30 cursor-pointer">
                      {t('admin_mark_done', 'Tamamlandı')}
                    </button>
                  )}
                </div>
              </div>
            ))}
            {dataRequests.length === 0 && !loading && <p className="text-xs text-neutral-600 font-bold uppercase text-center py-6">{t('admin_no_data_requests', 'Talep yok')}</p>}
          </div>
        </section>
      )}

      {tab === 'audit' && (
        <section className="bg-neutral-900 border-2 border-white/20 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-black uppercase text-white">{t('admin_section_audit')}</h2>
            <button onClick={loadAuditLog} className="p-2 text-neutral-400 hover:text-white" title={t('refresh')}><RefreshCw size={16} /></button>
          </div>
          <p className="text-[10px] text-neutral-500 uppercase font-bold">{t('admin_audit_hint')}</p>
          {loading && <p className="text-xs text-neutral-500 font-bold uppercase">{t('loading')}</p>}
          <div className="space-y-2">
            {auditRows.map((row) => (
              <div key={row.id} className="border-2 border-white/10 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 border border-amber-400 text-amber-300">{row.action ?? '?'}</span>
                  <span className="text-[10px] text-neutral-400 font-mono break-all">{row.target ?? '—'}</span>
                  <span className="text-[10px] text-neutral-500 ml-auto">{row.createdAt ? new Date(createdAtMs(row.createdAt)).toLocaleString(currentLang) : '—'}</span>
                </div>
                <div className="text-[10px] text-neutral-500 font-mono break-all mt-1">
                  {row.actorEmail || row.actorUid || '—'}
                  {row.details && Object.keys(row.details).length > 0 && (
                    <span className="text-neutral-400"> · {JSON.stringify(row.details)}</span>
                  )}
                </div>
              </div>
            ))}
            {auditRows.length === 0 && !loading && (
              <p className="text-xs text-neutral-600 font-bold uppercase text-center py-6">{t('admin_audit_empty')}</p>
            )}
          </div>
        </section>
      )}

      {pendingConfirm && (
        <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setPendingConfirm(null)}>
          <div
            ref={confirmPanelRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-confirm-title"
            aria-describedby="admin-confirm-desc"
            className="w-full max-w-md bg-neutral-950 border-4 border-rose-500 neo-shadow-white p-6 space-y-4 outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="admin-confirm-title" className="text-lg font-black uppercase text-white">{t('confirm_delete_title')}</h3>
            <p id="admin-confirm-desc" className="text-xs font-bold uppercase text-neutral-400">{t('confirm_delete_desc')}</p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setPendingConfirm(null)}
                className="px-4 py-2.5 min-h-[44px] bg-black text-white border-2 border-white/40 font-black uppercase text-xs cursor-pointer"
              >
                {t('cancel')}
              </button>
              <button
                onClick={executeConfirmed}
                className="px-4 py-2.5 min-h-[44px] bg-rose-600 hover:bg-rose-500 text-white border-2 border-black font-black uppercase text-xs cursor-pointer"
              >
                {t('confirm_action')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const featureFlagValue = (value: number | boolean | undefined): number => {
  if (typeof value === 'boolean') return value ? 100 : 0;
  if (typeof value === 'number' && !Number.isNaN(value)) return Math.max(0, Math.min(100, value));
  return 0;
};
