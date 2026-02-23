import initSqlJs from 'sql.js';
import { openDB } from 'idb';
import { WorkoutSession, WorkoutTemplate, Exercise } from '../types';
import { EXERCISES as DEFAULT_EXERCISES, WORKOUT_TEMPLATES as DEFAULT_TEMPLATES } from '../constants';

// Singleton to hold the SQLite database instance
let dbInstance: any = null;
let dbPromise: Promise<any> | null = null;

// --- SECURITY SYSTEM: ENCRYPTION HELPERS ---
const KEY_STORAGE_NAME = 'titanlift_master_key';

// Generate or retrieve the master encryption key
async function getMasterKey(): Promise<CryptoKey> {
  const storedKey = localStorage.getItem(KEY_STORAGE_NAME);
  if (storedKey) {
    return window.crypto.subtle.importKey(
      "jwk",
      JSON.parse(storedKey),
      { name: "AES-GCM" },
      true,
      ["encrypt", "decrypt"]
    );
  } else {
    // Generate a new AES-GCM key
    const key = await window.crypto.subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      true,
      ["encrypt", "decrypt"]
    );
    const exported = await window.crypto.subtle.exportKey("jwk", key);
    localStorage.setItem(KEY_STORAGE_NAME, JSON.stringify(exported));
    return key;
  }
}

// Encrypt data before saving to IDB
async function encryptData(data: Uint8Array): Promise<Uint8Array> {
  try {
    const key = await getMasterKey();
    const iv = window.crypto.getRandomValues(new Uint8Array(12)); // Initialization Vector
    const encryptedBuffer = await window.crypto.subtle.encrypt(
      { name: "AES-GCM", iv: iv },
      key,
      data
    );
    
    // Combine IV and Encrypted Data: [IV (12 bytes)] + [Ciphertext]
    const result = new Uint8Array(iv.length + encryptedBuffer.byteLength);
    result.set(iv, 0);
    result.set(new Uint8Array(encryptedBuffer), iv.length);
    return result;
  } catch (e) {
    console.error("Encryption failed:", e);
    return data; // Fail-safe (though risky, prevents data loss in edge cases)
  }
}

// Decrypt data after loading from IDB
async function decryptData(data: Uint8Array): Promise<Uint8Array> {
  try {
    const key = await getMasterKey();
    // Extract IV
    const iv = data.slice(0, 12);
    // Extract Ciphertext
    const encryptedData = data.slice(12);
    
    const decryptedBuffer = await window.crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv },
      key,
      encryptedData
    );
    return new Uint8Array(decryptedBuffer);
  } catch (e) {
    // BACKWARD COMPATIBILITY:
    // If decryption fails, it likely means the data is from an older version
    // and is not encrypted yet. Return it as is.
    // It will be encrypted on the next save.
    console.warn("Decryption failed, attempting to use raw data (Legacy mode).");
    return data;
  }
}

function isValidSQLite(data: Uint8Array): boolean {
  if (data.length < 16) return false;
  const header = "SQLite format 3";
  const decoder = new TextDecoder();
  const fileHeader = decoder.decode(data.slice(0, 15));
  return fileHeader === header;
}

// --- INITIALIZATION ---

