'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MentorCard } from '@/components/mentor-card';
import { BecomeMentorModal } from '@/components/become-mentor-modal';
import { useI18n } from '@/lib/i18n';
import { mentors as fallbackMentors, type Mentor } from '@/lib/data';

function HeroSection() {
  const { t } = useI18n();

  return (
    <section className="px-4 py-24 lg:py-32">
      <div className="mx-auto max-w-3xl text-center">
        <h1 className="text-balance text-4xl font-semibold tracking-tight text-foreground md:text-5xl lg:text-6xl">
          {t(
            'Find a mentor who has walked your path.',
            '防溺水生存指南',
            '防溺水生存指南',
          )}
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground">
          {t(
            'Global Bridge connects you with mentors from the Chinese-speaking diaspora who have navigated visas, education, and careers abroad.',
            '#我來把你撈上岸 #留学伙伴 #职涯探索',
            '#我来把你捞上岸 #留學夥伴 #職涯探索',
          )}
        </p>
        <div className="mt-10 flex items-center justify-center gap-4">
          <Button asChild className="gap-2 px-6">
            <Link href="/discover">
              {t('Browse Mentors', '金牌救生員', '金牌救生员')}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

function StatsSection() {
  const { t } = useI18n();

  const stats = [
    { value: '500+', label: t('Active Mentors', '活跃救生员', '活躍救生員') },
    { value: '25+', label: t('Countries', '个国家') },
    {
      value: '2,000+',
      label: t('Sessions Completed', '已完成打撈', '已完成打捞'),
    },
  ];

  return (
    <section className="border-t border-border px-4 py-16">
      <div className="mx-auto flex max-w-4xl items-center justify-center gap-16">
        {stats.map((stat, i) => (
          <div
            key={stat.label}
            className="flex flex-col items-center text-center">
            <p className="text-3xl font-semibold tracking-tight text-foreground">
              {stat.value}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">{stat.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function HowItWorksSection() {
  const { t } = useI18n();

  const steps = [
    {
      step: '01',
      title: t('Search by Pathway', '按海域寻找', '按海域尋找'),
      description: t(
        'Filter mentors by origin, destination, industry, and language to find someone whose journey mirrors yours.',
        '依照来源地、目的地、业界和语言筛选，找出靠近你海域近的救生员。',
        '依照來源地、目的地、業界和語言篩選，找出靠近你海域近的救生員',
      ),
    },
    {
      step: '02',
      title: t('Explore Timelines', '探索时间线'),
      description: t(
        'Every mentor features a visual Pathway Timeline showing their journey from origin to current career.',
        '每位救生员都有一个视觉化的路径时间线，展示从起点到当前职业的旅程',
        '每位救生員都有一個視覺化的路徑時間線，展示從起點到當前職業的旅程',
      ),
    },
    {
      step: '03',
      title: t('Book a Session', '发送打捞申请', '發送打撈申請'),
      description: t(
        'Pick an available time slot, send a personalized request, and connect with your mentor across timezones.',
        '选择可用的时间段，发送打捞申请，救生员即刻出发。',
        '選擇可用的時間段，發送打撈申請，救生員即刻出發。',
      ),
    },
  ];

  return (
    <section className="border-t border-border px-4 py-20">
      <div className="mx-auto max-w-5xl">
        <h2 className="text-balance text-center text-2xl font-semibold text-foreground">
          {t('How it works', '使用方式')}
        </h2>
        <div className="mt-14 grid gap-12 md:grid-cols-3">
          {steps.map((step) => (
            <div key={step.step}>
              <span className="text-sm font-medium text-muted-foreground">
                {step.step}
              </span>
              <h3 className="mt-2 text-base font-medium text-foreground">
                {step.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {step.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function FeaturedMentorsSection({ mentors }: { mentors: Mentor[] }) {
  const { t } = useI18n();
  const featured = mentors.slice(0, 3);

  return (
    <section className="border-t border-border px-4 py-20">
      <div className="mx-auto max-w-5xl">
        <div className="mb-10 flex items-end justify-between">
          <h2 className="text-2xl font-semibold text-foreground">
            {t('Featured Mentors', '金牌救生員', '金牌救生员')}
          </h2>
          <Link
            href="/discover"
            className="hidden text-sm text-muted-foreground hover:text-foreground transition-colors md:inline-flex items-center gap-1">
            {t('View all', '查看全部')}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {featured.map((mentor) => (
            <MentorCard key={mentor.id} mentor={mentor} />
          ))}
        </div>
      </div>
    </section>
  );
}

function CTASection() {
  const { t } = useI18n();

  return (
    <section className="border-t border-border px-4 py-20">
      <div className="mx-auto max-w-2xl text-center">
        <h2 className="text-balance text-2xl font-semibold text-foreground">
          {t('Ready to start your journey?', '准备开始你的旅程？')}
        </h2>
        <p className="mx-auto mt-4 max-w-lg text-pretty text-sm text-muted-foreground leading-relaxed">
          {t(
            "Whether you're planning to study abroad, navigating visa processes, or pivoting your career, a mentor can make all the difference.",
            '无论你是计划出国留学、处理签证流程还是转行，来这里少游些弯路',
            '無論你是計划出國留學、處理簽證流程還是轉行，來這裡少游些彎路',
          )}
        </p>
        <div className="mt-8">
          <Button asChild className="gap-2 px-6">
            <Link href="/discover">
              {t('Get Started', '立即开始')}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

export default function HomePage() {
  const [mentors, setMentors] = useState<Mentor[]>(fallbackMentors);

  useEffect(() => {
    let mounted = true;
    async function loadMentors() {
      try {
        const res = await fetch('/api/mentors?limit=3');
        if (!res.ok) return;
        const data = await res.json();
        if (mounted && Array.isArray(data.mentors) && data.mentors.length > 0) {
          setMentors(data.mentors);
        }
      } catch {
        // Keep fallback data when API is unavailable.
      }
    }
    loadMentors();
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <>
      <HeroSection />
      <StatsSection />
      <HowItWorksSection />
      <FeaturedMentorsSection mentors={mentors} />
      <CTASection />
      <BecomeMentorModal />
    </>
  );
}
