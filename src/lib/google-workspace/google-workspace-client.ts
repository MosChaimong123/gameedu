import { db } from "@/lib/db";
import {
  decryptGoogleWorkspaceToken,
  encryptGoogleWorkspaceToken,
  refreshGoogleWorkspaceAccessToken,
} from "@/lib/google-workspace/google-sheets-oauth";

const ACCESS_TOKEN_REFRESH_SKEW_MS = 60_000;
const SPREADSHEET_ID_RE = /^[a-zA-Z0-9_-]{20,200}$/;
export const GRADEBOOK_SHEET_TABS = {
  scores: "คะแนน",
  assignments: "รายการงาน",
  metadata: "ข้อมูลระบบ",
} as const;

type GoogleSpreadsheetMetadataResponse = {
  spreadsheetId?: string;
  spreadsheetUrl?: string;
  properties?: { title?: string };
  sheets?: { properties?: { sheetId?: number; title?: string; index?: number } }[];
};

type GoogleDriveFilesResponse = {
  files?: {
    id?: string;
    name?: string;
    webViewLink?: string;
    modifiedTime?: string;
    capabilities?: { canEdit?: boolean };
  }[];
};

type GoogleDriveFileResponse = {
  id?: string;
  name?: string;
  mimeType?: string;
  trashed?: boolean;
  capabilities?: { canEdit?: boolean };
};

async function readJson(response: Response) {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) as unknown : null;
  } catch {
    return null;
  }
}

export async function getGoogleWorkspaceAccessToken(
  userId: string,
  fetcher: typeof fetch = fetch,
  now = new Date()
) {
  const connection = await db.googleWorkspaceConnection.findUnique({ where: { userId } });
  if (!connection || connection.status !== "ACTIVE") throw new Error("GOOGLE_WORKSPACE_NOT_CONNECTED");
  if (
    connection.accessTokenExpiresAt &&
    connection.accessTokenExpiresAt.getTime() > now.getTime() + ACCESS_TOKEN_REFRESH_SKEW_MS
  ) {
    return {
      connection,
      accessToken: decryptGoogleWorkspaceToken({
        ciphertext: connection.accessTokenCiphertext,
        iv: connection.accessTokenIv,
        tag: connection.accessTokenTag,
      }),
    };
  }
  if (!connection.refreshTokenCiphertext || !connection.refreshTokenIv || !connection.refreshTokenTag) {
    throw new Error("GOOGLE_REFRESH_TOKEN_MISSING");
  }

  try {
    const refreshToken = decryptGoogleWorkspaceToken({
      ciphertext: connection.refreshTokenCiphertext,
      iv: connection.refreshTokenIv,
      tag: connection.refreshTokenTag,
    });
    const refreshed = await refreshGoogleWorkspaceAccessToken(refreshToken, fetcher);
    const encrypted = encryptGoogleWorkspaceToken(refreshed.accessToken);
    const updated = await db.googleWorkspaceConnection.update({
      where: { id: connection.id },
      data: {
        accessTokenCiphertext: encrypted.ciphertext,
        accessTokenIv: encrypted.iv,
        accessTokenTag: encrypted.tag,
        accessTokenExpiresAt: refreshed.expiresAt,
        ...(refreshed.scopes.length > 0 ? { scopes: refreshed.scopes } : {}),
        status: "ACTIVE",
        lastValidatedAt: now,
        lastErrorCode: null,
      },
    });
    return { connection: updated, accessToken: refreshed.accessToken };
  } catch (error) {
    await db.googleWorkspaceConnection.update({
      where: { id: connection.id },
      data: {
        status: "ERROR",
        lastErrorCode: error instanceof Error ? error.message.split(":")[0] : "GOOGLE_TOKEN_REFRESH_FAILED",
      },
    });
    throw error;
  }
}

async function googleRequest<T>(
  userId: string,
  url: string,
  init: RequestInit = {},
  fetcher: typeof fetch = fetch
): Promise<{ connectionId: string; data: T }> {
  const { connection, accessToken } = await getGoogleWorkspaceAccessToken(userId, fetcher);
  const response = await fetcher(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers ?? {}),
    },
    signal: init.signal ?? AbortSignal.timeout(15_000),
  });
  const data = await readJson(response) as T;
  if (!response.ok) throw new Error(`GOOGLE_API_REQUEST_FAILED:${response.status}`);
  return { connectionId: connection.id, data };
}

