import { BookOpen, Bookmark, Settings } from 'lucide-react'

export type MainTab = 'library' | 'vocab' | 'settings'

interface BottomNavProps {
  activeTab: MainTab
  onSelect: (tab: MainTab) => void
  savedWordCount: number
}

export function BottomNav({ activeTab, onSelect, savedWordCount }: BottomNavProps) {
  const items: Array<{ id: MainTab; label: string; icon: typeof BookOpen; badge?: number }> = [
    { id: 'library', label: 'Library', icon: BookOpen },
    { id: 'vocab', label: 'Words', icon: Bookmark, badge: savedWordCount > 0 ? savedWordCount : undefined },
    { id: 'settings', label: 'Settings', icon: Settings },
  ]

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-[var(--border)] bg-[var(--surface)]/92 backdrop-blur-md bottom-safe-nav"
      aria-label="Main navigation"
    >
      <div className="mx-auto flex max-w-lg items-center justify-around px-4 pt-2">
        {items.map((item) => {
          const Icon = item.icon
          const active = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`relative flex min-w-[76px] flex-col items-center gap-1 rounded-2xl px-4 py-1.5 text-[11px] font-medium transition-all active:scale-95 ${
                active
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <span
                className={`relative flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                  active ? 'bg-[var(--accent-soft)]' : ''
                }`}
              >
                <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.3 : 1.8} />
                {item.badge !== undefined && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[9.5px] font-semibold text-white">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </span>
              <span>{item.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
