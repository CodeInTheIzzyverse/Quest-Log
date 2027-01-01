import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { execFile, spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { promisify } from 'util';
import { StorageService } from '../storage/storage.service';

const execFileAsync = promisify(execFile);

@Injectable()
export class SystemService {
  private readonly logger = new Logger(SystemService.name);

  constructor(private readonly storage: StorageService) {}

  private getPickFolderScriptPath(): string {
    // Works whether running from apps/backend or monorepo root
    const candidates = [
      path.resolve(process.cwd(), 'scripts', 'pick-folder.ps1'),
      path.resolve(process.cwd(), '..', '..', 'scripts', 'pick-folder.ps1'),
      path.resolve(__dirname, '..', '..', '..', '..', 'scripts', 'pick-folder.ps1'),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }
    throw new InternalServerErrorException(
      'No se encontró el script scripts/pick-folder.ps1 en el proyecto.',
    );
  }

  /**
   * Opens a native Windows folder picker dialog using scripts/pick-folder.ps1.
   * Returns { selectedPath, cancelled } cleanly, and logs + throws real errors on failure.
   */
  async pickFolder(
    initialPath?: string,
  ): Promise<{ selectedPath: string | null; cancelled: boolean }> {
    const scriptPath = this.getPickFolderScriptPath();
    const args = [
      '-NoProfile',
      '-STA',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      scriptPath,
    ];
    if (initialPath && fs.existsSync(initialPath)) {
      args.push('-InitialPath', path.resolve(initialPath));
    }

    try {
      const { stdout, stderr } = await execFileAsync('powershell.exe', args, {
        timeout: 300000, // 5 minutes for user to browse folders
        windowsHide: true,
        encoding: 'utf8',
      });

      if (stderr && stderr.trim()) {
        this.logger.warn(`pick-folder stderr: ${stderr.trim()}`);
      }

      const lines = stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      const selectedLine = lines.find((l) => l.startsWith('SELECTED:'));
      if (selectedLine) {
        const selected = selectedLine.slice('SELECTED:'.length).trim();
        return { selectedPath: selected || null, cancelled: false };
      }

      if (lines.includes('CANCELLED')) {
        return { selectedPath: null, cancelled: true };
      }

      return { selectedPath: null, cancelled: true };
    } catch (err) {
      const e = err as Error & { stderr?: string; code?: string };
      this.logger.error(
        `Error abriendo el selector nativo de carpetas: ${e.message}${e.stderr ? ` | stderr: ${e.stderr}` : ''}`,
      );
      throw new InternalServerErrorException(
        'No se pudo abrir el selector nativo de carpetas de Windows. Puedes pegar la ruta manualmente o revisar los logs del backend.',
      );
    }
  }

  /**
   * Opens a validated local directory in Windows Explorer.
   * Uses windowsVerbatimArguments so paths with spaces/accents never fall back to Documents.
   */
  openDirectoryInExplorer(targetPath: string): { opened: boolean; path: string } {
    const resolved = this.validateExistingLocalPath(targetPath);
    const stat = fs.statSync(resolved);
    const dirToOpen = stat.isDirectory() ? resolved : path.dirname(resolved);
    const child = spawn('explorer.exe', [`"${dirToOpen}"`], {
      detached: true,
      stdio: 'ignore',
      windowsVerbatimArguments: true,
    });
    child.unref();
    return { opened: true, path: dirToOpen };
  }

  openDataDirectory(): { opened: boolean; path: string } {
    const dir = this.storage.ensureReady();
    return this.openDirectoryInExplorer(dir);
  }

  openBackupDirectory(): { opened: boolean; path: string } {
    const dir = this.storage.ensureReady();
    return this.openDirectoryInExplorer(path.join(dir, 'backups'));
  }

  /**
   * Reveals a file (or opens a folder) in Windows Explorer.
   * CRITICAL: explorer.exe requires /select,"<path>" (quotes ONLY around the path,
   * NOT around /select,) — otherwise Windows silently falls back to opening Documents!
   */
  revealFileInExplorer(filePath: string): { revealed: boolean; path: string } {
    const resolved = this.validateExistingLocalPath(filePath);
    const stat = fs.statSync(resolved);
    if (stat.isDirectory()) {
      this.openDirectoryInExplorer(resolved);
      return { revealed: true, path: resolved };
    }
    const child = spawn('explorer.exe', [`/select,"${resolved}"`], {
      detached: true,
      stdio: 'ignore',
      windowsVerbatimArguments: true,
    });
    child.unref();
    return { revealed: true, path: resolved };
  }

  /**
   * Opens a local document with its default Windows application safely.
   * Rejects executable scripts/binaries for safety.
   */
  openLocalFile(filePath: string): { opened: boolean; path: string } {
    const resolved = this.validateExistingLocalPath(filePath);
    const stat = fs.statSync(resolved);
    if (stat.isDirectory()) {
      return this.openDirectoryInExplorer(resolved);
    }

    const blockedExtensions = new Set([
      '.exe',
      '.bat',
      '.cmd',
      '.ps1',
      '.vbs',
      '.js',
      '.msi',
      '.com',
      '.scr',
      '.reg',
    ]);
    const ext = path.extname(resolved).toLowerCase();
    if (blockedExtensions.has(ext)) {
      throw new BadRequestException(
        `Por seguridad, no se permite ejecutar archivos con extensión ${ext} directamente desde QuestLog.`,
      );
    }

    // Use PowerShell Start-Process with literal path (no shell interpolation, handles spaces & accents)
    const child = spawn(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        '& { param($p) Start-Process -FilePath $p }',
        resolved,
      ],
      { detached: true, stdio: 'ignore', windowsHide: true },
    );
    child.unref();
    return { opened: true, path: resolved };
  }

  private validateExistingLocalPath(rawPath: string): string {
    if (!rawPath || typeof rawPath !== 'string' || !rawPath.trim()) {
      throw new BadRequestException(
        'Debes proporcionar una ruta de archivo o carpeta válida.',
      );
    }
    const cleaned = rawPath.trim().replace(/^"(.*)"$/, '$1');
    if (/[\0\r\n]/.test(cleaned)) {
      throw new BadRequestException('La ruta contiene caracteres no permitidos.');
    }
    const resolved = path.resolve(cleaned);
    if (!fs.existsSync(resolved)) {
      throw new BadRequestException(
        `El archivo o carpeta ya no existe en el sistema de archivos: ${resolved}`,
      );
    }
    return resolved;
  }
}
