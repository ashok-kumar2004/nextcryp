import { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import freeice from 'freeice';
import { Shield, Clock, Users, Send, Smile, Info, Check, CheckCheck, X, Paperclip, Mic, Square, Eye, EyeOff, Lock, Trash2, ArrowLeft, ShieldAlert, Volume2, VolumeX, Maximize2, Minimize2, Video, VideoOff, MicOff, Monitor, MonitorOff, Phone, PhoneOff, Menu, Pin, Download, MessageSquare, MessageSquareOff } from 'lucide-react';
import Picker from 'emoji-picker-react';
import { 
  encryptText, decryptText, encryptBuffer, decryptBuffer, generateKey,
  generateRsaKeyPair, exportRsaPublicKey, importRsaPublicKey, encryptWithRsa, decryptWithRsa
} from '../lib/crypto';

// Custom E2EE Voice Player Component
function VoicePlayer({ src, duration: propDuration, autoPlay, onEnded }) {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(propDuration || 0);
  const [currentTime, setCurrentTime] = useState(0);

  // Load new audio source when src changes or autoPlay triggers
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.load();
      audioRef.current.volume = 1.0;
      if (autoPlay) {
        audioRef.current.play()
          .then(() => setIsPlaying(true))
          .catch((err) => console.error("AutoPlay failed:", err));
      }
    }
  }, [src, autoPlay]);

  // Sync propDuration if it changes or loads later
  useEffect(() => {
    if (propDuration) {
      setDuration(propDuration);
    }
  }, [propDuration]);

  const togglePlay = () => {
    if (audioRef.current) {
      console.log(`[VoicePlayer] Toggling play. Current state - src: ${src ? 'exists' : 'null'}, isPlaying: ${isPlaying}, volume: ${audioRef.current.volume}`);
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        audioRef.current.play()
          .then(() => {
            setIsPlaying(true);
            console.log(`[VoicePlayer] Playback started successfully.`);
          })
          .catch((err) => {
            console.error("[VoicePlayer] Playback failed:", err);
            setIsPlaying(false);
          });
      }
    } else {
      console.warn("[VoicePlayer] audioRef.current is not initialized.");
    }
  };

  const onTimeUpdate = () => {
    if (audioRef.current) {
      const current = audioRef.current.currentTime;
      const nativeDur = audioRef.current.duration;
      const activeDur = (nativeDur && isFinite(nativeDur) && !isNaN(nativeDur)) ? nativeDur : duration;
      
      setCurrentTime(current);
      setProgress(activeDur > 0 ? (current / activeDur) * 100 : 0);
    }
  };

  const onLoadedMetadata = () => {
    if (audioRef.current) {
      const nativeDur = audioRef.current.duration;
      if (nativeDur && isFinite(nativeDur) && !isNaN(nativeDur)) {
        setDuration(nativeDur);
      }
    }
  };

  const onAudioEnded = () => {
    setIsPlaying(false);
    setProgress(0);
    setCurrentTime(0);
    if (onEnded) {
      onEnded();
    }
  };

  const handleSeekChange = (e) => {
    const pct = parseFloat(e.target.value);
    const nativeDur = audioRef.current?.duration;
    const activeDur = (nativeDur && isFinite(nativeDur) && !isNaN(nativeDur)) ? nativeDur : duration;
    
    if (audioRef.current && activeDur > 0) {
      const newTime = (pct / 100) * activeDur;
      audioRef.current.currentTime = newTime;
      setCurrentTime(newTime);
      setProgress(pct);
    }
  };

  const formatTime = (time) => {
    if (isNaN(time) || !isFinite(time)) return '0:00';
    const m = Math.floor(time / 60);
    const s = Math.floor(time % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="flex items-center gap-3 bg-zinc-950/50 border border-zinc-800/80 rounded-2xl p-3 min-w-[240px] shadow-inner">
      <audio
        ref={audioRef}
        src={src}
        onTimeUpdate={onTimeUpdate}
        onLoadedMetadata={onLoadedMetadata}
        onEnded={onAudioEnded}
        preload="metadata"
        className="hidden"
      />
      <button
        type="button"
        onClick={togglePlay}
        className="w-10 h-10 rounded-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 flex items-center justify-center transition-all shrink-0 active:scale-95 cursor-pointer shadow-md"
      >
        {isPlaying ? (
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
        ) : (
          <svg className="w-5 h-5 ml-0.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
        )}
      </button>
      <div className="flex-1 min-w-0 flex flex-col justify-center">
        <div className="w-full relative flex items-center h-2">
          <input
            type="range"
            min="0"
            max="100"
            step="0.1"
            value={progress}
            onChange={handleSeekChange}
            className="w-full h-1 bg-zinc-850 rounded-lg appearance-none cursor-pointer accent-emerald-400 focus:outline-none hover:accent-emerald-300 transition-all"
            style={{
              background: `linear-gradient(to right, #34d399 0%, #34d399 ${progress}%, #27272a ${progress}%, #27272a 100%)`
            }}
          />
        </div>
        <div className="flex justify-between text-[10px] text-zinc-400 mt-2 font-bold uppercase tracking-wider">
          <span>{formatTime(currentTime)}</span>
          <span>{formatTime(duration)}</span>
        </div>
      </div>
    </div>
  );
}

// Custom E2EE Video Card Component
function VideoCard({ stream, name, isLocal, isMuted, isCameraOff, isScreen, onClick, isPinned }) {
  const videoRef = useRef(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
      
      const playPromise = videoRef.current.play();
      if (playPromise !== undefined) {
        playPromise.catch(error => {
          console.warn('[WebRTC] Autoplay prevented, waiting for user interaction:', error);
          
          const playOnInteraction = () => {
            if (videoRef.current) {
              videoRef.current.play()
                .then(() => {
                  console.log('[WebRTC] Video playback started on user interaction.');
                })
                .catch(e => console.warn('[WebRTC] Video playback retry failed:', e));
            }
            window.removeEventListener('click', playOnInteraction);
            window.removeEventListener('touchstart', playOnInteraction);
          };
          
          window.addEventListener('click', playOnInteraction);
          window.addEventListener('touchstart', playOnInteraction);
        });
      }
    }
  }, [stream, isCameraOff, isScreen]);

  return (
    <div 
      onClick={onClick}
      className={`relative rounded-2xl bg-zinc-900 border overflow-hidden shadow-lg group transition-all cursor-pointer ${
        isPinned 
          ? 'border-emerald-500 ring-2 ring-emerald-500/40 w-full h-full' 
          : 'aspect-video border-zinc-800/80 hover:border-emerald-500/50 hover:ring-2 hover:ring-emerald-500/20'
      }`}
    >
      {/* Pin Status Badge */}
      {isPinned && (
        <div className="absolute top-3 left-3 p-1.5 bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 rounded-md backdrop-blur-sm shadow-sm z-20">
          <Pin className="w-3.5 h-3.5 fill-current" />
        </div>
      )}

      {/* Video Element */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isLocal}
        className={`w-full h-full animate-fade-in ${isScreen ? 'object-contain bg-zinc-950' : 'object-cover'} ${(!isCameraOff || isScreen) ? 'block' : 'opacity-0 absolute w-px h-px pointer-events-none'}`}
      />

      {/* Avatar Placeholder */}
      {(isCameraOff && !isScreen) && (
        <div className="absolute inset-0 flex items-center justify-center bg-zinc-900/60 z-10">
          <div className="w-14 h-14 rounded-full bg-gradient-to-tr from-emerald-500/20 to-teal-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 text-lg font-black uppercase tracking-wider animate-pulse">
            {name.substring(0, 2)}
          </div>
        </div>
      )}

      {/* Identity & Status Overlay */}
      <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/80 to-transparent flex justify-between items-center z-10">
        <span className="text-xs font-bold text-zinc-100 truncate max-w-[70%]">
          {name} {isLocal && "(You)"} {isScreen && " (Screen Share)"}
        </span>
        
        <div className="flex items-center gap-1.5 shrink-0">
          {isMuted && (
            <span className="p-1 bg-red-500/20 border border-red-500/30 text-red-400 rounded-full flex items-center justify-center" title="Muted">
              <MicOff className="w-3 h-3" />
            </span>
          )}
          {isCameraOff && !isScreen && (
            <span className="p-1 bg-red-500/20 border border-red-500/30 text-red-400 rounded-full flex items-center justify-center" title="Camera Off">
              <VideoOff className="w-3 h-3" />
            </span>
          )}
        </div>
      </div>

      {/* DTLS-SRTP Security Badge */}
      <div className="absolute top-3 right-3 px-2 py-1 bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 rounded-md text-[9px] font-black tracking-widest flex items-center gap-1 shadow-sm backdrop-blur-sm z-10">
        <Shield className="w-2.5 h-2.5" />
        <span>DTLS-SRTP</span>
      </div>
    </div>
  );
}

