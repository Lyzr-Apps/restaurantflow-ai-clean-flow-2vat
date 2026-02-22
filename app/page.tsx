'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { uploadAndTrainDocument, getDocuments, deleteDocuments } from '@/lib/ragKnowledgeBase'
import type { RAGDocument } from '@/lib/ragKnowledgeBase'
import { cn } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import {
  RiRestaurantLine,
  RiQuestionAnswerLine,
  RiCalendarEventLine,
  RiFileChartLine,
  RiMegaphoneLine,
  RiSendPlaneFill,
  RiMenuLine,
  RiCloseLine,
  RiUploadCloud2Line,
  RiDeleteBinLine,
  RiFileTextLine,
  RiCheckboxCircleLine,
  RiErrorWarningLine,
  RiTimeLine,
  RiLoaderLine,
  RiArrowDownSLine,
  RiArrowUpSLine,
  RiUser3Line,
  RiRobot2Line,
  RiInformationLine,
  RiMailSendLine,
  RiSlackLine,
  RiCalendarCheckLine,
  RiDragDropLine,
  RiShieldCheckLine
} from 'react-icons/ri'

// --------------- CONSTANTS ---------------

const CUSTOMER_AGENT_ID = '699ae9d56d8e07bd9c6d119e'
const RESERVATION_AGENT_ID = '699aea1948ce0d7aab699942'
const REPORT_AGENT_ID = '699aea1978d0ec90a58b9760'
const ANNOUNCEMENT_AGENT_ID = '699aea1a5ee774e00d997ed3'
const RAG_ID = '699ae9c7e12ce16820315e03'

type ScreenKey = 'qa' | 'reservations' | 'reports' | 'announcements'

const NAV_ITEMS: { key: ScreenKey; label: string; icon: React.ReactNode }[] = [
  { key: 'qa', label: 'Customer Q&A', icon: <RiQuestionAnswerLine className="w-5 h-5" /> },
  { key: 'reservations', label: 'Reservations', icon: <RiCalendarEventLine className="w-5 h-5" /> },
  { key: 'reports', label: 'Reports', icon: <RiFileChartLine className="w-5 h-5" /> },
  { key: 'announcements', label: 'Announcements', icon: <RiMegaphoneLine className="w-5 h-5" /> },
]

const AGENTS_INFO = [
  { id: CUSTOMER_AGENT_ID, name: 'Customer Assistance', purpose: 'FAQ & Menu Info (KB)' },
  { id: RESERVATION_AGENT_ID, name: 'Reservation & Ops', purpose: 'Google Calendar Bookings' },
  { id: REPORT_AGENT_ID, name: 'Daily Report', purpose: 'Gmail Report Sender' },
  { id: ANNOUNCEMENT_AGENT_ID, name: 'Team Announcements', purpose: 'Slack Channel Posts' },
]

// --------------- INTERFACES ---------------

interface ChatMessage {
  id: string
  role: 'user' | 'agent'
  content: string
  timestamp: string
  confidence?: string
  source?: string
  action?: string
  reservationDetails?: string
}

interface ReportEntry {
  id: string
  status: string
  recipient: string
  summary: string
  sentAt: string
  timestamp: string
}

interface AnnouncementEntry {
  id: string
  status: string
  channel: string
  messagePreview: string
  postedAt: string
  timestamp: string
}

// --------------- SAMPLE DATA ---------------

const SAMPLE_QA_MESSAGES: ChatMessage[] = [
  { id: 's1', role: 'user', content: 'What are your hours on Saturday?', timestamp: '2:30 PM' },
  { id: 's2', role: 'agent', content: 'We are open Saturday from 11:00 AM to 11:00 PM. Our kitchen closes at 10:30 PM for last orders. The bar remains open until 11:00 PM.', timestamp: '2:31 PM', confidence: 'high', source: 'Restaurant Hours Policy Document' },
  { id: 's3', role: 'user', content: 'Do you have gluten-free pasta options?', timestamp: '2:33 PM' },
  { id: 's4', role: 'agent', content: 'Yes, we offer gluten-free penne and spaghetti as substitutions for any pasta dish on our menu. There is no additional charge. Please inform your server about any allergies so our kitchen can take appropriate precautions.', timestamp: '2:34 PM', confidence: 'high', source: 'Menu & Allergen Information' },
  { id: 's5', role: 'user', content: 'Is there valet parking available?', timestamp: '2:36 PM' },
  { id: 's6', role: 'agent', content: 'Complimentary valet parking is available Friday and Saturday evenings from 5:00 PM onwards. On other days, we have a dedicated parking lot behind the building with 40 spaces available free of charge.', timestamp: '2:37 PM', confidence: 'medium', source: 'Parking & Directions FAQ' },
]

const SAMPLE_RESERVATION_MESSAGES: ChatMessage[] = [
  { id: 'r1', role: 'user', content: 'Book a table for 4 on Friday at 7pm under the name Johnson', timestamp: '3:00 PM' },
  { id: 'r2', role: 'agent', content: 'Reservation confirmed for the Johnson party.', timestamp: '3:01 PM', action: 'created', reservationDetails: 'Party of 4 | Friday, Feb 28 at 7:00 PM | Name: Johnson | Confirmation #RF-4821' },
  { id: 'r3', role: 'user', content: 'Check availability for Saturday evening, party of 6', timestamp: '3:05 PM' },
  { id: 'r4', role: 'agent', content: 'Saturday evening availability checked. We have openings at 6:00 PM, 6:30 PM, and 8:30 PM for a party of 6. The 7:00-8:00 PM slots are fully booked.', timestamp: '3:06 PM', action: 'checked_availability', reservationDetails: 'Available slots for 6 guests on Saturday: 6:00 PM, 6:30 PM, 8:30 PM' },
]

