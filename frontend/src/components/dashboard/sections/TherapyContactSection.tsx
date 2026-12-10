import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  PhoneCall,
  Copy,
  Check,
  ShieldAlert,
  BookOpen,
  UserCheck,
  Calendar as CalendarIcon,
  Clock,
  Video,
  Plus,
  CheckCircle2,
  User,
  X,
  Search,
  HeartHandshake,
  MapPin,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Loader2,
  Trash2,
  AlertCircle
} from 'lucide-react';
import {
  getAppointments,
  bookNewAppointment,
  cancelAppointment,
  type AppointmentRecord
} from '../../../services/sanctuaryDbService';

interface TherapyContactSectionProps {
  user?: { id?: string; email?: string; name?: string } | null;
  initialFocus?: 'all' | 'crisis' | 'therapists' | 'appointments' | 'guides';
}

type ContactTab = 'all' | 'crisis' | 'therapists' | 'appointments' | 'guides';

interface TherapistProfile {
  name: string;
  specialty: string;
  focusTag: string;
  experience: string;
  location: string;
  languages: string;
  nextSlot: string;
  rating: string;
}

const HOTLINES = [
  {
    country: 'India (National)',
    name: 'KIRAN Mental Health Helpline',
    number: '1800-599-0019',
    hours: '24/7 Toll-Free',
    languages: 'Hindi, English, Tamil, Telugu, Malayalam, Marathi & more'
  },
  {
    country: 'India (Tele-MANAS)',
    name: 'National Tele-Mental Health Programme',
    number: '14416',
    hours: '24/7 Free Support',
    languages: '20+ Regional Indian Languages'
  },
  {
    country: 'United States & Canada',
    name: 'Suicide & Crisis Lifeline',
    number: '988',
    hours: '24/7 Call or Text',
    languages: 'English, Spanish'
  },
  {
    country: 'United Kingdom',
    name: 'Samaritans Emotional Support',
    number: '116 123',
    hours: '24/7 Free Call',
    languages: 'English'
  }
];

const THERAPIST_DIRECTORY: TherapistProfile[] = [
  {
    name: 'Dr. Anita Desai, Ph.D.',
    specialty: 'Cognitive Behavioral Therapy (CBT) & Anxiety',
    focusTag: 'Anxiety & Stress',
    experience: '12+ Years Experience',
    location: 'Virtual Telehealth & Mumbai',
    languages: 'English, Hindi, Marathi',
    nextSlot: 'Tomorrow, 11:00 AM',
    rating: '4.9 ★ (120+)'
  },
  {
    name: 'David Miller, LMFT',
    specialty: 'Mindfulness-Based Stress Reduction (MBSR)',
    focusTag: 'Mindfulness & Burnout',
    experience: '9+ Years Experience',
    location: 'Virtual Telehealth & Bangalore',
    languages: 'English, Kannada',
    nextSlot: 'Today, 05:30 PM',
    rating: '4.8 ★ (85+)'
  },
  {
    name: 'Dr. Priya Sharma, MD',
    specialty: 'Trauma-Informed Care & Emotional Regulation',
    focusTag: 'Emotional Resilience',
    experience: '15+ Years Experience',
    location: 'Virtual Telehealth & Delhi NCR',
    languages: 'English, Hindi, Punjabi',
    nextSlot: 'Friday, 04:00 PM',
    rating: '5.0 ★ (210+)'
  }
];

const CARE_GUIDES = [
  {
    id: 'vagal-brake',
    tag: 'Anxiety Relief',
    tagStyle: 'text-[#2D6A4F] bg-[#E8F5E9]',
    title: 'Understanding the Sympathetic Nervous System',
    summary:
      'Why your heart races during stressful moments, and how diaphragmatic exhalations physically trigger the vagal brake to signal safety to your brain.',
    takeaway:
      'Try lengthening your exhale to twice the length of your inhale (e.g., inhale 4s, exhale 8s) for 3 cycles before a stressful call or meeting.'
  },
  {
    id: 'thought-distortions',
    tag: 'Cognitive Balance',
    tagStyle: 'text-indigo-700 bg-indigo-50',
    title: 'Recognizing & Softening Thought Distortions',
    summary:
      'Practical techniques from cognitive reframing to challenge catastrophizing and all-or-nothing thinking with gentle curiosity.',
    takeaway:
      'When a harsh thought appears, add the prefix: "I notice I am having the thought that..." to create calm psychological distance.'
  }
];

