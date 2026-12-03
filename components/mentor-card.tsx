'use client';

import Link from 'next/link';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { PathwayTimeline } from '@/components/pathway-timeline';
import { useI18n } from '@/lib/i18n';
import { BOOKING_DOMAIN_LABELS } from '@/lib/booking-stage';
import type { Mentor } from '@/lib/data';

interface MentorCardProps {
  mentor: Mentor;
  variant?: 'card' | 'list';
}

export function MentorCard({ mentor, variant = 'card' }: MentorCardProps) {
  const { t } = useI18n();

  const initials = mentor.name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2);

  if (variant === 'list') {
    return (
      <Link href={`/mentor/${mentor.id}`} className="block">
        <div className="group flex min-w-0 items-center gap-4 py-5 transition-colors hover:bg-secondary/50 -mx-4 px-4 rounded-sm">
          <Avatar className="h-10 w-10 shrink-0">
            <AvatarFallback className="bg-foreground text-background text-xs font-semibold">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="w-36 shrink-0 sm:w-44">
            <span className="block truncate text-sm font-medium text-foreground">
              {t(mentor.name, mentor.nameZh)}
            </span>
            <p className="truncate text-xs text-muted-foreground">
              {t(mentor.title, mentor.titleZh)}
            </p>
          </div>
          <div className="hidden min-w-0 flex-1 overflow-x-auto sm:block">
            <PathwayTimeline milestones={mentor.milestones} compact />
          </div>
          <div className="hidden shrink-0 items-center gap-2 whitespace-nowrap text-xs text-muted-foreground md:flex">
            {mentor.languages.map((lang) => (
              <span key={lang}>{lang.slice(0, 2).toUpperCase()}</span>
            ))}
          </div>
          <div className="shrink-0 whitespace-nowrap text-right text-xs text-muted-foreground tabular-nums">
            {mentor.sessions} sessions
          </div>
        </div>
      </Link>
    );
  }

  return (
    <Link href={`/mentor/${mentor.id}`}>
      <div className="group cursor-pointer border border-border rounded-lg p-5 transition-all hover:bg-secondary/50">
        {/* Header */}
        <div className="flex items-start gap-3">
          <Avatar className="h-10 w-10 shrink-0">
            <AvatarFallback className="bg-foreground text-background text-xs font-semibold">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
              <h3 className="truncate text-sm font-medium text-foreground">
                {t(mentor.name, mentor.nameZh)}
              </h3>
              <Badge
                variant="outline"
                className="text-[9px] font-normal px-1.5 py-0 shrink-0"
              >
                {t(
                  BOOKING_DOMAIN_LABELS[mentor.mentorFocus].en,
                  BOOKING_DOMAIN_LABELS[mentor.mentorFocus].zh,
                )}
              </Badge>
            </div>
            <p className="truncate text-xs text-muted-foreground">
              {mentor.company?.trim()
                ? `${t(mentor.title, mentor.titleZh)} @ ${mentor.company}`
                : t(mentor.title, mentor.titleZh)}
            </p>
          </div>
        </div>

        {/* Pathway */}
        <div className="mt-4 min-w-0">
          <PathwayTimeline milestones={mentor.milestones} compact />
        </div>

        {/* Tags */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {t(mentor.tags.join(','), mentor.tagsZh.join(','))
            .split(',')
            .slice(0, 3)
            .map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-border px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground"
              >
                {tag}
              </span>
            ))}
        </div>

        {/* Footer */}
        <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
          <span>
            {mentor.sessions} {t('sessions', '次会话')}
          </span>
          <div className="flex gap-2">
            {mentor.languages.map((lang) => (
              <span key={lang}>{lang.slice(0, 2).toUpperCase()}</span>
            ))}
          </div>
        </div>
      </div>
    </Link>
  );
}
