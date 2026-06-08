import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { v4 as uuidv4 } from 'uuid';
import nodemailer from 'nodemailer';
import { setRoomData, getRoomData, getRoomTTL, deleteRoomData } from './lib/redis.js';

const app = express();
const server = createServer(app);

// In-memory tracker of active participants
const roomParticipants = {};
const roomVideoParticipants = {};

// Helper to parse allowed origins
const getAllowedOrigins = () => {
  const urlEnv = process.env.FRONTEND_URL;
  if (!urlEnv) return ['http://localhost:5173'];
  return urlEnv.split(',').map(url => url.trim());
};

const getPrimaryFrontendUrl = () => {
  const allowed = getAllowedOrigins();
  return allowed[0] === '*' ? 'http://localhost:5173' : allowed[0];
};

// Check if origin matches allowed patterns
const isOriginAllowed = (origin) => {
  if (!origin) return true;
  const allowed = getAllowedOrigins();
  if (allowed.includes('*') || allowed.includes(origin)) return true;
  
  // Allow all Vercel deployment preview links for this project
  try {
    const url = new URL(origin);
    if (url.hostname.endsWith('.vercel.app') && url.hostname.includes('nextcryp')) {
      return true;
    }
  } catch (e) {
    // Ignore invalid URLs
  }
  
  return false;
};

// CORS configuration to allow Vite frontend to connect
app.use(cors({
  origin: (origin, callback) => {
    if (isOriginAllowed(origin)) {
      callback(null, true);
    } else {
      callback(null, false);
    }
  },
  methods: ['GET', 'POST']
}));
app.use(express.json());

// ----------------------
// REST API ROUTES
// ----------------------