const SAMPLE_REPORTS: ReportEntry[] = [
  { id: 'rp1', status: 'sent', recipient: 'manager@restaurant.com', summary: 'Daily ops report: 142 covers, avg ticket $47, top dish: Seafood Risotto (28 orders). Peak hour: 7-8 PM with 95% capacity.', sentAt: '2025-02-21T18:00:00Z', timestamp: '6:00 PM' },
  { id: 'rp2', status: 'sent', recipient: 'owner@restaurant.com', summary: 'Weekly summary: Revenue up 12% vs last week. Staff punctuality at 96%. Two customer complaints resolved same-day.', sentAt: '2025-02-20T18:00:00Z', timestamp: '6:00 PM' },
]

const SAMPLE_ANNOUNCEMENTS: AnnouncementEntry[] = [
  { id: 'an1', status: 'posted', channel: '#team-updates', messagePreview: 'New seasonal menu launching this Friday! Training session at 3 PM Thursday. Please review the updated allergen chart.', postedAt: '2025-02-21T14:00:00Z', timestamp: '2:00 PM' },
  { id: 'an2', status: 'posted', channel: '#front-of-house', messagePreview: 'VIP reservation tonight: Table 12, party of 8, wine pairing pre-ordered. Please ensure premium service protocol.', postedAt: '2025-02-21T16:30:00Z', timestamp: '4:30 PM' },
]

// --------------- HELPER FUNCTIONS ---------------

function generateId(): string {
  return Math.random().toString(36).substring(2, 11)
}

function extractAgentText(result: any): string {
  if (!result) return 'No response received'
  if (result.response?.result?.answer) return result.response.result.answer
  if (result.response?.result?.message) return result.response.result.message
  if (result.response?.result?.text) return result.response.result.text
  if (result.response?.message) return result.response.message
  if (typeof result.response?.result === 'string') return result.response.result
  if (result.raw_response) return String(result.raw_response)
  return 'No response received'
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">{part}</strong>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## '))
          return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# '))
          return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* '))
          return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line))
          return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

function getConfidenceBadge(confidence: string | undefined) {
  if (!confidence) return null
  const lower = confidence.toLowerCase()
  if (lower === 'high') return <Badge className="bg-green-900/50 text-green-300 border-green-700/50 text-xs">High Confidence</Badge>
  if (lower === 'medium') return <Badge className="bg-yellow-900/50 text-yellow-300 border-yellow-700/50 text-xs">Medium Confidence</Badge>
  if (lower === 'low') return <Badge className="bg-red-900/50 text-red-300 border-red-700/50 text-xs">Low Confidence</Badge>
  return <Badge className="bg-muted text-muted-foreground text-xs">{confidence}</Badge>
}

function getStatusBadge(status: string) {
  const lower = (status || '').toLowerCase()
  if (lower === 'sent' || lower === 'posted' || lower === 'confirmed' || lower === 'created')
    return <Badge className="bg-green-900/50 text-green-300 border-green-700/50 text-xs">{status}</Badge>
  if (lower === 'failed' || lower === 'cancelled')
    return <Badge className="bg-red-900/50 text-red-300 border-red-700/50 text-xs">{status}</Badge>
  if (lower === 'pending')
    return <Badge className="bg-yellow-900/50 text-yellow-300 border-yellow-700/50 text-xs">{status}</Badge>
  return <Badge className="bg-muted text-muted-foreground text-xs">{status}</Badge>
}

function getActionBadge(action: string | undefined) {
  if (!action) return null
  const lower = action.toLowerCase()
  const colorMap: Record<string, string> = {
    created: 'bg-green-900/50 text-green-300 border-green-700/50',
    found: 'bg-blue-900/50 text-blue-300 border-blue-700/50',
    cancelled: 'bg-red-900/50 text-red-300 border-red-700/50',
    listed: 'bg-purple-900/50 text-purple-300 border-purple-700/50',
    checked_availability: 'bg-cyan-900/50 text-cyan-300 border-cyan-700/50',
  }
  return <Badge className={cn('text-xs', colorMap[lower] || 'bg-muted text-muted-foreground')}>{action.replace('_', ' ')}</Badge>
}

// --------------- ERROR BOUNDARY ---------------

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// --------------- SIDEBAR COMPONENT ---------------

function Sidebar({
  activeScreen,
  setActiveScreen,
  mobileOpen,
  setMobileOpen,
  activeAgentId,
}: {
  activeScreen: ScreenKey
  setActiveScreen: (s: ScreenKey) => void
  mobileOpen: boolean
  setMobileOpen: (b: boolean) => void
  activeAgentId: string | null
}) {
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside
        className={cn(
          'fixed top-0 left-0 h-full z-50 flex flex-col border-r border-border bg-card transition-transform duration-300 w-64',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        <div className="p-5 flex items-center gap-3 border-b border-border">
          <div className="w-10 h-10 rounded-lg bg-accent/20 flex items-center justify-center">
            <RiRestaurantLine className="w-6 h-6 text-accent-foreground" style={{ color: 'hsl(36, 60%, 50%)' }} />
          </div>
          <div>
            <h1 className="font-serif text-lg font-semibold tracking-wide text-foreground">RestaurantFlow</h1>
            <p className="text-xs text-muted-foreground font-sans">AI Operations Hub</p>
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="ml-auto lg:hidden text-muted-foreground hover:text-foreground"
          >
            <RiCloseLine className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.key}
              onClick={() => {
                setActiveScreen(item.key)
                setMobileOpen(false)
              }}
              className={cn(
                'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-sans transition-all duration-200',
                activeScreen === item.key
                  ? 'bg-accent/20 text-foreground'
                  : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
              )}
              style={activeScreen === item.key ? { borderLeft: '3px solid hsl(36, 60%, 50%)' } : { borderLeft: '3px solid transparent' }}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="p-3 border-t border-border">
          <Collapsible>
            <CollapsibleTrigger className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground w-full px-2 py-1.5 font-sans">
              <RiInformationLine className="w-4 h-4" />
              <span>Agent Status</span>
              <RiArrowDownSLine className="w-4 h-4 ml-auto" />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="mt-2 space-y-1.5 px-1">
                {AGENTS_INFO.map((agent) => (
                  <div key={agent.id} className="flex items-center gap-2 text-xs font-sans">
                    <div
                      className={cn(
                        'w-2 h-2 rounded-full flex-shrink-0',
                        activeAgentId === agent.id ? 'bg-yellow-400 animate-pulse' : 'bg-green-500'
                      )}
                    />
                    <div className="min-w-0">
                      <p className="text-foreground truncate">{agent.name}</p>
                      <p className="text-muted-foreground truncate text-[10px]">{agent.purpose}</p>
                    </div>
                  </div>
                ))}
              </div>
            </CollapsibleContent>
          </Collapsible>
        </div>
      </aside>
    </>
  )
}

