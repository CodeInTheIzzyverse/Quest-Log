import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { ConfigService } from '../src/storage/config.service';
import { StorageService } from '../src/storage/storage.service';

describe('StorageService & ConfigService (Local JSON Persistence & Safety)', () => {
  let tmpRoot: string;
  let configPath: string;
  let dataDirA: string;
  let dataDirB: string;
  let configService: ConfigService;
  let storageService: StorageService;

  beforeEach(async () => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'questlog-test-'));
    configPath = path.join(tmpRoot, 'config', 'questlog.config.json');
    dataDirA = path.join(tmpRoot, 'DataA');
    dataDirB = path.join(tmpRoot, 'DataB');
    process.env.QUESTLOG_CONFIG_PATH = configPath;

    configService = new ConfigService();
    storageService = new StorageService(configService);
    await storageService.onModuleInit();
  });

  afterEach(() => {
    delete process.env.QUESTLOG_CONFIG_PATH;
    if (fs.existsSync(tmpRoot)) {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('starts in UNCONFIGURED state when no config exists', () => {
    const status = storageService.getStatus();
    expect(status.state).toBe('UNCONFIGURED');
    expect(status.configuredDirectory).toBeNull();
  });

  it('validates custom directory path and rejects project source directory', async () => {
    const validRes = await storageService.validatePath(dataDirA);
    expect(validRes.valid).toBe(true);
    expect(validRes.canCreate).toBe(true);

    // Reject path inside project directory
    const projectRoot = path.resolve(process.cwd(), '..', '..');
    const insideRepo = await storageService.validatePath(path.join(projectRoot, 'bad-data'));
    expect(insideRepo.valid).toBe(false);
    expect(insideRepo.error).toContain('código fuente');
  });

  it('rejects a file path as a directory', async () => {
    const filePath = path.join(tmpRoot, 'not-a-dir.txt');
    fs.writeFileSync(filePath, 'hello', 'utf-8');
    const res = await storageService.validatePath(filePath);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('archivo');
  });

  it('initializes custom data directory, creates full structure, and persists config separately', async () => {
    const status = await storageService.initializeDirectory(dataDirA);
    expect(status.state).toBe('READY');
    expect(status.configuredDirectory).toBe(path.resolve(dataDirA));
    expect(fs.existsSync(path.join(dataDirA, 'manifest.json'))).toBe(true);
    expect(fs.existsSync(path.join(dataDirA, 'database', 'tasks.json'))).toBe(true);
    expect(fs.existsSync(path.join(dataDirA, 'backups', 'manual'))).toBe(true);
    expect(fs.existsSync(path.join(dataDirA, 'backups', 'automatic'))).toBe(true);
    expect(fs.existsSync(path.join(dataDirA, 'attachments'))).toBe(true);
    expect(fs.existsSync(path.join(dataDirA, 'logs'))).toBe(true);

    // Config file must exist and contain ONLY config metadata, never user data
    const cfgRaw = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    expect(cfgRaw.dataDirectory).toBe(path.resolve(dataDirA));
    expect(cfgRaw.tasks).toBeUndefined();
  });

  it('performs atomic serialized writes and reads physically on disk', async () => {
    await storageService.initializeDirectory(dataDirA);

    // Run 10 concurrent updates to verify write serialization
    await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        storageService.updateEntity<{ id: number }[]>('tasks', (list) => [
          ...list,
          { id: idx },
        ]),
      ),
    );

    const tasks = await storageService.readEntity<{ id: number }[]>('tasks');
    expect(tasks).toHaveLength(10);

    // Verify physical JSON file on disk
    const diskContent = JSON.parse(
      fs.readFileSync(path.join(dataDirA, 'database', 'tasks.json'), 'utf-8'),
    );
    expect(diskContent).toHaveLength(10);
  });

  it('detects MISSING_DIRECTORY without initializing an empty database', async () => {
    await storageService.initializeDirectory(dataDirA);
    // Simulate disconnected drive / renamed folder
    const renamed = path.join(tmpRoot, 'DataA-Disconnected');
    fs.renameSync(dataDirA, renamed);

    const status = await storageService.refreshState();
    expect(status.state).toBe('MISSING_DIRECTORY');
    // Must NOT recreate the missing directory!
    expect(fs.existsSync(dataDirA)).toBe(false);
    // Config must remain intact
    expect(configService.readConfig()?.dataDirectory).toBe(path.resolve(dataDirA));
  });

  it('detects corrupted JSON files during integrity check', async () => {
    await storageService.initializeDirectory(dataDirA);
    fs.writeFileSync(path.join(dataDirA, 'database', 'tasks.json'), '{broken json', 'utf-8');

    const integrity = await storageService.validateIntegrity();
    expect(integrity.ok).toBe(false);
    expect(integrity.issues.some((i) => i.includes('tasks.json'))).toBe(true);

    const status = await storageService.refreshState();
    expect(status.state).toBe('CORRUPTED');
  });

  it('creates and restores backups safely', async () => {
    await storageService.initializeDirectory(dataDirA);
    await storageService.writeEntity('tasks', [{ id: 't1', title: 'Original' }]);

    const backup = await storageService.createBackup('manual', 'Test backup');
    expect(fs.existsSync(backup.path)).toBe(true);

    // Mutate data
    await storageService.writeEntity('tasks', [{ id: 't2', title: 'Modified' }]);
    expect(await storageService.readEntity('tasks')).toEqual([
      { id: 't2', title: 'Modified' },
    ]);

    // Restore backup
    const restored = await storageService.restoreBackup(backup.id);
    expect(restored.restoredFiles).toBeGreaterThanOrEqual(10);
    expect(await storageService.readEntity('tasks')).toEqual([
      { id: 't1', title: 'Original' },
    ]);
  });

  it('migrates data directory safely with SHA-256 verification and preserves original', async () => {
    await storageService.initializeDirectory(dataDirA);
    await storageService.writeEntity('tasks', [{ id: 'mig-1', title: 'Tarea Migrada' }]);
    fs.writeFileSync(path.join(dataDirA, 'attachments', 'doc.txt'), 'adjunto', 'utf-8');

    const result = await storageService.migrateDataDirectory({
      targetDirectory: dataDirB,
      mode: 'copy',
      preserveBackups: true,
    });

    expect(result.success).toBe(true);
    expect(result.originalPreserved).toBe(true);
    expect(result.verifiedFiles).toBeGreaterThanOrEqual(11);
    expect(fs.existsSync(dataDirA)).toBe(true);
    expect(fs.existsSync(path.join(dataDirB, 'attachments', 'doc.txt'))).toBe(true);
    expect(configService.readConfig()?.dataDirectory).toBe(path.resolve(dataDirB));

    const migratedTasks = await storageService.readEntity<{ id: string }[]>('tasks');
    expect(migratedTasks).toEqual([{ id: 'mig-1', title: 'Tarea Migrada' }]);
  });

  it('rolls back configuration if migration target already has data without confirmation', async () => {
    await storageService.initializeDirectory(dataDirA);
    // Create an existing QuestLog directory at dataDirB
    fs.mkdirSync(path.join(dataDirB, 'database'), { recursive: true });
    fs.writeFileSync(path.join(dataDirB, 'manifest.json'), '{}', 'utf-8');

    await expect(
      storageService.migrateDataDirectory({
        targetDirectory: dataDirB,
        mode: 'move',
        confirmOverwrite: false,
      }),
    ).rejects.toThrow();

    // Original config untouched
    expect(configService.readConfig()?.dataDirectory).toBe(path.resolve(dataDirA));
  });

  it('rejects paths with invalid Windows characters or nonexistent drives', async () => {
    const invalidChars = await storageService.validatePath('E:\\Bad<Path>\\Data');
    expect(invalidChars.valid).toBe(false);

    const nonexistentDrive = await storageService.validatePath('Q:\\DefinitelyMissingDrive\\QuestLog');
    expect(nonexistentDrive.valid).toBe(false);
  });

  it('migrates legacy v1 projects.json safely to v2 (strips agileItems/currentSprint without losing project data)', async () => {
    await storageService.initializeDirectory(dataDirA);
    // Simulate v1 manifest + legacy project with agileItems & currentSprint
    const manifestPath = path.join(dataDirA, 'manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
    manifest.schemaVersion = 1;
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

    const projectsPath = path.join(dataDirA, 'database', 'projects.json');
    fs.writeFileSync(
      projectsPath,
      JSON.stringify([
        {
          id: 'p1',
          name: 'Proyecto Legacy',
          status: 'in_progress',
          currentSprint: 'Sprint 1',
          agileItems: [{ id: 'a1', title: 'Old Epic' }],
          deliverables: [{ id: 'd1', name: 'Entrega 1', status: 'pending', progress: 0 }],
          documents: [],
          repositories: [],
          activityLog: [],
        },
      ]),
    );

    const status = await storageService.refreshState();
    expect(status.state).toBe('READY');
    expect(status.manifest?.schemaVersion).toBe(2);

    const migratedProjects = JSON.parse(fs.readFileSync(projectsPath, 'utf-8'));
    expect(migratedProjects).toHaveLength(1);
    expect(migratedProjects[0].name).toBe('Proyecto Legacy');
    expect(migratedProjects[0].agileItems).toBeUndefined();
    expect(migratedProjects[0].currentSprint).toBeUndefined();
    expect(migratedProjects[0].deliverables[0].priority).toBe('medium');
  });

  it('resets ONLY QuestLog data and returns to UNCONFIGURED without touching unrelated files', async () => {
    await storageService.initializeDirectory(dataDirA);
    const unrelatedFile = path.join(dataDirA, 'mi-nota-externa.txt');
    fs.writeFileSync(unrelatedFile, 'no borrar', 'utf-8');

    const res = await storageService.resetApplicationData({ deleteBackups: false });
    expect(res.reset).toBe(true);
    expect(storageService.getStatus().state).toBe('UNCONFIGURED');
    expect(fs.existsSync(configPath)).toBe(false);
    expect(fs.existsSync(path.join(dataDirA, 'database'))).toBe(false);
    expect(fs.existsSync(path.join(dataDirA, 'manifest.json'))).toBe(false);
    // Unrelated file & backups preserved!
    expect(fs.existsSync(unrelatedFile)).toBe(true);
    expect(fs.existsSync(path.join(dataDirA, 'backups'))).toBe(true);
  });
});
