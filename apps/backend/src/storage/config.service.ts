import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import {
  APP_VERSION,
  AppConfigFile,
  CONFIG_SCHEMA_VERSION,
} from '@questlog/shared';
import { randomUUID } from 'crypto';

/**
 * ConfigService manages ONLY the tiny configuration file outside the data directory
 * and outside the project source directory:
 *   %LOCALAPPDATA%\QuestLog\questlog.config.json
 *
 * IMPORTANT: This file NEVER stores tasks, subjects, projects, Pomodoro sessions,
 * XP transactions, attachments, or any other user-generated application data.
 */
@Injectable()
export class ConfigService {
  private readonly logger = new Logger(ConfigService.name);

  getConfigPath(): string {
    if (process.env.QUESTLOG_CONFIG_PATH) {
      return path.resolve(process.env.QUESTLOG_CONFIG_PATH);
    }
    const localAppData =
      process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    return path.join(localAppData, 'QuestLog', 'questlog.config.json');
  }

  readConfig(): AppConfigFile | null {
    const configPath = this.getConfigPath();
    if (!fs.existsSync(configPath)) {
      return null;
    }
    try {
      const raw = fs.readFileSync(configPath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<AppConfigFile>;
      if (!parsed || typeof parsed.dataDirectory !== 'string' || !parsed.dataDirectory.trim()) {
        return null;
      }
      return {
        dataDirectory: parsed.dataDirectory,
        configSchemaVersion: parsed.configSchemaVersion ?? CONFIG_SCHEMA_VERSION,
        lastSuccessfulStartup: parsed.lastSuccessfulStartup ?? new Date().toISOString(),
        installedAt: parsed.installedAt ?? new Date().toISOString(),
        appVersion: parsed.appVersion ?? APP_VERSION,
      };
    } catch (err) {
      this.logger.error(`Error leyendo configuración en ${configPath}: ${(err as Error).message}`);
      return null;
    }
  }

  writeConfig(dataDirectory: string): AppConfigFile {
    const configPath = this.getConfigPath();
    const configDir = path.dirname(configPath);
    fs.mkdirSync(configDir, { recursive: true });

    const existing = this.readConfig();
    const now = new Date().toISOString();

    const config: AppConfigFile = {
      dataDirectory: path.resolve(dataDirectory),
      configSchemaVersion: CONFIG_SCHEMA_VERSION,
      lastSuccessfulStartup: now,
      installedAt: existing?.installedAt ?? now,
      appVersion: APP_VERSION,
    };

    // Atomic temp-file replacement
    const tmpPath = `${configPath}.tmp.${randomUUID()}`;
    fs.writeFileSync(tmpPath, JSON.stringify(config, null, 2), 'utf-8');
    fs.renameSync(tmpPath, configPath);

    return config;
  }

  touchLastStartup(): void {
    const existing = this.readConfig();
    if (existing) {
      this.writeConfig(existing.dataDirectory);
    }
  }

  deleteConfig(): void {
    const configPath = this.getConfigPath();
    if (fs.existsSync(configPath)) {
      fs.unlinkSync(configPath);
    }
  }
}
