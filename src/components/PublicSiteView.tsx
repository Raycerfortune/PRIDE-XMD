import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Cpu,
  Layers,
  Mail,
  Phone,
  Send,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import type { CmsLessonItem, PublicSitePayload } from '../types';
import heroStudioImg from '../assets/images/bwd_services_hero_1797176914571.jpg';
import projAutomationImg from '../assets/images/bwd_project_automation_1797176914754.jpg';
import projAiLearningImg from '../assets/images/bwd_project_ailearning_1797176916367.jpg';
import projCloudImg from '../assets/images/bwd_project_cloud_1797176916925.jpg';

export type PublicPageId = 'home' | 'services' | 'learning' | 'projects' | 'updates' | 'contact';

const PUBLIC_SOURCE_CATALOG: Array<{
  name: string;
  domain: string;
  kinds: Array<'Audio' | 'Video' | 'Images' | 'GIFs' | 'Documents'>;
}> = [
  { name: 'Mdundo', domain: 'mdundo.com', kinds: ['Audio'] },
  { name: 'Audiomack', domain: 'audiomack.com', kinds: ['Audio'] },
  { name: 'SoundCloud', domain: 'soundcloud.com', kinds: ['Audio'] },
  { name: 'Bandcamp', domain: 'bandcamp.com', kinds: ['Audio'] },
  { name: 'Jamendo', domain: 'jamendo.com', kinds: ['Audio'] },
  { name: 'Free Music Archive', domain: 'freemusicarchive.org', kinds: ['Audio'] },
  { name: 'Internet Archive', domain: 'archive.org', kinds: ['Audio', 'Video', 'Images', 'Documents'] },
  { name: 'YouTube Music', domain: 'music.youtube.com', kinds: ['Audio'] },
  { name: 'YouTube', domain: 'youtube.com', kinds: ['Video', 'Audio'] },
  { name: 'Pixabay', domain: 'pixabay.com', kinds: ['Images', 'Video', 'Audio'] },
  { name: 'Pexels', domain: 'pexels.com', kinds: ['Images', 'Video'] },
  { name: 'Unsplash', domain: 'unsplash.com', kinds: ['Images'] },
  { name: 'Mixkit', domain: 'mixkit.co', kinds: ['Video', 'Audio'] },
  { name: 'Coverr', domain: 'coverr.co', kinds: ['Video'] },
  { name: 'Videvo', domain: 'videvo.net', kinds: ['Video', 'Audio'] },
  { name: 'GIPHY', domain: 'giphy.com', kinds: ['GIFs', 'Images'] },
  { name: 'Tenor', domain: 'tenor.com', kinds: ['GIFs', 'Images'] },
  { name: 'Wikimedia Commons', domain: 'commons.wikimedia.org', kinds: ['Images', 'Audio', 'Video', 'Documents'] },
  { name: 'GitHub', domain: 'github.com', kinds: ['Documents'] },
  { name: 'SourceForge', domain: 'sourceforge.net', kinds: ['Documents'] },
];

const COMMAND_EXAMPLES = [
  { cmd: '.menu', detail: 'Opens the 16-category interactive menu with rotating banner and track.' },
  { cmd: '.away', detail: 'Activates your personal text & voice assistant until you send .back.' },
  { cmd: '.back', detail: 'Stops the away assistant immediately upon your return.' },
  { cmd: '.play Burna Boy', detail: 'Matches and delivers verified audio across configured sources.' },
  { cmd: '.archive NASA Apollo 11', detail: 'Retrieves exact public-domain video or audio directly in chat.' },
  { cmd: '.antidelete chat on', detail: 'Restores deleted text and media directly inside the active DM or group.' },
];

interface Props {
  activePage: PublicPageId;
  onNavigatePage: (page: PublicPageId) => void;
  onNavigatePortal: (portal: 'pair' | 'admin') => void;
  siteData: PublicSitePayload | null;
}

const PROGRESS_STORAGE_KEY = 'bwd_xmd_learner_progress_v1';

const PROJECT_IMAGE_MAP: Record<string, string> = {
  automation: projAutomationImg,
  ailearning: projAiLearningImg,
  cloud: projCloudImg,
};

