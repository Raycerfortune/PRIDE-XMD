import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  FileText,
  HardDrive,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  Shield,
  ShieldAlert,
  Sliders,
  Smartphone,
  Terminal,
  Trash2,
  Upload,
  UserCheck,
  Users,
  Volume2,
  Wrench,
  XCircle,
} from 'lucide-react';
import { AdminsAreaView } from './AdminsAreaView';
import { AudioStudioView } from './AudioStudioView';
import { CommandCatalogView } from './CommandCatalogView';
import { DownloadTelemetryView, type DownloadTelemetryPayload } from './DownloadTelemetryView';
import { LiveConsoleView } from './LiveConsoleView';
import { PairingFleetView } from './PairingFleetView';
import { SettingsView } from './SettingsView';
import { SoundEffectsPlayerWidget } from './SoundEffectsPlayerWidget';
import { SystemAdminView } from './SystemAdminView';
import type {
  AccessApprovalRequestView,
  AnalyticsPayload,
  AntiDeleteRecordView,
  AudioTrack,
  AuthSession,
  BotAdminRecord,
  BotLogEntry,
  BotSettings,
  CategorySummary,
  CmsContent,
  CommandSummary,
  ContactSubmissionRecord,
  HealthStats,
  MediaRegion,
  MediaSeason,
  MenuImageAsset,
  OwnerClaimView,
  PairingSession,
  SecurityPayload,
  UpdateNotificationEventView,
  VideoAsset,
  WarningsSummary,
  WelcomePreview,
} from '../types';

type AdminSectionId =
  | 'overview'
  | 'connections'
  | 'users'
  | 'admins'
  | 'commands'
  | 'menu_media'
  | 'welcome_system'
  | 'downloads'
  | 'automation'
  | 'anti_delete'
  | 'ai_config'
  | 'integrations'
  | 'system_logs'
  | 'security_logs'
  | 'backups'
  | 'database'
  | 'system_config';

interface IntegrationsStatus {
  geminiConfigured: boolean;
  openaiConfigured: boolean;
  deepseekConfigured: boolean;
  grokConfigured: boolean;
  mistralConfigured: boolean;
  pixabayConfigured: boolean;
  pexelsConfigured: boolean;
  unsplashConfigured: boolean;
  giphyConfigured: boolean;
  tenorConfigured: boolean;
  jamendoConfigured: boolean;
  githubTokenConfigured: boolean;
  antiDeleteKeyConfigured: boolean;
  welcomeMediaDir: string;
  whatsappCloudApiConfigured: boolean;
  redisConfigured: boolean;
}

interface AntiDeletePayload {
  enabled: boolean;
  sendToChat?: boolean;
  encryptAtRest: boolean;
  retentionDays: number;
  records: AntiDeleteRecordView[];
  privacyDisclosure: string;
}

interface Props {
  auth: AuthSession;
  onLogout: () => void;
  health: HealthStats | null;
  sessions: PairingSession[];
  capacity: number;
  admins: BotAdminRecord[];
  maxAdmins: number;
  warnings: WarningsSummary;
  categories: CategorySummary[];
  commands: CommandSummary[];
  tracks: AudioTrack[];
  videos: VideoAsset[];
  regionsList: Array<{ id: MediaRegion; label: string }>;
  seasonsList: Array<{ id: MediaSeason; label: string }>;
  activeRegion: MediaRegion | 'all';
  activeSeason: MediaSeason;
  menuImages: MenuImageAsset[];
  audioEnabled: boolean;
  commandAudioEnabled: boolean;
  settings: BotSettings | null;
  logs: BotLogEntry[];
  onRefresh: () => Promise<void>;
}

const SIDEBAR_SECTIONS: Array<{
  id: AdminSectionId;
  num: string;
  label: string;
  ownerOnlyNote?: boolean;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', num: '01', label: 'Overview & System Stats', icon: LayoutDashboard },
  { id: 'connections', num: '02', label: 'WhatsApp Connections', icon: Smartphone },
  { id: 'users', num: '03', label: 'User Management', icon: Users },
  { id: 'admins', num: '04', label: 'Admin Management', icon: Shield },
  { id: 'commands', num: '05', label: 'Command Management', icon: Terminal },
  { id: 'menu_media', num: '06', label: 'Menu Media Gallery', icon: ImageIcon },
  { id: 'welcome_system', num: '07', label: 'WELCOME SYSTEM', icon: MessageSquare },
  { id: 'downloads', num: '08', label: 'Download Telemetry', icon: Download },
  { id: 'automation', num: '09', label: 'Automation Settings', icon: Sliders },
  { id: 'anti_delete', num: '10', label: 'Anti-Delete Vault', icon: ShieldAlert },
  { id: 'ai_config', num: '11', label: 'AI Configuration', icon: Bot },
  { id: 'integrations', num: '12', label: 'API & Integrations', icon: KeyRound },
  { id: 'system_logs', num: '13', label: 'System Logs', icon: FileText },
  { id: 'security_logs', num: '14', label: 'Security & Audit Logs', icon: Lock },
  { id: 'backups', num: '15', label: 'Backup & Restoration', ownerOnlyNote: true, icon: HardDrive },
  { id: 'database', num: '16', label: 'Database Monitoring', icon: Database },
  { id: 'system_config', num: '17', label: 'System & Website CMS', icon: Wrench },
];