export default function ChatRoom({ roomData, initialTtl, guestName, decryptionKey, creatorToken, onLeave }) {
  const [socket, setSocket] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messageInput, setMessageInput] = useState('');
  const [participants, setParticipants] = useState({});
  const [typingUsers, setTypingUsers] = useState({});
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [timeLeft, setTimeLeft] = useState(initialTtl);
  const [mentionQuery, setMentionQuery] = useState(null);
  const [toast, setToast] = useState(null);
  const [showConfirmDestroy, setShowConfirmDestroy] = useState(false);

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(prev => {
        if (prev && prev.message === message) return null;
        return prev;
      });
    }, 4000);
  };
  const isCreator = !!creatorToken;
  
  // E2EE & Media Sharing States
  const [activeKey, setActiveKey] = useState(decryptionKey || window.location.hash.substring(1) || '');
  const [roomError, setRoomError] = useState(null);
  const [isViewOnce, setIsViewOnce] = useState(false);
  const [roomLockedState, setRoomLockedState] = useState(roomData?.isLocked || false);
  const [isFileSending, setIsFileSending] = useState(false);
  const [pinnedVideoId, setPinnedVideoId] = useState(null);
  const [lightboxMedia, setLightboxMedia] = useState(null);
  
  // View Once Hold-to-Reveal State
  const [holdingMessageId, setHoldingMessageId] = useState(null);
  const [isShielded, setIsShielded] = useState(false);
  const [screenshotShieldActive, setScreenshotShieldActive] = useState(false);
  const [isFullscreenBlock, setIsFullscreenBlock] = useState(false);
  const shieldTimeoutRef = useRef(null);
  const [isRecording, setIsRecording] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [audioDevices, setAudioDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [recordingTime, setRecordingTime] = useState(0);
  const [showSidebar, setShowSidebar] = useState(false);
  const [notificationsMuted, setNotificationsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(!!document.fullscreenElement);
  const [allowNoFullscreen, setAllowNoFullscreen] = useState(false);
  const allowNoFullscreenRef = useRef(allowNoFullscreen);

  // WebRTC Video Conferencing States & Refs
  const [inVideoCall, setInVideoCall] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [localStream, setLocalStream] = useState(null);
  const [screenStream, setScreenStream] = useState(null);
  const [remoteStreams, setRemoteStreams] = useState([]); // [{ peerId, peerName, streamId, stream }]
  const [peerMediaStates, setPeerMediaStates] = useState({}); // { [peerId]: { isMuted, isCameraOff, isScreenSharing } }
  const [isMediaLoading, setIsMediaLoading] = useState(false);

  const inVideoCallRef = useRef(inVideoCall);
  useEffect(() => {
    inVideoCallRef.current = inVideoCall;
  }, [inVideoCall]);

  const localStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const peerConnectionsRef = useRef({}); // { [peerId]: RTCPeerConnection }
  const screenSendersRef = useRef({}); // { [peerId]: [RTCRtpSender] }
  const makingOfferRef = useRef({}); // { [peerId]: boolean }
  const iceCandidatesQueueRef = useRef({}); // { [peerId]: [RTCIceCandidate] }

  const isScreenSharingRef = useRef(isScreenSharing);
  useEffect(() => {
    isScreenSharingRef.current = isScreenSharing;
  }, [isScreenSharing]);

  const [showChatPanel, setShowChatPanel] = useState(true);
  const showChatPanelRef = useRef(showChatPanel);
  useEffect(() => {
    showChatPanelRef.current = showChatPanel;
  }, [showChatPanel]);

  const [unreadCount, setUnreadCount] = useState(0);
  useEffect(() => {
    if (showChatPanel) {
      setUnreadCount(0);
    }
  }, [showChatPanel]);

  const isMutedRef = useRef(isMuted);
  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  const isCameraOffRef = useRef(isCameraOff);
  useEffect(() => {
    isCameraOffRef.current = isCameraOff;
  }, [isCameraOff]);

  const refreshAudioDevices = async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const mics = devices.filter(d => d.kind === 'audioinput');
      setAudioDevices(mics);
      if (mics.length > 0 && !selectedDeviceId) {
        setSelectedDeviceId(mics[0].deviceId);
      }
    } catch (e) {
      console.warn("Could not enumerate audio devices:", e);
    }
  };

  useEffect(() => {
    refreshAudioDevices();
    if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
      navigator.mediaDevices.addEventListener('devicechange', refreshAudioDevices);
    }
    return () => {
      if (navigator.mediaDevices && navigator.mediaDevices.removeEventListener) {
        navigator.mediaDevices.removeEventListener('devicechange', refreshAudioDevices);
      }
    };
  }, []);

  useEffect(() => {
    allowNoFullscreenRef.current = allowNoFullscreen;
  }, [allowNoFullscreen]);

  const triggerTemporaryShield = () => {
    if (shieldTimeoutRef.current) {
      clearTimeout(shieldTimeoutRef.current);
    }
    setScreenshotShieldActive(true);
    shieldTimeoutRef.current = setTimeout(() => {
      setScreenshotShieldActive(false);
      shieldTimeoutRef.current = null;
    }, 5000);
  };

  useEffect(() => {
    const handleFullscreenChange = () => {
      const isCurrentlyFullscreen = !!document.fullscreenElement;
      setIsFullscreen(isCurrentlyFullscreen);
      
      if (isCurrentlyFullscreen) {
        setAllowNoFullscreen(false);
        setIsFullscreenBlock(false);
      } else if (!allowNoFullscreenRef.current) {
        setIsFullscreenBlock(true);
      }
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      setAllowNoFullscreen(false);
      document.documentElement.requestFullscreen().catch(err => {
        console.warn("Fullscreen request failed or blocked:", err);
      });
    } else {
      setAllowNoFullscreen(true);
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    }
  };

  const handleReenterFullscreen = () => {
    if (!document.fullscreenElement) {
      setAllowNoFullscreen(false);
      document.documentElement.requestFullscreen()
        .then(() => {
          setIsFullscreenBlock(false);
        })
        .catch(err => {
          console.warn("Re-entering fullscreen failed:", err);
        });
    }
  };

  const notificationsMutedRef = useRef(notificationsMuted);
  useEffect(() => {
    notificationsMutedRef.current = notificationsMuted;
  }, [notificationsMuted]);

  const playNotificationSound = () => {
    if (notificationsMutedRef.current) return;
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      
      const playTone = (freq, startTime, duration) => {
        const osc = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, startTime);
        
        gainNode.gain.setValueAtTime(0.06, startTime);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
        
        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        
        osc.start(startTime);
        osc.stop(startTime + duration);
      };

      const now = audioCtx.currentTime;
      playTone(523.25, now, 0.15); // C5
      playTone(659.25, now + 0.08, 0.25); // E5
    } catch (e) {
      console.warn("Could not play notification sound:", e);
    }
  };

  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);
  const objectUrlsRef = useRef([]);
  const incomingFilesRef = useRef({});
  
  // Ephemeral RSA key pair for key exchange
  const rsaKeyPairRef = useRef(null);
  
  // Voice Recording Refs
  const audioContextRef = useRef(null);
  const audioSourceRef = useRef(null);
  const audioProcessorRef = useRef(null);
  const audioBuffersRef = useRef([]);
  const audioLengthRef = useRef(0);
  const mediaRecorderRef = useRef(null);
  const recordingTimerRef = useRef(null);
  const recordingChunksRef = useRef([]);
  const isRecordingCancelledRef = useRef(false);

  // Sync socket state to ref for timer cleanup
  const socketRef = useRef(socket);
  useEffect(() => {
    socketRef.current = socket;
  }, [socket]);

  // Export Session Data
  const exportSessionData = () => {
    try {
      const chatExport = messages.map(msg => {
        if (msg.isMedia) {
          return {
            sender: msg.senderName,
            timestamp: new Date(msg.timestamp).toISOString(),
            type: 'media',
            fileName: msg.fileName,
            fileType: msg.fileType,
            isViewOnce: !!msg.isViewOnce,
            duration: msg.duration || undefined
          };
        } else {
          return {
            sender: msg.senderName,
            timestamp: new Date(msg.timestamp).toISOString(),
            type: 'text',
            text: msg.text
          };
        }
      });

      const mediaMetadata = messages
        .filter(msg => msg.isMedia)
        .map(msg => ({
          sender: msg.senderName,
          timestamp: new Date(msg.timestamp).toISOString(),
          fileName: msg.fileName,
          fileType: msg.fileType,
          isViewOnce: !!msg.isViewOnce,
          duration: msg.duration || undefined
        }));

      const sessionSummary = {
        roomName: roomData.name,
        roomId: roomData.id,
        exportedBy: guestName,
        exportedAt: new Date().toISOString(),
        durationSeconds: initialTtl - timeLeft,
        timeLeftSeconds: timeLeft,
        totalMessages: messages.length,
        textMessagesCount: messages.filter(m => !m.isMedia).length,
        mediaSharedCount: mediaMetadata.length,
        participants: Object.values(participants).map(p => p.name)
      };

      const dataStr = JSON.stringify({
        sessionSummary,
        chatExport,
        mediaMetadata
      }, null, 2);

      const blob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const linkElement = document.createElement('a');
      linkElement.href = url;
      linkElement.download = `nexcrypt-session-${roomData.id}.json`;
      document.body.appendChild(linkElement);
      linkElement.click();
      document.body.removeChild(linkElement);
      URL.revokeObjectURL(url);
      console.log('[NexCrypt] Session exported successfully.');
    } catch (e) {
      console.error('Failed to export session data:', e);
    }
  };

  // Perform Final Cleanup
  const performFinalCleanup = () => {
    console.log('[NexCrypt] Initiating complete room cleanup...');
    
    // 1. Disconnect socket
    if (socketRef.current) {
      try {
        socketRef.current.disconnect();
      } catch (e) {
        console.error('Socket disconnect error:', e);
      }
    }

    // 2. Disconnect WebRTC Peers
    if (peerConnectionsRef.current) {
      Object.keys(peerConnectionsRef.current).forEach(peerId => {
        const pc = peerConnectionsRef.current[peerId];
        if (pc) {
          try {
            pc.getSenders().forEach(sender => {
              if (sender.track) {
                sender.track.stop();
              }
            });
            pc.close();
          } catch (e) {
            console.error('WebRTC peer teardown error:', e);
          }
        }
      });
      peerConnectionsRef.current = {};
    }

    // Stop local video and screen tracks
    if (localStreamRef.current) {
      try {
        localStreamRef.current.getTracks().forEach(track => track.stop());
      } catch (e) {}
      localStreamRef.current = null;
    }
    if (screenStreamRef.current) {
      try {
        screenStreamRef.current.getTracks().forEach(track => track.stop());
      } catch (e) {}
      screenStreamRef.current = null;
    }

    // 3. Clear states
    setMessages([]);
    setParticipants({});
    setTypingUsers({});
    setRemoteStreams([]);
    setPeerMediaStates({});
    setLocalStream(null);

    // 4. Overwrite encryption keys
    setActiveKey('');
    if (activeKeyRef) {
      activeKeyRef.current = '';
    }
    if (rsaKeyPairRef) {
      rsaKeyPairRef.current = null;
    }

    // 5. Revoke Object URLs
    if (objectUrlsRef.current) {
      objectUrlsRef.current.forEach(url => {
        try {
          URL.revokeObjectURL(url);
        } catch (e) {}
      });
      objectUrlsRef.current = [];
    }

    // Clean up audio contexts & recorders
    if (audioContextRef.current) {
      try {
        audioContextRef.current.close();
      } catch (e) {}
      audioContextRef.current = null;
    }
    audioBuffersRef.current = [];
    recordingChunksRef.current = [];
    incomingFilesRef.current = {};

    // Clear hash
    try {
      window.location.hash = '';
    } catch (e) {}

    console.log('[NexCrypt] Room data and encryption keys wiped successfully.');
  };

  // Expiry Timer
  useEffect(() => {
    const interval = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(interval);
          performFinalCleanup();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      performFinalCleanup();
    };
  }, []);

  // Auto-pin screen share streams when they arrive (Google Meet style)
  useEffect(() => {
    const remoteScreen = remoteStreams.find(s => {
      const peerState = peerMediaStates[s.peerId] || {};
      return s.streamId === peerState.screenStreamId || 
             (s.stream && s.stream.getAudioTracks().length === 0 && s.stream.getVideoTracks().length > 0);
    });
    
    if (remoteScreen) {
      setPinnedVideoId(remoteScreen.streamId || remoteScreen.peerId);
    } else if (screenStream) {
      setPinnedVideoId('local-screen');
    }
  }, [remoteStreams, peerMediaStates, screenStream]);

  // Global Screen Shield (Anti-Screenshot/Blur for Entire Chat)
  useEffect(() => {
    const handleBlur = () => {
      if (isScreenSharingRef.current) return;
      setIsShielded(true);
    };
    const handleFocus = () => {
      setIsShielded(false);
    };

    const handleGlobalKeyDown = (e) => {
      if (isScreenSharingRef.current) return;
      const isDevTools = 
        e.key === 'F12' ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key?.toLowerCase() === 'i' || e.key?.toLowerCase() === 'c' || e.key?.toLowerCase() === 'j')) ||
        (e.metaKey && e.altKey && (e.key?.toLowerCase() === 'i' || e.key?.toLowerCase() === 'c' || e.key?.toLowerCase() === 'j'));
      
      const isSaveOrPrint = 
        (e.ctrlKey || e.metaKey) && (e.key?.toLowerCase() === 's' || e.key?.toLowerCase() === 'p');

      const isScreenshot = 
        e.key === 'PrintScreen' || 
        e.key === 'Snapshot' || 
        ((e.ctrlKey || e.metaKey || e.shiftKey) && (e.key?.toLowerCase() === 'printscreen' || e.key?.toLowerCase() === 'snapshot')) ||
        (e.metaKey && e.shiftKey && e.key?.toLowerCase() === 's');

      if (isDevTools || isSaveOrPrint || isScreenshot) {
        e.preventDefault();
        console.log("[Security] Dangerous keyboard shortcut detected. Shielding normal chat layout.");
        triggerTemporaryShield();
      }
    };

    const handleBeforePrint = () => {
      if (isScreenSharingRef.current) return;
      triggerTemporaryShield();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (isScreenSharingRef.current) return;
        setIsShielded(true);
      } else {
        setIsShielded(false);
      }
    };

    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('keydown', handleGlobalKeyDown);
    window.addEventListener('beforeprint', handleBeforePrint);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('keydown', handleGlobalKeyDown);
      window.removeEventListener('beforeprint', handleBeforePrint);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (shieldTimeoutRef.current) {
        clearTimeout(shieldTimeoutRef.current);
      }
    };
  }, []);

  // Disable text copying inside the chat room
  useEffect(() => {
    const handleCopy = (e) => {
      e.preventDefault();
      showToast("Text copying is disabled in this E2EE session for security reasons.", "error");
    };
    document.addEventListener('copy', handleCopy);
    return () => document.removeEventListener('copy', handleCopy);
  }, []);

  // Anti-Screenshot & Focus Loss Auto-wipe Protection
  useEffect(() => {
    if (!holdingMessageId) return;

    // 1. Instant wipe on window blur (focus loss)
    const handleWindowBlur = () => {
      if (isScreenSharingRef.current) return;
      console.log("[Security] Window blur / screenshot tool active, wiping media.");
      handleEndReveal(null, holdingMessageId);
    };

    // 2. Intercept keyboard screenshot, inspect, and saving shortcuts
    const handleKeyDown = (e) => {
      if (isScreenSharingRef.current) return;
      const isDevTools = 
        e.key === 'F12' ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key?.toLowerCase() === 'i' || e.key?.toLowerCase() === 'c' || e.key?.toLowerCase() === 'j')) ||
        (e.metaKey && e.altKey && (e.key?.toLowerCase() === 'i' || e.key?.toLowerCase() === 'c' || e.key?.toLowerCase() === 'j'));
      
      const isSaveOrPrint = 
        (e.ctrlKey || e.metaKey) && (e.key?.toLowerCase() === 's' || e.key?.toLowerCase() === 'p');

      const isScreenshot = 
        e.key === 'PrintScreen' || 
        e.key === 'Snapshot' || 
        ((e.ctrlKey || e.metaKey || e.shiftKey) && (e.key?.toLowerCase() === 'printscreen' || e.key?.toLowerCase() === 'snapshot')) ||
        (e.metaKey && e.shiftKey && e.key?.toLowerCase() === 's');

      if (isDevTools || isSaveOrPrint || isScreenshot) {
        e.preventDefault();
        console.log("[Security] Keystroke check triggered. Wiping E2EE media.");
        handleEndReveal(null, holdingMessageId);
      }
    };

    // 3. Prevent print view
    const handleBeforePrint = () => {
      if (isScreenSharingRef.current) return;
      console.log("[Security] Print request triggered, wiping media.");
      handleEndReveal(null, holdingMessageId);
    };

    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('beforeprint', handleBeforePrint);
    document.addEventListener('visibilitychange', handleWindowBlur);

    return () => {
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('beforeprint', handleBeforePrint);
      document.removeEventListener('visibilitychange', handleWindowBlur);
    };
  }, [holdingMessageId]);

  // WebRTC Mesh Manager & Lifecycle Handlers
  const cleanupPeer = (peerId) => {
    console.log(`[WebRTC] Cleaning up peer connection for: ${peerId}`);
    const pc = peerConnectionsRef.current[peerId];
    if (pc) {
      try {
        pc.close();
      } catch (e) {}
      delete peerConnectionsRef.current[peerId];
    }
    delete screenSendersRef.current[peerId];
    delete makingOfferRef.current[peerId];
    delete iceCandidatesQueueRef.current[peerId];
    
    // Remove all remote streams associated with this peerId
    setRemoteStreams(prev => prev.filter(s => s.peerId !== peerId));
    setPeerMediaStates(prev => {
      const next = { ...prev };
      delete next[peerId];
      return next;
    });
  };

  const createPeerConnection = (socketInstance, peerId, peerName, isOfferer) => {
    console.log(`[WebRTC] Creating peer connection for ${peerName} (${peerId}), isOfferer: ${isOfferer}`);
    
    // Close stale connection if it exists to ensure a clean re-connection state
    if (peerConnectionsRef.current[peerId]) {
      console.log(`[WebRTC] Cleaning up stale peer connection for ${peerId}`);
      try {
        peerConnectionsRef.current[peerId].close();
      } catch (e) {}
      delete peerConnectionsRef.current[peerId];
    }
    delete iceCandidatesQueueRef.current[peerId];
    
    const turnUrls = import.meta.env.VITE_TURN_URL 
      ? import.meta.env.VITE_TURN_URL.split(',').map(u => u.trim()) 
      : [
          'turn:openrelay.metered.ca:80',
          'turn:openrelay.metered.ca:443',
          'turn:openrelay.metered.ca:443?transport=tcp',
          'turns:openrelay.metered.ca:443?transport=tcp'
        ];
    const turnUser = import.meta.env.VITE_TURN_USERNAME || 'openrelayproject';
    const turnPassword = import.meta.env.VITE_TURN_PASSWORD || 'openrelayproject';

    const pc = new RTCPeerConnection({
      iceServers: [
        ...freeice(),
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' },
        { urls: 'stun:stun.services.mozilla.com:3478' },
        { urls: 'stun:stun.services.mozilla.com' },
        { urls: 'stun:global.stun.twilio.com:3478' },
        { urls: 'stun:stun.stunprotocol.org:3478' },
        { urls: 'stun:stun.l.google.com:19305' },
        { urls: 'stun:stun.l.google.com:19307' },
        {
          urls: turnUrls,
          username: turnUser,
          credential: turnPassword
        }
      ]
    });

    peerConnectionsRef.current[peerId] = pc;
    makingOfferRef.current[peerId] = false;

    // 1. ICE Candidate handler
    pc.onicecandidate = (event) => {
      if (event.candidate && socketInstance) {
        socketInstance.emit('video-signal', { to: peerId, signal: { candidate: event.candidate } });
      }
    };

    // 2. Track handler
    pc.ontrack = (event) => {
      console.log(`[WebRTC] Received track: ${event.track.kind} from ${peerName}`);
      
      const incomingStream = event.streams[0] || new MediaStream([event.track]);
      const streamId = incomingStream.id;

      setRemoteStreams(prev => {
        const existing = prev.find(s => s.streamId === streamId);
        if (existing) {
          // Add track to the existing stream for this peer/streamId
          if (!existing.stream.getTracks().includes(event.track)) {
             existing.stream.addTrack(event.track);
          }
          // Return new array and new MediaStream reference to force React re-render
          return prev.map(s => s.streamId === streamId ? { ...s, stream: new MediaStream(existing.stream.getTracks()) } : s);
        }
        
        return [...prev, {
          peerId,
          peerName,
          streamId: streamId,
          stream: incomingStream
        }];
      });

      event.track.onended = () => {
        setRemoteStreams(prev => {
          const existing = prev.find(s => s.streamId === streamId);
          if (existing) {
             const newTracks = existing.stream.getTracks().filter(t => t !== event.track);
             if (newTracks.length === 0) {
                 return prev.filter(s => s.streamId !== streamId);
             }
             return prev.map(s => s.streamId === streamId ? { ...s, stream: new MediaStream(newTracks) } : s);
          }
          return prev;
        });
      };
    };

    pc.oniceconnectionstatechange = () => {
      console.log(`[WebRTC] ICE connection state with ${peerId}: ${pc.iceConnectionState}`);
      if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') {
        console.log(`[WebRTC] ICE failed/disconnected for ${peerId}`);
      }
    };

    pc.onconnectionstatechange = () => {
      console.log(`[WebRTC] Connection state with ${peerId}: ${pc.connectionState}`);
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        cleanupPeer(peerId);
      }
    };

    // 3. Polite/Impolite renegotiation handler
    let initialNegotiationBypassed = false;
    pc.onnegotiationneeded = async () => {
      // Only initiate negotiation if we are the Offerer OR if the connection is already established
      if (!isOfferer && !initialNegotiationBypassed) {
        console.log(`[WebRTC] Answerer bypassing initial onnegotiationneeded for ${peerId}`);
        initialNegotiationBypassed = true;
        return;
      }
      try {
        makingOfferRef.current[peerId] = true;
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socketInstance.emit('video-signal', { to: peerId, signal: { sdp: pc.localDescription } });
      } catch (err) {
        console.error(`[WebRTC] Error during negotiation with ${peerId}:`, err);
      } finally {
        makingOfferRef.current[peerId] = false;
      }
    };

    // 4. Attach local stream tracks AFTER binding negotiation handler
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => {
        pc.addTrack(track, localStreamRef.current);
      });
    }

    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(track => {
        const sender = pc.addTrack(track, screenStreamRef.current);
        if (!screenSendersRef.current[peerId]) screenSendersRef.current[peerId] = [];
        screenSendersRef.current[peerId].push(sender);
      });
    }
  };

  const joinVideoCall = async (startVideo = true) => {
    setIsMediaLoading(true);
    try {
      console.log(`[WebRTC] Requesting media access. Video: ${startVideo}...`);
      const constraints = {
        video: startVideo ? {
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 24 }
        } : false,
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      };

      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (mediaErr) {
        if (startVideo) {
          console.warn('[WebRTC] Camera access failed. Falling back to audio-only...');
          stream = await navigator.mediaDevices.getUserMedia({
            video: false,
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true
            }
          });
          startVideo = false; // Set video to false since we fell back
        } else {
          throw mediaErr;
        }
      }

      localStreamRef.current = stream;
      setLocalStream(stream);
      refreshAudioDevices();
      setInVideoCall(true);
      inVideoCallRef.current = true; // Synchronously set ref to avoid race condition on signaling
      setIsMuted(false);
      setIsCameraOff(!startVideo);

      if (socket) {
        socket.emit('join-video', {
          roomId: roomData.id,
          participantName: guestName,
          mediaState: {
            isMuted: false,
            isCameraOff: !startVideo,
            isScreenSharing: false,
            screenStreamId: null
          }
        });
      }
    } catch (err) {
      console.error('[WebRTC] Failed to acquire user media:', err);
    } finally {
      setIsMediaLoading(false);
    }
  };

  const leaveVideoCall = () => {
    console.log('[WebRTC] Leaving video call...');
    inVideoCallRef.current = false; // Synchronously set ref to avoid race condition on signaling
    
    // Stop all local tracks
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => track.stop());
      localStreamRef.current = null;
    }
    setLocalStream(null);

    // Stop screen share if active
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(track => track.stop());
      screenStreamRef.current = null;
    }
    setScreenStream(null);

    // Close all peer connections
    Object.keys(peerConnectionsRef.current).forEach(peerId => {
      cleanupPeer(peerId);
    });

    setInVideoCall(false);
    setIsMuted(false);
    setIsCameraOff(false);
    setIsScreenSharing(false);
    setRemoteStreams([]);
    setPeerMediaStates({});
    setPinnedVideoId(null);

    if (socket) {
      socket.emit('leave-video', { roomId: roomData.id });
    }
  };

  const toggleMute = () => {
    if (localStreamRef.current) {
      const audioTrack = localStreamRef.current.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        const newMuted = !audioTrack.enabled;
        setIsMuted(newMuted);
        
        if (socket) {
          socket.emit('video-media-state', {
            roomId: roomData.id,
            mediaState: {
              isMuted: newMuted,
              isCameraOff,
              isScreenSharing,
              screenStreamId: screenStreamRef.current ? screenStreamRef.current.id : null
            }
          });
        }
      }
    }
  };

  const toggleCamera = async () => {
    if (localStreamRef.current) {
      let videoTrack = localStreamRef.current.getVideoTracks()[0];
      
      // If we don't have a video track (e.g. joined as audio-only), we need to acquire it
      if (!videoTrack) {
        setIsMediaLoading(true);
        try {
          console.log('[WebRTC] Acquiring video track for camera toggle...');
          const tempStream = await navigator.mediaDevices.getUserMedia({
            video: {
              width: { ideal: 640 },
              height: { ideal: 480 },
              frameRate: { ideal: 24 }
            }
          });
          const newVideoTrack = tempStream.getVideoTracks()[0];
          
          // Add the track to localStreamRef
          localStreamRef.current.addTrack(newVideoTrack);
          setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
          
          // Add track to all active peer connections
          Object.keys(peerConnectionsRef.current).forEach(peerId => {
            const pc = peerConnectionsRef.current[peerId];
            pc.addTrack(newVideoTrack, localStreamRef.current);
          });
          
          setIsCameraOff(false);
          
          if (socket) {
            socket.emit('video-media-state', {
              roomId: roomData.id,
              mediaState: { 
                isMuted, 
                isCameraOff: false, 
                isScreenSharing,
                screenStreamId: screenStreamRef.current ? screenStreamRef.current.id : null
              }
            });
          }
          return;
        } catch (e) {
          console.error('[WebRTC] Failed to acquire video track:', e);
          showToast('Could not access your camera.', 'error');
          return;
        } finally {
          setIsMediaLoading(false);
        }
      }
      
      // Stop the hardware camera track and release it
      try {
        videoTrack.stop();
      } catch (err) {
        console.error('[WebRTC] Error stopping video track:', err);
      }
      localStreamRef.current.removeTrack(videoTrack);
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));

      // Remove the video track sender from all active peer connections to stop streaming to peers
      Object.keys(peerConnectionsRef.current).forEach(peerId => {
        const pc = peerConnectionsRef.current[peerId];
        const senders = pc.getSenders();
        const videoSender = senders.find(s => s.track && s.track.kind === 'video' && s.track !== screenStreamRef.current?.getVideoTracks()[0]);
        if (videoSender) {
          try {
            pc.removeTrack(videoSender);
          } catch (e) {
            console.error(`[WebRTC] Failed to remove track for peer ${peerId}:`, e);
          }
        }
      });

      setIsCameraOff(true);
      
      if (socket) {
        socket.emit('video-media-state', {
          roomId: roomData.id,
          mediaState: {
            isMuted,
            isCameraOff: true,
            isScreenSharing,
            screenStreamId: screenStreamRef.current ? screenStreamRef.current.id : null
          }
        });
      }
    }
  };

  const toggleScreenShare = async () => {
    if (isScreenSharing) {
      stopScreenShare();
    } else {
      setIsMediaLoading(true);
      try {
        console.log('[WebRTC] Requesting screen sharing...');
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: true
        });

        screenStreamRef.current = stream;
        setScreenStream(stream);
        setIsScreenSharing(true);

        const screenTracks = stream.getTracks();
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          videoTrack.onended = () => {
            stopScreenShare();
          };
        }

        // Add tracks to all active peer connections
        Object.keys(peerConnectionsRef.current).forEach(peerId => {
          const pc = peerConnectionsRef.current[peerId];
          if (!screenSendersRef.current[peerId]) screenSendersRef.current[peerId] = [];
          
          screenTracks.forEach(track => {
            const sender = pc.addTrack(track, stream);
            screenSendersRef.current[peerId].push(sender);
          });
        });

        if (socket) {
          socket.emit('video-media-state', {
            roomId: roomData.id,
            mediaState: {
              isMuted,
              isCameraOff,
              isScreenSharing: true,
              screenStreamId: stream.id
            }
          });
        }
      } catch (err) {
        console.error('[WebRTC] Failed to start screen sharing:', err);
      } finally {
        setIsMediaLoading(false);
      }
    }
  };

  const stopScreenShare = () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(track => track.stop());
      screenStreamRef.current = null;
      setScreenStream(null);
    }
    setIsScreenSharing(false);

    // Remove screen track from all active peer connections
    Object.keys(peerConnectionsRef.current).forEach(peerId => {
      const pc = peerConnectionsRef.current[peerId];
      const senders = screenSendersRef.current[peerId] || [];
      senders.forEach(sender => {
        try {
          pc.removeTrack(sender);
        } catch (e) {
          console.error(`[WebRTC] Error removing screen track for ${peerId}:`, e);
        }
      });
      delete screenSendersRef.current[peerId];
    });

    if (socket) {
      socket.emit('video-media-state', {
        roomId: roomData.id,
        mediaState: {
          isMuted,
          isCameraOff,
          isScreenSharing: false,
          screenStreamId: null
        }
      });
    }
  };

  // Cleanup WebRTC connections on unmount
  useEffect(() => {
    return () => {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(track => track.stop());
      }
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach(track => track.stop());
      }
      Object.keys(peerConnectionsRef.current).forEach(peerId => {
        const pc = peerConnectionsRef.current[peerId];
        if (pc) {
          try { pc.close(); } catch (e) {}
        }
      });
    };
  }, []);

  // Auto-join video/audio call once E2EE room key is synced and socket is active
  useEffect(() => {
    if (socket && activeKey) {
      console.log("[WebRTC] E2EE room key synced. Auto-joining video call...");
      joinVideoCall(true);
    }
  }, [socket, activeKey]);

  // Sync activeKey state to ref to avoid socket reconnects on key changes
  const activeKeyRef = useRef(activeKey);
  useEffect(() => {
    activeKeyRef.current = activeKey;
  }, [activeKey]);

  // Auto-generate room key if none is received after joining (e.g. if we are the first to connect)
  useEffect(() => {
    if (socket && !activeKey) {
      const timeout = setTimeout(async () => {
        if (!activeKeyRef.current) {
          const newKey = generateKey();
          setActiveKey(newKey);
          window.location.hash = newKey;
          console.log('Automated E2EE room key generated successfully.');
        }
      }, 1500);
      return () => clearTimeout(timeout);
    }
  }, [socket, activeKey]);

  // Socket Connection
  useEffect(() => {
    const socketUrl = import.meta.env.VITE_BACKEND_URL || window.location.origin;
    const newSocket = io(socketUrl);
    
    newSocket.on('connect', async () => {
      newSocket.emit('join-room', { 
        roomId: roomData.id, 
        participantName: guestName,
        creatorToken: isCreator ? creatorToken : ''
      });

      // If we don't have the room key yet, start RSA key exchange handshake
      if (!activeKeyRef.current) {
        try {
          rsaKeyPairRef.current = await generateRsaKeyPair();
          const publicKeyJwk = await exportRsaPublicKey(rsaKeyPairRef.current.publicKey);
          newSocket.emit('request-room-key', {
            roomId: roomData.id,
            publicKey: publicKeyJwk
          });
          console.log('[E2EE] Requesting room key exchange...');
        } catch (err) {
          console.error('Failed to generate RSA exchange pair:', err);
        }
      }

      // If we were already in a video call (e.g. on socket reconnect), clean up stale connections and re-join
      if (inVideoCallRef.current) {
        console.log('[WebRTC] Socket connected. Cleaning up old connections and re-joining video call...');
        Object.keys(peerConnectionsRef.current).forEach(peerId => {
          const pc = peerConnectionsRef.current[peerId];
          if (pc) {
            try { pc.close(); } catch (e) {}
          }
        });
        peerConnectionsRef.current = {};
        screenSendersRef.current = {};
        makingOfferRef.current = {};
        iceCandidatesQueueRef.current = {};
        setRemoteStreams([]);
        setPeerMediaStates({});

        newSocket.emit('join-video', {
          roomId: roomData.id,
          participantName: guestName,
          mediaState: {
            isMuted: isMutedRef.current,
            isCameraOff: isCameraOffRef.current,
            isScreenSharing: isScreenSharingRef.current,
            screenStreamId: screenStreamRef.current ? screenStreamRef.current.id : null
          }
        });
      }
    });

    newSocket.on('room-participants', (data) => {
      setParticipants(data);
    });

    newSocket.on('participant-joined', (data) => {
      setParticipants(prev => ({ ...prev, [data.id]: { name: data.name, joinedAt: Date.now() } }));
    });

    newSocket.on('participant-left', (data) => {
      setParticipants(prev => {
        const newObj = { ...prev };
        delete newObj[data.id];
        return newObj;
      });
      setTypingUsers(prev => {
        const newObj = { ...prev };
        delete newObj[data.id];
        return newObj;
      });
    });

    // WebRTC Signaling listeners
    newSocket.on('video-participants-list', (peers) => {
      if (!inVideoCallRef.current) return;
      console.log('[WebRTC] Received video participants list.');
      
      // For each peer currently in the video call, we initiate the connection (we are the Offerer)
      for (const peer of peers) {
        if (!peerConnectionsRef.current[peer.id]) {
          setPeerMediaStates(prev => ({ ...prev, [peer.id]: peer.mediaState }));
          createPeerConnection(newSocket, peer.id, peer.name, true);
        }
      }
    });

    newSocket.on('video-participant-joined', ({ id, name, mediaState }) => {
      if (!inVideoCallRef.current) return;
      console.log(`[WebRTC] Peer joined video call: ${name} (${id})`);
      
      setPeerMediaStates(prev => ({ ...prev, [id]: mediaState }));
      
      // The other peer will initiate the connection (we are the Answerer).
      if (!peerConnectionsRef.current[id]) {
        createPeerConnection(newSocket, id, name, false);
      }
    });

    newSocket.on('video-signal', async ({ from, signal }) => {
      if (!inVideoCallRef.current) return;
      
      let pc = peerConnectionsRef.current[from];
      if (!pc) {
        console.log(`[WebRTC] Signal received before connection initialized. Creating connection for ${from}...`);
        createPeerConnection(newSocket, from, "Participant", false);
        pc = peerConnectionsRef.current[from];
      }

      const polite = (newSocket.id || '') > from;
      let ignoreOffer = false;
      
      try {
        if (signal.sdp) {
          const description = new RTCSessionDescription(signal.sdp);
          const offerCollision = (description.type === 'offer') && 
                                 (makingOfferRef.current[from] || pc.signalingState !== 'stable');
          
          ignoreOffer = !polite && offerCollision;
          if (ignoreOffer) {
            console.log(`[WebRTC] Impolite peer: ignoring offer from ${from}`);
            return;
          }
          
          if (offerCollision) {
            console.log(`[WebRTC] Polite peer: rolling back local offer to accept offer from ${from}`);
            await pc.setLocalDescription({ type: 'rollback' });
          }
          
          await pc.setRemoteDescription(description);
          if (description.type === 'offer') {
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            newSocket.emit('video-signal', { to: from, signal: { sdp: pc.localDescription } });
          }

          // Process queued ICE candidates now that remote description is set
          const queued = iceCandidatesQueueRef.current[from] || [];
          for (const cand of queued) {
            try {
              await pc.addIceCandidate(cand);
            } catch (err) {
              console.error(`[WebRTC] Error adding queued ICE candidate from ${from}:`, err);
            }
          }
          iceCandidatesQueueRef.current[from] = [];

        } else if (signal.candidate) {
          if (pc.remoteDescription) {
            try {
              await pc.addIceCandidate(signal.candidate);
            } catch (err) {
              if (!ignoreOffer) {
                console.error(`[WebRTC] Error adding ICE candidate from ${from}:`, err);
              }
            }
          } else {
            if (!iceCandidatesQueueRef.current[from]) {
              iceCandidatesQueueRef.current[from] = [];
            }
            iceCandidatesQueueRef.current[from].push(signal.candidate);
          }
        }
      } catch (err) {
        console.error(`[WebRTC] Error handling signal from ${from}:`, err);
      }
    });

    newSocket.on('video-media-state', ({ from, mediaState }) => {
      setPeerMediaStates(prev => ({ ...prev, [from]: mediaState }));
    });

    newSocket.on('video-participant-left', ({ id }) => {
      console.log(`[WebRTC] Video participant left: ${id}`);
      cleanupPeer(id);
    });

    newSocket.on('receive-message', async (msg) => {
      try {
        const decryptedText = await decryptText(msg.ciphertext, msg.iv, activeKeyRef.current);
        setMessages(prev => [...prev, { ...msg, text: decryptedText }]);
        if (inVideoCallRef.current && !showChatPanelRef.current) {
          setUnreadCount(prev => prev + 1);
        }
        playNotificationSound();
        newSocket.emit('mark-read', { roomId: roomData.id, messageId: msg.id, readerId: newSocket.id });
      } catch (err) {
        console.error('Decryption error:', err);
      }
    });

    newSocket.on('expiry-sync', ({ ttl }) => {
      setTimeLeft(ttl);
    });

    newSocket.on('receive-file-meta', (data) => {
      incomingFilesRef.current[data.id] = {
        meta: data,
        chunks: [],
        receivedCount: 0
      };
    });

    newSocket.on('receive-file-chunk', async (data) => {
      const incoming = incomingFilesRef.current[data.fileId];
      if (!incoming) return;
      
      incoming.chunks[data.chunkIndex] = data.chunkData;
      incoming.receivedCount++;
      
      if (incoming.receivedCount === data.totalChunks) {
        const fullCipher = incoming.chunks.join('');
        try {
          const decryptedBuffer = await decryptBuffer(fullCipher, incoming.meta.iv, activeKeyRef.current);
          const blob = new Blob([decryptedBuffer], { type: incoming.meta.fileType });
          const url = URL.createObjectURL(blob);
          objectUrlsRef.current.push(url);
          
          const fileMsg = {
            id: incoming.meta.id,
            roomId: roomData.id,
            senderId: incoming.meta.senderId,
            senderName: incoming.meta.senderName,
            timestamp: incoming.meta.timestamp,
            fileUrl: url,
            fileName: incoming.meta.fileName,
            fileType: incoming.meta.fileType,
            isViewOnce: incoming.meta.isViewOnce,
            isMedia: true,
            readBy: [],
            reactions: {},
            duration: incoming.meta.duration
          };
          
          setMessages(prev => [...prev, fileMsg]);
          if (inVideoCallRef.current && !showChatPanelRef.current) {
            setUnreadCount(prev => prev + 1);
          }
          playNotificationSound();
          newSocket.emit('mark-read', { roomId: roomData.id, messageId: incoming.meta.id, readerId: newSocket.id });
        } catch (e) {
          console.error("Decryption of file failed", e);
        }
        delete incomingFilesRef.current[data.fileId];
      }
    });

    newSocket.on('message-deleted', ({ messageId }) => {
      setMessages(prev => {
        const msgToDelete = prev.find(m => m.id === messageId);
        if (msgToDelete && msgToDelete.fileUrl) {
          try {
            URL.revokeObjectURL(msgToDelete.fileUrl);
            objectUrlsRef.current = objectUrlsRef.current.filter(url => url !== msgToDelete.fileUrl);
          } catch (e) {}
        }
        return prev.filter(m => m.id !== messageId);
      });
    });

    // Key Exchange socket handlers
    newSocket.on('request-room-key', async ({ requesterId, publicKey }) => {
      const currentRoomKey = activeKeyRef.current;
      if (currentRoomKey) {
        try {
          const importedPublic = await importRsaPublicKey(publicKey);
          const encryptedRoomKey = await encryptWithRsa(importedPublic, currentRoomKey);
          newSocket.emit('share-room-key', {
            to: requesterId,
            encryptedKey: encryptedRoomKey
          });
          console.log('[E2EE] Safely shared room key with new peer:', requesterId);
        } catch (err) {
          console.error('Failed to encrypt/share room key:', err);
        }
      }
    });

    newSocket.on('receive-room-key', async ({ encryptedKey }) => {
      if (rsaKeyPairRef.current && !activeKeyRef.current) {
        try {
          const decryptedRoomKey = await decryptWithRsa(rsaKeyPairRef.current.privateKey, encryptedKey);
          setActiveKey(decryptedRoomKey);
          window.location.hash = decryptedRoomKey;
          console.log('[E2EE] Ephemeral room key synced securely!');
        } catch (err) {
          console.error('Failed to decrypt room key:', err);
        }
      }
    });

    newSocket.on('room-full', ({ capacity }) => {
      setRoomError(`This room has reached its maximum capacity of ${capacity} users.`);
    });

    newSocket.on('room-error', (err) => {
      setRoomError(err);
    });

    newSocket.on('room-destroyed', () => {
      performFinalCleanup();
      setRoomError('This ephemeral room has been manually destroyed by a participant. All cryptographic keys and files have been erased from server memory.');
    });

    newSocket.on('room-lock-toggled', ({ isLocked }) => {
      setRoomLockedState(isLocked);
    });

    newSocket.on('typing-indicator', ({ id, name, isTyping }) => {
      setTypingUsers(prev => {
        const next = { ...prev };
        if (isTyping) next[id] = name;
        else delete next[id];
        return next;
      });
    });

    newSocket.on('receive-reaction', ({ messageId, reaction, senderName }) => {
      setMessages(prev => prev.map(m => {
        if (m.id === messageId) {
          const reactions = m.reactions || {};
          const currentCount = reactions[reaction] || 0;
          return { ...m, reactions: { ...reactions, [reaction]: currentCount + 1 } };
        }
        return m;
      }));
    });

    newSocket.on('message-read', ({ messageId, readerId }) => {
      setMessages(prev => prev.map(m => {
        if (m.id === messageId) {
          const reads = m.readBy || [];
          if (!reads.includes(readerId)) {
            return { ...m, readBy: [...reads, readerId] };
          }
        }
        return m;
      }));
    });

    setSocket(newSocket);

    return () => {
      console.log('[WebRTC] Cleaning up socket and peer connections...');
      newSocket.close();
      
      // Close all peer connections
      Object.keys(peerConnectionsRef.current).forEach(peerId => {
        const pc = peerConnectionsRef.current[peerId];
        if (pc) {
          try { pc.close(); } catch (e) {}
        }
      });
      peerConnectionsRef.current = {};
      screenSendersRef.current = {};
      makingOfferRef.current = {};
      iceCandidatesQueueRef.current = {};
      
      // Stop local streams to release hardware
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(track => track.stop());
        localStreamRef.current = null;
      }
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach(track => track.stop());
        screenStreamRef.current = null;
      }
    };
  }, [roomData.id, guestName]);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typingUsers]);

  const handleSendMessage = async (e) => {
    e?.preventDefault();
    if (!messageInput.trim() || !socket) return;

    const rawText = messageInput;
    setMessageInput('');
    setMentionQuery(null);

    try {
      const encrypted = await encryptText(rawText, activeKey);
      
      const newMsg = {
        id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
        roomId: roomData.id,
        ciphertext: encrypted.ciphertext,
        iv: encrypted.iv,
        senderId: socket.id,
        senderName: guestName,
        timestamp: Date.now(),
        readBy: [],
        reactions: {}
      };

      // Optimistically add decrypted text version
      setMessages(prev => [...prev, { ...newMsg, text: rawText }]);
      
      socket.emit('send-message', newMsg);
      socket.emit('typing', { roomId: roomData.id, name: guestName, isTyping: false });
    } catch (err) {
      console.error("Encryption failed:", err);
    }
  };

  const sendFile = async (blob, fileName, fileType, duration = null) => {
    if (!socket) return;
    setIsFileSending(true);
    try {
      const arrayBuffer = await blob.arrayBuffer();
      const encrypted = await encryptBuffer(arrayBuffer, activeKey);
      const { ciphertext, iv } = encrypted;
      
      const fileId = 'file_' + Math.random().toString(36).substr(2, 9);
      const chunkSize = 64 * 1024;
      const totalChunks = Math.ceil(ciphertext.length / chunkSize);
      
      const meta = {
        id: fileId,
        roomId: roomData.id,
        senderId: socket.id,
        senderName: guestName,
        fileName,
        fileType,
        totalChunks,
        iv,
        isViewOnce,
        timestamp: Date.now(),
        duration
      };
      
      socket.emit('file-meta', meta);
      
      const fileUrl = URL.createObjectURL(blob);
      objectUrlsRef.current.push(fileUrl);
      
      const localFileMsg = {
        id: fileId,
        roomId: roomData.id,
        senderId: socket.id,
        senderName: guestName,
        timestamp: meta.timestamp,
        fileUrl,
        fileName,
        fileType,
        isViewOnce,
        isMedia: true,
        readBy: [],
        reactions: {},
        duration
      };
      
      setMessages(prev => [...prev, localFileMsg]);
      
      for (let i = 0; i < totalChunks; i++) {
        const start = i * chunkSize;
        const end = Math.min(start + chunkSize, ciphertext.length);
        const chunkData = ciphertext.substring(start, end);
        
        socket.emit('file-chunk', {
          fileId,
          roomId: roomData.id,
          chunkIndex: i,
          totalChunks,
          chunkData
        });
      }
      
      setIsViewOnce(false);
    } catch (err) {
      console.error('File sending failed:', err);
    } finally {
      setIsFileSending(false);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast("File size exceeds 10MB limit.", "error");
      return;
    }
    await sendFile(file, file.name, file.type);
    e.target.value = null;
  };

  const startRecording = async () => {
    // Create AudioContext synchronously inside user click event handler for Safari compatibility
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    audioContextRef.current = audioCtx;
    
    try {
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }

      // Request stream with deviceId if selected, along with filters
      const constraints = {
        audio: selectedDeviceId ? {
          deviceId: { exact: selectedDeviceId },
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        } : {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      
      // Ensure the AudioContext is running after permission prompt resolves
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }

      const tracks = stream.getAudioTracks();
      if (tracks.length === 0) {
        showToast("No audio input track found. Please check your microphone connection.", "error");
        return;
      }

      // Explicitly verify and enable the audio tracks
      tracks.forEach(track => {
        track.enabled = true;
        console.log(`[AudioRecorder] Active track: ${track.label}, enabled: ${track.enabled}, state: ${track.readyState}`);
      });

      // Refresh labels now that permission has been granted
      refreshAudioDevices();

      // Create a temporary hidden audio element to keep the stream active (known Safari/Chrome bug workaround)
      const streamDummy = document.createElement('audio');
      streamDummy.srcObject = stream;
      streamDummy.muted = true;
      streamDummy.volume = 0;
      try {
        streamDummy.play().catch(() => {});
      } catch (e) {}
      window.activeAudioDummy = streamDummy;

      const source = audioCtx.createMediaStreamSource(stream);
      audioSourceRef.current = source;

      // Create processor and bind it to window/ref to prevent GC
      const processor = audioCtx.createScriptProcessor(4096, 1, 1);
      audioProcessorRef.current = processor;
      window.activeAudioProcessor = processor;
      window.activeAudioSource = source;
      window.activeAudioContext = audioCtx;

      audioBuffersRef.current = [];
      audioLengthRef.current = 0;

      let lastLogTime = Date.now();
      processor.onaudioprocess = (e) => {
        const inputData = e.inputBuffer.getChannelData(0);
        // Explicitly clone the float array memory to prevent recycling bugs
        audioBuffersRef.current.push(inputData.slice());
        audioLengthRef.current += inputData.length;

        // Calculate peak amplitude/volume of this chunk
        let sum = 0;
        for (let i = 0; i < inputData.length; i++) {
          sum += inputData[i] * inputData[i];
        }
        const rms = Math.sqrt(sum / inputData.length);
        
        // Update mic level state (scale to 0-100 for visual indicator)
        const level = Math.min(Math.round(rms * 300), 100);
        setMicLevel(level);

        // Print RMS volume level to console every 1 second to diagnose mic input issues
        const now = Date.now();
        if (now - lastLogTime > 1000) {
          console.log(`[AudioRecorder] Diagnostic - Recording RMS volume: ${rms.toFixed(5)}`);
          lastLogTime = now;
        }
      };

      source.connect(processor);
      processor.connect(audioCtx.destination);

      const startTime = Date.now();

      setIsRecording(true);
      setRecordingTime(0);
      recordingTimerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);

      // Save tracks to stop them later
      mediaRecorderRef.current = {
        stream,
        startTime
      };

    } catch (err) {
      console.error("[AudioRecorder] Error starting Web Audio recording:", err);
      if (audioContextRef.current) {
        try { audioContextRef.current.close(); } catch (e) {}
        audioContextRef.current = null;
      }
      if (window.activeAudioDummy) {
        window.activeAudioDummy.srcObject = null;
        window.activeAudioDummy.remove();
        delete window.activeAudioDummy;
      }
      delete window.activeAudioProcessor;
      delete window.activeAudioSource;
      delete window.activeAudioContext;
      showToast('Could not access microphone. Please check browser permissions.', 'error');
    }
  };

  const stopRecording = async () => {
    setMicLevel(0);
    if (audioContextRef.current && isRecording) {
      setIsRecording(false);
      clearInterval(recordingTimerRef.current);

      // Disconnect audio nodes
      try {
        audioSourceRef.current?.disconnect();
        audioProcessorRef.current?.disconnect();
      } catch (e) {}

      // Stop stream tracks
      const recorderData = mediaRecorderRef.current;
      if (recorderData && recorderData.stream) {
        recorderData.stream.getTracks().forEach(track => track.stop());
      }

      if (window.activeAudioDummy) {
        window.activeAudioDummy.srcObject = null;
        window.activeAudioDummy.remove();
        delete window.activeAudioDummy;
      }

      const audioCtx = audioContextRef.current;
      const inputSampleRate = audioCtx.sampleRate;

      const startTime = recorderData?.startTime || Date.now();
      const durationSec = Math.round((Date.now() - startTime) / 1000);

      // Flatten buffers
      const buffers = audioBuffersRef.current;
      const length = audioLengthRef.current;
      
      if (length > 0) {
        const flatSamples = mergeBuffers(buffers, length);

        // Boost/normalize volume so voice is always clearly audible
        normalizeBuffer(flatSamples);

        // Encode to universal WAV format at native sample rate (robust & clear)
        const wavBuffer = encodeWAV(flatSamples, inputSampleRate);
        const audioBlob = new Blob([wavBuffer], { type: 'audio/wav' });

        console.log("[AudioRecorder] Web Audio WAV recording completed. Blob size:", audioBlob.size, "duration:", durationSec, "rate:", inputSampleRate);

        await sendFile(audioBlob, `voice_${Date.now()}.wav`, 'audio/wav', durationSec);
      }

      // Close context
      try {
        await audioCtx.close();
      } catch (e) {}

      delete window.activeAudioProcessor;
      delete window.activeAudioSource;
      delete window.activeAudioContext;
    }
  };

  const cancelRecording = () => {
    setMicLevel(0);
    if (audioContextRef.current && isRecording) {
      setIsRecording(false);
      clearInterval(recordingTimerRef.current);

      // Disconnect nodes
      try {
        audioSourceRef.current?.disconnect();
        audioProcessorRef.current?.disconnect();
      } catch (e) {}

      // Stop stream tracks
      const recorderData = mediaRecorderRef.current;
      if (recorderData && recorderData.stream) {
        recorderData.stream.getTracks().forEach(track => track.stop());
      }

      if (window.activeAudioDummy) {
        window.activeAudioDummy.srcObject = null;
        window.activeAudioDummy.remove();
        delete window.activeAudioDummy;
      }

      // Close context
      try {
        audioContextRef.current.close();
      } catch (e) {}

      audioBuffersRef.current = [];
      audioLengthRef.current = 0;

      delete window.activeAudioProcessor;
      delete window.activeAudioSource;
      delete window.activeAudioContext;
    }
  };

  const formatRecordingTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const handleStartReveal = (e, msg) => {
    e.preventDefault();
    try {
      e.target.setPointerCapture(e.pointerId);
    } catch (err) {}

    setHoldingMessageId(msg.id);

    if (msg.fileType.startsWith('video/')) {
      setTimeout(() => {
        const vid = document.getElementById(`media-video-${msg.id}`);
        if (vid) {
          vid.currentTime = 0;
          vid.play().catch(err => console.log("Video auto-play blocked or failed", err));
        }
      }, 50);
    }
  };

  const handleEndReveal = (e, msgId) => {
    if (e && e.target) {
      try {
        if (e.target.hasPointerCapture(e.pointerId)) {
          e.target.releasePointerCapture(e.pointerId);
        }
      } catch (err) {}
    }

    setHoldingMessageId(null);

    if (socketRef.current) {
      socketRef.current.emit('delete-message', { roomId: roomData.id, messageId: msgId });
    }

    setMessages(prev => {
      const msgToDelete = prev.find(m => m.id === msgId);
      if (msgToDelete && msgToDelete.fileUrl) {
        try {
          URL.revokeObjectURL(msgToDelete.fileUrl);
          objectUrlsRef.current = objectUrlsRef.current.filter(url => url !== msgToDelete.fileUrl);
        } catch (err) {
          console.error("Error revoking Blob URL", err);
        }
      }
      return prev.filter(m => m.id !== msgId);
    });
  };

  const handleDestroyRoom = () => {
    setShowConfirmDestroy(true);
  };

  const confirmDestroyRoom = () => {
    setShowConfirmDestroy(false);
    if (socket) {
      socket.emit('destroy-room', { roomId: roomData.id, creatorToken });
    }
  };

  const handleToggleLock = () => {
    if (socket) {
      socket.emit('toggle-lock-room', { roomId: roomData.id, creatorToken });
    }
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    setMessageInput(val);
    
    // Check for Mentions
    const lastWord = val.split(' ').pop();
    if (lastWord.startsWith('@')) {
      setMentionQuery(lastWord.slice(1).toLowerCase());
    } else {
      setMentionQuery(null);
    }

    // Typing Indicator Logic
    if (socket) {
      socket.emit('typing', { roomId: roomData.id, name: guestName, isTyping: true });
      
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        socket.emit('typing', { roomId: roomData.id, name: guestName, isTyping: false });
      }, 2000);
    }
  };

  const handleMentionSelect = (name) => {
    const words = messageInput.split(' ');
    words.pop();
    const newMsg = [...words, `@${name} `].join(' ');
    setMessageInput(newMsg);
    setMentionQuery(null);
    inputRef.current?.focus();
  };

  const handleReaction = (messageId, emojiStr) => {
    if (!socket) return;
    
    setMessages(prev => prev.map(m => {
      if (m.id === messageId) {
        const reactions = m.reactions || {};
        const count = reactions[emojiStr] || 0;
        return { ...m, reactions: { ...reactions, [emojiStr]: count + 1 } };
      }
      return m;
    }));

    socket.emit('send-reaction', {
      roomId: roomData.id,
      messageId,
      reaction: emojiStr,
      senderName: guestName
    });
  };

  const onEmojiClick = (emojiObj) => {
    setMessageInput(prev => prev + emojiObj.emoji);
    setShowEmojiPicker(false);
    inputRef.current?.focus();
  };

  const formatTimeStr = (seconds) => {
    if (seconds <= 0) return "00:00";
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) return `${h}h ${m}m ${s}s`;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const participantList = Object.values(participants);
  const mentionResults = participantList.filter(p => p.name.toLowerCase().includes(mentionQuery || '') && p.name !== guestName);

  if (timeLeft <= 0) {
    return (
      <div className="fixed inset-0 bg-zinc-950/95 backdrop-blur-xl z-[9999] flex flex-col items-center justify-center text-center p-4">
        <Shield size={64} className="text-red-500 mb-6 animate-pulse" />
        <h1 className="text-3xl font-extrabold text-red-500 tracking-tight mb-2">Room Expired</h1>
        <p className="text-zinc-400 text-lg mb-8 max-w-sm">This ephemeral room and its contents have been securely wiped from existence.</p>
        <button 
          onClick={() => window.location.href = '/'} 
          className="w-full sm:w-auto px-8 py-3.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-zinc-950 font-extrabold rounded-xl transition-all shadow-[0_0_20px_rgba(16,185,129,0.2)] hover:shadow-[0_0_25px_rgba(16,185,129,0.3)] hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
        >
          Return Home
        </button>
      </div>
    );
  }

  if (roomError) {
    const isDestroyed = roomError.includes('destroyed');
    const title = isDestroyed ? "Session Terminated" : "Access Denied";
    const iconColor = isDestroyed ? "text-amber-500 animate-pulse" : "text-red-500";
    return (
      <div className="fixed inset-0 bg-zinc-950/95 backdrop-blur-xl z-[9999] flex flex-col items-center justify-center text-center p-4 animate-fade-in">
        <ShieldAlert size={64} className={`${iconColor} mb-6`} />
        <h1 className={`text-3xl font-extrabold ${isDestroyed ? 'text-amber-500' : 'text-red-500'} tracking-tight mb-2`}>{title}</h1>
        <p className="text-zinc-400 text-lg mb-8 max-w-sm">{roomError}</p>
        <button 
          onClick={() => window.location.href = '/'} 
          className="w-full sm:w-auto px-8 py-3.5 bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 hover:text-white text-zinc-300 font-bold rounded-xl transition-all cursor-pointer"
        >
          Return Home
        </button>
      </div>
    );
  }

  if (!socket || !activeKey) {
    return (
      <div className="fixed inset-0 bg-zinc-950 flex flex-col items-center justify-center text-center p-4">
        <div className="flex flex-col items-center gap-4 animate-pulse">
          <div className="w-12 h-12 border-4 border-t-emerald-500 border-zinc-800 rounded-full animate-spin"></div>
          <p className="text-zinc-400 font-medium tracking-wide">Establishing secure E2EE channel...</p>
        </div>
      </div>
    );
  }

  const renderChatContent = () => (
    <>
      {/* Message View Area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 bg-zinc-950/20 custom-scrollbar flex flex-col">
        {messages.length === 0 && (
          <div className="m-auto text-center max-w-sm p-6 bg-zinc-900/30 border border-zinc-900 rounded-2xl">
            <Info className="w-12 h-12 text-zinc-600 mx-auto mb-4" />
            <h4 className="font-bold text-zinc-200 mb-1.5">No Encryption History</h4>
            <p className="text-xs text-zinc-500 leading-relaxed mb-1">
              This room is end-to-end encrypted. Messages are decoded on-the-fly and never committed to any database disk.
            </p>
            <p className="text-[10px] text-emerald-500/60 font-semibold uppercase tracking-wider">
              Vanish-On-Disconnect Active
            </p>
          </div>
        )}

        {messages.map(msg => {
          const isMe = socket && msg.senderId === socket.id;
          const textParts = msg.text ? msg.text.split(/(@[\w\s]+(?=\s|$))/g) : [];

          return (
            <div 
              key={msg.id} 
              className={`flex flex-col animate-fade-in ${isMe ? 'self-end items-end' : 'self-start items-start'} ${
                inVideoCall ? 'max-w-[90%]' : 'max-w-[85%] sm:max-w-[70%]'
              }`}
            >
              {!isMe && <span className="text-[10px] text-zinc-500 font-bold ml-1 mb-1 tracking-wide">{msg.senderName}</span>}
              
              <div className={`p-3.5 rounded-2xl text-sm leading-relaxed relative ${isMe ? 'bg-gradient-to-tr from-emerald-500 to-teal-500 text-zinc-950 rounded-br-none font-medium' : 'bg-zinc-900 border border-zinc-800 text-zinc-200 rounded-bl-none'}`}>
                {msg.isMedia ? (
                  msg.isViewOnce ? (
                    <div className="relative bg-zinc-900/80 border border-zinc-800/60 rounded-2xl p-4 min-w-[240px] flex flex-col items-center justify-center text-center gap-2 shadow-xl select-none">
                      <EyeOff className="w-8 h-8 text-emerald-400/80 mb-1 animate-pulse" />
                      <span className="text-xs font-bold text-zinc-300 uppercase tracking-wider">View Once Media</span>
                      <button
                        type="button"
                        onPointerDown={(e) => handleStartReveal(e, msg)}
                        onPointerUp={(e) => handleEndReveal(e, msg.id)}
                        onPointerLeave={(e) => handleEndReveal(e, msg.id)}
                        onPointerCancel={(e) => handleEndReveal(e, msg.id)}
                        onContextMenu={(e) => e.preventDefault()}
                        className="mt-2 px-5 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-zinc-950 text-xs font-black rounded-xl transition-all cursor-pointer shadow-md select-none touch-none active:scale-95 uppercase tracking-wider flex items-center gap-1.5"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Hold to Reveal</span>
                      </button>
                      <span className="text-[9px] text-zinc-500 mt-1">Self-destructs on release or timeout</span>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {msg.fileType.startsWith('image/') && (
                        <img 
                          src={msg.fileUrl} 
                          alt="E2EE Payload" 
                          onClick={() => setLightboxMedia(msg)}
                          className="max-w-full max-h-60 rounded-lg object-contain shadow-md cursor-pointer hover:opacity-90 active:scale-[0.99] transition-all" 
                        />
                      )}
                      {msg.fileType.startsWith('video/') && (
                        <div 
                          onClick={() => setLightboxMedia(msg)}
                          className="relative rounded-lg overflow-hidden cursor-pointer max-w-full max-h-60 shadow-md group border border-zinc-800"
                        >
                          <video src={msg.fileUrl} className="w-full max-h-60 object-contain pointer-events-none" />
                          <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                            <div className="p-3 bg-zinc-950/60 rounded-full border border-zinc-700/50 text-white shadow-lg">
                              <Video className="w-6 h-6 animate-pulse" />
                            </div>
                          </div>
                          <div className="absolute bottom-2 right-2 bg-zinc-950/70 text-zinc-300 text-[10px] font-bold px-1.5 py-0.5 rounded border border-zinc-805">
                            Click to play
                          </div>
                        </div>
                      )}
                      {msg.fileType.startsWith('audio/') && (
                        <VoicePlayer src={msg.fileUrl} duration={msg.duration} />
                      )}
                      {!msg.fileType.startsWith('image/') && !msg.fileType.startsWith('video/') && !msg.fileType.startsWith('audio/') && (
                        <div className="flex items-center gap-2 p-2.5 bg-zinc-950/40 border border-zinc-800/80 rounded-xl max-w-xs select-none">
                          <Paperclip className="w-4 h-4 text-emerald-400 shrink-0" />
                          <span className="text-xs text-zinc-300 truncate font-semibold" title={msg.fileName}>{msg.fileName}</span>
                        </div>
                      )}
                      <div className="text-[10px] text-zinc-500 font-bold mt-1 tracking-wider uppercase flex items-center gap-1 select-none">
                        <Lock className="w-3 h-3 text-emerald-500" />
                        <span>Encrypted Payload • Save Disabled</span>
                      </div>
                    </div>
                  )
                ) : (
                  textParts.map((part, i) => 
                    part.startsWith('@') ? <span key={i} className="bg-zinc-950/20 text-zinc-950 px-1 py-0.5 rounded font-bold">{part}</span> : part
                  )
                )}
              </div>
              
              {/* Reactions */}
              {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                <div className="flex gap-1 mt-1 z-10">
                  {Object.entries(msg.reactions).map(([emoji, count]) => (
                    <span key={emoji} className="text-[10px] px-2 py-0.5 bg-zinc-900 border border-zinc-800 text-zinc-300 rounded-full flex items-center gap-1 font-semibold">
                      <span>{emoji}</span>
                      <span>{count}</span>
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2 mt-1.5 text-[10px] text-zinc-500 font-bold px-1">
                <span>{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                {isMe && (
                  <span className="flex shrink-0">
                    {msg.readBy?.length > 0 ? <CheckCheck className="w-3.5 h-3.5 text-emerald-400" /> : <Check className="w-3.5 h-3.5" />}
                  </span>
                )}
                {!isMe && (
                  <button 
                    onClick={() => handleReaction(msg.id, '👍')}
                    className="opacity-0 group-hover:opacity-100 hover:text-zinc-300 text-[10px] transition-opacity cursor-pointer flex items-center shrink-0"
                  >
                    👍
                  </button>
                )}
              </div>
            </div>
          );
        })}
        
        <div className="h-4 flex items-center">
          {Object.values(typingUsers).length > 0 && (
            <span className="text-xs text-emerald-400 font-medium italic animate-pulse">
              {Object.values(typingUsers).join(', ')} {Object.values(typingUsers).length === 1 ? 'is' : 'are'} typing...
            </span>
          )}
        </div>
        <div ref={messagesEndRef} />
      </div>

      {/* Chat Input Toolbar */}
      <div className="p-4 border-t border-zinc-900 bg-zinc-900/20 backdrop-blur-xl shrink-0 relative">
        {/* Mentions Popover */}
        {mentionQuery !== null && mentionResults.length > 0 && (
          <div className="absolute bottom-full left-4 mb-2 w-64 max-h-48 overflow-y-auto bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl z-30 divide-y divide-zinc-800/40">
            {mentionResults.map(p => (
              <div 
                key={p.name} 
                onClick={() => handleMentionSelect(p.name)}
                className="px-4 py-3 hover:bg-zinc-800 text-xs font-semibold text-zinc-300 cursor-pointer transition-colors"
              >
                {p.name}
              </div>
            ))}
          </div>
        )}

        {/* Emoji Picker Popover */}
        {showEmojiPicker && (
          <div className="absolute bottom-full left-4 mb-2 z-40 bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden shadow-2xl">
            <div className="bg-zinc-950/60 p-2 flex justify-between items-center border-b border-zinc-800">
              <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider pl-1">Insert Emoji</span>
              <button onClick={() => setShowEmojiPicker(false)} className="p-1 hover:bg-zinc-800 rounded text-zinc-400 transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
            <Picker onEmojiClick={onEmojiClick} theme="dark" />
          </div>
        )}

        {/* Toolbar Form */}
        <div className={`flex gap-2.5 bg-zinc-900/60 border border-zinc-800/60 px-3 py-2.5 rounded-2xl max-w-full items-stretch ${
          inVideoCall ? 'flex-col' : 'flex-col sm:flex-row sm:items-center'
        }`}>
          {isRecording ? (
            <div className="flex-1 flex items-center justify-between px-3 py-1 bg-zinc-950/40 border border-zinc-800 rounded-full w-full">
              <div className="flex items-center gap-3">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]"></span>
                </span>
                <span className="text-xs font-semibold text-zinc-300 tracking-wide">Recording Voice note ({formatRecordingTime(recordingTime)})</span>
                
                {/* Dynamic Voice Level Visualizer */}
                <div className="flex items-center gap-0.5 h-3.5 pl-1.5 border-l border-zinc-800">
                  {[1, 2, 3, 4, 5].map((i) => {
                    const heightFactor = Math.max(15, Math.min(100, micLevel * (1 - Math.abs(3 - i) * 0.15)));
                    return (
                      <div 
                        key={i} 
                        className="w-0.5 bg-red-500 rounded-full transition-all duration-75"
                        style={{ height: `${heightFactor}%` }}
                      />
                    );
                  })}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={cancelRecording} className="text-xs text-zinc-400 hover:text-red-400 font-bold px-2 py-1 rounded">
                  Cancel
                </button>
                <button 
                  type="button" 
                  onClick={stopRecording} 
                  className="bg-red-500 hover:bg-red-400 text-zinc-950 font-bold text-xs px-3 py-1.5 rounded-full flex items-center gap-1 transition-all shadow-[0_0_10px_rgba(239,68,68,0.3)] cursor-pointer"
                >
                  <Square className="w-2.5 h-2.5" fill="currentColor" />
                  <span>Stop</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Media Actions Group (Emoji, Attach, Voice Recorder, Select Mic) */}
              <div className={`flex items-center gap-1.5 shrink-0 justify-start ${
                inVideoCall ? 'w-full order-2' : 'w-full sm:w-auto order-2 sm:order-1'
              }`}>
                <button 
                  type="button" 
                  onClick={() => setShowEmojiPicker(!showEmojiPicker)} 
                  disabled={isFileSending}
                  className="p-2 hover:bg-zinc-800/80 text-zinc-400 hover:text-zinc-200 rounded-xl transition-all shrink-0 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <Smile className="w-5 h-5" />
                </button>
                
                <button 
                  type="button" 
                  onClick={() => fileInputRef.current?.click()} 
                  disabled={isFileSending}
                  className="p-2 hover:bg-zinc-800/80 text-zinc-400 hover:text-zinc-200 rounded-xl transition-all shrink-0 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <Paperclip className="w-5 h-5" />
                </button>
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  className="hidden" 
                  onChange={handleFileChange}
                  accept="image/*,video/*,audio/*"
                />

                <div className="flex items-center gap-1 shrink-0">
                  <button 
                    type="button" 
                    onClick={startRecording} 
                    disabled={isFileSending}
                    className="p-2 hover:bg-zinc-800/80 text-zinc-400 hover:text-zinc-200 rounded-xl transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                    title="Record voice note"
                  >
                    <Mic className="w-5 h-5" />
                  </button>

                  {audioDevices.length >= 1 && (
                    <select
                      value={selectedDeviceId}
                      onChange={(e) => setSelectedDeviceId(e.target.value)}
                      disabled={isFileSending}
                      className="bg-zinc-800 border border-zinc-700 text-zinc-300 text-[10px] font-semibold rounded-lg px-1.5 py-1 max-w-[110px] outline-none hover:bg-zinc-750 transition-all cursor-pointer truncate disabled:opacity-30 disabled:cursor-not-allowed"
                      title="Select microphone device"
                    >
                      {audioDevices.map(d => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `Mic ${d.deviceId.slice(0, 5)}`}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {/* Form (Input box + view once + send button) */}
              <form onSubmit={handleSendMessage} className={`flex items-center gap-2 overflow-hidden ${
                inVideoCall ? 'w-full order-1' : 'w-full sm:flex-1 order-1 sm:order-2'
              }`}>
                <input
                  ref={inputRef}
                  type="text"
                  className="flex-1 bg-transparent border-none outline-none text-sm text-zinc-200 px-2 py-1 placeholder-zinc-500 min-w-0 disabled:opacity-50"
                  placeholder={isFileSending ? "Encrypting and uploading media..." : "Type an encrypted message..."}
                  value={messageInput}
                  onChange={handleInputChange}
                  disabled={isFileSending}
                />

                {/* View Once Icon Toggle */}
                <button
                  type="button"
                  onClick={() => setIsViewOnce(prev => !prev)}
                  disabled={isFileSending}
                  className={`p-2 rounded-xl transition-all border shrink-0 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${isViewOnce ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30 shadow-[0_0_8px_rgba(16,185,129,0.2)]' : 'text-zinc-500 border-transparent hover:text-zinc-300'}`}
                  title={isViewOnce ? 'View once active' : 'View once inactive'}
                >
                  {isViewOnce ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>

                <button 
                  type="submit" 
                  className="p-2.5 bg-gradient-to-tr from-emerald-500 to-teal-500 hover:scale-105 active:scale-95 text-zinc-950 rounded-xl transition-all shrink-0 shadow-[0_0_12px_rgba(16,185,129,0.3)] disabled:opacity-50 disabled:hover:scale-100 disabled:shadow-none cursor-pointer"
                  disabled={!messageInput.trim() || isFileSending}
                >
                  {isFileSending ? (
                    <div className="w-4 h-4 border-2 border-t-transparent border-zinc-950 rounded-full animate-spin"></div>
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </>
  );

  const holdingMsgData = messages.find(m => m.id === holdingMessageId);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50 flex font-sans overflow-hidden h-screen relative">
      
      {/* Blurred Chat Content Wrapper */}
      <div className={`flex flex-1 w-full h-full relative transition-all duration-300 ${(isShielded || isFullscreenBlock || screenshotShieldActive) ? 'filter blur-3xl select-none pointer-events-none' : ''}`}>
      
      {/* Sidebar Overlay (Mobile) */}
      {showSidebar && (
        <div 
          onClick={() => setShowSidebar(false)} 
          className="fixed inset-0 bg-zinc-950/80 backdrop-blur-sm z-40 lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside className={`
        fixed inset-y-0 left-0 w-80 bg-zinc-900 border-r border-zinc-800 z-50 transform lg:transform-none transition-transform duration-300 flex flex-col overflow-hidden
        ${showSidebar ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        <div className="p-4 border-b border-zinc-800 flex justify-between items-center bg-zinc-950/40">
          <h3 className="font-bold flex items-center gap-2 text-zinc-200">
            <Users className="w-5 h-5 text-emerald-400" />
            <span>Active Spot ({participantList.length})</span>
          </h3>
          <button onClick={() => setShowSidebar(false)} className="lg:hidden p-1 hover:bg-zinc-800 text-zinc-400 rounded">
            <X className="w-5 h-5" />
          </button>
        </div>
        
        <ul className="flex-1 overflow-y-auto p-4 space-y-2 custom-scrollbar">
          {participantList.map((p, i) => (
            <li key={i} className="flex items-center gap-2.5 p-3 rounded-xl bg-zinc-950/30 border border-zinc-800/40 text-sm font-semibold tracking-wide">
              <span className="w-2 h-2 bg-emerald-500 rounded-full shadow-[0_0_8px_rgba(16,185,129,0.8)]"></span>
              <span className="truncate flex-1 text-zinc-300">{p.name}</span>
              {p.name === guestName && <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded font-bold uppercase">You</span>}
            </li>
          ))}
        </ul>
        
        <div className="p-4 border-t border-zinc-800 bg-zinc-950/40 space-y-2">
          {isCreator && (
            <>
              <button 
                type="button"
                onClick={handleToggleLock} 
                className={`w-full py-3 border font-bold rounded-xl transition-all flex items-center justify-center gap-2 text-sm cursor-pointer shadow-sm active:scale-95 ${
                  roomLockedState 
                    ? 'bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/30 text-amber-400 hover:border-amber-400' 
                    : 'bg-zinc-850 hover:bg-zinc-800 border-zinc-700 text-zinc-300'
                }`}
              >
                <Lock className="w-4 h-4 shrink-0" />
                <span>{roomLockedState ? 'Unlock Room' : 'Lock Room'}</span>
              </button>
              
              <button 
                type="button"
                onClick={handleDestroyRoom} 
                className="w-full py-3 bg-red-950/20 hover:bg-red-900/60 border border-red-900/40 hover:border-red-500 text-red-400 hover:text-red-100 font-bold rounded-xl transition-all flex items-center justify-center gap-2 text-sm cursor-pointer shadow-sm active:scale-95"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span>Self-Destruct Room</span>
              </button>
            </>
          )}
          
          <button 
            type="button"
            onClick={exportSessionData} 
            className="w-full py-3 bg-gradient-to-r from-emerald-500/10 to-teal-500/10 hover:from-emerald-500/20 hover:to-teal-500/20 border border-emerald-500/30 hover:border-emerald-400 text-emerald-400 font-bold rounded-xl transition-all flex items-center justify-center gap-2 text-sm cursor-pointer active:scale-95 shadow-sm"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Export Session</span>
          </button>
          
          <button 
            type="button"
            onClick={onLeave} 
            className="w-full py-3 bg-zinc-850 hover:bg-zinc-800 border border-zinc-750 hover:border-zinc-700 text-zinc-200 font-bold rounded-xl transition-all flex items-center justify-center gap-2 text-sm cursor-pointer active:scale-95"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Leave Session</span>
          </button>
        </div>
      </aside>

      {/* Main Chat Area */}
      <main className="flex-1 flex flex-col overflow-hidden h-full lg:ml-80 bg-zinc-950">
        
        {/* Chat Header */}
        <header className="p-4 border-b border-zinc-900 bg-zinc-900/40 backdrop-blur-xl flex justify-between items-center shrink-0 gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button 
              onClick={() => setShowSidebar(true)} 
              className="lg:hidden p-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl transition-colors shrink-0 cursor-pointer"
              title="Open Menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0 flex-1">
              <h2 className="font-extrabold text-zinc-100 flex items-center gap-1.5 tracking-tight text-sm sm:text-base md:text-lg min-w-0">
                <Shield className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-400 shrink-0" />
                <span className="truncate block">{roomData.name}</span>
              </h2>
              <div className="text-[9px] sm:text-[10px] font-bold text-emerald-400 uppercase tracking-wider sm:tracking-widest flex items-center gap-1 mt-0.5 truncate">
                <Lock className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" /> 
                <span>E2EE AES-GCM ACTIVE</span>
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {!inVideoCall && (
              <>
                <button
                  type="button"
                  onClick={() => joinVideoCall(false)}
                  disabled={isMediaLoading}
                  className="p-2 border rounded-full transition-all cursor-pointer flex items-center justify-center shrink-0 bg-emerald-500/10 border-emerald-500/25 text-emerald-400 hover:bg-emerald-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Start Audio Call"
                >
                  {isMediaLoading ? (
                    <div className="w-4 h-4 border-2 border-t-transparent border-emerald-400 rounded-full animate-spin"></div>
                  ) : (
                    <Phone className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => joinVideoCall(true)}
                  disabled={isMediaLoading}
                  className="p-2 border rounded-full transition-all cursor-pointer flex items-center justify-center shrink-0 bg-emerald-500/10 border-emerald-500/25 text-emerald-400 hover:bg-emerald-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Start Video Call"
                >
                  {isMediaLoading ? (
                    <div className="w-4 h-4 border-2 border-t-transparent border-emerald-400 rounded-full animate-spin"></div>
                  ) : (
                    <Video className="w-4 h-4" />
                  )}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              className="hidden sm:flex p-2 border rounded-full transition-all cursor-pointer items-center justify-center shrink-0 bg-emerald-500/10 border-emerald-500/25 text-emerald-400 hover:bg-emerald-500/20"
              title={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setNotificationsMuted(!notificationsMuted)}
              className={`hidden sm:flex p-2 border rounded-full transition-all cursor-pointer items-center justify-center shrink-0 ${notificationsMuted ? 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:text-zinc-300' : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400 hover:bg-emerald-500/20'}`}
              title={notificationsMuted ? "Unmute sounds" : "Mute sounds"}
            >
              {notificationsMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold transition-colors ${timeLeft < 60 ? 'bg-red-500/10 text-red-400 border-red-500/20 animate-pulse' : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'}`}>
              <Clock className="w-4 h-4 shrink-0" />
              <span>{formatTimeStr(timeLeft)}</span>
            </div>
          </div>
        </header>

        {timeLeft > 0 && timeLeft <= 60 && (
          <div className="bg-red-950/40 border-b border-red-500/20 px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 animate-fade-in shrink-0">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="w-5 h-5 text-red-500 animate-pulse shrink-0" />
              <div className="text-xs sm:text-sm font-bold text-red-400">
                1-Minute Warning: Ephemeral room expires in <span className="text-white font-mono bg-red-950 border border-red-500/40 px-1.5 py-0.5 rounded text-sm">{formatTimeStr(timeLeft)}</span>. Wiping all keys and messages!
              </div>
            </div>
            <button
              onClick={exportSessionData}
              className="px-3.5 py-1.5 bg-gradient-to-r from-red-500 to-amber-500 hover:from-red-400 hover:to-amber-400 text-zinc-950 font-black text-xs rounded-lg transition-all cursor-pointer shadow-md uppercase tracking-wider flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Session Summary</span>
            </button>
          </div>
        )}

        {/* Main Content Pane with side-by-side call/chat sidebar */}
        <div className="flex-1 flex flex-row overflow-hidden relative w-full h-full">
          
          {/* Left/Main content section: video stream or full chat */}
          <div className="flex-1 flex flex-col overflow-hidden h-full relative">
            {inVideoCall ? (
              <div className="flex-1 flex flex-col overflow-hidden p-2.5 sm:p-4 bg-zinc-950">
                {/* Video Streams Container (takes all available height) */}
                <div className="flex-1 min-h-0 w-full overflow-hidden flex items-center justify-center">
                  {(() => {
                    const localHasVideo = localStream ? localStream.getVideoTracks().length > 0 : false;
                    const localCamOff = isCameraOff || !localHasVideo;
                    const localTracks = localStream ? localStream.getTracks().length : 0;

                    const localFeedObj = {
                      id: 'local',
                      stream: localStream,
                      name: guestName,
                      isLocal: true,
                      isMuted: isMuted,
                      isCameraOff: localCamOff,
                      isScreen: false,
                      trackCount: localTracks
                    };

                    const activeRemoteStreams = remoteStreams
                      .filter(s => s.stream && s.stream.getTracks().length > 0)
                      .map(s => {
                        const peerState = peerMediaStates[s.peerId] || {};
                        const isScreen = s.streamId === peerState.screenStreamId || 
                                        (s.stream.getAudioTracks().length === 0 && s.stream.getVideoTracks().length > 0);
                        const remoteHasVideo = s.stream ? s.stream.getVideoTracks().length > 0 : false;
                        const remoteCamOff = isScreen ? false : (peerState.isCameraOff || !remoteHasVideo);
                        const trackCount = s.stream ? s.stream.getTracks().length : 0;
                        return {
                          id: s.streamId || s.peerId,
                          stream: s.stream,
                          name: s.peerName,
                          isLocal: false,
                          isMuted: isScreen ? false : peerState.isMuted,
                          isCameraOff: remoteCamOff,
                          isScreen: isScreen,
                          trackCount: trackCount
                        };
                      });

                    const localScreenFeedObj = screenStream ? {
                      id: 'local-screen',
                      stream: screenStream,
                      name: `${guestName} (Screen)`,
                      isLocal: true,
                      isMuted: true,
                      isCameraOff: false,
                      isScreen: true,
                      trackCount: screenStream.getTracks().length
                    } : null;

                    const allVideoFeeds = [
                      localFeedObj,
                      ...(localScreenFeedObj ? [localScreenFeedObj] : []),
                      ...activeRemoteStreams
                    ];
                    const pinnedFeed = allVideoFeeds.find(f => f.id === pinnedVideoId);

                    // Auto unpin if pinned feed disconnected
                    if (pinnedVideoId && !pinnedFeed) {
                      setTimeout(() => setPinnedVideoId(null), 0);
                    }

                    if (pinnedVideoId && pinnedFeed) {
                      const otherFeeds = allVideoFeeds.filter(f => f.id !== pinnedVideoId);
                      return (
                        <div className="flex flex-col sm:flex-row gap-3 h-full w-full overflow-hidden">
                          {/* Featured / Pinned Video Area */}
                          <div className="flex-1 min-w-0 h-full flex items-center justify-center bg-zinc-950/20 border border-zinc-900/60 rounded-2xl overflow-hidden relative p-1">
                            <VideoCard
                              key={`${pinnedFeed.id}-${pinnedFeed.trackCount}-pinned`}
                              stream={pinnedFeed.stream}
                              name={pinnedFeed.name}
                              isLocal={pinnedFeed.isLocal}
                              isMuted={pinnedFeed.isMuted}
                              isCameraOff={pinnedFeed.isCameraOff}
                              isScreen={pinnedFeed.isScreen}
                              onClick={() => setPinnedVideoId(null)}
                              isPinned={true}
                            />
                          </div>

                          {/* Other Videos List Area */}
                          {otherFeeds.length > 0 && (
                            <div className="w-full sm:w-60 lg:w-72 shrink-0 flex flex-row sm:flex-col gap-3 overflow-x-auto sm:overflow-y-auto sm:overflow-x-hidden p-1 custom-scrollbar">
                              {otherFeeds.map((feed) => (
                                <div key={`${feed.id}-${feed.trackCount}`} className="w-28 sm:w-full shrink-0 aspect-video">
                                  <VideoCard
                                    stream={feed.stream}
                                    name={feed.name}
                                    isLocal={feed.isLocal}
                                    isMuted={feed.isMuted}
                                    isCameraOff={feed.isCameraOff}
                                    isScreen={feed.isScreen}
                                    onClick={() => setPinnedVideoId(feed.id)}
                                    isPinned={false}
                                  />
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    }

                    return (
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 w-full h-full overflow-y-auto p-1 custom-scrollbar">
                        {allVideoFeeds.map((feed) => (
                          <div key={`${feed.id}-${feed.trackCount}`} className="w-full aspect-video">
                            <VideoCard
                              stream={feed.stream}
                              name={feed.name}
                              isLocal={feed.isLocal}
                              isMuted={feed.isMuted}
                              isCameraOff={feed.isCameraOff}
                              isScreen={feed.isScreen}
                              onClick={() => setPinnedVideoId(feed.id)}
                              isPinned={false}
                            />
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>

                {/* Video Toolbar controls */}
                <div className="flex items-center justify-between gap-2 border-t border-zinc-900/60 pt-3 mt-3 shrink-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.8)] shrink-0" />
                    <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest flex items-center gap-1 truncate">
                      <span className="hidden xs:inline">P2P MESH ACTIVE • </span>
                      <span>{remoteStreams.length + 1} participant{remoteStreams.length !== 0 ? 's' : ''}</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                    {/* Toggle Microphone */}
                    <button
                      type="button"
                      onClick={toggleMute}
                      className={`p-2.5 border rounded-full transition-all cursor-pointer flex items-center justify-center shrink-0 ${isMuted ? 'bg-red-500/20 border-red-500/35 text-red-400 hover:bg-red-500/30' : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-zinc-750'}`}
                      title={isMuted ? "Unmute Mic" : "Mute Mic"}
                    >
                      {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    </button>

                    {/* Toggle Camera */}
                    <button
                      type="button"
                      onClick={toggleCamera}
                      disabled={isMediaLoading}
                      className={`p-2.5 border rounded-full transition-all cursor-pointer flex items-center justify-center shrink-0 disabled:opacity-50 disabled:cursor-not-allowed ${isCameraOff ? 'bg-red-500/20 border-red-500/35 text-red-400 hover:bg-red-500/30' : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-zinc-750'}`}
                      title={isCameraOff ? "Turn On Camera" : "Turn Off Camera"}
                    >
                      {isMediaLoading ? (
                        <div className="w-4 h-4 border-2 border-t-transparent border-zinc-300 rounded-full animate-spin"></div>
                      ) : isCameraOff ? (
                        <VideoOff className="w-4 h-4" />
                      ) : (
                        <Video className="w-4 h-4" />
                      )}
                    </button>

                    {/* Toggle Screen Share */}
                    <button
                      type="button"
                      onClick={toggleScreenShare}
                      disabled={isMediaLoading}
                      className={`p-2.5 border rounded-full transition-all cursor-pointer flex items-center justify-center shrink-0 disabled:opacity-50 disabled:cursor-not-allowed ${isScreenSharing ? 'bg-emerald-500/20 border-emerald-500/35 text-emerald-400 hover:bg-emerald-500/30' : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-zinc-750'}`}
                      title={isScreenSharing ? "Stop Screen Share" : "Share Screen"}
                    >
                      {isMediaLoading ? (
                        <div className="w-4 h-4 border-2 border-t-transparent border-zinc-300 rounded-full animate-spin"></div>
                      ) : isScreenSharing ? (
                        <MonitorOff className="w-4 h-4" />
                      ) : (
                        <Monitor className="w-4 h-4" />
                      )}
                    </button>

                    {/* Toggle Chat Panel */}
                    <button
                      type="button"
                      onClick={() => setShowChatPanel(prev => !prev)}
                      className={`p-2.5 border rounded-full transition-all cursor-pointer flex items-center justify-center shrink-0 relative ${showChatPanel ? 'bg-emerald-500/20 border-emerald-500/35 text-emerald-400 hover:bg-emerald-500/30' : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-zinc-750'}`}
                      title={showChatPanel ? "Hide Chat" : "Show Chat"}
                    >
                      {showChatPanel ? <MessageSquareOff className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
                      {unreadCount > 0 && !showChatPanel && (
                        <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[9px] font-bold rounded-full w-4 h-4 flex items-center justify-center border border-zinc-950 animate-bounce">
                          {unreadCount}
                        </span>
                      )}
                    </button>

                    {/* Leave Call */}
                    <button
                      type="button"
                      onClick={leaveVideoCall}
                      className="px-2.5 sm:px-4 py-2 bg-red-950/20 hover:bg-red-900/60 border border-red-900/40 hover:border-red-500 text-red-400 hover:text-red-100 font-bold rounded-xl transition-all flex items-center gap-1.5 text-xs uppercase tracking-wider cursor-pointer active:scale-95 shadow-sm"
                      title="Leave Call"
                    >
                      <PhoneOff className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Leave Call</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* If NOT in video call, show full chat content */
              renderChatContent()
            )}
          </div>

          {/* Right Section: Sidebar Chat Panel when in video call and chat is toggled ON */}
          {inVideoCall && showChatPanel && (
            <div className="w-full sm:w-80 md:w-96 border-l border-zinc-900 bg-zinc-950 flex flex-col h-full shrink-0 z-30 absolute inset-0 sm:relative sm:inset-auto">
              {/* Chat sidebar header with close button */}
              <div className="p-4 border-b border-zinc-900 flex justify-between items-center bg-zinc-900/40 shrink-0">
                <span className="font-bold text-sm text-zinc-200">In-call Messages</span>
                <button onClick={() => setShowChatPanel(false)} className="p-1 hover:bg-zinc-800 text-zinc-400 rounded transition-colors cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Chat Messages and Input */}
              {renderChatContent()}
            </div>
          )}

        </div>
      </main>

      {/* Secure View Once Fullscreen Popup Overlay */}
      {holdingMessageId && holdingMsgData && (
        <div className="fixed inset-0 bg-zinc-950/98 backdrop-blur-2xl z-[9999] flex flex-col items-center justify-center p-6 select-none touch-none no-print">
          <div className="max-w-xl w-full flex flex-col items-center gap-6 relative">
            <div className="w-full flex justify-between items-center border-b border-zinc-900 pb-4">
              <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm uppercase tracking-wider animate-pulse">
                <Lock className="w-5 h-5 shrink-0" />
                <span>SECURE DECRYPTED SESSION</span>
              </div>
              <span className="text-[10px] font-bold text-zinc-500 bg-zinc-900 px-2.5 py-1 rounded-md">
                Wiping on release
              </span>
            </div>
            
            <div className="w-full bg-zinc-950 border border-zinc-900 rounded-3xl p-4 flex items-center justify-center shadow-2xl overflow-hidden min-h-[300px] relative">
              {/* Dynamic Watermark to deter photo-taking / secondary screen captures */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none z-20 opacity-[0.04] overflow-hidden text-zinc-500 font-black text-2xl uppercase tracking-widest text-center select-none rotate-12">
                <div>
                  {guestName} • {new Date().toLocaleDateString()} <br />
                  NexCrypt SECURE VIEW <br />
                  SCREENSHOT ATTEMPT WILL WIPE DATA
                </div>
              </div>

              {/* Secure Media Rendering */}
              {holdingMsgData.fileType.startsWith('image/') && (
                <img 
                  src={holdingMsgData.fileUrl} 
                  alt="E2EE Decrypted" 
                  className="max-w-full max-h-[50vh] rounded-lg object-contain select-none pointer-events-none"
                  onDragStart={(e) => e.preventDefault()}
                />
              )}
              {holdingMsgData.fileType.startsWith('video/') && (
                <video 
                  id={`media-video-${holdingMsgData.id}`}
                  src={holdingMsgData.fileUrl} 
                  className="max-w-full max-h-[50vh] rounded-lg shadow-md pointer-events-none"
                  onEnded={() => handleEndReveal(null, holdingMsgData.id)}
                  onDragStart={(e) => e.preventDefault()}
                />
              )}
              {holdingMsgData.fileType.startsWith('audio/') && (
                <VoicePlayer 
                  src={holdingMsgData.fileUrl} 
                  duration={holdingMsgData.duration} 
                  autoPlay={true}
                  onEnded={() => handleEndReveal(null, holdingMsgData.id)}
                />
              )}
            </div>

            <p className="text-xs text-red-500/80 text-center leading-relaxed max-w-sm font-semibold uppercase tracking-wider animate-pulse">
              ⚠️ DO NOT SCREENSHOT • WINDOW BLUR OR COPY WILL DESTROY MEDIA
            </p>
          </div>
        </div>
      )}
      </div>

      {/* Fullscreen Block Overlay */}
      {isFullscreenBlock && (
        <div 
          onClick={handleReenterFullscreen}
          className="fixed inset-0 bg-zinc-950/90 backdrop-blur-3xl z-[9999] flex flex-col items-center justify-center p-6 text-center select-none no-print cursor-pointer"
        >
          <ShieldAlert size={64} className="text-emerald-500 mb-6 animate-pulse" />
          <h1 className="text-3xl font-extrabold text-emerald-400 tracking-tight mb-2">Fullscreen Enforced</h1>
          <p className="text-zinc-400 text-lg mb-8 max-w-sm">For security, this chat room must be viewed in fullscreen. Click anywhere to re-enter fullscreen.</p>
        </div>
      )}

      {/* Temporary Screenshot Blur / Focus Loss Overlay */}
      {(isShielded || screenshotShieldActive) && !isFullscreenBlock && (
        <div 
          className="fixed inset-0 bg-zinc-950/90 backdrop-blur-3xl z-[9999] flex flex-col items-center justify-center p-6 text-center select-none no-print"
        >
          <ShieldAlert size={64} className="text-emerald-500 mb-6 animate-pulse" />
          <h1 className="text-3xl font-extrabold text-emerald-400 tracking-tight mb-2">Screen Shield Active</h1>
          {screenshotShieldActive ? (
            <p className="text-zinc-400 text-lg mb-8 max-w-sm">NexCrypt has blurred the screen to block unauthorized capture. Restoring chat in 5 seconds...</p>
          ) : (
            <p className="text-zinc-400 text-lg mb-8 max-w-sm">NexCrypt has blurred the screen to block unauthorized capture. Return focus to this window to resume.</p>
          )}
        </div>
      )}

      {/* Lightbox Media Preview Modal (WhatsApp Style) */}
      {lightboxMedia && (
        <div className="fixed inset-0 bg-zinc-950/95 backdrop-blur-md z-[10000] flex flex-col justify-between p-4 sm:p-6 animate-fade-in select-none">
          
          {/* Header */}
          <header className="flex justify-between items-center p-3 bg-zinc-900/30 rounded-2xl border border-zinc-900/60 backdrop-blur-xl shrink-0">
            <div className="flex flex-col min-w-0">
              <span className="text-xs text-zinc-400 font-bold uppercase tracking-wider">Shared by {lightboxMedia.senderName}</span>
              <span className="text-[10px] text-zinc-500 font-semibold mt-0.5">
                {new Date(lightboxMedia.timestamp).toLocaleString()}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setLightboxMedia(null)}
                className="p-2.5 bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-red-400 hover:bg-zinc-850 rounded-xl transition-all flex items-center justify-center cursor-pointer"
                title="Close Preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </header>

          {/* Media Body */}
          <div className="flex-1 flex items-center justify-center p-4 overflow-hidden relative">
            {lightboxMedia.fileType.startsWith('image/') ? (
              <img
                src={lightboxMedia.fileUrl}
                alt={lightboxMedia.fileName}
                className="max-w-full max-h-[75vh] object-contain rounded-2xl shadow-2xl animate-zoom-in select-text"
              />
            ) : (
              <video
                src={lightboxMedia.fileUrl}
                controls
                autoPlay
                className="max-w-full max-h-[75vh] object-contain rounded-2xl shadow-2xl animate-zoom-in"
              />
            )}
          </div>

          {/* Footer */}
          <footer className="text-center p-2 text-xs font-semibold text-zinc-500 truncate max-w-lg mx-auto shrink-0">
            {lightboxMedia.fileName}
          </footer>
        </div>
      )}

      {/* Toast Notification Overlay */}
      {toast && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[100000] max-w-sm w-[90vw] animate-fade-in select-none">
          <div className={`p-4 rounded-2xl border backdrop-blur-xl shadow-2xl flex items-start gap-3 ${
            toast.type === 'success' 
              ? 'bg-emerald-950/80 border-emerald-500/30 text-emerald-400' 
              : toast.type === 'error'
              ? 'bg-red-950/80 border-red-500/30 text-red-400'
              : 'bg-zinc-900/95 border-zinc-800 text-zinc-200'
          }`}>
            <Info className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="flex-1 text-xs font-bold leading-relaxed tracking-wide">
              {toast.message}
            </div>
            <button 
              onClick={() => setToast(null)} 
              className="text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Self-Destruct Confirmation Dialog Modal */}
      {showConfirmDestroy && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[100000] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-zinc-950 border border-red-500/30 rounded-3xl p-6 shadow-2xl animate-zoom-in relative">
            <div className="w-12 h-12 rounded-full bg-red-500/10 border border-red-500/20 text-red-400 flex items-center justify-center mb-4">
              <ShieldAlert className="w-6 h-6 animate-pulse" />
            </div>
            <h3 className="text-lg font-bold text-red-400 mb-2 uppercase tracking-wide">Self-Destruct Room?</h3>
            <p className="text-xs text-zinc-400 leading-relaxed mb-6">
              WARNING: This will instantly destroy this ephemeral room, terminate all socket connections, and permanently wipe all keys and files from server and client memory. This action is irreversible.
            </p>
            <div className="flex items-center gap-3 justify-end">
              <button
                onClick={() => setShowConfirmDestroy(false)}
                className="px-4 py-2.5 bg-zinc-900 border border-zinc-800 hover:bg-zinc-850 text-zinc-400 hover:text-zinc-200 font-bold text-xs rounded-xl transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={confirmDestroyRoom}
                className="px-5 py-2.5 bg-gradient-to-r from-red-500 to-amber-500 hover:from-red-400 hover:to-amber-400 text-zinc-950 font-black text-xs rounded-xl transition-all cursor-pointer shadow-md uppercase tracking-wider"
              >
                Confirm Destruct
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

// WAV Audio Recording Helper Functions
function mergeBuffers(recBuffers, recLength) {
  const result = new Float32Array(recLength);
  let offset = 0;
  for (let i = 0; i < recBuffers.length; i++) {
    result.set(recBuffers[i], offset);
    offset += recBuffers[i].length;
  }
  return result;
}

function normalizeBuffer(samples) {
  let max = 0;
  // Find maximum amplitude in the recording
  for (let i = 0; i < samples.length; i++) {
    const abs = Math.abs(samples[i]);
    if (abs > max) {
      max = abs;
    }
  }
  // Limit boost to 3x and raise noise floor threshold to 0.05 to avoid magnifying background hiss/air
  if (max > 0.05) {
    const scale = Math.min(0.9 / max, 3.0);
    for (let i = 0; i < samples.length; i++) {
      samples[i] *= scale;
    }
  }
}

function encodeWAV(samples, sampleRate) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  /* RIFF identifier */
  writeString(view, 0, 'RIFF');
  /* file length */
  view.setUint32(4, 36 + samples.length * 2, true);
  /* RIFF type */
  writeString(view, 8, 'WAVE');
  /* format chunk identifier */
  writeString(view, 12, 'fmt ');
  /* format chunk length */
  view.setUint32(16, 16, true);
  /* sample format (raw) */
  view.setUint16(20, 1, true);
  /* channel count */
  view.setUint16(22, 1, true);
  /* sample rate */
  view.setUint32(24, sampleRate, true);
  /* byte rate (sample rate * block align) */
  view.setUint32(28, sampleRate * 2, true);
  /* block align (channel count * bytes per sample) */
  view.setUint16(32, 2, true);
  /* bits per sample */
  view.setUint16(34, 16, true);
  /* data chunk identifier */
  writeString(view, 36, 'data');
  /* data chunk length */
  view.setUint32(40, samples.length * 2, true);

  floatTo16BitPCM(view, 44, samples);

  return buffer;
}

function floatTo16BitPCM(output, offset, input) {
  for (let i = 0; i < input.length; i++, offset += 2) {
    let s = Math.max(-1, Math.min(1, input[i]));
    output.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
  }
}

function writeString(view, offset, string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}