// --------------- TOP BAR ---------------

function TopBar({
  activeScreen,
  setMobileOpen,
  sampleData,
  setSampleData,
}: {
  activeScreen: ScreenKey
  setMobileOpen: (b: boolean) => void
  sampleData: boolean
  setSampleData: (b: boolean) => void
}) {
  const titles: Record<ScreenKey, string> = {
    qa: 'Customer Q&A',
    reservations: 'Reservations',
    reports: 'Daily Reports',
    announcements: 'Team Announcements',
  }
  const subtitles: Record<ScreenKey, string> = {
    qa: 'Knowledge-base powered customer assistance',
    reservations: 'Manage table bookings via Google Calendar',
    reports: 'Generate and email operational reports',
    announcements: 'Post updates to Slack channels',
  }

  return (
    <div className="flex items-center justify-between border-b border-border px-4 py-3 lg:px-6 bg-card/50 backdrop-blur-sm">
      <div className="flex items-center gap-3">
        <button onClick={() => setMobileOpen(true)} className="lg:hidden text-muted-foreground hover:text-foreground">
          <RiMenuLine className="w-5 h-5" />
        </button>
        <div>
          <h2 className="font-serif text-lg font-semibold text-foreground">{titles[activeScreen]}</h2>
          <p className="text-xs text-muted-foreground font-sans hidden sm:block">{subtitles[activeScreen]}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground font-sans cursor-pointer">Sample Data</Label>
        <Switch
          id="sample-toggle"
          checked={sampleData}
          onCheckedChange={setSampleData}
        />
      </div>
    </div>
  )
}

// --------------- SCREEN 1: CUSTOMER Q&A ---------------

