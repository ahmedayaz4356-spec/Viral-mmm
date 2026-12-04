import {ArrowUpRight, Check, Copy, Film, Lock, Play, ThumbsUp, Trash2, X} from 'lucide-react';
import React, {useState} from 'react';
import type {VideoItem} from '../types';

interface VideoCardProps {
  video: VideoItem;
  ageVerified: boolean;
  revealSecondsLeft: number;
  isAdmin: boolean;
  onRequestVerify: () => void;
  onVideoOpen: (id: string) => void;
  onVideoLike: (id: string) => void;
  onDelete: (id: string) => void;
}

export const VideoCard: React.FC<VideoCardProps> = ({
  video,
  ageVerified,
  revealSecondsLeft,
  isAdmin,
  onRequestVerify,
  onVideoOpen,
  onVideoLike,
  onDelete,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [liked, setLiked] = useState(false);
  const [playerOpen, setPlayerOpen] = useState(false);

  const likesCount = video.likes ?? 120;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(video.telegramUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard failure in restricted iframes
    }
  };

  const handleLike = () => {
    if (liked) {
      return;
    }
    setLiked(true);
    onVideoLike(video.id);
  };

  const handleOpenPreviewPlayer = () => {
    if (!ageVerified) {
      onRequestVerify();
    }
    setPlayerOpen(true);
    onVideoOpen(video.id);
  };

  const mediaBody = (
    <div className="aspect-video relative overflow-hidden bg-zinc-900">
      {video.thumbnailUrl && !imgFailed ? (
        <img
          src={video.thumbnailUrl}
          alt={video.title}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`h-full w-full object-cover transition-all duration-300 ${
            ageVerified ? 'group-hover:scale-[1.03]' : 'blur-[5px] scale-[1.03]'
          }`}
        />
      ) : video.videoUrl ? (
        <video
          src={video.videoUrl}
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
        <div
          className={`h-full w-full bg-gradient-to-br from-zinc-900 via-[#171717] to-zinc-950 flex flex-col items-center justify-center p-5 text-center transition-all duration-300 ${
            !ageVerified ? 'blur-[4px]' : ''
          }`}
        >
          <Film className="w-7 h-7 text-zinc-600 mb-2" />
          <span className="font-display text-sm font-medium text-zinc-400 line-clamp-2">
            {video.title}
          </span>
        </div>
      )}

      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />

      {!ageVerified ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/20 p-4 text-center">
          <div className="inline-flex items-center gap-1.5 rounded-md bg-black/75 border border-zinc-700/80 px-2.5 py-1">
            <Lock className="w-3.5 h-3.5 text-[#FF9900]" />
            <span className="text-xs font-semibold text-white">18+ · Tap for 5s Preview</span>
          </div>
        </div>
      ) : (
        <>
          <div className="absolute top-2.5 left-2.5 rounded bg-black/80 border border-zinc-700 px-2 py-0.5 text-[11px] font-mono font-bold text-[#FF9900] tabular-nums">
            {revealSecondsLeft}s
          </div>

          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-150 pointer-events-none">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF9900] px-3 py-1.5 text-xs font-bold text-black shadow-lg">
              <Play className="w-3.5 h-3.5 fill-black" />
              {video.videoUrl ? 'Play 5s Clip Preview' : 'Open Full Clip in Telegram'}
            </span>
          </div>

          <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5 rounded bg-black/85 px-2 py-0.5 text-[11px] font-mono font-medium text-zinc-100 tabular-nums border border-zinc-800">
            <span className="text-[#FF9900] font-bold">HD</span>
            <span aria-hidden="true">·</span>
            <span>{video.duration}</span>
          </div>
        </>
      )}
    </div>
  );

  return (
    <>
      <article className="group rounded-xl overflow-hidden bg-[#141414] border border-zinc-800/90 hover:border-[#FF9900]/60 transition-colors flex flex-col">
        {!ageVerified ? (
          <button
            type="button"
            onClick={onRequestVerify}
            className="block w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FF9900]"
          >
            {mediaBody}
          </button>
        ) : video.videoUrl ? (
          <button
            type="button"
            onClick={handleOpenPreviewPlayer}
            className="block w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FF9900]"
          >
            {mediaBody}
          </button>
        ) : (
          <a
            href={video.telegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onVideoOpen(video.id)}
            className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FF9900]"
          >
            {mediaBody}
          </a>
        )}

        <div className="p-4 flex-1 flex flex-col justify-between">
          <div>
            {ageVerified ? (
              <a
                href={video.telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onVideoOpen(video.id)}
                className="font-display text-base font-semibold text-zinc-100 group-hover:text-[#FF9900] leading-snug line-clamp-2 transition-colors"
              >
                {video.title}
              </a>
            ) : (
              <button
                type="button"
                onClick={onRequestVerify}
                className="text-left font-display text-base font-semibold text-zinc-100 hover:text-[#FF9900] leading-snug line-clamp-2 transition-colors cursor-pointer"
              >
                {video.title}
              </button>
            )}

            {video.description && (
              <p className="mt-1 text-xs text-zinc-400 line-clamp-2 leading-relaxed">
                {video.description}
              </p>
            )}

            <p className="mt-1.5 text-xs text-zinc-500 truncate">
              <span className="text-[#FF9900] font-medium">{video.advisory || '18+ Mature'}</span> ·{' '}
              {video.category} ·{' '}
              <span className="font-mono tabular-nums">{video.views.toLocaleString()}</span> views
            </p>
          </div>

          <div className="mt-3.5 pt-3 border-t border-zinc-800/90 flex items-center justify-between gap-2">
            {ageVerified ? (
              <a
                href={video.telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onVideoOpen(video.id)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF9900] hover:text-[#ffaa2b] transition-colors whitespace-nowrap shrink-0"
              >
                Full Video in Telegram
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            ) : (
              <button
                type="button"
                onClick={onRequestVerify}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF9900] hover:text-[#ffaa2b] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Tap for 5s Reveal
              </button>
            )}

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleLike}
                aria-label={`Like ${video.title}`}
                className={`inline-flex items-center gap-1 px-2 py-1 text-xs border rounded transition-colors whitespace-nowrap cursor-pointer ${
                  liked
                    ? 'text-[#FF9900] border-[#FF9900]/40 bg-[#FF9900]/10'
                    : 'text-zinc-300 hover:text-white bg-[#1C1C1C] hover:bg-zinc-800 border-zinc-800'
                }`}
              >
                <ThumbsUp className="w-3 h-3" />
                <span className="font-mono tabular-nums">{likesCount}</span>
              </button>

              <button
                type="button"
                onClick={handleCopy}
                aria-label={`Copy Telegram link for ${video.title}`}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs text-zinc-300 hover:text-white bg-[#1C1C1C] hover:bg-zinc-800 border border-zinc-800 rounded transition-colors whitespace-nowrap cursor-pointer"
              >
                {copied ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                {copied ? 'Copied' : 'Copy'}
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onDelete(video.id)}
                  aria-label={`Delete ${video.title}`}
                  className="inline-flex items-center justify-center p-1 text-zinc-400 hover:text-rose-400 bg-[#1C1C1C] hover:bg-zinc-800 border border-zinc-800 rounded transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </article>

      {playerOpen && video.videoUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={video.title}
        >
          <div className="w-full max-w-3xl rounded-xl border border-zinc-800 bg-[#141414] overflow-hidden">
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-zinc-800">
              <div className="min-w-0">
                <p className="font-display text-sm sm:text-base font-semibold text-white truncate">
                  {video.title}
                </p>
                <p className="text-xs text-zinc-400 font-mono tabular-nums">
                  {ageVerified ? `Auto-blur in ${revealSecondsLeft}s` : 'Preview blurred (locked)'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlayerOpen(false)}
                aria-label="Close video preview"
                className="p-1.5 text-zinc-400 hover:text-white rounded-lg bg-zinc-900 border border-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative bg-black aspect-video">
              <video
                src={video.videoUrl}
                controls={ageVerified}
                autoPlay
                playsInline
                className={`w-full h-full object-contain transition-all duration-300 ${
                  ageVerified ? '' : 'blur-[8px] pointer-events-none'
                }`}
              />
              {!ageVerified && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 p-6 text-center">
                  <Lock className="w-6 h-6 text-[#FF9900] mb-2" />
                  <p className="font-display text-base font-semibold text-white">
                    5-Second Preview Ended
                  </p>
                  <p className="mt-1 text-xs text-zinc-300 max-w-xs">
                    Unlock another 5-second preview or open the full release in Telegram.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={onRequestVerify}
                      className="px-4 py-2 text-xs font-bold text-black bg-[#FF9900] hover:bg-[#ffaa2b] rounded-lg cursor-pointer"
                    >
                      Unlock 5s Again
                    </button>
                    <a
                      href={video.telegramUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-lg"
                    >
                      Open in Telegram
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#FF9900]" />
                    </a>
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 text-xs">
              <span className="text-zinc-400">
                {video.advisory || '18+ Mature'} · {video.category}
              </span>
              <a
                href={video.telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 font-bold text-black bg-[#FF9900] hover:bg-[#ffaa2b] rounded-lg"
              >
                Open Full Clip in Telegram
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
