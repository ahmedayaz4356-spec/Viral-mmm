import {AlertTriangle, ArrowUpRight, Lock, Play, ShieldCheck, Upload} from 'lucide-react';
import React, {useState} from 'react';
import type {VideoItem} from '../types';

interface HeroSectionProps {
  featuredVideo: VideoItem | undefined;
  totalVideos: number;
  defaultGroupUrl: string;
  telegramConfigured: boolean;
  ageVerified: boolean;
  revealSecondsLeft: number;
  isAuthenticated: boolean;
  onToggleAgeVerified: () => void;
  onVideoOpen: (id: string) => void;
  onOpenUpload: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  featuredVideo,
  totalVideos,
  defaultGroupUrl,
  telegramConfigured,
  ageVerified,
  revealSecondsLeft,
  isAuthenticated,
  onToggleAgeVerified,
  onVideoOpen,
  onOpenUpload,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  let groupDisplay = 't.me/tgfuntag123';
  try {
    const parsed = new URL(defaultGroupUrl);
    groupDisplay = `${parsed.hostname}${parsed.pathname}`;
  } catch {
    groupDisplay = defaultGroupUrl;
  }

  return (
    <section className="mx-auto max-w-7xl px-6 pt-8 pb-6">
      <div className="mb-6 rounded-xl border border-amber-500/30 bg-[#14120e] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5 text-xs text-zinc-200">
          <AlertTriangle className="w-4 h-4 text-[#FF9900] shrink-0 mt-0.5 sm:mt-0" />
          <p>
            <strong className="text-[#FF9900] font-semibold">18+ Nudity &amp; Adult Warning:</strong>{' '}
            Viral MMS keeps every photo blurred by default. Tapping 18+ reveals previews for{' '}
            <span className="font-mono font-semibold text-white">5s</span> before auto-blurring
            again.
          </p>
        </div>
        {!ageVerified && (
          <button
            type="button"
            onClick={onToggleAgeVerified}
            className="px-3 py-1.5 text-xs font-bold text-black bg-[#FF9900] hover:bg-[#ffaa2b] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Confirm 18+
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-between py-2">
          <div>
            <p className="text-xs font-semibold tracking-wide text-[#FF9900] mb-3">
              18+ Adults Only · Viral MMS Telegram Directory
            </p>
            <h1 className="text-balance font-display text-4xl sm:text-5xl font-bold tracking-tight text-white leading-[1.08]">
              Viral MMS — Watch Full Clips Straight in Telegram.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-zinc-400">
              Browse Viral MMS previews with soft blur protection. Confirm you are 18+ to reveal
              thumbnails and open full videos directly inside our Telegram group.
            </p>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-3.5">
            {!ageVerified ? (
              <button
                type="button"
                onClick={onToggleAgeVerified}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-black bg-[#FF9900] hover:bg-[#ffaa2b] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF9900]"
              >
                <ShieldCheck className="w-4 h-4" />
                I am 18+ · Reveal Viral MMS
              </button>
            ) : (
              <a
                href="#catalog"
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-black bg-[#FF9900] hover:bg-[#ffaa2b] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF9900]"
              >
                <Play className="w-4 h-4 fill-black" />
                Browse Viral MMS
              </a>
            )}

            <a
              href={defaultGroupUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-zinc-200 bg-[#161616] hover:bg-[#1f1f1f] border border-zinc-800 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500"
            >
              Open Telegram Group
              <ArrowUpRight className="w-4 h-4 text-[#FF9900]" />
            </a>

            <button
              type="button"
              onClick={onOpenUpload}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-zinc-200 bg-[#161616] hover:bg-[#1f1f1f] border border-zinc-800 hover:border-[#FF9900]/50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF9900]"
            >
              {isAuthenticated ? (
                <Upload className="w-4 h-4 text-[#FF9900]" />
              ) : (
                <Lock className="w-4 h-4 text-[#FF9900]" />
              )}
              {isAuthenticated ? 'Upload Media' : 'Owner Upload'}
            </button>
          </div>
        </div>

        <div className="lg:col-span-6">
          {featuredVideo ? (
            <div className="relative h-full min-h-[280px] lg:min-h-[330px] rounded-xl overflow-hidden border border-zinc-800 bg-[#141414] group">
              {featuredVideo.thumbnailUrl && !imgFailed ? (
                <img
                  src={featuredVideo.thumbnailUrl}
                  alt={featuredVideo.title}
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className={`h-full w-full object-cover transition-all duration-300 ${
                    ageVerified ? 'group-hover:scale-[1.03]' : 'blur-[5px] scale-[1.03]'
                  }`}
                />
              ) : featuredVideo.videoUrl ? (
                <video
                  src={featuredVideo.videoUrl}
                  muted
                  playsInline
                  loop
                  autoPlay={ageVerified}
                  preload="metadata"
                  className={`h-full w-full object-cover transition-all duration-300 ${
                    ageVerified ? 'group-hover:scale-[1.03]' : 'blur-[5px] scale-[1.03]'
                  }`}
                />
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-zinc-900 via-[#171717] to-zinc-950 flex items-center justify-center p-8">
                  <p className="font-display text-2xl font-semibold text-zinc-300 text-center">
                    {featuredVideo.title}
                  </p>
                </div>
              )}

              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />

              {!ageVerified ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-black/25">
                  <div className="mb-3 inline-flex items-center gap-1.5 rounded bg-[#FF9900] px-2.5 py-1 text-xs font-bold text-black">
                    <Lock className="w-3.5 h-3.5" />
                    18+ NUDITY &amp; MATURE GATE
                  </div>
                  <p className="font-display text-lg font-semibold text-white">
                    Confirm 18+ to Reveal (5s)
                  </p>
                  <p className="mt-1 text-xs text-zinc-200 max-w-xs">
                    Unblurs previews for 5 seconds so you can inspect and open straight in Telegram.
                  </p>
                  <button
                    type="button"
                    onClick={onToggleAgeVerified}
                    className="mt-4 px-4 py-2 text-xs font-bold text-black bg-[#FF9900] hover:bg-[#ffaa2b] rounded-lg transition-colors cursor-pointer"
                  >
                    Yes, I am 18+ (5s Preview)
                  </button>
                </div>
              ) : (
                <a
                  href={featuredVideo.telegramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onVideoOpen(featuredVideo.id)}
                  className="absolute inset-0 flex flex-col justify-between p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FF9900]"
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded bg-[#FF9900] px-2 py-0.5 text-[11px] font-bold text-black font-mono tabular-nums">
                      AUTO-BLUR IN {revealSecondsLeft}s
                    </span>
                    <span className="rounded bg-black/80 px-2 py-0.5 font-mono text-xs text-white border border-zinc-700 tabular-nums">
                      HD · {featuredVideo.duration}
                    </span>
                  </div>

                  <div className="flex items-end justify-between gap-4">
                    <div>
                      <p className="text-xs text-zinc-300 mb-1">
                        {featuredVideo.category} ·{' '}
                        <span className="font-mono tabular-nums">
                          {featuredVideo.views.toLocaleString()}
                        </span>{' '}
                        views · Opens in Telegram
                      </p>
                      <h2 className="font-display text-xl sm:text-2xl font-bold text-white leading-snug group-hover:text-[#FF9900] transition-colors">
                        {featuredVideo.title}
                      </h2>
                    </div>
                    <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#FF9900] text-black shrink-0 shadow-lg">
                      <Play className="w-4 h-4 fill-black ml-0.5" />
                    </span>
                  </div>
                </a>
              )}
            </div>
          ) : (
            <div className="h-full min-h-[280px] lg:min-h-[330px] rounded-xl border border-zinc-800 bg-[#141414] flex flex-col items-center justify-center p-8 text-center">
              <div className="w-11 h-11 rounded-xl bg-[#FF9900]/15 border border-[#FF9900]/30 flex items-center justify-center mb-4">
                <Play className="w-5 h-5 text-[#FF9900]" />
              </div>
              <h2 className="font-display text-xl font-bold text-white">
                Viral MMS · Official Group Feed
              </h2>
              <p className="mt-2 text-sm text-zinc-400 max-w-sm">
                No clips have been published yet. Join the Telegram group directly or wait for the
                owner to post new Viral MMS releases.
              </p>
              <a
                href={defaultGroupUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-black bg-[#FF9900] hover:bg-[#ffaa2b] rounded-lg transition-colors"
              >
                Open {groupDisplay}
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </div>
      </div>

      <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-6 border-y border-zinc-800/90 py-4">
        <div>
          <p className="text-xs text-zinc-500">Viral MMS Clips</p>
          <p className="mt-1 font-mono text-xl font-bold text-white tabular-nums">
            {totalVideos}
          </p>
        </div>

        <div>
          <p className="text-xs text-zinc-500">Telegram Group</p>
          <p className="mt-1 text-sm font-medium text-[#FF9900] truncate" title={groupDisplay}>
            {groupDisplay}
          </p>
        </div>

        <div>
          <p className="text-xs text-zinc-500">Upload Access</p>
          <p className="mt-1 text-sm font-medium text-zinc-200">
            {telegramConfigured ? 'Owner + Telegram Bot' : 'Owner Only'}
          </p>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-zinc-500">18+ Nudity Gate</p>
            <p className="mt-1 text-sm font-medium text-zinc-200 font-mono tabular-nums">
              {ageVerified ? `Revealed (${revealSecondsLeft}s)` : 'Blurred (Locked)'}
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleAgeVerified}
            className="px-3 py-1.5 text-xs font-semibold text-zinc-200 bg-[#161616] hover:bg-zinc-800 border border-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {ageVerified ? 'Blur Now' : 'Reveal 5s'}
          </button>
        </div>
      </div>
    </section>
  );
};
