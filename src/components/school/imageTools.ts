/** Reads and downsizes a school or student image for offline-first JSON sync. */
export async function readSchoolImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
  if (file.size > 8 * 1024 * 1024) throw new Error("Choose an image smaller than 8 MB.");

  const source = await new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("This image could not be opened."));
    };
    image.src = url;
  });

  const longest = 720;
  const scale = Math.min(1, longest / Math.max(source.width, source.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Image processing is unavailable in this browser.");
  // Base64 data URLs are about 4/3 the blob size. Keep the binary under 374
  // KiB so the persisted/uploaded data URL itself stays below 500 KiB.
  const maxBytes = 374 * 1024;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    const quality = Math.max(0.38, 0.78 - attempt * 0.06);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= maxBytes) {
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Could not prepare the image for saving."));
        reader.readAsDataURL(blob);
      });
    }
    canvas.width = Math.max(1, Math.round(canvas.width * 0.82));
    canvas.height = Math.max(1, Math.round(canvas.height * 0.82));
  }
  throw new Error("This image could not be compressed below the 500 KB upload limit.");
}

export function createAccessCode(length = 6): string {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const values = new Uint32Array(length);
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error("Secure code generation is unavailable in this browser.");
  }
  crypto.getRandomValues(values);
  return Array.from(values, (value) => alphabet[value % alphabet.length]).join("");
}
