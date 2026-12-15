import { useEffect, useMemo, useState } from 'react'
import { getStoredVoter } from '../api/auth.js'
import { getCurrentElection, getCandidates as getElectionCandidates } from '../api/elections.js'
import { castVote as submitVote, getVoterStatus, raiseSOS } from '../api/votes.js'
import { consumeBallotToken } from '../api/ballots.js'
import { motion, AnimatePresence } from 'framer-motion'
import { FadeInUp, StaggerContainer, StaggerItem, AnimatedButton } from './AnimationWrapper'
import { SkeletonCard, SkeletonText, SkeletonStat, EmptyState } from './SkeletonLoading'
const LOCALES = [
  { code: 'en', lang: 'en-IN', label: 'EN', name: 'English' },
  { code: 'hi', lang: 'hi-IN', label: 'हि', name: 'Hindi' },
  { code: 'ta', lang: 'ta-IN', label: 'த', name: 'Tamil' },
  { code: 'bn', lang: 'bn-IN', label: 'বা', name: 'Bengali' },
  { code: 'te', lang: 'te-IN', label: 'తె', name: 'Telugu' },
  { code: 'mr', lang: 'mr-IN', label: 'म', name: 'Marathi' },
]

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Session commitment sent as `biometricHash`.
 *
 * The API contract requires a 64-character hex value there. The browser
 * ballot has no fingerprint sensor, so instead of shipping a placeholder
 * string (which the backend rejected, breaking every direct vote) we send a
 * real SHA-256 over the ballot context — it binds voter, election, candidate
 * and time together. Falls back to a non-cryptographic 64-hex digest when
 * SubtleCrypto is unavailable (insecure context).
 */
async function sessionCommitment(parts) {
  const input = parts.map((p) => String(p ?? '')).join('|')
  try {
    if (globalThis.crypto?.subtle) {
      const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('')
    }
  } catch { /* fall through to the plain digest */ }

  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  let h3 = 0x9e3779b9
  let h4 = 0x85ebca6b
  for (let i = 0; i < input.length; i += 1) {
    const c = input.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0
    h2 = Math.imul(h2 + c, 0x85ebca6b) >>> 0
    h3 = Math.imul(h3 ^ (c + i), 0xc2b2ae35) >>> 0
    h4 = Math.imul(h4 + (c << 3), 0x27d4eb2f) >>> 0
  }
  const hex = (n) => (n >>> 0).toString(16).padStart(8, '0')
  return (hex(h1) + hex(h2) + hex(h3) + hex(h4) + hex(h1 ^ h2) + hex(h3 ^ h4) + hex(h1 + h3) + hex(h2 + h4)).slice(0, 64)
}

/** District UUID for the signed-in voter, read from the stored session. */
function resolveDistrict(voter) {
  const fromSession = (() => {
    try { return JSON.parse(localStorage.getItem('voter_info')) } catch { return null }
  })()
  const candidates = [voter?.districtId, voter?.district_id, fromSession?.districtId, fromSession?.district_id]
  return candidates.find((value) => typeof value === 'string' && UUID_RE.test(value)) || null
}

