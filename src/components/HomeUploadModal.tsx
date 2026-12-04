import {
  AlertCircle,
  Bot,
  Camera,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  Images,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  ShieldCheck,
  Upload,
  Video,
  X,
} from 'lucide-react';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import type {AuthStatusResponse, TelegramBotStatus, VideoItem} from '../types';

interface HomeUploadModalProps {
  isOpen: boolean;
  authToken: string;
  defaultGroupUrl: string;
  onClose: () => void;
  onAuthenticated: (token: string) => void;
  onSignOut: () => void;
  onOpenFullStudio: () => void;
  onVideoAdded: (video: VideoItem) => void;
  onVideosSynced: (videos: VideoItem[]) => void;
}

const CATEGORIES = [
  '18+ Exclusive',
  'Uncut Clips',
  'After Hours',
  'VIP Group',
  'Nightlife',
  'Behind the Scenes',
];

const ADVISORIES = [
  '18+ Mature',
  'Nudity Advisory',
  'Uncensored in TG',
  'VIP Members Only',
];

function formatSeconds(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return '00:00';
  }
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

async function extractVideoMetadata(
  file: File,
): Promise<{duration: string; thumbnailBlob: Blob | null}> {
  return new Promise((resolve) => {
    let settled = false;
    const objectUrl = URL.createObjectURL(file);
    const videoEl = document.createElement('video');
    videoEl.preload = 'metadata';
    videoEl.muted = true;
    videoEl.playsInline = true;

    const finish = (result: {duration: string; thumbnailBlob: Blob | null}) => {
      if (settled) {
        return;
      }
      settled = true;
      window.clearTimeout(timer);
      URL.revokeObjectURL(objectUrl);
      resolve(result);
    };

    const timer = window.setTimeout(() => {
      finish({duration: formatSeconds(videoEl.duration), thumbnailBlob: null});
    }, 3000);

    videoEl.src = objectUrl;

    videoEl.onloadeddata = () => {
      const durationStr = formatSeconds(videoEl.duration);
      if (!Number.isFinite(videoEl.duration) || videoEl.duration <= 0) {
        finish({duration: durationStr, thumbnailBlob: null});
        return;
      }
      const seekTo = Math.min(1.5, Math.max(0.1, videoEl.duration * 0.15));
      videoEl.currentTime = seekTo;

      videoEl.onseeked = () => {
        try {
          const canvas = document.createElement('canvas');
          const width = videoEl.videoWidth || 1280;
          const height = videoEl.videoHeight || 720;
          canvas.width = Math.min(width, 1280);
          canvas.height = Math.round((canvas.width / width) * height);
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            finish({duration: durationStr, thumbnailBlob: null});
            return;
          }
          ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
          canvas.toBlob(
            (blob) => finish({duration: durationStr, thumbnailBlob: blob}),
            'image/jpeg',
            0.88,
          );
        } catch {
          finish({duration: durationStr, thumbnailBlob: null});
        }
      };
    };

    videoEl.onerror = () => {
      finish({duration: '00:00', thumbnailBlob: null});
    };
  });
}

