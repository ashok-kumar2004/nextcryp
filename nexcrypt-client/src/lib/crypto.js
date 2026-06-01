// Web Crypto API helper for AES-GCM encryption/decryption

// Convert a hex string to a Uint8Array
function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substr(i, 2), 16);
  }
  return bytes;
}

// Convert a Uint8Array to a hex string
function bytesToHex(bytes) {
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

// Convert a string to an ArrayBuffer
function stringToBuffer(str) {
  return new TextEncoder().encode(str);
}

// Convert an ArrayBuffer to a string
function bufferToString(buf) {
  return new TextDecoder().decode(buf);
}

// Convert ArrayBuffer to Base64
function bufferToBase64(buf) {
  let binary = '';
  const bytes = new Uint8Array(buf);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

// Convert Base64 to ArrayBuffer
function base64ToBuffer(base64) {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

// Generate a random 256-bit AES key as hex
export function generateKey() {
  const keyBytes = window.crypto.getRandomValues(new Uint8Array(32));
  return bytesToHex(keyBytes);
}

// Import raw hex key to Web Crypto API CryptoKey
async function importKey(hexKey) {
  const keyBytes = hexToBytes(hexKey);
  return await window.crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypt text using AES-GCM
 * @param {string} text 
 * @param {string} hexKey 
 * @returns {Promise<{ ciphertext: string, iv: string }>}
 */
export async function encryptText(text, hexKey) {
  const key = await importKey(hexKey);
  const iv = window.crypto.getRandomValues(new Uint8Array(12)); // 12 bytes IV is standard for AES-GCM
  const plainBytes = stringToBuffer(text);
  
  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plainBytes
  );

  return {
    ciphertext: bufferToBase64(cipherBuffer),
    iv: bufferToBase64(iv.buffer)
  };
}

/**
 * Decrypt text using AES-GCM
 * @param {string} ciphertextBase64 
 * @param {string} ivBase64 
 * @param {string} hexKey 
 * @returns {Promise<string>}
 */
export async function decryptText(ciphertextBase64, ivBase64, hexKey) {
  try {
    const key = await importKey(hexKey);
    const iv = new Uint8Array(base64ToBuffer(ivBase64));
    const cipherBytes = base64ToBuffer(ciphertextBase64);

    const decryptedBuffer = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      cipherBytes
    );

    return bufferToString(decryptedBuffer);
  } catch (error) {
    console.error('Decryption failed:', error);
    return '[Decryption Error: Key mismatch or tampered message]';
  }
}

/**
 * Encrypt file array buffer using AES-GCM
 * @param {ArrayBuffer} arrayBuffer 
 * @param {string} hexKey 
 * @returns {Promise<{ ciphertext: string, iv: string }>}
 */
export async function encryptBuffer(arrayBuffer, hexKey) {
  const key = await importKey(hexKey);
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  
  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    arrayBuffer
  );

  return {
    ciphertext: bufferToBase64(cipherBuffer),
    iv: bufferToBase64(iv.buffer)
  };
}

/**
 * Decrypt file base64 data to ArrayBuffer
 * @param {string} ciphertextBase64 
 * @param {string} ivBase64 
 * @param {string} hexKey 
 * @returns {Promise<ArrayBuffer>}
 */
export async function decryptBuffer(ciphertextBase64, ivBase64, hexKey) {
  const key = await importKey(hexKey);
  const iv = new Uint8Array(base64ToBuffer(ivBase64));
  const cipherBytes = base64ToBuffer(ciphertextBase64);

  return await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    cipherBytes
  );
}

/**
 * Generate an ephemeral RSA-OAEP key pair for key exchange
 */
export async function generateRsaKeyPair() {
  return await window.crypto.subtle.generateKey(
    {
      name: "RSA-OAEP",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256"
    },
    true,
    ["encrypt", "decrypt"]
  );
}

/**
 * Export RSA public key to JWK format
 */
export async function exportRsaPublicKey(publicKey) {
  return await window.crypto.subtle.exportKey("jwk", publicKey);
}

/**
 * Import RSA public key from JWK format
 */
export async function importRsaPublicKey(jwk) {
  return await window.crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSA-OAEP", hash: "SHA-256" },
    false,
    ["encrypt"]
  );
}

/**
 * Encrypt room key using imported RSA public key
 */
export async function encryptWithRsa(rsaPublicKey, plainText) {
  const enc = new TextEncoder();
  const encryptedBuffer = await window.crypto.subtle.encrypt(
    { name: "RSA-OAEP" },
    rsaPublicKey,
    enc.encode(plainText)
  );
  return bufferToBase64(encryptedBuffer);
}

/**
 * Decrypt room key using RSA private key
 */
export async function decryptWithRsa(rsaPrivateKey, cipherTextBase64) {
  const cipherBuffer = base64ToBuffer(cipherTextBase64);
  const decryptedBuffer = await window.crypto.subtle.decrypt(
    { name: "RSA-OAEP" },
    rsaPrivateKey,
    cipherBuffer
  );
  return bufferToString(decryptedBuffer);
}
