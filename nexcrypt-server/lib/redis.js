import Redis from 'ioredis';
import { URL } from 'url';

// Singleton for Redis client
let redisClient = null;

// In-Memory Fallback using Node.js Map
const memoryStore = new Map();
// Store timeouts to allow clearing if needed (though not strictly necessary to clear unless deleting early)
const timeoutStore = new Map();

export function getRedis() {
  if (process.env.REDIS_URL) {
    if (!redisClient) {
      const url = process.env.REDIS_URL.trim();
      const options = {};
      
      if (url.startsWith('rediss://')) {
        try {
          const parsed = new URL(url);
          options.tls = {
            servername: parsed.hostname,
            rejectUnauthorized: false
          };
        } catch (e) {
          console.error('[Redis] Failed to parse REDIS_URL for TLS SNI options:', e.message);
        }
      }
      
      redisClient = new Redis(url, options);
      
      redisClient.on('connect', () => {
        console.log('[Redis] Connected to Redis successfully');
      });
      
      redisClient.on('error', (err) => {
        console.error('[Redis] Redis error:', err.message);
      });
    }
    return redisClient;
  }
  return null;
}

export async function setRoomData(roomId, data, expiryMinutes) {
  const redis = getRedis();
  const expirySeconds = parseInt(expiryMinutes) * 60;
  
  if (redis) {
    await redis.set(`room:${roomId}`, JSON.stringify(data), 'EX', expirySeconds);
  } else {
    // In-memory map fallback
    const key = `room:${roomId}`;
    memoryStore.set(key, {
      data,
      expiresAt: Date.now() + (expirySeconds * 1000)
    });

    // Active TTL using setTimeout
    const timeoutId = setTimeout(() => {
      memoryStore.delete(key);
      timeoutStore.delete(key);
      console.log(`[TTL] Room ${roomId} completely wiped from memory.`);
    }, expirySeconds * 1000);

    timeoutStore.set(key, timeoutId);
  }
}

export async function getRoomData(roomId) {
  const redis = getRedis();
  
  if (redis) {
    const dataStr = await redis.get(`room:${roomId}`);
    if (!dataStr) return null;
    try {
      return JSON.parse(dataStr);
    } catch (e) {
      return null;
    }
  } else {
    const key = `room:${roomId}`;
    const entry = memoryStore.get(key);
    
    if (!entry) return null;
    
    // Check if expired just in case setTimeout hasn't fired yet
    if (Date.now() > entry.expiresAt) {
      memoryStore.delete(key);
      return null;
    }
    
    return entry.data;
  }
}

export async function getRoomTTL(roomId) {
  const redis = getRedis();
  if (redis) {
    const ttl = await redis.ttl(`room:${roomId}`);
    return ttl > 0 ? ttl : null;
  }
  
  // In-memory fallback TTL logic
  const key = `room:${roomId}`;
  const entry = memoryStore.get(key);
  if (!entry) return null;
  
  const remaining = Math.floor((entry.expiresAt - Date.now()) / 1000);
  if (remaining <= 0) {
    memoryStore.delete(key);
    return null;
  }
  return remaining;
}

export async function deleteRoomData(roomId) {
  const redis = getRedis();
  const key = `room:${roomId}`;
  if (redis) {
    await redis.del(key);
  } else {
    memoryStore.delete(key);
    const timeoutId = timeoutStore.get(key);
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutStore.delete(key);
    }
  }
}