export const HomeUploadModal: React.FC<HomeUploadModalProps> = ({
  isOpen,
  authToken,
  defaultGroupUrl,
  onClose,
  onAuthenticated,
  onSignOut,
  onOpenFullStudio,
  onVideoAdded,
  onVideosSynced,
}) => {
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse>({
    authenticated: false,
    needsAdminSetup: false,
    envPasscodeActive: false,
    ownerEmailRequired: false,
    telegramConfigured: false,
  });
  const [statusLoading, setStatusLoading] = useState(true);
  const [ownerEmailInput, setOwnerEmailInput] = useState('');
  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [mode, setMode] = useState<'video' | 'batch-videos' | 'photo' | 'batch-photos'>('video');
  const [videoSubMode, setVideoSubMode] = useState<'file' | 'link'>('file');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [advisory, setAdvisory] = useState(ADVISORIES[0]);
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [duration, setDuration] = useState('04:00');
  const [telegramUrl, setTelegramUrl] = useState(defaultGroupUrl);
  const [thumbnailUrlInput, setThumbnailUrlInput] = useState('');
  const [sendToTelegramBot, setSendToTelegramBot] = useState(false);

  const [botStatus, setBotStatus] = useState<TelegramBotStatus | null>(null);
  const [selectedVideoFile, setSelectedVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState('');
  const [batchVideoFiles, setBatchVideoFiles] = useState<Array<{file: File; duration: string}>>([]);
  const [batchPhotoFiles, setBatchPhotoFiles] = useState<File[]>([]);
  const [batchPreviewUrls, setBatchPreviewUrls] = useState<string[]>([]);
  const [thumbnailBlob, setThumbnailBlob] = useState<Blob | null>(null);
  const [previewObjectUrl, setPreviewObjectUrl] = useState('');

  const [publishBusy, setPublishBusy] = useState(false);
  const [publishError, setPublishError] = useState('');
  const [publishSuccess, setPublishSuccess] = useState('');

  const previewUrlRef = useRef('');
  const videoPreviewUrlRef = useRef('');
  const videoElementRef = useRef<HTMLVideoElement | null>(null);
  const batchUrlsRef = useRef<string[]>([]);

  const loadBotStatus = useCallback(async (token: string) => {
    if (!token) {
      return;
    }
    try {
      const res = await fetch('/api/telegram/status', {
        headers: {Authorization: `Bearer ${token}`},
      });
      if (res.ok) {
        const data = (await res.json()) as TelegramBotStatus;
        setBotStatus(data);
      }
    } catch {
      // Non-blocking status check
    }
  }, []);

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const res = await fetch('/api/auth/status', {
        headers: authToken ? {Authorization: `Bearer ${authToken}`} : {},
      });
      if (res.ok) {
        const data = (await res.json()) as AuthStatusResponse;
        setAuthStatus(data);
        if (authToken && !data.authenticated) {
          onSignOut();
        } else if (data.authenticated && authToken) {
          void loadBotStatus(authToken);
        }
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setStatusLoading(false);
    }
  }, [authToken, loadBotStatus, onSignOut]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setAuthError('');
    setPublishError('');
    setPublishSuccess('');
    void loadStatus();
  }, [isOpen, loadStatus]);

  useEffect(() => {
    setTelegramUrl((prev) => (prev ? prev : defaultGroupUrl));
  }, [defaultGroupUrl]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
      if (videoPreviewUrlRef.current) {
        URL.revokeObjectURL(videoPreviewUrlRef.current);
      }
      for (const url of batchUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  const setSafePreviewBlob = (blob: Blob | null) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = '';
    }
    setThumbnailBlob(blob);
    if (blob) {
      const nextUrl = URL.createObjectURL(blob);
      previewUrlRef.current = nextUrl;
      setPreviewObjectUrl(nextUrl);
    } else {
      setPreviewObjectUrl('');
    }
  };

  const setSafeVideoPreview = (file: File | null) => {
    if (videoPreviewUrlRef.current) {
      URL.revokeObjectURL(videoPreviewUrlRef.current);
      videoPreviewUrlRef.current = '';
    }
    setSelectedVideoFile(file);
    if (file) {
      const nextUrl = URL.createObjectURL(file);
      videoPreviewUrlRef.current = nextUrl;
      setVideoPreviewUrl(nextUrl);
    } else {
      setVideoPreviewUrl('');
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const endpoint = authStatus.needsAdminSetup ? '/api/auth/setup' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          passcode,
          ownerEmail: ownerEmailInput,
        }),
      });
      const data = (await res.json()) as {token?: string; error?: string};
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Authentication failed.');
      } else {
        setPasscode('');
        onAuthenticated(data.token);
      }
    } catch {
      setAuthError('Network error during authentication.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVideoFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      return;
    }
    setSafeVideoPreview(file);
    if (!title.trim()) {
      const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
      setTitle(cleanName.slice(0, 100));
    }
    const extracted = await extractVideoMetadata(file);
    setDuration(extracted.duration);
    if (extracted.thumbnailBlob) {
      setSafePreviewBlob(extracted.thumbnailBlob);
    }
  };

  const handleBatchVideoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files).slice(0, 10) : [];
    const results: Array<{file: File; duration: string}> = [];
    for (const file of files) {
      const meta = await extractVideoMetadata(file);
      results.push({file, duration: meta.duration});
    }
    setBatchVideoFiles(results);
  };

  const handleImageFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      return;
    }
    if (mode === 'photo' && !title.trim()) {
      const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
      setTitle(cleanName.slice(0, 100));
    }
    setSafePreviewBlob(file);
  };

  const handleBatchPhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    for (const url of batchUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    const files = e.target.files ? Array.from(e.target.files).slice(0, 20) : [];
    const urls = files.map((file) => URL.createObjectURL(file));
    batchUrlsRef.current = urls;
    setBatchPhotoFiles(files);
    setBatchPreviewUrls(urls);
  };

  const handleCaptureVideoFrame = () => {
    const videoEl = videoElementRef.current;
    if (!videoEl || videoEl.readyState < 2) {
      return;
    }
    try {
      const canvas = document.createElement('canvas');
      const width = videoEl.videoWidth || 1280;
      const height = videoEl.videoHeight || 720;
      canvas.width = Math.min(width, 1280);
      canvas.height = Math.round((canvas.width / width) * height);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return;
      }
      ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          if (blob) {
            setSafePreviewBlob(blob);
          }
        },
        'image/jpeg',
        0.9,
      );
    } catch {
      // Ignore canvas capture errors
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishError('');
    setPublishSuccess('');
    setPublishBusy(true);

    try {
      if (mode === 'batch-photos') {
        if (batchPhotoFiles.length === 0) {
          setPublishError('Select up to 20 photos to upload.');
          return;
        }
        const formData = new FormData();
        for (const file of batchPhotoFiles) {
          formData.append('photos', file, file.name);
        }
        formData.append('category', category);
        formData.append('advisory', advisory);
        formData.append('description', description);
        formData.append('telegramUrl', telegramUrl || defaultGroupUrl);

        const useBot = Boolean(sendToTelegramBot && botStatus?.botOnline && botStatus?.linkedChat);
        const endpoint = useBot ? '/api/telegram/upload-batch' : '/api/videos/batch-photos';

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {Authorization: `Bearer ${authToken}`},
          body: formData,
        });
        const data = (await res.json()) as {videos?: VideoItem[]; error?: string};
        if (!res.ok || !data.videos) {
          setPublishError(data.error || 'Batch photo upload failed.');
          return;
        }
        onVideosSynced(data.videos);
        for (const url of batchUrlsRef.current) {
          URL.revokeObjectURL(url);
        }
        batchUrlsRef.current = [];
        setBatchPhotoFiles([]);
        setBatchPreviewUrls([]);
        setDescription('');
        setPublishSuccess(
          useBot
            ? `Posted ${data.videos.length} photo(s) to Telegram and added to home feed.`
            : `Uploaded ${data.videos.length} photo(s) with 5s auto-blur protection.`,
        );
      } else if (mode === 'batch-videos') {
        if (batchVideoFiles.length === 0) {
          setPublishError('Select up to 10 MP4, WebM, or MOV video files.');
          return;
        }
        const formData = new FormData();
        for (const entry of batchVideoFiles) {
          formData.append('videos', entry.file, entry.file.name);
        }
        formData.append(
          'durations',
          JSON.stringify(batchVideoFiles.map((entry) => entry.duration)),
        );
        formData.append('category', category);
        formData.append('advisory', advisory);
        formData.append('description', description);
        formData.append('telegramUrl', telegramUrl || defaultGroupUrl);

        const res = await fetch('/api/videos/batch-videos', {
          method: 'POST',
          headers: {Authorization: `Bearer ${authToken}`},
          body: formData,
        });
        const data = (await res.json()) as {videos?: VideoItem[]; error?: string};
        if (!res.ok || !data.videos) {
          setPublishError(data.error || 'Batch video upload failed.');
          return;
        }
        onVideosSynced(data.videos);
        setBatchVideoFiles([]);
        setDescription('');
        setPublishSuccess(`Uploaded ${data.videos.length} video(s) to the home screen feed.`);
      } else if (mode === 'video') {
        if (videoSubMode === 'file') {
          if (!selectedVideoFile) {
            setPublishError('Choose an MP4, WebM, or MOV file, or switch to Telegram Link Only.');
            return;
          }
          const useBot = Boolean(sendToTelegramBot && botStatus?.botOnline && botStatus?.linkedChat);
          if (useBot && selectedVideoFile.size > 50 * 1024 * 1024) {
            setPublishError(
              'Telegram Bot accepts videos up to 50MB. Uncheck Telegram cross-post to upload up to 100MB to the website.',
            );
            return;
          }
          const endpoint = useBot ? '/api/telegram/upload' : '/api/videos/upload-web';
          const formData = new FormData();
          formData.append('video', selectedVideoFile);
          if (thumbnailBlob) {
            formData.append('thumbnail', thumbnailBlob, 'thumbnail.jpg');
          } else if (thumbnailUrlInput.trim()) {
            formData.append('thumbnailUrl', thumbnailUrlInput.trim());
          }
          formData.append('title', title);
          formData.append('description', description);
          formData.append('advisory', advisory);
          formData.append('category', category);
          formData.append('duration', duration);
          formData.append('telegramUrl', telegramUrl || defaultGroupUrl);

          const res = await fetch(endpoint, {
            method: 'POST',
            headers: {Authorization: `Bearer ${authToken}`},
            body: formData,
          });
          const data = (await res.json()) as {video?: VideoItem; error?: string};
          if (!res.ok || !data.video) {
            setPublishError(data.error || 'Video upload failed.');
            return;
          }
          onVideoAdded(data.video);
          setTitle('');
          setDescription('');
          setThumbnailUrlInput('');
          setSafeVideoPreview(null);
          setSafePreviewBlob(null);
          setPublishSuccess(
            useBot
              ? 'Video posted to Telegram group and added to home feed.'
              : 'Video uploaded with playable preview and 5s blur gate.',
          );
        } else {
          let uploadedThumbUrl = thumbnailUrlInput.trim();
          if (thumbnailBlob) {
            const thumbForm = new FormData();
            thumbForm.append('thumbnail', thumbnailBlob, 'cover.jpg');
            const thumbRes = await fetch('/api/upload-thumbnail', {
              method: 'POST',
              headers: {Authorization: `Bearer ${authToken}`},
              body: thumbForm,
            });
            const thumbData = (await thumbRes.json()) as {thumbnailUrl?: string; error?: string};
            if (!thumbRes.ok || !thumbData.thumbnailUrl) {
              setPublishError(thumbData.error || 'Cover image upload failed.');
              return;
            }
            uploadedThumbUrl = thumbData.thumbnailUrl;
          }

          const res = await fetch('/api/videos', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify({
              title,
              description,
              advisory,
              category,
              duration,
              telegramUrl: telegramUrl || defaultGroupUrl,
              thumbnailUrl: uploadedThumbUrl,
            }),
          });
          const data = (await res.json()) as {video?: VideoItem; error?: string};
          if (!res.ok || !data.video) {
            setPublishError(data.error || 'Could not publish video link.');
            return;
          }
          onVideoAdded(data.video);
          setTitle('');
          setDescription('');
          setThumbnailUrlInput('');
          setSafePreviewBlob(null);
          setPublishSuccess('Telegram video card published to home screen.');
        }
      } else {
        const useBot = Boolean(
          sendToTelegramBot && thumbnailBlob && botStatus?.botOnline && botStatus?.linkedChat,
        );
        if (useBot && thumbnailBlob) {
          const tgForm = new FormData();
          tgForm.append('photo', thumbnailBlob, 'photo.jpg');
          tgForm.append('title', title);
          tgForm.append('description', description);
          tgForm.append('advisory', advisory);
          tgForm.append('category', category);

          const res = await fetch('/api/telegram/upload-photo', {
            method: 'POST',
            headers: {Authorization: `Bearer ${authToken}`},
            body: tgForm,
          });
          const data = (await res.json()) as {video?: VideoItem; error?: string};
          if (!res.ok || !data.video) {
            setPublishError(data.error || 'Could not post photo to Telegram.');
            return;
          }
          onVideoAdded(data.video);
          setTitle('');
          setDescription('');
          setThumbnailUrlInput('');
          setSafePreviewBlob(null);
          setPublishSuccess('Photo posted to Telegram group and added to home feed.');
          return;
        }

        let uploadedThumbUrl = thumbnailUrlInput.trim();
        if (thumbnailBlob) {
          const thumbForm = new FormData();
          thumbForm.append('thumbnail', thumbnailBlob, 'photo.jpg');
          const thumbRes = await fetch('/api/upload-thumbnail', {
            method: 'POST',
            headers: {Authorization: `Bearer ${authToken}`},
            body: thumbForm,
          });
          const thumbData = (await thumbRes.json()) as {thumbnailUrl?: string; error?: string};
          if (!thumbRes.ok || !thumbData.thumbnailUrl) {
            setPublishError(thumbData.error || 'Photo upload failed.');
            return;
          }
          uploadedThumbUrl = thumbData.thumbnailUrl;
        }
        if (!uploadedThumbUrl) {
          setPublishError('Choose a photo file or enter a valid https:// image URL.');
          return;
        }

        const res = await fetch('/api/videos', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            title,
            description,
            advisory,
            category,
            duration: 'PHOTO',
            telegramUrl: telegramUrl || defaultGroupUrl,
            thumbnailUrl: uploadedThumbUrl,
          }),
        });
        const data = (await res.json()) as {video?: VideoItem; error?: string};
        if (!res.ok || !data.video) {
          setPublishError(data.error || 'Could not publish photo.');
          return;
        }
        onVideoAdded(data.video);
        setTitle('');
        setDescription('');
        setThumbnailUrlInput('');
        setSafePreviewBlob(null);
        setPublishSuccess('Photo uploaded with 5s blur gate to home screen.');
      }
    } catch {
      setPublishError('Request failed while uploading.');
    } finally {
      setPublishBusy(false);
    }
  };

  if (!isOpen) {
    return null;
  }

  const botReady = Boolean(botStatus?.botOnline && botStatus?.linkedChat);
  const isUnlocked = Boolean(authToken && authStatus.authenticated);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="home-upload-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-zinc-800 bg-[#141414] shadow-2xl overflow-hidden my-auto max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-zinc-800 bg-[#101010]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#FF9900]/15 border border-[#FF9900]/30 shrink-0">
              {isUnlocked ? (
                <ShieldCheck className="w-4 h-4 text-[#FF9900]" />
              ) : (
                <Lock className="w-4 h-4 text-[#FF9900]" />
              )}
            </span>
            <div className="min-w-0">
              <h2
                id="home-upload-modal-title"
                className="font-display text-base font-bold text-white truncate"
              >
                {isUnlocked ? 'Owner Upload Portal' : 'Password-Secured Upload'}
              </h2>
              <p className="text-xs text-zinc-400 truncate">
                {isUnlocked
                  ? 'Session active · Upload videos or photos straight to Viral MMS'
                  : 'Only the verified site owner can unlock uploads'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isUnlocked && (
              <>
                <button
                  type="button"
                  onClick={onOpenFullStudio}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-200 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Full Studio
                  <ExternalLink className="w-3.5 h-3.5 text-[#FF9900]" />
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-white bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Lock
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close upload modal"
              className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto">
          {statusLoading ? (
            <p className="text-sm text-zinc-400 py-8 text-center">Checking owner security...</p>
          ) : !isUnlocked ? (
            <form onSubmit={handleAuthSubmit} className="space-y-4">
              <div className="rounded-xl border border-zinc-800 bg-[#0c0c0c] p-4 flex items-start gap-3">
                <KeyRound className="w-5 h-5 text-[#FF9900] shrink-0 mt-0.5" />
                <div className="text-xs text-zinc-300 space-y-1">
                  <p className="font-semibold text-white">
                    {authStatus.needsAdminSetup
                      ? 'Create Your Owner Passcode'
                      : 'Enter Owner Credentials to Unlock Upload'}
                  </p>
                  <p className="text-zinc-400">
                    Protected by server-side password verification and 15-minute lockout after 5
                    failed attempts.
                  </p>
                </div>
              </div>

              {(authStatus.ownerEmailRequired || authStatus.needsAdminSetup) && (
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Owner Email {authStatus.needsAdminSetup ? '(Optional Lock)' : '(Required)'}
                  </label>
                  <input
                    type="email"
                    required={authStatus.ownerEmailRequired}
                    value={ownerEmailInput}
                    onChange={(e) => setOwnerEmailInput(e.target.value)}
                    placeholder="owner@example.com"
                    autoComplete="email"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#0A0A0A] border border-zinc-800 rounded-lg text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#FF9900]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Owner Passcode
                </label>
                <input
                  type="password"
                  required
                  minLength={authStatus.needsAdminSetup ? 8 : 1}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter your owner passcode"
                  autoComplete="current-password"
                  autoFocus
                  className="w-full px-3.5 py-2.5 text-sm bg-[#0A0A0A] border border-zinc-800 rounded-lg text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#FF9900]"
                />
              </div>

              {authError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2.5 text-xs text-red-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-zinc-300 hover:text-white bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={authBusy}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-black bg-[#FF9900] hover:bg-[#ffaa2b] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  {authBusy
                    ? 'Verifying...'
                    : authStatus.needsAdminSetup
                      ? 'Save & Unlock Upload'
                      : 'Unlock Upload'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-[#0c0c0c] border border-zinc-800 rounded-lg">
                {(
                  [
                    {id: 'video', label: 'Video', icon: Video},
                    {id: 'batch-videos', label: 'Multi Video', icon: Upload},
                    {id: 'photo', label: 'Photo', icon: ImageIcon},
                    {id: 'batch-photos', label: 'Multi Photo', icon: Images},
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = mode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setMode(item.id);
                        setPublishError('');
                        setPublishSuccess('');
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active ? 'bg-[#FF9900] text-black' : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <form onSubmit={handlePublish} className="space-y-4">
                {mode === 'video' && (
                  <>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#0c0c0c] border border-zinc-800 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setVideoSubMode('file')}
                        className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                          videoSubMode === 'file'
                            ? 'bg-zinc-800 text-[#FF9900]'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Video File (up to 100MB)
                      </button>
                      <button
                        type="button"
                        onClick={() => setVideoSubMode('link')}
                        className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                          videoSubMode === 'link'
                            ? 'bg-zinc-800 text-[#FF9900]'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        Telegram Link Only
                      </button>
                    </div>

                    {videoSubMode === 'file' && (
                      <div className="space-y-3">
                        <label className="block rounded-xl border border-dashed border-zinc-700 hover:border-[#FF9900]/70 bg-[#0c0c0c] p-4 text-center cursor-pointer transition-colors">
                          <input
                            type="file"
                            accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                            onChange={handleVideoFileSelect}
                            className="sr-only"
                          />
                          <Video className="w-5 h-5 text-[#FF9900] mx-auto mb-1.5" />
                          <span className="block text-xs font-semibold text-zinc-200">
                            {selectedVideoFile
                              ? `${selectedVideoFile.name} (${(
                                  selectedVideoFile.size /
                                  (1024 * 1024)
                                ).toFixed(1)} MB)`
                              : 'Choose MP4, WebM, or MOV video file'}
                          </span>
                          <span className="block text-[11px] text-zinc-500 mt-0.5">
                            Auto-extracts duration &amp; blurred cover frame
                          </span>
                        </label>

                        {videoPreviewUrl && (
                          <div className="rounded-lg border border-zinc-800 bg-[#0A0A0A] p-3 space-y-2">
                            <video
                              ref={videoElementRef}
                              src={videoPreviewUrl}
                              controls
                              playsInline
                              muted
                              className="w-full max-h-44 rounded bg-black"
                            />
                            <div className="flex items-center justify-between text-[11px] text-zinc-400">
                              <span className="font-mono">Duration: {duration}</span>
                              <button
                                type="button"
                                onClick={handleCaptureVideoFrame}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-medium cursor-pointer"
                              >
                                <Camera className="w-3 h-3 text-[#FF9900]" />
                                Use Frame as Cover
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-zinc-300 mb-1">
                          Title *
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={120}
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                          placeholder="e.g. Viral MMS Late Night Clip"
                          className="w-full px-3 py-2 text-sm bg-[#0A0A0A] border border-zinc-800 rounded-lg text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#FF9900]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-zinc-300 mb-1">
                          Duration
                        </label>
                        <input
                          type="text"
                          maxLength={12}
                          value={duration}
                          onChange={(e) => setDuration(e.target.value)}
                          placeholder="04:20"
                          className="w-full px-3 py-2 text-sm font-mono bg-[#0A0A0A] border border-zinc-800 rounded-lg text-white focus:outline-none focus:border-[#FF9900]"
                        />
                      </div>
                    </div>
                  </>
                )}

                {mode === 'batch-videos' && (
                  <label className="block rounded-xl border border-dashed border-zinc-700 hover:border-[#FF9900]/70 bg-[#0c0c0c] p-5 text-center cursor-pointer transition-colors">
                    <input
                      type="file"
                      multiple
                      accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                      onChange={handleBatchVideoSelect}
                      className="sr-only"
                    />
                    <Upload className="w-5 h-5 text-[#FF9900] mx-auto mb-1.5" />
                    <span className="block text-xs font-semibold text-zinc-200">
                      {batchVideoFiles.length > 0
                        ? `${batchVideoFiles.length} video(s) ready to upload`
                        : 'Select up to 10 MP4, WebM, or MOV videos'}
                    </span>
                    <span className="block text-[11px] text-zinc-500 mt-0.5">
                      Max 100MB per clip · Auto-numbered &amp; blur-protected
                    </span>
                  </label>
                )}

                {mode === 'photo' && (
                  <>
                    <div className="space-y-3">
                      <label className="block rounded-xl border border-dashed border-zinc-700 hover:border-[#FF9900]/70 bg-[#0c0c0c] p-4 text-center cursor-pointer transition-colors">
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          onChange={handleImageFileSelect}
                          className="sr-only"
                        />
                        <ImageIcon className="w-5 h-5 text-[#FF9900] mx-auto mb-1.5" />
                        <span className="block text-xs font-semibold text-zinc-200">
                          {thumbnailBlob ? 'Photo selected (click to change)' : 'Choose photo (max 5MB)'}
                        </span>
                        <span className="block text-[11px] text-zinc-500 mt-0.5">
                          Auto-blurred on home screen with 5-second reveal
                        </span>
                      </label>

                      {previewObjectUrl && (
                        <div className="rounded-lg border border-zinc-800 bg-[#0A0A0A] p-2">
                          <img
                            src={previewObjectUrl}
                            alt="Selected preview"
                            className="w-full max-h-40 object-cover rounded"
                          />
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-zinc-300 mb-1">
                          Title *
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={120}
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                          placeholder="e.g. Exclusive VIP Photo"
                          className="w-full px-3 py-2 text-sm bg-[#0A0A0A] border border-zinc-800 rounded-lg text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#FF9900]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-zinc-300 mb-1">
                          Or Image URL (https://)
                        </label>
                        <input
                          type="url"
                          value={thumbnailUrlInput}
                          onChange={(e) => setThumbnailUrlInput(e.target.value)}
                          placeholder="https://..."
                          className="w-full px-3 py-2 text-sm bg-[#0A0A0A] border border-zinc-800 rounded-lg text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#FF9900]"
                        />
                      </div>
                    </div>
                  </>
                )}

                {mode === 'batch-photos' && (
                  <div className="space-y-3">
                    <label className="block rounded-xl border border-dashed border-zinc-700 hover:border-[#FF9900]/70 bg-[#0c0c0c] p-4 text-center cursor-pointer transition-colors">
                      <input
                        type="file"
                        multiple
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={handleBatchPhotoSelect}
                        className="sr-only"
                      />
                      <Images className="w-5 h-5 text-[#FF9900] mx-auto mb-1.5" />
                      <span className="block text-xs font-semibold text-zinc-200">
                        {batchPhotoFiles.length > 0
                          ? `${batchPhotoFiles.length} photo(s) selected`
                          : 'Select up to 20 photos at once'}
                      </span>
                      <span className="block text-[11px] text-zinc-500 mt-0.5">
                        PNG, JPG, WebP, GIF · Max 5MB each
                      </span>
                    </label>

                    {batchPreviewUrls.length > 0 && (
                      <div className="grid grid-cols-5 gap-2">
                        {batchPreviewUrls.slice(0, 10).map((url, idx) => (
                          <img
                            key={url}
                            src={url}
                            alt={`Preview ${idx + 1}`}
                            className="aspect-square w-full object-cover rounded border border-zinc-800"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      Category
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#0A0A0A] border border-zinc-800 rounded-lg text-white focus:outline-none focus:border-[#FF9900]"
                    >
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      18+ Advisory
                    </label>
                    <select
                      value={advisory}
                      onChange={(e) => setAdvisory(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#0A0A0A] border border-zinc-800 rounded-lg text-white focus:outline-none focus:border-[#FF9900]"
                    >
                      {ADVISORIES.map((adv) => (
                        <option key={adv} value={adv}>
                          {adv}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Telegram Group / Post Link
                  </label>
                  <input
                    type="url"
                    value={telegramUrl}
                    onChange={(e) => setTelegramUrl(e.target.value)}
                    placeholder={defaultGroupUrl}
                    className="w-full px-3 py-2 text-sm bg-[#0A0A0A] border border-zinc-800 rounded-lg text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#FF9900]"
                  />
                </div>

                {botReady && (mode === 'video' ? videoSubMode === 'file' : mode !== 'batch-videos') && (
                  <label className="flex items-center gap-2.5 rounded-lg border border-zinc-800 bg-[#0c0c0c] px-3.5 py-2.5 text-xs text-zinc-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sendToTelegramBot}
                      onChange={(e) => setSendToTelegramBot(e.target.checked)}
                      className="accent-[#FF9900] w-4 h-4"
                    />
                    <Bot className="w-4 h-4 text-[#FF9900] shrink-0" />
                    <span>
                      Also cross-post directly to{' '}
                      <strong className="text-white">{botStatus?.linkedChat?.title}</strong> via
                      Telegram Bot
                    </span>
                  </label>
                )}

                {publishError && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2.5 text-xs text-red-300">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{publishError}</span>
                  </div>
                )}

                {publishSuccess && (
                  <div className="flex items-start gap-2 rounded-lg border border-emerald-900/60 bg-emerald-950/40 px-3 py-2.5 text-xs text-emerald-300">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{publishSuccess}</span>
                  </div>
                )}

                <div className="flex items-center justify-end gap-3 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 text-xs font-semibold text-zinc-300 hover:text-white bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Done
                  </button>
                  <button
                    type="submit"
                    disabled={publishBusy}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-black bg-[#FF9900] hover:bg-[#ffaa2b] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {publishBusy ? 'Uploading...' : 'Publish to Home Screen'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
