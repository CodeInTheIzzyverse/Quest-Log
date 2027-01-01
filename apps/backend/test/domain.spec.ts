import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { ConfigService } from '../src/storage/config.service';
import { StorageService } from '../src/storage/storage.service';
import { SettingsService } from '../src/settings/settings.service';
import { RpgService } from '../src/rpg/rpg.service';
import { SemestersService } from '../src/semesters/semesters.service';
import { SubjectsService } from '../src/subjects/subjects.service';
import { TasksService } from '../src/tasks/tasks.service';
import { PomodoroService } from '../src/pomodoro/pomodoro.service';
import { CalendarService } from '../src/calendar/calendar.service';
import { ProjectsService } from '../src/projects/projects.service';
import { AttachmentsService } from '../src/attachments/attachments.service';
import { SystemService } from '../src/system/system.service';

describe('QuestLog Domain Services Integration', () => {
  let tmpRoot: string;
  let storageService: StorageService;
  let settingsService: SettingsService;
  let rpgService: RpgService;
  let semestersService: SemestersService;
  let subjectsService: SubjectsService;
  let tasksService: TasksService;
  let pomodoroService: PomodoroService;
  let calendarService: CalendarService;
  let projectsService: ProjectsService;
  let attachmentsService: AttachmentsService;

  beforeEach(async () => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'questlog-domain-'));
    process.env.QUESTLOG_CONFIG_PATH = path.join(tmpRoot, 'cfg', 'questlog.config.json');

    const configService = new ConfigService();
    storageService = new StorageService(configService);
    await storageService.onModuleInit();
    await storageService.initializeDirectory(path.join(tmpRoot, 'QuestLogData'));

    settingsService = new SettingsService(storageService);
    rpgService = new RpgService(storageService, settingsService);
    semestersService = new SemestersService(storageService);
    subjectsService = new SubjectsService(storageService, rpgService);
    tasksService = new TasksService(storageService, settingsService, rpgService);
    pomodoroService = new PomodoroService(
      storageService,
      settingsService,
      tasksService,
      rpgService,
    );
    calendarService = new CalendarService(storageService);
    projectsService = new ProjectsService(storageService, settingsService, rpgService);
    const systemService = new SystemService(storageService);
    attachmentsService = new AttachmentsService(storageService, systemService);
  });

  afterEach(() => {
    delete process.env.QUESTLOG_CONFIG_PATH;
    if (fs.existsSync(tmpRoot)) {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('manages semesters, subjects, weekly schedules, and total enrolled credits', async () => {
    const sem = await semestersService.create({
      name: '2027-1',
      academicYear: 2027,
      academicPeriod: '1',
      startDate: '2027-01-01',
      endDate: '2027-06-30',
      status: 'active',
    });

    const subj = await subjectsService.create({
      semesterId: sem.id,
      name: 'Gestión de Proyectos',
      courseCode: 'ING-401',
      credits: 4,
      professor: 'Prof. García',
      enrollmentStatus: 'enrolled',
      schedules: [
        {
          id: 'slot-1',
          weekday: 1,
          startTime: '08:00',
          endTime: '10:00',
          location: 'Bloque 21-304',
          modality: 'in_person',
        },
      ],
    });

    const allSemesters = await semestersService.findAll();
    expect(allSemesters[0].totalCredits).toBe(4);
    expect(allSemesters[0].subjectCount).toBe(1);

    // Calendar feed must generate recurring class occurrences without duplicating records
    const feed = await calendarService.getUnifiedFeed({
      start: '2027-01-01',
      end: '2027-01-31',
    });
    const classOccurrences = feed.filter(
      (f) => f.sourceType === 'class_schedule' && f.sourceId === subj.id,
    );
    expect(classOccurrences.length).toBeGreaterThanOrEqual(4);
  });

  it('supports unlimited nested tasks, parent progress calculation, and prevents duplicate XP', async () => {
    const parent = await tasksService.create({ title: 'Proyecto Integrador II' });
    const child1 = await tasksService.create({
      title: 'Desarrollo Backend',
      parentTaskId: parent.id,
    });
    const child2 = await tasksService.create({
      title: 'Documentación',
      parentTaskId: parent.id,
    });
    const grandChild = await tasksService.create({
      title: 'Definir Entidades',
      parentTaskId: child1.id,
    });

    // Completing grandChild should update child1 to 100% and parent to 50%
    const res1 = await tasksService.update(grandChild.id, { status: 'completed' });
    expect(res1.rpgOutcome?.awarded).toBe(true);
    expect(res1.rpgOutcome?.xpGranted).toBe(5); // subtask XP

    const updatedChild1 = await tasksService.findOne(child1.id);
    expect(updatedChild1.progress).toBe(100);

    const updatedParent = await tasksService.findOne(parent.id);
    expect(updatedParent.progress).toBe(50);

    // Undo completion -> MUST revert XP via compensatory negative transaction!
    const xpBeforeUndo = (await rpgService.getProfile()).totalXp;
    const undoRes = await tasksService.update(grandChild.id, { status: 'in_progress' });
    expect(undoRes.rpgOutcome?.reverted).toBe(true);
    expect(undoRes.rpgOutcome?.xpGranted).toBe(-5);
    expect((await rpgService.getProfile()).totalXp).toBe(xpBeforeUndo - 5);

    // Ledger preserves full history including compensatory reversal
    const txHistory = await rpgService.getTransactions();
    expect(txHistory.some((tx) => tx.eventType === 'xp_reversal' && tx.xpAmount === -5)).toBe(true);

    // Re-complete grandChild -> grants +5 XP once for the new completion
    const res2 = await tasksService.update(grandChild.id, { status: 'completed' });
    expect(res2.rpgOutcome?.awarded).toBe(true);
    expect(res2.rpgOutcome?.xpGranted).toBe(5);
    expect((await rpgService.getProfile()).totalXp).toBe(xpBeforeUndo);

    // Attempting to trigger completion XP again while still completed -> NO duplicate!
    const dupCheck = await rpgService.awardXpForEntity({
      entityKey: `subtask:${grandChild.id}`,
      eventType: 'subtask_completed',
      xpAmount: 5,
      description: 'Duplicate test',
    });
    expect(dupCheck.awarded).toBe(false);
    expect(dupCheck.xpGranted).toBe(0);

    // Complete child2 -> parent progress becomes 100%
    await tasksService.update(child2.id, { status: 'completed' });
    const finalParent = await tasksService.findOne(parent.id);
    expect(finalParent.progress).toBe(100);
  });

  it('persists Pomodoro timer across restarts, accumulates focus time on task, and never grants XP on cancel', async () => {
    const task = await tasksService.create({ title: 'Estudiar Arquitectura' });

    // Start and cancel -> NO XP
    const cancelledSession = await pomodoroService.startSession({
      type: 'focus',
      plannedDurationSeconds: 1500,
      taskId: task.id,
    });
    await pomodoroService.cancelSession(cancelledSession.id);
    const profileAfterCancel = await rpgService.getProfile();
    expect(profileAfterCancel.totalXp).toBe(0);

    // Start a new focus session, verify active state restoration
    const active = await pomodoroService.startSession({
      type: 'focus',
      plannedDurationSeconds: 1500,
      taskId: task.id,
    });
    const restoredState = await pomodoroService.getActiveState();
    expect(restoredState.activeSession?.id).toBe(active.id);
    expect(restoredState.activeSession?.status).toBe('running');

    // Complete focus session -> accumulates focus seconds + grants XP
    const completed = await pomodoroService.completeSession(active.id, false);
    expect(completed.session.status).toBe('completed');
    expect(completed.rpgOutcome?.awarded).toBe(true);
    expect(completed.rpgOutcome?.xpGranted).toBe(10);

    const updatedTask = await tasksService.findOne(task.id);
    expect(updatedTask.accumulatedFocusSeconds).toBeGreaterThanOrEqual(1500);

    const history = await pomodoroService.getHistory();
    expect(history.length).toBeGreaterThanOrEqual(2);
  });

  it('calculates project progress from linked tasks and deliverables', async () => {
    const proj = await projectsService.create({
      name: 'Proyecto Integrador II',
      status: 'in_progress',
    });

    const t1 = await tasksService.create({
      title: 'API REST',
      projectId: proj.id,
      status: 'completed',
    });
    await tasksService.create({
      title: 'Frontend',
      projectId: proj.id,
      status: 'todo',
    });
    await projectsService.addDeliverable(proj.id, {
      name: 'Entrega 1',
      status: 'approved',
      progress: 100,
    });

    // Tasks avg = 50%, Deliverables avg = 100% => overall = 75%
    const enriched = await projectsService.findOne(proj.id);
    expect(enriched.linkedTaskCount).toBe(2);
    expect(enriched.completedTaskCount).toBe(1);
    expect(enriched.computedProgress).toBe(75);
    expect(t1.projectId).toBe(proj.id);
  });

  it('recalculates deliverable and project progress when toggling approved -> pending and reverts XP', async () => {
    const proj = await projectsService.create({ name: 'Lectuaria', status: 'in_progress' });
    const created = await projectsService.addDeliverable(proj.id, {
      name: 'Anteproyecto',
      status: 'approved',
      priority: 'high',
    });
    expect(created.deliverable.progress).toBe(100);
    expect(created.rpgOutcome?.awarded).toBe(true);
    expect((await projectsService.findOne(proj.id)).computedProgress).toBe(100);

    // Change approved -> pending: deliverable progress MUST become 0%, project progress 0%, XP reverted!
    const toggled = await projectsService.updateDeliverable(proj.id, created.deliverable.id, {
      status: 'pending',
    });
    expect(toggled.deliverable.progress).toBe(0);
    expect(toggled.rpgOutcome?.reverted).toBe(true);
    expect((await projectsService.findOne(proj.id)).computedProgress).toBe(0);
    expect((await rpgService.getProfile()).totalXp).toBe(0);

    // Edit document metadata
    const doc = await projectsService.addDocument(proj.id, {
      name: 'Anteproyecto v1',
      type: 'proposal',
      localPath: 'E:\\PersonalAccount\\UdeA\\S7\\ProyectoI\\Lectuaria - Anteproyecto.pdf',
    });
    const editedDoc = await projectsService.updateDocument(proj.id, doc.id, {
      name: 'Anteproyecto Final',
      type: 'report',
    });
    expect(editedDoc.name).toBe('Anteproyecto Final');
    expect(editedDoc.type).toBe('report');
  });

  it('edits calendar events, persists avatar/sound settings, and manages SHA-256 attachments', async () => {
    // Calendar edit
    const ev = await calendarService.createEvent({
      title: 'Parcial',
      category: 'personal',
      start: '2027-03-10T10:00:00',
      end: '2027-03-10T12:00:00',
    });
    const editedEv = await calendarService.updateEvent(ev.id, {
      category: 'exam',
      title: 'Parcial Final',
    });
    expect(editedEv.category).toBe('exam');
    expect(editedEv.title).toBe('Parcial Final');

    // Settings avatar & sound persistence
    await settingsService.updateSettings({
      defaultNotificationSound: 'quest-completed',
      soundVolume: 0.45,
      avatar: {
        avatarClass: 'knight',
        skinTone: '#fce0c5',
        hairColor: '#1e293b',
        cloakColor: '#10b981',
        accentColor: '#f59e0b',
        accessory: 'crown',
      },
    });
    const loadedSettings = await settingsService.getSettings();
    expect(loadedSettings.defaultNotificationSound).toBe('quest-completed');
    expect(loadedSettings.soundVolume).toBe(0.45);
    expect(loadedSettings.avatar.avatarClass).toBe('knight');
    expect(loadedSettings.avatar.accessory).toBe('crown');

    // Attachments upload, SHA-256 verification, and deletion
    const task = await tasksService.create({ title: 'Con adjunto' });
    const uploaded = await attachmentsService.upload({
      entityType: 'task',
      entityId: task.id,
      originalName: 'guia-estudio.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('contenido de prueba questlog', 'utf-8'),
    });
    expect(uploaded.sha256).toHaveLength(64);
    const dl = await attachmentsService.getFileForDownload(uploaded.id);
    expect(dl.integrityOk).toBe(true);
    expect(fs.existsSync(dl.filePath)).toBe(true);

    await attachmentsService.remove(uploaded.id);
    expect(fs.existsSync(dl.filePath)).toBe(false);
    expect(await attachmentsService.list('task', task.id)).toHaveLength(0);
  });
});
