import { DEFAULT_MOCK_AGENT_APPLICATION } from './agentFixtures';
import type { AgentApplication, ApplicationStatus, DocumentUploadMeta } from './types';

const STORAGE_KEY = 'buybuild_agent_application_v1';

export class AgentService {
  /**
   * Loads the current Agent Application from LocalStorage or returns default mock
   */
  static loadApplication(): AgentApplication {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        return JSON.parse(stored) as AgentApplication;
      }
    } catch {
      // Fallback on JSON parse or storage error
    }
    return DEFAULT_MOCK_AGENT_APPLICATION;
  }

  /**
   * Saves the current Agent Application draft to LocalStorage
   */
  static saveDraft(application: AgentApplication): Promise<AgentApplication> {
    return new Promise((resolve) => {
      setTimeout(() => {
        const updated: AgentApplication = {
          ...application,
          updatedAt: new Date().toISOString(),
        };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // Ignore localStorage errors in restricted environments
        }
        resolve(updated);
      }, 300);
    });
  }

  /**
   * Updates a specific section of the Agent Application and persists
   */
  static updateSection<K extends keyof AgentApplication>(
    section: K,
    data: AgentApplication[K]
  ): Promise<AgentApplication> {
    const current = this.loadApplication();
    const updated: AgentApplication = {
      ...current,
      [section]: data,
      updatedAt: new Date().toISOString(),
    };
    return this.saveDraft(updated);
  }

  /**
   * Simulates uploading a document file with status indicators
   */
  static simulateUpload(
    fileName: string,
    fileSizeBytes: number
  ): Promise<DocumentUploadMeta> {
    return new Promise((resolve, reject) => {
      // Validation: 10MB Limit
      if (fileSizeBytes > 10 * 1024 * 1024) {
        return reject(new Error('File exceeds maximum size limit of 10 MB'));
      }

      // Format size
      const sizeMB = (fileSizeBytes / (1024 * 1024)).toFixed(1);
      const sizeStr = `${sizeMB} MB`;

      setTimeout(() => {
        resolve({
          fileId: `doc_${Math.floor(100000 + Math.random() * 900000)}`,
          fileName,
          fileSize: sizeStr,
          uploadedAt: new Date().toISOString(),
          status: 'uploaded',
        });
      }, 700);
    });
  }

  /**
   * Submits the Agent Application for verification
   */
  static submitApplication(): Promise<AgentApplication> {
    return new Promise((resolve) => {
      setTimeout(() => {
        const current = this.loadApplication();
        const submitted: AgentApplication = {
          ...current,
          status: 'submitted',
          submittedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        this.saveDraft(submitted);
        resolve(submitted);
      }, 800);
    });
  }

  /**
   * Forces the application status for testing (e.g. approved, identity_review, etc.)
   */
  static forceStatus(status: ApplicationStatus): AgentApplication {
    const current = this.loadApplication();
    const updated: AgentApplication = {
      ...current,
      status,
      updatedAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore errors
    }
    return updated;
  }

  /**
   * Resets the onboarding state back to initial draft
   */
  static resetApplication(): AgentApplication {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore errors
    }
    return DEFAULT_MOCK_AGENT_APPLICATION;
  }
}
