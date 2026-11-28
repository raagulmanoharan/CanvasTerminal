/** Private browser draft storage. It is neither source authority nor a saved receipt. */
export class PendingStore {
  constructor(key) { this.key = key; }
  async database() {
    if (!this.db) this.db = new Promise((resolve, reject) => {
      const request = indexedDB.open('canvas-source-pending-v2', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('replicas');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    return this.db;
  }
  async read() {
    const db = await this.database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('replicas', 'readonly');
      const request = tx.objectStore('replicas').get(this.key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  async write(value) {
    const db = await this.database();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('replicas', 'readwrite', { durability: 'strict' });
      tx.objectStore('replicas').put(value, this.key);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error('Pending draft transaction aborted'));
    });
  }
}
