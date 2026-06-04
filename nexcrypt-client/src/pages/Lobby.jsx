import React from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Users, Clock, Mail, Link as LinkIcon, LogIn, Sparkles, Shield, Zap, Copy, CheckCircle2, X, Plus, Minus } from 'lucide-react';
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

  // Custom multi-email invite list state
  const [emailsList, setEmailsList] = React.useState([]);
  const [emailInput, setEmailInput] = React.useState('');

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
          name: 'Secure Chat Session',
          description: 'Ephemeral E2EE session',
          creator: 'Anonymous Creator',
          expiry: finalExpiry,
          capacity: finalCapacity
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

        // If emails list is populated, send email invites to all
        if (emailsList.length > 0) {
          const backendUrl = import.meta.env.VITE_BACKEND_URL || '';
          await fetch(`${backendUrl}/api/email`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              emails: emailsList.join(','),
              roomId: data.roomId,
              appUrl: roomUrl
            })
          });
        }
      }
    } catch (err) {
      console.error('Error generating room:', err);
      alert('Error creating secure room. Please try again.');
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
      alert("Invalid Room ID or Link");
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50 flex flex-col items-center justify-center p-4 sm:p-8 relative overflow-hidden font-sans">
      
      {/* Background Decorators */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-3xl h-[500px] bg-emerald-500/20 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-0 right-0 w-96 h-96 bg-blue-600/10 blur-[100px] rounded-full pointer-events-none" />
      
      <div className="w-full max-w-5xl relative z-10">
        
        {/* Header Section */}
        <div className="text-center mb-12 animate-fade-in">
          <div className="flex justify-center items-center gap-3 mb-4">
            <div className="p-3 bg-zinc-900 border border-zinc-800 rounded-xl shadow-2xl">
              <Shield className="w-8 h-8 text-emerald-400" />
            </div>
            <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-blue-500">
              NexCrypt
            </h1>
          </div>
          <p className="text-zinc-400 text-lg md:text-xl max-w-2xl mx-auto font-medium">
            Secure, ephemeral spaces for E2EE real-time conversations.
          </p>
        </div>

        {/* Main Content Grid */}
        <div className="grid md:grid-cols-2 gap-6 lg:gap-8">
          
          {/* Create Room Card */}
          <div className="bg-zinc-900/50 backdrop-blur-xl border border-zinc-800/50 rounded-3xl p-6 sm:p-8 shadow-2xl transition-all duration-300 hover:border-emerald-500/30 hover:shadow-emerald-500/10">
            <div className="flex items-center gap-3 mb-8">
              <div className="p-2.5 bg-emerald-500/10 rounded-lg">
                <Sparkles className="w-6 h-6 text-emerald-400" />
              </div>
              <h2 className="text-2xl font-bold text-zinc-100">Create a Room</h2>
            </div>
            
            <form onSubmit={handleCreateRoom} className="space-y-6">
              
              <div className="space-y-3">
                <div className="flex justify-between items-center px-1">
                  <label className="text-sm font-semibold text-zinc-300">Max Capacity</label>
                  <span className="text-xs font-bold text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                    {createRoom.maxCapacity || 10} Persons
                  </span>
                </div>
                <div className="flex items-center gap-2 bg-zinc-950/50 border border-zinc-800 rounded-xl p-1.5 focus-within:ring-2 focus-within:ring-emerald-500/50 focus-within:border-emerald-500/50 transition-all">
                  <button
                    type="button"
                    onClick={decrementCapacity}
                    disabled={parseInt(createRoom.maxCapacity) <= 2}
                    className="w-10 h-10 bg-zinc-900 border border-zinc-800 hover:border-zinc-700 disabled:opacity-30 disabled:hover:text-zinc-500 disabled:hover:border-zinc-800 hover:text-emerald-400 rounded-lg flex items-center justify-center transition-all select-none active:scale-95 cursor-pointer"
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
                    className="flex-1 bg-transparent text-center text-lg font-bold text-zinc-100 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={incrementCapacity}
                    disabled={parseInt(createRoom.maxCapacity) >= 100}
                    className="w-10 h-10 bg-zinc-900 border border-zinc-800 hover:border-zinc-700 disabled:opacity-30 disabled:hover:text-zinc-500 disabled:hover:border-zinc-800 hover:text-emerald-400 rounded-lg flex items-center justify-center transition-all select-none active:scale-95 cursor-pointer"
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
                    className="w-full h-1 bg-zinc-850 rounded-lg appearance-none cursor-pointer accent-emerald-400 focus:outline-none hover:accent-emerald-300 transition-colors"
                    style={{
                      background: `linear-gradient(to right, #10b981 0%, #10b981 ${((parseInt(createRoom.maxCapacity) || 10) - 2) / 98 * 100}%, #27272a ${((parseInt(createRoom.maxCapacity) || 10) - 2) / 98 * 100}%, #27272a 100%)`
                    }}
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex justify-between items-center px-1">
                  <label className="text-sm font-semibold text-zinc-300">Expiry Time</label>
                  <span className="text-xs font-bold text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                    {createRoom.expiryTime || 60} Minutes
                  </span>
                </div>
                <div className="flex items-center gap-2 bg-zinc-950/50 border border-zinc-800 rounded-xl p-1.5 focus-within:ring-2 focus-within:ring-emerald-500/50 focus-within:border-emerald-500/50 transition-all">
                  <button
                    type="button"
                    onClick={decrementExpiry}
                    disabled={parseInt(createRoom.expiryTime) <= 1}
                    className="w-10 h-10 bg-zinc-900 border border-zinc-800 hover:border-zinc-700 disabled:opacity-30 disabled:hover:text-zinc-500 disabled:hover:border-zinc-800 hover:text-emerald-400 rounded-lg flex items-center justify-center transition-all select-none active:scale-95 cursor-pointer"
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
                    className="flex-1 bg-transparent text-center text-lg font-bold text-zinc-100 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={incrementExpiry}
                    disabled={parseInt(createRoom.expiryTime) >= 1440}
                    className="w-10 h-10 bg-zinc-900 border border-zinc-800 hover:border-zinc-700 disabled:opacity-30 disabled:hover:text-zinc-500 disabled:hover:border-zinc-800 hover:text-emerald-400 rounded-lg flex items-center justify-center transition-all select-none active:scale-95 cursor-pointer"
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
                    className="w-full h-1 bg-zinc-850 rounded-lg appearance-none cursor-pointer accent-emerald-400 focus:outline-none hover:accent-emerald-300 transition-colors"
                    style={{
                      background: `linear-gradient(to right, #10b981 0%, #10b981 ${((parseInt(createRoom.expiryTime) || 60) - 1) / 1439 * 100}%, #27272a ${((parseInt(createRoom.expiryTime) || 60) - 1) / 1439 * 100}%, #27272a 100%)`
                    }}
                  />
                </div>
              </div>

              {/* Email Invite List (Add Multiple Emails) */}
              <div className="space-y-2">
                <label className="text-sm font-semibold text-zinc-300 ml-1 block">Send Invite Links to Emails</label>
                <div className="flex gap-2">
                  <div className="relative flex-1 group">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <Mail className="w-5 h-5 text-zinc-500 group-focus-within:text-emerald-400 transition-colors" />
                    </div>
                    <input
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      className="w-full bg-zinc-950/50 border border-zinc-800 rounded-xl py-3.5 pl-12 pr-4 text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50 transition-all shadow-inner"
                      placeholder="friend@example.com"
                    />
                  </div>
                  <button 
                    type="button" 
                    onClick={handleAddEmail}
                    className="px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 rounded-xl flex items-center justify-center transition-colors"
                  >
                    <Plus className="w-5 h-5" />
                  </button>
                </div>
                
                {/* Emails Tags display */}
                {emailsList.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-3 p-3 bg-zinc-950/30 rounded-xl border border-zinc-800/40 max-h-32 overflow-y-auto">
                    {emailsList.map((email, idx) => (
                      <span key={idx} className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 bg-zinc-800 border border-zinc-700 text-emerald-400 rounded-full">
                        <span>{email}</span>
                        <button type="button" onClick={() => handleRemoveEmail(email)} className="hover:text-red-400 transition-colors">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="w-full group relative flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-white font-bold py-4 px-8 rounded-xl transition-all duration-300 hover:shadow-[0_0_20px_rgba(16,185,129,0.4)] hover:-translate-y-0.5 active:translate-y-0"
              >
                <Zap className="w-5 h-5" />
                <span>Generate Room</span>
              </button>
            </form>

            {createdRoomUrl && (
              <div className="mt-6 p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl animate-fade-in space-y-4">
                <p className="text-sm text-emerald-400 font-bold">Room Successfully Generated!</p>
                
                {/* Copy Link Option */}
                <div className="space-y-1">
                  <label className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider block">Invite Link</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={createdRoomUrl}
                      className="flex-1 bg-zinc-950/50 border border-emerald-500/20 rounded-lg py-2 px-3 text-zinc-300 text-xs focus:outline-none truncate"
                    />
                    <button
                      onClick={handleCopyLink}
                      className="p-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 rounded-lg transition-colors flex items-center justify-center shrink-0"
                      title="Copy Link"
                    >
                      {isCopied ? <CheckCircle2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Copy ID Option */}
                <div className="space-y-1">
                  <label className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider block">Room ID</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={createdRoomId}
                      className="flex-1 bg-zinc-950/50 border border-emerald-500/20 rounded-lg py-2 px-3 text-zinc-300 text-xs focus:outline-none"
                    />
                    <button
                      onClick={handleCopyId}
                      className="p-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 rounded-lg transition-colors flex items-center justify-center shrink-0"
                      title="Copy Room ID"
                    >
                      {isIdCopied ? <CheckCircle2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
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
                  className="w-full mt-2 py-3 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-zinc-950 font-extrabold rounded-xl transition-all shadow-[0_0_15px_rgba(16,185,129,0.25)] flex items-center justify-center gap-2 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer text-sm"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Join Room Directly</span>
                </button>
              </div>
            )}
          </div>

          {/* Join Room Card */}
          <div className="bg-zinc-900/50 backdrop-blur-xl border border-zinc-800/50 rounded-3xl p-6 sm:p-8 shadow-2xl transition-all duration-300 hover:border-blue-500/30 hover:shadow-blue-500/10 h-fit">
            <div className="flex items-center gap-3 mb-8">
              <div className="p-2.5 bg-blue-500/10 rounded-lg">
                <LogIn className="w-6 h-6 text-blue-400" />
              </div>
              <h2 className="text-2xl font-bold text-zinc-100">Join a Room</h2>
            </div>

            <form onSubmit={handleJoinRoom} className="space-y-6">
              <div className="space-y-2">
                <label className="text-sm font-semibold text-zinc-300 ml-1 block">Room ID or Link</label>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <LinkIcon className="w-5 h-5 text-zinc-500 group-focus-within:text-blue-400 transition-colors" />
                  </div>
                  <input
                    type="text"
                    name="roomIdOrLink"
                    value={joinRoom.roomIdOrLink}
                    onChange={handleJoinChange}
                    className="w-full bg-zinc-950/50 border border-zinc-800 rounded-xl py-4 pl-12 pr-4 text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50 transition-all shadow-inner text-lg"
                    placeholder="Paste link or code here..."
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full group relative flex items-center justify-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold py-4 px-8 rounded-xl transition-all duration-300 hover:shadow-[0_0_20px_rgba(59,130,246,0.4)] hover:-translate-y-0.5 active:translate-y-0 mt-4"
              >
                <span>Join Session</span>
                <LogIn className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </button>
            </form>
            
            <div className="mt-8 p-4 rounded-xl bg-zinc-950/30 border border-zinc-800/50 flex items-start gap-3">
               <Shield className="w-5 h-5 text-zinc-400 shrink-0 mt-0.5" />
               <p className="text-sm text-zinc-400 leading-relaxed">
                 All rooms are ephemeral and end-to-end encrypted. No logs or messages are stored on our servers after the room expires.
               </p>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};

export default Lobby;
