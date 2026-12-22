// @ts-check
const FolderBackups = (() => {
  /** @typedef {{mode: 'readwrite'}} WriteAccess */
  /** @typedef {FileSystemDirectoryHandle & {queryPermission: (access: WriteAccess) => Promise<PermissionState>}} BackupFolder */
  /** @typedef {{name: string, size: number, lastModified: number}} ManagedFile */
  /** @typedef {{folder: BackupFolder, lastSaved: number, protection?: {salt: string, key: CryptoKey}, files?: ManagedFile[]}} FolderPreference */
  /** @typedef {Window & {showDirectoryPicker?: (options: WriteAccess & {id: string}) => Promise<BackupFolder>}} FolderPicker */
  const week = 7 * 24 * 60 * 60 * 1000;
  const retention = 8;
  /** @param {() => {content: string, name: string}} createBackup @param {() => Promise<string | undefined>} requestPassword @param {() => void} onSaved */
  function connect(createBackup, requestPassword, onSaved) {
    const picker = /** @type {FolderPicker} */ (window);
    if (typeof picker.showDirectoryPicker !== 'function' || !navigator.locks || !window.indexedDB) {
      return { clear: async () => {} };
    }
    const section = document.getElementById('folderBackupSection');
    const status = document.getElementById('folderBackupStatus');
    const choose = document.getElementById('chooseBackupFolder');
    const stop = document.getElementById('stopFolderBackups');
    const encrypt = document.getElementById('encryptFolderBackups');
    const change = document.getElementById('changeFolderPassword');
    if (!section || !status || !(choose instanceof HTMLButtonElement) || !stop || !(encrypt instanceof HTMLInputElement) ||
        !(change instanceof HTMLButtonElement)) {
      return { clear: async () => {} };
    }
    const statusLine = status;
    const chooseButton = choose;
    const stopButton = stop;
    const encryptBox = encrypt;
    const changeButton = change;
    /** @type {WriteAccess} */
    const permission = { mode: 'readwrite' };
    const key = 'folder';
    /** @type {Promise<IDBDatabase> | undefined} */
    let connection;
    let busy = false;
    let loaded = false;
    let choosing = false;
    let retryAt = 0;
    encryptBox.disabled = !BackupCrypto.available();
    if (encryptBox.disabled) encryptBox.checked = false;
    section.hidden = false;

    function database() {
      return connection ??= new Promise((/** @type {(db: IDBDatabase) => void} */ resolve, reject) => {
        const request = indexedDB.open('punchly-backup-folder', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('preferences');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      }).catch(error => { connection = undefined; throw error; });
    }

    /** @template T @param {IDBTransactionMode} mode @param {(store: IDBObjectStore) => IDBRequest<T>} action @returns {Promise<T>} */
    async function access(mode, action) {
      const db = await database();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction('preferences', mode);
        const request = action(transaction.objectStore('preferences'));
        transaction.oncomplete = () => resolve(request.result);
        transaction.onabort = () => reject(transaction.error);
      });
    }

    const read = () => access('readonly', store => /** @type {IDBRequest<FolderPreference | undefined>} */ (store.get(key)));
    /** @param {FolderPreference} value */
    const write = value => access('readwrite', store => store.put(value, key));
    /** @template T @param {() => Promise<T>} action */
    const lock = action => navigator.locks.request('punchly-folder-backup', action);

    /** @param {BackupFolder} folder @param {string} name */
    async function unusedFile(folder, name) {
      for (let suffix = 1; suffix <= 100; suffix++) {
        const candidate = suffix === 1 ? name : name.replace('_automatic-backup_', `_automatic-backup-${suffix}_`);
        try { await folder.getFileHandle(candidate); }
        catch (error) {
          if (error instanceof DOMException && error.name === 'NotFoundError') return folder.getFileHandle(candidate, { create: true });
          throw error;
        }
      }
      throw new Error('The backup folder already contains too many backups for today.');
    }

    /** @param {FolderPreference} preferences */
    async function trim(preferences) {
      const files = preferences.files ?? [];
      const older = files.slice(0, Math.max(0, files.length - retention));
      let processed = 0;
      try {
        for (const entry of older) {
          try {
            const file = await (await preferences.folder.getFileHandle(entry.name)).getFile();
            // A renamed or replaced file should stay under the user's control.
            if (file.size === entry.size && file.lastModified === entry.lastModified) {
              await preferences.folder.removeEntry(entry.name);
            }
          } catch (error) {
            if (!(error instanceof DOMException && error.name === 'NotFoundError')) throw error;
          }
          processed++;
        }
      } finally {
        if (processed) {
          preferences.files = files.slice(processed);
          await write(preferences);
        }
      }
    }

    async function tick() {
      if (busy || document.hidden) return;
      busy = true;
      try {
        await lock(async () => {
          const saved = await read();
          if (!loaded) {
            if (saved) encryptBox.checked = Boolean(saved.protection);
            loaded = true;
          }
          stopButton.hidden = !saved;
          changeButton.hidden = !saved?.protection;
          chooseButton.textContent = saved ? 'Update or reconnect folder' : 'Choose backup folder';
          if (!saved) { statusLine.textContent = ''; return; }
          const { folder, lastSaved } = saved;
          if (await folder.queryPermission(permission) !== 'granted') {
            statusLine.textContent = 'Folder permission expired. Reconnect the folder to resume weekly backups.';
            return;
          }
          if (Date.now() - lastSaved >= week) {
            // After a failure, wait an hour or until the user acts on the folder.
            if (Date.now() < retryAt) return;
            retryAt = Date.now() + 60 * 60 * 1000;
            const { content, name } = createBackup();
            const data = saved.protection ? await BackupCrypto.encryptWith(content, saved.protection) : content;
            const handle = await unusedFile(folder, name);
            /** @type {FileSystemWritableFileStream | undefined} */
            let stream;
            try {
              stream = await handle.createWritable();
              await stream.write(data);
              await stream.close();
            } catch (error) {
              await stream?.abort().catch(() => {});
              await folder.removeEntry(handle.name).catch(() => {});
              throw error;
            }
            const file = await handle.getFile();
            saved.files = [...(saved.files ?? []), { name: file.name, size: file.size, lastModified: file.lastModified }];
            saved.lastSaved = Date.now();
            await write(saved);
            retryAt = 0;
            onSaved();
          }
          await trim(saved);
          statusLine.textContent = `Last saved in ${folder.name} on ${new Date(saved.lastSaved).toLocaleString()}. ${saved.protection ? 'Encryption enabled.' : 'Unencrypted backups.'}`;
        });
      } catch {
        statusLine.textContent = 'Could not save to the backup folder. Check the folder or choose it again.';
      } finally {
        busy = false;
      }
    }

    choose.addEventListener('click', async () => {
      if (choosing) return;
      choosing = chooseButton.disabled = true;
      try {
        const folder = await picker.showDirectoryPicker?.({ ...permission, id: 'punchly-backups' });
        if (!folder) return;
        await lock(async () => {
          const saved = await read();
          const same = saved && await folder.isSameEntry(saved.folder);
          const wantsEncryption = encryptBox.checked;
          let protection = wantsEncryption ? saved?.protection : undefined;
          if (wantsEncryption && !protection) {
            const password = await requestPassword();
            if (!password) return;
            protection = await BackupCrypto.prepare(password);
          }
          const modeChanged = Boolean(protection) !== Boolean(saved?.protection);
          await write({ folder, protection, lastSaved: same && !modeChanged ? saved.lastSaved : 0,
            files: same ? saved.files : [] });
        });
        retryAt = 0;
        await tick();
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'AbortError')) status.textContent = 'Could not open the backup folder.';
      } finally {
        choosing = chooseButton.disabled = false;
      }
    });
    changeButton.addEventListener('click', async () => {
      if (choosing) return;
      choosing = changeButton.disabled = true;
      try {
        const password = await requestPassword();
        if (!password) return;
        const protection = await BackupCrypto.prepare(password);
        await lock(async () => {
          const saved = await read();
          // Save a backup under the new password now, so the newest file always matches it.
          if (saved?.protection) await write({ ...saved, protection, lastSaved: 0 });
        });
        retryAt = 0;
        await tick();
      } catch {
        statusLine.textContent = 'Could not change the folder password. The previous password still applies.';
      } finally {
        choosing = changeButton.disabled = false;
      }
    });
    async function clear() {
      await lock(async () => {
        await access('readwrite', store => store.delete(key));
        if (await read()) throw new Error('The backup folder is still connected.');
      });
      await tick();
    }
    stop.addEventListener('click', () => clear().catch(() => {
      status.textContent = 'Could not disconnect the backup folder.';
    }));
    document.addEventListener('visibilitychange', tick);
    setInterval(tick, 60 * 60 * 1000);
    tick();
    return { clear };
  }

  return { connect };
})();