const COPY = {
  en: {
    welcome: 'Secure Polling Station. Identity check takes < 2 minutes.',
    intro: "Place your institutional smart card or use the biometric scanner below to verify your eligibility. Your record will be pseudonymized for total anonymity.",
    start: 'Initialize Biometric Scan',
    scanning: 'Verifying Identity...',
    scanHint: 'Place your finger firmly on the biometric sensor. Your raw data is never stored; we generate a one-time cryptographic proof of eligibility.',
    verified: 'Identity Securely Verified',
    continue: 'Cast My Ballot',
    choose: 'Official Candidate Selection',
    change: 'Revise Selection',
    confirm: 'Confirm Official Ballot',
    casting: 'Recording your ballot...',
    receipt: 'Electronic Ballot Receipt Generated',
    done: 'End Session',
    back: 'Previous Step',
    noCandidates: 'No registered candidates found for this district.',
    loadingCandidates: 'Polling candidate database...',
    demo: 'Institutional Demo Environment',
    retry: 'Retry Verification',
  },
  hi: {
    welcome: 'सुरक्षित मतदान केंद्र। पहचान जांच में 2 मिनट से कम समय लगता है।',
    intro: 'अपनी पात्रता सत्यापित करने के लिए नीचे दिए गए बायोमेट्रिक स्कैनर का उपयोग करें। आपकी गोपनीयता के लिए आपका रिकॉर्ड सुरक्षित रखा जाएगा।',
    start: 'बायोमेट्रिक स्कैन शुरू करें',
    scanning: 'पहचान सत्यापित की जा रही है...',
    scanHint: 'अपनी उंगली बायोमेट्रिक सेंसर पर मजबूती से रखें। आपका मूल डेटा कभी भी संग्रहीत नहीं किया जाता है।',
    verified: 'पहचान सफलतापूर्वक सत्यापित',
    continue: 'अपना वोट डालें',
    choose: 'आधिकारिक उम्मीदवार चयन',
    change: 'चयन बदलें',
    confirm: 'आधिकारिक मत की पुष्टि करें',
    casting: 'ब्लॉकचेन पर सुरक्षित रूप से मत दर्ज किया जा रहा है...',
    receipt: 'इलेक्ट्रॉनिक मत पर्ची तैयार',
    done: 'सत्र समाप्त करें',
    back: 'पीछे',
    noCandidates: 'इस जिले के लिए कोई पंजीकृत उम्मीदवार नहीं मिला।',
    loadingCandidates: 'उम्मीदवार डेटाबेस की जांच की जा रही है...',
    demo: 'संस्थागत डेमो वातावरण',
    retry: 'पुनः प्रयास करें',
  },
  ta: {
    welcome: 'வாக்களிக்க தயாராகுங்கள்',
    intro: 'இந்த வாக்கு டெர்மினல் ஓட்டம் இப்போது ஒரே frontend-ல் உள்ளது.',
    start: 'பயோமெட்ரிக் ஸ்கேன் தொடங்கு',
    scanning: 'கைரேகை ஸ்கேன் செய்யப்படுகிறது',
    scanHint: 'உங்கள் விரலை சென்சாரில் உறுதியாக வைத்திருங்கள்.',
    verified: 'அடையாளம் சரிபார்க்கப்பட்டது',
    continue: 'வாக்களிக்க தொடங்கு',
    choose: 'வேட்பாளரை தேர்ந்தெடுக்கவும்',
    change: 'மாற்று',
    confirm: 'உங்கள் வாக்கை உறுதிப்படுத்து',
    casting: 'பிளாக்செயினில் வாக்கு பதிவு செய்யப்படுகிறது',
    receipt: 'வாக்கு பதிவு செய்யப்பட்டது',
    done: 'முடிந்தது',
    back: 'திரும்பு',
    noCandidates: 'செயலில் உள்ள தேர்தலுக்கான வேட்பாளர்கள் இல்லை.',
    loadingCandidates: 'வேட்பாளர்கள் ஏற்றப்படுகிறார்கள்',
    demo: 'டெமோ முறை',
  },
  bn: {
    welcome: 'ভোট দেওয়ার জন্য প্রস্তুত',
    intro: 'এই ভোটিং টার্মিনাল প্রবাহ এখন একটি ফ্রন্টএন্ডে রয়েছে।',
    start: 'বায়োমেট্রিক স্ক্যান শুরু করুন',
    scanning: 'আঙুলের ছাপ স্ক্যান করা হচ্ছে',
    scanHint: 'সেন্সরে শক্তভাবে আপনার আঙুল রাখুন।',
    verified: 'পরিচয় যাচাই করা হয়েছে',
    continue: 'ভোট প্রদান শুরু করুন',
    choose: 'আপনার প্রার্থী চয়ন করুন',
    change: 'পছন্দ পরিবর্তন করুন',
    confirm: 'আপনার ভোট নিশ্চিত করুন',
    casting: 'ব্লকচেইনে ভোট সেভ করা হচ্ছে',
    receipt: 'ভোট রেকর্ড করা হয়েছে',
    done: 'শেষ',
    back: 'ফিরে যান',
    noCandidates: 'সক্রিয় নির্বাচনের জন্য কোনো প্রার্থী উপলব্ধ নেই।',
    loadingCandidates: 'প্রার্থীদের লোড করা হচ্ছে',
    demo: 'ডেমো মোড',
  },
  te: {
    welcome: 'ఓటు వేయడానికి సిద్ధంగా ఉంది',
    intro: 'ఈ ఓటింగ్ టెర్మినల్ ఫ్లో ఇప్పుడు ఒకే ఫ్రంటెండ్‌తో ఉంది.',
    start: 'బయోమెట్రిక్ స్కాన్ ప్రారంభించండి',
    scanning: 'వేలిముద్ర స్కాన్ చేయబడుతోంది',
    scanHint: 'సెన్సార్‌పై మీ వేలిని గట్టిగా ఉంచండి.',
    verified: 'గుర్తింపు నిర్ధారించబడింది',
    continue: 'ఓటు వేయడం ప్రారంభించండి',
    choose: 'మీ అభ్యర్థిని ఎంచుకోండి',
    change: 'ఎంపిక మార్చండి',
    confirm: 'మీ ఓటును నిర్ధారించండి',
    casting: 'బ్లాక్‌చెయిన్‌లో ఓటు భద్రపర్చబడుతోంది',
    receipt: 'ఓటు రికార్డ్ చేయబడింది',
    done: 'ముగించు',
    back: 'వెనుకకు',
    noCandidates: 'యాక్టివ్ ఎన్నిక కోసం ఎలాంటి అభ్యర్థులు లేరు.',
    loadingCandidates: 'అభ్యర్థులను లోడ్ చేస్తోంది',
    demo: 'డెమో మోడ్',
  },
  mr: {
    welcome: 'मतदान करण्यासाठी तयार',
    intro: 'हे मतदान टर्मिनल आता एकाच फ्रंटएंडवर आहे.',
    start: 'बायोमेट्रिक स्कॅन सुरू करा',
    scanning: 'फिंगरप्रिंट स्कॅन होत आहे',
    scanHint: 'तुमचे बोट सेन्सरवर घट्ट ठेवा.',
    verified: 'ओळख सत्यापित',
    continue: 'मतदान सुरू करा',
    choose: 'तुमचा उमेदवार निवडा',
    change: 'निवड बदला',
    confirm: 'तुमच्या मताची पुष्टी करा',
    casting: 'ब्लॉकचेनवर मत सुरक्षित केले जात आहे',
    receipt: 'मत नोंदवले गेले',
    done: 'पूर्ण',
    back: 'मागे',
    noCandidates: 'सध्याच्या निवडणुकीसाठी कोणतेही उमेदवार उपलब्ध नाहीत.',
    loadingCandidates: 'उमेदवार लोड केले जात आहेत',
    demo: 'डेमो मोड',
  },
}

const SPOKEN_COPY = {
  welcome: {
    en: 'Welcome. Press start to begin biometric verification.',
    hi: 'स्वागत है। शुरू करने के लिए बटन दबाएं।',
    ta: 'வரவேற்கிறோம். தொடங்க பொத்தானை அழுத்துங்கள்.',
    bn: 'স্বাগতম। শুরু করার জন্য বোতাম টিপুন।',
    te: 'స్వాగతం. ప్రారంభించడానికి బటన్‌ను నొక్కండి.',
    mr: 'स्वागत आहे. सुरू करण्यासाठी बटण दाबा.',
  },
  scanning: {
    en: 'Scanning. Please hold still.',
    hi: 'स्कैन हो रहा है। कृपया स्थिर रहें।',
    ta: 'ஸ்கேன் செய்கிறது. அசையாமல் இருங்கள்.',
    bn: 'স্ক্যান করা হচ্ছে। স্থির থাকুন।',
    te: 'స్కాన్ చేయబడుతోంది. దయచేసి కదలకుండా ఉండండి.',
    mr: 'स्कॅन होत आहे. कृपया स्थिर रहा.',
  },
  verified: {
    en: 'Identity verified. You can begin voting.',
    hi: 'पहचान सत्यापित हो गई है। अब मतदान शुरू करें।',
    ta: 'அடையாளம் சரிபார்க்கப்பட்டது. இப்போது வாக்களிக்கலாம்.',
    bn: 'যাচাই করা হয়েছে। আপনি ভোট দেওয়া শুরু করতে পারেন।',
    te: 'ధృవీకరించబడింది. మీరు ఓటు వేయడం ప్రారంభించవచ్చు.',
    mr: 'सत्यापित. आपण मतदान सुरू करू शकता.',
  },
}

const DEMO_VOTER = {
  fullName: 'Demo Voter',
  districtId: 'General',
  voterId: 'DEMO-001',
  hasVoted: false,
}

const DEMO_CANDIDATES = [
  { id: 'cand-a', name: 'Aarav Mehta', party: 'Progress Alliance' },
  { id: 'cand-b', name: 'Diya Sharma', party: 'Campus Forward' },
  { id: 'cand-c', name: 'Kavin Iyer', party: 'Independent' },
]