export function normalizeSpreadsheetId(input: string) {
  const trimmed = input.trim();
  if (SPREADSHEET_ID_RE.test(trimmed)) return trimmed;
  try {
    const match = new URL(trimmed).pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
    return match?.[1] && SPREADSHEET_ID_RE.test(match[1]) ? match[1] : null;
  } catch {
    return null;
  }
}

function normalizeSpreadsheetMetadata(data: GoogleSpreadsheetMetadataResponse) {
  if (!data.spreadsheetId || !data.properties?.title) throw new Error("GOOGLE_SPREADSHEET_METADATA_INVALID");
  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties.title,
    url: data.spreadsheetUrl ?? `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
    sheets: (data.sheets ?? []).map((sheet) => ({
      id: sheet.properties?.sheetId ?? 0,
      title: sheet.properties?.title ?? "",
      index: sheet.properties?.index ?? 0,
    })),
  };
}

export async function getGoogleSpreadsheetMetadata(
  userId: string,
  spreadsheetId: string,
  fetcher: typeof fetch = fetch
) {
  const normalizedId = normalizeSpreadsheetId(spreadsheetId);
  if (!normalizedId) throw new Error("GOOGLE_SPREADSHEET_ID_INVALID");
  const driveFile = await googleRequest<GoogleDriveFileResponse>(
    userId,
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(normalizedId)}?fields=id,name,mimeType,trashed,capabilities(canEdit)`,
    {},
    fetcher
  );
  if (
    driveFile.data.mimeType !== "application/vnd.google-apps.spreadsheet" ||
    driveFile.data.trashed === true ||
    driveFile.data.capabilities?.canEdit !== true
  ) {
    throw new Error("GOOGLE_SPREADSHEET_NOT_EDITABLE");
  }
  const result = await googleRequest<GoogleSpreadsheetMetadataResponse>(
    userId,
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(normalizedId)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title,index)`,
    {},
    fetcher
  );
  return { connectionId: result.connectionId, spreadsheet: normalizeSpreadsheetMetadata(result.data) };
}

export async function createGoogleGradebookSpreadsheet(
  userId: string,
  title: string,
  fetcher: typeof fetch = fetch
) {
  const normalizedTitle = title.trim().slice(0, 100);
  if (!normalizedTitle) throw new Error("GOOGLE_SPREADSHEET_TITLE_REQUIRED");
  const result = await googleRequest<GoogleSpreadsheetMetadataResponse>(
    userId,
    "https://sheets.googleapis.com/v4/spreadsheets?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title,index)",
    {
      method: "POST",
      body: JSON.stringify({
        properties: { title: normalizedTitle },
        sheets: [{ properties: { title: "คะแนน" } }],
      }),
    },
    fetcher
  );
  return { connectionId: result.connectionId, spreadsheet: normalizeSpreadsheetMetadata(result.data) };
}

export async function listAccessibleGoogleSpreadsheets(
  userId: string,
  fetcher: typeof fetch = fetch
) {
  const query = "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false";
  const params = new URLSearchParams({
    q: query,
    spaces: "drive",
    orderBy: "modifiedTime desc",
    pageSize: "25",
    fields: "files(id,name,webViewLink,modifiedTime,capabilities(canEdit))",
  });
  const result = await googleRequest<GoogleDriveFilesResponse>(
    userId,
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    {},
    fetcher
  );
  return (result.data.files ?? []).flatMap((file) =>
    file.id && file.name && file.capabilities?.canEdit === true ? [{
      id: file.id,
      name: file.name,
      url: file.webViewLink ?? `https://docs.google.com/spreadsheets/d/${file.id}/edit`,
      modifiedTime: file.modifiedTime ?? null,
    }] : []
  );
}

