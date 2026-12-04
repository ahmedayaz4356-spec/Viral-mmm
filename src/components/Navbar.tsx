import {ArrowUpRight} from 'lucide-react';
import React from 'react';

interface NavbarProps {
  defaultGroupUrl: string;
}

export const Navbar: React.FC<NavbarProps> = ({defaultGroupUrl}) => {
  return (
    <header className="sticky top-0 z-40 border-b border-zinc-800/90 bg-[#0A0A0A]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-3.5">
        <a
          href="#"
          className="inline-flex items-center font-display text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF9900] rounded-sm"
        >
          <span>Viral</span>
          <span className="ml-0.5 rounded bg-[#FF9900] px-1.5 py-0.5 text-black font-bold leading-none">
            MMS
          </span>
        </a>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-400">
          <a
            href="#catalog"
            className="hover:text-[#FF9900] transition-colors whitespace-nowrap shrink-0 underline-offset-4 hover:underline"
          >
            Trending
          </a>
          <a
            href="#collections"
            className="hover:text-[#FF9900] transition-colors whitespace-nowrap shrink-0 underline-offset-4 hover:underline"
          >
            Categories
          </a>
          <a
            href="#warning"
            className="hover:text-[#FF9900] transition-colors whitespace-nowrap shrink-0 underline-offset-4 hover:underline"
          >
            18+ Warning
          </a>
          <a
            href="#how-it-works"
            className="hover:text-[#FF9900] transition-colors whitespace-nowrap shrink-0 underline-offset-4 hover:underline"
          >
            How It Works
          </a>
        </nav>

        <a
          href={defaultGroupUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-bold text-black bg-[#FF9900] hover:bg-[#ffaa2b] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF9900]"
        >
          Join Telegram
          <ArrowUpRight className="w-4 h-4" />
        </a>
      </div>
    </header>
  );
};