export const PublicSiteView: React.FC<Props> = ({
  activePage,
  onNavigatePage,
  onNavigatePortal,
  siteData,
}) => {
  const cms = siteData?.cms;
  const services = cms?.services || [];
  const lessons = cms?.lessons || [];
  const projects = cms?.projects || [];
  const updates = cms?.updates || [];

  // AI Learning interactive state + local progress persistence
  const [selectedLessonId, setSelectedLessonId] = useState<string>('');
  const [completedLessons, setCompletedLessons] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [quizChoice, setQuizChoice] = useState<number | null>(null);
  const [quizFeedback, setQuizFeedback] = useState<string | null>(null);
  const [projectFilter, setProjectFilter] = useState<'ALL' | 'Completed' | 'Ongoing' | 'Upcoming'>('ALL');
  const [trackFilter, setTrackFilter] = useState<string>('ALL');
  const [sourceKindFilter, setSourceKindFilter] = useState<'All' | 'Audio' | 'Video' | 'Images' | 'GIFs' | 'Documents'>('All');
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  // Contact form state
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactSubject, setContactSubject] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactFeedback, setContactFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!selectedLessonId && lessons.length > 0) {
      setSelectedLessonId(lessons[0].id);
    }
  }, [lessons, selectedLessonId]);

  const activeLesson: CmsLessonItem | undefined =
    lessons.find((l) => l.id === selectedLessonId) || lessons[0];

  function toggleLessonDone(id: string) {
    setCompletedLessons((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }

  function handleCheckQuiz(lesson: CmsLessonItem) {
    if (quizChoice === null) return;
    if (quizChoice === lesson.quizAnswerIndex) {
      setQuizFeedback('Correct. Lesson marked completed in your local progress tracker.');
      if (!completedLessons.includes(lesson.id)) {
        toggleLessonDone(lesson.id);
      }
    } else {
      setQuizFeedback('Not quite — review the concept summary above and try again.');
    }
  }

  async function handleContactSubmit(e: React.FormEvent) {
    e.preventDefault();
    setContactFeedback(null);
    setContactSubmitting(true);
    try {
      const res = await fetch('/api/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: contactName,
          email: contactEmail,
          phone: contactPhone,
          subject: contactSubject,
          message: contactMessage,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setContactFeedback({ ok: false, text: data.error || 'Could not send message.' });
      } else {
        setContactFeedback({
          ok: true,
          text: data.message || 'Message received. Our team will respond shortly.',
        });
        setContactName('');
        setContactEmail('');
        setContactPhone('');
        setContactSubject('');
        setContactMessage('');
      }
    } catch {
      setContactFeedback({ ok: false, text: 'Network error submitting inquiry.' });
    } finally {
      setContactSubmitting(false);
    }
  }

  async function handleCopyCommand(cmd: string) {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(cmd);
      setTimeout(() => setCopiedCmd(null), 1600);
    } catch {
      // clipboard unavailable
    }
  }

  const completionPct =
    lessons.length > 0 ? Math.round((completedLessons.length / lessons.length) * 100) : 0;

  const visibleSources =
    sourceKindFilter === 'All'
      ? PUBLIC_SOURCE_CATALOG
      : PUBLIC_SOURCE_CATALOG.filter((s) => s.kinds.includes(sourceKindFilter));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-16">
      {/* ================= PAGE 1: HOME ================= */}
      {activePage === 'home' && (
        <>
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 space-y-6 flex flex-col justify-center">
              <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#00E5FF]">
                BWD-XMD SERVICES · OWNER &amp; DEVELOPER: GEORGE BUSH
              </p>
              <h1 className="text-4xl sm:text-5xl font-display font-bold tracking-tight text-white leading-[1.08] [text-wrap:balance]">
                Intelligent automation, AI engineering, and verified media delivery at scale.
              </h1>
              <p className="text-base text-[#C0C0C0] leading-relaxed max-w-xl">
                Engineered by Owner &amp; Developer <strong className="text-white font-semibold">George Bush (BUSH)</strong>{' '}
                with Co-Admin <strong className="text-white font-semibold">Dismas KE</strong>, BWD-XMD V4
                unites 24/7 WhatsApp multi-device automation, a text-and-voice Away Assistant, direct
                anti-delete recovery, and a 20-source smart download engine.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigatePortal('pair')}
                  className="h-11 px-5 rounded-lg bg-[#00E5FF] text-[#050510] text-sm font-semibold hover:bg-[#33ECFF] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Open WhatsApp Pairing</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigatePage('services')}
                  className="h-11 px-5 rounded-lg border border-white/15 bg-white/[0.03] text-white text-sm font-medium hover:border-[#00E5FF]/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Explore 13 Services
                </button>
                <button
                  type="button"
                  onClick={() => onNavigatePage('learning')}
                  className="h-11 px-4 text-sm text-[#C0C0C0] hover:text-[#00E5FF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Start AI Learning
                </button>
              </div>
              <div className="pt-4 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <div className="text-2xl font-display font-bold text-white tabular-nums">
                    {siteData?.pluginCount ?? 260}
                  </div>
                  <div className="text-xs text-[#C0C0C0]/75">Active Bot Commands</div>
                </div>
                <div>
                  <div className="text-2xl font-display font-bold text-[#00E5FF] tabular-nums">20</div>
                  <div className="text-xs text-[#C0C0C0]/75">Verified Media Sources</div>
                </div>
                <div>
                  <div className="text-2xl font-display font-bold text-white tabular-nums">
                    {services.length || 13}
                  </div>
                  <div className="text-xs text-[#C0C0C0]/75">Digital Services</div>
                </div>
                <div>
                  <div className="text-2xl font-display font-bold text-white tabular-nums">
                    {siteData?.categoryCount ?? 16}
                  </div>
                  <div className="text-xs text-[#C0C0C0]/75">Automation Modules</div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="rounded-2xl overflow-hidden border border-white/15 bg-[#080B20] flex flex-col w-full">
                <div className="relative flex-1 min-h-[280px] bg-[#0B112E]">
                  <img
                    src={heroStudioImg}
                    alt="BWD-XMD Services engineering studio"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-4 sm:p-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-[#C0C0C0]">
                  <span className="font-mono text-white">
                    {siteData?.botName || 'BWD-XMD V4'} · 24/7 Architecture
                  </span>
                  <span className="font-mono tabular-nums text-[#00E5FF]">
                    {siteData?.eatTime || 'Africa/Nairobi EAT'}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* 20-Source Smart Download Engine & Command Lab */}
          <section className="space-y-6 border-t border-white/10 pt-12">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <p className="text-xs font-mono uppercase tracking-[0.16em] text-[#00E5FF]">
                  Smart Download &amp; Assistant Architecture
                </p>
                <h2 className="text-2xl sm:text-3xl font-display font-bold text-white">
                  20 Verified Media Sources with Exact-Match Enforcement
                </h2>
                <p className="text-sm text-[#C0C0C0]/85 leading-relaxed">
                  Every query checks metadata, creator identity, and binary headers before delivery into WhatsApp—refusing unrelated file substitutions and respecting DRM boundaries.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 p-1 rounded-lg bg-[#080B20] border border-white/10">
                {(['All', 'Audio', 'Video', 'Images', 'GIFs', 'Documents'] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setSourceKindFilter(kind)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                      sourceKindFilter === kind
                        ? 'bg-[#00E5FF] text-[#050510]'
                        : 'text-[#C0C0C0] hover:text-white'
                    }`}
                  >
                    {kind}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
                {visibleSources.map((src) => (
                  <div
                    key={src.domain}
                    className="rounded-lg border border-white/10 bg-[#080B20] p-3.5 space-y-1"
                  >
                    <p className="text-xs font-semibold text-white truncate">{src.name}</p>
                    <p className="text-[11px] font-mono text-[#00E5FF] truncate">{src.domain}</p>
                    <p className="text-[11px] text-[#C0C0C0]/70 truncate">{src.kinds.join(' · ')}</p>
                  </div>
                ))}
              </div>

              <div className="lg:col-span-5 rounded-xl border border-white/10 bg-[#080B20] p-5 space-y-3">
                <h3 className="text-sm font-display font-semibold text-white">
                  Essential Bot Commands (Click to Copy)
                </h3>
                <div className="divide-y divide-white/10">
                  {COMMAND_EXAMPLES.map((item) => (
                    <div key={item.cmd} className="py-2.5 flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-mono text-[#00E5FF]">{item.cmd}</p>
                        <p className="text-xs text-[#C0C0C0]/80 leading-relaxed">{item.detail}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyCommand(item.cmd)}
                        className="px-2.5 py-1 rounded border border-white/15 bg-[#050510] text-[11px] font-mono text-white hover:border-[#00E5FF] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {copiedCmd === item.cmd ? (
                          <>
                            <Check className="w-3 h-3 text-[#39FF14]" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Featured Services Preview */}
          <section className="space-y-6 border-t border-white/10 pt-12">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-mono uppercase tracking-[0.16em] text-[#00E5FF]">
                  Core Capabilities
                </p>
                <h2 className="text-2xl sm:text-3xl font-display font-bold text-white mt-1">
                  Built for automation teams, educators, and founders
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigatePage('services')}
                className="text-sm text-[#00E5FF] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>View all {services.length || 13} services</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {services.slice(0, 6).map((srv) => (
                <article
                  key={srv.id}
                  className="rounded-xl border border-white/10 bg-[#080B20] p-5 flex flex-col justify-between gap-4 hover:border-[#00E5FF]/40 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="text-xs font-mono text-[#00E5FF]">{srv.category}</div>
                    <h3 className="text-lg font-display font-semibold text-white">{srv.title}</h3>
                    <p className="text-sm text-[#C0C0C0]/85 leading-relaxed">{srv.summary}</p>
                  </div>
                  <div className="pt-3 border-t border-white/10 text-xs text-[#C0C0C0]/70 font-mono">
                    {srv.deliverables.join(' · ')}
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* Latest Updates + Quick Portal Links */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 border-t border-white/10 pt-12">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-display font-bold text-white">Latest Platform Updates</h2>
                <button
                  type="button"
                  onClick={() => onNavigatePage('updates')}
                  className="text-xs text-[#00E5FF] hover:underline cursor-pointer"
                >
                  All updates
                </button>
              </div>
              <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-[#080B20]">
                {updates.slice(0, 3).map((u) => (
                  <div key={u.id} className="p-4 sm:p-5 space-y-1.5">
                    <div className="text-xs font-mono text-[#C0C0C0]/75 tabular-nums">
                      {u.category} · {u.publishedAt}
                    </div>
                    <h3 className="text-base font-display font-semibold text-white">{u.title}</h3>
                    <p className="text-sm text-[#C0C0C0]/80">{u.summary}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-[#00E5FF]/30 bg-gradient-to-br from-[#080B20] to-[#0B112E] p-6 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <Terminal className="w-6 h-6 text-[#00E5FF]" />
                <h2 className="text-xl font-display font-bold text-white">
                  Connect to BWD-XMD in seconds
                </h2>
                <p className="text-sm text-[#C0C0C0] leading-relaxed">
                  Link your WhatsApp device using an 8-character pairing code, receive your automated
                  welcome briefing and welcome audio, or open the RBAC Admin Console.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() => onNavigatePortal('pair')}
                  className="flex-1 h-10 px-4 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold hover:bg-[#33ECFF] cursor-pointer"
                >
                  Pair WhatsApp Device
                </button>
                <button
                  type="button"
                  onClick={() => onNavigatePortal('admin')}
                  className="flex-1 h-10 px-4 rounded-lg border border-white/20 text-white text-xs font-semibold hover:border-[#A020F0] cursor-pointer"
                >
                  Admin Console
                </button>
              </div>
            </div>
          </section>
        </>
      )}

      {/* ================= PAGE 2: SERVICES (ALL 13) ================= */}
      {activePage === 'services' && (
        <section className="space-y-8">
          <div className="max-w-3xl space-y-3">
            <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#00E5FF]">
              BWD-XMD SERVICES CATALOG
            </p>
            <h1 className="text-3xl sm:text-4xl font-display font-bold text-white">
              Complete Digital, Automation & AI Engineering Services
            </h1>
            <p className="text-sm sm:text-base text-[#C0C0C0] leading-relaxed">
              Every engagement is engineered with TypeScript rigor, verified security controls, and
              long-term maintainability.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {services.map((srv, idx) => (
              <article
                key={srv.id}
                className="rounded-xl border border-white/10 bg-[#080B20] p-6 flex flex-col justify-between gap-5 hover:border-[#00E5FF]/40 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-mono text-[#C0C0C0]/70 tabular-nums">
                    <span>{String(idx + 1).padStart(2, '0')} · {srv.category}</span>
                    {srv.featured && <span className="text-[#00E5FF]">CORE</span>}
                  </div>
                  <h2 className="text-lg font-display font-semibold text-white">{srv.title}</h2>
                  <p className="text-sm text-[#C0C0C0]/85 leading-relaxed">{srv.summary}</p>
                </div>
                <div className="space-y-3 pt-3 border-t border-white/10">
                  <ul className="space-y-1 text-xs text-[#C0C0C0]">
                    {srv.deliverables.map((d) => (
                      <li key={d} className="flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#00E5FF] shrink-0" />
                        <span>{d}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => {
                      setContactSubject(`Inquiry: ${srv.title}`);
                      onNavigatePage('contact');
                    }}
                    className="text-xs font-semibold text-[#00E5FF] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Request consultation</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* ================= PAGE 3: AI LEARNING ================= */}
      {activePage === 'learning' && (
        <section className="space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/10 pb-6">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#00E5FF]">
                AI LEARNING HUB
              </p>
              <h1 className="text-3xl sm:text-4xl font-display font-bold text-white">
                Beginner-Friendly AI, Prompts & Bot Engineering
              </h1>
              <p className="text-sm text-[#C0C0C0]">
                Interactive practical lessons managed through the BWD-XMD CMS. Complete self-check
                quizzes to track your progress locally across sessions.
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#080B20] px-4 py-3 min-w-[240px]">
              <div className="flex items-center justify-between text-xs text-[#C0C0C0]">
                <span>Your Progress</span>
                <span className="font-mono font-semibold text-[#00E5FF] tabular-nums">
                  {completedLessons.length} / {lessons.length} ({completionPct}%)
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full rounded bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#00E5FF] transition-all"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Track Filter */}
          <div className="flex flex-wrap gap-2">
            {['ALL', 'AI Fundamentals', 'Prompt & Automation', 'Programming & APIs', 'Bots & Deployment'].map(
              (tr) => (
                <button
                  key={tr}
                  type="button"
                  onClick={() => setTrackFilter(tr)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    trackFilter === tr
                      ? 'bg-[#00E5FF]/15 border-[#00E5FF] text-[#00E5FF]'
                      : 'border-white/10 bg-[#080B20] text-[#C0C0C0] hover:text-white'
                  }`}
                >
                  {tr}
                </button>
              )
            )}
          </div>

          {/* Two-Zone Interactive Sandbox Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-2.5">
              {lessons
                .filter((l) => trackFilter === 'ALL' || l.track === trackFilter)
                .map((lesson) => {
                  const done = completedLessons.includes(lesson.id);
                  const isActive = activeLesson?.id === lesson.id;
                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      onClick={() => {
                        setSelectedLessonId(lesson.id);
                        setQuizChoice(null);
                        setQuizFeedback(null);
                      }}
                      className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[#00E5FF] bg-[#00E5FF]/10'
                          : 'border-white/10 bg-[#080B20] hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-mono text-[#C0C0C0]/75">
                        <span>{lesson.track}</span>
                        <span className="tabular-nums">
                          {done ? 'COMPLETED' : `${lesson.durationMin} min`}
                        </span>
                      </div>
                      <div className="mt-1 text-sm font-display font-semibold text-white">
                        {lesson.title}
                      </div>
                      <div className="mt-1 text-xs text-[#C0C0C0]/80">{lesson.level}</div>
                    </button>
                  );
                })}
            </div>

            <div className="lg:col-span-8">
              {activeLesson ? (
                <div className="rounded-xl border border-white/15 bg-[#080B20] p-6 space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
                    <div className="space-y-1">
                      <div className="text-xs font-mono text-[#00E5FF]">
                        {activeLesson.track} · {activeLesson.level} · {activeLesson.durationMin} min
                      </div>
                      <h2 className="text-2xl font-display font-bold text-white">
                        {activeLesson.title}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleLessonDone(activeLesson.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        completedLessons.includes(activeLesson.id)
                          ? 'border-[#39FF14]/50 bg-[#39FF14]/15 text-[#9EFF8F]'
                          : 'border-white/20 text-[#C0C0C0] hover:text-white'
                      }`}
                    >
                      {completedLessons.includes(activeLesson.id) ? 'Completed' : 'Mark Complete'}
                    </button>
                  </div>

                  <div className="space-y-3 text-sm text-[#E6ECF5]/90 leading-relaxed">
                    <p className="font-medium text-white">{activeLesson.summary}</p>
                    <p>{activeLesson.content}</p>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs font-mono text-[#00E5FF]">
                      <Code2 className="w-4 h-4" />
                      <span>Implementation Pattern</span>
                    </div>
                    <pre className="p-4 rounded-lg bg-[#050510] border border-white/10 text-xs font-mono text-[#E6ECF5] overflow-x-auto leading-relaxed">
                      {activeLesson.codeExample}
                    </pre>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-[#050510] p-4 sm:p-5 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-mono text-[#A020F0]">
                      <BookOpen className="w-4 h-4" />
                      <span>Knowledge Check</span>
                    </div>
                    <p className="text-sm font-medium text-white">{activeLesson.quizQuestion}</p>
                    <div className="space-y-2">
                      {activeLesson.quizOptions.map((opt, idx) => (
                        <label
                          key={opt}
                          className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer ${
                            quizChoice === idx
                              ? 'border-[#00E5FF] bg-[#00E5FF]/10 text-white'
                              : 'border-white/10 text-[#C0C0C0] hover:border-white/25'
                          }`}
                        >
                          <input
                            type="radio"
                            name="quiz"
                            checked={quizChoice === idx}
                            onChange={() => setQuizChoice(idx)}
                            className="mt-0.5 accent-[#00E5FF]"
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleCheckQuiz(activeLesson)}
                        className="h-9 px-4 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold hover:bg-[#33ECFF] cursor-pointer"
                      >
                        Check Answer
                      </button>
                      {quizFeedback && (
                        <span className="text-xs text-[#E6ECF5]">{quizFeedback}</span>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-white/10 bg-[#080B20] p-8 text-sm text-[#C0C0C0]">
                  No lessons published yet. Administrators can publish lessons inside Section 18 CMS.
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ================= PAGE 4: PROJECTS ================= */}
      {activePage === 'projects' && (
        <section className="space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2">
              <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#00E5FF]">
                ENGINEERING PORTFOLIO
              </p>
              <h1 className="text-3xl sm:text-4xl font-display font-bold text-white">
                Platform & Automation Projects
              </h1>
            </div>
            <div className="flex flex-wrap gap-2">
              {(['ALL', 'Completed', 'Ongoing', 'Upcoming'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setProjectFilter(status)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                    projectFilter === status
                      ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                      : 'border-white/10 bg-[#080B20] text-[#C0C0C0] hover:text-white'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {projects
              .filter((p) => projectFilter === 'ALL' || p.status === projectFilter)
              .map((proj) => (
                <article
                  key={proj.id}
                  className="rounded-xl border border-white/10 bg-[#080B20] overflow-hidden flex flex-col"
                >
                  <img
                    src={PROJECT_IMAGE_MAP[proj.imageKey] || projAutomationImg}
                    alt={proj.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-48 object-cover bg-[#0B112E]"
                  />
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="text-xs font-mono text-[#00E5FF] tabular-nums">
                        {proj.status.toUpperCase()} · {proj.updatedAt}
                      </div>
                      <h2 className="text-lg font-display font-bold text-white">{proj.title}</h2>
                      <p className="text-sm text-[#C0C0C0]/85 leading-relaxed">{proj.summary}</p>
                    </div>
                    <div className="pt-3 border-t border-white/10 text-xs font-mono text-[#C0C0C0]/75">
                      {proj.stack}
                    </div>
                  </div>
                </article>
              ))}
          </div>
        </section>
      )}

      {/* ================= PAGE 5: UPDATES ================= */}
      {activePage === 'updates' && (
        <section className="space-y-8 max-w-4xl">
          <div className="space-y-2">
            <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#00E5FF]">
              RELEASE NOTES & ANNOUNCEMENTS
            </p>
            <h1 className="text-3xl sm:text-4xl font-display font-bold text-white">
              BWD-XMD Updates & Changelog Feed
            </h1>
          </div>

          <div className="space-y-4">
            {updates.map((upd) => (
              <article
                key={upd.id}
                className="rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-2.5"
              >
                <div className="text-xs font-mono text-[#00E5FF] tabular-nums">
                  {upd.category.toUpperCase()} · {upd.publishedAt}
                </div>
                <h2 className="text-xl font-display font-bold text-white">{upd.title}</h2>
                <p className="text-sm text-white/90 font-medium">{upd.summary}</p>
                <p className="text-sm text-[#C0C0C0]/85 leading-relaxed">{upd.body}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* ================= PAGE 6: CONTACT ================= */}
      {activePage === 'contact' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-2">
              <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#00E5FF]">
                CONTACT BWD-XMD SERVICES
              </p>
              <h1 className="text-3xl sm:text-4xl font-display font-bold text-white">
                Start a project or request support
              </h1>
              <p className="text-sm text-[#C0C0C0] leading-relaxed">
                Submissions are validated, rate-limited, and delivered straight to our administrator
                inbox inside the BWD-XMD console.
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#080B20] p-5 space-y-4 text-sm">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#00E5FF] shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-white">
                    {siteData?.contactInfo.ownerName || 'GEORGE BUSH'} (Owner &amp; Developer)
                  </div>
                  <div className="text-xs font-mono text-[#C0C0C0] mt-0.5 tabular-nums">
                    Phone: {siteData?.contactInfo.ownerNumber || '0768832979'}
                  </div>
                  <div className="text-xs font-mono text-[#00E5FF] mt-0.5 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" />
                    <span>{siteData?.contactInfo.ownerEmail || 'bushgeorge477@gmail.com'}</span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-white/10 flex items-start gap-3">
                <Cpu className="w-5 h-5 text-[#A020F0] shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-white">
                    {siteData?.contactInfo.secondaryAdminName || 'DISMAS KE'} (Operations Admin)
                  </div>
                  <div className="text-xs font-mono text-[#C0C0C0] mt-0.5 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5" />
                    <span>{siteData?.contactInfo.secondaryAdminNumber || '0701171694'}</span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-white/10 flex items-center gap-2 text-xs text-[#C0C0C0]/80">
                <Layers className="w-4 h-4 text-[#00E5FF]" />
                <span>Operating Hours: 24/7 Automated Systems · East Africa Time (EAT)</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <form
              onSubmit={handleContactSubmit}
              className="rounded-xl border border-white/15 bg-[#080B20] p-6 sm:p-8 space-y-4"
            >
              <h2 className="text-lg font-display font-bold text-white">Send an Inquiry</h2>
              {contactFeedback && (
                <div
                  className={`p-3 rounded-lg border text-xs ${
                    contactFeedback.ok
                      ? 'border-[#39FF14]/40 bg-[#39FF14]/10 text-[#B8FFB0]'
                      : 'border-[#FF00AA]/40 bg-[#FF00AA]/10 text-[#FFD6EC]'
                  }`}
                >
                  {contactFeedback.text}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs text-[#C0C0C0]">Full Name *</span>
                  <input
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs text-[#C0C0C0]">Email Address *</span>
                  <input
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="you@domain.com"
                    className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs text-[#C0C0C0]">Phone / WhatsApp (Optional)</span>
                  <input
                    type="text"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="e.g. +2547..."
                    className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-[#00E5FF]"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs text-[#C0C0C0]">Subject *</span>
                  <input
                    type="text"
                    required
                    value={contactSubject}
                    onChange={(e) => setContactSubject(e.target.value)}
                    placeholder="Project or inquiry topic"
                    className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
                  />
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs text-[#C0C0C0]">Message *</span>
                <textarea
                  rows={5}
                  required
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  placeholder="Describe your automation, AI integration, or training goals..."
                  className="w-full p-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
                />
              </label>

              <button
                type="submit"
                disabled={contactSubmitting}
                className="h-10 px-5 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold hover:bg-[#33ECFF] disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{contactSubmitting ? 'Sending...' : 'Submit Inquiry'}</span>
              </button>
            </form>
          </div>
        </section>
      )}
    </div>
  );
};
