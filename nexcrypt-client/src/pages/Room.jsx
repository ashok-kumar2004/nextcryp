import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Shield, Clock, Users, Mail, CheckCircle2, Link as LinkIcon, User, ShieldAlert, LogIn, Copy, Key } from 'lucide-react';
import ChatRoom from '@/components/ChatRoom';
import { generateAnonymousName } from '@/lib/nameGenerator';
import { copyToClipboard } from '../lib/clipboard';

export default function Room() {
  const { id: roomId } = useParams();
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(true);
  const [roomData, setRoomData] = useState(null);
  const [activeParticipants, setActiveParticipants] = useState([]);
  const [errorStatus, setErrorStatus] = useState(null); // 'expired', 'locked', 'full', 'not_found'
  
  const [timeLeft, setTimeLeft] = useState(0);
  const [guestName, setGuestName] = useState('');
  const [decryptionKey, setDecryptionKey] = useState('');
  const [hasJoined, setHasJoined] = useState(false);
  
  const [inviteEmail, setInviteEmail] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  
  const roomUrl = window.location.href;

  useEffect(() => {
    setGuestName(generateAnonymousName());
    const hash = window.location.hash.substring(1);
    if (hash) {
      setDecryptionKey(hash);
    }
  }, []);

  // Fetch Room Data on Mount
  useEffect(() => {
    const fetchRoom = async () => {
      try {
        const backendUrl = import.meta.env.VITE_BACKEND_URL || '';
        const res = await fetch(`${backendUrl}/api/rooms/${roomId}`);
        if (!res.ok) {
          setErrorStatus('not_found');
          setLoading(false);
          return;
        }
        
        const data = await res.json();
        
        if (data.roomData.isLocked) {
          setErrorStatus('locked');
        } else if (data.activeParticipants && data.activeParticipants.length >= data.roomData.capacity) {
          setErrorStatus('full');
        } else {
          setRoomData(data.roomData);
          setTimeLeft(data.ttl);
          setActiveParticipants(data.activeParticipants || []);
        }
      } catch (err) {
        console.error("Failed to fetch room:", err);
        setErrorStatus('error');
      } finally {
        setLoading(false);
      }
    };
    fetchRoom();
  }, [roomId]);

  // Real-time countdown
  useEffect(() => {
    if (timeLeft <= 0 || loading || errorStatus) return;
    const interval = setInterval(() => {
      setTimeLeft(prev => prev - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [timeLeft, loading, errorStatus]);

  const formatTime = (seconds) => {
    if (seconds <= 0) return "00:00";
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) return `${h}h ${m}m ${s}s`;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleSendInvite = async (e) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setSendingEmail(true);
    try {
      const backendUrl = import.meta.env.VITE_BACKEND_URL || '';
      const res = await fetch(`${backendUrl}/api/email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emails: inviteEmail, roomId: roomData.id, appUrl: window.location.href }),
      });
      const data = await res.json();
      if (data.success) {
        alert('Invitation sent successfully!');
        setInviteEmail('');
      } else {
        alert(data.error || 'Failed to send invitation');
      }
    } catch (err) {
      alert('Error sending email');
    } finally {
      setSendingEmail(false);
    }
  };

  const handleJoin = (e) => {
    e.preventDefault();
    if (!guestName.trim()) return;

    try {
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(err => {
          console.warn("Fullscreen request failed or blocked:", err);
        });
      }
    } catch (err) {
      console.warn("Fullscreen error:", err);
    }

    setHasJoined(true);
  };

  const handleCopyLink = async () => {
    const success = await copyToClipboard(roomUrl);
    if (success) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const handleCopyId = async () => {
    const success = await copyToClipboard(roomId);
    if (success) {
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-50 flex items-center justify-center font-sans">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-t-emerald-500 border-zinc-800 rounded-full animate-spin"></div>
          <p className="text-zinc-400 font-medium tracking-wide">Loading secure session...</p>
        </div>
      </div>
    );
  }

  // Error States
  if (errorStatus || timeLeft <= 0) {
    let title = "Room Expired";
    let desc = "This secure session has expired or does not exist. All data has been permanently destroyed.";
    
    if (errorStatus === 'locked') {
      title = "Room Locked";
      desc = "The creator has locked this room. No new participants can join.";
    } else if (errorStatus === 'full') {
      title = "Room Full";
      desc = "This room has reached its maximum capacity.";
    }

    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-50 flex items-center justify-center p-4 font-sans relative overflow-hidden">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-xl h-96 bg-red-500/10 blur-[100px] rounded-full pointer-events-none" />
        <div className="bg-zinc-900/40 backdrop-blur-xl border border-zinc-800/80 rounded-3xl p-8 max-w-md w-full text-center shadow-2xl relative z-10">
          <ShieldAlert size={64} className="text-red-500 mx-auto mb-6 animate-pulse" />
          <h1 className="text-3xl font-bold mb-3 text-red-500">{title}</h1>
          <p className="text-zinc-400 leading-relaxed mb-8">{desc}</p>
          <button 
            onClick={() => navigate('/')} 
            className="w-full bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold py-3.5 px-6 rounded-xl transition-all"
          >
            Return Home
          </button>
        </div>
      </div>
    );
  }

  if (hasJoined) {
    const creatorToken = sessionStorage.getItem('creatorToken_' + roomId) || '';
    return (
      <ChatRoom 
        roomData={roomData} 
        initialTtl={timeLeft} 
        guestName={guestName} 
        decryptionKey={decryptionKey}
        creatorToken={creatorToken}
        onLeave={() => setHasJoined(false)} 
      />
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50 flex flex-col items-center justify-center p-4 sm:p-8 relative overflow-hidden font-sans">
      
      {/* Background Decorators */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-3xl h-[500px] bg-emerald-500/20 blur-[120px] rounded-full pointer-events-none" />
      
      <div className="w-full max-w-xl relative z-10">
        <div className="bg-zinc-900/50 backdrop-blur-xl border border-zinc-800/50 rounded-3xl p-6 sm:p-8 shadow-2xl">
          
          {/* Header */}
          <div className="text-center mb-8">
            <div className="inline-flex p-3 bg-emerald-500/10 rounded-xl mb-4 border border-emerald-500/20">
              <Shield className="w-8 h-8 text-emerald-400" />
            </div>
            <h1 className="text-3xl font-extrabold text-zinc-100 tracking-tight">
              {roomData.name}
            </h1>
            {roomData.description && (
              <p className="text-zinc-400 mt-2 text-sm">
                {roomData.description}
              </p>
            )}
          </div>

          {/* Metadata Grid */}
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div className="p-3 bg-zinc-950/40 border border-zinc-800/30 rounded-xl flex items-center gap-3">
              <User className="w-5 h-5 text-emerald-400 shrink-0" />
              <div className="overflow-hidden">
                <span className="text-[10px] text-zinc-500 uppercase block tracking-wider font-semibold">Creator</span>
                <strong className="text-zinc-200 text-sm truncate block">{roomData.creator}</strong>
              </div>
            </div>
            <div className="p-3 bg-zinc-950/40 border border-zinc-800/30 rounded-xl flex items-center gap-3">
              <Clock className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <span className="text-[10px] text-zinc-500 uppercase block tracking-wider font-semibold">Expiry</span>
                <strong className={`text-sm block ${timeLeft < 60 ? 'text-red-400 animate-pulse' : 'text-zinc-200'}`}>
                  {formatTime(timeLeft)}
                </strong>
              </div>
            </div>
            <div className="p-3 bg-zinc-950/40 border border-zinc-800/30 rounded-xl flex items-center gap-3 col-span-2">
              <Users className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <span className="text-[10px] text-zinc-500 uppercase block tracking-wider font-semibold">Capacity & Connection</span>
                <strong className="text-zinc-200 text-sm block">
                  {activeParticipants.length} / {roomData.capacity} active spots filled
                </strong>
              </div>
            </div>
          </div>

          {/* Active Participants List */}
          <div className="mb-6 p-4 bg-zinc-950/30 border border-zinc-800/50 rounded-2xl">
            <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-2">Already in Room</h4>
            {activeParticipants.length > 0 ? (
              <div className="flex flex-wrap gap-2 mt-2">
                {activeParticipants.map((name, i) => (
                  <span key={i} className="text-xs px-2.5 py-1 bg-zinc-800 border border-zinc-700/50 text-zinc-300 rounded-full font-medium flex items-center gap-1.5 animate-fade-in">
                    <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
                    {name}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-zinc-500 italic mt-1">
                Room is currently empty. You will be the first to connect.
              </p>
            )}
          </div>

          {/* Join Form */}
          <form onSubmit={handleJoin} className="space-y-4 mb-6">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider block">Anonymous Username</label>
              <div className="relative group">
                <input
                  type="text"
                  className="w-full bg-zinc-950/40 border border-zinc-800 rounded-xl py-3 px-4 text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 transition-all"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  required
                />
              </div>
            </div>

            {/* Decryption Key will be automatically assigned via zero-knowledge key exchange */}

            <button
              type="submit"
              className="w-full py-4 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-white font-bold rounded-xl transition-all flex items-center justify-center gap-2 hover:shadow-[0_0_20px_rgba(16,185,129,0.3)]"
            >
              <LogIn className="w-5 h-5" />
              <span>Connect Securely</span>
            </button>
          </form>

          {/* Share Access Section */}
          <div className="border-t border-zinc-800/80 pt-6">
            <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-4">Share Room Access</h4>
            
            <div className="grid grid-cols-2 gap-2 mb-4">
              <button 
                type="button" 
                onClick={handleCopyLink}
                className="py-3 px-4 bg-zinc-950/40 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 rounded-xl text-xs font-bold text-zinc-300 transition-all flex items-center justify-center gap-2"
              >
                {copiedLink ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <LinkIcon className="w-4 h-4" />}
                <span>{copiedLink ? 'Link Copied!' : 'Copy Room Link'}</span>
              </button>
              <button 
                type="button" 
                onClick={handleCopyId}
                className="py-3 px-4 bg-zinc-950/40 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 rounded-xl text-xs font-bold text-zinc-300 transition-all flex items-center justify-center gap-2"
              >
                {copiedId ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                <span>{copiedId ? 'ID Copied!' : 'Copy Room ID'}</span>
              </button>
            </div>

            {/* Email Invite */}
            <form onSubmit={handleSendInvite} className="flex gap-2">
              <input 
                type="email" 
                placeholder="Invite email address" 
                className="flex-1 bg-zinc-950/40 border border-zinc-800 rounded-xl py-3 px-4 text-zinc-100 placeholder-zinc-500 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500/30" 
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                required
              />
              <button 
                type="submit" 
                className="bg-zinc-800 hover:bg-zinc-700 border border-zinc-700/80 px-4 rounded-xl flex items-center justify-center transition-colors shrink-0" 
                disabled={sendingEmail}
              >
                {sendingEmail ? '...' : <Mail className="w-4 h-4 text-zinc-300" />}
              </button>
            </form>
          </div>

        </div>
      </div>
    </div>
  );
}
