import Link from 'next/link'
import { ThemeToggle } from './theme-toggle'
import { UserMenu } from './user-menu'
// @extras:site-header-imports

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto flex h-14 items-center justify-between px-4">
        <Link
          href="/"
          className="text-lg font-semibold tracking-tight hover:text-foreground/80"
        >
          Next · tRPC
        </Link>
        <div className="flex items-center gap-2">
          {/* @extras:site-header-actions */}
          <ThemeToggle />
          <UserMenu />
        </div>
      </div>
    </header>
  )
}
