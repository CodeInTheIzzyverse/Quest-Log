import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as fs from 'fs';
import * as fsp from 'fs/promises';
import * as path from 'path';
import * as crypto from 'crypto';
import { randomUUID } from 'crypto';
import {
  APP_VERSION,
  BackupMetadata,
  DATA_SCHEMA_VERSION,
  DataManifest,
  DEFAULT_SETTINGS,
  INITIAL_ACHIEVEMENTS,
  MigrationResult,
  PathValidationResult,
  RpgDataFile,
  StorageState,
  StorageStatsResponse,
  StorageStatusResponse,
} from '@questlog/shared';
import { ConfigService } from './config.service';

export type DatabaseFileKey =
  | 'subjects'
  | 'semesters'
  | 'tasks'
  | 'pomodoro-sessions'
  | 'calendar-events'
  | 'projects'
  | 'achievements'
  | 'xp-transactions'
  | 'reminders'
  | 'attachments'
  | 'settings';

export const DATABASE_FILES: Record<DatabaseFileKey, string> = {
  subjects: 'subjects.json',
  semesters: 'semesters.json',
  tasks: 'tasks.json',
  'pomodoro-sessions': 'pomodoro-sessions.json',
  'calendar-events': 'calendar-events.json',
  projects: 'projects.json',
  achievements: 'achievements.json',
  'xp-transactions': 'xp-transactions.json',
  reminders: 'reminders.json',
  attachments: 'attachments.json',
  settings: 'settings.json',
};

