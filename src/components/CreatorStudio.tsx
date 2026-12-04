import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Bot,
  Camera,
  CheckCircle2,
  Image as ImageIcon,
  Images,
  KeyRound,
  Link2,
  LogOut,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import type {
  AuthStatusResponse,
  TelegramBotStatus,
  TelegramChatCandidate,
  VideoItem,
} from '../types';

interface CreatorStudioProps {
  videos: VideoItem[];
  defaultGroupUrl: string;
  authToken: string;
  onAuthenticated: (token: string) => void;
  onSignOut: () => void;
  onBackToSite: () => void;
  onVideoAdded: (video: VideoItem) => void;
  onVideosSynced: (videos: VideoItem[]) => void;
  onDeleteVideo: (id: string) => void;
  onGroupUrlUpdated: (url: string) => void;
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

export const CreatorStudio: React.FC<CreatorStudioProps> = ({
  videos,
  defaultGroupUrl,
  authToken,
  onAuthenticated,
  onSignOut,
  onBackToSite,
  onVideoAdded,
  onVideosSynced,
  onDeleteVideo,
  onGroupUrlUpdated,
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

  const [tab, setTab] = useState<'video' | 'photo' | 'batch' | 'telegram' | 'guide' | 'settings'>(
    'video',
  );

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [advisory, setAdvisory] = useState(ADVISORIES[0]);
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [duration, setDuration] = useState('04:00');
  const [telegramUrl, setTelegramUrl] = useState(defaultGroupUrl);
  const [thumbnailUrlInput, setThumbnailUrlInput] = useState('');
  const [sendToTelegramBot, setSendToTelegramBot] = useState(false);

  const [botStatus, setBotStatus] = useState<TelegramBotStatus | null>(null);
  const [botLoading, setBotLoading] = useState(false);
  const [botChatIdInput, setBotChatIdInput] = useState('@tgfuntag123');
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(false);
  const [discoveredChats, setDiscoveredChats] = useState<TelegramChatCandidate[]>([]);
  const [discoverBusy, setDiscoverBusy] = useState(false);
  const [linkBusy, setLinkBusy] = useState(false);
  const [botFeedback, setBotFeedback] = useState('');
  const [botError, setBotError] = useState('');

  const [videoMode, setVideoMode] = useState<'single' | 'batch' | 'link'>('single');
  const [selectedVideoFile, setSelectedVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState('');
  const [batchVideoFiles, setBatchVideoFiles] = useState<Array<{file: File; duration: string}>>([]);
  const [batchPhotoFiles, setBatchPhotoFiles] = useState<File[]>([]);
  const [batchPreviewUrls, setBatchPreviewUrls] = useState<string[]>([]);
  const [thumbnailBlob, setThumbnailBlob] = useState<Blob | null>(null);
  const [previewObjectUrl, setPreviewObjectUrl] = useState('');

  const [publishBusy, setPublishBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [publishError, setPublishError] = useState('');
  const [publishSuccess, setPublishSuccess] = useState('');

  const [groupUrlInput, setGroupUrlInput] = useState(defaultGroupUrl);
  const [groupStatus, setGroupStatus] = useState('');

  const [currentPassInput, setCurrentPassInput] = useState('');
  const [newPassInput, setNewPassInput] = useState('');
  const [bindEmailInput, setBindEmailInput] = useState('');
  const [secStatus, setSecStatus] = useState('');

  const previewUrlRef = useRef('');
  const videoPreviewUrlRef = useRef('');
  const videoElementRef = useRef<HTMLVideoElement | null>(null);
  const batchUrlsRef = useRef<string[]>([]);

  const loadBotStatus = useCallback(async (token: string) => {
    if (!token) {
      return;
    }
    setBotLoading(true);
    try {
      const res = await fetch('/api/telegram/status', {
        headers: {Authorization: `Bearer ${token}`},
      });
      if (res.ok) {
        const data = (await res.json()) as TelegramBotStatus;
        setBotStatus(data);
        if (data.chatId) {
          setBotChatIdInput(data.chatId);
        }
        setAutoSyncEnabled(Boolean(data.autoSyncEnabled));
      }
    } finally {
      setBotLoading(false);
    }
  }, []);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status', {
        headers: authToken ? {Authorization: `Bearer ${authToken}`} : {},
      });
      if (res.ok) {
        const data = (await res.json()) as AuthStatusResponse;
        setAuthStatus(data);
        if (data.authenticated && authToken) {
          void loadBotStatus(authToken);
        }
      }
    } finally {
      setStatusLoading(false);
    }
  }, [authToken, loadBotStatus]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    setGroupUrlInput(defaultGroupUrl);
    setTelegramUrl((prev) => (prev ? prev : defaultGroupUrl));
  }, [defaultGroupUrl]);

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
        await loadStatus();
      }
    } catch {
      setAuthError('Network error during authentication.');
    } finally {
      setAuthBusy(false);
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

  const handleImageFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      return;
    }
    if (tab === 'photo' && !title.trim()) {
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

  const handleSaveGroupUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setGroupStatus('');
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({defaultGroupUrl: groupUrlInput}),
      });
      const data = (await res.json()) as {defaultGroupUrl?: string; error?: string};
      if (!res.ok || !data.defaultGroupUrl) {
        setGroupStatus(data.error || 'Could not update group link.');
        return;
      }
      onGroupUrlUpdated(data.defaultGroupUrl);
      setTelegramUrl(data.defaultGroupUrl);
      setGroupStatus('Telegram group link saved.');
    } catch {
      setGroupStatus('Failed to save group link.');
    }
  };

  const handleSecurityUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecStatus('');
    try {
      const res = await fetch('/api/auth/security', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          currentPasscode: currentPassInput,
          newPasscode: newPassInput,
          ownerEmail: bindEmailInput,
        }),
      });
      const data = (await res.json()) as {
        updated?: boolean;
        ownerEmailRequired?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setSecStatus(data.error || 'Security update failed.');
        return;
      }
      setCurrentPassInput('');
      setNewPassInput('');
      setSecStatus('Owner security settings updated.');
      await loadStatus();
    } catch {
      setSecStatus('Network error updating security settings.');
    }
  };

  const handleDiscoverChats = async () => {
    setBotError('');
    setBotFeedback('');
    setDiscoverBusy(true);
    try {
      const res = await fetch('/api/telegram/discover', {
        method: 'POST',
        headers: {Authorization: `Bearer ${authToken}`},
      });
      const data = (await res.json()) as {
        chats?: TelegramChatCandidate[];
        error?: string;
      };
      if (!res.ok) {
        setBotError(data.error || 'Could not detect Telegram groups.');
        return;
      }
      const list = data.chats || [];
      setDiscoveredChats(list);
      if (list.length === 0) {
        setBotFeedback(
          'No group messages detected yet. Add your bot to your group as Admin, send one message there, and click Detect Groups again.',
        );
      } else {
        setBotFeedback(`Found ${list.length} Telegram chat(s). Click one to select it.`);
      }
    } catch {
      setBotError('Network error discovering Telegram groups.');
    } finally {
      setDiscoverBusy(false);
    }
  };

  const handleToggleAutoSyncQuick = async (enable: boolean) => {
    setBotError('');
    setBotFeedback('');
    setLinkBusy(true);
    try {
      const res = await fetch('/api/telegram/link', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          chatId: botChatIdInput,
          autoSyncEnabled: enable,
        }),
      });
      const data = (await res.json()) as TelegramBotStatus & {error?: string};
      if (!res.ok) {
        setBotError(data.error || 'Could not update auto-sync.');
        return;
      }
      setBotStatus(data);
      setAutoSyncEnabled(Boolean(data.autoSyncEnabled));
      setBotFeedback(
        data.autoSyncEnabled
          ? 'Auto-sync enabled: new Telegram group posts will appear automatically every 15 seconds.'
          : 'Auto-sync paused. You can still sync manually or upload directly here.',
      );
      await loadStatus();
    } catch {
      setBotError('Network error updating auto-sync.');
    } finally {
      setLinkBusy(false);
    }
  };

  const handleLinkBot = async (e: React.FormEvent) => {
    e.preventDefault();
    setBotError('');
    setBotFeedback('');
    setLinkBusy(true);
    try {
      const res = await fetch('/api/telegram/link', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          chatId: botChatIdInput,
          autoSyncEnabled,
        }),
      });
      const data = (await res.json()) as TelegramBotStatus & {error?: string};
      if (!res.ok) {
        setBotError(data.error || 'Could not link Telegram group.');
        return;
      }
      setBotStatus(data);
      if (data.linkedChat?.username) {
        const nextUrl = `https://t.me/${data.linkedChat.username}`;
        onGroupUrlUpdated(nextUrl);
        setTelegramUrl(nextUrl);
      }
      if (data.error) {
        setBotError(data.error);
      } else if (data.linkedChat) {
        setBotFeedback(
          `Bot @${data.botInfo?.username} linked to ${data.linkedChat.title}${
            data.autoSyncEnabled ? ' with Auto-Sync active' : ''
          }.`,
        );
      } else {
        setBotFeedback('Telegram settings saved.');
      }
      await loadStatus();
    } catch {
      setBotError('Network error linking Telegram bot.');
    } finally {
      setLinkBusy(false);
    }
  };

  const handleTelegramSync = async () => {
    setPublishError('');
    setPublishSuccess('');
    setBotError('');
    setBotFeedback('');
    setSyncBusy(true);
    try {
      const res = await fetch('/api/telegram/sync', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });
      const data = (await res.json()) as {
        addedCount?: number;
        videos?: VideoItem[];
        error?: string;
      };
      if (!res.ok) {
        setPublishError(data.error || 'Could not sync from Telegram group.');
        setBotError(data.error || 'Could not sync from Telegram group.');
        return;
      }
      if (data.videos && data.videos.length > 0) {
        onVideosSynced(data.videos);
        const msg = `Synced ${data.addedCount} new post(s) from Telegram.`;
        setPublishSuccess(msg);
        setBotFeedback(msg);
      } else {
        const msg = 'No new photo or video messages found in bot updates yet.';
        setPublishSuccess(msg);
        setBotFeedback(msg);
      }
      void loadBotStatus(authToken);
    } catch {
      setPublishError('Failed to connect to Telegram sync.');
      setBotError('Failed to connect to Telegram sync.');
    } finally {
      setSyncBusy(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishError('');
    setPublishSuccess('');
    setPublishBusy(true);

    try {
      if (tab === 'batch') {
        if (batchPhotoFiles.length === 0) {
          setPublishError('Select up to 20 photos to upload.');
          setPublishBusy(false);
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

        const endpoint =
          sendToTelegramBot && botStatus?.botOnline && botStatus?.linkedChat
            ? '/api/telegram/upload-batch'
            : '/api/videos/batch-photos';

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${authToken}`,
          },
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
          endpoint === '/api/telegram/upload-batch'
            ? `Posted ${data.videos.length} photo(s) to Telegram group and added to website.`
            : `Uploaded ${data.videos.length} photo(s) with 5s auto-blur and linked to Telegram.`,
        );
      } else if (tab === 'video') {
        if (videoMode === 'batch') {
          if (batchVideoFiles.length === 0) {
            setPublishError('Select up to 10 MP4, WebM, or MOV video files.');
            setPublishBusy(false);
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
          setPublishSuccess(
            `Uploaded ${data.videos.length} video(s) to website and linked to Telegram.`,
          );
        } else if (videoMode === 'single') {
          if (!selectedVideoFile) {
            setPublishError(
              'Choose an MP4, WebM, or MOV video file, or switch to Telegram Link Only.',
            );
            setPublishBusy(false);
            return;
          }
          const endpoint = sendToTelegramBot
            ? '/api/telegram/upload'
            : '/api/videos/upload-web';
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
            headers: {
              Authorization: `Bearer ${authToken}`,
            },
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
            sendToTelegramBot
              ? 'Video posted to Telegram group and added to website.'
              : 'Video uploaded to website with playable preview and Telegram link.',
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
              setPublishError(thumbData.error || 'Thumbnail upload failed.');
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
            setPublishError(data.error || 'Could not publish video entry.');
            return;
          }
          onVideoAdded(data.video);
          setTitle('');
          setDescription('');
          setThumbnailUrlInput('');
          setSafePreviewBlob(null);
          setPublishSuccess('Telegram video link published to website.');
        }
      } else if (tab === 'photo') {
        if (sendToTelegramBot && thumbnailBlob && botStatus?.botOnline && botStatus?.linkedChat) {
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
          setPublishSuccess('Photo posted to Telegram group and published to website.');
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
        setPublishSuccess('Photo uploaded with 5s blur and linked to Telegram.');
      }
    } catch {
      setPublishError('Request failed while publishing.');
    } finally {
      setPublishBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-zinc-100">
      <header className="border-b border-zinc-800/90 bg-[#0A0A0A]">
        <div className="mx-auto max-w-6xl px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center font-display text-lg font-bold tracking-tight text-white">
              <span>Viral</span>
              <span className="ml-0.5 rounded bg-[#FF9900] px-1.5 py-0.5 text-black font-bold leading-none">
                MMS
              </span>
            </span>
            <span className="text-xs text-zinc-500">Private Owner Vault</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToSite}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-white bg-[#141414] border border-zinc-800 rounded-lg transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Public Site
            </button>
            {authToken && (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-300 hover:text-rose-200 bg-[#141414] border border-zinc-800 rounded-lg transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10">
        {statusLoading ? (
          <div className="max-w-md mx-auto rounded-xl border border-zinc-800 bg-[#141414] p-8 text-center text-sm text-zinc-400">
            Checking vault status...
          </div>
        ) : !authToken ? (
          <div className="max-w-md mx-auto rounded-xl border border-zinc-800 bg-[#141414] p-6 sm:p-8">
            <div className="flex items-center gap-2.5 text-white mb-2">
              <KeyRound className="w-5 h-5 text-[#FF9900]" />
              <h1 className="font-display text-xl font-bold">
                {authStatus.needsAdminSetup ? 'Set Owner Vault Passcode' : 'Owner Vault Sign In'}
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed mb-6">
              {authStatus.needsAdminSetup
                ? 'Private setup: bind your owner email and an 8+ character passcode. Sessions expire automatically and bind to your browser.'
                : 'Private access only. Wrong attempts lock for 15 minutes after 5 tries.'}
            </p>

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {(authStatus.needsAdminSetup || authStatus.ownerEmailRequired) && (
                <div>
                  <label htmlFor="owner-email" className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Owner Email {authStatus.needsAdminSetup ? '(Recommended)' : ''}
                  </label>
                  <input
                    id="owner-email"
                    type="email"
                    required={authStatus.ownerEmailRequired}
                    value={ownerEmailInput}
                    onChange={(e) => setOwnerEmailInput(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 text-sm bg-zinc-950 border border-zinc-800 rounded-lg text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#FF9900]/70"
                  />
                </div>
              )}

              <div>
                <label htmlFor="owner-passcode" className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Owner Passcode
                </label>
                <input
                  id="owner-passcode"
                  type="password"
                  required
                  minLength={authStatus.needsAdminSetup ? 8 : 1}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder={authStatus.needsAdminSetup ? 'Minimum 8 characters' : 'Enter owner passcode'}
                  className="w-full px-3.5 py-2.5 text-sm bg-zinc-950 border border-zinc-800 rounded-lg text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#FF9900]/70"
                />
              </div>

              {authError && <p className="text-xs text-rose-400">{authError}</p>}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full px-5 py-2.5 text-sm font-bold text-black bg-[#FF9900] hover:bg-[#ffaa2b] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {authBusy
                  ? 'Verifying...'
                  : authStatus.needsAdminSetup
                    ? 'Lock & Enter Private Vault'
                    : 'Unlock Owner Vault'}
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#141414] border border-zinc-800 rounded-lg">
                {(
                  [
                    {id: 'video', label: 'Upload Video', icon: Video},
                    {id: 'photo', label: 'Upload Photo', icon: ImageIcon},
                    {id: 'batch', label: 'Multiple Photos', icon: Images},
                    {id: 'telegram', label: 'Telegram Bot', icon: Bot},
                    {id: 'guide', label: 'How It Works', icon: BookOpen},
                    {id: 'settings', label: 'Settings & Security', icon: ShieldCheck},
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setTab(item.id);
                        setPublishError('');
                        setPublishSuccess('');
                        if (item.id === 'telegram' || item.id === 'guide') {
                          void loadBotStatus(authToken);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active ? 'bg-[#FF9900] text-black' : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {botStatus && (
                <div className="text-xs text-zinc-400 flex items-center gap-2">
                  <Radio
                    className={`w-3.5 h-3.5 ${
                      botStatus.botOnline && botStatus.linkedChat
                        ? 'text-emerald-400'
                        : botStatus.botOnline
                          ? 'text-amber-400'
                          : 'text-zinc-600'
                    }`}
                  />
                  <span>
                    {botStatus.botOnline && botStatus.linkedChat
                      ? `Bot @${botStatus.botInfo?.username} linked to ${botStatus.linkedChat.title}`
                      : botStatus.botOnline
                        ? `Bot @${botStatus.botInfo?.username} online — link group`
                        : 'Telegram Bot not linked'}
                  </span>
                </div>
              )}
            </div>

            {tab === 'telegram' ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-xl border border-zinc-800 bg-[#141414] p-6 space-y-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="font-display text-lg font-semibold text-white">
                        Telegram Bot Connection
                      </h2>
                      <p className="text-xs text-zinc-400 mt-1">
                        Token is read securely from server environment Secrets.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={botLoading}
                      onClick={() => void loadBotStatus(authToken)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-200 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-lg cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${botLoading ? 'animate-spin' : ''}`} />
                      Refresh Status
                    </button>
                  </div>

                  {!botStatus?.tokenConfigured ? (
                    <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-4 space-y-2.5 text-xs text-zinc-300">
                      <p className="font-semibold text-[#FF9900]">
                        Step 1: Add TELEGRAM_BOT_TOKEN in Secrets
                      </p>
                      <ol className="list-decimal list-inside space-y-1.5 text-zinc-300">
                        <li>Open <span className="text-white font-medium">@BotFather</span> on Telegram and run <code className="text-amber-300">/newbot</code> to get your bot token.</li>
                        <li>Open AI Studio <span className="text-white font-medium">Settings → Secrets</span> and add <code className="text-amber-300">TELEGRAM_BOT_TOKEN</code> with your token.</li>
                        <li>Add your new bot as an <span className="text-white font-medium">Admin</span> in <code className="text-amber-300">@tgfuntag123</code> (with Post Messages permission), then click <span className="text-white font-medium">Refresh Status</span> here.</li>
                      </ol>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-4 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-zinc-400">Bot Account</span>
                        <span className="font-semibold text-white">
                          {botStatus.botOnline && botStatus.botInfo
                            ? `@${botStatus.botInfo.username} (${botStatus.botInfo.firstName})`
                            : 'Offline / Invalid Token'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-zinc-400">Linked Group / Channel</span>
                        <span className="font-semibold text-white">
                          {botStatus.linkedChat
                            ? `${botStatus.linkedChat.title} (${botStatus.linkedChat.type})`
                            : botStatus.chatId || 'Not linked'}
                        </span>
                      </div>
                      {botStatus.linkedChat && (
                        <div className="flex items-center justify-between">
                          <span className="text-zinc-400">Admin Permission</span>
                          <span
                            className={`font-semibold ${
                              botStatus.linkedChat.botIsAdmin
                                ? 'text-emerald-400'
                                : 'text-amber-400'
                            }`}
                          >
                            {botStatus.linkedChat.botIsAdmin
                              ? 'Admin Verified'
                              : 'Promote Bot to Admin in Group'}
                          </span>
                        </div>
                      )}
                      {botStatus.lastTelegramSyncAt && (
                        <div className="flex items-center justify-between">
                          <span className="text-zinc-400">Last Sync</span>
                          <span className="text-zinc-300">
                            {new Date(botStatus.lastTelegramSyncAt).toLocaleString()}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {botStatus?.tokenConfigured && (
                    <div className="pt-2 space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={discoverBusy}
                          onClick={handleDiscoverChats}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-100 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-lg cursor-pointer"
                        >
                          <Bot className="w-3.5 h-3.5 text-[#FF9900]" />
                          {discoverBusy ? 'Scanning...' : 'Detect My Groups'}
                        </button>
                        <button
                          type="button"
                          disabled={syncBusy}
                          onClick={handleTelegramSync}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-100 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-lg cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${syncBusy ? 'animate-spin' : ''}`} />
                          {syncBusy ? 'Syncing...' : 'Sync Posts Now'}
                        </button>
                      </div>

                      {discoveredChats.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-xs text-zinc-400">Detected Groups / Channels:</p>
                          <div className="flex flex-wrap gap-2">
                            {discoveredChats.map((chat) => (
                              <button
                                key={chat.id}
                                type="button"
                                onClick={() => setBotChatIdInput(chat.id)}
                                className="px-3 py-1.5 text-xs bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-200 cursor-pointer"
                              >
                                {chat.title} ({chat.id})
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-zinc-800 bg-[#141414] p-6 space-y-4">
                  <h2 className="font-display text-lg font-semibold text-white">
                    Link Group & Auto-Sync
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Connect your target group username or numeric ID (like <code className="text-zinc-200">@tgfuntag123</code> or <code className="text-zinc-200">-100...</code>) and toggle automatic background syncing.
                  </p>

                  <form onSubmit={handleLinkBot} className="space-y-4">
                    <div>
                      <label htmlFor="bot-chat-id" className="block text-xs font-medium text-zinc-300 mb-1.5">
                        Target Group / Channel Username or Chat ID
                      </label>
                      <input
                        id="bot-chat-id"
                        type="text"
                        required
                        value={botChatIdInput}
                        onChange={(e) => setBotChatIdInput(e.target.value)}
                        placeholder="@tgfuntag123 or -1001234567890"
                        className="w-full px-3.5 py-2 text-sm bg-zinc-950 border border-zinc-800 rounded-lg text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#FF9900]/70"
                      />
                    </div>

                    <label className="flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoSyncEnabled}
                        onChange={(e) => setAutoSyncEnabled(e.target.checked)}
                        className="rounded border-zinc-700 bg-zinc-950 text-[#FF9900]"
                      />
                      Auto-sync new photos & videos from Telegram group every 15 seconds
                    </label>

                    {botError && <p className="text-xs text-rose-400">{botError}</p>}
                    {botFeedback && (
                      <p className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{botFeedback}</span>
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={linkBusy}
                      className="px-5 py-2.5 text-xs font-bold text-black bg-[#FF9900] hover:bg-[#ffaa2b] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                    >
                      {linkBusy ? 'Verifying & Linking...' : 'Verify & Link Telegram Group'}
                    </button>
                  </form>
                </div>
              </div>
            ) : tab === 'guide' ? (
              <div className="space-y-6">
                <div className="rounded-xl border border-zinc-800 bg-[#141414] p-6 sm:p-8 space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="max-w-2xl">
                      <p className="text-xs font-semibold text-[#FF9900] mb-1">
                        Owner Workflow · Simple English Guide
                      </p>
                      <h2 className="font-display text-xl sm:text-2xl font-bold text-white text-balance">
                        How Your Website &amp; Telegram Bot Work Together
                      </h2>
                      <p className="mt-2 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                        This private vault is only visible to you. Check your live bot setup below,
                        pick how you want to publish, and manage everything in one place.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={botLoading}
                      onClick={() => void loadBotStatus(authToken)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-zinc-200 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${botLoading ? 'animate-spin' : ''}`} />
                      Check Live Status
                    </button>
                  </div>

                  {botError && <p className="text-xs text-rose-400">{botError}</p>}
                  {botFeedback && (
                    <p className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{botFeedback}</span>
                    </p>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {(
                      [
                        {
                          step: '01',
                          title: 'Bot Token Secret Active',
                          done: Boolean(botStatus?.tokenConfigured && botStatus?.botOnline),
                          statusText:
                            botStatus?.tokenConfigured && botStatus?.botOnline
                              ? `Online as @${botStatus.botInfo?.username || 'bot'}`
                              : botStatus?.tokenConfigured
                                ? botStatus.error || 'Token detected · Needs refresh'
                                : 'Missing TELEGRAM_BOT_TOKEN in Secrets',
                          detail:
                            'Your bot token stays locked on the server inside AI Studio Secrets so nobody can see it in the browser.',
                          actionLabel: 'Verify Connection',
                          onAction: () => void loadBotStatus(authToken),
                        },
                        {
                          step: '02',
                          title: 'Link Target Telegram Group',
                          done: Boolean(botStatus?.linkedChat),
                          statusText: botStatus?.linkedChat
                            ? `Linked to ${botStatus.linkedChat.title}`
                            : `Target: ${botStatus?.chatId || '@tgfuntag123'} · Not verified yet`,
                          detail:
                            'Connect your group (@tgfuntag123 or chat ID) so every upload and sync points to the right Telegram community.',
                          actionLabel: 'Open Bot Settings',
                          onAction: () => setTab('telegram'),
                        },
                        {
                          step: '03',
                          title: 'Promote Bot to Group Admin',
                          done: Boolean(botStatus?.linkedChat?.botIsAdmin),
                          statusText: botStatus?.linkedChat?.botIsAdmin
                            ? 'Admin rights verified'
                            : 'Action needed: Make bot Admin in Telegram',
                          detail:
                            'Open your Telegram group settings, add your bot as an Admin with Post Messages permission, then check again.',
                          actionLabel: 'Check Admin Status',
                          onAction: () => void loadBotStatus(authToken),
                        },
                        {
                          step: '04',
                          title: 'Auto-Sync or Cross-Post Active',
                          done: Boolean(botStatus?.autoSyncEnabled) || videos.length > 0,
                          statusText: botStatus?.autoSyncEnabled
                            ? 'Auto-Sync on (checks every 15s)'
                            : `Manual sync · ${videos.length} item(s) live`,
                          detail:
                            'Turn on 15-second auto-sync to pull new Telegram group photos and videos automatically, or sync anytime on demand.',
                          actionLabel: botStatus?.autoSyncEnabled
                            ? 'Sync Posts Now'
                            : 'Enable 15s Auto-Sync',
                          onAction: () =>
                            botStatus?.autoSyncEnabled
                              ? void handleTelegramSync()
                              : void handleToggleAutoSyncQuick(true),
                        },
                      ] as const
                    ).map((item) => (
                      <div
                        key={item.step}
                        className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-5 flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-3">
                            <span className="font-mono tabular-nums text-xs font-semibold text-[#FF9900]">
                              Step {item.step}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                                item.done ? 'text-emerald-400' : 'text-amber-300'
                              }`}
                            >
                              {item.done ? (
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                              )}
                              {item.done ? 'Ready' : 'Action Needed'}
                            </span>
                          </div>
                          <h3 className="font-display text-base font-semibold text-white">
                            {item.title}
                          </h3>
                          <p className="text-xs text-zinc-300">{item.statusText}</p>
                          <p className="text-xs text-zinc-400 leading-relaxed">{item.detail}</p>
                        </div>

                        <div>
                          <button
                            type="button"
                            disabled={linkBusy || syncBusy || botLoading}
                            onClick={item.onAction}
                            className="px-3.5 py-2 text-xs font-semibold text-zinc-100 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {item.actionLabel}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="rounded-xl border border-zinc-800 bg-[#141414] p-6 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <p className="font-mono tabular-nums text-xs text-[#FF9900]">
                        Mode 01 · Telegram to Website
                      </p>
                      <h3 className="font-display text-lg font-semibold text-white">
                        Auto-Sync from Group
                      </h3>
                      <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                        Post a photo or video directly inside your Telegram group. Every 15 seconds,
                        your bot pulls new posts onto the website with automatic blur and direct post
                        links.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={syncBusy}
                        onClick={handleTelegramSync}
                        className="px-3.5 py-2 text-xs font-bold text-black bg-[#FF9900] hover:bg-[#ffaa2b] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {syncBusy ? 'Syncing...' : 'Sync Posts Now'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('telegram')}
                        className="px-3.5 py-2 text-xs font-medium text-zinc-200 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Bot Settings
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-zinc-800 bg-[#141414] p-6 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <p className="font-mono tabular-nums text-xs text-[#FF9900]">
                        Mode 02 · Website + Telegram
                      </p>
                      <h3 className="font-display text-lg font-semibold text-white">
                        Cross-Post in One Click
                      </h3>
                      <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                        Upload a video, single photo, or up to 20 photos here with &ldquo;Also post
                        directly to Telegram group via Bot&rdquo; checked so both your site and group
                        update together.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSendToTelegramBot(true);
                          setTab('video');
                        }}
                        className="px-3.5 py-2 text-xs font-bold text-black bg-[#FF9900] hover:bg-[#ffaa2b] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Cross-Post Video
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSendToTelegramBot(true);
                          setTab('batch');
                        }}
                        className="px-3.5 py-2 text-xs font-medium text-zinc-200 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Cross-Post Photos
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-zinc-800 bg-[#141414] p-6 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <p className="font-mono tabular-nums text-xs text-[#FF9900]">
                        Mode 03 · Website Only
                      </p>
                      <h3 className="font-display text-lg font-semibold text-white">
                        Upload &amp; Link Group
                      </h3>
                      <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                        Upload directly to the website without sending via bot, and attach your
                        group or post link. Public visitors see the 5-second blur and tap through to
                        Telegram.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSendToTelegramBot(false);
                          setTab('photo');
                        }}
                        className="px-3.5 py-2 text-xs font-medium text-zinc-200 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Upload Photo
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSendToTelegramBot(false);
                          setTab('batch');
                        }}
                        className="px-3.5 py-2 text-xs font-medium text-zinc-200 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Multiple Photos (20)
                      </button>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-800 bg-[#141414] p-6 space-y-2">
                  <h3 className="font-display text-base font-semibold text-white">
                    What Visitors See on the Public Website
                  </h3>
                  <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                    Public visitors never see this vault or any upload controls · Every photo and
                    video cover starts softly blurred with 18+ nudity warnings · Tapping 18+ Reveal
                    unblurs previews for 5 seconds and automatically blurs them again · Clicking an
                    unlocked card opens your linked Telegram post directly.
                  </p>
                </div>
              </div>
            ) : tab === 'settings' ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-xl border border-zinc-800 bg-[#141414] p-6 space-y-6">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-white mb-1">
                      Default Telegram Group Link
                    </h2>
                    <p className="text-xs text-zinc-400 mb-4">
                      All uploaded videos and photos link to this Telegram group unless overridden.
                    </p>
                    <form onSubmit={handleSaveGroupUrl} className="space-y-3">
                      <input
                        type="url"
                        required
                        value={groupUrlInput}
                        onChange={(e) => setGroupUrlInput(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm bg-zinc-950 border border-zinc-800 rounded-lg text-white focus:outline-none focus:border-[#FF9900]/70"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs font-bold text-black bg-[#FF9900] hover:bg-[#ffaa2b] rounded-lg transition-colors cursor-pointer"
                      >
                        Save Group URL
                      </button>
                      {groupStatus && <p className="text-xs text-emerald-400">{groupStatus}</p>}
                    </form>
                  </div>

                  <div className="pt-5 border-t border-zinc-800">
                    <h3 className="font-display text-base font-semibold text-white mb-1">
                      Sync Posts from Telegram Bot
                    </h3>
                    <p className="text-xs text-zinc-400 mb-3">
                      {authStatus.telegramConfigured
                        ? 'Bot token is active. Pull newly forwarded photos/videos from your group.'
                        : 'Optional: add TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID in Secrets to pull new group posts.'}
                    </p>
                    <button
                      type="button"
                      disabled={syncBusy}
                      onClick={handleTelegramSync}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-zinc-100 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-lg transition-colors cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncBusy ? 'animate-spin' : ''}`} />
                      {syncBusy ? 'Syncing...' : 'Sync New Posts from Telegram'}
                    </button>
                    {publishError && <p className="mt-2 text-xs text-rose-400">{publishError}</p>}
                    {publishSuccess && <p className="mt-2 text-xs text-emerald-400">{publishSuccess}</p>}
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-800 bg-[#141414] p-6">
                  <h2 className="font-display text-lg font-semibold text-white mb-1">
                    Owner Security Hardening
                  </h2>
                  <p className="text-xs text-zinc-400 mb-4">
                    Bind your email + change your passcode so nobody else can access this vault.
                  </p>
                  {authStatus.envPasscodeActive ? (
                    <p className="text-xs text-zinc-300 bg-zinc-950 border border-zinc-800 rounded-lg p-3">
                      ADMIN_PASSCODE is currently controlled by environment Secrets. Update it there
                      to rotate your passcode.
                    </p>
                  ) : (
                    <form onSubmit={handleSecurityUpdate} className="space-y-3">
                      <div>
                        <label className="block text-xs text-zinc-300 mb-1">Current Passcode</label>
                        <input
                          type="password"
                          required
                          value={currentPassInput}
                          onChange={(e) => setCurrentPassInput(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-zinc-950 border border-zinc-800 rounded-lg text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-zinc-300 mb-1">
                          Bind Owner Email (Optional)
                        </label>
                        <input
                          type="email"
                          value={bindEmailInput}
                          onChange={(e) => setBindEmailInput(e.target.value)}
                          placeholder="ahmedayaz4356@gmail.com"
                          className="w-full px-3 py-2 text-sm bg-zinc-950 border border-zinc-800 rounded-lg text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-zinc-300 mb-1">
                          New Passcode (8+ chars, optional)
                        </label>
                        <input
                          type="password"
                          minLength={8}
                          value={newPassInput}
                          onChange={(e) => setNewPassInput(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-zinc-950 border border-zinc-800 rounded-lg text-white"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs font-bold text-black bg-[#FF9900] hover:bg-[#ffaa2b] rounded-lg transition-colors cursor-pointer"
                      >
                        Update Owner Security
                      </button>
                      {secStatus && <p className="text-xs text-zinc-200">{secStatus}</p>}
                    </form>
                  )}
                </div>
              </div>
            ) : (
              <form
                onSubmit={handlePublish}
                className="rounded-xl border border-zinc-800 bg-[#141414] p-6 sm:p-8 space-y-5"
              >
                {tab === 'video' && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-zinc-400">
                      Choose Video Upload Option
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {(
                        [
                          {
                            id: 'single',
                            label: 'Direct Video Upload',
                            hint: 'Single MP4/WebM/MOV up to 100MB',
                            icon: Video,
                          },
                          {
                            id: 'batch',
                            label: 'Multiple Videos (Batch)',
                            hint: 'Upload up to 10 clips at once',
                            icon: Images,
                          },
                          {
                            id: 'link',
                            label: 'Telegram Link Only',
                            hint: 'Paste t.me post link + cover',
                            icon: Link2,
                          },
                        ] as const
                      ).map((opt) => {
                        const OptIcon = opt.icon;
                        const active = videoMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setVideoMode(opt.id);
                              setPublishError('');
                              setPublishSuccess('');
                            }}
                            className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                              active
                                ? 'border-[#FF9900] bg-[#FF9900]/10'
                                : 'border-zinc-800 bg-zinc-950/80 hover:border-zinc-700'
                            }`}
                          >
                            <div className="flex items-center gap-2 text-xs font-semibold text-white">
                              <OptIcon
                                className={`w-4 h-4 shrink-0 ${
                                  active ? 'text-[#FF9900]' : 'text-zinc-400'
                                }`}
                              />
                              <span className="truncate">{opt.label}</span>
                            </div>
                            <p className="mt-1 text-[11px] text-zinc-400">{opt.hint}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {tab !== 'batch' && !(tab === 'video' && videoMode === 'batch') && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="owner-title" className="block text-xs font-medium text-zinc-300 mb-1.5">
                        {tab === 'photo' ? 'Photo Title' : 'Video Title'}
                      </label>
                      <input
                        id="owner-title"
                        type="text"
                        required
                        maxLength={120}
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder={tab === 'photo' ? 'Exclusive Photo Set #1' : 'Full Clip Part 1'}
                        className="w-full px-3.5 py-2 text-sm bg-zinc-950 border border-zinc-800 rounded-lg text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#FF9900]/70"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="owner-cat" className="block text-xs font-medium text-zinc-300 mb-1.5">
                          Category
                        </label>
                        <select
                          id="owner-cat"
                          value={category}
                          onChange={(e) => setCategory(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-zinc-950 border border-zinc-800 rounded-lg text-white"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>

                      {tab === 'video' ? (
                        <div>
                          <label htmlFor="owner-dur" className="block text-xs font-medium text-zinc-300 mb-1.5">
                            Duration
                          </label>
                          <input
                            id="owner-dur"
                            type="text"
                            value={duration}
                            onChange={(e) => setDuration(e.target.value)}
                            className="w-full px-3 py-2 text-sm font-mono bg-zinc-950 border border-zinc-800 rounded-lg text-white"
                          />
                        </div>
                      ) : (
                        <div>
                          <label htmlFor="owner-adv-p" className="block text-xs font-medium text-zinc-300 mb-1.5">
                            18+ Advisory
                          </label>
                          <select
                            id="owner-adv-p"
                            value={advisory}
                            onChange={(e) => setAdvisory(e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-zinc-950 border border-zinc-800 rounded-lg text-white"
                          >
                            {ADVISORIES.map((item) => (
                              <option key={item} value={item}>
                                {item}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="owner-desc" className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Description / 18+ Note (Optional)
                    </label>
                    <input
                      id="owner-desc"
                      type="text"
                      maxLength={240}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="18+ mature release · Full clip in Telegram group"
                      className="w-full px-3.5 py-2 text-sm bg-zinc-950 border border-zinc-800 rounded-lg text-white placeholder:text-zinc-600"
                    />
                  </div>

                  {tab === 'batch' || (tab === 'video' && videoMode === 'batch') ? (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="batch-cat" className="block text-xs font-medium text-zinc-300 mb-1.5">
                          Category
                        </label>
                        <select
                          id="batch-cat"
                          value={category}
                          onChange={(e) => setCategory(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-zinc-950 border border-zinc-800 rounded-lg text-white"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="batch-adv" className="block text-xs font-medium text-zinc-300 mb-1.5">
                          18+ Advisory
                        </label>
                        <select
                          id="batch-adv"
                          value={advisory}
                          onChange={(e) => setAdvisory(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-zinc-950 border border-zinc-800 rounded-lg text-white"
                        >
                          {ADVISORIES.map((item) => (
                            <option key={item} value={item}>
                              {item}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label htmlFor="owner-tg-link" className="block text-xs font-medium text-zinc-300 mb-1.5">
                        Telegram Group / Post Link
                      </label>
                      <input
                        id="owner-tg-link"
                        type="url"
                        required
                        value={telegramUrl}
                        onChange={(e) => setTelegramUrl(e.target.value)}
                        placeholder="https://t.me/tgfuntag123"
                        className="w-full px-3.5 py-2 text-sm bg-zinc-950 border border-zinc-800 rounded-lg text-white"
                      />
                    </div>
                  )}
                </div>

                {tab === 'batch' && (
                  <>
                    <div>
                      <label htmlFor="batch-tg-link" className="block text-xs font-medium text-zinc-300 mb-1.5">
                        Telegram Group Link for All Selected Photos
                      </label>
                      <input
                        id="batch-tg-link"
                        type="url"
                        required
                        value={telegramUrl}
                        onChange={(e) => setTelegramUrl(e.target.value)}
                        placeholder="https://t.me/tgfuntag123"
                        className="w-full px-3.5 py-2 text-sm bg-zinc-950 border border-zinc-800 rounded-lg text-white"
                      />
                    </div>

                    <label className="flex flex-col items-center justify-center gap-2 px-4 py-8 text-xs font-medium text-zinc-300 bg-zinc-950 hover:bg-zinc-900 border border-dashed border-zinc-700 rounded-xl cursor-pointer transition-colors">
                      <Images className="w-6 h-6 text-[#FF9900]" />
                      <span>
                        {batchPhotoFiles.length > 0
                          ? `${batchPhotoFiles.length} photo(s) ready to upload (max 20 per batch)`
                          : 'Click to Select Multiple Photos (JPEG / PNG / WebP)'}
                      </span>
                      <input
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleBatchPhotoSelect}
                        className="sr-only"
                      />
                    </label>

                    {batchPreviewUrls.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                        {batchPreviewUrls.map((url, idx) => (
                          <div
                            key={url}
                            className="aspect-video rounded-lg overflow-hidden border border-zinc-800 bg-zinc-950"
                          >
                            <img
                              src={url}
                              alt={`Selected photo ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    {botStatus?.botOnline && botStatus?.linkedChat && (
                      <label className="flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sendToTelegramBot}
                          onChange={(e) => setSendToTelegramBot(e.target.checked)}
                          className="rounded border-zinc-700 bg-zinc-950 text-[#FF9900]"
                        />
                        <Send className="w-3.5 h-3.5 text-[#FF9900]" />
                        Also post all selected photos directly to {botStatus.linkedChat.title} via Bot
                      </label>
                    )}
                  </>
                )}

                {tab === 'video' && videoMode === 'batch' && (
                  <>
                    <div>
                      <label htmlFor="batch-vid-tg-link" className="block text-xs font-medium text-zinc-300 mb-1.5">
                        Telegram Group Link for All Selected Videos
                      </label>
                      <input
                        id="batch-vid-tg-link"
                        type="url"
                        required
                        value={telegramUrl}
                        onChange={(e) => setTelegramUrl(e.target.value)}
                        placeholder="https://t.me/tgfuntag123"
                        className="w-full px-3.5 py-2 text-sm bg-zinc-950 border border-zinc-800 rounded-lg text-white"
                      />
                    </div>

                    <label className="flex flex-col items-center justify-center gap-2 px-4 py-8 text-xs font-medium text-zinc-300 bg-zinc-950 hover:bg-zinc-900 border border-dashed border-zinc-700 rounded-xl cursor-pointer transition-colors">
                      <Video className="w-6 h-6 text-[#FF9900]" />
                      <span>
                        {batchVideoFiles.length > 0
                          ? `${batchVideoFiles.length} video(s) ready to upload (max 10 per batch, 100MB each)`
                          : 'Click to Select Multiple Videos (MP4 / WebM / MOV)'}
                      </span>
                      <input
                        type="file"
                        multiple
                        accept="video/mp4,video/webm,video/quicktime"
                        onChange={handleBatchVideoSelect}
                        className="sr-only"
                      />
                    </label>

                    {batchVideoFiles.length > 0 && (
                      <div className="divide-y divide-zinc-800/80 rounded-lg border border-zinc-800 bg-zinc-950 px-4">
                        {batchVideoFiles.map((entry, idx) => (
                          <div
                            key={`${entry.file.name}-${idx}`}
                            className="py-2.5 flex items-center justify-between gap-3 text-xs"
                          >
                            <span className="text-zinc-200 truncate">{entry.file.name}</span>
                            <span className="font-mono tabular-nums text-zinc-400 shrink-0">
                              {entry.duration} · {(entry.file.size / (1024 * 1024)).toFixed(1)} MB
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {tab === 'video' && videoMode !== 'batch' && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label htmlFor="owner-adv-v" className="block text-xs font-medium text-zinc-300 mb-1.5">
                          18+ Advisory
                        </label>
                        <select
                          id="owner-adv-v"
                          value={advisory}
                          onChange={(e) => setAdvisory(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-zinc-950 border border-zinc-800 rounded-lg text-white"
                        >
                          {ADVISORIES.map((item) => (
                            <option key={item} value={item}>
                              {item}
                            </option>
                          ))}
                        </select>
                      </div>

                      {videoMode === 'single' && (
                        <div>
                          <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                            Select Video (MP4 / WebM / MOV, max 100MB)
                          </label>
                          <label className="flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-zinc-300 bg-zinc-950 hover:bg-zinc-900 border border-dashed border-zinc-700 rounded-lg cursor-pointer">
                            <Video className="w-4 h-4 text-[#FF9900]" />
                            <span className="truncate">
                              {selectedVideoFile ? selectedVideoFile.name : 'Choose Video File'}
                            </span>
                            <input
                              type="file"
                              accept="video/mp4,video/webm,video/quicktime"
                              onChange={handleVideoFileSelect}
                              className="sr-only"
                            />
                          </label>
                        </div>
                      )}

                      <div className={videoMode === 'link' ? 'sm:col-span-2' : ''}>
                        <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                          Cover Thumbnail (Optional)
                        </label>
                        <label className="flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-zinc-300 bg-zinc-950 hover:bg-zinc-900 border border-dashed border-zinc-700 rounded-lg cursor-pointer">
                          <Upload className="w-4 h-4 text-zinc-400" />
                          <span>{previewObjectUrl ? 'Replace Cover' : 'Upload Cover Photo'}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={handleImageFileSelect}
                            className="sr-only"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                      <div>
                        <label htmlFor="video-thumb-url" className="block text-xs font-medium text-zinc-300 mb-1.5">
                          Or Thumbnail Image URL (Optional)
                        </label>
                        <input
                          id="video-thumb-url"
                          type="url"
                          value={thumbnailUrlInput}
                          onChange={(e) => setThumbnailUrlInput(e.target.value)}
                          placeholder="https://example.com/thumb.jpg"
                          className="w-full px-3.5 py-2 text-sm bg-zinc-950 border border-zinc-800 rounded-lg text-white placeholder:text-zinc-600"
                        />
                      </div>

                      {videoMode === 'single' &&
                        (authStatus.telegramConfigured ||
                          (botStatus?.botOnline && botStatus?.linkedChat)) &&
                        selectedVideoFile && (
                          <label className="flex items-center gap-2.5 text-xs text-zinc-300 mt-5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={sendToTelegramBot}
                              onChange={(e) => setSendToTelegramBot(e.target.checked)}
                              className="rounded border-zinc-700 bg-zinc-950 text-[#FF9900]"
                            />
                            <Send className="w-3.5 h-3.5 text-[#FF9900]" />
                            Also post video directly to Telegram group via Bot (max 50MB)
                          </label>
                        )}
                    </div>

                    {videoMode === 'single' && videoPreviewUrl && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                        <div className="space-y-2">
                          <div className="rounded-xl overflow-hidden border border-zinc-800 bg-zinc-950">
                            <video
                              ref={videoElementRef}
                              src={videoPreviewUrl}
                              controls
                              playsInline
                              className="w-full aspect-video object-cover bg-black"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={handleCaptureVideoFrame}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-200 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-lg cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5 text-[#FF9900]" />
                            Capture Current Frame as Cover
                          </button>
                        </div>

                        {previewObjectUrl && (
                          <div className="space-y-1.5">
                            <p className="text-xs text-zinc-400">Extracted Cover Preview</p>
                            <div className="rounded-xl overflow-hidden border border-zinc-800 bg-zinc-950">
                              <img
                                src={previewObjectUrl}
                                alt="Video cover preview"
                                className="w-full aspect-video object-cover"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}

                {tab === 'photo' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                        Upload Photo (JPEG / PNG / WebP)
                      </label>
                      <label className="flex items-center justify-center gap-2 px-4 py-3 text-xs font-medium text-zinc-300 bg-zinc-950 hover:bg-zinc-900 border border-dashed border-zinc-700 rounded-lg cursor-pointer">
                        <Upload className="w-4 h-4 text-[#FF9900]" />
                        <span>{previewObjectUrl ? 'Replace Photo' : 'Choose Photo File'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleImageFileSelect}
                          className="sr-only"
                        />
                      </label>
                    </div>

                    <div>
                      <label htmlFor="photo-thumb-url" className="block text-xs font-medium text-zinc-300 mb-1.5">
                        Or Photo URL (Optional)
                      </label>
                      <input
                        id="photo-thumb-url"
                        type="url"
                        value={thumbnailUrlInput}
                        onChange={(e) => setThumbnailUrlInput(e.target.value)}
                        placeholder="https://example.com/photo.jpg"
                        className="w-full px-3.5 py-2 text-sm bg-zinc-950 border border-zinc-800 rounded-lg text-white placeholder:text-zinc-600"
                      />
                    </div>

                    {botStatus?.botOnline && botStatus?.linkedChat && thumbnailBlob && (
                      <label className="sm:col-span-2 flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sendToTelegramBot}
                          onChange={(e) => setSendToTelegramBot(e.target.checked)}
                          className="rounded border-zinc-700 bg-zinc-950 text-[#FF9900]"
                        />
                        <Send className="w-3.5 h-3.5 text-[#FF9900]" />
                        Also post this photo directly to {botStatus.linkedChat.title} via Bot
                      </label>
                    )}
                  </div>
                )}

                {tab !== 'batch' &&
                  !(tab === 'video' && videoMode === 'single' && videoPreviewUrl) &&
                  !(tab === 'video' && videoMode === 'batch') &&
                  previewObjectUrl && (
                    <div className="rounded-xl overflow-hidden border border-zinc-800 bg-zinc-950 max-w-sm">
                      <img
                        src={previewObjectUrl}
                        alt="Upload preview"
                        className="w-full aspect-video object-cover"
                      />
                    </div>
                  )}

                {publishError && <p className="text-xs text-rose-400">{publishError}</p>}
                {publishSuccess && (
                  <p className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                    {publishSuccess}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={publishBusy}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-black bg-[#FF9900] hover:bg-[#ffaa2b] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {publishBusy
                    ? 'Uploading...'
                    : tab === 'batch'
                      ? `Upload ${batchPhotoFiles.length || ''} Photo(s) to Website`
                      : tab === 'photo'
                        ? 'Publish Photo to Website'
                        : videoMode === 'batch'
                          ? `Upload ${batchVideoFiles.length || ''} Video(s) to Website`
                          : videoMode === 'link'
                            ? 'Publish Telegram Link to Website'
                            : sendToTelegramBot
                              ? 'Upload Video to Telegram & Website'
                              : 'Upload Video to Website'}
                </button>
              </form>
            )}

            <div className="rounded-xl border border-zinc-800 bg-[#141414] p-6">
              <h2 className="font-display text-base font-semibold text-white mb-4">
                Published Items ({videos.length})
              </h2>
              {videos.length === 0 ? (
                <p className="text-xs text-zinc-500">No items published yet.</p>
              ) : (
                <div className="divide-y divide-zinc-800/80">
                  {videos.map((item) => (
                    <div
                      key={item.id}
                      className="py-3 flex items-center justify-between gap-4 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-zinc-100 truncate">{item.title}</p>
                        <p className="text-zinc-500 truncate">
                          {item.category} · {item.duration} · {item.telegramUrl}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteVideo(item.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-rose-400 hover:text-rose-300 bg-zinc-900 border border-zinc-800 rounded cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
