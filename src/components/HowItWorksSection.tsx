import {ShieldAlert} from 'lucide-react';
import React from 'react';

interface HowItWorksSectionProps {
  defaultGroupUrl: string;
}

export const HowItWorksSection: React.FC<HowItWorksSectionProps> = ({defaultGroupUrl}) => {
  const cleanGroupLabel = defaultGroupUrl.replace(/^https?:\/\//i, '');
  const steps = [
    {
      index: '01. Curated & Synced Daily',
      body: `Fresh 18+ previews and photo drops are added privately by the owner and synced directly from ${cleanGroupLabel}.`,
    },
    {
      index: '02. 5-Second Auto-Blur Previews',
      body: 'Every thumbnail and photo stays lightly blurred by default. Tap 18+ Reveal or any locked card to view clearly for 5 seconds before it blurs again.',
    },
    {
      index: '03. Watch Full Clips in Telegram',
      body: 'Click any unlocked Viral MMS card to jump straight to that exact post inside the official Telegram group and watch the full video.',
    },
  ];

  return (
    <section id="how-it-works" className="mx-auto max-w-7xl px-6 py-12 border-t border-zinc-800/80">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold text-[#FF9900] mb-2">Viral MMS Directory</p>
        <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance">
          How Viral MMS Works
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-zinc-400">
          Browse blurred 18+ previews safely on the web with a 5-second reveal timer, then open any
          card to watch the full post inside Telegram.
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
        {steps.map((step) => (
          <div
            key={step.index}
            className="rounded-xl border border-zinc-800/90 bg-[#141414] p-6"
          >
            <h3 className="font-display text-lg font-semibold text-white">{step.index}</h3>
            <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">{step.body}</p>
          </div>
        ))}
      </div>

      <div
        id="warning"
        className="mt-8 rounded-xl border border-amber-500/30 bg-[#14120e] p-6 flex flex-col sm:flex-row items-start gap-4"
      >
        <ShieldAlert className="w-6 h-6 text-[#FF9900] shrink-0 mt-0.5" />
        <div className="space-y-1.5">
          <h3 className="font-display text-base font-bold text-white">
            18+ Adult Content &amp; Nudity Disclaimer
          </h3>
          <p className="text-xs sm:text-sm leading-relaxed text-zinc-300">
            <strong className="text-[#FF9900]">Notice:</strong> Viral MMS is strictly restricted to
            adults aged 18 and older (or the age of majority in your jurisdiction). Linked Telegram
            posts and previews may contain nudity, mature themes, and adult entertainment intended
            exclusively for consenting adults. If you are under 18 or find mature content
            offensive, please leave this website immediately.
          </p>
        </div>
      </div>
    </section>
  );
};