function getDefaultDataForKey(key: DatabaseFileKey): unknown {
  if (key === 'settings') {
    return structuredClone(DEFAULT_SETTINGS);
  }
  if (key === 'achievements') {
    const rpg: RpgDataFile = {
      characterName: DEFAULT_SETTINGS.userName,
      totalXp: 0,
      coins: 0,
      currentStreak: 0,
      longestStreak: 0,
      lastActiveDate: null,
      achievements: structuredClone(INITIAL_ACHIEVEMENTS),
      dailyQuests: [],
      weeklyChallenges: [],
    };
    return rpg;
  }
  return [];
}

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private state: StorageState = 'UNCONFIGURED';
  private dataDir: string | null = null;
  private lastError: string | undefined;
  private writeLocks = new Map<string, Promise<void>>();

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit(): Promise<void> {
    await this.refreshState();
  }

  /**
   * Re-evaluates the current storage state from questlog.config.json.
   * CRITICAL: If a configured directory is missing or inaccessible, NEVER
   * initialize an empty database or switch directories automatically.
   */
  async refreshState(): Promise<StorageStatusResponse> {
    const config = this.configService.readConfig();
    if (!config) {
      this.state = 'UNCONFIGURED';
      this.dataDir = null;
      this.lastError = undefined;
      return this.getStatus();
    }

    const dir = path.resolve(config.dataDirectory);
    this.dataDir = dir;

    if (!fs.existsSync(dir)) {
      this.state = 'MISSING_DIRECTORY';
      this.lastError = `El directorio de datos configurado no está disponible o no existe: ${dir}`;
      this.logger.warn(this.lastError);
      return this.getStatus();
    }

    const manifestPath = path.join(dir, 'manifest.json');
    const dbDir = path.join(dir, 'database');
    if (!fs.existsSync(manifestPath) || !fs.existsSync(dbDir)) {
      this.state = 'MISSING_DIRECTORY';
      this.lastError = `El directorio existe pero no contiene una estructura válida de QuestLog (falta manifest.json o database/): ${dir}`;
      this.logger.warn(this.lastError);
      return this.getStatus();
    }

    try {
      // Verify read/write access
      fs.accessSync(dir, fs.constants.R_OK | fs.constants.W_OK);
      const manifestRaw = fs.readFileSync(manifestPath, 'utf-8');
      const manifest = JSON.parse(manifestRaw) as DataManifest;
      if (!manifest || typeof manifest.schemaVersion !== 'number') {
        throw new Error('manifest.json tiene un formato inválido');
      }

      // Run versioned schema migrations if needed
      await this.runSchemaMigrationsIfNeeded(dir, manifest);

      // Verify all expected database files parse cleanly
      const integrity = await this.checkIntegrityInDir(dir);
      if (!integrity.ok) {
        this.state = 'CORRUPTED';
        this.lastError = `Se detectaron problemas de integridad: ${integrity.issues.join('; ')}`;
        this.logger.error(this.lastError);
        return this.getStatus();
      }

      this.state = 'READY';
      this.lastError = undefined;
      this.configService.touchLastStartup();
      this.appendLog('Sistema de almacenamiento inicializado correctamente.');
      return this.getStatus();
    } catch (err) {
      this.state = 'CORRUPTED';
      this.lastError = `Error accediendo al directorio de datos: ${(err as Error).message}`;
      this.logger.error(this.lastError);
      return this.getStatus();
    }
  }

  getStatus(): StorageStatusResponse {
    const config = this.configService.readConfig();
    let manifest: DataManifest | null = null;
    if (this.dataDir && fs.existsSync(path.join(this.dataDir, 'manifest.json'))) {
      try {
        manifest = JSON.parse(
          fs.readFileSync(path.join(this.dataDir, 'manifest.json'), 'utf-8'),
        ) as DataManifest;
      } catch {
        manifest = null;
      }
    }

    return {
      state: this.state,
      configPath: this.configService.getConfigPath(),
      configuredDirectory: config?.dataDirectory ?? this.dataDir,
      manifest,
      error: this.lastError,
    };
  }

  ensureReady(): string {
    if (this.state !== 'READY' || !this.dataDir) {
      throw new ServiceUnavailableException({
        code: `STORAGE_${this.state}`,
        message:
          this.lastError ||
          'El almacenamiento de QuestLog no está inicializado. Configura un directorio de datos primero.',
      });
    }
    return this.dataDir;
  }

  /**
   * Validates a candidate directory path for initialization or migration.
   */
  async validatePath(inputPath: string): Promise<PathValidationResult> {
    if (!inputPath || !inputPath.trim()) {
      return {
        valid: false,
        resolvedPath: '',
        exists: false,
        canCreate: false,
        writable: false,
        hasExistingQuestLogData: false,
        freeSpaceBytes: null,
        error: 'Debes indicar una ruta válida.',
      };
    }

    const trimmed = inputPath.trim().replace(/^"(.*)"$/, '$1');
    // Reject invalid Windows path characters (except drive colon at index 1)
    const afterDrive = trimmed.length >= 2 && trimmed[1] === ':' ? trimmed.slice(2) : trimmed;
    if (/[<>|?*:\0\r\n]/.test(afterDrive)) {
      return {
        valid: false,
        resolvedPath: trimmed,
        exists: false,
        canCreate: false,
        writable: false,
        hasExistingQuestLogData: false,
        freeSpaceBytes: null,
        error: 'La ruta contiene caracteres no válidos para Windows.',
      };
    }

    const resolvedPath = path.resolve(trimmed);

    // Prevent placing data inside the project source directory
    const projectRoot = path.resolve(process.cwd(), '..', '..');
    const normalizedResolved = resolvedPath.toLowerCase();
    const normalizedProject = projectRoot.toLowerCase();
    if (
      normalizedResolved === normalizedProject ||
      normalizedResolved.startsWith(normalizedProject + path.sep)
    ) {
      return {
        valid: false,
        resolvedPath,
        exists: fs.existsSync(resolvedPath),
        canCreate: false,
        writable: false,
        hasExistingQuestLogData: false,
        freeSpaceBytes: null,
        error:
          'No se permite guardar los datos persistentes dentro del directorio de código fuente del proyecto. Elige una carpeta externa.',
      };
    }

    const exists = fs.existsSync(resolvedPath);
    let canCreate = false;
    let writable = false;
    let hasExistingQuestLogData = false;
    let freeSpaceBytes: number | null = null;

    if (exists) {
      const stat = fs.statSync(resolvedPath);
      if (!stat.isDirectory()) {
        return {
          valid: false,
          resolvedPath,
          exists: true,
          canCreate: false,
          writable: false,
          hasExistingQuestLogData: false,
          freeSpaceBytes: null,
          error: 'La ruta indicada apunta a un archivo, no a una carpeta.',
        };
      }

      hasExistingQuestLogData =
        fs.existsSync(path.join(resolvedPath, 'manifest.json')) &&
        fs.existsSync(path.join(resolvedPath, 'database'));

      writable = await this.testDirectoryWritable(resolvedPath);
      freeSpaceBytes = await this.getFreeSpaceBytes(resolvedPath);
    } else {
      // Find nearest existing ancestor
      let ancestor = path.dirname(resolvedPath);
      while (ancestor && !fs.existsSync(ancestor)) {
        const parent = path.dirname(ancestor);
        if (parent === ancestor) break;
        ancestor = parent;
      }

      if (!ancestor || !fs.existsSync(ancestor)) {
        return {
          valid: false,
          resolvedPath,
          exists: false,
          canCreate: false,
          writable: false,
          hasExistingQuestLogData: false,
          freeSpaceBytes: null,
          error: 'La unidad o carpeta raíz especificada no existe o no está conectada.',
        };
      }

      writable = await this.testDirectoryWritable(ancestor);
      canCreate = writable;
      freeSpaceBytes = await this.getFreeSpaceBytes(ancestor);
    }

    if (!writable) {
      return {
        valid: false,
        resolvedPath,
        exists,
        canCreate,
        writable: false,
        hasExistingQuestLogData,
        freeSpaceBytes,
        error: 'No hay permisos de escritura en la ruta seleccionada.',
      };
    }

    return {
      valid: true,
      resolvedPath,
      exists,
      canCreate: exists ? true : canCreate,
      writable: true,
      hasExistingQuestLogData,
      freeSpaceBytes,
    };
  }

  /**
   * First-run initialization OR re-attaching an existing QuestLog data directory.
   */
  async initializeDirectory(
    targetPath: string,
    useExistingIfFound = true,
  ): Promise<StorageStatusResponse> {
    const validation = await this.validatePath(targetPath);
    if (!validation.valid) {
      throw new BadRequestException(validation.error || 'Ruta inválida');
    }

    const dir = validation.resolvedPath;

    if (validation.hasExistingQuestLogData && useExistingIfFound) {
      // Connect to existing dataset without overwriting
      this.configService.writeConfig(dir);
      return this.refreshState();
    }

    await this.createDirectoryStructure(dir);
    this.configService.writeConfig(dir);
    return this.refreshState();
  }

  private async createDirectoryStructure(dir: string): Promise<void> {
    await fsp.mkdir(path.join(dir, 'database'), { recursive: true });
    await fsp.mkdir(path.join(dir, 'backups', 'automatic'), { recursive: true });
    await fsp.mkdir(path.join(dir, 'backups', 'manual'), { recursive: true });
    await fsp.mkdir(path.join(dir, 'attachments'), { recursive: true });
    await fsp.mkdir(path.join(dir, 'logs'), { recursive: true });

    const now = new Date().toISOString();

    for (const [key, filename] of Object.entries(DATABASE_FILES) as [
      DatabaseFileKey,
      string,
    ][]) {
      const filePath = path.join(dir, 'database', filename);
      if (!fs.existsSync(filePath)) {
        await this.atomicWriteJson(filePath, getDefaultDataForKey(key));
      }
    }

    const manifestPath = path.join(dir, 'manifest.json');
    if (!fs.existsSync(manifestPath)) {
      const manifest: DataManifest = {
        schemaVersion: DATA_SCHEMA_VERSION,
        appVersion: APP_VERSION,
        createdAt: now,
        updatedAt: now,
        lastBackupAt: null,
        dataDirectory: dir,
        integrityCheckVersion: 1,
      };
      await this.atomicWriteJson(manifestPath, manifest);
    }
  }

  /**
   * Serialized, atomic JSON read/write per entity file.
   */
  async readEntity<T>(key: DatabaseFileKey): Promise<T> {
    const dir = this.ensureReady();
    const filePath = path.join(dir, 'database', DATABASE_FILES[key]);
    if (!fs.existsSync(filePath)) {
      const fallback = getDefaultDataForKey(key) as T;
      await this.writeEntity(key, fallback);
      return fallback;
    }
    const raw = await fsp.readFile(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  }

  async writeEntity<T>(key: DatabaseFileKey, data: T): Promise<void> {
    const dir = this.ensureReady();
    const filePath = path.join(dir, 'database', DATABASE_FILES[key]);
    await this.enqueueWrite(filePath, async () => {
      await this.atomicWriteJson(filePath, data);
      await this.touchManifest(dir);
    });
  }

  async updateEntity<T>(
    key: DatabaseFileKey,
    updater: (current: T) => T | Promise<T>,
  ): Promise<T> {
    const dir = this.ensureReady();
    const filePath = path.join(dir, 'database', DATABASE_FILES[key]);
    let result!: T;
    await this.enqueueWrite(filePath, async () => {
      let current: T;
      if (fs.existsSync(filePath)) {
        const raw = await fsp.readFile(filePath, 'utf-8');
        current = JSON.parse(raw) as T;
      } else {
        current = getDefaultDataForKey(key) as T;
      }
      result = await updater(current);
      await this.atomicWriteJson(filePath, result);
      await this.touchManifest(dir);
    });
    return result;
  }

  private async enqueueWrite(key: string, task: () => Promise<void>): Promise<void> {
    const previous = this.writeLocks.get(key) ?? Promise.resolve();
    const next = previous
      .catch(() => undefined)
      .then(() => task());
    this.writeLocks.set(key, next);
    await next;
  }

  private async atomicWriteJson(filePath: string, data: unknown): Promise<void> {
    const dir = path.dirname(filePath);
    await fsp.mkdir(dir, { recursive: true });
    const tmpPath = `${filePath}.tmp.${randomUUID()}`;
    const serialized = JSON.stringify(data, null, 2);
    const handle = await fsp.open(tmpPath, 'w');
    try {
      await handle.writeFile(serialized, 'utf-8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    await fsp.rename(tmpPath, filePath);
  }

  private async touchManifest(dir: string): Promise<void> {
    const manifestPath = path.join(dir, 'manifest.json');
    if (!fs.existsSync(manifestPath)) return;
    try {
      const raw = await fsp.readFile(manifestPath, 'utf-8');
      const manifest = JSON.parse(raw) as DataManifest;
      manifest.updatedAt = new Date().toISOString();
      manifest.appVersion = APP_VERSION;
      manifest.dataDirectory = dir;
      await this.atomicWriteJson(manifestPath, manifest);
    } catch {
      // ignore non-fatal touch error
    }
  }

  private async runSchemaMigrationsIfNeeded(
    dir: string,
    manifest: DataManifest,
  ): Promise<void> {
    if (manifest.schemaVersion >= DATA_SCHEMA_VERSION) {
      // Still ensure new optional database files like attachments.json exist
      const attPath = path.join(dir, 'database', DATABASE_FILES.attachments);
      if (!fs.existsSync(attPath)) {
        await this.atomicWriteJson(attPath, []);
      }
      return;
    }

    // Always create an automatic backup before schema migration
    await this.createBackupInDir(dir, 'automatic', `pre-migration-v${manifest.schemaVersion}`);

    // v1 -> v2: ensure attachments.json exists, safely strip legacy agileItems/currentSprint
    // from projects.json without losing any project, deliverable, document, repository, or task data
    const attPath = path.join(dir, 'database', DATABASE_FILES.attachments);
    if (!fs.existsSync(attPath)) {
      await this.atomicWriteJson(attPath, []);
    }

    const projectsPath = path.join(dir, 'database', DATABASE_FILES.projects);
    if (fs.existsSync(projectsPath)) {
      try {
        const rawProjects = JSON.parse(await fsp.readFile(projectsPath, 'utf-8'));
        if (Array.isArray(rawProjects)) {
          const migrated = rawProjects.map((proj: Record<string, unknown>) => {
            const { agileItems: _removedAgile, currentSprint: _removedSprint, ...rest } = proj;
            const deliverables = Array.isArray(rest.deliverables)
              ? rest.deliverables.map((d: Record<string, unknown>) => ({
                  priority: 'medium',
                  ...d,
                }))
              : [];
            return { ...rest, deliverables };
          });
          await this.atomicWriteJson(projectsPath, migrated);
        }
      } catch (err) {
        this.logger.warn(`Advertencia migrando projects.json a v2: ${(err as Error).message}`);
      }
    }

    manifest.schemaVersion = DATA_SCHEMA_VERSION;
    manifest.appVersion = APP_VERSION;
    manifest.updatedAt = new Date().toISOString();
    await this.atomicWriteJson(path.join(dir, 'manifest.json'), manifest);
    this.appendLog(`Esquema migrado de forma segura a versión ${DATA_SCHEMA_VERSION}.`);
  }

  /**
   * Resets ONLY QuestLog's own data inside the configured data directory and
   * removes questlog.config.json so the application restarts as a fresh installation.
   * NEVER deletes external folders, non-QuestLog files, or the source repository.
   */
  async resetApplicationData(options?: {
    deleteBackups?: boolean;
  }): Promise<{ reset: boolean; cleanedDirectory: string; backupsPreserved: boolean }> {
    const dir = this.ensureReady();
    const deleteBackups = options?.deleteBackups === true;

    // Only delete QuestLog-owned paths inside dataDirectory
    const questlogOwnedPaths = [
      path.join(dir, 'database'),
      path.join(dir, 'attachments'),
      path.join(dir, 'logs'),
      path.join(dir, 'manifest.json'),
    ];
    if (deleteBackups) {
      questlogOwnedPaths.push(path.join(dir, 'backups'));
    }

    for (const target of questlogOwnedPaths) {
      if (fs.existsSync(target)) {
        await fsp.rm(target, { recursive: true, force: true });
      }
    }

    // Remove config pointer so next launch triggers First-Run Setup Wizard
    this.configService.deleteConfig();
    this.state = 'UNCONFIGURED';
    this.dataDir = null;
    this.lastError = undefined;

    return {
      reset: true,
      cleanedDirectory: dir,
      backupsPreserved: !deleteBackups,
    };
  }

  // =========================================================================
  // Backups & Restore
  // =========================================================================

  async createBackup(
    type: 'automatic' | 'manual',
    reason?: string,
  ): Promise<BackupMetadata> {
    const dir = this.ensureReady();
    return this.createBackupInDir(dir, type, reason);
  }

  private async createBackupInDir(
    dir: string,
    type: 'automatic' | 'manual',
    reason?: string,
  ): Promise<BackupMetadata> {
    const now = new Date();
    const stamp = now
      .toISOString()
      .replace(/[:.]/g, '-')
      .replace('T', '_')
      .slice(0, 19);
    const id = `${type}_${stamp}_${randomUUID().slice(0, 6)}`;
    const backupFolder = path.join(dir, 'backups', type, id);
    await fsp.mkdir(path.join(backupFolder, 'database'), { recursive: true });

    let fileCount = 0;
    let sizeBytes = 0;

    for (const filename of Object.values(DATABASE_FILES)) {
      const src = path.join(dir, 'database', filename);
      if (fs.existsSync(src)) {
        const dest = path.join(backupFolder, 'database', filename);
        await fsp.copyFile(src, dest);
        const stat = await fsp.stat(dest);
        sizeBytes += stat.size;
        fileCount += 1;
      }
    }

    const manifestSrc = path.join(dir, 'manifest.json');
    if (fs.existsSync(manifestSrc)) {
      await fsp.copyFile(manifestSrc, path.join(backupFolder, 'manifest.json'));
      fileCount += 1;
    }

    const meta: BackupMetadata = {
      id,
      type,
      createdAt: now.toISOString(),
      path: backupFolder,
      sizeBytes,
      reason,
      fileCount,
    };

    await this.atomicWriteJson(path.join(backupFolder, 'backup-meta.json'), meta);

    // Update manifest lastBackupAt
    if (fs.existsSync(manifestSrc)) {
      try {
        const manifest = JSON.parse(
          await fsp.readFile(manifestSrc, 'utf-8'),
        ) as DataManifest;
        manifest.lastBackupAt = meta.createdAt;
        await this.atomicWriteJson(manifestSrc, manifest);
      } catch {
        // ignore
      }
    }

    this.appendLog(`Respaldo (${type}) creado: ${id}`);
    return meta;
  }

  async listBackups(): Promise<BackupMetadata[]> {
    const dir = this.ensureReady();
    return this.listBackupsInDir(dir);
  }

  async listBackupsFromPath(customDir: string): Promise<BackupMetadata[]> {
    if (!fs.existsSync(customDir)) return [];
    return this.listBackupsInDir(customDir);
  }

  private async listBackupsInDir(dir: string): Promise<BackupMetadata[]> {
    const result: BackupMetadata[] = [];
    for (const type of ['manual', 'automatic'] as const) {
      const folder = path.join(dir, 'backups', type);
      if (!fs.existsSync(folder)) continue;
      const entries = await fsp.readdir(folder, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const metaPath = path.join(folder, entry.name, 'backup-meta.json');
        if (fs.existsSync(metaPath)) {
          try {
            const meta = JSON.parse(
              await fsp.readFile(metaPath, 'utf-8'),
            ) as BackupMetadata;
            result.push(meta);
          } catch {
            // skip malformed metadata
          }
        }
      }
    }
    return result.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async restoreBackup(backupId: string): Promise<{ restoredFiles: number }> {
    const dir = this.ensureReady();
    const backups = await this.listBackupsInDir(dir);
    const target = backups.find((b) => b.id === backupId);
    if (!target || !fs.existsSync(target.path)) {
      throw new BadRequestException('El respaldo especificado no existe.');
    }

    // Create safety backup before restoring
    await this.createBackupInDir(dir, 'automatic', `pre-restore-${backupId}`);

    let restoredFiles = 0;
    for (const filename of Object.values(DATABASE_FILES)) {
      const src = path.join(target.path, 'database', filename);
      if (!fs.existsSync(src)) continue;
      // Validate JSON before restoring
      const raw = await fsp.readFile(src, 'utf-8');
      const parsed = JSON.parse(raw);
      await this.atomicWriteJson(path.join(dir, 'database', filename), parsed);
      restoredFiles += 1;
    }

    await this.touchManifest(dir);
    this.appendLog(`Respaldo restaurado: ${backupId} (${restoredFiles} archivos)`);
    return { restoredFiles };
  }

  // =========================================================================
  // Export & Import
  // =========================================================================

  async exportAllData(): Promise<Record<string, unknown>> {
    const dir = this.ensureReady();
    const entities: Record<string, unknown> = {};
    for (const key of Object.keys(DATABASE_FILES) as DatabaseFileKey[]) {
      entities[key] = await this.readEntity(key);
    }
    const manifest = JSON.parse(
      await fsp.readFile(path.join(dir, 'manifest.json'), 'utf-8'),
    );
    return {
      exportFormat: 'questlog-full-export',
      schemaVersion: DATA_SCHEMA_VERSION,
      appVersion: APP_VERSION,
      exportedAt: new Date().toISOString(),
      manifest,
      data: entities,
    };
  }

  async importAllData(payload: Record<string, unknown>): Promise<{ importedEntities: number }> {
    const dir = this.ensureReady();
    if (
      !payload ||
      payload.exportFormat !== 'questlog-full-export' ||
      typeof payload.data !== 'object' ||
      payload.data === null
    ) {
      throw new BadRequestException(
        'El archivo importado no corresponde a una exportación válida de QuestLog.',
      );
    }

    const dataObj = payload.data as Record<string, unknown>;

    // Validate all keys before modifying anything
    for (const key of Object.keys(DATABASE_FILES) as DatabaseFileKey[]) {
      if (!(key in dataObj)) continue;
      const val = dataObj[key];
      if (key === 'settings' || key === 'achievements') {
        if (typeof val !== 'object' || val === null || Array.isArray(val)) {
          throw new BadRequestException(`Formato inválido para la entidad '${key}'.`);
        }
      } else if (!Array.isArray(val)) {
        throw new BadRequestException(`La entidad '${key}' debe ser una lista JSON.`);
      }
    }

    // Create automatic safety backup before replacing
    await this.createBackupInDir(dir, 'automatic', 'pre-import');

    let importedEntities = 0;
    for (const key of Object.keys(DATABASE_FILES) as DatabaseFileKey[]) {
      if (key in dataObj) {
        await this.writeEntity(key, dataObj[key]);
        importedEntities += 1;
      }
    }

    this.appendLog(`Datos importados correctamente (${importedEntities} entidades).`);
    return { importedEntities };
  }

  // =========================================================================
  // Safe Data Directory Migration (Copy / Move)
  // =========================================================================

  async migrateDataDirectory(options: {
    targetDirectory: string;
    mode: 'copy' | 'move';
    preserveBackups?: boolean;
    confirmOverwrite?: boolean;
  }): Promise<MigrationResult> {
    const sourceDir = this.ensureReady();
    const validation = await this.validatePath(options.targetDirectory);
    if (!validation.valid) {
      throw new BadRequestException(validation.error || 'Directorio destino inválido.');
    }

    const targetDir = validation.resolvedPath;
    if (path.resolve(targetDir).toLowerCase() === path.resolve(sourceDir).toLowerCase()) {
      throw new BadRequestException('El directorio destino es igual al directorio actual.');
    }

    if (validation.hasExistingQuestLogData && !options.confirmOverwrite) {
      throw new ConflictException({
        code: 'TARGET_HAS_EXISTING_DATA',
        message:
          'El directorio destino ya contiene datos de QuestLog. Debes confirmar explícitamente si deseas sobrescribirlo.',
      });
    }

    // Step 4: Create pre-migration backup in source
    const backup = await this.createBackupInDir(
      sourceDir,
      'automatic',
      `pre-migration-to-${path.basename(targetDir)}`,
    );

    try {
      // Create destination folder structure
      await fsp.mkdir(path.join(targetDir, 'database'), { recursive: true });
      await fsp.mkdir(path.join(targetDir, 'backups', 'automatic'), { recursive: true });
      await fsp.mkdir(path.join(targetDir, 'backups', 'manual'), { recursive: true });
      await fsp.mkdir(path.join(targetDir, 'attachments'), { recursive: true });
      await fsp.mkdir(path.join(targetDir, 'logs'), { recursive: true });

      const filesToVerify: { src: string; dest: string }[] = [];

      // Step 5: Copy all database files
      for (const filename of Object.values(DATABASE_FILES)) {
        const src = path.join(sourceDir, 'database', filename);
        if (fs.existsSync(src)) {
          const dest = path.join(targetDir, 'database', filename);
          await fsp.copyFile(src, dest);
          filesToVerify.push({ src, dest });
        }
      }

      // Step 6: Copy attachments recursively
      const srcAttachments = path.join(sourceDir, 'attachments');
      if (fs.existsSync(srcAttachments)) {
        await this.copyDirRecursive(
          srcAttachments,
          path.join(targetDir, 'attachments'),
          filesToVerify,
        );
      }

      // Step 7: Preserve backup history when requested
      if (options.preserveBackups !== false) {
        const srcBackups = path.join(sourceDir, 'backups');
        if (fs.existsSync(srcBackups)) {
          await this.copyDirRecursive(
            srcBackups,
            path.join(targetDir, 'backups'),
            filesToVerify,
          );
        }
      }

      // Step 8 & 9: Validate all copied files with SHA-256 hashes
      for (const pair of filesToVerify) {
        const srcHash = await this.sha256File(pair.src);
        const destHash = await this.sha256File(pair.dest);
        if (srcHash !== destHash) {
          throw new Error(
            `Error de verificación SHA-256 al copiar ${path.basename(pair.src)}.`,
          );
        }
      }

      // Step 10: Write and verify destination manifest
      const srcManifest = JSON.parse(
        await fsp.readFile(path.join(sourceDir, 'manifest.json'), 'utf-8'),
      ) as DataManifest;
      const destManifest: DataManifest = {
        ...srcManifest,
        dataDirectory: targetDir,
        updatedAt: new Date().toISOString(),
        appVersion: APP_VERSION,
      };
      await this.atomicWriteJson(path.join(targetDir, 'manifest.json'), destManifest);

      const destIntegrity = await this.checkIntegrityInDir(targetDir);
      if (!destIntegrity.ok) {
        throw new Error(
          `Verificación de integridad fallida en destino: ${destIntegrity.issues.join('; ')}`,
        );
      }

      // Step 11: Update configuration file ONLY after 100% verification
      this.configService.writeConfig(targetDir);

      // Step 12 & 13: Reinitialize storage service and verify read/write
      const status = await this.refreshState();
      if (status.state !== 'READY') {
        // Rollback config!
        this.configService.writeConfig(sourceDir);
        await this.refreshState();
        throw new Error('No se pudo inicializar el servicio de almacenamiento en el destino.');
      }

      // Verify write capability on new directory
      const writable = await this.testDirectoryWritable(targetDir);
      if (!writable) {
        this.configService.writeConfig(sourceDir);
        await this.refreshState();
        throw new Error('La prueba de lectura/escritura en el nuevo directorio falló.');
      }

      this.appendLog(
        `Migración (${options.mode}) completada desde ${sourceDir} hacia ${targetDir}. Archivos verificados: ${filesToVerify.length}.`,
      );

      // NEVER delete original directory automatically!
      return {
        success: true,
        mode: options.mode,
        sourceDirectory: sourceDir,
        targetDirectory: targetDir,
        verifiedFiles: filesToVerify.length,
        backupCreatedAt: backup.createdAt,
        originalPreserved: true,
      };
    } catch (err) {
      // Preserve original configuration & directory on any error
      this.configService.writeConfig(sourceDir);
      await this.refreshState();
      throw new BadRequestException(
        `La migración falló y se restauró la configuración original: ${(err as Error).message}`,
      );
    }
  }

  /**
   * Explicit manual cleanup of an old directory after a verified Move migration.
   * Refuses to delete the currently active data directory.
   */
  async cleanupOldDirectory(oldDirectory: string): Promise<{ removed: boolean }> {
    const activeDir = this.ensureReady();
    const resolvedOld = path.resolve(oldDirectory);
    if (resolvedOld.toLowerCase() === path.resolve(activeDir).toLowerCase()) {
      throw new BadRequestException(
        'No se puede eliminar el directorio de datos activo actualmente.',
      );
    }
    if (!fs.existsSync(path.join(resolvedOld, 'manifest.json'))) {
      throw new BadRequestException(
        'La carpeta indicada no parece ser un directorio de datos de QuestLog.',
      );
    }
    await fsp.rm(resolvedOld, { recursive: true, force: true });
    this.appendLog(`Directorio anterior eliminado manualmente por el usuario: ${resolvedOld}`);
    return { removed: true };
  }

  // =========================================================================
  // Stats & Integrity
  // =========================================================================

  async getStats(): Promise<StorageStatsResponse> {
    const dir = this.ensureReady();
    const entityCounts: Record<string, number> = {};
    for (const key of Object.keys(DATABASE_FILES) as DatabaseFileKey[]) {
      try {
        const val = await this.readEntity<unknown>(key);
        if (Array.isArray(val)) {
          entityCounts[key] = val.length;
        } else if (key === 'achievements' && typeof val === 'object' && val !== null) {
          const rpg = val as RpgDataFile;
          entityCounts[key] = rpg.achievements?.filter((a) => a.unlockedAt).length ?? 0;
        } else {
          entityCounts[key] = 1;
        }
      } catch {
        entityCounts[key] = 0;
      }
    }

    const totalSizeBytes = await this.getDirectorySizeBytes(dir);
    const backups = await this.listBackupsInDir(dir);
    const integrity = await this.checkIntegrityInDir(dir);
    const manifest = JSON.parse(
      await fsp.readFile(path.join(dir, 'manifest.json'), 'utf-8'),
    ) as DataManifest;

    return {
      dataDirectory: dir,
      backupDirectory: path.join(dir, 'backups'),
      totalSizeBytes,
      entityCounts,
      lastBackupAt: manifest.lastBackupAt ?? (backups[0]?.createdAt || null),
      backupCount: backups.length,
      integrityOk: integrity.ok,
      integrityIssues: integrity.issues,
      manifest,
    };
  }

  async validateIntegrity(): Promise<{ ok: boolean; issues: string[] }> {
    const dir = this.ensureReady();
    return this.checkIntegrityInDir(dir);
  }

  private async checkIntegrityInDir(
    dir: string,
  ): Promise<{ ok: boolean; issues: string[] }> {
    const issues: string[] = [];

    const manifestPath = path.join(dir, 'manifest.json');
    if (!fs.existsSync(manifestPath)) {
      issues.push('Falta manifest.json');
    } else {
      try {
        const m = JSON.parse(await fsp.readFile(manifestPath, 'utf-8')) as DataManifest;
        if (typeof m.schemaVersion !== 'number') {
          issues.push('manifest.json no tiene schemaVersion válido');
        }
      } catch {
        issues.push('manifest.json está corrupto (JSON inválido)');
      }
    }

    for (const [key, filename] of Object.entries(DATABASE_FILES) as [
      DatabaseFileKey,
      string,
    ][]) {
      const fp = path.join(dir, 'database', filename);
      if (!fs.existsSync(fp)) {
        issues.push(`Falta archivo de base de datos: ${filename}`);
        continue;
      }
      try {
        const parsed = JSON.parse(await fsp.readFile(fp, 'utf-8'));
        if (key === 'settings' || key === 'achievements') {
          if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
            issues.push(`${filename} debe ser un objeto JSON`);
          }
        } else if (!Array.isArray(parsed)) {
          issues.push(`${filename} debe ser un arreglo JSON`);
        }
      } catch {
        issues.push(`${filename} está corrupto (JSON inválido)`);
      }
    }

    return { ok: issues.length === 0, issues };
  }

  // =========================================================================
  // Helpers
  // =========================================================================

  private async testDirectoryWritable(dir: string): Promise<boolean> {
    const probe = path.join(dir, `.questlog-write-test-${randomUUID()}.tmp`);
    try {
      await fsp.writeFile(probe, 'ok', 'utf-8');
      await fsp.unlink(probe);
      return true;
    } catch {
      return false;
    }
  }

  private async getFreeSpaceBytes(dir: string): Promise<number | null> {
    try {
      const stats = await fsp.statfs(dir);
      return Number(stats.bavail) * Number(stats.bsize);
    } catch {
      return null;
    }
  }

  private async copyDirRecursive(
    srcDir: string,
    destDir: string,
    copiedPairs: { src: string; dest: string }[],
  ): Promise<void> {
    await fsp.mkdir(destDir, { recursive: true });
    const entries = await fsp.readdir(srcDir, { withFileTypes: true });
    for (const entry of entries) {
      const srcPath = path.join(srcDir, entry.name);
      const destPath = path.join(destDir, entry.name);
      if (entry.isDirectory()) {
        await this.copyDirRecursive(srcPath, destPath, copiedPairs);
      } else if (entry.isFile()) {
        await fsp.copyFile(srcPath, destPath);
        copiedPairs.push({ src: srcPath, dest: destPath });
      }
    }
  }

  private async sha256File(filePath: string): Promise<string> {
    const data = await fsp.readFile(filePath);
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  private async getDirectorySizeBytes(dir: string): Promise<number> {
    let total = 0;
    const entries = await fsp.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        total += await this.getDirectorySizeBytes(full);
      } else if (entry.isFile()) {
        const st = await fsp.stat(full);
        total += st.size;
      }
    }
    return total;
  }

  private appendLog(message: string): void {
    if (!this.dataDir) return;
    try {
      const logDir = path.join(this.dataDir, 'logs');
      if (!fs.existsSync(logDir)) return;
      const line = `[${new Date().toISOString()}] ${message}\n`;
      fs.appendFileSync(path.join(logDir, 'questlog.log'), line, 'utf-8');
    } catch {
      // non-fatal
    }
  }
}