export async function writeGoogleGradebookSnapshot(
  userId: string,
  input: {
    spreadsheetId: string;
    sourceRevision: string;
    jobKey: string;
    previousExport?: {
      sourceRevision: string;
      jobKey: string;
      scores?: (string | number | null)[][];
      assignments?: (string | number | null)[][];
    };
    scores: (string | number | null)[][];
    assignments: (string | number | null)[][];
    metadata: (string | number | null)[][];
  },
  fetcher: typeof fetch = fetch
) {
  const current = await getGoogleSpreadsheetMetadata(userId, input.spreadsheetId, fetcher);
  const existingTitles = new Set(current.spreadsheet.sheets.map((sheet) => sheet.title));
  const inputMetadata = new Map(input.metadata.flatMap((row) =>
    typeof row[0] === "string" ? [[row[0], String(row[1] ?? "")]] : []
  ));
  let existingSnapshot: Awaited<ReturnType<typeof readGoogleGradebookSnapshot>> | null = null;
  const hasStandardTabs = Object.values(GRADEBOOK_SHEET_TABS).every((title) => existingTitles.has(title));
  if (hasStandardTabs) {
    const currentSnapshot = await readGoogleGradebookSnapshot(userId, input.spreadsheetId, fetcher);
    existingSnapshot = currentSnapshot;
    const currentMetadata = new Map(currentSnapshot.metadata.flatMap((row) =>
      typeof row[0] === "string" ? [[row[0], String(row[1] ?? "")]] : []
    ));
    if (currentMetadata.get("ClassroomID") && currentMetadata.get("ClassroomID") !== inputMetadata.get("ClassroomID")) {
      throw new Error("GRADEBOOK_SHEET_IDENTITY_MISMATCH");
    }
    const matchesExport = (actual: (string | number | boolean | null)[][], expected: (string | number | null)[][]) => {
      const normalize = (rows: (string | number | boolean | null)[][]) => rows.map((row) => {
        const cells = row.map((value) => value == null ? "" : String(value));
        while (cells.at(-1) === "") cells.pop();
        return cells;
      });
      return JSON.stringify(normalize(actual)) === JSON.stringify(normalize(expected));
    };
    const hasLocalEdits = currentSnapshot.scores.length > 0 && (
      !input.previousExport ||
      currentMetadata.get("SourceRevision") !== input.previousExport.sourceRevision ||
      currentMetadata.get("JobKey") !== input.previousExport.jobKey ||
      (input.previousExport.scores && !matchesExport(currentSnapshot.scores, input.previousExport.scores)) ||
      (input.previousExport.assignments && !matchesExport(currentSnapshot.assignments, input.previousExport.assignments))
    );
    if (hasLocalEdits) throw new Error("GRADEBOOK_SHEET_HAS_UNIMPORTED_CHANGES");
  }
  const missingTitles = Object.values(GRADEBOOK_SHEET_TABS).filter((title) => !existingTitles.has(title));
  if (missingTitles.length > 0) {
    await googleRequest(
      userId,
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(input.spreadsheetId)}:batchUpdate`,
      {
        method: "POST",
        body: JSON.stringify({
          requests: missingTitles.map((title) => ({ addSheet: { properties: { title } } })),
        }),
      },
      fetcher
    );
  }

  // Keep the stable matching key for imports, but remove it from the teacher's view.
  const scoresSheet = missingTitles.includes(GRADEBOOK_SHEET_TABS.scores)
    ? (await getGoogleSpreadsheetMetadata(userId, input.spreadsheetId, fetcher)).spreadsheet.sheets.find((sheet) => sheet.title === GRADEBOOK_SHEET_TABS.scores)
    : current.spreadsheet.sheets.find((sheet) => sheet.title === GRADEBOOK_SHEET_TABS.scores);
  if (!scoresSheet) throw new Error("GOOGLE_GRADEBOOK_TABS_MISSING");
  await googleRequest(
    userId,
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(input.spreadsheetId)}:batchUpdate`,
    {
      method: "POST",
      body: JSON.stringify({ requests: [{ updateDimensionProperties: {
        range: { sheetId: scoresSheet.id, dimension: "COLUMNS", startIndex: 0, endIndex: 1 },
        properties: { hiddenByUser: true },
        fields: "hiddenByUser",
      } }] }),
    },
    fetcher
  );

  // Explicit empty strings clear cells left by students or assignments removed
  // since the previous export, without a separate destructive clear request.
  const replaceValues = (
    next: (string | number | null)[][],
    previous: (string | number | boolean | null)[][] = []
  ) => {
    const previousWidth = Math.max(0, ...previous.map((row) => row.length));
    return Array.from({ length: Math.max(next.length, previous.length) }, (_, index) => {
      const row = [...(next[index] ?? [])];
      while (row.length < previousWidth) row.push("");
      return row;
    });
  };

  // Replace all three tabs in one API request, including cells that became stale.
  await googleRequest(
    userId,
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(input.spreadsheetId)}/values:batchUpdate`,
    {
      method: "POST",
      body: JSON.stringify({
        valueInputOption: "RAW",
        includeValuesInResponse: false,
        data: [
          { range: `'${GRADEBOOK_SHEET_TABS.scores}'!A:ZZ`, majorDimension: "ROWS", values: replaceValues(input.scores, existingSnapshot?.scores) },
          { range: `'${GRADEBOOK_SHEET_TABS.assignments}'!A:ZZ`, majorDimension: "ROWS", values: replaceValues(input.assignments, existingSnapshot?.assignments) },
          { range: `'${GRADEBOOK_SHEET_TABS.metadata}'!A:ZZ`, majorDimension: "ROWS", values: replaceValues(input.metadata, existingSnapshot?.metadata) },
        ],
      }),
    },
    fetcher
  );

  const verifyRange = encodeURIComponent(`'${GRADEBOOK_SHEET_TABS.metadata}'!A1:B30`);
  const verified = await googleRequest<{ values?: (string | number | null)[][] }>(
    userId,
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(input.spreadsheetId)}/values/${verifyRange}?majorDimension=ROWS`,
    {},
    fetcher
  );
  const metadata = new Map(
    (verified.data.values ?? []).flatMap((row) =>
      typeof row[0] === "string" ? [[row[0], String(row[1] ?? "")]] : []
    )
  );
  if (metadata.get("SourceRevision") !== input.sourceRevision || metadata.get("JobKey") !== input.jobKey) {
    throw new Error("GOOGLE_SHEET_WRITE_VERIFICATION_FAILED");
  }
  return {
    spreadsheetId: current.spreadsheet.spreadsheetId,
    url: current.spreadsheet.url,
    verifiedSourceRevision: metadata.get("SourceRevision")!,
    verifiedJobKey: metadata.get("JobKey")!,
  };
}

