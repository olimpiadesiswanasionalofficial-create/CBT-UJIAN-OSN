import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class IndexedDbService {
  private readonly dbName = 'CbtOlympiadDB';
  private readonly dbVersion = 1;
  private db: IDBDatabase | null = null;

  constructor() {
    this.initDb();
  }

  private initDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      if (typeof window === 'undefined' || !window.indexedDB) {
        return reject(new Error('IndexedDB not supported'));
      }
      if (this.db) {
        return resolve(this.db);
      }

      const request = window.indexedDB.open(this.dbName, this.dbVersion);

      request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains('bank_soal')) {
          db.createObjectStore('bank_soal', { keyPath: 'idSoal' });
        }
        if (!db.objectStoreNames.contains('peserta')) {
          db.createObjectStore('peserta', { keyPath: 'idSiswa' });
        }
        if (!db.objectStoreNames.contains('hasil_ujian')) {
          db.createObjectStore('hasil_ujian', { keyPath: 'idHasil' });
        }
        if (!db.objectStoreNames.contains('meta_cache')) {
          db.createObjectStore('meta_cache', { keyPath: 'key' });
        }
      };

      request.onsuccess = (event: Event) => {
        this.db = (event.target as IDBOpenDBRequest).result;
        resolve(this.db);
      };

      request.onerror = (event: Event) => {
        console.error('IndexedDB open error:', event);
        reject(new Error('Failed to open IndexedDB'));
      };
    });
  }

  async saveQuestions(questions: any[]): Promise<void> {
    try {
      const db = await this.initDb();
      const tx = db.transaction('bank_soal', 'readwrite');
      const store = tx.objectStore('bank_soal');
      for (const q of questions) {
        if (q && q.idSoal) {
          store.put(q);
        }
      }
    } catch (e) {
      console.debug('IndexedDB saveQuestions skipped or failed', e);
    }
  }

  async getQuestions(): Promise<any[]> {
    try {
      const db = await this.initDb();
      return new Promise((resolve) => {
        const tx = db.transaction('bank_soal', 'readonly');
        const store = tx.objectStore('bank_soal');
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      });
    } catch {
      return [];
    }
  }

  async saveStudents(students: any[]): Promise<void> {
    try {
      const db = await this.initDb();
      const tx = db.transaction('peserta', 'readwrite');
      const store = tx.objectStore('peserta');
      for (const s of students) {
        if (s && s.idSiswa) {
          store.put(s);
        }
      }
    } catch (e) {
      console.debug('IndexedDB saveStudents error', e);
    }
  }

  async saveResults(results: any[]): Promise<void> {
    try {
      const db = await this.initDb();
      const tx = db.transaction('hasil_ujian', 'readwrite');
      const store = tx.objectStore('hasil_ujian');
      for (const r of results) {
        if (r && r.idHasil) {
          store.put(r);
        }
      }
    } catch (e) {
      console.debug('IndexedDB saveResults error', e);
    }
  }
}
