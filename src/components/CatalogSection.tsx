import {Lock, Search, Upload} from 'lucide-react';
import React from 'react';
import type {VideoItem} from '../types';
import {VideoCard} from './VideoCard';

interface CatalogSectionProps {
  videos: VideoItem[];
  categories: string[];
  activeCategory: string;
  searchQuery: string;
  sortBy: 'newest' | 'views' | 'likes';
  ageVerified: boolean;
  revealSecondsLeft: number;
  isAdmin: boolean;
  isLoading: boolean;
  onCategoryChange: (cat: string) => void;
  onSearchChange: (q: string) => void;
  onSortChange: (sort: 'newest' | 'views' | 'likes') => void;
  onRequestVerify: () => void;
  onVideoOpen: (id: string) => void;
  onVideoLike: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenUpload: () => void;
}

export const CatalogSection: React.FC<CatalogSectionProps> = ({
  videos,
  categories,
  activeCategory,
  searchQuery,
  sortBy,
  ageVerified,
  revealSecondsLeft,
  isAdmin,
  isLoading,
  onCategoryChange,
  onSearchChange,
  onSortChange,
  onRequestVerify,
  onVideoOpen,
  onVideoLike,
  onDelete,
  onOpenUpload,
}) => {
  return (
    <section id="catalog" className="mx-auto max-w-7xl px-6 py-8">
      <div
        id="collections"
        className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6"
      >
        <div className="flex items-center gap-1 p-1 bg-[#141414] border border-zinc-800 rounded-lg overflow-x-auto">
          {categories.map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => onCategoryChange(cat)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'bg-[#FF9900] text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#141414] border border-zinc-800 rounded-lg">
            {(
              [
                {key: 'newest', label: 'Newest'},
                {key: 'views', label: 'Most Viewed'},
                {key: 'likes', label: 'Top Rated'},
              ] as const
            ).map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => onSortChange(option.key)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sortBy === option.key
                    ? 'bg-zinc-800 text-[#FF9900]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search videos..."
              aria-label="Search videos"
              className="w-full pl-9 pr-3 py-2 text-sm bg-[#141414] border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#FF9900]/70"
            />
          </div>

          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-200 bg-[#141414] hover:bg-[#1f1f1f] border border-zinc-800 hover:border-[#FF9900]/50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isAdmin ? (
              <Upload className="w-3.5 h-3.5 text-[#FF9900]" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-[#FF9900]" />
            )}
            Upload
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((slot) => (
            <div
              key={slot}
              className="rounded-xl border border-zinc-800 bg-[#141414] overflow-hidden"
            >
              <div className="aspect-video bg-zinc-900" />
              <div className="p-4 space-y-3">
                <div className="h-4 w-3/4 bg-zinc-800 rounded" />
                <div className="h-3 w-1/2 bg-zinc-800/80 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : videos.length === 0 ? (
        <div className="rounded-xl border border-zinc-800 bg-[#141414] p-12 text-center">
          <p className="font-display text-lg font-medium text-zinc-200">
            {searchQuery.trim() || activeCategory !== 'All'
              ? 'No matching videos found'
              : 'No videos or photos uploaded yet'}
          </p>
          <p className="mt-1 text-sm text-zinc-400">
            {searchQuery.trim() || activeCategory !== 'All'
              ? 'Clear your search filter or switch category.'
              : 'New Viral MMS clips will appear here once published by the site owner.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {videos.map((video) => (
            <VideoCard
              key={video.id}
              video={video}
              ageVerified={ageVerified}
              revealSecondsLeft={revealSecondsLeft}
              isAdmin={isAdmin}
              onRequestVerify={onRequestVerify}
              onVideoOpen={onVideoOpen}
              onVideoLike={onVideoLike}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </section>
  );
};
