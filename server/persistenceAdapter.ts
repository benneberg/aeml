import fs from "fs";
import path from "path";
import type {
  ArchitecturalDecision,
  IncidentHistory,
  OverrideAuditLog,
  PullRequest,
  PullRequestDecision,
  Repository,
  SeverityWeights,
  SystemAlert
} from "../src/types";

const DATA_DIR = path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "aeml_db.json");
const DB_TMP_FILE = path.join(DATA_DIR, "aeml_db.json.tmp");

export interface StoredState {
  pastPRs?: PullRequestDecision[];
  mockPRs?: PullRequest[];
  repositories?: Repository[];
  alerts?: SystemAlert[];
  architecturalDecisions?: ArchitecturalDecision[];
  incidentHistories?: IncidentHistory[];
  overrideLogs?: OverrideAuditLog[];
  globalSeverityWeights?: SeverityWeights;
}

export class PersistenceAdapter {
  constructor() {
    this.ensureDirectoryExists();
  }

  private ensureDirectoryExists(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
    } catch (err) {
      console.error("AEML Persistence: Could not create data directory:", err);
    }
  }

  public load(): StoredState | null {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, "utf-8");
        const parsed = JSON.parse(raw) as StoredState;
        return parsed;
      }
    } catch (err) {
      console.error("AEML Persistence: Error loading state from disk:", err);
    }
    return null;
  }

  /**
   * Atomically persist state by writing to a temp file and renaming over the target DB file.
   */
  public save(state: StoredState): void {
    try {
      this.ensureDirectoryExists();
      const serialized = JSON.stringify(state, null, 2);
      fs.writeFileSync(DB_TMP_FILE, serialized, "utf-8");
      fs.renameSync(DB_TMP_FILE, DB_FILE);
    } catch (err) {
      console.error("AEML Persistence: Error writing state to disk:", err);
      try {
        if (fs.existsSync(DB_TMP_FILE)) {
          fs.unlinkSync(DB_TMP_FILE);
        }
      } catch {
        // Ignore cleanup failure
      }
    }
  }

  /**
   * Safely merge partial state updates into disk storage atomically.
   */
  public update(patch: Partial<StoredState>): StoredState {
    const current = this.load() ?? {};
    const next: StoredState = { ...current, ...patch };
    this.save(next);
    return next;
  }
}

export const persistenceAdapter = new PersistenceAdapter();