export const TherapyContactSection: React.FC<TherapyContactSectionProps> = ({
  user,
  initialFocus = 'all'
}) => {
  const userId = user?.id || '';

  const [activeTab, setActiveTab] = useState<ContactTab>(initialFocus);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedNumber, setCopiedNumber] = useState<string | null>(null);
  const [crisisExpanded, setCrisisExpanded] = useState<boolean>(true);
  const [expandedGuideId, setExpandedGuideId] = useState<string | null>(null);

  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [isLoadingAppointments, setIsLoadingAppointments] = useState<boolean>(true);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  // Booking Modal State
  const [showModal, setShowModal] = useState<boolean>(false);
  const [isBooking, setIsBooking] = useState<boolean>(false);
  const [title, setTitle] = useState<string>('Personal Mindfulness Check-in');
  const [providerName, setProviderName] = useState<string>('Dr. Anita Desai, Ph.D.');
  const [providerRole, setProviderRole] = useState<string>('CBT & Anxiety Specialist');
  const [sessionDate, setSessionDate] = useState<string>('Tomorrow');
  const [sessionTime, setSessionTime] = useState<string>('11:00 AM');
  const [sessionType, setSessionType] = useState<
    'therapy' | 'meditation_circle' | 'coaching' | 'checkin'
  >('therapy');
  const [notes, setNotes] = useState<string>('');
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [lastBookedId, setLastBookedId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string>('');
  const bookingsRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getAppointments(userId).then((items) => {
      if (!cancelled) {
        setAppointments(items);
        setIsLoadingAppointments(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  const copyToClipboard = (num: string) => {
    void navigator.clipboard.writeText(num);
    setCopiedNumber(num);
    setTimeout(() => setCopiedNumber(null), 2500);
  };

  const openBookingForTherapist = (therapist?: TherapistProfile) => {
    if (therapist) {
      setProviderName(therapist.name);
      setProviderRole(therapist.specialty);
      setTitle(`Consultation with ${therapist.name.split(',')[0]}`);
      const parts = therapist.nextSlot.split(',');
      setSessionDate(parts[0]?.trim() || 'Tomorrow');
      setSessionTime(parts[1]?.trim() || '11:00 AM');
      setSessionType('therapy');
    } else {
      setProviderName('Dr. Anita Desai, Ph.D.');
      setProviderRole('CBT & Anxiety Specialist');
      setTitle('Personal Mindfulness Check-in');
      setSessionDate('Tomorrow');
      setSessionTime('11:00 AM');
      setSessionType('therapy');
    }
    setNotes('');
    setBookingError(null);
    setShowModal(true);
  };

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBooking) return;
    setIsBooking(true);
    setBookingError(null);

    try {
      const prevIds = new Set(appointments.map((a) => a.id));
      const updated = await bookNewAppointment(userId, {
        title,
        providerName,
        providerRole,
        date: sessionDate,
        time: sessionTime,
        type: sessionType,
        notes
      });

      const createdRecord = updated.find((a) => !prevIds.has(a.id)) || updated[0];
      if (createdRecord?.id) {
        setLastBookedId(createdRecord.id);
      }
      setAppointments(updated);
      setShowModal(false);
      showToast('Your care session has been booked and appears below!');

      setTimeout(() => {
        bookingsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    } catch (err: unknown) {
      setBookingError(
        err instanceof Error && err.message
          ? err.message
          : 'Could not complete your booking right now. Please try again.'
      );
    } finally {
      setIsBooking(false);
    }
  };

  const handleConfirmCancel = async (id: string) => {
    try {
      const updated = await cancelAppointment(userId, id);
      setAppointments(updated);
      if (lastBookedId === id) setLastBookedId(null);
      setConfirmCancelId(null);
      showToast('Appointment cancelled.');
    } catch (err: unknown) {
      showToast(
        err instanceof Error && err.message ? err.message : 'Unable to cancel session.'
      );
    }
  };

  const q = searchQuery.trim().toLowerCase();

  const filteredHotlines = useMemo(
    () =>
      HOTLINES.filter(
        (h) =>
          !q ||
          h.name.toLowerCase().includes(q) ||
          h.country.toLowerCase().includes(q) ||
          h.languages.toLowerCase().includes(q) ||
          h.number.toLowerCase().includes(q)
      ),
    [q]
  );

  const filteredTherapists = useMemo(
    () =>
      THERAPIST_DIRECTORY.filter(
        (t) =>
          !q ||
          t.name.toLowerCase().includes(q) ||
          t.specialty.toLowerCase().includes(q) ||
          t.focusTag.toLowerCase().includes(q) ||
          t.location.toLowerCase().includes(q) ||
          t.languages.toLowerCase().includes(q)
      ),
    [q]
  );

  const filteredAppointments = useMemo(
    () =>
      appointments.filter(
        (a) =>
          !q ||
          a.title.toLowerCase().includes(q) ||
          a.provider_name.toLowerCase().includes(q) ||
          a.provider_role.toLowerCase().includes(q)
      ),
    [appointments, q]
  );

  const filteredGuides = useMemo(
    () =>
      CARE_GUIDES.filter(
        (g) =>
          !q ||
          g.title.toLowerCase().includes(q) ||
          g.tag.toLowerCase().includes(q) ||
          g.summary.toLowerCase().includes(q)
      ),
    [q]
  );

  const showSection = (section: Exclude<ContactTab, 'all'>) =>
    activeTab === 'all' || activeTab === section;

  return (
    <div className="space-y-6 animate-fadeIn max-w-6xl mx-auto">
      {/* Unified Header Banner */}
      <div className="bg-gradient-to-r from-[#eaf4eb] via-[#f4f9f6] to-[#faeee7] p-6 sm:p-7 rounded-3xl border border-[#d8e8dc] flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#2D6A4F]/20 text-[#2D6A4F] text-xs font-bold">
            <HeartHandshake className="w-3.5 h-3.5" />
            <span>Therapy Contact • Care & Support Hub</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-[#1B4332] tracking-tight">
            Connect with Therapists, Sessions & Crisis Care
          </h2>
          <p className="text-xs sm:text-sm text-[#557B69] max-w-2xl leading-relaxed">
            Book confidential sessions with licensed professionals, manage upcoming appointments, or reach 24/7 crisis helplines from one unified care hub.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('crisis');
              setCrisisExpanded(true);
            }}
            className="px-4 py-2.5 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4 text-rose-600" />
            <span>24/7 Helplines</span>
          </button>

          <button
            type="button"
            onClick={() => openBookingForTherapist()}
            className="px-5 py-2.5 rounded-2xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold transition-all shadow-md shadow-[#2D6A4F]/15 flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Book New Session</span>
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="p-4 rounded-2xl bg-[#E8F5E9] border border-[#d8e8dc] text-[#1B4332] text-xs font-bold flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-[#2D6A4F] shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Filter Tabs & Search Bar */}
      <div className="bg-white border border-[#e5ebe6] rounded-2xl p-3 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'All Support' },
              { id: 'appointments', label: `My Sessions (${appointments.length})` },
              { id: 'therapists', label: `Therapists (${THERAPIST_DIRECTORY.length})` },
              { id: 'crisis', label: 'Crisis Helplines' },
              { id: 'guides', label: 'Care Guides' }
            ] as { id: ContactTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#2D6A4F] text-white shadow-xs font-bold'
                  : 'text-slate-600 hover:text-[#1B4332] hover:bg-[#f4f7f5]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64 shrink-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search therapists, helplines..."
            className="w-full pl-9 pr-8 py-2 rounded-xl bg-[#f8faf8] border border-[#e5ebe6] text-xs text-slate-800 focus:outline-none focus:border-[#2D6A4F] focus:bg-white transition-all placeholder:text-slate-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 1. Licensed Therapist Directory & Direct Booking */}
      {showSection('therapists') && (
        <section className="bg-white rounded-3xl p-6 sm:p-7 border border-[#e5ebe6] shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[#1B4332] flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#2D6A4F]" />
                <span>Book a Care Session with a Licensed Therapist</span>
              </h3>
              <p className="text-[11px] text-[#557B69] mt-0.5">
                Pick a specialist below or schedule a custom session — booked records appear immediately below
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[#2D6A4F] bg-[#E8F5E9] border border-[#d8e8dc] px-2.5 py-1 rounded-full font-semibold">
                Verified Credentials
              </span>
              <button
                type="button"
                onClick={() => openBookingForTherapist()}
                className="px-3.5 py-1.5 rounded-xl bg-[#E8F5E9] hover:bg-[#D8F3DC] border border-[#d8e8dc] text-[#2D6A4F] text-xs font-bold flex items-center gap-1.5 btn-press cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Custom Booking</span>
              </button>
            </div>
          </div>

          {filteredTherapists.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">
              No therapists match &ldquo;{searchQuery}&rdquo;.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {filteredTherapists.map((t) => (
                <div
                  key={t.name}
                  className="p-5 rounded-2xl bg-[#fafcfb] border border-[#e5ebe6] card-interactive text-xs space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#E8F5E9] text-[#2D6A4F] font-bold text-[10px]">
                        {t.focusTag}
                      </span>
                      <span className="text-amber-500 text-[11px] font-bold shrink-0">
                        {t.rating}
                      </span>
                    </div>

                    <div>
                      <h4 className="font-bold text-[#1B4332] text-sm">{t.name}</h4>
                      <p className="text-[11px] text-[#2D6A4F] font-semibold mt-0.5">
                        {t.specialty}
                      </p>
                    </div>

                    <div className="space-y-1 text-[11px] text-slate-500 pt-1">
                      <p className="flex items-center gap-1.5">
                        <Sparkles className="w-3 h-3 text-[#2D6A4F] shrink-0" />
                        <span>{t.experience}</span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <MapPin className="w-3 h-3 text-[#2D6A4F] shrink-0" />
                        <span>{t.location}</span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Clock className="w-3 h-3 text-[#2D6A4F] shrink-0" />
                        <span>Next slot: <strong className="text-slate-700">{t.nextSlot}</strong></span>
                      </p>
                      <p className="text-[10px] text-slate-400 pt-0.5">
                        Languages: {t.languages}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openBookingForTherapist(t)}
                    className="w-full py-2.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white font-bold text-xs shadow-xs btn-press cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <CalendarIcon className="w-3.5 h-3.5" />
                    <span>Book Session</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 2. Booked Care Session Records (Always displayed below booking in Card Format) */}
      {(showSection('appointments') || activeTab === 'therapists') && (
        <section
          id="booked-session-records"
          ref={bookingsRef}
          className="bg-white rounded-3xl p-6 sm:p-7 border border-[#e5ebe6] shadow-xs space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[#1B4332] flex items-center gap-2">
                <CalendarIcon className="w-4 h-4 text-[#2D6A4F]" />
                <span>Your Booked Session Records ({filteredAppointments.length})</span>
              </h3>
              <p className="text-[11px] text-[#557B69] mt-0.5">
                Every confirmed session booking appears below as a quick-access card
              </p>
            </div>
            <button
              type="button"
              onClick={() => openBookingForTherapist()}
              className="px-3.5 py-1.5 rounded-xl bg-[#E8F5E9] hover:bg-[#D8F3DC] border border-[#d8e8dc] text-[#2D6A4F] text-xs font-bold flex items-center gap-1.5 btn-press cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Book Another</span>
            </button>
          </div>

          {isLoadingAppointments ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#557B69]">
              <Loader2 className="w-4 h-4 animate-spin text-[#2D6A4F]" />
              <span>Loading your booked sessions...</span>
            </div>
          ) : filteredAppointments.length === 0 ? (
            <div className="py-10 px-4 rounded-2xl bg-[#f8faf8] border border-dashed border-[#d8e8dc] text-center space-y-3">
              <CalendarIcon className="w-8 h-8 text-[#2D6A4F]/50 mx-auto" />
              <div className="space-y-1">
                <p className="text-xs font-bold text-[#1B4332]">
                  {q ? 'No booked sessions match your search' : 'No sessions booked yet'}
                </p>
                <p className="text-[11px] text-[#557B69]">
                  Select a therapist above or click Book Session to see your confirmed booking card here.
                </p>
              </div>
              {!q && (
                <button
                  type="button"
                  onClick={() => openBookingForTherapist()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold shadow-xs btn-press cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Book Your First Session</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredAppointments.map((apt) => {
                const isJustBooked = lastBookedId === apt.id;
                return (
                  <div
                    key={apt.id}
                    className={`rounded-2xl p-5 border flex flex-col justify-between gap-4 card-interactive ${
                      isJustBooked
                        ? 'bg-[#E8F5E9]/45 border-[#2D6A4F] ring-2 ring-[#2D6A4F]/15 animate-scaleIn'
                        : 'bg-[#fafcfb] border-[#e5ebe6]'
                    }`}
                  >
                    <div className="space-y-3">
                      {/* Card Header Badges */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#E8F5E9] text-[#2D6A4F] font-bold text-[10px] uppercase tracking-wide">
                          {apt.type.replace('_', ' ')}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold inline-flex items-center gap-1 ${
                            isJustBooked
                              ? 'bg-[#2D6A4F] text-white'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{isJustBooked ? 'Just Booked' : (apt.status || 'Confirmed')}</span>
                        </span>
                      </div>

                      {/* Title & Provider */}
                      <div>
                        <h4 className="font-bold text-[#1B4332] text-sm leading-snug">{apt.title}</h4>
                        <div className="text-[11px] text-slate-600 flex items-start gap-1.5 mt-1.5">
                          <User className="w-3.5 h-3.5 text-[#2D6A4F] shrink-0 mt-0.5" />
                          <div>
                            <strong className="text-slate-800 block">{apt.provider_name}</strong>
                            <span className="text-[10px] text-slate-500">{apt.provider_role}</span>
                          </div>
                        </div>
                      </div>

                      {/* Date & Time Strip */}
                      <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-white border border-[#e5ebe6] text-[11px]">
                        <div>
                          <span className="text-[9px] uppercase font-bold text-slate-400 block">Date</span>
                          <span className="font-bold text-[#1B4332] flex items-center gap-1 mt-0.5">
                            <CalendarIcon className="w-3 h-3 text-[#2D6A4F] shrink-0" />
                            <span className="truncate">{apt.appointment_date}</span>
                          </span>
                        </div>
                        <div>
                          <span className="text-[9px] uppercase font-bold text-slate-400 block">Time</span>
                          <span className="font-bold text-[#1B4332] flex items-center gap-1 mt-0.5">
                            <Clock className="w-3 h-3 text-[#2D6A4F] shrink-0" />
                            <span className="truncate">{apt.appointment_time}</span>
                          </span>
                        </div>
                      </div>

                      {apt.notes && (
                        <p className="text-slate-600 italic text-[11px] bg-white p-2.5 rounded-xl border border-slate-100 line-clamp-2">
                          &ldquo;{apt.notes}&rdquo;
                        </p>
                      )}
                    </div>

                    {/* Card Footer Actions */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <a
                        href={apt.meeting_link || '#'}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 py-2 px-3 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white font-bold text-xs shadow-xs btn-press flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Video className="w-3.5 h-3.5" />
                        <span>Join Room</span>
                      </a>

                      {confirmCancelId === apt.id ? (
                        <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-200 px-2.5 py-1.5 rounded-xl">
                          <button
                            type="button"
                            onClick={() => void handleConfirmCancel(apt.id)}
                            className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(null)}
                            className="text-[11px] font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                          >
                            Keep
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(apt.id)}
                          className="p-2 rounded-xl bg-white border border-[#e5ebe6] hover:bg-rose-50 hover:border-rose-200 text-slate-400 hover:text-rose-600 btn-press cursor-pointer"
                          title="Cancel Booking"
                          aria-label="Cancel Booking"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 3. Immediate Crisis & Safety Support */}
      {showSection('crisis') && (
        <section className="bg-rose-50/80 border border-rose-200 p-5 sm:p-6 rounded-3xl space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-rose-800 font-black text-sm sm:text-base">
              <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
              <span>Immediate Crisis & Safety Helplines (24/7 Free)</span>
            </div>

            {activeTab === 'all' && (
              <button
                type="button"
                onClick={() => setCrisisExpanded((prev) => !prev)}
                className="text-xs font-bold text-rose-700 hover:text-rose-900 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{crisisExpanded ? 'Minimize' : 'Expand'}</span>
                {crisisExpanded ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            )}
          </div>

          <p className="text-xs text-rose-700 leading-relaxed max-w-3xl">
            If you or someone you know is in immediate emotional distress or crisis, compassionate, confidential help is available right now at zero cost.
          </p>

          {(crisisExpanded || activeTab === 'crisis') && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              {filteredHotlines.map((h) => (
                <div
                  key={h.name}
                  className="p-4 bg-white rounded-2xl border border-rose-200/80 shadow-2xs flex items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <span className="text-[10px] font-extrabold uppercase text-rose-600 tracking-wider block">
                      {h.country}
                    </span>
                    <strong className="text-slate-900 block font-bold">{h.name}</strong>
                    <span className="text-[11px] text-slate-500 block">
                      {h.hours} • {h.languages}
                    </span>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <a
                      href={`tel:${h.number.replace(/[^0-9]/g, '')}`}
                      className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      <span>{h.number}</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => copyToClipboard(h.number)}
                      className="text-[10px] font-semibold text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer"
                    >
                      {copiedNumber === h.number ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          <span className="text-emerald-700 font-bold">Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy number</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 4. Curated Psychoeducation Guides */}
      {showSection('guides') && (
        <section className="bg-white rounded-3xl p-6 sm:p-7 border border-[#e5ebe6] shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm sm:text-base font-bold text-[#1B4332] flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#2D6A4F]" />
              <span>Curated Psychoeducation & Care Guides</span>
            </h3>
            <span className="text-[11px] text-slate-400 font-medium">Self-Help Reading</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {filteredGuides.map((g) => {
              const isOpen = expandedGuideId === g.id;
              return (
                <div
                  key={g.id}
                  className="p-4 sm:p-5 rounded-2xl bg-[#fafcfb] border border-[#e5ebe6] space-y-2.5 flex flex-col justify-between"
                >
                  <div className="space-y-1.5">
                    <span
                      className={`inline-block text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full ${g.tagStyle}`}
                    >
                      {g.tag}
                    </span>
                    <h4 className="font-bold text-[#1B4332] text-sm">{g.title}</h4>
                    <p className="text-slate-600 leading-relaxed text-[11px]">{g.summary}</p>
                    {isOpen && (
                      <div className="mt-2 p-3 rounded-xl bg-[#E8F5E9]/70 border border-[#d8e8dc] text-[#1B4332] text-[11px] leading-relaxed animate-fadeIn">
                        <strong>Quick Practice:</strong> {g.takeaway}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setExpandedGuideId(isOpen ? null : g.id)}
                    className="text-left text-[11px] font-bold text-[#2D6A4F] hover:underline cursor-pointer pt-1"
                  >
                    {isOpen ? 'Hide quick practice ↑' : 'Read quick practice →'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Booking Modal */}
      {showModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setShowModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4 animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full border border-[#e5ebe6] shadow-2xl space-y-5 animate-scaleIn"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-[#1B4332]">Book a Care Session</h3>
                <p className="text-[11px] text-[#557B69]">
                  Saved securely to your MindMitra calendar
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 btn-press cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {bookingError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{bookingError}</span>
              </div>
            )}

            <form onSubmit={handleBook} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Session Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#fafcfb] border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-[#2D6A4F]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Provider / Therapist
                  </label>
                  <input
                    type="text"
                    required
                    value={providerName}
                    onChange={(e) => setProviderName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#fafcfb] border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-[#2D6A4F]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Specialization / Role
                  </label>
                  <input
                    type="text"
                    value={providerRole}
                    onChange={(e) => setProviderRole(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#fafcfb] border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-[#2D6A4F]"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  Day / Date
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {['Today', 'Tomorrow', 'This Friday', 'Next Monday'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setSessionDate(preset)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border btn-press cursor-pointer ${
                        sessionDate === preset
                          ? 'bg-[#2D6A4F] text-white border-[#2D6A4F]'
                          : 'bg-[#f8faf8] text-slate-600 border-slate-200 hover:bg-[#E8F5E9]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  required
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                  placeholder="e.g. Next Monday or Dec 14"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#fafcfb] border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-[#2D6A4F]"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">Time Slot</label>
                <div className="flex flex-wrap gap-1.5">
                  {['09:30 AM', '11:00 AM', '02:00 PM', '04:30 PM', '06:00 PM'].map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setSessionTime(slot)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border btn-press cursor-pointer ${
                        sessionTime === slot
                          ? 'bg-[#2D6A4F] text-white border-[#2D6A4F]'
                          : 'bg-[#f8faf8] text-slate-600 border-slate-200 hover:bg-[#E8F5E9]'
                      }`}
                    >
                      {slot}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  required
                  value={sessionTime}
                  onChange={(e) => setSessionTime(e.target.value)}
                  placeholder="e.g. 11:00 AM"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#fafcfb] border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-[#2D6A4F]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Session Type
                </label>
                <select
                  value={sessionType}
                  onChange={(e) => setSessionType(e.target.value as any)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#fafcfb] border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-[#2D6A4F]"
                >
                  <option value="therapy">1-on-1 Therapy Consultation</option>
                  <option value="meditation_circle">Group Meditation Circle</option>
                  <option value="coaching">Stress Resilience Coaching</option>
                  <option value="checkin">Quick Emotional Check-in</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Personal Notes (Confidential)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional notes or goals for this session..."
                  className="w-full p-2.5 rounded-xl bg-[#fafcfb] border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-[#2D6A4F] resize-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isBooking}
                  className="px-6 py-2.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold transition-all shadow-md cursor-pointer disabled:opacity-50"
                >
                  {isBooking ? 'Booking...' : 'Confirm Booking'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default TherapyContactSection;
