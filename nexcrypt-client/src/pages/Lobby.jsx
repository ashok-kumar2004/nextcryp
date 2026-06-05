import React from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { 
  Users, Clock, Mail, Link as LinkIcon, LogIn, Sparkles, Shield, Zap, 
  Copy, CheckCircle2, X, Plus, Minus, Sun, Moon, Lock, Info, Download 
} from 'lucide-react';
import { setCreateRoomField, setJoinRoomField } from '../store/lobbySlice';
import { copyToClipboard } from '../lib/clipboard';
import { generateKey } from '../lib/crypto';

const Lobby = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { createRoom, joinRoom } = useSelector((state) => state.lobby);

  const [createdRoomUrl, setCreatedRoomUrl] = React.useState('');
  const [createdRoomId, setCreatedRoomId] = React.useState('');
  const [isCopied, setIsCopied] = React.useState(false);
  const [isIdCopied, setIsIdCopied] = React.useState(false);
  const [toast, setToast] = React.useState(null);

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(prev => {
        if (prev && prev.message === message) return null;
        return prev;
      });
    }, 4000);
  };

  // QR Code download handler
  const downloadQrCode = async () => {
    setIsDownloadingQr(true);
    try {
      const response = await fetch(`https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=15&data=${encodeURIComponent(createdRoomUrl)}`);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nexcrypt-room-${createdRoomId}-qr.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error("Failed to download QR code:", e);
      showToast("Failed to download QR code", "error");
    } finally {
      setIsDownloadingQr(false);
    }
  };

  // Custom multi-email invite list state
  const [emailsList, setEmailsList] = React.useState([]);
  const [emailInput, setEmailInput] = React.useState('');

  // Theme state
  const [theme, setTheme] = React.useState(() => {
    return localStorage.getItem('theme') || 'dark';
  });

  const [isGenerating, setIsGenerating] = React.useState(false);
  const [isDownloadingQr, setIsDownloadingQr] = React.useState(false);

  React.useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  };

  const handleCapacityChange = (e) => {
    let val = e.target.value;
    if (val === '') {
      dispatch(setCreateRoomField({ field: 'maxCapacity', value: '' }));
      return;
    }
    let num = parseInt(val, 10);
    if (isNaN(num)) num = 2;
    if (num > 100) num = 100;
    dispatch(setCreateRoomField({ field: 'maxCapacity', value: num }));
  };

  const handleExpiryChange = (e) => {
    let val = e.target.value;
    if (val === '') {
      dispatch(setCreateRoomField({ field: 'expiryTime', value: '' }));
      return;
    }
    let num = parseInt(val, 10);
    if (isNaN(num)) num = 1;
    if (num < 1) num = 1;
    if (num > 1440) num = 1440;
    dispatch(setCreateRoomField({ field: 'expiryTime', value: num }));
  };

  const incrementCapacity = () => {
    const current = parseInt(createRoom.maxCapacity, 10);
    const safeVal = isNaN(current) ? 10 : current;
    dispatch(setCreateRoomField({ field: 'maxCapacity', value: Math.min(100, safeVal + 1) }));
  };

  const decrementCapacity = () => {
    const current = parseInt(createRoom.maxCapacity, 10);
    const safeVal = isNaN(current) ? 10 : current;
    dispatch(setCreateRoomField({ field: 'maxCapacity', value: Math.max(2, safeVal - 1) }));
  };

  const incrementExpiry = () => {
    const current = parseInt(createRoom.expiryTime, 10);
    const safeVal = isNaN(current) ? 60 : current;
    dispatch(setCreateRoomField({ field: 'expiryTime', value: Math.min(1440, safeVal + 1) }));
  };

  const decrementExpiry = () => {
    const current = parseInt(createRoom.expiryTime, 10);
    const safeVal = isNaN(current) ? 60 : current;
    dispatch(setCreateRoomField({ field: 'expiryTime', value: Math.max(1, safeVal - 1) }));
  };

  const handleJoinChange = (e) => {
    const { name, value } = e.target;
    dispatch(setJoinRoomField({ field: name, value }));
  };

  // Add email to invite list
  const handleAddEmail = (e) => {
    e.preventDefault();
    const email = emailInput.trim();
    if (email && !emailsList.includes(email) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setEmailsList([...emailsList, email]);
      setEmailInput('');
    }
  };

  // Remove email from invite list
  const handleRemoveEmail = (emailToRemove) => {
    setEmailsList(emailsList.filter(email => email !== emailToRemove));
  };

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    setIsGenerating(true);
    
    // Auto-parse any remaining email text typed in the input box
    let finalEmailsList = [...emailsList];
    const inputVal = emailInput.trim();
    if (inputVal) {
      const parts = inputVal.split(/[,\s;]+/);
      parts.forEach(part => {
        const cleanEmail = part.trim();
        if (cleanEmail && !finalEmailsList.includes(cleanEmail) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
          finalEmailsList.push(cleanEmail);
        }
      });
      setEmailsList(finalEmailsList);
      setEmailInput('');
    }

    try {
      let finalCapacity = parseInt(createRoom.maxCapacity, 10);
      if (isNaN(finalCapacity) || finalCapacity < 2) finalCapacity = 10;
      let finalExpiry = parseInt(createRoom.expiryTime, 10);
      if (isNaN(finalExpiry) || finalExpiry < 1) finalExpiry = 60;

      const backendUrl = import.meta.env.VITE_BACKEND_URL || '';
      const res = await fetch(`${backendUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: createRoom.roomName.trim() || 'Secure Chat Session',
          description: 'Ephemeral E2EE session',
          creator: 'Anonymous Creator',
          expiry: finalExpiry,
          capacity: finalCapacity,
          isOneTime: createRoom.isOneTime,
          password: createRoom.password || null
        })
      });

      if (!res.ok) {
        throw new Error('Failed to create room');
      }

      const data = await res.json();
      if (data.success) {
        sessionStorage.setItem('creatorToken_' + data.roomId, data.creatorToken);
        // Generate E2EE key client-side
        const key = generateKey();
        const roomUrl = `${window.location.origin}/room/${data.roomId}#${key}`;
        setCreatedRoomUrl(roomUrl);
        setCreatedRoomId(data.roomId);

        // Auto-copy generated link to clipboard
        try {
          const copied = await copyToClipboard(roomUrl);
          if (copied) {
            showToast('Room generated! Link copied to clipboard.', 'success');
          } else {
            showToast('Room successfully generated!', 'success');
          }
        } catch (copyErr) {
          showToast('Room successfully generated!', 'success');
        }

        // If emails list is populated, send email invites to all
        if (finalEmailsList.length > 0) {
          try {
            const mailRes = await fetch(`${backendUrl}/api/email`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                emails: finalEmailsList.join(','),
                roomId: data.roomId,
                appUrl: roomUrl
              })
            });
            const mailData = await mailRes.json();
            if (mailData.success) {
              showToast(`Email invites sent to ${finalEmailsList.length} recipient(s)!`, 'success');
            } else {
              showToast(mailData.error || 'Failed to send email invites.', 'error');
            }
          } catch (mailErr) {
            console.error('Failed to send email invites:', mailErr);
            showToast('Error sending email invites.', 'error');
          }
        }
      }
    } catch (err) {
      console.error('Error generating room:', err);
      showToast('Error creating secure room. Please try again.', 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyLink = async () => {
    const success = await copyToClipboard(createdRoomUrl);
    if (success) {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  };

  const handleCopyId = async () => {
    const success = await copyToClipboard(createdRoomId);
    if (success) {
      setIsIdCopied(true);
      setTimeout(() => setIsIdCopied(false), 2000);
    }
  };

  const handleJoinRoom = (e) => {
    e.preventDefault();
    let rawInput = joinRoom.roomIdOrLink.trim();
    let roomId = rawInput;
    let hash = '';

    try {
      if (rawInput.includes('://') || rawInput.includes('/room/')) {
        const urlObj = new URL(rawInput);
        const pathParts = urlObj.pathname.split('/');
        roomId = pathParts[pathParts.length - 1] || pathParts[pathParts.length - 2];
        hash = urlObj.hash;
      }
    } catch (e) {
      console.warn("Input is not a URL, treating as Room ID");
    }

    if (roomId) {
      navigate(`/room/${roomId}${hash}`);
    } else {
      showToast("Invalid Room ID or Link", "error");
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-50 flex flex-col items-center justify-center p-4 sm:p-8 relative overflow-hidden font-sans transition-colors duration-300">
      
      {/* Theme Toggle Button */}
      <div className="absolute top-6 right-6 z-20">
        <button
          onClick={toggleTheme}
          className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 shadow-md hover:bg-zinc-100 dark:hover:bg-zinc-850 active:scale-95 transition-all cursor-pointer"
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        >
          {theme === 'dark' ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5 text-indigo-600" />}
        </button>
      </div>

      {/* Background Decorators */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-3xl h-[500px] bg-emerald-500/10 dark:bg-emerald-500/20 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-0 right-0 w-96 h-96 bg-blue-600/5 dark:bg-blue-600/10 blur-[100px] rounded-full pointer-events-none" />
      
      <div className="w-full max-w-5xl relative z-10">
        
        {/* Header Section */}
        <div className="text-center mb-12 animate-fade-in">
          <div className="flex justify-center items-center gap-3 mb-4">
            <div className="p-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-lg">
              <Shield className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
            </div>
            <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-emerald-600 dark:from-emerald-400 to-blue-600 dark:to-blue-500">
              NexCrypt
            </h1>
          </div>
          <p className="text-zinc-600 dark:text-zinc-400 text-lg md:text-xl max-w-2xl mx-auto font-medium">
            Secure, ephemeral spaces for E2EE real-time conversations.
          </p>
        </div>

        {/* Main Content Grid */}
        <div className="grid md:grid-cols-2 gap-6 lg:gap-8">
          
          {/* Create Room Card */}
          <div className="bg-white/80 dark:bg-zinc-900/50 backdrop-blur-xl border border-zinc-200/80 dark:border-zinc-800/50 rounded-3xl p-6 sm:p-8 shadow-2xl transition-all duration-300 hover:border-emerald-500/30 hover:shadow-emerald-500/10">
            <div className="flex items-center gap-3 mb-8">
              <div className="p-2.5 bg-emerald-500/10 rounded-lg">
                <Sparkles className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
              </div>
              <h2 className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">Create a Room</h2>
            </div>
            
            <form onSubmit={handleCreateRoom} className="space-y-6">
              
              {/* Optional Room Name */}
              <div className="space-y-2">
                <label className="text-sm font-semibold text-zinc-700 dark:text-zinc-300 ml-1 block">Room Name (Optional)</label>
                <input
                  type="text"
                  name="roomName"
                  value={createRoom.roomName}
                  onChange={(e) => dispatch(setCreateRoomField({ field: 'roomName', value: e.target.value }))}
                  className="w-full bg-zinc-100/80 dark:bg-zinc-950/50 border border-zinc-200 dark:border-zinc-800 rounded-xl py-3.5 px-4 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50 transition-all shadow-inner"
                  placeholder="e.g. Secure Meeting Sync"
                />
              </div>

              {/* Max Capacity Slider */}
              <div className="space-y-3">
                <div className="flex justify-between items-center px-1">
                  <label className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">Max Capacity</label>
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                    {createRoom.maxCapacity || 10} Persons
                  </span>
                </div>
                <div className="flex items-center gap-2 bg-zinc-100/80 dark:bg-zinc-950/50 border border-zinc-200 dark:border-zinc-800 rounded-xl p-1.5 focus-within:ring-2 focus-within:ring-emerald-500/50 focus-within:border-emerald-500/50 transition-all">
                  <button
                    type="button"
                    onClick={decrementCapacity}
                    disabled={parseInt(createRoom.maxCapacity) <= 2}
                    className="w-10 h-10 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-850 disabled:opacity-30 disabled:hover:bg-transparent text-zinc-700 dark:text-zinc-300 hover:text-emerald-600 dark:hover:text-emerald-400 rounded-lg flex items-center justify-center transition-all select-none active:scale-95 cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    type="number"
                    name="maxCapacity"
                    value={createRoom.maxCapacity}
                    onChange={handleCapacityChange}
                    min="2"
                    max="100"
                    className="flex-1 bg-transparent text-center text-lg font-bold text-zinc-800 dark:text-zinc-100 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={incrementCapacity}
                    disabled={parseInt(createRoom.maxCapacity) >= 100}
                    className="w-10 h-10 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-850 disabled:opacity-30 disabled:hover:bg-transparent text-zinc-700 dark:text-zinc-300 hover:text-emerald-600 dark:hover:text-emerald-400 rounded-lg flex items-center justify-center transition-all select-none active:scale-95 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                <div className="px-1">
                  <input
                    type="range"
                    min="2"
                    max="100"
                    value={createRoom.maxCapacity || 10}
                    onChange={handleCapacityChange}
                    className="w-full h-1 bg-zinc-200 dark:bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-emerald-500 dark:accent-emerald-400 focus:outline-none transition-colors"
                    style={{
                      background: `linear-gradient(to right, #10b981 0%, #10b981 ${((parseInt(createRoom.maxCapacity) || 10) - 2) / 98 * 100}%, #e4e4e7 ${((parseInt(createRoom.maxCapacity) || 10) - 2) / 98 * 100}%, #e4e4e7 100%)`
                    }}
                  />
                </div>
              </div>

              {/* Expiry Range Slider */}
              <div className="space-y-3">
                <div className="flex justify-between items-center px-1">
                  <label className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">Expiry Time</label>
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                    {createRoom.expiryTime || 60} Minutes
                  </span>
                </div>
                <div className="flex items-center gap-2 bg-zinc-100/80 dark:bg-zinc-950/50 border border-zinc-200 dark:border-zinc-800 rounded-xl p-1.5 focus-within:ring-2 focus-within:ring-emerald-500/50 focus-within:border-emerald-500/50 transition-all">
                  <button
                    type="button"
                    onClick={decrementExpiry}
                    disabled={parseInt(createRoom.expiryTime) <= 1}
                    className="w-10 h-10 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-850 disabled:opacity-30 disabled:hover:bg-transparent text-zinc-700 dark:text-zinc-300 hover:text-emerald-600 dark:hover:text-emerald-400 rounded-lg flex items-center justify-center transition-all select-none active:scale-95 cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    type="number"
                    name="expiryTime"
                    value={createRoom.expiryTime}
                    onChange={handleExpiryChange}
                    min="1"
                    max="1440"
                    className="flex-1 bg-transparent text-center text-lg font-bold text-zinc-800 dark:text-zinc-100 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={incrementExpiry}
                    disabled={parseInt(createRoom.expiryTime) >= 1440}
                    className="w-10 h-10 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-850 disabled:opacity-30 disabled:hover:bg-transparent text-zinc-700 dark:text-zinc-300 hover:text-emerald-600 dark:hover:text-emerald-400 rounded-lg flex items-center justify-center transition-all select-none active:scale-95 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                <div className="px-1">
                  <input
                    type="range"
                    min="1"
                    max="1440"
                    step="1"
                    value={createRoom.expiryTime || 60}
                    onChange={handleExpiryChange}
                    className="w-full h-1 bg-zinc-200 dark:bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-emerald-500 dark:accent-emerald-400 focus:outline-none transition-colors"
                    style={{
                      background: `linear-gradient(to right, #10b981 0%, #10b981 ${((parseInt(createRoom.expiryTime) || 60) - 1) / 1439 * 100}%, #e4e4e7 ${((parseInt(createRoom.expiryTime) || 60) - 1) / 1439 * 100}%, #e4e4e7 100%)`
                    }}
                  />
                </div>
              </div>

              {/* Password Protection */}
              <div className="space-y-2">
                <label className="text-sm font-semibold text-zinc-700 dark:text-zinc-300 ml-1 block">Password Protection (Optional)</label>
                <div className="relative flex-1 group">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <Lock className="w-5 h-5 text-zinc-400 dark:text-zinc-500 group-focus-within:text-emerald-500 transition-colors" />
                  </div>
                  <input
                    type="password"
                    name="password"
                    value={createRoom.password}
                    onChange={(e) => dispatch(setCreateRoomField({ field: 'password', value: e.target.value }))}
                    className="w-full bg-zinc-100/80 dark:bg-zinc-950/50 border border-zinc-200 dark:border-zinc-800 rounded-xl py-3.5 pl-12 pr-4 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50 transition-all shadow-inner"
                    placeholder="Leave blank for open access"
                  />
                </div>
              </div>

              {/* One-Time Invite Option */}
              <div className="flex items-start gap-3 bg-zinc-100/60 dark:bg-zinc-950/30 border border-zinc-200 dark:border-zinc-850 p-4 rounded-2xl">
                <input
                  type="checkbox"
                  id="isOneTime"
                  name="isOneTime"
                  checked={createRoom.isOneTime}
                  onChange={(e) => dispatch(setCreateRoomField({ field: 'isOneTime', value: e.target.checked }))}
                  className="w-5 h-5 accent-emerald-500 dark:accent-emerald-400 cursor-pointer rounded mt-0.5 shrink-0"
                />
                <div className="flex flex-col">
                  <label htmlFor="isOneTime" className="text-sm font-bold text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
                    One-Time Invite Only
                  </label>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Room automatically self-destructs the moment a participant leaves.
                  </span>
                </div>
              </div>

              {/* Email Invite List (Add Multiple Emails) */}
              <div className="space-y-2">
                <label className="text-sm font-semibold text-zinc-700 dark:text-zinc-300 ml-1 block">Send Invite Links to Emails</label>
                <div className="flex gap-2">
                  <div className="relative flex-1 group">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <Mail className="w-5 h-5 text-zinc-400 dark:text-zinc-500 group-focus-within:text-emerald-500 transition-colors" />
                    </div>
                    <input
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      className="w-full bg-zinc-100/80 dark:bg-zinc-950/50 border border-zinc-200 dark:border-zinc-800 rounded-xl py-3.5 pl-12 pr-4 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50 transition-all shadow-inner"
                      placeholder="friend@example.com"
                    />
                  </div>
                  <button 
                    type="button" 
                    onClick={handleAddEmail}
                    className="px-4 bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 rounded-xl flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-sm"
                  >
                    <Plus className="w-5 h-5" />
                  </button>
                </div>
                
                {/* Emails Tags display */}
                {emailsList.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-3 p-3 bg-zinc-100/50 dark:bg-zinc-950/30 rounded-xl border border-zinc-200 dark:border-zinc-800/40 max-h-32 overflow-y-auto">
                    {emailsList.map((email, idx) => (
                      <span key={idx} className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 bg-zinc-200 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-emerald-400 rounded-full">
                        <span>{email}</span>
                        <button type="button" onClick={() => handleRemoveEmail(email)} className="hover:text-red-500 transition-colors">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={isGenerating}
                className="w-full group relative flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-white font-bold py-4 px-8 rounded-xl transition-all duration-300 hover:shadow-[0_0_20px_rgba(16,185,129,0.4)] hover:-translate-y-0.5 active:translate-y-0 cursor-pointer shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isGenerating ? (
                  <>
                    <div className="w-5 h-5 border-2 border-t-transparent border-white rounded-full animate-spin"></div>
                    <span>Generating Room...</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-5 h-5" />
                    <span>Generate Room</span>
                  </>
                )}
              </button>
            </form>

            {createdRoomUrl && (
              <div className="mt-6 p-4 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 rounded-2xl animate-fade-in space-y-4 shadow-sm">
                <p className="text-sm text-emerald-700 dark:text-emerald-400 font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>Room Successfully Generated!</span>
                </p>
                
                <div className="flex flex-col md:flex-row gap-4 items-center">
                  
                  {/* Share info fields */}
                  <div className="flex-1 space-y-3 w-full">
                    {/* Copy Link Option */}
                    <div className="space-y-1">
                      <label className="text-[10px] text-zinc-500 dark:text-zinc-400 font-bold uppercase tracking-wider block">Invite Link</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={createdRoomUrl}
                          className="flex-1 bg-white dark:bg-zinc-950/50 border border-zinc-200 dark:border-emerald-500/20 rounded-lg py-2 px-3 text-zinc-800 dark:text-zinc-300 text-xs focus:outline-none truncate shadow-inner"
                        />
                        <button
                          onClick={handleCopyLink}
                          className="p-2 bg-emerald-500 hover:bg-emerald-450 dark:hover:bg-emerald-400 text-zinc-950 rounded-lg transition-colors flex items-center justify-center shrink-0 shadow active:scale-95"
                          title="Copy Link"
                        >
                          {isCopied ? <CheckCircle2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Copy ID Option */}
                    <div className="space-y-1">
                      <label className="text-[10px] text-zinc-500 dark:text-zinc-400 font-bold uppercase tracking-wider block">Room ID</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={createdRoomId}
                          className="flex-1 bg-white dark:bg-zinc-950/50 border border-zinc-200 dark:border-emerald-500/20 rounded-lg py-2 px-3 text-zinc-800 dark:text-zinc-300 text-xs focus:outline-none shadow-inner"
                        />
                        <button
                          onClick={handleCopyId}
                          className="p-2 bg-emerald-500 hover:bg-emerald-450 dark:hover:bg-emerald-400 text-zinc-950 rounded-lg transition-colors flex items-center justify-center shrink-0 shadow active:scale-95"
                          title="Copy Room ID"
                        >
                          {isIdCopied ? <CheckCircle2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* QR Code Option */}
                  <div className="flex flex-col items-center gap-1.5 p-3 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-850 rounded-2xl shrink-0 shadow-md">
                    <span className="text-[9px] text-zinc-500 dark:text-zinc-400 font-bold uppercase tracking-wider">Scan to Join</span>
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=110x110&margin=8&data=${encodeURIComponent(createdRoomUrl)}`}
                      alt="Scan to Join QR Code"
                      className="w-28 h-28 rounded-lg border border-zinc-150 dark:border-zinc-900 bg-white"
                    />
                    <button
                      type="button"
                      onClick={downloadQrCode}
                      disabled={isDownloadingQr}
                      className="mt-1.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 justify-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isDownloadingQr ? (
                        <div className="w-3 h-3 border border-t-transparent border-emerald-500 rounded-full animate-spin"></div>
                      ) : (
                        <Download className="w-3 h-3" />
                      )}
                      <span>Download QR</span>
                    </button>
                  </div>
                </div>

                {/* Direct Join Option */}
                <button
                  type="button"
                  onClick={() => {
                    const hash = createdRoomUrl.split('#')[1] || '';
                    navigate(`/room/${createdRoomId}#${hash}`);
                  }}
                  className="w-full mt-2 py-3 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-white dark:text-zinc-950 font-extrabold rounded-xl transition-all shadow-[0_0_15px_rgba(16,185,129,0.25)] flex items-center justify-center gap-2 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer text-sm"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Join Room Directly</span>
                </button>
              </div>
            )}
          </div>

          {/* Join Room Card */}
          <div className="bg-white/80 dark:bg-zinc-900/50 backdrop-blur-xl border border-zinc-200/80 dark:border-zinc-800/50 rounded-3xl p-6 sm:p-8 shadow-2xl transition-all duration-300 hover:border-blue-500/30 hover:shadow-blue-500/10 h-fit">
            <div className="flex items-center gap-3 mb-8">
              <div className="p-2.5 bg-blue-500/10 rounded-lg">
                <LogIn className="w-6 h-6 text-blue-600 dark:text-blue-400" />
              </div>
              <h2 className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">Join a Room</h2>
            </div>

            <form onSubmit={handleJoinRoom} className="space-y-6">
              <div className="space-y-2">
                <label className="text-sm font-semibold text-zinc-700 dark:text-zinc-300 ml-1 block">Room ID or Link</label>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <LinkIcon className="w-5 h-5 text-zinc-400 dark:text-zinc-500 group-focus-within:text-blue-500 transition-colors" />
                  </div>
                  <input
                    type="text"
                    name="roomIdOrLink"
                    value={joinRoom.roomIdOrLink}
                    onChange={handleJoinChange}
                    className="w-full bg-zinc-100/80 dark:bg-zinc-950/50 border border-zinc-200 dark:border-zinc-800 rounded-xl py-4 pl-12 pr-4 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50 transition-all shadow-inner text-lg font-medium"
                    placeholder="Paste link or code here..."
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full group relative flex items-center justify-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold py-4 px-8 rounded-xl transition-all duration-300 hover:shadow-[0_0_20px_rgba(59,130,246,0.4)] hover:-translate-y-0.5 active:translate-y-0 mt-4 cursor-pointer shadow-md"
              >
                <span>Join Session</span>
                <LogIn className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </button>
            </form>
            
            <div className="mt-8 p-4 rounded-xl bg-zinc-100/50 dark:bg-zinc-950/30 border border-zinc-200 dark:border-zinc-800/50 flex items-start gap-3 shadow-sm">
               <Shield className="w-5 h-5 text-zinc-500 dark:text-zinc-400 shrink-0 mt-0.5" />
               <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                 All rooms are ephemeral and end-to-end encrypted. No logs or messages are stored on our servers after the room expires.
               </p>
            </div>
          </div>

        </div>
      </div>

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

    </div>
  );
};

export default Lobby;
