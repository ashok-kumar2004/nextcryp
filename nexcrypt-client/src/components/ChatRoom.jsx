import { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { Shield, Clock, Users, Send, Smile, Info, Check, CheckCheck, X, Paperclip, Mic, Square, Eye, EyeOff, Lock, Trash2, ArrowLeft, ShieldAlert, Volume2, VolumeX } from 'lucide-react';
import Picker from 'emoji-picker-react';
import { 
  encryptText, decryptText, encryptBuffer, decryptBuffer, generateKey,
  generateRsaKeyPair, exportRsaPublicKey, importRsaPublicKey, encryptWithRsa, decryptWithRsa
} from '../lib/crypto';

// Custom E2EE Voice Player Component
function VoicePlayer({ src, duration: propDuration }) {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(propDuration || 0);
  const [currentTime, setCurrentTime] = useState(0);

  // Load new audio source when src changes
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.load();
    }
  }, [src]);

  // Sync propDuration if it changes or loads later
  useEffect(() => {
    if (propDuration) {
      setDuration(propDuration);
    }
  }, [propDuration]);

  const togglePlay = () => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        audioRef.current.play()
          .then(() => {
            setIsPlaying(true);
          })
          .catch((err) => {
            console.error("Audio playback failed:", err);
            setIsPlaying(false);
          });
      }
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