type GoogleBatchGetValuesResponse = {
  valueRanges?: { range?: string; values?: (string | number | boolean | null)[][] }[];
};

export async function readGoogleGradebookSnapshot(
  userId: string,
  spreadsheetId: string,
  fetcher: typeof fetch = fetch
) {
  const normalizedId = normalizeSpreadsheetId(spreadsheetId);
  if (!normalizedId) throw new Error("GOOGLE_SPREADSHEET_ID_INVALID");
  const ranges = [
    `'${GRADEBOOK_SHEET_TABS.scores}'!A1:ZZ5001`,
    `'${GRADEBOOK_SHEET_TABS.assignments}'!A1:E501`,
    `'${GRADEBOOK_SHEET_TABS.metadata}'!A1:B30`,
  ];
  const params = new URLSearchParams({
    majorDimension: "ROWS",
    valueRenderOption: "UNFORMATTED_VALUE",
  });
  ranges.forEach((range) => params.append("ranges", range));
  const result = await googleRequest<GoogleBatchGetValuesResponse>(
    userId,
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(normalizedId)}/values:batchGet?${params.toString()}`,
    {},
    fetcher
  );
  const valueRanges = result.data.valueRanges ?? [];
  if (valueRanges.length !== ranges.length) throw new Error("GOOGLE_GRADEBOOK_TABS_MISSING");
  return {
    scores: valueRanges[0]?.values ?? [],
    assignments: valueRanges[1]?.values ?? [],
    metadata: valueRanges[2]?.values ?? [],
  };
}