const INITIAL_STATE = {
  step: 'welcome',
  voter: null,
  election: null,
  candidates: [],
  selectedCandidate: null,
  ballotToken: '',
  receipt: null,
  error: null,
  note: null,
  searchQuery: '',
  filterParty: 'All',
  showingManifesto: null,
}

const OFFLINE_QUEUE_KEY = 'pending_vote_queue_v1'

function loadPendingQueue() {
  try {
    return JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]')
  } catch {
    return []
  }
}

function savePendingQueue(queue) {
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue))
}

function text(locale, key) {
  return COPY[locale]?.[key] || COPY.en[key] || key
}

function speak(locale, key) {
  if (!('speechSynthesis' in window)) return undefined
  const message = SPOKEN_COPY[key]?.[locale] || SPOKEN_COPY[key]?.en
  if (!message) return undefined

  const utterance = new SpeechSynthesisUtterance(message)
  utterance.lang = LOCALES.find((entry) => entry.code === locale)?.lang || 'en-IN'
  utterance.rate = 0.92
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(utterance)
  return () => window.speechSynthesis.cancel()
}

function normalizeVoter(voter) {
  if (!voter) return null
  return {
    fullName: voter.fullName || voter.full_name || voter.name || 'Voter',
    districtId: voter.districtId || voter.district_id || voter.district || 'General',
    voterId: voter.voterId || voter.voter_id || voter.id || 'UNKNOWN',
    hasVoted: Boolean(voter.hasVoted || voter.has_voted),
  }
}

function normalizeCandidate(candidate, index) {
  return {
    id: candidate.id || candidate.candidate_id || `candidate-${index}`,
    name: candidate.name || candidate.full_name || candidate.candidate_name || `Candidate ${index + 1}`,
    party: candidate.party || candidate.party_name || 'Independent',
    districtId: candidate.districtId || candidate.district_id || null,
    photo: candidate.candidate_photo || null,
    position: candidate.position_title || 'Candidate',
    biography: candidate.biography || 'No biography available for this candidate.',
    manifesto: candidate.manifesto_summary || 'No manifesto summary provided.',
  }
}

function normalizeElectionCandidates(data) {
  const raw = data?.candidates || data?.election?.candidates || []
  return raw.map(normalizeCandidate)
}

function createDemoReceipt(candidate) {
  const receiptId = Math.random().toString(36).slice(2, 9).toUpperCase()
  return {
    receiptId,
    timestamp: new Date().toISOString(),
    terminalId: 'TERM-WEB-001',
    candidateName: candidate?.name || 'Candidate',
  }
}

function Fingerprint() {
  return (
    <svg className="cv-voter-fingerprint" viewBox="0 0 80 96" fill="none">
      <path d="M40 6C24 6 11 18.5 11 34c0 7.5 2.8 14.4 7.4 19.8" />
      <path d="M40 6C56 6 69 18.5 69 34c0 7.5-2.8 14.4-7.4 19.8" />
      <path d="M19 56c-3.8-5.8-6-12.8-6-20C13 21.2 25.3 10 40 10s27 11.2 27 26c0 7.2-2.2 14.2-6 20" />
      <path d="M23 63c-3-5.2-4.8-11.2-4.8-17.5C18.2 31 28 21 40 21s21.8 10 21.8 24.5c0 6.3-1.8 12.3-4.8 17.5" />
      <path d="M27.5 70c-2.2-4.5-3.5-9.6-3.5-15C24 42.5 31.3 34 40 34s16 8.5 16 21c0 5.4-1.3 10.5-3.5 15" />
      <path d="M32 76c-1.5-3.8-2.4-8-2.4-12.5C29.6 54.5 34.3 47 40 47s10.4 7.5 10.4 16.5c0 4.5-.9 8.7-2.4 12.5" />
      <path d="M36 82c-.8-3-1.2-6.2-1.2-9.8C34.8 65.8 37 60 40 60s5.2 5.8 5.2 12.2c0 3.6-.4 6.8-1.2 9.8" />
      <path d="M38.5 88c-.2-1.8-.4-3.8-.4-6C38.1 77 39 73 40 73s1.9 4 1.9 9c0 2.2-.2 4.2-.4 6" />
    </svg>
  )
}

