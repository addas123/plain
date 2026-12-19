import { Moon, Sun } from 'lucide-react';

export type ViewId = 'rewrite' | 'history' | 'about';

interface HeaderProps {
  activeView: ViewId;
  onNavigate: (view: ViewId) => void;
  historyCount: number;
  isDark: boolean;
  onToggleTheme: () => void;
}

export function Header({
  activeView,
  onNavigate,
  historyCount,
  isDark,
  onToggleTheme,
}: HeaderProps) {
  const navItems: Array<{ id: ViewId; label: string }> = [
    { id: 'rewrite', label: 'Rewrite' },
    {
      id: 'history',
      label: historyCount > 0 ? `History (${historyCount})` : 'History',
    },
    { id: 'about', label: 'About' },
  ];

  return (
    <header className="w-full border-b border-[#E2E5E9] dark:border-[#222730] bg-[#F7F8FA]/95 dark:bg-[#0D0F12]/95 backdrop-blur-sm sticky top-0 z-20 transition-colors duration-200">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('rewrite')}
          className="font-display text-[21px] font-semibold tracking-[-0.02em] text-[#111827] dark:text-[#F3F4F6] hover:opacity-80 transition-opacity whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] dark:focus-visible:ring-[#3B82F6] rounded-sm"
        >
          Plainphrase
        </button>

        {/* Zone 2: Minimal single-line nav links */}
        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-5 sm:gap-7 text-sm font-medium"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] dark:focus-visible:ring-[#3B82F6] rounded-sm ${
                  isActive
                    ? 'text-[#111827] dark:text-[#F3F4F6]'
                    : 'text-[#5B6472] dark:text-[#949BA8] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[19px] h-[2px] bg-[#1D4ED8] dark:bg-[#3B82F6]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single theme action */}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-[#374151] dark:text-[#CBD2DC] hover:text-[#111827] dark:hover:text-[#FFFFFF] bg-transparent hover:bg-[#ECEEF2] dark:hover:bg-[#1B1F27] rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] dark:focus-visible:ring-[#3B82F6]"
        >
          {isDark ? <Sun className="w-4 h-4" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
          <span className="hidden sm:inline">{isDark ? 'Light' : 'Dark'}</span>
        </button>
      </div>
    </header>
  );
}
