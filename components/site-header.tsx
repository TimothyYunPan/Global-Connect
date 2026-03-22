'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Menu, X, ArrowLeftRight } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useI18n } from '@/lib/i18n';
import { ZH_HANS_LOCALE } from '@/lib/locale';
import { useAppContext } from '@/components/app-providers';
import { cn } from '@/lib/utils';
import { useState } from 'react';

export function SiteHeader() {
  const { locale, setLocale, t } = useI18n();
  const {
    userMode,
    switchUserMode,
    isMentorSetup,
    setMentorModalOpen,
    mentorProfile,
    authUser,
    authLoading,
    signOut,
  } = useAppContext();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mentorProfilePath = mentorProfile?.mentorId
    ? `/mentor/${mentorProfile.mentorId}`
    : '/dashboard';
  const userDisplayName =
    (authUser?.user_metadata?.full_name as string | undefined) ??
    (authUser?.user_metadata?.name as string | undefined) ??
    authUser?.email ??
    'User';
  const userAvatarUrl =
    (authUser?.user_metadata?.avatar_url as string | undefined) ??
    (authUser?.user_metadata?.picture as string | undefined) ??
    '';
  const userInitials = userDisplayName
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const menteeNav = [
    { href: '/', label: t('Home', '首页') },
    { href: '/discover', label: t('Discover', '探索救生员', '探索救生員') },
    { href: '/dashboard', label: t('Dashboard', '溺水者主页', '溺水者主頁') },
  ];

  const mentorNav = [
    { href: '/', label: t('Home', '首页') },
    {
      href: '/dashboard',
      label: t('Mentor Dashboard', '救生员主页', '救生員主頁'),
    },
    {
      href: mentorProfilePath,
      label: t('My Public Profile', '救生员档案', '救生員檔案'),
    },
  ];

  const navItems =
    userMode === 'mentor' && isMentorSetup ? mentorNav : menteeNav;
  const localeShortLabel =
    locale === 'en' ? 'EN' : locale === ZH_HANS_LOCALE ? '简' : '繁';

  const handleModeSwitch = async (nextMode: 'mentee' | 'mentor') => {
    const ok = await switchUserMode(nextMode);
    if (!ok) {
      toast.error(t('Failed to switch mode.', '切换模式失败。'));
      return;
    }
    if (nextMode === 'mentee' && pathname.startsWith('/mentor/')) {
      router.push('/discover');
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut();
      router.push('/sign-out');
    } catch {
      toast.error(t('Failed to sign out.', '退出登录失败。'));
    }
  };

  const LanguageMenu = () => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors">
          {localeShortLabel}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-36 border-border">
        <DropdownMenuItem onClick={() => setLocale('en')}>
          English
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setLocale(ZH_HANS_LOCALE)}>
          简体中文
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setLocale('zh-TW')}>
          繁體中文
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur-sm supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 lg:px-8">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2">
          <span className="text-base font-semibold tracking-tight text-foreground">
            Global Bridge
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-6 md:flex">
          {navItems.map((item) => (
            <Link
              key={item.href + item.label}
              href={item.href}
              className={cn(
                'text-sm transition-colors',
                pathname === item.href
                  ? 'font-medium text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}>
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Right Actions */}
        <div className="hidden items-center gap-4 md:flex">
          {/* Mode toggle or Become a Mentor */}
          {isMentorSetup ? (
            <button
              onClick={async () => {
                const nextMode = userMode === 'mentee' ? 'mentor' : 'mentee';
                await handleModeSwitch(nextMode);
              }}
              className="flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
              <ArrowLeftRight className="h-3.5 w-3.5" />
              {userMode === 'mentee'
                ? t('Switch to Mentor', '切换到导师')
                : t('Switch to Mentee', '切换到学员')}
            </button>
          ) : (
            <>
              {authUser ? (
                <button
                  onClick={() => setMentorModalOpen(true)}
                  className="text-sm font-medium text-foreground underline underline-offset-4 decoration-border hover:decoration-foreground transition-colors">
                  {t('Become a Mentor', '获取救生员执照', '獲取救生員執照')}
                </button>
              ) : (
                <Link
                  href="/login"
                  className="text-sm font-medium text-foreground underline underline-offset-4 decoration-border hover:decoration-foreground transition-colors">
                  {t('Sign in', '登录')}
                </Link>
              )}
            </>
          )}

          {!authLoading && authUser && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="rounded-full outline-none ring-offset-background transition focus-visible:ring-2 focus-visible:ring-ring">
                  <Avatar className="h-8 w-8 border border-border">
                    <AvatarImage src={userAvatarUrl} alt={userDisplayName} />
                    <AvatarFallback className="bg-secondary text-xs font-medium text-foreground">
                      {userInitials || 'AL'}
                    </AvatarFallback>
                  </Avatar>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48 border-border">
                <DropdownMenuItem asChild>
                  <Link href="/profile">{t('Profile', '个人资料')}</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/dashboard">{t('Dashboard', '控制台')}</Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleSignOut}>
                  {t('Sign out', '退出')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          <LanguageMenu />

          {/* Mobile menu toggle */}
          <Button
            variant="ghost"
            size="sm"
            className="md:hidden"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
            {mobileMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </Button>
        </div>

        {/* Mobile toggle (visible on small screens) */}
        <div className="flex items-center gap-2 md:hidden">
          {!authLoading && authUser && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="rounded-full outline-none ring-offset-background transition focus-visible:ring-2 focus-visible:ring-ring">
                  <Avatar className="h-8 w-8 border border-border">
                    <AvatarImage src={userAvatarUrl} alt={userDisplayName} />
                    <AvatarFallback className="bg-secondary text-xs font-medium text-foreground">
                      {userInitials || 'AL'}
                    </AvatarFallback>
                  </Avatar>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48 border-border">
                <DropdownMenuItem asChild>
                  <Link href="/profile">{t('Profile', '个人资料')}</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/dashboard">{t('Dashboard', '控制台')}</Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleSignOut}>
                  {t('Sign out', '退出')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <LanguageMenu />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
            {mobileMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </Button>
        </div>
      </div>

      {/* Mobile nav */}
      {mobileMenuOpen && (
        <div className="border-t border-border bg-background px-4 py-3 md:hidden animate-in fade-in slide-in-from-top-2 duration-200">
          <nav className="flex flex-col gap-1">
            {navItems.map((item) => (
              <Link
                key={item.href + item.label}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={cn(
                  'rounded-sm px-3 py-2 text-sm transition-colors',
                  pathname === item.href
                    ? 'font-medium text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}>
                {item.label}
              </Link>
            ))}

            <div className="my-1.5 h-px bg-border" />

            {isMentorSetup ? (
              <button
                onClick={async () => {
                  setMobileMenuOpen(false);
                  const nextMode = userMode === 'mentee' ? 'mentor' : 'mentee';
                  await handleModeSwitch(nextMode);
                }}
                className="flex items-center gap-1.5 rounded-sm px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:text-foreground">
                <ArrowLeftRight className="h-3.5 w-3.5" />
                {userMode === 'mentee'
                  ? t('Switch to Mentor', '切换到导师')
                  : t('Switch to Mentee', '切换到学员')}
              </button>
            ) : (
              <>
                {authUser ? (
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setMentorModalOpen(true);
                    }}
                    className="px-3 py-2 text-left text-sm font-medium text-foreground underline underline-offset-4">
                    {t('Become a Mentor', '成为导师')}
                  </button>
                ) : (
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="px-3 py-2 text-left text-sm font-medium text-foreground underline underline-offset-4">
                    {t('Sign in', '登录')}
                  </Link>
                )}
              </>
            )}

            {!authLoading && authUser && (
              <>
                <Link
                  href="/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-sm px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:text-foreground">
                  {t('Profile', '个人资料')}
                </Link>
                <button
                  onClick={async () => {
                    setMobileMenuOpen(false);
                    await handleSignOut();
                  }}
                  className="rounded-sm px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:text-foreground">
                  {t('Sign out', '退出')}
                </button>
              </>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
