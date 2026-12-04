import {useCallback, useEffect, useMemo, useState} from 'react';
import {CatalogSection} from './components/CatalogSection';
import {CreatorStudio} from './components/CreatorStudio';
import {HeroSection} from './components/HeroSection';
import {HomeUploadModal} from './components/HomeUploadModal';
import {HowItWorksSection} from './components/HowItWorksSection';
import {Navbar} from './components/Navbar';
import type {CatalogMeta, CatalogResponse, VideoItem} from './types';

function checkOwnerRoute(): boolean {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  return path === '/owner' || window.location.hash === '#/owner';
}

export default function App() {
  const [isOwnerRoute, setIsOwnerRoute] = useState<boolean>(checkOwnerRoute);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [defaultGroupUrl, setDefaultGroupUrl] = useState('https://t.me/tgfuntag123');
  const [meta, setMeta] = useState<CatalogMeta>({
    telegramConfigured: false,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [revealSecondsLeft, setRevealSecondsLeft] = useState(0);
  const ageVerified = revealSecondsLeft > 0;
  const [activeCategory, setActiveCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'views' | 'likes'>('newest');
  const [authToken, setAuthToken] = useState('');
  const [uploadModalOpen, setUploadModalOpen] = useState(false);

  useEffect(() => {
    const onPopState = () => setIsOwnerRoute(checkOwnerRoute());
    window.addEventListener('popstate', onPopState);
    window.addEventListener('hashchange', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('hashchange', onPopState);
    };
  }, []);

  const navigateTo = (target: '/' | '/owner') => {
    window.history.pushState({}, '', target);
    setIsOwnerRoute(target === '/owner');
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const loadCatalog = useCallback(async () => {
    try {
      const res = await fetch('/api/videos');
      if (!res.ok) {
        return;
      }
      const data = (await res.json()) as CatalogResponse;
      setVideos(data.videos || []);
      if (data.settings?.defaultGroupUrl) {
        setDefaultGroupUrl(data.settings.defaultGroupUrl);
      }
      if (data.meta) {
        setMeta(data.meta);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (revealSecondsLeft <= 0) {
      return;
    }
    const timer = window.setTimeout(() => {
      setRevealSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [revealSecondsLeft]);

  const triggerReveal = () => setRevealSecondsLeft(5);
  const toggleReveal = () => setRevealSecondsLeft((prev) => (prev > 0 ? 0 : 5));

  const categories = useMemo(() => {
    const unique = new Set<string>([
      'All',
      '18+ Exclusive',
      'Uncut Clips',
      'After Hours',
      'VIP Group',
    ]);
    for (const item of videos) {
      if (item.category) {
        unique.add(item.category);
      }
    }
    return Array.from(unique);
  }, [videos]);

  const filteredVideos = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = videos.filter((video) => {
      const matchesCategory = activeCategory === 'All' || video.category === activeCategory;
      const matchesQuery =
        !query ||
        video.title.toLowerCase().includes(query) ||
        (video.description || '').toLowerCase().includes(query) ||
        video.category.toLowerCase().includes(query);
      return matchesCategory && matchesQuery;
    });

    if (sortBy === 'views') {
      return [...filtered].sort((a, b) => b.views - a.views);
    }
    if (sortBy === 'likes') {
      return [...filtered].sort((a, b) => (b.likes ?? 120) - (a.likes ?? 120));
    }
    return filtered;
  }, [videos, activeCategory, searchQuery, sortBy]);

  const handleVideoOpen = async (id: string) => {
    setVideos((prev) =>
      prev.map((item) => (item.id === id ? {...item, views: item.views + 1} : item)),
    );
    try {
      await fetch(`/api/videos/${encodeURIComponent(id)}/view`, {method: 'POST'});
    } catch {
      // Non-blocking metric update
    }
  };

  const handleVideoLike = async (id: string) => {
    setVideos((prev) =>
      prev.map((item) =>
        item.id === id ? {...item, likes: (item.likes ?? 120) + 1} : item,
      ),
    );
    try {
      await fetch(`/api/videos/${encodeURIComponent(id)}/like`, {method: 'POST'});
    } catch {
      // Non-blocking metric update
    }
  };

  const handleDeleteVideo = async (id: string) => {
    if (!authToken) {
      return;
    }
    try {
      const res = await fetch(`/api/videos/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });
      if (res.ok) {
        setVideos((prev) => prev.filter((item) => item.id !== id));
      }
    } catch {
      // Ignore transient network failures
    }
  };

  if (isOwnerRoute) {
    return (
      <CreatorStudio
        videos={videos}
        defaultGroupUrl={defaultGroupUrl}
        authToken={authToken}
        onAuthenticated={(token) => setAuthToken(token)}
        onSignOut={() => setAuthToken('')}
        onBackToSite={() => navigateTo('/')}
        onVideoAdded={(video) => setVideos((prev) => [video, ...prev])}
        onVideosSynced={(added) => setVideos((prev) => [...added, ...prev])}
        onDeleteVideo={handleDeleteVideo}
        onGroupUrlUpdated={(url) => setDefaultGroupUrl(url)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-zinc-100 flex flex-col">
      <Navbar defaultGroupUrl={defaultGroupUrl} />

      <main className="flex-1">
        <HeroSection
          featuredVideo={videos[0]}
          totalVideos={videos.length}
          defaultGroupUrl={defaultGroupUrl}
          telegramConfigured={meta.telegramConfigured}
          ageVerified={ageVerified}
          revealSecondsLeft={revealSecondsLeft}
          isAuthenticated={Boolean(authToken)}
          onToggleAgeVerified={toggleReveal}
          onVideoOpen={handleVideoOpen}
          onOpenUpload={() => setUploadModalOpen(true)}
        />

        <CatalogSection
          videos={filteredVideos}
          categories={categories}
          activeCategory={activeCategory}
          searchQuery={searchQuery}
          sortBy={sortBy}
          ageVerified={ageVerified}
          revealSecondsLeft={revealSecondsLeft}
          isAdmin={Boolean(authToken)}
          isLoading={isLoading}
          onCategoryChange={setActiveCategory}
          onSearchChange={setSearchQuery}
          onSortChange={setSortBy}
          onRequestVerify={triggerReveal}
          onVideoOpen={handleVideoOpen}
          onVideoLike={handleVideoLike}
          onDelete={handleDeleteVideo}
          onOpenUpload={() => setUploadModalOpen(true)}
        />

        <HowItWorksSection defaultGroupUrl={defaultGroupUrl} />

        <section className="mx-auto max-w-7xl px-6 pb-12">
          <div className="rounded-xl border border-[#FF9900]/35 bg-[#141414] p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div>
              <p className="text-xs font-semibold text-[#FF9900] mb-1">
                Viral MMS · Official Telegram Group
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                Watch Full 18+ Viral MMS Clips in Our Telegram Group
              </h2>
              <p className="mt-1.5 text-sm text-zinc-400">
                Direct link:{' '}
                <a
                  href={defaultGroupUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-zinc-200 underline underline-offset-4 hover:text-[#FF9900] transition-colors"
                >
                  {defaultGroupUrl}
                </a>
              </p>
            </div>
            <a
              href={defaultGroupUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-2.5 text-sm font-bold text-black bg-[#FF9900] hover:bg-[#ffaa2b] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Open Telegram Group
            </a>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-800/80 py-8 px-6">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <p>Viral MMS · 18+ Adult &amp; Nudity Advisory · Consenting Adults Only</p>
          <div className="flex flex-wrap items-center gap-6">
            <a href="#catalog" className="hover:text-[#FF9900] transition-colors">
              Trending
            </a>
            <a href="#warning" className="hover:text-[#FF9900] transition-colors">
              18+ Warning
            </a>
            <a
              href={defaultGroupUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#FF9900] hover:text-[#ffaa2b] font-medium transition-colors"
            >
              {defaultGroupUrl}
            </a>
            <button
              type="button"
              onClick={() => setUploadModalOpen(true)}
              className="hover:text-[#FF9900] transition-colors cursor-pointer"
            >
              Owner Upload
            </button>
          </div>
        </div>
      </footer>

      <HomeUploadModal
        isOpen={uploadModalOpen}
        authToken={authToken}
        defaultGroupUrl={defaultGroupUrl}
        onClose={() => setUploadModalOpen(false)}
        onAuthenticated={(token) => setAuthToken(token)}
        onSignOut={() => setAuthToken('')}
        onOpenFullStudio={() => {
          setUploadModalOpen(false);
          navigateTo('/owner');
        }}
        onVideoAdded={(video) => setVideos((prev) => [video, ...prev])}
        onVideosSynced={(added) => setVideos((prev) => [...added, ...prev])}
      />
    </div>
  );
}
