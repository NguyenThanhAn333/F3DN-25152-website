export const USERNAME_COOLDOWN_DAYS = 90; // 3 months
export const DISPLAY_NAME_COOLDOWN_DAYS = 7; // 7 days

export interface CooldownInfo {
  locked: boolean;
  daysLeft: number;
  unlockDateStr: string;
}

export function getCooldownInfo(
  changedAt: string | undefined,
  cooldownDays: number
): CooldownInfo {
  if (!changedAt) {
    return { locked: false, daysLeft: 0, unlockDateStr: '' };
  }
  const lastMs = Date.parse(changedAt);
  if (!Number.isFinite(lastMs)) {
    return { locked: false, daysLeft: 0, unlockDateStr: '' };
  }
  const cooldownMs = cooldownDays * 24 * 60 * 60 * 1000;
  const unlockMs = lastMs + cooldownMs;
  const remaining = unlockMs - Date.now();
  if (remaining <= 0) {
    return { locked: false, daysLeft: 0, unlockDateStr: '' };
  }
  const daysLeft = Math.max(1, Math.ceil(remaining / (24 * 60 * 60 * 1000)));
  const d = new Date(unlockMs);
  const unlockDateStr = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  return { locked: true, daysLeft, unlockDateStr };
}

export function compressAvatarFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Vui lòng chọn tệp hình ảnh (PNG, JPG, WebP).'));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      reject(new Error('Ảnh quá lớn (tối đa 10 MB).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Không thể đọc tệp ảnh.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Tệp ảnh không hợp lệ.'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
        resolve(dataUrl);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}
