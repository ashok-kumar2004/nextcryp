<div align="center">
  <h1>🛡️ NexCrypt</h1>
  <p><i>Premium, End-to-End Encrypted (E2EE), Ephemeral Real-Time Communication Platform</i></p>

  <!-- Badges -->
  <p>
    <img src="https://img.shields.io/badge/react-%2320232a.svg?style=for-the-badge&logo=react&logoColor=%2361DAFB" alt="React" />
    <img src="https://img.shields.io/badge/node.js-6DA55F?style=for-the-badge&logo=node.js&logoColor=white" alt="NodeJS" />
    <img src="https://img.shields.io/badge/Socket.io-black?style=for-the-badge&logo=socket.io&badgeColor=010101" alt="Socket.io" />
    <img src="https://img.shields.io/badge/tailwindcss-%2338B2AC.svg?style=for-the-badge&logo=tailwind-css&logoColor=white" alt="TailwindCSS" />
    <img src="https://img.shields.io/badge/redis-%23DD0031.svg?style=for-the-badge&logo=redis&logoColor=white" alt="Redis" />
  </p>
</div>

---

## 📖 Overview

NexCrypt allows users to establish secure, self-destructing rooms for peer-to-peer (P2P) audio/video conferencing, screen sharing, and instant messaging without leaving any data footprints. 

Whether you need a confidential one-off meeting or a secure space to share sensitive files, NexCrypt ensures your communication remains entirely private.

---

## ✨ Key Features

- 🎥 **Real-Time Conferencing:** High-quality P2P audio and video calls.
- 🖥️ **Screen Sharing:** Seamlessly share your screen with participants.
- 💬 **Encrypted Chat & Media:** Send messages, emojis, and files with absolute privacy.
- ⏳ **Self-Destructing Rooms:** Rooms and all associated data are ephemeral and destroyed upon expiry.
- 💌 **Secure Invitations:** Invite users securely via email (SSL SMTP).
- 🎨 **Premium UI/UX:** Fluid, responsive glassmorphism dark theme.

---

## 🔒 Security Architecture

NexCrypt is built on a strict **"zero-trust"** security model. The server acts exclusively as an unprivileged signaling channel and coordinate mediator. 

### 1. Client-Side End-to-End Encryption (E2EE)
* **Encryption Standard**: All chat messages, emojis, and shared files/media are encrypted directly in the browser using the native **Web Crypto API** with **AES-GCM-256** (Galois/Counter Mode).
* **Cryptographic Keys**: Symmetric encryption keys are generated locally client-side and appended to the URL as a hash fragment (`#key`). Because URL hash fragments are never sent to the server in HTTP requests, **the server has zero knowledge of the decryption key**.
* **RSA Key Exchange Handshake**: If a user joins a room without the URL hash key, a cryptographic key exchange handshake is initiated. The new participant generates an ephemeral **RSA-OAEP-4096** key pair. The public key is transmitted to active peers, who encrypt the room's symmetric AES key with the public key and return it. The client decrypts it using their private key. No unencrypted keys ever traverse the network.

### 2. Secure Real-Time Media (DTLS-SRTP)
* **P2P Mesh Network**: Real-time voice, video, and screen sharing streams run on a direct Peer-to-Peer mesh network via WebRTC.
* **DTLS-SRTP**: WebRTC streams are encrypted at the transport layer using **DTLS** (Datagram Transport Layer Security) for key agreement and **SRTP** (Secure Real-time Transport Protocol) for audio/video stream encryption. This guarantees that media cannot be intercepted or modified in transit.

### 3. Vanishing Data Policy
* **Ephemeral Persistence**: Room metadata (name, description, expiry, capacity) is kept in **Upstash Redis** (or an in-memory fallback map) governed by strict active TTLs.
* **Self-Destruct Rooms**: Once the room timer expires (or when the last participant departs a "One-Time Invite" room), all server-side and client-side records are instantly wiped.
* **Zero Logging**: Chat message history and shared files are transmitted as transient chunks in memory and decrypted on-the-fly. No message logs, chat histories, files, or keys are ever committed to the server's disk.

---

## 🛠️ Technology Stack

### Frontend (Client)
* **Core**: React 19 (ESModules) & Vite
* **State Management**: Redux Toolkit
* **Real-time Connection**: Socket.io-Client (for WebRTC signaling)
* **Styling**: Tailwind CSS & Vanilla CSS
* **Icons**: Lucide React

### Backend (Server)
* **Runtime**: Node.js & Express
* **WebSockets**: Socket.io (coordinates peer handshakes, media toggles, and signaling)
* **Mail Delivery**: NodeMailer (SSL secure SMTP invitations)
* **Transient Storage**: ioredis (with TLS and SNI routing for Upstash)

---

## ⚙️ Environment Configuration

### Client Configuration (`nexcrypt-client/.env`)
Create a `.env` file in the `nexcrypt-client` directory:

```env
# Backend server URL (omit or leave blank in local dev to use Vite proxy configuration)
VITE_BACKEND_URL=

# STUN/TURN server configuration (defaults to openrelay community servers if omitted)
VITE_TURN_URL=turn:your-turn-provider.com:443
VITE_TURN_USERNAME=your-username
VITE_TURN_PASSWORD=your-password
```

### Server Configuration (`nexcrypt-server/.env`)
Create a `.env` file in the `nexcrypt-server` directory:

```env
# Server Port
PORT=3001

# Allowed Frontend Origins (CORS protection)
FRONTEND_URL=http://localhost:5173

# Redis URI (e.g. Upstash. Fallbacks to in-memory cache if omitted)
REDIS_URL=rediss://default:yourpassword@your-database.upstash.io:6379

# SMTP E-mail Settings for Email Invitations
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=yourusername@gmail.com
SMTP_PASS=your-google-app-password
```

---

## 🚀 How to Run Locally

### 1. Start the Server
Navigate to `nexcrypt-server`, install dependencies, and start the development server:
```bash
cd nexcrypt-server
npm install
npm run dev
```

### 2. Start the Client
Navigate to `nexcrypt-client`, install dependencies, and start the Vite dev server:
```bash
cd nexcrypt-client
npm install
npm run dev
```
Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## 🚢 Deployment Guide

1. **Frontend**: Build the static bundle (`npm run build`) and deploy the `dist/` directory to Vercel, Netlify, or similar platforms. Configure the environment variable `VITE_BACKEND_URL` to point to your live server.
2. **Backend**: Deploy the Node.js application to Render, Railway, or a VPS. Configure `FRONTEND_URL` to point to your live client URL, and supply your production `REDIS_URL` and `SMTP` variables.

---

## 🤝 Contributing

Contributions are always welcome! Feel free to open a pull request or an issue if you have any suggestions, bug reports, or feature requests.

1. Fork the Project
2. Create your Feature Branch (`git checkout -b feature/AmazingFeature`)
3. Commit your Changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the Branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

## 📝 License

Distributed under the MIT License. See `LICENSE` for more information.
