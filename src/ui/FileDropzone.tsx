import React, { useEffect, useRef, useState } from 'react';

export interface UploadedFileItem {
  id: string;
  name: string;
  size: number;
  ext: string;
  progress: number;
  status: 'uploading' | 'done';
  previewUrl?: string;
}

interface FileDropzoneProps {
  files: UploadedFileItem[];
  onChange: React.Dispatch<React.SetStateAction<UploadedFileItem[]>>;
  isVi: boolean;
}

const TYPE_COLOR: Record<string, string> = {
  pdf: '#E5484D',
  png: '#3D8BFF',
  jpg: '#22A06B',
  jpeg: '#22A06B',
  webp: '#22A06B',
  fig: '#8B6CFF',
  cad: '#F59E0B',
  step: '#F59E0B',
};

function formatSize(bytes: number): string {
  return bytes > 1048576
    ? `${(bytes / 1048576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const FileDropzone: React.FC<FileDropzoneProps> = ({ files, onChange, isVi }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const depthRef = useRef(0);
  const rafsRef = useRef<number[]>([]);
  const [isOver, setIsOver] = useState(false);

  useEffect(
    () => () => {
      rafsRef.current.forEach((id) => window.cancelAnimationFrame(id));
      rafsRef.current = [];
    },
    []
  );

  const ingestFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    Array.from(fileList).forEach((file) => {
      const id = `f-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const ext = (file.name.split('.').pop() || 'file').toLowerCase();
      const isImage = file.type.startsWith('image/');

      const pushItem = (previewUrl?: string) => {
        const entry: UploadedFileItem = {
          id,
          name: file.name,
          size: file.size || 24576,
          ext,
          progress: 0,
          status: 'uploading',
          previewUrl,
        };
        onChange((prev) => [entry, ...prev].slice(0, 4));

        const t0 = performance.now();
        const duration = reduced ? 240 : 1200 + Math.random() * 700;
        const step = (now: number) => {
          const p = Math.min(1, (now - t0) / duration);
          onChange((prev) =>
            prev.map((it) =>
              it.id === id
                ? { ...it, progress: p, status: p >= 1 ? 'done' : 'uploading' }
                : it
            )
          );
          if (p < 1) {
            const rid = window.requestAnimationFrame(step);
            rafsRef.current.push(rid);
          }
        };
        const rid = window.requestAnimationFrame(step);
        rafsRef.current.push(rid);
      };

      if (isImage && file.size < 4 * 1024 * 1024) {
        const reader = new FileReader();
        reader.onload = () => pushItem(typeof reader.result === 'string' ? reader.result : undefined);
        reader.onerror = () => pushItem(undefined);
        reader.readAsDataURL(file);
      } else {
        pushItem(undefined);
      }
    });
  };

  return (
    <div className={`f3-u032 ${isOver ? 'is-over' : ''}`}>
      <button
        type="button"
        className="f3-u032-zone"
        onClick={() => inputRef.current?.click()}
        onDragEnter={(e) => {
          e.preventDefault();
          depthRef.current += 1;
          setIsOver(true);
        }}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={() => {
          depthRef.current -= 1;
          if (depthRef.current <= 0) {
            depthRef.current = 0;
            setIsOver(false);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          depthRef.current = 0;
          setIsOver(false);
          ingestFiles(e.dataTransfer.files);
        }}
      >
        <svg className="f3-u032-dash" aria-hidden="true">
          <rect width="100%" height="100%" rx="20" />
        </svg>
        <span className="f3-u032-orb" aria-hidden="true">
          <svg viewBox="0 0 28 28">
            <path d="M8.5 20.5H7a5 5 0 0 1-.6-10 7 7 0 0 1 13.4-1.6A5.5 5.5 0 0 1 21 20.5h-1.5M14 13v10M10.5 16.5L14 13l3.5 3.5" />
          </svg>
        </span>
        <b>
          {isVi ? (
            <>
              Kéo thả tệp vào đây hoặc <em>chọn tệp</em>
            </>
          ) : (
            <>
              Drag files here or <em>browse</em>
            </>
          )}
        </b>
        <small>PNG, JPG, PDF, FIG · {isVi ? 'tối đa 50 MB' : 'up to 50 MB each'}</small>
      </button>

      <input
        ref={inputRef}
        type="file"
        multiple
        tabIndex={-1}
        aria-hidden="true"
        className="f3-u032-file"
        onChange={(e) => {
          ingestFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {files.length > 0 && (
        <ul className="f3-u032-list" aria-live="polite">
          {files.map((item) => (
            <li
              key={item.id}
              className={`f3-u032-row ${item.status === 'done' ? 'done' : ''}`}
              style={{ '--p': item.progress.toFixed(3) } as React.CSSProperties}
            >
              {item.previewUrl ? (
                <img
                  src={item.previewUrl}
                  alt={item.name}
                  className="w-9 h-10 rounded-lg object-cover shrink-0 border"
                  style={{ borderColor: 'var(--line-strong)' }}
                />
              ) : (
                <span
                  className="f3-u032-ic"
                  style={{ '--c': TYPE_COLOR[item.ext] || '#64748b' } as React.CSSProperties}
                  aria-hidden="true"
                >
                  {item.ext.slice(0, 3).toUpperCase()}
                </span>
              )}

              <span className="f3-u032-meta">
                <b>{item.name}</b>
                <small>
                  {item.status === 'done'
                    ? `${formatSize(item.size)} · ${isVi ? 'Đã tải lên' : 'Uploaded'}`
                    : `${formatSize(item.size * item.progress)} / ${formatSize(item.size)} · ${Math.round(
                        item.progress * 100
                      )}%`}
                </small>
              </span>

              <span className="f3-u032-st">
                {item.status === 'done' ? (
                  <svg viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M3.5 8.4l3 3 6-6.4" />
                  </svg>
                ) : (
                  <span className="f3-u032-spin" aria-hidden="true" />
                )}
              </span>

              <button
                type="button"
                aria-label={isVi ? 'Xóa tệp' : 'Remove file'}
                onClick={() => onChange((prev) => prev.filter((f) => f.id !== item.id))}
                className="w-6 h-6 rounded-full border-0 bg-transparent text-xs cursor-pointer opacity-60 hover:opacity-100"
                style={{ color: 'var(--fg-muted)' }}
              >
                ✕
              </button>

              <span className="f3-u032-bar" aria-hidden="true" />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