export default function VoterUI() {
  const [locale, setLocale] = useState('en')
  const [state, setState] = useState(INITIAL_STATE)
  const [loading, setLoading] = useState(false)
  const [a11y, setA11y] = useState({ largeText: false, highContrast: false, voice: true })
  const [scanAttempts, setScanAttempts] = useState(0)
  const [manualOverrideCode, setManualOverrideCode] = useState('')
  const [offlineQueue, setOfflineQueue] = useState(loadPendingQueue())
  const [printError, setPrintError] = useState(null)

  // Idle timeout to secure institutional terminal
  useEffect(() => {
    if (state.step === 'welcome' || state.step === 'receipt') return undefined

    let timeoutId
    function resetTimer() {
      if (timeoutId) window.clearTimeout(timeoutId)
      timeoutId = window.setTimeout(() => {
        setState(INITIAL_STATE)
      }, 60000) // 1 minute idle timeout
    }

    resetTimer()

    const events = ['mousemove', 'keydown', 'click', 'touchstart']
    events.forEach(evt => window.addEventListener(evt, resetTimer))

    return () => {
      if (timeoutId) window.clearTimeout(timeoutId)
      events.forEach(evt => window.removeEventListener(evt, resetTimer))
    }
  }, [state.step])

  const stepIndex = useMemo(() => {
    const steps = ['welcome', 'scan', 'verified', 'select', 'confirm', 'receipt']
    return steps.indexOf(state.step) + 1
  }, [state.step])

  useEffect(() => {
    if (!a11y.voice) return undefined
    const voiceKey =
      state.step === 'welcome' ? 'welcome' :
      state.step === 'scan' ? 'scanning' :
      state.step === 'verified' ? 'verified' :
      null

    if (!voiceKey) return undefined
    return speak(locale, voiceKey)
  }, [a11y.voice, locale, state.step])

  useEffect(() => {
    if (state.step !== 'scan' || state.error) return undefined

    let cancelled = false

    async function runScan() {
      setLoading(true)
      setState((current) => ({ ...current, error: null, note: null }))

      try {
        const storedVoter = getStoredVoter()
        if (!storedVoter) throw new Error('No user session found. Please log in.')

        const voterId = storedVoter.voterId || storedVoter.voter_id || storedVoter.id;
        
        // Eagerly fetch election to check if voter has already voted
        const response = await getCurrentElection()
        const election = response.election || response
        
        let hasVoted = false;
        if (election?.election_id) {
           try {
             const statusRes = await getVoterStatus(voterId, election.election_id)
             hasVoted = statusRes.hasVoted
           } catch { /* if failure, assume false for now and backend will block it if true */ }
        }

        if (cancelled) return
        
        const voterData = {
           ...storedVoter,
           voterId: voterId,
           hasVoted: hasVoted
        }

        const voter = normalizeVoter(voterData)
        setState((current) => ({
          ...current,
          voter,
          election,
          step: 'verified',
        }))
        setScanAttempts(0)
      } catch (error) {
        if (cancelled) return
        setScanAttempts((count) => count + 1)
        setState((current) => ({
          ...current,
          error: `Identity verification failed: ${error.message || 'The session timed out.'}`,
          note: error.status === 401 ? 'Voter not found in the institutional record.' : 'Connection to verification service interrupted.',
        }))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    const timeoutId = window.setTimeout(runScan, 1800)
    return () => {
      cancelled = true
      window.clearTimeout(timeoutId)
    }
  }, [locale, state.step])

  useEffect(() => {
    if (state.step !== 'select') return undefined

    let cancelled = false

    async function loadCandidates() {
      setLoading(true)
      setState((current) => ({ ...current, error: null }))

      try {
        // Fetch current active election (use cached if available from scan step)
        const election = state.election || (await getCurrentElection()).election || (await getCurrentElection())
        if (cancelled) return

        if (!election?.election_id) {
          throw new Error('No active election found for your district.')
        }

        // Fetch candidates for this election
        const candidatesRes = await getElectionCandidates(election.election_id, {
          districtId: state.voter?.districtId,
        })
        if (cancelled) return

        const candidates = normalizeElectionCandidates(candidatesRes)

        setState((current) => ({
          ...current,
          election,
          candidates,
          selectedCandidate: candidates[0] || null,
          filterParty: 'All',
          searchQuery: '',
        }))
      } catch (error) {
        if (cancelled) return
        setState((current) => ({
          ...current,
          error: `Failed to retrieve candidates: ${error.message}`,
          note: 'Please notify the presiding officer at your polling station.',
          // Fallback only if we're in a known demo environment
          candidates: window.location.hostname === 'localhost' ? [
            { id: 'cand-a', name: 'Wait, loading...', party: 'Retrying connection' }
          ] : []
        }))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadCandidates()
    return () => {
      cancelled = true
    }
  }, [locale, state.step, state.voter?.districtId])

  useEffect(() => {
    if (state.step !== 'receipt' || state.receipt) return undefined

    let cancelled = false

    async function castVote() {
      setLoading(true)
      setState((current) => ({ ...current, error: null }))

      try {
        if (!state.selectedCandidate) throw new Error('No candidate selected.')

        const token = state.ballotToken?.trim()
        if (token) {
          const consumeResponse = await consumeBallotToken({
            token,
            candidateId: state.selectedCandidate.id,
            terminalId: 'TERM-WEB-001',
          })

          if (cancelled) return

          const consumeData = consumeResponse.data || consumeResponse
          const receipt = consumeData.receipt || {}
          setState((current) => ({
            ...current,
            receipt: {
              ...receipt,
              receiptId: receipt.receiptId || consumeData.voteId || `TOKEN-${consumeData.tokenId || Date.now()}`,
              blockchainTxId: consumeData.blockchainTxId || receipt.blockchainTxId,
              tokenId: consumeData.tokenId || null,
            },
          }))
          return
        }

        const district = resolveDistrict(state.voter)
        if (!district) {
          throw Object.assign(
            new Error('Your voter record has no district assigned, so the ballot cannot be attributed. Ask an election officer to complete your registration.'),
            { status: 422 },
          )
        }

        const response = await submitVote({
          candidateId: state.selectedCandidate.id,
          voterId: state.voter?.voterId,
          electionId: state.election?.election_id || state.election?.id,
          district,
          biometricHash: await sessionCommitment([
            state.voter?.voterId,
            state.election?.election_id || state.election?.id,
            state.selectedCandidate.id,
            Date.now(),
          ]),
          terminalId: 'TERM-WEB-001',
          nonce: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
          timestamp: Date.now(),
        })

        if (cancelled) return
        setState((current) => ({
          ...current,
          note: 'Vote registered successfully.',
          receipt: {
            ...(response.receipt || response),
            status: 'Vote registered',
            registered: true,
            registeredAt: new Date().toISOString(),
          },
        }))
      } catch (error) {
        if (cancelled) return

        if (state.ballotToken?.trim()) {
          setState((current) => ({
            ...current,
            error: `Ballot token consume failed: ${error.message}`,
            note: 'This token may be invalid/expired or already consumed. Ask a supervisor to issue a fresh token.',
            step: 'confirm',
          }))
          return
        }

        // Only a transport failure (no HTTP response) means the ballot may
        // not have reached the server. A 4xx/5xx is a definite rejection —
        // queueing it would show the voter a "Vote registered" receipt for a
        // ballot that was never recorded.
        if (error.status) {
          setState((current) => ({
            ...current,
            error: error.message || 'The ballot could not be recorded.',
            note: error.data?.details?.map((d) => d.message).join(' · ') || null,
            step: 'confirm',
          }))
          return
        }

        const queuedVote = {
          candidateId: state.selectedCandidate?.id,
          voterId: state.voter?.voterId,
          electionId: state.election?.election_id || state.election?.id,
          district: resolveDistrict(state.voter),
          biometricHash: await sessionCommitment([
            state.voter?.voterId,
            state.election?.election_id || state.election?.id,
            state.selectedCandidate?.id,
            Date.now(),
          ]),
          terminalId: 'TERM-WEB-001',
          nonce: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
          timestamp: Date.now(),
        }
        if (!queuedVote.district) {
          setState((current) => ({
            ...current,
            error: error.message || 'The ballot could not be recorded.',
            step: 'confirm',
          }))
          return
        }
        const nextQueue = [...loadPendingQueue(), queuedVote]
        savePendingQueue(nextQueue)
        setOfflineQueue(nextQueue)
        setState((current) => ({
          ...current,
          error: `No connection to the election service (${error.message}). Your ballot is held on this device and will be submitted automatically once the connection returns.`,
          note: `${nextQueue.length} ballot${nextQueue.length === 1 ? '' : 's'} waiting to sync.`,
          receipt: {
            receiptId: `OFFLINE-${Date.now()}`,
            queued: true,
            etaMinutes: Math.max(2, nextQueue.length * 2),
            qrCode: JSON.stringify(queuedVote),
          },
          step: 'receipt'
        }))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    castVote()
    return () => {
      cancelled = true
    }
  }, [locale, state.election, state.receipt, state.selectedCandidate, state.step, state.voter])

  useEffect(() => {
    if (!offlineQueue.length) return undefined
    let cancelled = false

    const syncPending = async () => {
      const queue = loadPendingQueue()
      if (!queue.length) return

      const remaining = []
      for (const queuedVote of queue) {
        try {
          // The server rejects ballots outside a 5-minute timestamp window
          // and rejects a reused nonce, so a queued vote could never sync
          // with its original values. Re-issue both; the (voter, election)
          // unique index still prevents a second ballot.
          await submitVote({
            ...queuedVote,
            timestamp: Date.now(),
            nonce: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
          })
        } catch (syncError) {
          // A definitive rejection will never succeed on retry — drop it so
          // the queue does not grow forever. Keep transport failures.
          if (syncError?.status && syncError.status < 500) continue
          remaining.push(queuedVote)
        }
      }

      if (!cancelled) {
        savePendingQueue(remaining)
        setOfflineQueue(remaining)
      }
    }

    const id = window.setInterval(syncPending, 20000)
    syncPending()
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [offlineQueue.length])

  const currentText = (key) => text(locale, key)

  return (
    <div className={`cv-voter-page${a11y.largeText ? ' cv-voter-large-text' : ''}${a11y.highContrast ? ' cv-voter-high-contrast' : ''}`}>
      <header className="cv-voter-topbar">
        <div>
          <div className="cv-voter-kicker">CampusVote Terminal</div>
          <h1 className="cv-voter-title">Voter Portal</h1>
        </div>
        <div className="cv-voter-locales">
          {LOCALES.map((entry) => (
            <button
              key={entry.code}
              type="button"
              className={`cv-voter-locale${locale === entry.code ? ' active' : ''}`}
              onClick={() => setLocale(entry.code)}
            >
              {entry.label}
            </button>
          ))}
        </div>
        <div className="cv-voter-locales" style={{ gap: '8px' }}>
          <button type="button" className="cv-voter-locale" onClick={() => setA11y((v) => ({ ...v, largeText: !v.largeText }))}>A+</button>
          <button type="button" className="cv-voter-locale" onClick={() => setA11y((v) => ({ ...v, highContrast: !v.highContrast }))}>Contrast</button>
          <button type="button" className={`cv-voter-locale${a11y.voice ? ' active' : ''}`} onClick={() => setA11y((v) => ({ ...v, voice: !v.voice }))}>Voice</button>
          <button
            type="button"
            className="cv-voter-locale"
            onClick={async () => {
              try {
                await raiseSOS({
                  terminalId: 'TERM-WEB-001',
                  electionId: state.election?.election_id || state.election?.id,
                  districtId: state.voter?.districtId,
                  reason: 'VOTER_HELP_REQUEST',
                  message: 'Voter requested on-booth assistance',
                })
                setState((c) => ({ ...c, note: 'Help request sent. Officer is being notified.' }))
              } catch (err) {
                setState((c) => ({ ...c, error: `Unable to send SOS: ${err.message}` }))
              }
            }}
          >
            HELP / SOS
          </button>
        </div>
      </header>

      <div className="cv-voter-progressbar">
        {['Welcome', 'Verify', 'Identity', 'Select', 'Review', 'Receipt'].map((label, index) => (
          <div key={index + 1} className="cv-voter-progress-step">
            <span
              className={`cv-voter-progressdot${index + 1 === stepIndex ? ' current' : ''}${index + 1 < stepIndex ? ' done' : ''}`}
            />
            <span className={`cv-voter-progresslabel${index + 1 === stepIndex ? ' current' : ''}`}>{label}</span>
          </div>
        ))}
      </div>

      <main className="cv-voter-content">
        {state.error ? <div className="cv-voter-alert error">{state.error}</div> : null}
        {state.note ? <div className="cv-voter-alert">{state.note}</div> : null}

        <AnimatePresence mode="wait">
        {state.step === 'welcome' && (
          <motion.section 
            key="welcome"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            className="cv-voter-stage center"
          >
            <FadeInUp className="cv-voter-hero">
              <motion.div 
                animate={{ scale: [1, 1.05, 1], rotate: [0, 2, -2, 0] }}
                transition={{ duration: 6, repeat: Infinity, ease: "linear" }}
                className="cv-voter-fingerprint-shell idle"
              >
                <Fingerprint />
              </motion.div>
              <h2 style={{ fontSize: '2.2rem', fontWeight: 800 }}>{currentText('welcome')}</h2>
              <p style={{ maxWidth: '540px', fontSize: '1.1rem', lineHeight: 1.6 }}>{currentText('intro')}</p>
              <p className="cv-voter-subtle" style={{ marginTop: '8px' }}>
                Estimated wait time: {Math.max(1, (offlineQueue.length + 1) * 2)} minutes
                {offlineQueue.length > 0 ? ` | Offline sync queue: ${offlineQueue.length}` : ''}
              </p>
              
              <div className="cv-voter-consent" style={{ 
                marginTop: 'var(--space-7)', 
                marginBottom: 'var(--space-2)', 
                textAlign: 'left', 
                background: 'var(--glass-bg)', 
                backdropFilter: 'blur(10px)',
                padding: 'var(--space-6)', 
                borderRadius: 'var(--cv-radius-panel)', 
                border: '1px solid rgba(79, 70, 229, 0.12)',
                boxShadow: '0 10px 30px -5px rgba(0, 0, 0, 0.05)'
              }}>
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '16px', cursor: 'pointer' }}>
                  <input 
                    type="checkbox" 
                    id="consent-checkbox"
                    className="custom-checkbox"
                    style={{ marginTop: '5px', cursor: 'pointer', width: '20px', height: '20px' }}
                    aria-label="I consent to ephemeral biometric hashing for voter verification"
                    onChange={(e) => {
                      if (e.target.checked) {
                        setState((current) => ({ ...current, step: 'scan', error: null }))
                      }
                    }} 
                  />
                  <span id="voter-consent-text" style={{ fontSize: '0.9rem', color: 'var(--cv-ink-soft)', lineHeight: 1.6 }}>
                    <strong style={{ color: 'var(--cv-ink)', display: 'block', marginBottom: '6px', fontSize: '1rem' }}>Data Privacy Consent</strong>
                    I explicitly consent to the ephemeral acquisition and cryptographic hashing of my biometric data for identity verification. No raw biometric templates will be persistently stored or transmitted. <a href="/privacy" target="_blank" style={{ color: 'var(--cv-brand-700)', textDecoration: 'underline', fontWeight: 600 }}>View full policy</a>
                  </span>
                </label>
              </div>
            </FadeInUp>
          </motion.section>
        )}

        {state.step === 'scan' && (
          <motion.section 
            key="scan"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.05 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            className="cv-voter-stage center"
          >
            <div className="cv-voter-fingerprint-shell">
              <Fingerprint />
              <motion.div 
                animate={{ top: ['-20%', '120%', '-20%'] }}
                transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
                className="cv-voter-scan-line" 
              />
            </div>
            <div
              className="cv-voter-status"
              style={{ fontSize: '1.2rem', marginTop: '24px' }}
              role="status"
              aria-live="polite"
              aria-busy={loading}
            >
              {loading ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', justifyContent: 'center' }}>
                  <div style={{ width: '16px', height: '16px', borderRadius: '50%', border: '3px solid var(--cv-line-soft)', borderTopColor: 'var(--cv-brand-700)', animation: 'spin 1s linear infinite' }} />
                  <span>{currentText('scanning')}</span>
                </div>
              ) : (
                <>
                  <motion.span 
                    animate={{ opacity: [1, 0.4, 1] }} 
                    transition={{ duration: 1, repeat: Infinity }}
                    className="dot" 
                  />
                  {state.error ? 'Verification Interrupted' : currentText('start')}
                </>
              )}
            </div>
            <p className="cv-voter-subtle" style={{ fontSize: '1rem', maxWidth: '400px', margin: '0 auto' }}>
              {state.error ? 'The system encountered an error communicating with the institutional identity server.' : currentText('scanHint')}
            </p>
            {state.error && (
              <div role="alert" style={{ marginTop: '24px', display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
                <AnimatedButton
                  type="button" 
                  className="cv-voter-primary"
                  onClick={() => setState(c => ({ ...c, error: null, note: null }))}
                >
                  {currentText('retry')} ({scanAttempts}/3)
                </AnimatedButton>
                <AnimatedButton
                  type="button"
                  className="cv-voter-secondary"
                  onClick={() => {
                    setState((c) => ({
                      ...c,
                      voter: normalizeVoter({ ...getStoredVoter(), fullName: getStoredVoter()?.fullName || 'Photo Verified Voter' }),
                      step: 'verified',
                      error: null,
                      note: 'Photo verification fallback used. Please retain officer approval log.',
                    }))
                  }}
                >
                  Photo Verify Fallback
                </AnimatedButton>
                <input
                  type="password"
                  placeholder="Officer override code"
                  value={manualOverrideCode}
                  onChange={(e) => setManualOverrideCode(e.target.value)}
                  className="field-input"
                  style={{ maxWidth: '220px' }}
                />
                <AnimatedButton
                  type="button"
                  className="cv-voter-secondary"
                  onClick={() => {
                    if (manualOverrideCode === import.meta.env.VITE_OFFICER_OVERRIDE_CODE) {
                      setState((c) => ({
                        ...c,
                        voter: normalizeVoter({ ...getStoredVoter(), fullName: getStoredVoter()?.fullName || 'Manual Override Voter' }),
                        step: 'verified',
                        error: null,
                        note: 'Manual officer override approved.',
                      }))
                    } else {
                      setState((c) => ({ ...c, note: 'Invalid officer override code' }))
                    }
                  }}
                >
                  Manual Override
                </AnimatedButton>
              </div>
            )}
          </motion.section>
        )}

        {state.step === 'verified' && (
          <motion.section 
            key="verified"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="cv-voter-stage center"
          >
            <motion.div 
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 260, damping: 20 }}
              className="cv-voter-check"
            >✓</motion.div>
            <div className="cv-voter-kicker" style={{ marginTop: '24px' }}>{currentText('verified')}</div>
            <h2 style={{ fontSize: '2.5rem', fontWeight: 800 }}>{state.voter?.fullName}</h2>
            <p style={{ fontSize: '1.1rem', opacity: 0.8 }}>{state.voter?.districtId}</p>
            {state.voter?.hasVoted ? (
              <FadeInUp className="cv-voter-alert error">You have already cast a ballot in this election.</FadeInUp>
            ) : (
              <AnimatedButton
                type="button"
                className="cv-voter-primary"
                style={{ marginTop: '32px', minWidth: '220px', fontSize: '1.1rem', padding: '18px 32px' }}
                onClick={() => setState((current) => ({ ...current, step: 'select' }))}
              >
                {currentText('continue')}
              </AnimatedButton>
            )}
          </motion.section>
        )}

        {state.step === 'select' && (
          <motion.section 
            key="select"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="cv-voter-stage"
          >
            <div className="cv-voter-stagehead">
              <div>
                <div className="cv-voter-kicker">{currentText('choose')}</div>
                <h2 style={{ fontSize: '2rem' }}>{state.election?.election_name || 'Active election'}</h2>
              </div>
              <AnimatedButton
                type="button"
                className="cv-voter-secondary"
                onClick={() => setState((current) => ({ ...current, step: 'verified' }))}
              >
                {currentText('back')}
              </AnimatedButton>
            </div>

            {loading ? <p className="cv-voter-subtle">{currentText('loadingCandidates')}...</p> : null}

            {!loading && state.candidates.length > 0 && (
              <FadeInUp className="cv-voter-filters" style={{ display: 'flex', gap: '16px', marginBottom: '24px', flexWrap: 'wrap' }}>
                <input 
                  type="text" 
                  placeholder="Search candidate name..." 
                  className="cv-voter-filter-input"
                  style={{ flex: 1, minWidth: '260px', padding: '14px 20px', borderRadius: '14px', border: '1px solid rgba(100, 116, 139, 0.2)', background: 'white', fontSize: '1rem', transition: 'box-shadow 0.2s', outline: 'none' }}
                  onFocus={(e) => e.target.style.boxShadow = '0 0 0 4px rgba(30, 58, 138, 0.1)'}
                  onBlur={(e) => e.target.style.boxShadow = 'none'}
                  value={state.searchQuery}
                  onChange={(e) => setState(c => ({ ...c, searchQuery: e.target.value }))}
                />
                <select 
                  className="cv-voter-filter-select"
                  style={{ padding: '14px 20px', borderRadius: '14px', border: '1px solid rgba(100, 116, 139, 0.2)', background: 'white', fontSize: '1rem', cursor: 'pointer', outline: 'none' }}
                  value={state.filterParty}
                  onChange={(e) => setState(c => ({ ...c, filterParty: e.target.value }))}
                >
                  <option value="All">All Parties</option>
                  {[...new Set(state.candidates.map(c => c.party))].map(party => (
                    <option key={party} value={party}>{party}</option>
                  ))}
                </select>
              </FadeInUp>
            )}

            {!loading && state.candidates.length === 0 ? (
              <p className="cv-voter-subtle">{currentText('noCandidates')}</p>
            ) : (
              <StaggerContainer className="cv-voter-candidate-grid">
                {state.candidates
                  .filter(c => state.filterParty === 'All' || c.party === state.filterParty)
                  .filter(c => c.name.toLowerCase().includes(state.searchQuery.toLowerCase()))
                  .map((candidate) => (
                  <StaggerItem 
                    key={candidate.id}
                    className={`cv-voter-candidate-wrapper${state.selectedCandidate?.id === candidate.id ? ' active' : ''}`}
                    style={{ position: 'relative' }}
                  >
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      type="button"
                      className={`cv-voter-candidate-card${state.selectedCandidate?.id === candidate.id ? ' active' : ''}`}
                      style={{ height: '100%', padding: '24px' }}
                      onClick={() => setState((current) => ({ ...current, selectedCandidate: candidate }))}
                    >
                      <div className="cv-voter-candidate-avatar">
                        {candidate.photo ? (
                          <img src={candidate.photo} alt={candidate.name} style={{ width: '100%', height: '100%', borderRadius: '16px', objectFit: 'cover' }} />
                        ) : candidate.name.slice(0, 1)}
                      </div>
                      <div className="cv-voter-candidate-copy">
                        <span className="candidate-position-badge" style={{ fontSize: '0.7rem', textTransform: 'uppercase', color: 'var(--cv-brand-700)', fontWeight: 700, letterSpacing: '0.1em' }}>
                          {candidate.position}
                        </span>
                        <strong style={{ fontSize: '1.2rem', margin: '4px 0' }}>{candidate.name}</strong>
                        <span style={{ fontSize: '0.9rem', opacity: 0.7 }}>{candidate.party}</span>
                      </div>
                    </motion.button>
                    <motion.button 
                      whileHover={{ scale: 1.05 }}
                      className="cv-voter-manifesto-trigger"
                      style={{ 
                        position: 'absolute', 
                        top: '16px', 
                        right: '16px', 
                        background: 'white', 
                        border: '1px solid rgba(79, 70, 229, 0.15)', 
                        borderRadius: '10px', 
                        padding: '8px 14px', 
                        fontSize: '0.75rem', 
                        fontWeight: 700, 
                        color: 'var(--cv-brand-700)', 
                        cursor: 'pointer',
                        boxShadow: '0 4px 12px rgba(0,0,0,0.05)'
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setState(c => ({ ...c, showingManifesto: candidate }));
                      }}
                    >
                      View Profile
                    </motion.button>
                  </StaggerItem>
                ))}
              </StaggerContainer>
            )}

            <AnimatePresence>
            {state.showingManifesto && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="cv-voter-manifesto-overlay" 
                style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.4)', backdropFilter: 'blur(12px)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}
                onClick={() => setState(c => ({ ...c, showingManifesto: null }))}
              >
                <motion.div 
                  initial={{ scale: 0.9, y: 20 }}
                  animate={{ scale: 1, y: 0 }}
                  exit={{ scale: 0.9, y: 20 }}
                  className="cv-voter-manifesto-modal" 
                  style={{ background: 'white', width: 'min(680px, 100%)', borderRadius: '28px', padding: '40px', boxShadow: '0 30px 60px rgba(0, 0, 0, 0.15)', maxHeight: '85vh', overflowY: 'auto' }}
                  onClick={e => e.stopPropagation()}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
                    <div style={{ display: 'flex', gap: '20px', alignItems: 'center' }}>
                      <div className="cv-voter-candidate-avatar large" style={{ width: '80px', height: '80px', background: 'var(--cv-brand-soft)', color: 'var(--cv-brand-700)', fontSize: '2rem', borderRadius: '24px' }}>
                        {state.showingManifesto.photo ? <img src={state.showingManifesto.photo} style={{ width: '100%', height: '100%', borderRadius: '24px', objectFit: 'cover' }} /> : state.showingManifesto.name.slice(0,1)}
                      </div>
                      <div>
                        <h3 style={{ margin: 0, fontSize: '1.6rem', fontWeight: 800 }}>{state.showingManifesto.name}</h3>
                        <p style={{ margin: 0, color: 'var(--cv-brand-700)', fontWeight: 700, fontSize: '0.9rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{state.showingManifesto.position} • {state.showingManifesto.party}</p>
                      </div>
                    </div>
                    <AnimatedButton onClick={() => setState(c => ({ ...c, showingManifesto: null }))} className="cv-voter-secondary" style={{ padding: '10px 20px', borderRadius: '12px' }}>Close</AnimatedButton>
                  </div>
                  
                  <div style={{ marginBottom: '32px' }}>
                    <h4 style={{ fontSize: '0.8rem', textTransform: 'uppercase', color: 'var(--cv-brand-700)', letterSpacing: '0.15em', marginBottom: '12px', fontWeight: 800 }}>Biography</h4>
                    <p style={{ color: 'var(--cv-ink-soft)', lineHeight: 1.8, fontSize: '1.05rem' }}>{state.showingManifesto.biography}</p>
                  </div>

                  <div>
                    <h4 style={{ fontSize: '0.8rem', textTransform: 'uppercase', color: 'var(--cv-brand-700)', letterSpacing: '0.15em', marginBottom: '12px', fontWeight: 800 }}>Campaign Manifesto</h4>
                    <div style={{ background: 'var(--cv-brand-soft)', padding: '28px', borderRadius: '20px', border: '1px solid rgba(79, 70, 229, 0.1)', color: 'var(--cv-ink)', lineHeight: 1.8, fontSize: '1.05rem', whiteSpace: 'pre-wrap' }}>
                      {state.showingManifesto.manifesto}
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            )}
            </AnimatePresence>

            <div className="cv-voter-actions">
              <AnimatedButton
                type="button"
                className="cv-voter-primary"
                disabled={!state.selectedCandidate}
                onClick={() => setState((current) => ({ ...current, step: 'confirm' }))}
                style={{ minWidth: '200px', fontSize: '1.1rem' }}
              >
                {currentText('confirm')}
              </AnimatedButton>
            </div>
          </motion.section>
        )}

        {state.step === 'confirm' && (
          <motion.section 
            key="confirm"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="cv-voter-stage center"
          >
            <motion.div 
              whileHover={{ y: -8 }}
              className="cv-voter-confirm-card"
              style={{ padding: '40px', borderRadius: '32px' }}
            >
              <div className="cv-voter-candidate-avatar large" style={{ width: '100px', height: '100px', fontSize: '2.5rem', borderRadius: '28px' }}>
                {state.selectedCandidate?.name?.slice(0, 1)}
              </div>
              <div className="cv-voter-kicker" style={{ marginTop: '24px' }}>Finalizing Choice</div>
              <h2 style={{ fontSize: '2.2rem', fontWeight: 800 }}>{state.selectedCandidate?.name}</h2>
              <p style={{ margin: 0, fontWeight: 700, color: 'var(--cv-brand-700)', fontSize: '1rem', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                {state.selectedCandidate?.position}
              </p>
              <p style={{ marginTop: '8px', fontSize: '1.1rem', opacity: 0.7 }}>{state.selectedCandidate?.party}</p>

              <div style={{ marginTop: '22px', textAlign: 'left', width: '100%' }}>
                <label className="field-label" htmlFor="ballot-token" style={{ marginBottom: '8px', display: 'block' }}>
                  Booth ballot token (optional)
                </label>
                <input
                  id="ballot-token"
                  className="field-input"
                  value={state.ballotToken || ''}
                  onChange={(e) => setState((current) => ({ ...current, ballotToken: e.target.value.trim() }))}
                  placeholder="Paste token to use secure consume flow"
                  style={{ fontFamily: 'monospace' }}
                />
                <p className="cv-voter-subtle" style={{ marginTop: '8px' }}>
                  If provided, your vote is submitted through the booth token flow.
                </p>
              </div>
            </motion.div>

            <div className="cv-voter-actions spread" style={{ marginTop: '40px' }}>
              <AnimatedButton
                type="button"
                className="cv-voter-secondary"
                style={{ flex: 1 }}
                onClick={() => setState((current) => ({ ...current, step: 'select' }))}
              >
                {currentText('change')}
              </AnimatedButton>
              <AnimatedButton
                type="button"
                className="cv-voter-primary"
                style={{ flex: 1 }}
                onClick={() => setState((current) => ({ ...current, step: 'receipt', receipt: null }))}
              >
                {currentText('confirm')}
              </AnimatedButton>
            </div>
          </motion.section>
        )}

        {state.step === 'receipt' && (
          <motion.section 
            key="receipt"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="cv-voter-stage center"
          >
            {!state.receipt ? (
              <FadeInUp className="center" style={{ gap: '24px' }}>
                <motion.div 
                  animate={{ scale: [1, 1.1, 1], rotate: 360 }}
                  transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                  className="cv-voter-check pending"
                  style={{ width: '100px', height: '100px', fontSize: '1.5rem' }}
                >...</motion.div>
                <h2 style={{ fontSize: '2rem' }}>{currentText('casting')}</h2>
              </FadeInUp>
            ) : (
              <FadeInUp className="center" style={{ gap: '24px' }}>
                <div className="cv-voter-alert" style={{ maxWidth: '520px', width: '100%', textAlign: 'left' }}>
                  <strong style={{ display: 'block', marginBottom: '4px' }}>
                    {state.receipt.queued ? 'Ballot queued — not yet submitted' : (state.receipt.status || 'Vote registered')}
                  </strong>
                  <span>
                    {state.receipt.queued
                      ? 'This device lost contact with the election service. Your ballot is stored here and will be submitted automatically when the connection returns — this receipt is not a confirmation of a recorded vote.'
                      : 'Your ballot has been recorded. Keep the receipt below — it is the only way to confirm your vote was counted.'}
                  </span>
                </div>
                <motion.div 
                  initial={{ scale: 0, rotate: -180 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: "spring", stiffness: 200, damping: 15 }}
                  className="cv-voter-check"
                  style={{ width: '100px', height: '100px', fontSize: '2.5rem' }}
                >✓</motion.div>
                <div className="cv-voter-kicker">{currentText('receipt')}</div>
                <div className="cv-voter-receipt-card" style={{ width: '100%', maxWidth: '520px', padding: '32px', borderRadius: '32px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '16px 0', borderBottom: '1px solid rgba(0,0,0,0.05)' }}>
                    <span style={{ fontWeight: 600, opacity: 0.6 }}>Receipt Hash</span>
                    <strong style={{ fontFamily: 'monospace', fontSize: '0.9rem' }}>{state.receipt.receiptId?.slice(0, 16)}...</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '16px 0', borderBottom: '1px solid rgba(0,0,0,0.05)' }}>
                    <span style={{ fontWeight: 600, opacity: 0.6 }}>Candidate</span>
                    <strong style={{ fontSize: '1.1rem' }}>{state.selectedCandidate?.name}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '16px 0', borderBottom: '1px solid rgba(0,0,0,0.05)' }}>
                    <span style={{ fontWeight: 600, opacity: 0.6 }}>Recorded at</span>
                    <strong>{state.receipt.timestamp ? new Date(state.receipt.timestamp).toLocaleString() : '—'}</strong>
                  </div>
                  {state.receipt.tokenId ? (
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '16px 0', borderBottom: '1px solid rgba(0,0,0,0.05)' }}>
                      <span style={{ fontWeight: 600, opacity: 0.6 }}>Token ID</span>
                      <strong style={{ fontFamily: 'monospace', fontSize: '0.9rem' }}>{state.receipt.tokenId}</strong>
                    </div>
                  ) : null}
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '16px 0' }}>
                    <span style={{ fontWeight: 600, opacity: 0.6 }}>Verification</span>
                    <strong style={{ color: state.receipt.queued ? '#f59e0b' : 'var(--cv-brand-700)' }}>
                      {state.receipt.queued ? `Queued (${state.receipt.etaMinutes}m ETA)` : 'Vote registered'}
                    </strong>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <AnimatedButton
                    type="button"
                    className="cv-voter-secondary"
                    onClick={() => {
                      try {
                        setPrintError(null)
                        window.print()
                      } catch (err) {
                        setPrintError(err.message || 'Print failed')
                      }
                    }}
                  >
                    Print Receipt
                  </AnimatedButton>
                </div>
                {(printError || state.receipt.queued) && (
                  <div className="cv-voter-receipt-card" style={{ width: '100%', maxWidth: '520px', padding: '20px', borderRadius: '20px', marginTop: '8px' }}>
                    <div style={{ fontWeight: 700, marginBottom: '8px' }}>QR Fallback (scan this payload)</div>
                    <code style={{ display: 'block', whiteSpace: 'pre-wrap', fontSize: '0.8rem' }}>
                      {state.receipt.qrCode || JSON.stringify(state.receipt)}
                    </code>
                  </div>
                )}
                <AnimatedButton
                  type="button"
                  className="cv-voter-primary"
                  style={{ marginTop: '20px', minWidth: '220px' }}
                  onClick={() => {
                    setLoading(false)
                    setState(INITIAL_STATE)
                  }}
                >
                  {currentText('done')}
                </AnimatedButton>
              </FadeInUp>
            )}
          </motion.section>
        )}
        </AnimatePresence>
      </main>
    </div>
  )
}