function CustomerQAScreen({
  sampleData,
  activeAgentId,
  setActiveAgentId,
}: {
  sampleData: boolean
  activeAgentId: string | null
  setActiveAgentId: (id: string | null) => void
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [inputValue, setInputValue] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const scrollAnchorRef = useRef<HTMLDivElement>(null)

  // KB state
  const [kbOpen, setKbOpen] = useState(false)
  const [kbDocs, setKbDocs] = useState<RAGDocument[]>([])
  const [kbLoading, setKbLoading] = useState(false)
  const [kbError, setKbError] = useState<string | null>(null)
  const [kbSuccess, setKbSuccess] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const displayMessages = sampleData && messages.length === 0 ? SAMPLE_QA_MESSAGES : messages

  useEffect(() => {
    scrollAnchorRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [displayMessages, loading])

  const loadDocuments = useCallback(async () => {
    setKbLoading(true)
    setKbError(null)
    const result = await getDocuments(RAG_ID)
    if (result.success && Array.isArray(result.documents)) {
      setKbDocs(result.documents)
    } else {
      setKbError(result.error || 'Failed to load documents')
    }
    setKbLoading(false)
  }, [])

  useEffect(() => {
    if (kbOpen) {
      loadDocuments()
    }
  }, [kbOpen, loadDocuments])

  const handleSend = async (text?: string) => {
    const message = text || inputValue.trim()
    if (!message || loading) return
    setInputValue('')
    setError(null)

    const userMsg: ChatMessage = {
      id: generateId(),
      role: 'user',
      content: message,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }
    setMessages((prev) => [...prev, userMsg])
    setLoading(true)
    setActiveAgentId(CUSTOMER_AGENT_ID)

    try {
      const result = await callAIAgent(message, CUSTOMER_AGENT_ID)
      const data = result?.response?.result
      const agentMsg: ChatMessage = {
        id: generateId(),
        role: 'agent',
        content: data?.answer || extractAgentText(result),
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        confidence: data?.confidence,
        source: data?.source,
      }
      setMessages((prev) => [...prev, agentMsg])
    } catch (err) {
      setError('Failed to get a response. Please try again.')
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }

  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setKbLoading(true)
    setKbError(null)
    setKbSuccess(null)
    const file = files[0]
    const result = await uploadAndTrainDocument(RAG_ID, file)
    if (result.success) {
      setKbSuccess(`"${file.name}" uploaded and training started.`)
      await loadDocuments()
    } else {
      setKbError(result.error || 'Upload failed')
    }
    setKbLoading(false)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleDeleteDoc = async (fileName: string) => {
    setKbLoading(true)
    setKbError(null)
    setKbSuccess(null)
    const result = await deleteDocuments(RAG_ID, [fileName])
    if (result.success) {
      setKbSuccess(`"${fileName}" deleted.`)
      setKbDocs((prev) => prev.filter((d) => d.fileName !== fileName))
    } else {
      setKbError(result.error || 'Delete failed')
    }
    setKbLoading(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    handleFileUpload(e.dataTransfer.files)
  }

  const quickQuestions = ['Allergen info', "Today's hours", 'Parking', 'Menu specials']

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-2">
        <Collapsible open={kbOpen} onOpenChange={setKbOpen}>
          <CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm" className="text-xs text-muted-foreground hover:text-foreground font-sans gap-1.5">
              <RiUploadCloud2Line className="w-4 h-4" />
              Knowledge Base
              {kbOpen ? <RiArrowUpSLine className="w-3 h-3" /> : <RiArrowDownSLine className="w-3 h-3" />}
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <Card className="mt-2 bg-secondary/50 border-border">
              <CardContent className="p-4 space-y-3">
                <div
                  className={cn(
                    'border-2 border-dashed rounded-lg p-4 text-center transition-colors cursor-pointer',
                    dragOver ? 'border-accent bg-accent/10' : 'border-border hover:border-muted-foreground'
                  )}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <RiDragDropLine className="w-6 h-6 mx-auto mb-1 text-muted-foreground" />
                  <p className="text-xs text-muted-foreground font-sans">Drop PDF, DOCX, or TXT files here or click to browse</p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.txt"
                    className="hidden"
                    onChange={(e) => handleFileUpload(e.target.files)}
                  />
                </div>
                {kbError && (
                  <div className="flex items-center gap-2 text-xs text-red-400 font-sans">
                    <RiErrorWarningLine className="w-4 h-4 flex-shrink-0" />
                    <span>{kbError}</span>
                  </div>
                )}
                {kbSuccess && (
                  <div className="flex items-center gap-2 text-xs text-green-400 font-sans">
                    <RiCheckboxCircleLine className="w-4 h-4 flex-shrink-0" />
                    <span>{kbSuccess}</span>
                  </div>
                )}
                {kbLoading && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground font-sans">
                    <RiLoaderLine className="w-4 h-4 animate-spin" />
                    <span>Processing...</span>
                  </div>
                )}
                {Array.isArray(kbDocs) && kbDocs.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground font-sans">Uploaded Documents</p>
                    {kbDocs.map((doc) => (
                      <div key={doc.fileName} className="flex items-center justify-between bg-card rounded-md px-3 py-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <RiFileTextLine className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                          <span className="text-xs text-foreground font-sans truncate">{doc.fileName}</span>
                          {doc.status && (
                            <Badge className="text-[10px] bg-muted text-muted-foreground">{doc.status}</Badge>
                          )}
                        </div>
                        <button
                          onClick={() => handleDeleteDoc(doc.fileName)}
                          className="text-muted-foreground hover:text-red-400 transition-colors ml-2 flex-shrink-0"
                          disabled={kbLoading}
                        >
                          <RiDeleteBinLine className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {Array.isArray(kbDocs) && kbDocs.length === 0 && !kbLoading && (
                  <p className="text-xs text-muted-foreground text-center font-sans">No documents uploaded yet</p>
                )}
              </CardContent>
            </Card>
          </CollapsibleContent>
        </Collapsible>
      </div>

      <ScrollArea className="flex-1 px-4">
        <div className="space-y-4 py-4 max-w-3xl mx-auto">
          {displayMessages.length === 0 && !loading && (
            <div className="text-center py-16">
              <RiQuestionAnswerLine className="w-12 h-12 mx-auto mb-4 text-muted-foreground/40" />
              <h3 className="font-serif text-lg text-foreground mb-2">Ask anything about the restaurant</h3>
              <p className="text-sm text-muted-foreground font-sans max-w-md mx-auto">
                Get instant answers about our menu, hours, allergens, policies, and more from our knowledge base.
              </p>
            </div>
          )}
          {displayMessages.map((msg) => (
            <div key={msg.id} className={cn('flex', msg.role === 'user' ? 'justify-end' : 'justify-start')}>
              <div className={cn('max-w-[80%] space-y-1.5', msg.role === 'user' ? 'items-end' : 'items-start')}>
                <div className="flex items-center gap-2 mb-1">
                  {msg.role === 'agent' && <RiRobot2Line className="w-4 h-4 text-muted-foreground" />}
                  <span className="text-[10px] text-muted-foreground font-sans">{msg.timestamp}</span>
                  {msg.role === 'user' && <RiUser3Line className="w-4 h-4 text-muted-foreground" />}
                </div>
                <div
                  className={cn(
                    'rounded-xl px-4 py-3 text-sm font-sans',
                    msg.role === 'user'
                      ? 'bg-accent/30 text-foreground rounded-br-sm'
                      : 'bg-card border border-border text-foreground rounded-bl-sm'
                  )}
                >
                  {renderMarkdown(msg.content)}
                </div>
                {msg.role === 'agent' && (
                  <div className="flex flex-wrap items-center gap-2 px-1">
                    {getConfidenceBadge(msg.confidence)}
                    {msg.source && (
                      <span className="text-[10px] text-muted-foreground font-sans flex items-center gap-1">
                        <RiShieldCheckLine className="w-3 h-3" />
                        {msg.source}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex justify-start">
              <div className="max-w-[80%]">
                <div className="flex items-center gap-2 mb-1">
                  <RiRobot2Line className="w-4 h-4 text-muted-foreground" />
                  <span className="text-[10px] text-muted-foreground font-sans">typing...</span>
                </div>
                <div className="bg-card border border-border rounded-xl rounded-bl-sm px-4 py-3 space-y-2">
                  <Skeleton className="h-3 w-48" />
                  <Skeleton className="h-3 w-36" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
            </div>
          )}
          <div ref={scrollAnchorRef} />
        </div>
      </ScrollArea>

      {error && (
        <div className="px-4 pb-2">
          <div className="flex items-center gap-2 text-xs text-red-400 font-sans bg-red-900/20 rounded-lg px-3 py-2 max-w-3xl mx-auto">
            <RiErrorWarningLine className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
            <button onClick={() => setError(null)} className="ml-auto text-red-300 hover:text-red-200">
              <RiCloseLine className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <div className="p-4 border-t border-border bg-card/30">
        <div className="max-w-3xl mx-auto space-y-3">
          <div className="flex flex-wrap gap-2">
            {quickQuestions.map((q) => (
              <button
                key={q}
                onClick={() => handleSend(q)}
                disabled={loading}
                className="text-xs px-3 py-1.5 rounded-full border border-border text-muted-foreground hover:text-foreground hover:border-muted-foreground transition-colors font-sans disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() } }}
              placeholder="Ask about menu, hours, policies, allergens..."
              disabled={loading}
              className="flex-1 bg-secondary/50 border-border font-sans text-sm"
            />
            <Button
              onClick={() => handleSend()}
              disabled={!inputValue.trim() || loading}
              size="icon"
              className="bg-accent hover:bg-accent/80 text-accent-foreground"
            >
              {loading ? <RiLoaderLine className="w-4 h-4 animate-spin" /> : <RiSendPlaneFill className="w-4 h-4" />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

// --------------- SCREEN 2: RESERVATIONS ---------------

function ReservationsScreen({
  sampleData,
  activeAgentId,
  setActiveAgentId,
}: {
  sampleData: boolean
  activeAgentId: string | null
  setActiveAgentId: (id: string | null) => void
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [inputValue, setInputValue] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const scrollAnchorRef2 = useRef<HTMLDivElement>(null)

  const displayMessages = sampleData && messages.length === 0 ? SAMPLE_RESERVATION_MESSAGES : messages

  useEffect(() => {
    scrollAnchorRef2.current?.scrollIntoView({ behavior: 'smooth' })
  }, [displayMessages, loading])

  const handleSend = async (text?: string) => {
    const message = text || inputValue.trim()
    if (!message || loading) return
    setInputValue('')
    setError(null)

    const userMsg: ChatMessage = {
      id: generateId(),
      role: 'user',
      content: message,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }
    setMessages((prev) => [...prev, userMsg])
    setLoading(true)
    setActiveAgentId(RESERVATION_AGENT_ID)

    try {
      const result = await callAIAgent(message, RESERVATION_AGENT_ID)
      const data = result?.response?.result
      const agentMsg: ChatMessage = {
        id: generateId(),
        role: 'agent',
        content: data?.message || extractAgentText(result),
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        action: data?.action,
        reservationDetails: data?.reservation_details,
      }
      setMessages((prev) => [...prev, agentMsg])
    } catch (err) {
      setError('Failed to process reservation request. Please try again.')
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }

  const reservationMessages = displayMessages.filter((m) => m.role === 'agent' && m.action)

  return (
    <div className="flex flex-col lg:flex-row h-full">
      <div className="flex flex-col flex-1 lg:w-[60%] min-h-0">
        <ScrollArea className="flex-1 px-4">
          <div className="space-y-4 py-4 max-w-2xl">
            {displayMessages.length === 0 && !loading && (
              <div className="text-center py-16">
                <RiCalendarEventLine className="w-12 h-12 mx-auto mb-4 text-muted-foreground/40" />
                <h3 className="font-serif text-lg text-foreground mb-2">Manage Reservations</h3>
                <p className="text-sm text-muted-foreground font-sans max-w-sm mx-auto">
                  Type natural language commands to book, check availability, find, or cancel reservations.
                </p>
              </div>
            )}
            {displayMessages.map((msg) => (
              <div key={msg.id} className={cn('flex', msg.role === 'user' ? 'justify-end' : 'justify-start')}>
                <div className={cn('max-w-[85%] space-y-1.5')}>
                  <div className="flex items-center gap-2 mb-1">
                    {msg.role === 'agent' && <RiRobot2Line className="w-4 h-4 text-muted-foreground" />}
                    <span className="text-[10px] text-muted-foreground font-sans">{msg.timestamp}</span>
                    {msg.role === 'user' && <RiUser3Line className="w-4 h-4 text-muted-foreground" />}
                  </div>
                  <div
                    className={cn(
                      'rounded-xl px-4 py-3 text-sm font-sans',
                      msg.role === 'user'
                        ? 'bg-accent/30 text-foreground rounded-br-sm'
                        : 'bg-card border border-border text-foreground rounded-bl-sm'
                    )}
                  >
                    {renderMarkdown(msg.content)}
                    {msg.reservationDetails && (
                      <div className="mt-3 p-3 rounded-lg bg-secondary/50 border border-border">
                        <div className="flex items-center gap-2 mb-1.5">
                          <RiCalendarCheckLine className="w-4 h-4 text-muted-foreground" />
                          <span className="text-xs font-medium text-foreground">Reservation Details</span>
                        </div>
                        <p className="text-xs text-muted-foreground">{renderMarkdown(msg.reservationDetails)}</p>
                      </div>
                    )}
                  </div>
                  {msg.role === 'agent' && (
                    <div className="flex flex-wrap items-center gap-2 px-1">
                      {getActionBadge(msg.action)}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="max-w-[80%]">
                  <div className="flex items-center gap-2 mb-1">
                    <RiRobot2Line className="w-4 h-4 text-muted-foreground" />
                    <span className="text-[10px] text-muted-foreground font-sans">processing...</span>
                  </div>
                  <div className="bg-card border border-border rounded-xl rounded-bl-sm px-4 py-3 space-y-2">
                    <Skeleton className="h-3 w-52" />
                    <Skeleton className="h-3 w-40" />
                  </div>
                </div>
              </div>
            )}
            <div ref={scrollAnchorRef2} />
          </div>
        </ScrollArea>

        {error && (
          <div className="px-4 pb-2">
            <div className="flex items-center gap-2 text-xs text-red-400 font-sans bg-red-900/20 rounded-lg px-3 py-2">
              <RiErrorWarningLine className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
              <button onClick={() => setError(null)} className="ml-auto text-red-300 hover:text-red-200">
                <RiCloseLine className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className="p-4 border-t border-border bg-card/30">
          <div className="flex flex-wrap gap-2 mb-3">
            {['Book table for 2 tonight at 7pm', 'Check availability Saturday', 'List today\'s reservations'].map((q) => (
              <button
                key={q}
                onClick={() => handleSend(q)}
                disabled={loading}
                className="text-xs px-3 py-1.5 rounded-full border border-border text-muted-foreground hover:text-foreground hover:border-muted-foreground transition-colors font-sans disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() } }}
              placeholder="e.g. Book table for 4 on Friday at 7pm under Smith"
              disabled={loading}
              className="flex-1 bg-secondary/50 border-border font-sans text-sm"
            />
            <Button
              onClick={() => handleSend()}
              disabled={!inputValue.trim() || loading}
              size="icon"
              className="bg-accent hover:bg-accent/80 text-accent-foreground"
            >
              {loading ? <RiLoaderLine className="w-4 h-4 animate-spin" /> : <RiSendPlaneFill className="w-4 h-4" />}
            </Button>
          </div>
        </div>
      </div>

      <div className="lg:w-[40%] border-t lg:border-t-0 lg:border-l border-border bg-card/20 flex flex-col min-h-0">
        <div className="p-4 border-b border-border">
          <h3 className="font-serif text-sm font-semibold text-foreground flex items-center gap-2">
            <RiCalendarCheckLine className="w-4 h-4" style={{ color: 'hsl(36, 60%, 50%)' }} />
            Recent Reservations
          </h3>
        </div>
        <ScrollArea className="flex-1 p-4">
          {reservationMessages.length === 0 && (
            <div className="text-center py-8">
              <RiCalendarEventLine className="w-8 h-8 mx-auto mb-2 text-muted-foreground/30" />
              <p className="text-xs text-muted-foreground font-sans">No reservations yet. Start by typing a booking request.</p>
            </div>
          )}
          <div className="space-y-3">
            {reservationMessages.map((msg) => (
              <Card key={msg.id} className="bg-secondary/30 border-border">
                <CardContent className="p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    {getActionBadge(msg.action)}
                    <span className="text-[10px] text-muted-foreground font-sans">{msg.timestamp}</span>
                  </div>
                  <p className="text-xs text-foreground font-sans">{msg.content}</p>
                  {msg.reservationDetails && (
                    <p className="text-[11px] text-muted-foreground font-sans border-t border-border pt-2 mt-1">{msg.reservationDetails}</p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </ScrollArea>
      </div>
    </div>
  )
}

// --------------- SCREEN 3: REPORTS ---------------

function ReportsScreen({
  sampleData,
  activeAgentId,
  setActiveAgentId,
}: {
  sampleData: boolean
  activeAgentId: string | null
  setActiveAgentId: (id: string | null) => void
}) {
  const [formData, setFormData] = useState({ recipient: '', notes: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<{ status: string; recipient: string; summary: string; sentAt: string } | null>(null)
  const [reports, setReports] = useState<ReportEntry[]>([])

  const displayReports = sampleData && reports.length === 0 ? SAMPLE_REPORTS : reports

  const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)

  const handleSubmit = async () => {
    if (!formData.recipient || !isValidEmail(formData.recipient)) return
    setLoading(true)
    setError(null)
    setSuccess(null)
    setActiveAgentId(REPORT_AGENT_ID)

    const message = formData.notes
      ? `Generate and send a daily operational report to ${formData.recipient}. Additional context: ${formData.notes}`
      : `Generate and send a daily operational report to ${formData.recipient}`

    try {
      const result = await callAIAgent(message, REPORT_AGENT_ID)
      const data = result?.response?.result

      if (result.success) {
        const reportResult = {
          status: data?.status || 'sent',
          recipient: data?.recipient || formData.recipient,
          summary: data?.summary || extractAgentText(result),
          sentAt: data?.sent_at || new Date().toISOString(),
        }
        setSuccess(reportResult)

        const entry: ReportEntry = {
          id: generateId(),
          ...reportResult,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        }
        setReports((prev) => [entry, ...prev])
        setFormData({ recipient: '', notes: '' })
      } else {
        setError(result.error || result.response?.message || 'Report generation failed')
      }
    } catch (err) {
      setError('Failed to generate report. Please try again.')
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }

  return (
    <ScrollArea className="h-full">
      <div className="p-4 lg:p-8 max-w-2xl mx-auto space-y-6">
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="font-serif flex items-center gap-2">
              <RiMailSendLine className="w-5 h-5" style={{ color: 'hsl(36, 60%, 50%)' }} />
              Generate Daily Report
            </CardTitle>
            <CardDescription className="font-sans text-sm">
              Compile an operational summary and send it via Gmail to the specified recipient.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="report-email" className="text-sm font-sans">Recipient Email <span className="text-red-400">*</span></Label>
              <Input
                id="report-email"
                type="email"
                placeholder="manager@restaurant.com"
                value={formData.recipient}
                onChange={(e) => setFormData((prev) => ({ ...prev, recipient: e.target.value }))}
                className="bg-secondary/50 border-border font-sans text-sm"
              />
              {formData.recipient && !isValidEmail(formData.recipient) && (
                <p className="text-xs text-red-400 font-sans">Please enter a valid email address</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="report-notes" className="text-sm font-sans">Additional Notes <span className="text-muted-foreground">(optional)</span></Label>
              <Textarea
                id="report-notes"
                placeholder="Any specific items to highlight, unusual events, special notes..."
                value={formData.notes}
                onChange={(e) => setFormData((prev) => ({ ...prev, notes: e.target.value }))}
                rows={4}
                className="bg-secondary/50 border-border font-sans text-sm resize-y"
              />
            </div>
          </CardContent>
          <CardFooter>
            <Button
              onClick={handleSubmit}
              disabled={loading || !formData.recipient || !isValidEmail(formData.recipient)}
              className="w-full bg-accent hover:bg-accent/80 text-accent-foreground font-sans"
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <RiLoaderLine className="w-4 h-4 animate-spin" />
                  Generating and Sending Report...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <RiMailSendLine className="w-4 h-4" />
                  Generate &amp; Send Report
                </span>
              )}
            </Button>
          </CardFooter>
        </Card>

        {error && (
          <div className="flex items-center gap-2 text-sm text-red-400 font-sans bg-red-900/20 rounded-lg px-4 py-3">
            <RiErrorWarningLine className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
            <button onClick={() => setError(null)} className="ml-auto text-red-300 hover:text-red-200">
              <RiCloseLine className="w-4 h-4" />
            </button>
          </div>
        )}

        {success && (
          <Card className="bg-green-900/20 border-green-700/30">
            <CardContent className="p-4 space-y-2">
              <div className="flex items-center gap-2">
                <RiCheckboxCircleLine className="w-5 h-5 text-green-400" />
                <span className="text-sm font-medium text-green-300 font-sans">Report Sent Successfully</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs font-sans">
                <div>
                  <span className="text-muted-foreground">Status:</span>
                  <span className="ml-1.5">{getStatusBadge(success.status)}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Recipient:</span>
                  <span className="ml-1.5 text-foreground">{success.recipient}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-muted-foreground">Sent at:</span>
                  <span className="ml-1.5 text-foreground">{success.sentAt}</span>
                </div>
              </div>
              {success.summary && (
                <div className="border-t border-green-700/30 pt-2 mt-2">
                  <span className="text-xs text-muted-foreground font-sans">Summary:</span>
                  <div className="text-xs text-foreground font-sans mt-1">{renderMarkdown(success.summary)}</div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {displayReports.length > 0 && (
          <div className="space-y-3">
            <h3 className="font-serif text-sm font-semibold text-foreground flex items-center gap-2">
              <RiTimeLine className="w-4 h-4 text-muted-foreground" />
              Previous Reports
            </h3>
            {displayReports.map((report) => (
              <Card key={report.id} className="bg-secondary/30 border-border">
                <CardContent className="p-3">
                  <div className="flex items-center justify-between mb-2">
                    {getStatusBadge(report.status)}
                    <span className="text-[10px] text-muted-foreground font-sans">{report.timestamp}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-sans mb-1">
                    <RiMailSendLine className="w-3 h-3" />
                    <span>{report.recipient}</span>
                  </div>
                  <p className="text-xs text-foreground font-sans">{report.summary}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </ScrollArea>
  )
}

// --------------- SCREEN 4: ANNOUNCEMENTS ---------------

function AnnouncementsScreen({
  sampleData,
  activeAgentId,
  setActiveAgentId,
}: {
  sampleData: boolean
  activeAgentId: string | null
  setActiveAgentId: (id: string | null) => void
}) {
  const [formData, setFormData] = useState({ channel: '', message: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<{ status: string; channel: string; messagePreview: string; postedAt: string } | null>(null)
  const [announcements, setAnnouncements] = useState<AnnouncementEntry[]>([])
  const [confirmOpen, setConfirmOpen] = useState(false)

  const maxChars = 2000
  const displayAnnouncements = sampleData && announcements.length === 0 ? SAMPLE_ANNOUNCEMENTS : announcements

  const handleSubmit = async () => {
    setConfirmOpen(false)
    if (!formData.message.trim()) return
    setLoading(true)
    setError(null)
    setSuccess(null)
    setActiveAgentId(ANNOUNCEMENT_AGENT_ID)

    const channelPart = formData.channel.trim()
      ? `to the Slack channel ${formData.channel.trim()}`
      : 'to the team Slack channel'
    const message = `Post the following announcement ${channelPart}: ${formData.message}`

    try {
      const result = await callAIAgent(message, ANNOUNCEMENT_AGENT_ID)
      const data = result?.response?.result

      if (result.success) {
        const announcementResult = {
          status: data?.status || 'posted',
          channel: data?.channel || formData.channel || '#general',
          messagePreview: data?.message_preview || formData.message.substring(0, 100),
          postedAt: data?.posted_at || new Date().toISOString(),
        }
        setSuccess(announcementResult)

        const entry: AnnouncementEntry = {
          id: generateId(),
          ...announcementResult,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        }
        setAnnouncements((prev) => [entry, ...prev])
        setFormData({ channel: '', message: '' })
      } else {
        setError(result.error || result.response?.message || 'Failed to post announcement')
      }
    } catch (err) {
      setError('Failed to post announcement. Please try again.')
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }

  return (
    <ScrollArea className="h-full">
      <div className="p-4 lg:p-8 max-w-2xl mx-auto space-y-6">
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="font-serif flex items-center gap-2">
              <RiSlackLine className="w-5 h-5" style={{ color: 'hsl(36, 60%, 50%)' }} />
              Post Team Announcement
            </CardTitle>
            <CardDescription className="font-sans text-sm">
              Send operational updates, daily specials, or important notices to your team Slack channel.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="slack-channel" className="text-sm font-sans">Slack Channel <span className="text-muted-foreground">(optional)</span></Label>
              <Input
                id="slack-channel"
                placeholder="#general"
                value={formData.channel}
                onChange={(e) => setFormData((prev) => ({ ...prev, channel: e.target.value }))}
                className="bg-secondary/50 border-border font-sans text-sm"
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="slack-message" className="text-sm font-sans">Message <span className="text-red-400">*</span></Label>
                <span className={cn('text-xs font-sans', formData.message.length > maxChars ? 'text-red-400' : 'text-muted-foreground')}>
                  {formData.message.length}/{maxChars}
                </span>
              </div>
              <Textarea
                id="slack-message"
                placeholder="Type your team announcement here..."
                value={formData.message}
                onChange={(e) => setFormData((prev) => ({ ...prev, message: e.target.value }))}
                rows={6}
                className="bg-secondary/50 border-border font-sans text-sm resize-y"
              />
            </div>
          </CardContent>
          <CardFooter>
            <Button
              onClick={() => setConfirmOpen(true)}
              disabled={loading || !formData.message.trim() || formData.message.length > maxChars}
              className="w-full bg-accent hover:bg-accent/80 text-accent-foreground font-sans"
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <RiLoaderLine className="w-4 h-4 animate-spin" />
                  Posting Announcement...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <RiMegaphoneLine className="w-4 h-4" />
                  Post Announcement
                </span>
              )}
            </Button>
          </CardFooter>
        </Card>

        <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <DialogContent className="bg-card border-border">
            <DialogHeader>
              <DialogTitle className="font-serif">Confirm Announcement</DialogTitle>
              <DialogDescription className="font-sans text-sm">
                Are you sure you want to post this announcement{formData.channel ? ` to ${formData.channel}` : ''}?
              </DialogDescription>
            </DialogHeader>
            <div className="bg-secondary/50 rounded-lg p-3 border border-border max-h-40 overflow-y-auto">
              <p className="text-sm text-foreground font-sans whitespace-pre-wrap">{formData.message}</p>
            </div>
            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => setConfirmOpen(false)} className="font-sans">Cancel</Button>
              <Button onClick={handleSubmit} className="bg-accent hover:bg-accent/80 text-accent-foreground font-sans">
                Confirm &amp; Post
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {error && (
          <div className="flex items-center gap-2 text-sm text-red-400 font-sans bg-red-900/20 rounded-lg px-4 py-3">
            <RiErrorWarningLine className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
            <button onClick={() => setError(null)} className="ml-auto text-red-300 hover:text-red-200">
              <RiCloseLine className="w-4 h-4" />
            </button>
          </div>
        )}

        {success && (
          <Card className="bg-green-900/20 border-green-700/30">
            <CardContent className="p-4 space-y-2">
              <div className="flex items-center gap-2">
                <RiCheckboxCircleLine className="w-5 h-5 text-green-400" />
                <span className="text-sm font-medium text-green-300 font-sans">Announcement Posted Successfully</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs font-sans">
                <div>
                  <span className="text-muted-foreground">Status:</span>
                  <span className="ml-1.5">{getStatusBadge(success.status)}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Channel:</span>
                  <span className="ml-1.5 text-foreground">{success.channel}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-muted-foreground">Posted at:</span>
                  <span className="ml-1.5 text-foreground">{success.postedAt}</span>
                </div>
              </div>
              {success.messagePreview && (
                <div className="border-t border-green-700/30 pt-2 mt-2">
                  <span className="text-xs text-muted-foreground font-sans">Preview:</span>
                  <p className="text-xs text-foreground font-sans mt-1">{success.messagePreview}</p>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {displayAnnouncements.length > 0 && (
          <div className="space-y-3">
            <h3 className="font-serif text-sm font-semibold text-foreground flex items-center gap-2">
              <RiTimeLine className="w-4 h-4 text-muted-foreground" />
              Recent Announcements
            </h3>
            {displayAnnouncements.map((ann) => (
              <Card key={ann.id} className="bg-secondary/30 border-border">
                <CardContent className="p-3">
                  <div className="flex items-center justify-between mb-2">
                    {getStatusBadge(ann.status)}
                    <div className="flex items-center gap-2">
                      <Badge className="bg-muted text-muted-foreground text-[10px]">{ann.channel}</Badge>
                      <span className="text-[10px] text-muted-foreground font-sans">{ann.timestamp}</span>
                    </div>
                  </div>
                  <p className="text-xs text-foreground font-sans">{ann.messagePreview}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </ScrollArea>
  )
}

// --------------- MAIN PAGE ---------------

export default function Page() {
  const [activeScreen, setActiveScreen] = useState<ScreenKey>('qa')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [sampleData, setSampleData] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-background text-foreground flex">
        <Sidebar
          activeScreen={activeScreen}
          setActiveScreen={setActiveScreen}
          mobileOpen={mobileOpen}
          setMobileOpen={setMobileOpen}
          activeAgentId={activeAgentId}
        />

        <div className="flex-1 lg:ml-64 flex flex-col min-h-screen">
          <TopBar
            activeScreen={activeScreen}
            setMobileOpen={setMobileOpen}
            sampleData={sampleData}
            setSampleData={setSampleData}
          />

          <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {activeScreen === 'qa' && (
              <CustomerQAScreen
                sampleData={sampleData}
                activeAgentId={activeAgentId}
                setActiveAgentId={setActiveAgentId}
              />
            )}
            {activeScreen === 'reservations' && (
              <ReservationsScreen
                sampleData={sampleData}
                activeAgentId={activeAgentId}
                setActiveAgentId={setActiveAgentId}
              />
            )}
            {activeScreen === 'reports' && (
              <ReportsScreen
                sampleData={sampleData}
                activeAgentId={activeAgentId}
                setActiveAgentId={setActiveAgentId}
              />
            )}
            {activeScreen === 'announcements' && (
              <AnnouncementsScreen
                sampleData={sampleData}
                activeAgentId={activeAgentId}
                setActiveAgentId={setActiveAgentId}
              />
            )}
          </main>
        </div>
      </div>
    </ErrorBoundary>
  )
}
