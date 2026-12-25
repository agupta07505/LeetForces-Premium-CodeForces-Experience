import type { CfSubmitResult, ProblemData } from './types';

export const MESSAGE_CHANNEL = 'leetforces:v1';

export type HostToWorkspaceMessage =
  | { channel: typeof MESSAGE_CHANNEL; nonce: string; type: 'PROBLEM_DATA'; payload: ProblemData }
  | {
      channel: typeof MESSAGE_CHANNEL;
      nonce: string;
      type: 'CF_TOKENS';
      payload: { csrfToken: string | null; ftaa: string | null; bfaa: string | null; tta: string | null };
    }
  | {
      channel: typeof MESSAGE_CHANNEL;
      nonce: string;
      type: 'SUBMIT_RESULT';
      requestId: string;
      payload: CfSubmitResult;
    }
  | {
      channel: typeof MESSAGE_CHANNEL;
      nonce: string;
      type: 'ORACLE_RESULT';
      requestId: string;
      payload: {
        oracle: {
          submissionId: number;
          lang: 'java' | 'cpp' | 'python' | 'javascript';
          code: string;
          author?: string;
          url: string;
        } | null;
        error?: string;
      };
    };

export type WorkspaceToHostMessage =
  | { channel: typeof MESSAGE_CHANNEL; nonce: string; type: 'WORKSPACE_READY' }
  | { channel: typeof MESSAGE_CHANNEL; nonce: string; type: 'CLOSE_OVERLAY' }
  | { channel: typeof MESSAGE_CHANNEL; nonce: string; type: 'NAVIGATE_URL'; url: string }
  | { channel: typeof MESSAGE_CHANNEL; nonce: string; type: 'REVEAL_NATIVE_QUICK_SUBMIT' }
  | { channel: typeof MESSAGE_CHANNEL; nonce: string; type: 'OPEN_ORIGINAL_SUBMIT'; code: string; url: string }
  | {
      channel: typeof MESSAGE_CHANNEL;
      nonce: string;
      type: 'SUBMIT_SOLUTION';
      requestId: string;
      payload: {
        contestId: string;
        problemIndex: string;
        siteType: ProblemData['siteType'];
        programTypeId: string;
        sourceCode: string;
        userHandle: string | null;
      };
    }
  | {
      channel: typeof MESSAGE_CHANNEL;
      nonce: string;
      type: 'FETCH_ORACLE_SOURCE';
      requestId: string;
      payload: {
        contestId: string;
        problemIndex: string;
        siteType: ProblemData['siteType'];
        candidates: Array<{ id: number; lang: 'java' | 'cpp' | 'python' | 'javascript' }>;
      };
    };

export type RuntimeMessage =
  | { type: 'OPEN_FOLDER_PICKER' }
  | { type: 'OPEN_SETTINGS_PAGE'; section?: string }
  | { type: 'FS_HANDLE_UPDATED'; folderName: string }
  | { type: 'GET_CURRENT_PROBLEM' }
  | { type: 'SET_AUTO_OPEN'; enabled: boolean }
  | { type: 'REOPEN_OVERLAY_ON_ACTIVE_TAB' }
  | { type: 'OPEN_WORKSPACE_TAB'; problemKey?: string }
  | {
      type: 'FETCH_JSON';
      url: string;
      method?: 'GET' | 'POST';
      headers?: Record<string, string>;
      body?: string;
    };