export default function ChatRoom({ roomData, initialTtl, guestName, decryptionKey, creatorToken, onLeave }) {
  const [socket, setSocket] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messageInput, setMessageInput] = useState('');
  const [participants, setParticipants] = useState({});
  const [typingUsers, setTypingUsers] = useState({});
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [timeLeft, setTimeLeft] = useState(initialTtl);
  const [mentionQuery, setMentionQuery] = useState(null);
  const isCreator = !!creatorToken;
  
  // E2EE & Media Sharing States
  const [activeKey, setActiveKey] = useState(decryptionKey || window.location.hash.substring(1) || '');
  const [roomError, setRoomError] = useState(null);
  const [isViewOnce, setIsViewOnce] = useState(false);
  const [viewOnceActiveMsg, setViewOnceActiveMsg] = useState(null);
  const [viewOnceTimeLeft, setViewOnceTimeLeft] = useState(10);
  const viewOnceMediaRef = useRef(null);
  const [mediaLoading, setMediaLoading] = useState(true);
  const [mediaError, setMediaError] = useState(false);

  useEffect(() => {
    if (viewOnceActiveMsg) {
      setMediaLoading(true);
      setMediaError(false);
    }
  }, [viewOnceActiveMsg]);

  // 10-Second Auto-Destruction Timer for View Once Media
  useEffect(() => {
    if (!viewOnceActiveMsg) {
      setViewOnceTimeLeft(10);
      return;
    }

    setViewOnceTimeLeft(10);

    const interval = setInterval(() => {
      setViewOnceTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(interval);
          handleReleaseViewOnce(viewOnceActiveMsg.id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [viewOnceActiveMsg]);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [showSidebar, setShowSidebar] = useState(false);
  const [notificationsMuted, setNotificationsMuted] = useState(false);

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

  // Sync socket state to ref for timer cleanup
  const socketRef = useRef(socket);
  useEffect(() => {
    socketRef.current = socket;
  }, [socket]);

  // Expiry Timer
  useEffect(() => {
    const interval = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(interval);
          if (socketRef.current) {
            try { socketRef.current.disconnect(); } catch (e) {}
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Cleanup Object URLs on unmount
  useEffect(() => {
    return () => {
      objectUrlsRef.current.forEach(url => {
        try { URL.revokeObjectURL(url); } catch (e) {}
      });
    };
  }, []);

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
    const newSocket = io(window.location.origin);
    
    newSocket.on('connect', async () => {
      newSocket.emit('join-room', { 
        roomId: roomData.id, 
        participantName: guestName 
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

    newSocket.on('receive-message', async (msg) => {
      try {
        const decryptedText = await decryptText(msg.ciphertext, msg.iv, activeKeyRef.current);
        setMessages(prev => [...prev, { ...msg, text: decryptedText }]);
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
          playNotificationSound();
          newSocket.emit('mark-read', { roomId: roomData.id, messageId: incoming.meta.id, readerId: newSocket.id });
        } catch (e) {
          console.error("Decryption of file failed", e);
        }
        delete incomingFilesRef.current[data.fileId];
      }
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
      setRoomError('This ephemeral room has been manually destroyed by a participant. All cryptographic keys and files have been erased from server memory.');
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

    return () => newSocket.close();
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
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      alert("File size exceeds 10MB limit.");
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

      // Request stream with simple constraints for maximum compatibility
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      // Ensure the AudioContext is running after permission prompt resolves
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }

      const tracks = stream.getAudioTracks();
      if (tracks.length === 0) {
        alert("No audio input track found. Please check your microphone connection.");
        return;
      }

      // Explicitly verify and enable the audio tracks
      tracks.forEach(track => {
        track.enabled = true;
        console.log(`[AudioRecorder] Active track: ${track.label}, enabled: ${track.enabled}, state: ${track.readyState}`);
      });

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

      processor.onaudioprocess = (e) => {
        const inputData = e.inputBuffer.getChannelData(0);
        // Explicitly clone the float array memory to prevent recycling bugs
        audioBuffersRef.current.push(inputData.slice());
        audioLengthRef.current += inputData.length;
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
      alert('Could not access microphone. Please check browser permissions.');
    }
  };

  const stopRecording = async () => {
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

  const handleRevealViewOnce = (msg) => {
    setViewOnceActiveMsg(msg);
    setMessages(prev => prev.map(m => {
      if (m.id === msg.id) {
        return { ...m, fileUrl: null, isOpened: true };
      }
      return m;
    }));
  };

  const handleReleaseViewOnce = (messageId) => {
    if (viewOnceActiveMsg && viewOnceActiveMsg.id === messageId) {
      if (viewOnceActiveMsg.fileUrl) {
        try { URL.revokeObjectURL(viewOnceActiveMsg.fileUrl); } catch (e) {}
      }
    }
    setMessages(prev => prev.map(m => {
      if (m.id === messageId) {
        if (m.fileUrl) {
          try { URL.revokeObjectURL(m.fileUrl); } catch (e) {}
        }
        return { ...m, fileUrl: null, isOpened: true };
      }
      return m;
    }));
    setViewOnceActiveMsg(null);
    setViewOnceTimeLeft(10);
  };

  const handleDestroyRoom = () => {
    if (window.confirm("WARNING: This will instantly destroy this ephemeral room, terminate all socket connections, and permanently wipe all keys and files from server and client memory. Are you sure you want to proceed?")) {
      if (socket) {
        socket.emit('destroy-room', { roomId: roomData.id, creatorToken });
      }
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

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50 flex font-sans overflow-hidden h-screen relative">
      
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
            <button 
              type="button"
              onClick={handleDestroyRoom} 
              className="w-full py-3 bg-red-950/20 hover:bg-red-900/60 border border-red-900/40 hover:border-red-500 text-red-400 hover:text-red-100 font-bold rounded-xl transition-all flex items-center justify-center gap-2 text-sm cursor-pointer shadow-sm active:scale-95"
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>Self-Destruct Room</span>
            </button>
          )}
          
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
        <header className="p-4 border-b border-zinc-900 bg-zinc-900/40 backdrop-blur-xl flex justify-between items-center shrink-0">
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setShowSidebar(true)} 
              className="lg:hidden p-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl transition-colors shrink-0"
            >
              <Users className="w-5 h-5" />
            </button>
            <div>
              <h2 className="font-extrabold text-zinc-100 flex items-center gap-2 tracking-tight text-lg">
                <Shield className="w-5 h-5 text-emerald-400" />
                <span>{roomData.name}</span>
              </h2>
              <div className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest flex items-center gap-1 mt-0.5">
                <Lock className="w-3 h-3" /> E2EE AES-GCM ACTIVE
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setNotificationsMuted(!notificationsMuted)}
              className={`p-2 border rounded-full transition-all cursor-pointer flex items-center justify-center shrink-0 ${notificationsMuted ? 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:text-zinc-300' : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400 hover:bg-emerald-500/20'}`}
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
                className={`flex flex-col max-w-[85%] sm:max-w-[70%] animate-fade-in ${isMe ? 'self-end items-end' : 'self-start items-start'}`}
              >
                {!isMe && <span className="text-[10px] text-zinc-500 font-bold ml-1 mb-1 tracking-wide">{msg.senderName}</span>}
                
                <div className={`p-3.5 rounded-2xl text-sm leading-relaxed relative ${isMe ? 'bg-gradient-to-tr from-emerald-500 to-teal-500 text-zinc-950 rounded-br-none font-medium' : 'bg-zinc-900 border border-zinc-800 text-zinc-200 rounded-bl-none'}`}>
                  {msg.isMedia ? (
                    msg.isViewOnce ? (
                      msg.isOpened ? (
                        <div className="flex items-center gap-1.5 text-zinc-500 italic text-xs py-1">
                          <EyeOff className="w-4 h-4" />
                          <span>Disappearing media destroyed</span>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-2 min-w-[200px]">
                          <div className="relative rounded-lg overflow-hidden bg-zinc-950/80 p-4 border border-zinc-800 flex flex-col items-center justify-center py-6 text-zinc-500 gap-2">
                            <EyeOff className="w-8 h-8 text-zinc-600 animate-pulse" />
                            <span className="text-[10px] font-bold tracking-wider uppercase text-zinc-500">View Once Shielded</span>
                          </div>
                          
                          <button
                            type="button"
                            onClick={() => handleRevealViewOnce(msg)}
                            className="w-full py-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-bold rounded-lg transition-all active:scale-[0.98] cursor-pointer text-center uppercase tracking-wider shadow-md"
                          >
                            REVEAL MEDIA
                          </button>
                        </div>
                      )
                    ) : (
                      <div className="flex flex-col gap-2">
                        {msg.fileType.startsWith('image/') && (
                          <img src={msg.fileUrl} alt="E2EE Payload" className="max-w-full max-h-60 rounded-lg object-contain shadow-md" />
                        )}
                        {msg.fileType.startsWith('video/') && (
                          <video src={msg.fileUrl} controls className="max-w-full max-h-60 rounded-lg shadow-md" />
                        )}
                        {msg.fileType.startsWith('audio/') && (
                          <VoicePlayer src={msg.fileUrl} duration={msg.duration} />
                        )}
                        <a 
                          href={msg.fileUrl} 
                          download={msg.fileName}
                          className="text-[10px] font-bold underline opacity-80 mt-1 block tracking-wide text-zinc-300 hover:text-white"
                        >
                          Save {msg.fileName}
                        </a>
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
          <div className="flex gap-2 items-center bg-zinc-900/60 border border-zinc-800/60 px-3 py-2 rounded-2xl max-w-full">
            {isRecording ? (
              <div className="flex-1 flex items-center justify-between px-3 py-1 bg-zinc-950/40 border border-zinc-800 rounded-full animate-pulse">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 bg-red-500 rounded-full shadow-[0_0_8px_rgba(239,68,68,0.8)]"></span>
                  <span className="text-xs font-semibold text-zinc-300 tracking-wide">Recording Voice note ({formatRecordingTime(recordingTime)})</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={cancelRecording} className="text-xs text-zinc-400 hover:text-red-400 font-bold px-2 py-1 rounded">
                    Cancel
                  </button>
                  <button 
                    type="button" 
                    onClick={stopRecording} 
                    className="bg-red-500 hover:bg-red-400 text-zinc-950 font-bold text-xs px-3 py-1.5 rounded-full flex items-center gap-1 transition-all shadow-[0_0_10px_rgba(239,68,68,0.3)]"
                  >
                    <Square className="w-2.5 h-2.5" fill="currentColor" />
                    <span>Stop</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <button 
                  type="button" 
                  onClick={() => setShowEmojiPicker(!showEmojiPicker)} 
                  className="p-2 hover:bg-zinc-800/80 text-zinc-400 hover:text-zinc-200 rounded-xl transition-all shrink-0"
                >
                  <Smile className="w-5 h-5" />
                </button>
                
                <button 
                  type="button" 
                  onClick={() => fileInputRef.current?.click()} 
                  className="p-2 hover:bg-zinc-800/80 text-zinc-400 hover:text-zinc-200 rounded-xl transition-all shrink-0"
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

                <button 
                  type="button" 
                  onClick={startRecording} 
                  className="p-2 hover:bg-zinc-800/80 text-zinc-400 hover:text-zinc-200 rounded-xl transition-all shrink-0"
                >
                  <Mic className="w-5 h-5" />
                </button>

                <form onSubmit={handleSendMessage} className="flex-1 flex items-center gap-2 overflow-hidden">
                  <input
                    ref={inputRef}
                    type="text"
                    className="flex-1 bg-transparent border-none outline-none text-sm text-zinc-200 px-2 py-1 placeholder-zinc-500"
                    placeholder="Type an encrypted message..."
                    value={messageInput}
                    onChange={handleInputChange}
                  />

                  {/* View Once Icon Toggle */}
                  <button
                    type="button"
                    onClick={() => setIsViewOnce(prev => !prev)}
                    className={`p-2 rounded-xl transition-all border shrink-0 ${isViewOnce ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30 shadow-[0_0_8px_rgba(16,185,129,0.2)]' : 'text-zinc-500 border-transparent hover:text-zinc-300'}`}
                    title={isViewOnce ? 'View once active' : 'View once inactive'}
                  >
                    {isViewOnce ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>

                  <button 
                    type="submit" 
                    className="p-2.5 bg-gradient-to-tr from-emerald-500 to-teal-500 hover:scale-105 active:scale-95 text-zinc-950 rounded-xl transition-all shrink-0 shadow-[0_0_12px_rgba(16,185,129,0.3)] disabled:opacity-50 disabled:hover:scale-100 disabled:shadow-none"
                    disabled={!messageInput.trim()}
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </>
            )}
          </div>
        </div>

      </main>

      {/* View Once Fullscreen Modal */}
      {viewOnceActiveMsg && (
        <div 
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              handleReleaseViewOnce(viewOnceActiveMsg.id);
            }
          }}
          className="fixed inset-0 bg-zinc-950/98 backdrop-blur-xl z-[9999] flex flex-col items-center justify-center p-6 animate-fade-in select-none cursor-zoom-out"
        >
          <div 
            onClick={(e) => e.stopPropagation()} 
            className="max-w-xl w-full flex flex-col items-center gap-6 cursor-default"
          >
            <div className="w-full flex justify-between items-center border-b border-zinc-900 pb-4">
              <div className="flex items-center gap-2 text-red-400 font-bold text-sm uppercase tracking-wider">
                <EyeOff className="w-5 h-5 shrink-0" />
                <span>View Once Decrypted Session</span>
              </div>
              <span className="text-xs font-bold text-red-500 bg-red-500/10 border border-red-500/20 px-2.5 py-1 rounded-md animate-pulse">
                Auto-wiping in {viewOnceTimeLeft}s
              </span>
              <button 
                onClick={() => handleReleaseViewOnce(viewOnceActiveMsg.id)}
                className="p-2 bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-zinc-400 hover:text-white rounded-full transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="w-full bg-zinc-950 border border-zinc-900 rounded-3xl p-4 flex items-center justify-center shadow-2xl overflow-hidden min-h-[300px] relative">
              {viewOnceActiveMsg.fileType.startsWith('image/') && (
                <div className="relative w-full flex justify-center items-center">
                  {mediaLoading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-zinc-950/80">
                      <div className="w-8 h-8 border-2 border-t-emerald-400 border-zinc-800 rounded-full animate-spin"></div>
                    </div>
                  )}
                  {mediaError ? (
                    <div className="text-center p-6 text-red-400">
                      <ShieldAlert className="w-12 h-12 mx-auto mb-2 opacity-80" />
                      <p className="text-xs font-semibold">Decryption or loading failed for this payload</p>
                    </div>
                  ) : (
                    <img 
                      src={viewOnceActiveMsg.fileUrl} 
                      alt="E2EE View Once" 
                      onClick={() => handleReleaseViewOnce(viewOnceActiveMsg.id)}
                      onLoad={() => setMediaLoading(false)}
                      onError={() => {
                        setMediaLoading(false);
                        setMediaError(true);
                      }}
                      className="max-w-full max-h-[50vh] rounded-lg object-contain cursor-pointer hover:opacity-90 transition-opacity" 
                    />
                  )}
                </div>
              )}
              {viewOnceActiveMsg.fileType.startsWith('video/') && (
                <div className="relative w-full flex justify-center items-center">
                  {mediaLoading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-zinc-950/80">
                      <div className="w-8 h-8 border-2 border-t-emerald-400 border-zinc-800 rounded-full animate-spin"></div>
                    </div>
                  )}
                  {mediaError ? (
                    <div className="text-center p-6 text-red-400">
                      <ShieldAlert className="w-12 h-12 mx-auto mb-2 opacity-80" />
                      <p className="text-xs font-semibold">Decryption or loading failed for this payload</p>
                    </div>
                  ) : (
                    <video 
                      ref={viewOnceMediaRef}
                      src={viewOnceActiveMsg.fileUrl} 
                      controls 
                      autoPlay 
                      onLoadedData={() => setMediaLoading(false)}
                      onError={() => {
                        setMediaLoading(false);
                        setMediaError(true);
                      }}
                      className="max-w-full max-h-[50vh] rounded-lg shadow-md" 
                    />
                  )}
                </div>
              )}
              {viewOnceActiveMsg.fileType.startsWith('audio/') && (
                <VoicePlayer src={viewOnceActiveMsg.fileUrl} duration={viewOnceActiveMsg.duration} />
              )}
            </div>

            <p className="text-xs text-zinc-500 text-center leading-relaxed max-w-sm">
              * This media is decrypted dynamically in RAM. Closing or wiping this screen will revoke the browser Blob URL and permanently erase all decrypted bytes.
            </p>

            <button
              onClick={() => handleReleaseViewOnce(viewOnceActiveMsg.id)}
              className="w-full py-4 bg-red-500 hover:bg-red-400 text-zinc-950 font-extrabold rounded-2xl transition-all shadow-[0_0_20px_rgba(239,68,68,0.3)] flex items-center justify-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-5 h-5" />
              <span>WIPE & CLOSE MEDIA ({viewOnceTimeLeft}s remaining)</span>
            </button>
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
  // Normalize if sound level is above minimum noise floor threshold (0.01)
  if (max > 0.01) {
    const scale = 0.9 / max;
    for (let i = 0; i < samples.length; i++) {
      samples[i] *= scale;
    }
  }
}

function downsampleBuffer(buffer, inputSampleRate, outputSampleRate) {
  if (inputSampleRate === outputSampleRate) {
    return buffer;
  }
  const sampleRateRatio = inputSampleRate / outputSampleRate;
  const newLength = Math.round(buffer.length / sampleRateRatio);
  const result = new Float32Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * sampleRateRatio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
      accum += buffer[i];
      count++;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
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