// 1. Create Room
app.post('/api/rooms', async (req, res) => {
  try {
    const { name, description, creator, expiry, capacity, isOneTime, password } = req.body;

    if (!name || !expiry || !capacity || !creator) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const expiryMinutes = parseInt(expiry);
    const maxCapacity = parseInt(capacity);

    if (isNaN(expiryMinutes) || expiryMinutes <= 0) {
      return res.status(400).json({ error: 'Invalid expiry time' });
    }
    if (isNaN(maxCapacity) || maxCapacity < 2) {
      return res.status(400).json({ error: 'Invalid capacity' });
    }

    const roomId = uuidv4();
    const creatorToken = uuidv4();
    const roomData = {
      id: roomId,
      name,
      description: description || '',
      creator,
      capacity: maxCapacity,
      expiryMinutes,
      isLocked: false,
      createdAt: Date.now(),
      creatorToken,
      participants: [],
      isOneTime: !!isOneTime,
      password: password || null
    };

    await setRoomData(roomId, roomData, roomData.expiryMinutes);
    res.json({ success: true, roomId, creatorToken, message: 'Room created successfully' });

  } catch (error) {
    console.error('Error creating room:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// 2. Get Room Data
app.get('/api/rooms/:id', async (req, res) => {
  try {
    const roomId = req.params.id;
    const roomData = await getRoomData(roomId);
    
    if (!roomData) {
      return res.status(404).json({ error: 'Room expired or not found' });
    }

    const ttl = await getRoomTTL(roomId);
    const activeParticipants = roomParticipants[roomId] ? Object.values(roomParticipants[roomId]).map(p => p.name) : [];
    
    // Sanitize room data to omit the password from the client response
    const sanitizedRoom = {
      id: roomData.id,
      name: roomData.name,
      description: roomData.description,
      creator: roomData.creator,
      capacity: roomData.capacity,
      expiryMinutes: roomData.expiryMinutes,
      isLocked: roomData.isLocked,
      createdAt: roomData.createdAt,
      hasPassword: !!roomData.password,
      isOneTime: !!roomData.isOneTime
    };

    res.json({ 
      roomData: sanitizedRoom, 
      ttl: ttl || (roomData.expiryMinutes * 60),
      activeParticipants
    });
  } catch (error) {
    console.error('Error getting room:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// 2.5 Verify Password for Password-Protected Room
app.post('/api/rooms/:id/verify', async (req, res) => {
  try {
    const roomId = req.params.id;
    const { password } = req.body;
    const roomData = await getRoomData(roomId);
    
    if (!roomData) {
      return res.status(404).json({ error: 'Room not found or expired' });
    }
    
    if (!roomData.password) {
      return res.json({ success: true, message: 'No password required' });
    }
    
    if (roomData.password === password) {
      return res.json({ success: true, message: 'Password verified' });
    } else {
      return res.status(401).json({ error: 'Incorrect password' });
    }
  } catch (error) {
    console.error('Error verifying room password:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// 3. Send Email Invite
app.post('/api/email', async (req, res) => {
  try {
    const { emails, roomId, appUrl } = req.body;

    if (!emails || !roomId) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const roomData = await getRoomData(roomId);
    if (!roomData) {
      return res.status(404).json({ error: 'Room not found or has expired' });
    }

    const isGmail = process.env.SMTP_HOST && process.env.SMTP_HOST.includes('gmail.com');
    const transporter = nodemailer.createTransport(
      isGmail 
      ? {
          service: 'gmail',
          auth: {
            user: process.env.SMTP_USER, 
            pass: process.env.SMTP_PASS, 
          }
        }
      : {
          host: process.env.SMTP_HOST || 'smtp.ethereal.email',
          port: parseInt(process.env.SMTP_PORT || '587'),
          secure: process.env.SMTP_PORT === '465',
          auth: {
            user: process.env.SMTP_USER, 
            pass: process.env.SMTP_PASS, 
          },
        }
    );

    if (!process.env.SMTP_USER) {
      const testAccount = await nodemailer.createTestAccount();
      transporter.options.auth = { user: testAccount.user, pass: testAccount.pass };
      console.log('Using test email account:', testAccount.user);
    }

    const emailList = emails.split(',').map(e => e.trim()).filter(e => e);
    const roomUrl = appUrl ? appUrl : `${getPrimaryFrontendUrl()}/room/${roomId}`;

    const hasPassword = !!roomData.password;
    const roomPasswordText = hasPassword ? `\nRoom Password: ${roomData.password}` : '';
    const roomPasswordHtml = hasPassword ? `
      <p style="margin: 5px 0; color: #ff9900;"><strong>[ROOM_PASSWORD]:</strong> ${roomData.password}</p>
    ` : '';

    const info = await transporter.sendMail({
      from: `"NexCrypt Secure Rooms" <${process.env.SMTP_USER || 'noreply@nexcrypt.app'}>`,
      to: emailList,
      subject: `[ENCRYPTED_MESSAGE] Invitation to Secure Session: ${roomData.name}`,
      text: `[SECURE_CHANNEL_INITIATED]\n\nYou have been invited to a secure, temporary communication session.\n\nRoom Name: ${roomData.name}\nExpiry: ${roomData.expiryMinutes} minutes${roomPasswordText}\nJoin Link: ${roomUrl}\n\n[WARNING: This room will self-destruct after expiry.]`,
      html: `
        <div style="font-family: 'Courier New', Courier, monospace; max-width: 600px; margin: 0 auto; padding: 25px; background-color: #000000; color: #00ff00; border: 1px solid #333; border-radius: 4px;">
          <h2 style="color: #00ff00; border-bottom: 1px solid #00ff00; padding-bottom: 10px; font-weight: normal;">&gt; SECURE_CHANNEL_INITIATED_</h2>
          <p style="margin-top: 20px;">An encrypted communication channel has been established for you.</p>
          <div style="background-color: #0a0a0a; border: 1px dashed #00ff00; padding: 15px; margin: 20px 0;">
            <p style="margin: 5px 0;"><strong>[TARGET_ROOM]:</strong> ${roomData.name}</p>
            <p style="margin: 5px 0;"><strong>[TTL_MINUTES]:</strong> ${roomData.expiryMinutes}</p>
            <p style="margin: 5px 0;"><strong>[STATUS]:</strong> AWAITING_CONNECTION</p>
            ${roomPasswordHtml}
          </div>
          <p>Click the link below to decrypt and join the session:</p>
          <div style="margin: 30px 0; text-align: center;">
            <a href="${roomUrl}" style="display: inline-block; background-color: #00ff00; color: #000000; padding: 14px 28px; text-decoration: none; font-weight: bold; font-size: 16px;">[ INITIALIZE CONNECTION ]</a>
          </div>
          <div style="margin: 25px 0; text-align: center;">
            <p style="font-size: 11px; color: #00ff00; margin-bottom: 10px;">&gt; SCAN_QR_TO_JOIN_SECURELY:</p>
            <img src="https://api.qrserver.com/v1/create-qr-code/?size=150x150&margin=8&data=${encodeURIComponent(roomUrl)}" alt="Scan to Join QR Code" style="border: 4px solid #00ff00; border-radius: 4px; background-color: #ffffff; display: inline-block;" />
          </div>
          <p style="font-size: 11px; color: #555;">> SYSTEM_WARNING: This room and all its data will self-destruct upon expiration. No logs will remain.</p>
        </div>
      `,
    });

    console.log('Message sent: %s', info.messageId);
    if (!process.env.SMTP_USER) console.log('Preview URL: %s', nodemailer.getTestMessageUrl(info));

    res.json({ success: true, message: 'Invitations sent successfully' });
  } catch (error) {
    console.error('Email sending error:', error);
    res.status(500).json({ error: `Server Email Error: ${error.message}` });
  }
});


// ----------------------
// SOCKET.IO REAL-TIME
// ----------------------

const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
    methods: ["GET", "POST"]
  }
});

// roomParticipants is defined at the top of the file

io.on('connection', (socket) => {
  console.log(`Socket connected: ${socket.id}`);

  socket.on('join-room', async ({ roomId, participantName, creatorToken }) => {
    try {
      const room = await getRoomData(roomId);
      if (!room) {
        socket.emit('room-error', 'Room not found or expired');
        return;
      }

      if (room.isLocked && room.creatorToken !== creatorToken) {
        socket.emit('room-error', 'This room is locked by the creator.');
        return;
      }

      const activeCount = roomParticipants[roomId] ? Object.keys(roomParticipants[roomId]).length : 0;
      if (activeCount >= room.capacity) {
        socket.emit('room-full', { capacity: room.capacity });
        return;
      }

      socket.join(roomId);
      
      if (!roomParticipants[roomId]) roomParticipants[roomId] = {};
      
      roomParticipants[roomId][socket.id] = {
        name: participantName,
        joinedAt: Date.now()
      };

      socket.to(roomId).emit('participant-joined', { id: socket.id, name: participantName });
      io.to(socket.id).emit('room-participants', roomParticipants[roomId]);

      // Sync room expiry immediately on join
      const ttl = await getRoomTTL(roomId);
      if (ttl !== null && ttl !== undefined) {
        socket.emit('expiry-sync', { ttl });
      }
    } catch (err) {
      console.error(err);
      socket.emit('room-error', 'Server error joining room');
    }
  });

  socket.on('send-message', (data) => {
    socket.to(data.roomId).emit('receive-message', data);
  });

  socket.on('file-meta', (data) => {
    socket.to(data.roomId).emit('receive-file-meta', data);
  });

  socket.on('file-chunk', (data) => {
    socket.to(data.roomId).emit('receive-file-chunk', data);
  });

  socket.on('delete-message', (data) => {
    socket.to(data.roomId).emit('message-deleted', data);
  });

  socket.on('request-room-key', (data) => {
    socket.to(data.roomId).emit('request-room-key', {
      requesterId: socket.id,
      publicKey: data.publicKey
    });
  });

  socket.on('share-room-key', (data) => {
    io.to(data.to).emit('receive-room-key', {
      encryptedKey: data.encryptedKey
    });
  });

  socket.on('typing', ({ roomId, name, isTyping }) => {
    socket.to(roomId).emit('typing-indicator', { id: socket.id, name, isTyping });
  });

  socket.on('send-reaction', ({ roomId, messageId, reaction, senderName }) => {
    socket.to(roomId).emit('receive-reaction', { messageId, reaction, senderName });
  });

  socket.on('mark-read', ({ roomId, messageId, readerId }) => {
    socket.to(roomId).emit('message-read', { messageId, readerId });
  });

  socket.on('destroy-room', async ({ roomId, creatorToken }) => {
    try {
      const room = await getRoomData(roomId);
      if (room && room.creatorToken === creatorToken) {
        await deleteRoomData(roomId);
        io.to(roomId).emit('room-destroyed');
      } else {
        socket.emit('room-error', 'Unauthorized: Only the room creator can self-destruct this session.');
      }
    } catch (err) {
      console.error(err);
    }
  });

  socket.on('toggle-lock-room', async ({ roomId, creatorToken }) => {
    try {
      const room = await getRoomData(roomId);
      if (room && room.creatorToken === creatorToken) {
        room.isLocked = !room.isLocked;
        const ttl = await getRoomTTL(roomId);
        const expiryMinutes = ttl ? Math.ceil(ttl / 60) : room.expiryMinutes;
        await setRoomData(roomId, room, expiryMinutes);
        io.to(roomId).emit('room-lock-toggled', { isLocked: room.isLocked });
      } else {
        socket.emit('room-error', 'Unauthorized: Only the room creator can lock/unlock this session.');
      }
    } catch (err) {
      console.error(err);
    }
  });

  // WebRTC Video Conferencing Signaling
  socket.on('join-video', ({ roomId, participantName, mediaState }) => {
    try {
      if (!roomVideoParticipants[roomId]) roomVideoParticipants[roomId] = {};
      
      roomVideoParticipants[roomId][socket.id] = {
        id: socket.id,
        name: participantName,
        mediaState: mediaState || { isMuted: false, isCameraOff: false, isScreenSharing: false }
      };

      console.log(`[WebRTC] Socket ${socket.id} (${participantName}) joined video in room ${roomId}`);

      // Get list of other participants currently in the video call
      const otherPeers = Object.values(roomVideoParticipants[roomId]).filter(p => p.id !== socket.id);
      
      // Send list to joining user
      socket.emit('video-participants-list', otherPeers);
      
      // Notify other users that this participant joined the video call
      socket.to(roomId).emit('video-participant-joined', {
        id: socket.id,
        name: participantName,
        mediaState: mediaState || { isMuted: false, isCameraOff: false, isScreenSharing: false }
      });
    } catch (err) {
      console.error('Error joining WebRTC video call:', err);
    }
  });

  socket.on('video-signal', ({ to, signal }) => {
    // Relay SDP / ICE candidate to the specific peer
    console.log(`[WebRTC] Relaying signal from ${socket.id} to ${to}. Has SDP: ${!!signal.sdp}, Has Candidate: ${!!signal.candidate}`);
    io.to(to).emit('video-signal', { from: socket.id, signal });
  });

  socket.on('video-media-state', ({ roomId, mediaState }) => {
    try {
      if (roomVideoParticipants[roomId] && roomVideoParticipants[roomId][socket.id]) {
        roomVideoParticipants[roomId][socket.id].mediaState = mediaState;
        socket.to(roomId).emit('video-media-state', {
          from: socket.id,
          mediaState
        });
      }
    } catch (err) {
      console.error('Error updating media state:', err);
    }
  });

  socket.on('leave-video', ({ roomId }) => {
    try {
      if (roomVideoParticipants[roomId] && roomVideoParticipants[roomId][socket.id]) {
        delete roomVideoParticipants[roomId][socket.id];
        console.log(`[WebRTC] Socket ${socket.id} left video in room ${roomId}`);
        socket.to(roomId).emit('video-participant-left', { id: socket.id });
        if (Object.keys(roomVideoParticipants[roomId]).length === 0) {
          delete roomVideoParticipants[roomId];
        }
      }
    } catch (err) {
      console.error('Error leaving WebRTC video call:', err);
    }
  });

  socket.on('disconnect', async () => {
    console.log(`Socket disconnected: ${socket.id}`);
    for (const roomId in roomParticipants) {
      if (roomParticipants[roomId][socket.id]) {
        const participant = roomParticipants[roomId][socket.id];
        delete roomParticipants[roomId][socket.id];
        
        socket.to(roomId).emit('participant-left', { id: socket.id, name: participant.name });
        
        // Auto-delete the room if it's a one-time room and a guest leaves
        try {
          const room = await getRoomData(roomId);
          if (room && room.isOneTime) {
            await deleteRoomData(roomId);
            io.to(roomId).emit('room-destroyed');
            console.log(`[One-Time] Room ${roomId} destroyed on participant disconnect.`);
          }
        } catch (err) {
          console.error('Error handling one-time room deletion on disconnect:', err);
        }

        if (Object.keys(roomParticipants[roomId]).length === 0) {
          delete roomParticipants[roomId];
        }
        break;
      }
    }

    // Clean up WebRTC video call participants
    for (const roomId in roomVideoParticipants) {
      if (roomVideoParticipants[roomId][socket.id]) {
        delete roomVideoParticipants[roomId][socket.id];
        socket.to(roomId).emit('video-participant-left', { id: socket.id });
        if (Object.keys(roomVideoParticipants[roomId]).length === 0) {
          delete roomVideoParticipants[roomId];
        }
      }
    }
  });
});

// Periodic Room Expiry Synchronization
setInterval(async () => {
  for (const roomId in roomParticipants) {
    try {
      const ttl = await getRoomTTL(roomId);
      if (ttl !== null && ttl !== undefined) {
        io.to(roomId).emit('expiry-sync', { ttl });
      }
    } catch (err) {
      console.error(`Error syncing TTL for room ${roomId}:`, err);
    }
  }
}, 5000);


const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`> Backend server running on http://localhost:${PORT}`);
});