// Initialize SQLite DB
// This loads the binary from IDB (if exists) into memory
const getDB = async () => {
  if (dbInstance) return dbInstance;
  
  if (!dbPromise) {
    dbPromise = (async () => {
      try {
        const SQL = await initSqlJs({
          // Point to CDN for the WASM file
          locateFile: file => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/${file}`
        });

        // Open IndexedDB to retrieve the saved database file
        const disk = await openDB('TitanLiftSQLiteStorage', 1, {
          upgrade(db) {
            db.createObjectStore('db_files');
          },
        });

        const savedData = await disk.get('db_files', 'titanlift.sqlite');
        let db;
        
        if (savedData) {
          // Load existing DB from storage
          // SECURITY: Decrypt the binary blob
          const decryptedData = await decryptData(savedData);
          
          // INTEGRITY CHECK
          if (!isValidSQLite(decryptedData)) {
             console.error("Data integrity check failed: Not a valid SQLite file.");
             // If we can't read it, DO NOT overwrite it with a new one.
             // Throwing here prevents dbInstance from being set, and prevents persistDB from running.
             throw new Error("Database file is corrupt or unreadable (Encryption Key Mismatch?)");
          }

          db = new SQL.Database(decryptedData);
        } else {
          // Create new DB
          db = new SQL.Database();
          // Initialize Schema
          db.run(`
            CREATE TABLE IF NOT EXISTS sessions (
              id TEXT PRIMARY KEY,
              data TEXT
            );
            CREATE TABLE IF NOT EXISTS templates (
              id TEXT PRIMARY KEY,
              data TEXT
            );
            CREATE TABLE IF NOT EXISTS exercises (
              id TEXT PRIMARY KEY,
              data TEXT
            );
            CREATE TABLE IF NOT EXISTS settings (
              key TEXT PRIMARY KEY,
              value TEXT
            );
          `);
        }
        
        dbInstance = db;
        return db;
      } catch (e) {
        console.error("Failed to initialize SQLite", e);
        throw e;
      }
    })();
  }
  return dbPromise;
};

// Save the in-memory SQLite DB to IndexedDB (Persistence Layer)
const persistDB = async () => {
  if (!dbInstance) return;
  const data = dbInstance.export(); // Get Uint8Array from SQL.js
  
  // SECURITY: Encrypt the binary blob before saving
  const encryptedData = await encryptData(data);
  
  const disk = await openDB('TitanLiftSQLiteStorage', 1);
  await disk.put('db_files', encryptedData, 'titanlift.sqlite');
};

// --- DATA ACCESS METHODS ---

// Sessions
export const getAllSessions = async (): Promise<WorkoutSession[]> => {
  const db = await getDB();
  const res = db.exec("SELECT data FROM sessions");
  if (res.length > 0 && res[0].values) {
    return res[0].values.map((v: any[]) => JSON.parse(v[0]));
  }
  return [];
};

export const saveSession = async (session: WorkoutSession) => {
  const db = await getDB();
  db.run("INSERT OR REPLACE INTO sessions (id, data) VALUES (?, ?)", [session.id, JSON.stringify(session)]);
  await persistDB();
};

// Templates
export const getAllTemplates = async (): Promise<WorkoutTemplate[]> => {
  const db = await getDB();
  const res = db.exec("SELECT data FROM templates");
  
  if (res.length > 0 && res[0].values) {
    return res[0].values.map((v: any[]) => JSON.parse(v[0]));
  }
  
  // Seed defaults if empty
  const tx = db.exec("SELECT count(*) FROM templates");
  if (tx[0].values[0][0] === 0) {
    for (const t of DEFAULT_TEMPLATES) {
      db.run("INSERT INTO templates (id, data) VALUES (?, ?)", [t.id, JSON.stringify(t)]);
    }
    await persistDB();
    return DEFAULT_TEMPLATES;
  }
  return [];
};

export const saveTemplate = async (template: WorkoutTemplate) => {
  const db = await getDB();
  db.run("INSERT OR REPLACE INTO templates (id, data) VALUES (?, ?)", [template.id, JSON.stringify(template)]);
  await persistDB();
};

export const deleteTemplate = async (id: string) => {
  const db = await getDB();
  db.run("DELETE FROM templates WHERE id = ?", [id]);
  await persistDB();
};

// Exercises
export const getAllExercises = async (): Promise<Exercise[]> => {
  const db = await getDB();
  const res = db.exec("SELECT data FROM exercises");
  
  if (res.length > 0 && res[0].values) {
    return res[0].values.map((v: any[]) => JSON.parse(v[0]));
  }

  // Seed defaults
  const tx = db.exec("SELECT count(*) FROM exercises");
  if (tx[0].values[0][0] === 0) {
    for (const e of DEFAULT_EXERCISES) {
      db.run("INSERT INTO exercises (id, data) VALUES (?, ?)", [e.id, JSON.stringify(e)]);
    }
    await persistDB();
    return DEFAULT_EXERCISES;
  }
  return [];
};

export const saveExercise = async (exercise: Exercise) => {
  const db = await getDB();
  db.run("INSERT OR REPLACE INTO exercises (id, data) VALUES (?, ?)", [exercise.id, JSON.stringify(exercise)]);
  await persistDB();
};

// User Settings
export const getUserImage = async (): Promise<string | null> => {
  const db = await getDB();
  const res = db.exec("SELECT value FROM settings WHERE key = 'user_image'");
  if (res.length > 0 && res[0].values.length > 0) {
    return res[0].values[0][0] as string;
  }
  return null;
};

export const saveUserImage = async (image: string | null) => {
  const db = await getDB();
  if (image) {
    db.run("INSERT OR REPLACE INTO settings (key, value) VALUES ('user_image', ?)", [image]);
  } else {
    db.run("DELETE FROM settings WHERE key = 'user_image'");
  }
  await persistDB();
};

export const getCircuitSettings = async (): Promise<any | null> => {
  const db = await getDB();
  const res = db.exec("SELECT value FROM settings WHERE key = 'circuit_config'");
  if (res.length > 0 && res[0].values.length > 0) {
    try {
      return JSON.parse(res[0].values[0][0] as string);
    } catch { return null; }
  }
  return null;
};

export const saveCircuitSettings = async (config: any) => {
  const db = await getDB();
  db.run("INSERT OR REPLACE INTO settings (key, value) VALUES ('circuit_config', ?)", [JSON.stringify(config)]);
  await persistDB();
};

// Backup/Export
export const exportData = async () => {
  const sessions = await getAllSessions();
  const templates = await getAllTemplates();
  const exercises = await getAllExercises();
  const userImage = await getUserImage();
  const circuitConfig = await getCircuitSettings();
  
  return {
    sessions,
    templates,
    exercises,
    userImage,
    circuitConfig,
    version: 3, // Bumped version for Encrypted SQLite
    date: new Date().toISOString()
  };
};

export const importData = async (data: any) => {
  const db = await getDB();
  
  // Wrap in a transaction-like sequence (though we commit at the end with persistDB)
  
  if (data.sessions) {
    for (const s of data.sessions) {
      db.run("INSERT OR REPLACE INTO sessions (id, data) VALUES (?, ?)", [s.id, JSON.stringify(s)]);
    }
  }
  if (data.templates) {
    for (const t of data.templates) {
      db.run("INSERT OR REPLACE INTO templates (id, data) VALUES (?, ?)", [t.id, JSON.stringify(t)]);
    }
  }
  if (data.exercises) {
    for (const e of data.exercises) {
      db.run("INSERT OR REPLACE INTO exercises (id, data) VALUES (?, ?)", [e.id, JSON.stringify(e)]);
    }
  }
  if (data.userImage) {
    db.run("INSERT OR REPLACE INTO settings (key, value) VALUES ('user_image', ?)", [data.userImage]);
  }
  if (data.circuitConfig) {
    db.run("INSERT OR REPLACE INTO settings (key, value) VALUES ('circuit_config', ?)", [JSON.stringify(data.circuitConfig)]);
  }
  
  await persistDB();
};