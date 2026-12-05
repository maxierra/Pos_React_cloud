"use client";

import { useState } from "react";
import { Eye, EyeOff, Lock } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { authInputClassName, authInputIconClassName } from "./auth-shared";

export function LoginPasswordInput({ id, className }: { id: string; className?: string }) {
  const [visible, setVisible] = useState(false);
  const VisibilityIcon = visible ? EyeOff : Eye;

  return (
    <div className="relative">
      <Lock className={authInputIconClassName} aria-hidden="true" />
      <Input
        id={id}
        name="password"
        type={visible ? "text" : "password"}
        required
        autoComplete="current-password"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="Ingresá tu contraseña"
        className={cn(authInputClassName, className, "pr-12")}
      />
      <button
        type="button"
        aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
        aria-controls={id}
        onClick={() => setVisible((current) => !current)}
        className="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-slate-500 hover:bg-sky-400/10 hover:text-sky-600 focus-visible:outline-2 focus-visible:outline-sky-400"
      >
        <VisibilityIcon className="size-[18px]" aria-hidden="true" />
      </button>
    </div>
  );
}
