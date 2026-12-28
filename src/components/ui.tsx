"use client";

import type { ReactNode } from "react";
import { sound } from "@/client/audio";

export function Screen({ title, onBack, children, wide, actions }: { title: string; onBack: () => void; children: ReactNode; wide?: boolean; actions?: ReactNode }) {
  return (
    <div className="absolute inset-0 flex items-stretch justify-center bg-black/25 p-2 sm:p-5">
      <div className={`panel pop flex w-full flex-col ${wide ? "max-w-6xl" : "max-w-3xl"}`}>
        <div className="flex items-center gap-3 border-b-[3px] border-[var(--ink)] px-4 py-3">
          <button
            className="btn btn-sm"
            onClick={() => {
              sound.play("click");
              onBack();
            }}
          >
            ← Back
          </button>
          <h2 className="title m-0 flex-1 truncate text-xl sm:text-2xl">{title}</h2>
          {actions}
        </div>
        <div className="scroll flex-1 p-4">{children}</div>
      </div>
    </div>
  );
}

export function Modal({ title, children, onClose, wide }: { title?: string; children: ReactNode; onClose?: () => void; wide?: boolean }) {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/45 p-3">
      <div className={`panel pop flex max-h-full w-full flex-col ${wide ? "max-w-3xl" : "max-w-md"}`}>
        {(title || onClose) && (
          <div className="flex items-center justify-between gap-3 px-4 pt-3">
            <h3 className="title m-0 text-lg">{title}</h3>
            {onClose && (
              <button className="btn btn-sm" onClick={onClose}>
                ✕
              </button>
            )}
          </div>
        )}
        <div className="scroll p-4">{children}</div>
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="mb-3 flex flex-wrap gap-2">
      {options.map(([id, label]) => (
        <button
          key={id}
          className={`btn btn-sm ${value === id ? "btn-on" : ""}`}
          onClick={() => {
            sound.play("click");
            onChange(id);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function Slider({ label, value, min, max, step = 1, onChange, format, disabled }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; format?: (v: number) => string; disabled?: boolean }) {
  return (
    <label className="flex items-center gap-3 py-1 text-sm">
      <span className="w-32 shrink-0 font-medium">{label}</span>
      <input type="range" className="min-w-0 flex-1 accent-[var(--coral)]" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} />
      <span className="w-14 shrink-0 text-right tabular-nums">{format ? format(value) : value}</span>
    </label>
  );
}

export function Toggle({ label, value, onChange, disabled }: { label: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-1 text-sm">
      <span className="font-medium">{label}</span>
      <input type="checkbox" className="h-5 w-5 accent-[var(--teal)]" checked={value} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function Select<T extends string>({ label, value, options, onChange, disabled }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <label className="flex items-center justify-between gap-3 py-1 text-sm">
      <span className="font-medium">{label}</span>
      <select className="input !py-1" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}

export const clock = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, "0")}`;

export function MapArt({ id, className = "" }: { id: string; className?: string }) {
  if (id.startsWith("custom:")) return <div className={`flex items-center justify-center bg-[var(--grape)] text-3xl ${className}`}>🛠️</div>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/maps/${id}.jpg`} alt="" draggable={false} className={`object-cover ${className}`} />;
}
