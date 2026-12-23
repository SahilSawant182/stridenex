"use client";

interface MobileDownloadPayload {
  filename: string;
  mimeType?: string;
  data?: string;
  encoding?: "utf8" | "base64";
  url?: string;
}

function getMobileWebViewBridge(): { postMessage: (msg: string) => void } | null {
  if (typeof window === "undefined") return null;
  const rnWebView = (window as unknown as { ReactNativeWebView?: { postMessage?: (msg: string) => void } })
    .ReactNativeWebView;
  if (rnWebView && typeof rnWebView.postMessage === "function") {
    return rnWebView as { postMessage: (msg: string) => void };
  }
  return null;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      if (commaIdx !== -1) {
        resolve(result.slice(commaIdx + 1));
      } else {
        reject(new Error("Invalid base64 data URL"));
      }
    };
    reader.onerror = () => reject(reader.error || new Error("Failed to read file data"));
    reader.readAsDataURL(blob);
  });
}

function triggerBrowserDownload(blob: Blob, filename: string) {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
}

/**
 * Downloads text content (such as CSV) on desktop browsers or forwards it to
 * ReactNativeWebView when running inside the StrideNex mobile wrapper.
 */
export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string = "text/csv;charset=utf-8;"
) {
  const bridge = getMobileWebViewBridge();
  if (bridge) {
    const payload: MobileDownloadPayload = {
      type: "DOWNLOAD_FILE",
      filename,
      mimeType,
      data: content,
      encoding: "utf8",
    } as MobileDownloadPayload & { type: string };
    bridge.postMessage(JSON.stringify(payload));
    return;
  }

  const blob = new Blob([content], { type: mimeType });
  triggerBrowserDownload(blob, filename);
}

/**
 * Downloads a remote asset (such as a referral card image) through the
 * proxy-download route on desktop, or posts base64/url to ReactNativeWebView on mobile.
 */
export async function downloadRemoteFile(
  url: string,
  filename: string,
  mimeType: string = "image/png"
) {
  const bridge = getMobileWebViewBridge();
  const proxyUrl = `/api/proxy-download?url=${encodeURIComponent(url)}&filename=${encodeURIComponent(filename)}`;

  if (bridge) {
    try {
      const response = await fetch(proxyUrl);
      if (!response.ok) {
        throw new Error(`Download failed (${response.status})`);
      }
      const blob = await response.blob();
      const base64Data = await blobToBase64(blob);
      bridge.postMessage(
        JSON.stringify({
          type: "DOWNLOAD_FILE",
          filename,
          mimeType: blob.type || mimeType,
          data: base64Data,
          encoding: "base64",
          url,
        })
      );
      return;
    } catch {
      bridge.postMessage(
        JSON.stringify({
          type: "DOWNLOAD_FILE",
          filename,
          mimeType,
          url,
        })
      );
      return;
    }
  }

  const response = await fetch(proxyUrl);
  if (!response.ok) {
    throw new Error(`Download failed (${response.status})`);
  }
  const blob = await response.blob();
  triggerBrowserDownload(blob, filename);
}
