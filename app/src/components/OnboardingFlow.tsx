import { useRef, useState, type ReactNode } from 'react'
import { Capacitor } from '@capacitor/core'
import { ArrowDown, ArrowRight, Check, ChevronDown, GraduationCap, Languages, Layers, ListChecks, ListFilter, Mic, Pencil, Search, Star, Tag, Volume2 } from 'lucide-react'
import { Logo, Wordmark } from './Logo'
import { Button } from './ui/Button'

interface Props {
  onFinish: () => void
}

interface HowToPage {
  title: string
  body: string | string[]
  illustration: ReactNode
  nativeOnly?: boolean
}

const ALL_HOWTO_PAGES: HowToPage[] = [
  {
    title: 'Add your language',
    body: 'Adding your first language offers an optional set of phrases to get you started.',
    illustration: (
      <div className="flex w-full flex-col items-center gap-2">
        <div className="w-full max-w-xs rounded-2xl border-2 border-fabpink bg-surface p-3 text-left">
          <p className="mb-2 text-sm font-bold text-ink">Add language</p>
          <div className="mb-2 flex items-center gap-2 rounded-[14px] border-2 border-hairline px-3 py-1.5">
            <Search size={14} strokeWidth={2} className="shrink-0 text-muted" />
            <span className="text-xs text-muted">Search languages</span>
          </div>
          <div className="flex flex-col gap-0.5">
            {[
              ['🇪🇸', 'Spanish'],
              ['🇮🇹', 'Italian'],
              ['🇩🇪', 'German'],
            ].map(([flag, name]) => (
              <div key={name} className="flex items-center gap-2 rounded-xl px-2 py-1">
                <span className="text-base leading-none" aria-hidden="true">
                  {flag}
                </span>
                <span className="text-xs font-semibold text-ink">{name}</span>
              </div>
            ))}
          </div>
        </div>
        <ArrowDown size={14} strokeWidth={2.5} className="text-muted" />
        <div className="w-full max-w-xs rounded-2xl border-2 border-fabpink bg-surface p-3 text-left">
          <p className="mb-2 text-sm font-bold text-ink">Add starter phrases?</p>
          <div className="flex flex-col gap-0.5">
            {['My name is...', 'Nice to meet you.', 'Thank you everyone.'].map((phrase) => (
              <div key={phrase} className="flex items-center gap-2 rounded-xl px-2 py-1 text-xs text-ink">
                <span aria-hidden="true" className="size-3.5 shrink-0 rounded-[5px] border-2 border-fabpink" />
                <span className="min-w-0 flex-1 truncate">{phrase}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    ),
  },
  {
    title: 'Read it phonetically',
    body: "For languages written in a different script, eg. Thai or Japanese, add phonetics to get a learner-friendly pronunciation guide alongside the native translation. Enable it when adding a language, or at any time from the language selector.",
    illustration: (
      <div className="flex w-full flex-col items-center gap-3">
        <div className="flex w-full max-w-xs items-center justify-between gap-2 rounded-2xl border-2 border-fabpink bg-surface px-4 py-3.5">
          <span className="flex-1 text-lg leading-tight">
            <span className="text-muted">Hello </span>
            <span className="font-bold text-ink">สวัสดี</span>
          </span>
          <span className="flex items-center gap-1.5 shrink-0 rounded-xl border-2 border-fabpink bg-fabpink px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-onaccent">
            <Languages size={13} strokeWidth={2} />
            Native
          </span>
        </div>
        <ArrowDown size={18} strokeWidth={2.5} className="text-muted" />
        <div className="flex w-full max-w-xs items-center justify-between gap-2 rounded-2xl border-2 border-fabpink bg-surface px-4 py-3.5">
          <span className="flex-1 text-lg leading-tight">
            <span className="text-muted">Hello </span>
            <span className="font-bold text-ink">sà-wàt-dii</span>
          </span>
          <span className="flex items-center gap-1.5 shrink-0 rounded-xl border-2 border-fabpink bg-fabpink px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-onaccent">
            <Languages size={13} strokeWidth={2} />
            PHONETIC
          </span>
        </div>
      </div>
    ),
  },
  {
    title: 'Capture your phrases',
    body: [
      'Tap the + button, add a phrase, type or have a local speak the translation, or use Auto translate to show the default translation and alternatives.',
    ],
    illustration: (
      <div className="flex w-full flex-col items-center gap-4">
        <div className="w-full max-w-xs rounded-3xl border-2 border-fabpink bg-surface p-4 text-left">
          <p className="mb-3 text-base font-bold text-ink">Add phrase</p>
          <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-accink">English</p>
          <div className="mb-3 rounded-xl border-2 border-hairline px-3 py-2 text-sm text-ink">Nice to meet you.</div>
          <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-accink">Translate into</p>
          <div className="mb-3 flex items-center gap-1.5 rounded-[14px] border-2 border-hairline px-3 py-2 text-sm text-ink">
            <span aria-hidden="true">🇫🇷</span>
            French
            <ChevronDown size={14} strokeWidth={2} className="ml-auto shrink-0 text-muted" />
          </div>
          <div className="mb-3 flex items-center gap-2 rounded-xl border-2 border-hairline px-3 py-2 text-sm text-muted">
            <span className="flex-1">Type or record translation</span>
            <Mic size={16} strokeWidth={2} className="shrink-0 text-muted" />
          </div>
          <div className="flex justify-end">
            <span className="rounded-[14px] bg-fabpink px-4 py-2 text-sm font-semibold uppercase tracking-wide text-onaccent">
              Auto translate
            </span>
          </div>
        </div>
      </div>
    ),
  },
  {
    title: 'View, sort, and bulk actions',
    body: 'Cycle through All, Favorites, Not learned, and Learned phrases. Sort phrases by English, Translation or Most Recent, or drag phrases into a custom order. Filter or manage categories. Bulk select phrases and act on them at once.',
    illustration: (
      <div className="mx-auto flex w-full max-w-xs flex-col gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-[14px] border-2 border-hairline bg-surface px-2.5 text-[11px] font-bold uppercase tracking-wider text-ink">
            <GraduationCap size={14} strokeWidth={2} />
            Not learned
          </span>
          <span className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-[14px] border-2 border-hairline bg-surface px-2.5 text-[11px] font-bold uppercase tracking-wider text-ink">
            <ListFilter size={14} strokeWidth={2} />
            Sort
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-[14px] border-2 border-hairline bg-surface px-2.5 text-[11px] font-bold uppercase tracking-wider text-ink">
            <Tag size={14} strokeWidth={2} />
            Category
          </span>
          <span className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-[14px] border-2 border-fabpink bg-fabpink px-2.5 text-[11px] font-bold uppercase tracking-wider text-onaccent">
            <ListChecks size={14} strokeWidth={2} />
            Bulk
          </span>
        </div>
      </div>
    ),
  },
  {
    title: 'Learned, favorite, or edit',
    body: ['Swipe a phrase left to mark it as Learned, right as Favorite. Press and hold to open the edit menu.',
          "Tap the speaker icon to hear a phrase read aloud. Tap it again right after to hear it again, slower.",],
    illustration: (
      <div className="flex w-full flex-col items-center gap-3">
        <div className="flex w-full max-w-xs items-center gap-3 rounded-2xl border-2 border-fabpink bg-surface px-3 py-2.5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border-2 border-fabpink bg-fabpink text-onaccent">
            <Volume2 size={18} strokeWidth={2} />
          </span>
          <div className="min-w-0 flex-1 text-left">
            <p className="truncate text-base font-semibold text-ink">Bonjour</p>
            <p className="truncate text-sm text-muted">Hello</p>
          </div>
          <span className="flex size-7 shrink-0 items-center justify-center rounded-[10px] bg-fabpink text-onaccent">
            <Check size={15} strokeWidth={2.5} />
          </span>
        </div>
        <ArrowDown size={18} strokeWidth={2.5} className="text-muted" />
        <div className="flex w-full max-w-xs flex-col gap-1.5 rounded-2xl border-2 border-fabpink bg-surface p-2">
          <div className="flex h-[42px] w-full items-center gap-2.5 rounded-xl bg-surfacehover px-2.5 text-sm font-semibold text-ink">
            <Check size={16} strokeWidth={2.5} className="text-accink" />
            Mark as learned
          </div>
          <div className="flex h-[42px] w-full items-center gap-2.5 rounded-xl bg-surfacehover px-2.5 text-sm font-semibold text-ink">
            <Star size={16} strokeWidth={2.5} className="text-accink" />
            Add to favorites
          </div>
          <div className="flex h-[42px] w-full items-center gap-2.5 rounded-xl bg-surfacehover px-2.5 text-sm font-semibold text-ink">
            <Pencil size={16} strokeWidth={2.5} className="text-ink" />
            Edit phrase
          </div>
        </div>
      </div>
    ),
  },

  {
    title: 'Add more languages and phrases',
    body: "Heading somewhere new? Add another language and every phrase you've already built gets translated and added automatically.",
    illustration: (
      <div className="flex w-full items-center justify-center gap-3">
        <div className="flex max-w-[9.5rem] flex-1 items-center justify-center gap-2 rounded-xl border-2 border-hairline bg-surface px-4 py-3 shadow-sm">
          <span className="text-2xl leading-none" aria-hidden="true">
            🇫🇷
          </span>
          <span className="text-base font-bold text-ink">French</span>
        </div>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-fabpink/15 text-fabpink">
          <ArrowRight size={18} strokeWidth={2.5} />
        </span>
        <div className="flex max-w-[9.5rem] flex-1 items-center justify-center gap-2 rounded-xl border-2 border-fabpink bg-surface px-4 py-3">
          <span className="text-2xl leading-none" aria-hidden="true">
            🇪🇸
          </span>
          <span className="text-base font-bold text-ink">Spanish</span>
        </div>
      </div>
    ),
  },
   {
    title: 'Practice with flash cards',
    body: 'Open the menu and tap Flash Cards to start a session - pick a language and filter, then tap a card to flip between English and the translation. Long-press a card to edit it.',
    illustration: (
      <div className="flex w-full flex-col items-center gap-3">
        <div className="flex w-full max-w-xs items-center gap-2.5 rounded-xl border-2 border-fabpink bg-surface px-3 py-2.5">
          <Layers size={18} strokeWidth={2} className="text-fabpink" />
          <span className="text-sm font-semibold text-ink">Flash Cards</span>
        </div>
        <ArrowDown size={18} strokeWidth={2.5} className="text-muted" />
        <div className="flex w-full max-w-xs flex-col items-center gap-3 rounded-3xl border-2 border-fabpink/40 bg-surface px-6 py-7 shadow-xl text-center">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted">Tap to reveal</span>
          <span className="text-xl font-bold text-ink">Bonjour</span>
        </div>
      </div>
    ),
  },
  {
    title: 'Add the home screen widget',
    nativeOnly: true,
    body: 'Long-press your home screen, tap Widgets, and add Travel Chatter to see your favorites or not-learned phrases at a glance. Tap the language to cycle it, the filter pill to switch lists, and a phrase to hear it spoken aloud.',
    illustration: (
      <div className="flex w-full flex-col items-center gap-3">
        <div className="w-full max-w-xs rounded-2xl border-2 border-hairline bg-surface p-2.5 shadow-md">
          <div className="flex items-center gap-1.5 pb-2">
            <span className="flex items-center gap-1 rounded-full border-2 border-fabpink bg-surface px-2.5 py-1 text-xs font-bold text-ink">
              <span aria-hidden="true">🇫🇷</span> French
            </span>
            <span className="rounded-full bg-fabpink px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-onaccent">
              Favorites
            </span>
            <span className="ml-auto flex size-6 shrink-0 items-center justify-center">
              <Logo size={16} className="text-fabpink" />
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2 rounded-xl bg-surfacehover px-3 py-2">
              <div className="min-w-0 flex-1 text-left">
                <p className="truncate text-[10px] text-muted">Hello</p>
                <p className="truncate text-sm font-bold text-ink">Bonjour</p>
              </div>
              <Star size={14} strokeWidth={2.5} className="shrink-0 text-fabpink" fill="currentColor" />
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-surfacehover px-3 py-2">
              <div className="min-w-0 flex-1 text-left">
                <p className="truncate text-[10px] text-muted">Thank you</p>
                <p className="truncate text-sm font-bold text-ink">Merci</p>
              </div>
              <Check size={14} strokeWidth={2.5} className="shrink-0 text-fabpink" />
            </div>
          </div>
        </div>
      </div>
    ),
  },
]

const HOWTO_PAGES: HowToPage[] =
  Capacitor.getPlatform() === 'web' ? ALL_HOWTO_PAGES.filter((p) => !p.nativeOnly) : ALL_HOWTO_PAGES

const TOTAL_PAGES = HOWTO_PAGES.length + 1

function toParagraphs(body: string | string[]): string[] {
  return Array.isArray(body) ? body : [body]
}

export function OnboardingFlow({ onFinish }: Props) {
  const [page, setPage] = useState(0)
  const [direction, setDirection] = useState<'forward' | 'back'>('forward')
  const touchStart = useRef<{ x: number; y: number } | null>(null)

  function goTo(next: number) {
    setDirection(next > page ? 'forward' : 'back')
    setPage(next)
  }

  const isLast = page === TOTAL_PAGES - 1

  function handleTouchStart(e: React.TouchEvent) {
    touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
  }

  function handleTouchEnd(e: React.TouchEvent) {
    const start = touchStart.current
    touchStart.current = null
    if (!start) return

    const touch = e.changedTouches[0]
    const deltaX = touch.clientX - start.x
    const deltaY = touch.clientY - start.y

    if (Math.abs(deltaX) < 50 || Math.abs(deltaX) < Math.abs(deltaY) * 1.5) return

    if (deltaX < 0 && page < TOTAL_PAGES - 1) {
      goTo(page + 1)
    } else if (deltaX > 0 && page > 0) {
      goTo(page - 1)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col bg-appbg pt-[var(--safe-area-inset-top,0px)] pb-[var(--safe-area-inset-bottom,0px)]"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="flex h-10 shrink-0 items-center justify-between px-4 pt-3">
        {page > 0 ? (
          <p className="text-xs font-semibold text-muted">
            {page} / {HOWTO_PAGES.length}
          </p>
        ) : (
          <span />
        )}
        {page > 0 && !isLast && (
          <button
            onClick={onFinish}
            className="rounded-xl px-3 py-1.5 text-sm font-semibold text-muted hover:text-ink active:scale-95 transition-all"
          >
            Skip
          </button>
        )}
      </div>

      <div
        key={page}
        className="animate-slide-in flex flex-1 flex-col items-center justify-center overflow-y-auto px-6 py-4"
        style={{ '--slide-from': direction === 'forward' ? '24px' : '-24px' } as React.CSSProperties}
      >
        {page === 0 ? (
          <div className="relative flex w-full max-w-sm flex-col items-center text-center">
            <div
              className="absolute -top-16 left-1/2 size-72 -translate-x-1/2 rounded-full bg-fabpink/[0.08] blur-[110px]"
              aria-hidden="true"
            />
            <Logo size={72} className="relative text-fabpink" />
            <Wordmark size={28} className="relative mt-4" />
            <p className="relative mt-4 font-brand text-xs font-semibold uppercase tracking-[0.26em] text-muted">
              The phrasebook you write as you go
            </p>

            <p className="relative mt-5 text-sm leading-relaxed text-muted">
              Capture a phrase and translate it into any language. Hear it, learn it and practice using it the next time you meet someone new and get chatting like a local. A phrasebook that only contains {' '}what you choose to put in it.
            </p>
          </div>
        ) : (
          <div className="flex w-full max-w-sm flex-col items-center text-center">
            <h2 className="font-brand text-2xl font-bold tracking-[-0.035em] text-ink">{HOWTO_PAGES[page - 1].title}</h2>
            {toParagraphs(HOWTO_PAGES[page - 1].body).map((paragraph, i) => (
              <p key={i} className="mt-2 text-sm leading-relaxed text-muted">
                {paragraph}
              </p>
            ))}
            <div className="mt-8 w-full">{HOWTO_PAGES[page - 1].illustration}</div>
          </div>
        )}
      </div>

      <div className="flex shrink-0 flex-col items-center gap-2 px-6 pb-6 pt-2">
        {page > 0 && (
          <div className="flex items-center gap-1.5">
            {HOWTO_PAGES.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 rounded-[2px] transition-all duration-300 ${i === page - 1 ? 'w-6 bg-fabpink' : 'w-1.5 bg-hairline'}`}
              />
            ))}
          </div>
        )}

        <div className="flex w-full items-center justify-center gap-2">
          {page === 0 ? (
            <>
              <Button variant="accent-outline" onClick={onFinish} className="h-11 shrink-0 px-6 text-sm">
                Get Started
              </Button>
              <Button onClick={() => goTo(1)} className="h-11 shrink-0 px-6 text-sm">
                How to Use
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => goTo(page - 1)} className="h-11 shrink-0 px-5 text-sm">
                Back
              </Button>
              <Button onClick={() => (isLast ? onFinish() : goTo(page + 1))} className="h-11 shrink-0 px-10 text-sm">
                {isLast ? "Let's go" : 'Next'}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
