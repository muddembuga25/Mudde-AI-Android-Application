import { getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const GOOGLE_DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
] as const;

export const MUDDE_DRIVE_FOLDER_NAME = 'Mudde AI PDFs';

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of GOOGLE_DRIVE_SCOPES) {
  provider.addScope(scope);
}

// Memory-only OAuth access token cache (never persisted to localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export interface DriveUploadResult {
  id: string;
  name: string;
  webViewLink: string;
  folderName: string;
  replacedExisting: boolean;
}

export function initGoogleDriveAuth(
  onSignedIn?: (user: User, token: string) => void,
  onSignedOut?: () => void
) {
  return onAuthStateChanged(auth, (user) => {
    if (user && cachedAccessToken) {
      onSignedIn?.(user, cachedAccessToken);
    } else if (!isSigningIn) {
      if (!user) {
        cachedAccessToken = null;
      }
      onSignedOut?.();
    }
  });
}

export function getCachedDriveUser(): User | null {
  return auth.currentUser;
}

export function getCachedDriveAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearCachedDriveAccessToken(): void {
  cachedAccessToken = null;
}

export async function signInWithGoogleDrive(): Promise<{
  user: User;
  accessToken: string;
}> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Google Drive permission token was not returned. Please try again and allow Google Drive access.'
      );
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: credential.accessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function signOutGoogleDrive(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut();
}

async function driveJsonFetch(
  url: string,
  accessToken: string,
  init?: RequestInit
): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers ?? {}),
    },
  });
  if (res.status === 401) {
    cachedAccessToken = null;
    throw new Error('AUTH_EXPIRED');
  }
  return res;
}

async function getOrCreateMuddeFolder(accessToken: string): Promise<string> {
  const escaped = MUDDE_DRIVE_FOLDER_NAME.replace(/'/g, "\\'");
  const q = encodeURIComponent(
    `name='${escaped}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
  );
  const searchRes = await driveJsonFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=1`,
    accessToken
  );
  if (!searchRes.ok) {
    throw new Error(`Google Drive folder lookup failed (${searchRes.status}).`);
  }
  const searchData = (await searchRes.json()) as {
    files?: Array<{ id: string; name: string }>;
  };
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
  }

  const createRes = await driveJsonFetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: MUDDE_DRIVE_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    }
  );
  if (!createRes.ok) {
    throw new Error(`Could not create "${MUDDE_DRIVE_FOLDER_NAME}" folder in Google Drive.`);
  }
  const created = (await createRes.json()) as { id: string };
  return created.id;
}

export async function findExistingDrivePdf(
  accessToken: string,
  filename: string
): Promise<{ id: string; name: string; folderId: string } | null> {
  const folderId = await getOrCreateMuddeFolder(accessToken);
  const escapedName = filename.replace(/'/g, "\\'");
  const q = encodeURIComponent(
    `name='${escapedName}' and '${folderId}' in parents and trashed=false`
  );
  const res = await driveJsonFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=1`,
    accessToken
  );
  if (!res.ok) {
    throw new Error(`Google Drive file check failed (${res.status}).`);
  }
  const data = (await res.json()) as {
    files?: Array<{ id: string; name: string }>;
  };
  if (data.files && data.files.length > 0) {
    return {
      id: data.files[0].id,
      name: data.files[0].name,
      folderId,
    };
  }
  return null;
}

export async function uploadPdfToGoogleDrive(
  blob: Blob,
  filename: string,
  accessToken: string,
  options?: { overwriteFileId?: string }
): Promise<DriveUploadResult> {
  const folderId = await getOrCreateMuddeFolder(accessToken);
  const boundary = `mudde_ai_boundary_${Date.now()}`;

  const metadata = options?.overwriteFileId
    ? { name: filename, mimeType: 'application/pdf' }
    : { name: filename, mimeType: 'application/pdf', parents: [folderId] };

  const metaPart = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(
    metadata
  )}\r\n`;
  const mediaHeader = `--${boundary}\r\nContent-Type: application/pdf\r\n\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const body = new Blob([metaPart, mediaHeader, blob, closeDelimiter], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const endpoint = options?.overwriteFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
        options.overwriteFileId
      )}?uploadType=multipart&fields=id,name,webViewLink`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink';

  const res = await driveJsonFetch(endpoint, accessToken, {
    method: options?.overwriteFileId ? 'PATCH' : 'POST',
    body,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `Google Drive upload failed (${res.status})${errText ? `: ${errText.slice(0, 140)}` : ''}`
    );
  }

  const uploaded = (await res.json()) as {
    id: string;
    name: string;
    webViewLink?: string;
  };

  return {
    id: uploaded.id,
    name: uploaded.name || filename,
    webViewLink:
      uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`,
    folderName: MUDDE_DRIVE_FOLDER_NAME,
    replacedExisting: Boolean(options?.overwriteFileId),
  };
}