export const AdminDashboardView: React.FC<Props> = ({
  auth,
  onLogout,
  health,
  sessions,
  capacity,
  admins,
  maxAdmins,
  warnings,
  categories,
  commands,
  tracks,
  videos,
  regionsList,
  seasonsList,
  activeRegion,
  activeSeason,
  menuImages,
  audioEnabled,
  commandAudioEnabled,
  settings,
  logs,
  onRefresh,
}) => {
  const [section, setSection] = useState<AdminSectionId>('overview');
  const [openBulkModal, setOpenBulkModal] = useState(false);
  const [showSoundDock, setShowSoundDock] = useState(false);
  const [consoleSeedCmd, setConsoleSeedCmd] = useState<string | undefined>(undefined);
  const [commandSubView, setCommandSubView] = useState<'catalog' | 'custom' | 'console'>('catalog');

  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [security, setSecurity] = useState<SecurityPayload | null>(null);
  const [welcome, setWelcome] = useState<WelcomePreview | null>(null);
  const [antiDelete, setAntiDelete] = useState<AntiDeletePayload | null>(null);
  const [downloads, setDownloads] = useState<DownloadTelemetryPayload | null>(null);
  const [integrations, setIntegrations] = useState<IntegrationsStatus | null>(null);
  const [cms, setCms] = useState<CmsContent | null>(null);
  const [contactInbox, setContactInbox] = useState<ContactSubmissionRecord[]>([]);
  const [accessRequests, setAccessRequests] = useState<AccessApprovalRequestView[]>([]);
  const [ownerClaim, setOwnerClaim] = useState<OwnerClaimView | null>(null);

  // Local editable form states
  const [welcomeDraft, setWelcomeDraft] = useState('');
  const [audioScriptDraft, setAudioScriptDraft] = useState('');
  const [testWelcomePhone, setTestWelcomePhone] = useState('0768832979');
  const [deliveryFilter, setDeliveryFilter] = useState<'all' | 'sent' | 'failed'>('all');
  const [customCmdName, setCustomCmdName] = useState('');
  const [customCmdCat, setCustomCmdCat] = useState('MESSAGING');
  const [customCmdDesc, setCustomCmdDesc] = useState('');
  const [customCmdTemplate, setCustomCmdTemplate] = useState('');
  const [customCmdAdminOnly, setCustomCmdAdminOnly] = useState(false);
  const [secondaryPasscodeInput, setSecondaryPasscodeInput] = useState('');
  const [preName, setPreName] = useState('');
  const [prePhone, setPrePhone] = useState('');
  const [prePasscode, setPrePasscode] = useState('');
  const [permCmd, setPermCmd] = useState('');
  const [permTier, setPermTier] = useState<'public' | 'admin' | 'owner'>('admin');
  const [logLevelFilter, setLogLevelFilter] = useState<'all' | 'info' | 'success' | 'warn' | 'error'>('all');
  const [newUpdateTitle, setNewUpdateTitle] = useState('');
  const [newUpdateCategory, setNewUpdateCategory] = useState('Platform Release');
  const [newUpdateSummary, setNewUpdateSummary] = useState('');
  const [newUpdateBody, setNewUpdateBody] = useState('');
  const [notifyTitle, setNotifyTitle] = useState('');
  const [notifyCategory, setNotifyCategory] = useState('Instant DM Alert');
  const [notifySummary, setNotifySummary] = useState('');
  const [updateNotifications, setUpdateNotifications] = useState<UpdateNotificationEventView[]>([]);
  const [awayMessageDraft, setAwayMessageDraft] = useState('');
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    if (settings?.awayMessage && !awayMessageDraft) {
      setAwayMessageDraft(settings.awayMessage);
    }
  }, [settings?.awayMessage, awayMessageDraft]);

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${auth.token}`,
  };

  const loadExtended = useCallback(async () => {
    const headers = { Authorization: `Bearer ${auth.token}` };
    try {
      const reqs: Promise<Response>[] = [
        fetch('/api/analytics', { headers }),
        fetch('/api/security', { headers }),
        fetch('/api/welcome', { headers }),
        fetch('/api/downloads/telemetry', { headers }),
        fetch('/api/integrations', { headers }),
        fetch('/api/cms', { headers }),
        fetch('/api/updates/notifications', { headers }),
      ];
      if (auth.role === 'owner') {
        reqs.push(fetch('/api/access-requests', { headers }));
      }
      const [aRes, sRes, wRes, dRes, iRes, cRes, nRes, arRes] = await Promise.all(reqs);
      if (aRes.ok) setAnalytics(await aRes.json());
      if (sRes.ok) setSecurity(await sRes.json());
      if (wRes.ok) {
        const wd = (await wRes.json()) as WelcomePreview;
        setWelcome(wd);
        setWelcomeDraft(wd.messageText);
        setAudioScriptDraft(wd.audioScript);
      }
      if (dRes.ok) setDownloads(await dRes.json());
      if (iRes.ok) setIntegrations(await iRes.json());
      if (cRes.ok) {
        const cd = (await cRes.json()) as { cms: CmsContent; contactSubmissions: ContactSubmissionRecord[] };
        setCms(cd.cms);
        setContactInbox(cd.contactSubmissions || []);
      }
      if (nRes.ok) {
        const nd = (await nRes.json()) as { notifications?: UpdateNotificationEventView[] };
        setUpdateNotifications(nd.notifications || []);
      }
      if (arRes && arRes.ok) {
        const ard = (await arRes.json()) as {
          requests: AccessApprovalRequestView[];
          ownerClaim: OwnerClaimView | null;
        };
        setAccessRequests(ard.requests || []);
        setOwnerClaim(ard.ownerClaim || null);
      }
    } catch {
      // keep existing UI state on transient failure
    }
  }, [auth.token, auth.role]);

  const loadAntiDelete = useCallback(async () => {
    try {
      const res = await fetch('/api/anti-delete', {
        headers: { Authorization: `Bearer ${auth.token}` },
      });
      if (res.ok) setAntiDelete(await res.json());
    } catch {
      // ignore
    }
  }, [auth.token]);

  useEffect(() => {
    void loadExtended();
  }, [loadExtended]);

  useEffect(() => {
    if (section === 'anti_delete') {
      void loadAntiDelete();
    }
  }, [section, loadAntiDelete]);

  const isOwner = auth.role === 'owner';

  async function patchWelcome(patch: { enabled?: boolean; messageText?: string; audioScript?: string }) {
    setWorking(true);
    setBusyMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/welcome', {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error || 'Failed to update welcome settings.');
      else {
        setWelcome(data);
        setBusyMsg('Welcome configuration saved.');
      }
    } finally {
      setWorking(false);
    }
  }

  async function handleGenerateWelcomeAudio() {
    setWorking(true);
    setBusyMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/welcome/audio/generate', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ script: audioScriptDraft }),
      });
      const data = await res.json();
      if (data.preview) setWelcome(data.preview);
      if (!res.ok) setErrorMsg(data.error || 'Welcome TTS generation failed.');
      else setBusyMsg('Welcome narration audio generated and verified on disk.');
    } finally {
      setWorking(false);
    }
  }

  async function handleUploadWelcomeAudio(file: File | undefined) {
    if (!file) return;
    setWorking(true);
    setErrorMsg(null);
    setBusyMsg(null);
    try {
      const base64 = await fileToBase64(file);
      const res = await fetch('/api/welcome/audio/upload', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ filename: file.name, mime: file.type || 'audio/mpeg', dataBase64: base64 }),
      });
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error || 'Audio upload failed.');
      else {
        setWelcome(data.preview);
        setBusyMsg(`Uploaded welcome audio: ${file.name}`);
      }
    } finally {
      setWorking(false);
    }
  }

  async function handleRetryWelcomeDelivery(phone: string) {
    setWorking(true);
    setErrorMsg(null);
    setBusyMsg(null);
    try {
      const res = await fetch(`/api/welcome/deliveries/${encodeURIComponent(phone)}/retry`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${auth.token}` },
      });
      const data = await res.json();
      if (data.preview) setWelcome(data.preview);
      if (!res.ok) {
        setErrorMsg(data.error || `Retry failed for +${phone}.`);
      } else {
        setBusyMsg(`Retried welcome delivery for +${phone} — succeeded.`);
      }
    } finally {
      setWorking(false);
    }
  }

  async function handleSendTestWelcome(e: React.FormEvent) {
    e.preventDefault();
    if (!testWelcomePhone.trim()) return;
    setWorking(true);
    setErrorMsg(null);
    setBusyMsg(null);
    try {
      const res = await fetch('/api/welcome/test', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ phone: testWelcomePhone.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Test welcome delivery failed.');
      } else {
        setBusyMsg(
          `Test welcome sent to +${data.phone} (${data.audioAttached ? 'message + audio attached' : 'message only — no audio file ready'}).`
        );
      }
    } finally {
      setWorking(false);
    }
  }

  async function handleResetWelcomeDelivery(phone: string) {
    setWorking(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/welcome/deliveries/${encodeURIComponent(phone)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${auth.token}` },
      });
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error || 'Owner authorization required to reset delivery record.');
      else {
        setWelcome(data.preview);
        setBusyMsg(`Cleared delivery record for +${phone}`);
      }
    } finally {
      setWorking(false);
    }
  }

  async function handleUploadBanner(file: File | undefined) {
    if (!file) return;
    setWorking(true);
    setErrorMsg(null);
    setBusyMsg(null);
    try {
      const base64 = await fileToBase64(file);
      const res = await fetch('/api/menu-media/upload', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ filename: file.name, dataBase64: base64 }),
      });
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error || 'Banner upload failed.');
      else {
        setBusyMsg(`Uploaded custom menu banner: ${data.asset?.filename}`);
        await onRefresh();
      }
    } finally {
      setWorking(false);
    }
  }

  async function handleDeleteBanner(filename: string) {
    setWorking(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/menu-media/${encodeURIComponent(filename)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${auth.token}` },
      });
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error || 'Owner access required to remove banner.');
      else {
        setBusyMsg(`Removed custom banner ${filename}`);
        await onRefresh();
      }
    } finally {
      setWorking(false);
    }
  }

  async function handleAddCustomCommand(e: React.FormEvent) {
    e.preventDefault();
    if (!customCmdName.trim() || !customCmdTemplate.trim()) return;
    setWorking(true);
    setErrorMsg(null);
    setBusyMsg(null);
    try {
      const res = await fetch('/api/commands/custom', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          name: customCmdName.trim(),
          category: customCmdCat,
          description: customCmdDesc.trim() || 'Custom BWD-XMD command',
          responseTemplate: customCmdTemplate.trim(),
          adminOnly: customCmdAdminOnly,
        }),
      });
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error || 'Failed to add custom command.');
      else {
        setCustomCmdName('');
        setCustomCmdDesc('');
        setCustomCmdTemplate('');
        setBusyMsg(`Registered custom command .${data.command.name}`);
        await onRefresh();
      }
    } finally {
      setWorking(false);
    }
  }

  async function handleDeleteCustomCommand(name: string) {
    setWorking(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/commands/custom/${encodeURIComponent(name)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${auth.token}` },
      });
      if (!res.ok) {
        const d = await res.json();
        setErrorMsg(d.error || 'Could not remove command.');
      } else {
        setBusyMsg(`Removed custom command .${name}`);
        await onRefresh();
      }
    } finally {
      setWorking(false);
    }
  }

  async function handlePurgeAntiDelete() {
    setWorking(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/anti-delete/purge', {
        method: 'POST',
        headers: { Authorization: `Bearer ${auth.token}` },
      });
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error || 'Owner role required to purge Anti-Delete vault.');
      else {
        setBusyMsg(`Anti-Delete disabled and ${data.purgedCount} stored records permanently purged.`);
        await loadAntiDelete();
        await onRefresh();
      }
    } finally {
      setWorking(false);
    }
  }

  async function handleSetSecondaryPasscode(e: React.FormEvent) {
    e.preventDefault();
    if (secondaryPasscodeInput.trim().length < 6) {
      setErrorMsg('Secondary admin passcode must be at least 6 characters.');
      return;
    }
    setWorking(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admins/secondary-passcode', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ passcode: secondaryPasscodeInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error || 'Could not update secondary admin passcode.');
      else {
        setSecondaryPasscodeInput('');
        setBusyMsg('Approved login & updated passcode for DISMAS KE.');
        await loadExtended();
        await onRefresh();
      }
    } finally {
      setWorking(false);
    }
  }

  async function handlePreapproveUser(e: React.FormEvent) {
    e.preventDefault();
    if (preName.trim().length < 2 || !prePhone.trim() || prePasscode.trim().length < 6) {
      setErrorMsg('Provide full name, valid phone number, and passcode (min 6 chars).');
      return;
    }
    setWorking(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/access-requests/preapprove', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          name: preName.trim(),
          phone: prePhone.trim(),
          passcode: prePasscode.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error || 'Could not pre-approve user.');
      else {
        setBusyMsg(`Approved console login for ${data.request?.name || preName.trim()}.`);
        setPreName('');
        setPrePhone('');
        setPrePasscode('');
        await loadExtended();
        await onRefresh();
      }
    } finally {
      setWorking(false);
    }
  }

  async function handleReviewAccessRequest(id: string, action: 'approve' | 'reject') {
    setWorking(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/access-requests/${encodeURIComponent(id)}/${action}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${auth.token}` },
      });
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error || `Could not ${action} request.`);
      else {
        setBusyMsg(action === 'approve' ? 'User approved for console access.' : 'User login access revoked/rejected.');
        await loadExtended();
        await onRefresh();
      }
    } finally {
      setWorking(false);
    }
  }

  async function handleDeleteAccessRequest(id: string) {
    setWorking(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/access-requests/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${auth.token}` },
      });
      if (res.ok) {
        setBusyMsg('Removed access request record.');
        await loadExtended();
      }
    } finally {
      setWorking(false);
    }
  }

  async function handleQuickPatchSettings(patch: Partial<BotSettings>, message: string) {
    setWorking(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setErrorMsg(d.error || 'Failed to update settings.');
      } else {
        setBusyMsg(message);
        await onRefresh();
        if (section === 'anti_delete') await loadAntiDelete();
      }
    } finally {
      setWorking(false);
    }
  }

  async function handleAddCmsUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!cms || !newUpdateTitle.trim() || !newUpdateSummary.trim()) return;
    setWorking(true);
    setErrorMsg(null);
    try {
      const nextUpdates = [
        {
          id: `upd-${Date.now()}`,
          title: newUpdateTitle.trim(),
          category: newUpdateCategory.trim() || 'Platform Update',
          publishedAt: new Date().toISOString().slice(0, 10),
          summary: newUpdateSummary.trim(),
          body: newUpdateBody.trim() || newUpdateSummary.trim(),
        },
        ...cms.updates,
      ];
      const res = await fetch('/api/cms', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ updates: nextUpdates }),
      });
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error || 'Could not save CMS update.');
      else {
        setCms(data.cms);
        setNewUpdateTitle('');
        setNewUpdateSummary('');
        setNewUpdateBody('');
        const ntf = data.notification as UpdateNotificationEventView | undefined;
        if (ntf) {
          setUpdateNotifications((prev) => [ntf, ...prev].slice(0, 30));
        }
        setBusyMsg(
          ntf
            ? `Published public update & notified paired WhatsApp DMs (${ntf.sentCount} delivered, ${ntf.offlineCount} offline).`
            : 'Published new public update to BWD-XMD SERVICES.'
        );
        await onRefresh();
      }
    } finally {
      setWorking(false);
    }
  }

  async function handleSendInstantDmNotification(e: React.FormEvent) {
    e.preventDefault();
    if (!notifyTitle.trim() || !notifySummary.trim()) return;
    setWorking(true);
    setErrorMsg(null);
    setBusyMsg(null);
    try {
      const res = await fetch('/api/updates/notify', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title: notifyTitle.trim(),
          category: notifyCategory.trim() || 'Platform Alert',
          summary: notifySummary.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to send instant update notification.');
      } else {
        const ntf = data.notification as UpdateNotificationEventView;
        setUpdateNotifications((prev) => [ntf, ...prev].slice(0, 30));
        setNotifyTitle('');
        setNotifySummary('');
        setBusyMsg(
          `Update broadcast complete: ${ntf.sentCount} paired WhatsApp DM(s) sent, ${ntf.offlineCount} offline, ${ntf.failedCount} failed.`
        );
      }
    } finally {
      setWorking(false);
    }
  }

  async function handleMarkContactReviewed(id: string) {
    const res = await fetch(`/api/contact-submissions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${auth.token}` },
    });
    if (res.ok) {
      const d = await res.json();
      setContactInbox(d.submissions || []);
    }
  }

  async function handleOverridePermission(e: React.FormEvent) {
    e.preventDefault();
    if (!permCmd.trim()) return;
    const res = await fetch('/api/security/permissions', {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ command: permCmd.trim(), tier: permTier }),
    });
    const d = await res.json();
    if (!res.ok) setErrorMsg(d.error || 'Owner permission required.');
    else {
      setPermCmd('');
      setBusyMsg(`Updated permission tier for .${permCmd.trim()} → ${permTier}`);
      await loadExtended();
    }
  }

  const customCommands = commands.filter((c) => c.isCustom);
  const pendingRequests = accessRequests.filter((r) => r.status === 'pending');
  const connectedCount = sessions.filter((s) => s.status === 'connected').length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* 18-Section RBAC Sidebar */}
        <aside className="lg:col-span-3 rounded-xl border border-white/10 bg-[#080B20] p-4 space-y-4 lg:sticky lg:top-20">
          <div className="pb-3 border-b border-white/10 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-mono text-[#00E5FF] uppercase">{auth.role} session</p>
              <p className="text-sm font-display font-semibold text-white truncate">{auth.actor}</p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title="Sign out"
              className="p-2 rounded-lg border border-white/15 text-[#C0C0C0] hover:text-[#FF00AA] hover:border-[#FF00AA] cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          <nav className="space-y-1 max-h-[68vh] overflow-y-auto pr-1">
            {SIDEBAR_SECTIONS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    setBusyMsg(null);
                    setErrorMsg(null);
                  }}
                  className={`w-full px-3 py-2 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#00E5FF]/15 text-[#00E5FF] border border-[#00E5FF]/35'
                      : 'text-[#C0C0C0] hover:bg-white/5 hover:text-white border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="font-mono text-[10px] opacity-60 shrink-0 tabular-nums">
                    {item.id === 'admins' && isOwner && pendingRequests.length > 0
                      ? `${pendingRequests.length} NEW`
                      : item.num}
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={() => setShowSoundDock((prev) => !prev)}
              className={`w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center justify-between gap-2 border transition-colors cursor-pointer ${
                showSoundDock
                  ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                  : 'border-white/15 bg-[#050510] text-[#E6ECF5] hover:border-[#00E5FF]/50'
              }`}
            >
              <span className="flex items-center gap-2">
                <Volume2 className="w-3.5 h-3.5 text-[#00E5FF]" />
                <span>SFX &amp; Voice Player</span>
              </span>
              <span className="font-mono text-[10px] uppercase">{showSoundDock ? 'Open' : 'Audition'}</span>
            </button>
          </div>
        </aside>

        {/* Main Panel */}
        <div className="lg:col-span-9 space-y-6">
          {showSoundDock && section !== 'overview' && (
            <SoundEffectsPlayerWidget
              authToken={auth.token}
              tracks={tracks}
              welcome={welcome}
              compact
              onClose={() => setShowSoundDock(false)}
            />
          )}

          {(busyMsg || errorMsg) && (
            <div
              className={`rounded-lg border px-4 py-3 text-xs ${
                errorMsg
                  ? 'border-[#FF00AA]/40 bg-[#FF00AA]/10 text-[#FF88CC]'
                  : 'border-[#39FF14]/40 bg-[#39FF14]/10 text-[#B8FFB0]'
              }`}
            >
              {errorMsg || busyMsg}
            </div>
          )}

          {/* 01: Overview & System Stats */}
          {section === 'overview' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-white/10 bg-[#080B20] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-mono text-[#00E5FF]">BWD-XMD V4 CONTROL CENTER</p>
                  <h1 className="text-2xl font-display font-bold text-white">System Overview &amp; Live Metrics</h1>
                  <p className="text-xs text-[#C0C0C0]/80 mt-1">
                    Owner: GEORGE BUSH (0768832979) · Co-Admin: DISMAS KE (0701171694) · EAT: {health?.eatTime || 'Africa/Nairobi'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void onRefresh();
                    void loadExtended();
                  }}
                  className="px-4 py-2 rounded-lg border border-white/15 text-xs text-white hover:border-[#00E5FF] inline-flex items-center gap-1.5 cursor-pointer self-start"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh Telemetry</span>
                </button>
              </div>

              {isOwner && pendingRequests.length > 0 && (
                <div className="rounded-xl border border-[#39FF14]/40 bg-[#39FF14]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-[#E4FFE0] space-y-0.5">
                    <p className="font-semibold text-[#39FF14]">
                      {pendingRequests.length} Login Approval Request{pendingRequests.length > 1 ? 's' : ''} Waiting
                    </p>
                    <p className="text-[#C0C0C0]">
                      New user access requests remain blocked until you explicitly approve them.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('admins')}
                    className="px-3.5 py-2 rounded-lg bg-[#39FF14] text-[#050510] text-xs font-semibold cursor-pointer self-start sm:self-center whitespace-nowrap"
                  >
                    Review Approval Queue
                  </button>
                </div>
              )}

              {connectedCount === 0 && (
                <div className="rounded-xl border border-[#FF00AA]/40 bg-[#FF00AA]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-[#FFD6EC] space-y-1">
                    <p className="font-semibold text-white">WhatsApp Bot Offline — No Active Linked Phone</p>
                    <p className="text-[#C0C0C0]/90">
                      {sessions.some((s) => s.lastError)
                        ? `Last device status: ${sessions.find((s) => s.lastError)?.lastError} Pair a new 8-digit code from WhatsApp Connections to restore live WhatsApp replies.`
                        : 'No linked WhatsApp multi-device session is active. Generate an 8-digit pairing code to connect your WhatsApp number 24/7.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('connections')}
                    className="px-3.5 py-2 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold cursor-pointer self-start sm:self-center whitespace-nowrap"
                  >
                    Open WhatsApp Connections
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <StatCard label="Unique Commands" value={String(commands.length)} sub={`${categories.length} categories`} />
                <StatCard
                  label="Connected Devices"
                  value={`${connectedCount} / ${sessions.length}`}
                  sub={`Capacity ${capacity}`}
                />
                <StatCard label="Registered Admins" value={`${admins.length} / ${maxAdmins}`} sub="RBAC Active" />
                <StatCard
                  label="Welcome Deliveries"
                  value={String(welcome?.deliveries.filter((d) => d.status === 'sent').length ?? 0)}
                  sub={welcome?.audioReady ? 'Audio Verified' : 'Audio Pending'}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="rounded-xl border border-white/10 bg-[#080B20] p-5 space-y-3">
                  <h2 className="text-sm font-display font-semibold text-white">Runtime Health</h2>
                  <div className="space-y-2 text-xs font-mono">
                    <Row label="Uptime" value={health?.uptime || '—'} />
                    <Row label="Accepted Prefixes" value={(health?.acceptedPrefixes || ['.', '!']).join(' , ')} />
                    <Row label="RSS / Heap" value={analytics ? `${analytics.system.rssMb} MB / ${analytics.system.heapUsedMb} MB` : '—'} />
                    <Row label="Menu Banners" value={String(menuImages.length)} />
                    <Row label="Audio Tracks" value={String(tracks.length)} />
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#080B20] p-5 space-y-3">
                  <h2 className="text-sm font-display font-semibold text-white">Quick Section Jump</h2>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => setSection('connections')} className="p-3 rounded-lg bg-[#050510] border border-white/10 hover:border-[#00E5FF] text-left text-xs text-white cursor-pointer">
                      WhatsApp Fleet
                    </button>
                    <button type="button" onClick={() => setSection('welcome_system')} className="p-3 rounded-lg bg-[#050510] border border-white/10 hover:border-[#00E5FF] text-left text-xs text-white cursor-pointer">
                      WELCOME SYSTEM
                    </button>
                    <button type="button" onClick={() => setSection('anti_delete')} className="p-3 rounded-lg bg-[#050510] border border-white/10 hover:border-[#00E5FF] text-left text-xs text-white cursor-pointer">
                      Anti-Delete Vault
                    </button>
                    <button type="button" onClick={() => setSection('system_config')} className="p-3 rounded-lg bg-[#050510] border border-white/10 hover:border-[#00E5FF] text-left text-xs text-white cursor-pointer">
                      Website CMS &amp; Inbox
                    </button>
                  </div>
                </div>
              </div>

              <SoundEffectsPlayerWidget
                authToken={auth.token}
                tracks={tracks}
                welcome={welcome}
              />
            </div>
          )}

          {/* 02: WhatsApp Connection Management */}
          {section === 'connections' && (
            <PairingFleetView
              authToken={auth.token}
              sessions={sessions}
              capacity={capacity}
              onRefresh={onRefresh}
              openBulkModal={openBulkModal}
              setOpenBulkModal={setOpenBulkModal}
            />
          )}

          {/* 03: User Management */}
          {section === 'users' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-4">
                <h2 className="text-lg font-display font-semibold text-white">
                  User Directory, 3-Strike Warnings &amp; Unknown Contacts
                </h2>
                <p className="text-xs text-[#C0C0C0]/80">
                  Total unique users tracked: <strong className="text-[#00E5FF] tabular-nums">{analytics?.analytics.totalUsers ?? 0}</strong> ·
                  Unknown contacts greeted: <strong className="text-white tabular-nums">{security?.unknownContacts.length ?? 0}</strong> ·
                  Banned accounts: <strong className="text-[#FF00AA] tabular-nums">{warnings.bannedUsers.length}</strong>
                </p>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-[#C0C0C0]/75 bg-[#050510]/60">
                        <th className="py-2.5 px-4 font-medium">Phone</th>
                        <th className="py-2.5 px-4 font-medium">Push Name</th>
                        <th className="py-2.5 px-4 font-medium">Messages</th>
                        <th className="py-2.5 px-4 font-medium">Last Seen</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {(security?.unknownContacts || []).length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-6 px-4 text-center text-[#C0C0C0]/60">
                            No unknown DM contacts recorded yet.
                          </td>
                        </tr>
                      ) : (
                        security?.unknownContacts.map((u) => (
                          <tr key={u.phone}>
                            <td className="py-2.5 px-4 font-mono text-[#00E5FF]">+{u.phone}</td>
                            <td className="py-2.5 px-4 text-white">{u.pushName || u.name || 'Unknown'}</td>
                            <td className="py-2.5 px-4 font-mono tabular-nums">{u.messageCount}</td>
                            <td className="py-2.5 px-4 font-mono text-[#C0C0C0]/70">
                              {new Date(u.lastSeenAt || u.lastSeen || Date.now()).toLocaleString()}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 04: Administrator Management */}
          {section === 'admins' && (
            <div className="space-y-6">
              {isOwner && (
                <div className="rounded-xl border border-[#00E5FF]/35 bg-[#080B20] p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
                    <div>
                      <h2 className="text-base font-display font-semibold text-white flex items-center gap-2">
                        <UserCheck className="w-4 h-4 text-[#00E5FF]" />
                        <span>Single-Owner Lock &amp; Login Approval Queue</span>
                      </h2>
                      <p className="text-xs text-[#C0C0C0]/80 mt-1">
                        Owner access is permanently bound to{' '}
                        <strong className="text-white">{ownerClaim?.ownerName || settings?.ownerName || 'GEORGE BUSH'}</strong>. No user can claim Owner or log in without your approval.
                      </p>
                    </div>
                    <span className="px-3 py-1 rounded-md bg-[#39FF14]/15 border border-[#39FF14]/35 text-[11px] font-mono text-[#39FF14]">
                      PERMANENT OWNER LOCK ACTIVE
                    </span>
                  </div>

                  {/* Pre-approve trusted user form */}
                  <form onSubmit={handlePreapproveUser} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
                    <label className="text-xs space-y-1">
                      <span className="text-[#C0C0C0]">User Name</span>
                      <input
                        type="text"
                        value={preName}
                        onChange={(e) => setPreName(e.target.value)}
                        placeholder="e.g. DISMAS KE"
                        className="w-full h-9 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
                      />
                    </label>
                    <label className="text-xs space-y-1">
                      <span className="text-[#C0C0C0]">Phone Number</span>
                      <input
                        type="text"
                        value={prePhone}
                        onChange={(e) => setPrePhone(e.target.value)}
                        placeholder="0701171694"
                        className="w-full h-9 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-[#00E5FF]"
                      />
                    </label>
                    <label className="text-xs space-y-1">
                      <span className="text-[#C0C0C0]">Assign Passcode (min 6)</span>
                      <input
                        type="password"
                        value={prePasscode}
                        onChange={(e) => setPrePasscode(e.target.value)}
                        placeholder="Min 6 chars"
                        className="w-full h-9 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={working}
                      className="h-9 px-4 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold hover:bg-[#33ECFF] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      Pre-Approve User
                    </button>
                  </form>

                  {/* Approval Requests Table */}
                  <div className="overflow-x-auto rounded-lg border border-white/10">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-[#C0C0C0]/75 bg-[#050510]">
                          <th className="py-2.5 px-4 font-medium">User</th>
                          <th className="py-2.5 px-4 font-medium">Phone</th>
                          <th className="py-2.5 px-4 font-medium">Note</th>
                          <th className="py-2.5 px-4 font-medium">Status</th>
                          <th className="py-2.5 px-4 font-medium text-right">Owner Decision</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5 bg-[#050510]/50">
                        {accessRequests.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-5 px-4 text-center text-[#C0C0C0]/60">
                              No login requests or approved external users yet.
                            </td>
                          </tr>
                        ) : (
                          accessRequests.map((req) => (
                            <tr key={req.id}>
                              <td className="py-2.5 px-4 font-medium text-white">{req.name}</td>
                              <td className="py-2.5 px-4 font-mono text-[#00E5FF]">+{req.phone}</td>
                              <td className="py-2.5 px-4 text-[#C0C0C0]/80 max-w-xs truncate">{req.note || '—'}</td>
                              <td className="py-2.5 px-4 font-mono uppercase">
                                <span
                                  className={
                                    req.status === 'approved'
                                      ? 'text-[#39FF14]'
                                      : req.status === 'pending'
                                        ? 'text-amber-300'
                                        : 'text-[#FF00AA]'
                                  }
                                >
                                  {req.status}
                                </span>
                              </td>
                              <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-2">
                                  {req.status !== 'approved' && (
                                    <button
                                      type="button"
                                      disabled={working}
                                      onClick={() => handleReviewAccessRequest(req.id, 'approve')}
                                      className="px-2.5 py-1 rounded bg-[#39FF14]/15 text-[#39FF14] hover:bg-[#39FF14]/25 inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>Approve</span>
                                    </button>
                                  )}
                                  {req.status !== 'revoked' && req.status !== 'rejected' && (
                                    <button
                                      type="button"
                                      disabled={working}
                                      onClick={() => handleReviewAccessRequest(req.id, 'reject')}
                                      className="px-2.5 py-1 rounded bg-[#FF00AA]/15 text-[#FF00AA] hover:bg-[#FF00AA]/25 inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <XCircle className="w-3.5 h-3.5" />
                                      <span>{req.status === 'approved' ? 'Revoke' : 'Reject'}</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={working}
                                    onClick={() => handleDeleteAccessRequest(req.id)}
                                    className="p-1 text-[#C0C0C0]/70 hover:text-[#FF00AA] cursor-pointer"
                                    title="Delete entry"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {isOwner && (
                <form
                  onSubmit={handleSetSecondaryPasscode}
                  className="rounded-xl border border-[#A020F0]/35 bg-[#080B20] p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4"
                >
                  <div className="flex-1 space-y-1.5">
                    <label className="text-xs font-medium text-white block">
                      Quick-Approve Partner Admin Login (DISMAS KE · 0701171694)
                    </label>
                    <input
                      type="password"
                      value={secondaryPasscodeInput}
                      onChange={(e) => setSecondaryPasscodeInput(e.target.value)}
                      placeholder="Set passcode for DISMAS KE (min 6 chars)"
                      className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={working || secondaryPasscodeInput.trim().length < 6}
                    className="h-10 px-4 rounded-lg bg-[#A020F0] text-white text-xs font-semibold hover:bg-[#B23BFF] disabled:opacity-45 cursor-pointer"
                  >
                    Approve &amp; Save Passcode
                  </button>
                </form>
              )}

              <AdminsAreaView
                authToken={auth.token}
                admins={admins}
                maxAdmins={maxAdmins}
                ownerName={settings?.ownerName || 'GEORGE BUSH'}
                warnings={warnings}
                onRefresh={onRefresh}
              />
            </div>
          )}

          {/* 05: Command Management */}
          {section === 'commands' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#080B20] p-4">
                <div className="flex items-center gap-2">
                  {(
                    [
                      { id: 'catalog', label: `All ${commands.length} Commands` },
                      { id: 'custom', label: `Custom Commands (${customCommands.length})` },
                      { id: 'console', label: 'Live Command Console' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setCommandSubView(t.id)}
                      className={`px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer ${
                        commandSubView === t.id
                          ? 'bg-[#00E5FF] text-[#050510]'
                          : 'bg-[#050510] text-[#C0C0C0] hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <span className="text-xs font-mono text-[#C0C0C0]">
                  Active Prefixes: <strong className="text-[#00E5FF]">{(settings?.acceptedPrefixes || ['.', '!']).join('  ')}</strong>
                </span>
              </div>

              {commandSubView === 'catalog' && (
                <CommandCatalogView
                  authToken={auth.token}
                  categories={categories}
                  commands={commands}
                  prefix={settings?.prefix || '.'}
                  onRunInConsole={(cmd) => {
                    setConsoleSeedCmd(cmd);
                    setCommandSubView('console');
                  }}
                  onRefresh={onRefresh}
                />
              )}

              {commandSubView === 'custom' && (
                <div className="space-y-6">
                  <form onSubmit={handleAddCustomCommand} className="rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-4">
                    <h3 className="text-base font-display font-semibold text-white">
                      Add Custom Dynamic Command {!isOwner && '(Owner Only)'}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        value={customCmdName}
                        onChange={(e) => setCustomCmdName(e.target.value)}
                        placeholder="Command name (e.g. promo)"
                        className="h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white"
                      />
                      <select
                        value={customCmdCat}
                        onChange={(e) => setCustomCmdCat(e.target.value)}
                        className="h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.id}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={customCmdDesc}
                        onChange={(e) => setCustomCmdDesc(e.target.value)}
                        placeholder="Short brief description"
                        className="h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white"
                      />
                    </div>
                    <textarea
                      rows={3}
                      value={customCmdTemplate}
                      onChange={(e) => setCustomCmdTemplate(e.target.value)}
                      placeholder="Response template (supports {sender}, {args}, {bot}, {time})"
                      className="w-full p-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white"
                    />
                    <div className="flex items-center justify-between">
                      <label className="inline-flex items-center gap-2 text-xs text-[#C0C0C0] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={customCmdAdminOnly}
                          onChange={(e) => setCustomCmdAdminOnly(e.target.checked)}
                        />
                        <span>Admin-only custom command</span>
                      </label>
                      <button
                        type="submit"
                        disabled={!isOwner || working || !customCmdName.trim() || !customCmdTemplate.trim()}
                        className="px-4 py-2 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold disabled:opacity-45 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Register Command</span>
                      </button>
                    </div>
                  </form>

                  <div className="rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-3">
                    <h3 className="text-sm font-display font-semibold text-white">Active Custom Commands</h3>
                    {customCommands.length === 0 ? (
                      <p className="text-xs text-[#C0C0C0]/60">No custom commands added yet.</p>
                    ) : (
                      customCommands.map((c) => (
                        <div key={c.name} className="flex items-center justify-between p-3 rounded-lg bg-[#050510] border border-white/10 text-xs">
                          <div>
                            <span className="font-mono text-[#00E5FF]">.{c.name}</span>
                            <span className="ml-3 text-[#C0C0C0]">{c.description}</span>
                          </div>
                          {isOwner && (
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomCommand(c.name)}
                              className="p-1.5 text-[#C0C0C0] hover:text-[#FF00AA] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {commandSubView === 'console' && (
                <LiveConsoleView authToken={auth.token} initialCommand={consoleSeedCmd} />
              )}
            </div>
          )}

          {/* 06: Menu Media Management */}
          {section === 'menu_media' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-white/10 bg-[#080B20] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-display font-semibold text-white">
                    Menu Banner Pool ({menuImages.length} Images)
                  </h2>
                  <p className="text-xs text-[#C0C0C0]/80">
                    Every <span className="font-mono text-[#00E5FF]">.menu</span> or <span className="font-mono text-[#00E5FF]">!menu</span> invocation selects a non-repeating image banner.
                  </p>
                </div>
                <label className="px-4 py-2 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold hover:bg-[#33ECFF] inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Custom Banner</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    className="hidden"
                    onChange={(e) => {
                      void handleUploadBanner(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {menuImages.map((img, idx) => {
                  const flowClass =
                    idx % 3 === 0 ? 'animate-bwd-flow-a' : idx % 3 === 1 ? 'animate-bwd-flow-b' : 'animate-bwd-flow-c';
                  return (
                    <div
                      key={img.id}
                      style={{ animationDelay: `${(idx % 4) * 0.45}s` }}
                      className="group rounded-xl border border-white/10 bg-[#080B20] overflow-hidden animate-bwd-float hover:border-[#00E5FF]/50 transition-colors"
                    >
                      <div className="relative aspect-video overflow-hidden bg-[#050510]">
                        <img
                          src={img.url}
                          alt={img.title}
                          referrerPolicy="no-referrer"
                          className={`w-full h-full object-cover ${flowClass} group-hover:scale-105 transition-transform duration-300`}
                          style={{
                            animationDuration: `${11 + (idx % 5) * 1.7}s`,
                            animationDelay: `${(idx % 6) * -2}s`,
                          }}
                        />
                      </div>
                      <div className="p-3 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="text-white truncate">{img.title}</p>
                          <p className="text-[10px] font-mono text-[#C0C0C0]/65 uppercase">{img.source}</p>
                        </div>
                        {img.source === 'custom' && isOwner && (
                          <button
                            type="button"
                            onClick={() => handleDeleteBanner(img.filename)}
                            className="p-1 text-[#C0C0C0] hover:text-[#FF00AA] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <AudioStudioView
                authToken={auth.token}
                tracks={tracks}
                videos={videos}
                regionsList={regionsList}
                seasonsList={seasonsList}
                activeRegion={activeRegion}
                activeSeason={activeSeason}
                menuImages={menuImages}
                audioEnabled={audioEnabled}
                commandAudioEnabled={commandAudioEnabled}
                onRefresh={onRefresh}
              />
            </div>
          )}

          {/* 07: WELCOME SYSTEM (Consolidated First-Pairing Welcome & Audio Management) */}
          {section === 'welcome_system' && (() => {
            const allDeliveries = welcome?.deliveries || [];
            const welcomedCount = allDeliveries.filter((d) => d.status === 'sent').length;
            const failedDeliveriesCount = allDeliveries.filter((d) => d.status === 'failed').length;
            const filteredDeliveries =
              deliveryFilter === 'all'
                ? allDeliveries
                : allDeliveries.filter((d) => d.status === deliveryFilter);

            return (
              <div className="space-y-6">
                {/* Summary KPI Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <StatCard
                    label="Successfully Welcomed Users"
                    value={String(welcomedCount)}
                    sub="First-pairing idempotent"
                  />
                  <StatCard
                    label="Failed Deliveries"
                    value={String(failedDeliveriesCount)}
                    sub={failedDeliveriesCount > 0 ? 'Eligible for manual retry' : 'Zero failures'}
                  />
                  <StatCard
                    label="Welcome Audio Status"
                    value={welcome?.audioReady ? 'READY' : (welcome?.audioStatus || 'PENDING').toUpperCase()}
                    sub={
                      welcome?.audioReady && welcome.audioDurationSec
                        ? `${welcome.audioDurationSec}s verified`
                        : 'Configure TTS or upload'
                    }
                  />
                </div>

                {/* Automated Welcome Message Card */}
                <div className="rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-display font-semibold text-white">
                        WELCOME SYSTEM — First-Pairing Automation
                      </h2>
                      <p className="text-xs text-[#C0C0C0]/80 mt-0.5">
                        Automatically sent once per newly paired authorized WhatsApp account. Duplicate prevention blocks resends across restarts and reconnects.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={working}
                      onClick={() => patchWelcome({ enabled: !welcome?.enabled })}
                      className={`px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                        welcome?.enabled
                          ? 'bg-[#39FF14]/15 border border-[#39FF14]/40 text-[#39FF14]'
                          : 'bg-white/5 border border-white/15 text-[#C0C0C0]'
                      }`}
                    >
                      {welcome?.enabled ? 'Welcome System: ENABLED' : 'Welcome System: DISABLED'}
                    </button>
                  </div>

                  <label className="block space-y-1.5">
                    <span className="text-xs text-[#C0C0C0]">Welcome Text Message</span>
                    <textarea
                      rows={12}
                      value={welcomeDraft}
                      onChange={(e) => setWelcomeDraft(e.target.value)}
                      className="w-full p-4 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white leading-relaxed focus:outline-none focus:border-[#00E5FF]"
                    />
                  </label>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={working}
                      onClick={() => patchWelcome({ messageText: welcomeDraft })}
                      className="px-4 py-2 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Welcome Text</span>
                    </button>
                  </div>
                </div>

                {/* Narrated Welcome Audio Engine Card */}
                <div className="rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-display font-semibold text-white flex items-center gap-2">
                        <Volume2 className="w-4 h-4 text-[#00E5FF]" />
                        <span>Welcome Voice Narration &amp; Synth Audio</span>
                      </h3>
                      <p className="text-xs text-[#C0C0C0]/80 mt-0.5">
                        Synthesizes voice narration mixed with low-volume electronic background synth via ffmpeg, or accepts an uploaded audio track.
                      </p>
                    </div>
                    <span
                      className={`text-xs font-mono font-semibold ${
                        welcome?.audioReady ? 'text-[#39FF14]' : 'text-amber-400'
                      }`}
                    >
                      AUDIO: {(welcome?.audioStatus || 'unconfigured').toUpperCase()}
                    </span>
                  </div>

                  {welcome?.audioError && (
                    <div className="rounded-lg border border-amber-400/35 bg-amber-400/10 p-3 text-xs text-amber-200">
                      Audio engine notice: {welcome.audioError}
                    </div>
                  )}

                  <label className="block space-y-1.5">
                    <span className="text-xs text-[#C0C0C0]">Narration Script</span>
                    <textarea
                      rows={5}
                      value={audioScriptDraft}
                      onChange={(e) => setAudioScriptDraft(e.target.value)}
                      className="w-full p-3.5 rounded-lg bg-[#050510] border border-white/15 text-xs text-white leading-relaxed focus:outline-none focus:border-[#00E5FF]"
                    />
                  </label>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={working}
                      onClick={() => patchWelcome({ audioScript: audioScriptDraft })}
                      className="px-4 py-2 rounded-lg border border-white/15 text-xs text-white hover:border-[#00E5FF] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Save Script
                    </button>
                    <button
                      type="button"
                      disabled={working}
                      onClick={handleGenerateWelcomeAudio}
                      className="px-4 py-2 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold hover:bg-[#33ECFF] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Regenerate Welcome Audio (TTS)
                    </button>
                    <label className="px-4 py-2 rounded-lg border border-white/15 text-xs text-white hover:border-[#00E5FF] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Replacement Audio</span>
                      <input
                        type="file"
                        accept="audio/*"
                        className="hidden"
                        onChange={(e) => {
                          void handleUploadWelcomeAudio(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>

                  {welcome?.audioReady && (
                    <div className="pt-3 border-t border-white/10 space-y-2">
                      <p className="text-xs font-mono text-[#00E5FF] tabular-nums">
                        Preview: {welcome.audioFilename} · Duration: {welcome.audioDurationSec ?? '—'}s · Source:{' '}
                        {welcome.audioHasVoiceNarration ? 'Voice Narration + Synth' : 'Uploaded File'}
                      </p>
                      <audio
                        controls
                        src={`/api/welcome/audio/file?token=${encodeURIComponent(auth.token)}`}
                        className="w-full h-10"
                      />
                    </div>
                  )}
                </div>

                {/* Test Welcome Delivery Card */}
                <form
                  onSubmit={handleSendTestWelcome}
                  className="rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-4"
                >
                  <div>
                    <h3 className="text-base font-display font-semibold text-white">
                      Test Welcome Delivery (Authorized Test Account)
                    </h3>
                    <p className="text-xs text-[#C0C0C0]/80 mt-0.5">
                      Dispatches the welcome text and verified audio attachment to an authorized Owner, Admin, approved user, or paired phone when an active WhatsApp socket is online.
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      value={testWelcomePhone}
                      onChange={(e) => setTestWelcomePhone(e.target.value)}
                      placeholder="Authorized phone e.g. 0768832979 or 254701171694"
                      className="flex-1 h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-[#00E5FF]"
                    />
                    <button
                      type="submit"
                      disabled={working || !testWelcomePhone.trim()}
                      className="h-10 px-4 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold hover:bg-[#33ECFF] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Send Test Welcome
                    </button>
                  </div>
                </form>

                {/* Delivery History Table with Filters & Retry */}
                <div className="rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-base font-display font-semibold text-white tabular-nums">
                      Delivery History ({filteredDeliveries.length} of {allDeliveries.length})
                    </h3>
                    <div className="flex items-center gap-1 p-1 rounded-lg bg-[#050510] border border-white/10">
                      {(
                        [
                          { id: 'all', label: `All (${allDeliveries.length})` },
                          { id: 'sent', label: `Welcomed (${welcomedCount})` },
                          { id: 'failed', label: `Failed (${failedDeliveriesCount})` },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setDeliveryFilter(tab.id)}
                          className={`px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                            deliveryFilter === tab.id
                              ? 'bg-[#00E5FF] text-[#050510]'
                              : 'text-[#C0C0C0] hover:text-white'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-[#C0C0C0]/75 bg-[#050510]/60">
                          <th className="py-2.5 px-4 font-medium">Phone</th>
                          <th className="py-2.5 px-4 font-medium">Status</th>
                          <th className="py-2.5 px-4 font-medium">Attempts</th>
                          <th className="py-2.5 px-4 font-medium">Audio</th>
                          <th className="py-2.5 px-4 font-medium">Last Attempt / Error</th>
                          <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {filteredDeliveries.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-6 px-4 text-center text-[#C0C0C0]/60">
                              {deliveryFilter === 'failed'
                                ? 'No failed welcome deliveries recorded.'
                                : 'No welcome deliveries logged yet. Pair an authorized WhatsApp number to trigger first-time delivery.'}
                            </td>
                          </tr>
                        ) : (
                          filteredDeliveries.map((d) => (
                            <tr key={d.id}>
                              <td className="py-2.5 px-4 font-mono text-[#00E5FF] whitespace-nowrap">+{d.phone}</td>
                              <td
                                className={`py-2.5 px-4 font-mono uppercase whitespace-nowrap ${
                                  d.status === 'sent'
                                    ? 'text-[#39FF14]'
                                    : d.status === 'failed'
                                      ? 'text-[#FF00AA]'
                                      : 'text-amber-300'
                                }`}
                              >
                                {d.status}
                              </td>
                              <td className="py-2.5 px-4 font-mono tabular-nums">{d.attempts}</td>
                              <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                                {d.audioAttached ? 'Attached' : 'Text Only'}
                              </td>
                              <td className="py-2.5 px-4 text-[#C0C0C0]/80 max-w-xs truncate font-mono tabular-nums">
                                {d.lastError || new Date(d.deliveredAt || d.lastAttemptAt).toLocaleString()}
                              </td>
                              <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-3">
                                  {d.status !== 'sent' && (
                                    <button
                                      type="button"
                                      disabled={working}
                                      onClick={() => handleRetryWelcomeDelivery(d.phone)}
                                      className="text-[#00E5FF] hover:underline font-medium cursor-pointer"
                                    >
                                      Retry
                                    </button>
                                  )}
                                  {isOwner && (
                                    <button
                                      type="button"
                                      disabled={working}
                                      onClick={() => handleResetWelcomeDelivery(d.phone)}
                                      className="text-[#FF00AA] hover:underline cursor-pointer"
                                    >
                                      Reset
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* 08: 20-Source Download Engine & Telemetry */}
          {section === 'downloads' && (
            <DownloadTelemetryView
              authToken={auth.token}
              telemetry={downloads}
              onRefresh={loadExtended}
            />
          )}

          {/* 10: Automation Settings */}
          {section === 'automation' && settings && (
            <div className="rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-5">
              <h2 className="text-lg font-display font-semibold text-white">Automation &amp; Behavior Controls</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {(
                  [
                    { key: 'awayModeEnabled', label: 'Away AI Brain' },
                    { key: 'unknownAutoReply', label: 'Unknown Auto-Reply' },
                    { key: 'autoReadEnabled', label: 'Auto Read Messages' },
                    { key: 'autoTypingEnabled', label: 'Auto Typing Presence' },
                    { key: 'autoRecordEnabled', label: 'Auto Record Presence' },
                    { key: 'autoViewStatusEnabled', label: 'Auto View Status' },
                    { key: 'autoReactEnabled', label: 'Auto React' },
                    { key: 'antiLinkEnabled', label: 'Anti-Link Guard' },
                    { key: 'antiFloodEnabled', label: 'Anti-Flood Guard' },
                    { key: 'antiCallEnabled', label: 'Anti-Call (VoIP)' },
                    { key: 'quietHoursEnabled', label: 'Quiet Hours' },
                    { key: 'welcomeEnabled', label: 'Group Welcome' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    disabled={working}
                    onClick={() => handleQuickPatchSettings({ [item.key]: !settings[item.key] }, `Updated ${item.label}.`)}
                    className={`p-3.5 rounded-lg border text-left cursor-pointer ${
                      settings[item.key] ? 'border-[#00E5FF]/50 bg-[#00E5FF]/10' : 'border-white/10 bg-[#050510]'
                    }`}
                  >
                    <span className="block text-xs font-medium text-white">{item.label}</span>
                    <span className={`text-[11px] font-mono ${settings[item.key] ? 'text-[#39FF14]' : 'text-[#C0C0C0]/60'}`}>
                      {settings[item.key] ? 'ENABLED' : 'DISABLED'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 11: Anti-Delete Settings & Encrypted Vault */}
          {section === 'anti_delete' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-display font-semibold text-white">
                      Privacy-Conscious Anti-Delete Vault (AES-256-GCM)
                    </h2>
                    <p className="text-xs text-[#C0C0C0]/80 mt-1">
                      {antiDelete?.privacyDisclosure ||
                        'Every admin read writes an immutable audit log entry. End-to-end encrypted messages deleted prior to socket receipt cannot be recovered.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={working || !settings}
                      onClick={() =>
                        settings &&
                        handleQuickPatchSettings(
                          { antiDeleteSendToChat: settings.antiDeleteSendToChat === false },
                          `Direct chat/DM media recovery ${settings.antiDeleteSendToChat === false ? 'enabled' : 'paused (vault only)'}.`
                        )
                      }
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                        settings?.antiDeleteSendToChat !== false
                          ? 'bg-[#00E5FF]/15 border border-[#00E5FF]/40 text-[#00E5FF]'
                          : 'bg-white/5 border border-white/15 text-[#C0C0C0]'
                      }`}
                    >
                      {settings?.antiDeleteSendToChat !== false
                        ? 'In-Chat & DM Recovery: ON'
                        : 'In-Chat Recovery: OFF'}
                    </button>
                    <button
                      type="button"
                      disabled={working || !settings}
                      onClick={() =>
                        settings &&
                        handleQuickPatchSettings(
                          { antiDeleteEnabled: !settings.antiDeleteEnabled },
                          `Anti-Delete ${!settings.antiDeleteEnabled ? 'enabled' : 'disabled'}.`
                        )
                      }
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                        antiDelete?.enabled
                          ? 'bg-[#39FF14]/15 border border-[#39FF14]/40 text-[#39FF14]'
                          : 'bg-white/5 border border-white/15 text-[#C0C0C0]'
                      }`}
                    >
                      {antiDelete?.enabled ? 'Vault Active' : 'Vault Disabled'}
                    </button>
                    {isOwner && (
                      <button
                        type="button"
                        disabled={working}
                        onClick={handlePurgeAntiDelete}
                        className="px-3.5 py-2 rounded-lg bg-[#FF00AA]/15 border border-[#FF00AA]/40 text-[#FF00AA] text-xs font-semibold cursor-pointer"
                      >
                        Disable &amp; Purge All Records
                      </button>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-[#C0C0C0]/75 bg-[#050510]/60">
                        <th className="py-2.5 px-4 font-medium">Sender</th>
                        <th className="py-2.5 px-4 font-medium">Type</th>
                        <th className="py-2.5 px-4 font-medium">Decrypted Content</th>
                        <th className="py-2.5 px-4 font-medium">Deleted State</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {(antiDelete?.records || []).length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-6 px-4 text-center text-[#C0C0C0]/60">
                            No retained Anti-Delete records in vault.
                          </td>
                        </tr>
                      ) : (
                        antiDelete?.records.map((r) => (
                          <tr key={r.id}>
                            <td className="py-2.5 px-4 font-mono text-[#00E5FF]">
                              {r.senderName} ({r.sender})
                            </td>
                            <td className="py-2.5 px-4 font-mono">{r.mediaType}</td>
                            <td className="py-2.5 px-4 text-white max-w-md">{r.content}</td>
                            <td className="py-2.5 px-4 font-mono text-[#C0C0C0]">
                              {r.deletedAt ? `Revoked @ ${new Date(r.deletedAt).toLocaleTimeString()}` : 'Retained'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 11: AI Configuration & Personal Away Assistant */}
          {section === 'ai_config' && settings && (
            <div className="space-y-6">
              <div className="rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-display font-semibold text-white">
                      Personal Assistant Bot (.away / .back)
                    </h2>
                    <p className="text-xs text-[#C0C0C0]/80 mt-0.5">
                      Answers questions in friendly text &amp; voice mode on behalf of Owner &amp; Developer GEORGE BUSH (BUSH) until .back is called.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={working}
                    onClick={() =>
                      handleQuickPatchSettings(
                        {
                          awayModeEnabled: !settings.awayModeEnabled,
                          aiBrainEnabled: !settings.awayModeEnabled ? true : settings.aiBrainEnabled,
                        },
                        `Personal Away Assistant ${!settings.awayModeEnabled ? 'activated (.away)' : 'paused (.back)'}.`
                      )
                    }
                    className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                      settings.awayModeEnabled
                        ? 'bg-[#39FF14]/15 text-[#39FF14] border border-[#39FF14]/40'
                        : 'bg-[#050510] text-[#C0C0C0] border border-white/15'
                    }`}
                  >
                    {settings.awayModeEnabled ? 'Away Assistant: ACTIVE' : 'Away Assistant: STANDBY'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                  <label className="space-y-1.5 text-xs">
                    <span className="text-[#C0C0C0]">Away Reply Mode</span>
                    <select
                      value={settings.awayReplyMode || 'both'}
                      onChange={(e) =>
                        handleQuickPatchSettings(
                          { awayReplyMode: e.target.value as BotSettings['awayReplyMode'] },
                          `Updated Away reply mode to ${e.target.value}`
                        )
                      }
                      className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-white"
                    >
                      <option value="both">Text + Voice Note (PTT)</option>
                      <option value="text">Text Only</option>
                      <option value="voice">Voice Note Only (Text Fallback)</option>
                    </select>
                  </label>

                  <label className="sm:col-span-2 space-y-1.5 text-xs">
                    <span className="text-[#C0C0C0]">Custom Away Status Banner</span>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={awayMessageDraft}
                        onChange={(e) => setAwayMessageDraft(e.target.value)}
                        placeholder="Friendly note shown when George Bush is away..."
                        className="flex-1 h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-white focus:outline-none focus:border-[#00E5FF]"
                      />
                      <button
                        type="button"
                        disabled={working || !awayMessageDraft.trim()}
                        onClick={() =>
                          handleQuickPatchSettings(
                            { awayMessage: awayMessageDraft.trim() },
                            'Saved custom Away greeting banner.'
                          )
                        }
                        className="h-10 px-4 rounded-lg bg-[#00E5FF] text-[#050510] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Save Note
                      </button>
                    </div>
                  </label>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-display font-semibold text-white">AI Brain Configuration &amp; Analytics</h2>
                  <span className="text-xs font-mono text-[#00E5FF] tabular-nums">
                    Requests: {analytics?.analytics.aiStats.totalRequests ?? 0} · Cache Hits:{' '}
                    {analytics?.analytics.aiStats.cacheHits ?? 0}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="space-y-1.5 text-xs">
                    <span className="text-[#C0C0C0]">Active AI Provider</span>
                    <select
                      value={settings.activeAiProvider}
                      onChange={(e) =>
                        handleQuickPatchSettings(
                          { activeAiProvider: e.target.value as BotSettings['activeAiProvider'] },
                          `Switched AI provider to ${e.target.value}`
                        )
                      }
                      className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-white"
                    >
                      <option value="gemini">{settings.ownerName} AI Brain (Gemini)</option>
                      <option value="openai">OpenAI (with Gemini fallback)</option>
                      <option value="deepseek">DeepSeek (with Gemini fallback)</option>
                      <option value="grok">Grok (with Gemini fallback)</option>
                      <option value="mistral">Mistral (with Gemini fallback)</option>
                      <option value="qwen">Qwen (with Gemini fallback)</option>
                      <option value="blackbox">Blackbox (with Gemini fallback)</option>
                    </select>
                  </label>

                  <label className="space-y-1.5 text-xs">
                    <span className="text-[#C0C0C0]">Response Verbosity</span>
                    <select
                      value={settings.aiResponseMode}
                      onChange={(e) =>
                        handleQuickPatchSettings(
                          { aiResponseMode: e.target.value as BotSettings['aiResponseMode'] },
                          `Updated AI verbosity mode to ${e.target.value}`
                        )
                      }
                      className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-white"
                    >
                      <option value="concise">Concise</option>
                      <option value="balanced">Balanced</option>
                      <option value="detailed">Detailed</option>
                      <option value="bilingual">Bilingual (EN/SW)</option>
                      <option value="technical">Technical</option>
                    </select>
                  </label>

                  <div className="space-y-1.5 text-xs">
                    <span className="text-[#C0C0C0]">AI Brain Master Toggle</span>
                    <button
                      type="button"
                      onClick={() =>
                        handleQuickPatchSettings(
                          { aiBrainEnabled: !settings.aiBrainEnabled },
                          `AI Brain ${!settings.aiBrainEnabled ? 'enabled' : 'disabled'}`
                        )
                      }
                      className={`w-full h-10 rounded-lg font-semibold cursor-pointer ${
                        settings.aiBrainEnabled ? 'bg-[#39FF14]/15 text-[#39FF14] border border-[#39FF14]/40' : 'bg-[#050510] text-[#C0C0C0] border border-white/15'
                      }`}
                    >
                      {settings.aiBrainEnabled ? 'AI Brain Active' : 'AI Brain Paused'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 12: API & Integration Settings */}
          {section === 'integrations' && (
            <div className="rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-4">
              <h2 className="text-lg font-display font-semibold text-white">API &amp; Environment Readiness</h2>
              <p className="text-xs text-[#C0C0C0]/80">
                Secrets are never returned to the browser. This panel strictly displays boolean environment readiness across AI and download source keys.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <ReadyCard name="Gemini AI & TTS Key" ready={Boolean(integrations?.geminiConfigured)} />
                <ReadyCard name="OpenAI API Key" ready={Boolean(integrations?.openaiConfigured)} />
                <ReadyCard name="DeepSeek API Key" ready={Boolean(integrations?.deepseekConfigured)} />
                <ReadyCard name="Grok API Key" ready={Boolean(integrations?.grokConfigured)} />
                <ReadyCard name="Mistral API Key" ready={Boolean(integrations?.mistralConfigured)} />
                <ReadyCard name="Pixabay API Key" ready={Boolean(integrations?.pixabayConfigured)} />
                <ReadyCard name="Pexels API Key" ready={Boolean(integrations?.pexelsConfigured)} />
                <ReadyCard name="Unsplash Access Key" ready={Boolean(integrations?.unsplashConfigured)} />
                <ReadyCard name="GIPHY API Key" ready={Boolean(integrations?.giphyConfigured)} />
                <ReadyCard name="Tenor API Key" ready={Boolean(integrations?.tenorConfigured)} />
                <ReadyCard name="Jamendo Client ID" ready={Boolean(integrations?.jamendoConfigured)} />
                <ReadyCard name="GitHub Token" ready={Boolean(integrations?.githubTokenConfigured)} />
                <ReadyCard name="Anti-Delete AES Key" ready={Boolean(integrations?.antiDeleteKeyConfigured)} />
                <ReadyCard name="WhatsApp Cloud API" ready={Boolean(integrations?.whatsappCloudApiConfigured)} />
                <ReadyCard name="Redis Optional Cache" ready={Boolean(integrations?.redisConfigured)} />
              </div>
            </div>
          )}

          {/* 14: System Logs */}
          {section === 'system_logs' && (
            <div className="rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-display font-semibold text-white">System Runtime Logs ({logs.length})</h2>
                <select
                  value={logLevelFilter}
                  onChange={(e) => setLogLevelFilter(e.target.value as typeof logLevelFilter)}
                  className="h-9 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white"
                >
                  <option value="all">All Levels</option>
                  <option value="info">Info</option>
                  <option value="success">Success</option>
                  <option value="warn">Warnings</option>
                  <option value="error">Errors</option>
                </select>
              </div>
              <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                {logs
                  .filter((l) => logLevelFilter === 'all' || l.level === logLevelFilter)
                  .map((log) => (
                    <div key={log.id} className="p-3 rounded-lg bg-[#050510] border border-white/5 text-xs space-y-1">
                      <div className="flex items-center justify-between font-mono text-[11px] text-[#C0C0C0]/65">
                        <span className="text-[#00E5FF]">
                          {log.source.toUpperCase()} · {log.level.toUpperCase()}
                        </span>
                        <span>{new Date(log.timestamp).toLocaleString()}</span>
                      </div>
                      <p className="text-[#E6ECF5]">{log.message}</p>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* 15: Security & Access Logs */}
          {section === 'security_logs' && (
            <div className="space-y-6">
              {isOwner && (
                <form onSubmit={handleOverridePermission} className="rounded-xl border border-white/10 bg-[#080B20] p-5 flex flex-col sm:flex-row gap-3 items-end">
                  <label className="flex-1 text-xs space-y-1">
                    <span className="text-[#C0C0C0]">Command Permission Override</span>
                    <input
                      type="text"
                      value={permCmd}
                      onChange={(e) => setPermCmd(e.target.value)}
                      placeholder="Command name (e.g. sticker)"
                      className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 font-mono text-white"
                    />
                  </label>
                  <select
                    value={permTier}
                    onChange={(e) => setPermTier(e.target.value as 'public' | 'admin' | 'owner')}
                    className="h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white"
                  >
                    <option value="public">Public</option>
                    <option value="admin">Admin</option>
                    <option value="owner">Owner Only</option>
                  </select>
                  <button type="submit" className="h-10 px-4 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold cursor-pointer">
                    Apply Override
                  </button>
                </form>
              )}
              <SystemAdminView authToken={auth.token} authRole={auth.role} onRefresh={onRefresh} />
            </div>
          )}

          {/* 16: Backup & Restoration */}
          {section === 'backups' && (
            <SystemAdminView authToken={auth.token} authRole={auth.role} onRefresh={onRefresh} />
          )}

          {/* 17: Database Monitoring */}
          {section === 'database' && (
            <div className="rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-5">
              <div className="flex items-center gap-2">
                <Cpu className="w-5 h-5 text-[#00E5FF]" />
                <h2 className="text-lg font-display font-semibold text-white">Database &amp; Storage Telemetry</h2>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                <StatCard
                  label="Store Size"
                  value={analytics ? `${(analytics.dbHealth.storeBytes / 1024).toFixed(1)} KB` : '—'}
                />
                <StatCard label="Snapshots" value={String(analytics?.dbHealth.backupCount ?? 0)} />
                <StatCard label="Tracked Users" value={String(analytics?.dbHealth.usersCount ?? 0)} />
                <StatCard label="Welcome Records" value={String(analytics?.dbHealth.welcomeDeliveriesCount ?? 0)} />
                <StatCard label="Anti-Delete Vault" value={String(analytics?.dbHealth.antiDeleteRecordsCount ?? 0)} />
                <StatCard label="Contact Inbox" value={String(analytics?.dbHealth.contactSubmissionsCount ?? 0)} />
              </div>
            </div>
          )}

          {/* 18: System Configuration, Website CMS & Contact Inbox */}
          {section === 'system_config' && (
            <div className="space-y-6">
              <SettingsView authToken={auth.token} settings={settings} logs={logs} onRefresh={onRefresh} />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <form onSubmit={handleSendInstantDmNotification} className="lg:col-span-6 rounded-xl border border-[#00E5FF]/25 bg-[#080B20] p-6 space-y-4">
                  <div>
                    <h3 className="text-base font-display font-semibold text-white">
                      Instant Notify Paired WhatsApp DMs
                    </h3>
                    <p className="text-xs text-[#C0C0C0]/80 mt-0.5">
                      Dispatches a real-time update alert straight to every connected paired number&apos;s WhatsApp DM and broadcasts live to connected web viewers.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={notifyTitle}
                      onChange={(e) => setNotifyTitle(e.target.value)}
                      placeholder="Notification headline"
                      className="h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
                    />
                    <input
                      type="text"
                      value={notifyCategory}
                      onChange={(e) => setNotifyCategory(e.target.value)}
                      placeholder="Category (e.g. Live Patch)"
                      className="h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
                    />
                  </div>
                  <textarea
                    rows={3}
                    value={notifySummary}
                    onChange={(e) => setNotifySummary(e.target.value)}
                    placeholder="Exact update summary sent to paired WhatsApp DMs..."
                    className="w-full p-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
                  />
                  <button
                    type="submit"
                    disabled={working || !notifyTitle.trim() || !notifySummary.trim()}
                    className="px-4 py-2 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold hover:bg-[#33ECFF] disabled:opacity-45 cursor-pointer"
                  >
                    Send Instant Paired DM Alert
                  </button>
                </form>

                <div className="lg:col-span-6 rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-4">
                  <h3 className="text-base font-display font-semibold text-white">
                    Paired WhatsApp DM Update Receipts ({updateNotifications.length})
                  </h3>
                  <div className="overflow-x-auto max-h-[260px]">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-[#C0C0C0]/75 bg-[#050510]/60">
                          <th className="py-2 px-3 font-medium">Update</th>
                          <th className="py-2 px-3 font-medium">Sent</th>
                          <th className="py-2 px-3 font-medium">Offline</th>
                          <th className="py-2 px-3 font-medium">Failed</th>
                          <th className="py-2 px-3 font-medium">EAT Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {updateNotifications.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-5 px-3 text-center text-[#C0C0C0]/60">
                              No live update broadcasts dispatched yet in this runtime session.
                            </td>
                          </tr>
                        ) : (
                          updateNotifications.map((n) => (
                            <tr key={n.id}>
                              <td className="py-2 px-3 text-white font-medium max-w-[180px] truncate">{n.title}</td>
                              <td className="py-2 px-3 font-mono text-[#39FF14] tabular-nums">{n.sentCount}</td>
                              <td className="py-2 px-3 font-mono text-[#C0C0C0] tabular-nums">{n.offlineCount}</td>
                              <td className="py-2 px-3 font-mono text-[#FF00AA] tabular-nums">{n.failedCount}</td>
                              <td className="py-2 px-3 font-mono text-[#C0C0C0]/75 tabular-nums whitespace-nowrap">
                                {n.eatTime}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <form onSubmit={handleAddCmsUpdate} className="lg:col-span-6 rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-4">
                  <h3 className="text-base font-display font-semibold text-white">
                    Publish Public Update to BWD-XMD SERVICES
                  </h3>
                  <input
                    type="text"
                    value={newUpdateTitle}
                    onChange={(e) => setNewUpdateTitle(e.target.value)}
                    placeholder="Update headline"
                    className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={newUpdateCategory}
                    onChange={(e) => setNewUpdateCategory(e.target.value)}
                    placeholder="Category (e.g. Platform Release)"
                    className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={newUpdateSummary}
                    onChange={(e) => setNewUpdateSummary(e.target.value)}
                    placeholder="One-line summary"
                    className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white"
                  />
                  <textarea
                    rows={3}
                    value={newUpdateBody}
                    onChange={(e) => setNewUpdateBody(e.target.value)}
                    placeholder="Detailed announcement body..."
                    className="w-full p-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white"
                  />
                  <button
                    type="submit"
                    disabled={working || !newUpdateTitle.trim() || !newUpdateSummary.trim()}
                    className="px-4 py-2 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold disabled:opacity-45 cursor-pointer"
                  >
                    Publish Update &amp; Notify DMs
                  </button>
                </form>

                <div className="lg:col-span-6 rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-4">
                  <h3 className="text-base font-display font-semibold text-white">
                    Website Contact Submissions ({contactInbox.length})
                  </h3>
                  <div className="space-y-3 max-h-[360px] overflow-y-auto">
                    {contactInbox.length === 0 ? (
                      <p className="text-xs text-[#C0C0C0]/60">No public inquiries submitted yet.</p>
                    ) : (
                      contactInbox.map((sub) => (
                        <div key={sub.id} className="p-3.5 rounded-lg bg-[#050510] border border-white/10 text-xs space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-white">{sub.subject}</span>
                            <span className={`font-mono uppercase text-[10px] ${sub.status === 'reviewed' ? 'text-[#39FF14]' : 'text-[#00E5FF]'}`}>
                              {sub.status}
                            </span>
                          </div>
                          <p className="text-[#C0C0C0] font-mono">
                            {sub.name} · {sub.email} {sub.phone ? `· ${sub.phone}` : ''}
                          </p>
                          <p className="text-[#E6ECF5] leading-relaxed">{sub.message}</p>
                          {sub.status !== 'reviewed' && (
                            <button
                              type="button"
                              onClick={() => handleMarkContactReviewed(sub.id)}
                              className="text-[#00E5FF] hover:underline cursor-pointer"
                            >
                              Mark as Reviewed
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#39FF14]/25 bg-[#080B20] p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-display font-semibold text-white">
                      Android APK &amp; Mobile App Packaging
                    </h3>
                    <p className="text-xs text-[#C0C0C0]/80 mt-0.5">
                      Capacitor Android Gradle project and Progressive Web App manifest are pre-configured for <span className="font-mono text-[#00E5FF]">com.bwdxmd.v4</span> (v4.0.0).
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded bg-[#39FF14]/15 border border-[#39FF14]/35 text-[11px] font-mono text-[#39FF14]">
                    ANDROID PROJECT READY
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono">
                  <div className="p-3 rounded-lg bg-[#050510] border border-white/10 space-y-1">
                    <span className="text-[#C0C0C0]/70 block">Android Package ID</span>
                    <span className="text-[#00E5FF] block">com.bwdxmd.v4</span>
                  </div>
                  <div className="p-3 rounded-lg bg-[#050510] border border-white/10 space-y-1">
                    <span className="text-[#C0C0C0]/70 block">Vercel Portal Origin</span>
                    <span className="text-[#39FF14] block">pridexmd.vercel.app</span>
                  </div>
                  <div className="p-3 rounded-lg bg-[#050510] border border-white/10 space-y-1">
                    <span className="text-[#C0C0C0]/70 block">GitHub Actions APK CI</span>
                    <span className="text-white block truncate">.github/workflows/android-apk.yml</span>
                  </div>
                  <div className="p-3 rounded-lg bg-[#050510] border border-white/10 space-y-1">
                    <span className="text-[#C0C0C0]/70 block">Local / CI Gradle Command</span>
                    <span className="text-[#39FF14] block">npm run android:apk:debug</span>
                  </div>
                </div>
                <p className="text-xs text-[#C0C0C0]/85 leading-relaxed">
                  Cross-origin API &amp; login requests from <strong className="text-white">https://pridexmd.vercel.app</strong> and <span className="font-mono text-white">vercel.json</span> backend rewrites are enabled automatically. Trigger <strong className="text-white">Build Android APK</strong> in GitHub Actions to compile <span className="font-mono text-white">bwd-xmd-v4-debug.apk</span>.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

function StatCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-[#080B20] p-4 space-y-1">
      <span className="text-xs text-[#C0C0C0]/75 block">{label}</span>
      <span className="text-xl font-display font-bold text-white font-mono tabular-nums block">{value}</span>
      {sub && <span className="text-[11px] font-mono text-[#00E5FF] block">{sub}</span>}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-1.5 border-b border-white/5 last:border-0">
      <span className="text-[#C0C0C0]">{label}</span>
      <span className="text-white tabular-nums">{value}</span>
    </div>
  );
}

function ReadyCard({ name, ready }: { name: string; ready: boolean }) {
  return (
    <div className="p-3.5 rounded-lg bg-[#050510] border border-white/10 flex items-center justify-between gap-2">
      <span className="text-white">{name}</span>
      <span className={`font-mono font-semibold ${ready ? 'text-[#39FF14]' : 'text-[#C0C0C0]/55'}`}>
        {ready ? 'CONFIGURED' : 'NOT SET'}
      </span>
    </div>
  );
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}
